// @vitest-environment node
//
// scripts/journal-harness/run-folder.spec.ts
//
// A run that did not finish takes nothing with it: a label that holds a run
// is refused unless the run is to replace it, a run is taken beside its
// label, and it takes the label's place only when it is whole (and, when it
// replaces one, sound). Tried on folders made for the spec under the ignored
// output; the runs the driver has taken are left alone.

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { OUT, assertIgnored } from './paths.js'
import { REPORT_FILE, claimRun, holdsRun, landRun, openPartial, partialOf } from './run-folder.js'

let scratch = ''
let count = 0

beforeAll(() => {
  assertIgnored(OUT)
  mkdirSync(OUT, { recursive: true })
  scratch = mkdtempSync(resolve(OUT, 'spec-run-folder-'))
})

afterAll(() => {
  if (scratch) rmSync(scratch, { recursive: true, force: true })
})

/** A label's folder of its own, not yet made. */
const fresh = (): string => resolve(scratch, `label-${++count}`)

/** Put a run in a folder: a report saying when, and one still. */
function putRun(dir: string, takenAt: string, still = 'one.png'): void {
  mkdirSync(dir, { recursive: true })
  writeFileSync(resolve(dir, REPORT_FILE), JSON.stringify({ label: 'x', takenAt }))
  writeFileSync(resolve(dir, still), takenAt)
}

const takenAtOf = (dir: string): string => (JSON.parse(readFileSync(resolve(dir, REPORT_FILE), 'utf8')) as { takenAt: string }).takenAt

/** What is left in the scratch folder for this label, by name. */
const around = (dir: string): string[] => {
  const name = dir.slice(scratch.length + 1)
  return readdirSync(scratch).filter(entry => entry === name || entry.startsWith(`${name}.`)).sort()
}

describe('claiming a label', () => {
  it('lets a label that holds no run be taken', () => {
    const dir = fresh()
    expect(() => claimRun(dir, 'now', false)).not.toThrow()
    // A folder with no report is not a run.
    mkdirSync(dir)
    writeFileSync(resolve(dir, 'stray.png'), 'x')
    expect(holdsRun(dir)).toBe(false)
    expect(() => claimRun(dir, 'now', false)).not.toThrow()
  })

  it('refuses a label that holds a run, says when that run was taken, and touches nothing', () => {
    const dir = fresh()
    putRun(dir, '2026-12-08T19:16:00.000Z')
    expect(() => claimRun(dir, 'before', false)).toThrow(/a run is already labelled "before" \(taken 2026-12-08T19:16:00\.000Z\).*--replace/)
    expect(takenAtOf(dir)).toBe('2026-12-08T19:16:00.000Z')
    expect(around(dir)).toEqual([dir.slice(scratch.length + 1)])
  })

  it('lets a run that is to replace it take the label', () => {
    const dir = fresh()
    putRun(dir, 'earlier')
    expect(() => claimRun(dir, 'before', true)).not.toThrow()
    expect(takenAtOf(dir)).toBe('earlier')
  })
})

describe('a run beside its label', () => {
  it('is taken in a folder of its own, empty, and leaves the label as it was', () => {
    const dir = fresh()
    putRun(dir, 'earlier')
    mkdirSync(partialOf(dir))
    writeFileSync(resolve(partialOf(dir), 'left-by-a-run-that-died.png'), 'x')
    const partial = openPartial(dir)
    expect(partial).toBe(`${dir}.partial`)
    expect(readdirSync(partial)).toEqual([])
    expect(takenAtOf(dir)).toBe('earlier')
  })

  it('is not moved until it is whole', () => {
    const dir = fresh()
    putRun(dir, 'earlier')
    const partial = openPartial(dir)
    writeFileSync(resolve(partial, 'one.png'), 'half')
    expect(() => landRun(dir, true)).toThrow(/not a whole run/)
    expect(takenAtOf(dir)).toBe('earlier')
    expect(existsSync(resolve(partial, 'one.png'))).toBe(true)
  })
})

describe('landing a run', () => {
  it('moves a whole run under a label that held none', () => {
    const dir = fresh()
    putRun(openPartial(dir), 'new')
    expect(landRun(dir, true)).toEqual({ dir, underLabel: true, replaced: false })
    expect(takenAtOf(dir)).toBe('new')
    expect(around(dir)).toEqual([dir.slice(scratch.length + 1)])
  })

  it('moves a run that went wrong under a label that held none: there was nothing to keep', () => {
    const dir = fresh()
    putRun(openPartial(dir), 'new')
    expect(landRun(dir, false)).toEqual({ dir, underLabel: true, replaced: false })
    expect(takenAtOf(dir)).toBe('new')
  })

  it('replaces the earlier run with a sound one, and leaves nothing of the swap behind', () => {
    const dir = fresh()
    putRun(dir, 'earlier', 'old.png')
    putRun(openPartial(dir), 'new', 'new.png')
    expect(landRun(dir, true)).toEqual({ dir, underLabel: true, replaced: true })
    expect(takenAtOf(dir)).toBe('new')
    expect(existsSync(resolve(dir, 'old.png'))).toBe(false)
    expect(existsSync(resolve(dir, 'new.png'))).toBe(true)
    expect(around(dir)).toEqual([dir.slice(scratch.length + 1)])
  })

  it('keeps the earlier run when the new one went wrong, and leaves the new one beside it', () => {
    const dir = fresh()
    putRun(dir, 'earlier')
    putRun(openPartial(dir), 'new')
    expect(landRun(dir, false)).toEqual({ dir: partialOf(dir), underLabel: false, replaced: false })
    expect(takenAtOf(dir)).toBe('earlier')
    expect(takenAtOf(partialOf(dir))).toBe('new')
  })

  it('clears a label folder that held no run when a run lands on it', () => {
    const dir = fresh()
    mkdirSync(dir)
    writeFileSync(resolve(dir, 'stray.png'), 'x')
    putRun(openPartial(dir), 'new')
    expect(landRun(dir, false)).toEqual({ dir, underLabel: true, replaced: false })
    expect(existsSync(resolve(dir, 'stray.png'))).toBe(false)
  })
})
