import { describe, expect, it } from 'vitest'
import { addressOf, inboundOutcome, inboundQuery, readInbound } from './inbound.mjs'
import { applyOutcome } from './replies.mjs'
import { dueStep } from './sequence.mjs'
import { refusals } from './suppression.mjs'

const lead = (over: Record<string, unknown> = {}, seq: Record<string, unknown> = {}): Record<string, unknown> & { segment: string; sequence: Record<string, unknown> } => ({
  domain: 'acme.com',
  email: 'Sam@acme.com',
  brand: 'Acme',
  line: 'us',
  lang: 'en',
  segment: 'target',
  reason: null,
  sequence: { threadId: 't1', version: 'us2', sent: [{ step: 'e1', date: '2026-12-02' }], stoppedAt: null, stopReason: null, ...seq },
  ...over,
})
const msg = (over: { from?: string; subject?: string; text?: string; id?: string; threadId?: string; headers?: { name: string; value: string }[]; at?: string } = {}) => ({
  id: over.id || 'm1',
  threadId: over.threadId || 'new',
  internalDate: String(Date.parse(over.at || '2026-12-02T18:37:00Z')),
  snippet: over.text ?? 'Thank you for reaching out',
  payload: { headers: [{ name: 'From', value: over.from || 'Sam Lee <sam@acme.com>' }, { name: 'Subject', value: over.subject ?? 'Going to pass for now' }, ...(over.headers || [])] },
})
/** A mailbox with these messages, newest first as Gmail returns them; records what is downloaded. */
const mailbox = (messages: ReturnType<typeof msg>[]) => {
  const calls: string[] = []
  return {
    calls,
    searchAll: async (q: string) => (calls.push(`search ${q}`), messages.map(({ id, threadId }) => ({ id, threadId }))),
    messageFrom: async (id: string) => (calls.push(`from ${id}`), messages.find((m) => m.id === id)!.payload.headers[0].value),
    message: async (id: string) => (calls.push(`read ${id}`), messages.find((m) => m.id === id)!),
  }
}
const days = Array.from({ length: 40 }, (_, i) => new Date(Date.UTC(2026, 11, 3 + i)).toISOString().slice(0, 10))

describe('replies outside the sequence thread (2/12)', () => {
  it('a no only in the subject of a new email: recorded with its domain, no send follows', async () => {
    const l = lead()
    const leads = [l]
    const found = await readInbound(mailbox([msg()]), leads)
    expect(found.map((x) => x.outcome)).toEqual(['optout'])
    applyOutcome(leads, found[0].lead, found[0].outcome, '2026-12-03')
    expect(l).toMatchObject({ segment: 'suppressed', reason: 'opt-out' })
    expect(refusals(leads)).toEqual(['Sam@acme.com', '@acme.com'])
    expect(days.filter((d) => dueStep(l, d))).toEqual([])
    expect(await readInbound(mailbox([msg()]), leads)).toEqual([]) // recorded once
  })
  it('a real question in a new email: warm, no follow-up follows', async () => {
    const l = lead()
    const [x] = await readInbound(mailbox([msg({ subject: 'Your email', text: 'How much would this cost?' })]), [l])
    expect(x.outcome).toBe('reply')
    applyOutcome([l], l, x.outcome, '2026-12-03')
    expect(l.segment).toBe('warm')
    expect(days.filter((d) => dueStep(l, d))).toEqual([])
  })
  it('reads every lead we wrote to, whatever its state, and a no after a first reply', async () => {
    for (const l of [lead({ segment: 'warm' }, { stopReason: 'reply' }), lead({ segment: 'review', reason: 'x' }, { stopReason: 'store replied' }), lead({ segment: 'shopify' }), lead({ segment: 'review', reason: 'non-B2C: x' }, { stopReason: 'non-B2C' })])
      expect((await readInbound(mailbox([msg()]), [l])).map((x) => x.outcome)).toEqual(['optout'])
  })
  it('skips threads already read, unknown senders, leads never written to and who already said no', async () => {
    const inThread = mailbox([msg({ threadId: 't1' })])
    expect(await readInbound(inThread, [lead()])).toEqual([])
    expect(inThread.calls).toHaveLength(1) // only the search
    const unknown = mailbox([msg({ from: 'shop@other.com' })])
    expect(await readInbound(unknown, [lead()])).toEqual([])
    expect(unknown.calls.filter((c) => c.startsWith('read'))).toEqual([]) // never downloaded
    expect(await readInbound(mailbox([msg()]), [lead({}, { sent: [], threadId: null })])).toEqual([])
    expect(await readInbound(mailbox([msg()]), [lead({ segment: 'suppressed' })])).toEqual([])
  })
  it('newsletters, automatic replies and older mail of the same address say nothing', () => {
    expect(inboundOutcome(lead(), msg({ subject: 'Sale', headers: [{ name: 'List-Unsubscribe', value: '<x>' }] }))).toBeNull()
    expect(inboundOutcome(lead(), msg({ subject: 'Sale', headers: [{ name: 'Precedence', value: 'bulk' }] }))).toBeNull()
    expect(inboundOutcome(lead(), msg({ subject: 'Automatic reply: Acme', text: 'not interested in spam' }))).toBeNull()
    expect(inboundOutcome(lead(), msg({ headers: [{ name: 'Auto-Submitted', value: 'auto-replied' }] }))).toBeNull()
    expect(inboundOutcome(lead(), msg({ subject: 'SPAM BLOCKER VERIFICATION from sam@acme.com verify#vIOt', text: 'REPLY TO VERIFY YOU ARE NOT A SPAM SOURCE' }))).toBeNull()
    expect(inboundOutcome(lead(), msg({ at: '2026-11-20T10:00:00Z' }))).toBeNull()
  })
  it('parses the sender and never searches our own mail', () => {
    expect(addressOf('"Lee, Sam" <Sam@Acme.com>')).toBe('sam@acme.com')
    expect(addressOf('sam@acme.com')).toBe('sam@acme.com')
    expect(inboundQuery()).toBe('in:anywhere -in:sent -in:drafts -from:noprob.agency newer_than:7d')
  })
})
