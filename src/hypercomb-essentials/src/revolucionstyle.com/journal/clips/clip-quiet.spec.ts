// @vitest-environment node
// revolucionstyle.com/journal/clips/clip-quiet.spec.ts
//
// WITH THE BACKUP ON, LOOKING AT A CLIP SENDS NOTHING OF IT (D-55, ruling 1).
// The hive's own Store hands every resource it READS to the participant's
// backup, when they have switched one on (hypercomb-runtime/src/store.ts,
// `getResourceLocal`). A clip is never read that way: the clip store and the
// journal's offer look where the store keeps its files, which tells nobody
// (clip-store.ts `heldQuietly`). This drives the REAL Store over a directory
// kept in memory, with a backup that writes down everything it is handed.
//
// The one thing that still goes is said in clip-backup.spec.ts: the backup's
// own walk of a kept entry finds the clip's record, as it finds the words.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeJournalDocument } from '../entry/journal-document.js'
import { journalEntryContribution, journalRowOfTile, type JournalOfferDeps } from '../offer/journal-offer.js'
import { clipMediaRead, clipStill, forgetClip, heldQuietly, heldQuietlySize, holdClip, readClip, type ClipStore } from './clip-store.js'

// ── a directory in memory, as much of the hive's root as a write and a read need ──
function memoryDirectory(): { root: FileSystemDirectoryHandle; files: Map<string, Uint8Array<ArrayBuffer>> } {
  const files = new Map<string, Uint8Array<ArrayBuffer>>()
  const missing = (): Error => { const error = new Error('not found'); error.name = 'NotFoundError'; return error }
  const fileHandle = (name: string) => ({
    kind: 'file', name,
    getFile: async () => new Blob([files.get(name)!.slice().buffer as ArrayBuffer]),
    createWritable: async () => {
      const parts: Uint8Array<ArrayBuffer>[] = []
      return {
        write: async (data: ArrayBuffer | Uint8Array<ArrayBuffer> | Blob) => {
          parts.push(data instanceof Blob ? new Uint8Array(await data.arrayBuffer()) : data instanceof Uint8Array ? data : new Uint8Array(data))
        },
        close: async () => {
          const all = new Uint8Array(parts.reduce((size, part) => size + part.length, 0))
          let at = 0
          for (const part of parts) { all.set(part, at); at += part.length }
          files.set(name, all)
        },
        abort: async () => undefined,
      }
    },
  })
  const root = {
    kind: 'directory', name: '',
    getFileHandle: async (name: string, options?: { create?: boolean }) => {
      if (!files.has(name)) {
        if (!options?.create) throw missing()
        files.set(name, new Uint8Array(0))
      }
      return fileHandle(name)
    },
    getDirectoryHandle: async () => { throw missing() },
  } as unknown as FileSystemDirectoryHandle
  return { root, files }
}

type RealStore = ClipStore & NonNullable<JournalOfferDeps['store']> & { hypercombRoot: FileSystemDirectoryHandle; getResourceLocal(sig: string): Promise<Blob | null> }

const ROUTE = ['cigar-journal', 'padron-2026-12-24']
const services = new Map<string, unknown>()
/** Everything the backup was handed, by signature. */
let handed: string[]
/** The clock the Store reads: it hands the backup three reads a second, so every look here is a second after the last. */
let clock = 1_800_000_000_000
const aSecondLater = (): void => { clock += 2_000 }
/** What the Store hands over is handed on a later turn of the loop. */
const settled = (): Promise<void> => new Promise(done => setTimeout(done, 20))

let Store: new () => RealStore

beforeAll(async () => {
  ;(globalThis as unknown as { window: unknown }).window ??= globalThis
  ;(globalThis as unknown as { ioc: unknown }).ioc = { get: (key: string) => services.get(key), register: () => undefined, whenReady: () => undefined }
  vi.stubGlobal('register', () => undefined)
  Store = (await import('@hypercomb/runtime/store')).Store as unknown as new () => RealStore
})

beforeEach(() => {
  handed = []
  services.clear()
  // The participant's backup, switched on: what it is handed is what it uploads (sharing/host-sync.service.ts `enqueue`).
  services.set('@HostSyncService', { isEnabled: () => true, enqueue: async (sig: string) => { handed.push(sig) } })
  vi.spyOn(Date, 'now').mockImplementation(() => clock)
})

/** A hive with one kept video (with its still), named by an entry on a tile. */
async function hiveWithAClip() {
  const { root, files } = memoryDirectory()
  const store = new Store()
  store.hypercombRoot = root
  services.set('@hypercomb.social/Store', store)
  const deps = { store, visitor: () => false }
  const media = new Blob([new Uint8Array(200_000).fill(7)], { type: 'video/mp4' })
  const still = new Blob([new Uint8Array(30_000).fill(9)], { type: 'image/jpeg' })
  const kept = await holdClip({ type: 'video/mp4', seconds: 5, still }, media, deps)
  if (!kept.ok) throw new Error(`not kept: ${kept.why}`)
  const words = await store.putResource(new Blob(['Padron 1964\n\nFinal third:\nIt got hot near the end.'], { type: 'text/plain' }), { emit: false })
  const made = await makeJournalDocument({ when: 1_798_070_400, words, clips: { final: [kept.sig] }, salt: 'ab'.repeat(16) })
  if (!made.ok) throw new Error(made.refusal.code)
  const document = await store.putResource(new Blob([new Uint8Array(made.bytes)], { type: 'application/json' }), { emit: false })
  const offer = (over: RealStore = store): JournalOfferDeps => ({
    store: over,
    history: { sign: async () => 'at', currentLayerAt: async () => ({ name: ROUTE[1], journal: [document] }) },
    title: async () => 'Padron',
    listed: async () => { throw new Error('the host was asked') },
  })
  const clip = { record: kept.sig, media: kept.record.media, still: kept.record.still! }
  return { root, files, store, deps, offer, clip, words, document }
}

describe('with the backup on, the real Store', () => {
  it('hands over what the journal reads of an entry, so this backup would have seen a clip go', async () => {
    const hive = await hiveWithAClip()
    await settled()
    // Keeping announced nothing, and nothing was read yet.
    expect(handed).toEqual([])
    aSecondLater()
    expect((await journalRowOfTile(ROUTE, hive.offer())).ok).toBe(true)
    await settled()
    // The entry and its words are read as they always were: the backup takes them, as it takes any entry.
    expect(new Set(handed)).toEqual(new Set([hive.document, hive.words]))
    // And a read of the Store's own does hand a clip's part over: that is the read the journal never makes of one.
    aSecondLater()
    await hive.store.getResourceLocal(hive.clip.still)
    await settled()
    expect(handed).toContain(hive.clip.still)
  })

  it('working out an entry\'s row, again and again, hands over nothing of its clip', async () => {
    const hive = await hiveWithAClip()
    // Every redraw asks again. The Store hands over three reads a second, so each asking is a second after the last.
    for (let asking = 0; asking < 4; asking++) {
      aSecondLater()
      const row = await journalRowOfTile(ROUTE, hive.offer())
      if (!row.ok) throw new Error('no row')
      // The row is whole all the same: the record and the still are in what a publish would send with it.
      expect(row.closure).toEqual(expect.arrayContaining([hive.clip.record, hive.clip.still]))
      expect(row.clips).toEqual([{ clip: hive.clip.record, media: hive.clip.media, bytes: 200_000 }])
      await settled()
    }
    expect(handed).not.toContain(hive.clip.record)
    expect(handed).not.toContain(hive.clip.still)
    expect(handed).not.toContain(hive.clip.media)
  })

  it('asking what a publish would send measures the media and hands nothing over', async () => {
    const hive = await hiveWithAClip()
    const contribution = journalEntryContribution(hive.offer())
    aSecondLater()
    const members = await contribution.membersOf([ROUTE])
    aSecondLater()
    expect(await contribution.extrasOf!(members)).toEqual([hive.clip.media])
    expect(await contribution.staysOf!(members)).toEqual([])
    await settled()
    expect(handed).not.toContain(hive.clip.media)
    expect(handed).not.toContain(hive.clip.record)
    expect(handed).not.toContain(hive.clip.still)
  })

  it('after a reload, showing the clip and pressing Play hand nothing over', async () => {
    const hive = await hiveWithAClip()
    // The page's memory is gone: a new Store over the same files, and the clip store's own memory emptied.
    forgetClip(hive.clip.record)
    const again = new Store()
    again.hypercombRoot = hive.root
    services.set('@hypercomb.social/Store', again)
    const deps = { store: again, visitor: () => false }

    aSecondLater()
    const record = await readClip(hive.clip.record, undefined, deps)
    expect(record?.media).toBe(hive.clip.media)
    aSecondLater()
    const still = await clipStill(record!, { deps })
    expect(still?.size).toBe(30_000)
    aSecondLater()
    const played = await clipMediaRead(record!, { deps })
    expect(played.ok && played.blob.size).toBe(200_000)
    expect(played.ok && played.blob.type).toBe('video/mp4')
    // A second look, a second later, reads nothing again and hands nothing over either.
    aSecondLater()
    await clipStill(record!, { deps })
    await clipMediaRead(record!, { deps })
    await settled()
    expect(handed).toEqual([])
  })
})

describe('a quiet read', () => {
  it('is the bytes the store keeps, a copy that outlives the file, or null where it keeps none', async () => {
    const hive = await hiveWithAClip()
    expect(await heldQuietlySize(hive.store, hive.clip.media)).toBe(200_000)
    const blob = await heldQuietly(hive.store, hive.clip.still)
    expect(blob?.size).toBe(30_000)
    hive.files.set(hive.clip.still, new Uint8Array(3))
    expect(new Uint8Array(await blob!.arrayBuffer())[0]).toBe(9)
    expect(await heldQuietly(hive.store, 'e'.repeat(64))).toBeNull()
    expect(await heldQuietlySize(hive.store, 'e'.repeat(64))).toBeNull()
    expect(await heldQuietly(hive.store, 'not a signature')).toBeNull()
    expect(await heldQuietly(null, hive.clip.still)).toBeNull()
    await settled()
    expect(handed).toEqual([])
  })

  it('an empty file under a name is a write cut short: nothing is held', async () => {
    const hive = await hiveWithAClip()
    hive.files.set(hive.clip.media, new Uint8Array(0))
    expect(await heldQuietlySize(hive.store, hive.clip.media)).toBeNull()
    expect(await heldQuietly(hive.store, hive.clip.media)).toBeNull()
  })

  it('never falls back on the store\'s own read where the store has a root: a file that is not there is not read another way', async () => {
    const { root } = memoryDirectory()
    const own = vi.fn(async () => new Blob(['from the store\'s own read']))
    const store = { hypercombRoot: root, getResourceLocal: own, getResource: own, getResourceResolvedLocal: own }
    expect(await heldQuietly(store, 'e'.repeat(64))).toBeNull()
    expect(await heldQuietlySize(store, 'e'.repeat(64))).toBeNull()
    expect(own).not.toHaveBeenCalled()
  })

  it('a store with no root to read (a spec\'s, a harness\'s) answers through its own read', async () => {
    const store = { getResourceLocal: async (sig: string) => sig === 'a'.repeat(64) ? new Blob(['held']) : null }
    expect((await heldQuietly(store, 'a'.repeat(64)))?.size).toBe(4)
    expect(await heldQuietlySize(store, 'a'.repeat(64))).toBe(4)
    expect(await heldQuietly(store, 'b'.repeat(64))).toBeNull()
  })
})
