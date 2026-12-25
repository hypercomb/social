// revolucionstyle.com/decor/scene/seams/draft.spec.ts
//
// THE DRAFT SEAM (W1-04): the one way an artifact reads and writes the entry
// in progress, built on the entry store (journal/entry/journal-store.ts).
//
// The scene runs whole, in the characterisation world (today.test.ts), with
// the journal's store registered where its bee registers it. Pinned:
//   - on an entry (a tile whose layer names a document in its `journal`
//     slot), a keep is one commit naming only that slot; the document names
//     the words by signature; what the entry already said is kept; the page's
//     lines for the stage's aspects become its answers, by id where the
//     aspect offers one
//   - a tile that is not an entry (a journal written before this build) is
//     never made one: its page is kept as before, so `journal new` said from
//     it still makes the new smoke inside it
//   - the old page (the scroll's, then the journal's) and the scroll tile's
//     first note are read while there is no entry, and an entry's document
//     before any of them
//   - words under the pen are kept however the scene is left, on the entry
//     the scene was made for, and a new scene's read waits for them
//   - what was never shown is never written over: an entry, its words or an
//     old page whose bytes are not here refuse the keep; words that arrived
//     since the read are handed to the page above the participant's, and
//     kept with them by the next keep
//   - a keep that did not land is kept again when the same words come again
//   - without the store the page is kept as before this build
//   - the seam's words are complete in every locale

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { bootToday, type Journal } from '../../characterisation/today.test.js'
import { FakeI18n, World, settle, sha256, type FakeStage } from '../../characterisation/world.test.js'
import { JOURNAL_WORDS_KEY } from '../../../journal/words/journal-words.js'
import { DECOR_REGISTRY_KEY } from '../../kit/decor.js'
import { entryHome } from '../../../journal/entry/entry-create.js'
import { JOURNAL_SLOT, makeJournalDocument, parseJournalDocument, type Journal as Entry } from '../../../journal/entry/journal-document.js'
import { JOURNAL_STORE_KEY, JournalStore } from '../../../journal/entry/journal-store.js'
import { sceneDraft, type SceneDraft } from './draft.js'

// The desk itself is pinned here, not the pages over it (D-49).
vi.mock('./pages.js', async load => (await import('../../characterisation/desk-seen.test.js')).deskSeen(load))

const JOURNAL = ['cigar-journal']
const SCROLL = [...JOURNAL, 'scroll']
const ENTRY = [...JOURNAL, 'padron-1964-2026-12-08-0a1b2c']
const OTHER = ['other-journal', 'oliva-v-2026-12-08-3d4e5f']
const SALT = '0123456789abcdef0123456789abcdef'
const HERE = dirname(fileURLToPath(import.meta.url))

const UNREAD = 'The words on the scroll were not kept: what this entry already holds has not arrived here yet. Try again in a moment.'
const ARRIVED = 'The words on the scroll were not kept: words written elsewhere arrived first. Both are on the scroll now; write again to keep them.'
const UNKEPT = 'The words on the scroll could not be kept'

const encoder = new TextEncoder()

/** A Blob that keeps its bytes whatever it is made of (the store puts
 *  ArrayBuffers), and reads back both ways. */
class BytesBlob {
  readonly bytes: Uint8Array
  readonly type: string
  constructor(parts: readonly unknown[] = [], options: { type?: string } = {}) {
    const chunks = parts.map(part => typeof part === 'string' ? encoder.encode(part)
      : Object.prototype.toString.call(part) === '[object ArrayBuffer]' ? new Uint8Array(part as ArrayBuffer)
        : ArrayBuffer.isView(part) ? new Uint8Array(part.buffer, part.byteOffset, part.byteLength)
          : encoder.encode(String(part)))
    this.bytes = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0))
    let at = 0
    for (const chunk of chunks) { this.bytes.set(chunk, at); at += chunk.byteLength }
    this.type = options.type ?? ''
  }
  get size(): number { return this.bytes.byteLength }
  async arrayBuffer(): Promise<ArrayBuffer> { return this.bytes.slice().buffer }
  async text(): Promise<string> { return new TextDecoder().decode(this.bytes) }
}

let world: World
let journal: Journal | undefined

afterEach(() => { journal?.close(); journal = undefined })

/**
 * Boot the journal in a fresh world: `ready` furnishes it first. With the
 * store (the default) it is registered where entry-slot.drone.ts registers
 * it, over the world's own history, store, committer and notes.
 */
async function boot(ready?: (world: World) => void, options: { store?: boolean; words?: Record<string, string>; everyWay?: Record<string, string[]>; i18n?: object } = {}): Promise<Journal> {
  world = new World()
  ready?.(world)
  journal = await bootToday(world, keys => {
    if (options.i18n) world.ioc.register(keys.i18nKey, options.i18n)
    else if (options.words) world.ioc.register(keys.i18nKey, new FakeI18n(options.words))
    if (options.everyWay) world.ioc.register(JOURNAL_WORDS_KEY, { everyWay: (key: string) => options.everyWay![key] ?? [] })
  })
  vi.stubGlobal('Blob', BytesBlob)
  if (options.store !== false) {
    world.ioc.register(JOURNAL_STORE_KEY, new JournalStore({
      history: world.hive.history,
      store: world.hive.store,
      committer: world.hive.committer,
      notes: world.notes,
    }))
  }
  return journal
}

/**
 * Let the scene, the store and the hive run out. The store signs with the
 * platform's digest, which answers on another thread, so turns of the task
 * queue alone can end before a keep has landed: a few short waits between
 * them let every digest come back.
 */
async function drain(rounds = 6): Promise<void> {
  for (let round = 0; round < rounds; round++) {
    await settle()
    await new Promise<void>(done => setTimeout(done, 4))
  }
}

/** Open the scene on a tile and let its first read land. */
async function opened(running: Journal, segments: readonly string[]): Promise<FakeStage> {
  const stage = await running.open(segments)
  await drain()
  return stage
}

async function penDown(stage: FakeStage): Promise<HTMLTextAreaElement> {
  stage.press('scroll', 'write')
  await settle()
  const box = world.box
  if (!box) throw new Error('no writing box came up')
  return box
}

async function writeAndLift(stage: FakeStage, words: string): Promise<void> {
  const box = await penDown(stage)
  box.value = words
  box.blur()
  await drain()
}

async function leave(): Promise<void> {
  world.view.setMode('hexagons')
  await drain()
}

/** The entry a tile's `journal` slot names last, read back. */
async function entryAt(segments: readonly string[]): Promise<Entry | undefined> {
  const held = world.hive.layerAt(segments)?.[JOURNAL_SLOT]
  const sig = Array.isArray(held) ? held.at(-1) : held
  const text = typeof sig === 'string' ? world.hive.text(sig) : undefined
  if (text === undefined) return undefined
  const parsed = await parseJournalDocument(encoder.encode(text), sig as string)
  if (!parsed.ok) throw new Error(`the entry is refused: ${parsed.refusal.code}`)
  return parsed.journal
}

/**
 * An entry's document, named in a tile's `journal` slot. `held` says which of
 * its bytes the hive holds now (both by default); `arrive` puts the rest, as
 * a replica that was still on its way.
 */
async function plant(
  segments: readonly string[],
  fields: Omit<Entry, 'sig' | 'salt'>,
  words?: string,
  held: { document?: boolean; words?: boolean } = {},
): Promise<{ sig: string; arrive(): void }> {
  const wordsSig = words === undefined ? undefined : sha256(words)
  const made = await makeJournalDocument({ ...fields, ...(wordsSig ? { words: wordsSig } : {}), salt: SALT })
  if (!made.ok) throw new Error(`the planted entry is refused: ${made.refusal.code}`)
  const document = new TextDecoder().decode(made.bytes)
  const arrive = (): void => {
    world.hive.put(document)
    if (words !== undefined) world.hive.put(words)
  }
  if (held.document !== false) world.hive.put(document)
  if (words !== undefined && held.words !== false) world.hive.put(words)
  world.hive.tile(segments, { [JOURNAL_SLOT]: [made.sig] })
  return { sig: made.sig, arrive }
}

const committedSlots = (): string[][] => world.hive.commits.map(commit => Object.keys(commit.layer).sort())

const logged = (running: Journal, message: string): boolean =>
  running.emitted.some(said => said.effect === 'activity:log'
    && (said.payload as { message?: string; icon?: string }).message === message
    && (said.payload as { icon?: string }).icon === 'error')

describe('an entry keeps its words in its document, forward only', () => {
  it('keeps the words in the entry: one commit naming only the journal slot', async () => {
    const running = await boot()
    await plant(ENTRY, { when: 1_765_000_000 })
    const stage = await opened(running, ENTRY)
    await writeAndLift(stage, 'Padron 1964\nA long, even burn.   \n\n')

    expect(world.hive.commits).toHaveLength(1)
    const [commit] = world.hive.commits
    expect(commit!.segments).toEqual(ENTRY)
    expect(Object.keys(commit!.layer).sort()).toEqual(['journal', 'name'])
    expect([...(commit!.nameSlots ?? new Set(['missing']))]).toEqual([])
    const entry = await entryAt(ENTRY)
    expect(world.hive.text(entry?.words)).toBe('Padron 1964\nA long, even burn.')
    expect(entry?.when).toBe(1_765_000_000)
    expect(world.hive.layerAt(ENTRY)?.['page']).toBeUndefined()
    expect(world.box).toBeNull()
  })

  it('reads the entry back when the scene opens again', async () => {
    const running = await boot()
    await plant(ENTRY, { when: 1_765_000_000 })
    await writeAndLift(await opened(running, ENTRY), 'Kept in the entry')
    await leave()

    const again = await opened(running, ENTRY)
    expect(again.said.get('scroll')?.words).toBe('Kept in the entry')
  })

  it('makes every keep its own commit, in order, and keeps nothing for words left as they were', async () => {
    const running = await boot()
    await plant(ENTRY, { when: 1_765_000_000 })
    const stage = await opened(running, ENTRY)
    await writeAndLift(stage, 'First')
    await writeAndLift(stage, 'First\nSecond')
    await writeAndLift(stage, 'First\nSecond')

    expect(world.hive.commits).toHaveLength(2)
    expect(committedSlots()).toEqual([['journal', 'name'], ['journal', 'name']])
    expect(world.hive.text((await entryAt(ENTRY))?.words)).toBe('First\nSecond')
  })

  it('keeps what the entry already said and changes only its words', async () => {
    const running = await boot()
    await plant(ENTRY, { when: 1_765_000_000, ratings: { draw: 4 }, minutes: 75, aspects: { mood: ['quiet'] } }, 'Before')
    const stage = await opened(running, ENTRY)
    expect(stage.said.get('scroll')?.words).toBe('Before')

    await writeAndLift(stage, 'After')
    const entry = await entryAt(ENTRY)
    expect(entry).toMatchObject({ when: 1_765_000_000, ratings: { draw: 4 }, minutes: 75, aspects: { mood: ['quiet'] } })
    expect(world.hive.text(entry?.words)).toBe('After')
    expect(entry?.salt).not.toBe(SALT)
  })

  it('keeps what another part of the room set in the entry since the read', async () => {
    const running = await boot()
    await plant(ENTRY, { when: 1_765_000_000 }, 'Mine')
    const stage = await opened(running, ENTRY)
    // A rating set while the page was open: the words are the ones shown.
    await plant(ENTRY, { when: 1_765_000_000, ratings: { burn: 5 } }, 'Mine')

    await writeAndLift(stage, 'Mine, and more')
    expect(world.hive.commits).toHaveLength(1)
    const entry = await entryAt(ENTRY)
    expect(entry).toMatchObject({ when: 1_765_000_000, ratings: { burn: 5 } })
    expect(world.hive.text(entry?.words)).toBe('Mine, and more')
  })

  it('reads an entry\'s document before any old page on its tile', async () => {
    const running = await boot(w => { w.hive.page(ENTRY, 'An old page') })
    await plant(ENTRY, { when: 1_765_000_000 }, 'The document')
    const stage = await opened(running, ENTRY)
    expect(stage.said.get('scroll')?.words).toBe('The document')
  })
})

describe('a journal that is not an entry keeps its page as before, read in the same order', () => {
  it('keeps on the scroll\'s page and never makes the journal an entry, so a new smoke still lands inside it', async () => {
    const running = await boot(w => { w.hive.tile(SCROLL) })
    await writeAndLift(await opened(running, JOURNAL), 'Padron 1964')

    expect(world.hive.commits.map(commit => [commit.segments, commit.layer])).toEqual([
      [SCROLL, { name: 'scroll', page: [sha256('Padron 1964')] }],
    ])
    expect(world.hive.layerAt(JOURNAL)?.[JOURNAL_SLOT]).toBeUndefined()
    // `journal new` said from the journal (entry-create.ts) makes the smoke in it.
    expect(await entryHome(JOURNAL, { history: world.hive.history })).toEqual(JOURNAL)
  })

  it('reads the scroll\'s page before the journal\'s, and reads back what it kept', async () => {
    const running = await boot(w => { w.hive.page(JOURNAL, 'On the journal'); w.hive.page(SCROLL, 'On the scroll\n  ') })
    let stage = await opened(running, JOURNAL)
    expect(stage.said.get('scroll')?.words).toBe('On the scroll')

    await writeAndLift(stage, 'Written since')
    expect(world.hive.commits.map(commit => commit.segments)).toEqual([SCROLL])
    expect(world.hive.pageText(JOURNAL)).toBe('On the journal')

    await leave()
    stage = await opened(running, JOURNAL)
    expect(stage.said.get('scroll')?.words).toBe('Written since')
  })

  it('reads and keeps the journal\'s page while the journal has no scroll child', async () => {
    const running = await boot(w => { w.hive.page(JOURNAL, 'Kept on the journal') })
    const stage = await opened(running, JOURNAL)
    expect(stage.said.get('scroll')?.words).toBe('Kept on the journal')

    await writeAndLift(stage, 'Still on the journal')
    expect(world.hive.commits.map(commit => commit.segments)).toEqual([JOURNAL])
    expect(world.hive.pageText(JOURNAL)).toBe('Still on the journal')
    expect(world.hive.layerAt(SCROLL)).toBeUndefined()
  })

  it('reads the scroll tile\'s first note last, and keeps nothing for reading it', async () => {
    const running = await boot(w => { w.hive.tile(SCROLL); w.notes.at(SCROLL, 'First note', 'Second note') })
    const stage = await opened(running, JOURNAL)

    expect(stage.said.get('scroll')?.words).toBe('First note')
    expect(world.hive.commits).toEqual([])
  })

  it('keeps a tile that IS the scroll on its own page', async () => {
    const running = await boot(w => { w.hive.tile(SCROLL) })
    await writeAndLift(await opened(running, SCROLL), 'The scroll itself')

    expect(world.hive.commits.map(commit => [commit.segments, commit.layer])).toEqual([
      [SCROLL, { name: 'scroll', page: [sha256('The scroll itself')] }],
    ])
  })
})

describe('an emptied page stays empty', () => {
  it('keeps an entry with no words, read back empty, not as the old page or the note', async () => {
    const running = await boot(w => { w.hive.page(ENTRY, 'Something once'); w.notes.at([...ENTRY, 'scroll'], 'A note that must not come back') })
    await plant(ENTRY, { when: 1_765_000_000 }, 'Words once')
    await writeAndLift(await opened(running, ENTRY), '  \n ')

    const entry = await entryAt(ENTRY)
    expect(entry).toBeDefined()
    expect(entry?.words).toBeUndefined()

    await leave()
    const again = await opened(running, ENTRY)
    expect(again.said.get('scroll')?.words).toBe('')
  })

  it('keeps a journal\'s emptied page as empty words, read back empty', async () => {
    const running = await boot(w => { w.hive.page(SCROLL, 'Something once'); w.notes.at(SCROLL, 'A note that must not come back') })
    await writeAndLift(await opened(running, JOURNAL), '  \n ')
    expect(world.hive.pageText(SCROLL)).toBe('')

    await leave()
    const again = await opened(running, JOURNAL)
    expect(again.said.get('scroll')?.words).toBe('')
  })
})

describe('the aspects on the stage are answers in the entry', () => {
  /** The strength seal offers its choices with ids, its starter list's values
   *  (seals/strength-starter.json); its aspect is frozen, so the real seal is read. */
  function strengthWithIds(): void {
    const registry = world.ioc.get<{ named(name: string): { aspect?: { choices(): unknown } } | undefined }>(DECOR_REGISTRY_KEY)
    const aspect = registry?.named('strength')?.aspect
    if (!aspect) throw new Error('the strength seal is not on the stage')
    const ids = (aspect.choices() as { id?: string }[]).map(choice => choice.id)
    expect(ids).toEqual(expect.arrayContaining(['mild', 'medium', 'medium-full', 'full']))
  }

  it('keeps an answer the aspect offers with an id as the id, any other as written, and leaves prose as prose', async () => {
    const running = await boot()
    await plant(ENTRY, { when: 1_765_000_000 })
    const stage = await opened(running, ENTRY)
    strengthWithIds()
    const page = 'Padron 1964\nStrength: Medium to full, punchy\nFlavour: cocoa, cedar, Cocoa\nNotes: lovely, slow'
    await writeAndLift(stage, page)

    const entry = await entryAt(ENTRY)
    expect(entry?.aspects).toEqual({ strength: ['medium-full', 'punchy'], flavour: ['cocoa', 'cedar'] })
    // The page keeps every line as written.
    expect(world.hive.text(entry?.words)).toBe(page)
  })

  it('keeps an answer\u2019s stop as its id, right after the answer', async () => {
    const running = await boot(undefined, { words: { 'journal.choice.burn.canoed': 'Canoed', 'journal.choice.burn.a-long-run': 'A long run down one side' } })
    await plant(ENTRY, { when: 1_765_000_000 })
    await writeAndLift(await opened(running, ENTRY), 'Padron\nBurn: Canoed, A long run down one side')
    expect((await entryAt(ENTRY))?.aspects).toEqual({ burn: ['canoed', 'a-long-run'] })
  })

  it('puts its answer before a stop written by itself, and in front of no other', async () => {
    const running = await boot(undefined, { words: { 'journal.choice.burn.canoed': 'Canoed', 'journal.choice.burn.ran-right-down-one-side': 'Ran right down one side' } })
    await plant(ENTRY, { when: 1_765_000_000 })
    await writeAndLift(await opened(running, ENTRY), 'Padron\nBurn: Ran right down one side')
    expect((await entryAt(ENTRY))?.aspects).toEqual({ burn: ['canoed', 'ran-right-down-one-side'] })
  })

  it('keeps the ids of a line written while the hive spoke another language', async () => {
    const running = await boot(undefined, {
      words: { 'journal.choice.burn.canoed': 'Canoed', 'journal.choice.burn.a-long-run': 'A long run' },
      everyWay: { 'journal.choice.burn.canoed': ['Einseitig abgebrannt'], 'journal.choice.burn.a-long-run': ['Ein langer Schiefbrand'] },
    })
    await plant(ENTRY, { when: 1_765_000_000 })
    await writeAndLift(await opened(running, ENTRY), 'Padron\nBurn: Einseitig abgebrannt, Ein langer Schiefbrand')
    expect((await entryAt(ENTRY))?.aspects).toEqual({ burn: ['canoed', 'a-long-run'] })
  })

  it('keeps the answer as written where the aspect offers no id', async () => {
    const running = await boot()
    await plant(ENTRY, { when: 1_765_000_000 })
    // The pairing seal offers nothing of its own, so its answers are kept as written.
    await writeAndLift(await opened(running, ENTRY), 'Pairing: Espresso')
    expect((await entryAt(ENTRY))?.aspects).toEqual({ pairing: ['Espresso'] })
  })

  it('answers a seal with nothing to offer through the line it opens, and lets a removed line go', async () => {
    const running = await boot()
    await plant(ENTRY, { when: 1_765_000_000 })
    const stage = await opened(running, ENTRY)
    stage.drop('pairing', 'scroll', { x: 10, y: 10 })
    await settle()
    const box = world.box
    if (!box) throw new Error('the pairing seal did not hand over the pen')
    expect(box.value).toBe('Pairing: ')
    box.value = 'Pairing: espresso, rum'
    box.blur()
    await drain()
    expect((await entryAt(ENTRY))?.aspects).toEqual({ pairing: ['espresso', 'rum'] })

    await writeAndLift(stage, 'No pairing after all')
    expect((await entryAt(ENTRY))?.aspects).toBeUndefined()
  })

  it('keeps the answers of words no artifact on the stage answers to', async () => {
    const running = await boot()
    await plant(ENTRY, { when: 1_765_000_000, aspects: { mood: ['quiet'], strength: ['full'] } }, 'Strength: Full')
    const stage = await opened(running, ENTRY)
    strengthWithIds()
    await writeAndLift(stage, 'Strength: Mild')

    expect((await entryAt(ENTRY))?.aspects).toEqual({ mood: ['quiet'], strength: ['mild'] })
  })

  // W3-12F (after F18): the room writes a line's opener in the hive's
  // language. A line written while the hive spoke German is still the
  // strength's line once it speaks French: its answer is read back from it on
  // the next keep, never dropped from the entry.
  it('keeps the answers of a line opened in a language the hive no longer speaks', async () => {
    /** The hive's language service, whose language changes under the room. */
    const hive = {
      catalog: { 'journal.seal.strength.part': 'Stärke' } as Record<string, string>,
      t(key: string): string { return this.catalog[key] ?? key },
      registerTranslations(): void { /* the words bee hands its words; the spec reads its own catalog */ },
    }
    const running = await boot(undefined, { i18n: hive })
    // The bee that carries the journal's words in every language, as the hive loads it.
    await import('../../../journal/words/journal-words.drone.js')
    await plant(ENTRY, { when: 1_765_000_000 })
    let stage = await opened(running, ENTRY)
    await writeAndLift(stage, 'Padron 1964\nStärke: Full')
    expect((await entryAt(ENTRY))?.aspects).toEqual({ strength: ['full'] })

    await leave()
    hive.catalog = { 'journal.seal.strength.part': 'Force' }
    stage = await opened(running, ENTRY)
    await writeAndLift(stage, 'Padron 1964\nStärke: Full\nSlow and even to the band.')
    expect((await entryAt(ENTRY))?.aspects).toEqual({ strength: ['full'] })
  })
})

// D-55: a third is a heading line in the same words. The entry's answers stay
// those of the whole page; a decision is written into the third it is for.
describe('a page told in thirds', () => {
  const BURNS = {
    'journal.choice.burn.canoed': 'Canoed', 'journal.choice.burn.a-long-run': 'A long run',
    'journal.choice.burn.caught-early': 'Caught early', 'journal.choice.burn.even': 'Even',
  }

  /** A draft of its own, read on the entry as the scene reads it. */
  async function draftOn(segments: readonly string[]): Promise<SceneDraft> {
    const draft = sceneDraft.make()
    draft.stand(segments)
    await draft.read({ names: () => ['scroll'], page: () => true, current: () => true, hand: () => {} })
    return draft
  }

  it('keeps every third\u2019s answers together, each once, and an answer\u2019s stop at one: the last third\u2019s', async () => {
    const running = await boot(undefined, { words: BURNS })
    await plant(ENTRY, { when: 1_765_000_000 })
    const page = [
      'Padron 1964', 'Strength: Medium', '',
      'First third:', 'Strength: Mild', 'Burn: Canoed, A long run', 'Flavour: cedar', 'Sweet at the light.', '',
      'Final third:', 'Strength: Full, Mild', 'Burn: Canoed, Caught early, Even', 'Flavour: leather, cedar',
    ].join('\n')
    await writeAndLift(await opened(running, ENTRY), page)

    const entry = await entryAt(ENTRY)
    expect(entry?.aspects).toEqual({ strength: ['medium', 'mild', 'full'], burn: ['canoed', 'caught-early', 'even'], flavour: ['cedar', 'leather'] })
    // The words are the entry: every heading and every line as written.
    expect(world.hive.text(entry?.words)).toBe(page)
  })

  it('reads a heading in any language the journal speaks, and a stop written by itself under one', async () => {
    const running = await boot(undefined, { words: BURNS })
    await plant(ENTRY, { when: 1_765_000_000 })
    await writeAndLift(await opened(running, ENTRY), 'Padron\n\nPrimer tercio:\nBurn: Even\n\n\u7d42\u76e4\uff1a\nBurn: A long run')
    expect((await entryAt(ENTRY))?.aspects).toEqual({ burn: ['even', 'canoed', 'a-long-run'] })
  })

  it('with the same lines and no heading, keeps what it kept before thirds', async () => {
    const running = await boot(undefined, { words: BURNS })
    await plant(ENTRY, { when: 1_765_000_000 })
    await writeAndLift(await opened(running, ENTRY), 'Padron\nBurn: Canoed, A long run\nA first third: sweet\nBurn: Canoed, Caught early, Even')
    // Every line of a part is read as one telling, as it always was: nothing here is a third, so no stop gives way to a later one.
    expect((await entryAt(ENTRY))?.aspects).toEqual({ burn: ['canoed', 'a-long-run', 'caught-early', 'even'] })
  })

  it('writes a decision into the third it is handed for, the whole smoke\u2019s where it is handed none', async () => {
    const running = await boot()
    const page = 'Padron 1964\nStrength: Medium\n\nFirst third:\nStrength: Mild'
    await plant(ENTRY, { when: 1_765_000_000 }, page)
    await opened(running, ENTRY)
    const draft = await draftOn(ENTRY)
    expect(draft.written('scroll')).toBe(page)

    expect(draft.withDecision('scroll', 'Strength', 'Full', false)).toBe('Padron 1964\nStrength: Medium, Full\n\nFirst third:\nStrength: Mild')
    expect(draft.withDecision('scroll', 'Strength', 'Full', false, null)).toBe('Padron 1964\nStrength: Medium, Full\n\nFirst third:\nStrength: Mild')
    expect(draft.withDecision('scroll', 'Strength', 'Full', false, 'first')).toBe('Padron 1964\nStrength: Medium\n\nFirst third:\nStrength: Mild, Full')
    // A third with no heading yet gets one with its first words, where it falls.
    expect(draft.withDecision('scroll', 'Flavour', 'Cedar', false, 'final')).toBe(`${page}\n\nFinal third:\nFlavour: Cedar`)
    // A part of the whole smoke that no line says yet goes before the first heading.
    expect(draft.withDecision('scroll', 'Wrapper', 'Maduro', false)).toBe('Padron 1964\nStrength: Medium\nWrapper: Maduro\n\nFirst third:\nStrength: Mild')
    // The cigar's name is the first line, whichever third is in sight.
    expect(draft.withDecision('scroll', 'Cigar', 'Padron 1926', true, 'final')).toBe(page.replace('Padron 1964', 'Padron 1926'))
    // Said again where it is said already: nothing moves.
    expect(draft.withDecision('scroll', 'Strength', 'Mild', false, 'first')).toBe(page)
  })

  it('writes a decision on a page with no heading exactly as before thirds', async () => {
    const running = await boot()
    const page = 'Padron 1964\nStrength: Medium\n\nA slow evening.\n'
    await plant(ENTRY, { when: 1_765_000_000 }, page)
    await opened(running, ENTRY)
    const draft = await draftOn(ENTRY)
    const written = draft.written('scroll')!
    expect(draft.withDecision('scroll', 'Strength', 'Full', false)).toBe(written.replace('Medium', 'Medium, Full'))
    expect(draft.withDecision('scroll', 'Flavour', 'Cedar', false)).toBe(`${written.replace(/\s+$/, '')}\nFlavour: Cedar`)
    expect(draft.withDecision('scroll', 'Cigar', 'Padron 1926', true)).toBe(written.replace('Padron 1964', 'Padron 1926'))
  })

  it('opens a part the way the third in sight already opens it', async () => {
    const strength = { part: 'Strength', partKey: 'journal.seal.strength.part' }
    const running = await boot(undefined, { words: { [strength.partKey]: 'Strength' }, everyWay: { [strength.partKey]: ['St\u00e4rke', 'Force'] } })
    await plant(ENTRY, { when: 1_765_000_000 }, 'Padron 1964\nSt\u00e4rke: Medium\n\nFirst third:\nForce: Mild\n\nSecond third:\nA quiet stretch.')
    await opened(running, ENTRY)
    const draft = await draftOn(ENTRY)
    expect(draft.partsOf('scroll', strength)[0]).toBe('St\u00e4rke')
    expect(draft.partsOf('scroll', strength, null)[0]).toBe('St\u00e4rke')
    expect(draft.partsOf('scroll', strength, 'first')[0]).toBe('Force')
    // A third that does not open it yet: the hive's own word first.
    expect(draft.partsOf('scroll', strength, 'second')[0]).toBe('Strength')
    expect(draft.partsOf('scroll', strength, 'final')[0]).toBe('Strength')
    expect([...draft.partsOf('scroll', strength, 'first')].sort()).toEqual([...draft.partsOf('scroll', strength)].sort())
  })

  // The smoke's timeline (jwize 2026-12-25): a third is one point of it, and any other is written and kept the same way.
  it('writes a decision under the point it is handed for, whatever point that is, and leaves every other letter', async () => {
    const running = await boot()
    const page = 'Padron 1964\nBurn: Even\n\nFirst third:\nStrength: Mild\n\n25 min:\nBurn: Canoed\nIt ran down one side.\n\nThe band came off, 60%:\nStrength: Full'
    await plant(ENTRY, { when: 1_765_000_000 }, page)
    await opened(running, ENTRY)
    const draft = await draftOn(ENTRY)
    // Under a measure's heading, and under a smoker's own word that carries its measure.
    expect(draft.withDecision('scroll', 'Burn', 'A long run', false, 'min-25')).toBe(page.replace('Burn: Canoed', 'Burn: Canoed, A long run'))
    expect(draft.withDecision('scroll', 'Burn', 'Even', false, 'pct-60')).toBe(`${page}\nBurn: Even`)
    // The whole smoke's is what stands before the first heading, never the last point's.
    expect(draft.withDecision('scroll', 'Wrapper', 'Maduro', false)).toBe(page.replace('Burn: Even', 'Burn: Even\nWrapper: Maduro'))
    expect(draft.withDecision('scroll', 'Burn', 'Wavy', false)).toBe(page.replace('Burn: Even', 'Burn: Even, Wavy'))
    // A third beside them is written as it ever was: its own lines end where the next point's heading stands.
    expect(draft.withDecision('scroll', 'Burn', 'Wavy', false, 'first')).toBe(page.replace('Strength: Mild', 'Strength: Mild\nBurn: Wavy'))
    // A point with no heading yet gets one with its first words, where it falls in the order smoked.
    expect(draft.withDecision('scroll', 'Burn', 'Even', false, 'halfway')).toBe(page.replace('\n\nThe band came off', '\n\nHalfway:\nBurn: Even\n\nThe band came off'))
    // Its own words, and a change to them alone.
    expect(draft.wordsAt('scroll', 'min-25')).toBe('Burn: Canoed\nIt ran down one side.')
    expect(draft.wordsAt('scroll', null)).toBe(page)
    expect(draft.within('scroll', 'min-25', text => text.replace('Canoed', 'Even'))).toBe(page.replace('Canoed', 'Even'))
    // What is left with nothing under it loses its heading; an id that is no point changes nothing.
    expect(draft.within('scroll', 'pct-60', () => '')).toBe(page.replace('\n\nThe band came off, 60%:\nStrength: Full', ''))
    expect(draft.withDecision('scroll', 'Burn', 'Even', false, 'porch')).toBe(page)
  })

  it('keeps every point\u2019s answers together as it does the thirds\u2019, a stop at the last point\u2019s in the order smoked', async () => {
    const running = await boot(undefined, { words: BURNS })
    await plant(ENTRY, { when: 1_765_000_000 })
    const page = [
      'Padron 1964', 'Strength: Medium', '',
      'First third:', 'Burn: Canoed, A long run', '',
      '25 min:', 'Strength: Mild', 'Burn: Canoed, Caught early', '',
      'The band came off, 60%:', 'Strength: Full', 'It woke up.',
    ].join('\n')
    await writeAndLift(await opened(running, ENTRY), page)
    const entry = await entryAt(ENTRY)
    expect(entry?.aspects).toEqual({ strength: ['medium', 'mild', 'full'], burn: ['canoed', 'caught-early'] })
    expect(world.hive.text(entry?.words)).toBe(page)
  })
})

describe('words under the pen are kept however the scene is left', () => {
  const ways: [string, () => Promise<void> | void][] = [
    // The back gesture is no way out since 2026-12-20: at the level the
    // journal was entered at it stays (seams/lifecycle.ts `back`).
    ['a walk to another tile', () => world.lineage.walk(['elsewhere'])],
    ['another view chosen', () => world.view.setMode('hexagons')],
    ['the queen\'s word "off"', () => journal!.queen.invoke('off')],
    ['the close button', () => { world.host?.querySelector<HTMLButtonElement>('.hc-journal-scene-close')?.click() }],
    ['the scene\'s bee disposed', () => journal!.scene.markDisposed()],
  ]

  for (const [way, leaveBy] of ways) {
    it(`keeps them in the entry when the scene is left by ${way}`, async () => {
      const running = await boot()
      await plant(ENTRY, { when: 1_765_000_000 })
      const stage = await opened(running, ENTRY)
      const box = await penDown(stage)
      box.value = 'Under the pen  \n'

      await leaveBy()
      await drain()

      expect(world.hive.commits.map(commit => commit.segments)).toEqual([ENTRY])
      expect(world.hive.text((await entryAt(ENTRY))?.words)).toBe('Under the pen')
      expect(stage.disposed).toBe(true)
    })
  }

  it('lands every keep still on its way on the entry it was written for, in order', async () => {
    const running = await boot()
    await plant(ENTRY, { when: 1_765_000_000 })
    await plant(OTHER, { when: 1_765_000_100 })
    const release = world.hive.hold()
    const stage = await opened(running, ENTRY)
    await writeAndLift(stage, 'First')
    await writeAndLift(stage, 'First and second')

    world.lineage.walk(OTHER)
    await settle()
    expect(world.hive.commits).toEqual([])

    release()
    await drain()
    expect(world.hive.commits.map(commit => commit.segments)).toEqual([ENTRY, ENTRY])
    expect(world.hive.text((await entryAt(ENTRY))?.words)).toBe('First and second')
    expect((await entryAt(OTHER))?.words).toBeUndefined()
  })

  it('hands a new scene the words being kept, not the ones the entry held before', async () => {
    const running = await boot()
    await plant(ENTRY, { when: 1_765_000_000 }, 'Old words')
    const release = world.hive.hold()
    await writeAndLift(await opened(running, ENTRY), 'New words')
    await leave()

    const again = await opened(running, ENTRY)
    expect(again.said.get('scroll')).toBeUndefined()

    release()
    await drain()
    expect(again.said.get('scroll')?.words).toBe('New words')
  })
})

describe('what was never shown is never written over', () => {
  it('hands an empty page for an entry whose document is not here, and refuses to write over it', async () => {
    const missing = sha256('an entry this store never held')
    const running = await boot(w => {
      w.hive.page(ENTRY, 'An old page that must not stand in')
      w.hive.tile(ENTRY, { [JOURNAL_SLOT]: [missing] })
    })
    const stage = await opened(running, ENTRY)
    expect(stage.said.get('scroll')?.words).toBe('')

    await writeAndLift(stage, 'Written over nothing')
    expect(world.hive.commits).toEqual([])
    expect(world.hive.layerAt(ENTRY)?.[JOURNAL_SLOT]).toEqual([missing])
    expect(logged(running, UNREAD)).toBe(true)
  })

  it('refuses while an entry\'s words are not here', async () => {
    const running = await boot()
    await plant(ENTRY, { when: 1_765_000_000 }, 'Words still on their way', { words: false })
    const stage = await opened(running, ENTRY)
    expect(stage.said.get('scroll')?.words).toBe('')

    await writeAndLift(stage, 'Mine')
    expect(world.hive.commits).toEqual([])
    expect(logged(running, UNREAD)).toBe(true)
  })

  it('hands the page an entry that arrived since the read, the participant\'s words beneath, and keeps both next', async () => {
    const running = await boot()
    const later = await plant(ENTRY, { when: 1_765_000_000, minutes: 40 }, 'Their words', { document: false, words: false })
    const stage = await opened(running, ENTRY)
    expect(stage.said.get('scroll')?.words).toBe('')

    later.arrive()
    await writeAndLift(stage, 'Mine')
    expect(world.hive.commits).toEqual([])
    expect(world.hive.layerAt(ENTRY)?.[JOURNAL_SLOT]).toEqual([later.sig])
    expect(stage.said.get('scroll')?.words).toBe('Their words\n\nMine')
    expect(logged(running, ARRIVED)).toBe(true)

    // The pen opens on both; lifting it keeps both.
    const box = await penDown(stage)
    expect(box.value).toBe('Their words\n\nMine')
    box.blur()
    await drain()
    expect(world.hive.commits).toHaveLength(1)
    const entry = await entryAt(ENTRY)
    expect(world.hive.text(entry?.words)).toBe('Their words\n\nMine')
    expect(entry).toMatchObject({ when: 1_765_000_000, minutes: 40 })
  })

  it('keeps change after change on a page the history names by an envelope, and never doubles it', async () => {
    const running = await boot(w => { w.hive.tile(SCROLL) })
    const store = world.ioc.get(JOURNAL_STORE_KEY) as JournalStore
    const read = store.read.bind(store)
    // Read back, a page is named by the envelope the history put round it.
    store.read = async (at, options) => {
      const found = await read(at, options)
      return found.from === 'page' ? { ...found, pageSig: sha256(`envelope of ${found.pageSig}`) } : found
    }
    const stage = await opened(running, JOURNAL)
    await writeAndLift(stage, 'Padron 1964')
    await drain()
    await writeAndLift(stage, 'Padron 1964\nStrength: Full')
    await drain()
    expect(logged(running, ARRIVED)).toBe(false)
    const box = await penDown(stage)
    expect(box.value).toBe('Padron 1964\nStrength: Full')
  })

  it('never writes over words written on another device since the read', async () => {
    const running = await boot()
    await plant(ENTRY, { when: 1_765_000_000 }, 'Mine')
    const stage = await opened(running, ENTRY)
    const theirs = await plant(ENTRY, { when: 1_765_000_000 }, 'Theirs')

    await writeAndLift(stage, 'Mine, and more')
    expect(world.hive.commits).toEqual([])
    expect(world.hive.layerAt(ENTRY)?.[JOURNAL_SLOT]).toEqual([theirs.sig])
    expect(stage.said.get('scroll')?.words).toBe('Theirs\n\nMine, and more')
  })

  it('refuses over an old page whose words are not here, and hands them to the page once they arrive', async () => {
    const old = 'An old page on its way'
    const running = await boot(w => { w.hive.tile(SCROLL, { page: [sha256(old)] }) })
    const stage = await opened(running, JOURNAL)
    expect(stage.said.get('scroll')?.words).toBe('')

    await writeAndLift(stage, 'Mine')
    expect(world.hive.commits).toEqual([])
    expect(logged(running, UNREAD)).toBe(true)

    world.hive.put(old)
    await writeAndLift(stage, 'Mine')
    expect(world.hive.commits).toEqual([])
    expect(stage.said.get('scroll')?.words).toBe(`${old}\n\nMine`)
    expect(logged(running, ARRIVED)).toBe(true)

    await writeAndLift(stage, `${old}\n\nMine`)
    expect(world.hive.commits.map(commit => [commit.segments, commit.layer])).toEqual([
      [SCROLL, { name: 'scroll', page: [sha256(`${old}\n\nMine`)] }],
    ])
  })

  it('keeps nothing, and says nothing, for a page left blank over what is not here', async () => {
    const running = await boot(w => { w.hive.tile(ENTRY, { [JOURNAL_SLOT]: [sha256('not here')] }) })
    await writeAndLift(await opened(running, ENTRY), '')
    expect(world.hive.asked).toEqual([])
    expect(running.emitted.some(said => said.effect === 'activity:log')).toBe(false)
  })
})

describe('a keep that does not land says so, and is kept when the words come again', () => {
  it('logs a commit that fails, and leaves the entry as it was', async () => {
    const running = await boot()
    const before = await plant(ENTRY, { when: 1_765_000_000 }, 'Before')
    world.hive.failNext(new Error('the disk is full'))
    await writeAndLift(await opened(running, ENTRY), 'After')

    expect(world.hive.layerAt(ENTRY)?.[JOURNAL_SLOT]).toEqual([before.sig])
    expect(logged(running, UNKEPT)).toBe(true)
    expect(world.warned.some(args => args[0] === '[journal-scene] the words could not be kept:')).toBe(true)
  })

  it('keeps the same words when the pen is lifted again', async () => {
    const running = await boot()
    await plant(ENTRY, { when: 1_765_000_000 }, 'Before')
    const stage = await opened(running, ENTRY)
    world.hive.failNext(new Error('the disk is full'))
    await writeAndLift(stage, 'After')
    expect(world.hive.commits).toEqual([])

    await writeAndLift(stage, 'After')
    expect(world.hive.commits).toHaveLength(1)
    expect(world.hive.text((await entryAt(ENTRY))?.words)).toBe('After')
  })

  it('keeps the same words when the scene is left with them under the pen', async () => {
    const running = await boot()
    await plant(ENTRY, { when: 1_765_000_000 }, 'Before')
    const stage = await opened(running, ENTRY)
    world.hive.failNext(new Error('the disk is full'))
    await writeAndLift(stage, 'After')

    const box = await penDown(stage)
    expect(box.value).toBe('After')
    await leave()
    expect(world.hive.commits).toHaveLength(1)
    expect(world.hive.text((await entryAt(ENTRY))?.words)).toBe('After')
  })

  it('keeps a page whose keep failed when the pen is lifted again, without the store too', async () => {
    const running = await boot(w => { w.hive.tile(SCROLL) }, { store: false })
    const stage = await opened(running, JOURNAL)
    world.hive.failNext(new Error('the disk is full'))
    await writeAndLift(stage, 'After')
    expect(world.hive.commits).toEqual([])

    await writeAndLift(stage, 'After')
    expect(world.hive.commits.map(commit => commit.segments)).toEqual([SCROLL])
  })

  it('says it in the hive\'s language', async () => {
    const running = await boot(undefined, { words: { 'journal.draft.unkept': 'Las palabras no se guardaron' } })
    await plant(ENTRY, { when: 1_765_000_000 })
    world.hive.failNext(new Error('the disk is full'))
    await writeAndLift(await opened(running, ENTRY), 'After')

    expect(logged(running, 'Las palabras no se guardaron')).toBe(true)
  })
})

describe('without the store', () => {
  it('keeps the page as before this build: the words a resource, named in the scroll\'s page slot', async () => {
    const running = await boot(w => { w.hive.tile(SCROLL) }, { store: false })
    await writeAndLift(await opened(running, JOURNAL), 'No store here')

    expect(world.hive.commits.map(commit => [commit.segments, commit.layer])).toEqual([
      [SCROLL, { name: 'scroll', page: [sha256('No store here')] }],
    ])
  })
})

describe('the seam\'s words', () => {
  const fragment = JSON.parse(readFileSync(join(HERE, 'draft/words/words.json'), 'utf8')) as Record<string, Record<string, string>>
  const LOCALES = ['en', 'ar', 'de', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'pt', 'ru', 'tr', 'zh']

  it('are in all fourteen locales, the same keys, under journal., never empty, never the English copied', () => {
    expect(Object.keys(fragment).sort()).toEqual([...LOCALES].sort())
    const english = fragment['en']!
    const keys = Object.keys(english).sort()
    expect(keys).toEqual(['journal.draft.arrived', 'journal.draft.unkept', 'journal.draft.unread'])
    for (const locale of LOCALES) {
      expect(Object.keys(fragment[locale]!).sort()).toEqual(keys)
      for (const key of keys) {
        expect(fragment[locale]![key]!.trim()).not.toBe('')
        if (locale !== 'en') expect(fragment[locale]![key]).not.toBe(english[key])
      }
    }
  })
})
