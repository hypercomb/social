// revolucionstyle.com/decor/scene/journal.queen.spec.ts
//
// THE JOURNAL'S WORD AND ITS SUB-WORDS (CT9), and the view's traits read
// from the registry (CT6, seams/traits.ts).
//
// Each sub-word is a thin emitter: `journal:<word>`, carrying the tile, the
// rest of the line and the ask's own `at`, so an answerer tells a new ask from
// the bus's replay of one it answered. `here`, `unmark` and `off` are
// answered by the queen (the characterisation specs hold how), and so is
// `new` since W1-27: the entry tile is made in the journal stood in and the
// scene opened on it (journal/entry/entry-create.ts through seams/entry.ts),
// however the ask came (the line, or the wall's invitation on the bus), and
// what could not be done is said in words. `wall` is answered by the wall's
// own bee and, like `new`, no longer opens or closes the scene as well.
// `posts` is answered since W2-17: it asks for the pools' "Collect from
// phones" card, as `recipe posts` does, and neither opens nor closes the
// scene. `here` makes the journal the tile's default view as well as marking
// it, so the hive's opener opens it on walking in or loading (W1-MS1.4), and
// `unmark` takes that default back. The line offers every form that is
// answered. W3-R20: `posts` at the root says to step into a journal first
// (posts land in the journal stood in); an entry `new` makes opens as the
// journal on walk-in where nothing above it does; `spread` asks the setting
// seam for the arrangement and brings the scene up to show it.
//
// NO SUB-WORD IS A BEHAVIOUR WORD OF ITS OWN: the command line runs every
// behaviour word on a line as its own act. Checked against the census the
// command line is built from — every queen's word in the hive's source and
// every word a hand-written provider adds (commands/slash-behaviour.drone.ts)
// — not against a list written here. The one collision there was, `remove`
// (the hive's own word for removing tiles), is `unmark` since W1-27; the
// count is zero and stays there.

import { readdirSync, readFileSync, type Dirent } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readUtterance } from '../../../commands/utterance/utterance-reading.js'
import { bootToday, type Journal } from '../characterisation/today.test.js'
import { FakeI18n, World, settle } from '../characterisation/world.test.js'
import { DecorRegistry } from '../kit/decor.js'
import { sceneTraits } from './seams/traits.js'
import { JOURNAL_SUB_WORDS, journalSubWord, sceneEnglish } from './sub-words.js'
import { en as ENGLISH } from './words/words.json'

const JOURNAL = ['cigar-journal']
const TRAITS = ['cigar', 'scroll', 'humidor', 'flavour', 'strength', 'wrapper', 'vitola', 'burn', 'draw', 'pairing']
const ICON = 'local_fire_department'
/** The monorepo's source root, where every package of the hive lives. */
const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', '..')

let world: World
let journal: Journal | undefined

afterEach(() => {
  journal?.close()
  journal = undefined
})

async function boot(before?: (world: World, keys: { i18nKey: string }) => void): Promise<Journal> {
  world = new World()
  world.hive.tile([...JOURNAL, 'scroll'])
  journal = await bootToday(world, keys => before?.(world, keys))
  return journal
}

/** What the scene said in the activity log, in order. */
const logged = (journal: Journal): string[] =>
  journal.emitted.filter(one => one.effect === 'activity:log').map(one => (one.payload as { message: string }).message)

/** The English a key says, its `{command}` filled. */
const english = (key: keyof typeof ENGLISH, command = 'journal new'): string => sceneEnglish(ENGLISH, key).replace('{command}', command)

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
  it('are new, posts, wall, here, unmark, off, spread and page; the line offers every one, each answered', async () => {
    const { queen } = await boot()
    expect([...JOURNAL_SUB_WORDS]).toEqual(['new', 'posts', 'wall', 'here', 'unmark', 'off', 'spread', 'page'])
    expect(queen.options).toEqual([...JOURNAL_SUB_WORDS])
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
      // A word that opened the scene ("posts"): wait for it to stand, so it
      // is not still being made in the next case's world. A new smoke: wait
      // for its answer (this world's hive cannot make one), so it is not
      // said in the next case's world.
      if (world.view.mode === 'journal') await vi.waitFor(() => { expect(world.stages.length).toBeGreaterThan(0) }, { timeout: 5000, interval: 2 })
      if (word === 'new') await vi.waitFor(() => { expect(logged(journal!)).toHaveLength(1) }, { timeout: 5000, interval: 2 })
      // The arrangement: wait for the setting seam's answer, for the same reason.
      if (word === 'spread') await vi.waitFor(() => { expect(logged(journal!).length).toBeGreaterThan(0) }, { timeout: 5000, interval: 2 })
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

  it('"wall" is said for the wall\'s bee, and does not open or close the scene as well', async () => {
    const { queen, emitted } = await boot()
    world.lineage.stand(JOURNAL)
    const { heard, stop } = await hear()
    const before = emitted.length
    await queen.invoke('wall')
    await settle()
    stop()
    expect(heard.map(one => one.effect)).toEqual(['journal:wall'])
    expect(world.view.mode).toBe('hexagons')
    expect(world.view.set).toEqual([])
    expect(world.stages).toEqual([])
    expect(emitted.slice(before)).toEqual([])
  })

  it('"posts" asks for the "Collect from phones" card, once per ask, and does not open or close the scene', async () => {
    const { queen, emitted } = await boot()
    world.lineage.stand(JOURNAL)
    const { EffectBus } = await import('@hypercomb/core')
    const { ENTRY_POSTS_WANTED } = await import('../../../pools/open-entries-forms.js')
    const wanted: unknown[] = []
    const off = EffectBus.on(ENTRY_POSTS_WANTED, payload => { wanted.push(payload) })
    const { heard, stop } = await hear()
    const before = emitted.length
    await queen.invoke('posts')
    await settle()
    expect(wanted).toEqual([{}])
    expect(world.view.mode).toBe('hexagons')
    expect(world.view.set).toEqual([])
    expect(world.stages).toEqual([])

    // Said again, the card is asked for again; the ask is never replayed to a late listener.
    await queen.invoke('posts')
    await settle()
    off()
    stop()
    expect(wanted).toEqual([{}, {}])
    expect(heard.map(one => one.effect)).toEqual(['journal:posts', 'journal:posts'])
    const late: unknown[] = []
    EffectBus.on(ENTRY_POSTS_WANTED, payload => { late.push(payload) })()
    expect(late).toEqual([])
    // Nothing else is said: no activity, no toast.
    expect(emitted.slice(before)).toEqual([])
  })

  it('"posts" at the hive\'s root opens no card, and says to step into a journal first', async () => {
    const { queen } = await boot()
    world.lineage.stand([])
    const { EffectBus } = await import('@hypercomb/core')
    const { ENTRY_POSTS_WANTED } = await import('../../../pools/open-entries-forms.js')
    const wanted: unknown[] = []
    const off = EffectBus.on(ENTRY_POSTS_WANTED, payload => { wanted.push(payload) })
    wanted.length = 0
    await queen.invoke('posts')
    await settle()
    off()
    expect(wanted).toEqual([])
    expect(logged(journal!)).toEqual([english('journal.scene.posts.first', 'journal posts')])
    expect(world.view.mode).toBe('hexagons')
  })

  it('"spread" brings the scene up to be seen laid out, and never puts it away', async () => {
    const { queen } = await boot()
    world.lineage.stand(JOURNAL)
    await queen.invoke('spread')
    await vi.waitFor(() => { expect(world.stages.length).toBeGreaterThan(0) }, { timeout: 5000, interval: 2 })
    expect(world.view.mode).toBe('journal')
    await queen.invoke('spread')
    await settle()
    expect(world.view.mode).toBe('journal')
    expect(world.view.set).toEqual(['journal'])
    await vi.waitFor(() => { expect(logged(journal!).length).toBeGreaterThan(1) }, { timeout: 5000, interval: 2 })
  })

  it('"spread" at the hive\'s root brings nothing up, and the queen herself says to step into a journal first', async () => {
    const { queen } = await boot()
    world.lineage.stand([])
    // The setting seam sleeps with the scene in the real shell: nothing is
    // asked of it at the root, so only the queen can answer.
    const { heard, stop } = await hear()
    await queen.invoke('spread')
    await settle()
    stop()
    expect(heard).toEqual([])
    expect(logged(journal!)).toEqual([english('journal.scene.spread.root', 'journal spread')])
    expect(world.view.mode).toBe('hexagons')
  })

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

// ── a new smoke ─────────────────────────────────────────────────────────

describe('"journal new" starts a new smoke (W1-28, wired in W1-27)', () => {
  /** The entry seam as the queen brings it, in this boot's module graph. */
  const entrySeam = async () => (await import('./seams/entry.js')).sceneEntry

  it('makes the entry tile in the journal stood in and opens the scene on it, without toggling the scene itself', async () => {
    const { queen } = await boot()
    world.lineage.stand(JOURNAL)
    const sceneEntry = await entrySeam()
    const made = [...JOURNAL, 'padron-1964-2026-12-11-a1b2c3']
    const begin = vi.spyOn(sceneEntry, 'begin').mockImplementation(async () => {
      world.hive.tile(made)
      sceneEntry.open(made)
      return { ok: true, segments: made, name: made.at(-1)!, sig: 'a1b2c3'.padEnd(64, '0'), journal: {} as never, marked: true, titled: true }
    })
    const { EffectBus } = await import('@hypercomb/core')
    const asked: unknown[] = []
    const off = EffectBus.on('view:open-for-tile', payload => { asked.push(payload) })
    asked.length = 0

    await queen.invoke('new')
    await vi.waitFor(() => { expect(begin).toHaveBeenCalledTimes(1) }, { timeout: 5000, interval: 2 })
    await vi.waitFor(() => { expect(world.stages).toHaveLength(1) }, { timeout: 5000, interval: 2 })
    await settle()
    off()

    expect(begin.mock.calls[0]![0]).toEqual({ at: expect.any(Number), segments: JOURNAL })
    expect(asked).toEqual([{ view: 'journal', segments: made, at: expect.any(Number) }])
    // The scene came up for the ask, once: the queen did not toggle it too.
    expect(world.view.mode).toBe('journal')
    expect(world.view.set).toEqual(['journal'])
    expect(logged(journal!)).toEqual([])
    // Walked into or loaded on, the new entry opens as the journal: nothing
    // above it did, so its own default was written.
    const { defaultViewAt } = await import('../../../commands/view-default.js')
    await vi.waitFor(async () => { expect(await defaultViewAt(made)).toBe('journal') }, { timeout: 5000, interval: 2 })
  })

  it('writes no default on the new entry where the journal above it already opens as one', async () => {
    const { queen } = await boot()
    world.lineage.stand(JOURNAL)
    await queen.invoke('here')
    const sceneEntry = await entrySeam()
    const made = [...JOURNAL, 'padron-1964-2026-12-11-d4e5f6']
    vi.spyOn(sceneEntry, 'begin').mockImplementation(async () => {
      world.hive.tile(made)
      return { ok: true, segments: made, name: made.at(-1)!, sig: 'd4e5f6'.padEnd(64, '0'), journal: {} as never, marked: true, titled: true }
    })
    const { defaultViewAt, defaultViewWithinAt } = await import('../../../commands/view-default.js')
    await queen.invoke('new')
    await vi.waitFor(() => { expect(sceneEntry.begin).toHaveBeenCalledTimes(1) }, { timeout: 5000, interval: 2 })
    await settle()
    expect(await defaultViewWithinAt(made)).toBe('journal')
    expect(await defaultViewAt(made)).toBe('')
  })

  it('answers the ask however it came: the wall\'s invitation, said on the bus', async () => {
    await boot()
    const sceneEntry = await entrySeam()
    const begin = vi.spyOn(sceneEntry, 'begin').mockResolvedValue({ ok: false, refusal: 'press' })
    journal!.emit('journal:new', { word: 'new', segments: JOURNAL, rest: '', at: Date.now() })
    await vi.waitFor(() => { expect(begin).toHaveBeenCalledTimes(1) }, { timeout: 5000, interval: 2 })
    expect(begin.mock.calls[0]![0]).toEqual({ at: expect.any(Number), segments: JOURNAL })
  })

  it('makes nothing and says nothing for an ask replayed after it went stale', async () => {
    await boot()
    const sceneEntry = await entrySeam()
    const begin = vi.spyOn(sceneEntry, 'begin')
    journal!.emit('journal:new', { word: 'new', segments: JOURNAL, rest: '', at: Date.now() - 60_000 })
    await new Promise(resolve => setTimeout(resolve, 50))
    await settle()
    expect(begin).not.toHaveBeenCalled()
    expect(logged(journal!)).toEqual([])
    expect(world.hive.commits).toEqual([])
  })

  it('at the hive\'s root makes nothing, and says to step into a journal first', async () => {
    const { queen } = await boot()
    world.lineage.stand([])
    const sceneEntry = await entrySeam()
    const begin = vi.spyOn(sceneEntry, 'begin')
    await queen.invoke('new')
    await vi.waitFor(() => { expect(logged(journal!)).toHaveLength(1) }, { timeout: 5000, interval: 2 })
    expect(begin).not.toHaveBeenCalled()
    expect(logged(journal!)).toEqual([english('journal.scene.new.root')])
    expect(world.view.mode).toBe('hexagons')
  })

  it('says what could not be done, with the words to type next, and leaves the scene as it was', async () => {
    // This world's committer cannot make a tile (it has no `importTree`):
    // the making's own answer is "the hive is not ready".
    const { queen } = await boot()
    world.lineage.stand(JOURNAL)
    await queen.invoke('new')
    await vi.waitFor(() => { expect(logged(journal!)).toHaveLength(1) }, { timeout: 5000, interval: 2 })
    expect(logged(journal!)).toEqual([english('journal.scene.new.refusal.hive')])
    expect(journal!.emitted.at(-1)).toEqual({ effect: 'activity:log', payload: { message: english('journal.scene.new.refusal.hive'), icon: ICON } })
    expect(world.hive.commits).toEqual([])
    expect(world.view.mode).toBe('hexagons')
    expect(world.stages).toEqual([])
  })

  it('says every refusal of the making in its own words, and a press not answered in none', async () => {
    const { ENTRY_CREATE_REFUSALS } = await import('../../journal/entry/entry-create.js')
    const { queen } = await boot()
    world.lineage.stand(JOURNAL)
    const sceneEntry = await entrySeam()
    const begin = vi.spyOn(sceneEntry, 'begin')
    for (const refusal of ENTRY_CREATE_REFUSALS) {
      begin.mockResolvedValueOnce({ ok: false, refusal })
      const before = logged(journal!).length
      await queen.invoke('new')
      await vi.waitFor(() => { expect(begin.mock.calls.length).toBe(ENTRY_CREATE_REFUSALS.indexOf(refusal) + 1) }, { timeout: 5000, interval: 2 })
      await new Promise(resolve => setTimeout(resolve, 5))
      const said = logged(journal!).slice(before)
      if (refusal === 'press') { expect(said, refusal).toEqual([]); continue }
      const key = `journal.scene.new.refusal.${refusal}` as keyof typeof ENGLISH
      expect(ENGLISH[key], refusal).toBeDefined()
      expect(said, refusal).toEqual([english(key)])
    }
  })
})

// ── the mark opens the tile (W1-MS1.4) ─────────────────────────────────

describe('"here" makes the tile open as the journal; "unmark" takes that back', () => {
  /** The decorations a tile carries, read back from what the hive holds. */
  const decorations = (segments: readonly string[]): { kind: string; payload?: { view?: string } }[] =>
    ((world.hive.layerAt(segments)?.['decorations'] ?? []) as string[]).map(sig => JSON.parse(world.hive.text(sig) ?? '{}'))
  const defaults = (segments: readonly string[]): (string | undefined)[] =>
    decorations(segments).filter(record => record.kind === 'view:default').map(record => record.payload?.view)

  it('"here" marks the tile and makes the journal its default view, once however often it is said', async () => {
    const { queen, view } = await boot()
    world.lineage.stand(JOURNAL)
    await queen.invoke('here')
    expect(decorations(JOURNAL).map(record => record.kind)).toEqual([view.kind, 'view:default'])
    expect(defaults(JOURNAL)).toEqual(['journal'])

    const written = ((world.hive.layerAt(JOURNAL)?.['decorations'] ?? []) as string[])
      .find(sig => JSON.parse(world.hive.text(sig) ?? '{}').kind === 'view:default')
    const edits = world.hive.slotEdits.length
    await queen.invoke('here')
    // The mark is replaced as before; the default already says the journal, so it is not written again.
    expect(world.hive.slotEdits.slice(edits).filter(edit => edit.sig === written)).toEqual([])
    expect(defaults(JOURNAL)).toEqual(['journal'])
    expect(world.view.mode).toBe('hexagons')
  })

  it('"unmark" takes the mark and the journal\'s default off, and says so', async () => {
    const { queen } = await boot()
    world.lineage.stand(JOURNAL)
    await queen.invoke('here')
    await queen.invoke('unmark')
    expect(decorations(JOURNAL)).toEqual([])
    expect(logged(journal!).at(-1)).toBe(ENGLISH['journal.scene.unmark'])
  })

  it('"unmark" leaves another view\'s default where it is', async () => {
    const { queen } = await boot()
    world.lineage.stand(JOURNAL)
    const { writeDefaultView } = await import('../../../commands/view-default.js')
    await writeDefaultView(JOURNAL, 'postit')
    await queen.invoke('unmark')
    expect(defaults(JOURNAL)).toEqual(['postit'])
    // Nothing of the journal's was there: nothing is said.
    expect(logged(journal!)).toEqual([])
  })
})

// ── what the queen says, in the hive's language ────────────────────────

describe('what the queen says', () => {
  it('says the mark and its removal in the hive\'s language, and its English where none answers', async () => {
    const { queen } = await boot(({ ioc }, keys) => ioc.register(keys.i18nKey, new FakeI18n({ 'journal.scene.here': 'Esta casilla se abre ahora como una escena del diario' })))
    world.lineage.stand(JOURNAL)
    await queen.invoke('here')
    await queen.invoke('unmark')
    expect(logged(journal!)).toEqual(['Esta casilla se abre ahora como una escena del diario', ENGLISH['journal.scene.unmark']])
  })

  it('shows its worked examples in the hive\'s language, read each time they are asked for', async () => {
    const catalog: Record<string, string> = {}
    const { queen } = await boot(({ ioc }, keys) => ioc.register(keys.i18nKey, new FakeI18n(catalog)))
    const examples = (): readonly { input: string; result: string }[] => (queen as unknown as { examples: { input: string; result: string }[] }).examples
    expect(examples()).toEqual([
      { input: '/journal', result: ENGLISH['journal.scene.example.toggle'] },
      { input: '/journal new', result: ENGLISH['journal.scene.example.new'] },
      { input: '/journal posts', result: sceneEnglish(ENGLISH, 'journal.scene.example.posts') },
      { input: '/journal here', result: ENGLISH['journal.scene.example.here'] },
      { input: '/journal unmark', result: ENGLISH['journal.scene.example.unmark'] },
      { input: '/journal spread', result: sceneEnglish(ENGLISH, 'journal.scene.example.spread') },
      { input: '/journal page', result: sceneEnglish(ENGLISH, 'journal.scene.example.page') },
    ])
    catalog['journal.scene.example.new'] = 'Empieza una nueva fumada en el diario en el que estás y la abre'
    expect(examples()[1]).toEqual({ input: '/journal new', result: 'Empieza una nueva fumada en el diario en el que estás y la abre' })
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

  it('none is also a word of its own ("remove" was, and is "unmark" now)', () => {
    expect(JOURNAL_SUB_WORDS.filter(word => words.has(word))).toEqual([])
    expect(words.has('unmark')).toBe(false)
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

  it('every sub-word reads as the journal\'s with only the forms the line offers today', async () => {
    const { queen } = await boot()
    const lexicon = [
      { name: 'journal', options: [...queen.options ?? []] },
      ...[...words].filter(word => word !== 'journal').map(name => ({ name })),
    ]
    for (const word of JOURNAL_SUB_WORDS) {
      expect(readUtterance(`journal ${word}`, lexicon).actions, word).toEqual([{ command: 'journal', args: word }])
    }
  })
})

// ── the arrival the view declares ──────────────────────────────────────

describe('the arrival the view declares', () => {
  const ARTIFACTS = join(dirname(fileURLToPath(import.meta.url)), '..', 'artifacts')

  // A published door whose root opens as the journal brings what its first
  // view needs (sharing/arrival-derive.ts reads the descriptor's `arrival`):
  // a descriptor with none plans nothing, and the door wakes everything.
  it('names the journal\'s word, the registry, the trait provider and every artifact\'s bee', async () => {
    await boot()
    const arrival = [...(world.visuals.get('journal') as { arrival?: readonly string[] } | undefined)?.arrival ?? []]
    expect(arrival).toEqual(expect.arrayContaining([
      '@revolucionstyle.com/JournalWordDrone',
      '@revolucionstyle.com/DecorRegistryDrone',
      '@diamondcoreprocessor.com/TraitQueenBee',
    ]))
    const artifacts = readdirSync(ARTIFACTS, { withFileTypes: true }).filter(entry => entry.isDirectory())
    expect(artifacts.length).toBeGreaterThan(0)
    for (const artifact of artifacts) {
      // A directory still being made has no bee yet: nothing it offers to bring.
      const bee = join(ARTIFACTS, artifact.name, `${artifact.name}.drone.ts`)
      let source: string
      try { source = readFileSync(bee, 'utf8') } catch { continue }
      const keys = [...source.matchAll(/['"](@[\w.-]+\/\w+)['"]/g)].map(match => match[1]!)
      expect(keys.some(key => arrival.includes(key)), `${artifact.name}: ${keys.join(', ')}`).toBe(true)
    }
    expect(new Set(arrival).size).toBe(arrival.length)
  })

  it('never names the scene\'s own bee, which sleeps until the view is entered', async () => {
    await boot()
    const arrival = (world.visuals.get('journal') as { arrival?: readonly string[] } | undefined)?.arrival ?? []
    expect(arrival).not.toContain('@revolucionstyle.com/JournalSceneDrone')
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
