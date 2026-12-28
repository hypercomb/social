// @vitest-environment node
// revolucionstyle.com/journal/offer/journal-offer.joined.spec.ts
//
// ONE PUBLISH, EVERY PIECE OF D-55 IN IT, and never a real one. An entry told
// in thirds names a video and a voice note; one media file does not go, and
// one is not on this device at all; beside it stands an entry a newer version
// of the journal wrote, and one with no clip at all. The journal's own offer (journal-offer.ts), the pools' own
// publish (pools/pool-contributions.ts, pools/offered-pool.ts) and the page's
// own seam (decor/scene/seams/post-press.ts) run as they are, joined as the
// hive joins them. Only the host is made up: it is a list of what it was sent.
import { createHash } from 'node:crypto'
import { afterEach, describe, expect, it } from 'vitest'
import { offeredListBytes, publishOfferedPool, sendOfferedExtras, type OfferedPublishDeps } from '../../../pools/offered-pool.js'
import { publishLitPools, publishedLeftSaid } from '../../../pools/pool-contributions.js'
import { scenePostPress, type PostPressIo } from '../../decor/scene/seams/post-press.js'
import { makeClipRecord } from '../clips/clip-record.js'
import { makeJournalDocument, parseJournalDocument } from '../entry/journal-document.js'
import { JOURNAL_ENTRY_MEANING, makeJournalRow } from '../entry/journal-row.js'
import { splitOf, titleOf } from '../thirds/page-thirds.js'
import { journalEntryContribution, journalRowOfTile, type JournalOfferDeps, type ListedJournalRow } from './journal-offer.js'

const utf8 = (text: string): Uint8Array<ArrayBuffer> => new TextEncoder().encode(text)
const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex')
const HOST = 'journal.example.com'
const JOURNAL = ['cigar-journal']
const SPLIT = [...JOURNAL, 'split']
const NEWER = [...JOURNAL, 'newer']
const PLAIN = [...JOURNAL, 'plain']
const WHEN = 1_796_000_000
const SALT = 'c'.repeat(32)
const WORDS = ['Padrón 1964', '', 'First third:', 'Flavour: Cedar', 'Sweet from the start.', '', 'Final third:', 'Flavour: Leather', 'It got hot near the end.'].join('\n')

/** One participant's hive, and the host it publishes to: what is held, and everything the host was sent, in order. */
function world() {
  const layers = new Map<string, Record<string, unknown>>()
  const bytes = new Map<string, Uint8Array<ArrayBuffer>>()
  const failing = new Set<string>()
  const sent: string[] = []
  const stamped: string[] = []
  /** Everything the host was asked, a stamp among it, in the order it was asked. */
  const turns: string[] = []
  const hold = (held: Uint8Array): string => { const sig = sha256(held); bytes.set(sig, new Uint8Array(held)); return sig }
  const tile = (route: readonly string[], journal: string): void => { layers.set(route.join('/'), { name: route.at(-1) ?? '', journal: [journal] }) }
  const lit = new Set<string>()
  let listed: ListedJournalRow[] = []
  const offer: JournalOfferDeps = {
    history: {
      sign: async lineage => `at:${lineage.explorerSegments().join('/')}`,
      currentLayerAt: async location => layers.get(location.slice(3)) ?? null,
    },
    store: {
      getResourceResolvedLocal: async sig => { const held = bytes.get(sig); return held ? new Blob([held]) : null },
      putResource: async blob => hold(new Uint8Array(await blob.arrayBuffer())),
    },
    title: async () => '',
    listed: async () => listed,
  }
  const host: OfferedPublishDeps = {
    put: async held => hold(held),
    bytesOf: async sig => bytes.get(sig) ?? null,
    publish: async (_host, sigs, bytesOf) => {
      for (const sig of sigs) {
        if (failing.has(sig)) return { ok: false, error: 'the line dropped' }
        if (!await bytesOf(sig)) return { ok: false, error: 'not held here' }
        sent.push(sig)
        turns.push(sig)
      }
      return { ok: true }
    },
    stamp: async (_host, key, sig) => { stamped.push(`${key} ${sig}`); turns.push('stamp'); return { ok: true } },
    clear: async () => ({ ok: true }),
  }
  const contribution = journalEntryContribution(offer)
  const publish = () => publishLitPools({
    host: () => HOST, lit: async () => [...lit].map(route => ({ segments: route.split('/'), branch: false })),
    contributions: () => [contribution], now: () => 1,
    publish: (to, meaning, members, options) => publishOfferedPool(to, meaning, members, { ...options, deps: host }),
    beside: (to, files) => sendOfferedExtras(to, files, host),
  })
  return { hold, tile, lit, failing, sent, stamped, turns, bytes, offer, contribution, publish, lists: (rows: ListedJournalRow[]) => { listed = rows } }
}

/** A clip as the clip store keeps it: its media, a video's still, and the record that names them. */
async function clip(at: ReturnType<typeof world>, type: string, fill: number, here = true) {
  const media = new Uint8Array(96).fill(fill)
  const still = type.startsWith('video/') ? new Uint8Array([0xff, 0xd8, 0xff, 0xe0, fill, 0xff, 0xd9]) : undefined
  const made = await makeClipRecord({ type, seconds: 9, bytes: media.byteLength, media: sha256(media), ...(still ? { still: sha256(still) } : {}) })
  if (!made.ok) throw new Error(made.refusal.code)
  at.hold(made.bytes)
  // A clip added on another device: its record came with the entry, its media never did.
  if (here) at.hold(media)
  if (still) at.hold(still)
  return { sig: made.sig, media: sha256(media), still: still ? sha256(still) : undefined }
}

afterEach(() => { scenePostPress.using(null) })

describe('a publish of an entry told in thirds, with a video and a voice note (D-55)', () => {
  it('sends the entry and its records, names the list, then the media; says what did not go; and stops for nothing beside it', async () => {
    const at = world()
    const video = await clip(at, 'video/mp4', 7), voice = await clip(at, 'audio/mp4', 9)
    const elsewhere = await clip(at, 'audio/mpeg', 11, false)

    // The entry told in thirds: its words carry the headings, its clips stand under the third they were added to.
    const words = at.hold(utf8(WORDS))
    const split = await makeJournalDocument({ when: WHEN, words, aspects: { flavour: ['cedar', 'leather'] }, clips: { final: [video.sig], first: [voice.sig], whole: [elsewhere.sig] }, salt: SALT })
    if (!split.ok) throw new Error(split.refusal.code)
    at.tile(SPLIT, at.hold(split.bytes))
    expect(splitOf(WORDS, split.journal.clips)).toEqual(['first', 'final'])
    expect(titleOf(WORDS)).toBe('Padrón 1964')

    // Beside it: an entry a newer version of the journal wrote, published before, which this build cannot read.
    const later = utf8(`{"journal":1,"when":${WHEN},"later":{"n":1},"salt":"${SALT}"}`)
    expect((await parseJournalDocument(later)).ok).toBe(false)
    at.tile(NEWER, at.hold(later))
    const carried = await makeJournalRow({ name: 'as it was published', journal: sha256(later) })
    if (!carried.ok) throw new Error('row')
    at.lists([{ sig: carried.sig, bytes: carried.bytes, row: carried.row }])

    // And one with no heading and no clip: what it offers is what it always offered.
    const plain = await makeJournalDocument({ when: WHEN, words: at.hold(utf8('Monte Claro\nStrength: Mild')), aspects: { strength: ['mild'] }, salt: SALT })
    if (!plain.ok) throw new Error(plain.refusal.code)
    at.tile(PLAIN, at.hold(plain.bytes))
    expect(new TextDecoder().decode(plain.bytes)).not.toMatch(/clips|third/)
    const plainRow = await makeJournalRow({ name: 'plain', journal: plain.sig })
    if (!plainRow.ok) throw new Error('row')
    expect(await journalRowOfTile(PLAIN, at.offer)).toMatchObject({ ok: true, sig: plainRow.sig, closure: expect.arrayContaining([plain.sig]) })

    for (const route of [SPLIT, NEWER, PLAIN]) at.lit.add(route.join('/'))
    // The video's media does not go.
    at.failing.add(video.media)

    // The page's own seam, publishing through the pools' own publish.
    let lit = false
    const io: Partial<PostPressIo> = {
      visitor: async () => false, lit: async () => lit, light: async (_route, on) => { lit = on; return true }, holds: async () => lit,
      publish: () => at.publish(),
      row: async route => {
        const made = await journalRowOfTile(route, at.offer)
        if (!made.ok) return { ok: false }
        const clips = (made.clips ?? []).map(({ clip: record, media }) => ({ clip: record, media }))
        return { ok: true, sig: made.sig, journal: made.row.journal, ...(clips.length ? { clips } : {}) }
      },
      circle: async () => ({ joined: false }), inCircle: async () => false, share: async () => false, wall: async () => ({ others: 0, pile: null }),
      nameCigar: async () => undefined, cover: async () => undefined, answers: async () => undefined,
    }
    scenePostPress.using(io)
    expect(await scenePostPress.publish(SPLIT)).toBe(true)

    // What the host was sent, in order: everything the list needs, the list, its name, then the media one file at a time.
    const row = await journalRowOfTile(SPLIT, at.offer)
    if (!row.ok) throw new Error('row')
    const members = [row.sig, carried.sig, plainRow.sig]
    const list = sha256(offeredListBytes(JOURNAL_ENTRY_MEANING, members))
    expect(at.stamped).toEqual([`pool:${JOURNAL_ENTRY_MEANING} ${list}`])
    const listAt = at.sent.indexOf(list)
    expect(listAt).toBeGreaterThan(0)
    const before = at.sent.slice(0, listAt)
    // The entry, its words, each clip's record and the video's still go with the row, as a picture goes.
    expect(before).toEqual(expect.arrayContaining([row.sig, split.sig, words, video.sig, voice.sig, video.still, carried.sig, sha256(later), plainRow.sig, plain.sig]))
    // No media is in what the list needs: a host that takes the row never waits on a film.
    expect(before).not.toContain(video.media)
    expect(before).not.toContain(voice.media)
    // After the list: the voice note went, the video did not, and the list was stamped all the same.
    expect(at.sent.slice(listAt + 1)).toEqual([voice.media])
    // The list was named on the host BEFORE any media was tried: a film on a dropping line holds the entry back by nothing.
    expect(at.turns.indexOf('stamp')).toBe(listAt + 1)
    expect(at.turns.indexOf(voice.media)).toBeGreaterThan(at.turns.indexOf('stamp'))
    // The media that is not on this device was never sent, and never read.
    expect(at.sent).not.toContain(elsewhere.media)

    // What the publish says of it, in the journal's own words: what did not go, and what cannot go from here.
    const done = await at.publish()
    expect(done).toMatchObject({
      ok: true, host: HOST,
      pools: [{ meaning: JOURNAL_ENTRY_MEANING, count: 3, left: [video.media], stayed: [elsewhere.media] }],
      left: [video.media], stayed: [elsewhere.media],
    })
    expect(publishedLeftSaid(done, meaning => meaning === JOURNAL_ENTRY_MEANING ? at.contribution : undefined)).toEqual([
      'A video or voice note did not go with it. Publish again to send it.',
      'A picture, video or voice note stayed behind: it is too large to publish, or it is not on this device.',
    ])

    // What the page is told: the clips whose media is not on the site, by their records; nothing for the entries beside it.
    expect(new Set(await scenePostPress.left(SPLIT))).toEqual(new Set([video.sig, elsewhere.sig]))
    expect(await scenePostPress.left(PLAIN)).toEqual([])
    expect(await scenePostPress.left(NEWER)).toEqual([])

    // Publish again with the line up: everything this device holds goes, and only what it does not hold is left to say.
    at.failing.clear()
    expect(await scenePostPress.publish(SPLIT)).toBe(true)
    expect(at.sent.at(-1)).toBe(video.media)
    expect(await scenePostPress.left(SPLIT)).toEqual([elsewhere.sig])
    // The newer entry's row is the one the host already listed, byte for byte, every time.
    expect(at.bytes.get(carried.sig)).toEqual(carried.bytes)
  })
})
