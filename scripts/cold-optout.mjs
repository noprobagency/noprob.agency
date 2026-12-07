#!/usr/bin/env node
// Hourly opt-out sweep (launchd agency.noprob.cold-optout): excludes at once anyone
// who asked not to be contacted. Logic in lib/cold/sweep.mjs. Silent when nobody
// opted out; otherwise one line in docs/cold/daily-log.md.
// Usage: node scripts/cold-optout.mjs [--dry]
// Off since 7/12/2026 (AL-25): Gojiberry closed on 25/11 and answers 401. The launchd job
// is unloaded (plist renamed .disabled) and the CRM workflow "Ada opt-out" is disabled, not
// deleted. Refusals now come from the direct engine; add a manual no to the CRM's
// state/suppressed.txt, which the engine and Damiano read.

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { optoutSweep } from '../lib/cold/sweep.mjs'
import { syncSuppressed } from '../lib/cold-email/suppression.mjs'

const STATE = 'docs/cold/daily-state.json'
const dry = process.argv.includes('--dry')

if (!dry) syncSuppressed()

const state = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : {}
const sweep = await optoutSweep({ since: state.lastSweep, dry })
if (!dry) {
  mkdirSync('docs/cold', { recursive: true })
  const current = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : {}
  writeFileSync(STATE, JSON.stringify({ ...current, lastSweep: sweep.startedAt }))
}
if (sweep.excluded) {
  const line = `- ${new Date().toISOString().slice(0, 16).replace('T', ' ')}${dry ? ' (dry)' : ''} · opt-out esclusi ${sweep.excluded}\n`
  if (!dry) appendFileSync('docs/cold/daily-log.md', line)
  process.stdout.write(line)
}
