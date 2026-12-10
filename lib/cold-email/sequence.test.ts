import { describe, expect, it, vi } from 'vitest'
import { excludeDomains, firstNameOf, fromCrm, stopStore } from './leads.mjs'
import { STEPS, addWorkingDays, subtractWorkingDays, dueStep, followUpCap, interleaveLines, orderFirsts, render } from './sequence.mjs'
import { renderUs, usHours, usReady, usVersionOn } from './sequence-us.mjs'
import { ITCAT_VERSION, nextArm, renderItCat } from './sequence-itcat.mjs'

const prospect = (over = {}) => ({
  id: 'p1',
  brand: 'Acme',
  contact: 'sara rossi',
  email: 'sara@acme.it',
  domain: 'acme.it',
  platform: 'non-Shopify',
  status: 'archived',
  angle: '1A',
  first_email_snippet: 'Ciao Sara, mi sono imbattuto in Acme',
  ...over,
})

describe('leads from the old CRM', () => {
  it('segments by what happened in the old thread', () => {
    expect(fromCrm(prospect(), 'no_reply', { platform: 'woocommerce', php: null }).segment).toBe('target')
    expect(fromCrm(prospect(), 'no_reply', { platform: 'shopify', php: null }).segment).toBe('shopify')
    expect(fromCrm(prospect(), 'bounced').reason).toBe('bounce')
    const optOut = prospect({ status: 'in_conversation', last_reply_from_prospect: { snippet: 'Remove me.' } })
    expect(fromCrm(optOut, 'active').reason).toBe('opt-out')
    expect(fromCrm(prospect({ status: 'in_conversation' }), 'active').segment).toBe('warm')
  })

  it('greets people, not company mailboxes', () => {
    expect(firstNameOf('sara rossi', 'sara@acme.it')).toBe('Sara')
    expect(firstNameOf('Customer Care', 'customer@acme.it')).toBe(null)
    expect(firstNameOf('', 'x@acme.it')).toBe(null)
  })

  it('stops the whole store when one person answers, and skips Gojiberry domains', () => {
    const a = fromCrm(prospect({ id: 'a', contact: '', email: 'info@acme.it' }), 'no_reply', { platform: 'magento' })
    const b = fromCrm(prospect({ id: 'b' }), 'no_reply', { platform: 'magento' })
    expect([a.segment, b.segment]).toEqual(['target', 'target'])
    const leads = [a, b]
    stopStore(leads, 'acme.it', 'sara ha risposto', '2026-10-27')
    expect(leads.map((l) => l.sequence.stopReason)).toEqual(['store replied', 'store replied'])
    expect(excludeDomains([fromCrm(prospect(), 'no_reply', { platform: 'magento' })], ['https://www.acme.it/'], 'gojiberry')[0].segment).toBe('review')
  })
})

describe('sequence', () => {
  const lead = fromCrm(prospect(), 'no_reply', { platform: 'woocommerce', php: '7.4.33' })

  it('writes every step without dashes or colons in the body', () => {
    for (const step of STEPS) {
      for (const l of [lead, { ...lead, lang: 'en' }, { ...lead, platform: 'other' }]) {
        const { body } = render(l, step.key)
        expect(body.replaceAll(':)', '')).not.toMatch(/[—–]| - |:/)
        expect(body).not.toMatch(/undefined|null/)
      }
    }
  })

  it('uses the PHP hook only on PHP platforms', () => {
    expect(render(lead, 'e1').body).toContain('gira su WooCommerce')
    expect(render({ ...lead, platform: 'other', php: null }, 'e1').body).not.toContain('PHP')
    expect(render(lead, 'e1').subject).toBe('Acme e la falla di PHP')
    expect(render({ ...lead, php: '8.3.36' }, 'e1').subject).toBe('Acme e l’AI')
    expect(render({ ...lead, platform: 'other', php: '7.2.34' }, 'e1').body).toContain('gira su PHP')
  })

  it('offers the opt-out line in the first email only', () => {
    for (const l of [lead, { ...lead, platform: 'other', php: null }]) {
      expect(render(l, 'e1').body).toContain('basta dirmelo')
      expect(render(l, 'e1').body).not.toContain('PS')
      expect(render(l, 'e2').body).not.toContain('basta dirmelo')
    }
  })

  it('keeps the old subject on threads opened by v1', () => {
    const shop = { ...lead, platform: 'other', php: null }
    const v1 = { ...shop, sequence: { ...shop.sequence, version: 'v1' } }
    expect(render(v1, 'e2').subject).toBe('Re: Acme su Shopify?')
    expect(render({ ...shop, sequence: { ...shop.sequence, version: 'v2' } }, 'e2').subject).toBe('Re: Acme e l’AI')
  })

  it('spreads the steps over working days and stops on a reply', () => {
    expect(addWorkingDays('2026-10-23', 3)).toBe('2026-10-28')
    expect(dueStep(lead, '2026-10-26')?.key).toBe('e1')
    expect(dueStep(lead, '2026-10-25')).toBe(null)
    const sent = { ...lead, sequence: { ...lead.sequence, sent: [{ step: 'e1', date: '2026-10-26' }] } }
    expect(dueStep(sent, '2026-10-28')).toBe(null)
    expect(dueStep(sent, '2026-10-29')?.key).toBe('e2')
    expect(dueStep({ ...sent, sequence: { ...sent.sequence, stoppedAt: '2026-10-27' } }, '2026-10-29')).toBe(null)
    expect(dueStep({ ...sent, sequence: { ...sent.sequence, oneShot: true } }, '2026-10-29')).toBe(null)
  })
})

describe('gmail thread outcome', async () => {
  const { threadOutcome, buildRaw } = await import('./gmail.mjs')
  const msg = (from: string, extra: Record<string, string> = {}) => ({
    payload: { headers: [{ name: 'From', value: from }, ...Object.entries(extra).map(([name, value]) => ({ name, value }))] },
  })
  const me = msg('Antonio Manitta <antonio@noprob.agency>')

  it('stops on a human reply or a bounce, not on out of office', () => {
    expect(threadOutcome({ messages: [me] })).toBe(null)
    expect(threadOutcome({ messages: [me, msg('Sara <sara@acme.it>')] })).toBe('reply')
    expect(threadOutcome({ messages: [me, { ...msg('Sara <sara@acme.it>'), snippet: 'No grazie, non siamo interessati' }] })).toBe('optout')
    expect(threadOutcome({ messages: [me, { ...msg('Sara <sara@acme.it>'), snippet: 'Ciao, quanto costa la migrazione?' }] })).toBe('reply')
    const full = (text: string) => ({ ...msg('Sara <sara@acme.it>'), snippet: 'Buongiorno', payload: { ...msg('x').payload, mimeType: 'multipart/alternative', parts: [{ mimeType: 'text/plain', body: { data: Buffer.from(text).toString('base64url') } }] } })
    expect(threadOutcome({ messages: [me, full('Buongiorno,\nchiedo la cancellazione dai vostri database.\nGrazie')] })).toBe('optout')
    expect(threadOutcome({ messages: [me, full('No\n\nPaolo Rossi\nPresidente')] })).toBe('optout')
    expect(threadOutcome({ messages: [me, msg('Sara <sara@acme.it>'), full('Ripensandoci, toglieteci dal vostro database')] })).toBe('optout')
    expect(threadOutcome({ messages: [me, full('Certo, parliamone\n\n-----Messaggio originale-----\nDa: Antonio\nSe preferisci non ricevere altre mie email, basta dirmelo. PS scrivimi no')] })).toBe('reply')
    expect(threadOutcome({ messages: [me, full('Il nostro database prodotti è grande, quanto costa?')] })).toBe('reply')
    expect(threadOutcome({ messages: [me, msg('Mail Delivery Subsystem <mailer-daemon@googlemail.com>')] })).toBe('bounce')
    expect(threadOutcome({ messages: [me, msg('sara@acme.it', { Subject: 'Risposta automatica: fuori ufficio' })] })).toBe(null)
    expect(threadOutcome({ messages: [me, msg('sara@acme.it', { 'Auto-Submitted': 'auto-replied' })] })).toBe(null)
  })

  it('builds a UTF-8 reply in the same thread', () => {
    const mime = Buffer.from(buildRaw({ to: 'a@b.it', subject: 'Re: Acme e la falla', body: 'Ciao è', inReplyTo: '<x@mail>' }), 'base64url').toString()
    expect(mime).toContain('In-Reply-To: <x@mail>')
    expect(mime).toContain('charset=UTF-8')
  })
})

describe('lead hygiene', () => {
  it('keeps private mailboxes in the sequence (flagged) and no-reply addresses out', () => {
    const base = prospect({ status: 'archived' })
    const priv = fromCrm({ ...base, email: 'lucia.r@gmail.com' }, 'no_reply', { platform: 'other' })
    expect([priv.segment, priv.privateMailbox]).toEqual(['target', true])
    expect(fromCrm({ ...base, email: 'noreply@me.brand.com' }, 'no_reply', { platform: 'other' }).segment).toBe('suppressed')
    expect(fromCrm({ ...base, email: 'support@brand.zendesk.com' }, 'no_reply', { platform: 'other' }).segment).toBe('suppressed')
  })

  it('cleans brands and writes English to foreign stores', async () => {
    const { cleanBrand } = await import('./leads.mjs')
    expect(cleanBrand('Lunare (Gruppo Astro)')).toBe('Lunare')
    expect(cleanBrand('CaffÃ¨ Blu')).toBe('Caffè Blu')
    expect(fromCrm(prospect({ domain: 'example-shop.co.uk', email: 'hello@example-shop.co.uk' }), 'no_reply', { platform: 'other' }).lang).toBe('en')
    expect(firstNameOf('MW', 'mw@x.com')).toBe(null)
  })
})

describe('leads from Gojiberry (Dante overflow)', () => {
  it('builds an Italian direct-channel lead with the right case study category', async () => {
    const { fromGojiberry } = await import('./leads.mjs')
    const c = { id: 7, firstName: 'sara', lastName: 'Rossi', email: 'Sara@Acme.it', website: 'https://www.acme.it/', industry: 'Apparel & Fashion', jobTitle: 'CEO' }
    const lead = fromGojiberry(c, { platform: 'woocommerce', php: '7.4.33' }, 'Acme')
    expect([lead.id, lead.domain, lead.email, lead.firstName, lead.lang, lead.category, lead.segment]).toEqual(['gjb:7', 'acme.it', 'sara@acme.it', 'Sara', 'it', 'fashion', 'target'])
    expect(render(lead, 'e1').body).toContain('falle critiche in PHP')
    expect(fromGojiberry({ ...c, email: 'noreply@acme.it', industry: 'Food' }, null, 'Acme')).toMatchObject({ segment: 'suppressed', category: 'dtc' })
  })
})

describe('leads from Damiano batches', () => {
  it('re-checks the platform: Shopify aside, blocked sites to review, the rest in sequence', async () => {
    const { fromDamiano } = await import('./leads.mjs')
    const row = { brand: 'Acme', domain: 'www.acme.it', platform: 'woocommerce', php: null, name: 'Sara Rossi', title: 'CEO', email: 'Sara@acme.it', industry: 'Fashion' }
    expect(fromDamiano(row, { platform: 'woocommerce', php: '7.4.33', status: 200 })).toMatchObject({ segment: 'target', domain: 'acme.it', firstName: 'Sara', category: 'fashion', php: '7.4.33', source: 'damiano' })
    expect(fromDamiano(row, { platform: 'shopify', status: 200 }).segment).toBe('shopify')
    const usRow = { ...row, market: 'US', finding: 'your homepage has no main heading', findingRule: 'h1', findingSource: 'html', findingAt: '2026-11-15T19:00:00Z' }
    expect(fromDamiano(usRow, { platform: 'woocommerce', status: 200 })).toMatchObject({ line: 'us', lang: 'en', finding: 'your homepage has no main heading', findingRule: 'h1' })
    expect(fromDamiano({ ...row, finding: 'x' }, { platform: 'woocommerce', status: 200 }).finding).toBeUndefined()
    expect(fromDamiano({ ...row, market: 'US' }, { platform: 'woocommerce', status: 200 })).toMatchObject({ segment: 'review', reason: 'senza aggancio' })
    const { usBrand } = await import('./leads.mjs')
    expect(usBrand('R A DAFFER CHURCH ORGANS INC')).toBe('R A Daffer Church Organs')
    expect(usBrand('Peachtree Playthings, LLC')).toBe('Peachtree Playthings')
    expect(usBrand('Guffey’s of Atlanta')).toBe('Guffey’s of Atlanta')
    expect(fromDamiano(row, { platform: 'other', status: 403 })).toMatchObject({ segment: 'review', platform: 'woocommerce' })
  })
})

describe('Dante leads in the CRM', () => {
  it('maps Gojiberry campaign steps to sent emails, next date and segment', async () => {
    const { danteLead } = await import('./dante.mjs')
    const c = { id: 1, company: 'ACME SRL', website: 'acme.it', fullName: 'Sara Rossi', email: 'sara@acme.it', campaignStatus: [{ type: 'email', stepNumber: 0, state: 'sent', createdAt: '2026-10-28T09:47:44Z', campaignId: 46398 }] }
    expect(danteLead(c, 46398, 'Acme')).toMatchObject({ channel: 'hello@', total: 3, domain: 'acme.it', segment: 'target', sent: [{ step: 'e1', date: '2026-10-28' }], nextDate: '2026-11-02' })
    const replied = { ...c, campaignStatus: [{ ...c.campaignStatus[0], state: 'answered' }] }
    expect(danteLead(replied, 46398, 'Acme')).toMatchObject({ segment: 'warm', stopReason: 'reply', nextDate: null })
    expect(danteLead({ ...c, unsubscribed: true }, 46398, 'Acme')).toMatchObject({ segment: 'suppressed', reason: 'opt-out' })
  })
})

describe('gmail token refresh', () => {
  it('gets a fresh token once on a 401 and retries', async () => {
    const { vi } = await import('vitest')
    const calls: string[] = []
    vi.stubGlobal('fetch', async (url: string, init: { headers?: Record<string, string> }) => {
      if (url.includes('oauth2')) return new Response(JSON.stringify({ access_token: 'fresh' }))
      calls.push(init.headers?.authorization || '')
      return calls.length === 1 ? new Response('expired', { status: 401 }) : new Response('{"messages":[]}')
    })
    vi.doMock('node:child_process', () => ({ execFileSync: (_: string, a: string[]) => (a.includes('cold-email-gmail-client') ? '{"client_id":"i","client_secret":"s"}' : 'refresh') }))
    vi.resetModules()
    const { gmail } = await import('./gmail.mjs')
    await gmail('old').search('in:sent')
    expect(calls).toEqual(['Bearer old', 'Bearer fresh'])
    vi.unstubAllGlobals()
    vi.doUnmock('node:child_process')
  })
})

describe('network retry', () => {
  it('retries a failing call and gives up after the last try', async () => {
    const { withRetry } = await import('./gmail.mjs')
    let n = 0
    expect(await withRetry(async () => (++n < 3 ? Promise.reject(new Error('ECONNRESET')) : 'ok'), { pauseMs: 1 })).toBe('ok')
    await expect(withRetry(async () => Promise.reject(new Error('down')), { tries: 2, pauseMs: 1 })).rejects.toThrow('down')
  })

  it('waits out the per-minute Gmail quota and stops on any other 403', async () => {
    const { gmail } = await import('./gmail.mjs')
    const replies = [
      new Response('Quota exceeded for Units per minute per user', { status: 403 }),
      new Response('{"id":"t1"}'),
      new Response('Daily user sending limit exceeded', { status: 403 }),
    ]
    vi.stubGlobal('fetch', async () => replies.shift())
    const api = gmail('token', { quotaPauseMs: 1 })
    expect(await api.thread('t1')).toEqual({ id: 't1' })
    await expect(api.thread('t2')).rejects.toThrow('Daily user sending limit')
    vi.unstubAllGlobals()
  })
})

describe('US line', () => {
  const us = { segment: 'target', line: 'us', lang: 'en', brand: 'Acme', firstName: 'Sam', finding: 'slow mobile', sequence: { step: 0, sent: [] as { step: string; date: string }[], threadId: null, stoppedAt: null } }
  it('has two steps and stops after the follow-up', () => {
    expect(dueStep(us, '2026-11-16')?.key).toBe('e1')
    const one = { ...us, sequence: { ...us.sequence, sent: [{ step: 'e1', date: '2026-11-16' }] } }
    expect(dueStep(one, '2026-11-19')).toBe(null)
    expect(dueStep(one, '2026-11-20')?.key).toBe('e2')
    const two = { ...us, sequence: { ...us.sequence, sent: [{ step: 'e1', date: '2026-11-16' }, { step: 'e2', date: '2026-11-20' }] } }
    expect(dueStep(two, '2026-12-01')).toBe(null)
  })
  it('waits for the finding and New York hours', () => {
    expect(dueStep({ ...us, finding: undefined }, '2026-11-16')).toBe(null)
    expect(usHours(new Date('2026-11-16T14:00:00Z'))).toBe(true)
    expect(usHours(new Date('2026-11-16T09:20:00Z'))).toBe(false)
  })
  it('renders the approved copy with the footer', () => {
    expect(usReady()).toBe(true)
    const e1 = render(us, 'e1', { today: '2026-11-25' })
    expect(e1.subject).toBe('Acme')
    expect(e1.body).toContain('Hey Sam! 🙂')
    expect(e1.body).toContain('one thing jumped out: slow mobile.')
    expect(e1.body).toContain('Sheridan, WY 82801')
    expect(e1.body).not.toMatch(/https?:/)
    expect(render({ ...us, firstName: null }, 'e2')).toMatchObject({ subject: 'Re: Acme' })
    expect(render({ ...us, firstName: null }, 'e2').body).toContain('Hey there, happy to send')
  })
  it('renders approved copy with the footer, follow-up in the same thread', () => {
    const copy = { e1: (v: { brand: string }) => ({ subject: `${v.brand} question`, lines: ['Hi!'] }), e2: (v: { brand: string }) => ({ subject: `${v.brand} question`, lines: ['Again'] }) }
    expect(renderUs(us, 'e1', copy, 'Footer')).toEqual({ subject: 'Acme question', body: 'Hi!\n\nAntonio\n\nFooter' })
    expect(renderUs(us, 'e2', copy, 'Footer').subject).toBe('Re: Acme question')
  })
  it('us2 from 30/11: no finding needed, Catarina-style copy, us1 threads keep their follow-up', () => {
    expect(dueStep({ ...us, finding: undefined }, '2026-11-25')).toBe(null)
    expect(dueStep({ ...us, finding: undefined }, '2026-11-30')?.key).toBe('e1')
    const e1 = render({ ...us, finding: undefined }, 'e1', { today: '2026-11-30' })
    expect(e1.subject).toBe('Acme')
    expect(e1.body).toBe(
      "Hi Sam,\n\nI'm Antonio, and I just came across Acme. I really like what you're doing.\n\nI work as an eCommerce manager and run online stores, some up to €20M a year. I'd love to be the eCommerce manager for Acme.\n\nUp for a quick call this week or next?\n\nIf it's not the right time, just tell me 🙂\n\nAntonio\n\n30 N Gould St Ste R, Sheridan, WY 82801, USA · if you'd rather not hear from me, just say so",
    )
    const us2Thread = { ...us, sequence: { ...us.sequence, version: 'us2', sent: [{ step: 'e1', date: '2026-11-30' }] } }
    expect(render(us2Thread, 'e2', { today: '2026-12-04' })).toMatchObject({ subject: 'Re: Acme' })
    expect(render(us2Thread, 'e2', { today: '2026-12-04' }).body).toMatch(/^Hi Sam, any chance for a quick call about Acme\? 🙂\n\nAntonio\n\n30 N Gould/)
    const us1Thread = { ...us, sequence: { ...us.sequence, version: 'us1', sent: [{ step: 'e1', date: '2026-11-24' }] } }
    expect(render(us1Thread, 'e2', { today: '2026-12-01' }).body).toContain('happy to send that report for Acme')
    expect(usVersionOn('2026-11-25')).toBe('us1')
    expect(usVersionOn('2026-11-30')).toBe('us2')
  })
  it('sends nothing on the US line on Thanksgiving and the day after', () => {
    expect(dueStep(us, '2026-11-26')).toBeNull()
    expect(dueStep(us, '2026-11-27')).toBeNull()
    expect(dueStep(us, '2026-11-25')?.key).toBe('e1')
  })
  it('alternates first emails of the two lines', () => {
    const d = (line: string, n: number) => ({ lead: { line, n } })
    expect(interleaveLines([d('it', 1), d('it', 2), d('it', 3), d('us', 1)]).map((x) => `${x.lead.line}${x.lead.n}`)).toEqual(['it1', 'us1', 'it2', 'it3'])
  })
  it('puts US first emails first in New York hours (D-102)', () => {
    const d = (line: string, n: number) => ({ lead: { line, n } })
    const items = [d('it', 1), d('it', 2), d('us', 1), d('us', 2)]
    expect(orderFirsts(items, { usFirst: true }).map((x) => `${x.lead.line}${x.lead.n}`)).toEqual(['us1', 'us2', 'it1', 'it2'])
    expect(orderFirsts(items).map((x) => `${x.lead.line}${x.lead.n}`)).toEqual(['it1', 'us1', 'it2', 'us2'])
  })
  it('gives follow-ups at most half of a run while first emails wait (D-102)', () => {
    expect(followUpCap(7, true)).toBe(3)
    expect(followUpCap(1, true)).toBe(0)
    expect(followUpCap(7, false)).toBe(7)
  })
})

describe('Italy it-cat test (D-107)', () => {
  const lead = { segment: 'target', lang: 'it', brand: 'Acme', firstName: 'Sara', sequence: { sent: [] as { step: string; date: string }[], stoppedAt: null, version: ITCAT_VERSION } }
  it('renders the approved text word for word', () => {
    expect(renderItCat(lead, 'e1')).toEqual({
      subject: 'Acme',
      body: "Ciao Sara,\n\nsono Antonio, italiano, vivo a Lisbona e faccio l'eCommerce manager da 7 anni. Ho gestito negozi online che fatturavano fino a 20 milioni l'anno.\n\nHo visto Acme, mi piace molto quello che state facendo e mi piacerebbe seguirlo io, come vostro eCommerce manager.\n\nTi va una videochiamata di 15 minuti?\n\nSe non è il momento, dimmelo pure 🙂\n\nAntonio",
    })
    expect(renderItCat({ ...lead, firstName: null }, 'e1').body).toMatch(/^Ciao,\n\nsono Antonio/)
    expect(renderItCat(lead, 'e1').body).not.toMatch(/https?:|noprob|Shopify/i)
  })
  it('follows up on days 3 and 7 in the same thread, then stops', () => {
    expect(render(lead, 'e2', { v3: true })).toEqual({ subject: 'Re: Acme', body: 'Ciao Sara, ti è arrivata la mia email? 🙂\n\nAntonio' })
    expect(render(lead, 'e3', { v3: true }).body).toBe("Ciao Sara, ultimo messaggio, promesso. Se un giorno vi serve una mano sull'eCommerce, scrivimi.\n\nAntonio")
    const sent = (dates: string[]) => ({ ...lead, sequence: { ...lead.sequence, sent: dates.map((date, i) => ({ step: `e${i + 1}`, date })) } })
    expect(dueStep(sent(['2026-11-25']), '2026-11-27')).toBeNull()
    expect(dueStep(sent(['2026-11-25']), '2026-11-30')?.key).toBe('e2')
    expect(dueStep(sent(['2026-11-25', '2026-11-30']), '2026-12-04')?.key).toBe('e3')
    expect(dueStep(sent(['2026-11-25', '2026-11-30', '2026-12-04']), '2026-12-31')).toBeNull()
  })
  it('splits first emails 50/50 inside each mailbox', () => {
    const l = (mailbox: string, arm?: string) => ({ sequence: { mailbox, arm } })
    expect(nextArm([], 'antonio')).toBe('it-cat')
    expect(nextArm([l('antonio', 'it-cat')], 'antonio')).toBe('control')
    expect(nextArm([l('antonio', 'it-cat')], 'hello')).toBe('it-cat')
    expect(nextArm([l('antonio', 'it-cat'), l('antonio', 'control'), l('antonio')], 'antonio')).toBe('it-cat')
    expect(nextArm([{ sequence: { arm: 'control' } }], 'antonio')).toBe('it-cat')
  })
})

describe('holidays (2/12)', () => {
  const lead = (line: string | undefined, sent: { step: string; date: string }[] = [], version?: string) => ({ segment: 'target', line, lang: line ? 'en' : 'it', brand: 'Acme', firstName: 'Sam', finding: 'x', sequence: { sent, stoppedAt: null, version } })
  it('sends nothing on the holidays of each line', () => {
    for (const day of ['2026-12-08', '2026-12-25', '2027-01-01', '2027-01-06']) expect(dueStep(lead(undefined), day)).toBeNull()
    for (const day of ['2026-12-25', '2027-01-01']) expect(dueStep(lead('us'), day)).toBeNull()
    for (const day of ['2026-12-08', '2027-01-06']) expect(dueStep(lead('us'), day)?.key).toBe('e1')
    expect(dueStep(lead(undefined), '2026-12-07')?.key).toBe('e1')
    const open = lead(undefined, [{ step: 'e1', date: '2026-12-01' }], ITCAT_VERSION)
    expect(dueStep(open, '2026-12-08')).toBeNull() // overdue, still not on a holiday
    expect(dueStep(open, '2026-12-09')?.key).toBe('e2')
  })
  it('skips them in the day counts of the line', () => {
    expect(addWorkingDays('2026-12-07', 1)).toBe('2026-12-09')
    expect(addWorkingDays('2026-12-07', 1, 'us')).toBe('2026-12-08')
    expect(addWorkingDays('2026-12-24', 1)).toBe('2026-12-28')
    expect(addWorkingDays('2026-12-24', 1, 'us')).toBe('2026-12-28')
    expect(addWorkingDays('2027-01-05', 1)).toBe('2027-01-07')
    const us = lead('us', [{ step: 'e1', date: '2026-12-21' }], 'us2') // day 4 would be 25/12
    expect(dueStep(us, '2026-12-24')).toBeNull()
    expect(dueStep(us, '2026-12-28')?.key).toBe('e2')
  })
  it('leaves the day counts over Thanksgiving as they were', () => {
    expect(addWorkingDays('2026-11-24', 4, 'us')).toBe('2026-11-30')
  })
})

describe('control leads waiting for their measure (2/12)', () => {
  it('count in their arm while they can still get the first email, not once they are out', () => {
    const parked = { segment: 'target', sequence: { arm: 'control', mailbox: 'hello', sent: [], stoppedAt: null as string | null } }
    expect(nextArm([{ segment: 'target', sequence: { arm: 'it-cat', mailbox: 'hello', sent: [{}] } }], 'hello')).toBe('control')
    expect(nextArm([{ segment: 'target', sequence: { arm: 'it-cat', mailbox: 'hello', sent: [{}] } }, parked], 'hello')).toBe('it-cat')
    const out = { ...parked, segment: 'review', sequence: { ...parked.sequence, stoppedAt: '2026-12-03' } }
    expect(nextArm([{ segment: 'target', sequence: { arm: 'it-cat', mailbox: 'hello', sent: [{}] } }, out], 'hello')).toBe('control')
  })
})

describe('queue end date (D-110, approvedEnd)', () => {
  const end = { approvedEnd: '2026-12-21' }
  const v2 = (dates: string[], over: Record<string, unknown> = {}) => ({ segment: 'target', lang: 'it', sequence: { version: 'v2', stoppedAt: null, sent: dates.map((date, i) => ({ step: `e${i + 1}`, date })), ...over } })
  /** Sends a thread to the end, one run a day, and returns the days its emails went out. */
  const run = (lead: ReturnType<typeof v2>) => {
    for (let d = new Date('2026-12-11T12:00:00Z'); d <= new Date('2027-01-31T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1)) {
      const day = d.toISOString().slice(0, 10)
      const s = dueStep(lead, day, end)
      if (s) lead.sequence.sent.push({ step: s.key, date: day })
    }
    return lead.sequence.sent.map((s) => s.date)
  }
  it('brings forward a follow-up that falls after the end', () => {
    // e1 on 4/12: e4 would be on 22/12 (day 12) and e5 on 5/1 (day 18)
    const three = v2(['2026-12-04', '2026-12-10', '2026-12-16'])
    expect(dueStep(three, '2026-12-17', end)).toBeNull() // only 1 working day after e3, and e5 still fits after the 18th
    expect(dueStep(three, '2026-12-18', end)).toMatchObject({ key: 'e4', early: true, due: '2026-12-18', by: '2026-12-18' })
    expect(dueStep(v2(['2026-12-10']), '2026-12-15', end)).toMatchObject({ key: 'e2', by: '2026-12-16' }) // 3 more steps after it
    expect(dueStep(three, '2026-12-18')).toBeNull() // without the end date nothing changes
  })
  it('fits every step by the end date, one working day apart at least', () => {
    for (const first of ['2026-12-03', '2026-12-07', '2026-12-09', '2026-12-10']) {
      const days = run(v2([first]))
      expect(days).toHaveLength(5)
      expect(days.at(-1)! <= '2026-12-21').toBe(true)
      expect(new Set(days).size).toBe(5) // never two on one day
    }
  })
  it('leaves steps that already fit, holidays and stopped threads as they are', () => {
    expect(dueStep(v2(['2026-11-30', '2026-12-03', '2026-12-09', '2026-12-16']), '2026-12-17', end)).toBeNull() // e5 on 28/12 would not fit: due 18/12, 2 days after e4
    expect(subtractWorkingDays('2026-12-21', 2)).toBe('2026-12-17')
    expect(subtractWorkingDays('2026-12-09', 1)).toBe('2026-12-07') // 8/12 is a holiday in Italy
    expect(dueStep(v2(['2026-12-10']), '2026-12-15', end)).not.toHaveProperty('early') // e2 on its own day
    expect(dueStep(v2(['2026-12-04', '2026-12-10', '2026-12-16'], { stoppedAt: '2026-12-17' }), '2026-12-18', end)).toBeNull()
    expect(dueStep(v2(['2026-12-04', '2026-12-10', '2026-12-16']), '2026-12-19', end)).toBeNull() // Saturday
  })
})
