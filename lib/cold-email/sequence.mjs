// The direct cold email sequence: 5 emails in one Gmail thread, spread over
// working days, stopped by any reply. Copy is Antonio's voice: short, friendly,
// blunt, no dashes and no colons. Numbers only from docs/dati-verificati.md.
// The PHP hook is CERT-EU advisory 2026-018 (21 Oct 2026, PHP2Shell, CVSS 9.2):
// it is used only for stores on a PHP platform, and a version is quoted only when
// the store's own server exposes it.

import { PHP_PLATFORMS, platformLabel } from './leads.mjs'
import { phpStatus } from '../cold/detect-platform.mjs'
import { US_STEPS, renderUs, usVersionOn } from './sequence-us.mjs'
import { V3_STEPS, V3_VERSION, v3FollowUpBody, v3Subject } from './sequence-v3.mjs'
import { ITCAT_STEPS, ITCAT_VERSION, renderItCat } from './sequence-itcat.mjs'

/** Bump on every copy change; the engine sends only an approved version. */
export const SEQUENCE_VERSION = 'v2'

/** Working days after the first email. */
export const STEPS = [
  { key: 'e1', day: 0, angle: 'hook' },
  { key: 'e2', day: 3, angle: 'migration' },
  { key: 'e3', day: 7, angle: 'case study' },
  { key: 'e4', day: 12, angle: 'direct question' },
  { key: 'e5', day: 18, angle: 'last' },
]

/** Line of a lead: 'it' (Italian stores, this file) or 'us' (sequence-us.mjs). */
export const lineOf = (lead) => (lead.line === 'us' ? 'us' : 'it')

/** Steps of the lead's line. */
export function stepsOf(lead) {
  if (lineOf(lead) === 'us') return US_STEPS
  const version = lead.sequence?.version
  return version === V3_VERSION ? V3_STEPS : version === ITCAT_VERSION ? ITCAT_STEPS : STEPS
}

/**
 * First emails of both lines in turns (it, us, it, us...), each line in its own order, so
 * both lines start every day when the mailboxes have room.
 * @template {{ lead: Record<string, any> }} T
 * @param {T[]} items
 * @returns {T[]}
 */
export function interleaveLines(items) {
  const by = { it: items.filter((d) => lineOf(d.lead) === 'it'), us: items.filter((d) => lineOf(d.lead) === 'us') }
  const out = []
  for (let i = 0; i < Math.max(by.it.length, by.us.length); i++) out.push(...[by.it[i], by.us[i]].filter(Boolean))
  return out
}

/**
 * D-102: first emails in waiting get at least half of each mailbox's run. In New York
 * hours (usFirst) US first emails go before Italy, which had the morning runs.
 * @param {{lead: any}[]} items first emails due
 * @param {{usFirst?: boolean}} [opts]
 */
export function orderFirsts(items, { usFirst = false } = {}) {
  if (!usFirst) return interleaveLines(items)
  return [...items.filter((d) => lineOf(d.lead) === 'us'), ...items.filter((d) => lineOf(d.lead) !== 'us')]
}

/**
 * Follow-ups a mailbox may send in this run before first emails: half its share when
 * first emails are waiting, all of it otherwise. What the first emails leave is used by
 * the follow-ups afterwards.
 * @param {number} run the mailbox's share of this run
 * @param {boolean} firstsWaiting
 */
export const followUpCap = (run, firstsWaiting) => (firstsWaiting ? Math.floor(run / 2) : run)

export const CERT_EU_URL = 'https://cert.europa.eu/publications/security-advisories/2026-018/'
const LANDING = { it: 'noprob.agency/it/migra', en: 'noprob.agency/migrate' }

const CASES = {
  it: {
    fashion:
      'Cumini, boutique luxury multibrand, è passata a Shopify con noi e nei 12 mesi dopo la migrazione ha fatto +67,7% di vendite online.',
    dtc: 'Integratori DTC Nazzi è passata da WooCommerce a Shopify con noi a luglio e nei primi 85 giorni ha fatto +105% di vendite online sugli stessi giorni dell’anno prima.',
  },
  en: {
    fashion:
      'Cumini, a luxury multibrand boutique, moved to Shopify with us and grew online sales by 67.7% in the 12 months after the migration.',
    dtc: 'Integratori DTC Nazzi moved from WooCommerce to Shopify with us in July and grew online sales by 105% in the first 85 days, against the same days a year before.',
  },
}

function vars(lead) {
  const plat = platformLabel(lead.platform)
  const status = lead.php ? phpStatus(lead.php) : null
  const exposed = status && status !== 'patched' ? { version: lead.php, eol: status === 'eol' } : null
  return {
    hi: lead.lang === 'it' ? (lead.firstName ? `Ciao ${lead.firstName},` : 'Ciao,') : lead.firstName ? `Hi ${lead.firstName},` : 'Hi,',
    // Only the first email opens like Antonio's own replies, emoticon included.
    hello: lead.lang === 'it' ? `Buongiorno${lead.firstName ? ` ${lead.firstName}` : ''}! :)` : `Hi${lead.firstName ? ` ${lead.firstName}` : ''}! :)`,
    brand: lead.brand,
    // Named PHP platform, or null for a custom site whose server exposes PHP.
    plat: PHP_PLATFORMS.has(lead.platform) ? plat : null,
    // PHP hook: a PHP platform or an exposed PHP version, never when PHP is already patched.
    php: status !== 'patched' && (PHP_PLATFORMS.has(lead.platform) || Boolean(exposed)),
    exposed,
    caseStudy: CASES[lead.lang][lead.category] || CASES[lead.lang].dtc,
    landing: LANDING[lead.lang],
  }
}

const COPY = {
  it: {
    subject: (v) => (v.php ? `${v.brand} e la falla di PHP` : `${v.brand} e l’AI`),
    subjectV1: (v) => (v.php ? `${v.brand} e la falla di PHP` : `${v.brand} su Shopify?`),
    e1: (v) =>
      v.php
        ? [
            v.hello,
            `Ho guardato il sito di ${v.brand} e vedo che gira su ${v.plat || 'PHP'}. Il 21 ottobre il CERT dell’Unione Europea ha segnalato due falle critiche in PHP e l’unica soluzione è aggiornare il server. Non è colpa di nessuno, ma a ogni falla si ricomincia.`,
            'Lo avete già sistemato? Se vuoi ti mando una preview di come sarebbe il vostro eCommerce su Shopify, dove questo pensiero non c’è più 😁',
            'Se preferisci non ricevere altre mie email, basta dirmelo.',
          ]
        : [
            v.hello,
            `Ho guardato il sito di ${v.brand} e vedo che non siete su Shopify. Ti scrivo per questo, perché con l’AI oggi le opportunità per un eCommerce sono davvero tante e su Shopify si colgono molto più velocemente.`,
            'State già valutando qualcosa? Se vuoi ti mando una preview di cosa farei per potenziare il vostro eCommerce 😁',
            'Se preferisci non ricevere altre mie email, basta dirmelo.',
          ],
    e2: (v) => [
      v.hi,
      'ti riscrivo con un esempio concreto. Fino all’anno scorso cambiare piattaforma voleva dire mesi di lavoro e tanta paura per Google. Adesso con l’AI lo facciamo in 14 giorni, spostando prima quello che già funziona.',
      'Poi valuti tu e decidi tu. Ti mando una preview?',
    ],
    e3: (v) => [
      v.hi,
      `numeri alla mano, ti lascio un caso vero. ${v.caseStudy}`,
      `Non ho la palla magica e ogni store è diverso. Però ti posso dire passo passo cosa farei su ${v.brand}, se ti va.`,
    ],
    e4: (v) => [
      v.hi,
      'ti faccio una domanda diretta, così non ti disturbo per niente. È un tema di tempo, di budget o semplicemente non è il momento?',
      'Basta una parola, anche solo per capire se ha senso risentirci più avanti.',
    ],
    e5: (v) => [
      v.hi,
      'ultima email, promesso. Se per ora restate dove siete va benissimo, davvero.',
      `Se un giorno volete dare un’occhiata, qui c’è tutto, prezzo compreso ${v.landing}`,
      `Buon lavoro e in bocca al lupo per ${v.brand}!`,
    ],
    sign: 'Antonio',
  },
  en: {
    subject: (v) => (v.php ? `${v.brand} and the PHP flaw` : `${v.brand} and AI`),
    subjectV1: (v) => (v.php ? `${v.brand} and the PHP flaw` : `${v.brand} on Shopify?`),
    e1: (v) =>
      v.php
        ? [
            v.hello,
            `I had a look at the ${v.brand} site and I see it runs on ${v.plat || 'PHP'}. On 21 October the EU’s CERT flagged two critical flaws in PHP and the only fix is updating the server. It’s nobody’s fault, but with every flaw you start over.`,
            'Have you sorted it already? If you like I’ll send you a preview of your store on Shopify, where this stops being your worry 😁',
            'If you’d rather not hear from me again, just say so.',
          ]
        : [
            v.hello,
            `I had a look at the ${v.brand} site and I see you’re not on Shopify. That’s why I’m writing, the opportunities AI opens up for an eCommerce store today are huge and on Shopify you get to them much faster.`,
            'Are you already looking at something? If you like I’ll send you a preview of what I’d do to power up your store 😁',
            'If you’d rather not hear from me again, just say so.',
          ],
    e2: (v) => [
      v.hi,
      'writing again with a concrete example. Until last year changing platform meant months of work and a lot of fear about Google. Now with AI we do it in 14 days, moving first what already works.',
      'Then you weigh it up and you decide. Shall I send you a preview?',
    ],
    e3: (v) => [
      v.hi,
      `numbers in hand, here’s a real case. ${v.caseStudy}`,
      `I don’t have a crystal ball and every store is different. But I can tell you step by step what I’d do on ${v.brand}, if you like.`,
    ],
    e4: (v) => [
      v.hi,
      'a direct question, so I don’t bother you for nothing. Is it about time, budget, or just not the moment?',
      'One word is enough, even just to know if it makes sense to talk later on.',
    ],
    e5: (v) => [
      v.hi,
      'last email, promise. If you stay where you are for now that’s totally fine.',
      `If one day you want to take a look, everything is here, price included ${v.landing}`,
      `All the best and good luck with ${v.brand}!`,
    ],
    sign: 'Antonio',
  },
}

/**
 * Subject and plain text body of one step for one lead. Follow-ups reply in the same thread.
 * With `v3` (Antonio's approval in config.json) Italian follow-ups use the v3 texts.
 * @param {Record<string, any>} lead
 * @param {string} stepKey
 * @param {{ v3?: boolean, today?: string }} [opts] `today`: ISO date of the send (US copy version)
 */
export function render(lead, stepKey, { v3 = false, today = undefined } = {}) {
  if (lineOf(lead) === 'us') return renderUs(lead, /** @type {'e1' | 'e2'} */ (stepKey), undefined, undefined, today)
  // An it-cat thread (D-107) keeps its own texts and subject, whatever v3 says.
  if (lead.sequence?.version === ITCAT_VERSION) return renderItCat(lead, stepKey)
  const copy = COPY[lead.lang] || COPY.en
  const v = vars(lead)
  // A thread opened with the old subject keeps it, so the reply stays in the same conversation.
  // A thread opened with another version's subject keeps it, so the reply stays in the same conversation.
  const subject = stepKey !== 'e1' && lead.sequence?.version === 'v3' ? v3Subject(lead.brand) : stepKey !== 'e1' && lead.sequence?.version === 'v1' ? copy.subjectV1(v) : copy.subject(v)
  const rewritten = v3 && stepKey !== 'e1' && lead.lang === 'it' ? v3FollowUpBody(lead, stepKey) : null
  const body = rewritten || [...copy[stepKey](v), '', copy.sign].join('\n\n').replace(/\n\n\n\n/g, '\n\n')
  return { subject: stepKey === 'e1' ? subject : `Re: ${subject}`, body }
}

/** Thanksgiving and the day after: no US sends, day counts of the open threads unchanged. */
export const US_HOLIDAYS = ['2026-11-26', '2026-11-27']

/** Holidays of each line (Claudio, 2/12/2026): no sends, and follow-up day counts skip them. */
export const HOLIDAYS = /** @type {Record<string, string[]>} */ ({
  it: ['2026-12-08', '2026-12-25', '2027-01-01', '2027-01-06'],
  us: ['2026-12-25', '2027-01-01'],
})

const isWorkingDay = (d, line = 'it') => d.getUTCDay() !== 0 && d.getUTCDay() !== 6 && !HOLIDAYS[line].includes(d.toISOString().slice(0, 10))

/** ISO date `n` working days after `iso` (Mon-Fri). */
export function addWorkingDays(iso, n, line = 'it') {
  const d = new Date(`${iso}T12:00:00Z`)
  let added = 0
  while (added < n) {
    d.setUTCDate(d.getUTCDate() + 1)
    if (isWorkingDay(d, line)) added++
  }
  return d.toISOString().slice(0, 10)
}

/**
 * Next step due for a lead on `today`, or null. The sequence stops for good on a
 * reply, a bounce or an opt-out (sequence.stoppedAt), and runs only on working days.
 * A one-shot lead (sequence.oneShot) got a single hand-picked email: no follow-ups, replies still read.
 * With `approvedEnd` (D-110, Antonio 10/12/2026: the queue ends by that day) the steps left of a
 * thread must all fit by that day, one working day apart at least. A step whose own day is too
 * late comes forward: 2 working days after the previous email, or sooner if the rest would not
 * fit, never on the day of the previous one. It carries `early` and the date it is due (`due`).
 * Every follow-up then carries `by`, its last possible day, so the run can send the most urgent first.
 * @param {Record<string, any>} lead
 * @param {string} today ISO date
 * @param {{ approvedEnd?: string | null }} [opts]
 */
export function dueStep(lead, today, { approvedEnd = null } = {}) {
  if (lead.segment !== 'target' || lead.sequence.stoppedAt || lead.sequence.oneShot) return null
  if (!isWorkingDay(new Date(`${today}T12:00:00Z`), lineOf(lead))) return null
  // US line: nothing on US holidays (Thanksgiving and the day after, 2026)
  if (lineOf(lead) === 'us' && US_HOLIDAYS.includes(today)) return null
  const next = stepsOf(lead)[lead.sequence.sent.length]
  if (!next) return null
  // A us1 first email starts only with its finding, written by Ada before the lead enters
  // the queue; us2 (from US2_FROM, D-107) needs none.
  if (next.day === 0 && lineOf(lead) === 'us' && !lead.finding && usVersionOn(today) === 'us1') return null
  if (next.day === 0) return next
  const first = lead.sequence.sent[0].date
  const line = lineOf(lead)
  const due = addWorkingDays(first, next.day, line)
  // Latest day for this step so that the steps after it still fit, one working day apart.
  const left = stepsOf(lead).length - lead.sequence.sent.length
  const deadline = approvedEnd ? subtractWorkingDays(approvedEnd, left - 1, line) : null
  if (!deadline) return due <= today ? next : null
  // `by`: the last day it can go. The run sends the follow-ups with the nearest one first.
  if (due <= deadline) return due <= today ? { ...next, by: deadline } : null
  const last = lead.sequence.sent.at(-1).date
  if (last >= today) return null // never two emails of a thread on one day
  const soonest = addWorkingDays(last, 1, line)
  const wanted = addWorkingDays(last, 2, line)
  const early = [soonest, wanted < deadline ? wanted : deadline].sort().at(-1)
  return early <= today ? { ...next, early: true, due: early, by: deadline } : null
}

/** ISO date `n` working days before `iso` (`iso` itself when n is 0). */
export function subtractWorkingDays(iso, n, line = 'it') {
  const d = new Date(`${iso}T12:00:00Z`)
  let taken = 0
  while (taken < n) {
    d.setUTCDate(d.getUTCDate() - 1)
    if (isWorkingDay(d, line)) taken++
  }
  return d.toISOString().slice(0, 10)
}

/** ISO date a step was due: follow-ups go out oldest first. */
export const dueDate = (lead, step) => step.due || addWorkingDays(lead.sequence.sent[0].date, step.day, lineOf(lead))
