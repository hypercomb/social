// games/solomon/places/golden-trace.test.ts
//
// The golden trace helper: a chained hash of every public engine field after
// every fixed step, over a fixed list of rooms and scripted inputs. Captured
// once before the engine is restructured, then held: a red golden means the
// engine's behaviour changed. Out of the build and out of spec collection; the
// specs import it.

import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { assertFinite } from '../engine/finite.test.js'
import { Engine } from '../engine/engine.js'
import { SIM_DT } from '../engine/constants.js'
import type { Enemy } from '../engine/types.js'
import { fromAscii, type CombatSkillId, type LevelDef } from '../rooms/room-format.js'
import { BUILTIN_LEVELS, PRINCESS_ROOM } from '../rooms/classic-rooms.js'
import { ROOMS } from '../rooms/labyrinth-rooms.js'
import { SIDE_CAVERNS, SideCavernRun } from './side-cavern.js'

/** Every public engine field the trace reads, through the engine itself.
 *  `level` is left out: it never changes during play. */
export const TRACE_FIELDS = [
  'cols', 'rows', 'grid', 'player', 'facing', 'onGround', 'walking', 'ducking',
  'enemies', 'items', 'fairies', 'fireballs', 'shots', 'mirrors',
  'ammo', 'ammoCap', 'fairyCount', 'doorOpen', 'sealCount', 'zodiacHeld', 'wingsHeld', 'pageTime', 'pageSpace',
  'life', 'lives', 'score', 'state',
  'conjureFlash', 'hurtFlash', 'smashFlash', 'smashCell', 'fireFlash', 'pickupFlash', 'pickupCell',
  'playerAnim', 'jumpFlash', 'landFlash', 'landVy', 'coyote', 'jumpBuffer',
  'killFlash', 'killCell', 'killCause', 'shotFlash', 'shotCell', 'spawnFlash', 'spawnCell',
  'secretFlash', 'secretCell', 'revealFlash', 'revealCell',
  'resonanceFlash', 'resonanceCell', 'resonanceT', 'resonanceHot',
  'kit', 'weapon', 'spell', 'hushEnabled', 'battle', 'mercy', 'hushRest', 'strikeCd', 'spellCd',
  'wardT', 'stillT', 'holdT', 'sling',
  'hushFlash', 'hushCell', 'duelFlash', 'hushEnd', 'strikeFlash', 'staggerFlash', 'staggerCell',
  'parryFlash', 'wardFlash', 'emberFlash', 'emberCell', 'batFlash', 'clangFlash', 'catchFlash',
  'gotFlash', 'gotId', 'gotKind', 'hurtCount', 'input',
] as const

/** Steps per scripted run: 20 seconds. */
export const SCRIPT_TICKS = 1200
/** A checkpoint (the saved snapshot folded in) every second of play. */
export const CHECKPOINT_TICKS = 60
/** The scripted inputs a run is made of. */
export const SCRIPTS = ['a', 'b', 'c'] as const
/** How long one scripted input is held, in steps. */
const HOLD_MIN = 15
const HOLD_SPAN = 46

const FNV_OFFSET = 0x811c9dc5
const FNV_PRIME = 0x01000193

/** FNV-1a 32 over a string's UTF-16 code units, low byte first. */
export function fnvText(text: string, seed = FNV_OFFSET): number {
  let h = seed
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i)
    h = Math.imul(h ^ (unit & 0xff), FNV_PRIME) >>> 0
    h = Math.imul(h ^ (unit >>> 8), FNV_PRIME) >>> 0
  }
  return h
}

export const hex8 = (h: number): string => h.toString(16).padStart(8, '0')

/** A small seeded generator for the scripts, so no draw ever comes from the engine. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const TAG = { number: 1, false: 2, true: 3, string: 4, null: 5, undefined: 6, array: 7, object: 8, bytes: 9, set: 10, enemy: 11 } as const

/** The chained trace: input bits and every traced field, step after step. */
export class Trace {
  #h = FNV_OFFSET
  readonly #view = new DataView(new ArrayBuffer(8))
  readonly checkpoints: string[] = []
  ticks = 0

  get hash(): string { return hex8(this.#h) }

  #byte(b: number): void { this.#h = Math.imul(this.#h ^ (b & 0xff), FNV_PRIME) >>> 0 }

  #number(n: number): void {
    this.#view.setFloat64(0, n)
    for (let i = 0; i < 8; i++) this.#byte(this.#view.getUint8(i))
  }

  #text(s: string): void {
    this.#number(s.length)
    for (let i = 0; i < s.length; i++) { const u = s.charCodeAt(i); this.#byte(u); this.#byte(u >>> 8) }
  }

  #value(v: unknown, enemies: Map<object, number>, inEnemyList: boolean): void {
    if (v === null) { this.#byte(TAG.null); return }
    if (v === undefined) { this.#byte(TAG.undefined); return }
    if (typeof v === 'number') { this.#byte(TAG.number); this.#number(v); return }
    if (typeof v === 'boolean') { this.#byte(v ? TAG.true : TAG.false); return }
    if (typeof v === 'string') { this.#byte(TAG.string); this.#text(v); return }
    if (v instanceof Uint8Array) { this.#byte(TAG.bytes); this.#number(v.length); for (const b of v) this.#byte(b); return }
    if (v instanceof Set) {
      this.#byte(TAG.set); this.#number(v.size)
      for (const member of v) this.#number(enemies.get(member as object) ?? -1)
      return
    }
    if (Array.isArray(v)) {
      this.#byte(TAG.array); this.#number(v.length)
      for (const e of v) this.#value(e, enemies, false)
      return
    }
    if (typeof v === 'object') {
      const index = enemies.get(v)
      if (index !== undefined && !inEnemyList) { this.#byte(TAG.enemy); this.#number(index); return }
      const record = v as Record<string, unknown>
      const keys = Object.keys(record).sort()
      this.#byte(TAG.object); this.#number(keys.length)
      for (const key of keys) { this.#text(key); this.#value(record[key], enemies, false) }
      return
    }
    throw new Error(`The golden trace cannot read a ${typeof v}`)
  }

  /** Folds one step: its input bits, then every traced field. Call after the step. */
  fold(engine: Engine, bits: number): void {
    this.#number(bits)
    const enemies = new Map<object, number>(engine.enemies.map((e: Enemy, i: number) => [e, i]))
    const fields = engine as unknown as Record<string, unknown>
    for (const name of TRACE_FIELDS) {
      this.#text(name)
      if (name === 'enemies') {
        this.#byte(TAG.array); this.#number(engine.enemies.length)
        for (const e of engine.enemies) this.#value(e, enemies, true)
      } else this.#value(fields[name], enemies, false)
    }
    this.ticks++
    if (this.ticks % CHECKPOINT_TICKS === 0) this.checkpoint(engine)
  }

  /** Checks every number in the world is finite, then folds the saved
   *  snapshot's exact text and records the chain. */
  checkpoint(engine: Engine): void {
    assertFinite(engine.world, `checkpoint after ${this.ticks} steps`)
    this.#number(fnvText(JSON.stringify(engine.exportState())))
    this.checkpoints.push(this.hash)
  }

  /** The stored form: every checkpoint; the last one closes the run. */
  result(): string[] { return [...this.checkpoints] }
}

// ── input scripts ─────────────────────────────────────────────

export const INPUT_BIT = { left: 1, right: 2, down: 4, jump: 8 } as const

/** One scripted choice: what is held, and the one action made as it starts. */
interface Choice {
  readonly hold: Partial<Record<keyof typeof INPUT_BIT, boolean>>
  readonly act?: 'cast' | 'fire' | 'strike' | 'spell' | 'interact' | 'next-weapon' | 'next-spell'
}

const ACT_BIT = { cast: 16, fire: 32, strike: 64, spell: 128, interact: 256, 'next-weapon': 512, 'next-spell': 1024 } as const

export const ALPHABET: readonly Choice[] = [
  { hold: {} },
  { hold: { left: true } },
  { hold: { right: true } },
  { hold: { left: true, jump: true } },
  { hold: { right: true, jump: true } },
  { hold: { jump: true } },
  { hold: { down: true } },
  { hold: {}, act: 'cast' },
  { hold: {}, act: 'fire' },
  { hold: { down: true }, act: 'cast' },
  { hold: {}, act: 'strike' },
  { hold: {}, act: 'spell' },
  { hold: {}, act: 'interact' },
  { hold: {}, act: 'next-weapon' },
  { hold: {}, act: 'next-spell' },
  { hold: { down: true }, act: 'fire' },
]

function act(engine: Engine, action: NonNullable<Choice['act']>): void {
  if (action === 'cast') engine.cast()
  else if (action === 'fire') engine.fireball()
  else if (action === 'strike') engine.strike()
  else if (action === 'spell') engine.castSpell()
  else if (action === 'interact') engine.interact()
  else if (action === 'next-weapon') engine.nextWeapon()
  else engine.nextSpell()
}

/** A room that has stopped (won or out of lives) starts over, as the shells do. */
function restartIfStopped(engine: Engine): void {
  if (engine.state === 'gameover') { engine.lives = 3; engine.spawn() }
  else if (engine.state !== 'playing') engine.spawn()
}

/** Drives one scripted run. `host` returns the engine and takes one step. */
export function runScript(name: string, script: string, host: { engine(): Engine; step(): void },
  onStep?: (engine: Engine, tick: number) => void): Trace {
  const random = mulberry32(fnvText(`${name}#${script}`))
  const trace = new Trace()
  let left = 0
  let choice: Choice = ALPHABET[0]!
  for (let tick = 1; tick <= SCRIPT_TICKS; tick++) {
    let engine = host.engine()
    let bits = 0
    if (left <= 0) {
      restartIfStopped(engine)
      choice = ALPHABET[Math.floor(random() * ALPHABET.length)]!
      left = HOLD_MIN + Math.floor(random() * HOLD_SPAN)
      if (choice.act) { act(engine, choice.act); bits |= ACT_BIT[choice.act] }
    }
    left--
    Object.assign(engine.input, { left: false, right: false, down: false, jump: false }, choice.hold)
    for (const key of Object.keys(choice.hold) as (keyof typeof INPUT_BIT)[]) bits |= INPUT_BIT[key]
    host.step()
    engine = host.engine()
    trace.fold(engine, bits)
    onStep?.(engine, tick)
  }
  trace.checkpoint(host.engine())
  return trace
}

// ── the rooms ────────────────────────────────────────────────

const FULL_KIT: readonly CombatSkillId[] = ['stand', 'ward', 'sickle', 'ember', 'sling', 'hold']

/** A pen: a small walled room with a platform, a key and the cast for one test. */
function pen(name: string, middle: string, high = '#..................#'): LevelDef {
  return fromAscii(name, [
    '####################',
    '#D.................#',
    high,
    '#..........BBB.....#',
    '#..................#',
    '#....BB........K...#',
    middle,
    '####################',
  ])
}

interface Room { readonly name: string; readonly level: () => LevelDef; readonly kit?: boolean }

/** One pen per foe kind, a mirror pen, a secrets pen and four pens for the
 *  close fight (one learns the stance, three start with the whole kit). */
export const PENS: readonly Room[] = [
  { name: 'pen:goblin', level: () => pen('pen-goblin', '#..P........g..BB..#') },
  { name: 'pen:gargoil', level: () => pen('pen-gargoil', '#..P........r..BB..#') },
  { name: 'pen:dragon', level: () => pen('pen-dragon', '#..P........a..BB..#') },
  { name: 'pen:saramandor', level: () => pen('pen-saramandor', '#..P........s..BB..#') },
  { name: 'pen:ghost', level: () => pen('pen-ghost', '#..P...........BB..#', '#..........h.......#') },
  { name: 'pen:neul', level: () => pen('pen-neul', '#..P...........BB..#', '#.........l........#') },
  { name: 'pen:sparkball', level: () => pen('pen-sparkball', '#..P...........BB..#', '#.......k..........#') },
  { name: 'pen:demonhead', level: () => pen('pen-demonhead', '#..P...........BB..#', '#.........o........#') },
  { name: 'pen:panel', level: () => pen('pen-panel', '#..P...........BB..#', '#.................n#') },
  { name: 'pen:mirror', level: () => pen('pen-mirror', '#..P...........BB..#', '#.....M.......m....#') },
  {
    name: 'pen:secrets', level: () => {
      const level = fromAscii('pen-secrets', [
        '####################',
        '#D.................#',
        '#..b...........u...#',
        '#..........BBB.....#',
        '#...Z..W.....T..Y..#',
        '#....BB........K...#',
        '#..P...f./.t.+.@...#',
        '####################',
      ], { hidden: [{ col: 12, row: 3, kind: 'jar' }] })
      level.items.push({ col: 7, row: 2, kind: 'jewel', hidden: true, secret: true })
      level.items.push({ col: 10, row: 5, kind: 'treasure', hidden: true, secret: true, deep: true })
      return level
    },
  },
  { name: 'pen:hush', level: () => pen('pen-hush', '#..P..A.....g..BB..#') },
  { name: 'pen:hush-kit-1', kit: true, level: () => pen('pen-hush-kit-1', '#..P.V.S...g.r.BB..#') },
  { name: 'pen:hush-kit-2', kit: true, level: () => pen('pen-hush-kit-2', '#..P.E.Q......aBB..#', '#..........l.......#') },
  {
    name: 'pen:hush-kit-3', kit: true, level: () => fromAscii('pen-hush-kit-3', [
      '####################',
      '#D.................#',
      '#.........h........#',
      '#..........BBB.....#',
      '#..................#',
      '#....BB........K...#',
      '#..P.H.S...s...BB..#',
      '####################',
    ], { barriers: [{ col: 9, row: 6, needs: 'sling' }] }),
  },
]

function copyLevel(level: LevelDef): LevelDef {
  return {
    ...level, tiles: [...level.tiles], player: { ...level.player }, door: { ...level.door },
    enemies: level.enemies.map(e => ({ ...e })), items: level.items.map(i => ({ ...i })), mirrors: level.mirrors.map(m => ({ ...m })),
  }
}

/** A plain room host: one engine, one fixed step. */
export function engineHost(level: LevelDef, kit = false): { engine(): Engine; step(): void } {
  const engine = new Engine(level)
  if (kit) {
    engine.kit.push(...FULL_KIT)
    engine.weapon = 'sickle'
    engine.spell = 'ward'
    engine.applyBarriers()
  }
  return { engine: () => engine, step: () => engine.update(SIM_DT) }
}

export interface Scenario { readonly name: string; host(): { engine(): Engine; step(): void } }

/** Every scenario the golden file holds, apart from the two that live in other specs. */
export function scenarios(): Scenario[] {
  const out: Scenario[] = []
  const add = (room: string, host: () => { engine(): Engine; step(): void }): void => {
    for (const script of SCRIPTS) out.push({ name: `${room}#${script}`, host })
  }
  for (const p of PENS) add(p.name, () => engineHost(p.level(), p.kit))
  for (const room of ROOMS) add(`room:${room.id}`, () => engineHost({ ...copyLevel(room.level), interconnected: true }))
  for (const cavern of SIDE_CAVERNS) add(`cavern:${cavern.id}`, () => {
    const run = new SideCavernRun(cavern)
    return { engine: () => run.engine, step: () => { run.step(SIM_DT) } }
  })
  BUILTIN_LEVELS.forEach((level, index) => add(`level:${index}`, () => engineHost(copyLevel(level))))
  add('level:princess', () => engineHost(copyLevel(PRINCESS_ROOM)))
  return out
}

/** The scenario name's room and script. */
export function splitName(name: string): { room: string; script: string } {
  const at = name.lastIndexOf('#')
  return { room: name.slice(0, at), script: name.slice(at + 1) }
}

/** Golden entries other specs fold: the playthrough route and the close-fight determinism case. */
export const FOLDED_ELSEWHERE = ['labyrinth-playthrough', 'battle-determinism'] as const

// ── the golden file ──────────────────────────────────────────

/** True while capturing: `GOLDEN_WRITE=1`, only in a commit that says why. */
export const GOLDEN_WRITE = process.env['GOLDEN_WRITE'] === '1'

/** The committed golden file, beside this helper. */
const GOLDEN_PATH = join(dirname(fileURLToPath(import.meta.url)), 'golden-traces.json')
/** Every golden entry, or none before the first capture. */
export function readGolden(): Record<string, string[]> {
  try { return JSON.parse(readFileSync(GOLDEN_PATH, 'utf8')) as Record<string, string[]> } catch { return {} }
}

/** Writes entries into the golden file, keeping every other entry, keys sorted. */
export function writeGolden(entries: Record<string, string[]>): void {
  const all = { ...readGolden(), ...entries }
  const lines = Object.keys(all).sort().map(key => `  ${JSON.stringify(key)}: ${JSON.stringify(all[key])}`)
  writeFileSync(GOLDEN_PATH, `{\n${lines.join(',\n')}\n}\n`)
}
