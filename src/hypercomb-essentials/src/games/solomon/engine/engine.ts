// games/solomon/engine/engine.ts
//
// The room engine's face. A room is plain data (`RoomWorld`, in types.ts) that
// the systems in this folder step; the `Engine` class holds one world and
// shows every field of it as its own, with the methods the shells, the art and
// the specs have always called. No DOM, no Pixi, no IoC: the shells drive it
// (input and a fixed step) and the art draws what it shows.
//
// What the game is, in its own words: the hero lays and lifts stones in the
// cell she faces (grey stone is permanent); a candle burns down and its end is
// a lost life, and what is left becomes the room's time bonus; she has no
// shot of her own, so foes die by a drop (lift the stone under one) or a crush
// (lay one where it stands), and embers come only from pickups. The key opens
// the door; reaching the open door clears the room.
//
// Every field is an accessor, never a class field: a class field would shadow
// it, and `Object.assign(engine, …)`, `engine.lives = 3` and
// `engine.kit.push(…)` all reach the world through these.

import type { Cell, CombatSkillId, LevelDef, SpellKind, WeaponKind } from '../rooms/room-format.js'
import { TILE } from './constants.js'
import type { RoomEvent } from './events.js'
import { throwEmber } from './fire.js'
import {
  castHeldSpell, equipSkill, interactNear, nearInteractable, nextSpell, nextWeapon, strikeWeapon,
} from './hush.js'
import { addAmmo } from './items.js'
import { pressJump } from './player.js'
import { exportSnapshot, restoreSnapshot } from './snapshot.js'
import { stepRoom } from './step.js'
import { breakableAt, inBounds, rectOverlapsCell, rectSolid, setTile, solidAt, tileAt } from './terrain.js'
import type { Body, EngineSnapshot, Item, RoomRules, RoomWorld } from './types.js'
import { castWand, targetCell } from './wand.js'
import { applyBarriers, arriveAt, createRoomWorld, loadRoom, spawnRoom } from './world.js'

export class Engine {
  readonly world: RoomWorld

  constructor(level: LevelDef, rules?: Partial<RoomRules>) {
    this.world = createRoomWorld(level, rules)
  }

  // ── every field of the world, as the engine's own ─────────────────────────
  get level(): RoomWorld['level'] { return this.world.level }
  set level(value: RoomWorld['level']) { this.world.level = value }
  get cols(): RoomWorld['cols'] { return this.world.cols }
  set cols(value: RoomWorld['cols']) { this.world.cols = value }
  get rows(): RoomWorld['rows'] { return this.world.rows }
  set rows(value: RoomWorld['rows']) { this.world.rows = value }
  get grid(): RoomWorld['grid'] { return this.world.grid }
  set grid(value: RoomWorld['grid']) { this.world.grid = value }
  get player(): RoomWorld['player'] { return this.world.player }
  set player(value: RoomWorld['player']) { this.world.player = value }
  get facing(): RoomWorld['facing'] { return this.world.facing }
  set facing(value: RoomWorld['facing']) { this.world.facing = value }
  get onGround(): RoomWorld['onGround'] { return this.world.onGround }
  set onGround(value: RoomWorld['onGround']) { this.world.onGround = value }
  get walking(): RoomWorld['walking'] { return this.world.walking }
  set walking(value: RoomWorld['walking']) { this.world.walking = value }
  get ducking(): RoomWorld['ducking'] { return this.world.ducking }
  set ducking(value: RoomWorld['ducking']) { this.world.ducking = value }
  get enemies(): RoomWorld['enemies'] { return this.world.enemies }
  set enemies(value: RoomWorld['enemies']) { this.world.enemies = value }
  get items(): RoomWorld['items'] { return this.world.items }
  set items(value: RoomWorld['items']) { this.world.items = value }
  get fairies(): RoomWorld['fairies'] { return this.world.fairies }
  set fairies(value: RoomWorld['fairies']) { this.world.fairies = value }
  get fireballs(): RoomWorld['fireballs'] { return this.world.fireballs }
  set fireballs(value: RoomWorld['fireballs']) { this.world.fireballs = value }
  get shots(): RoomWorld['shots'] { return this.world.shots }
  set shots(value: RoomWorld['shots']) { this.world.shots = value }
  get mirrors(): RoomWorld['mirrors'] { return this.world.mirrors }
  set mirrors(value: RoomWorld['mirrors']) { this.world.mirrors = value }
  get ammo(): RoomWorld['ammo'] { return this.world.ammo }
  set ammo(value: RoomWorld['ammo']) { this.world.ammo = value }
  get ammoCap(): RoomWorld['ammoCap'] { return this.world.ammoCap }
  set ammoCap(value: RoomWorld['ammoCap']) { this.world.ammoCap = value }
  get fairyCount(): RoomWorld['fairyCount'] { return this.world.fairyCount }
  set fairyCount(value: RoomWorld['fairyCount']) { this.world.fairyCount = value }
  get doorOpen(): RoomWorld['doorOpen'] { return this.world.doorOpen }
  set doorOpen(value: RoomWorld['doorOpen']) { this.world.doorOpen = value }
  get sealCount(): RoomWorld['sealCount'] { return this.world.sealCount }
  set sealCount(value: RoomWorld['sealCount']) { this.world.sealCount = value }
  get zodiacHeld(): RoomWorld['zodiacHeld'] { return this.world.zodiacHeld }
  set zodiacHeld(value: RoomWorld['zodiacHeld']) { this.world.zodiacHeld = value }
  get wingsHeld(): RoomWorld['wingsHeld'] { return this.world.wingsHeld }
  set wingsHeld(value: RoomWorld['wingsHeld']) { this.world.wingsHeld = value }
  get pageTime(): RoomWorld['pageTime'] { return this.world.pageTime }
  set pageTime(value: RoomWorld['pageTime']) { this.world.pageTime = value }
  get pageSpace(): RoomWorld['pageSpace'] { return this.world.pageSpace }
  set pageSpace(value: RoomWorld['pageSpace']) { this.world.pageSpace = value }
  get life(): RoomWorld['life'] { return this.world.life }
  set life(value: RoomWorld['life']) { this.world.life = value }
  get lives(): RoomWorld['lives'] { return this.world.lives }
  set lives(value: RoomWorld['lives']) { this.world.lives = value }
  get score(): RoomWorld['score'] { return this.world.score }
  set score(value: RoomWorld['score']) { this.world.score = value }
  get state(): RoomWorld['state'] { return this.world.state }
  set state(value: RoomWorld['state']) { this.world.state = value }
  get conjureFlash(): RoomWorld['conjureFlash'] { return this.world.conjureFlash }
  set conjureFlash(value: RoomWorld['conjureFlash']) { this.world.conjureFlash = value }
  get castLift(): boolean { return this.world.castLift }
  get hurtFlash(): RoomWorld['hurtFlash'] { return this.world.hurtFlash }
  set hurtFlash(value: RoomWorld['hurtFlash']) { this.world.hurtFlash = value }
  get smashFlash(): RoomWorld['smashFlash'] { return this.world.smashFlash }
  set smashFlash(value: RoomWorld['smashFlash']) { this.world.smashFlash = value }
  get smashCell(): RoomWorld['smashCell'] { return this.world.smashCell }
  set smashCell(value: RoomWorld['smashCell']) { this.world.smashCell = value }
  get fireFlash(): RoomWorld['fireFlash'] { return this.world.fireFlash }
  set fireFlash(value: RoomWorld['fireFlash']) { this.world.fireFlash = value }
  get pickupFlash(): RoomWorld['pickupFlash'] { return this.world.pickupFlash }
  set pickupFlash(value: RoomWorld['pickupFlash']) { this.world.pickupFlash = value }
  get pickupCell(): RoomWorld['pickupCell'] { return this.world.pickupCell }
  set pickupCell(value: RoomWorld['pickupCell']) { this.world.pickupCell = value }
  get playerAnim(): RoomWorld['playerAnim'] { return this.world.playerAnim }
  set playerAnim(value: RoomWorld['playerAnim']) { this.world.playerAnim = value }
  get jumpFlash(): RoomWorld['jumpFlash'] { return this.world.jumpFlash }
  set jumpFlash(value: RoomWorld['jumpFlash']) { this.world.jumpFlash = value }
  get landFlash(): RoomWorld['landFlash'] { return this.world.landFlash }
  set landFlash(value: RoomWorld['landFlash']) { this.world.landFlash = value }
  get landVy(): RoomWorld['landVy'] { return this.world.landVy }
  set landVy(value: RoomWorld['landVy']) { this.world.landVy = value }
  get coyote(): RoomWorld['coyote'] { return this.world.coyote }
  set coyote(value: RoomWorld['coyote']) { this.world.coyote = value }
  get jumpBuffer(): RoomWorld['jumpBuffer'] { return this.world.jumpBuffer }
  set jumpBuffer(value: RoomWorld['jumpBuffer']) { this.world.jumpBuffer = value }
  get killFlash(): RoomWorld['killFlash'] { return this.world.killFlash }
  set killFlash(value: RoomWorld['killFlash']) { this.world.killFlash = value }
  get killCell(): RoomWorld['killCell'] { return this.world.killCell }
  set killCell(value: RoomWorld['killCell']) { this.world.killCell = value }
  get killCause(): RoomWorld['killCause'] { return this.world.killCause }
  set killCause(value: RoomWorld['killCause']) { this.world.killCause = value }
  get shotFlash(): RoomWorld['shotFlash'] { return this.world.shotFlash }
  set shotFlash(value: RoomWorld['shotFlash']) { this.world.shotFlash = value }
  get shotCell(): RoomWorld['shotCell'] { return this.world.shotCell }
  set shotCell(value: RoomWorld['shotCell']) { this.world.shotCell = value }
  get spawnFlash(): RoomWorld['spawnFlash'] { return this.world.spawnFlash }
  set spawnFlash(value: RoomWorld['spawnFlash']) { this.world.spawnFlash = value }
  get spawnCell(): RoomWorld['spawnCell'] { return this.world.spawnCell }
  set spawnCell(value: RoomWorld['spawnCell']) { this.world.spawnCell = value }
  get secretFlash(): RoomWorld['secretFlash'] { return this.world.secretFlash }
  set secretFlash(value: RoomWorld['secretFlash']) { this.world.secretFlash = value }
  get secretCell(): RoomWorld['secretCell'] { return this.world.secretCell }
  set secretCell(value: RoomWorld['secretCell']) { this.world.secretCell = value }
  get revealFlash(): RoomWorld['revealFlash'] { return this.world.revealFlash }
  set revealFlash(value: RoomWorld['revealFlash']) { this.world.revealFlash = value }
  get revealCell(): RoomWorld['revealCell'] { return this.world.revealCell }
  set revealCell(value: RoomWorld['revealCell']) { this.world.revealCell = value }
  get resonanceFlash(): RoomWorld['resonanceFlash'] { return this.world.resonanceFlash }
  set resonanceFlash(value: RoomWorld['resonanceFlash']) { this.world.resonanceFlash = value }
  get resonanceCell(): RoomWorld['resonanceCell'] { return this.world.resonanceCell }
  set resonanceCell(value: RoomWorld['resonanceCell']) { this.world.resonanceCell = value }
  get resonanceT(): RoomWorld['resonanceT'] { return this.world.resonanceT }
  set resonanceT(value: RoomWorld['resonanceT']) { this.world.resonanceT = value }
  get resonanceHot(): RoomWorld['resonanceHot'] { return this.world.resonanceHot }
  set resonanceHot(value: RoomWorld['resonanceHot']) { this.world.resonanceHot = value }
  get kit(): RoomWorld['kit'] { return this.world.kit }
  set kit(value: RoomWorld['kit']) { this.world.kit = value }
  get weapon(): RoomWorld['weapon'] { return this.world.weapon }
  set weapon(value: RoomWorld['weapon']) { this.world.weapon = value }
  get spell(): RoomWorld['spell'] { return this.world.spell }
  set spell(value: RoomWorld['spell']) { this.world.spell = value }
  get hushEnabled(): RoomWorld['hushEnabled'] { return this.world.hushEnabled }
  set hushEnabled(value: RoomWorld['hushEnabled']) { this.world.hushEnabled = value }
  get battle(): RoomWorld['battle'] { return this.world.battle }
  set battle(value: RoomWorld['battle']) { this.world.battle = value }
  get mercy(): RoomWorld['mercy'] { return this.world.mercy }
  set mercy(value: RoomWorld['mercy']) { this.world.mercy = value }
  get hushRest(): RoomWorld['hushRest'] { return this.world.hushRest }
  set hushRest(value: RoomWorld['hushRest']) { this.world.hushRest = value }
  get strikeCd(): RoomWorld['strikeCd'] { return this.world.strikeCd }
  set strikeCd(value: RoomWorld['strikeCd']) { this.world.strikeCd = value }
  get spellCd(): RoomWorld['spellCd'] { return this.world.spellCd }
  set spellCd(value: RoomWorld['spellCd']) { this.world.spellCd = value }
  get wardT(): RoomWorld['wardT'] { return this.world.wardT }
  set wardT(value: RoomWorld['wardT']) { this.world.wardT = value }
  get stillT(): RoomWorld['stillT'] { return this.world.stillT }
  set stillT(value: RoomWorld['stillT']) { this.world.stillT = value }
  get holdT(): RoomWorld['holdT'] { return this.world.holdT }
  set holdT(value: RoomWorld['holdT']) { this.world.holdT = value }
  get sling(): RoomWorld['sling'] { return this.world.sling }
  set sling(value: RoomWorld['sling']) { this.world.sling = value }
  get hushFlash(): RoomWorld['hushFlash'] { return this.world.hushFlash }
  set hushFlash(value: RoomWorld['hushFlash']) { this.world.hushFlash = value }
  get hushCell(): RoomWorld['hushCell'] { return this.world.hushCell }
  set hushCell(value: RoomWorld['hushCell']) { this.world.hushCell = value }
  get duelFlash(): RoomWorld['duelFlash'] { return this.world.duelFlash }
  set duelFlash(value: RoomWorld['duelFlash']) { this.world.duelFlash = value }
  get hushEnd(): RoomWorld['hushEnd'] { return this.world.hushEnd }
  set hushEnd(value: RoomWorld['hushEnd']) { this.world.hushEnd = value }
  get strikeFlash(): RoomWorld['strikeFlash'] { return this.world.strikeFlash }
  set strikeFlash(value: RoomWorld['strikeFlash']) { this.world.strikeFlash = value }
  get staggerFlash(): RoomWorld['staggerFlash'] { return this.world.staggerFlash }
  set staggerFlash(value: RoomWorld['staggerFlash']) { this.world.staggerFlash = value }
  get staggerCell(): RoomWorld['staggerCell'] { return this.world.staggerCell }
  set staggerCell(value: RoomWorld['staggerCell']) { this.world.staggerCell = value }
  get parryFlash(): RoomWorld['parryFlash'] { return this.world.parryFlash }
  set parryFlash(value: RoomWorld['parryFlash']) { this.world.parryFlash = value }
  get wardFlash(): RoomWorld['wardFlash'] { return this.world.wardFlash }
  set wardFlash(value: RoomWorld['wardFlash']) { this.world.wardFlash = value }
  get emberFlash(): RoomWorld['emberFlash'] { return this.world.emberFlash }
  set emberFlash(value: RoomWorld['emberFlash']) { this.world.emberFlash = value }
  get emberCell(): RoomWorld['emberCell'] { return this.world.emberCell }
  set emberCell(value: RoomWorld['emberCell']) { this.world.emberCell = value }
  get batFlash(): RoomWorld['batFlash'] { return this.world.batFlash }
  set batFlash(value: RoomWorld['batFlash']) { this.world.batFlash = value }
  get clangFlash(): RoomWorld['clangFlash'] { return this.world.clangFlash }
  set clangFlash(value: RoomWorld['clangFlash']) { this.world.clangFlash = value }
  get catchFlash(): RoomWorld['catchFlash'] { return this.world.catchFlash }
  set catchFlash(value: RoomWorld['catchFlash']) { this.world.catchFlash = value }
  get gotFlash(): RoomWorld['gotFlash'] { return this.world.gotFlash }
  set gotFlash(value: RoomWorld['gotFlash']) { this.world.gotFlash = value }
  get gotId(): RoomWorld['gotId'] { return this.world.gotId }
  set gotId(value: RoomWorld['gotId']) { this.world.gotId = value }
  get gotKind(): RoomWorld['gotKind'] { return this.world.gotKind }
  set gotKind(value: RoomWorld['gotKind']) { this.world.gotKind = value }
  get hurtCount(): RoomWorld['hurtCount'] { return this.world.hurtCount }
  set hurtCount(value: RoomWorld['hurtCount']) { this.world.hurtCount = value }
  get input(): RoomWorld['input'] { return this.world.input }
  set input(value: RoomWorld['input']) { this.world.input = value }

  get width(): number { return this.world.cols * TILE }
  get height(): number { return this.world.rows * TILE }

  // ── stepping and events ───────────────────────────────────────────────────

  /** One step of `dt` seconds (the shells pass SIM_DT). */
  update(dt: number): void { stepRoom(this.world, dt) }

  /** Everything that happened since the last drain, oldest first. The first
   *  call turns the queue on; until then nothing is kept. */
  drainEvents(): RoomEvent[] {
    this.world.keepEvents = true
    const out = this.world.events
    this.world.events = []
    return out
  }

  // ── saves ─────────────────────────────────────────────────────────────────

  exportState(): EngineSnapshot { return exportSnapshot(this.world) }

  /** Check a save whole before changing anything; the authored room stays. */
  restoreState(raw: unknown): boolean { return restoreSnapshot(this.world, raw) }

  // ── the room ──────────────────────────────────────────────────────────────

  /** Arrive from another room without resetting its stones, foes or pickups. */
  arrive(cell: Cell, facing: 1 | -1 = 1): void { arriveAt(this.world, cell, facing) }

  /** (Re)load a level, resetting everything, the glyph tally included: a new game. */
  load(level: LevelDef): void { loadRoom(this.world, level) }

  /** Back to the level's start; lives, score, wisps and glyphs stay. */
  spawn(): void { spawnRoom(this.world) }

  inBounds(col: number, row: number): boolean { return inBounds(this.world, col, row) }
  tileAt(col: number, row: number): number { return tileAt(this.world, col, row) }
  setTile(col: number, row: number, code: number): void { setTile(this.world, col, row, code) }
  solidAt(col: number, row: number): boolean { return solidAt(this.world, col, row) }
  /** A stone the wand or a head bump can clear (not the permanent kind). */
  breakableAt(col: number, row: number): boolean { return breakableAt(this.world, col, row) }
  rectSolid(x: number, y: number, w: number, h: number): boolean { return rectSolid(this.world, x, y, w, h) }
  rectOverlapsCell(b: Body, col: number, row: number): boolean { return rectOverlapsCell(b, col, row) }

  /** Stand or open every barrier by the kit (the labyrinth calls this on re-entry). */
  applyBarriers(): void { applyBarriers(this.world) }

  // ── the hero's acts ───────────────────────────────────────────────────────

  /** The cell the wand aims at. */
  targetCell(): Cell { return targetCell(this.world) }
  cast(): 'conjure' | 'dispel' | 'blocked' { return castWand(this.world) }
  /** A jump press, turned into a takeoff on the next step she can. */
  jump(): void { pressJump(this.world) }
  fireball(): void { throwEmber(this.world) }
  /** Push an ember onto the roll (dropped when full). */
  addAmmo(isSuper: boolean): void { addAmmo(this.world, isSuper) }
  strike(): WeaponKind | 'blocked' { return strikeWeapon(this.world) }
  castSpell(): SpellKind | 'blocked' | 'no-sand' { return castHeldSpell(this.world) }
  nextWeapon(): WeaponKind | null { return nextWeapon(this.world) }
  nextSpell(): SpellKind | null { return nextSpell(this.world) }
  equip(id: CombatSkillId): boolean { return equipSkill(this.world, id) }
  nearInteractable(): (Item & { kind: 'stele' | 'chest' }) | null { return nearInteractable(this.world) }
  interact(): { kind: 'read' | 'taken' | 'again'; id: CombatSkillId } | null { return interactNear(this.world) }
}
