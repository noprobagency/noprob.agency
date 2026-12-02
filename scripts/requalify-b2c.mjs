#!/usr/bin/env node
// D-109 (Antonio, 2 Dec 2026): requalifies the live queue with the B2C check. Every lead
// still to be written to (target, sequence not stopped: first email ready or follow-ups due)
// is checked again with a plain fetch (lib/cold/store-check.mjs b2cCheck, free). A lead that
// fails goes to review with reason "non-B2C: <why>" and its sequence stops ("non-B2C"), so no
// first email or follow-up leaves. A company email on another domain than the store is out
// too. Warm leads (replies) are not touched. Prints counts only.
//
// Usage: COLD_CRM_PATH=<crm clone> node scripts/requalify-b2c.mjs [--dry] [--line it|us] [--detail]
//        [--save <checks.json>] [--checks <checks.json>] [--recover] [--recheck]
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { pool } from '../lib/cold/fetch-platform.mjs'
import { b2cCheck, emailOnSite } from '../lib/cold/store-check.mjs'

const CRM = process.env.COLD_CRM_PATH
if (!CRM) {
  console.error('Set COLD_CRM_PATH to the CRM clone that holds the live queue (state/leads.json).')
  process.exit(1)
}
const args = process.argv.slice(2)
const dry = args.includes('--dry')
const only = args.includes('--line') ? args[args.indexOf('--line') + 1] : null
try {
  if (!dry && execFileSync('pgrep', ['-f', 'cold-email-daily'], { encoding: 'utf8' }).trim()) {
    console.error('The daily send run is active: it saves leads.json after every email. Run this when it ends.')
    process.exit(1)
  }
} catch {
  // pgrep exits 1 when nothing runs
}

const FILE = `${CRM}/state/leads.json`
const lineOf = (l) => (l.line === 'us' ? 'us' : 'it')
// --recover: the second pass (Claudio, 2 Dec 2026) on leads excluded for "no add to cart" only;
// a lead that passes now (cart drawn in script, proven by a product offer and a working cart)
// goes back to the queue where it was. Everything else stays excluded.
const RECOVER = args.includes('--recover')
const noCart = (l) => l.segment === 'review' && l.sequence?.stopReason === 'non-B2C' && l.reason === 'non-B2C: no add to cart'
const todo = (db) => db.leads.filter((l) => (RECOVER ? noCart(l) : l.segment === 'target' && !l.sequence?.stoppedAt) && (!only || lineOf(l) === only))
const first = JSON.parse(readFileSync(FILE, 'utf8'))
const domains = [...new Set(todo(first).map((l) => l.domain))]
// --save <file> keeps the slow checks; --checks <file> applies them in seconds right after a
// fresh pull, so the write never races the send runs' pushes.
const opt = (k) => (args.includes(`--${k}`) ? args[args.indexOf(`--${k}`) + 1] : null)
const checks = opt('checks')
  ? new Map(Object.entries(JSON.parse(readFileSync(opt('checks'), 'utf8'))))
  : await pool(domains, 8, (d) => b2cCheck(d))
if (opt('save')) writeFileSync(opt('save'), JSON.stringify(Object.fromEntries(checks)))

// Read the file again just before writing: a run that ended meanwhile is not overwritten.
const db = JSON.parse(readFileSync(FILE, 'utf8'))
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Lisbon' })
const out = {}
const reasons = {}
for (const l of todo(db)) {
  const k = `${lineOf(l)} ${l.sequence?.sent?.length ? 'in sequenza' : 'prima email'}`
  out[k] ||= { passati: 0, esclusi: 0 }
  // A company mailbox on another domain is someone else (Dante, 2 Dec 2026); private
  // mailboxes (gmail and the like) are decided elsewhere.
  const offSite = l.email && !l.privateMailbox && !emailOnSite(l.email, l.domain)
  const c = offSite ? { b2c: false, reason: 'email fuori dominio' } : checks.get(l.domain)
  if (RECOVER) {
    if (c?.b2c && !offSite) {
      out[k].passati++
      if (!dry) {
        Object.assign(l, { segment: 'target', reason: null })
        Object.assign(l.sequence, { stoppedAt: null, stopReason: null })
      }
    } else out[k].esclusi++
    continue
  }
  // --recheck: a lead that passed before is not dropped because its site does not answer today.
  if (!c || c.b2c || (args.includes('--recheck') && c.reason === 'site unreachable')) {
    out[k].passati++
    continue
  }
  out[k].esclusi++
  const why = c.reason.replace(/:.*/, '')
  reasons[why] = (reasons[why] || 0) + 1
  if (dry) continue
  Object.assign(l, { segment: 'review', reason: `non-B2C: ${c.reason}` })
  Object.assign(l.sequence, { stoppedAt: today, stopReason: 'non-B2C' })
}
if (args.includes('--detail')) {
  for (const [d, c] of checks) if (!c.b2c) console.error(`${d}\t${c.reason}`)
}
if (!dry) writeFileSync(FILE, JSON.stringify({ ...db, updatedAt: new Date().toISOString() }, null, 2))
console.log(`${dry ? '[dry] ' : ''}${JSON.stringify(out)} · motivi ${JSON.stringify(reasons)}`)
