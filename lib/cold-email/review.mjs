// Numbers of the direct channel for the D-110 review (Claudio, 10/12/2026): emails sent, replies
// and outcomes by line and copy version, from the live queue and a hand classification of the
// replies. Aggregates only: nothing here names a lead.

import { lineOf, stepsOf } from './sequence.mjs'

/** Copy group of a lead: it-cat, v3, v2 (control or not), v1, friuli for Italy; us1, us2 for the USA. */
export function groupOf(lead) {
  const v = lead.sequence?.version || 'v1'
  if (lineOf(lead) === 'us') return v
  if ((v === 'v2' || v === 'v3') && lead.sequence?.arm === 'control') return `${v} controllo`
  return v
}

/** Leads that still have an email to get: not stopped, steps left. */
export const stillQueued = (leads) => leads.filter((l) => l.segment === 'target' && !l.sequence.stoppedAt && !l.sequence.oneShot && l.sequence.sent.length < stepsOf(l).length)

/**
 * Counts by line and group.
 * @param {Record<string, any>[]} leads
 * @param {Record<string, { classe: string, call?: string }>} classes by thread id
 */
export function reviewCounts(leads, classes = {}) {
  /** @type {Record<string, Record<string, number>>} */
  const rows = {}
  const row = (k) => (rows[k] ||= { lead: 0, prime: 0, followup: 0, risposte: 0, positive: 0, call: 0, no: 0, altro: 0, bounce: 0, daClassificare: 0 })
  for (const l of leads) {
    const sent = l.sequence?.sent || []
    if (!sent.length) continue
    const r = row(`${lineOf(l)}|${groupOf(l)}`)
    r.lead++
    r.prime += sent.filter((s) => s.step === 'e1').length
    r.followup += sent.filter((s) => s.step !== 'e1').length
    if (l.sequence.stopReason === 'bounce') r.bounce++
    const c = classes[l.sequence.threadId]
    const answered = l.segment === 'warm' || ['reply', 'optout'].includes(l.sequence.stopReason) || /opt-out/.test(l.reason || '')
    if (c) {
      if (c.classe === 'automatica') continue
      r.risposte++
      if (c.classe === 'positiva') r.positive++
      else if (c.classe === 'no') r.no++
      else r.altro++
      if (c.call === 'fissata') r.call++
    } else if (answered && l.sequence.stopReason !== 'bounce' && !(l.segment === 'suppressed' && l.reason === 'opt-out list' && !['reply', 'optout'].includes(l.sequence.stopReason))) {
      r.risposte++
      r.daClassificare++
    }
  }
  return rows
}

const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(1).replace('.', ',')}%` : '-')

/** Markdown table of the counts, one row per group plus a total per line. */
export function reviewTable(rows) {
  const head = '| Linea | Testo | Lead scritti | Prime | Follow-up | Risposte umane | % risposte | Positive | Call fissate | No | Altro | Bounce |\n|---|---|---|---|---|---|---|---|---|---|---|---|'
  const lines = []
  for (const line of ['it', 'us']) {
    const keys = Object.keys(rows).filter((k) => k.startsWith(`${line}|`)).sort()
    if (!keys.length) continue
    const tot = { lead: 0, prime: 0, followup: 0, risposte: 0, positive: 0, call: 0, no: 0, altro: 0, bounce: 0, daClassificare: 0 }
    for (const k of keys) {
      const r = rows[k]
      for (const f of Object.keys(tot)) tot[f] += r[f]
      lines.push(`| ${line === 'it' ? 'Italia' : 'USA'} | ${k.split('|')[1]} | ${r.lead} | ${r.prime} | ${r.followup} | ${r.risposte}${r.daClassificare ? ` (${r.daClassificare} da classificare)` : ''} | ${pct(r.risposte, r.lead)} | ${r.positive} | ${r.call} | ${r.no} | ${r.altro} | ${r.bounce} |`)
    }
    lines.push(`| **${line === 'it' ? 'Italia' : 'USA'}** | **totale** | **${tot.lead}** | **${tot.prime}** | **${tot.followup}** | **${tot.risposte}** | **${pct(tot.risposte, tot.lead)}** | **${tot.positive}** | **${tot.call}** | **${tot.no}** | **${tot.altro}** | **${tot.bounce}** |`)
  }
  return [head, ...lines].join('\n')
}
