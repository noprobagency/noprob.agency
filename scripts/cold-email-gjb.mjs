#!/usr/bin/env node
// Daily review of the Gojiberry email agent's leads (Dante: agent 41228, list 65682,
// campaign 46398, 3 emails from hello@noprob.agency). No AI. Review Mode is on in
// Gojiberry, so nothing is sent (and no email lookup credit is spent) before this
// approves a lead. For every new lead in the list:
//   0. opt-out sweep on Dante's list (replies with a no, unsubscribes, shared file)
//   1. store already on Shopify  -> moved to the Shopify side list (64769), kept for later
//   2. store already worked by the LinkedIn campaign (63200, 64866), by the direct
//      channel (cold-email/data/leads.json) or in docs/cold/suppressed.txt -> rejected
//   3. one person per store; new approvals a day = hello@'s daily limit minus the emails
//      Gojiberry already has queued for today (follow-ups and approved leads not started),
//      so hello@ sends its full limit every day
//   4. leads that pass when Dante is full go to the direct channel (antonio@, 5 emails):
//      Gojiberry finds the email (1 credit when found), the contact moves to list 66757
//      (out of Dante) and the lead lands in cold-email/data/leads.json, until the direct
//      channel has `directPool` (config.json, default 55) first emails waiting
// One line in cold-email/data/log.md; leads left for a human in cold-email/data/gjb-state.json.
//
// Two places run it. GitHub Actions at night (COLD_CLOUD=1, .github/workflows/cold-dante.yml):
// Dante's approvals only, before the 9:00 launch, with the Mac's direct domains and
// opt-outs read as hashes from COLD_TAKEN; no sweep, no direct channel, no CRM; aggregate
// numbers only in the public logs. The Mac at 8:30: everything, so Dante is already full
// and the leads left go to the direct channel; it also publishes COLD_TAKEN.
// Mon-Fri 8:30 via launchd (agency.noprob.cold-email-gjb), before the 9:00 campaign launch.
//
// Usage: node scripts/cold-email-gjb.mjs [--dry]

import { execFileSync } from 'node:child_process'
import { GIT_TIMEOUT_MS, pushWithRetry } from '../lib/cold/git-sync.mjs'
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fetchPlatform, pool } from '../lib/cold/fetch-platform.mjs'
import { normaliseUrl } from '../lib/cold/detect-platform.mjs'
import { LISTS, api as gojiberryApi, listContacts as gojiberryList } from '../lib/cold/gojiberry.mjs'
import { gojiberryOn, loadGojiberryDomains } from '../lib/cold-email/gojiberry.mjs'
import { optoutSweep } from '../lib/cold/sweep.mjs'
import { cleanCompany, review, storeVerdict } from '../lib/cold-email/approve.mjs'
import { storeCheck } from '../lib/cold/store-check.mjs'
import { DAMIANO, FEED, directTake, gateImport, helloPayload, helloTake, pickQueue, readyItaly } from '../lib/cold-email/damiano.mjs'
import { danteLead } from '../lib/cold-email/dante.mjs'
import { domainOf, fromDamiano, fromGojiberry } from '../lib/cold-email/leads.mjs'
import { readSuppressed } from '../lib/cold-email/suppression.mjs'
import { publishTaken, takenBody, takenSet } from '../lib/cold-email/taken.mjs'

// The mailbox is found by address: reconnecting it in Gojiberry gives it a new seat id.
const DANTE = { list: 65682, campaign: 46398, mailbox: 'hello@noprob.agency' }
const DIRECT = { list: 66757, leads: 'cold-email/data/leads.json', config: 'cold-email/data/config.json' }
const cloud = process.env.COLD_CLOUD === '1'
const STATE = process.env.COLD_STATE || 'cold-email/data/gjb-state.json'
const LOG = process.env.COLD_LOG || 'cold-email/data/log.md'
const dry = process.argv.includes('--dry')

// Gojiberry until config.gojiberryUntil; after that, and whenever it fails, the run skips
// it and still moves Damiano's leads to the direct channel (D-93).
const gojiberry = gojiberryOn(existsSync(DIRECT.config) ? JSON.parse(readFileSync(DIRECT.config, 'utf8')) : {}, new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Lisbon' }))
let gojiberryDown = !gojiberry
/** @template T @param {() => Promise<T>} fn @param {T} fallback @returns {Promise<T>} */
async function gj(fn, fallback) {
  if (gojiberryDown) return fallback
  try {
    return await fn()
  } catch (err) {
    console.error(`Gojiberry skipped from here on: ${err.message.split('\n')[0]}`)
    gojiberryDown = true
    return fallback
  }
}
/** @param {string} method @param {string} path @param {any} [body] */
const api = (method, path, body) => gj(() => gojiberryApi(method, path, body), null)
/** @param {number} listId */
const listContacts = (listId) => gj(() => gojiberryList(listId), [])

const state = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : { processed: [], held: [] }
const processed = new Set(state.processed)
const held = new Map((state.held || []).map((h) => [h.id, h]))

// Opt-outs first: anyone who replied no (or unsubscribed) on Dante's list is excluded and
// lands in docs/cold/suppressed.txt, the same sweep Ada runs hourly on her lists.
const sweep = cloud ? { excluded: 0, startedAt: state.lastSweep } : await gj(() => optoutSweep({ lists: [DANTE.list], since: state.lastSweep, dry }), { excluded: 0, startedAt: state.lastSweep })

// Stores another channel already has
const websites = async (listId) => (await listContacts(listId)).map((c) => domainOf(normaliseUrl(c.website))).filter(Boolean)
const linkedin = new Set([...(await websites(LISTS.en)), ...(await websites(LISTS.it))])
const db = existsSync(DIRECT.leads) ? JSON.parse(readFileSync(DIRECT.leads, 'utf8')) : { leads: [] }
const direct = new Set(db.leads.filter((l) => l.segment !== 'shopify').map((l) => l.domain))
const suppressed = readSuppressed()
if (cloud && !process.env.COLD_TAKEN) throw new Error('COLD_TAKEN missing: the Mac publishes it, no approvals without it')
const fromMac = cloud ? takenSet(process.env.COLD_TAKEN) : null
const taken = { linkedin, direct: fromMac || direct, suppressed: fromMac || suppressed }
if (!cloud && !dry) publishTaken(takenBody(direct, suppressed))

let contacts = await listContacts(DANTE.list)
// Started means started in Dante's campaign: leads taken over from another campaign
// (the 95 Italians of the paused ex-Leonardo list) carry its history and still need review.
const inDante = (c) => (c.campaignStatus || []).some((s) => s.campaignId === DANTE.campaign)
const started = (c) => c.readyForCampaign || inDante(c)
const approvedStores = new Set(contacts.filter(started).map((c) => domainOf(normaliseUrl(c.website))))
// The daily send run keeps leads.json in memory and saves after every email: while it
// runs (Mac woken late, both jobs at once) the overflow waits for the next review.
const dailyRunning = (() => {
  try {
    return Boolean(execFileSync('pgrep', ['-f', 'cold-email-daily'], { encoding: 'utf8' }).trim())
  } catch {
    return false
  }
})()
// Damiano's nightly queue tops up both channels so each can fill a day: hello@ up to 50
// leads approved and not yet sent (those with a LinkedIn profile, which Gojiberry
// needs), the direct channel up to 60 first emails ready when under 50, leaving
// hello@ its reserve of LinkedIn rows (lib/cold-email/damiano.mjs).
// Damiano's job runs in the cloud, so on the Mac the queue is state/damiano of the CRM
// checkout (pulled first, usati.json pushed back); the local copy is the fallback.
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Lisbon' })
const feed = { hello: 0, direct: 0, excluded: 0 }
const crmPath = process.env.COLD_CRM_PATH || (existsSync(DIRECT.config) && JSON.parse(readFileSync(DIRECT.config, 'utf8')).crmPath) || 'cold-email/data/crm'
const crmDamiano = `${crmPath}/state/damiano`
if (!cloud && existsSync(`${crmDamiano}/coda.json`)) {
  try {
    execFileSync('git', ['-C', crmPath, 'pull', '--rebase', '--autostash', '-q'], { stdio: 'inherit', timeout: GIT_TIMEOUT_MS })
  } catch (err) {
    console.error(`CRM pull failed, Damiano queue as last pulled: ${err.message.split('\n')[0]}`)
  }
}
const seat = ((await api('GET', '/v1/email-seat')) || []).find((s) => s.email === DANTE.mailbox)
// Fill hello@ every day: what the queue (follow-ups due, approved leads waiting) leaves
// of the daily limit goes to new leads. Gojiberry holds anything over the limit for the
// next day, so a busy day only shifts a follow-up by a day.
const queued = ((await api('GET', `/v1/campaign/${DANTE.campaign}/email-queue`)) || []).length
const cap = gojiberryDown ? 0 : Math.max(0, (seat?.dailyEmailMax ?? 2) - (seat?.dailyEmailCount ?? 0) - queued)
const damiano = !cloud && existsSync(`${crmDamiano}/coda.json`) ? { queue: `${crmDamiano}/coda.json`, used: `${crmDamiano}/usati.json` } : DAMIANO
if (!cloud && existsSync(damiano.queue)) {
  const readUsed = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {})
  const used = { ...readUsed(DAMIANO.used), ...readUsed(damiano.used) }
  const domains = new Set([...linkedin, ...db.leads.map((l) => l.domain), ...contacts.map((c) => domainOf(normaliseUrl(c.website))), ...(await websites(DIRECT.list)), ...(await websites(LISTS.shopify))].filter(Boolean))
  // Without Gojiberry, the stores it last had (saved by the daily run) stay blocked.
  if (gojiberryDown) for (const w of loadGojiberryDomains()) domains.add(domainOf(normaliseUrl(w)))
  const emails = new Set([...db.leads.map((l) => l.email), ...contacts.map((c) => (c.email || '').toLowerCase())].filter(Boolean))
  let rows = pickQueue(JSON.parse(readFileSync(damiano.queue, 'utf8')).leads || [], { used, domains, emails, suppressed })
  // Only approved leads count: a long review backlog of Gojiberry's own finds never
  // holds Damiano's verified leads back. With no room today (follow-ups fill hello@)
  // nothing is imported: the leads would only wait in review and drain Damiano's stock.
  const helloSupply = contacts.filter((c) => c.readyForCampaign && !inDante(c)).length
  const helloRoom = Math.min(cap, FEED.helloDay)
  // config.json `helloImport: false` keeps Damiano's leads off hello@ (D-86: hello@ goes to
  // Ada's startups until 25/11, then leaves Gojiberry); they reach the direct channel instead.
  const helloImport = (existsSync(DIRECT.config) ? JSON.parse(readFileSync(DIRECT.config, 'utf8')).helloImport : undefined) !== false
  if (helloImport && !gojiberryDown && helloSupply < helloRoom) {
    for (const r of helloTake(rows, helloSupply + FEED.helloDay - helloRoom)) {
      try {
        if (!dry) await api('POST', '/v1/contact', helloPayload(r, DANTE.list))
        used[domainOf(r.domain)] = { channel: 'hello@', date: today }
        feed.hello++
      } catch (err) {
        console.error(`Damiano -> hello@ failed: ${err.message.split(' ->')[0]}`)
      }
    }
    rows = rows.filter((r) => !used[domainOf(r.domain)])
    if (feed.hello && !dry) contacts = await listContacts(DANTE.list)
  }
  // Italy only: the queue holds Italian stores, and US leads must not keep the count up (D-5).
  const ready = readyItaly(db.leads)
  if (ready < FEED.directDay && !dailyRunning) {
    // Same filters as the live queue (D-109): non-B2C stores and off-site company emails leave
    // Damiano's queue, recorded in usati.json with the reason.
    const gate = await gateImport(directTake(rows, ready, helloImport ? FEED.helloReserve : 0))
    for (const { row, reason } of gate.out) used[domainOf(row.domain)] = { channel: 'escluso', reason, date: today }
    feed.excluded = gate.out.length
    const take = gate.pass
    const live = await pool(take.map((r) => `https://${domainOf(r.domain)}`), 12, (u) => fetchPlatform(u))
    for (const r of take) {
      const lead = fromDamiano(r, live.get(`https://${domainOf(r.domain)}`))
      lead.brand = cleanCompany(lead.brand) // as a person writes it: no SRL, no caps
      if (lead.segment === 'review' && process.env.CI) continue // site blocked from the cloud: stays in the queue
      if (!dry) db.leads.push(lead)
      used[lead.domain] = { channel: 'antonio@', date: today }
      if (lead.segment === 'target') feed.direct++
    }
    if (!dry && take.length) writeFileSync(DIRECT.leads, JSON.stringify({ ...db, updatedAt: new Date().toISOString() }, null, 2))
  }
  if (!dry) {
    writeFileSync(damiano.used, JSON.stringify(used, null, 2))
    if (damiano.used !== DAMIANO.used && (feed.hello || feed.direct || feed.excluded)) {
      try {
        const git = (...a) => execFileSync('git', ['-C', crmPath, ...a], { stdio: 'inherit', timeout: GIT_TIMEOUT_MS })
        git('add', 'state/damiano/usati.json')
        git('-c', 'user.name=noprobagency', '-c', 'user.email=hello@noprob.agency', 'commit', '-qm', `Dante: usati Damiano ${today}`)
        pushWithRetry(crmPath)
      } catch (err) {
        console.error(`usati.json not pushed: ${err.message.split('\n')[0]}`)
      }
    }
  }
}


// US batches (D-99): Ada's finding script runs on every unfinished batch, in the background
// (PageSpeed waits 60 s between runs); the daily run imports the batch once it is done.
if (!cloud && !dry) {
  const { lotDone, readLot, usLotFiles } = await import('../lib/cold-email/us-lots.mjs')
  const { spawn } = await import('node:child_process')
  const running = (() => {
    try {
      return execFileSync('pgrep', ['-fl', 'ada-us-finding'], { encoding: 'utf8' })
    } catch {
      return ''
    }
  })()
  for (const file of usLotFiles()) {
    if (lotDone(readLot(file)) || running.includes(file)) continue
    spawn('node', ['scripts/cold-email-us-finding.mjs', file], { detached: true, stdio: 'ignore' }).unref()
    console.error(`US finding started on ${file}`)
  }
}

const fresh = contacts.filter((c) => !processed.has(c.id) && !started(c) && !c.rejectedAt && !c.state)
const urls = [...new Set(fresh.map((c) => normaliseUrl(c.website)).filter(Boolean))]
const checks = await pool(urls, 12, (u) => fetchPlatform(u))

// The direct channel takes the overflow up to a pool of first emails waiting to go out.
const directPool = (existsSync(DIRECT.config) ? JSON.parse(readFileSync(DIRECT.config, 'utf8')).directPool : null) ?? 55
const directWaiting = db.leads.filter((l) => l.segment === 'target' && !l.sequence.sent.length && !l.sequence.stoppedAt).length
const directRoom = cloud || dailyRunning ? 0 : Math.max(0, directPool - directWaiting)

const plan = { approve: [], direct: [], shopify: [], reject: [], hold: [] }
let skipped = 0
// Agent leads about to be approved get a second look: a real consumer shop (cart, not
// B2B). Damiano's contacts were checked the same way before they reached the list.
const decisions = new Map(fresh.map((c) => [c.id, review(c, checks.get(normaliseUrl(c.website)) || null, taken)]))
const toCheck = fresh.filter((c) => decisions.get(c.id).action === 'approve' && !/Lotto Damiano/.test(c.note || ''))
const stores = await pool([...new Set(toCheck.map((c) => decisions.get(c.id).domain))], 8, (d) => storeCheck(d))
for (const c of toCheck) {
  const d = decisions.get(c.id)
  const store = stores.get(d.domain)
  if (store.drop === 'unreachable') decisions.set(c.id, { ...d, action: 'hold', reason: 'site unreachable' })
  else {
    const reason = storeVerdict(store, c.companySize)
    if (reason) decisions.set(c.id, { ...d, action: 'hold', reason })
  }
}

for (const c of fresh.sort((a, b) => Number(b.total_scoring) - Number(a.total_scoring))) {
  const decision = decisions.get(c.id)
  // Many shops block datacenter addresses: from the cloud an unreachable site is not
  // held but left for the next review (the Mac's, or tomorrow's).
  if ((cloud || process.env.CI) && decision.reason === 'site unreachable') {
    skipped++
    continue
  }
  if (decision.action === 'approve' && approvedStores.has(decision.domain)) {
    plan.reject.push({ c, reason: 'same store already approved' })
  } else if (decision.action === 'approve' && plan.approve.length >= cap) {
    if (plan.direct.length >= directRoom) continue // waits for tomorrow's capacity, not marked processed
    plan.direct.push({ c, reason: null })
    approvedStores.add(decision.domain)
  } else {
    plan[decision.action].push({ c, reason: decision.reason })
    if (decision.action === 'approve') approvedStores.add(decision.domain)
  }
  processed.add(c.id)
}

if (dry && cloud) {
  // public run logs: counts only (the line below)
} else if (dry) {
  for (const [action, items] of Object.entries(plan))
    for (const { c, reason } of items) console.log(`[dry] ${action} · ${c.company} · ${c.jobTitle} · ${c.website}${reason ? ` · ${reason}` : ''}`)
} else {
  if (plan.shopify.length) await api('POST', `/v1/contact/list/${LISTS.shopify}/contacts`, { contactIds: plan.shopify.map(({ c }) => c.id) })
  for (const { c } of plan.reject) await api('POST', `/v1/contact/${c.id}/reject`)
  // The subject is "[Company] su Shopify?": the name goes in as a person would write it.
  for (const { c } of plan.approve) await api('PATCH', `/v1/contact/${c.id}`, { readyForCampaign: true, company: cleanCompany(c.company) })
  // Direct channel: email lookup a few at a time (each call can take minutes).
  const found = await pool(plan.direct, 4, async ({ c }) => {
    if (c.email) return c // Damiano's contacts come with a verified email: no lookup, no credit
    try {
      return await api('POST', `/v1/contact/${c.id}/enrich/email`)
    } catch (err) {
      console.error(`enrich ${c.id}: ${err.message}`)
      return null
    }
  })
  const moved = []
  for (const item of plan.direct) {
    const enriched = found.get(item) || item.c
    if (!enriched.email) {
      plan.hold.push({ c: item.c, reason: 'no email found (direct channel)' })
      continue
    }
    const check = checks.get(normaliseUrl(item.c.website)) || null
    db.leads.push(fromGojiberry({ ...item.c, ...enriched }, check, cleanCompany(item.c.company)))
    moved.push(item.c.id)
  }
  if (moved.length) {
    await api('POST', `/v1/contact/list/${DIRECT.list}/contacts`, { contactIds: moved })
    writeFileSync(DIRECT.leads, JSON.stringify({ ...db, updatedAt: new Date().toISOString() }, null, 2))
  }
  plan.direct = plan.direct.filter(({ c }) => moved.includes(c.id))
  for (const { c, reason } of plan.hold) held.set(c.id, { id: c.id, company: c.company, website: c.website, reason })
  mkdirSync(dirname(STATE), { recursive: true })
  writeFileSync(STATE, JSON.stringify({ lastRun: new Date().toISOString(), lastSweep: sweep.startedAt, processed: [...processed], held: [...held.values()] }))
}

// Dante's leads in the CRM next to the direct channel's (cold-email/data/dante.json,
// merged by scripts/cold-email-crm.mjs).
if (!dry && !cloud) {
  const approvedNow = new Set(plan.approve.map(({ c }) => c.id))
  const crmLeads = contacts.filter((c) => started(c) || approvedNow.has(c.id)).map((c) => danteLead(c, DANTE.campaign, cleanCompany(c.company)))
  writeFileSync('cold-email/data/dante.json', JSON.stringify({ updatedAt: new Date().toISOString(), leads: crmLeads }))
  if (existsSync(crmPath)) execFileSync('node', ['scripts/cold-email-crm.mjs', crmPath, '--push'], { stdio: 'inherit' })
  // The CRM's single store registry (Claudio's) is rebuilt after every export; a failure
  // there never stops this run.
  if (existsSync(crmPath)) {
    try {
      execFileSync('node', ['scripts/crm-registry.mjs', crmPath, ...(gojiberryDown ? [] : ['--gojiberry']), '--push'], { stdio: 'inherit' })
    } catch (err) {
      console.error(`CRM registry not rebuilt: ${err.message.split('\n')[0]}`)
    }
  }
}

const line = `- ${new Date().toISOString().slice(0, 16).replace('T', ' ')}${dry ? ' (dry)' : ''} · Dante (Gojiberry email${cloud ? ', cloud' : ''}) · nuovi ${fresh.length} · approvati ${plan.approve.length} (capacità ${cap}) · al canale diretto ${plan.direct.length} (spazio ${directRoom}) · da Damiano hello@ ${feed.hello} diretto ${feed.direct} (esclusi dal filtro B2C ${feed.excluded}) · Shopify spostati ${plan.shopify.length} · scartati ${plan.reject.length} · da guardare ${plan.hold.length}${cloud ? ` (${Object.entries(plan.hold.reduce((n, h) => ({ ...n, [h.reason]: [...(n[h.reason] || []), h] }), {})).map(([r, l]) => `${r} ${l.length}`).join(', ') || '-'}) · siti bloccati, li guarda il Mac ${skipped}` : ''} · opt-out ${sweep.excluded}\n`
if (!dry) {
  mkdirSync(dirname(LOG), { recursive: true })
  appendFileSync(LOG, line)
}
process.stdout.write(line)
