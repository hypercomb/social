// revolucionstyle.com/journal/wall/door/door-face-read.ts
//
// WHAT A PUBLISHED DOOR'S WALL READS (W2-22, documentation/cigar-journal-master-plan.md
// 9.3 and 11). The wall is the face a visitor sees at the journal's door, or at
// Revolución's Journal section: everyone's smokes that THIS door's zone offers,
// gathered by cigar, each card the still of the entry (kit/still.ts, W2-15).
//
// ONE ZONE. A published door reads only its own zone (plan 11, D-28), as the
// recipe catalogue does on a door (recipe/recipe-catalogue-view.drone.ts: the
// zone is the door the page was served from). A visitor has no pools of its
// own, no shelf and no Hide, so nothing else is asked: the rows are what the
// wall's own reader (../wall-read.ts `readJournalWall`) finds in the zone's
// offered `journal:entry` table, and the groups are its `wallGroups`.
//
// A COVER IS A STILL, BY SIGNATURE. A row's `cover` (CT4) names the picture
// its writer took of the entry (`takeStill`, kept by `keepStill`). The door
// asks the hosts that offered the row for those bytes, at the zone's own
// origin and nowhere else (T7), believes them only when they hash to the
// signature (M1), and shows them only when they ARE a picture by their own
// first bytes (kit/pictures.ts `pictureKindOf`). A picture is handed to the
// page as an object URL, one per signature, every one revoked together.
// Without a cover, or until it arrives, or when it never does, a card shows
// the entry's words on paper: a card is never empty and never live 3D.
//
// Nothing is kept, nothing registers, nothing throws.

import { SignatureService } from '@hypercomb/core'
import { readBodyCapped } from '../../../../pools/bounded-body.js'
import { fetchWithDeadline } from '../../../../sharing/bounded-fetch.js'
import { isPublishedVisitorShell } from '../../../../sharing/behavior-enablement.js'
import { originOf, zoneDoor } from '../../../../sharing/zone-door.js'
import { PICTURE_HELD_BYTES, pictureKindOf, type PictureKind } from '../../../decor/kit/pictures.js'
import { readJournalWall, wallGroups, type WallCard, type WallGroup, type WallIo, type WallRead } from '../wall-read.js'

const SIG = /^[0-9a-f]{64}$/

/** What the door's wall is read with. Every part optional: the live readers stand in for any left out. */
export interface JournalDoorIo {
  /** How the zone's rows are read (../wall-read.ts). A visitor's own host and key are never asked. */
  readonly wall?: WallIo
  /** The bytes a host serves under a signature, no larger than `limit`, or null. Believed only when they hash to it. */
  cover?(host: string, sig: string, limit: number): Promise<Uint8Array | null>
  /** The bytes this device holds under a signature, or null: asked before any host. A door has none. Believed only when they hash to it. */
  local?(sig: string): Promise<Uint8Array | null>
}

/** What the door's wall holds once read. */
export interface JournalDoorRead {
  /** One group per cigar, the rows that name none last (`wallGroups`). */
  readonly groups: readonly WallGroup[]
  /** The zone asked, '' when there is none. */
  readonly zone: string
  /** The zone did not answer: what it holds is missing, and that is said. */
  readonly unreached?: readonly string[]
  /** The read failed as a whole. */
  readonly failed?: true
}

/**
 * The zone a published door reads: the door the page was served from, folded
 * to its zone (`zoneDoor`). '' anywhere that is not a published door: a hive
 * reads the sources its participant chose, through the wall itself.
 */
export function journalDoorZone(): string {
  try {
    if (!isPublishedVisitorShell()) return ''
    return zoneDoor(location.host)
  } catch { return '' }
}

/**
 * Read the door's wall: the rows the zone offers of `journal:entry`, grouped
 * by cigar. No zone, nothing was asked: that is a read that failed, never an
 * answered empty zone, so no wall invites a first smoke on the strength of a
 * question it never put. Never throws.
 */
export async function readJournalDoor(zone: string, io: JournalDoorIo = {}): Promise<JournalDoorRead> {
  const door = zoneDoor(zone)
  if (!door) return { groups: [], zone: '', failed: true }
  const wallIo: WallIo = { ownHost: () => '', ownKey: () => '', ...io.wall }
  const read: WallRead = await readJournalWall({ zones: [door], posted: false }, wallIo)
    .catch((): WallRead => ({ cards: [], pools: 0, failed: true }))
  return {
    groups: wallGroups(read.cards),
    zone: door,
    ...(read.unreached?.length ? { unreached: [...read.unreached] } : {}),
    ...(read.failed ? { failed: true as const } : {}),
  }
}

/** How many entries, and how many cigars named, the door's wall holds. */
export function journalDoorTally(groups: readonly WallGroup[]): { entries: number; cigars: number } {
  let entries = 0
  let cigars = 0
  for (const group of groups) {
    entries += group.cards.length
    if (group.cigar && group.cards.length) cigars++
  }
  return { entries, cigars }
}

// ── covers ──────────────────────────────────────────────────────────────────

const exact = (bytes: Uint8Array): ArrayBuffer => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer

/** `/<sig>`, then the legacy `/content/<sig>`, at the host's own origin. Never another origin. */
export async function journalDoorAtom(host: string, sig: string, limit: number): Promise<Uint8Array | null> {
  const origin = originOf(host)
  if (!origin || !SIG.test(sig)) return null
  for (const path of [`/${sig}`, `/content/${sig}`]) {
    try {
      const response = await fetchWithDeadline(`${origin}${path}`, { credentials: 'omit' })
      if (!response.ok) continue
      if ((response.headers?.get?.('content-type') ?? '').toLowerCase().includes('text/html')) continue
      const bytes = await readBodyCapped(response, limit)
      if (bytes?.byteLength) return bytes
    } catch { /* the other spelling, then nothing */ }
  }
  return null
}

/** A cover's picture, read: its bytes and what kind of picture they are. */
export interface JournalDoorPicture {
  readonly bytes: Uint8Array
  readonly kind: PictureKind
}

/**
 * What asking for a cover came to: its picture; a definite miss (every host
 * asked served bytes, and none of them hashed to the signature as a picture);
 * or no answer (a host was silent, failed or out of time), which may be asked
 * again.
 */
export type JournalDoorCoverRead =
  | { readonly picture: JournalDoorPicture }
  | { readonly miss: 'definite' | 'unanswered' }

/** Ask the card's hosts for its cover, one after another, and say what that came to. */
export async function journalDoorCoverRead(card: Pick<WallCard, 'cover' | 'hosts'>, io: JournalDoorIo = {}): Promise<JournalDoorCoverRead> {
  const sig = card.cover ?? ''
  if (!SIG.test(sig)) return { miss: 'definite' }
  const fetchAtom = io.cover ?? journalDoorAtom
  if (io.local) {
    const held = await io.local(sig).catch(() => null)
    if (held?.byteLength && held.byteLength <= PICTURE_HELD_BYTES && await SignatureService.sign(exact(held)).catch(() => '') === sig) {
      const kind = pictureKindOf(held)
      if (kind) return { picture: { bytes: held, kind } }
    }
  }
  const hosts = [...new Set(card.hosts.map(one => zoneDoor(one)).filter(Boolean))]
  let silent = hosts.length === 0
  for (const host of hosts) {
    const bytes = await fetchAtom(host, sig, PICTURE_HELD_BYTES).catch(() => null)
    if (!bytes || !bytes.byteLength) { silent = true; continue }
    if (bytes.byteLength > PICTURE_HELD_BYTES) continue
    if (await SignatureService.sign(exact(bytes)).catch(() => '') !== sig) continue
    const kind = pictureKindOf(bytes)
    if (kind) return { picture: { bytes, kind } }
  }
  return { miss: silent ? 'unanswered' : 'definite' }
}

/**
 * The picture a card's cover names, from the first of the card's hosts that
 * serves bytes hashing to it and reading as a picture. Null for a card with no
 * cover, or a cover no host serves as a picture.
 */
export async function journalDoorCover(card: Pick<WallCard, 'cover' | 'hosts'>, io: JournalDoorIo = {}): Promise<JournalDoorPicture | null> {
  const read = await journalDoorCoverRead(card, io)
  return 'picture' in read ? read.picture : null
}

/**
 * The covers on show, as object URLs: one read per signature, shared by every
 * card that names it, all revoked together by `dispose`. A late answer after
 * `dispose` is let go, never shown.
 *
 * Only a definite miss is remembered for good. A cover that got no answer is
 * not asked again by itself (a pile scrolled past a silent host does not
 * hammer it), until `forgetMisses` (the wall's "Try again") lets it be asked.
 */
export class JournalDoorCovers {
  readonly #io: JournalDoorIo
  readonly #urls = new Map<string, string | null>()
  readonly #reads = new Map<string, Promise<string | null>>()
  readonly #unanswered = new Set<string>()
  #disposed = false

  constructor(io: JournalDoorIo = {}) { this.#io = io }

  /** The URL already known for a cover, '' when none is (yet). */
  known(sig: string): string {
    return this.#urls.get(sig) ?? ''
  }

  /** The URL of a card's cover, read once; null when it cannot be shown (now). */
  urlFor(card: Pick<WallCard, 'cover' | 'hosts'>): Promise<string | null> {
    const sig = card.cover ?? ''
    if (this.#disposed || !SIG.test(sig) || this.#unanswered.has(sig)) return Promise.resolve(null)
    const known = this.#urls.get(sig)
    if (known !== undefined) return Promise.resolve(known)
    const inflight = this.#reads.get(sig)
    if (inflight) return inflight
    const read = journalDoorCoverRead(card, this.#io).then(answer => {
      this.#reads.delete(sig)
      if (this.#disposed) return null
      if (!('picture' in answer)) {
        if (answer.miss === 'definite') this.#urls.set(sig, null)
        else this.#unanswered.add(sig)
        return null
      }
      let url: string | null = null
      try { url = URL.createObjectURL(new Blob([exact(answer.picture.bytes)], { type: answer.picture.kind })) } catch { url = null }
      if (url) this.#urls.set(sig, url)
      else this.#unanswered.add(sig)
      return url
    }, () => {
      this.#reads.delete(sig)
      if (!this.#disposed) this.#unanswered.add(sig)
      return null
    })
    this.#reads.set(sig, read)
    return read
  }

  /** Let the covers that got no answer be asked again. A definite miss stays one. */
  forgetMisses(): void {
    this.#unanswered.clear()
  }

  /** Let every URL go. */
  dispose(): void {
    this.#disposed = true
    for (const url of this.#urls.values()) if (url) { try { URL.revokeObjectURL(url) } catch { /* gone */ } }
    this.#urls.clear()
    this.#reads.clear()
    this.#unanswered.clear()
  }
}
