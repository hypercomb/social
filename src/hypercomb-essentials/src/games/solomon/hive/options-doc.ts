// games/solomon/hive/options-doc.ts
//
// The player's options: one participant document, read at room start and by
// the sound board. Every knob only makes a room easier than the solver's
// proof assumed (a candle burning at full rate), never harder. A field that
// cannot be read falls back to its default; nothing else is lost.

import { ParticipantDocument } from '../../../preferences/participant-document.js'
import type { RoomRules } from '../engine/types.js'
import type { TowerRunDoc } from '../places/tower-run.js'

export const OPTIONS_MEANING = 'solomon:options'

/** The slowest the candle may be set to burn, in percent of its full rate. */
export const BURN_MIN = 50
export const BURN_MAX = 100
/** The music and effects levels run 0..100. */
export const LEVEL_MAX = 100

export interface HexwrightOptions {
  readonly version: 1
  /** Draws the cell the wand will hit. Drawing only: no rule changes. */
  readonly aimAssist: boolean
  /** The dowsing hum and the wisp drift. */
  readonly dowsing: boolean
  /** The Hush's slow-time. */
  readonly hush: boolean
  /** Screen shake and flashes. */
  readonly motion: boolean
  /** One switch per charm id; an absent id is on. */
  readonly charms: Readonly<Record<string, boolean>>
  /** The candle's burn rate, 50..100 percent. */
  readonly burn: number
  /** 0..100. */
  readonly music: number
  /** 0..100. */
  readonly effects: number
}

export const DEFAULT_OPTIONS: HexwrightOptions = Object.freeze({
  version: 1,
  aimAssist: false,
  dowsing: true,
  hush: true,
  motion: true,
  charms: Object.freeze({}),
  burn: 100,
  music: 70,
  effects: 80,
})

const isRecord = (raw: unknown): raw is Record<string, unknown> => !!raw && typeof raw === 'object' && !Array.isArray(raw)
const flag = (raw: unknown, fallback: boolean): boolean => (typeof raw === 'boolean' ? raw : fallback)
const level = (raw: unknown, min: number, max: number, fallback: number): number =>
  typeof raw === 'number' && Number.isFinite(raw) && raw >= min && raw <= max ? raw : fallback

/** The options from whatever was stored: each field that cannot be read takes
 *  its value from `base` (the defaults, unless the first read says otherwise). */
export function readOptions(raw: unknown, base: HexwrightOptions = DEFAULT_OPTIONS): HexwrightOptions {
  if (!isRecord(raw) || raw['version'] !== 1) return base
  const charms: Record<string, boolean> = {}
  if (isRecord(raw['charms'])) {
    for (const [id, on] of Object.entries(raw['charms'])) if (typeof on === 'boolean') charms[id] = on
  }
  return {
    version: 1,
    aimAssist: flag(raw['aimAssist'], base.aimAssist),
    dowsing: flag(raw['dowsing'], base.dowsing),
    hush: flag(raw['hush'], base.hush),
    motion: flag(raw['motion'], base.motion),
    charms: isRecord(raw['charms']) ? charms : base.charms,
    burn: level(raw['burn'], BURN_MIN, BURN_MAX, base.burn),
    music: level(raw['music'], 0, LEVEL_MAX, base.music),
    effects: level(raw['effects'], 0, LEVEL_MAX, base.effects),
  }
}

/** Before anything is stored: shake and flashes start off for a player who
 *  asked their system for less motion. */
function firstOptions(): HexwrightOptions {
  const media = (globalThis as { matchMedia?: (query: string) => { matches: boolean } }).matchMedia
  let reduced = false
  try { reduced = !!media?.('(prefers-reduced-motion: reduce)').matches } catch { reduced = false }
  return reduced ? { ...DEFAULT_OPTIONS, motion: false } : DEFAULT_OPTIONS
}

let optionsDocument: ParticipantDocument<HexwrightOptions> | null = null

/** The one options document. Its value is read synchronously at room start. */
export function optionsDoc(): ParticipantDocument<HexwrightOptions> {
  if (optionsDocument) return optionsDocument
  const first = firstOptions()
  optionsDocument = new ParticipantDocument<HexwrightOptions>({
    meaning: OPTIONS_MEANING,
    keep: 'current',
    empty: first,
    parse: raw => readOptions(raw, first),
  })
  return optionsDocument
}

/** The rules a room plays by under these options. Each only eases the room:
 *  the candle burns at the chosen share of its full rate, and dowsing and the
 *  Hush's slow-time follow their switches. Aim assist is drawing only. The
 *  climb's own charms are applied by the Tower on top of these. */
export function rulesFrom(options: HexwrightOptions, _run: TowerRunDoc | null): Partial<RoomRules> {
  return { candleBurn: options.burn / BURN_MAX, dowsing: options.dowsing, hushSlow: options.hush }
}
