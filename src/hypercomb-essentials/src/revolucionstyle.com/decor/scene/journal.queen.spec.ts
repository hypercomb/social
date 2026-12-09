// revolucionstyle.com/decor/scene/journal.queen.spec.ts
//
// THE JOURNAL'S WORD AND ITS SUB-WORDS (CT9), and the view's traits read
// from the registry (CT6, seams/traits.ts).
//
// Each sub-word is a thin emitter: `journal:<word>`, carrying the tile, the
// rest of the line and the ask's own `at`, so an answerer tells a new ask from
// the bus's replay of one it answered. `here`, `remove` and `off` are still answered by the
// queen as before (the characterisation specs hold how). `new`, `posts` and
// `wall` are said for the packages that will answer them and, until one does,
// change nothing anyone sees (the carve's rule, W0-10d): each still opens and
// closes the scene as any other word did, and the line still offers only the
// forms it offered before.
//
// NO SUB-WORD IS A BEHAVIOUR WORD OF ITS OWN: the command line runs every
// behaviour word on a line as its own act. Checked against the census the
// command line is built from — every queen's word in the hive's source and
// every word a hand-written provider adds (commands/slash-behaviour.drone.ts)
// — not against a list written here. One collision is known: `remove` is the
// hive's own word for removing tiles. `journal remove` still reads as one act
// (the journal's forms claim the word after it), and the Scene steward
// replaces the sub-word; this count may only fall.

import { readdirSync, readFileSync, type Dirent } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readUtterance } from '../../../commands/utterance/utterance-reading.js'
import { bootToday, type Journal } from '../characterisation/today.test.js'
import { World, settle } from '../characterisation/world.test.js'
import { DecorRegistry } from '../kit/decor.js'
import { sceneTraits } from './seams/traits.js'
import { JOURNAL_SUB_WORDS, journalSubWord } from './sub-words.js'

const JOURNAL = ['cigar-journal']
const TRAITS = ['cigar', 'scroll', 'humidor', 'flavour', 'strength', 'wrapper', 'vitola', 'burn', 'draw', 'pairing']
/** The monorepo's source root, where every package of the hive lives. */
const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', '..')

let world: World
let journal: Journal | undefined

afterEach(() => {
  journal?.close()
  journal = undefined
})

async function boot(): Promise<Journal> {
  world = new World()
  world.hive.tile([...JOURNAL, 'scroll'])
  journal = await bootToday(world)
  return journal
}

/** What each `journal:<word>` effect carried, in order. */
async function hear(): Promise<{ heard: { effect: string; payload: unknown }[]; stop: () => void }> {
  const { EffectBus } = await import('@hypercomb/core')
  const heard: { effect: string; payload: unknown }[] = []
  const stops = JOURNAL_SUB_WORDS.map(word => EffectBus.on(`journal:${word}`, payload => { heard.push({ effect: `journal:${word}`, payload }) }))
  // The bus replays the last of each to a late listener; only what follows counts.
  heard.length = 0
  return { heard, stop: () => { for (const stop of stops) stop() } }
}

describe('the sub-words', () => {
  it('are new, posts, wall, here, remove and off; the line offers only the forms it offered before', async () => {
    const { queen } = await boot()
    expect([...JOURNAL_SUB_WORDS]).toEqual(['new', 'posts', 'wall', 'here', 'remove', 'off'])
    // What the line suggests after `journal` is unchanged by the carve: a
    // sub-word nothing answers yet is not offered.
    expect(queen.options).toEqual(['here', 'remove', 'off'])
  })

  for (const word of JOURNAL_SUB_WORDS) {
    it(`"${word}" says it was asked for, with the tile and the rest of the line`, async () => {
      const { queen } = await boot()
      world.lineage.stand(JOURNAL)
      const { heard, stop } = await hear()
      await queen.invoke(`${word} Of the Evening`)
      await settle()
      stop()
      expect(heard).toEqual([{ effect: `journal:${word}`, payload: { word, segments: JOURNAL, rest: 'Of the Evening', at: expect.any(Number) } }])
      // A word that opened the scene ("here"): wait for it to stand, so it is
      // not still being made in the next case's world.
      if (world.view.mode === 'journal') await vi.waitFor(() => { expect(world.stages.length).toBeGreaterThan(0) }, { timeout: 5000, interval: 2 })
    })
  }

  it('each ask carries its own "at", and a late listener hears the last one again under the same "at"', async () => {
    const { queen } = await boot()
    world.lineage.stand(JOURNAL)
    const { EffectBus } = await import('@hypercomb/core')
    const { heard, stop } = await hear()
    // Said twice in a row: the same word, the same tile, the same line. `off`,
    // so no scene is set making that could outlive the case.
    await queen.invoke('off')
    await queen.invoke('off')
    await settle()
    stop()
    const [first, second] = heard.map(one => (one.payload as { at: number }).at)
    expect(heard).toHaveLength(2)
    expect(second).toBeGreaterThan(first!)

    // The bus replays the last ask to whoever subscribes later; its `at` says
    // it is the one already heard, so an answerer that answered it does not
    // answer it again.
    const replayed: number[] = []
    const off = EffectBus.on<{ at: number }>('journal:off', payload => { replayed.push(payload.at) })
    off()
    expect(replayed).toEqual([second])
  })

  it('"close" is said for "off", as before', async () => {
    const { queen } = await boot()
    // Opened, and waited for: a scene still being made when a case ends
    // would go on being made in the next case's world.
    await journal!.open(JOURNAL)
    const { heard, stop } = await hear()
    await queen.invoke('close')
    await settle()
    stop()
    expect(heard.map(one => one.effect)).toEqual(['journal:off'])
    expect(world.view.mode).toBe('hexagons')
    expect(journalSubWord('close')).toBe('off')
  })

  for (const word of ['new', 'posts', 'wall']) {
    it(`"${word}" is said, and until something answers it the scene opens and closes as before`, async () => {
      const { queen, emitted } = await boot()
      world.lineage.stand(JOURNAL)
      const { heard, stop } = await hear()
      const before = emitted.length
      await queen.invoke(word)
      await vi.waitFor(() => { expect(world.stages).toHaveLength(1) }, { timeout: 5000, interval: 2 })
      await settle()
      expect(world.view.mode).toBe('journal')
      const stage = world.stages[0]!
      expect(stage.disposed).toBe(false)

      await queen.invoke(word)
      await settle()
      stop()
      expect(world.view.mode).toBe('hexagons')
      expect(stage.disposed).toBe(true)
      expect(heard.map(one => one.effect)).toEqual([`journal:${word}`, `journal:${word}`])
      // Nothing else is said: no activity, no toast, as a word it does not know.
      expect(emitted.slice(before)).toEqual([])
    })
  }

  it('the bare word and a word that is not one of them still open and close the scene', async () => {
    const { queen } = await boot()
    world.lineage.stand(JOURNAL)
    const { heard, stop } = await hear()
    await queen.invoke('')
    await vi.waitFor(() => { expect(world.stages).toHaveLength(1) }, { timeout: 5000, interval: 2 })
    await settle()
    expect(world.view.mode).toBe('journal')
    await queen.invoke('elsewhere')
    await settle()
    stop()
    expect(world.view.mode).toBe('hexagons')
    expect(heard).toEqual([])
  })
})

// ── no sub-word is a behaviour word of its own ─────────────────────────

/** Every behaviour word in the hive's source: what each queen answers, and
 *  what each hand-written provider of the command line adds. */
function census(): Set<string> {
  const words = new Set<string>()
  const walk = (dir: string): void => {
    let entries: Dirent[]
    try { entries = readdirSync(dir, { withFileTypes: true }) } catch { return }
    for (const entry of entries) {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) {
        if (!['node_modules', 'dist', '.angular'].includes(entry.name)) walk(path)
        continue
      }
      if (!entry.name.endsWith('.ts') || /\.(spec|test|d)\.ts$/.test(entry.name)) continue
      const text = readFileSync(path, 'utf8')
      for (const match of text.matchAll(/readonly\s+command\s*=\s*['"`]([^'"`]+)['"`]/g)) words.add(match[1]!)
    }
  }
  for (const root of ['hypercomb-essentials/src', 'hypercomb-shared', 'hypercomb-runtime/src']) walk(join(SRC, root))
  const providers = readFileSync(join(SRC, 'hypercomb-essentials/src/commands/slash-behaviour.drone.ts'), 'utf8')
  for (const match of providers.matchAll(/\{\s*name:\s*'([^']+)'/g)) words.add(match[1]!)
  return words
}

describe('no sub-word is a behaviour word of its own', () => {
  const words = census()

  it('reads the census the command line is built from', () => {
    // A reading that found nothing would pass everything below.
    for (const word of ['journal', 'help', 'remove', 'header', 'recipe', 'move']) expect(words, word).toContain(word)
    expect(words.size).toBeGreaterThan(100)
  })

  it('KNOWN COLLISION, MAY ONLY FALL: only "remove" is also a word of its own', () => {
    expect(JOURNAL_SUB_WORDS.filter(word => words.has(word))).toEqual(['remove'])
  })

  it('every sub-word reads as the journal\'s, one act, even beside every other word', () => {
    const lexicon = [
      { name: 'journal', options: [...JOURNAL_SUB_WORDS] },
      ...[...words].filter(word => word !== 'journal').map(name => ({ name })),
    ]
    for (const word of JOURNAL_SUB_WORDS) {
      expect(readUtterance(`journal ${word}`, lexicon).actions, word).toEqual([{ command: 'journal', args: word }])
    }
  })

  it('every sub-word reads as the journal\'s with only the forms the line offers today', () => {
    const lexicon = [
      { name: 'journal', options: ['here', 'remove', 'off'] },
      ...[...words].filter(word => word !== 'journal').map(name => ({ name })),
    ]
    for (const word of JOURNAL_SUB_WORDS) {
      expect(readUtterance(`journal ${word}`, lexicon).actions, word).toEqual([{ command: 'journal', args: word }])
    }
  })
})

// ── the view's traits ──────────────────────────────────────────────────

describe('the view\'s traits, derived from the registry', () => {
  it('are the ten words the artifacts offer, the same ten as before', async () => {
    const { view, registry } = await boot()
    expect(view.traits).toEqual(TRAITS)
    expect(sceneTraits.of(registry as never)).toEqual(TRAITS)
  })

  it('grow with a word registered later, with no list to edit', async () => {
    const { registry } = await boot()
    registry.add({ name: 'ashtray', label: 'an ashtray', make: () => { throw new Error('not made here') } })
    const declared = world.visuals.get('journal')?.traits ?? []
    expect(declared).toEqual([...TRAITS, 'ashtray'])
  })

  it('are none until the registry is there', () => {
    expect(sceneTraits.of(null)).toEqual([])
    expect(sceneTraits.of(undefined)).toEqual([])
  })

  // The web shell starts each artifact's bee as its import resolves, so the
  // words may be heard in any order. The view's order is ranked by role
  // (DECOR_ROLES), the order the words were heard in only breaking ties.
  const never = async (): Promise<never> => { throw new Error('not brought here') }

  it('keep today\'s order whatever order the words were offered in', () => {
    const registry = new DecorRegistry()
    // The seals' bee first, the cigar's last: the reverse of the startup barrel.
    for (const name of TRAITS.slice(2)) registry.offer({ name, role: 'seal', load: never })
    registry.offer({ name: 'scroll', role: 'surface', load: never })
    registry.offer({ name: 'cigar', role: 'beside-header', load: never })
    expect(registry.names()).not.toEqual(TRAITS)
    expect(sceneTraits.of(registry)).toEqual(TRAITS)
  })

  it('put a word registered later in its role\'s place, after the words of that role heard before it', () => {
    const registry = new DecorRegistry()
    registry.offer({ name: 'ashtray', role: 'prop', load: never })
    for (const name of TRAITS.slice(2)) registry.offer({ name, role: 'seal', load: never })
    registry.offer({ name: 'cutter', role: 'tool', load: never })
    registry.offer({ name: 'scroll', role: 'surface', load: never })
    registry.offer({ name: 'cigar', role: 'beside-header', load: never })
    registry.offer({ name: 'aroma', role: 'seal', load: never })
    expect(sceneTraits.of(registry)).toEqual(['cigar', 'scroll', 'cutter', ...TRAITS.slice(2), 'aroma', 'ashtray'])
  })
})
