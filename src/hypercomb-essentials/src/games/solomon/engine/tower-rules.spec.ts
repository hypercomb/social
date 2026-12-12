// games/solomon/engine/tower-rules.spec.ts
//
// The room rules a Tower room plays by, one at a time, and the Tower's own
// foe machines (R1 to R10). Every legacy room plays under CLASSIC_RULES and
// is held bit for bit by the golden traces; these specs hold the other side.

import { describe, expect, it } from 'vitest'
import { BRICK, CRACKED, EMPTY, WALL, fromAscii, type AsciiOpts, type LevelDef, type TowerLevel, type TowerMarks } from '../rooms/room-format.js'
import { DROP_KILL, SHOT_HEIGHT, FAIRIES_PER_LIFE, FOE_TUNING, GRAVITY, JUMP_V, LIFE_DRAIN, LIFE_FULL, LIFE_HALF, MAX_AMMO, SCROLL_CAP, SIM_DT, TILE } from './constants.js'
import { Engine } from './engine.js'
import type { RoomEvent } from './events.js'
import { updateFairies, gainFairy, takeItem } from './items.js'
import { updateBattle } from './hush.js'
import { headButt } from './player.js'
import {
  DIAL_SECONDS, HEAD_UNDER_BURN, WADE_JUMP_SHARE, ECHO_DELAY, ECHO_TTL, FIZZ_BOUNCE_SHARE, FIZZ_BOUNCES, FIZZ_SPUTTER_T, GLYPH_CYCLE_T, HARE_SPARK_LIFE,
  RIFT_OPEN_T, SLAG_COOL_T, TOWER_EMBER_CAP, WARREN_INTERVAL, WARREN_SEAL_T, WISPS_PER_LIFE_TOWER,
} from './rules-constants.js'
import { fireTowerShot, type TowerShot } from './fire.js'
import { restoreSnapshot, exportSnapshot } from './snapshot.js'
import type { Enemy, RoomRules } from './types.js'
import { pingResonance, resonanceReach } from './wand.js'
import { rectSolid } from './terrain.js'
import { CRUMBLE_ROOM, DRAUGHT_ROOM, WATER_ROOM } from './tower-arenas.test.js'
import { CRUMBLE_HOLD_S, GUST_CALM_S, GUST_PX_S, GUST_WARN_S, WATER_SLOW_SHARE } from './danger-constants.js'
import { loseLife, type TowerEnemy } from './world.js'

const MARKS: TowerMarks = {
  rootBuds: [], crumble: [], sconces: [], draughts: [], vaultDoor: null, vaultExit: null, keepsake: null, glints: [],
  trader: null, plinths: [], lectern: null, exit: null, boss: null, keySpawn: null, stands: [],
}

/** A room with Tower words (no danger, no boss). */
function towerRoom(art: string[], tower: Partial<TowerLevel> = {}, ascii?: AsciiOpts): LevelDef {
  return { ...fromAscii('tower-rules', art, ascii), tower: { look: 'kiln', danger: 'none', marks: MARKS, foes: [], ...tower } }
}

/** The Tower's own rules, as a Tower room plays them. */
const TOWER: Partial<RoomRules> = { foeRules: 'tower', wispsPerLife: WISPS_PER_LIFE_TOWER, emberCap: TOWER_EMBER_CAP, headBump: 'lift' }

function run(e: Engine, seconds: number, each?: () => void): void {
  for (let i = 0; i < Math.round(seconds / SIM_DT); i++) { e.update(SIM_DT); each?.() }
}

function drained(e: Engine): RoomEvent[] { return e.drainEvents() }

const foeOf = (e: Engine, kind: Enemy['kind']): TowerEnemy => e.enemies.find(f => f.kind === kind)! as TowerEnemy

describe('the room rules', () => {
  it('freezeFoes holds a walker, a rift and a turret still while the candle burns', () => {
    const level = (): LevelDef => fromAscii('freeze', [
      '############',
      '#D.........#',
      '#.....M....#',
      '#P...g....n#',
      '############',
    ])
    const frozen = new Engine(level(), { freezeFoes: true })
    const moving = new Engine(level())
    moving.world.keepEvents = true
    const start = frozen.enemies.map(f => [f.x, f.y, f.state, f.fireCd])
    frozen.shots.push({ x: 200, y: 100, vx: 150, life: 3 })
    run(frozen, 3)
    run(moving, 3)
    expect(frozen.enemies.map(f => [f.x, f.y, f.state, f.fireCd])).toEqual(start)
    expect(frozen.enemies.length).toBe(2)
    expect(frozen.shots).toEqual([{ x: 200, y: 100, vx: 150, life: 3 }])
    expect(frozen.life).toBeLessThan(LIFE_FULL)
    // Without it the walker walks, the rift spawns and the turret fires.
    const happened = drained(moving).map(event => event.type)
    expect(happened).toContain('spawn')
    const turret = (e: Engine): number => e.enemies.find(f => f.kind === 'panel')!.fireCd
    expect(turret(frozen)).toBe(start[1]![3])
    expect(turret(moving)).not.toBe(start[1]![3])
    expect(frozen.drainEvents()).toEqual([])
  })

  it('hushSlow off keeps the duel but not its slow tempo', () => {
    const shares = (hushSlow: boolean): { world: number; opened: boolean } => {
      const e = new Engine(fromAscii('hush', ['##########', '#D.......#', '#P.g.....#', '##########']), { hushSlow })
      e.kit.push('stand')
      let world = 1, opened = false
      for (let i = 0; i < 20; i++) {
        const s = updateBattle(e.world, SIM_DT)
        if (e.battle) opened = true
        world = Math.min(world, s.world)
      }
      return { world, opened }
    }
    expect(shares(true)).toMatchObject({ opened: true })
    expect(shares(true).world).toBeLessThan(1)
    expect(shares(false)).toEqual({ world: 1, opened: true })
  })

  it('dowsing off silences the hum and stills the wisps', () => {
    const level = (): LevelDef => fromAscii('dowse', ['##########', '#D.......#', '#P.......#', '##########'],
      { hidden: [{ col: 6, row: 2, kind: 'jewel', secret: true }] })
    for (const dowsing of [true, false]) {
      const e = new Engine(level(), { dowsing })
      e.grid[2 * e.cols + 6] = EMPTY
      pingResonance(e.world, 5, 2)
      expect(e.resonanceFlash).toBe(dowsing ? 1 : 0)
      e.fairies.push({ x: 40, y: 40, phase: 0, taken: false })
      updateFairies(e.world, 0.5)
      expect(e.fairies[0]!.x !== 40).toBe(dowsing)
    }
  })

  it('resonanceCells reaches as far as the rule says, and a star chart widens it in the Tower', () => {
    const level = (tower: boolean): LevelDef => {
      const art = ['##########', '#D.......#', '#P.......#', '##########']
      const opts = { hidden: [{ col: 7, row: 2, kind: 'jewel' as const, secret: true }] }
      return tower ? towerRoom(art, {}, opts) : fromAscii('reach', art, opts)
    }
    const classic = new Engine(level(false))
    pingResonance(classic.world, 4, 2)
    expect(classic.resonanceFlash).toBe(0)
    const wide = new Engine(level(false), { resonanceCells: 3 })
    pingResonance(wide.world, 4, 2)
    expect(wide.resonanceFlash).toBe(1)
    classic.zodiacHeld = true
    expect(resonanceReach(classic.world)).toBe(2)
    const tower = new Engine(level(true), TOWER)
    expect(resonanceReach(tower.world)).toBe(2)
    tower.zodiacHeld = true
    expect(resonanceReach(tower.world)).toBe(3)
  })

  it('wispsPerLife sets how many wisps make a spare candle', () => {
    for (const [rules, perLife] of [[{}, FAIRIES_PER_LIFE], [TOWER, WISPS_PER_LIFE_TOWER]] as const) {
      const e = new Engine(fromAscii('wisps', ['#####', '#P.D#', '#####']), rules)
      const lives = e.lives
      for (let i = 0; i < perLife - 1; i++) gainFairy(e.world)
      expect(e.lives).toBe(lives)
      gainFairy(e.world)
      expect([e.lives, e.fairyCount]).toEqual([lives + 1, 0])
    }
  })

  it('emberCap stops the tinder rolls; the classic cap stays SCROLL_CAP', () => {
    for (const [rules, cap] of [[{}, SCROLL_CAP], [TOWER, TOWER_EMBER_CAP]] as const) {
      const e = new Engine(fromAscii('embers', ['#####', '#P.D#', '#####']), rules)
      expect(e.ammoCap).toBe(MAX_AMMO)
      for (let i = 0; i < 10; i++) takeItem(e.world, { col: 1, row: 1, kind: 'scroll', taken: false, reveal: 0 })
      expect(e.ammoCap).toBe(cap)
    }
  })

  it('dropKillTiles 1 kills a foe a one-tile fall; the classic rule needs two', () => {
    const fall = (rules: Partial<RoomRules>): boolean => {
      const e = new Engine(fromAscii('drop', [
        '##########',
        '#D.......#',
        '#........#',
        '#....g...#',
        '#P...B...#',
        '##########',
      ]), rules)
      run(e, 0.1)
      e.grid[4 * e.cols + 5] = EMPTY   // the stone under it is lifted
      e.enemies[0]!.x = 5 * TILE + (TILE - e.enemies[0]!.w) / 2
      run(e, 1)
      return e.killCause === 'drop' && e.killFlash > 0
    }
    expect(fall({})).toBe(false)
    expect(fall({ dropKillTiles: 1 })).toBe(true)
    expect(DROP_KILL).toBe(TILE * 1.6)
  })

  it('wardCharges turn a touch aside, and mercy follows', () => {
    const e = new Engine(towerRoom(['#######', '#Pg..D#', '#######']), { ...TOWER, wardCharges: 1 })
    e.world.keepEvents = true
    const lives = e.lives
    const imp = e.enemies[0]!
    imp.x = e.player.x
    imp.fireCd = 99
    e.update(SIM_DT)
    expect(e.world.tower!.wards).toBe(0)
    expect(e.lives).toBe(lives)
    expect(drained(e).some(event => event.type === 'ward-used')).toBe(true)
    e.update(SIM_DT)
    expect(e.lives).toBe(lives)   // mercy
    e.mercy = 0
    e.update(SIM_DT)
    expect(e.lives).toBe(lives - 1)
  })

  it('a banked ward also turns a shot aside', () => {
    const e = new Engine(towerRoom(['#######', '#P...D#', '#######']), { ...TOWER, wardCharges: 1 })
    const lives = e.lives
    e.update(SIM_DT)
    e.shots.push({ x: e.player.x + e.player.w / 2, y: e.player.y + e.player.h / 2, vx: 0, life: 3 })
    e.update(SIM_DT)
    expect([e.lives, e.shots.length, e.world.tower!.wards]).toEqual([lives, 0, 0])
  })

  it("candleOut 'leave' ends the room with no life lost", () => {
    for (const candleOut of ['die', 'leave'] as const) {
      const e = new Engine(fromAscii('vault', ['#######', '#P...D#', '#######']), { candleOut })
      const lives = e.lives
      e.life = LIFE_DRAIN * SIM_DT / 2
      e.update(SIM_DT)
      if (candleOut === 'leave') expect([e.state, e.lives, e.life]).toEqual(['complete', lives, 0])
      else expect([e.state, e.lives]).toEqual(['playing', lives - 1])
    }
  })

  it("headBump 'lift' lifts a stone in one bump; 'crack' cracks it first", () => {
    for (const headBump of ['crack', 'lift'] as const) {
      const e = new Engine(fromAscii('bump', ['#######', '#.B...#', '#.....#', '#P...D#', '#######']), { headBump })
      e.player.x = 2 * TILE + 4
      e.player.y = 2 * TILE
      headButt(e.world, e.player, 2 * TILE - 2)
      expect(e.tileAt(2, 1)).toBe(headBump === 'lift' ? EMPTY : CRACKED)
    }
  })
})

describe('the Tower finds', () => {
  const finds = (): LevelDef => towerRoom([
    '##########',
    '#D.......#',
    '#........#',
    '#P...b...#',
    '##########',
  ])

  it('a chime frees its wisp at its own cell in the Tower, at the door elsewhere', () => {
    const tower = new Engine(finds(), TOWER)
    takeItem(tower.world, tower.items[0]!)
    expect(tower.fairies[0]).toMatchObject({ x: 5 * TILE + TILE / 2, y: 3 * TILE + TILE / 2 })
    const classic = new Engine(fromAscii('chime', ['##########', '#D.......#', '#P...b...#', '##########']))
    takeItem(classic.world, classic.items[0]!)
    expect(classic.fairies[0]).toMatchObject({ x: TILE + TILE / 2, y: TILE + TILE / 2 })
  })

  it('a half drop sets the candle to half, as it always has', () => {
    const e = new Engine(finds(), TOWER)
    e.life = 100
    takeItem(e.world, { col: 1, row: 1, kind: 'hourglassHalf', taken: false, reveal: 0 })
    expect(e.life).toBe(LIFE_HALF)
  })

  it('the sun dial holds the candle still for its seconds', () => {
    const e = new Engine(finds(), TOWER)
    takeItem(e.world, { col: 1, row: 1, kind: 'pageTime', taken: false, reveal: 0 })
    const life = e.life
    run(e, DIAL_SECONDS - 0.5)
    expect(e.life).toBe(life)
    run(e, 1)
    expect(e.life).toBeLessThan(life)
    expect(e.pageTime).toBe(true)
  })

  it('the moon dial halves how far the foes go', () => {
    const level = (): LevelDef => towerRoom(['################', '#D.............#', '#P.....g.......#', '################'])
    const plain = new Engine(level(), TOWER)
    const moon = new Engine(level(), TOWER)
    takeItem(moon.world, { col: 1, row: 1, kind: 'pageSpace', taken: false, reveal: 0 })
    const x0 = plain.enemies[0]!.x
    run(plain, 0.5)
    run(moon, 0.5)
    expect(moon.enemies[0]!.x - x0).toBeCloseTo((plain.enemies[0]!.x - x0) / 2, 5)
  })
})

describe('the Vault door', () => {
  const vaultRoom = (door: boolean): LevelDef => towerRoom([
    '##########',
    '#D.......#',
    '#....P.#.#',
    '##########',
  ], door ? { marks: { ...MARKS, vaultDoor: { col: 7, row: 2 } } } : {}, { hidden: [] })

  it('opens to a cast aimed right at it, and only there', () => {
    const e = new Engine(vaultRoom(true), TOWER)
    e.world.keepEvents = true
    run(e, 0.2)
    e.facing = 1
    e.player.x = 6 * TILE + (TILE - e.player.w) / 2
    expect(e.cast()).toBe('conjure')
    expect(e.world.tower!.vaultOpen).toBe(true)
    expect(e.tileAt(7, 2)).toBe(WALL)
    expect(drained(e)).toContainEqual({ type: 'vault-door', cell: { col: 7, row: 2 } })
    expect(e.cast()).toBe('blocked')
    const plainWall = new Engine(vaultRoom(false), TOWER)
    run(plainWall, 0.2)
    plainWall.facing = 1
    plainWall.player.x = 6 * TILE + (TILE - plainWall.player.w) / 2
    expect(plainWall.cast()).toBe('blocked')
  })

  it('hums while it is shut and dowsing is on; dowsing off makes it silent, never shut for good', () => {
    for (const dowsing of [true, false]) {
      const e = new Engine(vaultRoom(true), { ...TOWER, dowsing })
      pingResonance(e.world, 5, 2)
      expect(e.resonanceFlash).toBe(dowsing ? 1 : 0)
      e.world.tower!.vaultOpen = true
      pingResonance(e.world, 5, 2)
      expect(e.resonanceFlash).toBe(dowsing ? 1 : 0)
    }
  })

  it('ends the room, with no life lost, when the hero reaches its way out', () => {
    const exitRoom = (exit: boolean): LevelDef => towerRoom(['#########', '#P......#', '#######D#', '#########'],
      exit ? { marks: { ...MARKS, vaultExit: { col: 3, row: 1 } } } : {})
    for (const exit of [true, false]) {
      const e = new Engine(exitRoom(exit), TOWER)
      const lives = e.lives
      e.input.right = true
      for (let i = 0; i < Math.round(2 / SIM_DT) && e.player.x < 4 * TILE && e.state === 'playing'; i++) e.update(SIM_DT)
      expect([e.state, e.lives]).toEqual([exit ? 'complete' : 'playing', lives])
      if (!exit) expect(e.player.x).toBeGreaterThanOrEqual(4 * TILE)
    }
  })
})

describe('a lost life in a Tower room', () => {
  it('keeps the stones, the finds and the door; the hero and the foes go back', () => {
    const level = towerRoom(['##########', '#D.......#', '#P..K..g.#', '##########'])
    const e = new Engine(level, TOWER)
    e.grid[1 * e.cols + 4] = BRICK
    takeItem(e.world, e.items[0]!)
    e.player.x = 3 * TILE
    e.enemies[0]!.x = 2 * TILE
    e.ammo.push(false)
    loseLife(e.world, 'foe')
    expect(e.tileAt(4, 1)).toBe(BRICK)
    expect([e.items[0]!.taken, e.doorOpen, e.ammo.length]).toEqual([true, true, 1])
    expect(e.player.x).toBe(TILE + (TILE - e.player.w) / 2)
    expect(e.enemies[0]!.x).toBe(7 * TILE + (TILE - e.enemies[0]!.w) / 2)
    expect(e.life).toBe(LIFE_FULL)
    // A classic room starts over whole.
    const classic = new Engine(fromAscii('again', ['##########', '#D.......#', '#P..K....#', '##########']))
    classic.grid[1 * classic.cols + 4] = BRICK
    takeItem(classic.world, classic.items[0]!)
    loseLife(classic.world, 'foe')
    expect([classic.tileAt(4, 1), classic.items[0]!.taken, classic.doorOpen]).toEqual([EMPTY, false, false])
  })

  it("lifts a stone laid where the hero or a foe starts, and keeps the room's own stones", () => {
    const level = towerRoom(['##########', '#D.......#', '#P....Bg.#', '##########'])
    const e = new Engine(level, TOWER)
    e.player.x = 3 * TILE
    e.enemies[0]!.x = 4 * TILE
    e.grid[2 * e.cols + 1] = BRICK
    e.grid[2 * e.cols + 7] = CRACKED
    e.grid[2 * e.cols + 4] = BRICK
    loseLife(e.world, 'foe')
    expect([e.tileAt(1, 2), e.tileAt(7, 2), e.tileAt(4, 2), e.tileAt(6, 2)]).toEqual([EMPTY, EMPTY, BRICK, BRICK])
    const p = e.player, foe = e.enemies[0]!
    expect(rectSolid(e.world, p.x, p.y, p.w, p.h)).toBe(false)
    expect(rectSolid(e.world, foe.x, foe.y, foe.w, foe.h)).toBe(false)
    const x0 = p.x
    e.input.right = true
    run(e, 0.3)
    expect(e.player.x).toBeGreaterThan(x0 + TILE / 2)
  })

  it('leaves the Tower state out of a save', () => {
    const e = new Engine(towerRoom(['##########', '#D.......#', '#P.....g.#', '##########']), TOWER)
    fireTowerShot(e.world, 'coal', 100, 40, 10, -10, 1)
    expect((e.enemies[0] as TowerEnemy).towerFoe).toBeDefined()
    const keys: string[] = []
    const walk = (value: unknown): void => {
      if (Array.isArray(value)) value.forEach(walk)
      else if (value && typeof value === 'object') for (const [key, inner] of Object.entries(value)) { keys.push(key); walk(inner) }
    }
    walk(exportSnapshot(e.world))
    expect(keys.filter(key => key.startsWith('tower'))).toEqual([])
    expect((e.enemies[0] as TowerEnemy).towerFoe).toBeDefined()
    expect((e.shots[0] as TowerShot).towerShot).toBeDefined()
  })

  it('is never restored from a save', () => {
    const e = new Engine(towerRoom(['#######', '#P...D#', '#######']), TOWER)
    const save = exportSnapshot(e.world)
    expect(restoreSnapshot(e.world, save)).toBe(false)
    const classic = new Engine(fromAscii('save', ['#######', '#P...D#', '#######']))
    expect(restoreSnapshot(classic.world, exportSnapshot(classic.world))).toBe(true)
  })
})

describe('a Tower foe part', () => {
  const level = (speed: number, wake: number): LevelDef =>
    towerRoom(['################', '#D.............#', '#P.....g.......#', '################'], { foes: [{ index: 0, look: 'imp', speed, wake }] })

  it('runs its foe at its speed', () => {
    const half = new Engine(level(0.5, 0), TOWER)
    const full = new Engine(level(1, 0), TOWER)
    expect(half.world.tower!.foeScale).toEqual([0.5])
    const x0 = full.enemies[0]!.x
    run(half, 0.5)
    run(full, 0.5)
    expect(half.enemies[0]!.x - x0).toBeCloseTo((full.enemies[0]!.x - x0) / 2, 5)
  })

  it('keeps its foe asleep for its wake', () => {
    const e = new Engine(level(1, 1), TOWER)
    const x0 = e.enemies[0]!.x
    run(e, 0.9)
    expect(e.enemies[0]!.x).toBe(x0)
    run(e, 0.5)
    expect(e.enemies[0]!.x).not.toBe(x0)
  })
})

describe('the Tower foes (R1-R10)', () => {
  it('R1: the imp hops up onto one stone and turns at two; it never breaks stone', () => {
    const art = [
      '################',
      '#D.............#',
      '#.........#....#',
      '#.....g.B.#P...#',
      '################',
    ]
    // Classic: the chasing imp punches the stone in its way.
    const classic = new Engine(fromAscii('imp', art))
    classic.world.keepEvents = true
    run(classic, 4)
    expect(drained(classic).some(event => event.type === 'smash')).toBe(true)
    const e = new Engine(towerRoom(art), TOWER)
    e.world.keepEvents = true
    const imp = foeOf(e, 'goblin')
    const y0 = imp.y
    let rose = false, highest = y0
    run(e, 6, () => { highest = Math.min(highest, imp.y); if (imp.state === 'rise') rose = true })
    expect(rose).toBe(true)
    expect(highest).toBeLessThan(y0 - TILE)
    expect(e.tileAt(8, 3)).toBe(BRICK)
    expect(drained(e).some(event => event.type === 'smash')).toBe(false)
  })

  it('R1: the imp turns from a stack of two and walks away from it', () => {
    // The hero waits on the imp's own row past the stack, so the imp chases
    // her into it: under the classic rules it punches the stack open, under
    // the Tower's it turns, gives up the chase and walks off.
    const art = [
      '################',
      '#D.............#',
      '#.......B......#',
      '#....g..B....P.#',
      '################',
    ]
    const classic = new Engine(fromAscii('imp-stack', art))
    classic.world.keepEvents = true
    classic.enemies[0]!.dir = 1
    run(classic, 3)
    const classicBroke = drained(classic).some(event => event.type === 'smash')
      || classic.tileAt(8, 2) !== BRICK || classic.tileAt(8, 3) !== BRICK
    expect(classicBroke).toBe(true)
    const e = new Engine(towerRoom(art), TOWER)
    e.world.keepEvents = true
    const imp = foeOf(e, 'goblin')
    imp.dir = 1
    const y0 = imp.y
    let turned = false, rose = false, rightmost = imp.x + imp.w, widest = 0
    run(e, 4, () => {
      if (imp.dir === -1) turned = true
      if (imp.state === 'rise') rose = true
      rightmost = Math.max(rightmost, imp.x + imp.w)
      if (turned) widest = Math.max(widest, 8 * TILE - (imp.x + imp.w))
    })
    expect(turned).toBe(true)
    expect(rose).toBe(false)
    // It does not stay pressed against the stack facing away: it walks more than a tile off.
    expect(widest).toBeGreaterThan(TILE)
    // Up against the stone (a box reaches under a pixel into the next cell), never on it.
    expect(rightmost).toBeLessThan(8 * TILE + 1)
    expect(imp.y).toBeGreaterThanOrEqual(y0 - 1)
    expect([e.tileAt(8, 2), e.tileAt(8, 3)]).toEqual([BRICK, BRICK])
    expect(drained(e).some(event => event.type === 'smash')).toBe(false)
  })

  it('R2: the kiln face lobs a coal that tops out near a tile and a half and burns where it lands', () => {
    const e = new Engine(towerRoom([
      '################',
      '#D.............#',
      '#..............#',
      '#.r........#..P#',
      '################',
    ]), TOWER)
    let coal: TowerShot | null = null, apex = Infinity, landedAt: number | null = null, burnt = 0
    const kiln = foeOf(e, 'gargoil')
    let launchX = 0, launchY = 0
    run(e, 4, () => {
      const shot = e.shots[0] as TowerShot | undefined
      // The kiln face patrols, so the coal leaves from where it stands when it lobs.
      if (shot && !coal) { coal = shot; launchX = kiln.x + kiln.w; launchY = kiln.y + kiln.h * SHOT_HEIGHT }
      if (coal && e.shots.includes(coal)) {
        apex = Math.min(apex, coal.y)
        if (coal.towerShot!.rest > 0) { landedAt ??= coal.x; burnt += SIM_DT }
      }
    })
    expect(coal!.towerShot!.kind).toBe('coal')
    expect((launchY - apex) / TILE).toBeGreaterThan(1.3)
    expect((launchY - apex) / TILE).toBeLessThan(1.7)
    // It comes down on its own floor three tiles out (within a fixed step), not
    // past it as an arc worked out for landing at its launch height would.
    expect((landedAt! - launchX) / TILE).toBeGreaterThan(2.85)
    expect((landedAt! - launchX) / TILE).toBeLessThan(3.05)
    expect(burnt).toBeGreaterThan(0.4)
    expect(burnt).toBeLessThan(0.6)
    expect(e.tileAt(11, 3)).toBe(WALL)
  })

  it('R3: the tortoise rolls two slag balls a second apart', () => {
    const e = new Engine(towerRoom([
      '################',
      '#D.............#',
      '#..............#',
      '#.a........#..P#',
      '################',
    ]), TOWER)
    const times: number[] = []
    let t = 0
    run(e, 4, () => {
      t += SIM_DT
      for (const s of e.shots as TowerShot[]) if (s.towerShot?.kind === 'slag' && !(s as { seen?: boolean }).seen) { (s as { seen?: boolean }).seen = true; times.push(t) }
    })
    expect(times.length).toBe(2)
    expect(times[1]! - times[0]!).toBeCloseTo(1, 1)
  })

  it('R3: a slag ball that stops against stone cools into a stone', () => {
    const e = new Engine(towerRoom(['##########', '#D.......#', '#P.......#', '##########']), TOWER)
    fireTowerShot(e.world, 'slag', 4 * TILE, 2 * TILE + TILE / 2, TILE * 3, 0, 12)
    run(e, 2.5)
    expect(e.shots.length).toBe(1)
    run(e, SLAG_COOL_T)
    expect(e.shots.length).toBe(0)
    expect(e.tileAt(8, 2)).toBe(BRICK)
  })

  it('R4: the hare moves only in hops, and thumps a short spark at the hero', () => {
    const e = new Engine(towerRoom([
      '################',
      '#D.............#',
      '#..............#',
      '#...s......#..P#',
      '################',
    ]), TOWER)
    const hare = foeOf(e, 'saramandor')
    hare.fireCd = 99
    const floorY = hare.y
    let movedOnGround = false, hopped = false
    let x = hare.x
    run(e, 3, () => {
      if (hare.y >= floorY - 0.01 && Math.abs(hare.x - x) > 0.01 && hare.vx === 0) movedOnGround = true
      if (hare.y < floorY - 1) hopped = true
      x = hare.x
    })
    expect(hopped).toBe(true)
    expect(movedOnGround).toBe(false)
    hare.fireCd = 0
    hare.dir = 1
    let spark: TowerShot | null = null, sparkSteps = 0
    run(e, 2, () => {
      const s = (e.shots as TowerShot[]).find(shot => shot.towerShot?.kind === 'spark')
      if (s) { spark ??= s; sparkSteps += 1 }
    })
    expect(spark).not.toBeNull()
    expect(sparkSteps * SIM_DT).toBeLessThanOrEqual(HARE_SPARK_LIFE + SIM_DT)
  })

  it('R5: the murk seeps through one stone and turns at two, breaking neither', () => {
    const art = (stones: string): string[] => ['################', '#D.............#', `#h...${stones}.......#`, '#..............#', '#P.............#', '################']
    const one = new Engine(towerRoom(art('B.')), TOWER)
    const murk = foeOf(one, 'ghost')
    murk.dir = 1
    let past = false
    run(one, 4, () => { if (murk.x > 6 * TILE) past = true })
    expect(past).toBe(true)
    expect(one.tileAt(5, 2)).toBe(BRICK)
    const two = new Engine(towerRoom(art('BB')), TOWER)
    const blocked = foeOf(two, 'ghost')
    blocked.dir = 1
    let furthest = 0
    run(two, 4, () => { furthest = Math.max(furthest, blocked.x + blocked.w) })
    expect(furthest).toBeLessThanOrEqual(5 * TILE + 1)
    expect([two.tileAt(5, 2), two.tileAt(6, 2)]).toEqual([BRICK, BRICK])
    // Classic: it smashes the stone.
    const classic = new Engine(fromAscii('murk', art('B.')))
    classic.enemies[0]!.dir = 1
    run(classic, 4)
    expect(classic.tileAt(5, 2)).toBe(EMPTY)
  })

  it('R6: the owlet dives at where the hero stood when it marked her, and perches on the first stone', () => {
    const e = new Engine(towerRoom([
      '################',
      '#D.............#',
      '#.......l......#',
      '#..............#',
      '#..............#',
      '#....P.........#',
      '################',
    ]), TOWER)
    const owl = foeOf(e, 'neul')
    let marked: { x: number; y: number } | null = null
    let reached = Infinity
    run(e, 3, () => {
      if (owl.state === 'windup' && !marked) {
        marked = { x: e.player.x + e.player.w / 2, y: e.player.y + e.player.h / 2 }
        e.player.x = 13 * TILE   // she steps away: the dive still goes where she was
      }
      if (marked && owl.state === 'swoop') reached = Math.min(reached, Math.hypot(owl.x + owl.w / 2 - marked.x, owl.y + owl.h / 2 - marked.y))
    })
    expect(marked).not.toBeNull()
    expect(reached).toBeLessThan(4)
    // A stone in the way: it perches there.
    const perch = new Engine(towerRoom([
      '################',
      '#D.............#',
      '#.......l......#',
      '#......BB......#',
      '#..............#',
      '#....P.........#',
      '################',
    ]), TOWER)
    const bird = foeOf(perch, 'neul')
    let perched = false
    run(perch, 3, () => { if (bird.state === 'stun') perched = true })
    expect(perched).toBe(true)
    expect([perch.tileAt(7, 3), perch.tileAt(8, 3)]).toEqual([BRICK, BRICK])
  })

  it('R7: the fizz slows with every bounce, sputters out, then starts again at full speed', () => {
    const e = new Engine(towerRoom(['########', '#D.....#', '#......#', '#..k...#', '#......#', '#......#', '########', '#P.....#', '########']), TOWER)
    const fizz = foeOf(e, 'sparkball')
    const speed = (): number => Math.hypot(fizz.vx, fizz.vy)
    const full = speed()
    let bounces = 0, sputtered = 0, restarted = false
    const speeds: number[] = []
    run(e, 14, () => {
      if (fizz.bounces > bounces) { bounces = fizz.bounces; speeds.push(speed()) }
      if (fizz.state === 'stun') sputtered += SIM_DT
      if (sputtered > 0 && fizz.state === 'patrol' && !restarted) { restarted = true; expect(speed()).toBeCloseTo(full, 5) }
    })
    expect(speeds[0]).toBeCloseTo(full * FIZZ_BOUNCE_SHARE, 5)
    expect(bounces).toBeGreaterThanOrEqual(FIZZ_BOUNCES)
    expect(sputtered).toBeGreaterThan(FIZZ_SPUTTER_T - 0.1)
    expect(restarted).toBe(true)
  })

  it('R8: the echo replays the hero\'s path two seconds late, then fades for nothing', () => {
    const e = new Engine(towerRoom([
      '################',
      '#D.............#',
      '#.........o....#',
      '#..............#',
      '#P.............#',
      '################',
    ]), TOWER)
    const echo = foeOf(e, 'demonhead')
    const x0 = echo.x, y0 = echo.y
    const p0 = e.player.x
    e.input.right = true
    run(e, 1)
    e.input.right = false
    run(e, 0.9)
    const walked = e.player.x - p0
    expect(echo.x).toBeCloseTo(x0, 5)
    expect(echo.y).toBeCloseTo(y0, 5)
    run(e, ECHO_DELAY)
    expect(echo.x - x0).toBeCloseTo(walked, 0)
    const score = e.score
    run(e, ECHO_TTL)
    expect(echo.alive).toBe(false)
    expect(e.killCause).toBe('expire')
    expect(e.score).toBe(score)
  })

  it('R9: the watch glyph spits one grit each time its eye opens, and grit breaks no stone', () => {
    const e = new Engine(towerRoom(['##########', '#D.......#', '#n...B..P#', '##########']), TOWER)
    const glyph = foeOf(e, 'panel')
    glyph.dir = 1
    run(e, GLYPH_CYCLE_T * 3)
    expect(e.shotFlash).toBe(3)
    expect(e.tileAt(5, 2)).toBe(BRICK)
  })

  it('R10: an echo rift opens only when a stone is laid or lifted near it, once a stir', () => {
    const e = new Engine(towerRoom(['##########', '#D.......#', '#...M....#', '#P.......#', '##########']), TOWER)
    run(e, 5)
    expect(e.spawnFlash).toBe(0)
    e.facing = 1
    expect(e.cast()).toBe('conjure')
    run(e, RIFT_OPEN_T + 0.1)
    expect(e.spawnFlash).toBe(1)
    run(e, 5)
    expect(e.spawnFlash).toBe(1)
  })

  it('R10: a warren lets a hare out while the hero is near, and a stone on its hole seals it', () => {
    const near = new Engine(towerRoom(['##########', '#D.......#', '#........#', '#P..m....#', '##########']), TOWER)
    run(near, WARREN_INTERVAL + 0.1)
    expect(near.spawnFlash).toBe(1)
    const far = new Engine(towerRoom(['######################', '#D...................#', '#...................P#', '#..m.................#', '######################']), TOWER)
    run(far, WARREN_INTERVAL * 2)
    expect(far.spawnFlash).toBe(0)
    const sealed = new Engine(towerRoom(['##########', '#D.......#', '#........#', '#P.m.....#', '##########']), TOWER)
    run(sealed, 0.2)
    sealed.facing = 1
    sealed.player.x = 2 * TILE + (TILE - sealed.player.w) / 2
    expect(sealed.cast()).toBe('conjure')
    expect(sealed.tileAt(3, 3)).toBe(BRICK)
    sealed.grid[3 * sealed.cols + 3] = EMPTY
    run(sealed, WARREN_SEAL_T - 0.5)
    expect(sealed.spawnFlash).toBe(0)
  })
})

/** A fixture room with its danger swapped (the 'none' twin is the contrast). */
function withDanger(level: LevelDef, danger: TowerLevel['danger'], enemies: LevelDef['enemies'] = []): LevelDef {
  return { ...level, enemies, tower: { ...level.tower!, danger } }
}

describe('where the rules meet the dangers', () => {
  it('water: a jump from the water leaves at WADE_JUMP_SHARE of its speed and rises less', () => {
    const jump = (danger: TowerLevel['danger']): { vy: number; rise: number } => {
      const e = new Engine(withDanger(WATER_ROOM, danger), { tidePinned: true })
      e.world.keepEvents = true
      run(e, 0.3)
      e.drainEvents()
      const y0 = e.player.y
      let vy = 0, top = y0
      e.input.jump = true
      run(e, 1.5, () => {
        if (e.drainEvents().some(event => event.type === 'jump') && vy === 0) vy = e.player.vy
        top = Math.min(top, e.player.y)
      })
      return { vy, rise: y0 - top }
    }
    const wet = jump('water'), dry = jump('none')
    expect(dry.vy).toBeLessThan(0)
    expect(wet.vy - dry.vy).toBeCloseTo(JUMP_V * (1 - WADE_JUMP_SHARE), 6)
    expect(wet.rise).toBeLessThan(dry.rise)
  })

  it('water: the candle burns HEAD_UNDER_BURN times faster while her head is under', () => {
    const burnt = (danger: TowerLevel['danger']): number => {
      const e = new Engine(withDanger(WATER_ROOM, danger), { tidePinned: true })
      const before = e.life
      e.update(SIM_DT)
      return before - e.life
    }
    expect(burnt('water')).toBeCloseTo(LIFE_DRAIN * HEAD_UNDER_BURN * SIM_DT, 9)
    expect(burnt('none')).toBeCloseTo(LIFE_DRAIN * SIM_DT, 9)
  })

  it('water: an imp wading the floor covers WATER_SLOW_SHARE of its dry stride', () => {
    const imp = [{ col: 8, row: 10, kind: 'goblin' as const, dir: 1 as const }]
    const stride = (danger: TowerLevel['danger']): number => {
      const e = new Engine(withDanger(WATER_ROOM, danger, imp), { ...TOWER, tidePinned: true })
      const foe = foeOf(e, 'goblin')
      const x0 = foe.x
      run(e, 1)
      expect(foe.alive).toBe(true)
      return Math.abs(foe.x - x0)
    }
    const dry = stride('none')
    expect(dry).toBeGreaterThan(TILE)
    expect(Math.abs(stride('water') / dry - WATER_SLOW_SHARE)).toBeLessThan(0.05)
  })

  it('crumble: an imp landing on a crumble stone sets it off on the very step it lands', () => {
    const e = new Engine(withDanger(CRUMBLE_ROOM, 'crumble', [{ col: 11, row: 7, kind: 'goblin', dir: 1 }]))
    e.world.keepEvents = true
    // The hero waits on the floor, far from both stones. The imp starts just
    // high enough over the far stone to land flush on it after FALL steps: the
    // room's own crumble pass would see it only on the step after.
    e.player.x = 6 * TILE + 2
    e.player.y = 11 * TILE - e.player.h
    e.world.onGround = false
    const imp = foeOf(e, 'goblin')
    const FALL = 6
    imp.y -= GRAVITY * SIM_DT * SIM_DT * FALL * (FALL + 1) / 2
    let landed = -1, warned = -1
    for (let i = 1; i <= 30 && warned < 0; i++) {
      e.update(SIM_DT)
      if (landed < 0 && Math.abs(imp.y + imp.h - 8 * TILE) < 1e-6) landed = i
      const warn = e.drainEvents().some(event => event.type === 'danger' && event.phase === 'warn'
        && event.cell?.col === 11 && event.cell.row === 8)
      if (warn) warned = i
    }
    expect(landed).toBe(FALL)
    expect(warned).toBe(landed)
    run(e, CRUMBLE_HOLD_S + 0.1)
    expect(e.tileAt(11, 8)).toBe(EMPTY)
  })

  it('draught: a gust carries a hovering owlet; without one it hangs in place', () => {
    const owlet = [{ col: 7, row: 4, kind: 'neul' as const, dir: 1 as const }]
    const drift = (danger: TowerLevel['danger']): number => {
      const e = new Engine(withDanger(DRAUGHT_ROOM, danger, owlet), TOWER)
      const foe = foeOf(e, 'neul')
      foe.fireCd = 1000
      run(e, GUST_CALM_S + GUST_WARN_S)
      const x0 = foe.x
      run(e, 0.5)
      expect(foe.state).toBe('hover')
      return foe.x - x0
    }
    expect(drift('draught')).toBeCloseTo(GUST_PX_S * SIM_DT * Math.round(0.5 / SIM_DT), 6)
    expect(drift('none')).toBe(0)
  })
})
