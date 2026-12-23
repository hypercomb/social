// revolucionstyle.com/journal/flat/flat-journal-stills.ts
//
// THE CIGAR'S STILL AND THE PEN'S STILL, FOR THE FLAT PAGE (W3-R14,
// documentation/journal-traits-and-units.md 3.8 and 4). The page shows the
// artifacts themselves, never a drawing of its own: the cigar that stands
// beside the header and the pen that writes on the sheet, each as a picture
// the still-taker draws once (decor/kit/still.ts) on a stage of its own.
// AND THE STAMP'S (W3-R17): the stamp the flat page and the wall set out
// (journal/post/stamp-page.ts) wears the room's stamp's own still, role
// `press`, as its face; the pictures are held once for the session
// (`flatSessionStills`), whichever page asked first.
//
// WHICH ARTIFACT. Nothing here names one (kit/decor.ts D-38): the page asks
// for a ROLE (the thing beside the header, the tool), the mount finds the
// first word the view's registry answers to in that role, and the word is
// resolved on the entry's tile by the scene's own rule (kit/still.ts
// `stillParts`: the module the filling tile names, else the package's, with
// the tile's own settings). A tile that put another cigar in the cigar's
// place is pictured with that one.
//
// WHAT IT READS. The entry as the page shows it, read only: its own fields
// under their names (the cigar's record by signature), its answers by aspect
// word, and the chosen cigar's vitola and wrapper under the words its record
// keeps them by (cigar/cigar-record.ts). A still is drawn before a record
// read by signature arrives (kit/still.ts "what it is lent"), so the cigar
// is handed its shape and its leaf as words, and the picture is of the cigar
// that was chosen. As in the room, the record wins over a seal's answer
// under the same word: it is the cigar itself.
//
// WHEN, AND WHEN NOT. Asked for once the page is drawn, one at a time (the
// still-taker queues them, and waits behind any scene that holds them), at
// the tier the room's setup is made at (the top tier, where it names none).
// The cigar is asked for only once the entry's cigar is known: a sheet with
// no cigar shows none (the mount asks nothing for it). NEVER WHERE THE ROOM'S
// OWN SETUP ANSWERS THE LOW TIER: nothing is drawn in the background there
// (the rule of decor/scene/seams/still.ts), so the page keeps its stand-ins
// and asks nothing again for the session.
// Never load-bearing: until a picture comes, or where none can be drawn, the
// page draws its stand-in from the shared parts (the cigar's one outline,
// the house bands; the pen's mark). A shell that cannot draw at all (no WebGL,
// a renderer that fails) is not asked again for the session. NOTHING IS
// KEPT: a picture is held for the session as an object URL, by what it is a
// picture of, and is never written to the store, so no resource and no
// layer is minted behind the page's back, and a visitor's page may show the
// artifacts too. The stage is brought only when a picture is first asked
// for (a dynamic import): a page that never asks never loads it.
//
// The flat page itself stays pure DOM: it is handed the pictures as URLs.

import type { DecorRegistry, DecorValue } from '../../decor/kit/decor.js'
import type { DecorDraft } from '../../decor/kit/scene.js'
import type { StillOptions, StillPart, StillWanted, WallStillResult } from '../../decor/kit/still.js'
import type { DecorStageSetup } from '../../decor/stage/decor-stage.js'
import type { JournalFields } from '../entry/journal-store.js'
import type { FlatCigar } from './flat-journal-model.js'

/** What the page shows a picture of: the cigar beside the header, the pen, the stamp's face. */
export type FlatStillOf = 'cigar' | 'pen' | 'stamp'
/** The pictures the page has: an image URL for each it has one of. */
export type FlatStillPictures = Readonly<Partial<Record<FlatStillOf, string>>>

/** The role each picture is of (kit/decor.ts `DecorRole`). */
export const FLAT_STILL_ROLES: Readonly<Record<FlatStillOf, 'beside-header' | 'tool' | 'press'>> = Object.freeze({ cigar: 'beside-header', pen: 'tool', stamp: 'press' })

/** Where a part is laid on its card, as parts of the card: its middle, and how wide. */
export interface FlatStillLay { readonly x: number; readonly y: number; readonly width: number }

/**
 * The card each is drawn on, in CSS pixels, in the shape of the box the page
 * lays it in. The pen is given the card, drawn smaller only where anything
 * of it would be cut. The cigar is LAID (`lay`): a lit cigar's ash and smoke
 * are cut by any card's edge, and the still-taker shrinks a part its card
 * cuts, so left to the card the cigar would be a crumb beside its own ash.
 * Laid, it is never refitted (kit/still.ts): it is drawn larger than the
 * card, so its head, its band and its leaf fill the card from the left edge
 * to the ember near the right one, and the ash runs off that edge, where the
 * page lets it fade (flat-journal-style.ts): what the header shows is the
 * cigar, not its ash.
 */
export const FLAT_STILL_CARD: Readonly<Record<FlatStillOf, { readonly width: number; readonly height: number; readonly lay?: FlatStillLay }>> = Object.freeze({
  cigar: Object.freeze({ width: 360, height: 108, lay: Object.freeze({ x: 0.4, y: 0.42, width: 1.2 }) }),
  pen: Object.freeze({ width: 360, height: 180, lay: Object.freeze({ x: 0.57, y: 0.44, width: 1.15 }) }),
  // The stamp's face: the box the page's stamp stands in when it wears one (6 by 2.75 rem). The room's stamp is
  // drawn as it rests, lying in front of its card turned down, its wax stick beside it; it is LAID so the stamp,
  // its die and its wax fill the box and only the card's blank foot shows behind them: the card's own words
  // (who can read it, as the still took it at rest) are left above the box, so the face never says a reach the
  // entry does not stand at.
  stamp: Object.freeze({ width: 96, height: 44, lay: Object.freeze({ x: 0.5, y: -0.364, width: 0.6 }) }),
})

/** The registry, as far as a picture asks of it. */
export type FlatStillRegistry = Pick<DecorRegistry, 'load' | 'named' | 'module' | 'setting'>

/** Everything a picture is made with. The hive's own stands in for what a spec leaves out. */
export interface FlatStillsIo {
  /** Whether this shell could draw one at all: a page with no WebGL is never asked. */
  can(): boolean
  /** The words resolved on the entry's tile (kit/still.ts `stillParts`). */
  parts(registry: FlatStillRegistry, at: readonly string[], wanted: readonly StillWanted[]): Promise<StillPart[]>
  /** What a stage is made with in the room the journal at `at` keeps. */
  setup(at: readonly string[], registry: FlatStillRegistry, parts: readonly StillPart[]): Promise<DecorStageSetup>
  /** Take the still (kit/still.ts `takeStill`). */
  take(setup: DecorStageSetup, parts: readonly StillPart[], options: StillOptions): Promise<WallStillResult>
  /** A picture's bytes as a URL the page can lay; null where none can be made. */
  url(bytes: Uint8Array): string | null
  /** Let a URL go. */
  revoke(url: string): void
}

/** What a picture is asked for with. */
export interface FlatStillAsk {
  readonly of: FlatStillOf
  /** The artifact's word, as the view's registry answers for its role. */
  readonly word: string
  /** The entry's tile. */
  readonly at: readonly string[]
  /** What the entry says now; null where there is no entry yet. */
  readonly fields: JournalFields | null
  /** The chosen cigar, as the page writes it on its band. */
  readonly cigar: FlatCigar | null
}

const HIVE: FlatStillsIo = {
  can: () => {
    const page = globalThis as { WebGL2RenderingContext?: unknown; WebGLRenderingContext?: unknown }
    return typeof page.WebGL2RenderingContext === 'function' || typeof page.WebGLRenderingContext === 'function'
  },
  parts: async (registry, at, wanted) => (await import('../../decor/kit/still.js')).stillParts(registry, at, wanted),
  setup: async (at, registry, parts) => {
    const [{ settingChoice }, { settingRoom }, p3d] = await Promise.all([
      import('../../decor/settings/pick/setting-choice.js'),
      import('../../decor/settings/pick/setting-rooms.js'),
      import('@pixi/3d'),
    ])
    return settingRoom(registry.setting(await settingChoice.read(at))).setup(p3d, parts.map(part => part.artifact))
  },
  take: async (setup, parts, options) => (await import('../../decor/kit/still.js')).takeStill(setup, parts, options),
  url: bytes => {
    try { return URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'image/png' })) } catch { return null }
  },
  revoke: url => { try { URL.revokeObjectURL(url) } catch { /* already gone */ } },
}

/** The record's own words for the cigar's shape and leaf (cigar/cigar-record.ts `CIGAR_RECORD_FIELDS`). */
const CIGAR_SAID = Object.freeze({ vitola: 'vitola', wrapper: 'wrapper' } as const)

/**
 * The entry as a picture reads it, read only: its own fields under their
 * names, its answers by aspect word, and the chosen cigar's shape and leaf
 * as its record says them (over a seal's answer, as the record wins in the
 * room). Pure.
 */
export function stillDraft(fields: JournalFields | null, cigar: FlatCigar | null): Pick<DecorDraft, 'read'> {
  const held = new Map<string, readonly DecorValue[]>()
  for (const [word, answers] of Object.entries(fields?.aspects ?? {})) held.set(word, Object.freeze([...answers]))
  for (const field of ['cigar', 'minutes', 'when'] as const) {
    const value = fields?.[field]
    if (typeof value === 'string' || typeof value === 'number') held.set(field, Object.freeze([value]))
  }
  for (const [said, word] of [[CIGAR_SAID.vitola, cigar?.vitola], [CIGAR_SAID.wrapper, cigar?.wrapper]] as const) {
    if (word) held.set(said, Object.freeze([word]))
  }
  return Object.freeze({ read: (word: string): readonly DecorValue[] => held.get(word) ?? [] })
}

/** What a picture is of, as it is held: the same ask, the same picture. */
export function stillKey(ask: FlatStillAsk): string {
  const place = ask.at.join('\u0001')
  if (ask.of !== 'cigar') return `${ask.of}\u0000${ask.word}\u0000${place}`
  return [ask.of, ask.word, place, ask.cigar?.vitola ?? '', ask.cigar?.wrapper ?? ''].join('\u0000')
}

/**
 * The pictures of one page, held for the session. `shown` answers at once
 * what is held; `ask` takes what is not, and says when it has come.
 */
export class FlatStills {
  #io: FlatStillsIo
  /** Pictures held, by what they are of (null: it could not be drawn). */
  #held = new Map<string, string | null>()
  #taking = new Map<string, Promise<string | null>>()
  /** The page cannot draw, or will not (the low tier): nothing is asked again this session. */
  #cannot = false
  #disposed = false

  constructor(io: Partial<FlatStillsIo> = {}) { this.#io = { ...HIVE, ...io } }

  /** Whether pictures are no longer asked for this session. */
  get stopped(): boolean {
    if (this.#cannot || this.#disposed) return true
    try { if (!this.#io.can()) this.#cannot = true } catch { this.#cannot = true }
    return this.#cannot
  }

  /** The picture held for this ask, if one is. */
  shown(ask: FlatStillAsk): string | null {
    return this.#held.get(stillKey(ask)) ?? null
  }

  /**
   * Take the picture for this ask unless it is held, being taken, or cannot
   * be. Answers its URL, or null. Never rejects.
   */
  ask(registry: FlatStillRegistry, ask: FlatStillAsk): Promise<string | null> {
    const key = stillKey(ask)
    if (this.#held.has(key)) return Promise.resolve(this.#held.get(key) ?? null)
    if (this.stopped) return Promise.resolve(null)
    const going = this.#taking.get(key)
    if (going) return going
    const work = this.#take(registry, ask).catch((): string | null => null).then(url => {
      this.#taking.delete(key)
      if (this.#disposed) { if (url) this.#io.revoke(url); return null }
      this.#held.set(key, url)
      return url
    })
    this.#taking.set(key, work)
    return work
  }

  async #take(registry: FlatStillRegistry, ask: FlatStillAsk): Promise<string | null> {
    const card = FLAT_STILL_CARD[ask.of]
    const spot = card.lay ? { x: card.lay.x * card.width, y: card.lay.y * card.height, width: card.lay.width * card.width } : null
    const parts = await this.#io.parts(registry, ask.at, [{ word: ask.word, ...(spot ? { spot } : {}) }])
    if (!parts.length || this.stopped) return null
    const setup = await this.#io.setup(ask.at, registry, parts)
    if (this.stopped) return null
    // Where the room's own setup answers the low tier, no picture is taken behind the page's back.
    if (setup.tier === 'low') { this.#cannot = true; return null }
    const taken = await this.#io.take(setup, parts, { width: card.width, height: card.height, ground: false, draft: stillDraft(ask.fields, ask.cigar) })
    if (!taken.ok) {
      if (taken.reason === 'webgl' || taken.reason === 'renderer') this.#cannot = true
      return null
    }
    return this.#io.url(taken.still.bytes)
  }

  /** Let every picture go. */
  dispose(): void {
    if (this.#disposed) return
    this.#disposed = true
    for (const url of this.#held.values()) if (url) this.#io.revoke(url)
    this.#held.clear()
  }
}

/** The artifacts' pictures, one set for the session: a picture is drawn once, however often a page is opened. */
let session: FlatStills | null = null
export const flatSessionStills = (): FlatStills => (session ??= new FlatStills())
