import { afterEach, describe, expect, it, vi } from 'vitest'
import { pagespeed } from '../cold/us-finding.mjs'
import { DATO_BUDGET_MS, canMeasure, fewestTriesFirst, fraseDato, isLastFirstsRun, renderV3First, v3Subject } from './sequence-v3.mjs'
import { dueStep, render } from './sequence.mjs'

describe('Italy v3 first email', () => {
  it('picks the first rule that fires, in order', () => {
    expect(fraseDato({ lcpMs: 6900, imageBytes: 9e6, hasDescription: false })?.rule).toBe('lcp')
    expect(fraseDato({ lcpMs: null, imageBytes: 7061313 })?.frase).toContain('oltre 6 MB')
    expect(fraseDato({ lcpMs: null, imageBytes: 1e6, hasDescription: false })?.rule).toBe('description')
    expect(fraseDato({ hasDescription: true, hasH1: false })?.rule).toBe('h1')
    expect(fraseDato({ hasDescription: true, hasH1: true, cls: 0.3 })?.rule).toBe('cls')
    expect(fraseDato({ hasDescription: true, hasH1: true, cls: 0.1, imageBytes: 1e6 })).toBe(null)
    expect(fraseDato({ lcpMs: 5286 })?.frase).toContain('circa 5 secondi')
  })
  it("renders Antonio's text word for word", () => {
    const { subject, body } = renderV3First({ brand: 'Acme', firstName: 'Sara' }, 'ho notato X')
    expect(subject).toBe('Acme, due cose sulle vendite')
    expect(body.startsWith('Ciao Sara 🙂\nPiacere Antonio!\n\nStavo girando su Acme ed ho notato X.')).toBe(true)
    expect(body).toContain('Antonio\neCommerce manager da 7 anni')
    expect(body.endsWith('Se non è il momento, dimmelo pure 🙂\n\nAntonio\neCommerce manager da 7 anni')).toBe(true)
    expect(body).not.toMatch(/https?:/)
    expect(renderV3First({ brand: 'Acme', firstName: null }, 'x').body.startsWith('Ciao 🙂')).toBe(true)
  })
  it('keeps the v3 subject on v2 follow-ups of a v3 thread', () => {
    const lead = { segment: 'target', lang: 'it', brand: 'Acme', firstName: 'Sara', platform: 'woocommerce', sequence: { version: 'v3', sent: [{ step: 'e1', date: '2026-11-16' }] } }
    expect(render(lead, 'e2').subject).toBe(`Re: ${v3Subject('Acme')}`)
  })
})

describe('v3 follow-ups', () => {
  const base = { segment: 'target', lang: 'it', brand: 'Acme', firstName: 'Sara', platform: 'woocommerce' }
  it('a v3 thread has two follow-ups on days 3 and 7', () => {
    const l = { ...base, sequence: { version: 'v3', sent: [{ step: 'e1', date: '2026-11-16' }], stoppedAt: null } }
    expect(dueStep(l, '2026-11-19')?.key).toBe('e2')
    expect(render(l, 'e2', { v3: true }).body).toBe('Ciao Sara, non vi interessa? 🙂\n\nIl documento su Acme ve lo preparo volentieri, basta un sì.\n\nAntonio')
    const three = { ...l, sequence: { ...l.sequence, sent: [...l.sequence.sent, { step: 'e2', date: '2026-11-19' }, { step: 'e3', date: '2026-11-25' }] } }
    expect(dueStep(three, '2026-12-30')).toBe(null)
  })
  it('v2 threads get the rewritten e2-e5 only once approved', () => {
    const l = { ...base, sequence: { version: 'v2', sent: [{ step: 'e1', date: '2026-11-02' }] } }
    // The first v3 follow-up of a v2 thread is the one that offers the document.
    expect(render(l, 'e4', { v3: true }).body).toContain('vi è arrivata la mia email')
    const after = { ...l, sequence: { ...l.sequence, sent: [...l.sequence.sent, { step: 'e2', date: '2026-11-05', copy: 'v3' }] } }
    expect(render(after, 'e4', { v3: true }).body).toContain('Sapete da quale pagina di Acme')
    expect(render(l, 'e4').body).not.toContain('Sapete da quale pagina')
    expect(render({ ...after, firstName: null }, 'e5', { v3: true }).body.startsWith('Ciao, ultima volta')).toBe(true)
  })
})

describe('engine review of 15/11', () => {
  it('caps the speed at 20 seconds', () => {
    expect(fraseDato({ lcpMs: 28400 })?.frase).toContain('segna oltre 20 secondi')
    expect(fraseDato({ lcpMs: 21000 })?.frase).toContain('segna oltre 20 secondi')
    expect(fraseDato({ lcpMs: 19500 })?.frase).toContain('segna circa 19 secondi')
  })
})

describe('homepage measure in a send run', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('stops after 3 errors in a row or past the time budget', () => {
    expect(canMeasure({ errors: 0, spentMs: 0 })).toBe(true)
    expect(canMeasure({ errors: 2, spentMs: DATO_BUDGET_MS - 1 })).toBe(true)
    expect(canMeasure({ errors: 3, spentMs: 0 })).toBe(false)
    expect(canMeasure({ errors: 0, spentMs: DATO_BUDGET_MS })).toBe(false)
  })

  it('with one pause a 429 is not waited out', async () => {
    const fetch = vi.fn(async () => new Response('', { status: 429 }))
    vi.stubGlobal('fetch', fetch)
    const wait = vi.fn(async () => {})
    expect(await pagespeed('https://example.com/', 'k', { wait, pauses: [0] })).toBe(null)
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(wait).not.toHaveBeenCalled()
  })
})

describe('first emails that could not be measured (2/12)', () => {
  it('falls back to v2 only in the last run of the last day of first emails', () => {
    expect(isLastFirstsRun({ slots: 1, waiting: 4, capLeft: 6 })).toBe(true)
    expect(isLastFirstsRun({ slots: 1, waiting: 150, capLeft: 6 })).toBe(false) // more days of first emails ahead
    expect(isLastFirstsRun({ slots: 3, waiting: 4, capLeft: 40 })).toBe(false) // more runs today
    expect(isLastFirstsRun({ slots: 1, waiting: 4, capLeft: 0 })).toBe(false) // cap reached or first emails paused
  })
  it('puts the stores that keep failing last, in the same order otherwise', () => {
    const d = (n: string, datoTries?: number) => ({ lead: { n, datoTries } })
    const items = [d('a', 2), d('b'), d('c', 1), d('e')]
    expect(fewestTriesFirst(items).map((x) => x.lead.n)).toEqual(['b', 'e', 'c', 'a'])
    expect(items[0].lead.n).toBe('a')
  })
})
