import { beforeAll, describe, expect, it } from 'vitest'
import { TILE } from '../engine/constants.js'
import { HERO_LOOKS, actor_wren, drawHeroPortrait, heroLook, scarfTail, wren_outline, wren_spark, type HeroView } from './hero-sprite.js'
import { SpriteRecorder, installSpriteCanvas } from './sprite-recorder.test.js'

const INK = '#1c1230'
const PX = 100, PY = 100, PW = TILE * 0.7, PH = TILE

/** Wren standing in a room, in whatever state the case asks for. */
function wren(over: Partial<HeroView> = {}): HeroView {
  return {
    player: { x: PX, y: PY, w: PW, h: PH, vx: 0, vy: 0 }, facing: 1, playerAnim: 'idle', onGround: true,
    state: 'playing', targetCell: () => ({ col: 6, row: 3 }), ...over,
  }
}

function draw(view: HeroView, time = 1, punchLand = 0, punchHurt = 0, look = HERO_LOOKS.wren): SpriteRecorder {
  const rec = new SpriteRecorder()
  actor_wren(rec.ctx, view, time, punchLand, punchHurt, look)
  return rec
}

beforeAll(installSpriteCanvas)

describe('Wren, the hero in the rooms', () => {
  it('has three looks, and an unknown look word is Wren as she starts', () => {
    expect(Object.keys(HERO_LOOKS).sort()).toEqual(['brass-buckled-coat', 'kiln-red-scarf', 'wren'])
    expect(heroLook('wren').coat).toBe('#c4572e')
    expect(heroLook('wren').scarf).toBe('#4e6b7a')
    expect(heroLook('kiln-red-scarf').scarf).toBe('#b8432c')
    expect(heroLook('brass-buckled-coat').coat).toBe('#5d6b3a')
    expect(heroLook('brass-buckled-coat').buckles).toBe(true)
    expect(heroLook('a-look-nobody-made')).toBe(HERO_LOOKS.wren)
  })

  it('wears the colours of the look she is given', () => {
    expect(draw(wren()).inColour('#c4572e').length).toBeGreaterThan(0)
    expect(draw(wren(), 1, 0, 0, heroLook('brass-buckled-coat')).inColour('#5d6b3a').length).toBeGreaterThan(0)
    expect(draw(wren(), 1, 0, 0, heroLook('brass-buckled-coat')).inColour('#c4572e')).toHaveLength(0)
    expect(draw(wren(), 1, 0, 0, heroLook('kiln-red-scarf')).inColour('#b8432c').length).toBeGreaterThan(0)
  })

  it('draws every pose and every end of a room without throwing, her coat inside her box, the lantern-wand reaching a little past it', () => {
    const poses: Partial<HeroView>[] = [
      { playerAnim: 'idle' }, { playerAnim: 'run', walking: true, player: { x: PX, y: PY, w: PW, h: PH, vx: 105, vy: 0 } },
      { playerAnim: 'skid' }, { playerAnim: 'jump', onGround: false, player: { x: PX, y: PY, w: PW, h: PH, vx: 0, vy: -300 } },
      { playerAnim: 'apex', onGround: false }, { playerAnim: 'fall', onGround: false, player: { x: PX, y: PY, w: PW, h: PH, vx: 0, vy: 300 } },
      { playerAnim: 'land' }, { playerAnim: 'duck', ducking: true }, { playerAnim: 'duckWalk', ducking: true, walking: true },
      { conjureFlash: 0.1 }, { hurtFlash: 0.4 }, { state: 'dead' }, { state: 'gameover' }, { state: 'won' }, { state: 'complete' },
      { facing: -1 },
    ]
    for (const pose of poses) for (const time of [0, 0.4, 1.3, 7.7]) {
      const rec = draw(wren(pose), time, 0.5, 0)
      const box = rec.bounds(rec.inColour(INK))
      expect(box.x0).toBeGreaterThan(PX - TILE * 0.75)
      expect(box.x1).toBeLessThan(PX + PW + TILE * 0.75)
      const coat = rec.bounds(rec.inColour('#c4572e'))
      expect(coat.x0).toBeGreaterThan(PX - TILE * 0.25)
      expect(coat.x1).toBeLessThan(PX + PW + TILE * 0.25)
      expect(box.y1).toBeLessThan(PY + PH + TILE * 0.15)
      expect(box.y0).toBeGreaterThan(PY - TILE * 0.7)
    }
  })

  it('breathes while she stands: her height swells and settles by about two in a hundred', () => {
    const heights = [0, 0.4, 0.8, 1.2].map(t => { const rec = draw(wren(), t); const b = rec.bounds(rec.inColour('#c4572e')); return b.y1 - b.y0 })
    const spread = Math.max(...heights) - Math.min(...heights)
    expect(spread).toBeGreaterThan(0.1)
    expect(spread).toBeLessThan(PH * 0.06)
  })

  it('her lantern flame turns blue when she is hurt, and only then', () => {
    expect(draw(wren(), 1, 0, 0.6).inColour('#7fa8ff').length).toBeGreaterThan(0)
    expect(draw(wren()).inColour('#7fa8ff')).toHaveLength(0)
  })

  it('her lantern flame flares when she casts', () => {
    const flame = (rec: SpriteRecorder): number => { const b = rec.bounds(rec.inColour('#ffe08a')); return (b.x1 - b.x0) * (b.y1 - b.y0) }
    expect(flame(draw(wren({ conjureFlash: 0.1 })))).toBeGreaterThan(flame(draw(wren())) * 1.2)
  })

  it('lifting a stone she taps the wand down and the flame dips; laying one it flares', () => {
    const flame = (rec: SpriteRecorder): number => { const b = rec.bounds(rec.inColour('#ffe08a')); return (b.x1 - b.x0) * (b.y1 - b.y0) }
    const flameY = (rec: SpriteRecorder): number => { const b = rec.bounds(rec.inColour('#ffe08a')); return (b.y0 + b.y1) / 2 }
    for (const facing of [1, -1]) {
      const target = { col: facing > 0 ? 6 : 1, row: 3 }
      const idle = draw(wren({ facing, targetCell: () => target }))
      const lay = draw(wren({ facing, targetCell: () => target, conjureFlash: 0.1 }))
      const lift = draw(wren({ facing, targetCell: () => target, conjureFlash: 0.1, castLift: true }))
      expect(flame(lift), `${facing}`).toBeLessThan(flame(idle) * 0.85)
      expect(flame(lay), `${facing}`).toBeGreaterThan(flame(idle) * 1.2)
      expect(flameY(lift), `${facing}`).toBeGreaterThan(flameY(lay) + 2)
    }
    // with no cast under way the lift word changes nothing
    expect(flame(draw(wren({ castLift: true })))).toBeCloseTo(flame(draw(wren())), 6)
    expect(flameY(draw(wren({ castLift: true })))).toBeCloseTo(flameY(draw(wren())), 6)
  })

  it('when the room is won she holds the lantern overhead with a white flame', () => {
    const rec = draw(wren({ state: 'won' }))
    const white = rec.inColour('#ffffff').filter(p => p.op === 'fill')
    expect(white.length).toBeGreaterThan(0)
    const flameTop = Math.min(...white.map(p => p.box.y0))
    const coat = rec.bounds(rec.inColour('#c4572e'))
    expect(flameTop).toBeLessThan(coat.y0)
  })

  it('when her candle goes out she sits down: lower than standing, the flame all but out', () => {
    const standing = draw(wren()), sitting = draw(wren({ state: 'dead' }))
    const standBox = standing.bounds(standing.inColour(INK)), sitBox = sitting.bounds(sitting.inColour(INK))
    expect(sitBox.y0).toBeGreaterThan(standBox.y0 + PH * 0.15)
    const flame = (rec: SpriteRecorder): number => { const b = rec.bounds(rec.inColour('#ffe08a')); return (b.x1 - b.x0) * (b.y1 - b.y0) }
    expect(flame(sitting)).toBeLessThan(flame(standing) * 0.5)
  })
})

describe('Wren\'s small pieces', () => {
  it('a spark fleck is a hexagon: six corners, never a pointed star', () => {
    for (const r of [1.5, 2, 3, 5]) {
      const rec = new SpriteRecorder()
      wren_spark(rec.ctx, 10, 10, r, 0.3, '#ffe08a', true)
      const shapes = rec.paints.filter(p => p.style === '#ffe08a' && p.op === 'fill')
      expect(shapes.length).toBeGreaterThan(0)
      expect(shapes[0]!.points).toBe(6)
    }
  })

  it('her outline (the echo foe wears it) fits the box it is asked for', () => {
    const rec = new SpriteRecorder()
    wren_outline(rec.ctx, 50, 80, 20, 20, 1, 0.5)
    rec.ctx.fillStyle = '#9fd8ff'
    rec.ctx.fill()
    const box = rec.bounds()
    expect(box.x0).toBeGreaterThan(50 - 20 * 0.75)
    expect(box.x1).toBeLessThan(50 + 20 * 0.75)
    expect(box.y1).toBeLessThanOrEqual(80 + 0.5)
    expect(box.y0).toBeGreaterThan(80 - 20 - 3)
  })

  it('the look view\'s portrait fills its square, and an unknown look draws Wren', () => {
    for (const look of [...Object.keys(HERO_LOOKS), 'no-such-look']) {
      const rec = new SpriteRecorder(96, 96)
      drawHeroPortrait(rec.ctx, look, 96, 1.2)
      const box = rec.bounds()
      expect(box.x0).toBeGreaterThanOrEqual(-0.01)
      expect(box.y0).toBeGreaterThanOrEqual(-0.01)
      expect(box.x1).toBeLessThanOrEqual(96.01)
      expect(box.y1).toBeLessThanOrEqual(96.01)
    }
    const unknown = new SpriteRecorder(96, 96), plain = new SpriteRecorder(96, 96)
    drawHeroPortrait(unknown.ctx, 'no-such-look', 96, 1.2)
    drawHeroPortrait(plain.ctx, 'wren', 96, 1.2)
    expect(unknown.paints.map(p => p.style)).toEqual(plain.paints.map(p => p.style))
  })

  it('a portrait\'s scarf hangs still: Wren running in the room does not shake it', () => {
    const portrait = (): SpriteRecorder => { const rec = new SpriteRecorder(96, 96); drawHeroPortrait(rec.ctx, 'wren', 96, 2); return rec }
    const before = portrait()
    const running = wren({ player: { x: PX, y: PY, w: PW, h: PH, vx: 400, vy: -300 }, playerAnim: 'run', walking: true, onGround: false })
    for (const t of [2, 2.02, 2.04, 2.06]) draw(running, t)
    const after = portrait()
    expect(after.paints.map(p => p.box)).toEqual(before.paints.map(p => p.box))
  })

  it('the room\'s scarf is not shaken by a portrait drawn between two frames', () => {
    const running = wren({ player: { x: PX, y: PY, w: PW, h: PH, vx: 400, vy: -300 }, playerAnim: 'run', walking: true, onGround: false })
    const frame = (tail: ReturnType<typeof scarfTail>, t: number): SpriteRecorder => {
      const rec = new SpriteRecorder()
      actor_wren(rec.ctx, running, t, 0, 0, HERO_LOOKS.wren, tail)
      return rec
    }
    const alone = scarfTail(), shared = scarfTail()
    frame(alone, 3); frame(shared, 3)
    for (const t of [3.005, 3.01, 3.015]) drawHeroPortrait(new SpriteRecorder(96, 96).ctx, 'kiln-red-scarf', 96, t)
    const a = frame(alone, 3.02), b = frame(shared, 3.02)
    expect(b.paints.map(p => p.box)).toEqual(a.paints.map(p => p.box))
  })
})
