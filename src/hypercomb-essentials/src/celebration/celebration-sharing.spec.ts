import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { OfferedMemberUnion } from '../pools/offered-pool.js'
import { backUpPages, hostsBehind, pagesToBackUp } from './celebration-backup.js'
import { makeCelebration, makeCelebrationPage, type CelebrationDocument, type CelebrationPage, type CelebrationTemplate } from './celebration-document.js'
import { fakeHive, type FakeHive } from './celebration-fake-hive.js'
import { LIFE_CELEBRATION_MEANING, LIFE_CONDOLENCE_MEANING, LIFE_MEMORY_MEANING, builtInLooks, builtInTemplates, celebrationKind } from './celebration-kinds.js'
import { celebrationContribution, celebrationKeepers, celebrationPageContribution, celebrationsToFollow, readSharedCelebrations, readSharedPages, type SharedPage } from './celebration-pool.js'
import { celebrationPageTiles, keepPageTile, saveCelebration, signatureOf } from './celebration-store.js'
import { waitingPageOf } from './celebration-waiting.js'

const offered = vi.hoisted(() => ({ byMeaning: new Map<string, unknown[]>() }))
vi.mock('../pools/offered-pool.js', async original => ({
  ...await original<typeof import('../pools/offered-pool.js')>(),
  readOfferedPools: async (_hosts: readonly string[], meaning: string) => offered.byMeaning.get(meaning) ?? [],
}))

const ID = 'a'.repeat(32)
const utf8 = new TextEncoder()
const memory = (words: string, extra: Partial<CelebrationPage> = {}): CelebrationPage =>
  ({ of: ID, meaning: LIFE_MEMORY_MEANING, values: { memory: words, signature: 'Tom' }, when: 1_800_000_000, salt: 'b'.repeat(16), ...extra })
const made = async (page: CelebrationPage): Promise<{ sig: string; bytes: Uint8Array; page: CelebrationPage }> => {
  const one = await makeCelebrationPage(page)
  if (!one.ok) throw new Error(one.refusal.code)
  return one
}
const member = (one: { sig: string; bytes: Uint8Array }, hosts: string[]): OfferedMemberUnion =>
  ({ host: hosts[0]!, pubkey: 'c'.repeat(64), sig: one.sig, bytes: one.bytes, hosts, offers: [] })

let templates: CelebrationTemplate[]
let hive: FakeHive
beforeEach(async () => {
  offered.byMeaning.clear()
  templates = (await builtInTemplates()).map(one => one.template)
  hive = fakeHive()
  hive.layers.set('ada', { name: 'Ada Marsh' })
})

describe('what ships', () => {
  it('is the meeting\'s memory book: the same names, the same fields', async () => {
    const built = (await celebrationKind()).templates
    expect(built.map(one => [one.template.meaning, one.template.order])).toEqual([
      [LIFE_MEMORY_MEANING, ['memory', 'signature']],
      [LIFE_CONDOLENCE_MEANING, ['message', 'signature']],
    ])
    expect((await builtInLooks()).map(one => one.look.name)).toEqual(['Day', 'Evening'])
  })
})

describe('reading the pages the family\'s hosts offer', () => {
  it('keeps a member only when it reads as a page of this celebration and fits its template', async () => {
    const mine = await made(memory('Ours')), theirs = await made(memory('Another person', { of: 'd'.repeat(32) }))
    const loose = await made(memory('x', { values: { memory: 'no signature' } }))
    offered.byMeaning.set(LIFE_MEMORY_MEANING, [
      member(mine, ['marsh.example', 'lee.example']), member(theirs, ['marsh.example']), member(loose, ['marsh.example']),
      member({ sig: 'e'.repeat(64), bytes: utf8.encode('{"recipe":1}') }, ['marsh.example']),
      member({ sig: 'f'.repeat(64), bytes: mine.bytes }, ['marsh.example']),
    ])
    const read = await readSharedPages({ id: ID }, templates, ['marsh.example', 'lee.example'])
    expect(read.map(page => [page.sig, page.hosts])).toEqual([[mine.sig, ['marsh.example', 'lee.example']]])
  })

  it('reads every kind the celebration takes, newest first', async () => {
    const first = await made(memory('First', { when: 100 }))
    const message = await made({ of: ID, meaning: LIFE_CONDOLENCE_MEANING, values: { message: 'With love', signature: 'The Lees' }, when: 200, salt: 'b'.repeat(16) })
    offered.byMeaning.set(LIFE_MEMORY_MEANING, [member(first, ['marsh.example'])])
    offered.byMeaning.set(LIFE_CONDOLENCE_MEANING, [member(message, ['marsh.example'])])
    expect((await readSharedPages({ id: ID }, templates, ['marsh.example'])).map(page => page.sig)).toEqual([message.sig, first.sig])
  })
})

describe('sharing a celebration, and following one', () => {
  const doc = (title: string, id = ID): CelebrationDocument => ({ id, title, words: 'A gardener.', templates: ['1'.repeat(64)], look: '2'.repeat(64), picture: '3'.repeat(64) })
  const offer = async (celebration: CelebrationDocument, hosts: string[]): Promise<OfferedMemberUnion> => {
    const one = await makeCelebration(celebration)
    if (!one.ok) throw new Error(one.refusal.code)
    return member(one, hosts)
  }

  it('a lit celebration tile leaves the celebration in its pool, with what it names beside it', async () => {
    const saved = await saveCelebration(['ada'], doc('Ada Marsh'), [], hive)
    const contribution = celebrationContribution(() => hive)
    expect(contribution.meaning).toBe(LIFE_CELEBRATION_MEANING)
    const members = await contribution.membersOf([['ada']])
    expect(members).toEqual([saved.ok && saved.sig])
    expect(await contribution.closureOf?.(members)).toEqual(['1'.repeat(64), '2'.repeat(64), '3'.repeat(64)])
    hive.cold.add('ada')
    await expect(contribution.membersOf([['ada']])).rejects.toThrow()
  })

  it('the family is whoever, among the hosts read, offers a celebration of this id, whatever each has changed on their copy', async () => {
    offered.byMeaning.set(LIFE_CELEBRATION_MEANING, [
      await offer(doc('Ada Marsh'), ['marsh.example']),
      await offer(doc('Ada Marsh, 1931 to 2026'), ['lee.example']),
      await offer(doc('Somebody else', 'd'.repeat(32)), ['other.example']),
      member({ sig: 'e'.repeat(64), bytes: utf8.encode('{"recipe":1}') }, ['other.example']),
    ])
    const shared = await readSharedCelebrations(['marsh.example', 'lee.example', 'other.example'])
    expect(shared.map(one => one.celebration.title)).toEqual(['Ada Marsh', 'Ada Marsh, 1931 to 2026', 'Somebody else'])
    expect(celebrationKeepers(ID, shared)).toEqual(['marsh.example', 'lee.example'])
    expect(celebrationKeepers('f'.repeat(32), shared)).toEqual([])
  })

  it('offers each celebration once to keep a copy of, naming everyone who keeps it, and none this hive already has', async () => {
    offered.byMeaning.set(LIFE_CELEBRATION_MEANING, [
      await offer(doc('Ada Marsh'), ['marsh.example', 'tom.example']),
      await offer(doc('Ada Marsh, edited'), ['lee.example']),
      await offer(doc('Somebody else', 'd'.repeat(32)), ['other.example']),
    ])
    const shared = await readSharedCelebrations(['marsh.example'])
    const toFollow = celebrationsToFollow(shared)
    expect(toFollow.map(one => [one.celebration.title, one.hosts])).toEqual([
      ['Ada Marsh', ['marsh.example', 'tom.example', 'lee.example']],
      ['Somebody else', ['other.example']],
    ])
    expect(celebrationsToFollow(shared, new Set([ID])).map(one => one.celebration.title)).toEqual(['Somebody else'])
  })
})

describe('what lit tiles leave in a page pool', () => {
  it('is each page of that kind a lit tile holds, with the pictures they name beside them', async () => {
    const picture = 'e'.repeat(64)
    const one = await made(memory('With a picture', { pictures: [picture] }))
    const kept = await keepPageTile(['ada'], one, { quiet: true }, hive)
    if (!kept.ok) throw new Error(kept.why)
    const contribution = celebrationPageContribution(LIFE_MEMORY_MEANING, () => hive)
    const members = await contribution.membersOf([kept.segments, ['ada']])
    expect(members).toEqual([one.sig])
    expect(await contribution.closureOf?.(members)).toEqual([picture])
    expect(await celebrationPageContribution(LIFE_CONDOLENCE_MEANING, () => hive).membersOf([kept.segments])).toEqual([])
  })

  it('throws rather than offer a shorter pool when a lit tile could not be read', async () => {
    hive.cold.add('ada/unread')
    await expect(celebrationPageContribution(LIFE_MEMORY_MEANING, () => hive).membersOf([['ada', 'unread']])).rejects.toThrow()
  })
})

describe('backing up what another family host approved', () => {
  const shared = (one: { sig: string; bytes: Uint8Array; page: CelebrationPage }, hosts: string[]): SharedPage => ({ ...one, hosts })

  it('counts what this keeper holds no tile of, and which hosts are behind', async () => {
    const a = shared(await made(memory('A')), ['marsh.example']), b = shared(await made(memory('B')), ['marsh.example', 'lee.example'])
    expect(pagesToBackUp([a, b], [{ sig: b.sig }]).map(page => page.sig)).toEqual([a.sig])
    expect(hostsBehind([a, b], ['marsh.example', 'lee.example'])).toEqual([{ host: 'lee.example', lacks: 1 }])
  })

  it('keeps each page whole, with its pictures by their own hash, then shares them all at once', async () => {
    const pictureBytes = utf8.encode('a picture'), picture = await signatureOf(pictureBytes)
    const plain = shared(await made(memory('Plain')), ['lee.example'])
    const pictured = shared(await made(memory('Pictured', { pictures: [picture] })), ['gone.example', 'lee.example'])
    const share = vi.fn(async (_routes: readonly (readonly string[])[]) => ({ ok: true as const, host: 'marsh.example' }))
    const atom = vi.fn(async (host: string, sig: string) => host === 'lee.example' && sig === picture ? pictureBytes : null)
    const done = await backUpPages(['ada'], [plain, pictured], templates, { hive, io: { atom }, share })
    expect(done).toMatchObject({ kept: 2, failed: 0, published: { ok: true } })
    expect(hive.bytes.has(picture)).toBe(true)
    expect(share).toHaveBeenCalledTimes(1)
    expect(share.mock.calls[0]![0]).toHaveLength(2)
    expect((await celebrationPageTiles(['ada'], ID, hive)).pages.map(tile => tile.sig).sort()).toEqual([plain.sig, pictured.sig].sort())
  })

  it('does not carry a page whose picture no host serves, or serves as other bytes', async () => {
    const picture = await signatureOf(utf8.encode('a picture'))
    const pictured = shared(await made(memory('Pictured', { pictures: [picture] })), ['lee.example'])
    const share = vi.fn(async () => ({ ok: true as const, host: 'marsh.example' }))
    const done = await backUpPages(['ada'], [pictured], templates, { hive, io: { atom: async () => utf8.encode('something else') }, share })
    expect(done).toEqual({ kept: 0, failed: 1, published: null })
    expect(share).not.toHaveBeenCalled()
    expect((await celebrationPageTiles(['ada'], ID, hive)).pages).toEqual([])
  })

  it('leaves a page this keeper already holds as it is: their own curating is not undone', async () => {
    const plain = shared(await made(memory('Plain')), ['lee.example'])
    await keepPageTile(['ada'], plain, { quiet: true }, hive)
    const share = vi.fn(async () => ({ ok: true as const, host: 'marsh.example' }))
    expect(await backUpPages(['ada'], [plain], templates, { hive, share })).toEqual({ kept: 0, failed: 0, published: null })
    expect(share).not.toHaveBeenCalled()
  })
})

describe('a page a visitor sent', () => {
  it('is taken only as words, for this celebration, fitting one of its templates', async () => {
    const text = (page: { bytes: Uint8Array }): string => new TextDecoder().decode(page.bytes)
    const good = await made(memory('From a visitor'))
    expect(await waitingPageOf(text(good), { id: ID }, templates)).toMatchObject({ sig: good.sig })
    expect(await waitingPageOf(text(await made(memory('x', { pictures: ['e'.repeat(64)] }))), { id: ID }, templates)).toBeNull()
    expect(await waitingPageOf(text(good), { id: 'd'.repeat(32) }, templates)).toBeNull()
    expect(await waitingPageOf(text(await made(memory('x', { values: { other: 'field' } }))), { id: ID }, templates)).toBeNull()
    expect(await waitingPageOf('<script>', { id: ID }, templates)).toBeNull()
  })
})
