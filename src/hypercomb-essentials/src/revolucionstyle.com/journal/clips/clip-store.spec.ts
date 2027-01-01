// @vitest-environment node
// revolucionstyle.com/journal/clips/clip-store.spec.ts
//
// Media here is made in code: a few bytes that begin as an MP4, an M4A and a
// JPEG begin. Nothing is downloaded, and `fetch` is always a stand-in.
import { createHash } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EffectBus } from '@hypercomb/core'
import { parseClipRecord } from './clip-record.js'
import type { ClipStore } from './clip-store.js'
import type { VisitorClip } from './visitor-clips.js'

type ClipStoreModule = typeof import('./clip-store.js')

const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex')
const bytesOf = async (blob: Blob): Promise<Uint8Array<ArrayBuffer>> => new Uint8Array(await blob.arrayBuffer())

/** The first box of an MP4 file, then filler that makes each take its own bytes. */
const mp4 = (fill: number, size = 64): Uint8Array<ArrayBuffer> => {
  const bytes = new Uint8Array(size).fill(fill)
  bytes.set([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d])
  return bytes
}
const m4a = (fill: number): Uint8Array<ArrayBuffer> => {
  const bytes = mp4(fill, 48)
  bytes.set([0x4d, 0x34, 0x41, 0x20], 8)
  return bytes
}
const jpeg = (fill: number): Uint8Array<ArrayBuffer> => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, fill, fill, 0xff, 0xd9])
/** The first bytes of a WebP file, then filler. */
const webp = (fill: number, size = 40): Uint8Array<ArrayBuffer> => {
  const bytes = new Uint8Array(size).fill(fill)
  bytes.set([0x52, 0x49, 0x46, 0x46, size - 8, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20])
  return bytes
}

/**
 * A store that behaves as the hive's own does where a clip is concerned
 * (hypercomb-runtime/src/store.ts): a write is announced on the bus unless it
 * says `emit: false`, and a read hands what it read to the participant's host
 * backup while that is on.
 */
function modelStore(backup: { isEnabled(): boolean; enqueue(sig: string): void }) {
  const held = new Map<string, Blob>()
  const puts: { sig: string; emit: boolean | undefined; type: string; size: number }[] = []
  const reads: string[] = []
  const store: ClipStore = {
    putResource: async (blob, options) => {
      const sig = sha256(await bytesOf(blob))
      puts.push({ sig, emit: options?.emit, type: blob.type, size: blob.size })
      // The real store forgets what the bytes are.
      held.set(sig, new Blob([await blob.arrayBuffer()]))
      if (options?.emit !== false) EffectBus.emit('content:wrote', { sig, kind: 'resource' })
      return sig
    },
    getResourceLocal: async sig => {
      reads.push(sig)
      const blob = held.get(sig) ?? null
      if (blob && backup.isEnabled()) backup.enqueue(sig)
      return blob
    },
  }
  return { store, held, puts, reads }
}

let clips: ClipStoreModule
let sent: string[]
let stop: (() => void) | undefined

beforeEach(async () => {
  vi.resetModules()
  clips = await import('./clip-store.js')
  sent = []
  // The participant's host backup, on: it sends every write it hears of, and whatever it is handed.
  stop = EffectBus.on<{ sig?: string }>('content:wrote', payload => { if (payload?.sig) sent.push(payload.sig) })
  sent.length = 0
})

afterEach(() => {
  stop?.()
  vi.unstubAllGlobals()
})

const hive = () => {
  const model = modelStore({ isEnabled: () => true, enqueue: sig => { sent.push(sig) } })
  return { ...model, deps: { store: model.store, visitor: () => false } }
}

describe('keeping a clip', () => {
  it('writes the media, the still and the record, each announced to nothing, and answers the record\'s name', async () => {
    const { deps, puts, held } = hive()
    const media = mp4(1), still = jpeg(1)
    const sig = await clips.keepClip({ type: 'video/mp4', seconds: 24, still: new Blob([still], { type: 'image/jpeg' }) }, new Blob([media]), deps)

    expect(puts.map(put => put.emit)).toEqual([false, false, false])
    expect(puts.map(put => put.sig)).toEqual([sha256(media), sha256(still), sig])
    expect(puts[0]!.type).toBe('video/mp4')
    const record = await parseClipRecord(await bytesOf(held.get(sig!)!), sig!)
    if (!record.ok) throw new Error(record.refusal.code)
    expect(record.record).toMatchObject({ type: 'video/mp4', seconds: 24, bytes: media.byteLength, media: sha256(media), still: sha256(still) })
  })

  it('a voice note has no still, and a still named by signature is not written again', async () => {
    const { deps, puts } = hive()
    const voice = await clips.holdClip({ type: 'audio/mp4', seconds: 95 }, new Blob([m4a(2)]), deps)
    expect(voice).toMatchObject({ ok: true, stays: 'hive' })
    expect(puts).toHaveLength(2)

    const named = 'c'.repeat(64)
    const video = await clips.holdClip({ type: 'video/mp4', seconds: 3, still: named }, new Blob([mp4(3)]), deps)
    expect(video.ok && video.record.still).toBe(named)
    expect(puts).toHaveLength(4)
  })

  it('says why a clip was not kept, and keeps none of it', async () => {
    const { deps, puts } = hive()
    const keep = async (...given: Parameters<ClipStoreModule['holdClip']>) => {
      const kept = await clips.holdClip(...given)
      return kept.ok ? 'kept' : kept.why
    }
    expect(await keep({ type: 'video/mp4', seconds: 3 }, new Blob([]), deps)).toBe('empty')
    // A picture says no length: one given seconds is not something a record can say.
    expect(await keep({ type: 'image/jpeg', seconds: 3 }, new Blob([mp4(1)]), deps)).toBe('record')
    // A voice note and a video must say theirs.
    expect(await keep({ type: 'audio/mp4' }, new Blob([m4a(1)]), deps)).toBe('record')
    expect(await keep({ type: 'video/mp4' }, new Blob([mp4(1)]), deps)).toBe('record')
    expect(await keep({ type: 'audio/mp4', seconds: 3, still: new Blob([jpeg(1)]) }, new Blob([m4a(1)]), deps)).toBe('record')
    expect(await keep({ type: 'video/mp4', seconds: 0 }, new Blob([mp4(1)]), deps)).toBe('record')
    expect(await keep({ type: 'video/mp4', seconds: 3, still: 'cover.jpg' }, new Blob([mp4(1)]), deps)).toBe('record')
    expect(puts).toHaveLength(0)
    expect(await keep({ type: 'video/mp4', seconds: 3 }, new Blob([mp4(1)]), { store: null })).toBe('store')
    const other: ClipStore = { putResource: async () => 'f'.repeat(64) }
    expect(await keep({ type: 'video/mp4', seconds: 3 }, new Blob([mp4(1)]), { store: other, visitor: () => false })).toBe('store')
    const full: ClipStore = { putResource: async () => { throw new DOMException('full', 'QuotaExceededError') } }
    expect(await keep({ type: 'video/mp4', seconds: 3 }, new Blob([mp4(1)]), { store: full, visitor: () => false })).toBe('room')
    expect(await clips.keepClip({ type: 'video/mp4', seconds: 3 }, new Blob([]), deps)).toBeNull()
  })

  it('keeps a picture: its media, its small copy and its record, announced to nobody', async () => {
    const { deps, puts, held, reads } = hive()
    const media = webp(1, 96), small = webp(2, 40)
    const kept = await clips.holdClip({ type: 'image/webp', still: new Blob([small], { type: 'image/webp' }) }, new Blob([media]), deps)
    if (!kept.ok) throw new Error(kept.why)

    // Three puts, the parts before the record that names them, none of them announced.
    expect(puts.map(put => put.sig)).toEqual([sha256(media), sha256(small), kept.sig])
    expect(puts.map(put => put.emit)).toEqual([false, false, false])
    expect(puts[0]!.type).toBe('image/webp')
    expect(kept.stays).toBe('hive')

    // The record as it is held: no length, the small copy as its still.
    const written = new TextDecoder().decode(await bytesOf(held.get(kept.sig)!))
    expect(written).toBe(`{"journal-clip":1,"type":"image/webp","bytes":96,"media":"${sha256(media)}","still":"${sha256(small)}"}`)
    const record = await parseClipRecord(await bytesOf(held.get(kept.sig)!), kept.sig)
    if (!record.ok) throw new Error(record.refusal.code)
    expect('seconds' in record.record).toBe(false)
    expect('seconds' in kept.record).toBe(false)
    expect(kept.record).toEqual({ type: 'image/webp', bytes: 96, media: sha256(media), still: sha256(small), sig: kept.sig })

    // Read back as any clip is.
    expect(await clips.readClip(kept.sig, undefined, deps)).toEqual(kept.record)
    const read = await clips.clipMediaRead(kept.record, { deps })
    if (!read.ok) throw new Error(read.why)
    expect(read.blob.type).toBe('image/webp')
    expect(sha256(await bytesOf(read.blob))).toBe(sha256(media))
    expect(sha256(await bytesOf((await clips.clipStill(kept.record, { deps }))!))).toBe(sha256(small))

    // Nothing was announced, and nothing was read back through the store, whose reads the backup follows.
    expect(sent).toEqual([])
    expect(reads).toEqual([])
    expect(puts).toHaveLength(3)

    // After a reload (the page's memory empty) the store's own copy answers, as a Blob of the record's type.
    vi.resetModules()
    const later = await import('./clip-store.js')
    const again = await later.readClip(kept.sig, [], deps)
    expect(again).toEqual(kept.record)
    const shown = await later.clipMediaRead(again!, { hosts: [], deps })
    expect(shown.ok && shown.blob.type).toBe('image/webp')
    expect(shown.ok && sha256(await bytesOf(shown.blob))).toBe(sha256(media))
    expect(sha256(await bytesOf((await later.clipStill(again!, { hosts: [], deps }))!))).toBe(sha256(small))

  })

  it('a picture with no small copy is two puts, and on a visitor\'s desk its row holds record, media and still', async () => {
    const { deps, puts } = hive()
    const bare = await clips.holdClip({ type: 'image/jpeg' }, new Blob([jpeg(3)]), deps)
    expect(bare.ok && bare.record.still).toBeUndefined()
    expect(puts.map(put => put.emit)).toEqual([false, false])

    const rows = new Map<string, VisitorClip>()
    const device = { hold: async (row: VisitorClip) => { rows.set(row.sig, row); return true }, read: async (sig: string) => rows.get(sig) ?? null }
    const media = webp(4, 80), small = webp(5, 32)
    const kept = await clips.holdClip({ type: 'image/webp', still: new Blob([small]) }, new Blob([media]), { store: deps.store, visitor: () => true, device })
    if (!kept.ok) throw new Error(kept.why)
    expect(kept.stays).toBe('device')
    expect(puts.every(put => put.emit === false)).toBe(true)
    const row = rows.get(kept.sig)!
    expect(Object.keys(row).sort()).toEqual(['media', 'record', 'sig', 'still'])
    expect(sha256(row.media)).toBe(sha256(media))
    expect(sha256(row.still!)).toBe(sha256(small))
    const record = await parseClipRecord(row.record, kept.sig)
    expect(record.ok && record.record).toEqual(kept.record)
    expect(record.ok && 'seconds' in record.record).toBe(false)

    // After a refresh the page's memory is empty: the device's own row answers the picture and its small copy.
    vi.resetModules()
    const later = await import('./clip-store.js')
    const empty: ClipStore = { putResource: async () => '', getResourceLocal: async () => null }
    const after = { deps: { store: empty, visitor: () => true, device } }
    const read = await later.readClip(kept.sig, [], after.deps)
    expect(read).toEqual(kept.record)
    const shown = await later.clipMedia(read!, { hosts: [], ...after })
    expect(shown?.type).toBe('image/webp')
    expect(sha256(await bytesOf(shown!))).toBe(sha256(media))
    expect(sha256(await bytesOf((await later.clipStill(read!, { hosts: [], ...after }))!))).toBe(sha256(small))
  })

  it('a hive keeps only what can be published; a visitor\'s device keeps more, where it never travels', async () => {
    expect(clips.CLIP_LIMITS).toMatchObject({ publishedBytes: 8 * 1_048_576, videoSeconds: 30, voiceSeconds: 120 })
    expect(clips.CLIP_LIMITS.deviceBytes).toBeGreaterThan(clips.CLIP_LIMITS.publishedBytes)
    const large = new Blob([mp4(7, clips.CLIP_LIMITS.publishedBytes + 1)])
    const { deps } = hive()
    expect(await clips.holdClip({ type: 'video/mp4', seconds: 30 }, large, deps)).toEqual({ ok: false, why: 'large' })
    const rows: VisitorClip[] = []
    const visitor = { store: deps.store, visitor: () => true, device: { hold: async (row: VisitorClip) => { rows.push(row); return true }, read: async () => null } }
    expect(await clips.holdClip({ type: 'video/mp4', seconds: 30 }, large, visitor)).toMatchObject({ ok: true, stays: 'device' })
    expect(rows[0]!.media.byteLength).toBe(clips.CLIP_LIMITS.publishedBytes + 1)
  })
})

describe('nothing leaves before publishing', () => {
  it('with the backup on, a take that is kept and then replaced reaches no host', async () => {
    const { deps, puts, reads } = hive()
    const first = await clips.holdClip({ type: 'video/mp4', seconds: 5, still: new Blob([jpeg(1)]) }, new Blob([mp4(1)]), deps)
    // "Record it again": the first take is replaced by another.
    const again = await clips.holdClip({ type: 'video/mp4', seconds: 6, still: new Blob([jpeg(2)]) }, new Blob([mp4(2)]), deps)
    if (!first.ok || !again.ok) throw new Error('not kept')
    expect(puts).toHaveLength(6)

    // Both are looked at and played, as the sheet does while a take is being chosen.
    for (const kept of [first, again]) {
      const record = await clips.readClip(kept.sig, undefined, deps)
      expect(record).toEqual(kept.record)
      const media = await clips.clipMedia(record!, { deps })
      expect(media?.type).toBe('video/mp4')
      expect(sha256(await bytesOf(media!))).toBe(record!.media)
      expect(sha256(await bytesOf((await clips.clipStill(record!, { deps }))!))).toBe(record!.still)
    }

    // Nothing was announced, and nothing was read back through the store, whose reads the backup follows.
    expect(sent).toEqual([])
    expect(reads).toEqual([])
  })

  it('the stand-in is a fair one: a write that is announced does reach the backup', async () => {
    const { store } = hive()
    const sig = await store.putResource(new Blob([mp4(9)]))
    expect(sent).toEqual([sig])
  })
})

describe('a visitor\'s clip', () => {
  it('is written to their device before its name is answered, and read back from there', async () => {
    const { deps, puts } = hive()
    const rows = new Map<string, VisitorClip>()
    const order: string[] = []
    const device = {
      hold: async (row: VisitorClip) => { order.push('device'); rows.set(row.sig, row); return true },
      read: async (sig: string) => rows.get(sig) ?? null,
    }
    const media = mp4(4), still = jpeg(4)
    const kept = await clips.holdClip({ type: 'video/mp4', seconds: 9, still: new Blob([still]) }, new Blob([media]), { store: deps.store, visitor: () => true, device })
      .then(done => { order.push('answered'); return done })
    if (!kept.ok) throw new Error(kept.why)
    expect(order).toEqual(['device', 'answered'])
    expect(kept.stays).toBe('device')
    expect(puts.every(put => put.emit === false)).toBe(true)
    const row = rows.get(kept.sig)!
    expect(sha256(row.media)).toBe(kept.record.media)
    expect(sha256(row.still!)).toBe(kept.record.still)
    expect((await parseClipRecord(row.record, kept.sig)).ok).toBe(true)

    // After a refresh the page's memory is empty: the device's own row answers.
    vi.resetModules()
    const later = await import('./clip-store.js')
    const empty: ClipStore = { putResource: async () => '', getResourceLocal: async () => null }
    const after = { deps: { store: empty, visitor: () => true, device } }
    const record = await later.readClip(kept.sig, [], after.deps)
    expect(record).toEqual(kept.record)
    const played = await later.clipMedia(record!, { hosts: [], ...after })
    expect(played?.type).toBe('video/mp4')
    expect(sha256(await bytesOf(played!))).toBe(sha256(media))
    expect(sha256(await bytesOf((await later.clipStill(record!, { hosts: [], ...after }))!))).toBe(sha256(still))
  })

  it('lasts for the visit where the browser keeps no database', async () => {
    const { deps } = hive()
    const device = { hold: async () => false, read: async () => null }
    expect(await clips.holdClip({ type: 'audio/mp4', seconds: 9 }, new Blob([m4a(5)]), { store: deps.store, visitor: () => true, device })).toMatchObject({ ok: true, stays: 'visit' })
  })
})

describe('somebody else\'s clip, from the hosts', () => {
  const HOST = 'clips.example.test'
  const media = mp4(6, 96)
  const record = async (over: { bytes?: number } = {}) => {
    const { makeClipRecord } = await import('./clip-record.js')
    const made = await makeClipRecord({ type: 'video/mp4', seconds: 12, bytes: over.bytes ?? media.byteLength, media: sha256(media) })
    if (!made.ok) throw new Error(made.refusal.code)
    return made
  }
  const serve = (answer: (url: string) => Response | Promise<Response>) => {
    const asked: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string | URL) => { asked.push(String(url)); return answer(String(url)) }))
    return asked
  }
  const nothingHere = { deps: { store: { putResource: async () => '', getResourceLocal: async () => null } as ClipStore, visitor: () => false } }

  it('is fetched whole from the host, asked directly, and handed back as what its record says it is', async () => {
    const made = await record()
    const asked = serve(() => new Response(media))
    const read = await clips.clipMediaRead(made.record, { hosts: [HOST], ...nothingHere })
    if (!read.ok) throw new Error(read.why)
    expect(read.blob.type).toBe('video/mp4')
    expect(sha256(await bytesOf(read.blob))).toBe(sha256(media))
    expect(asked).toEqual([`https://${HOST}/${sha256(media)}`])
    // Kept for the visit: asked for again, no host is asked again.
    expect((await clips.clipMedia(made.record, { hosts: [HOST], ...nothingHere }))?.size).toBe(media.byteLength)
    expect(asked).toHaveLength(1)
  })

  it('reads a record from the host, believed only when it hashes to its name', async () => {
    const made = await record()
    serve(url => url.endsWith(made.sig) ? new Response(new Uint8Array(made.bytes)) : new Response('', { status: 404 }))
    expect(await clips.readClip(made.sig, [HOST], nothingHere.deps)).toEqual(made.record)
    const other = 'e'.repeat(64)
    serve(() => new Response(new Uint8Array(made.bytes)))
    expect(await clips.readClip(other, [HOST], nothingHere.deps)).toBeNull()
  })

  it('bytes that do not hash to the name the record gives are refused', async () => {
    const made = await record()
    serve(() => new Response(mp4(8, 96)))
    expect(await clips.clipMediaRead(made.record, { hosts: [HOST], ...nothingHere })).toEqual({ ok: false, why: 'wrong' })
    expect(await clips.clipMedia(made.record, { hosts: [HOST], ...nothingHere })).toBeNull()
  })

  it('the right bytes at another length than the record says are refused', async () => {
    const longer = await record({ bytes: media.byteLength + 1 })
    serve(() => new Response(media))
    expect(await clips.clipMediaRead(longer.record, { hosts: [HOST], ...nothingHere })).toEqual({ ok: false, why: 'wrong' })
    const shorter = await record({ bytes: media.byteLength - 1 })
    serve(() => new Response(media))
    expect(await clips.clipMediaRead(shorter.record, { hosts: [HOST], ...nothingHere })).toEqual({ ok: false, why: 'wrong' })
  })

  it('media held here at the wrong length is never played as if whole', async () => {
    const made = await record({ bytes: media.byteLength + 4 })
    const cut: ClipStore = { putResource: async () => '', getResourceLocal: async () => new Blob([media]) }
    serve(() => new Response('', { status: 404 }))
    expect(await clips.clipMediaRead(made.record, { hosts: [HOST], deps: { store: cut, visitor: () => false } })).toEqual({ ok: false, why: 'absent' })
  })

  it('tells a clip no host holds from a host that could not be reached', async () => {
    const made = await record()
    const asked = serve(() => new Response('', { status: 404 }))
    expect(await clips.clipMediaRead(made.record, { hosts: [HOST], ...nothingHere })).toEqual({ ok: false, why: 'absent' })
    expect(asked).toEqual([`https://${HOST}/${sha256(media)}`, `https://${HOST}/content/${sha256(media)}`])
    serve(() => new Response('<!doctype html>', { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } }))
    expect(await clips.clipMediaRead(made.record, { hosts: [HOST], ...nothingHere })).toEqual({ ok: false, why: 'absent' })
    serve(() => new Response('', { status: 503 }))
    expect(await clips.clipMediaRead(made.record, { hosts: [HOST], ...nothingHere })).toEqual({ ok: false, why: 'unreached' })
    serve(() => { throw new TypeError('network') })
    expect(await clips.clipMediaRead(made.record, { hosts: [HOST], ...nothingHere })).toEqual({ ok: false, why: 'unreached' })
  })

  it('asks no host it was not handed, and stops when told to', async () => {
    const made = await record()
    const asked = serve(() => new Response(media))
    expect(await clips.clipMediaRead(made.record, nothingHere)).toEqual({ ok: false, why: 'absent' })
    expect(asked).toEqual([])
    const stopped = new AbortController()
    stopped.abort()
    expect(await clips.clipMediaRead(made.record, { hosts: [HOST], signal: stopped.signal, ...nothingHere })).toEqual({ ok: false, why: 'stopped' })
    expect(asked).toEqual([])
  })
})
