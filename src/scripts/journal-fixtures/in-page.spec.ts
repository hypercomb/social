// @vitest-environment node
// scripts/journal-fixtures/in-page.spec.ts
//
// The in-page helper (lib/in-page.js) run in a bare context with a recording
// bus and a few stand-in services: no browser, no shell. What it holds:
//
//   - a line is sent as a COMMAND (`emitTransient`), never left on the bus with
//     `emit`, so a command line mounted later can never run it a second time;
//   - the shell is ready without the journal's view or queen, which may sleep
//     until they are wanted (plan 5.1): only the page slot and the word count;
//   - whether a tile is a journal is read from the mark on its own layer.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createContext, runInContext } from 'node:vm'
import { describe, expect, it } from 'vitest'
import { JOURNAL_MARK_TODAY, JOURNAL_VIEW } from './fixture.js'
import { FIXTURES } from './lib/paths.js'

interface Sent { readonly how: 'emit' | 'emitTransient'; readonly name: string; readonly payload: unknown }

interface Helper {
  ready(view: string): Record<string, boolean>
  say(text: string): boolean
  declared(view: string): string[]
  opensAs(segments: string[], view: string, mark: string): Promise<{ declared: string[]; has: string[]; mark: string; opens: boolean }>
  wakeView(view: string): Promise<boolean>
}

/** The helper in a context of its own, over the services and the bus given. */
function helperWith(services: Record<string, unknown>, bus: Record<string, unknown> | null): Helper {
  const context: Record<string, unknown> = { setTimeout, clearTimeout, Blob, console }
  context['window'] = context
  context['__hypercombEffectBus'] = bus ?? undefined
  context['ioc'] = { get: (key: string) => services[key], list: () => Object.keys(services) }
  createContext(context)
  runInContext(readFileSync(join(FIXTURES, 'lib', 'in-page.js'), 'utf8'), context)
  return context['__journalFixture'] as Helper
}

/** A bus that records what is sent on it, and answers `listens` as it is told. */
function recordingBus(listening = true, transient = true): { bus: Record<string, unknown>; sent: Sent[] } {
  const sent: Sent[] = []
  const bus: Record<string, unknown> = {
    on: () => () => undefined,
    emit: (name: string, payload: unknown) => { sent.push({ how: 'emit', name, payload }) },
    listens: (name: string) => listening && name === 'command:submit',
  }
  if (transient) bus['emitTransient'] = (name: string, payload: unknown) => { sent.push({ how: 'emitTransient', name, payload }) }
  return { bus, sent }
}

/** The shell's own services, as `ready` asks for them. */
const shellServices = (): Record<string, unknown> => ({
  '@hypercomb.social/CommandLine': { mounted: true },
  '@hypercomb.social/Lineage': { explorerSegments: () => [] },
  '@hypercomb.social/Store': { putResource: async () => '', getResource: async () => null },
  '@diamondcoreprocessor.com/HistoryService': { currentLayerAt: async () => null, sign: async () => '' },
  '@diamondcoreprocessor.com/LayerCommitter': { update: async () => undefined },
  '@diamondcoreprocessor.com/DecorationService': { list: async () => [] },
  '@hypercomb/Traits': { traitsAt: async () => [], declaredByView: () => [], resolveAt: async () => [] },
})

describe('saying a line', () => {
  it('sends it as a command, with emitTransient, and never leaves it on the bus', () => {
    const { bus, sent } = recordingBus()
    const helper = helperWith(shellServices(), bus)
    expect(helper.say('/create cigar-journal')).toBe(true)
    expect(helper.say('/journal here')).toBe(true)
    expect(sent.filter(one => one.name === 'command:submit')).toEqual([
      { how: 'emitTransient', name: 'command:submit', payload: { text: '/create cigar-journal' } },
      { how: 'emitTransient', name: 'command:submit', payload: { text: '/journal here' } },
    ])
    expect(sent.filter(one => one.how === 'emit')).toEqual([])
  })

  it('says nothing when no command line listens, or when the bus cannot send without keeping', () => {
    const deaf = recordingBus(false)
    expect(helperWith(shellServices(), deaf.bus).say('/go /')).toBe(false)
    expect(deaf.sent).toEqual([])
    // An older bus with only `emit`: the line is not sent at all, rather than left to replay.
    const old = recordingBus(true, false)
    expect(helperWith(shellServices(), old.bus).say('/go /')).toBe(false)
    expect(old.sent).toEqual([])
    expect(helperWith(shellServices(), null).say('/go /')).toBe(false)
  })
})

describe('a shell that is ready', () => {
  it('needs the page slot and the word, never the view or the queen, which may sleep', () => {
    const asleep = helperWith({
      ...shellServices(),
      '@diamondcoreprocessor.com/LayerSlotRegistry': { get: (slot: string) => slot === 'page' ? { slot } : undefined },
      // The queen sleeps until her word: the loader lists it. The view is not registered at all.
      '@hypercomb.social/ScriptPreloader': { sleepingWords: () => [{ command: JOURNAL_VIEW }] },
    }, recordingBus().bus)
    const ready = asleep.ready(JOURNAL_VIEW)
    expect(Object.entries(ready).filter(([, there]) => !there)).toEqual([])
    expect(Object.keys(ready)).not.toContain('journalView')
    expect(Object.keys(ready)).not.toContain('queen')
    expect(asleep.declared(JOURNAL_VIEW)).toEqual([])

    // Awake, as today: the queen herself is in IoC.
    const awake = helperWith({
      ...shellServices(),
      '@diamondcoreprocessor.com/LayerSlotRegistry': { get: () => ({ slot: 'page' }) },
      '@revolucionstyle.com/JournalQueenBee': { command: 'journal' },
    }, recordingBus().bus)
    expect(awake.ready(JOURNAL_VIEW)['journalWord']).toBe(true)
  })

  it('is not ready for the journal when neither its page slot nor its word is there', () => {
    const bare = helperWith(shellServices(), recordingBus().bus)
    const ready = bare.ready(JOURNAL_VIEW)
    expect(Object.entries(ready).filter(([, there]) => !there).map(([name]) => name)).toEqual(['pageSlot', 'journalWord'])
  })
})

describe('whether a tile opens as the journal', () => {
  const marks = new Map<string, string>([['cigar-journal', JOURNAL_MARK_TODAY]])
  const decorations = { list: async ({ kind, segments }: { kind: string; segments: string[] }) => marks.get(segments.join('/')) === kind ? [{ sig: 'x', record: { kind } }] : [] }

  it("is read from the mark on the tile's own layer while the view sleeps", async () => {
    const helper = helperWith({ ...shellServices(), '@diamondcoreprocessor.com/DecorationService': decorations }, recordingBus().bus)
    expect(await helper.opensAs(['cigar-journal'], JOURNAL_VIEW, JOURNAL_MARK_TODAY)).toEqual({ declared: [], has: [], mark: JOURNAL_MARK_TODAY, opens: true })
    expect((await helper.opensAs(['elsewhere'], JOURNAL_VIEW, JOURNAL_MARK_TODAY)).opens).toBe(false)
  })

  it("follows the view's own mark once the hive knows the view", async () => {
    const helper = helperWith({
      ...shellServices(),
      '@diamondcoreprocessor.com/DecorationService': decorations,
      '@diamondcoreprocessor.com/VisualBeeRegistry': { get: (view: string) => view === JOURNAL_VIEW ? { decorationKind: 'visual:journal:renamed' } : undefined },
    }, recordingBus().bus)
    const shown = await helper.opensAs(['cigar-journal'], JOURNAL_VIEW, JOURNAL_MARK_TODAY)
    expect(shown.mark).toBe('visual:journal:renamed')
    expect(shown.opens).toBe(false)
  })

  it("wakes a sleeping view by the loader's own call, when the loader offers one", async () => {
    const woken: string[] = []
    const withLoader = helperWith({ ...shellServices(), '@hypercomb.social/ScriptPreloader': { wakeView: async (view: string) => { woken.push(view) } } }, recordingBus().bus)
    expect(await withLoader.wakeView(JOURNAL_VIEW)).toBe(true)
    expect(woken).toEqual([JOURNAL_VIEW])
    expect(await helperWith(shellServices(), recordingBus().bus).wakeView(JOURNAL_VIEW)).toBe(false)
  })
})
