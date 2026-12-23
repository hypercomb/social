// games/bubble/art/screens.spec.ts

import { describe, expect, it } from 'vitest'
import { arenaRound } from '../engine/arena.test.js'
import { BONUS_TIME, CLEAR_TIME, GEM_ROOM_TIME, INTRO_TIME, SCREEN_WIDTH, TRANSITION_TIME } from '../engine/constants.js'
import { BubbleGame } from '../engine/game.js'
import { collectItem } from '../engine/items.js'
import type { World } from '../engine/types.js'
import { GEM_KINDS } from '../engine/types.js'
import { BUBBLE_TAGLINE, BUBBLE_TITLE } from '../identity.js'
import { roundLabel } from '../rounds/campaign.js'
import { WORLDS } from '../rounds/worlds.js'
import type { RoundDefinition } from '../rounds/round-format.js'
import { kitBee, kitReadout, kitRound, kitWorld, recordingCanvas } from './scene-kit.test.js'
import type { KitReadout, RecordingContext } from './scene-kit.test.js'
import { BEE_TEXT_COLORS, DIFFICULTY_TEXT_COLORS, EXTREME_TEXT_COLOR, sceneFont, STIR_VIOLET } from './palette.js'
import {
  BANNER_KEEPSAKE_SIZE, BANNER_LEVEL_WORDS, BubbleScreens, CLEAR_KEEPSAKE_SIZE, DIFFICULTY_BAND_ABOVE, DIFFICULTY_BAND_BELOW, DIFFICULTY_GAME_OVER_Y, DIFFICULTY_TITLE_Y,
  DIFFICULTY_WORD_X, DIFFICULTY_WORDS, difficultyAt, endingText, fittedTitleSize, inDifficultyBand, tallyCardText,
} from './screens.js'
import type { KeepsakeSlotView } from '../engine/types.js'
import { DIFFICULTIES } from '../engine/types.js'
import type { Difficulty } from '../engine/types.js'
import { arenaMaze } from '../engine/arena.test.js'
import { MAZE_CLOCK_WARN } from '../engine/constants.js'
import { climbGoalText, keepsakeHintText, taskCardText } from '../engine/task-fit.js'
import { DETOUR_LABELS } from './hud.js'
import { kitMoth } from './scene-kit.test.js'
import { TREAT_FILLS } from './item-sprites.js'

const START = 'Enter: one bee   2: two bees'

function screen(world: World, over: KitReadout = {}, time = 2): RecordingContext {
  const { recording } = recordingCanvas()
  new BubbleScreens().draw(recording.ctx, kitReadout(world, over), time)
  expect(recording.depth).toBe(0)
  expect(recording.underflow).toBe(false)
  expect(recording.invalidColors).toEqual([])
  expect(recording.effectsAsked).toEqual([])
  return recording
}

function beesIn(definition: RoundDefinition, scores: number[] = [0, 0]): World {
  const world = kitWorld(definition)
  scores.forEach((score, slot) => world.players.push(kitBee(slot === 0 ? 0 : 1, 100 + slot * 300, 400, { score })))
  return world
}

describe('the title', () => {
  it('names the game, says how to start and shows the controls', () => {
    const world = kitWorld(kitRound('meadow'))
    for (const time of [0, 0.4, 2.7, 33]) {
      const texts = screen(world, { state: 'ready', players: [], playerCount: 0 }, time).texts()
      expect(texts).toEqual(expect.arrayContaining([BUBBLE_TITLE, BUBBLE_TAGLINE, START, 'Yellow bee', 'Blue bee']))
    }
  })

  it('says Tab opens the options', () => {
    const world = kitWorld(kitRound('meadow'))
    const texts = screen(world, { state: 'ready', players: [], playerCount: 0 }).texts()
    expect(texts.some(text => text.includes('Tab options'))).toBe(true)
  })
})

describe('the round banner', () => {
  it('shows the world, the round and its name as it comes and goes', () => {
    const definition = kitRound('orchard')
    const world = beesIn(definition)
    const name = WORLDS.find(w => w.id === 'orchard')?.name ?? ''
    expect(name).not.toBe('')
    for (const stateTime of [0, 0.2, 0.9, INTRO_TIME - 0.1, INTRO_TIME + 0.5]) {
      const texts = screen(world, { state: 'intro', stateTime }).texts()
      expect(texts).toEqual(expect.arrayContaining([name, roundLabel([definition], 0), definition.name]))
    }
  })

  it('says the pests are stirred in a round that starts with a thistle held, in the stir\'s violet, and nothing when calm', () => {
    const world = beesIn(kitRound('orchard'))
    const line = 'Thistle held: pests are stirred'
    for (const stir of [1, 3]) {
      const recording = screen(world, { state: 'intro', stateTime: 0.8, stir })
      expect(recording.texts()).toContain(line)
      expect(textFill(recording, line)).toBe(STIR_VIOLET)
    }
    expect(screen(world, { state: 'intro', stateTime: 0.8, stir: 0 }).texts()).not.toContain(line)
  })

  it('tells the bees to take every drop in a bonus room', () => {
    const world = beesIn(kitRound('pond', 'bonus'))
    const texts = screen(world, { state: 'intro', stateTime: 0.8 }).texts()
    expect(texts).toEqual(expect.arrayContaining(['Bonus room', 'Take every honey drop!']))
  })
})

describe('during play', () => {
  it('flashes HURRY for a couple of seconds once the round hurries', () => {
    const world = beesIn(kitRound('storm'))
    expect(screen(world).texts()).not.toContain('HURRY!')
    world.hurry.triggered = true
    world.playTime = world.hurry.at + 0.1
    expect(screen(world).texts()).toContain('HURRY!')
    world.playTime = world.hurry.at + 2.2
    expect(screen(world).texts()).toContain('HURRY!')
    world.playTime = world.hurry.at + 3
    expect(screen(world).texts()).not.toContain('HURRY!')
  })

  it('shows the bonus clock with the drops taken', () => {
    const world = beesIn(kitRound('orchard', 'bonus'))
    expect(world.bonus).not.toBeNull()
    const bonus = world.bonus!
    bonus.collected = 3
    bonus.timer = 4.2
    const texts = screen(world).texts()
    expect(texts).toContain(`3/${bonus.total}`)
    expect(texts).toContain('5')
    for (const timer of [BONUS_TIME, 0, -1]) {
      bonus.timer = timer
      screen(world)
    }
  })

  it('shows no clock in a round that is not a bonus room', () => {
    const world = beesIn(kitRound('meadow'))
    expect(screen(world).texts()).toEqual([])
  })
})

describe('a round is won', () => {
  it('says so, and in a bonus room how many drops were taken', () => {
    expect(screen(beesIn(kitRound('meadow')), { state: 'clear', stateTime: 0.5 }).texts()).toEqual(['Clear!', 'Grab the treats!'])
    const bonusWorld = beesIn(kitRound('orchard', 'bonus'))
    const bonus = bonusWorld.bonus!
    bonus.collected = bonus.total
    expect(screen(bonusWorld, { state: 'clear', stateTime: 0.5 }).texts()[0]).toBe('Perfect!')
    bonus.collected = 0
    const texts = screen(bonusWorld, { state: 'clear', stateTime: 0.5 }).texts()
    expect(texts[0]).toBe('Time!')
    expect(texts[1]).toBe(`0 of ${bonus.total} honey drops`)
    expect(screen(beesIn(kitRound('royal-chamber', 'boss')), { state: 'clear', stateTime: 1 }).texts()).toEqual(['The wax moth is beaten!'])
  })
})

describe('game over', () => {
  it('counts down the chance to continue', () => {
    const world = beesIn(kitRound('honeycomb'))
    const texts = screen(world, { state: 'gameover', stateTime: 2, continueTime: 7.3 }).texts()
    expect(texts).toEqual(expect.arrayContaining(['GAME OVER', 'Continue?', '8', 'Enter: continue']))
  })

  it('offers a new game once the countdown has run out', () => {
    const texts = screen(beesIn(kitRound('honeycomb')), { state: 'gameover', stateTime: 12, continueTime: 0 }).texts()
    // §1.64 / §1.91: the level row shows under the call to start.
    expect(texts).toEqual(['GAME OVER', START, 'Easy', 'Normal', 'Hard', 'Extreme'])
  })
})

describe('the ending', () => {
  it('saves the hive, shows the score, then says which lap is next', () => {
    const world = beesIn(kitRound('royal-chamber', 'boss'), [812000, 633210])
    const early = screen(world, { state: 'ending', stateTime: 1.5, lap: 1 }).texts()
    expect(early).toEqual(expect.arrayContaining(['The hive is saved!', 'Score 812,000']))
    expect(early.some(text => text.startsWith('Lap'))).toBe(false)
    const late = screen(world, { state: 'ending', stateTime: 5, lap: 2 }, 5).texts()
    expect(late).toEqual(expect.arrayContaining(['The hive is saved!', 'Lap 3 next', 'The pests come back faster']))
  })

  it('draws through the whole ending, with one bee or none left', () => {
    const one = beesIn(kitRound('royal-chamber', 'boss'), [100])
    const none = beesIn(kitRound('royal-chamber', 'boss'), [0, 0])
    for (const player of none.players) player.phase = 'out'
    for (let t = 0; t < 9.5; t += 0.37) {
      screen(one, { state: 'ending', stateTime: t }, t)
      screen(none, { state: 'ending', stateTime: t }, t * 1.3)
    }
  })
})

describe('between rounds', () => {
  it('shows nothing over the scroll', () => {
    expect(screen(beesIn(kitRound('meadow')), { state: 'transition', stateTime: 0.5 }).calls.filter(call => call.name !== 'save' && call.name !== 'restore')).toEqual([])
  })
})

// ── the screens as they were before the gem rooms ────────────────────────

/** Folds text into a running checksum (FNV-1a, 32 bits): pins a look without keeping it. */
function fold(hash: number, text: string): number {
  let h = hash
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h
}

describe('the screens of normal rounds and bonus rooms', () => {
  it('draw exactly as before', () => {
    let hash = 2166136261
    for (const definition of [kitRound('meadow'), kitRound('orchard', 'bonus'), kitRound('royal-chamber', 'boss')]) {
      const world = beesIn(definition)
      for (const stateTime of [0, 0.3, 1.2, INTRO_TIME - 0.1]) hash = fold(hash, JSON.stringify(screen(world, { state: 'intro', stateTime }).calls))
      if (world.bonus) {
        for (const timer of [BONUS_TIME, 9.3, 4.2, 0.5, 0]) {
          world.bonus.timer = timer
          world.bonus.collected = 2
          for (const time of [0, 1.234]) hash = fold(hash, JSON.stringify(screen(world, {}, time).calls))
        }
      }
      world.hurry.triggered = true
      world.playTime = world.hurry.at + 0.4
      hash = fold(hash, JSON.stringify(screen(world).calls))
      for (const stateTime of [0.1, 0.5, 1.8]) hash = fold(hash, JSON.stringify(screen(world, { state: 'clear', stateTime }).calls))
      hash = fold(hash, JSON.stringify(screen(world, { state: 'gameover', stateTime: 2, continueTime: 7.3 }).calls))
    }
    // Re-pinned from '84dccf5f' for §1.192's recolour: the bonus room's drops
    // and gems are drawn in TREAT_FILLS; every call else is as before.
    expect(hash.toString(16).padStart(8, '0')).toBe('164daac0')
  })
})

// ── the gem room ─────────────────────────────────────────────────────────

/** A gem room: a kit round with gems where a bonus room has its drops. */
function gemRoom(): RoundDefinition {
  return { ...kitRound('pond', 'bonus', 'pond-gem'), kind: 'gem' }
}

/** Each gem's own fill, the one only it uses: its main colour (§1.192). */
const GEM_FILLS: Readonly<Record<string, string>> = Object.fromEntries(GEM_KINDS.map(gem => [gem, TREAT_FILLS[gem]]))

function gemsDrawn(recording: RecordingContext): string[] {
  const fills = new Set(recording.named('=fillStyle').map(call => String(call.args[0])))
  return GEM_KINDS.filter(gem => fills.has(GEM_FILLS[gem]))
}

/** The fill a piece of text was drawn in. */
function textFill(recording: RecordingContext, text: string): string {
  let fill = ''
  for (const call of recording.calls) {
    if (call.name === '=fillStyle') fill = String(call.args[0])
    if (call.name === 'fillText' && call.args[0] === text) return fill
  }
  return ''
}

/** How far round the clock's wedge reaches, 0..1. */
function clockShare(recording: RecordingContext): number {
  const wedge = recording.named('arc').find(call => call.args[2] === 11.5)
  if (!wedge) return 0
  return (Number(wedge.args[4]) + Math.PI / 2) / (Math.PI * 2)
}

describe('the gem room', () => {
  it('names the room, tells the bees to take every gem and shows the four gems', () => {
    const world = beesIn(gemRoom())
    const recording = screen(world, { state: 'intro', stateTime: 0.8 })
    expect(recording.texts()).toEqual(expect.arrayContaining(['Gem room', 'Take every gem!']))
    expect(gemsDrawn(recording)).toEqual([...GEM_KINDS])
    // A bonus room's banner shows no gems.
    expect(gemsDrawn(screen(beesIn(kitRound('pond', 'bonus')), { state: 'intro', stateTime: 0.8 }))).toEqual([])
  })

  it("runs its clock from the gem room's own shorter time", () => {
    const world = beesIn(gemRoom())
    const bonus = world.bonus!
    expect(bonus.timer).toBe(GEM_ROOM_TIME)
    expect(clockShare(screen(world))).toBeCloseTo(1)
    bonus.timer = GEM_ROOM_TIME / 2
    expect(clockShare(screen(world))).toBeCloseTo(0.5)
    // A bonus room's runs from its own.
    const bonusWorld = beesIn(kitRound('orchard', 'bonus'))
    bonusWorld.bonus!.timer = BONUS_TIME / 2
    expect(clockShare(screen(bonusWorld))).toBeCloseTo(0.5)
  })

  it('turns the count red in the last third of its own time', () => {
    const world = beesIn(gemRoom())
    const bonus = world.bonus!
    bonus.timer = GEM_ROOM_TIME / 3 + 0.5
    const calm = Math.ceil(bonus.timer)
    expect(textFill(screen(world), String(calm))).toBe('#ffffff')
    bonus.timer = GEM_ROOM_TIME / 3 - 0.5
    expect(textFill(screen(world), String(Math.ceil(bonus.timer)))).toBe('#ff6a4a')
    // The same seconds left in a bonus room are already late.
    const bonusWorld = beesIn(kitRound('orchard', 'bonus'))
    bonusWorld.bonus!.timer = GEM_ROOM_TIME / 3 + 0.5
    expect(textFill(screen(bonusWorld), String(calm))).toBe('#ff6a4a')
  })

  it('counts the gems taken beside each gem in turn', () => {
    const world = beesIn(gemRoom())
    const bonus = world.bonus!
    bonus.collected = 2
    const seen = new Set<string>()
    for (let time = 0; time < 4; time += 0.25) {
      const recording = screen(world, {}, time)
      expect(recording.texts()).toContain(`2/${bonus.total}`)
      for (const gem of gemsDrawn(recording)) seen.add(gem)
    }
    expect([...seen].sort()).toEqual([...GEM_KINDS].sort())
  })

  it('says how many gems were taken when it ends', () => {
    const world = beesIn(gemRoom())
    world.bonus!.collected = 1
    const texts = screen(world, { state: 'clear', stateTime: 0.5 }).texts()
    expect(texts[1]).toBe(`1 of ${world.bonus!.total} gems`)
  })
})

// ── a gem room reached the way the game reaches one ──────────────────────

/** One pest, shut in a pen of its own at the right, so the bee is never hurt. */
const PENNED: Readonly<Record<number, string>> = {
  20: '.................####.........',
  21: '.................#..#.........',
  22: '.................#..#.........',
  23: '.................#..#.........',
  24: '...1.............#a.#.........',
}

/** From a round's banner: win it at once and float on to the next round's banner. */
function goOn(game: BubbleGame): void {
  const play = (steps: number): void => {
    for (let i = 0; i < steps; i++) { game.step([]); game.drainEvents() }
  }
  const seconds = (time: number): number => Math.ceil(time * 60) + 1
  if (game.state === 'intro') play(seconds(INTRO_TIME))
  if (game.world.bonus) {
    for (const drop of game.world.items.filter(item => item.floating)) collectItem(game.world, game.players[0], drop)
  } else {
    game.world.enemies = []
  }
  play(1)
  play(seconds(CLEAR_TIME) + seconds(TRANSITION_TIME))
}

describe('a gem room, a detour that is not in the campaign', () => {
  it("names the gem room, not the campaign round the bees came from", () => {
    // In play the game keeps its place in the campaign: roundIndex is the round the bees left.
    const world = beesIn(gemRoom())
    const from = kitRound('pond')
    for (const [rounds, roundIndex] of [[[from], 0], [[from, kitRound('pond', 'bonus')], 1]] as const) {
      const recording = screen(world, { state: 'intro', stateTime: 0.8, rounds, roundIndex })
      expect(recording.texts()).toEqual(expect.arrayContaining(['Gem room', 'Take every gem!']))
      expect(recording.texts()).not.toContain('Round 1')
      expect(recording.texts()).not.toContain('Bonus room')
      expect(gemsDrawn(recording)).toEqual([...GEM_KINDS])
    }
  })

  it('names it in a real game, after a world that ends in its bonus room', () => {
    const gem: RoundDefinition = arenaRound({ 18: '...*....*....*....*....*......' }, { id: 'meadow-gem', name: 'Dewdrop Hollow', kind: 'gem' })
    const bonus = arenaRound({ 18: '..*..*..*..*..*..*..*..*......' }, { id: 'bonus', name: 'bonus', kind: 'bonus' })
    const campaign = [
      arenaRound(PENNED, { id: 'm1', name: 'm1' }), bonus,
      arenaRound(PENNED, { id: 'o1', name: 'o1', world: 'orchard' }),
      arenaRound({ 6: '..............@...............' }, { id: 'boss', name: 'boss', kind: 'boss', world: 'royal-chamber' }),
    ]
    const game = new BubbleGame({ rounds: campaign, seed: 7, gemRooms: { meadow: gem } })
    game.start(1, 0)
    goOn(game)
    goOn(game)
    // The game's own shape: the room in play, the bonus room still its place in the campaign.
    expect(game.state).toBe('intro')
    expect(game.world.definition.id).toBe('meadow-gem')
    expect(game.rounds[game.roundIndex]).toBe(bonus)
    for (let i = 0; i < 30; i++) { game.step([]); game.drainEvents() }
    const { recording } = recordingCanvas()
    new BubbleScreens().draw(recording.ctx, game, 2)
    expect(recording.texts()).toEqual(expect.arrayContaining(['The Meadow', 'Gem room', 'Dewdrop Hollow', 'Take every gem!']))
    expect(recording.texts()).not.toContain('Bonus room')
    expect(gemsDrawn(recording)).toEqual([...GEM_KINDS])
  })
})

describe('the level row under a tap', () => {
  const middle = 256
  const title = (): ReturnType<typeof kitReadout> => kitReadout(beesIn(kitRound('meadow')), { state: 'ready' })

  it('names each level on its word, on the title and on a game over with no continue left', () => {
    for (const [game, rowY] of [
      [title(), DIFFICULTY_TITLE_Y],
      [kitReadout(beesIn(kitRound('meadow')), { state: 'gameover', continueTime: 0 }), DIFFICULTY_GAME_OVER_Y],
    ] as const) {
      DIFFICULTIES.forEach((difficulty, i) => {
        expect(difficultyAt(game, middle + DIFFICULTY_WORD_X[i], rowY), difficulty).toBe(difficulty)
      })
      // The band's edges: its top in, its bottom out.
      expect(difficultyAt(game, middle - 36, rowY - DIFFICULTY_BAND_ABOVE)).toBe('normal')
      expect(difficultyAt(game, middle - 36, rowY + DIFFICULTY_BAND_BELOW)).toBeNull()
    }
  })

  it('splits the row in quarters at the middle and seventy-two either side of it', () => {
    const game = title()
    const y = DIFFICULTY_TITLE_Y
    expect(difficultyAt(game, middle - 72.5, y)).toBe('easy')
    expect(difficultyAt(game, middle - 72, y)).toBe('normal')
    expect(difficultyAt(game, middle - 0.5, y)).toBe('normal')
    expect(difficultyAt(game, middle, y)).toBe('hard')
    expect(difficultyAt(game, middle + 71.5, y)).toBe('hard')
    expect(difficultyAt(game, middle + 72, y)).toBe('extreme')
  })

  it('answers nothing far from the words, though the band runs the whole width', () => {
    const game = title()
    for (const x of [20, 492]) {
      expect(difficultyAt(game, x, DIFFICULTY_TITLE_Y), String(x)).toBeNull()
      expect(inDifficultyBand(game, x, DIFFICULTY_TITLE_Y), String(x)).toBe(true)
    }
  })

  it('has no row in play, in a continue countdown or between rounds', () => {
    const world = beesIn(kitRound('meadow'))
    for (const over of [{ state: 'playing' }, { state: 'gameover', continueTime: 5 }, { state: 'intro' }, { state: 'clear' }] as const) {
      const game = kitReadout(world, over)
      for (const y of [DIFFICULTY_TITLE_Y, DIFFICULTY_GAME_OVER_Y]) {
        expect(difficultyAt(game, middle, y), over.state).toBeNull()
        expect(inDifficultyBand(game, middle, y), over.state).toBe(false)
      }
    }
  })
})

// ── wave 3: the level, continues, detours, cards, the maze, the ending ───

describe('the title\'s level row and controls card', () => {
  const titleWorld = (): World => kitWorld(kitRound('meadow'))
  const onTitle = (difficulty: Difficulty, playerCount = 0): RecordingContext =>
    screen(titleWorld(), { state: 'ready', players: [], playerCount, difficulty })

  it('shows the four words, the chosen one lit in its colour and underlined, the others unlit', () => {
    for (const chosen of DIFFICULTIES) {
      const recording = onTitle(chosen)
      DIFFICULTIES.forEach((level, i) => {
        const word = DIFFICULTY_WORDS[level]
        expect(recording.texts(), chosen).toContain(word)
        expect(textFill(recording, word), `${chosen}: ${level}`).toBe(level === chosen ? DIFFICULTY_TEXT_COLORS[level] : '#bfb3dc')
        const underline = recording.named('fillRect').some(call =>
          call.args[0] === 256 + DIFFICULTY_WORD_X[i] - 20 && call.args[1] === DIFFICULTY_TITLE_Y + 9 && call.args[2] === 40 && call.args[3] === 1.5)
        expect(underline, `${chosen}: ${level}`).toBe(level === chosen)
      })
    }
    expect(DIFFICULTY_TEXT_COLORS.extreme).toBe(EXTREME_TEXT_COLOR)
  })

  it('dims the triangle at the end the chosen level stands on, and neither in the middle', () => {
    /** The fill each end's triangle takes: the fill set after its tip's moveTo. */
    const ends = (recording: RecordingContext): [string, string] => {
      const fills: string[] = []
      let armed = false
      for (const call of recording.calls) {
        if (call.name === 'moveTo' && call.args[1] === DIFFICULTY_TITLE_Y && (call.args[0] === 256 - 153 || call.args[0] === 256 + 153)) armed = true
        if (armed && call.name === '=fillStyle') {
          fills.push(String(call.args[0]))
          armed = false
        }
      }
      return [fills[0], fills[1]]
    }
    const dim = 'rgba(191, 179, 220, 0.3)'
    expect(ends(onTitle(DIFFICULTIES[0]))).toEqual([dim, '#bfb3dc'])
    expect(ends(onTitle('normal'))).toEqual(['#bfb3dc', '#bfb3dc'])
    expect(ends(onTitle('hard'))).toEqual(['#bfb3dc', '#bfb3dc'])
    expect(ends(onTitle(DIFFICULTIES[DIFFICULTIES.length - 1]))).toEqual(['#bfb3dc', dim])
  })

  it('moves the controls card 10 lower, keeps the help line, and shows the shot range keys for one bee and two', () => {
    // The real title's readout: no game has started, so no bees are counted.
    const title = new BubbleGame({ rounds: [kitRound('meadow')], seed: 1 })
    expect(title.state).toBe('ready')
    expect(title.playerCount).toBe(0)
    const one = onTitle('normal', title.playerCount)
    // The card's panel starts at its top-left corner's arc: x 58 + 6, top 262.
    expect(one.named('moveTo').some(call => call.args[0] === 64 && call.args[1] === 262)).toBe(true)
    expect(one.named('moveTo').some(call => call.args[0] === 64 && call.args[1] === 252)).toBe(false)
    expect(one.texts()).toContain('P pause    M mute    Tab options    Esc close')
    // The card lists both bees, so both forms of the range keys show, one under the other, inside the card.
    const texts = one.texts()
    expect(texts).toContain('L: shot range (with the reed pipe)')
    expect(texts).toContain('/ and E: shot range')
    expect(texts.indexOf('L: shot range (with the reed pipe)')).toBeLessThan(texts.indexOf('/ and E: shot range'))
    const help = one.named('fillText').find(call => call.args[0] === 'P pause    M mute    Tab options    Esc close')
    expect(Number(help?.args[2])).toBeLessThanOrEqual(262 + 150 - 6)
  })
})

describe('game over at a level with few continues', () => {
  it('says how many continues are left during the countdown, only when they are counted', () => {
    const world = beesIn(kitRound('honeycomb'))
    const three = screen(world, { state: 'gameover', stateTime: 2, continueTime: 7.3, continuesLeft: 3 })
    expect(three.texts()).toEqual(expect.arrayContaining(['Continue?', '3 continues left']))
    expect(textFill(three, '3 continues left')).toBe('#e8e0ff')
    expect(screen(world, { state: 'gameover', stateTime: 2, continueTime: 7.3, continuesLeft: 1 }).texts()).toContain('1 continue left')
    const endless = screen(world, { state: 'gameover', stateTime: 2, continueTime: 7.3 }).texts()
    expect(endless.some(text => text.includes('continue left') || text.includes('continues left'))).toBe(false)
  })

  it('holds on "No continues left" with no ring and no number, then shows the row', () => {
    const world = beesIn(kitRound('honeycomb'))
    const hold = screen(world, { state: 'gameover', stateTime: 2, continueTime: 2.4, continuesLeft: 0 })
    expect(hold.texts()).toEqual(['GAME OVER', 'No continues left'])
    expect(hold.named('arc')).toEqual([])
    const after = screen(world, { state: 'gameover', stateTime: 6, continueTime: 0, continuesLeft: 0, difficulty: 'hard' })
    expect(after.texts()).toEqual(['GAME OVER', START, 'Easy', 'Normal', 'Hard', 'Extreme'])
    expect(textFill(after, 'Hard')).toBe(DIFFICULTY_TEXT_COLORS.hard)
  })
})

describe('the round banner names the level away from Normal', () => {
  it('adds " · Extreme" after the world in its colour, and nothing at Normal', () => {
    const world = beesIn(kitRound('orchard'))
    const extreme = screen(world, { state: 'intro', stateTime: 0.8, difficulty: 'extreme' })
    expect(extreme.texts()).toContain(' · Extreme')
    expect(textFill(extreme, ' · Extreme')).toBe(EXTREME_TEXT_COLOR)
    for (const level of ['easy', 'hard'] as const) {
      expect(screen(world, { state: 'intro', stateTime: 0.8, difficulty: level }).texts()).toContain(BANNER_LEVEL_WORDS[level])
    }
    const normal = screen(world, { state: 'intro', stateTime: 0.8 })
    expect(normal.texts().some(text => text.includes('·'))).toBe(false)
    expect(BANNER_LEVEL_WORDS.normal).toBe('')
  })

  it('sets the level word right where the measured world name ends', () => {
    // Glyph-true widths that differ from the estimate, as a real face does.
    const glyphs = (text: string, size: number): number => text.length * size * 0.61
    for (const level of ['easy', 'hard', 'extreme'] as const) {
      for (const round of [kitRound('meadow'), kitRound('royal-chamber')]) {
        const { recording } = recordingCanvas()
        recording.textWidth = glyphs
        new BubbleScreens().draw(recording.ctx, kitReadout(beesIn(round), { state: 'intro', stateTime: 0.8, difficulty: level }), 2)
        const place = WORLDS.find(world => world.id === round.world)?.name ?? ''
        const fills = recording.named('fillText')
        const placeX = Number(fills.find(call => call.args[0] === place)?.args[1])
        const levelX = Number(fills.find(call => call.args[0] === BANNER_LEVEL_WORDS[level])?.args[1])
        expect(levelX, `${level} ${place}`).toBeCloseTo(placeX + glyphs(place, 12), 6)
        // The pair is centred on the card by the same widths.
        expect(placeX).toBeCloseTo(-(glyphs(place, 12) + glyphs(BANNER_LEVEL_WORDS[level], 12)) / 2, 6)
      }
    }
  })
})

describe('the intro card\'s lines', () => {
  it('draws the sleepy-pest note under the round label when set, and no line when null', () => {
    const world = beesIn(kitRound('meadow'))
    const note = 'Sleepy pests: 27 s to gather a chain'
    const recording = screen(world, { state: 'intro', stateTime: 0.8, trapHoldNote: note })
    expect(recording.texts()).toContain(note)
    const labelAt = recording.named('fillText').find(call => call.args[0] === 'Round 1')
    const noteAt = recording.named('fillText').find(call => call.args[0] === note)
    expect(Number(noteAt?.args[2])).toBeGreaterThan(Number(labelAt?.args[2]))
    expect(screen(world, { state: 'intro', stateTime: 0.8, trapHoldNote: null }).texts()).not.toContain(note)
  })

  it('draws the task card and the keepsake hint, with the note after the task', () => {
    const world = beesIn(kitRound('meadow'))
    world.task = {
      row: 'chain-3', word: 'chain', count: 3, seconds: 30, pest: null, reward: { kind: 'points', look: 'berry', value: 500 },
      progress: 0, clock: 30, state: 'open', floorArmed: [false, false], missedAt: null,
    }
    world.keepsake = { kind: 'grass-whistle', trigger: 'traps', traps: 0, trapsNeeded: 4, grown: false }
    const note = 'Sleepy pests: 22 s in a bubble'
    const texts = screen(world, { state: 'intro', stateTime: 0.8, trapHoldNote: note }).texts()
    const task = taskCardText(world.task)
    const hint = `Keepsake: ${keepsakeHintText('traps', 4)}`
    expect(texts).toEqual(expect.arrayContaining([task, hint, note]))
    expect(texts.indexOf(task)).toBeLessThan(texts.indexOf(note))
  })

  it('grows the card to hold every line, the last one inside its edge', () => {
    const world = beesIn(kitRound('meadow'))
    world.task = {
      row: 'chain-3', word: 'chain', count: 3, seconds: 30, pest: null, reward: { kind: 'points', look: 'berry', value: 500 },
      progress: 0, clock: 30, state: 'open', floorArmed: [false, false], missedAt: null,
    }
    world.keepsake = { kind: 'grass-whistle', trigger: 'traps', traps: 0, trapsNeeded: 4, grown: false }
    const note = 'Sleepy pests: 22 s in a bubble'
    const recording = screen(world, { state: 'intro', stateTime: 0.8, trapHoldNote: note })
    const last = recording.named('fillText').find(call => call.args[0] === note)
    const edge = Math.max(...recording.named('arcTo').map(call => Number(call.args[1])))
    // The line (11 px, centred on its y) ends at least 6 inside the card's outer edge.
    expect(Number(last?.args[2]) + 5.5 + 6).toBeLessThanOrEqual(edge)
  })

  it('draws a goal climb\'s goal', () => {
    const world = beesIn(kitRound('meadow'))
    const climb = { goal: 'tide' as const, door: { col: 15, row: 1 }, keys: [], levers: [], gates: [], jar: null }
    Object.assign(world, { round: { ...world.round, climb } })
    expect(screen(world, { state: 'intro', stateTime: 0.8 }).texts()).toContain(climbGoalText(climb))
  })
})

describe('detour banners and clear cards', () => {
  it('names each detour, never a number, and says what it holds', () => {
    const world = beesIn(kitRound('meadow'))
    for (const detour of ['maze', 'wander', 'bonus', 'boss', 'gem'] as const) {
      const texts = screen(world, { state: 'intro', stateTime: 0.8, detour, rounds: [kitRound('meadow'), kitRound('pond')], roundIndex: 0 }).texts()
      expect(texts, detour).toContain(DETOUR_LABELS[detour])
      expect(texts, detour).not.toContain('Round 1')
    }
    expect(screen(world, { state: 'intro', stateTime: 0.8, detour: 'maze' }).texts()).toContain('Find the Sun Cell!')
    // A boss detour on the run's last round is the final boss.
    expect(screen(world, { state: 'intro', stateTime: 0.8, detour: 'boss', rounds: [kitRound('meadow')], roundIndex: 0 }).texts()).toContain('Final boss')
    world.boss = kitMoth(256, 150, { kind: 'bullfrog' })
    for (const detour of ['boss', 'wander'] as const) {
      expect(screen(world, { state: 'intro', stateTime: 0.8, detour }).texts(), detour).toContain('Bullfrog')
    }
  })

  it('names the boss on a plan boss room\'s clear card, and keeps the moth\'s line in flat mode', () => {
    const world = beesIn(kitRound('pond', 'boss'))
    world.boss = kitMoth(256, 150, { kind: 'japanese-hornet' })
    expect(screen(world, { state: 'clear', stateTime: 1, detour: 'boss' }).texts()).toEqual(['The giant Japanese hornet is beaten!'])
    expect(screen(world, { state: 'clear', stateTime: 1 }).texts()).toEqual(['The wax moth is beaten!'])
  })

  it('draws the giant Japanese hornet\'s clear title at a size that fits the screen, and the moth\'s at 30', () => {
    const world = beesIn(kitRound('pond', 'boss'))
    world.boss = kitMoth(256, 150, { kind: 'japanese-hornet' })
    const title = 'The giant Japanese hornet is beaten!'
    const recording = screen(world, { state: 'clear', stateTime: 1, detour: 'boss' })
    let font = ''
    for (const call of recording.calls) {
      if (call.name === '=font') font = String(call.args[0])
      if (call.name === 'fillText' && call.args[0] === title) break
    }
    const size = Number(/(\d+)px/.exec(font)?.[1])
    expect(size).toBeLessThan(30)
    expect(font).toBe(sceneFont(size, 900))
    // Estimated width plus its 8-unit outline, and easeOutBack's overshoot, stay inside the screen.
    expect((title.length * size * 0.56 + 8) * 1.1).toBeLessThanOrEqual(SCREEN_WIDTH - 16)
    expect(fittedTitleSize('The wax moth is beaten!', 30, 8)).toBe(30)
    const moth = screen(beesIn(kitRound('royal-chamber', 'boss')), { state: 'clear', stateTime: 1 })
    expect(moth.named('=font').map(call => call.args[0])).toContain(sceneFont(30, 900))
  })

  it('lists each bee\'s tally on a won round\'s card, in its colour, for that round only', () => {
    const world = beesIn(kitRound('meadow'))
    const screens = new BubbleScreens()
    screens.note([
      { type: 'tally', player: 1, sum: 10, kind: 'crown-cake', count: 1 },
      { type: 'tally', player: 0, sum: 20, kind: 'sunflower', count: 2 },
    ], world)
    const { recording } = recordingCanvas()
    screens.draw(recording.ctx, kitReadout(world, { state: 'clear', stateTime: 0.5 }), 1)
    expect(recording.texts()).toEqual(['Clear!', 'Grab the treats!', 'Tally 20: 2 sunflowers', 'Tally 10: 1 crown cake'])
    expect(textFill(recording, 'Tally 20: 2 sunflowers')).toBe(BEE_TEXT_COLORS[0])
    expect(textFill(recording, 'Tally 10: 1 crown cake')).toBe(BEE_TEXT_COLORS[1])
    const other = recordingCanvas().recording
    screens.draw(other.ctx, kitReadout(beesIn(kitRound('pond')), { state: 'clear', stateTime: 0.5 }), 1)
    expect(other.texts()).toEqual(['Clear!', 'Grab the treats!'])
    expect(tallyCardText(40, 'honey-drop', 4)).toBe('Tally 40: 4 honey drops')
  })
})

describe('the hive maze on screen', () => {
  const MAP = ['@..*', ' .*.', '..$.']

  it('shows its clock with the nectar taken, and turns red in its last seconds', () => {
    const { world, maze } = arenaMaze(MAP)
    maze.nectarTaken = 1
    maze.clock = 30.2
    const calm = screen(world)
    expect(calm.texts()).toEqual(expect.arrayContaining(['31', `1/${maze.parsed.nectar.length}`]))
    expect(textFill(calm, '31')).toBe('#ffffff')
    maze.clock = MAZE_CLOCK_WARN - 0.5
    const late = screen(world)
    expect(textFill(late, String(Math.ceil(maze.clock)))).toBe('#ff6a4a')
    // A normal round has no maze clock.
    expect(screen(beesIn(kitRound('meadow'))).texts()).toEqual([])
  })

  it('says Treasure! or Time! when it ends, and how much nectar was taken', () => {
    const { world, maze } = arenaMaze(MAP)
    maze.nectarTaken = 2
    maze.finder = 0
    expect(screen(world, { state: 'clear', stateTime: 0.5 }).texts()).toEqual(['Treasure!', `2 of ${maze.parsed.nectar.length} nectar`])
    maze.finder = -1
    expect(screen(world, { state: 'clear', stateTime: 0.5 }).texts()).toEqual(['Time!', `2 of ${maze.parsed.nectar.length} nectar`])
  })
})

describe('the ending\'s words', () => {
  const world = (): World => beesIn(kitRound('royal-chamber', 'boss'), [100])
  const slot = { world: 'royal-chamber', worldName: 'The Royal Chamber', slot: 20, slots: 20, tier: 'fixed' as const }

  it('names the last boss beaten in plan mode, says the hive is safe without one, and keeps flat mode\'s line', () => {
    const named = screen(world(), { state: 'ending', stateTime: 1.5, slot, lastBoss: 'japanese-hornet' }).texts()
    expect(named).toEqual(expect.arrayContaining(['The giant Japanese hornet is beaten!', 'The hive is safe.']))
    expect(endingText(kitReadout(world(), { slot, lastBoss: 'japanese-hornet' }))).toBe('The giant Japanese hornet is beaten! The hive is safe.')
    expect(endingText(kitReadout(world(), { slot, lastBoss: 'wax-moth' }))).toBe('The wax moth is beaten! The hive is safe.')
    expect(screen(world(), { state: 'ending', stateTime: 1.5, slot }).texts()).toContain('The hive is safe.')
    const flat = screen(world(), { state: 'ending', stateTime: 1.5 }).texts()
    expect(flat).toContain('The hive is saved!')
    expect(flat.some(text => text.includes('beaten'))).toBe(false)
  })
})

describe('the honey shop', () => {
  it('draws the shop screen in the shop state', () => {
    const world = beesIn(kitRound('meadow'))
    const shop = { offers: [], cursor: [0, 0] as const, ready: [false, false] as const, timeLeft: 20 }
    expect(screen(world, { state: 'shop', shop }).texts()).toContain('Honey shop')
  })
})

// ── the world's keepsake slots (d§4.3) ───────────────────────────────────

describe('the keepsake slots on the banner and the clear card', () => {
  const SLOTS: readonly KeepsakeSlotView[] = [
    { look: 'buttercup-locket', held: true },
    { look: 'grass-whistle', held: false },
    { look: 'ladybird-button', held: false },
  ]
  /** Each slot's hexagon: its first point straight above its centre, `size / 2 + 2` out. */
  const hexes = (recording: RecordingContext, size: number): number =>
    recording.named('moveTo').filter(call => Math.abs(Number(call.args[0])) < 1e-9 && Math.abs(Number(call.args[1]) + size / 2 + 2) < 1e-9).length
  /** Strokes in the missing slot's dim outline colour. */
  const dimStrokes = (recording: RecordingContext): number =>
    recording.named('=strokeStyle').filter(call => call.args[0] === 'rgba(255, 236, 190, 0.32)').length

  it('shows the three slots under a normal round\'s banner, a held one lit, the missing ones dim, and grows the card', () => {
    const world = beesIn(kitRound('meadow'))
    const plain = screen(world, { state: 'intro', stateTime: 0.8 })
    const slotted = screen(world, { state: 'intro', stateTime: 0.8, keepsakeSlots: SLOTS })
    expect(hexes(plain, BANNER_KEEPSAKE_SIZE)).toBe(0)
    expect(hexes(slotted, BANNER_KEEPSAKE_SIZE)).toBe(3)
    expect(dimStrokes(slotted)).toBe(2)
    // The held keepsake is drawn inside its hex (its sprite scales to the slot's size).
    expect(slotted.named('scale').some(call => call.args[0] === BANNER_KEEPSAKE_SIZE / 16)).toBe(true)
    expect(plain.named('scale').some(call => call.args[0] === BANNER_KEEPSAKE_SIZE / 16)).toBe(false)
    // The card's panel reaches further up: its top-left arc starts higher.
    const top = (recording: RecordingContext): number => Math.min(...recording.named('moveTo').map(call => Number(call.args[1])))
    expect(top(slotted)).toBeLessThan(top(plain))
    // Null (flat mode) draws as if there were no slots.
    expect(JSON.stringify(screen(world, { state: 'intro', stateTime: 0.8, keepsakeSlots: null }).calls)).toBe(JSON.stringify(plain.calls))
  })

  it('keeps the slots off detours, treat rooms and boss rooms', () => {
    const meadow = beesIn(kitRound('meadow'))
    expect(hexes(screen(meadow, { state: 'intro', stateTime: 0.8, detour: 'wander', keepsakeSlots: SLOTS }), BANNER_KEEPSAKE_SIZE)).toBe(0)
    expect(hexes(screen(beesIn(kitRound('orchard', 'bonus')), { state: 'intro', stateTime: 0.8, keepsakeSlots: SLOTS }), BANNER_KEEPSAKE_SIZE)).toBe(0)
    expect(hexes(screen(beesIn(kitRound('royal-chamber', 'boss')), { state: 'intro', stateTime: 0.8, keepsakeSlots: SLOTS }), BANNER_KEEPSAKE_SIZE)).toBe(0)
  })

  it('shows the slots bigger under the clear card\'s note, with the tallies below them', () => {
    const world = beesIn(kitRound('meadow'))
    const screens = new BubbleScreens()
    screens.note([{ type: 'tally', player: 0, sum: 20, kind: 'sunflower', count: 2 }], world)
    const { recording } = recordingCanvas()
    screens.draw(recording.ctx, kitReadout(world, { state: 'clear', stateTime: 1, keepsakeSlots: SLOTS }), 1)
    expect(hexes(recording, CLEAR_KEEPSAKE_SIZE)).toBe(3)
    expect(dimStrokes(recording)).toBe(2)
    const tally = recording.named('fillText').find(call => call.args[0] === 'Tally 20: 2 sunflowers')
    expect(Number(tally?.args[2])).toBeGreaterThan(62 + CLEAR_KEEPSAKE_SIZE / 2 + 2)
    expect(hexes(screen(world, { state: 'clear', stateTime: 1 }), CLEAR_KEEPSAKE_SIZE)).toBe(0)
  })

  it('pops in the keepsake grown this round: a dim slot at first, then lit', () => {
    const world = beesIn(kitRound('meadow'))
    world.keepsake = { kind: 'grass-whistle', trigger: 'traps', traps: 4, trapsNeeded: 4, grown: true }
    const grown: readonly KeepsakeSlotView[] = [SLOTS[0], { look: 'grass-whistle', held: true }, SLOTS[2]]
    const early = screen(world, { state: 'clear', stateTime: 0.2, keepsakeSlots: grown })
    expect(dimStrokes(early)).toBe(2)
    const late = screen(world, { state: 'clear', stateTime: 1.2, keepsakeSlots: grown })
    expect(dimStrokes(late)).toBe(1)
    // Halfway in, it is drawn scaled by the pop.
    const mid = screen(world, { state: 'clear', stateTime: 0.55, keepsakeSlots: grown })
    expect(dimStrokes(mid)).toBe(1)
    expect(mid.named('scale').some(call => Number(call.args[0]) > 0.01 && Number(call.args[0]) < 1 && call.args[0] === call.args[1]
      && call.args[0] !== CLEAR_KEEPSAKE_SIZE / 16)).toBe(true)
  })
})
