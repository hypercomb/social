// THE LIVE CIGAR IN THE JOURNAL SCREEN'S VIEWPORT, AS SUMS (D-59).
//
// What is held here, with no page and no stage: the whole cigar lies end to
// end in the box the screen gives it, foot leading; a close-in never leaves
// the box, however wide and low it is; an end is never lost past the edge;
// what has no place keeps the whole; and where a place is along the cigar
// comes from its own measure.

import { describe, expect, it } from 'vitest'
import type { DecorPlace } from '../../kit/decor.js'
import {
  THROUGH, THROUGH_BURN_KEY, footSeenAt, throughAim, throughAlong, throughBeside, throughBurnAt, throughFades, throughLies, throughLong, throughMoved, throughShape, throughSharp, throughStood,
  type ThroughBox, type ThroughLies, type ThroughPlace, type ThroughShown, type ThroughView,
} from './pages-through.js'
import { THROUGH_CSS, THROUGH_FADES } from './pages-through-sheet.js'

/** A robusto as its artifact lays it: head at -x, foot at +x, lit and a little burned. */
const HEAD = -5.4, FOOT = 5.4, THICK = 1.98, WHOLE = 12.4
const places: Record<string, DecorPlace> = {
  wrapper: { at: { x: 0.6, y: 0.03, z: 0.8 }, turn: { yaw: 0.1, pitch: 0.18 }, across: 3.8 },
  vitola: { at: { x: 0, y: 0, z: 0 }, turn: { yaw: 0.5, pitch: 0.2 }, across: 11.2 },
  brand: { at: { x: -2.6, y: -0.13, z: 0.8 }, turn: { yaw: -0.12, pitch: 0.1 }, across: 5.2 },
  cut: { at: { x: -4.4, y: -0.22, z: 0 }, turn: { yaw: -1.02, pitch: 0.14 }, across: 4 },
  burn: { at: { x: 3.6, y: 0.18, z: 0.9 }, turn: { yaw: 0.2, pitch: 0.12 }, across: 4.4 },
  strength: { at: { x: 2.3, y: 2.2, z: 0 }, turn: { yaw: 0.35, pitch: 0.2 }, across: 6.6 },
}
const lies: ThroughLies = { head: HEAD, foot: FOOT, thick: THICK, whole: WHOLE, rest: { yaw: 0.5, pitch: 0.2 }, places }

/** A phone's viewport: the box across the top, the whole cigar low in it, margin to margin. */
const BOX: ThroughBox = { x: 0, y: 0, width: 390, height: 152 }
const view = (shown: ThroughShown | null = null, more: Partial<ThroughView> = {}): ThroughView => ({
  box: BOX, whole: { box: { x: 16, y: 80, width: 358, height: 64 }, lies: 'across', foot: 'left' }, opened: false, shown, beside: null, ...more,
})
const step = (word: string, more: Partial<ThroughShown> = {}): ThroughShown => ({ key: word, name: word, word, third: null, at: null, ...more })

/** Where a point of it falls in the box: its X drawn in by the turn, its Y as it is. */
const seen = (aim: ReturnType<typeof throughAim>, x: number, y = 0): { x: number; y: number } => {
  const { within, place, pixels } = aim
  return {
    x: within.x + within.width / 2 + (x - place.at.x) * Math.cos(place.turn.yaw) * pixels,
    y: within.y + within.height / 2 - (y - place.at.y) * pixels,
  }
}
const ends = (aim: ReturnType<typeof throughAim>): { head: number; foot: number } => ({ head: seen(aim, HEAD).x, foot: seen(aim, FOOT).x })

describe('how a thing lies, from what its stage says of it', () => {
  const stands = { extent: { x: 12.4, y: 4.4 }, rest: { yaw: 0.5, pitch: 0.2 }, places }

  it('lies as its own measure tells: its head, its end, twice its radius thick, and as long whole as it is said to have been', () => {
    const told = throughLies({ ...stands, measure: { head: -5.7, end: 5.7, radius: 0.99, vitola: 'robusto' } }, 12.4)
    expect(told).toMatchObject({ head: -5.7, foot: 5.7, thick: 1.98, whole: 12.4 })
    // Never shorter whole than it is now.
    expect(throughLies({ ...stands, measure: { head: -5.7, end: 5.7, radius: 0.99 } }, 9).whole).toBeCloseTo(11.4, 9)
    expect(throughShape(told).gone).toBeCloseTo(1 - 11.4 / 12.4, 9)
  })

  it('with no measure told lies along its own room, in the middle of it, whole', () => {
    for (const measure of [undefined, null, {}, { head: 2, end: 1, radius: 1 }, { head: -1, end: 1, radius: 0 }, { head: '-1', end: 1, radius: 1 }]) {
      expect(throughLies({ ...stands, measure })).toMatchObject({ head: -6.2, foot: 6.2, thick: 4.4, whole: 12.4 })
    }
  })

  it('less the air its room keeps, where that is said: a lit cigar is not as thick as the room for its glow', () => {
    const lies = throughLies(stands, null, { along: 1, across: 2.4 })
    expect(lies.head).toBeCloseTo(-5.7, 9)
    expect(lies.foot).toBeCloseTo(5.7, 9)
    expect(lies.thick).toBeCloseTo(2, 9)
    expect(lies.whole).toBeCloseTo(11.4, 9)
    // And it is seven times as long as thick to the screen, not under three.
    const shape = throughShape(lies)
    expect(shape.long / shape.across).toBeCloseTo(5.7, 6)
    expect(throughShape(throughLies(stands)).long / throughShape(throughLies(stands)).across).toBeLessThan(3)
    // A room said to be all air leaves something to lay.
    expect(throughLies(stands, null, { along: 99, across: 99 }).thick).toBeGreaterThan(0)
  })
})

describe('the whole cigar in the box the screen gives it', () => {
  it('lies end to end in that box, its middle at the box\'s middle', () => {
    const aim = throughAim(view(), lies, 'left')
    expect(aim.whole).toBe(true)
    expect(aim.within).toEqual({ x: 16, y: 80, width: 358, height: 64 })
    expect(aim.place.at).toMatchObject({ x: 0, y: 0 })
    // As much across as the roll takes: its length drawn in by the turn, and the round of each end.
    const yaw = THROUGH.yaw
    expect(aim.place.across).toBeCloseTo(throughLong(lies) * Math.cos(yaw) + THICK * Math.sin(yaw), 9)
    expect(aim.pixels * aim.place.across).toBeCloseTo(358, 6)
    // Both ends inside the box, the foot's a round of the roll from its edge.
    const { head, foot } = ends(aim)
    expect(foot).toBeGreaterThanOrEqual(16)
    expect(head).toBeLessThanOrEqual(16 + 358)
    expect(foot - 16).toBeCloseTo((THICK * Math.sin(yaw) / 2) * aim.pixels, 6)
  })

  it('leads with its foot: turned end for end where its own turn puts the foot at the other end, and left alone where it does not', () => {
    const left = throughAim(view(), lies, 'left'), right = throughAim(view(), lies, 'right')
    expect(footSeenAt(lies, left.place.turn.yaw)).toBe('left')
    expect(footSeenAt(lies, right.place.turn.yaw)).toBe('right')
    expect(ends(left).foot).toBeLessThan(ends(left).head)
    expect(ends(right).foot).toBeGreaterThan(ends(right).head)
    // The artifact rests foot to the right: asked for the right, its turn is its own, never past what keeps its ends at the box's ends.
    expect(right.place.turn).toEqual({ yaw: THROUGH.yaw, pitch: 0.2 })
    expect(left.place.turn.yaw).toBeCloseTo(Math.PI - THROUGH.yaw, 9)
    // One that already leads with its foot (laid the other way round, or resting turned about) is not turned again.
    const about: ThroughLies = { ...lies, rest: { yaw: Math.PI - 0.5, pitch: 0.2 } }
    expect(footSeenAt(about, about.rest.yaw)).toBe('left')
    const laid: ThroughLies = { ...lies, head: FOOT, foot: HEAD }
    expect(throughAim(view(), laid, 'left').place.turn.yaw).toBeCloseTo(THROUGH.yaw, 9)
  })

  it('is still: the same view asks for the same turn, known by the same name', () => {
    expect(throughAim(view(), lies, 'left')).toEqual(throughAim(view(), lies, 'left'))
    // Another box is another name, so stepping back for pictures is a move and not a jump.
    const stepped = throughAim(view(step('flavour'), { whole: { box: { x: 16, y: 96, width: 300, height: 48 }, lies: 'across', foot: 'left' }, beside: { x: 16, y: 8, width: 358, height: 72 } }), lies, 'left')
    expect(stepped.whole).toBe(true)
    expect(stepped.within).toEqual({ x: 16, y: 96, width: 300, height: 48 })
    expect(stepped.key).not.toBe(throughAim(view(), lies, 'left').key)
  })

  it('laid on its diagonal in the opened box when it is asked to stand: foot low at the side it leads from and toward the reader, large, its smoke still rising', () => {
    const opened = view(null, { box: { x: 0, y: 0, width: 390, height: 672 }, opened: true, whole: { box: { x: 152, y: 16, width: 86, height: 640 }, lies: 'up', foot: 'top' } })
    const aim = throughAim(opened, lies, 'left')
    expect(aim.whole).toBe(true)
    expect(throughStood(opened)).toBe(true)
    // The room it is laid in: the box less its margins, the air over it and a little under its foot.
    expect(aim.within.x).toBeCloseTo(390 * THROUGH.side, 6)
    expect(aim.within.y).toBeCloseTo(672 * THROUGH.stand.air, 6)
    expect(aim.within.y + aim.within.height).toBeCloseTo(672 * (1 - THROUGH.stand.foot), 6)
    const { yaw, pitch } = aim.place.turn
    // Swung a little from end-on, and seen from above: its own upward (where its smoke goes) is still well upward on the surface.
    expect(Math.abs(Math.abs(yaw) - Math.PI / 2)).toBeCloseTo(THROUGH.stand.swing, 9)
    expect(pitch).toBe(THROUGH.stand.pitch)
    expect(Math.cos(pitch)).toBeGreaterThan(0.7)
    // Its foot is the end toward the reader (so, seen from above, the low one: the lettering of its bands, printed head up, is the right way up), and at the side it leads from.
    const way = lies.foot > lies.head ? 1 : -1
    expect(Math.sin(yaw) * way).toBeGreaterThan(0)
    expect(footSeenAt(lies, yaw)).toBe('left')
    expect(footSeenAt(lies, throughAim(opened, lies, 'right').place.turn.yaw)).toBe('right')
    // As it is drawn it stays inside the room, both ways.
    const long = throughLong(lies)
    expect((long * Math.cos(THROUGH.stand.swing) * Math.sin(pitch) + THICK) * aim.pixels).toBeLessThanOrEqual(aim.within.height + 1e-6)
    expect((long * Math.sin(THROUGH.stand.swing) + THICK) * aim.pixels).toBeLessThanOrEqual(aim.within.width + 1e-6)
    // And far nearer than it could lie across the same box.
    const across = throughAim({ ...opened, whole: { box: { x: 16, y: 300, width: 358, height: 64 }, lies: 'across', foot: 'left' } }, lies, 'left')
    expect(aim.pixels).toBeGreaterThan(across.pixels * 1.5)
    expect(aim.key).not.toBe(across.key)
    // One made the other way round is turned the other way, so its foot is still the low end toward the reader, at the same side.
    const turned = { ...lies, head: FOOT, foot: HEAD }
    const other = throughAim(opened, turned, 'left')
    expect(Math.sin(other.place.turn.yaw) * -way).toBeGreaterThan(0)
    expect(footSeenAt(turned, other.place.turn.yaw)).toBe('left')
  })

  it('a narrow tall box takes it as wide as the box, and no wider', () => {
    const opened = view(null, { box: { x: 0, y: 0, width: 200, height: 2000 }, opened: true, whole: { box: { x: 0, y: 0, width: 400, height: 2000 }, lies: 'up', foot: 'top' } })
    const aim = throughAim(opened, lies, 'left')
    expect((throughLong(lies) * Math.sin(THROUGH.stand.swing) + THICK) * aim.pixels).toBeCloseTo(200 * (1 - 2 * THROUGH.side), 6)
  })
})

describe('where its fades lie, and how densely it is drawn', () => {
  it('lying across, the top fades over its share of the height and the foot from its own', () => {
    expect(throughFades(view())).toEqual({ top: Math.round(152 * THROUGH.fade.top), from: Math.round(152 * (1 - THROUGH.fade.foot)) })
  })

  it('stood, the top fades over less than the air kept over the foot', () => {
    const opened = view(null, { box: { x: 0, y: 0, width: 390, height: 672 }, opened: true, whole: { box: { x: 152, y: 16, width: 86, height: 640 }, lies: 'up', foot: 'top' } })
    expect(throughFades(opened).top).toBeLessThan(672 * THROUGH.stand.air)
    expect(throughFades(opened).top).toBeGreaterThan(0)
  })

  it('a small box is drawn at a dense phone\'s own pixels, a whole surface at what the count allows, and never under the least', () => {
    expect(throughSharp({ width: 390, height: 176 })).toBe(THROUGH.sharp.most)
    const opened = throughSharp({ width: 390, height: 672 })
    expect(opened).toBeGreaterThanOrEqual(2)
    expect(opened).toBeLessThan(THROUGH.sharp.most)
    expect(390 * 672 * opened * opened).toBeLessThanOrEqual(THROUGH.sharp.pixels + 1)
    expect(throughSharp({ width: 2560, height: 1440 })).toBe(THROUGH.sharp.least)
  })

  it('brought in for its smoke with nothing beside it, it lies in the middle of the box; with pictures beside it, in the place the screen gave it', () => {
    const low = { box: { x: 0, y: 0, width: 844, height: 89 }, whole: { box: { x: 320, y: 8, width: 508, height: 73 }, lies: 'across' as const, foot: 'left' as const } }
    const alone = throughAim(view(null, low), lies, 'left')
    expect(alone.within.x + alone.within.width / 2).toBeCloseTo(422, 6)
    const beside = throughAim(view(step('flavour'), { ...low, beside: { x: 16, y: 8, width: 290, height: 73 } }), lies, 'left')
    expect(beside.within.x + beside.within.width / 2).toBeCloseTo(320 + 508 / 2, 6)
  })
})

describe('the whole cigar in a box wide and low', () => {
  // A phone held sideways: the screen lays it as thick as the box is high, its head at the far margin.
  const low = view(null, { box: { x: 0, y: 0, width: 844, height: 109 }, whole: { box: { x: 244, y: 16, width: 584, height: 85 }, lies: 'across', foot: 'left' } })

  // Restated twice (D-59). It was kept at its head's end, and seen in the app on a phone held sideways its head ran off the box. Then it lay in the middle of the place it was given, and seen there the left half of the box was bare: that place keeps its spare at the foot, for pictures. With nothing beside it, it lies in the middle of the box.
  it('leaves its smoke air: the roll takes no more of the height than the rule, on the line it lay on, in the middle of the box', () => {
    const aim = throughAim(low, lies, 'left')
    expect(aim.whole).toBe(true)
    expect(aim.pixels * THICK).toBeCloseTo(109 * THROUGH.roll, 6)
    // The foot line is where the screen put it; what it gave up is above, and as much at one end as at the other.
    expect(aim.within.y + aim.within.height).toBeCloseTo(16 + 85, 6)
    expect(aim.within.y).toBeGreaterThan(16)
    expect(aim.within.x + aim.within.width / 2).toBeCloseTo(844 / 2, 6)
    expect(aim.within.x).toBeGreaterThan(0)
    expect(aim.within.x + aim.within.width).toBeLessThan(844)
    expect(aim.within.width / aim.within.height).toBeCloseTo(584 / 85, 6)
  })

  it('lies in the same place whichever end the foot leads at', () => {
    const left = throughAim(low, lies, 'left')
    const right = throughAim({ ...low, whole: { ...low.whole, foot: 'right' } }, lies, 'right')
    expect(right.within).toEqual(left.within)
    expect(right.within.width).toBeLessThan(584)
  })

  it('is left as the screen laid it wherever it already leaves that air', () => {
    expect(throughAim(view(), lies, 'left').within).toEqual({ x: 16, y: 80, width: 358, height: 64 })
  })
})

describe('the fades at the top and the foot of the box', () => {
  it('are the parts of its height the sheet fades: the sums and the sheet say the same', () => {
    const fade = THROUGH_CSS.split('\n').find(one => one.includes('mask:'))!
    // Each is said on the band in pixels as it is laid (`THROUGH_FADES`); until then, and wherever it is not said, the sheet falls back to the same parts.
    expect(fade).toContain(`linear-gradient(transparent,black var(${THROUGH_FADES.top},${THROUGH.fade.top * 100}%),black var(${THROUGH_FADES.from},${(1 - THROUGH.fade.foot) * 100}%),transparent var(${THROUGH_FADES.to},100%))`)
    expect(THROUGH.fade.top).toBeGreaterThan(THROUGH.fade.foot)
  })

  it('lifts the whole of it clear of the foot\'s fade where the screen laid it at the very foot, and moves nothing else', () => {
    // Three columns: the screen lays it large across the head of the page, at the foot of its box.
    const wide = view(null, { box: { x: 0, y: 0, width: 1440, height: 256 }, whole: { box: { x: 370, y: 125, width: 700, height: 127 }, lies: 'across', foot: 'left' } })
    const { within } = throughAim(wide, lies, 'left')
    expect(within.y + within.height).toBeCloseTo(256 * (1 - THROUGH.fade.foot), 6)
    expect(within).toMatchObject({ x: 370, width: 700, height: 127 })
    expect(within.y).toBeLessThan(125)
    // Brought in for its smoke as well, it is still clear.
    const low = view(null, { box: { x: 0, y: 0, width: 844, height: 89 }, whole: { box: { x: 144, y: 0, width: 684, height: 89 }, lies: 'across', foot: 'left' } })
    const brought = throughAim(low, lies, 'left').within
    expect(brought.y + brought.height).toBeCloseTo(89 * (1 - THROUGH.fade.foot), 6)
    expect(brought.width).toBeLessThan(684)
  })

  it('leave room for the roll closed in: it takes no more of the height than they leave clear', () => {
    expect(THROUGH.held).toBeLessThanOrEqual(1 - THROUGH.fade.top - THROUGH.fade.foot + 1e-9)
    const aim = throughAim(view(step('wrapper')), lies, 'left')
    expect(aim.pixels * THICK).toBeLessThanOrEqual(152 * (1 - THROUGH.fade.top - THROUGH.fade.foot) + 1e-6)
  })
})

describe('closing in on a place', () => {
  const whole = throughAim(view(), lies, 'left')

  it('comes nearer, and the roll\'s whole thickness stays inside the box', () => {
    for (const word of ['wrapper', 'brand', 'burn', 'cut']) {
      const aim = throughAim(view(step(word)), lies, 'left')
      expect(aim.whole, word).toBe(false)
      expect(aim.within, word).toEqual(BOX)
      expect(aim.pixels, word).toBeGreaterThan(whole.pixels * 1.5)
      expect(aim.pixels * THICK, word).toBeLessThanOrEqual(152 * THROUGH.held + 1e-6)
      // What the stage is handed draws it at exactly that size.
      expect(BOX.width / aim.place.across, word).toBeCloseTo(aim.pixels, 9)
    }
  })

  it('never comes nearer than the place asks: a wide box takes in as much as the place takes in', () => {
    const wide: ThroughBox = { x: 0, y: 0, width: 300, height: 600 }
    const aim = throughAim(view(step('wrapper'), { box: wide }), lies, 'left')
    expect(aim.pixels).toBeCloseTo(300 / places['wrapper']!.across, 9)
  })

  it('puts the place in the middle of the box, on the roll', () => {
    const aim = throughAim(view(step('wrapper')), lies, 'left')
    expect(aim.place.at.x).toBeCloseTo(0.6, 9)
    expect(seen(aim, 0.6, aim.place.at.y)).toEqual({ x: 195, y: 76 })
    // The roll lies a little aslant: toward an end it is centred where it is looked at, not where its middle is.
    // And what is put in the middle is the roll's own middle there: the point faced is on its near side, which a roll tipped toward the reader shows lower.
    const burn = throughAim(view(step('burn')), lies, 'left')
    const lift = Math.abs(0.9 * Math.cos(burn.place.turn.yaw)) * Math.tan(0.12)
    // (Restated, D-59: the middle it goes in is the middle of what the fades leave clear, a little under the box's own, so neither edge of the roll is soft. Seen in the app: in the box's own middle its upper edge was fading.)
    const drop = (152 * (THROUGH.fade.top - THROUGH.fade.foot)) / 2 / burn.pixels
    expect(burn.place.at.y).toBeCloseTo((0.22 / 4.4) * burn.place.at.x + lift + drop, 9)
    expect(lift).toBeGreaterThan(0)
    expect(drop).toBeGreaterThan(0)
    // A third's part of the length is centred the same way.
    const third = throughAim(view(step('third', { key: 'third/first', name: 'first', third: 'first', at: 0.2 })), lies, 'left')
    expect(third.place.at.y).toBeGreaterThan((0.22 / 4.4) * third.place.at.x)
  })

  it('lies clear of the fades at the top and the foot of the box: neither edge of the roll is soft', () => {
    for (const word of ['wrapper', 'brand', 'burn']) {
      const aim = throughAim(view(step(word)), lies, 'left')
      // The roll's own middle where it is looked at: under the point faced by what the point is over it.
      const lean = (0.22 / 4.4) * aim.place.at.x, tip = Math.abs(places[word].at.z * Math.cos(aim.place.turn.yaw)) * Math.tan(aim.place.turn.pitch)
      const top = seen(aim, aim.place.at.x, lean + tip + THICK / 2).y, under = seen(aim, aim.place.at.x, lean + tip - THICK / 2).y
      expect(top, word).toBeGreaterThanOrEqual(152 * THROUGH.fade.top - 1e-6)
      expect(under, word).toBeLessThanOrEqual(152 * (1 - THROUGH.fade.foot) + 1e-6)
      // In the middle of what is clear.
      expect((top + under) / 2, word).toBeCloseTo(152 * (THROUGH.fade.top + 1 - THROUGH.fade.foot) / 2, 4)
    }
  })

  it('never comes so near that the leaf is paint: at most a few times nearer than the whole, however tall the box', () => {
    const tall = view(step('wrapper'), { box: { x: 0, y: 0, width: 390, height: 672 }, opened: true, whole: { box: { x: 20, y: 340, width: 350, height: 70 }, lies: 'across', foot: 'left' } })
    // A place that asks for very little across: in a tall box nothing else would hold it back.
    const close: ThroughLies = { ...lies, places: { ...places, wrapper: { ...places['wrapper']!, across: 2.6 } } }
    const aim = throughAim(tall, close, 'left')
    const broadside = 390 / (throughLong(lies) * Math.cos(THROUGH.yaw) + THICK * Math.sin(THROUGH.yaw))
    expect(aim.pixels).toBeCloseTo(broadside * THROUGH.most, 6)
    expect(aim.pixels).toBeLessThan(390 / 2.6)
    // One that asks for more across than that is given what it asks.
    expect(throughAim(tall, lies, 'left').pixels).toBeCloseTo(390 / 3.8, 6)
  })

  // An end is where the roll is seen to end: turned toward the reader its round shows, half its thickness drawn out past the end of its middle line. (Restated from the middle line's end, D-59: looked into in the app, a cut lay half off the box.)
  const round = (aim: ReturnType<typeof throughAim>): number => (THICK / 2) * Math.abs(Math.sin(aim.place.turn.yaw)) * aim.pixels

  it('keeps an end inside: no more empty ground past the head or the foot than the edge allows', () => {
    for (const word of ['cut', 'brand', 'burn']) {
      const aim = throughAim(view(step(word)), lies, 'left')
      const { head, foot } = ends(aim)
      // Foot leads: the foot is to the left, the head to the right.
      expect(foot, word).toBeLessThan(head)
      expect(head + round(aim), word).toBeGreaterThanOrEqual(390 * (1 - THROUGH.edge) - 1e-6)
      expect(foot - round(aim), word).toBeLessThanOrEqual(390 * THROUGH.edge + 1e-6)
    }
    // The cut is at the head: the head is as far in as the edge allows, and no further.
    const cut = throughAim(view(step('cut')), lies, 'left')
    expect(ends(cut).head + round(cut)).toBeCloseTo(390 * (1 - THROUGH.edge), 4)
  })

  it('keeps the round of an end that is looked into inside the box too', () => {
    const cut = throughAim(view(step('cut')), lies, 'left')
    // Turned a long way round, its round is a good part of the box: more than the edge keeps clear.
    expect(round(cut)).toBeGreaterThan(390 * THROUGH.edge)
    expect(ends(cut).head + round(cut)).toBeLessThanOrEqual(390 + 1e-6)
    // The same whichever end the foot leads at.
    const other = throughAim(view(step('cut'), { whole: { box: { x: 16, y: 80, width: 358, height: 64 }, lies: 'across', foot: 'right' } }), lies, 'right')
    expect(ends(other).head - round(other)).toBeCloseTo(390 * THROUGH.edge, 4)
    expect(ends(other).head - round(other)).toBeGreaterThanOrEqual(-1e-6)
    // A place barely turned has next to no round: its end is where it was.
    const brand = throughAim(view(step('brand')), lies, 'left')
    expect(round(brand)).toBeLessThan(390 * THROUGH.edge * 0.25)
  })

  it('turns each place as it says, seen from the side the foot leads on', () => {
    const cut = throughAim(view(step('cut')), lies, 'left')
    expect(cut.place.turn).toEqual({ yaw: Math.PI + 1.02, pitch: 0.14 })
    // What stood toward the reader still does, from the other side.
    expect(throughAim(view(step('burn')), lies, 'left').place.at.z).toBeCloseTo(-0.9, 9)
    expect(throughAim(view(step('burn')), lies, 'right').place.at.z).toBeCloseTo(0.9, 9)
    expect(throughAim(view(step('burn')), lies, 'right').place.turn).toEqual({ yaw: 0.2, pitch: 0.12 })
  })

  it('keeps the roll in the box under a place that is off it', () => {
    const aim = throughAim(view(step('strength')), lies, 'left')
    expect(aim.whole).toBe(false)
    const top = seen(aim, aim.place.at.x, THICK / 2).y, foot = seen(aim, aim.place.at.x, -THICK / 2).y, point = seen(aim, aim.place.at.x, 2.2).y
    // Air under the roll and over the point: what is taken in is `over` of the box's height, in its middle.
    const air = (152 * (1 - THROUGH.over)) / 2
    // The roll lies a little aslant (its places say so), which these flat sums leave out: as much as that moves an end is allowed for.
    const aslant = 0.06 * FOOT * aim.pixels
    expect(foot).toBeLessThanOrEqual(152 - air + aslant)
    expect(top).toBeGreaterThan(point)
    expect(point).toBeGreaterThanOrEqual(air - aslant)
    expect(aim.pixels).toBeGreaterThanOrEqual(whole.pixels)
  })

  it('comes nearer even in a box the screen laid the whole of it as thick as: by the air the whole leaves its smoke', () => {
    const low = view(step('burn'), { box: { x: 0, y: 0, width: 1344, height: 250 }, whole: { box: { x: 0, y: 30, width: 1344, height: 210 }, lies: 'across', foot: 'left' } })
    const far = throughAim({ ...low, shown: null }, lies, 'left')
    const near = throughAim(low, lies, 'left')
    expect(far.pixels * THICK).toBeCloseTo(250 * THROUGH.roll, 6)
    expect(near.pixels * THICK).toBeCloseTo(250 * THROUGH.held, 6)
    expect(near.pixels / far.pixels).toBeCloseTo(THROUGH.held / THROUGH.roll, 6)
    expect(near.pixels / far.pixels).toBeGreaterThan(1.3)
  })

  it('keeps the whole for a word whose place is the whole of it, and for one that has none', () => {
    expect(throughAim(view(step('vitola')), lies, 'left')).toEqual(whole)
    expect(throughAim(view(step('pairing')), lies, 'left')).toEqual(whole)
    // A thing shown by its name where its word has no place.
    expect(throughAim(view(step('minutes', { name: 'burn' })), lies, 'left').whole).toBe(false)
  })

  it('is known by the step it shows, so another step is another move', () => {
    const keys = ['wrapper', 'brand', 'burn'].map(word => throughAim(view(step(word)), lies, 'left').key)
    expect(new Set([...keys, whole.key]).size).toBe(4)
  })
})

describe('a place that fills (nothing but the thing\'s surface: a leaf)', () => {
  const leaf = { at: { x: -1.2, y: 0, z: 0.8 }, turn: { yaw: 0, pitch: 0.1 }, across: 3.8, fills: true }
  const filling: ThroughLies = { ...lies, places: { ...places, wrapper: leaf } }

  it('comes as near as it asks, though the roll is then thicker than the box is high, and says the box is all surface', () => {
    const aim = throughAim(view(step('wrapper')), filling, 'left')
    expect(aim.whole).toBe(false)
    expect(aim.fills).toBe(true)
    expect(aim.pixels).toBeCloseTo(390 / 3.8, 6)
    expect(aim.pixels * THICK).toBeGreaterThan(BOX.height)
    // Level and face on, as its place was written; seen from the other side to keep the foot leading.
    expect(Math.abs(Math.cos(aim.place.turn.yaw))).toBeCloseTo(1, 9)
    // The same place without the word is held to the roll's thickness like any other.
    const held = throughAim(view(step('wrapper')), lies, 'left')
    expect(held.fills).toBeUndefined()
    expect(held.pixels * THICK).toBeLessThanOrEqual(BOX.height * THROUGH.held + 1e-6)
  })

  it('never nearer than `fill` times the box\'s height in thickness, and what more the box then shows is taken toward the middle, the edge it was laid against kept', () => {
    // A box wider for its height than the place: it cannot come as near as it asks.
    const box: ThroughBox = { x: 0, y: 0, width: 768, height: 132 }
    const aim = throughAim(view(step('wrapper'), { box, whole: { box: { x: 16, y: 60, width: 736, height: 64 }, lies: 'across', foot: 'left' } }), filling, 'left')
    expect(aim.fills).toBe(true)
    expect(aim.pixels * THICK).toBeCloseTo(box.height * THROUGH.fill, 6)
    const seenWide = box.width / aim.pixels
    expect(seenWide).toBeGreaterThan(leaf.across)
    // Its head-side edge (the nearer end here) is where the place put it.
    expect(aim.place.at.x - seenWide / 2).toBeCloseTo(leaf.at.x - leaf.across / 2, 6)
  })

  it('in a box far wider than it is high it is not filled: the bands and the ends would be cut through', () => {
    const box: ThroughBox = { x: 0, y: 0, width: 844, height: 89 }
    const aim = throughAim(view(step('wrapper'), { box, whole: { box: { x: 16, y: 40, width: 600, height: 44 }, lies: 'across', foot: 'left' } }), filling, 'left')
    expect(aim.fills).toBeUndefined()
    expect(aim.pixels * THICK).toBeLessThanOrEqual(box.height * THROUGH.held + 1e-6)
  })

  it('filled, the box fades nowhere: it is cut clean', () => {
    expect(throughFades(view(step('wrapper')), true)).toEqual({ top: 0, from: BOX.height })
  })
})

describe('opened across a wide surface', () => {
  it('its ends are kept clear of the sides, which thin away over more of the box there', () => {
    const box: ThroughBox = { x: 0, y: 0, width: 844, height: 250 }
    const opened = view(null, { box, opened: true, whole: { box: { x: 16, y: 150, width: 812, height: 90 }, lies: 'across', foot: 'left' } })
    const aim = throughAim(opened, lies, 'left')
    expect(aim.within.x).toBeGreaterThanOrEqual(box.width * THROUGH.wide - 1e-6)
    expect(aim.within.x + aim.within.width).toBeLessThanOrEqual(box.width * (1 - THROUGH.wide) + 1e-6)
    // In the middle of the box.
    expect(aim.within.x + aim.within.width / 2).toBeCloseTo(box.width / 2, 6)
  })
})

describe('a third', () => {
  const third = (name: string, at: number): ThroughShown => ({ key: `third/${name}`, name, word: 'third', third: name, at })

  it('is its own part of the whole length, counted from the foot, on what is left', () => {
    const first = throughAim(view(third('first', 0.2)), lies, 'left')
    const second = throughAim(view(third('second', 0.55)), lies, 'left')
    const final = throughAim(view(third('final', 0.9)), lies, 'left')
    for (const aim of [first, second, final]) {
      expect(aim.whole).toBe(false)
      expect(aim.pixels * THICK).toBeLessThanOrEqual(152 * THROUGH.held + 1e-6)
    }
    // From the foot toward the head, along its X: the foot is at +x.
    expect(first.place.at.x).toBeGreaterThan(second.place.at.x)
    expect(second.place.at.x).toBeGreaterThan(final.place.at.x)
    expect(new Set([first.key, second.key, final.key]).size).toBe(3)
  })

  it('has its part of the key, and a third burned away already is shown at the foot that is left', () => {
    const gone = 1 - throughLong(lies) / WHOLE
    expect(throughAlong(lies, third('second', 0.55))).toEqual({ from: expect.closeTo(1 / 3, 6), to: expect.closeTo(2 / 3, 6) })
    expect(throughAlong(lies, third('first', 0.2))).toEqual({ from: expect.closeTo(gone, 6), to: expect.closeTo(1 / 3, 6) })
    // Burned past its first third: what is shown starts where the cigar now does.
    const short: ThroughLies = { ...lies, foot: 1 }
    const along = throughAlong(short, third('first', 0.2))!
    expect(along.from).toBeCloseTo(1 - 6.4 / WHOLE, 6)
    expect(along.to).toBeGreaterThan(along.from)
    expect(throughAlong(lies, { ...third('first', 0.2), at: null })).toBeNull()
  })
})

describe('where a place is along the cigar, for the key', () => {
  it('reads it from the measure and the place: 0 at the foot of the whole cigar, 1 at the head', () => {
    const at = (word: string): number => { const along = throughAlong(lies, step(word))!; return (along.from + along.to) / 2 }
    // The cut is by the head, the bands a little in, the leaf further, the burn by the foot that is left.
    expect(at('cut')).toBeGreaterThan(at('brand'))
    expect(at('brand')).toBeGreaterThan(at('wrapper'))
    expect(at('wrapper')).toBeGreaterThan(at('burn'))
    expect(at('cut')).toBeCloseTo(1 - 1 / WHOLE, 6)
    expect(at('burn')).toBeCloseTo(1 - 9 / WHOLE, 6)
    for (const word of ['cut', 'brand', 'wrapper', 'burn']) {
      const along = throughAlong(lies, step(word))!
      expect(along.to - along.from).toBeCloseTo(2 * THROUGH.tick, 9)
      expect(along.from).toBeGreaterThanOrEqual(0)
      expect(along.to).toBeLessThanOrEqual(1)
    }
  })

  it('has none for the whole of it, or for a word with no place', () => {
    expect(throughAlong(lies, step('vitola'))).toBeNull()
    expect(throughAlong(lies, step('pairing'))).toBeNull()
  })

  it('tells the screen the cigar\'s true shape: whole length, thickness, and what part is gone', () => {
    expect(throughShape(lies)).toEqual({ long: WHOLE, across: THICK, gone: expect.closeTo(1 - 10.8 / WHOLE, 9) })
    expect(throughShape({ ...lies, head: -6.2, foot: 6.2 }).gone).toBeCloseTo(0, 9)
  })
})

describe('what stands beside it', () => {
  it('steps the cigar back toward its foot and stands the other past its head, both in the box', () => {
    const aim = throughAim(view(step('pairing')), lies, 'left', true)
    expect(aim.whole).toBe(true)
    expect(aim.within.x).toBe(16)
    expect(aim.within.width).toBeCloseTo(358 * THROUGH.back, 6)
    expect(aim.within.y + aim.within.height).toBeCloseTo(144, 6)
    const beside = throughBeside(view(step('pairing')), 'left')
    expect(beside.x - beside.width / 2).toBeGreaterThan(aim.within.x + aim.within.width)
    expect(beside.x + beside.width / 2).toBeLessThanOrEqual(390)
    expect(beside.y).toBeGreaterThan(0)
    expect(beside.y).toBeLessThan(152)
    // Where reading runs the other way, the other way round.
    const mirrored = throughAim(view(step('pairing')), lies, 'right', true)
    expect(mirrored.within.x + mirrored.within.width).toBeCloseTo(16 + 358, 6)
    expect(throughBeside(view(step('pairing')), 'right').x).toBeCloseTo(390 - beside.x, 6)
  })
})

describe('boxes in the coordinates of what it is drawn on', () => {
  it('moves every box by where that stands, and changes nothing else', () => {
    const one = view(step('flavour'), { beside: { x: 20, y: 30, width: 40, height: 50 } })
    const moved = throughMoved(one, { x: 10, y: 100 })
    expect(moved.box).toEqual({ x: -10, y: -100, width: 390, height: 152 })
    expect(moved.whole.box).toEqual({ x: 6, y: -20, width: 358, height: 64 })
    expect(moved.beside).toEqual({ x: 10, y: -70, width: 40, height: 50 })
    expect(moved.shown).toBe(one.shown)
    expect(throughMoved(one, { x: 0, y: 0 })).toEqual(one)
  })
})

describe('a place of the smoke (the timeline)', () => {
  // The same cigar as it burns: lit at 6.3 along its X, at the last of its smoke at 1; its head where it always is. The whole smoke burns 0.4 of what can burn.
  const LIGHTS = 6.3, ENDS = 1, SMOKES = 0.4
  const burned = (t: number): ThroughLies => {
    const at = LIGHTS + (ENDS - LIGHTS) * t, ash = Math.min(2.48, 0.3 + (LIGHTS - at) * 0.9)
    return { ...lies, foot: at + ash, burn: { at, lights: LIGHTS, ends: ENDS, smokes: SMOKES } }
  }
  const place = (t: number, settled = false, more: Partial<ThroughPlace> = {}): ThroughPlace => ({ t, burnt: t * SMOKES, settled, ...more })
  const WIDE: ThroughBox = { x: 0, y: 0, width: 640, height: 220 }
  const wide = (more: Partial<ThroughView> = {}): ThroughView => view(null, { box: WIDE, whole: { box: { x: 40, y: 120, width: 560, height: 90 }, lies: 'across', foot: 'left' }, ...more })

  it('at rest is exactly as it was: with no place the whole of it, the same turn by the same name, whether or not it says how it burns', () => {
    for (const lead of ['left', 'right'] as const) {
      expect(throughAim(view(), burned(1), lead)).toEqual(throughAim(view(), { ...burned(1), burn: undefined } as ThroughLies, lead))
      expect(throughAim(view(), burned(1), lead).whole).toBe(true)
    }
  })

  it('says where the burn line stood: evenly from where it was lit to where it ends, held within the smoke', () => {
    const now = burned(0.5)
    expect(throughBurnAt(now, place(0))).toBeCloseTo(LIGHTS, 9)
    expect(throughBurnAt(now, place(1))).toBeCloseTo(ENDS, 9)
    expect(throughBurnAt(now, place(0.25))).toBeCloseTo(LIGHTS + (ENDS - LIGHTS) * 0.25, 9)
    expect(throughBurnAt(now, { t: 2, burnt: 5, settled: false })).toBeCloseTo(ENDS, 9)
    expect(throughBurnAt(now, { t: -1, burnt: -5, settled: false })).toBeCloseTo(LIGHTS, 9)
    // A smoke too short to burn anything is at its last wherever it is seen, as the cigar is.
    expect(throughBurnAt({ ...now, burn: { ...now.burn!, smokes: 0 } }, place(0.3))).toBeCloseTo(ENDS, 9)
    expect(throughBurnAt(lies, place(0.3))).toBeNull()
    // Settled as near the line as a step of the burn is, it is the line itself; under a hand it is where the hand is.
    const off = 0.5 + 1 / 60
    expect(throughBurnAt(now, place(off, true))).toBe(now.burn!.at)
    expect(throughBurnAt(now, place(off, false))).toBeCloseTo(LIGHTS + (ENDS - LIGHTS) * off, 9)
    expect(throughBurnAt(now, place(0.8, true))).toBeCloseTo(LIGHTS + (ENDS - LIGHTS) * 0.8, 9)
  })

  it('reads how it burns off the thing\'s own measure, and none where it tells none', () => {
    const stands = { extent: { x: 12.4, y: 4.4 }, rest: { yaw: 0.5, pitch: 0.2 }, places }
    expect(throughLies({ ...stands, measure: { head: -5.7, end: 5.7, radius: 0.99, burn: 3.2, lights: 6, ends: 1.5, smokes: 0.4 } }).burn).toEqual({ at: 3.2, lights: 6, ends: 1.5, smokes: 0.4 })
    expect(throughLies({ ...stands, measure: { head: -5.7, end: 5.7, radius: 0.99, burn: 3.2 } }).burn).toBeUndefined()
    expect(throughLies({ ...stands, measure: { head: -5.7, end: 5.7, radius: 0.99, burn: 3.2, lights: 6, ends: Number.NaN, smokes: 0.4 } }).burn).toBeUndefined()
    expect(throughLies(stands).burn).toBeUndefined()
  })

  it('closes in on the burn line: the line this side of the middle toward the foot, the leaf it has yet to burn ahead of it, the roll level and whole inside the box, clear of the fades', () => {
    for (const [name, at] of [['phone', view()], ['wide', wide()]] as const) {
      const { box } = at
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const now = burned(t), aim = throughAim({ ...at, place: place(t, true) }, now, 'left'), tag = `${name} ${t}`
        expect(aim.key, tag).toBe(THROUGH_BURN_KEY)
        expect(aim.whole, tag).toBe(false)
        expect(aim.within, tag).toEqual(box)
        // Never further than the whole of it, never thicker than its share of the height (but where the whole of a short one already is).
        expect(aim.pixels, tag).toBeGreaterThanOrEqual(throughAim(at, now, 'left').pixels)
        expect(aim.pixels, tag).toBeLessThanOrEqual(Math.max(throughAim(at, now, 'left').pixels, (box.height * THROUGH.burn.held) / THICK) + 1e-6)
        // The burn line: inside the box, the foot's side of the middle.
        const line = seen(aim, now.burn!.at).x
        expect(line, tag).toBeGreaterThanOrEqual(box.x + box.width * THROUGH.edge - 1e-6)
        expect(line, tag).toBeLessThanOrEqual(box.x + box.width / 2 + 1e-6)
        // Leaf ahead of it: more of the box than behind it.
        expect(box.x + box.width - line, tag).toBeGreaterThan(line - box.x)
        // Its ash is in the box with it.
        expect(seen(aim, now.foot).x, tag).toBeGreaterThanOrEqual(box.x - 1e-6)
        // Level, as it rests, and a little round toward the foot.
        expect(aim.place.turn.pitch, tag).toBe(lies.rest.pitch)
        expect(Math.abs(Math.cos(aim.place.turn.yaw)), tag).toBeCloseTo(Math.cos(THROUGH.third), 9)
        // The roll's two edges are clear of the fades at the top and the foot of the box.
        const middle = seen(aim, now.burn!.at, 0).y + Math.abs(aim.place.at.z * Math.cos(aim.place.turn.yaw)) * Math.tan(aim.place.turn.pitch) * aim.pixels
        expect(middle - (THICK / 2) * aim.pixels, tag).toBeGreaterThanOrEqual(box.y + box.height * THROUGH.fade.top - 1)
        expect(middle + (THICK / 2) * aim.pixels, tag).toBeLessThanOrEqual(box.y + box.height * (1 - THROUGH.fade.foot) + 1)
      }
    }
  })

  it('freshly lit keeps its foot inside the box; and the head is never brought past the box\'s far edge by more than the edge allows', () => {
    const fresh = burned(0), aim = throughAim(view(null, { place: place(0, true) }), fresh, 'left')
    expect(seen(aim, fresh.foot).x).toBeGreaterThanOrEqual(BOX.width * THROUGH.edge - 1)
    expect(seen(aim, fresh.foot).x).toBeLessThan(BOX.width / 2)
    // A stub: burned down so far that the head comes in sight, the head stays inside.
    const stub: ThroughLies = { ...lies, foot: -1.2, burn: { at: -3.6, lights: LIGHTS, ends: -3.6, smokes: SMOKES } }
    const near = throughAim(view(null, { place: place(1, true) }), stub, 'left')
    expect(seen(near, HEAD).x).toBeLessThanOrEqual(BOX.width * (1 - THROUGH.edge) + 1)
  })

  it('follows a hand without a jump: one hundredth of the smoke moves what is seen by less than a fiftieth of the box, with the cigar as it stands', () => {
    for (const at of [view(), wide()]) {
      for (const stands of [burned(1), burned(0.4), burned(0)]) {
        let last = Number.NaN
        for (let i = 0; i <= 100; i++) {
          const aim = throughAim({ ...at, place: place(i / 100) }, stands, 'left')
          const x = seen(aim, 0).x
          if (i) expect(Math.abs(x - last), String(i)).toBeLessThanOrEqual(at.box.width * 0.02)
          last = x
        }
      }
    }
  })

  it('pans along it from the foot toward the head as the smoke goes on: what is seen moves one way only', () => {
    // The cigar burned to each place: a point of the leaf near the head comes in from the far side, steadily.
    let last = Infinity
    for (const t of [0, 0.2, 0.4, 0.6, 0.8, 1]) {
      const x = seen(throughAim(view(null, { place: place(t, true) }), burned(t), 'left'), -2).x
      expect(x, String(t)).toBeLessThan(last)
      last = x
    }
  })

  it('is mirrored where the foot leads from the right', () => {
    for (const t of [0, 0.5, 1]) {
      const now = burned(t), ask = view(null, { place: place(t, true) })
      const left = throughAim(ask, now, 'left'), right = throughAim({ ...ask, whole: { ...ask.whole, foot: 'right' } }, now, 'right')
      expect(right.pixels, String(t)).toBeCloseTo(left.pixels, 9)
      for (const x of [now.burn!.at, now.foot, 0]) expect(seen(right, x).x, `${t} ${x}`).toBeCloseTo(BOX.width - seen(left, x).x, 6)
      expect(seen(right, now.burn!.at).x, String(t)).toBeGreaterThanOrEqual(BOX.width / 2 - 1e-6)
    }
  })

  it('with something shown it is as it was: the place of the smoke changes nothing of a step\'s own turn', () => {
    const now = burned(0.5)
    for (const shown of [step('burn'), step('wrapper'), step('vitola'), { key: 'third/second', name: 'second', word: 'third', third: 'second', at: 0.55 }]) {
      expect(throughAim(view(shown, { place: place(0.5, true) }), now, 'left'), shown.key).toEqual(throughAim(view(shown), now, 'left'))
    }
    // And with pictures beside it, or stepped back for a glass, it keeps the whole.
    expect(throughAim(view(null, { place: place(0.5, true) }), now, 'left', true).whole).toBe(true)
  })

  it('stood on its diagonal in a tall box it is seen whole, burned to the place; and a thing that says no burn keeps the whole', () => {
    const tall = view(null, { box: { x: 0, y: 0, width: 390, height: 700 }, whole: { box: { x: 150, y: 40, width: 90, height: 620 }, lies: 'up', foot: 'top' }, opened: true })
    expect(throughAim({ ...tall, place: place(0.5, true) }, burned(0.5), 'left')).toEqual(throughAim(tall, burned(0.5), 'left'))
    expect(throughAim(view(null, { place: place(0.5, true) }), lies, 'left')).toEqual(throughAim(view(), lies, 'left'))
  })
})

describe('a viewport the screen has covered (the bar: a video or a picture opened where the cigar is)', () => {
  // The same cigar as it burns, as above.
  const burned: ThroughLies = { ...lies, foot: 4.4, burn: { at: 3.65, lights: 6.3, ends: 1, smokes: 0.4 } }
  const asked: readonly ThroughView[] = [
    view(),
    view(step('wrapper')),
    view(step('burn'), { beside: { x: 20, y: 30, width: 40, height: 50 } }),
    view(null, { place: { t: 0.5, burnt: 0.2, settled: true } }),
    view(null, { box: { x: 0, y: 0, width: 390, height: 700 }, whole: { box: { x: 150, y: 40, width: 90, height: 620 }, lies: 'up', foot: 'top' }, opened: true }),
  ]

  it('is faced, faded and drawn exactly as it would be uncovered: the cover is the band\u2019s to answer, never the sums\u2019', () => {
    for (const one of asked) {
      const covered: ThroughView = { ...one, covered: true }
      for (const lead of ['left', 'right'] as const) {
        expect(throughAim(covered, burned, lead), JSON.stringify(one.shown)).toEqual(throughAim(one, burned, lead))
        expect(throughAim(covered, burned, lead, true)).toEqual(throughAim(one, burned, lead, true))
        expect(throughBeside(covered, lead)).toEqual(throughBeside(one, lead))
      }
      expect(throughFades(covered)).toEqual(throughFades(one))
      expect(throughStood(covered)).toBe(throughStood(one))
    }
  })

  it('is carried as it is handed where the boxes are moved, and never put on a view that came without it', () => {
    for (const one of asked) {
      const moved = throughMoved({ ...one, covered: true }, { x: 10, y: 100 })
      expect(moved.covered).toBe(true)
      expect(moved).toEqual({ ...throughMoved(one, { x: 10, y: 100 }), covered: true })
      // At rest what is handed on is what it always was: no such member at all.
      expect(Object.hasOwn(throughMoved(one, { x: 10, y: 100 }), 'covered')).toBe(false)
    }
  })
})
