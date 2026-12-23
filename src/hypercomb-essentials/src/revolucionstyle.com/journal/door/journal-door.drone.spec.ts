// revolucionstyle.com/journal/door/journal-door.drone.spec.ts
//
// The door's one bee (W3-10): it registers itself and nothing else; it sleeps
// until the journal's view is entered, by the build's own judge, which every
// door produces (the minimal host as well as the web shell's visitor page);
// woken on a door (a published door, or a shell started read-only) it watches
// once; woken in a participant's own hive it watches nothing; the door's mount
// said later starts it if the shell has become a door; the bee leaving stops it.

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { EffectBus } from '@hypercomb/core'

const registered = new Map<string, unknown>()
;(window as unknown as { ioc: unknown }).ioc = {
  register: (key: string, value: unknown) => { registered.set(key, value) },
  get: () => undefined,
}

const { JournalDoorDrone } = await import('./journal-door.drone.js')

const here = dirname(fileURLToPath(import.meta.url))
const ESSENTIALS_SRC = join(here, '..', '..', '..')
const rel = (path: string): string => relative(ESSENTIALS_SRC, path).split('\\').join('/')

/** The package's own sources, as the build reads them: no spec, no test helper, no generated barrel. */
function packageSources(): Map<string, string> {
  const generated = new Set(['essentials-keys.ts', 'side-effects.ts', 'preload-effects.ts', 'sleeping-effects.ts', 'index.ts'])
  const out = new Map<string, string>()
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name)
      if (statSync(path).isDirectory()) { if (name !== 'node_modules') walk(path); continue }
      if (!name.endsWith('.ts') || name.endsWith('.d.ts') || /\.(spec|test)\.ts$/.test(name) || generated.has(name)) continue
      out.set(rel(path), readFileSync(path, 'utf8'))
    }
  }
  walk(ESSENTIALS_SRC)
  return out
}

describe('the door\'s bee', () => {
  it('registers itself under its key, and renders the journal\'s view', () => {
    expect(registered.get('@revolucionstyle.com/JournalDoorDrone')).toBeInstanceOf(JournalDoorDrone)
    const bee = new JournalDoorDrone({ door: () => false })
    expect(bee.renders).toEqual(['journal'])
    expect((bee as unknown as { listens: string[] }).listens).toEqual(['preview:mode'])
    bee.markDisposed()
  })

  it('sleeps until the journal is entered, by the build\'s own judge', async () => {
    const classifier = pathToFileURL(join(ESSENTIALS_SRC, '..', 'scripts', 'passive-queen.ts')).href
    type Verdict = { sleeps?: boolean; passive?: boolean; renders?: string[]; why?: string }
    type Judge = (file: string, source: string, others: ReadonlyMap<string, string>) => Verdict
    const { passiveQueen, viewSleeper } = await import(/* @vite-ignore */ classifier) as { passiveQueen: Judge; viewSleeper: Judge }
    const others = packageSources()
    const file = rel(join(here, 'journal-door.drone.ts'))
    const source = others.get(file)
    expect(source, 'the package sources were read without the bee').toBeDefined()
    expect(passiveQueen(file, source!, others)).toMatchObject({ passive: false })
    expect(viewSleeper(file, source!, others)).toEqual({ sleeps: true, renders: ['journal'] })
  }, 60_000)

  it('woken on a door, it watches once; the bee leaving stops it', () => {
    let started = 0
    let stopped = 0
    const bee = new JournalDoorDrone({ door: () => true, watch: () => { started++; return () => { stopped++ } } })
    expect([started, stopped]).toEqual([1, 0])
    // The door's mount said (again): still the one watch.
    EffectBus.emit('preview:mode', { active: true, segments: ['cigar-journal'] })
    EffectBus.emit('preview:mode', { active: true, segments: ['cigar-journal'] })
    expect([started, stopped]).toEqual([1, 0])
    bee.markDisposed()
    expect(stopped).toBe(1)
    EffectBus.emit('preview:mode', null)
  })

  it('a shell started read-only is a door: the minimal host says nothing on the bus, and it watches all the same', async () => {
    EffectBus.emit('preview:mode', null)
    ;(globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ = true
    try {
      let started = 0
      const bee = new JournalDoorDrone({ watch: () => { started++; return () => undefined } })
      expect(started).toBe(1)
      bee.markDisposed()
    } finally {
      ;(globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ = undefined
    }
  })

  it('woken in a participant\'s own hive, it watches nothing; a shell that becomes a door starts when its mount is said', () => {
    EffectBus.emit('preview:mode', null)
    let door = false
    let started = 0
    const bee = new JournalDoorDrone({ door: () => door, watch: () => { started++; return () => undefined } })
    expect(started).toBe(0)
    door = true
    EffectBus.emit('preview:mode', { active: true, segments: ['cigar-journal'] })
    expect(started).toBe(1)
    bee.markDisposed()
    EffectBus.emit('preview:mode', null)
  })
})
