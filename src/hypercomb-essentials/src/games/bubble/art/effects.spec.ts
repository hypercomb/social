// games/bubble/art/effects.spec.ts

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PLAYER_HEIGHT, WORLD_HEIGHT, WORLD_WIDTH } from '../engine/constants.js'
import type { EnemyState, GameEvent, LuckySecret, PlayerSlot, PlayerState, PowerUpKind, ProjectileState, StagedPerk } from '../engine/types.js'
import { STAGED_PERKS } from '../engine/types.js'
import { BubbleEffects, factorText, perkStageText, RANGE_MARK_TIME, stirWords, trophyText } from './effects.js'
import { BEE_TEXT_COLORS, EXTREME_TEXT_COLOR, POWER_GOLD, SCENE_INK } from './palette.js'
import { TREAT_FILLS } from './item-sprites.js'
import { kitBee, recordingCanvas } from './scene-kit.test.js'
import type { RecordingContext } from './scene-kit.test.js'

const powerIcons = vi.hoisted(() => [] as string[])

vi.mock('./item-sprites.js', async importOriginal => ({
  ...await importOriginal<typeof import('./item-sprites.js')>(),
  drawItem: () => undefined,
  drawProjectile: () => undefined,
  drawFlood: () => undefined,
  drawTreatIcon: () => undefined,
  drawPowerIcon: (_ctx: unknown, power: string) => {
    powerIcons.push(power)
  },
}))

beforeEach(() => {
  powerIcons.length = 0
})

const DEFEAT: GameEvent = { type: 'defeat', kind: 'ant', chain: 1, score: 600, player: 0, shielded: false, factor: 1, x: 120, y: 200 }

/** A pest beaten by `player` with its wax shield up. */
const shieldedDefeat = (player: PlayerSlot | -1): GameEvent =>
  ({ type: 'defeat', kind: 'ant', chain: 1, score: player === -1 ? 0 : 600, player, shielded: true, factor: 1, x: 120, y: 200 })

function age(effects: BubbleEffects, seconds: number): void {
  for (let t = 0; t < seconds; t += 1 / 60) effects.update(1 / 60)
}

function drawn(effects: BubbleEffects, time = 1, viewTop?: number): RecordingContext {
  const { recording } = recordingCanvas()
  effects.draw(recording.ctx, time, viewTop)
  expect(recording.depth).toBe(0)
  expect(recording.underflow).toBe(false)
  expect(recording.invalidColors).toEqual([])
  expect(recording.effectsAsked).toEqual([])
  return recording
}

describe('BubbleEffects', () => {
  it('starts empty and draws nothing but its own save and restore', () => {
    const effects = new BubbleEffects()
    expect(effects.count).toBe(0)
    expect(effects.shaking).toBe(false)
    expect(effects.shake()).toEqual({ x: 0, y: 0 })
    expect(drawn(effects).texts()).toEqual([])
  })

  it('pops the points up where a pest was beaten, with stars, then lets them go', () => {
    const effects = new BubbleEffects()
    effects.handle([DEFEAT])
    expect(effects.count).toBeGreaterThan(1)
    expect(drawn(effects).texts()).toContain('+600')
    age(effects, 0.5)
    expect(drawn(effects).texts()).toContain('+600')
    age(effects, 1)
    expect(effects.count).toBe(0)
    expect(drawn(effects).texts()).toEqual([])
  })

  it('makes every kind of happening into something, safely', () => {
    const effects = new BubbleEffects()
    const events: GameEvent[] = [
      DEFEAT,
      { type: 'defeat', kind: 'hornet', chain: 7, score: 20000, player: 1, shielded: false, factor: 1, x: 300, y: 100 },
      { type: 'defeat', kind: 'wasp', chain: 2, score: 1500, player: 0, shielded: true, factor: 1, x: 260, y: 140 },
      { type: 'collect', player: 1, item: 'pear', value: 700, source: 'drop', x: 330, y: 380 },
      { type: 'collect', player: 0, item: 'clover', value: 100, source: 'drop', x: 200, y: 200 },
      { type: 'pop', cargo: 'empty', chain: 1, player: 0, x: 80, y: 300 },
      { type: 'pop', cargo: 'enemy', chain: 2, player: 0, x: 90, y: 300 },
      { type: 'bounce', player: 0, x: 100, y: 300 },
      { type: 'trap', kind: 'beetle', player: 0, x: 180, y: 300 },
      { type: 'escape', kind: 'ant', x: 280, y: 300 },
      { type: 'treat', treat: 'berry', shielded: false, x: 320, y: 200 },
      { type: 'treat', treat: 'honeycomb', shielded: true, x: 340, y: 200 },
      { type: 'power-up', power: 'nectar', x: 420, y: 200 },
      { type: 'special', special: 'honey', player: 0, x: 400, y: 300 },
      { type: 'special', special: 'stinger', player: -1, x: 380, y: 300 },
      { type: 'stinger-hit', player: 0, target: 'pest', x: 200, y: 300 },
      { type: 'stinger-hit', player: 0, target: 'block', x: 24, y: 300 },
      { type: 'shoot', projectile: 'bee-stinger', x: 10, y: 10 },
      { type: 'stun' },
      { type: 'chaser', x: 40, y: 40 },
      { type: 'letter', player: 1, letter: 2 },
      { type: 'word', player: 0 },
      { type: 'extra-life', player: 1 },
      { type: 'bonus-perfect', score: 5000 },
      { type: 'warp', rounds: 3 },
      { type: 'death', player: 0, x: 100, y: 380 },
      { type: 'boss-hit', hp: 20, x: 256, y: 150 },
      { type: 'boss-storm', x: 256, y: 150 },
      { type: 'boss-defeated', x: 256, y: 150 },
      { type: 'jump', player: 0 },
      { type: 'blow', player: 0 },
      { type: 'shoot', projectile: 'spark', x: 10, y: 10 },
      { type: 'hurry' },
      { type: 'respawn', player: 0 },
      { type: 'round-clear', index: 0 },
    ]
    effects.handle(events)
    for (const moment of [0, 0.05, 0.3, 0.9, 1.7]) {
      age(effects, moment)
      drawn(effects, moment)
    }
    const fresh = new BubbleEffects()
    fresh.handle(events)
    const texts = drawn(fresh).texts()
    expect(texts).toEqual(expect.arrayContaining(['+20,000', '+700', '+100', 'HONEY!', 'Extra bee!', 'Perfect! +5,000']))
    expect(texts.some(text => text.includes('3 rounds'))).toBe(true)
    expect(powerIcons).toContain('clover')
  })

  it('shakes on a lost bee and on the moth\'s blows, then settles', () => {
    const effects = new BubbleEffects()
    effects.handle([{ type: 'death', player: 0, x: 100, y: 380 }])
    expect(effects.shaking).toBe(true)
    effects.update(1 / 60)
    const kick = effects.shake()
    expect(Math.hypot(kick.x, kick.y)).toBeGreaterThan(0)
    age(effects, 1)
    expect(effects.shaking).toBe(false)
    expect(effects.shake()).toEqual({ x: 0, y: 0 })
    effects.handle([{ type: 'boss-hit', hp: 3, x: 1, y: 1 }])
    expect(effects.shaking).toBe(true)
  })

  it('glows a fresh letter for about a second', () => {
    const effects = new BubbleEffects()
    effects.handle([{ type: 'letter', player: 1, letter: 4 }])
    expect(effects.letterGlow(1, 4)).toBe(1)
    expect(effects.letterGlow(0, 4)).toBe(0)
    expect(effects.letterGlow(1, 9)).toBe(0)
    expect(effects.letterGlow(1, -1)).toBe(0)
    age(effects, 0.5)
    expect(effects.letterGlow(1, 4)).toBeGreaterThan(0.3)
    expect(effects.letterGlow(1, 4)).toBeLessThan(0.7)
    age(effects, 0.7)
    expect(effects.letterGlow(1, 4)).toBe(0)
  })

  it('keeps to its budget however much happens at once', () => {
    const effects = new BubbleEffects()
    const pops: GameEvent[] = []
    for (let i = 0; i < 400; i++) pops.push({ type: 'pop', cargo: 'empty', chain: 1, player: 0, x: i, y: 100 })
    for (let i = 0; i < 100; i++) pops.push({ ...DEFEAT, x: i })
    effects.handle(pops)
    expect(effects.count).toBeLessThanOrEqual(320 + 32)
    expect(drawn(effects).texts().length).toBeLessThanOrEqual(32)
  })

  it('ignores a happening with no place', () => {
    const effects = new BubbleEffects()
    effects.handle([{ ...DEFEAT, x: Number.NaN }, { type: 'pop', cargo: 'empty', chain: 1, player: 0, x: 1, y: Number.POSITIVE_INFINITY }])
    expect(drawn(effects).texts()).toEqual([])
  })

  it('drops the scene\'s effects when the scene changes, but not the letters\' glow', () => {
    for (const change of [
      { type: 'transition', from: 0, to: 1 },
      { type: 'round-start', index: 2 },
      { type: 'game-over' },
      { type: 'ending', lap: 1 },
    ] as GameEvent[]) {
      const effects = new BubbleEffects()
      effects.handle([DEFEAT, { type: 'stun' }, { type: 'letter', player: 0, letter: 0 }])
      effects.handle([change])
      expect(effects.count, change.type).toBe(0)
      expect(effects.letterGlow(0, 0), change.type).toBe(1)
    }
  })

  it('clears everything at once, shake and glow too', () => {
    const effects = new BubbleEffects()
    effects.handle([DEFEAT, { type: 'death', player: 0, x: 1, y: 1 }, { type: 'letter', player: 0, letter: 0 }])
    effects.clear()
    expect(effects.count).toBe(0)
    expect(effects.shaking).toBe(false)
    expect(effects.letterGlow(0, 0)).toBe(0)
  })

  it('takes a long gap between frames as one short step', () => {
    const effects = new BubbleEffects()
    effects.handle([DEFEAT])
    effects.update(30)
    expect(effects.count).toBeGreaterThan(0)
    effects.update(0)
    effects.update(-1)
    effects.update(Number.NaN)
    expect(effects.count).toBeGreaterThan(0)
  })

  it('makes each new happening into something: a bounce on a trampoline, a raindrop, a lucky score', () => {
    const happenings: GameEvent[] = [
      { type: 'trampoline', player: 0, x: 100, y: 300 },
      { type: 'trampoline', player: -1, x: 200, y: 300 },
      { type: 'rain-hit', player: 1, x: 300, y: 200 },
      { type: 'lucky', player: 0, secret: 'clover', x: 120, y: 380 },
    ]
    for (const happening of happenings) {
      const effects = new BubbleEffects()
      effects.handle([happening])
      expect(effects.count, happening.type).toBeGreaterThan(0)
      for (const moment of [0, 0.1, 0.4]) {
        age(effects, moment)
        drawn(effects, moment)
      }
    }
  })

  it('dips the pad for a moment and squashes a ring out from a bounce, smaller for a pest', () => {
    const ringAt = (recording: RecordingContext, x: number): number[] | undefined =>
      recording.named('ellipse').find(call => call.args[0] === x)?.args.slice(1, 4) as number[] | undefined
    const effects = new BubbleEffects()
    effects.handle([{ type: 'trampoline', player: 1, x: 100, y: 300 }, { type: 'trampoline', player: -1, x: 400, y: 300 }])
    age(effects, 0.05)
    const early = drawn(effects)
    // The dip: a curve sagging under the pad, where the bounce was.
    expect(early.named('moveTo').map(call => call.args)).toEqual(expect.arrayContaining([[100 - 9, 300], [400 - 6, 300]]))
    expect(early.named('quadraticCurveTo').some(call => call.args[0] === 100 && (call.args[1] as number) > 300)).toBe(true)
    const bee = ringAt(early, 100)!
    const pest = ringAt(early, 400)!
    expect(bee[0]).toBe(300)
    expect(bee[1]).toBeGreaterThan(pest[1])
    expect(bee[2]).toBeLessThan(bee[1])
    // The dip is over within a fifth of a second; the ring has spread and is going.
    age(effects, 0.15)
    const later = drawn(effects)
    expect(later.named('moveTo').some(call => call.args[0] === 100 - 9 && call.args[1] === 300)).toBe(false)
    expect(ringAt(later, 100)![1]).toBeGreaterThan(bee[1])
    age(effects, 0.2)
    expect(ringAt(drawn(effects), 100)).toBeUndefined()
  })

  it('starts a flight\'s flutter and a glide\'s petal at the bee, once the renderer says where it is', () => {
    for (const kind of ['fly', 'glide'] as const) {
      const effects = new BubbleEffects()
      effects.handle([{ type: kind, player: 1 }])
      // Nothing yet: the event does not say where the bee is.
      expect(effects.count, kind).toBe(0)
      effects.anchor([kitBee(0, 100, 300)])
      expect(effects.count, kind).toBe(0)
      effects.handle([{ type: kind, player: 1 }])
      effects.anchor([kitBee(0, 100, 300), kitBee(1, 380, 200)])
      expect(effects.count, kind).toBeGreaterThan(0)
      // Asked again, there is nothing more to start.
      const count = effects.count
      effects.anchor([kitBee(1, 380, 200)])
      expect(effects.count, kind).toBe(count)
      const recording = drawn(effects)
      const near = (call: { args: readonly unknown[] }): boolean => Math.abs((call.args[0] as number) - 380) < 30
      if (kind === 'fly') expect(recording.named('arc').filter(near).length, kind).toBe(count)
      else expect(recording.named('translate').filter(near).length, kind).toBe(1)
    }
  })

  it('puffs at the tail of a bee that shot its stinger, behind it whichever way it faces', () => {
    for (const [slot, facing, tail] of [[0, 1, 380 - 11], [1, -1, 380 + 11]] as const) {
      const effects = new BubbleEffects()
      effects.handle([{ type: 'special', special: 'stinger', player: slot, x: 380, y: 187 }])
      // Nothing yet: the bee's tail is found when the renderer says where the bee is.
      expect(effects.count).toBe(0)
      effects.anchor([kitBee(slot, 380, 200, { facing })])
      expect(effects.count).toBeGreaterThan(4)
      const arcs = drawn(effects).named('arc')
      expect(arcs.length).toBe(effects.count)
      for (const arc of arcs) expect(arc.args[0]).toBe(tail)
    }
  })

  it('puffs where a stinger no bee shot set out from', () => {
    const effects = new BubbleEffects()
    effects.handle([{ type: 'special', special: 'stinger', player: -1, x: 250, y: 150 }])
    expect(effects.count).toBeGreaterThan(4)
    for (const arc of drawn(effects).named('arc')) expect(arc.args[0]).toBe(250)
  })

  it('puffs where the stinger set out, not at the tail, when its bee is not in play to have shot it', () => {
    // A dying bee's chain reached a stinger bubble at (400, 100): the bubble shot
    // it, so the puff goes there and never at the tumbling bee's tail (x 69).
    const shooters: Readonly<Record<string, PlayerState[]>> = {
      dying: [kitBee(0, 80, 300, { phase: 'dying', phaseTime: 0.4 })],
      carried: [kitBee(0, 80, 300, { phase: 'carried' })],
      out: [kitBee(0, 80, 300, { phase: 'out' })],
      'not drawn': [kitBee(1, 80, 300)],
      'no bees': [],
    }
    for (const [name, players] of Object.entries(shooters)) {
      const effects = new BubbleEffects()
      effects.handle([{ type: 'special', special: 'stinger', player: 0, x: 400, y: 100 }])
      expect(effects.count, name).toBe(0)
      effects.anchor(players)
      expect(effects.count, name).toBeGreaterThan(4)
      const arcs = drawn(effects).named('arc')
      expect(arcs.length, name).toBe(effects.count)
      for (const arc of arcs) expect(arc.args[0], name).toBe(400)
      // The wisps spread no more than 2 up or down from where it set out.
      for (const arc of arcs) expect(Math.abs((arc.args[1] as number) - 100), name).toBeLessThanOrEqual(2)
      expect(effects.stingFlick(0), name).toBe(0)
      expect(effects.stingFlick(1), name).toBe(0)
    }
  })

  it('flicks the tail of a bee in play that shot its stinger, from the frame it is found, for about a sixth of a second', () => {
    const effects = new BubbleEffects()
    expect([effects.stingFlick(0), effects.stingFlick(1)]).toEqual([0, 0])
    effects.handle([{ type: 'special', special: 'stinger', player: 1, x: 380, y: 187 }])
    // Not before the renderer says where the bee is.
    expect(effects.stingFlick(1)).toBe(0)
    effects.anchor([kitBee(0, 100, 300), kitBee(1, 380, 200)])
    expect([effects.stingFlick(0), effects.stingFlick(1)]).toEqual([0, 1])
    // It eases back to rest: quick at first, then gently.
    const seen: number[] = []
    for (let i = 0; i < 8; i++) {
      effects.update(1 / 60)
      seen.push(effects.stingFlick(1))
    }
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeLessThanOrEqual(seen[i - 1])
    expect(seen[0]).toBeGreaterThan(0.75)
    expect(seen[0]).toBeLessThan(1)
    expect(1 - seen[0]).toBeGreaterThan(seen[seen.length - 2] - seen[seen.length - 1])
    expect(seen[seen.length - 1]).toBeGreaterThan(0)
    effects.update(0.05)
    expect(effects.stingFlick(1)).toBe(0)
    expect(effects.stingFlick(0)).toBe(0)
    // Paused (no time passing) it holds; a change of scene ends it.
    effects.handle([{ type: 'special', special: 'stinger', player: 0, x: 100, y: 287 }])
    effects.anchor([kitBee(0, 100, 300)])
    effects.update(0)
    expect(effects.stingFlick(0)).toBe(1)
    effects.handle([{ type: 'transition', from: 0, to: 1 }])
    expect(effects.stingFlick(0)).toBe(0)
  })

  it('flares the wax shield of the bee that beat a pest in it, for a moment; a plain defeat, or one for no bee, flares nothing', () => {
    const effects = new BubbleEffects()
    expect([effects.shieldFlare(0), effects.shieldFlare(1)]).toEqual([0, 0])
    effects.handle([DEFEAT, shieldedDefeat(-1)])
    expect([effects.shieldFlare(0), effects.shieldFlare(1)]).toEqual([0, 0])
    effects.handle([shieldedDefeat(1)])
    expect([effects.shieldFlare(0), effects.shieldFlare(1)]).toEqual([0, 1])
    // It fades, quick at first and then gently, and is gone within half a second.
    const seen: number[] = []
    for (let i = 0; i < 20; i++) {
      effects.update(1 / 60)
      seen.push(effects.shieldFlare(1))
    }
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeLessThan(seen[i - 1])
    expect(seen[0]).toBeGreaterThan(0.85)
    expect(seen[0]).toBeLessThan(1)
    expect(1 - seen[0]).toBeGreaterThan(seen[seen.length - 2] - seen[seen.length - 1])
    expect(seen[seen.length - 1]).toBeGreaterThan(0)
    expect(effects.shieldFlare(0)).toBe(0)
    effects.update(0.1)
    expect(effects.shieldFlare(1)).toBe(0)
    // Each pest beaten in it flares it afresh; paused it holds; a change of scene ends it.
    effects.handle([shieldedDefeat(0)])
    effects.update(0.2)
    effects.handle([shieldedDefeat(0)])
    effects.update(0)
    expect(effects.shieldFlare(0)).toBe(1)
    effects.handle([{ type: 'round-start', index: 1 }])
    expect(effects.shieldFlare(0)).toBe(0)
    effects.handle([shieldedDefeat(1)])
    effects.clear()
    expect(effects.shieldFlare(1)).toBe(0)
  })

  it('throws small amber stars where a bee\'s stinger beats a pest, and dust where it strikes a block', () => {
    const pest = new BubbleEffects()
    pest.handle([{ type: 'stinger-hit', player: 0, target: 'pest', x: 200, y: 300 }])
    const defeat = new BubbleEffects()
    defeat.handle([DEFEAT])
    expect(pest.count).toBe(3)
    expect(drawn(pest).named('=fillStyle').map(call => call.args[0])).toEqual(expect.arrayContaining(['#ffb21e']))
    // Smaller than the stars a defeat throws.
    const widest = (effects: BubbleEffects): number =>
      Math.max(...drawn(effects).named('moveTo').map(call => Math.abs(call.args[1] as number)))
    expect(widest(pest)).toBeLessThan(widest(defeat))
    const block = new BubbleEffects()
    block.handle([{ type: 'stinger-hit', player: 1, target: 'block', x: 24, y: 300 }])
    expect(block.count).toBeGreaterThan(0)
    for (const moment of [0, 0.1, 0.4]) {
      age(block, moment)
      drawn(block, moment)
    }
  })

  it('forgets a flight that began when the scene changed before its bee was found', () => {
    const effects = new BubbleEffects()
    effects.handle([{ type: 'glide', player: 0 }, { type: 'transition', from: 0, to: 1 }])
    effects.anchor([kitBee(0, 100, 300)])
    expect(effects.count).toBe(0)
    effects.handle([{ type: 'fly', player: 0 }])
    effects.clear()
    effects.anchor([kitBee(0, 100, 300)])
    expect(effects.count).toBe(0)
  })

  it('keeps a lucky score a secret: a sparkle round its bee, and not a word', () => {
    const secrets: LuckySecret[] = ['shoe', 'wings', 'umbrella', 'thistle', 'rose', 'clover', 'mint', 'wax-shield', 'gem-key']
    for (const secret of secrets) {
      const effects = new BubbleEffects()
      effects.handle([{ type: 'lucky', player: 1, secret, x: 200, y: 300 }])
      expect(effects.count, secret).toBeGreaterThan(8)
      expect(drawn(effects).texts(), secret).toEqual([])
      expect(powerIcons, secret).toEqual([])
    }
  })

  it('leaves the wind to the scene: a gust makes no effect of its own', () => {
    const effects = new BubbleEffects()
    effects.handle([
      { type: 'gust', phase: 'warn', direction: 1 },
      { type: 'gust', phase: 'start', direction: -1 },
      { type: 'gust', phase: 'end', direction: -1 },
    ])
    expect(effects.count).toBe(0)
  })

  it('names each new perk as it is collected, with its picture', () => {
    const names: [PowerUpKind, string][] = [
      ['shoe', 'Shoe: Shift runs'], ['wings', 'Wings: one tank of flight'], ['umbrella', 'Umbrella: hold jump to glide'],
      ['thistle', 'Thistle: three bubbles'], ['rose', 'Rose: treats come to you'],
    ]
    for (const [power, name] of names) {
      powerIcons.length = 0
      const effects = new BubbleEffects()
      effects.handle([{ type: 'collect', player: 0, item: power, value: 100, source: 'drop', x: 200, y: 300 }])
      expect(drawn(effects).texts(), power).toContain(name)
      expect(powerIcons, power).toEqual([power])
    }
  })

  it('glints a gem in its own colours, any other treat in gold', () => {
    // Every glint takes the last colour of its burst's list.
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.9)
    const colours = (item: 'amber' | 'sky-sapphire' | 'berry'): string[] => {
      const effects = new BubbleEffects()
      effects.handle([{ type: 'collect', player: 0, item, value: 1000, source: 'drop', x: 200, y: 300 }])
      const recording = drawn(effects)
      return recording.named('=fillStyle').map(call => String(call.args[0]))
    }
    try {
      expect(colours('sky-sapphire')).toContain('#2f6fe0')
      expect(colours('amber')).toContain('#e07a10')
      expect(colours('berry')).toContain('#ffb33a')
      expect(colours('berry')).not.toContain('#2f6fe0')
    } finally {
      random.mockRestore()
    }
  })

  it('keeps the banners and their glints where they are on the screen, whatever the view; the rest moves with the round', () => {
    const translations = (viewTop: number): { banner: number[]; points: number[]; recording: RecordingContext } => {
      const effects = new BubbleEffects()
      effects.handle([{ type: 'word', player: 0 }, { ...DEFEAT, x: 120, y: 600 }])
      age(effects, 0.2)
      const recording = drawn(effects, 1, viewTop)
      const moves = recording.named('translate').map(call => call.args as number[])
      return {
        banner: moves.filter(([x]) => x === WORLD_WIDTH / 2).map(([, y]) => y),
        points: moves.filter(([x]) => x === 120).map(([, y]) => y),
        recording,
      }
    }
    const still = translations(0)
    const moved = translations(400)
    expect(moved.banner).toEqual(still.banner)
    expect(still.banner[0]).toBeLessThan(WORLD_HEIGHT / 2)
    expect(moved.points[0]).toBeCloseTo(still.points[0] - 400, 9)
    // The round's motes and glints are drawn moved up by the view, the banner's glints after it is undone.
    const calls = moved.recording.calls
    const up = calls.findIndex(call => call.name === 'translate' && call.args[0] === 0 && call.args[1] === -400)
    const back = calls.findIndex(call => call.name === 'translate' && call.args[0] === 0 && call.args[1] === 400)
    expect(up).toBeGreaterThan(-1)
    expect(back).toBeGreaterThan(up)
    const bannerGlint = (call: { name: string; args: readonly unknown[] }): boolean =>
      call.name === 'arc' && Math.abs((call.args[0] as number) - WORLD_WIDTH / 2) < 80 && Math.abs((call.args[1] as number) - WORLD_HEIGHT * 0.36) < 80
    expect(calls.slice(up, back).some(bannerGlint)).toBe(false)
    expect(calls.slice(back).some(bannerGlint)).toBe(true)
    // A one-screen round's view moves nothing.
    expect(still.recording.named('translate').filter(call => call.args[0] === 0)).toEqual([])
  })

  it('takes a view that is not a number as no view', () => {
    const effects = new BubbleEffects()
    effects.handle([DEFEAT])
    const plain = drawn(effects).calls.map(call => call.name)
    expect(drawn(effects, 1, Number.NaN).calls.map(call => call.name)).toEqual(plain)
  })

  it('leaves a wisp behind drifting smoke', () => {
    const effects = new BubbleEffects()
    effects.wisp(100, 100)
    expect(effects.count).toBe(1)
    age(effects, 3)
    expect(effects.count).toBe(0)
  })

  describe('the stir (the multi-shot\'s price)', () => {
    /** A bee in play holding the thistle, switched on. */
    const thistleBee = (slot: PlayerSlot, centerX: number, bottom: number, over: Partial<PlayerState> = {}): PlayerState => {
      const bee = kitBee(slot, centerX, bottom, over)
      bee.powers.thistle = true
      return bee
    }
    /** Where each stir popup was put: the translate before its words. */
    const stirSpots = (recording: RecordingContext): { text: string; x: number; y: number }[] => {
      const spots: { text: string; x: number; y: number }[] = []
      let at: readonly unknown[] = [Number.NaN, Number.NaN]
      for (const call of recording.calls) {
        if (call.name === 'translate') at = call.args
        if (call.name === 'fillText' && String(call.args[0]).startsWith('Pests')) {
          spots.push({ text: String(call.args[0]), x: at[0] as number, y: at[1] as number })
        }
      }
      return spots.filter((spot, index) => spots.findIndex(other => other.text === spot.text) === index)
    }

    it('says the stir over the bee whose thistle stirs it, once the renderer says where it is, and its calm over the same bee', () => {
      const effects = new BubbleEffects()
      effects.handle([{ type: 'stir', stage: 1, from: 0 }])
      // Nothing yet: the event does not say which bee stirs.
      expect(drawn(effects).texts()).toEqual([])
      effects.anchor([kitBee(0, 100, 300), thistleBee(1, 380, 200)])
      const stirred = stirSpots(drawn(effects, 1))
      expect(stirred.map(spot => spot.text)).toEqual(['Pests stir!'])
      expect(stirred[0].x).toBe(380)
      expect(stirred[0].y).toBeLessThan(200 - PLAYER_HEIGHT)
      expect(stirred[0].y).toBeGreaterThan(200 - PLAYER_HEIGHT - 40)
      // Asked again, there is nothing more to say.
      effects.anchor([kitBee(0, 100, 300), thistleBee(1, 380, 200)])
      expect(drawn(effects).texts().filter(text => text.startsWith('Pests'))).toEqual(['Pests stir!'])
      // The bee loses its thistle with a life: the calm shows over it, and replaces the stir.
      effects.handle([{ type: 'stir', stage: 0, from: 1 }])
      effects.anchor([kitBee(0, 100, 300), kitBee(1, 300, 260, { phase: 'dying' })])
      const calmed = stirSpots(drawn(effects, 1))
      expect(calmed.map(spot => spot.text)).toEqual(['Pests calm'])
      expect(calmed[0].x).toBe(300)
      expect(calmed[0].y).toBeLessThan(260 - PLAYER_HEIGHT)
    })

    it('says a rise as a rise, and a fall that leaves the pests stirred as nothing', () => {
      expect(stirWords(1, 0)).toBe('Pests stir!')
      expect(stirWords(2, 1)).toBe('Pests stir more!')
      expect(stirWords(3, 1)).toBe('Pests stir more!')
      expect(stirWords(0, 3)).toBe('Pests calm')
      expect(stirWords(1, 2)).toBeNull()
      expect(stirWords(1, 3)).toBeNull()
      expect(stirWords(2, 3)).toBeNull()
    })

    it('shows no popup for a fall that leaves the pests stirred, and keeps the one on screen', () => {
      const effects = new BubbleEffects()
      effects.handle([{ type: 'stir', stage: 2, from: 0 }])
      effects.anchor([thistleBee(0, 100, 300)])
      effects.handle([{ type: 'stir', stage: 1, from: 2 }])
      effects.anchor([thistleBee(0, 100, 300)])
      expect(drawn(effects, 1).texts().filter(text => text.startsWith('Pests'))).toEqual(['Pests stir!'])
    })

    it('between bees at the same stage, keeps to the bee that stirred last, and says a rise there', () => {
      const effects = new BubbleEffects()
      effects.handle([{ type: 'stir', stage: 1, from: 0 }])
      effects.anchor([thistleBee(1, 380, 200)])
      effects.handle([{ type: 'stir', stage: 2, from: 1 }])
      effects.anchor([thistleBee(0, 100, 300), thistleBee(1, 380, 200)])
      const spots = stirSpots(drawn(effects, 1))
      expect(spots.map(spot => spot.text)).toEqual(['Pests stir more!'])
      expect(spots[0].x).toBe(380)
    })

    it('hands the stir to the other bee when the first loses its thistle, so the calm shows over the bee whose thistle ended it', () => {
      const effects = new BubbleEffects()
      effects.handle([{ type: 'stir', stage: 1, from: 0 }])
      effects.anchor([thistleBee(0, 100, 300), thistleBee(1, 380, 200)])
      expect(stirSpots(drawn(effects, 1))[0].x).toBe(100)
      // A loses its thistle; B still holds it, so the stage stays and no event comes.
      effects.anchor([kitBee(0, 100, 300), thistleBee(1, 380, 200)])
      effects.anchor([kitBee(0, 100, 300), thistleBee(1, 380, 200)])
      // Then B loses it: the calm is B's.
      effects.handle([{ type: 'stir', stage: 0, from: 1 }])
      effects.anchor([kitBee(0, 100, 300), kitBee(1, 380, 200)])
      const spots = stirSpots(drawn(effects, 1))
      expect(spots.map(spot => spot.text)).toEqual(['Pests calm'])
      expect(spots[0].x).toBe(380)
    })

    it('says it across the middle when no bee is found to hang it on', () => {
      const effects = new BubbleEffects()
      effects.handle([{ type: 'stir', stage: 0, from: 1 }])
      effects.anchor([kitBee(0, 100, 300)])
      const spots = stirSpots(drawn(effects, 1))
      expect(spots.map(spot => spot.text)).toEqual(['Pests calm'])
      expect(spots[0].x).toBe(WORLD_WIDTH / 2)
    })

    it('forgets a stir whose bee was not found before the scene changed', () => {
      const effects = new BubbleEffects()
      effects.handle([{ type: 'stir', stage: 1, from: 0 }, { type: 'round-start', index: 1 }])
      effects.anchor([thistleBee(0, 100, 300)])
      expect(drawn(effects).texts()).toEqual([])
    })
  })
})

// ── wave 3 ───────────────────────────────────────────────────────────────

/** Each text drawn with the fill colour it was drawn in. */
function coloured(recording: RecordingContext): { text: string; colour: string }[] {
  const out: { text: string; colour: string }[] = []
  let colour = ''
  for (const call of recording.calls) {
    if (call.name === '=fillStyle') colour = String(call.args[0])
    else if (call.name === 'fillText') out.push({ text: String(call.args[0]), colour })
  }
  return out
}

/** The stroke colours, in order. */
function strokeColours(recording: RecordingContext): string[] {
  const out: string[] = []
  let colour = ''
  for (const call of recording.calls) {
    if (call.name === '=strokeStyle') colour = String(call.args[0])
    else if (call.name === 'stroke') out.push(colour)
  }
  return out
}

function pest(id: number, x: number, y: number, phase: EnemyState['phase'] = 'active'): EnemyState {
  return { id, body: { x: x - 8, y: y - 8, w: 16, h: 16 }, phase } as unknown as EnemyState
}

function aimed(enemyId: number, owner: PlayerSlot = 0): ProjectileState {
  return { id: 100 + enemyId, kind: 'bee-stinger', owner, spent: false, aim: { enemyId, turned: 0 } } as unknown as ProjectileState
}

describe('wave 3 effects', () => {
  it('shows a powered defeat\'s factor just right of its score, in the Extreme colour; a factor of 1 as before', () => {
    const plain = new BubbleEffects()
    plain.handle([DEFEAT])
    expect(drawn(plain).texts()).toEqual(['+600'])
    const powered = new BubbleEffects()
    powered.handle([{ ...DEFEAT, factor: 2 } as GameEvent])
    const recording = drawn(powered)
    expect(coloured(recording).find(entry => entry.text === '\u00d72')?.colour).toBe(EXTREME_TEXT_COLOR)
    expect(factorText(2)).toBe('\u00d72')
    // The popups are drawn last: the score's spot, then the factor's.
    const spots = recording.named('translate').map(call => call.args[0] as number).slice(-2)
    expect(spots[1]).toBeGreaterThan(spots[0] + 20)
  })

  it('pops the hushbell\'s gain in the passive\'s words, and sparkles where one grows', () => {
    const say = (roundsLeft: number, changed: boolean): string[] => {
      const effects = new BubbleEffects()
      effects.handle([{ type: 'passive', phase: 'gain', kind: 'hushbell', rounds: 3, roundsLeft, changed, player: 0, x: 200, y: 200 }])
      return drawn(effects).texts()
    }
    expect(say(3, true)).toEqual(['Hushbell: 3 rounds'])
    expect(say(1, true)).toEqual(['Hushbell: 1 round'])
    expect(say(3, false)).toEqual(['Hushbell: still 3 rounds'])
    const grow = new BubbleEffects()
    grow.handle([{ type: 'passive', phase: 'grow', kind: 'hushbell', rounds: 3, x: 200, y: 200 }])
    expect(grow.count).toBeGreaterThan(0)
  })

  it('says a perk raised a stage over "this round", in place of that pickup\'s name, with a ring round the bee', () => {
    const effects = new BubbleEffects()
    effects.handle([
      { type: 'collect', player: 0, item: 'clover', value: 100, source: 'drop', x: 200, y: 300 },
      { type: 'perk-stage', player: 0, perk: 'clover', stage: 2, x: 200, y: 300 },
    ])
    const recording = drawn(effects)
    expect(recording.texts()).toEqual(['+100', 'Clover II!', 'this round'])
    expect(powerIcons).toEqual([])
    expect(strokeColours(recording)).toEqual(expect.arrayContaining([SCENE_INK, BEE_TEXT_COLORS[0]]))
    // The other bee's pickup in the same frame still says its name.
    const two = new BubbleEffects()
    two.handle([
      { type: 'collect', player: 1, item: 'clover', value: 100, source: 'drop', x: 300, y: 300 },
      { type: 'perk-stage', player: 0, perk: 'clover', stage: 3, x: 200, y: 300 },
    ])
    expect(drawn(two).texts()).toEqual(expect.arrayContaining(['Clover: farther', 'Clover III!']))
  })

  it('has a popup for every staged perk at II and III', () => {
    for (const perk of STAGED_PERKS) {
      for (const stage of [2, 3]) {
        const effects = new BubbleEffects()
        effects.handle([{ type: 'perk-stage', player: 1, perk: perk as StagedPerk, stage, x: 200, y: 300 }])
        const words = perkStageText(perk, stage)
        expect(words).toMatch(stage === 2 ? / II!$/ : / III!$/)
        expect(drawn(effects).texts()).toEqual([words, 'this round'])
      }
    }
  })

  it('flashes a volley\'s rays, keeps a reticle on each pest through aimAt, stars each beaten one and shakes once two are', () => {
    const effects = new BubbleEffects()
    effects.handle([{
      type: 'aimed-stingers', player: 0, x: 200, y: 300, aims: [
        { dx: 1, dy: 0, enemyId: 1, x: 260, y: 300 },
        { dx: -1, dy: 0, enemyId: 2, x: 140, y: 300 },
        { dx: 0, dy: -1, enemyId: 3, x: 200, y: 220 },
      ],
    }])
    const flash = drawn(effects)
    // Three rays from the bee: their moveTos are at the bee, six units out.
    const rays = flash.named('moveTo').filter(call => Math.hypot((call.args[0] as number) - 200, (call.args[1] as number) - 300) === 6)
    expect(rays).toHaveLength(3)
    // Three reticles, each a ring round its pest, in the bee's colour over ink.
    const rings = (recording: RecordingContext): number[][] => recording.named('arc').filter(call => (call.args[2] as number) > 5).map(call => [call.args[0] as number, call.args[1] as number])
    expect(rings(flash)).toEqual(expect.arrayContaining([[260, 300], [140, 300], [200, 220]]))
    // They follow their pests.
    const shots = [aimed(1), aimed(2), aimed(3)]
    effects.aimAt([pest(1, 280, 290), pest(2, 120, 310), pest(3, 210, 200)], shots)
    age(effects, 0.4)
    const followed = drawn(effects)
    expect(rings(followed)).toEqual(expect.arrayContaining([[280, 290], [120, 310], [210, 200]]))
    expect(strokeColours(followed)).toEqual(expect.arrayContaining([SCENE_INK, BEE_TEXT_COLORS[0]]))
    // One beaten: a gold star, no shake.
    effects.aimAt([pest(1, 280, 290, 'defeated'), pest(2, 120, 310), pest(3, 210, 200)], shots)
    expect(effects.shaking).toBe(false)
    const starred = drawn(effects)
    expect(coloured(starred).length).toBe(0)
    expect(starred.calls.some(call => call.name === '=fillStyle' && call.args[0] === POWER_GOLD)).toBe(true)
    // A second: the screen shakes, once.
    effects.aimAt([pest(2, 120, 310, 'defeated'), pest(3, 210, 200)], shots)
    expect(effects.shaking).toBe(true)
    age(effects, 2)
    effects.aimAt([pest(3, 210, 200, 'defeated')], shots)
    expect(effects.shaking).toBe(false)
    // Its stinger gone, a reticle ends.
    const lone = new BubbleEffects()
    lone.handle([{ type: 'aimed-stingers', player: 1, x: 200, y: 300, aims: [{ dx: 1, dy: 0, enemyId: 9, x: 260, y: 300 }] }])
    lone.aimAt([pest(9, 260, 300)], [])
    age(lone, 0.5)
    expect(rings(drawn(lone))).toEqual([])
  })

  it('puffs a volley\'s takeoff along its aims, not the bee\'s facing', () => {
    const bee = kitBee(0, 200, 320, { facing: 1 })
    const effects = new BubbleEffects()
    effects.handle([
      { type: 'aimed-stingers', player: 0, x: 200, y: 300, aims: [{ dx: 0, dy: -1, enemyId: 1, x: 200, y: 200 }] },
      { type: 'special', special: 'stinger', player: 0, x: 200, y: 300 },
    ])
    effects.anchor([bee])
    age(effects, 0.1)
    const puffs = drawn(effects).named('arc').filter(call => (call.args[2] as number) < 5 && (call.args[2] as number) > 1)
    // Every puff has gone up from the bee's middle, none out behind it.
    for (const puff of puffs) expect(puff.args[1] as number).toBeLessThan(bee.body.y + bee.body.h / 2 - 8)
  })

  it('names the range, replacing that bee\'s last, and dots out its reach along its facing', () => {
    const range = (stop: number, unlocked = true, player: PlayerSlot = 0): GameEvent =>
      ({ type: 'range', player, stop, unlocked, reach: 120, facing: -1, x: 300, y: 200 })
    const effects = new BubbleEffects()
    effects.handle([range(2)])
    const recording = drawn(effects)
    expect(recording.texts()).toEqual(['Long range'])
    const dots = recording.named('arc').map(call => call.args[0] as number)
    expect(dots.length).toBeGreaterThan(10)
    expect(Math.min(...dots)).toBeGreaterThanOrEqual(300 - 120)
    expect(Math.max(...dots)).toBeLessThan(300)
    expect(recording.named('lineTo').some(call => call.args[0] === 180)).toBe(true)
    effects.handle([range(0)])
    expect(drawn(effects).texts()).toEqual(['Normal range'])
    effects.handle([range(1, true, 1)])
    expect(drawn(effects).texts()).toEqual(['Normal range', 'Medium range'])
    age(effects, RANGE_MARK_TIME + 0.05)
    expect(drawn(effects).named('arc')).toEqual([])
    const locked = new BubbleEffects()
    locked.handle([range(0, false)])
    const lockedDrawn = drawn(locked)
    expect(lockedDrawn.texts()).toEqual(['Find the reed pipe'])
    expect(lockedDrawn.named('arc')).toEqual([])
  })

  it('tells how to change range when the reed is taken, by the keys of this game', () => {
    const take = (players: PlayerState[], player: PlayerSlot): string[] => {
      const effects = new BubbleEffects()
      effects.anchor(players)
      effects.handle([{ type: 'collect', player, item: 'reed-pipe', value: 0, source: 'dealt', x: 200, y: 300 }])
      return drawn(effects).texts()
    }
    expect(take([kitBee(0, 100, 300)], 0)).toEqual(['Reed pipe: long range', 'L: change range'])
    expect(take([kitBee(0, 100, 300), kitBee(1, 300, 300)], 0)).toEqual(['Reed pipe: long range', '/: change range'])
    expect(take([kitBee(0, 100, 300), kitBee(1, 300, 300)], 1)).toEqual(['Reed pipe: long range', 'E: change range'])
  })

  it('pops the climb\'s key count and its open door, the tally over the bee, and the trophy step', () => {
    const effects = new BubbleEffects()
    effects.handle([
      { type: 'climb', phase: 'key', player: 0, x: 100, y: 100, count: 2 },
      { type: 'climb', phase: 'open', player: 0, x: 100, y: 100, count: 3 },
      { type: 'climb', phase: 'lever', player: 0, x: 100, y: 100, count: 0 },
      { type: 'trophy', player: 0, step: 3, x: 200, y: 200 },
      { type: 'trophy', player: 1, step: 8, x: 260, y: 200 },
      { type: 'tally', player: 1, sum: 20, kind: 'berry', count: 2 },
    ])
    expect(drawn(effects).texts()).toEqual(['Key 2!', 'Door open!', 'Trophy 3/8', 'Top trophy!'])
    effects.anchor([kitBee(1, 380, 300)])
    expect(drawn(effects).texts()).toContain('Tally 20!')
    expect(trophyText(1)).toBe('Trophy 1/8')
  })

  it('sends the swarm across from the taker\'s side, pops pollen, sparkles a charm, drips honey, flashes a bolt', () => {
    const swarmLeft = new BubbleEffects()
    swarmLeft.handle([{ type: 'swarm', player: 0 }])
    swarmLeft.anchor([kitBee(0, 60, 300)])
    age(swarmLeft, 0.1)
    const early = drawn(swarmLeft).named('ellipse').map(call => call.args[0] as number)
    expect(early.length).toBeGreaterThan(6)
    expect(Math.max(...early)).toBeLessThan(WORLD_WIDTH / 2)
    const swarmRight = new BubbleEffects()
    swarmRight.handle([{ type: 'swarm', player: 0 }])
    swarmRight.anchor([kitBee(0, WORLD_WIDTH - 60, 300)])
    age(swarmRight, 0.1)
    expect(Math.min(...drawn(swarmRight).named('ellipse').map(call => call.args[0] as number))).toBeGreaterThan(WORLD_WIDTH / 2)
    const rest = new BubbleEffects()
    rest.handle([
      { type: 'pollen-burst', player: 0 },
      { type: 'charm', player: 0, colour: 'jade' },
      { type: 'honey', player: 0, pots: 2, jar: 5, x: 100, y: 100 },
      { type: 'boss-attack', boss: 'storm-cloud', attack: 'bolt', x: 200, y: 300 } as GameEvent,
      { type: 'boss-attack', boss: 'storm-cloud', attack: 'rain', x: 200, y: 100 } as GameEvent,
      { type: 'task', phase: 'done', word: 'chain', player: 0, x: 100, y: 100 },
    ])
    const before = rest.count
    rest.anchor([kitBee(0, 100, 300)])
    expect(rest.count).toBeGreaterThan(before + 8)
    expect(rest.shaking).toBe(true)
    for (const moment of [0, 0.1, 0.3]) {
      age(rest, moment)
      drawn(rest, moment)
    }
  })

  it('sparkles a charm in its own colour, the one it is drawn in', () => {
    for (const colour of ['coral', 'azure', 'violet'] as const) {
      const effects = new BubbleEffects()
      effects.handle([{ type: 'charm', player: 0, colour }])
      effects.anchor([kitBee(0, 100, 300)])
      age(effects, 0.05)
      const styles = drawn(effects, 0.05).named('=fillStyle').map(call => String(call.args[0]))
      expect(styles, colour).toContain(TREAT_FILLS[`charm-${colour}`])
    }
  })

  it('holds the cinematic pose beyond the old beat and draws two gentle timed flashes', () => {
    const effects = new BubbleEffects()
    effects.handle([{ type: 'flourish', player: 1, kind: 'pollen-burst' }])
    const drawShot = () => {
      const { recording: shot } = recordingCanvas()
      effects.drawFlourish(shot.ctx, 200, 240)
      return shot
    }
    const flashes = (shot: ReturnType<typeof drawShot>) => shot.named('fillRect').filter(call => call.args[2] === WORLD_WIDTH && call.args[3] === WORLD_HEIGHT)
    age(effects, 0.28)
    expect(drawShot().texts()).toContain('Pollen burst')
    expect(flashes(drawShot())).toHaveLength(1)
    expect(effects.flourishGlow(1)).toEqual({ amount: 1, colour: '#ff3463' })
    expect(effects.flourishGlow(0)).toBeNull()
    age(effects, 0.62)
    expect(effects.flourishGlow(1)?.amount).toBe(1)
    expect(flashes(drawShot())).toHaveLength(0)
    age(effects, 0.35)
    expect(flashes(drawShot())).toHaveLength(1)
    effects.flourishFlashes = false
    expect(flashes(drawShot())).toHaveLength(0)
    expect(drawShot().texts()).toContain('Pollen burst')
    age(effects, 0.5)
    expect(effects.flourishGlow(1)).toBeNull()
    expect(drawShot().texts()).toEqual([])
  })
})
