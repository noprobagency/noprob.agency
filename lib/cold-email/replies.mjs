// What the daily run does with the threads it reads (D-109): which leads stay under watch and
// how a reply, a no or a bounce changes the lead. Nothing here ever puts a lead back in sequence.

import { stopStore } from './leads.mjs'

/** stopReason of a lead Damiano excluded because the store does not sell to consumers (D-109). */
export const NON_B2C = 'non-B2C'

/** A lead excluded as non-B2C that we already wrote to: no more sends, its replies are still read. */
export const isExcluded = (lead) => lead.sequence.stopReason === NON_B2C

/**
 * True when the run reads this lead's thread: running sequences, warm leads (a later message
 * can still ask to be removed) and stores excluded as non-B2C after our first email.
 * @param {Record<string, any>} lead
 */
export function isWatched(lead) {
  const seq = lead.sequence
  if (!seq.threadId) return false
  return lead.segment === 'warm' || (lead.segment === 'target' && !seq.stoppedAt) || (lead.segment === 'review' && isExcluded(lead))
}

/**
 * Applies a thread outcome to the lead and to the rest of its store.
 * @param {Record<string, any>[]} leads all leads
 * @param {Record<string, any>} lead
 * @param {'reply' | 'optout' | 'bounce' | null} outcome
 * @param {string} today ISO date
 * @returns {{ outcome: 'reply' | 'optout' | 'bounce', excluded: boolean } | null} null when nothing changes
 */
export function applyOutcome(leads, lead, outcome, today) {
  if (!outcome || (lead.segment === 'warm' && outcome !== 'optout')) return null
  const seq = lead.sequence
  const excluded = isExcluded(lead)
  if (excluded) lead.excluded = lead.reason // why it was out, kept for whoever reads the reply
  seq.stoppedAt ||= today
  seq.stopReason = outcome
  if (outcome === 'reply') {
    const note = `Risposta alla sequenza dopo ${seq.sent.length} email${excluded ? ` (lead escluso, ${lead.excluded})` : ''}`
    Object.assign(lead, { segment: 'warm', reason: 'reply to sequence', priority: 1, note })
    stopStore(leads, lead.domain, `${lead.email} ha risposto`, today) // the whole store stops
  } else if (outcome === 'optout') {
    Object.assign(lead, { segment: 'suppressed', reason: 'opt-out' }) // refusals() sends it to suppressed.txt
    stopStore(leads, lead.domain, `${lead.email} ha detto no`, today)
  } else {
    Object.assign(lead, { segment: 'suppressed', reason: 'bounce' })
  }
  return { outcome, excluded }
}
