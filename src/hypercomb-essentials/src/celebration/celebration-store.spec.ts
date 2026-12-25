import { beforeEach, describe, expect, it } from 'vitest'
import { CELEBRATION_SLOT, makeCelebrationPage, type CelebrationDocument, type CelebrationPage } from './celebration-document.js'
import { fakeHive, type FakeHive } from './celebration-fake-hive.js'
import { celebrationKind } from './celebration-kinds.js'
import { celebrationPageTiles, keepPageTile, pageTileName, readCelebrationTile, saveCelebration } from './celebration-store.js'

const ID = 'a'.repeat(32)
const page = (words: string, when = 1_800_000_000): CelebrationPage => ({ of: ID, meaning: 'life:memory', values: { memory: words, signature: 'Tom' }, when, salt: 'b'.repeat(16) })

let hive: FakeHive
let doc: CelebrationDocument
beforeEach(async () => {
  hive = fakeHive()
  hive.layers.set('family', { name: 'family', children: ['family/ada'] })
  hive.layers.set('family/ada', { name: 'Ada Marsh' })
  const kind = await celebrationKind()
  doc = { id: ID, title: 'Ada Marsh', words: 'A gardener.', templates: kind.templates.map(one => one.sig) }
})

describe('a celebration on its tile', () => {
  it('is saved as the tile\'s own content, with what it names kept first, and read back', async () => {
    const kind = await celebrationKind()
    const saved = await saveCelebration(['family', 'ada'], doc, kind.templates.map(one => ({ sig: one.sig, bytes: one.bytes })), hive)
    expect(saved).toMatchObject({ ok: true, changed: true })
    for (const template of kind.templates) expect(hive.bytes.has(template.sig)).toBe(true)
    expect(hive.layers.get('family/ada')).toMatchObject({ name: 'Ada Marsh', [CELEBRATION_SLOT]: [saved.ok && saved.sig] })
    expect(await readCelebrationTile(['family', 'ada'], hive)).toMatchObject({ state: 'celebration', name: 'Ada Marsh', celebration: doc })
  })

  it('commits nothing when the tile already holds it', async () => {
    await saveCelebration(['family', 'ada'], doc, [], hive)
    hive.frozen = true
    expect(await saveCelebration(['family', 'ada'], doc, [], hive)).toMatchObject({ ok: true, changed: false })
  })

  it('says it did not land when the hive wrote nothing, and refuses what is no celebration', async () => {
    hive.frozen = true
    expect(await saveCelebration(['family', 'ada'], doc, [], hive)).toEqual({ ok: false, why: 'unlanded' })
    expect(await saveCelebration(['family', 'ada'], { ...doc, id: 'short' }, [], hive)).toEqual({ ok: false, why: 'refused' })
    expect(await saveCelebration([], doc, [], hive)).toEqual({ ok: false, why: 'refused' })
  })

  it('tells a tile that holds none from one that could not be read', async () => {
    expect(await readCelebrationTile(['family', 'ada'], hive)).toMatchObject({ state: 'none', name: 'Ada Marsh' })
    hive.cold.add('family/ada')
    expect(await readCelebrationTile(['family', 'ada'], hive)).toMatchObject({ state: 'unread' })
    expect(await readCelebrationTile(['family', 'ada'], null)).toMatchObject({ state: 'unread' })
  })
})

describe('pages kept as tiles', () => {
  it('keeps a page under its celebration by its own bytes, and finds it again by its name', async () => {
    const made = await makeCelebrationPage(page('She taught me to graft apple trees.'))
    if (!made.ok) throw new Error('refused')
    const kept = await keepPageTile(['family', 'ada'], made, { quiet: true }, hive)
    expect(kept).toMatchObject({ ok: true, again: false, segments: ['family', 'ada', pageTileName(made.page, made.sig)] })
    expect(pageTileName(made.page, made.sig)).toBe(`memory-2027-01-15-${made.sig.slice(0, 6)}`)
    expect(await readCelebrationTile(kept.ok ? kept.segments : [], hive)).toMatchObject({ state: 'page', sig: made.sig, page: made.page })
    expect(await keepPageTile(['family', 'ada'], made, { quiet: true }, hive)).toMatchObject({ ok: true, again: true })
  })

  it('lists the pages of this celebration under its tile, newest first, and no other celebration\'s', async () => {
    const [old, recent, other] = await Promise.all([
      makeCelebrationPage(page('First', 1_700_000_000)),
      makeCelebrationPage(page('Second', 1_800_000_000)),
      makeCelebrationPage({ ...page('Another person'), of: 'c'.repeat(32) }),
    ])
    for (const made of [old, recent, other]) if (made.ok) await keepPageTile(['family', 'ada'], made, { quiet: true }, hive)
    const listed = await celebrationPageTiles(['family', 'ada'], ID, hive)
    expect(listed.unread).toBe(false)
    expect(listed.pages.map(tile => tile.page.values['memory'])).toEqual(['Second', 'First'])
    expect(listed.pages.every(tile => !tile.lit)).toBe(true)
  })

  it('says the list may be short when a tile under it could not be read', async () => {
    const made = await makeCelebrationPage(page('First'))
    if (!made.ok) throw new Error('refused')
    const kept = await keepPageTile(['family', 'ada'], made, { quiet: true }, hive)
    hive.cold.add(kept.ok ? kept.segments.join('/') : '')
    expect(await celebrationPageTiles(['family', 'ada'], ID, hive)).toEqual({ pages: [], unread: true })
  })

  it('does not write over a tile that holds something else, and says when it did not land', async () => {
    const made = await makeCelebrationPage(page('First'))
    if (!made.ok) throw new Error('refused')
    const name = pageTileName(made.page, made.sig)
    await saveCelebration(['family', 'ada', name], doc, [], hive)
    expect(await keepPageTile(['family', 'ada'], made, { quiet: true }, hive)).toEqual({ ok: false, why: 'taken' })
    hive.layers.delete(`family/ada/${name}`)
    hive.frozen = true
    expect(await keepPageTile(['family', 'ada'], made, { quiet: true }, hive)).toEqual({ ok: false, why: 'unlanded' })
  })
})
