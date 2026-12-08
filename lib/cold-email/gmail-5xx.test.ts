import { afterEach, describe, expect, it, vi } from 'vitest'
import { SendDeferred, alreadySent, gmail, isTransient, sendOnce } from './gmail.mjs'

afterEach(() => vi.unstubAllGlobals())

describe('Gmail 5xx on reads (D-5, 8/12)', () => {
  it('tries a read 2 more times with a growing pause, then gives up', async () => {
    const replies = [new Response('backend error', { status: 503 }), new Response('backend error', { status: 503 }), new Response('{"id":"t1"}')]
    const fetchMock = vi.fn(async () => replies.shift())
    vi.stubGlobal('fetch', fetchMock)
    expect(await gmail('token', { serverPauseMs: 1 }).thread('t1')).toEqual({ id: 't1' })
    expect(fetchMock).toHaveBeenCalledTimes(3)
    vi.stubGlobal('fetch', async () => new Response('backend error', { status: 503 }))
    await expect(gmail('token', { serverPauseMs: 1 }).thread('t1')).rejects.toMatchObject({ status: 503 })
  })
  it('never repeats a send by itself', async () => {
    const fetchMock = vi.fn(async () => new Response('backend error', { status: 503 }))
    vi.stubGlobal('fetch', fetchMock)
    await expect(gmail('token', { serverPauseMs: 1 }).send('raw')).rejects.toMatchObject({ status: 503 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

/** A fake mailbox: `send` follows the script (an error or 'ok'), `sent` is what Gmail really has in Sent. */
const mailbox = (script: ('503' | 'reset' | '400' | 'ok' | 'delivered-503')[]) => {
  const sent: { id: string; threadId: string; to: string; subject: string }[] = []
  const calls = { send: 0 }
  const api = {
    send: async (_raw: string, threadId?: string) => {
      calls.send++
      const step = script.shift()
      const message = { id: `m${calls.send}`, threadId: threadId || `t${calls.send}`, to: 'Sara <sara@acme.it>', subject: 'Acme' }
      if (step === 'ok') return (sent.push(message), { id: message.id, threadId: message.threadId })
      if (step === 'delivered-503') sent.push(message) // Gmail sent it, then answered 503
      if (step === 'reset') throw new Error('fetch failed: ECONNRESET')
      throw Object.assign(new Error(`Gmail POST /messages/send -> ${step}`), { status: Number(step === 'delivered-503' ? 503 : step) })
    },
    search: async () => ({ messages: sent.map(({ id }) => ({ id })) }),
    messageHeaders: async (id: string) => sent.find((m) => m.id === id)!,
  }
  return { api, sent, calls }
}
const msg = { raw: 'raw', to: 'sara@acme.it', subject: 'Acme' }
const opts = { pauseMs: 1, wait: async () => {} }

describe('sendOnce: at most one email (D-5, 8/12)', () => {
  it('5xx, then the next try goes out: one email', async () => {
    const box = mailbox(['503', 'ok'])
    expect(await sendOnce(box.api, msg, opts)).toEqual({ id: 'm2', threadId: 't2' })
    expect(box.sent).toHaveLength(1)
  })
  it('already sent: a 5xx after Gmail delivered it is not sent again', async () => {
    const box = mailbox(['delivered-503', 'ok'])
    expect(await sendOnce(box.api, msg, opts)).toEqual({ id: 'm1', threadId: 't1', recovered: true })
    expect(box.calls.send).toBe(1)
    expect(box.sent).toHaveLength(1)
  })
  it('already sent after a dropped connection, in a follow-up thread: found, not repeated', async () => {
    const box = mailbox(['reset'])
    box.api.send = async (_raw: string, threadId?: string) => {
      box.calls.send++
      box.sent.push({ id: 'm1', threadId: threadId!, to: 'sara@acme.it', subject: 'Re: Acme' })
      throw new Error('fetch failed: socket hang up')
    }
    expect(await sendOnce(box.api, { ...msg, subject: 'Re: Acme', threadId: 'th' }, opts)).toEqual({ id: 'm1', threadId: 'th', recovered: true })
    expect(box.calls.send).toBe(1)
  })
  it('still failing after 2 more tries: deferred to the next run, nothing sent', async () => {
    const box = mailbox(['503', '503', '503'])
    await expect(sendOnce(box.api, msg, opts)).rejects.toBeInstanceOf(SendDeferred)
    expect(box.calls.send).toBe(3)
    expect(box.sent).toHaveLength(0)
  })
  it('delivered on the last try with an error: found by the final check', async () => {
    const box = mailbox(['503', '503', 'delivered-503'])
    expect(await sendOnce(box.api, msg, opts)).toMatchObject({ id: 'm3', recovered: true })
    expect(box.sent).toHaveLength(1)
  })
  it('a 4xx is not retried', async () => {
    const box = mailbox(['400', 'ok'])
    await expect(sendOnce(box.api, msg, opts)).rejects.toMatchObject({ status: 400 })
    expect(box.calls.send).toBe(1)
  })
  it('waits more before each new try', async () => {
    const waits: number[] = []
    const box = mailbox(['503', '503', 'ok'])
    await sendOnce(box.api, msg, { pauseMs: 10, wait: async (ms: number) => waits.push(ms) })
    expect(waits).toEqual([10, 20])
  })
  it('matches only our email to that address with that subject', async () => {
    const api = {
      search: async () => ({ messages: [{ id: 'a' }, { id: 'b' }] }),
      messageHeaders: async (id: string) => (id === 'a' ? { id, threadId: 'x', to: 'sara@acme.it', subject: 'Another' } : { id, threadId: 'y', to: 'ugo@acme.it', subject: 'Acme' }),
    }
    expect(await alreadySent(api, { to: 'sara@acme.it', subject: 'Acme', since: 0 })).toBeNull()
    expect(isTransient({ status: 503 })).toBe(true)
    expect(isTransient(new Error('ECONNRESET'))).toBe(true)
    expect(isTransient({ status: 429 })).toBe(false)
  })
})
