// revolucionstyle.com/journal/door/door-lifecycle.spec.ts
//
// ONE RULE FOR A WRITER'S OWN DOOR'S ROOT (W3-10). The scene's lifecycle
// (decor/scene/seams/lifecycle.ts `sealedRoot`, `atDoorRoot`) is to ask the
// door's answer (door-standing.ts) rather than keep a copy of its own
// (integrator note; the patch is .tmp/W3-10/integrate/). Either way the two
// must agree, place by place, on a published door: the scene offers no way
// out exactly where the door's standing says `sealed`. Here both read the
// same warm index, a door's mount said and not said, the hive's own root
// included.
//
// Once the lifecycle asks the door, two more are checked, by themselves: a
// shell marked only read-only (the minimal host, which never stamps the
// visitor mark) is held at a writer's own door's root as well, and the
// lifecycle reads neither the visitor mark nor the visit engine's word
// itself. `JOURNAL_DOOR_SCENE=1` runs the first whatever the tree says (the
// proof run that applies the patch in memory).

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EffectBus } from '@hypercomb/core'
import { JOURNAL_DOOR_PREVIEW, journalDoorStanding } from './door-standing.js'

/** What each place opens as, as the hive's warm index answers it: its own mark, else the nearest ancestor's. */
const opensAs = vi.hoisted(() => new Map<string, string>())
vi.mock('../../../commands/decoration-kind-index.js', async importOriginal => ({
  ...await importOriginal<typeof import('../../../commands/decoration-kind-index.js')>(),
  defaultViewWithinSegments: (segments: readonly string[]): string => {
    for (let depth = segments.length; depth >= 0; depth--) {
      const view = opensAs.get(segments.slice(0, depth).join('/'))
      if (view) return view
    }
    return ''
  },
}))

type Lifecycle = typeof import('../../decor/scene/seams/lifecycle.js')['sceneLifecycle']

const LIFECYCLE = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'decor', 'scene', 'seams', 'lifecycle.ts')
/** The lifecycle's own code, comments left out. */
const lifecycleCode = (): string => readFileSync(LIFECYCLE, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
/** The lifecycle asks the door (in the tree). */
const asks = /from\s+['"](?:\.\.\/)+journal\/door\/door-standing\.js['"]/.test(lifecycleCode())
const forced = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.['JOURNAL_DOOR_SCENE'] === '1'

const lineage = Object.assign(new EventTarget(), { here: [] as string[], explorerSegments(): string[] { return [...this.here] } })
const viewMode = Object.assign(new EventTarget(), { mode: 'journal', setMode(next: string): void { viewMode.mode = next } })

let lifecycle: Lifecycle
let unbind: (() => void) | null = null

beforeEach(async () => {
  ;(window as unknown as { ioc: unknown }).ioc = {
    get: (key: string) => ({ '@hypercomb.social/Lineage': lineage, '@hypercomb.social/ViewMode': viewMode } as Record<string, unknown>)[key],
    register: () => undefined,
  }
  document.documentElement.dataset['hypercombMode'] = 'visitor'
  lifecycle = (await import('../../decor/scene/seams/lifecycle.js')).sceneLifecycle
})

afterEach(() => {
  unbind?.()
  unbind = null
  opensAs.clear()
  delete document.documentElement.dataset['hypercombMode']
  ;(globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ = undefined
  EffectBus.emit(JOURNAL_DOOR_PREVIEW, null)
})

/** A door: what its places open as, and where its creation is mounted (null: never said). */
function door(opens: Record<string, string>, mount: readonly string[] | null): void {
  for (const [place, view] of Object.entries(opens)) opensAs.set(place, view)
  EffectBus.emit(JOURNAL_DOOR_PREVIEW, mount ? { active: true, segments: mount } : { active: false })
  unbind = lifecycle.bind({ change: () => undefined, escape: () => undefined })
}

/** At each place: the scene offers a way out exactly where the door's standing does not say sealed. */
function agreeAt(places: readonly (readonly string[])[]): Array<{ at: string; sealed: boolean }> {
  return places.map(at => {
    lineage.here = [...at]
    const sealed = journalDoorStanding(at).sealed
    expect(lifecycle.closable(), `at /${at.join('/')}`).toBe(!sealed)
    return { at: at.join('/'), sealed }
  })
}

describe('the door\'s root, as the scene and the door read it', () => {
  it('a writer\'s own door, its mount said: held at the root only', () => {
    door({ 'cigar-journal': 'journal' }, ['cigar-journal'])
    expect(agreeAt([['cigar-journal'], ['cigar-journal', 'padron-2026-12-18-a1'], ['cigar-journal', 'padron-2026-12-18-a1', 'cigar']]))
      .toEqual([{ at: 'cigar-journal', sealed: true }, { at: 'cigar-journal/padron-2026-12-18-a1', sealed: false }, { at: 'cigar-journal/padron-2026-12-18-a1/cigar', sealed: false }])
  })

  it('a writer\'s own door, its mount never said: the first level stood on is the root', () => {
    door({ 'cigar-journal': 'journal' }, null)
    expect(agreeAt([['cigar-journal'], ['cigar-journal', 'padron-2026-12-18-a1']]).map(one => one.sealed)).toEqual([true, false])
  })

  it('a mount deeper than one level', () => {
    door({ 'journals/cigar-journal': 'journal' }, ['journals', 'cigar-journal'])
    expect(agreeAt([['journals', 'cigar-journal'], ['journals', 'cigar-journal', 'padron-2026-12-18-a1']]).map(one => one.sealed)).toEqual([true, false])
  })

  it('the hive\'s own root, nothing said: held where the hive opens as the journal, free where it does not', () => {
    door({ '': 'journal' }, null)
    expect(agreeAt([[]]).map(one => one.sealed)).toEqual([true])
    unbind?.()
    opensAs.clear()
    door({}, null)
    expect(agreeAt([[]]).map(one => one.sealed)).toEqual([false])
  })

  it('the section of a site: the journal is a way in, held nowhere', () => {
    door({ revolucion: 'website', 'revolucion/cigar-journal': 'journal' }, ['revolucion'])
    expect(agreeAt([['revolucion'], ['revolucion', 'cigar-journal'], ['revolucion', 'cigar-journal', 'padron-2026-12-18-a1']]).map(one => one.sealed))
      .toEqual([false, false, false])
  })
})

describe.skipIf(!(asks || forced))(`once the lifecycle asks the door${asks || forced ? '' : ' (waiting: lifecycle.ts keeps its own copy)'}`, () => {
  it('a shell started read-only (the minimal host, no visitor mark) is held at a writer\'s own door\'s root too', () => {
    delete document.documentElement.dataset['hypercombMode']
    ;(globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ = true
    door({ 'cigar-journal': 'journal' }, null)
    expect(agreeAt([['cigar-journal'], ['cigar-journal', 'padron-2026-12-18-a1']]).map(one => one.sealed)).toEqual([true, false])
  })

  it.skipIf(!asks)('keeps no copy of its own: it reads neither the visitor mark nor the visit engine\'s word itself', () => {
    expect(lifecycleCode()).not.toMatch(/isPublishedVisitorShell|preview:mode|PREVIEW_MODE|__HC_READONLY__/)
  })
})
