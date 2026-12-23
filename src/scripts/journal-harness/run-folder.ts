// scripts/journal-harness/run-folder.ts
//
// A RUN THAT DID NOT FINISH TAKES NOTHING WITH IT.
//
// A run's stills live only under the ignored output folder, so no commit
// holds them: the archived "before" stills of the dark scene are there and
// nowhere else. Three rules keep a run from being lost to the next one.
//
// - A LABEL THAT HOLDS A RUN IS REFUSED unless the run is asked to replace it
//   (`--replace`). A folder holds a run when it has a report.
// - A RUN IS TAKEN BESIDE ITS LABEL, in `<label>.partial`, and nothing is
//   touched until the bundles are built, the port is bound and the browser is
//   up. A run that dies on the way leaves the label as it was.
// - IT IS MOVED UNDER ITS LABEL ONLY WHEN IT IS WHOLE (every capture tried,
//   the report and the sheets written). And a run that replaces an earlier
//   one must also be sound: if any of its captures went wrong the earlier run
//   stays, and the new one stays beside it to be read.
//
// Node only. Each function is given the run's folder, not its label, so the
// spec can try them on a folder of its own.

import { existsSync, mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'

/** The file that makes a folder a run. */
export const REPORT_FILE = 'report.json'

/** Where a run is taken until it is whole. */
export const partialOf = (dir: string): string => `${dir}.partial`
/** Where the run being replaced waits for the moment of the swap. */
const asideOf = (dir: string): string => `${dir}.replaced`

/** Whether a folder holds a run. */
export const holdsRun = (dir: string): boolean => existsSync(resolve(dir, REPORT_FILE))

/** When the run a folder holds was taken, if its report says. */
function takenAt(dir: string): string {
  try {
    const report = JSON.parse(readFileSync(resolve(dir, REPORT_FILE), 'utf8')) as { takenAt?: unknown }
    return typeof report.takenAt === 'string' ? report.takenAt : ''
  } catch {
    return ''
  }
}

/** Refuse a label that already holds a run, unless this run is to replace it.
 *  Reads only; call it before any work is done. */
export function claimRun(dir: string, label: string, replace: boolean): void {
  if (!holdsRun(dir) || replace) return
  const when = takenAt(dir)
  throw new Error(
    `journal-harness: a run is already labelled "${label}"${when ? ` (taken ${when})` : ''}; `
    + 'nothing was touched. Give this run another --label, or pass --replace to put it in that run\'s place.',
  )
}

/** Start a run's own folder beside its label, empty. Whatever an earlier
 *  unfinished run left there is gone; the label itself is not touched. */
export function openPartial(dir: string): string {
  const partial = partialOf(dir)
  rmSync(partial, { recursive: true, force: true })
  mkdirSync(partial, { recursive: true })
  return partial
}

const sleep = (ms: number): void => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms) }

/** Rename a folder. On Windows a folder just written can be held for a moment
 *  by whatever is reading the new files; that is waited out, not failed on. */
function move(from: string, to: string): void {
  for (let tries = 0; ; tries++) {
    try {
      renameSync(from, to)
      return
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (tries >= 9 || (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES')) throw error
      sleep(200)
    }
  }
}

export interface Landed {
  /** Where the run is now. */
  readonly dir: string
  /** It stands under its label. False: the label's earlier run was kept, and
   *  this one is beside it, still in its `.partial` folder. */
  readonly underLabel: boolean
  /** It took an earlier run's place. */
  readonly replaced: boolean
}

/**
 * Move a whole run under its label. `sound` is whether every capture came
 * out: a run that is not sound never takes the place of one already there.
 *
 * The earlier run is set aside first and removed only once the new one stands
 * under the label; if the new one cannot be moved, the earlier one is put
 * back and the error is passed on.
 */
export function landRun(dir: string, sound: boolean): Landed {
  const partial = partialOf(dir)
  if (!holdsRun(partial)) throw new Error(`journal-harness: ${partial} is not a whole run (it has no ${REPORT_FILE}); nothing was moved`)
  const held = holdsRun(dir)
  if (held && !sound) return { dir: partial, underLabel: false, replaced: false }

  const aside = asideOf(dir)
  rmSync(aside, { recursive: true, force: true })
  const there = existsSync(dir)
  if (there) move(dir, aside)
  try {
    move(partial, dir)
  } catch (error) {
    if (there) move(aside, dir)
    throw error
  }
  if (there) rmSync(aside, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  return { dir, underLabel: true, replaced: held }
}
