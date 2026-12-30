// games/solomon/shell/tower-runtime.ts
//
// The Tower as a place on the path: five worlds of ten rooms each, climbed
// from its foot. The landing room plays three parts: the foot (where a climb
// begins or resumes, and where the lectern starts one over), the landing
// between worlds (Quill and his plinths), and the summit (where the Keeper is
// met). Rooms are played on the game's own engine; this runtime counts what
// happens in them through the pure rules of `places/tower-run.ts` and keeps
// the climb in its save slot's record at room starts, landings, purchases,
// Vault exits and the climb's end, never per frame.

import { LIFE_DRAIN, SIM_DT, TILE } from '../engine/constants.js'
import { Engine } from '../engine/engine.js'
import { RELICS, RELIC_IDS } from '../rooms/room-format.js'
import type { RoomEvent } from '../engine/events.js'
import { STAR_CHART_RESONANCE_CELLS, TOWER_EMBER_CAP, WISPS_PER_LIFE_TOWER } from '../engine/rules-constants.js'
import type { RoomRules } from '../engine/types.js'
import type { MoveInput } from '../places/chamber.js'
import type { PlaceSeed, StorySeat } from '../places/place.js'
import {
  COMPOSE_WAIT_MS, KEY_FINDER_CELLS, SUMMIT_SECONDS, TALLY_SECONDS, VAULT_CANDLE, VAULT_GLINTS_KEPT, WAX_DROP_SHARE, WORLD_CLEAR_BONUS,
} from '../places/tower-numbers.js'
import {
  NO_TOWER_RUN, afterTowerRoom, buyTowerOffer, clearTowerWorld, countTowerSkill, endTowerRun, findTowerGlint, findTowerPiece, firstTowerSlot,
  newTowerRun, readTowerRunDoc, spendTowerHeld, startTowerRoom, towerHeldFor, towerRoomStats, towerWallet, winTowerRoom,
  type TowerCharm, type TowerCharmRule, type TowerRunDoc,
} from '../places/tower-run.js'
import { BRICK, CRACKED, WALL, cloneTowerLevel, type Cell, type CombatSkillId, type LevelDef, type SpellKind, type WeaponKind } from '../rooms/room-format.js'
import { TOWER_STOREYS, drawTowerRun, keptVaultGlints, redrawSlot, type AdmittedSet, type TowerPlan } from '../rooms/tower-draw.js'
import { readTowerRoom, type TowerRoom } from '../rooms/tower-format.js'
import { HELD_H, heldBoxes, type HeldBox } from '../art/hud.js'
import { Renderer } from '../art/renderer.js'
import { rulesFrom, type SolomonsKingdomOptions } from '../hive/options-doc.js'
import {
  keepTowerBest, keepTowerKeepsakes, keepTowerRun, whenTowerDocRead, type bestDoc, type keepsakesDoc, type runDoc,
} from '../hive/tower-docs.js'
import type { SolomonsKingdomContent } from '../hive/content-pools.js'
import type { PartsSwitch } from '../parts/parts-switch.js'
import { soundOfEvent } from '../sound/sound-board.js'
import { readTuneMember } from '../sound/tune-member.js'
import { BUILT_IN_TUNES } from '../sound/tunes.js'
import { heldItems, mountHeldRow, watchHeldStrip, type HeldItem, type HeldRow } from './held-items.js'
import { HeldTooltip } from './held-tooltip.js'
import { VEIL_ZOOM, veilGridPicture, type VeilDirection, type VeilLeg, type VeilRgb } from './place-veil.js'
import type { PlaceRuntime, RuntimeArrival, RuntimeShell } from './place-runtimes.js'
import { FixedStep } from './fixed-step.js'

/** The Tower's records. */
export interface TowerDocs {
  /** The climb kept in one save slot. */
  run(slot: number): ReturnType<typeof runDoc>
  best(): ReturnType<typeof bestDoc>
  keepsakes(): ReturnType<typeof keepsakesDoc>
}

/** What the shell hands the Tower. */
export interface TowerServices {
  readonly docs: TowerDocs
  /** The content a climb is composed from. */
  readonly content: SolomonsKingdomContent
  /** Which members are switched off. */
  readonly parts: PartsSwitch
  /** The participant's game options as they stand now. */
  readonly options: () => SolomonsKingdomOptions
  /** Plays one sound word at a strength (1 is as made). */
  readonly sound: (word: string, strength?: number) => void
  /** A member's signature: SHA-256 of its bytes. */
  readonly sign: (bytes: ArrayBuffer) => Promise<string>
  /** The save slot in use; slot 1 when absent. */
  readonly slot?: () => number
  /** A fresh 32-bit seed; from the platform's random source when absent. */
  readonly seed?: () => number
  /** Plays a tune's score text, or stops the music on null; silent when absent. */
  readonly music?: (text: string | null) => void
  /** The overlay's one held-items tooltip; the Tower makes its own when absent. */
  readonly tooltip?: HeldTooltip
}

/** Said at the door when the Tower has no landing to stand on. */
export const TOWER_NOT_BUILT = 'The tower is not built yet.'
/** Said at the foot until the slot's climb has been read. */
export const TOWER_READING = 'Still reading your climb…'
/** Said at the stair when no world of the Tower can be climbed. */
export const TOWER_NO_WORLD = 'No world of the Tower has its rooms yet.'
/** Said on the card when a room of a kept climb could not be read. */
export const TOWER_ROOM_REDRAWN = 'A room of this climb could not be read, so another room takes its place.'
/** Said on the card when a room of a kept climb could not be read and no other room can take its place. */
export const TOWER_ROOM_SKIPPED = 'A room of this climb could not be read, and no other room can take its place, so the climb goes on past it.'

/** The cues the Tower's music answers, beside each world's own. */
const FOOT_CUE = 'solomons-kingdom-tower'
const SHOP_CUE = 'shop'
const BOSS_CUE = 'boss'
const VAULT_CUE = 'vault'
const VICTORY_CUE = 'victory'
const DEFEAT_CUE = 'defeat'

/** Where the climb stands on screen. */
export type TowerScene = 'foot' | 'room' | 'landing' | 'vault' | 'summit'

/** Every signature a climb's plan names, so the hive keeps the bytes of each:
 *  its rooms, its worlds, the shop's offers, the charms it may earn, and the
 *  landing and Vault rooms it stands in. */
export function towerHeldSignatures(plan: TowerPlan, admitted: AdmittedSet): string[] {
  const sigs = new Set<string>()
  for (const storey of plan.storeys) {
    if (storey.world) sigs.add(storey.world)
    for (const sig of storey.slots) if (sig !== null) sigs.add(sig)
  }
  for (const shelf of plan.shop) for (const sig of shelf) sigs.add(sig)
  for (const { sig, item } of admitted.items) if (item.charm) sigs.add(sig)
  for (const { sig, room } of admitted.rooms) if (room.role === 'landing' || room.role === 'vault') sigs.add(sig)
  return [...sigs]
}

/** Seconds as m:ss. */
const SECONDS_A_MINUTE = 60
const SECONDS_DIGITS = 2
const clockText = (seconds: number): string => {
  const whole = Math.max(0, Math.ceil(seconds))
  return `${Math.floor(whole / SECONDS_A_MINUTE)}:${String(whole % SECONDS_A_MINUTE).padStart(SECONDS_DIGITS, '0')}`
}

/** The rules every Tower room plays by, under the participant's own. */
const TOWER_PLAY_RULES: Readonly<Partial<RoomRules>> = Object.freeze({
  foeRules: 'tower', headBump: 'lift', wispsPerLife: WISPS_PER_LIFE_TOWER, emberCap: TOWER_EMBER_CAP,
})
/** The window onto a room, in world units, and the canvas's backing scale cap. */
const VIEW_W = 16 * TILE
const VIEW_H = 12 * TILE
const DPR_MAX = 2
/** How near a plinth, Quill or the lectern Wren must stand to use it, in cells. */
const REACH_CELLS = 1
/** What the runtime draws over a room: the plinths' prices, a shut stair, a near key, the tally. */
const GLINT_COLOUR = '#ffd166'
const MARK_COLOUR = 'rgba(243,234,216,0.85)'
const SHUT_COLOUR = 'rgba(20,16,24,0.8)'
const LABEL_FONT = '600 9px system-ui, sans-serif'
const TALLY_FONT = '700 14px system-ui, sans-serif'
const STONE: VeilRgb = [88, 72, 60], CLAY: VeilRgb = [196, 118, 44], AIR: VeilRgb = [22, 18, 28]

const sameCell = (a: Cell | null | undefined, b: Cell | null | undefined): boolean => !!a && !!b && a.col === b.col && a.row === b.row
const near = (a: Cell, b: Cell | null | undefined): boolean => !!b && Math.abs(a.col - b.col) <= REACH_CELLS && Math.abs(a.row - b.row) <= REACH_CELLS
const randomSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0]!

/** A level the runtime may change (glints taken, an arch closed) without touching the admitted room. */
function playLevel(level: LevelDef): LevelDef {
  return {
    ...level, tiles: [...level.tiles], enemies: level.enemies.map(enemy => ({ ...enemy })), items: level.items.map(item => ({ ...item })),
    mirrors: level.mirrors.map(mirror => ({ ...mirror })), ...(level.tower ? { tower: cloneTowerLevel(level.tower) } : {}),
  }
}

/** The charm rules the admitted items carry. */
function charmRules(admitted: AdmittedSet): TowerCharmRule[] {
  return admitted.items.flatMap(({ item }) => item.charm ? [{ id: item.id, effect: item.charm.effect, counter: item.charm.counter, count: item.charm.count }] : [])
}

export class TowerRuntime implements PlaceRuntime {
  readonly place = 'solomons-kingdom-tower'
  readonly host: HTMLElement
  readonly #shell: RuntimeShell
  readonly #services: TowerServices
  readonly #root: HTMLDivElement
  readonly #canvas: HTMLCanvasElement
  readonly #renderer: Renderer | null
  readonly #ctx: CanvasRenderingContext2D | null
  readonly #clock = new FixedStep()
  #fitKey = ''
  #scale = 1
  #time = 0
  #jumpHeld = false

  #admitted: AdmittedSet | null = null
  #full: AdmittedSet | null = null
  #landing: TowerRoom | null = null
  #vault: TowerRoom | null = null
  #rules: TowerCharmRule[] = []

  #scene: TowerScene = 'foot'
  #run: TowerRunDoc | null = null
  #engine: Engine | null = null
  #room: { readonly sig: string; readonly room: TowerRoom; readonly world: number; readonly slot: number; level: LevelDef } | null = null
  /** The room's engine, waiting while Wren is in the Vault. */
  #waiting: Engine | null = null
  /** The room's glints still to take, kept while Wren is in the Vault. */
  #roomGlints: Cell[] = []
  #lifeStart = 0
  #hurt = false
  #gloves = 0
  #glints: Cell[] = []
  #archOpen = false
  #composing = false
  #saidReading = false
  /** The stair refused a climb (no world has its rooms); it asks again only once Wren steps off it. */
  #stairRefused = false
  /** A won room's count-up: the wax bonus shown, then what comes next. */
  #tally: { t: number; readonly wax: number; readonly then: () => void } | null = null
  /** Seconds at the summit since its card closed. */
  #summitTime = 0
  /** Bumped whenever the climb moves on, so an answer that comes late is dropped. */
  #entry = 0
  /** Wren has walked out of the Tower; nothing more happens until it is shown again. */
  #left = false
  readonly #cards: string[] = []
  #dialog: HTMLElement | null = null
  #unhydrated: (() => void) | null = null
  /** A star chart carried out of a won room: every later room of that climb's world hums wider. */
  #starChart: { readonly seed: number; readonly world: number } | null = null
  /** The climb's glints found when Wren went into the Vault. */
  #vaultFrom = 0
  /** The score text playing now, or null for none. */
  #tuneText: string | null = null

  /** What Wren holds: the strip under the room and the list a screen reader reads. */
  #held: readonly HeldItem[] = []
  #heldBoxes: readonly HeldBox[] = []
  readonly #tooltip: HeldTooltip
  /** The tooltip this runtime made itself, the only one it disposes. */
  readonly #ownTooltip: HeldTooltip | null
  readonly #heldRow: HeldRow
  readonly #unwatch: () => void

  constructor(host: HTMLElement, shell: RuntimeShell, services: TowerServices) {
    this.host = host
    this.#shell = shell
    this.#services = services
    this.#root = document.createElement('div')
    this.#root.className = 'sol-tower'
    this.#root.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:#0c0a10;overflow:hidden'
    this.#canvas = document.createElement('canvas')
    this.#canvas.setAttribute('role', 'img')
    this.#canvas.setAttribute('aria-label', 'The Tower. Walk and jump with the arrows; Z lays and lifts stone; E uses what Wren stands by.')
    this.#root.append(this.#canvas)
    host.append(this.#root)
    this.#ownTooltip = services.tooltip ? null : new HeldTooltip(this.#root)
    this.#tooltip = services.tooltip ?? this.#ownTooltip!
    this.#heldRow = mountHeldRow(this.#root, { tooltip: this.#tooltip, visuallyHidden: true })
    this.#unwatch = watchHeldStrip(this.#canvas, {
      items: () => this.#held,
      boxes: () => this.#heldBoxes,
      toStrip: (x, y) => {
        const rect = this.#canvas.getBoundingClientRect()
        if (rect.width <= 0) return null
        const unit = rect.width / VIEW_W
        return { x: (x - rect.left) / unit, y: (y - rect.top) / unit }
      },
      toClient: box => {
        const rect = this.#canvas.getBoundingClientRect()
        const unit = rect.width / VIEW_W
        return new DOMRect(rect.left + box.x * unit, rect.top + box.y * unit, box.w * unit, box.h * unit)
      },
    }, this.#tooltip)
    let ctx: CanvasRenderingContext2D | null = null
    try { ctx = this.#canvas.getContext('2d') } catch { ctx = null }
    this.#ctx = ctx
    this.#renderer = ctx ? new Renderer(ctx) : null
  }

  get shell(): RuntimeShell { return this.#shell }
  get services(): TowerServices { return this.#services }
  /** Where the climb stands on screen. */
  get scene(): TowerScene { return this.#scene }
  /** The room or landing under way. */
  get engine(): Engine | null { return this.#engine }
  /** The climb as it stands now, or null at a foot with no climb. */
  get run(): TowerRunDoc | null { return this.#run }
  /** The words on the card being shown, or null. */
  get card(): string | null { return this.#dialog?.dataset['text'] ?? null }
  /** Whether the stair at the foot is open: the slot's climb has been read and nothing is being composed. */
  get stairOpen(): boolean { return this.#runDoc().hydrated && !this.#composing }
  /** The glints still to take where Wren is. */
  get glints(): readonly Cell[] { return this.#glints }
  /** A won room's wax bonus while it counts up, else null. */
  get tally(): number | null { return this.#tally?.wax ?? null }
  /** What the held strip shows, left to right. */
  get held(): readonly HeldItem[] { return this.#held }
  /** The words at the right of the held strip: where the climb stands. */
  get heldLabel(): string {
    const run = this.#run, engine = this.#engine
    if (this.#scene === 'room' && this.#room && run) {
      const slots = run.plan.storeys[this.#room.world]?.slots ?? []
      const count = slots.filter(sig => sig !== null).length
      const at = slots.slice(0, this.#room.slot + 1).filter(sig => sig !== null).length
      return `${this.#worldName(this.#room.world)} · ${at} / ${count}`
    }
    if (this.#scene === 'landing' && run) return `Landing · ${towerWallet(run)} glints`
    if (this.#scene === 'vault') return `Vault · ${clockText((engine?.life ?? 0) / LIFE_DRAIN)}`
    if (this.#scene === 'summit') return 'The summit'
    return 'The Tower'
  }
  /** The key a Key Whistle makes glow: the key's cell while Wren is near it, else null. */
  get keyGlow(): Cell | null {
    const engine = this.#engine, run = this.#run
    if (this.#scene !== 'room' || !engine || !run || !towerHeldFor(run, run.phase.world, 'key-finder')) return null
    const at = this.#cellOf(engine)
    const key = engine.items.find(item => item.kind === 'key' && !item.taken)
    return key && Math.max(Math.abs(key.col - at.col), Math.abs(key.row - at.row)) <= KEY_FINDER_CELLS ? { col: key.col, row: key.row } : null
  }

  // ── opening ─────────────────────────────────────────────────────────────

  prepare(_seat: StorySeat, cancelled: () => boolean): true | string | Promise<true | string> {
    // No supplier at all: no landing can come, and the door says so at once.
    if (![...this.#services.content.registry.suppliers()].length) return TOWER_NOT_BUILT
    return this.#prepare(cancelled)
  }

  async #prepare(cancelled: () => boolean): Promise<true | string> {
    const content = this.#services.content.start()
    void content.full.then(admitted => { this.#full = admitted }, () => undefined)
    const admitted = await content.first.catch(() => null)
    if (cancelled()) return true
    const landing = admitted?.rooms.find(entry => entry.room.role === 'landing')?.room ?? null
    if (!admitted || !landing) return TOWER_NOT_BUILT
    this.#admitted = admitted
    this.#landing = landing
    this.#vault = admitted.rooms.find(entry => entry.room.role === 'vault')?.room ?? null
    this.#rules = charmRules(admitted)
    return true
  }

  canResume(): boolean { return !!this.#landing }

  show(_arrival: RuntimeArrival): void {
    this.host.hidden = false
    this.#left = false
    this.#dropCards()
    this.#toFoot()
  }

  hide(): void {
    this.host.hidden = true
    this.release()
    // A card left waiting would come back over a Tower Wren is no longer in.
    this.#dropCards()
    this.#playTune(null)
  }

  /** Lets go of the jump held on Space. */
  release(): void { this.#jumpHeld = false }

  /** Takes away the card shown and every card waiting behind it. */
  #dropCards(): void {
    this.#dialog?.remove()
    this.#dialog = null
    this.#cards.length = 0
  }

  // ── the clock ───────────────────────────────────────────────────────────

  update(dt: number, input: MoveInput): void {
    this.#time += dt
    const engine = this.#engine
    if (this.#tally && !this.#dialog) this.#tallyStep(dt)
    else if (engine && !this.#dialog) {
      engine.input.left = input.left
      engine.input.right = input.right
      engine.input.down = input.down
      engine.input.jump = input.up || this.#jumpHeld
      this.#clock.advance(dt, () => { if (this.#engine === engine && !this.#dialog && !this.#tally) this.#step(engine) })
    } else this.#clock.restart()
    if (this.#scene === 'summit' && !this.#dialog) {
      this.#summitTime += dt
      if (this.#summitTime >= SUMMIT_SECONDS) this.#toFoot()
    }
    this.#refreshHeld()
    this.#draw()
  }

  /** Runs one fixed step of whatever is under way. Specs call `update`. */
  #step(engine: Engine): void {
    engine.update(SIM_DT)
    const events = engine.drainEvents()
    if (this.#scene === 'room') this.#roomStep(engine, events)
    else if (this.#scene === 'vault') this.#vaultStep(engine)
    else this.#restStep(engine)
  }

  #tallyStep(dt: number): void {
    const tally = this.#tally!
    tally.t += dt
    this.#clock.restart()
    if (tally.t < TALLY_SECONDS) return
    this.#tally = null
    tally.then()
  }

  #refreshHeld(): void {
    const items = heldItems(this.#engine, null, this.#run, this.#services.options(), this.#services.parts)
    this.#held = items
    this.#heldBoxes = heldBoxes(items, VIEW_W, VIEW_H)
    this.#heldRow.update(items)
  }

  // ── the foot, the landing and the summit ────────────────────────────────

  #runDoc(): ReturnType<typeof runDoc> { return this.#services.docs.run(this.#services.slot?.() ?? 1) }

  #admittedSet(): AdmittedSet { return this.#full ?? this.#admitted! }

  #worldName(world: number): string {
    const sig = this.#run?.plan.storeys[world]?.world
    const member = sig ? (this.#full ?? this.#admitted)?.worlds.find(entry => entry.sig === sig)?.world : undefined
    return member?.name ?? `Storey ${world + 1}`
  }

  #restLevel(scene: 'foot' | 'landing' | 'summit'): LevelDef {
    const level = playLevel(this.#landing!.level)
    // The stair is never the engine's door: the runtime climbs it. At the
    // summit the freed Keeper stands where Quill stood.
    level.interconnected = true
    if (scene === 'foot' && level.tower) level.tower.marks.trader = null
    return level
  }

  #toFoot(): void {
    this.#unhydrated?.()
    this.#unhydrated = null
    this.#entry++
    this.#scene = 'foot'
    this.#room = null
    this.#waiting = null
    this.#tally = null
    this.#glints = []
    this.#roomGlints = []
    this.#engine = this.#landing ? this.#engineFor(this.#restLevel('foot'), { candleBurn: 0 }) : null
    this.#clock.restart()
    this.#playTune(this.#tuneFor(FOOT_CUE))
    const doc = this.#runDoc()
    this.#run = readTowerRunDoc(doc.value)
    this.#saidReading = this.#stairRefused = false
    if (!doc.hydrated) {
      const read = (): void => { if (this.#scene === 'foot') this.#run = readTowerRunDoc(doc.value) }
      doc.addEventListener('hydrated', read, { once: true })
      this.#unhydrated = () => doc.removeEventListener('hydrated', read)
    }
  }

  #restStep(engine: Engine): void {
    const level = engine.level
    const at = this.#cellOf(engine)
    if (engine.rectOverlapsCell(engine.player, level.door.col, level.door.row)) this.#stair()
    else this.#saidReading = this.#stairRefused = false
    // The way out leaves the Tower from its foot, and comes down from the summit; at a landing it is not there.
    const exit = level.tower?.marks.exit
    if (!exit || !sameCell(at, exit) || this.#left) return
    if (this.#scene === 'summit') { this.#toFoot(); return }
    if (this.#scene !== 'foot') return
    this.#left = true
    this.#playTune(null)
    this.#shell.leave(this.place, 'foot')
  }

  /** Wren walks into the stair. */
  #stair(): void {
    if (this.#scene === 'summit') return
    if (this.#scene === 'landing') { this.#enterStorey(this.#run!.phase.world); return }
    if (!this.stairOpen) {
      if (!this.#saidReading) { this.#saidReading = true; this.#shell.message(TOWER_READING) }
      return
    }
    if (this.#stairRefused) return
    void this.#climb()
  }

  /** At the foot: resume the slot's climb, or begin a new one. Either way the
   *  climb waits, at most COMPOSE_WAIT_MS, for the content it may be made of. */
  async #climb(): Promise<void> {
    if (this.#composing) return
    this.#composing = true
    const entry = this.#entry
    try {
      const kept = readTowerRunDoc(this.#runDoc().value)
      if (kept?.active) {
        await this.#composed()
        if (entry !== this.#entry) return
        this.#run = kept
        if (kept.phase.kind === 'landing') this.#toLanding(kept.phase.world)
        else this.#enterRoom(kept.phase.world, kept.phase.slot)
        return
      }
      const keepsakes = this.#services.docs.keepsakes()
      const [network] = await Promise.all([this.#composed(), this.#within(whenTowerDocRead(keepsakes))])
      if (entry !== this.#entry) return
      const admitted = this.#admittedSet()
      const seed = (this.#services.seed ?? randomSeed)() >>> 0
      const plan = drawTowerRun(seed, admitted, { sets: new Set(keepsakes.hydrated ? keepsakes.value.sets : []) })
      const run = newTowerRun(seed, plan, network)
      if (!run) {
        this.#stairRefused = true
        this.#shell.message(TOWER_NO_WORLD)
        return
      }
      this.#run = run
      this.#starChart = null
      void this.#services.content.hold(towerHeldSignatures(plan, admitted))
      void keepTowerBest(this.#services.docs.best(), stored => ({ ...stored, runs: stored.runs + 1 }))
      const world = run.phase.world
      this.#enterRoom(world, (run.phase as { slot: number }).slot)
      this.#card(`Storey ${world + 1} of ${TOWER_STOREYS}: ${this.#worldName(world)}.`)
    } finally {
      this.#composing = false
    }
  }

  /** Waits for offered content at most COMPOSE_WAIT_MS, then says how much came. */
  async #composed(): Promise<TowerRunDoc['network']> {
    if (this.#full) return 'done'
    const full = this.#services.content.start().full.then(admitted => { this.#full = admitted; return 'done' as const }, () => 'none' as const)
    return await this.#within(full, 'partial' as const)
  }

  /** A wait cut short after COMPOSE_WAIT_MS: then `late` is the answer. */
  async #within<T, L = undefined>(promise: Promise<T>, late?: L): Promise<T | L> {
    let timer: ReturnType<typeof setTimeout> | undefined
    const cut = new Promise<L>(resolve => { timer = setTimeout(() => resolve(late as L), COMPOSE_WAIT_MS) })
    try { return await Promise.race([promise, cut]) } finally { clearTimeout(timer) }
  }

  #toLanding(world: number): void {
    const run = { ...this.#run!, phase: { kind: 'landing' as const, world } }
    this.#entry++
    this.#run = run
    this.#keep()
    this.#scene = 'landing'
    this.#room = null
    this.#glints = []
    this.#engine = this.#engineFor(this.#restLevel('landing'), { candleBurn: 0 })
    // The purse, the candles and the embers the HUD and the held strip count are the climb's.
    this.#carry(this.#engine, run)
    this.#clock.restart()
    this.#services.sound('landing')
    this.#playTune(this.#tuneFor(run.plan.shop[world - 1]?.length ? SHOP_CUE : FOOT_CUE))
  }

  #enterStorey(world: number): void {
    const slot = firstTowerSlot(this.#run!.plan, world)
    if (slot === null) this.#toSummit()
    else this.#enterRoom(world, slot)
  }

  #toSummit(): void {
    const run = endTowerRun(this.#run!)
    this.#entry++
    this.#run = run
    this.#keep()
    this.#keepBest(run)
    this.#scene = 'summit'
    this.#room = null
    this.#glints = []
    this.#summitTime = 0
    this.#engine = this.#engineFor(this.#restLevel('summit'), { candleBurn: 0 })
    this.#carry(this.#engine, run)
    this.#playTune(this.#tuneFor(VICTORY_CUE))
    this.#card(`The Keeper takes your hand at the top of the Tower. Your climb: ${run.score} points.`)
  }

  // ── a room ──────────────────────────────────────────────────────────────

  /** A room by signature from the content gathered this session. */
  #gathered(sig: string): { sig: string; room: TowerRoom } | null {
    return this.#full?.rooms.find(entry => entry.sig === sig) ?? this.#admitted?.rooms.find(entry => entry.sig === sig) ?? null
  }

  /** A room by signature from the bytes the hive holds for it. */
  async #recalled(sig: string): Promise<{ sig: string; room: TowerRoom } | null> {
    let text: string | null = null
    try { text = await this.#services.content.recall(sig) } catch { text = null }
    if (!text) return null
    const admitted = this.#admittedSet()
    const foes = this.#services.content.state?.foes ?? []
    const reading = readTowerRoom(text, {
      foe: id => foes.find(entry => entry.foe.id === id)?.foe ?? null,
      item: id => admitted.items.find(entry => entry.item.id === id)?.item ?? null,
    })
    return reading.ok ? { sig, room: reading.room } : null
  }

  /** The room a slot names: from the content gathered, else from the bytes the
   *  hive holds, else drawn again for that slot alone (a card says so). */
  #enterRoom(world: number, slot: number): void {
    const sig = this.#run!.plan.storeys[world]?.slots[slot] ?? null
    if (sig === null) { this.#passSlot(world, slot); return }
    const found = this.#gathered(sig)
    if (found) { this.#beginRoom(world, slot, found); return }
    const entry = ++this.#entry
    this.#engine = null
    void this.#recalled(sig).then(recalled => {
      if (entry !== this.#entry || !this.#run) return
      if (recalled) this.#beginRoom(world, slot, recalled)
      else this.#redrawRoom(world, slot)
    })
  }

  #redrawRoom(world: number, slot: number): void {
    const run = this.#run!
    const again = redrawSlot(run.seed, this.#admittedSet(), run.plan, world, slot)
    const plan: TowerPlan = {
      storeys: run.plan.storeys.map((storey, index) => index !== world ? storey : { ...storey, slots: storey.slots.map((each, at) => at === slot ? again : each) }),
      shop: run.plan.shop,
    }
    this.#run = { ...run, plan }
    const found = again ? this.#gathered(again) : null
    if (found) {
      this.#beginRoom(world, slot, found)
      this.#card(TOWER_ROOM_REDRAWN)
      return
    }
    this.#card(TOWER_ROOM_SKIPPED)
    this.#passSlot(world, slot)
  }

  /** A slot with no room: the climb goes on to what follows it. */
  #passSlot(world: number, slot: number): void {
    const next = afterTowerRoom(this.#run!.plan, world, slot)
    if (next.kind === 'room') this.#enterRoom(next.world, next.slot)
    else if (next.kind === 'landing') this.#toLanding(next.world)
    else this.#toSummit()
  }

  #beginRoom(world: number, slot: number, found: { sig: string; room: TowerRoom }): void {
    this.#entry++
    const started = startTowerRoom({ ...this.#run!, phase: { kind: 'room', world, slot } })
    const run = started.run
    this.#run = run
    this.#keep()
    for (const charm of started.shown) this.#charmCard(charm)

    const storey = run.plan.storeys[world]!
    const level = playLevel(found.room.level)
    level.lifeStart = found.room.candle
    const marks = level.tower?.marks
    // A room that holds a keepsake piece holds the piece, not the Purse its slot keeps otherwise.
    if (marks?.keepsake) {
      const purse = level.items.find(item => sameCell(item, marks.keepsake))
      if (purse && this.#pieceAt(world, found.sig)) purse.value = 0
      else if (purse?.kind === 'treasure') purse.relic = RELIC_IDS[(world + slot) % RELIC_IDS.length]
    }
    if (marks) {
      // The arch is live in one drawn room a storey, and only until its Vault is used.
      if (storey.vaultRoom !== found.sig || run.vaultUsed[world]) marks.vaultDoor = null
      this.#glints = [...marks.glints]
    } else this.#glints = []
    this.#roomGlints = []
    this.#tally = null
    this.#room = { sig: found.sig, room: found.room, world, slot, level }
    this.#playRoom(level, run)
    this.#scene = 'room'
    this.#playTune(this.#roomTune(world, found.room))
  }

  /** The climb's stats in an engine: what Wren carries into a room, and what
   *  the HUD and the held strip count at a landing and at the summit. */
  #carry(engine: Engine, run: TowerRunDoc): void {
    const stats = towerRoomStats(run)
    engine.score = stats.score
    engine.lives = stats.lives
    engine.fairyCount = stats.wisps
    engine.ammoCap = stats.ammoCap
    engine.ammo = [...stats.ammo]
    engine.kit = [...stats.kit] as CombatSkillId[]
    engine.weapon = stats.weapon as WeaponKind | null
    engine.spell = stats.spell as SpellKind | null
  }

  /** An engine whose events are kept from its first step. */
  #engineFor(level: LevelDef, rules: Partial<RoomRules>): Engine {
    const engine = new Engine(level, { ...TOWER_PLAY_RULES, ...rules })
    engine.drainEvents()
    return engine
  }

  #playRoom(level: LevelDef, run: TowerRunDoc): void {
    const options = this.#services.options()
    const rules = rulesFrom(options, run)
    const chart = this.#starChart
    const charted = !!chart && chart.seed === run.seed && chart.world === run.phase.world
    const engine = this.#engineFor(level, charted ? { ...rules, resonanceCells: Math.max(rules.resonanceCells ?? 0, STAR_CHART_RESONANCE_CELLS) } : rules)
    this.#carry(engine, run)
    const on = (charm: TowerCharm): boolean => options.charms[charm.id] !== false
    if (run.charms.some(charm => charm.effect === 'ember-start' && on(charm))) engine.addAmmo(false)
    if (towerHeldFor(run, run.phase.world, 'chime')) engine.fairyCount += 1
    this.#gloves = run.charms.filter(charm => charm.effect === 'ward-once' && on(charm)).length
    this.#lifeStart = engine.life
    this.#hurt = false
    this.#archOpen = false
    this.#engine = engine
    this.#clock.restart()
  }

  #roomStep(engine: Engine, events: readonly RoomEvent[]): void {
    for (const event of events) {
      if (!this.#run || this.#engine !== engine) return
      const sound = soundOfEvent(event)
      if (sound) this.#services.sound(sound.word, sound.strength)
      switch (event.type) {
        case 'kill':
          if (event.cause === 'crush' || event.cause === 'drop') this.#count(event.cause)
          break
        case 'secret': case 'reveal': if (event.deep) this.#count('deep'); break
        case 'hurt': case 'life-lost': this.#hurt = true; break
        case 'pickup': this.#pickup(event.cell); break
        case 'vault-door': this.#archOpen = true; break
        case 'ward-used':
          // The Unsinged Glove's ward goes first; then a held Ward Stone cracks.
          if (this.#gloves > 0) this.#gloves--
          else this.#run = spendTowerHeld(this.#run, 'ward')
          break
        default: break
      }
    }
    if (this.#engine !== engine) return
    if (engine.state === 'gameover') { this.#fallen(); return }
    if (engine.state === 'won') { this.#roomWon(engine); return }
    this.#takeGlints(engine)
    if (this.#run && engine.life < this.#lifeStart * WAX_DROP_SHARE && towerHeldFor(this.#run, this.#run.phase.world, 'wax-drop')) {
      engine.life = this.#lifeStart
      this.#run = spendTowerHeld(this.#run, 'wax-drop')
      this.#shell.message('The Wax drop melts in: the candle stands tall again.')
    }
  }

  #count(counter: 'crush' | 'drop' | 'deep'): void {
    this.#run = countTowerSkill(this.#run!, counter, this.#rules).run
  }

  #takeGlints(engine: Engine): void {
    const left = this.#glints.filter(cell => !engine.rectOverlapsCell(engine.player, cell.col, cell.row))
    if (left.length === this.#glints.length) return
    for (let found = this.#glints.length - left.length; found > 0; found--) {
      this.#run = findTowerGlint({ ...this.#run!, score: engine.score })
      engine.score = this.#run.score
    }
    this.#glints = left
    this.#services.sound('glint')
  }

  /** The keepsake piece this room holds, with its world, or null. */
  #roomPiece(): { piece: { readonly id: string; readonly name: string; readonly look: string }; world: AdmittedSet['worlds'][number]['world'] } | null {
    const room = this.#room, run = this.#run
    if (!room || !run) return null
    return this.#pieceAt(room.world, room.sig)
  }

  /** The keepsake piece the climb's plan puts in a room, with its world, or null. */
  #pieceAt(worldIndex: number, sig: string): { piece: { readonly id: string; readonly name: string; readonly look: string }; world: AdmittedSet['worlds'][number]['world'] } | null {
    const storey = this.#run?.plan.storeys[worldIndex]
    const index = storey ? storey.keepsakeRooms.indexOf(sig) : -1
    if (index < 0) return null
    const world = (this.#full ?? this.#admitted)?.worlds.find(entry => entry.sig === storey!.world)?.world
    const piece = world?.set.pieces[index]
    return world && piece ? { piece, world } : null
  }

  /** A find at the keepsake slot: a piece, when this room holds one. */
  #pickup(cell: Cell): void {
    const room = this.#room
    if (!room || this.#scene !== 'room' || !sameCell(cell, room.level.tower?.marks.keepsake)) return
    const relic = room.level.items.find(item => sameCell(item, cell))?.relic
    if (relic) {
      this.#card(`${RELICS[relic].name} for this room. ${RELICS[relic].hint}`)
      return
    }
    const held = this.#roomPiece()
    if (!held) return
    const { piece, world } = held
    const found = findTowerPiece({ ...this.#run!, score: this.#engine!.score, lives: this.#engine!.lives }, piece.id, world.set.pieces.map(each => each.id))
    this.#run = found.run
    this.#engine!.score = found.run.score
    this.#engine!.lives = found.run.lives
    void keepTowerKeepsakes(this.#services.docs.keepsakes(), {
      pieces: [piece.id],
      ...(found.whole ? { sets: [world.set.id], ...(world.set.unlock.kind === 'look' ? { looks: [world.set.unlock.id] } : {}) } : {}),
    })
    this.#services.sound(found.whole ? 'set-whole' : 'keepsake')
    this.#card(found.whole ? `${piece.name}: the ${world.set.name} is whole. A spare candle, and the set's bonus.` : `A keepsake: ${piece.name}.`)
  }

  /** A won room: its stats come into the climb, then the tally counts the wax bonus up. */
  #roomWon(engine: Engine): void {
    const room = this.#room!
    const won = winTowerRoom(this.#run!, {
      score: engine.score, lives: engine.lives, wisps: engine.fairyCount, ammo: engine.ammo, ammoCap: engine.ammoCap,
      kit: engine.kit, weapon: engine.weapon, spell: engine.spell, life: engine.life, lifeStart: this.#lifeStart,
      hurt: this.#hurt, kite: engine.wingsHeld,
    }, this.#rules)
    this.#run = won.run
    engine.score = won.run.score
    // The star chart carried out widens the hum for the rest of this world.
    if (engine.zodiacHeld) this.#starChart = { seed: won.run.seed, world: room.world }
    this.#keepBest(won.run)
    this.#services.sound('room-won')
    this.#tally = { t: 0, wax: won.wax, then: () => this.#afterTally(room.world, room.slot) }
  }

  #afterTally(world: number, slot: number): void {
    const next = afterTowerRoom(this.#run!.plan, world, slot)
    if (next.kind === 'room') { this.#enterRoom(next.world, next.slot); return }
    this.#run = clearTowerWorld(this.#run!)
    this.#keepBest(this.#run)
    if (next.kind === 'landing') {
      this.#toLanding(next.world)
      this.#card(`${this.#worldName(world)} is cleared: ${WORLD_CLEAR_BONUS} points.`)
    } else this.#toSummit()
  }

  #fallen(): void {
    const run = endTowerRun({ ...this.#run!, score: this.#engine!.score, lives: 0 })
    this.#run = run
    this.#keep()
    this.#keepBest(run)
    this.#card(`The candle is out. Your climb ends with ${run.score} points.`)
    this.#toFoot()
    this.#playTune(this.#tuneFor(DEFEAT_CUE))
  }

  // ── the Vault ───────────────────────────────────────────────────────────

  #enterVault(): void {
    const room = this.#room, vault = this.#vault, run = this.#run
    if (!room || !vault || !run) return
    const level = playLevel(vault.level)
    level.lifeStart = VAULT_CANDLE
    // The Vault's door is never a way out: only its vault-exit is.
    level.interconnected = true
    const spots = level.tower?.marks.glints ?? []
    const kept = keptVaultGlints(run.seed, room.world, spots.length, VAULT_GLINTS_KEPT)
    this.#waiting = this.#engine
    this.#vaultFrom = run.glintsFound
    this.#roomGlints = this.#glints
    this.#glints = kept.map(index => spots[index]!)
    const engine = this.#engineFor(level, { candleBurn: 1, candleOut: 'leave' })
    engine.score = this.#waiting!.score
    engine.lives = this.#waiting!.lives
    this.#engine = engine
    this.#scene = 'vault'
    this.#clock.restart()
    this.#services.sound('vault-enter')
    this.#playTune(this.#tuneFor(VAULT_CUE))
  }

  #vaultStep(engine: Engine): void {
    this.#takeGlints(engine)
    if (engine.state === 'playing') return
    // The way out or a spent candle: back to the room, the arch shut for good.
    const roomEngine = this.#waiting!, room = this.#room!
    roomEngine.score = engine.score
    const vaultUsed = this.#run!.vaultUsed.map((used, index) => used || index === room.world)
    this.#run = { ...this.#run!, vaultUsed }
    const door = room.level.tower?.marks.vaultDoor ?? null
    if (room.level.tower) room.level.tower.marks.vaultDoor = null
    if (roomEngine.world.tower) roomEngine.world.tower.vaultOpen = false
    this.#glints = this.#roomGlints
    this.#roomGlints = []
    this.#engine = roomEngine
    this.#waiting = null
    this.#scene = 'room'
    this.#archOpen = false
    if (door) {
      const beside = [{ col: door.col - 1, row: door.row }, { col: door.col + 1, row: door.row }]
        .find(cell => roomEngine.tileAt(cell.col, cell.row) !== WALL && roomEngine.tileAt(cell.col, cell.row) !== BRICK)
      if (beside) roomEngine.arrive(beside, beside.col < door.col ? 1 : -1)
    }
    this.#keepVaultExit()
    this.#clock.restart()
    this.#services.sound('vault-leave')
    this.#playTune(this.#roomTune(room.world, room.room))
  }

  #keepVaultExit(): void {
    // The record keeps the climb as it stood at this room's start, with the Vault now used
    // and only the Vault's own glints added: the room's start again on resume, glints and all.
    const doc = this.#runDoc()
    const kept = readTowerRunDoc(doc.value)
    const fromVault = Math.max(0, this.#run!.glintsFound - this.#vaultFrom)
    if (kept?.active) keepTowerRun(doc, { ...kept, vaultUsed: this.#run!.vaultUsed, glintsFound: kept.glintsFound + fromVault })
  }

  // ── the player's keys ───────────────────────────────────────────────────

  interact(): void {
    if (this.#dialog) return
    if (this.#tally) { this.#tallyStep(TALLY_SECONDS); return }
    const engine = this.#engine
    if (!engine) return
    const at = this.#cellOf(engine)
    const marks = engine.level.tower?.marks
    if (this.#scene === 'room') {
      const door = this.#room?.level.tower?.marks.vaultDoor
      if (this.#archOpen && door && near(at, door)) this.#enterVault()
      return
    }
    if (this.#scene === 'summit') { this.#toFoot(); return }
    if (!marks || this.#scene === 'vault') return
    if (this.#scene === 'landing') {
      const plinth = marks.plinths.findIndex(cell => near(at, cell))
      if (plinth >= 0) { this.#buy(plinth); return }
      if (near(at, marks.trader)) this.#shell.message('Quill: "Walk up to a plinth and press E to buy. Walk on to keep your glints."')
      return
    }
    if (near(at, marks.lectern)) {
      if (!this.#run?.active) { this.#shell.message('The lectern holds the Tower’s book. Climb the stair to begin.'); return }
      this.#ask('Start this climb over? The climb you have now is lost.', () => {
        const doc = this.#runDoc()
        if (doc.hydrated) doc.write(NO_TOWER_RUN)
        this.#toFoot()
      })
    }
  }

  #buy(plinth: number): void {
    const run = this.#run!
    const world = run.phase.world
    const sig = run.plan.shop[world - 1]?.[plinth]
    const member = sig ? (this.#full ?? this.#admitted!).items.find(entry => entry.sig === sig)?.item : undefined
    if (!member?.offer) { this.#shell.message('That plinth is empty.'); return }
    const bought = buyTowerOffer(run, world, plinth, { id: member.id, name: member.name, effect: member.offer.effect, amount: member.offer.amount, price: member.offer.price })
    if ('refused' in bought) { this.#services.sound('shop-short'); this.#shell.message(bought.refused); return }
    this.#run = bought.run
    this.#keep()
    // A candle or an ember bought shows at once.
    if (this.#engine) {
      this.#engine.lives = bought.run.lives
      this.#engine.ammo = [...bought.run.ammo]
    }
    this.#services.sound('shop-buy')
    this.#shell.message(`${member.name}: yours. ${towerWallet(bought.run)} glints left.`)
  }

  cast(): void { if (this.#scene === 'room' || this.#scene === 'vault') this.#engine?.cast() }

  key(key: string, down: boolean, repeat: boolean): boolean {
    if (key === ' ') { this.#jumpHeld = down; return true }
    if (!down || repeat || !this.#engine || this.#dialog) return false
    // Only a room or the Vault fights: a landing, the foot and the summit
    // never spend the climb's embers.
    if (this.#scene !== 'room' && this.#scene !== 'vault') return false
    if (key === 'x' || key === 'k') { this.#engine.fireball(); return true }
    if (key === 'c' || key === 'l') { this.#engine.strike(); return true }
    if (key === 'v' || key === ';') { this.#engine.castSpell(); return true }
    return false
  }

  // ── cards ───────────────────────────────────────────────────────────────

  get isDialogOpen(): boolean { return this.#dialog !== null }

  closeDialog(): void {
    this.#dialog?.remove()
    this.#dialog = null
    this.#clock.restart()
    if (this.#cards.length) this.#open(this.#cards.shift()!, null)
  }

  #card(text: string): void {
    if (this.#dialog) this.#cards.push(text)
    else this.#open(text, null)
  }

  #charmCard(charm: TowerCharm): void {
    const member = (this.#full ?? this.#admitted)?.items.find(entry => entry.item.id === charm.id)?.item
    this.#services.sound('charm')
    this.#card(member ? `A charm: ${member.name}. ${member.note}` : `A charm: ${charm.id}.`)
  }

  #ask(text: string, yes: () => void): void {
    this.#open(text, yes)
  }

  #open(text: string, yes: (() => void) | null): void {
    const dialog = document.createElement('div')
    dialog.setAttribute('role', 'dialog')
    dialog.setAttribute('aria-modal', 'true')
    dialog.dataset['text'] = text
    dialog.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);max-width:22rem;padding:1rem 1.25rem;'
      + 'background:#1b1622;color:#f3ead8;border:1px solid #5c4a3a;border-radius:4px;font:500 0.95rem system-ui,sans-serif;text-align:center'
    const words = document.createElement('p')
    words.textContent = text
    words.style.margin = '0 0 0.75rem'
    dialog.append(words)
    const button = (label: string, act: () => void): HTMLButtonElement => {
      const element = document.createElement('button')
      element.type = 'button'
      element.textContent = label
      element.style.cssText = 'margin:0 0.25rem;padding:0.3rem 0.9rem;border-radius:4px;border:1px solid #8a6a3e;background:#2a2230;color:inherit;font:inherit;cursor:pointer'
      element.addEventListener('click', act)
      dialog.append(element)
      return element
    }
    let first: HTMLButtonElement
    if (yes) {
      first = button('Keep climbing', () => this.closeDialog())
      button('Start over', () => { this.closeDialog(); yes() })
    } else first = button('Go on', () => this.closeDialog())
    this.#dialog = dialog
    this.#root.append(dialog)
    first.focus()
  }

  // ── stepping back, leaving and the records ──────────────────────────────

  /** A room, the Vault, a landing or the summit steps back to the foot; the
   *  climb stays as it was kept at that room's start. At the foot there is nowhere to step. */
  stepBack(): boolean {
    if (this.#scene === 'foot') return false
    this.#dropCards()
    this.#toFoot()
    return true
  }

  exportFacts(): unknown { return { version: 1 } }
  restoreFacts(_raw: unknown): void {}

  #keep(): void { if (this.#run) keepTowerRun(this.#runDoc(), this.#run) }

  // ── the music ───────────────────────────────────────────────────────────

  /** A tune's score text: the offered member named by `id`, else the first
   *  offered member that plays for `cue`, else the game's own tune for it. */
  #tuneFor(cue: string, id: string | null = null): string | null {
    const offered = this.#services.content.state?.tunes ?? []
    const named = id ? offered.find(entry => entry.tune.id === id) : undefined
    if (named) return named.tune.text
    const cued = offered.find(entry => entry.tune.for === cue)
    if (cued) return cued.tune.text
    for (const text of BUILT_IN_TUNES) {
      const reading = readTuneMember(text)
      if (reading.ok && (reading.member.for === cue || (id !== null && reading.member.id === id))) return reading.member.text
    }
    return null
  }

  /** A room's tune: the boss tune in a boss room, else its world's own tune, else its world's look. */
  #roomTune(world: number, room: TowerRoom): string | null {
    if (room.role === 'boss') return this.#tuneFor(BOSS_CUE)
    const sig = this.#run?.plan.storeys[world]?.world
    const member = sig ? (this.#full ?? this.#admitted)?.worlds.find(entry => entry.sig === sig)?.world : undefined
    return this.#tuneFor(member?.look ?? room.level.tower?.look ?? FOOT_CUE, member?.tune ?? null)
  }

  #playTune(text: string | null): void {
    if (text === this.#tuneText) return
    this.#tuneText = text
    this.#services.music?.(text)
  }

  #keepBest(run: TowerRunDoc): void {
    void keepTowerBest(this.#services.docs.best(), stored => ({
      version: 1, score: run.score, world: run.phase.world + 1, slot: run.phase.kind === 'room' ? run.phase.slot + 1 : 0,
      seed: run.seed, runs: stored.runs, at: Date.now(),
    }))
  }

  #cellOf(engine: Engine): Cell {
    const p = engine.player
    return { col: Math.floor((p.x + p.w / 2) / TILE), row: Math.floor((p.y + p.h / 2) / TILE) }
  }

  // ── the picture ─────────────────────────────────────────────────────────

  #fit(): void {
    const width = this.host.clientWidth, height = this.host.clientHeight
    const key = `${width}x${height}`
    if (key === this.#fitKey) return
    this.#fitKey = key
    const tall = VIEW_H + HELD_H
    const scale = width > 0 && height > 0 ? Math.min(width / VIEW_W, height / tall) : 1
    const dpr = Math.min(globalThis.devicePixelRatio || 1, DPR_MAX)
    this.#canvas.width = Math.max(1, Math.round(VIEW_W * scale * dpr))
    this.#canvas.height = Math.max(1, Math.round(tall * scale * dpr))
    this.#canvas.style.width = `${Math.round(VIEW_W * scale)}px`
    this.#canvas.style.height = `${Math.round(tall * scale)}px`
    this.#scale = scale * dpr
  }

  #draw(): void {
    const ctx = this.#ctx, renderer = this.#renderer, engine = this.#engine
    if (!ctx || !renderer || !engine) return
    this.#fit()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, this.#canvas.width, this.#canvas.height)
    ctx.setTransform(this.#scale, 0, 0, this.#scale, 0, 0)
    const left = this.#glints
    renderer.setTowerMarks({ taken: cell => !left.some(each => sameCell(each, cell)), keepsake: this.#keepsakeShown(engine), keeper: this.#scene === 'summit' })
    renderer.drawWorld(engine, this.#time)
    this.#drawMarks(ctx, engine)
    renderer.drawHud(engine, this.#time, VIEW_W, VIEW_H)
    renderer.drawHeld(this.#held, this.#heldBoxes, this.#time, VIEW_W, VIEW_H, this.heldLabel)
    this.#drawTally(ctx)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
  }

  /** The keepsake piece's look while it shows in its slot, else null. */
  #keepsakeShown(engine: Engine): string | null {
    const slot = this.#scene === 'room' ? this.#room?.level.tower?.marks.keepsake : null
    if (!slot) return null
    const held = this.#roomPiece()
    if (!held || this.#run?.pieces.includes(held.piece.id)) return null
    const find = engine.items.find(item => item.col === slot.col && item.row === slot.row)
    return find && !find.hidden && !find.taken ? held.piece.look : null
  }

  /** What the engine and the marks painter do not draw: the plinths' prices, a shut stair, a near key. */
  #drawMarks(ctx: CanvasRenderingContext2D, engine: Engine): void {
    const marks = engine.level.tower?.marks
    ctx.font = LABEL_FONT
    ctx.textAlign = 'center'
    ctx.textBaseline = 'bottom'
    if (this.#scene === 'landing' && marks && this.#run) {
      const shelf = this.#run.plan.shop[this.#run.phase.world - 1] ?? []
      marks.plinths.forEach((cell, plinth) => {
        const member = (this.#full ?? this.#admitted)?.items.find(entry => entry.sig === shelf[plinth])?.item
        if (!member?.offer || this.#run!.bought.includes(`${this.#run!.phase.world}:${plinth}`)) return
        ctx.fillStyle = MARK_COLOUR
        ctx.fillText(`${member.name} ${member.offer.price}`, cell.col * TILE + TILE / 2, cell.row * TILE)
      })
    }
    if ((this.#scene === 'foot' && !this.stairOpen) || this.#scene === 'summit') {
      ctx.fillStyle = SHUT_COLOUR
      ctx.fillRect(engine.level.door.col * TILE, engine.level.door.row * TILE, TILE, TILE)
    }
    const key = this.keyGlow
    if (key) {
      ctx.strokeStyle = GLINT_COLOUR
      ctx.strokeRect(key.col * TILE + 1, key.row * TILE + 1, TILE - 2, TILE - 2)
    }
  }

  /** The tally: the wax bonus counting up over the won room. */
  #drawTally(ctx: CanvasRenderingContext2D): void {
    const tally = this.#tally
    if (!tally) return
    const shown = Math.floor(tally.wax * Math.min(1, tally.t / TALLY_SECONDS))
    ctx.font = TALLY_FONT
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = GLINT_COLOUR
    ctx.fillText(`Wax bonus ${shown}`, VIEW_W / 2, VIEW_H / 2)
  }

  leaveLeg(direction: VeilDirection, at?: { readonly x: number; readonly y: number }): VeilLeg | null {
    return { element: this.#canvas, picture: this.#picture(), origin: at ? [at.x, at.y] : [0.5, 0.5], scale: VEIL_ZOOM[direction].leave }
  }

  arriveLeg(direction: VeilDirection): VeilLeg | null {
    return { element: this.#canvas, picture: this.#picture(), origin: [0.5, 0.5], scale: VEIL_ZOOM[direction].arrive }
  }

  #picture(): ReturnType<typeof veilGridPicture> | null {
    const engine = this.#engine
    if (!engine) return null
    return veilGridPicture(engine.cols, engine.rows, (col, row) => this.#colourAt(engine, col, row))
  }

  #colourAt(engine: Engine, col: number, row: number): VeilRgb {
    const tile = engine.tileAt(col, row)
    return tile === WALL ? STONE : tile === BRICK || tile === CRACKED ? CLAY : AIR
  }

  seed(): PlaceSeed {
    const engine = this.#engine
    if (!engine) return { cols: 1, rows: 1, rgb: new Uint8ClampedArray(3) }
    const rgb = new Uint8ClampedArray(engine.cols * engine.rows * 3)
    for (let row = 0; row < engine.rows; row++) for (let col = 0; col < engine.cols; col++) rgb.set(this.#colourAt(engine, col, row), (row * engine.cols + col) * 3)
    return { cols: engine.cols, rows: engine.rows, rgb }
  }

  anchor(_feature: string): { readonly x: number; readonly y: number } | null { return null }

  dispose(): void {
    this.#entry++
    this.#unhydrated?.()
    this.#unwatch()
    this.#heldRow.dispose()
    this.#ownTooltip?.dispose()
    this.#dialog?.remove()
    this.#playTune(null)
    this.host.remove()
  }

  /** Resolves once the slot's climb has been read; for the shell and for specs. */
  whenRead(): Promise<void> { return whenTowerDocRead(this.#runDoc()) }
}
