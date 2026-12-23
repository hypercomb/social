// revolucionstyle.com/decor/characterisation/journal-keeping.spec.ts
//
// CHARACTERISATION (W0-10a): how the journal scene keeps and reads the words
// on its page TODAY, before the carve moves anything. Every later step of the
// carve must keep this file green; a step may change only the import paths in
// today.test.ts, and says so.
//
// The rules pinned (journal-scene.drone.ts #tileOf, #homeOf, #pageAt, #read,
// #keep, #keepNow, #teardown; documentation/journal-decor.md "The scroll"):
//   - the words are a text resource; its signature sits in the `page` slot of
//     the scroll's tile, by a commit that names only that slot
//   - while the journal has no `scroll` child, the journal's own tile keeps
//     them; words kept there are read until the child has a page of its own
//   - the scene is pinned to the tile it was made for: a save lands there,
//     wherever the participant has walked since
//   - words under the pen are kept however the scene is left
//   - an emptied page is kept as empty words and stays empty
//   - a new scene's read waits for a save still on its way
//   - a page never written in a slot is read from the scroll tile's first note

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bootToday, type Journal } from './today.test.js'
import { World, settle, sha256, type FakeStage } from './world.test.js'

// The desk itself is pinned here, not the pages over it (D-49).
vi.mock('../scene/seams/pages.js', async load => (await import('./desk-seen.test.js')).deskSeen(load))

const JOURNAL = ['cigar-journal']
const SCROLL = [...JOURNAL, 'scroll']
const INVITATION =
  'Press here and tell this cigar’s story. Begin with its name, then give each part its own line, like Flavour: cocoa and cedar.'

let world: World
let journal: Journal

beforeEach(async () => {
  world = new World()
  journal = await bootToday(world)
})

afterEach(() => { journal?.close() })

/** Press the open page to write on it; answer the writing box. */
async function penDown(stage: FakeStage): Promise<HTMLTextAreaElement> {
  stage.press('scroll', 'write')
  await settle()
  const box = world.box
  if (!box) throw new Error('no writing box came up')
  return box
}

/** Write these words and put the pen down (a click away). */
async function writeAndLift(stage: FakeStage, words: string): Promise<void> {
  const box = await penDown(stage)
  box.value = words
  box.blur()
  await settle()
}

async function leave(): Promise<void> {
  world.view.setMode('hexagons')
  await settle()
}

describe('the words are a resource, their signature in the page slot', () => {
  it('keeps the words as text and names them in the scroll tile\'s page slot, touching nothing else', async () => {
    world.hive.tile(SCROLL)
    const stage = await journal.open(JOURNAL)
    await writeAndLift(stage, 'Padron 1964\nFlavour: cocoa   \n\n')

    const words = 'Padron 1964\nFlavour: cocoa'
    expect(world.hive.commits).toHaveLength(1)
    const [commit] = world.hive.commits
    expect(commit!.segments).toEqual(SCROLL)
    expect(commit!.layer).toEqual({ name: 'scroll', page: [sha256(words)] })
    expect([...(commit!.nameSlots ?? new Set(['missing']))]).toEqual([])
    expect(world.hive.text(sha256(words))).toBe(words)
    expect(world.hive.pageText(SCROLL)).toBe(words)
    // The pen is lifted: the page shows the words, the box is gone.
    expect(world.box).toBeNull()
    expect(stage.said.get('scroll')).toEqual({ words, invitation: INVITATION })
    expect(stage.held.get('scroll')).toBe(false)
  })

  it('makes every save its own commit, in order', async () => {
    world.hive.tile(SCROLL)
    const stage = await journal.open(JOURNAL)
    await writeAndLift(stage, 'First')
    await writeAndLift(stage, 'First\nSecond')

    expect(world.hive.commits.map(commit => commit.layer['page'])).toEqual([[sha256('First')], [sha256('First\nSecond')]])
  })

  it('does not keep a page again that was left as it was', async () => {
    world.hive.page(SCROLL, 'Kept already')
    const stage = await journal.open(JOURNAL)
    await writeAndLift(stage, 'Kept already\n')

    expect(world.hive.commits).toEqual([])
  })

  it('reads the page back from the slot when the scene opens, without its trailing space', async () => {
    world.hive.page(SCROLL, 'Kept words\n\n  ')
    const stage = await journal.open(JOURNAL)

    expect(stage.said.get('scroll')).toEqual({ words: 'Kept words', invitation: INVITATION })
  })

  it('reads a page slot that holds a bare signature as well as one in a list', async () => {
    world.hive.tile(SCROLL, { page: world.hive.put('Bare signature') })
    const stage = await journal.open(JOURNAL)

    expect(stage.said.get('scroll')?.words).toBe('Bare signature')
  })

  it('opens the writing box with the page\'s words in it', async () => {
    world.hive.page(SCROLL, 'Already written')
    const stage = await journal.open(JOURNAL)
    const box = await penDown(stage)

    expect(box.value).toBe('Already written')
    expect(box.dataset['name']).toBe('scroll')
    // While the pen is down the painted words step aside and the page faces the front.
    expect(stage.said.get('scroll')).toEqual({ words: '', invitation: '' })
    expect(stage.held.get('scroll')).toBe(true)
  })
})

describe('where the words are kept', () => {
  it('keeps them on the journal\'s own tile while the journal has no scroll child, and makes no scroll tile', async () => {
    world.hive.tile(JOURNAL)
    const stage = await journal.open(JOURNAL)
    await writeAndLift(stage, 'On the journal')

    expect(world.hive.commits.map(commit => [commit.segments, commit.layer])).toEqual([
      [JOURNAL, { name: 'cigar-journal', page: [sha256('On the journal')] }],
    ])
    expect(world.hive.layerAt(SCROLL)).toBeUndefined()
  })

  it('reads words kept on the journal until the scroll child has a page of its own, then keeps them on the child', async () => {
    world.hive.page(JOURNAL, 'Kept on the journal')
    world.hive.tile(SCROLL)
    let stage = await journal.open(JOURNAL)
    expect(stage.said.get('scroll')?.words).toBe('Kept on the journal')

    await writeAndLift(stage, 'Kept on the scroll')
    expect(world.hive.commits.map(commit => commit.segments)).toEqual([SCROLL])
    expect(world.hive.pageText(JOURNAL)).toBe('Kept on the journal')

    await leave()
    stage = await journal.open(JOURNAL)
    expect(stage.said.get('scroll')?.words).toBe('Kept on the scroll')
  })

  it('reads the scroll child\'s own page before the journal\'s', async () => {
    world.hive.page(JOURNAL, 'Journal words')
    world.hive.page(SCROLL, 'Scroll words')
    const stage = await journal.open(JOURNAL)

    expect(stage.said.get('scroll')?.words).toBe('Scroll words')
  })

  it('keeps a tile that IS the scroll on that tile, shown alone', async () => {
    world.hive.tile(SCROLL)
    const stage = await journal.open(SCROLL)
    expect(stage.asked).toEqual(['scroll'])

    await writeAndLift(stage, 'The scroll itself')
    expect(world.hive.commits.map(commit => [commit.segments, commit.layer])).toEqual([
      [SCROLL, { name: 'scroll', page: [sha256('The scroll itself')] }],
    ])
  })

  it('knows the scroll tile by its name in any case', async () => {
    const named = [...JOURNAL, 'Scroll']
    world.hive.tile(named)
    const stage = await journal.open(named)
    expect(stage.asked).toEqual(['scroll'])

    await writeAndLift(stage, 'Capital')
    expect(world.hive.commits.map(commit => [commit.segments, commit.layer['name']])).toEqual([[named, 'Scroll']])
  })
})

describe('the first note is the last fallback', () => {
  it('reads a page never kept in a slot from the scroll tile\'s first note, and keeps nothing for reading it', async () => {
    world.hive.tile(SCROLL)
    world.notes.at(SCROLL, 'First note', 'Second note')
    const stage = await journal.open(JOURNAL)

    expect(stage.said.get('scroll')?.words).toBe('First note')
    expect(world.notes.asked).toContainEqual(SCROLL)
    expect(world.hive.commits).toEqual([])
  })

  it('asks the scroll\'s own tile for the note even while the journal keeps the words', async () => {
    world.hive.tile(JOURNAL)
    world.notes.at(SCROLL, 'Note under the scroll')
    world.notes.at(JOURNAL, 'Note on the journal')
    const stage = await journal.open(JOURNAL)

    expect(stage.said.get('scroll')?.words).toBe('Note under the scroll')
  })

  it('reads the slot, not the note, once the words have been kept', async () => {
    world.hive.tile(SCROLL)
    world.notes.at(SCROLL, 'An old note')
    let stage = await journal.open(JOURNAL)
    await writeAndLift(stage, 'Written since')

    await leave()
    stage = await journal.open(JOURNAL)
    expect(stage.said.get('scroll')?.words).toBe('Written since')
  })
})

describe('an emptied page stays empty', () => {
  it('keeps an emptied page as empty words, and reads it back empty, not as the note', async () => {
    world.hive.page(SCROLL, 'Something once')
    world.notes.at(SCROLL, 'A note that must not come back')
    let stage = await journal.open(JOURNAL)
    await writeAndLift(stage, '  \n ')

    expect(world.hive.commits.map(commit => commit.layer)).toEqual([{ name: 'scroll', page: [sha256('')] }])
    expect(world.hive.text(sha256(''))).toBe('')

    await leave()
    stage = await journal.open(JOURNAL)
    expect(stage.said.get('scroll')).toEqual({ words: '', invitation: INVITATION })
  })

  it('reads a slot whose words cannot be found as an empty page, not as the note', async () => {
    world.hive.tile(SCROLL, { page: [sha256('words this store never held')] })
    world.notes.at(SCROLL, 'A note')
    const stage = await journal.open(JOURNAL)

    expect(stage.said.get('scroll')?.words).toBe('')
  })
})

describe('the scene is pinned to the tile it was made for', () => {
  it('keeps the words under the pen on the first tile when the participant walks to another, and rebuilds for that one', async () => {
    world.hive.tile(SCROLL)
    world.hive.tile(['other-journal', 'scroll'])
    const first = await journal.open(JOURNAL)
    const box = await penDown(first)
    box.value = 'Written on the first'

    world.lineage.walk(['other-journal'])
    await settle()

    expect(world.hive.commits.map(commit => [commit.segments, commit.layer['page']])).toEqual([
      [SCROLL, [sha256('Written on the first')]],
    ])
    expect(first.disposed).toBe(true)
    expect(world.stages).toHaveLength(2)
    expect(world.header?.textContent).toBe('other journal')
  })

  it('lands every save still on its way on the tile it was written for, in order', async () => {
    world.hive.tile(SCROLL)
    world.hive.tile(['other-journal', 'scroll'])
    const release = world.hive.hold()
    const stage = await journal.open(JOURNAL)
    await writeAndLift(stage, 'First')
    await writeAndLift(stage, 'First and second')

    world.lineage.walk(['other-journal'])
    await settle()
    expect(world.hive.commits).toEqual([])

    release()
    await settle()
    expect(world.hive.commits.map(commit => [commit.segments, commit.layer['page']])).toEqual([
      [SCROLL, [sha256('First')]],
      [SCROLL, [sha256('First and second')]],
    ])
  })

  it('settles where the words go when the scene reads, not when it keeps', async () => {
    world.hive.tile(JOURNAL)
    const stage = await journal.open(JOURNAL)
    // A scroll child is made among the hexagons while the scene is up.
    world.hive.tile(SCROLL)
    await writeAndLift(stage, 'Still the journal\'s')

    expect(world.hive.commits.map(commit => commit.segments)).toEqual([JOURNAL])
  })
})

describe('words under the pen are kept however the scene is left', () => {
  const ways: [string, () => Promise<void> | void][] = [
    // The back gesture is no way out since 2026-12-20: at the level the
    // journal was entered at it stays (seams/lifecycle.ts `back`).
    ['a walk to another tile', () => world.lineage.walk(['elsewhere'])],
    ['another view chosen', () => world.view.setMode('hexagons')],
    ['the queen\'s word "off"', () => journal.queen.invoke('off')],
    ['the close button', () => { world.host?.querySelector<HTMLButtonElement>('.hc-journal-scene-close')?.click() }],
    ['the scene\'s bee disposed', () => journal.scene.markDisposed()],
  ]

  for (const [way, leaveBy] of ways) {
    it(`keeps them when the scene is left by ${way}`, async () => {
      world.hive.tile(SCROLL)
      const stage = await journal.open(JOURNAL)
      const box = await penDown(stage)
      box.value = 'Under the pen  \n'

      await leaveBy()
      await settle()

      expect(world.hive.commits.map(commit => [commit.segments, commit.layer])).toEqual([
        [SCROLL, { name: 'scroll', page: [sha256('Under the pen')] }],
      ])
      expect(stage.disposed).toBe(true)
    })
  }

  // RE-PINNED 2026-12-20 (jwize: "when you're in the journal you're in the journal"): the
  // next Escape stays; the frame's way out is the act that leaves.
  it('puts the pen down on the first Escape and keeps the words, and stays in the journal on the next', async () => {
    world.hive.tile(SCROLL)
    const stage = await journal.open(JOURNAL)
    const box = await penDown(stage)
    box.value = 'Escaped'

    world.key('Escape')
    await settle()
    expect(world.hive.commits.map(commit => commit.layer['page'])).toEqual([[sha256('Escaped')]])
    expect(world.box).toBeNull()
    expect(world.host).not.toBeNull()
    expect(world.view.mode).toBe('journal')

    world.key('Escape')
    await settle()
    expect(world.view.mode).toBe('journal')
    expect(world.host).not.toBeNull()
    expect(world.hive.commits).toHaveLength(1)
  })
})

describe('a new scene\'s read waits for a save still on its way', () => {
  it('hands the new scene the words being kept, not the ones the slot held before', async () => {
    world.hive.page(SCROLL, 'Old words')
    const release = world.hive.hold()
    await journal.open(JOURNAL).then(stage => writeAndLift(stage, 'New words'))
    await leave()

    const again = await journal.open(JOURNAL)
    expect(again.said.get('scroll')).toBeUndefined()

    release()
    await settle()
    expect(again.said.get('scroll')?.words).toBe('New words')
  })

  it('opens the writing box only once the read is done', async () => {
    world.hive.page(SCROLL, 'Old words')
    const release = world.hive.hold()
    await journal.open(JOURNAL).then(stage => writeAndLift(stage, 'New words'))
    await leave()

    const again = await journal.open(JOURNAL)
    again.press('scroll', 'write')
    await settle()
    expect(world.box).toBeNull()

    release()
    await settle()
    expect(world.box?.value).toBe('New words')
  })
})

describe('a save that fails says so', () => {
  it('logs that the words could not be kept, and leaves the slot as it was', async () => {
    world.hive.page(SCROLL, 'Before')
    world.hive.failNext(new Error('the disk is full'))
    const stage = await journal.open(JOURNAL)
    await writeAndLift(stage, 'After')

    expect(world.hive.pageText(SCROLL)).toBe('Before')
    expect(journal.emitted).toContainEqual({
      effect: 'activity:log',
      payload: { message: 'The words on the scroll could not be kept', icon: 'error' },
    })
    expect(world.warned.some(args => args[0] === '[journal-scene] the words could not be kept:')).toBe(true)
  })
})
