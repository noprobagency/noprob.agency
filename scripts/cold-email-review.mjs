#!/usr/bin/env node
// Writes the numbers of the D-110 review of the direct channel (CRM manager/resoconto/dante-d110.md)
// from the live queue and the hand classification of the replies. Read only on the queue.
// Usage: node scripts/cold-email-review.mjs <leads.json> <risposte.json> [--date dd/mm]

import { readFileSync } from 'node:fs'
import { reviewCounts, reviewTable, stillQueued } from '../lib/cold-email/review.mjs'
import { stepsOf } from '../lib/cold-email/sequence.mjs'

const [leadsPath, classesPath] = process.argv.slice(2)
const leads = JSON.parse(readFileSync(leadsPath, 'utf8')).leads
const classes = JSON.parse(readFileSync(classesPath, 'utf8')).risposte || {}
const queued = stillQueued(leads)
const left = queued.reduce((n, l) => n + stepsOf(l).length - l.sequence.sent.length, 0)
const firstsLeft = queued.filter((l) => !l.sequence.sent.length).length
process.stdout.write(`${reviewTable(reviewCounts(leads, classes))}\n\nAncora in coda: ${queued.length} lead, ${left} email (di cui ${firstsLeft} prime).\n`)
