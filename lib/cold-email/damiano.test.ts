import { describe, expect, it } from 'vitest'
import { directTake, gateImport, helloPayload, helloTake, importVerdict, pickQueue, readyItaly } from './damiano.mjs'

const row = (over = {}) => ({ brand: 'Acme', domain: 'www.acme.it', name: 'Sara De Luca', title: 'CEO', email: 'sara@acme.it', linkedin: 'https://linkedin.com/in/sara', city: 'Verona', ...over })

describe('Damiano queue', () => {
  it('keeps only free stores, once each', () => {
    const seen = { used: { 'used.it': {} }, domains: new Set(['taken.it']), emails: new Set(['x@other.it']), suppressed: new Set(['@nope.it', 'no@yes.it']) }
    const rows = [row(), row({ email: 'b@acme.it' }), row({ domain: 'used.it', email: 'a@used.it' }), row({ domain: 'taken.it', email: 'a@taken.it' }), row({ domain: 'other.it', email: 'x@other.it' }), row({ domain: 'nope.it', email: 'a@nope.it' }), row({ domain: 'yes.it', email: 'no@yes.it' })]
    expect(pickQueue(rows, seen).map((r) => r.email)).toEqual(['sara@acme.it'])
  })

  it('builds a Gojiberry contact with the email and an Italian location', () => {
    expect(helloPayload(row(), 65682)).toMatchObject({ firstName: 'Sara', lastName: 'De Luca', website: 'https://acme.it', location: 'Verona, Italy', email: 'sara@acme.it', listId: 65682 })
  })
})

describe('channel top-up', () => {
  const rows = (linkedin: number, without: number) => [
    ...Array.from({ length: linkedin }, (_, i) => ({ email: `l${i}@a.it`, linkedin: `in/${i}` })),
    ...Array.from({ length: without }, (_, i) => ({ email: `n${i}@a.it` })),
  ]

  it('tops hello@ up to the daily limit even above the old threshold', () => {
    expect(helloTake(rows(74, 10), 30)).toHaveLength(20)
    expect(helloTake(rows(74, 10), 50)).toHaveLength(0)
    expect(helloTake(rows(3, 10), 0).every((r) => r.linkedin)).toBe(true)
  })

  it('tops the direct channel up when it could not fill a day', () => {
    expect(directTake(rows(0, 90), 40)).toHaveLength(20)
    expect(directTake(rows(0, 90), 50)).toHaveLength(0)
  })

  it('keeps the hello@ reserve of LinkedIn rows out of the direct channel', () => {
    expect(directTake(rows(74, 5), 0).map((r) => r.email)).toEqual(['n0@a.it', 'n1@a.it', 'n2@a.it', 'n3@a.it', 'n4@a.it'])
    const take = directTake(rows(130, 5), 0)
    expect(take).toHaveLength(35)
    expect(take.filter((r) => r.linkedin)).toHaveLength(30)
  })
  it('takes the LinkedIn rows too when hello@ keeps no reserve', () => {
    expect(directTake(rows(74, 5), 0, 0)).toHaveLength(60)
  })
})

describe('feed threshold', () => {
  const lead = (o: Record<string, unknown>) => ({ segment: 'target', sequence: { sent: [], stoppedAt: null }, ...o })
  it('counts only Italian first emails ready', () => {
    const leads = [
      ...Array.from({ length: 30 }, () => lead({})),
      ...Array.from({ length: 150 }, () => lead({ line: 'us' })),
      lead({ sequence: { sent: [{ step: 'e1' }], stoppedAt: null } }),
      lead({ segment: 'review' }),
      lead({ sequence: { sent: [], stoppedAt: '2026-11-20' } }),
    ]
    expect(readyItaly(leads)).toBe(30)
    expect(directTake(Array.from({ length: 339 }, (_, i) => ({ email: `n${i}@a.it`, domain: `s${i}.it` })), readyItaly(leads), 0)).toHaveLength(30)
  })
})

describe('import filters (D-109)', () => {
  const shop = { b2c: true, reason: null }

  it('lets a consumer store in when email and brand match the site', () => {
    expect(importVerdict(row(), shop)).toBeNull()
    expect(importVerdict(row({ email: 'sara.acme@gmail.com' }), shop)).toBeNull()
  })

  it('keeps out non-B2C stores and off-site company emails, not legal names unlike the site', () => {
    expect(importVerdict(row(), { b2c: false, reason: 'no add to cart' })).toBe('non-B2C: no add to cart')
    expect(importVerdict(row({ email: 'sara@pools-usa.com' }), shop)).toBe('email fuori dominio')
    expect(importVerdict(row({ brand: 'A.G. Rossi & Figli' }), shop)).toBeNull()
  })

  it('leaves a site that does not answer in the queue for another day', () => {
    expect(importVerdict(row(), { b2c: false, reason: 'site unreachable' })).toBe('wait')
    expect(importVerdict(row(), null)).toBe('wait')
  })

  it('splits the rows taken today without checking the ones already out', async () => {
    const asked: string[] = []
    const check = async (d: string) => {
      asked.push(d)
      return d === 'b2b.it' ? { b2c: false, reason: 'B2B: ingrosso' } : d === 'down.it' ? { b2c: false, reason: 'site unreachable' } : shop
    }
    const rows = [row(), row({ brand: 'B2b', domain: 'b2b.it', email: 'a@b2b.it' }), row({ brand: 'Down', domain: 'down.it', email: 'a@down.it' }), row({ brand: 'Off', domain: 'off.it', email: 'a@other.com' })]
    const { pass, out } = await gateImport(rows, check)
    expect(pass.map((r) => r.domain)).toEqual(['www.acme.it'])
    expect(out.map((o) => o.reason)).toEqual(['non-B2C: B2B: ingrosso', 'email fuori dominio'])
    expect(asked).toEqual(['acme.it', 'b2b.it', 'down.it'])
  })
})
