import { describe, expect, it } from 'vitest'
import { threadOutcome } from './gmail.mjs'
import { applyOutcome, isWatched } from './replies.mjs'
import { dueStep } from './sequence.mjs'
import { refusals } from './suppression.mjs'

type Lead = Record<string, unknown> & { segment: string; sequence: Record<string, unknown> }
const excluded = (over = {}): Lead => ({
  domain: 'acme.it',
  email: 'sara@acme.it',
  brand: 'Acme',
  lang: 'it',
  segment: 'review',
  reason: 'non-B2C: no public price',
  sequence: { threadId: 't1', version: 'it-cat', sent: [{ step: 'e1', date: '2026-11-26' }], stoppedAt: '2026-12-02', stopReason: 'non-B2C' },
  ...over,
})
const thread = (text: string) => ({
  messages: [
    { payload: { headers: [{ name: 'From', value: 'Antonio <antonio@noprob.agency>' }] } },
    { snippet: text, payload: { headers: [{ name: 'From', value: 'Sara <sara@acme.it>' }] } },
  ],
})
// Every day until the end of January: no step may ever be due again.
const days = Array.from({ length: 60 }, (_, i) => new Date(Date.UTC(2026, 11, 2 + i)).toISOString().slice(0, 10))

describe('leads excluded as non-B2C (D-109)', () => {
  it('excluded lead replies no: goes to suppressed.txt with its domain, no send follows', () => {
    const lead = excluded()
    expect(isWatched(lead)).toBe(true)
    const colleague = { ...excluded(), email: 'ugo@acme.it', segment: 'target', reason: null, sequence: { sent: [], stoppedAt: null, stopReason: null, threadId: null } }
    const leads = [lead, colleague]
    expect(applyOutcome(leads, lead, threadOutcome(thread('no grazie')), '2026-12-03')).toEqual({ outcome: 'optout', excluded: true })
    expect(lead).toMatchObject({ segment: 'suppressed', reason: 'opt-out', excluded: 'non-B2C: no public price' })
    expect(refusals(leads)).toEqual(['sara@acme.it', '@acme.it'])
    expect(days.filter((d) => dueStep(lead, d) || dueStep(colleague, d))).toEqual([])
  })
  it('excluded lead replies: reported as warm, no send follows', () => {
    const lead = excluded()
    expect(applyOutcome([lead], lead, threadOutcome(thread('Buongiorno, quanto costa?')), '2026-12-03')).toEqual({ outcome: 'reply', excluded: true })
    expect(lead).toMatchObject({ segment: 'warm', sequence: { stoppedAt: '2026-12-02', stopReason: 'reply' } })
    expect(lead.note).toContain('lead escluso, non-B2C: no public price')
    expect(days.filter((d) => dueStep(lead, d))).toEqual([])
    expect(refusals([lead])).toEqual([])
    expect(applyOutcome([lead], lead, 'reply', '2026-12-04')).toBeNull() // reported once
    expect(isWatched(lead)).toBe(true) // a later no is still read
  })
  it('excluded lead stays silent: nothing changes, no send follows', () => {
    const lead = excluded()
    expect(applyOutcome([lead], lead, null, '2026-12-03')).toBeNull()
    expect(lead).toEqual(excluded())
    expect(days.filter((d) => dueStep(lead, d))).toEqual([])
  })
  it('watches running and warm leads as before, not the ones never written to', () => {
    const seq = { threadId: 't', sent: [], stoppedAt: null, stopReason: null }
    expect(isWatched(excluded({ segment: 'target', sequence: seq }))).toBe(true)
    expect(isWatched(excluded({ segment: 'warm' }))).toBe(true)
    expect(isWatched(excluded({ segment: 'suppressed' }))).toBe(false)
    expect(isWatched(excluded({ sequence: { ...seq, threadId: null, stopReason: 'non-B2C' } }))).toBe(false)
    expect(isWatched(excluded({ sequence: { ...seq, stoppedAt: '2026-12-01', stopReason: 'store replied' } }))).toBe(false)
  })
})
