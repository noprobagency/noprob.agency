// Minimal Gmail API client for the cold email engine (antonio@noprob.agency).
// OAuth client and refresh token live in the macOS Keychain, written once by
// scripts/cold-email-auth.mjs: "cold-email-gmail-client" (JSON with client_id and
// client_secret) and "cold-email-gmail-token" (refresh token).

import { execFileSync } from 'node:child_process'
import { isOptOut, isSubjectOptOut } from '../cold/optout.mjs'

export const SENDER = { name: 'Antonio Manitta', email: 'antonio@noprob.agency' }
export const SCOPES = ['https://www.googleapis.com/auth/gmail.send', 'https://www.googleapis.com/auth/gmail.readonly']
const API = 'https://gmail.googleapis.com/gmail/v1/users/me'

export function keychain(service) {
  try {
    return execFileSync('security', ['find-generic-password', '-s', service, '-w'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return null
  }
}

/**
 * Access token for a mailbox. Without `entry` it is antonio@ (Keychain "cold-email-gmail-token",
 * or GMAIL_REFRESH_TOKEN in the cloud); a second mailbox passes its own Keychain entry.
 * @param {string} [entry] Keychain entry of the refresh token
 */
export async function accessToken(entry) {
  // In the cloud the same two values come from secrets: GMAIL_CLIENT and GMAIL_REFRESH_TOKEN.
  const client = process.env.GMAIL_CLIENT || keychain('cold-email-gmail-client')
  const refresh = entry ? keychain(entry) : process.env.GMAIL_REFRESH_TOKEN || keychain('cold-email-gmail-token')
  if (!client || !refresh) throw new Error('Gmail not connected: run node scripts/cold-email-auth.mjs')
  const { client_id, client_secret } = JSON.parse(client)
  const res = await withRetry(() =>
    fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      body: new URLSearchParams({ client_id, client_secret, refresh_token: refresh, grant_type: 'refresh_token' }),
    }),
  )
  if (!res.ok) throw new Error(`Gmail token -> ${res.status} ${await res.text()}`)
  return (await res.json()).access_token
}

/**
 * Network errors (Wi-Fi still waking up at 9:30, a reset connection) are retried with
 * a growing pause instead of stopping the whole run.
 */
export async function withRetry(fn, { tries = 5, pauseMs = 15000 } = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn()
    } catch (err) {
      if (attempt >= tries) throw err
      await new Promise((r) => setTimeout(r, pauseMs * attempt))
    }
  }
}

/**
 * Gmail client. Access tokens last one hour: on a 401 it gets a fresh one and retries once.
 * The per-minute quota resets by itself, so a run waits it out instead of stopping: the
 * thread check grows with every lead in sequence. Daily limits still stop the run.
 */
export function gmail(token, { quotaPauseMs = 65000, quotaWaits = 10, entry, serverPauseMs = 10_000 } = {}) {
  const call = async (method, path, body, retried = false, waits = 0, serverRetries = 0) => {
    // Reads are retried on a network error; a send never is here: sendOnce checks the Sent folder first.
    const request = () =>
      fetch(`${API}${path}`, {
        method,
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      })
    const res = method === 'GET' ? await withRetry(request) : await request()
    if (res.status === 401 && !retried) {
      token = await accessToken(entry)
      return call(method, path, body, true, waits, serverRetries)
    }
    if (!res.ok) {
      const text = await res.text()
      if (res.status === 403 && /per minute/i.test(text) && waits < quotaWaits) {
        await new Promise((r) => setTimeout(r, quotaPauseMs))
        return call(method, path, body, retried, waits + 1, serverRetries)
      }
      // A Gmail 5xx on a read (7/12: 503 on a thread stopped the 15:20 run): 2 more tries, growing pause.
      if (res.status >= 500 && method === 'GET' && serverRetries < 2) {
        await new Promise((r) => setTimeout(r, serverPauseMs * (serverRetries + 1)))
        return call(method, path, body, retried, waits, serverRetries + 1)
      }
      throw Object.assign(new Error(`Gmail ${method} ${path.split('?')[0]} -> ${res.status} ${text.slice(0, 200)}`), { status: res.status })
    }
    return res.json()
  }
  return {
    send: (raw, threadId) => call('POST', '/messages/send', threadId ? { raw, threadId } : { raw }),
    thread: (id) =>
      call('GET', `/threads/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Auto-Submitted&metadataHeaders=Message-ID`),
    threadFull: (id) => call('GET', `/threads/${id}?format=full`),
    search: (q) => call('GET', `/messages?q=${encodeURIComponent(q)}&maxResults=100`),
    message: (id) => call('GET', `/messages/${id}?format=full`),
    /** To and Subject of a message, without downloading it. */
    messageHeaders: async (id) => {
      const m = await call('GET', `/messages/${id}?format=metadata&metadataHeaders=To&metadataHeaders=Subject`)
      return { id: m.id, threadId: m.threadId, to: header(m, 'To'), subject: header(m, 'Subject') }
    },
    /** Sender of a message, without downloading it. */
    messageFrom: async (id) => header(await call('GET', `/messages/${id}?format=metadata&metadataHeaders=From`), 'From'),
    /** Every message of a search, all pages (up to `max`). */
    searchAll: async (q, max = 2000) => {
      const out = []
      let next = ''
      do {
        const r = await call('GET', `/messages?q=${encodeURIComponent(q)}&maxResults=500${next ? `&pageToken=${next}` : ''}`)
        out.push(...(r.messages || []))
        next = r.nextPageToken
      } while (next && out.length < max)
      return out
    },
  }
}

const encodeWord = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s).toString('base64')}?=`)

/** RFC 822 plain text message, base64url as the API wants it. Replies carry In-Reply-To. */
export function buildRaw({ to, subject, body, inReplyTo, from = SENDER.email }) {
  const headers = [
    `From: ${encodeWord(SENDER.name)} <${from}>`,
    `To: ${to}`,
    `Subject: ${encodeWord(subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
  ]
  if (inReplyTo) headers.push(`In-Reply-To: ${inReplyTo}`, `References: ${inReplyTo}`)
  const mime = `${headers.join('\r\n')}\r\n\r\n${Buffer.from(body).toString('base64').replace(/.{76}/g, '$&\r\n')}`
  return Buffer.from(mime).toString('base64url')
}

const header = (msg, name) => msg.payload?.headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || ''

const AUTO_REPLY = /(out of (the )?office|automatic reply|auto.?reply|risposta automatica|fuori ufficio|assente|abwesenheit|absence|vacation)/i
const BOUNCE_FROM = /(mailer-daemon|postmaster)/i
const OURS = /@noprob\.agency\b/i

/** Plain text of a message fetched in full, '' when it has none. */
const plainText = (part) =>
  part?.mimeType === 'text/plain' && part.body?.data
    ? Buffer.from(part.body.data, 'base64url').toString('utf8')
    : (part?.parts || []).map(plainText).find(Boolean) || ''

/**
 * What happened in a sequence thread after our emails: 'optout' (a reply that says no,
 * in any of their messages), 'reply', 'bounce' or null. Out of office replies do not stop
 * the sequence. A thread fetched in full is read whole, not just the preview.
 * A no can also be only in the subject, when they wrote a new one.
 * @param {any} thread
 * @param {string[]} [ours] other subjects of ours, or the store's name (a message in a thread of its own)
 */
export function threadOutcome(thread, ours = []) {
  let replied = false
  const ourSubjects = [...ours, ...(thread.messages || []).filter((m) => OURS.test(header(m, 'From'))).map((m) => header(m, 'Subject'))]
  for (const msg of thread.messages || []) {
    const from = header(msg, 'From')
    if (OURS.test(from)) continue // our own emails, from any of our mailboxes
    if (BOUNCE_FROM.test(from)) return 'bounce'
    if (header(msg, 'Auto-Submitted').toLowerCase().startsWith('auto') || AUTO_REPLY.test(header(msg, 'Subject'))) continue
    if (isOptOut(plainText(msg.payload) || msg.snippet || '')) return 'optout'
    if (isSubjectOptOut(header(msg, 'Subject'), ourSubjects)) return 'optout'
    replied = true
  }
  return replied ? 'reply' : null
}

/** Plain text of the last message in a thread that is not ours ('' when there is none). */
export function lastReplyText(thread) {
  const theirs = (thread.messages || []).filter((m) => !OURS.test(header(m, 'From')))
  const m = theirs.at(-1)
  return m ? plainText(m.payload) || m.snippet || '' : ''
}

export const messageId = (thread) => header(thread.messages?.[0] || {}, 'Message-ID')

/** A send that did not go out after its tries: the lead stays in the queue for the next run. */
export class SendDeferred extends Error {}

/** Gmail or network trouble worth another try; a 4xx (bad address, limits) is not. */
export const isTransient = (err) => !err?.status || err.status >= 500

/**
 * Our message to `to` with this subject, sent from `since` (ms), or null. A 5xx or a reset
 * connection can come back after Gmail already sent the email: this is how we know.
 * @param {any} api
 * @param {{ to: string, subject: string, since: number }} msg
 */
export async function alreadySent(api, { to, subject, since }) {
  const r = await api.search(`in:sent to:${to} after:${Math.floor(since / 1000) - 120}`)
  for (const { id } of r.messages || []) {
    const h = await api.messageHeaders(id)
    if (h.to.toLowerCase().includes(to.toLowerCase()) && h.subject.trim() === subject.trim()) return { id: h.id, threadId: h.threadId }
  }
  return null
}

/**
 * Sends one email at most once (Claudio, D-5, 8/12/2026). On a Gmail 5xx or a network error it
 * tries 2 more times with a growing pause, and before every new try (and after the last one)
 * it looks in the Sent folder: if the email went out, that is the result. Never a second copy.
 * Still not sent: SendDeferred, the lead waits for the next run.
 * @param {any} api
 * @param {{ raw: string, threadId?: string | null, to: string, subject: string }} msg
 * @param {{ tries?: number, pauseMs?: number, wait?: (ms: number) => Promise<unknown>, now?: () => number }} [opts]
 * @returns {Promise<{ id: string, threadId: string, recovered?: boolean }>}
 */
export async function sendOnce(api, { raw, threadId, to, subject }, { tries = 3, pauseMs = 20_000, wait = (ms) => new Promise((r) => setTimeout(r, ms)), now = Date.now } = {}) {
  const since = now()
  let last = null
  for (let attempt = 1; attempt <= tries; attempt++) {
    if (attempt > 1) {
      await wait(pauseMs * (attempt - 1))
      const found = await alreadySent(api, { to, subject, since })
      if (found) return { ...found, recovered: true }
    }
    try {
      return await api.send(raw, threadId)
    } catch (err) {
      if (!isTransient(err)) throw err
      last = err
    }
  }
  await wait(pauseMs)
  const found = await alreadySent(api, { to, subject, since })
  if (found) return { ...found, recovered: true }
  throw new SendDeferred(`not sent after ${tries} tries: ${last?.message?.split('\n')[0]}`)
}
