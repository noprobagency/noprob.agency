import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pushWithRetry } from './git-sync.mjs'

describe('pushWithRetry', () => {
  it('tries 3 times, aborts a half rebase between tries, never throws', () => {
    const calls: string[] = []
    const logs: string[] = []
    const waits: number[] = []
    const git = (args: string[]) => {
      calls.push(args[0])
      if (args[0] === 'push') throw new Error('fatal: Recv failure: Connection reset by peer')
    }
    expect(pushWithRetry('/x', { git, log: (m) => logs.push(m), wait: (ms) => waits.push(ms), pauseMs: 10 })).toBe(false)
    expect(calls.filter((c) => c === 'push')).toHaveLength(3)
    expect(calls.filter((c) => c === 'rebase')).toHaveLength(3)
    expect(waits).toEqual([10, 20])
    expect(logs[0]).toMatch(/dopo 3 tentativi.*Connection reset.*giro dopo/)
  })
  it('stops at the first push that works', () => {
    let n = 0
    const git = (args: string[]) => {
      if (args[0] === 'push' && ++n < 2) throw new Error('reset')
    }
    expect(pushWithRetry('/x', { git, wait: () => {}, log: () => {} })).toBe(true)
    expect(n).toBe(2)
  })
  it('pushes a real commit to a local remote', () => {
    const root = mkdtempSync(join(tmpdir(), 'gitsync-'))
    const run = (cwd: string, ...a: string[]) => execFileSync('git', ['-C', cwd, ...a], { encoding: 'utf8', stdio: 'pipe' })
    run(root, 'init', '-q', '--bare', '-b', 'main', 'origin.git')
    run(root, 'clone', '-q', join(root, 'origin.git'), 'clone')
    const clone = join(root, 'clone')
    writeFileSync(join(clone, 'a.txt'), 'a')
    run(clone, 'add', '.')
    run(clone, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'a')
    run(clone, 'push', '-q', '-u', 'origin', 'main')
    writeFileSync(join(clone, 'a.txt'), 'b')
    run(clone, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qam', 'b')
    expect(pushWithRetry(clone, { log: () => {} })).toBe(true)
    expect(run(join(root, 'origin.git'), 'log', '--oneline', 'main').trim().split('\n')).toHaveLength(2)
  })
})
