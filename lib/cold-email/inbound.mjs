// Replies that do not land in the sequence thread (2/12/2026): someone we wrote to answers with a
// new email, so Gmail opens another thread and the thread check never sees it. Here the mail that
// came in is matched by sender address to every lead we wrote to. Read only: no labels, no sends.

import { pool } from '../cold/fetch-platform.mjs'
import { threadOutcome } from './gmail.mjs'
import { isWatched } from './replies.mjs'

/** Days of inbound mail read at every run: long weekends and a Mac left asleep included. */
export const INBOUND_DAYS = 7

/** What to read: everything received, spam too, never our own mail. */
export const inboundQuery = (days = INBOUND_DAYS) => `in:anywhere -in:sent -in:drafts -from:noprob.agency newer_than:${days}d`

const header = (msg, name) => msg.payload?.headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || ''

/** Antispam robots asking to confirm the sender: no person read our email, so it is not an answer. */
const CHALLENGE = /\bverify#|spam blocker|(sender|email|human) verification|verify (that )?you are|confirm (that )?you are (human|a real)/i

/** Address of a From header, lower case. */
export const addressOf = (from) => (String(from || '').match(/<([^<>]+)>\s*$/)?.[1] || String(from || '')).trim().toLowerCase()

/** Leads we wrote to by address; whoever already said no is out. */
export function writtenTo(leads) {
  const by = new Map()
  for (const l of leads) {
    if (!l.email || !l.sequence?.sent?.length || l.segment === 'suppressed') continue
    const e = l.email.toLowerCase()
    by.set(e, [...(by.get(e) || []), l])
  }
  return by
}

/**
 * Outcome of one message outside the sequence threads, or null: newsletters, antispam robots and
 * automatic mail of the same address, or a message older than our first email, say nothing.
 * @param {Record<string, any>} lead
 * @param {any} msg Gmail message, full
 * @returns {'reply' | 'optout' | null}
 */
export function inboundOutcome(lead, msg) {
  if (header(msg, 'List-Unsubscribe') || /^(bulk|list|junk)$/i.test(header(msg, 'Precedence').trim())) return null
  if (msg.internalDate && new Date(Number(msg.internalDate)).toISOString().slice(0, 10) < lead.sequence.sent[0].date) return null
  if (CHALLENGE.test(header(msg, 'Subject'))) return null
  const outcome = threadOutcome({ messages: [msg] }, [lead.brand])
  return outcome === 'bounce' ? null : outcome
}

/**
 * Inbound mail of one mailbox that belongs to a lead we wrote to, outside the threads the run
 * already reads.
 * @param {any} api Gmail client
 * @param {Record<string, any>[]} leads
 * @param {{ days?: number }} [opts]
 * @returns {Promise<{ lead: Record<string, any>, outcome: 'reply' | 'optout', message: any }[]>} oldest first
 */
export async function readInbound(api, leads, { days = INBOUND_DAYS } = {}) {
  const by = writtenTo(leads)
  const watched = new Set(leads.filter(isWatched).map((l) => l.sequence.threadId))
  const found = []
  const messages = (await api.searchAll(inboundQuery(days))).reverse().filter((m) => !watched.has(m.threadId))
  const senders = await pool(messages, 10, (m) => api.messageFrom(m.id))
  for (const [i, { id }] of messages.entries()) {
    const mine = by.get(addressOf(senders.get(messages[i])))
    if (!mine) continue
    const message = await api.message(id)
    for (const lead of mine) {
      const outcome = inboundOutcome(lead, message)
      if (outcome) found.push({ lead, outcome, message })
    }
  }
  return found
}
