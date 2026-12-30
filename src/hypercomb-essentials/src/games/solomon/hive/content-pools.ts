// games/solomon/hive/content-pools.ts
//
// The Tower's content as a climb sees it: the members every supplier hands
// over, joined by those the hosts on the hive's own shelf offer, admitted in
// order (foe, item, tune, world, then room), less what the participant
// switched off. `first` is what this hive holds; `full` waits for the hosts.
//
// Three rules keep a climb safe and the same for everyone:
//   - a foe or item id that is one of the engine's own kind words is taken
//     only from the built-in supplier; any other source is refused `id-taken`,
//     even with the built-in one switched off;
//   - a member switched off keeps its id, so nothing stands in for it: a
//     room that names it is not drawn;
//   - a room is read against the foes and items admitted before it, and a
//     room another host offers must replay its own route;
//   - the answer depends only on the member set, never on which supplier,
//     host or answer came first.
//
// Nothing is kept here unless asked: `hold` keeps what a run names.

import { SignatureService, get } from '@hypercomb/core'
import {
  contentZones, gatherContent, memoizedOfferedReadIo,
  type ContentAnswer, type ContentFamily, type ContentSource, type ContentStore,
} from '../../../pools/content-gather.js'
import type { OfferedReadIo } from '../../../pools/offered-pool.js'
import {
  PERSISTED_FOE_IDS, PERSISTED_ITEM_IDS, memberMeaningOf, readMember,
  type FoeMember, type ItemMember, type TowerWorldMember, type TuneMember,
} from '../parts/content-members.js'
import { FOE_MEANING, ITEM_MEANING, MEMBER_LIMITS, TOWER_ROOM_MEANING, TOWER_WORLD_MEANING, TUNE_MEANING } from '../parts/content-words.js'
import { solomonsKingdomParts, type SolomonsKingdomPartsRegistry } from '../parts/parts-registry.js'
import { NOTHING_OFF, type PartsSwitch } from '../parts/parts-switch.js'
import { checkRoute } from '../rooms/route-check.js'
import type { AdmittedSet } from '../rooms/tower-draw.js'
import { readTowerRoom, type TowerAdmitted, type TowerRoom, type TowerRoomReading } from '../rooms/tower-format.js'
import { readTune } from '../sound/tune-member.js'

/** What a climb may be composed from. */
export type Admitted = AdmittedSet

/** Where a member came from, as the look view says it. */
export type SolomonsKingdomStanding = 'built-in' | 'pack' | 'own' | 'offered'

/** One member that read, on or off. */
export interface SolomonsKingdomMemberRow {
  readonly meaning: string
  readonly sig: string
  readonly id: string
  readonly standing: SolomonsKingdomStanding
  /** The supplier that handed it over, for a built-in or pack member. */
  readonly supplier: string | null
  /** Every host that offered it. */
  readonly hosts: readonly string[]
  readonly on: boolean
}

/** One member refused whole, and why. */
export interface SolomonsKingdomRefusalRow {
  readonly meaning: string
  readonly sig: string
  readonly standing: SolomonsKingdomStanding
  readonly supplier: string | null
  readonly host: string | null
  readonly code: string
}

export interface SolomonsKingdomContentState {
  readonly admitted: Admitted
  readonly foes: readonly { readonly sig: string; readonly foe: FoeMember }[]
  readonly tunes: readonly { readonly sig: string; readonly tune: TuneMember }[]
  /** Every member that read, family by family in admission order, each by signature. */
  readonly rows: readonly SolomonsKingdomMemberRow[]
  readonly refused: readonly SolomonsKingdomRefusalRow[]
  readonly network: 'none' | 'partial' | 'done'
}

export interface SolomonsKingdomContentOptions {
  /** The hosts to read; the hive's own shelf when left out. */
  readonly zones?: () => Promise<readonly string[]>
  /** How hosts are read; the live reads when left out. */
  readonly io?: OfferedReadIo
  /** The participant's own members; none in this version. */
  readonly store?: ContentStore
  /** Reads a room text; the Tower room reader when left out. */
  readonly readRoom?: (text: string, admitted: TowerAdmitted) => TowerRoomReading
  /** True when an offered room's route replays; the route check when left out. */
  readonly prove?: (room: TowerRoom) => boolean
  /** True when a tune's score reads; the tune reader when left out. */
  readonly tuneReads?: (text: string) => boolean
  /** Keeps bytes and answers the signature they were kept under; the hive's store when left out. */
  readonly keep?: (bytes: Uint8Array) => Promise<string | null>
  /** Bytes the hive already holds; the hive's store when left out. */
  readonly held?: (sig: string) => Promise<Uint8Array | null>
}

/** The order members are admitted in: each family may lean on those before it. */
const ADMISSION_ORDER = [FOE_MEANING, ITEM_MEANING, TUNE_MEANING, TOWER_WORLD_MEANING, TOWER_ROOM_MEANING] as const
/** Offered rooms whose routes are replayed in one gather, per world. */
const ROUTE_ATTEMPTS_PER_WORLD = 32
const STORE_KEY = '@hypercomb.social/Store'

const EMPTY_ADMITTED: Admitted = Object.freeze({ worlds: Object.freeze([]), rooms: Object.freeze([]), items: Object.freeze([]) })
const EMPTY_STATE: SolomonsKingdomContentState = Object.freeze({
  admitted: EMPTY_ADMITTED, foes: Object.freeze([]), tunes: Object.freeze([]), rows: Object.freeze([]), refused: Object.freeze([]), network: 'none',
})

const encoder = new TextEncoder()
const exact = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
const signatureOf = (bytes: Uint8Array): Promise<string> => SignatureService.sign(exact(bytes))
const textOf = (bytes: Uint8Array): string | null => {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes) } catch { return null }
}

/** A shipped text, and the supplier that handed it over. */
interface Shipped { readonly text: string; readonly bytes: Uint8Array; readonly sig: string; readonly supplier: string; readonly builtIn: boolean }

type Answers = {
  readonly foes: ContentAnswer<FoeMember>
  readonly items: ContentAnswer<ItemMember>
  readonly tunes: ContentAnswer<TuneMember>
  readonly worlds: ContentAnswer<TowerWorldMember>
  readonly rooms: ContentAnswer<TowerRoom>
}

/** Dispatches 'change' when what is admitted changes, or when a supplier or switch did and the next start reads again. */
export class SolomonsKingdomContent extends EventTarget {
  readonly #registry: SolomonsKingdomPartsRegistry
  readonly #parts: PartsSwitch
  readonly #options: SolomonsKingdomContentOptions
  /** Every member text admitted this session, by signature: what `hold` keeps. */
  readonly #texts = new Map<string, string>()
  /** Offered rooms whose routes were replayed, by text. */
  readonly #proven = new Map<string, boolean>()
  #run: { readonly first: Promise<SolomonsKingdomContentState>; readonly full: Promise<SolomonsKingdomContentState> } | null = null
  #state: SolomonsKingdomContentState = EMPTY_STATE
  readonly #stale = (): void => { this.#run = null; this.dispatchEvent(new CustomEvent('change')) }

  constructor(registry: SolomonsKingdomPartsRegistry = solomonsKingdomParts, parts: PartsSwitch = NOTHING_OFF, options: SolomonsKingdomContentOptions = {}) {
    super()
    this.#registry = registry
    this.#parts = parts
    this.#options = options
    registry.addEventListener('change', this.#stale)
    parts.addEventListener('change', this.#stale)
  }

  get registry(): SolomonsKingdomPartsRegistry { return this.#registry }
  get parts(): PartsSwitch { return this.#parts }
  /** The last answer that landed: empty until the first does. */
  get state(): SolomonsKingdomContentState { return this.#state }

  /** Gathers once: `first` from this hive alone, `full` once the hosts have answered. */
  start(): { readonly first: Promise<Admitted>; readonly full: Promise<Admitted> } {
    const run = this.gather()
    return { first: run.first.then(state => state.admitted), full: run.full.then(state => state.admitted) }
  }

  /** As `start`, with everything the look view shows. The same gather until a supplier or switch changes. */
  gather(): { readonly first: Promise<SolomonsKingdomContentState>; readonly full: Promise<SolomonsKingdomContentState> } {
    if (this.#run) return this.#run
    const run = this.#gather()
    this.#run = run
    void run.first.then(state => { if (this.#run === run) this.#state = state })
    void run.full.then(state => {
      if (this.#run !== run) return
      this.#state = state
      // `full` landed: every family may have changed, so the change names them all.
      this.dispatchEvent(new CustomEvent('change', { detail: { meanings: ADMISSION_ORDER } }))
    })
    return run
  }

  /** A member's text, when one was admitted this session. */
  text(sig: string): string | null { return this.#texts.get(sig) ?? null }

  /**
   * Keeps the members a run names, so a resume reads them even after their
   * supplier or host is gone. Only those named, never a list; nothing in a
   * visitor hive. Answers how many were kept. Never throws.
   */
  async hold(sigs: readonly string[]): Promise<number> {
    if ((globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ === true) return 0
    const keep = this.#options.keep ?? storeKeep
    let kept = 0
    for (const sig of new Set(sigs)) {
      const text = this.#texts.get(sig)
      if (text === undefined) continue
      const answer = await keep(encoder.encode(text)).catch(() => null)
      if (answer === sig) kept++
    }
    return kept
  }

  /** A member's text by signature: from this session, else from the hive's store when the bytes hash to it. */
  async recall(sig: string): Promise<string | null> {
    const known = this.#texts.get(sig)
    if (known !== undefined) return known
    const bytes = await (this.#options.held ?? storeHeld)(sig).catch(() => null)
    if (!bytes || await signatureOf(bytes) !== sig) return null
    return textOf(bytes)
  }

  /** Stops listening to the registry and the switch. */
  dispose(): void {
    this.#registry.removeEventListener('change', this.#stale)
    this.#parts.removeEventListener('change', this.#stale)
  }

  #gather(): { first: Promise<SolomonsKingdomContentState>; full: Promise<SolomonsKingdomContentState> } {
    const shipped = this.#shipped()
    const off = new Map(ADMISSION_ORDER.map(meaning => [meaning, this.#parts.off(meaning)] as const))
    const first = shipped.then(supplied => this.#admit(supplied, off, null))
    const full = first.then(async () => {
      const zones = await (this.#options.zones ?? contentZones)().catch(() => [] as readonly string[])
      return this.#admit(await shipped, off, { zones, io: memoizedOfferedReadIo(this.#options.io) })
    })
    return { first, full }
  }

  /** Every supplier's texts, signed, each kept from the first supplier that handed it over. */
  async #shipped(): Promise<{ readonly texts: readonly Shipped[]; readonly refused: readonly SolomonsKingdomRefusalRow[] }> {
    // The built-in supplier first: its copy wins when two suppliers hand over the same text.
    // Then by name, so which pack a shared text is shown under never depends on the order they were added in.
    const suppliers = [...this.#registry.suppliers()].sort((a, b) =>
      Number(b.standing === 'built-in') - Number(a.standing === 'built-in') || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    const loaded = await Promise.all(suppliers.map(supplier => supplier.load().catch(() => [] as readonly string[])))
    const texts: Shipped[] = []
    const refused: SolomonsKingdomRefusalRow[] = []
    const seen = new Set<string>()
    for (const [at, supplier] of suppliers.entries()) {
      const builtIn = supplier.standing === 'built-in'
      for (const text of loaded[at] ?? []) {
        if (typeof text !== 'string') continue
        const bytes = encoder.encode(text)
        const sig = await signatureOf(bytes)
        if (seen.has(sig)) continue
        seen.add(sig)
        texts.push({ text, bytes, sig, supplier: supplier.name, builtIn })
      }
    }
    const kept: Shipped[] = []
    for (const one of texts) {
      const meaning = memberMeaningOf(one.text) ?? ''
      const standing: SolomonsKingdomStanding = one.builtIn ? 'built-in' : 'pack'
      if (!(ADMISSION_ORDER as readonly string[]).includes(meaning)) {
        refused.push({ meaning, sig: one.sig, standing, supplier: one.supplier, host: null, code: 'wrong-key' })
        continue
      }
      if (!one.builtIn && persistedId(one.text, meaning)) {
        refused.push({ meaning, sig: one.sig, standing, supplier: one.supplier, host: null, code: 'id-taken' })
        continue
      }
      kept.push(one)
    }
    return { texts: kept, refused }
  }

  async #admit(
    supplied: { readonly texts: readonly Shipped[]; readonly refused: readonly SolomonsKingdomRefusalRow[] },
    off: ReadonlyMap<string, ReadonlySet<string>>,
    hosts: { readonly zones: readonly string[]; readonly io: OfferedReadIo } | null,
  ): Promise<SolomonsKingdomContentState> {
    const bySupplier = new Map(supplied.texts.map(one => [one.sig, one] as const))
    const gather = async <T>(family: ContentFamily<T>): Promise<ContentAnswer<T>> => {
      const run = gatherContent(family, {
        shipped: supplied.texts.filter(one => memberMeaningOf(one.text) === family.meaning).map(one => one.bytes),
        zones: hosts?.zones ?? [],
        off: off.get(family.meaning) ?? new Set<string>(),
        ...(hosts ? { io: hosts.io } : {}),
        ...(this.#options.store ? { store: this.#options.store } : {}),
      })
      return hosts ? run.full : run.first
    }

    const foes = await gather(memberFamily<FoeMember>(FOE_MEANING, PERSISTED_FOE_IDS))
    const items = await gather(memberFamily<ItemMember>(ITEM_MEANING, PERSISTED_ITEM_IDS))
    const tuneReads = this.#options.tuneReads ?? ((text: string) => readTune(text) !== null)
    const tunes = await gather(memberFamily<TuneMember>(TUNE_MEANING, null, tune => (tuneReads(tune.text) ? null : 'bad-text')))
    const worlds = await gather(memberFamily<TowerWorldMember>(TOWER_WORLD_MEANING, null))
    const foeById = new Map(foes.members.map(member => [member.value.id, member.value] as const))
    const itemById = new Map(items.members.map(member => [member.value.id, member.value] as const))
    const lookup: TowerAdmitted = { foe: id => foeById.get(id) ?? null, item: id => itemById.get(id) ?? null }
    const rooms = await gather(this.#roomFamily(lookup))
    const answers: Answers = { foes, items, tunes, worlds, rooms }

    const standingOf = (sig: string, source: ContentSource): SolomonsKingdomStanding =>
      source === 'shipped' ? (bySupplier.get(sig)?.builtIn ? 'built-in' : 'pack') : source
    const rows: SolomonsKingdomMemberRow[] = []
    const refused: SolomonsKingdomRefusalRow[] = [...supplied.refused]
    for (const answer of [answers.foes, answers.items, answers.tunes, answers.worlds, answers.rooms] as readonly ContentAnswer<{ id: string }>[]) {
      for (const [list, on] of [[answer.members, true], [answer.off, false]] as const) {
        for (const member of list) {
          const shipped = bySupplier.get(member.sig)
          rows.push({
            meaning: answer.meaning, sig: member.sig, id: member.value.id, standing: standingOf(member.sig, member.source),
            supplier: member.source === 'shipped' ? shipped?.supplier ?? null : null, hosts: member.hosts, on,
          })
          const text = on ? shipped?.text ?? textOf(member.bytes) : null
          if (text !== null) this.#texts.set(member.sig, text)
        }
      }
      for (const refusal of answer.refused) {
        refused.push({
          meaning: answer.meaning, sig: refusal.sig, standing: standingOf(refusal.sig, refusal.source),
          supplier: refusal.source === 'shipped' ? bySupplier.get(refusal.sig)?.supplier ?? null : null, host: refusal.host, code: refusal.code,
        })
      }
    }

    return {
      admitted: {
        worlds: worlds.members.map(member => ({ sig: member.sig, world: member.value })),
        rooms: rooms.members.map(member => ({ sig: member.sig, room: member.value })),
        items: items.members.map(member => ({ sig: member.sig, item: member.value })),
      },
      foes: foes.members.map(member => ({ sig: member.sig, foe: member.value })),
      tunes: tunes.members.map(member => ({ sig: member.sig, tune: member.value })),
      rows,
      refused: refused.sort((a, b) => familyRank(a.meaning) - familyRank(b.meaning) || (a.sig < b.sig ? -1 : a.sig > b.sig ? 1 : 0)),
      network: hosts && hosts.zones.length > 0 ? 'done' : 'none',
    }
  }

  /** Rooms read against the admitted foes and items; an offered room replays its route, at most so many a world. */
  #roomFamily(lookup: TowerAdmitted): ContentFamily<TowerRoom> {
    const readRoom = this.#options.readRoom ?? readTowerRoom
    const prove = this.#options.prove ?? ((room: TowerRoom) => checkRoute(room).ok)
    const attempts = new Map<string, number>()
    return {
      meaning: TOWER_ROOM_MEANING,
      maxBytes: MEMBER_LIMITS[TOWER_ROOM_MEANING],
      read: (bytes, source) => {
        const text = textOf(bytes)
        if (text === null) return { ok: false, code: 'bad-text' }
        const reading = readRoom(text, lookup)
        if (!reading.ok) return { ok: false, code: reading.code }
        if (source === 'offered') {
          // Every offered room of a world counts toward the cap, remembered or
          // not, so the same lowest-signature rooms are the ones considered
          // whatever was gathered before.
          const tried = attempts.get(reading.room.world) ?? 0
          if (tried >= ROUTE_ATTEMPTS_PER_WORLD) return { ok: false, code: 'unproven' }
          attempts.set(reading.room.world, tried + 1)
          let proven = this.#proven.get(text)
          if (proven === undefined) {
            proven = safely(() => prove(reading.room))
            this.#proven.set(text, proven)
          }
          if (!proven) return { ok: false, code: 'unproven' }
        }
        return { ok: true, value: reading.room, closure: [] }
      },
      idOf: room => room.id,
    }
  }
}

/** Where a meaning stands in the admission order; an unknown one last. */
const familyRank = (meaning: string): number => {
  const at = (ADMISSION_ORDER as readonly string[]).indexOf(meaning)
  return at < 0 ? ADMISSION_ORDER.length : at
}

const safely = (check: () => boolean): boolean => {
  try { return check() === true } catch { return false }
}

/** A foe or item text that claims one of the engine's own kind words as its id. */
function persistedId(text: string, meaning: string): boolean {
  if (meaning !== FOE_MEANING && meaning !== ITEM_MEANING) return false
  const reading = readMember(text)
  if (!reading.ok) return false
  const id = (reading.value as { id: string }).id
  return (meaning === FOE_MEANING ? PERSISTED_FOE_IDS : PERSISTED_ITEM_IDS).has(id)
}

/** A family read by `readMember`: its own meaning only, the kind words kept for the built-in supplier. */
function memberFamily<T extends { readonly id: string }>(
  meaning: string,
  persisted: ReadonlySet<string> | null,
  check: (value: T) => string | null = () => null,
): ContentFamily<T> {
  return {
    meaning,
    maxBytes: MEMBER_LIMITS[meaning],
    read: (bytes, source) => {
      const text = textOf(bytes)
      if (text === null) return { ok: false, code: 'bad-text' }
      const reading = readMember(text)
      if (!reading.ok) return { ok: false, code: reading.code }
      if (reading.meaning !== meaning) return { ok: false, code: 'wrong-key' }
      const value = reading.value as unknown as T
      // Shipped texts from a pack were already refused the kind words; only the built-in supplier's remain.
      if (source !== 'shipped' && persisted?.has(value.id)) return { ok: false, code: 'id-taken' }
      const code = check(value)
      return code ? { ok: false, code } : { ok: true, value, closure: [] }
    },
    idOf: value => value.id,
  }
}

type StoreLike = {
  putResource?(blob: Blob, options?: { emit?: boolean }): Promise<string>
  getResourceLocal?(sig: string): Promise<Blob | null>
}

const storeKeep = async (bytes: Uint8Array): Promise<string | null> => {
  const store = get<StoreLike>(STORE_KEY)
  if (!store?.putResource) return null
  return store.putResource(new Blob([exact(bytes)], { type: 'text/plain' }), { emit: false })
}

const storeHeld = async (sig: string): Promise<Uint8Array | null> => {
  const blob = await get<StoreLike>(STORE_KEY)?.getResourceLocal?.(sig)
  return blob ? new Uint8Array(await blob.arrayBuffer()) : null
}
