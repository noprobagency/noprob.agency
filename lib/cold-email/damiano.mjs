// Damiano's leads (scraped, email verified) into the two channels. His nightly job
// writes the ready queue, this side only reads it and records what it took, so each
// file has a single writer:
//   docs/cold/damiano/coda.json   { updatedAt, leads: [batch rows] }   Damiano writes
//   docs/cold/damiano/usati.json  { domain: { channel, date } }        Dante writes
// In the cloud docs/cold/damiano is state/damiano of the private CRM repo; on the Mac
// scripts/cold-email-gjb.mjs reads that folder of the CRM checkout too.

import { b2cCheck, emailOnSite } from '../cold/store-check.mjs'
import { domainOf, isPrivateMailbox } from './leads.mjs'

export const DAMIANO = { queue: 'docs/cold/damiano/coda.json', used: 'docs/cold/damiano/usati.json' }

// Limits of one day and what stays set aside for hello@ (D-58: tomorrow plus one working day).
export const FEED = { helloDay: 50, directDay: 50, directFill: 60, helloReserve: 100 }

/**
 * hello@ tops up to its daily limit, only with people who have a LinkedIn profile.
 * @param {Array<Record<string, any>>} rows
 * @param {number} supply
 */
export function helloTake(rows, supply) {
  return rows.filter((r) => r.linkedin).slice(0, Math.max(0, FEED.helloDay - supply))
}

/**
 * The direct channel tops up when it could not fill a day. It takes people without
 * LinkedIn first, then only the LinkedIn rows beyond hello@'s reserve. With hello@ off
 * Gojiberry (config helloImport false, review 15 Nov 2026) the reserve is 0.
 * @param {Array<Record<string, any>>} rows
 * @param {number} ready
 * @param {number} [reserve]
 */
/**
 * First emails ready on the Italian line: the feed threshold counts Italy only, so US
 * leads (paused on US holidays, sent only in the afternoon) never hold Damiano's Italian
 * queue back while Italy runs dry.
 * @param {Array<Record<string, any>>} leads
 */
export const readyItaly = (leads) => leads.filter((l) => l.line !== 'us' && l.segment === 'target' && !l.sequence?.sent?.length && !l.sequence?.stoppedAt).length

export function directTake(rows, ready, reserve = FEED.helloReserve) {
  if (ready >= FEED.directDay) return []
  const withLinkedin = rows.filter((r) => r.linkedin)
  return [...rows.filter((r) => !r.linkedin), ...withLinkedin.slice(reserve)].slice(0, FEED.directFill - ready)
}

/**
 * Queue rows still free: not taken by any channel, not opted out, one per store.
 * @param {Array<Record<string, any>>} rows
 * @param {{ used: Record<string, unknown>, domains: Set<string>, emails: Set<string>, suppressed: Set<string> }} seen
 */
export function pickQueue(rows, { used, domains, emails, suppressed }) {
  const stores = new Set()
  return rows.filter((r) => {
    const domain = domainOf(r.domain)
    const email = (r.email || '').toLowerCase()
    if (!domain || !email || used[domain] || domains.has(domain) || emails.has(email) || stores.has(domain)) return false
    if (suppressed.has(email) || suppressed.has(`@${domain}`) || suppressed.has(`@${email.split('@')[1]}`)) return false
    stores.add(domain)
    return true
  })
}

/** Gojiberry contact for hello@ (Dante's list): the verified email comes along, no credit. */
export function helloPayload(row, listId) {
  const [firstName, ...rest] = (row.name || '').trim().split(/\s+/)
  return {
    firstName: firstName || row.brand,
    lastName: rest.join(' ') || '-',
    profileUrl: row.linkedin,
    jobTitle: row.title || undefined,
    company: row.brand,
    website: `https://${domainOf(row.domain)}`,
    industry: row.industry || undefined,
    location: row.city ? `${row.city}, Italy` : 'Italy',
    email: row.email,
    note: 'Lotto Damiano (scraping, email verificata)',
    listId,
  }
}

/**
 * D-109 on import (Damiano, 11 Dec 2026): a queue row reaches the direct channel only with
 * the filters the live queue has (scripts/requalify-b2c.mjs): the store sells to consumers
 * (b2cCheck) and a company email sits on the store's own domain. The brand-to-site name check
 * is left out: Damiano's brands are often legal names, acronyms or accented, and it would drop
 * real stores (8 of the 13 rows of 10 Dec 2026, live ones included). Returns null when the row
 * passes, 'wait' when the site does not answer today (it stays in the queue), else the reason.
 * @param {Record<string, any>} row
 * @param {{ b2c: boolean, reason: string | null } | null | undefined} b2c result of b2cCheck for the row's domain
 */
export function importVerdict(row, b2c) {
  const domain = domainOf(row.domain)
  const email = (row.email || '').trim().toLowerCase()
  if (email && !isPrivateMailbox(email) && !emailOnSite(email, domain)) return 'email fuori dominio'
  if (!b2c || b2c.reason === 'site unreachable') return 'wait'
  return b2c.b2c ? null : `non-B2C: ${b2c.reason}`
}

/**
 * Splits the rows taken today into those that go in and those that leave the queue for good.
 * Rows whose site does not answer are in neither: they stay in the queue for another day.
 * @param {Array<Record<string, any>>} rows
 * @param {(domain: string) => Promise<{ b2c: boolean, reason: string | null }>} [check]
 */
export async function gateImport(rows, check = b2cCheck) {
  const pass = []
  const out = []
  for (const row of rows) {
    const quick = importVerdict(row, { b2c: true, reason: null })
    const why = quick ? quick : importVerdict(row, await check(domainOf(row.domain)).catch(() => null))
    if (!why) pass.push(row)
    else if (why !== 'wait') out.push({ row, reason: why })
  }
  return { pass, out }
}
