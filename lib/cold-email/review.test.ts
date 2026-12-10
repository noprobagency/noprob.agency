import { describe, expect, it } from 'vitest'
import { groupOf, reviewCounts, reviewTable, stillQueued } from './review.mjs'

const lead = (over: Record<string, unknown> = {}, seq: Record<string, unknown> = {}) => ({
  segment: 'target',
  lang: 'it',
  sequence: { threadId: 't', version: 'it-cat', arm: 'it-cat', sent: [{ step: 'e1', date: '2026-12-01' }, { step: 'e2', date: '2026-12-04' }], stoppedAt: null, stopReason: null, ...seq },
  ...over,
})

describe('D-110 review numbers', () => {
  it('groups by line and copy, control apart', () => {
    expect(groupOf(lead())).toBe('it-cat')
    expect(groupOf(lead({}, { version: 'v3', arm: 'control' }))).toBe('v3 controllo')
    expect(groupOf(lead({}, { version: 'v2', arm: null }))).toBe('v2')
    expect(groupOf(lead({ line: 'us' }, { version: 'us2', arm: null }))).toBe('us2')
    expect(groupOf(lead({}, { version: undefined, arm: null }))).toBe('v1')
  })
  it('counts emails, classified replies, calls, no, bounces; automatic replies are not human', () => {
    const leads = [
      lead({ segment: 'warm' }, { threadId: 'a', stopReason: 'reply' }),
      lead({ segment: 'suppressed', reason: 'opt-out' }, { threadId: 'b', stopReason: 'optout' }),
      lead({ segment: 'warm' }, { threadId: 'c', stopReason: 'reply' }),
      lead({ segment: 'suppressed', reason: 'bounce' }, { threadId: 'd', stopReason: 'bounce' }),
      lead({ segment: 'warm' }, { threadId: 'e', stopReason: 'reply' }),
      lead({}, { threadId: 'f', sent: [] }),
    ]
    const rows = reviewCounts(leads, { a: { classe: 'positiva', call: 'fissata' }, b: { classe: 'no' }, c: { classe: 'automatica' } })
    expect(rows['it|it-cat']).toEqual({ lead: 5, prime: 5, followup: 5, risposte: 3, positive: 1, call: 1, no: 1, altro: 0, bounce: 1, daClassificare: 1 })
    expect(reviewTable(rows)).toContain('| Italia | it-cat | 5 | 5 | 5 | 3 (1 da classificare) | 60,0% | 1 | 1 | 1 | 0 | 1 |')
  })
  it('knows when the queue is used up', () => {
    expect(stillQueued([lead()])).toHaveLength(1) // it-cat has 3 steps, 2 sent
    expect(stillQueued([lead({}, { sent: [{ step: 'e1' }, { step: 'e2' }, { step: 'e3' }] })])).toHaveLength(0)
    expect(stillQueued([lead({}, { stoppedAt: '2026-12-02' })])).toHaveLength(0)
  })
})
