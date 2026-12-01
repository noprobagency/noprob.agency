// Git from the node scripts of the Mac runner (D-107, 1/12/2026): every call has a 60 s cap
// and a push is tried up to 3 times (pull --rebase, push). A push that still fails is not an
// error of the run: the state stays committed in the clone and agenti-mac.sh publishes it at
// the end of the run or on the next one. On 1/12 a "Connection reset by peer" on the CRM push
// stopped the morning review.

import { execFileSync } from 'node:child_process'

export const GIT_TIMEOUT_MS = 60_000

/**
 * git -C repo ...args, capped at GIT_TIMEOUT_MS. Throws on error or timeout.
 * @param {string} repo
 * @param {string[]} args
 * @param {{ timeout?: number }} [opts]
 * @returns {string} stdout
 */
export function gitIn(repo, args, { timeout = GIT_TIMEOUT_MS } = {}) {
  return execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', timeout, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'pipe'] })
}

const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

/**
 * pull --rebase --autostash and push, up to `tries` times. A rebase left half done by a failed
 * try is aborted before the next. Never throws.
 * @param {string} repo
 * @param {{ tries?: number, pauseMs?: number, git?: (args: string[]) => unknown, log?: (msg: string) => void, wait?: (ms: number) => void }} [opts]
 * @returns {boolean} true when pushed
 */
export function pushWithRetry(repo, { tries = 3, pauseMs = 5_000, git = (args) => gitIn(repo, args), log = (m) => console.error(m), wait = pause } = {}) {
  for (let t = 1; t <= tries; t++) {
    try {
      git(['pull', '--rebase', '--autostash', '-q'])
      git(['push', '-q'])
      return true
    } catch (err) {
      try {
        git(['rebase', '--abort'])
      } catch {
        // no rebase in progress
      }
      const msg = String(/** @type {Error} */ (err).message || err).split('\n')[0]
      if (t === tries) {
        log(`push non riuscita dopo ${tries} tentativi (${msg}): pubblico al giro dopo`)
        return false
      }
      wait(pauseMs * t)
    }
  }
  return false
}
