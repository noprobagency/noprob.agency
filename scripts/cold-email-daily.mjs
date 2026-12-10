#!/usr/bin/env node
// Daily engine of the direct cold email channel (no AI). Mon-Fri via launchd
// (agency.noprob.cold-email). In order:
//   1. reads every running thread: a reply or a bounce stops the sequence for good
//      (a reply moves the lead to `warm` and stops everyone else of that store, a bounce
//      moves it to `suppressed`); out of office does not
//   2. skips domains that Gojiberry is working (read only) and anyone in the shared
//      opt-out list docs/cold/suppressed.txt; appends who said no here to that list
//   3. sends the emails due today, follow-ups first, within each mailbox's budget
//      (antonio@, plus config.mailboxes such as hello@: a lead keeps the mailbox of its first email)
//      (antonio@ max 55 a day across Gojiberry, this channel and manual emails:
//      already sent today, what Ada's Gojiberry campaign still plans to send today and a
//      manual reserve are subtracted); dailyCap limits only
//      new first emails; random gap between sends; only an approved SEQUENCE_VERSION is sent
//   4. one line in cold-email/data/log.md, then the CRM export (+ push)
// State is saved after every send. Lead data stays in cold-email/data/ (gitignored).
//
// Config cold-email/data/config.json:
//   { "approved": "v1", "dailyCap": 10, "mailboxMax": 55, "manualReserve": 10,
//     "gapSeconds": [40, 120], "crmPath": "cold-email/data/crm" }
// A first email never goes to a store Antonio wrote to by hand in the last 60 days.
// --until 18:30 spreads the sends evenly until that time (Europe/Rome, the
// recipients' clock), each gap varied by ±40%; without it, gapSeconds applies.
// Usage: node scripts/cold-email-daily.mjs [--dry] [--cap 5] [--until 18:30]

import { execFileSync, spawn } from 'node:child_process'
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { SENDER, SendDeferred, accessToken, buildRaw, gmail, lastReplyText, messageId, sendOnce, threadOutcome } from '../lib/cold-email/gmail.mjs'
import { isBareNo } from '../lib/cold/optout.mjs'
import { fetchPlatform } from '../lib/cold/fetch-platform.mjs'
import { cleanCompany } from '../lib/cold-email/approve.mjs'
import { importUsRows, lotDone, mtimeOf, outOfTarget, readImported, readLot, releaseNoHook, saveImported, usLotFiles } from '../lib/cold-email/us-lots.mjs'
import { pool } from '../lib/cold/fetch-platform.mjs'
import { gojiberryDomains, gojiberryOn, gojiberryQueuedToday, gojiberryRemaining, loadGojiberryDomains, saveGojiberryDomains } from '../lib/cold-email/gojiberry.mjs'
import { domainOf, excludeDomains } from '../lib/cold-email/leads.mjs'
import { readInbound } from '../lib/cold-email/inbound.mjs'
import { stillQueued } from '../lib/cold-email/review.mjs'
import { applyOutcome, isWatched } from '../lib/cold-email/replies.mjs'
import { appendSuppressed, applySuppressed, readSuppressed, refusals } from '../lib/cold-email/suppression.mjs'
import { publishTaken, takenBody } from '../lib/cold-email/taken.mjs'
import { SEQUENCE_VERSION, dueDate, dueStep, followUpCap, lineOf, orderFirsts, render } from '../lib/cold-email/sequence.mjs'
import { US_VERSION, US_ZONE, usHours, usReady, usVersionOn } from '../lib/cold-email/sequence-us.mjs'
import { ITCAT_VERSION, nextArm, renderItCat } from '../lib/cold-email/sequence-itcat.mjs'
import { V3_VERSION, canMeasure, fewestTriesFirst, isLastFirstsRun, measureDato, pagespeedKey, renderV3First, v3FollowUpBody } from '../lib/cold-email/sequence-v3.mjs'

const DIR = 'cold-email/data'
const LEADS = `${DIR}/leads.json`
const CONFIG = `${DIR}/config.json`
const LOG = `${DIR}/log.md`

const args = process.argv.slice(2)
const dry = args.includes('--dry')
const config = { approved: null, dailyCap: 10, mailboxMax: 55, manualReserve: 10, adaCampaign: 45702, adaEmailsLive: false, gapSeconds: [40, 120], crmPath: `${DIR}/crm`, ...(existsSync(CONFIG) ? JSON.parse(readFileSync(CONFIG, 'utf8')) : {}) }
const cap = args.includes('--cap') ? Number(args[args.indexOf('--cap') + 1]) : config.dailyCap
// In the cloud (crm-noprobagency, GitHub Actions) the day is split in hourly runs:
// --slots N sends this run's share of what is left (N runs left today, this one included),
// --gap a,b sets the pause between emails, COLD_CRM_PATH points at the CRM checkout.
const slots = args.includes('--slots') ? Math.max(1, Number(args[args.indexOf('--slots') + 1])) : 1
if (args.includes('--gap')) config.gapSeconds = args[args.indexOf('--gap') + 1].split(',').map(Number)
if (process.env.COLD_CRM_PATH) config.crmPath = process.env.COLD_CRM_PATH
// Keep the Mac awake while this run lives (launchd starts node directly: a job whose
// program is /usr/bin/caffeinate fails to spawn).
if (!dry && process.platform === 'darwin') spawn('caffeinate', ['-i', '-w', String(process.pid)], { detached: true, stdio: 'ignore' }).unref()

const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Lisbon' })
const until = args.includes('--until') ? args[args.indexOf('--until') + 1] : null

/** Minutes left until HH:MM on the recipients' clock (Europe/Rome, or New York for the US line with --until-zone us). */
function minutesUntil(hhmm) {
  const zone = args.includes('--until-zone') && args[args.indexOf('--until-zone') + 1] === 'us' ? US_ZONE : 'Europe/Rome'
  const [h, m] = new Date().toLocaleTimeString('en-GB', { timeZone: zone, hour12: false }).split(':').map(Number)
  const [eh, em] = hhmm.split(':').map(Number)
  return eh * 60 + em - (h * 60 + m)
}

const db = JSON.parse(readFileSync(LEADS, 'utf8'))
const save = () => {
  if (!dry) writeFileSync(LEADS, JSON.stringify({ ...db, updatedAt: new Date().toISOString() }, null, 2))
}
const stats = { shopify: 0, v3: 0, itcat: 0, control: 0, deferred: 0, replies: 0, optouts: 0, bounces: 0, inbound: 0, excluded: { reply: 0, optout: 0 }, sendDeferred: 0, recovered: 0, sent: { e1: 0, e2: 0, e3: 0, e4: 0, e5: 0 }, skipped: 0, recent: 0 }

// Mailboxes: antonio@ always, plus config.mailboxes (e.g. hello@ with its own Keychain token).
// Every lead keeps the mailbox of its first email (sequence.mailbox, antonio@ when unset):
// its follow-ups and replies stay in that thread. New first emails go where there is room.
const MAILBOXES = [
  { key: 'antonio', email: SENDER.email, max: config.mailboxMax, reserve: config.manualReserve },
  ...(config.mailboxes || []).map((m) => ({ reserve: 0, ...m })),
]
// A dry run works without Gmail too: it only lists what would be sent.
for (const m of MAILBOXES) {
  m.api = await accessToken(m.token).then(
    (t) => gmail(t, { entry: m.token }),
    (err) => {
      if (!dry && m.key === 'antonio') throw err
      console.error(`${m.email}: ${err.message}: casella saltata`)
      return null
    },
  )
}
const boxOf = (lead) => MAILBOXES.find((m) => m.key === (lead.sequence.mailbox || 'antonio'))

// 1. Replies and bounces on running threads
/** Leads whose thread could not be read in this run: they get nothing until it is read. */
const unread = new Set()
for (const lead of db.leads) {
  const seq = lead.sequence
  const box = boxOf(lead)
  if (!box?.api) continue
  // Running sequences, warm leads and the stores excluded as non-B2C after our first email
  // (D-109): nothing more goes out to the last ones, but a no or a reply is still recorded.
  if (!isWatched(lead)) continue
  let outcome = null
  try {
    outcome = threadOutcome(await box.api.thread(seq.threadId))
    if (outcome === 'reply' || outcome === 'optout') {
      const full = await box.api.threadFull(seq.threadId)
      outcome = threadOutcome(full)
      // After the v3 e4 ("Sapete da quale pagina...?") a bare "no" answers the question: Antonio reads it.
      const lastSent = seq.sent.at(-1)
      if (outcome === 'optout' && lastSent?.step === 'e4' && lastSent.copy === V3_VERSION && isBareNo(lastReplyText(full))) outcome = 'reply'
    }
  } catch (err) {
    // Thread not readable even after the retries: nothing goes to this lead in this run, it may have answered.
    console.error(`thread ${seq.threadId}: ${err.message.split('\n')[0]}`)
    unread.add(lead)
    continue
  }
  const done = applyOutcome(db.leads, lead, outcome, today)
  if (!done) continue
  if (done.outcome === 'reply') stats.replies++
  else if (done.outcome === 'optout') stats.optouts++ // to docs/cold/suppressed.txt below, with every other refusal
  else stats.bounces++
  if (done.excluded && done.outcome !== 'bounce') stats.excluded[done.outcome]++
}
// 1b. Replies sent as a new email, outside the sequence thread, matched by sender address.
// Reading them never stops the run.
for (const m of MAILBOXES) {
  if (!m.api) continue
  try {
    for (const { lead, outcome } of await readInbound(m.api, db.leads)) {
      const done = applyOutcome(db.leads, lead, outcome, today)
      if (!done) continue
      if (done.outcome === 'reply') stats.replies++
      else stats.optouts++
      stats.inbound++
      if (done.excluded) stats.excluded[done.outcome]++
    }
  } catch (err) {
    console.error(`${m.email}: posta in arrivo non letta: ${err.message.split('\n')[0]}`)
  }
}
save()

// 2. Gojiberry domains, read only (until config.gojiberryUntil). A Gojiberry error never stops this run.
const gojiberry = gojiberryOn(config, today)
// Off or failing, the last list saved still keeps its stores out.
let inGojiberry = null
if (gojiberry) {
  try {
    inGojiberry = await gojiberryDomains()
    if (!dry) saveGojiberryDomains(inGojiberry)
  } catch (err) {
    console.error(`Gojiberry check failed, last saved list used: ${err.message}`)
  }
}
db.leads = excludeDomains(db.leads, inGojiberry || loadGojiberryDomains(), 'in Gojiberry')

// Shared opt-out list: the file wins over any sequence, our refusals go in.
db.leads = applySuppressed(db.leads, readSuppressed())
if (!dry) appendSuppressed(refusals(db.leads), 'no / opt-out')
save()

let note = ''
if (stats.inbound) note += ` · arrivate fuori dal thread ${stats.inbound}`
if (stats.excluded.reply || stats.excluded.optout) note += ` · da esclusi non-B2C: risposte ${stats.excluded.reply}, no ${stats.excluded.optout}`
// 2b. US batches finished by Ada's finding script go into leads.json (this run owns it).
// Mac only: the sites are checked live, and datacenter addresses are often blocked.
// With us2 approved (D-107) no finding is needed: batches go in as they are, and the leads
// held only for a missing finding go back to the queue (they start on the day us2 starts).
const hookRequired = config.approvedUs !== 'us2'
if (!hookRequired) {
  const back = releaseNoHook(db)
  if (back) note += ` · USA senza aggancio rimessi in coda ${back}`
}
if (!process.env.CI) {
  const imported = readImported()
  for (const file of usLotFiles()) {
    const rows = readLot(file)
    if (!lotDone(rows, { hookRequired }) || imported[file] === mtimeOf(file)) continue
    const live = await pool([...new Set(rows.map((r) => `https://${domainOf(r.domain)}`))], 12, (u) => fetchPlatform(u))
    const n = importUsRows(db, rows, { suppressed: [...readSuppressed()].map((s) => String(s).toLowerCase()), gojiberry: new Set([...loadGojiberryDomains()].map(domainOf)), live, lcpApproved: config.usLcpApproved === true, clean: cleanCompany, excluded: outOfTarget(), hookRequired })
    note += ` · lotto USA ${file.split('/').pop()} (nuovi ${n.added}, aggiornati ${n.updated}, pronti ${n.ready}, LCP in attesa ${n.lcpWaiting})`
    if (!dry) {
      imported[file] = mtimeOf(file)
      saveImported(imported)
    }
  }
  save()
}

// 3. Sends, within each mailbox's budget
const pageKey = pagespeedKey()
let datoErrors = 0
let datoMs = 0
// The mailbox budget covers every email; dailyCap limits only new first emails, so
// follow-ups keep their days even when a big batch reaches the same step together.
// Ada's campaign sends from antonio@ too (from 9:00, up to its warm-up limit): the
// emails it has queued for today are kept free, the rest of the mailbox is ours.
// A mailbox with a Gojiberry campaign of its own (hello@, until its follow-ups end) keeps
// that campaign's queue for today free.
for (const m of MAILBOXES) {
  m.sentToday = m.api ? ((await m.api.search(`in:sent after:${today.replaceAll('-', '/')}`)).messages || []).length : 0
  if (m.key === 'antonio' && !gojiberry) {
    m.gojiberry = 0
  } else if (m.key === 'antonio') {
    const ada = await gojiberryRemaining(SENDER.email, config.adaCampaign, { live: config.adaEmailsLive }).catch((err) => {
      console.error(`Gojiberry seat check failed, 25 kept free: ${err.message}`)
      return { reserve: 25, live: config.adaEmailsLive }
    })
    m.gojiberry = ada.reserve
    if (ada.live && !config.adaEmailsLive && !dry) {
      const saved = JSON.parse(readFileSync(CONFIG, 'utf8'))
      writeFileSync(CONFIG, `${JSON.stringify({ ...saved, adaEmailsLive: true }, null, 2)}\n`)
      note += ' · Ada ha email in coda: da oggi le riservo fino a 25 al giorno'
    }
  } else {
    m.gojiberry =
      gojiberry && m.gojiberryCampaign
        ? await gojiberryQueuedToday(m.email, m.gojiberryCampaign).catch((err) => {
            console.error(`${m.email}: Gojiberry check failed, 25 kept free: ${err.message}`)
            return 25
          })
        : 0
  }
  m.room = m.api ? Math.max(0, m.max - m.reserve - m.sentToday - m.gojiberry) : 0
  m.sent = 0
}
// Each line sends only its approved copy: Italy (SEQUENCE_VERSION) and USA (US_VERSION).
// US emails go out only in New York working hours (the afternoon runs of the Mac).
const usApproved = usReady() && config.approvedUs === US_VERSION
// D-107: half of the new Italian first emails of each mailbox get it-cat, the other half
// the current copy (control). On only with config.approvedItCat, set after the seed test.
const itCatOn = config.approvedItCat === ITCAT_VERSION
const approved = { it: config.approved === SEQUENCE_VERSION, us: usApproved && usHours() }
if (!approved.it) note += ` · Italia ferma (sequenza ${SEQUENCE_VERSION} non approvata)`
if (!usApproved && db.leads.some((l) => lineOf(l) === 'us' && l.segment === 'target')) note += ` · USA ferma (sequenza ${US_VERSION} non approvata)`
if (approved.it || approved.us) {
  const priority = (l) => (l.sequence.sent.length ? 0 : l.php ? 1 : ['woocommerce', 'magento', 'prestashop', 'shopware', 'wordpress'].includes(l.platform) ? 2 : 3)
  const due = db.leads
    .map((lead) => ({ lead, step: dueStep(lead, today, { approvedEnd: config.approvedEnd || null }) }))
    .filter((d) => d.step && approved[lineOf(d.lead)])
    // The v2 e3 names two clients, against the rule (revision of 15/11): it waits until the
    // rewritten v3 follow-ups are on (approvedV3), which have no names.
    .filter((d) => !(d.step.key === 'e3' && lineOf(d.lead) === 'it' && ![V3_VERSION, ITCAT_VERSION].includes(d.lead.sequence.version) && !(config.approvedV3 === V3_VERSION && d.lead.lang === 'it')))
    // Follow-ups oldest first; with a queue end date (approvedEnd) the ones with the nearest last day first.
    .sort((a, b) => priority(a.lead) - priority(b.lead) || (a.step.key === 'e1' ? 0 : (a.step.by || dueDate(a.lead, a.step)).localeCompare(b.step.by || dueDate(b.lead, b.step)) || dueDate(a.lead, a.step).localeCompare(dueDate(b.lead, b.step))))
  // Follow-ups first; then first emails of Italy and USA in turns, so both lines start every day.
  // In New York hours US first emails go first (D-102), and so do US follow-ups: they can
  // go out only in those runs, while Italian ones have the morning runs too. Before (25/11)
  // the older Italian backlog took the follow-up half of every afternoon run: 4 US e2 on 150.
  const usFollowUpFirst = (d) => (approved.us && lineOf(d.lead) === 'us' ? 0 : 1)
  const followUpsDue = due.filter((d) => d.step.key !== 'e1').sort((a, b) => usFollowUpFirst(a) - usFollowUpFirst(b))
  due.splice(0, due.length, ...followUpsDue, ...orderFirsts(fewestTriesFirst(due.filter((d) => d.step.key === 'e1')), { usFirst: approved.us }))

  // At most one first email per store a day, even with several people of the same store.
  const storesToday = new Set(db.leads.filter((l) => l.sequence.sent.some((x) => x.step === 'e1' && x.date === today)).map((l) => l.domain))
  const followUps = due.filter((d) => d.step.key !== 'e1').length
  // First emails already sent today (an earlier hourly run) count against dailyCap.
  const firstsToday = db.leads.filter((l) => l.sequence.sent.some((x) => x.step === 'e1' && x.date === today)).length
  const capLeft = Math.max(0, cap - firstsToday)
  const wanted = followUps + Math.min(capLeft, due.length - followUps)
  const room = MAILBOXES.reduce((n, m) => n + m.room, 0)
  // Each mailbox sends its own share of the day in this run, so both send all day long.
  for (const m of MAILBOXES) m.run = Math.ceil(m.room / slots)
  // D-102: with first emails waiting, follow-ups take at most half of each mailbox's run;
  // the ones over that wait until after the first emails, so a free slot is never lost.
  const firstsWaiting = capLeft > 0 && due.length > followUps
  // Only then a store that cannot be measured gets the v2 first email instead of waiting.
  const lastFirstsRun = isLastFirstsRun({ slots, waiting: due.filter((d) => d.step.key === 'e1' && lineOf(d.lead) === 'it').length, capLeft: Math.min(capLeft, MAILBOXES.reduce((n, m) => n + m.run, 0)) })
  for (const m of MAILBOXES) Object.assign(m, { fuCap: followUpCap(m.run, firstsWaiting), fu: 0 })
  /** @type {{lead: any, step: any, late?: boolean}[]} */
  const order = [...due]
  const left = () => MAILBOXES.reduce((n, m) => n + Math.max(0, m.run - m.sent), 0)
  if (room < wanted) note += ` · budget ${MAILBOXES.map((m) => `${m.email.split('@')[0]}@ ${m.room} (già inviate oggi ${m.sentToday}, riservate a Gojiberry ${m.gojiberry})`).join(', ')}`
  let sent = 0
  let firsts = 0
  for (let i = 0; i < order.length; i++) {
    const { lead, step, late } = order[i]
    if (!left()) break
    // A follow-up stays in its thread's mailbox; a first email takes the mailbox with most room.
    const m = step.key === 'e1' ? MAILBOXES.filter((x) => x.run > x.sent).sort((a, b) => b.run - b.sent - (a.run - a.sent))[0] : boxOf(lead)
    if (!m || m.sent >= m.run) continue
    if (step.key !== 'e1' && !late && m.fu >= m.fuCap) {
      order.push({ lead, step, late: true })
      continue
    }
    if (step.key === 'e1' && (firsts >= capLeft || storesToday.has(lead.domain))) continue
    if (unread.has(lead)) continue
    // A control store still to measure, with no measuring left in this run: skipped before any check.
    if (step.key === 'e1' && lead.sequence.arm === 'control' && !lead.datoAt && !lastFirstsRun && config.approvedV3 === V3_VERSION && !canMeasure({ errors: datoErrors, spentMs: datoMs })) {
      stats.deferred++
      continue
    }
    // Never a first email to a store Antonio wrote to by hand in the last 60 days, from any mailbox.
    if (step.key === 'e1') {
      let recent = false
      try {
        for (const x of MAILBOXES) if (x.api && (await x.api.search(`in:sent to:(${lead.email} OR ${lead.domain}) newer_than:60d`)).messages?.length) recent = true
      } catch (err) {
        console.error(`${lead.domain}: check of hand-written emails failed, first email on a later run: ${err.message.split('\n')[0]}`)
        stats.sendDeferred++
        continue
      }
      if (recent) {
        Object.assign(lead, { segment: 'review', reason: 'contacted by hand in the last 60 days' })
        stats.recent++
        continue
      }
    }
    // Italy v3 (D-100): a first email opens with one fact about the homepage when a rule fires;
    // otherwise the lead keeps the v2 first email. Measured once, saved on the lead.
    // A store can move to Shopify while in sequence: checked live before every email, it goes to the Shopify reserve.
    const live = await fetchPlatform(`https://${lead.domain}`).catch(() => null)
    if (live?.platform === 'shopify') {
      Object.assign(lead, { segment: 'shopify', reason: 'on Shopify', platform: 'shopify' })
      stats.shopify++
      continue
    }
    // First emails carry the company name as a person writes it (no SRL, no caps).
    if (step.key === 'e1') lead.brand = cleanCompany(lead.brand)
    // D-107 test: the arm of this first email, balanced inside its mailbox. it-cat needs no measure.
    // The arm is kept when the lead waits for its measure, so failing stores never drift to it-cat.
    const arm = step.key === 'e1' && itCatOn && lineOf(lead) === 'it' && lead.lang === 'it' ? lead.sequence.arm || nextArm(db.leads, m.key) : null
    const itcat = arm === 'it-cat' ? renderItCat(lead, 'e1') : null
    let v3 = null
    if (!itcat && step.key === 'e1' && lineOf(lead) === 'it' && config.approvedV3 === V3_VERSION) {
      if (!lead.datoAt) {
        /** @type {Awaited<ReturnType<typeof measureDato>>} */
        let dato = { error: 'budget' }
        if (canMeasure({ errors: datoErrors, spentMs: datoMs })) {
          const t0 = Date.now()
          dato = await measureDato(lead.domain, pageKey).catch((err) => {
            console.error(`dato ${lead.domain}: ${err.message}`)
            return { error: 'exception' }
          })
          datoMs += Date.now() - t0
          if (dato && 'error' in dato) {
            lead.datoTries = (lead.datoTries || 0) + 1
            if (dato.error !== 'site') datoErrors++ // 3 in a row: PageSpeed is down, no more measures in this run
          } else datoErrors = 0
        }
        if (dato && 'error' in dato) {
          // Not measured: the lead keeps its arm and waits for the next runs, v2 only at the very end.
          if (!lastFirstsRun) {
            if (arm) Object.assign(lead.sequence, { arm, mailbox: m.key })
            stats.deferred++
            continue
          }
        } else {
          const ok = dato && 'frase' in dato ? dato : null
          Object.assign(lead, { dato: ok?.frase || null, datoRule: ok?.rule || 'none', datoAt: new Date().toISOString() })
        }
      }
      if (lead.dato) v3 = renderV3First(lead, lead.dato)
    }
    const copyV3 = Boolean(v3) || (step.key !== 'e1' && lineOf(lead) === 'it' && lead.lang === 'it' && lead.sequence.version !== ITCAT_VERSION && config.approvedV3 === V3_VERSION && Boolean(v3FollowUpBody(lead, step.key)))
    const { subject, body } = itcat || v3 || render(lead, step.key, { v3: config.approvedV3 === V3_VERSION, today })
    if (dry) {
      console.log(`[dry] ${m.email.split('@')[0]}@ ${step.key}${arm ? ` ${arm}` : ''} -> ${lead.email} · ${subject}`)
      if (v3) stats.v3++
      // The arm counts for the balance in this dry run too (nothing is saved).
      if (arm) {
        Object.assign(lead.sequence, { arm, mailbox: m.key })
        stats[arm === 'it-cat' ? 'itcat' : 'control']++
      }
      if (step.key === 'e1') {
        storesToday.add(lead.domain)
        firsts++
      }
      stats.sent[step.key]++
      if (step.key !== 'e1') m.fu++
      m.sent++
      sent++
      continue
    }
    const seq = lead.sequence
    /** @type {{ id: string, threadId: string, recovered?: boolean }} */
    let res
    try {
      res = await sendOnce(m.api, { raw: buildRaw({ to: lead.email, subject, body, inReplyTo: seq.messageId, from: m.email }), threadId: seq.threadId, to: lead.email, subject })
    } catch (err) {
      if (!(err instanceof SendDeferred)) throw err
      console.error(`${lead.domain} ${step.key}: ${err.message}`)
      stats.sendDeferred++
      continue // nothing recorded: the email goes out on a later run, once
    }
    if (res.recovered) stats.recovered++
    if (step.key === 'e1') {
      seq.threadId = res.threadId
      seq.version = lineOf(lead) === 'us' ? usVersionOn(today) : itcat ? ITCAT_VERSION : v3 ? V3_VERSION : SEQUENCE_VERSION
      if (v3) stats.v3++
      seq.mailbox = m.key
      if (arm) {
        seq.arm = arm
        stats[arm === 'it-cat' ? 'itcat' : 'control']++
      }
    }
    seq.sent.push({ step: step.key, date: today, id: res.id, ...(copyV3 ? { copy: V3_VERSION } : {}) })
    if (step.key === 'e1') {
      storesToday.add(lead.domain)
      firsts++
    }
    stats.sent[step.key]++
    if (step.key !== 'e1') m.fu++
    m.sent++
    sent++
    save()
    // The Message-ID threads the follow-ups; read after the send is saved, so a failed read never loses it.
    if (step.key === 'e1' && !seq.messageId) {
      try {
        seq.messageId = messageId(await m.api.thread(res.threadId))
        save()
      } catch (err) {
        console.error(`${lead.domain}: Message-ID not read, follow-ups stay in the thread anyway: ${err.message.split('\n')[0]}`)
      }
    }
    if (left()) {
      const [min, max] = config.gapSeconds
      const minutes = until ? minutesUntil(until) : 0
      const seconds = minutes > 0 ? ((minutes * 60) / left()) * (0.6 + Math.random() * 0.8) : min + Math.random() * (max - min)
      await new Promise((r) => setTimeout(r, seconds * 1000))
    }
  }
  stats.skipped = Math.max(0, due.length - stats.recent - sent)
  if (stats.v3) note += ` · prime v3 ${stats.v3}`
  if (unread.size) note += ` · thread non letti (nessun invio a loro) ${unread.size}`
  if (stats.sendDeferred) note += ` · invii rimandati (errore Gmail) ${stats.sendDeferred}`
  if (stats.recovered) note += ` · invii trovati già partiti dopo un errore ${stats.recovered}`
  if (stats.deferred) note += ` · prime rinviate (sito da misurare) ${stats.deferred}`
  if (stats.itcat || stats.control) note += ` · test it-cat ${stats.itcat}, controllo ${stats.control}`
  if (stats.shopify) note += ` · passati a Shopify ${stats.shopify}`
  if (MAILBOXES.length > 1) note += ` · per casella ${MAILBOXES.map((m) => `${m.email.split('@')[0]}@ ${m.sent}`).join(', ')}`
  save()
}

// D-110: the review starts when nothing is left to send. Said in the log line of every run from then on.
if (!stillQueued(db.leads).length) note += ' · coda finita: nessuna email ancora da mandare'
// 4. Log and CRM
const total = Object.values(stats.sent).reduce((a, b) => a + b, 0)
const line = `- ${new Date().toISOString().slice(0, 16).replace('T', ' ')}${dry ? ' (dry)' : ''} · inviate ${total} (${Object.entries(stats.sent).filter(([, n]) => n).map(([k, n]) => `${k} ${n}`).join(', ') || 'nessuna'}) · rinviate ${stats.skipped} · saltate (scritte a mano) ${stats.recent} · risposte ${stats.replies} · opt-out ${stats.optouts} · bounce ${stats.bounces}${note}\n`
if (!dry) {
  appendFileSync(LOG, line)
  // The night review of Dante in the cloud reads today's stores and opt-outs from here.
  publishTaken(takenBody(db.leads.filter((l) => l.segment !== 'shopify').map((l) => l.domain), readSuppressed()))
  if (existsSync(config.crmPath)) execFileSync('node', ['scripts/cold-email-crm.mjs', config.crmPath, '--push'], { stdio: 'inherit' })
  // The CRM's single store registry (Claudio's) is rebuilt after every export; a failure
  // there never stops this run.
  if (existsSync(config.crmPath)) {
    try {
      execFileSync('node', ['scripts/crm-registry.mjs', config.crmPath, ...(gojiberry ? ['--gojiberry'] : []), '--push'], { stdio: 'inherit' })
    } catch (err) {
      console.error(`CRM registry not rebuilt: ${err.message.split('\n')[0]}`)
    }
  }
}
process.stdout.write(line)
