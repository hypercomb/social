// games/solomon/hive/catalog.ts
//
// The game's parts as the look view lists them: by family, each row with its
// name, note, where it came from, whether it is on, and a live painter. The
// one text source for a part: tooltips, the items table, the gain card and
// the look view all read `partText`, so a part has one description.
//
// Rows are what the content reader admitted (D25): the same members a climb
// is composed from, with the hosts that offered each and what was refused and
// why. Nothing is read here that the reader did not admit, so a pack member
// that claims a kind word never shows, nor gives a part a second text.
// Pictures are always painted live and never stored.

import { SignatureService } from '@hypercomb/core'
import { HERO_NAME } from '../identity.js'
import type { SolomonsKingdomContent, SolomonsKingdomContentState, SolomonsKingdomRefusalRow } from './content-pools.js'
import {
  readMember, type FoeMember, type ItemMember, type TowerWorldMember, type TuneMember,
} from '../parts/content-members.js'
import { FOE_MEANING, ITEM_MEANING, TOWER_ROOM_MEANING, TOWER_WORLD_MEANING, TUNE_MEANING } from '../parts/content-words.js'
import type { PartSupplier } from '../parts/parts-registry.js'
import { COMBAT_SKILLS, type BossWord, type CombatSkillId, type DangerWord, type LevelDef, type RoomRole } from '../rooms/room-format.js'
import { readTowerRoom, type TowerRoom } from '../rooms/tower-format.js'
import { attainmentById } from '../places/attainments.js'
import { BUILT_IN_FOES, BUILT_IN_ITEMS } from '../parts/built-ins.js'

export type PartFamily = 'hero' | 'foes' | 'bosses' | 'items' | 'charms' | 'keepsakes' | 'offers' | 'rooms' | 'worlds' | 'tunes' | 'refused'
export type PartSource = 'built-in' | 'pack' | 'own' | 'offered'

export interface CatalogRow {
  readonly id: string
  readonly family: PartFamily
  readonly name: string
  readonly note: string
  readonly source: PartSource
  /** Every host that offered it; empty for what this hive holds alone. */
  readonly hosts: readonly string[]
  readonly on: boolean
  /** False for a row with no switch of its own: the hero, a keepsake or a
   *  guardian (they come and go with their world or room), a refusal. */
  readonly switchable?: boolean
  draw(ctx: CanvasRenderingContext2D, size: number, time: number): void
  /** Tunes only: a play button. */
  play?(): void
}

/** A member refused whole, and why: the reader's refusal code. */
export interface CatalogRefusal {
  readonly meaning: string
  readonly sig: string
  readonly source: PartSource
  /** The supplier or host it came from. */
  readonly from: string | null
  readonly code: string
}

export interface CatalogFamily {
  readonly id: PartFamily
  readonly name: string
  readonly rows: readonly CatalogRow[]
}

/** Dispatches 'change' when a part comes, goes, or is switched. */
export interface GameCatalog extends EventTarget {
  families(): readonly CatalogFamily[]
  /** Present only where this side may switch a part. */
  toggle?(id: string, on: boolean): void
}

/** The painters the catalog draws its rows with, each by look word. */
export interface CatalogPainters {
  hero(ctx: CanvasRenderingContext2D, look: string, size: number, time: number): void
  foe(ctx: CanvasRenderingContext2D, look: string, size: number, time: number): void
  boss(ctx: CanvasRenderingContext2D, look: string, size: number, time: number): void
  item(ctx: CanvasRenderingContext2D, look: string, size: number, time: number): void
  /** A room's thumbnail; without it a room row draws a plain tile. */
  room?(ctx: CanvasRenderingContext2D, level: LevelDef, size: number): void
  /** A tune's note strip, from its member text. */
  tune?(ctx: CanvasRenderingContext2D, text: string, size: number, time: number): void
  /** A world's swatch, by its look word. */
  world?(ctx: CanvasRenderingContext2D, look: string, size: number, time: number): void
}

/** What else the catalog may use: how to sign a member, and how to play a tune. */
export interface CatalogServices {
  readonly sign?: (bytes: ArrayBuffer) => Promise<string>
  readonly play?: (tune: TuneMember) => void
}

/** A part's one description. */
export interface PartText { readonly name: string; readonly note: string }

// ── the one text table ──────────────────────────────────────────────────

/** The parts the traveller holds that no member carries: the wand she
 *  always has and the embers it throws. Everything else held (the key, the
 *  glints, the dials) is a member, and reads that member's text. A member
 *  that names one of these ids would give the part a second description,
 *  which the catalog spec refuses. */
export const HELD_PART_TEXT: Readonly<Record<string, PartText>> = Object.freeze({
  wand: { name: 'Lantern-wand', note: 'Lays a stone into empty air, or lifts one back out. Press Z.' },
  embers: { name: 'Embers', note: 'Thrown from the lantern with X. An ember jar adds more.' },
})

/** The game's own members, for a part asked about before any catalog has read them. */
const BUILT_IN_TEXTS = new Map<string, PartText & { readonly look: string }>(
  [...BUILT_IN_FOES, ...BUILT_IN_ITEMS].map(member => [member.id, { name: member.name, note: member.note, look: member.look }]),
)

function charmNote({ counter, count }: NonNullable<ItemMember['charm']>): string {
  const rooms = count === 1 ? 'room' : 'rooms'
  const foes = count === 1 ? 'foe' : 'foes'
  switch (counter) {
    case 'clean': return `Clear ${count} ${rooms} without taking a hit.`
    case 'wick': return `Clear ${count} ${rooms} with at least half the candle left.`
    case 'deep': return `Uncover ${count} deep ${count === 1 ? 'find' : 'finds'}.`
    case 'crush': return `Crush ${count} ${foes}.`
    case 'drop': return `Defeat ${count} ${foes} by dropping them.`
  }
}

const HERO_ID = 'wren'
const HERO_TEXT: PartText = { name: HERO_NAME, note: 'The newest wright on Hexmere. Her lantern-wand lays a stone into empty air and lifts it back out.' }

/** Text read from members, by part id. Filled as catalogs read their rows. */
const memberTexts = new Map<string, PartText & { readonly look: string }>()

/** A part's name and note, the one description it has; null for an id no
 *  table knows yet. Members come first: the game's own built-ins, then those
 *  a catalog has read (admission refuses any other member that reuses a
 *  built-in id, `id-taken`, so the order only matters to a stale read),
 *  then the hero, then the held parts, then the skills (whose words live with their
 *  attainments). */
export function partText(id: string): PartText | null {
  const member = BUILT_IN_TEXTS.get(id) ?? memberTexts.get(id)
  if (member) return { name: member.name, note: member.note }
  if (id === HERO_ID) return HERO_TEXT
  const held = HELD_PART_TEXT[id]
  if (held) return held
  if ((COMBAT_SKILLS as readonly string[]).includes(id)) {
    const skill = attainmentById(`skill:${id as CombatSkillId}`)
    if (skill) return { name: skill.title, note: skill.words }
  }
  return null
}

/** The look word a part is drawn with: its member's look, else its own id. */
export function partLook(id: string): string {
  return BUILT_IN_TEXTS.get(id)?.look ?? memberTexts.get(id)?.look ?? id
}

// ── words for the rows ──────────────────────────────────────────────────

const FAMILY_NAMES: Readonly<Record<PartFamily, string>> = {
  hero: 'Hero', foes: 'Foes', bosses: 'Guardians', items: 'Items', charms: 'Charms', keepsakes: 'Keepsakes',
  offers: 'Shop offers', rooms: 'Rooms', worlds: 'Worlds', tunes: 'Tunes', refused: 'Refused',
}
/** The order families are listed in. */
const FAMILY_ORDER: readonly PartFamily[] = ['hero', 'worlds', 'rooms', 'foes', 'bosses', 'items', 'charms', 'offers', 'keepsakes', 'tunes', 'refused']

/** Each member meaning as a word, for a refusal's name. */
const MEANING_WORDS: Readonly<Record<string, string>> = {
  [TOWER_WORLD_MEANING]: 'World', [TOWER_ROOM_MEANING]: 'Room', [FOE_MEANING]: 'Foe', [ITEM_MEANING]: 'Item', [TUNE_MEANING]: 'Tune',
}

/** What a refusal code means, for the codes a player meets most. */
const REFUSAL_WORDS: Readonly<Record<string, string>> = {
  'id-taken': 'its id is one the game keeps for its own',
  'wrong-key': 'it is not a part this game reads',
  'bad-text': 'its text does not read',
  unproven: 'its route did not replay',
}

export const BOSS_TEXT: Readonly<Record<BossWord, PartText>> = {
  taproot: { name: 'Old Taproot', note: 'A root bulb with knot-hole eyes, master of the Root Cellars.' },
  'kiln-mother': { name: 'Mother Kiln', note: 'A bottle kiln stoked white-hot, high on a plinth of stone.' },
  saltjaw: { name: 'Saltjaw', note: 'A hermit crab in a cracked jar, stranded when the tide runs low.' },
  mainspring: { name: 'The Mainspring', note: 'A coiled spring in a brass cage that winds itself tighter.' },
  weathercock: { name: 'The Weathercock', note: 'A tin cockerel that turns the wind on you. The last guardian.' },
}

const DANGER_NOTES: Readonly<Record<DangerWord, string>> = {
  roots: 'lifted root stone grows back',
  crumble: 'cracked stone gives way under weight',
  water: 'the tide rises and falls',
  dark: 'only your lantern lights the way',
  draught: 'gusts push anything in the air',
}

const ROLE_NAMES: Readonly<Record<RoomRole, string>> = {
  opener: 'Opening room', showcase: 'Showcase', pool: 'Pool room', boss: 'Guardian’s room', landing: 'Landing', vault: 'Vault',
}

/** A look word as words: `kiln-red-scarf` → `Kiln red scarf`. */
const lookName = (look: string): string => {
  const words = look.replace(/-/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** A plain tile, for a row with no painter of its own. */
function plainTile(ctx: CanvasRenderingContext2D, size: number): void {
  ctx.fillStyle = '#3a3448'
  ctx.fillRect(0, 0, size, size)
}

// ── the catalog ─────────────────────────────────────────────────────────

/** One admitted member as the catalog holds it. */
interface Entry {
  readonly meaning: string
  readonly sig: string
  readonly source: PartSource
  readonly hosts: readonly string[]
  /** Null for a member switched off whose text this side no longer has. */
  readonly value: TowerWorldMember | FoeMember | ItemMember | TuneMember | TowerRoom | null
  readonly id: string
}

const encoder = new TextEncoder()

class SolomonsKingdomCatalog extends EventTarget implements GameCatalog {
  readonly #content: SolomonsKingdomContent
  readonly #painters: CatalogPainters
  readonly #sign: (bytes: ArrayBuffer) => Promise<string>
  readonly #play: ((tune: TuneMember) => void) | undefined
  #entries: readonly Entry[] = []
  #refused: readonly CatalogRefusal[] = []
  #families: readonly CatalogFamily[] = []
  /** The ids whose text this catalog put in the one table, so a part that goes leaves no text behind. */
  #remembered = new Set<string>()
  #ready: Promise<void>
  #loads = 0
  readonly #onContent = (): void => { this.#ready = this.#load() }
  readonly #onParts = (): void => this.#build()
  toggle?: (id: string, on: boolean) => void

  constructor(content: SolomonsKingdomContent, painters: CatalogPainters, services: CatalogServices) {
    super()
    this.#content = content
    this.#painters = painters
    this.#sign = services.sign ?? (bytes => SignatureService.sign(bytes))
    this.#play = services.play
    const parts = content.parts
    if (parts.set) {
      this.toggle = (id, on) => {
        const entry = this.#find(id)
        if (entry) parts.set?.(entry.meaning, entry.sig, on)
      }
    }
    this.#ready = this.#load()
    content.addEventListener('change', this.#onContent)
    parts.addEventListener('change', this.#onParts)
  }

  /** Stops following the content and the parts switch: the catalog keeps the
   *  rows it has and never reloads. */
  dispose(): void {
    this.#content.removeEventListener('change', this.#onContent)
    this.#content.parts.removeEventListener('change', this.#onParts)
  }

  /** Settles once the rows asked for last are read, hosts included. */
  get ready(): Promise<void> { return this.#ready }

  families(): readonly CatalogFamily[] { return this.#families }

  /** Every member the content reader refused, with its code. */
  refusals(): readonly CatalogRefusal[] { return this.#refused }

  #find(id: string): Entry | undefined {
    return this.#entries.find(entry => entry.id === id)
  }

  /** Reads what this hive holds, then again once the hosts have answered. */
  async #load(): Promise<void> {
    const load = ++this.#loads
    const run = this.#content.gather()
    let supplied: Promise<ReadonlyMap<string, string>> | null = null
    const texts = (): Promise<ReadonlyMap<string, string>> => (supplied ??= this.#supplied())
    for (const stage of [run.first, run.full]) {
      const state = await stage.catch(() => null)
      if (!state || load !== this.#loads) continue
      const entries = await this.#read(state, texts)
      if (load !== this.#loads) return
      this.#entries = entries
      this.#refused = state.refused.map(refusalOf)
      this.#build()
    }
  }

  /** The members the reader admitted, each read from its admitted value, or
   *  from its text when it is switched off. */
  async #read(state: SolomonsKingdomContentState, texts: () => Promise<ReadonlyMap<string, string>>): Promise<Entry[]> {
    const values = new Map<string, Entry['value']>()
    for (const { sig, world } of state.admitted.worlds) values.set(sig, world)
    for (const { sig, room } of state.admitted.rooms) values.set(sig, room)
    for (const { sig, item } of state.admitted.items) values.set(sig, item)
    for (const { sig, foe } of state.foes) values.set(sig, foe)
    for (const { sig, tune } of state.tunes) values.set(sig, tune)
    const foes = new Map(state.foes.map(({ foe }) => [foe.id, foe] as const))
    const items = new Map(state.admitted.items.map(({ item }) => [item.id, item] as const))
    const admitted = { foe: (id: string) => foes.get(id) ?? null, item: (id: string) => items.get(id) ?? null }
    const entries: Entry[] = []
    for (const row of state.rows) {
      let value = values.get(row.sig) ?? null
      if (!value) {
        // Switched off: the reader keeps no text for it, so read it from its supplier.
        const text = this.#content.text(row.sig) ?? (await texts()).get(row.sig) ?? null
        value = text === null ? null : readValue(row.meaning, text, admitted)
      }
      entries.push({ meaning: row.meaning, sig: row.sig, source: row.standing, hosts: row.hosts, value, id: row.id })
    }
    return entries
  }

  /** Every supplier's texts by signature: only to read a member switched off. */
  async #supplied(): Promise<ReadonlyMap<string, string>> {
    const texts = new Map<string, string>()
    for (const supplier of this.#content.registry.suppliers()) {
      for (const text of await textsOf(supplier)) {
        try { texts.set(await this.#sign(encoder.encode(text).buffer as ArrayBuffer), text) } catch { /* left unread */ }
      }
    }
    return texts
  }

  #build(): void {
    const rows = new Map<PartFamily, CatalogRow[]>()
    const add = (row: CatalogRow): void => {
      const list = rows.get(row.family) ?? []
      if (list.some(known => known.id === row.id)) return
      list.push(row)
      rows.set(row.family, list)
    }
    const remembered = new Set<string>()
    const remember = (id: string, name: string, note: string, look: string): void => {
      memberTexts.set(id, { name, note, look })
      remembered.add(id)
    }
    const painters = this.#painters
    const fixed = { hosts: [] as readonly string[], switchable: false }
    add({ id: HERO_ID, family: 'hero', ...HERO_TEXT, source: 'built-in', on: true, ...fixed, draw: (ctx, size, time) => painters.hero(ctx, HERO_ID, size, time) })
    for (const entry of this.#entries) {
      const on = !this.#content.parts.off(entry.meaning).has(entry.sig)
      const base = { source: entry.source, hosts: entry.hosts, on }
      const part = { source: entry.source, hosts: entry.hosts, on, switchable: false }
      if (entry.value === null) {
        add({ id: entry.id, family: familyOfMeaning(entry.meaning), name: entry.id, note: 'Switched off; its words come back when it is on.', ...base,
          draw: (ctx, size) => plainTile(ctx, size) })
      } else if (entry.meaning === TOWER_WORLD_MEANING) {
        const world = entry.value as TowerWorldMember
        const note = `Storey ${world.storey}: ${DANGER_NOTES[world.danger] ?? 'a danger of its own'}.`
        remember(world.id, world.name, note, world.look)
        add({ id: world.id, family: 'worlds', name: world.name, note, ...base,
          draw: (ctx, size, time) => (painters.world ? painters.world(ctx, world.look, size, time) : plainTile(ctx, size)) })
        for (const piece of world.set.pieces) {
          const pieceNote = `One of the three pieces of the ${world.set.name}.`
          remember(piece.id, piece.name, pieceNote, piece.look)
          add({ id: piece.id, family: 'keepsakes', name: piece.name, note: pieceNote, ...part,
            draw: (ctx, size, time) => painters.item(ctx, piece.look, size, time) })
        }
        if (world.set.unlock.kind === 'look') {
          const look = world.set.unlock.id
          const lookNote = `A look for ${HERO_NAME}, kept once the ${world.set.name} is whole.`
          remember(look, lookName(look), lookNote, look)
          add({ id: look, family: 'hero', name: lookName(look), note: lookNote, ...part,
            draw: (ctx, size, time) => painters.hero(ctx, look, size, time) })
        }
      } else if (entry.meaning === FOE_MEANING) {
        const foe = entry.value as FoeMember
        remember(foe.id, foe.name, foe.note, foe.look)
        add({ id: foe.id, family: 'foes', name: foe.name, note: foe.note, ...base, draw: (ctx, size, time) => painters.foe(ctx, foe.look, size, time) })
      } else if (entry.meaning === ITEM_MEANING) {
        const item = entry.value as ItemMember
        remember(item.id, item.name, item.note, item.look)
        const family: PartFamily = item.charm ? 'charms' : item.offer ? 'offers' : 'items'
        const note = item.charm ? `${item.note} ${charmNote(item.charm)}` : item.note
        add({ id: item.id, family, name: item.name, note, ...base, draw: (ctx, size, time) => painters.item(ctx, item.look, size, time) })
      } else if (entry.meaning === TUNE_MEANING) {
        const tune = entry.value as TuneMember
        const play = this.#play
        add({ id: tune.id, family: 'tunes', name: tune.name, note: `Plays for ${tune.for}.`, ...base,
          draw: (ctx, size, time) => (painters.tune ? painters.tune(ctx, tune.text, size, time) : plainTile(ctx, size)),
          ...(play ? { play: () => play(tune) } : {}) })
      } else if (entry.meaning === TOWER_ROOM_MEANING) {
        const room = entry.value as TowerRoom
        const tier = room.tier ? ` · tier ${room.tier.toUpperCase()}` : ''
        add({ id: room.id, family: 'rooms', name: room.name, note: `${ROLE_NAMES[room.role] ?? room.role} in ${room.world}${tier}.`, ...base,
          draw: (ctx, size) => (painters.room ? painters.room(ctx, room.level, size) : plainTile(ctx, size)) })
        const boss = room.level.tower?.boss
        if (room.role === 'boss' && boss) {
          const text = BOSS_TEXT[boss.word]
          add({ id: boss.word, family: 'bosses', name: text.name, note: `${text.note} ${boss.hp} hits bring it down.`, ...part,
            draw: (ctx, size, time) => painters.boss(ctx, boss.word, size, time) })
        }
      }
    }
    for (const refusal of this.#refused) {
      add({
        id: `refused:${refusal.sig}`, family: 'refused', name: `${MEANING_WORDS[refusal.meaning] ?? 'Part'} from ${refusal.from ?? 'somewhere unknown'}`,
        note: `Refused (${refusal.code}): ${REFUSAL_WORDS[refusal.code] ?? 'the reader would not take it'}.`,
        source: refusal.source, hosts: [], on: false, switchable: false, draw: (ctx, size) => plainTile(ctx, size),
      })
    }
    // A part this catalog described before and no longer reads leaves no text behind.
    for (const id of this.#remembered) if (!remembered.has(id)) memberTexts.delete(id)
    this.#remembered = remembered
    this.#families = FAMILY_ORDER.filter(id => rows.has(id)).map(id => ({ id, name: FAMILY_NAMES[id], rows: rows.get(id)! }))
    this.dispatchEvent(new CustomEvent('change'))
  }
}

/** A member text read into its value; null when it does not read. */
function readValue(meaning: string, text: string, admitted: { foe(id: string): FoeMember | null; item(id: string): ItemMember | null }): Entry['value'] {
  if (meaning === TOWER_ROOM_MEANING) {
    const reading = readTowerRoom(text, admitted)
    return reading.ok ? reading.room : null
  }
  const reading = readMember(text)
  return reading.ok && reading.meaning === meaning ? reading.value as Entry['value'] : null
}

/** The family a member of `meaning` is listed in when it cannot be read. */
function familyOfMeaning(meaning: string): PartFamily {
  return meaning === FOE_MEANING ? 'foes' : meaning === TOWER_WORLD_MEANING ? 'worlds' : meaning === TOWER_ROOM_MEANING ? 'rooms'
    : meaning === TUNE_MEANING ? 'tunes' : 'items'
}

const refusalOf = (row: SolomonsKingdomRefusalRow): CatalogRefusal =>
  ({ meaning: row.meaning, sig: row.sig, source: row.standing, from: row.host ?? row.supplier, code: row.code })

async function textsOf(supplier: PartSupplier): Promise<readonly string[]> {
  try { return await supplier.load() } catch { return [] }
}

/** The catalog of the game's parts: what `content` admitted, from this
 *  hive's suppliers and the hosts it follows, drawn with `painters`. It
 *  reads once now, and again whenever the content says it changed. */
export function solomonsKingdomCatalog(
  content: SolomonsKingdomContent, painters: CatalogPainters, services: CatalogServices = {},
): GameCatalog & { readonly ready: Promise<void>; refusals(): readonly CatalogRefusal[]; dispose(): void } {
  return new SolomonsKingdomCatalog(content, painters, services)
}
