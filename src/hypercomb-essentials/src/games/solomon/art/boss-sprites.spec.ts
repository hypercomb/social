import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it } from 'vitest'
import { TILE } from '../engine/constants.js'
import {
  KILN_MOTHER_H, KILN_MOTHER_W, MAINSPRING_H, MAINSPRING_W, SALTJAW_H, SALTJAW_W, TAPROOT_H, TAPROOT_W, WEATHERCOCK_H, WEATHERCOCK_W,
} from '../engine/boss-constants.js'
import { BOSS_WORDS } from '../rooms/room-format.js'
import { BOSS_LOOKS, actor_boss, actor_bossBolt, drawBossPortrait, type BossView } from './boss-sprites.js'
import { SpriteRecorder, installSpriteCanvas } from './sprite-recorder.test.js'

const INK = '#1c1230'
const X = 200, Y = 100
const SIZE: Record<string, readonly [number, number]> = {
  'taproot': [TAPROOT_W, TAPROOT_H], 'kiln-mother': [KILN_MOTHER_W, KILN_MOTHER_H], 'saltjaw': [SALTJAW_W, SALTJAW_H],
  'mainspring': [MAINSPRING_W, MAINSPRING_H], 'weathercock': [WEATHERCOCK_W, WEATHERCOCK_H],
}
/** Step words the bosses' machines may use; a word a painter does not know draws its plain stance. */
const MODES = ['', 'start', 'fallen', 'walk', 'plant', 'sprout', 'open', 'inhale', 'exhale', 'vent', 'sit', 'aim', 'swim', 'hang', 'home', 'hide', 'peek', 'raise', 'snapped', 'sweep', 'hop', 'return', 'unwind', 'turn', 'gust', 'crow', 'descend', 'strut', 'spread', 'rise', 'some-later-word']
const HERE = dirname(fileURLToPath(import.meta.url))
/** The step words a boss's own machine sets or tests (engine/boss-<word>.ts), less the shared 'start'. */
function engineSteps(word: string): Set<string> {
  const source = readFileSync(join(HERE, '..', 'engine', `boss-${word}.ts`), 'utf8')
  const steps = new Set<string>()
  for (const line of source.split('\n')) {
    if (!line.includes('boss.mode')) continue
    for (const m of line.matchAll(/'([a-z-]+)'/g)) steps.add(m[1]!)
  }
  steps.delete('start')
  return steps
}
/** The steps each painter gives a pose of its own ... */
const POSED: Record<string, readonly string[]> = {
  'taproot': ['walk', 'plant', 'sprout'],
  'kiln-mother': ['inhale', 'exhale', 'vent'],
  'saltjaw': ['hide', 'peek', 'raise', 'snapped'],
  'mainspring': ['sweep', 'hop', 'return'],
  'weathercock': ['turn', 'strut', 'spread', 'rise'],
}
/** ... and the steps whose look the boss's other fields carry (an open weak spot, flying, its wind). */
const CARRIED: Record<string, readonly string[]> = {
  'taproot': ['open'],
  'kiln-mother': ['open'],
  'saltjaw': ['sit', 'aim', 'swim', 'hang', 'home'],
  'mainspring': ['unwind'],
  'weathercock': ['gust', 'crow', 'descend'],
}

function boss(word: string, over: Partial<BossView> = {}): BossView {
  const [w, h] = SIZE[word]!
  return { word, body: { x: X, y: Y, w, h }, facing: 1, hp: 6, maxHp: 6, phase: 1, mercy: 0, mode: '', t: 0.4, crushCell: null, emberCell: null, armoured: false, flying: false, wind: 0, down: false, ...over }
}

function draw(view: BossView, time = 1.1): SpriteRecorder {
  const rec = new SpriteRecorder()
  actor_boss(rec.ctx, view, time, 1)
  return rec
}

beforeAll(installSpriteCanvas)

describe('the Tower\'s bosses', () => {
  it('every boss draws in every step, both ways round, worn or not, inside its box give or take a leaf or a claw', () => {
    for (const word of BOSS_WORDS) {
      const [w, h] = SIZE[word]!
      for (const mode of MODES) for (const facing of [1, -1]) for (const phase of [1, 2]) for (const extra of [{}, { armoured: true }, { flying: true, wind: 30 }]) for (const time of [0, 0.7, 2.3]) {
        const rec = draw(boss(word, { mode, facing, phase, t: time, ...extra }), time)
        const box = rec.bounds(rec.inColour(INK))
        const what = `${word} ${mode} ${facing} ${phase}`
        expect(box.x0, what).toBeGreaterThan(X - TILE * 0.3)
        expect(box.x1, what).toBeLessThan(X + w + TILE * 0.3)
        expect(box.y0, what).toBeGreaterThan(Y - TILE * 0.5)
        expect(box.y1, what).toBeLessThan(Y + h + TILE * 0.2)
      }
    }
  })

  it('every step word the engine uses is known to its painter, and each posed step changes the drawing', () => {
    for (const word of BOSS_WORDS) {
      const steps = engineSteps(word)
      expect(steps.size, word).toBeGreaterThan(0)
      expect([...steps].sort(), `${word}: a new engine step needs a pose or a CARRIED entry`).toEqual([...POSED[word]!, ...CARRIED[word]!].sort())
      for (const mode of POSED[word]!) {
        for (const facing of [1, -1]) {
          const plain = draw(boss(word, { mode: 'no-such-step', facing, t: 0.4 }), 0.9)
          const posed = draw(boss(word, { mode, facing, t: 0.4 }), 0.9)
          expect(posed.paints, `${word} ${mode}`).not.toEqual(plain.paints)
        }
      }
    }
  })

  it('a weak spot that is open shows: the boss changes and a ring of warm light marks the cell', () => {
    for (const word of BOSS_WORDS) {
      const shut = draw(boss(word)), open = draw(boss(word, { crushCell: { col: 2, row: 1 } }))
      expect(open.paints, word).not.toEqual(shut.paints)
      const ring = open.inColour('#ffd36b').filter(p => p.op === 'stroke')
      expect(ring.length, word).toBeGreaterThan(0)
      const box = open.bounds(ring)
      expect((box.x0 + box.x1) / 2, word).toBeCloseTo(2 * TILE + TILE / 2, 0)
      expect((box.y0 + box.y1) / 2, word).toBeCloseTo(TILE + TILE / 2, 0)
      expect(open.calls.some(c => c.startsWith('setLineDash(3')), word).toBe(true)
      expect(shut.inColour('#ffd36b').filter(p => p.op === 'stroke'), word).toHaveLength(0)
      const ember = draw(boss(word, { emberCell: { col: 4, row: 2 } }))
      expect(ember.inColour('#ffd36b').filter(p => p.op === 'stroke').length, word).toBeGreaterThan(0)
    }
  })

  it('a boss that cannot be hurt again flashes white, on and off', () => {
    for (const word of BOSS_WORDS) {
      const on = draw(boss(word, { mercy: 0.5 }), 0), off = draw(boss(word, { mercy: 0.5 }), 1 / 16 + 0.001)
      expect(on.paints.some(p => p.op !== 'image' && Math.abs(p.alpha - 0.55) < 1e-9), word).toBe(true)
      expect(off.paints.some(p => p.op !== 'image' && Math.abs(p.alpha - 0.55) < 1e-9), word).toBe(false)
      expect(draw(boss(word), 0).paints.some(p => p.op !== 'image' && Math.abs(p.alpha - 0.55) < 1e-9), word).toBe(false)
      expect(on.paints.filter(p => p.op === 'image').length, word).toBeGreaterThan(draw(boss(word), 0).paints.filter(p => p.op === 'image').length)
    }
  })

  it('at half its hits a boss shows its wear', () => {
    for (const word of BOSS_WORDS) {
      expect(draw(boss(word, { phase: 2 }), 1.1).paints, word).not.toEqual(draw(boss(word), 1.1).paints)
    }
  })

  it('a beaten boss tips over and marks no weak spot', () => {
    for (const word of BOSS_WORDS) {
      const down = draw(boss(word, { down: true, crushCell: { col: 2, row: 1 } }))
      expect(down.inColour('#ffd36b').filter(p => p.op === 'stroke'), word).toHaveLength(0)
      expect(down.paints, word).not.toEqual(draw(boss(word)).paints)
    }
  })

  it('an unknown boss word draws Old Taproot', () => {
    const odd = draw({ ...boss('taproot'), word: 'no-such-boss' }), taproot = draw(boss('taproot'))
    expect(odd.paints).toEqual(taproot.paints)
  })
})

describe('each boss wears its own look', () => {
  /** Every colour the identity bible names for each boss. */
  const COLOURS: Record<string, readonly string[]> = {
    'taproot': ['#8c4a6b', '#5e2f48', '#7a5a36', '#3b4a1e', '#7cc46a', '#ffcf4a', '#f2d7b0'],
    'kiln-mother': ['#b5613a', '#3a2420', '#4a4a52', '#9aa0a8', '#2e2a2a', '#5b6068'],
    'saltjaw': ['#c98a5a', '#e8e0d0', '#d0563c', '#e86a48', '#fff4d6'],
    'mainspring': ['#d9a441', '#9c7424', '#efe6d2', '#1c1230', '#b88a3a', '#5b6068', '#fff4c2'],
    'weathercock': ['#c7cdd6', '#8a93a1', '#d0453a', '#e2b84a', '#3a3a44'],
  }

  it('each boss wears its own colours', () => {
    for (const word of Object.keys(SIZE)) {
      const rec = draw(boss(word))
      for (const c of COLOURS[word]!) expect(rec.inColour(c).length, `${word} ${c}`).toBeGreaterThan(0)
    }
  })

  it('Saltjaw\'s claws have ink tips: ink paints inside each claw\'s coral', () => {
    const rec = draw(boss('saltjaw'))
    const coral = rec.bounds(rec.inColour('#e86a48'))
    const tips = rec.inColour(INK).filter(p => p.op === 'fill' && p.box.x0 >= coral.x0 && p.box.x1 <= coral.x1 && p.box.y0 >= coral.y0 && p.box.y1 <= coral.y1)
    expect(tips.length).toBeGreaterThanOrEqual(2)
  })

  it('the Mainspring\'s winding key sits on its back, above the cage and behind the way it faces', () => {
    for (const facing of [1, -1]) {
      const view = boss('mainspring', { facing })
      const key = draw(view).bounds(draw(view).inColour('#b88a3a'))
      const centre = view.body.x + view.body.w / 2
      expect(((key.x0 + key.x1) / 2 - centre) * facing, `facing ${facing}`).toBeLessThan(-2)
      expect(key.y1).toBeLessThan(view.body.y + view.body.h * 0.25)
    }
  })

  it('Mother Kiln lifts and opens her tongs as she breathes in', () => {
    const tongs = (mode: string, t: number) => { const rec = draw(boss('kiln-mother', { mode, t })); return rec.bounds(rec.inColour('#5b6068')) }
    const rest = tongs('', 0), full = tongs('inhale', 0.8)
    expect(full.y1).toBeLessThan(rest.y1 - 2)
  })
})

describe('what a boss throws', () => {
  it('a coal, a spark and a feather each draw where they fly', () => {
    for (const kind of ['coal', 'spark', 'feather']) {
      const rec = new SpriteRecorder()
      actor_bossBolt(rec.ctx, { x: 50, y: 40, vx: 30, vy: 10, life: 1, kind }, 0.6, 1)
      const box = rec.bounds()
      expect(rec.paints.length, kind).toBeGreaterThan(0)
      expect(box.x0, kind).toBeGreaterThan(50 - 12)
      expect(box.x1, kind).toBeLessThan(50 + 12)
      expect(box.y0, kind).toBeGreaterThan(40 - 12)
      expect(box.y1, kind).toBeLessThan(40 + 12)
    }
  })
})

describe('the bosses in the look view', () => {
  it('names all five bosses', () => {
    expect(new Set(Object.values(BOSS_LOOKS))).toEqual(new Set(BOSS_WORDS))
  })

  it('every look and every boss word fills its square, and an unknown look draws Old Taproot', () => {
    for (const look of [...Object.keys(BOSS_LOOKS), ...BOSS_WORDS]) {
      const rec = new SpriteRecorder(128, 128)
      drawBossPortrait(rec.ctx, look, 128, 0.9)
      const box = rec.bounds()
      expect(box.x0, look).toBeGreaterThanOrEqual(-0.01)
      expect(box.y0, look).toBeGreaterThanOrEqual(-0.01)
      expect(box.x1, look).toBeLessThanOrEqual(128.01)
      expect(box.y1, look).toBeLessThanOrEqual(128.01)
      expect(rec.inColour(INK).length, look).toBeGreaterThan(5)
    }
    const odd = new SpriteRecorder(128, 128), taproot = new SpriteRecorder(128, 128)
    drawBossPortrait(odd.ctx, 'no-such-look', 128, 0.9)
    drawBossPortrait(taproot.ctx, 'old-taproot', 128, 0.9)
    expect(odd.paints).toEqual(taproot.paints)
  })
})
