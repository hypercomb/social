// @vitest-environment node
//
// revolucionstyle.com/journal/circle/journal-circle.spec.ts
//
// A ROOM CIRCLE (W2-21), against a fake room host that keeps atoms by
// signature and members by address, as pools/room-entries.spec.ts does. No
// network and no IoC: every external is handed in. Each case meets in its own
// room, because a member once read is remembered for the page.
//
// The same claims on the two real fixture hosts are in
// journal-circle.hosts.integration.spec.ts beside this file.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure'
import { SignatureService, lineageKey } from '@hypercomb/core'
import { roomEntriesAddress, shareRoomEntry, type RoomEntriesDeps, type RoomHostAnswer } from '../../../pools/room-entries.js'
import { makeCigarRecord, parseCigarRecord } from '../../cigar/cigar-record.js'
import { journalWords, makeJournalDocument } from '../entry/journal-document.js'
import { makeJournalRow } from '../entry/journal-row.js'
import { cigarLine } from '../wall/wall-read.js'
import { fragmentProblems, paths, shippedLocales, type Words } from '../words/assemble-words.mjs'
import {
  JOURNAL_CIRCLE_REFUSALS,
  journalCirclePage,
  journalCircleReach,
  journalCircleStanding,
  readJournalCircle,
  shareEntryWithCircle,
  takeEntryFromCircle,
  type JournalCircleDeps,
  type JournalCircleShared,
  type JournalCircleSigner,
} from './journal-circle.js'

const here = dirname(fileURLToPath(import.meta.url))
const FRAGMENT = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as Words
const EN = FRAGMENT['en'] as Record<string, string>
const fill = (text: string, params: Record<string, string>): string => text.replace(/\{(\w+)\}/g, (hole, name: string) => params[name] ?? hole)

const enc = new TextEncoder()
const dec = new TextDecoder()
const sha = (bytes: Uint8Array): Promise<string> => SignatureService.sign(bytes.slice().buffer as ArrayBuffer)
const shaText = (text: string): Promise<string> => sha(enc.encode(text))

const HOST = 'lounge.example'
const SECRET = 'smoke-ring-7'
const JOURNAL = ['cigar-journal']
const ENTRY = [...JOURNAL, 'padron-1964-anniversary-torpedo-2026-12-11-a1b2c3']
const TITLE = 'Padrón on the terrace'
const PADRON = { brand: 'Padrón', line: '1964 Anniversary', vitola: 'Torpedo' }
const WHEN = 1_796_000_000

let rooms = 0
const freshRoom = (): string => `thursday-lounge-${++rooms}`

// ── the room's host ─────────────────────────────────────────────────────────

/** Atoms by signature, members by address, and every write in the order it arrived. */
const hostWorld = () => {
  const atoms = new Map<string, Uint8Array>()
  const members = new Map<string, Map<string, Uint8Array>>()
  const log: string[] = []
  let refusing: Exclude<RoomHostAnswer, { ok: true }> | null = null
  return {
    atoms,
    members,
    log,
    refuse: (answer: Exclude<RoomHostAnswer, { ok: true }> | null): void => { refusing = answer },
    putAtom: async (_host: string, sig: string, bytes: Uint8Array): Promise<RoomHostAnswer> => {
      if (refusing) return refusing
      atoms.set(sig, bytes)
      log.push(`atom ${sig}`)
      return { ok: true }
    },
    putMember: async (_host: string, address: string, name: string, bytes: Uint8Array): Promise<RoomHostAnswer> => {
      if (refusing) return refusing
      const held = members.get(address) ?? new Map<string, Uint8Array>()
      held.set(name, bytes)
      members.set(address, held)
      log.push(`member ${name}`)
      return { ok: true }
    },
    listing: async (_host: string, address: string): Promise<string | null> => {
      const held = members.get(address)
      return held ? [...held.keys()].join('\n') : null
    },
    member: async (_host: string, address: string, name: string): Promise<Uint8Array | null> => members.get(address)?.get(name) ?? null,
    atom: async (_host: string, sig: string): Promise<Uint8Array | null> => atoms.get(sig) ?? null,
  }
}
type World = ReturnType<typeof hostWorld>

// ── a participant: a hive on this device, a key, a name in the room ────────

class Hive {
  readonly layers = new Map<string, Record<string, unknown>>()
  readonly bytes = new Map<string, Uint8Array>()
  readonly cold = new Set<string>()
  readonly puts: string[] = []
  readonly titles = new Map<string, string>()

  async hold(bytes: Uint8Array): Promise<string> {
    const sig = await sha(bytes)
    this.bytes.set(sig, bytes)
    return sig
  }

  readonly history = {
    sign: async (lineage: { explorerSegments: () => readonly string[] }): Promise<string> => `at:${lineage.explorerSegments().join('/')}`,
    currentLayerAt: async (location: string, stats?: { cold?: boolean }): Promise<Record<string, unknown> | null> => {
      const at = location.slice(3)
      if (this.cold.has(at)) { if (stats) stats.cold = true; return null }
      return this.layers.get(at) ?? null
    },
  }

  readonly store = {
    getResourceResolvedLocal: async (sig: string): Promise<Blob | null> => {
      const held = this.bytes.get(sig)
      return held ? new Blob([held.slice()]) : null
    },
    putResource: async (blob: Blob): Promise<string> => {
      const sig = await this.hold(new Uint8Array(await blob.arrayBuffer()))
      this.puts.push(sig)
      return sig
    },
  }
}

interface Person {
  readonly label: string
  readonly pubkey: string
  readonly key: Uint8Array
  readonly hive: Hive
  deps(world: World, room: string, options?: { secret?: string; host?: string; joined?: boolean; readonly?: boolean }): JournalCircleDeps
}

const CLOCK_MS = 1_800_000_000_000

const person = (label: string): Person => {
  const key = generateSecretKey()
  const pubkey = getPublicKey(key)
  const hive = new Hive()
  return {
    label,
    pubkey,
    key,
    hive,
    deps: (world, room, options = {}) => ({
      offer: { history: hive.history, store: hive.store, title: async route => hive.titles.get(route.join('/')) ?? '' },
      room: {
        joined: () => options.joined ?? true,
        room: () => room,
        secret: () => options.secret ?? SECRET,
        host: () => options.host ?? HOST,
        signer: () => ({
          signEvent: async evt => finalizeEvent(evt, key) as unknown as Record<string, unknown>,
          knownPublicKeyHex: async () => pubkey,
        }),
        putAtom: world.putAtom,
        putMember: world.putMember,
        listing: world.listing,
        member: world.member,
        atom: world.atom,
        myName: () => label,
        now: () => CLOCK_MS,
      },
      readonly: () => options.readonly ?? false,
    }),
  }
}

/** A smoke written on this device: its cigar, its words, a picture, the document, and the tile naming it. */
async function written(who: Person, route: readonly string[] = ENTRY, title = TITLE) {
  const record = await makeCigarRecord(PADRON)
  const words = await journalWords('Cedar first, then cocoa.')
  if (!record.ok || !words.ok) throw new Error('pieces')
  await who.hive.hold(record.bytes)
  await who.hive.hold(words.bytes)
  const picture = await who.hive.hold(enc.encode(`a picture of ${route.join('/')}`))
  const doc = await makeJournalDocument({ when: WHEN, cigar: record.sig, words: words.sig, photos: [picture], salt: 'c'.repeat(32) })
  if (!doc.ok) throw new Error('doc')
  await who.hive.hold(doc.bytes)
  who.hive.layers.set(JOURNAL.join('/'), { name: JOURNAL[0], children: [route.at(-1)] })
  who.hive.layers.set(route.join('/'), { name: route.at(-1), journal: [doc.sig] })
  who.hive.titles.set(route.join('/'), title)
  const row = await makeJournalRow({ name: title, journal: doc.sig, cover: picture })
  if (!row.ok) throw new Error('row')
  return { record, words, picture, doc, row }
}

// ── sharing ─────────────────────────────────────────────────────────────────

describe('sharing an entry with the room', () => {
  it('sends what the row names, then the row, then one member; nothing is written on this device', async () => {
    const world = hostWorld()
    const room = freshRoom()
    const ana = person('Ana')
    const { record, words, picture, doc, row } = await written(ana)

    const shared = await shareEntryWithCircle(ENTRY, ana.deps(world, room))
    expect(shared).toEqual({ ok: true, host: HOST, room, row: row.sig, said: fill(EN['journal.circle.shared']!, { room }) })

    // The closure first (the entry, then what it names), then the row, then the member that points at it.
    expect(world.log.slice(0, 5)).toEqual([doc.sig, record.sig, words.sig, picture, row.sig].map(sig => `atom ${sig}`))
    expect(world.log).toHaveLength(6)
    expect(world.log[5]).toMatch(/^member [0-9a-f]{64}$/)
    expect(world.atoms.get(row.sig)).toEqual(row.bytes)
    // Under the room's journal:entry address, and nowhere else.
    expect([...world.members.keys()]).toEqual([await roomEntriesAddress('journal:entry', room, SECRET, HOST)])
    // The row went up from memory: this device kept nothing new.
    expect(ana.hive.puts).toEqual([])
  })

  it('the page is the tile and its maker\'s key signed together: the route is not in it, and no two makers share one', async () => {
    const world = hostWorld()
    const room = freshRoom()
    const ana = person('Ana')
    const ben = person('Ben')
    await written(ana)
    const page = await journalCirclePage(ENTRY, ana.deps(world, room))
    expect(page).toBe(await shaText(`${lineageKey(ENTRY)}\u0000${ana.pubkey}`))
    expect(page).not.toBe(await shaText(lineageKey(ENTRY)))
    expect(await journalCirclePage(ENTRY, ben.deps(world, room))).not.toBe(page)
    expect(await journalCirclePage([], ana.deps(world, room))).toBe('')

    await shareEntryWithCircle(ENTRY, ana.deps(world, room))
    const [memberBytes] = [...world.members.values()][0]!.values()
    const said = dec.decode(memberBytes)
    const member = JSON.parse(said) as { tags: string[][] }
    expect(member.tags.find(tag => tag[0] === 'page')?.[1]).toBe(page)
    // What the host holds says the address, the row, the page and the name the maker gave: never the room, its
    // secret, the tile's route or the entry's title.
    for (const hidden of [room, SECRET, ...ENTRY, TITLE]) expect(said).not.toContain(hidden)
  })
})

// ── reading ─────────────────────────────────────────────────────────────────

describe('reading the circle', () => {
  it('a holder of the room\'s secret reads the entry as a wall card, joined by its cigar; its maker sees it as theirs', async () => {
    const world = hostWorld()
    const room = freshRoom()
    const ana = person('Ana')
    const ben = person('Ben')
    const { record, doc, row, picture } = await written(ana)
    await shareEntryWithCircle(ENTRY, ana.deps(world, room))

    const read = await readJournalCircle(ben.deps(world, room))
    expect(read).toMatchObject({ joined: true, room, host: HOST, strangers: 0 })
    expect(read.cards).toHaveLength(1)
    const card = read.cards[0]!
    const parsed = await parseCigarRecord(record.bytes, record.sig)
    if (!parsed.ok) throw new Error('record')
    expect(card).toEqual({
      sig: row.sig,
      name: TITLE,
      journal: doc.sig,
      cover: picture,
      cigar: record.sig,
      cigarSaid: cigarLine(parsed.record),
      cigarFolded: true,
      when: WHEN,
      writer: { key: ana.pubkey, host: HOST, typed: 'Ana' },
      nodes: [{ kind: 'participant', id: ana.pubkey, name: 'Ana' }],
      hosts: [HOST],
      circle: { host: HOST, room, page: await journalCirclePage(ENTRY, ana.deps(world, room)), at: Math.floor(CLOCK_MS / 1000) },
    })

    const own = await readJournalCircle(ana.deps(world, room))
    expect(own.cards.map(one => [one.sig, one.circle.you, one.nodes[0]?.you])).toEqual([[row.sig, true, true]])
  })

  it('no one without the secret reads it: a wrong secret, another room, another host, no secret, not joined', async () => {
    const world = hostWorld()
    const room = freshRoom()
    const ana = person('Ana')
    const cleo = person('Cleo')
    await written(ana)
    expect((await shareEntryWithCircle(ENTRY, ana.deps(world, room))).ok).toBe(true)
    expect((await readJournalCircle(cleo.deps(world, room))).cards, 'the secret holds').toHaveLength(1)

    const nobody = [
      cleo.deps(world, room, { secret: 'smoke-ring-8' }),
      cleo.deps(world, freshRoom()),
      cleo.deps(world, room, { host: 'other-lounge.example' }),
      cleo.deps(world, room, { secret: '' }),
      cleo.deps(world, room, { joined: false }),
    ]
    for (const deps of nobody) expect((await readJournalCircle(deps)).cards).toEqual([])
  })

  it('a head kept under journal:entry that is not a journal row is left out, and counted', async () => {
    const world = hostWorld()
    const room = freshRoom()
    const ana = person('Ana')
    const dov = person('Dov')
    await written(ana)
    await shareEntryWithCircle(ENTRY, ana.deps(world, room))
    // Dov leaves bytes that are not a row under the same meaning, through the room's own share.
    const odd = enc.encode(JSON.stringify({ 'recipe:entry': 1, name: 'Not a smoke', recipe: 'a'.repeat(64) }))
    const oddSig = await dov.hive.hold(odd)
    const shared = await shareRoomEntry('journal:entry', { head: oddSig, page: 'b'.repeat(64) }, {
      ...(dov.deps(world, room).room as RoomEntriesDeps),
      bytesOf: async sig => dov.hive.bytes.get(sig) ?? null,
    })
    expect(shared.ok).toBe(true)
    const read = await readJournalCircle(ana.deps(world, room))
    expect(read.strangers).toBe(1)
    expect(read.cards.map(card => card.writer.key)).toEqual([ana.pubkey])
  })

  it('the same row shared by two people is one card that names them both', async () => {
    const world = hostWorld()
    const room = freshRoom()
    const ana = person('Ana')
    const ben = person('Ben')
    const { doc, row } = await written(ana)
    await shareEntryWithCircle(ENTRY, ana.deps(world, room))
    // Ben kept Ana's entry and her row as they came, and shares the same row from his own tile.
    for (const bytes of ana.hive.bytes.values()) await ben.hive.hold(bytes)
    await ben.hive.hold(row.bytes)
    const benRoute = [...JOURNAL, 'kept-from-ana']
    ben.hive.layers.set(benRoute.join('/'), { name: benRoute.at(-1), journal: [doc.sig], 'journal-entry': [row.sig] })
    expect((await shareEntryWithCircle(benRoute, ben.deps(world, room))).ok).toBe(true)

    const read = await readJournalCircle(person('Cleo').deps(world, room))
    expect(read.cards).toHaveLength(1)
    expect(read.cards[0]!.sig).toBe(row.sig)
    expect(new Set(read.cards[0]!.nodes.map(node => node.id))).toEqual(new Set([ana.pubkey, ben.pubkey]))
  })
})

// ── again, and back ─────────────────────────────────────────────────────────

describe('sharing again, and taking back', () => {
  it('sharing the tile again replaces its member; taking it back hides it; the host deletes nothing', async () => {
    const world = hostWorld()
    const room = freshRoom()
    const ana = person('Ana')
    const ben = person('Ben')
    await written(ana)
    await shareEntryWithCircle(ENTRY, ana.deps(world, room))
    // A new title is a new row for the same tile: it replaces the first.
    ana.hive.titles.set(ENTRY.join('/'), 'Padrón, second light')
    const again = await shareEntryWithCircle(ENTRY, ana.deps(world, room))
    expect(again.ok).toBe(true)
    const read = await readJournalCircle(ben.deps(world, room))
    expect(read.cards.map(card => card.name)).toEqual(['Padrón, second light'])

    const taken = await takeEntryFromCircle(ENTRY, ana.deps(world, room))
    expect(taken).toMatchObject({ ok: true, host: HOST, room, said: fill(EN['journal.circle.taken']!, { room }) })
    expect((await readJournalCircle(ben.deps(world, room))).cards).toEqual([])
    // Three members kept: two shares and the take-back. Nothing was removed.
    expect([...world.members.values()][0]!.size).toBe(3)
  })

  it('takes back a tile whose entry is no longer readable here: the page alone says which entry is gone', async () => {
    const world = hostWorld()
    const room = freshRoom()
    const ana = person('Ana')
    await written(ana)
    await shareEntryWithCircle(ENTRY, ana.deps(world, room))
    ana.hive.layers.delete(ENTRY.join('/'))
    expect((await takeEntryFromCircle(ENTRY, ana.deps(world, room))).ok).toBe(true)
    expect((await readJournalCircle(person('Ben').deps(world, room))).cards).toEqual([])
  })
})

// ── the key a press is made with ────────────────────────────────────────────

/**
 * The participant's key as the live signer (sharing/nostr-signer.ts) meets it: `knownPublicKeyHex` answers only once
 * the key is held. On a device with no key yet, signing (or asking for the key) makes it; with an extension, asking
 * it is what holds it, and a reload forgets. `forget` is that reload, `remember` a key already held.
 */
const keyOnDevice = (who: Person) => {
  let held = false
  const signer: JournalCircleSigner = {
    getPublicKeyHex: async () => { held = true; return who.pubkey },
    knownPublicKeyHex: async () => (held ? who.pubkey : null),
    signEvent: async evt => { held = true; return finalizeEvent(evt, who.key) as unknown as Record<string, unknown> },
  }
  return { signer, forget: (): void => { held = false }, remember: (): void => { held = true } }
}

/** A participant's deps with another signer in the room. */
const signedBy = (deps: JournalCircleDeps, signer: JournalCircleSigner | null): JournalCircleDeps =>
  ({ ...deps, room: { ...deps.room, signer: () => signer } })

/** The page every member the host holds says it is OF, in the order written. */
const pagesHeld = (world: World): string[] =>
  [...world.members.values()].flatMap(held => [...held.values()])
    .map(bytes => (JSON.parse(dec.decode(bytes)) as { tags: string[][] }).tags.find(tag => tag[0] === 'page')?.[1] ?? '')

describe('the key a press makes its page with', () => {
  it('a device with no key yet: the share makes one, and a re-share and a take-back after reloads name the same page', async () => {
    const world = hostWorld()
    const room = freshRoom()
    const ana = person('Ana')
    const ben = person('Ben')
    await written(ana)
    const device = keyOnDevice(ana)
    const deps = signedBy(ana.deps(world, room), device.signer)
    const page = await shaText(`${lineageKey(ENTRY)}\u0000${ana.pubkey}`)

    // No key is held, so no page can be said: never the route alone.
    expect(await device.signer.knownPublicKeyHex?.()).toBeNull()
    expect(await journalCirclePage(ENTRY, deps)).toBe('')
    expect((await shareEntryWithCircle(ENTRY, deps)).ok).toBe(true)
    expect(pagesHeld(world)).toEqual([page])
    expect(await journalCirclePage(ENTRY, deps)).toBe(page)

    // A reload, then the tile edited and shared again: one page, so one card.
    device.forget()
    ana.hive.titles.set(ENTRY.join('/'), 'Padrón, second light')
    expect((await shareEntryWithCircle(ENTRY, deps)).ok).toBe(true)
    expect((await readJournalCircle(ben.deps(world, room))).cards.map(card => card.name)).toEqual(['Padrón, second light'])

    // Another reload, then the take-back: it hides what was shared.
    device.forget()
    expect(await takeEntryFromCircle(ENTRY, deps)).toMatchObject({ ok: true, said: fill(EN['journal.circle.taken']!, { room }) })
    expect((await readJournalCircle(ben.deps(world, room))).cards).toEqual([])
    expect(pagesHeld(world)).toEqual([page, page, page])
  })

  it('held at the share and not at the take-back, and the reverse: the holder reads nothing afterwards either way', async () => {
    for (const heldAtShare of [true, false]) {
      const world = hostWorld()
      const room = freshRoom()
      const ana = person('Ana')
      await written(ana)
      const device = keyOnDevice(ana)
      const deps = signedBy(ana.deps(world, room), device.signer)

      if (heldAtShare) device.remember(); else device.forget()
      expect(await device.signer.knownPublicKeyHex?.(), 'at the share').toBe(heldAtShare ? ana.pubkey : null)
      expect((await shareEntryWithCircle(ENTRY, deps)).ok).toBe(true)
      expect((await readJournalCircle(person('Ben').deps(world, room))).cards).toHaveLength(1)

      if (heldAtShare) device.forget(); else device.remember()
      expect(await device.signer.knownPublicKeyHex?.(), 'at the take-back').toBe(heldAtShare ? null : ana.pubkey)
      expect((await takeEntryFromCircle(ENTRY, deps)).ok).toBe(true)
      expect((await readJournalCircle(person('Ben').deps(world, room))).cards, `held at the share: ${heldAtShare}`).toEqual([])
      expect(new Set(pagesHeld(world)).size).toBe(1)
    }
  })

  it('no key answers: the press is refused in the journal\'s words, and nothing reaches the host', async () => {
    const world = hostWorld()
    const room = freshRoom()
    const ana = person('Ana')
    await written(ana)
    const keyRefused = { ok: false, refusal: 'key', reason: EN['journal.circle.refusal.key'] }
    const sign = async (evt: Parameters<JournalCircleSigner['signEvent']>[0]) => finalizeEvent(evt, ana.key) as unknown as Record<string, unknown>
    const silent: (JournalCircleSigner | null)[] = [
      // The extension said no.
      { getPublicKeyHex: async () => null, knownPublicKeyHex: async () => null, signEvent: sign },
      // A signer that can only say a key it holds, and holds none.
      { knownPublicKeyHex: async () => null, signEvent: sign },
      // A signer whose ask fails.
      { getPublicKeyHex: async () => { throw new Error('declined') }, signEvent: sign },
      // No signer at all.
      null,
    ]
    for (const signer of silent) {
      const deps = signedBy(ana.deps(world, room), signer)
      expect(await shareEntryWithCircle(ENTRY, deps)).toEqual(keyRefused)
      expect(await takeEntryFromCircle(ENTRY, deps)).toEqual(keyRefused)
      expect(await journalCirclePage(ENTRY, deps)).toBe('')
    }
    expect(world.log).toEqual([])
  })

  it('a key ask left unanswered is no key: the press is refused, never held', async () => {
    const world = hostWorld()
    const room = freshRoom()
    const ana = person('Ana')
    await written(ana)
    const open: JournalCircleSigner = {
      getPublicKeyHex: () => new Promise<string | null>(() => undefined),
      signEvent: async evt => finalizeEvent(evt, ana.key) as unknown as Record<string, unknown>,
    }
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      let settled: JournalCircleShared | null = null
      const pending = shareEntryWithCircle(ENTRY, signedBy(ana.deps(world, room), open)).then(answer => { settled = answer })
      for (let turn = 0; turn < 200 && !settled; turn++) {
        await new Promise(resolve => setImmediate(resolve))
        await vi.advanceTimersByTimeAsync(1_000)
      }
      await pending
      expect(settled).toEqual({ ok: false, refusal: 'key', reason: EN['journal.circle.refusal.key'] })
    } finally {
      vi.useRealTimers()
    }
    expect(world.log).toEqual([])
  })

  it('a member signed by another key than the page was made with never goes up', async () => {
    const world = hostWorld()
    const room = freshRoom()
    const ana = person('Ana')
    const other = generateSecretKey()
    await written(ana)
    // The extension reports one account and signs with another (an account switched between the two asks).
    const switched: JournalCircleSigner = {
      getPublicKeyHex: async () => ana.pubkey,
      signEvent: async evt => finalizeEvent(evt, other) as unknown as Record<string, unknown>,
    }
    const deps = signedBy(ana.deps(world, room), switched)
    expect(await shareEntryWithCircle(ENTRY, deps)).toMatchObject({ ok: false, refusal: 'refused' })
    expect(await takeEntryFromCircle(ENTRY, deps)).toMatchObject({ ok: false, refusal: 'refused' })
    expect(world.members.size).toBe(0)
  })
})

// ── refusals ────────────────────────────────────────────────────────────────

describe('what the circle refuses, in the journal\'s words', () => {
  it('a visitor hive, a tab in no room, a room with no host, a tile with no entry, a tile not readable yet', async () => {
    const world = hostWorld()
    const room = freshRoom()
    const ana = person('Ana')
    await written(ana)
    const word = (code: string): string => EN[`journal.circle.refusal.${code}`]!

    expect(await shareEntryWithCircle(ENTRY, ana.deps(world, room, { readonly: true }))).toEqual({ ok: false, refusal: 'visitor', reason: word('visitor') })
    expect(await takeEntryFromCircle(ENTRY, ana.deps(world, room, { readonly: true }))).toEqual({ ok: false, refusal: 'visitor', reason: word('visitor') })
    expect(await shareEntryWithCircle(ENTRY, ana.deps(world, room, { joined: false }))).toEqual({ ok: false, refusal: 'room', reason: word('room') })
    expect(await shareEntryWithCircle(ENTRY, ana.deps(world, room, { host: '' }))).toEqual({ ok: false, refusal: 'host', reason: word('host') })
    expect(await shareEntryWithCircle(JOURNAL, ana.deps(world, room))).toEqual({ ok: false, refusal: 'entry', reason: word('entry') })
    expect(await shareEntryWithCircle([], ana.deps(world, room))).toEqual({ ok: false, refusal: 'entry', reason: word('entry') })
    ana.hive.cold.add(ENTRY.join('/'))
    expect(await shareEntryWithCircle(ENTRY, ana.deps(world, room))).toEqual({ ok: false, refusal: 'unread', reason: word('unread') })
    // Nothing reached the host.
    expect(world.log).toEqual([])
  })

  it('a host that keeps only its own people is said with its name; any other answer is the host\'s own words', async () => {
    const world = hostWorld()
    const room = freshRoom()
    const ana = person('Ana')
    await written(ana)
    world.refuse({ ok: false, status: 403, said: 'participants-closed' })
    expect(await shareEntryWithCircle(ENTRY, ana.deps(world, room))).toEqual({
      ok: false, refusal: 'kept', live: true, reason: fill(EN['journal.circle.refusal.kept']!, { host: HOST }),
    })
    world.refuse({ ok: false, status: 507, said: 'full' })
    const refused = await shareEntryWithCircle(ENTRY, ana.deps(world, room))
    expect(refused).toMatchObject({ ok: false, refusal: 'refused' })
    expect(refused.ok ? '' : refused.reason).toContain(HOST)
    expect(world.members.size).toBe(0)
  })
})

// ── standing and words ──────────────────────────────────────────────────────

describe('where the tab stands, and the words', () => {
  it('says the room and its host, never the secret, and who a circle reaches', async () => {
    const world = hostWorld()
    const room = freshRoom()
    const standing = journalCircleStanding(person('Ana').deps(world, room))
    expect(standing).toEqual({ joined: true, room, host: HOST })
    expect(JSON.stringify(standing)).not.toContain(SECRET)
    expect(journalCircleReach(standing)).toBe(fill(EN['journal.circle.reach.room']!, { room }))
    expect(journalCircleReach(journalCircleStanding(person('Ana').deps(world, room, { joined: false })))).toBe(EN['journal.circle.reach.apart'])
  })

  it('every word is a journal key in all fourteen locales, and every refusal but the host\'s own has a sentence', () => {
    const locales = shippedLocales(paths.catalogs)
    expect(locales).toHaveLength(14)
    expect(fragmentProblems(FRAGMENT, locales)).toEqual([])
    for (const code of JOURNAL_CIRCLE_REFUSALS) {
      if (code === 'refused') continue
      expect(EN[`journal.circle.refusal.${code}`], code).toBeTruthy()
    }
    for (const key of ['journal.circle.reach.room', 'journal.circle.reach.apart', 'journal.circle.shared', 'journal.circle.taken', 'journal.circle.refusal.take']) {
      expect(EN[key], key).toBeTruthy()
    }
  })
})
