import { beforeAll, describe, expect, it } from 'vitest'
import { FOE_TUNING, TILE } from '../engine/constants.js'
import { FOE_LOOK_WORDS } from '../parts/content-members.js'
import { FOE_LOOKS, actor_enemy, drawFoePortrait, prop_mirror, type FoeView } from './foe-sprites.js'
import { SpriteRecorder, installSpriteCanvas } from './sprite-recorder.test.js'

const INK = '#1c1230'
const X = 100, Y = 100
/** Every state word a foe's machine can be in (engine/types.ts EnemyState). */
const STATES = ['patrol', 'chase', 'scan', 'windup', 'punch', 'attack', 'recover', 'flee', 'hover', 'align', 'swoop', 'rise', 'drift', 'dart', 'hunt', 'stun', 'stagger']
/** Words the engine never sets but the painters tolerate. */
const EXTRA_STATES = ['perch', 'sputter']
/** The murk is drawn with a smoky edge instead of the ink line: its box is its body and edge. */
const OUTLINE: Record<string, readonly string[]> = { ghost: ['#3a3448', '#5c556e'] }
const KINDS = ['goblin', 'gargoil', 'dragon', 'saramandor', 'ghost', 'neul', 'sparkball', 'demonhead', 'panel']

function foe(kind: string, over: Partial<FoeView> = {}): FoeView {
  const tune = FOE_TUNING[kind as keyof typeof FOE_TUNING]
  return { kind, x: X, y: Y, w: tune.w, h: tune.h, alive: true, squash: 0, dir: 1, anim: 13, telegraph: 0, ttl: 99, fireCd: 99, ...over }
}

function draw(view: FoeView, time = 1.3): SpriteRecorder {
  const rec = new SpriteRecorder()
  actor_enemy(rec.ctx, view, time, 1, X + 60, Y)
  return rec
}

beforeAll(installSpriteCanvas)

describe('the foes in a room', () => {
  it('every kind draws in every state, both ways round, inside its hitbox give or take a thorn or an ear', () => {
    for (const kind of KINDS) {
      const { w, h } = foe(kind)
      for (const state of [...STATES, ...EXTRA_STATES]) for (const telegraph of [0, 0.5, 1]) for (const dir of [1, -1]) for (const time of [0, 0.37, 2.9]) {
        const rec = draw(foe(kind, { state, telegraph, dir, anim: time * 20 }), time)
        const box = rec.bounds(rec.inColour(...(OUTLINE[kind] ?? [INK])))
        expect(box.x0, `${kind} ${state} draws its outline`).toBeLessThanOrEqual(box.x1)
        expect(box.x0, `${kind} ${state}`).toBeGreaterThan(X - TILE * 0.3)
        expect(box.x1, `${kind} ${state}`).toBeLessThan(X + w + TILE * 0.3)
        expect(box.y0, `${kind} ${state}`).toBeGreaterThan(Y - TILE * 0.3)
        expect(box.y1, `${kind} ${state}`).toBeLessThan(Y + h + TILE * 0.2)
      }
    }
  })

  it('each kind wears its own colours', () => {
    const colours: Record<string, string> = {
      goblin: '#6f8f3a', gargoil: '#b5613a', dragon: '#8c7a63', saramandor: '#9aa0a8', ghost: '#3a3448',
      neul: '#6b5a8a', sparkball: '#e05a2a', demonhead: '#9fd8ff', panel: '#efe8d8',
    }
    for (const kind of KINDS) {
      const rec = draw(foe(kind, { telegraph: 1 }))
      expect(rec.inColour(colours[kind]!).length, kind).toBeGreaterThan(0)
    }
  })

  it('a dead foe flattens as it squashes (an echo scatters into flecks) and is gone when the squash runs out', () => {
    for (const kind of KINDS) {
      expect(draw(foe(kind, { alive: false, squash: 0 })).paints, kind).toHaveLength(0)
      const flat = draw(foe(kind, { alive: false, squash: 0.1 }))
      expect(flat.paints.length, kind).toBeGreaterThan(0)
      if (kind === 'demonhead') {
        expect(flat.paints.every(p => p.style === '#9fd8ff' && p.points === 6)).toBe(true)
        continue
      }
      expect(flat.bounds().y0, kind).toBeGreaterThan(Y + foe(kind).h * 0.5)
    }
  })

  it('the fizz\'s fuse burns shorter at every bounce, and it is spent only while it sputters', () => {
    const fuse = (bounces: number, state = 'patrol'): number => { const rec = draw(foe('sparkball', { bounces, state })); const b = rec.bounds(rec.inColour('#c9a27a')); return b.y1 - b.y0 }
    expect(fuse(0)).toBeGreaterThan(fuse(2))
    expect(fuse(2)).toBeGreaterThan(fuse(4))
    expect(fuse(9, 'windup')).toBeGreaterThan(fuse(4))            // a classic fizz relights before it charges
    const lit = (view: FoeView): boolean => {
      const rec = draw(view)
      return rec.inColour('#e05a2a').length > 0 && rec.inColour('#ffb43c').length > 0
    }
    // the classic fizz counts past the fuse to six bounces, then winds up and charges: never spent
    for (const state of ['patrol', 'windup', 'attack']) for (const bounces of [0, 5, 6, 9]) {
      expect(lit(foe('sparkball', { bounces, state })), `${state} ${bounces}`).toBe(true)
    }
    // the tower fizz sputters on the floor in 'stun' after its last bounce
    for (const bounces of [0, 5]) {
      const spent = draw(foe('sparkball', { bounces, state: 'stun' }))
      expect(spent.inColour('#e05a2a')).toHaveLength(0)
      expect(spent.inColour('#ffb43c')).toHaveLength(0)
    }
  })

  it('the dusk owlet perches when the engine stuns it: wings still and tucked, not flapping', () => {
    const wings = (state: string, time: number): string => {
      const rec = draw(foe('neul', { state, anim: 13 }), time)
      return JSON.stringify(rec.bounds(rec.inColour('#4d3f66')))
    }
    // a hovering owlet's wings change between flap frames ...
    expect(wings('hover', 0)).not.toEqual(wings('hover', 0.13))
    // ... a perched one's do not
    expect(wings('stun', 0)).toEqual(wings('stun', 0.13))
    expect(wings('stun', 0)).toEqual(wings('stun', 0.4))
  })

  it('the bramble imp crouches before it lunges: its thorns grow about a third longer', () => {
    const thorns = (telegraph: number): number => {
      const rec = draw(foe('goblin', { state: 'windup', telegraph }))
      return rec.inColour('#3b4a1e').reduce((sum, p) => sum + Math.hypot(p.box.x1 - p.box.x0, p.box.y1 - p.box.y0), 0)
    }
    expect(thorns(1) / thorns(0)).toBeGreaterThan(1.15)
    const crouch = (telegraph: number): number => { const rec = draw(foe('goblin', { state: 'windup', telegraph })); return rec.bounds(rec.inColour('#6f8f3a')).y0 }
    expect(crouch(1)).toBeGreaterThan(crouch(0))
  })

  it('the kiln face\'s grate turns white-hot and its chimney puffs before it breathes fire', () => {
    const cold = draw(foe('gargoil', { state: 'windup', telegraph: 0 }))
    const hot = draw(foe('gargoil', { state: 'windup', telegraph: 1 }))
    expect(cold.inColour('#fff2c0', '#fff4c8')).toHaveLength(0)
    expect(hot.inColour('#fff2c0').length).toBeGreaterThan(0)
    expect(hot.inColour('#fff4c8').length).toBeGreaterThan(0)
    expect(cold.inColour('#5a4a48')).toHaveLength(0)
    expect(hot.inColour('#5a4a48').length).toBeGreaterThan(0)
  })

  it('the slag tortoise\'s seams flare before it rolls', () => {
    const seamAlpha = (telegraph: number): number => {
      const rec = draw(foe('dragon', { state: 'windup', telegraph }))
      const alphas = rec.paints.map(p => /^rgba\(255,\d+,\d+,([\d.]+)\)$/.exec(p.style)).filter(m => m !== null).map(m => Number(m![1]))
      return Math.max(0, ...alphas)
    }
    expect(seamAlpha(0)).toBeLessThan(0.5)
    expect(seamAlpha(1)).toBeGreaterThan(0.9)
  })

  it('the dusk owlet tucks its wings to dive: spread to hover, a narrow shape diving, the wings laid along its body', () => {
    const span = (state: string): number => { const rec = draw(foe('neul', { state })); const b = rec.bounds(rec.inColour(INK)); return b.x1 - b.x0 }
    expect(span('swoop')).toBeLessThan(span('hover') * 0.8)
    const body = draw(foe('neul', { state: 'swoop' })), bodyBox = body.bounds(body.inColour('#6b5a8a'))
    const tucked = body.bounds(body.inColour('#4d3f66').filter(p => p.points === 1))
    expect(tucked.x0, 'the tucked wings are drawn').toBeLessThan(tucked.x1)
    expect(tucked.x0).toBeGreaterThanOrEqual(bodyBox.x0 - 2)
    expect(tucked.x1).toBeLessThanOrEqual(bodyBox.x1 + 2)
  })

  it('an echo breaks into hexagon flecks as its time runs out', () => {
    const flecks = (ttl: number): number => draw(foe('demonhead', { ttl })).paints.filter(p => p.style === '#9fd8ff' && p.points === 6).length
    expect(flecks(99)).toBe(0)
    expect(flecks(0.6)).toBeGreaterThan(0)
  })

  it('the watch glyph\'s eye opens on its charge and shows the iris only then', () => {
    const iris = (telegraph: number, time: number): number => draw(foe('panel', { telegraph }), time).inColour('#3fa7a0').length
    expect(iris(1, 0.5)).toBeGreaterThan(0)
    expect(iris(0, 0.5)).toBe(0)
  })
})

describe('the rifts foes come out of', () => {
  it('a mirror with no kind word, or the echo kind, is the echo rift; the hare kind is the warren', () => {
    const rift = (kind?: string, telegraph = 0): SpriteRecorder => {
      const rec = new SpriteRecorder()
      if (kind === undefined) prop_mirror(rec.ctx, 3, 2, 1, 1, telegraph)
      else prop_mirror(rec.ctx, 3, 2, 1, 1, telegraph, kind)
      return rec
    }
    expect(rift().inColour('#9fd8ff').length).toBeGreaterThan(0)
    expect(rift('demonhead').inColour('#9fd8ff').length).toBeGreaterThan(0)
    expect(rift('saramandor').inColour('#7a5a36').length).toBeGreaterThan(0)
    expect(rift('saramandor').inColour('#9fd8ff')).toHaveLength(0)
    // the warren's ears peek out only as a hare is about to come
    expect(rift('saramandor', 0).inColour('#9aa0a8')).toHaveLength(0)
    expect(rift('saramandor', 1).inColour('#9aa0a8').length).toBeGreaterThan(0)
    for (const kind of ['demonhead', 'saramandor']) {
      const box = rift(kind, 1).bounds(rift(kind, 1).inColour(INK))
      expect(box.x0).toBeGreaterThan(3 * TILE - 2)
      expect(box.x1).toBeLessThan(4 * TILE + 2)
      expect(box.y1).toBeLessThan(3 * TILE + 2)
    }
  })
})

describe('the foes in the look view', () => {
  it('names every kind and both rifts', () => {
    const drawn = new Set(Object.values(FOE_LOOKS))
    for (const kind of KINDS) expect(drawn.has(kind), kind).toBe(true)
    expect(drawn.has('rift:demonhead')).toBe(true)
    expect(drawn.has('rift:saramandor')).toBe(true)
    expect(Object.keys(FOE_LOOKS)).toHaveLength(11)
  })

  it('the member reader takes exactly the looks this painter draws, and the saved kind words', () => {
    expect([...FOE_LOOK_WORDS].sort()).toEqual([...Object.keys(FOE_LOOKS), ...KINDS].sort())
  })

  it('every look fills its square, the saved kind words draw too, and an unknown look draws the bramble imp', () => {
    for (const look of [...Object.keys(FOE_LOOKS), ...KINDS]) {
      const rec = new SpriteRecorder(96, 96)
      drawFoePortrait(rec.ctx, look, 96, 0.8)
      const box = rec.bounds()
      expect(box.x0, look).toBeGreaterThanOrEqual(-0.01)
      expect(box.y0, look).toBeGreaterThanOrEqual(-0.01)
      expect(box.x1, look).toBeLessThanOrEqual(96.01)
      expect(box.y1, look).toBeLessThanOrEqual(96.01)
      expect(rec.paints.filter(p => p.op !== 'image').length, look).toBeGreaterThan(4)
    }
    const unknown = new SpriteRecorder(96, 96), imp = new SpriteRecorder(96, 96)
    drawFoePortrait(unknown.ctx, 'no-such-look', 96, 0.8)
    drawFoePortrait(imp.ctx, 'bramble-imp', 96, 0.8)
    expect(unknown.paints).toEqual(imp.paints)
  })
})
