// revolucionstyle.com/decor/stage/stage-room.spec.ts
//
// THE ROOM IN METRES (stage-room.ts): which anchor each artifact stands at by
// the rule of CT1, where in a row, how large, and how the camera sees it.
// The page lens is held to the very numbers the stage always drew with, so
// the stills cannot move.
//
// And SEATS (contract version 5): which arrival sits in which seat, by the
// same first-come rule, and where a guest comes to be: its own frame in its
// host's, carried out to the world.

import { describe, expect, it } from 'vitest'
import { DECOR_ANCHORS, DECOR_ROLES, DECOR_SHELF, isDecorSeat, type DecorAnchor, type DecorAnchors, type DecorSeat } from '../kit/decor.js'
import {
  BAND_BACK, BAND_FOV, PAGE_DISTANCE_METRES, STAGE_FOV, WORLD_PER_METRE,
  anchorPoint, anchorWidth, bandLens, frameBox, frameIn, frameToward, frameTurn, frameWithin, fromFrame, intoFrame, onSurface, pageLens, roomLens, seatFrame, stageSeatings,
  stageStandings, standingFrame,
  type StageArrival, type StageSeatOffer,
} from './stage-room.js'

/** An anchor for every role and the shelf; the seals and the shelf hold rows. */
const ROOM: DecorAnchors = Object.fromEntries(DECOR_ANCHORS.map((name, index) => {
  const anchor: DecorAnchor = name === 'seal' || name === 'shelf'
    ? { at: { x: index * 0.01, y: 0, z: 0 }, room: { x: 0.03, y: 0.03 }, step: { x: 0, y: -0.04, z: 0 } }
    : { at: { x: index * 0.01, y: 0, z: 0 }, room: { x: 0.1, y: 0.1 } }
  return [name, anchor]
})) as DecorAnchors

describe('which anchor each artifact stands at (CT1)', () => {
  it('gives the first in a role that role\'s anchor', () => {
    const stood = stageStandings([
      { name: 'cigar', role: 'beside-header' },
      { name: 'scroll', role: 'surface' },
    ], ROOM)
    expect([...stood]).toEqual([
      ['cigar', { anchor: 'beside-header', index: 0 }],
      ['scroll', { anchor: 'surface', index: 0 }],
    ])
  })

  it('sends a later arrival whose anchor holds one to the shelf, after what is already there', () => {
    const stood = stageStandings([
      { name: 'cutter', role: 'tool' },
      { name: 'lighter', role: 'tool' },
      { name: 'ashtray', role: 'prop' },
      { name: 'humidor', role: 'prop' },
    ], ROOM)
    expect(stood.get('cutter')).toEqual({ anchor: 'tool', index: 0 })
    expect(stood.get('lighter')).toEqual({ anchor: 'shelf', index: 0 })
    expect(stood.get('ashtray')).toEqual({ anchor: 'prop', index: 0 })
    expect(stood.get('humidor')).toEqual({ anchor: 'shelf', index: 1 })
  })

  it('stands a row at an anchor with a step', () => {
    const stood = stageStandings(['a', 'b', 'c'].map(name => ({ name, role: 'seal' as const })), ROOM)
    expect([...stood.values()]).toEqual([0, 1, 2].map(index => ({ anchor: 'seal', index })))
  })

  it('puts what states no role on the shelf, and what arrives twice where it first stood', () => {
    const stood = stageStandings([
      { name: 'loose', role: undefined },
      { name: 'scroll', role: 'surface' },
      { name: 'scroll', role: 'surface' },
    ], ROOM)
    expect([...stood]).toEqual([
      ['loose', { anchor: 'shelf', index: 0 }],
      ['scroll', { anchor: 'surface', index: 0 }],
    ])
  })

  it('leaves out what has nowhere to go in a setting with no shelf', () => {
    const { shelf: _shelf, ...unshelved } = ROOM
    const stood = stageStandings([{ name: 'a', role: 'tool' }, { name: 'b', role: 'tool' }], unshelved)
    expect([...stood.keys()]).toEqual(['a'])
  })

  it('stands only the roles a room sets out at their anchors, and the rest on the shelf in the order they arrived', () => {
    const arrivals = [
      { name: 'header', role: 'header' as const },
      { name: 'humidor', role: 'prop' as const },
      { name: 'cigar', role: 'beside-header' as const },
      { name: 'flavour', role: 'seal' as const },
      { name: 'scroll', role: 'surface' as const },
      { name: 'loose', role: undefined },
      { name: 'strength', role: 'seal' as const },
      { name: 'pen', role: 'tool' as const },
    ]
    const stood = stageStandings(arrivals, ROOM, ['header', 'beside-header', 'surface', 'tool'])
    expect([...stood]).toEqual([
      ['header', { anchor: 'header', index: 0 }],
      ['humidor', { anchor: 'shelf', index: 0 }],
      ['cigar', { anchor: 'beside-header', index: 0 }],
      ['flavour', { anchor: 'shelf', index: 1 }],
      ['scroll', { anchor: 'surface', index: 0 }],
      ['loose', { anchor: 'shelf', index: 2 }],
      ['strength', { anchor: 'shelf', index: 3 }],
      ['pen', { anchor: 'tool', index: 0 }],
    ])
    // A role set out still holds only what its anchor has room for.
    const tools = stageStandings([{ name: 'pen', role: 'tool' }, { name: 'cutter', role: 'tool' }], ROOM, ['tool'])
    expect([...tools.values()]).toEqual([{ anchor: 'tool', index: 0 }, { anchor: 'shelf', index: 0 }])
    // Every role set out, or none said: the rule alone.
    expect(stageStandings(arrivals, ROOM, [...DECOR_ROLES])).toEqual(stageStandings(arrivals, ROOM))
    // Nothing set out: everything waits on the shelf.
    expect([...stageStandings(arrivals, ROOM, []).values()].every(stand => stand.anchor === 'shelf')).toBe(true)
  })
})

describe('where, and how large, at an anchor', () => {
  const row: DecorAnchor = { at: { x: 0.1, y: 0.2, z: 0 }, room: { x: 0.05, y: 0.02 }, step: { x: 0.01, y: -0.03, z: 0.002 } }

  it('stands the first at the anchor and each after it a step further on', () => {
    expect(anchorPoint(row)).toEqual({ x: 0.1, y: 0.2, z: 0 })
    expect(anchorPoint(row, 2)).toEqual({ x: 0.1 + 0.02, y: 0.2 - 0.06, z: 0.004 })
  })

  it('draws a thing as large as the anchor\'s room allows, no wider and no taller', () => {
    // Wide and flat: the width decides.
    expect(anchorWidth(row, { x: 10, y: 1 })).toBe(0.05)
    // Tall: the height decides, the width follows the shape.
    expect(anchorWidth(row, { x: 1, y: 2 })).toBeCloseTo(0.01, 12)
  })
})

describe('the camera', () => {
  it('reads the page from the distance and through the lens the stage has always used', () => {
    expect(WORLD_PER_METRE).toBe(128)
    expect(STAGE_FOV).toBe(32)
    expect(PAGE_DISTANCE_METRES * WORLD_PER_METRE).toBe(100)
    for (const height of [600, 768, 900, 1080]) {
      const lens = pageLens(height)
      // Exactly the expression the stage drew with before it spoke metres.
      expect(lens.unit).toBe((2 * 100 * Math.tan((32 * Math.PI) / 360)) / height)
      expect(lens).toMatchObject({ distance: 100, x: 0, y: 0 })
    }
  })

  it('puts a point of the plane where the page reads it, and back', () => {
    const surface = { width: 1440, height: 900 }
    const lens = pageLens(surface.height)
    const at = onSurface(lens, surface, { x: 0, y: 0, z: 0 })
    expect(at).toMatchObject({ x: 720, y: 450 })
    const right = onSurface(lens, surface, { x: 10, y: 5, z: 0 })
    expect(right.x).toBeCloseTo(720 + 10 / lens.unit, 9)
    expect(right.y).toBeCloseTo(450 - 5 / lens.unit, 9)
    // Nearer is larger.
    expect(onSurface(lens, surface, { x: 10, y: 0, z: 6 }).scale).toBeGreaterThan(right.scale)
  })

  it('fits the room to what stands in it, with a margin kept clear on every side', () => {
    const surface = { width: 1200, height: 800 }
    const boxes = [
      { x: -40, y: 10, width: 20, height: 20 },
      { x: 30, y: -15, width: 10, height: 30 },
    ]
    const lens = roomLens(boxes, surface, 0.1)
    for (const box of boxes) {
      for (const [dx, dy] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) {
        const corner = onSurface(lens, surface, { x: box.x + (dx * box.width) / 2, y: box.y + (dy * box.height) / 2, z: 0 })
        expect(corner.x).toBeGreaterThanOrEqual(surface.width * 0.1 - 1e-6)
        expect(corner.x).toBeLessThanOrEqual(surface.width * 0.9 + 1e-6)
        expect(corner.y).toBeGreaterThanOrEqual(surface.height * 0.1 - 1e-6)
        expect(corner.y).toBeLessThanOrEqual(surface.height * 0.9 + 1e-6)
      }
    }
    // It looks at the middle of what stands there.
    expect(lens.x).toBeCloseTo(-7.5, 9)
    expect(lens.y).toBeCloseTo(-5, 9)
  })

  it('sees a band as large as the page, from further back, so less of what is near its ends leans', () => {
    const surface = { width: 390, height: 135 }, page = pageLens(surface.height), band = bandLens(surface.height)
    expect(band).toEqual({ ...page, distance: page.distance * BAND_BACK })
    expect(2 * band.distance * Math.tan((BAND_FOV * Math.PI) / 360)).toBeCloseTo(page.unit * surface.height, 9)
    const lean = (lens: typeof page): number => onSurface(lens, surface, { x: 60, y: 0, z: 10 }).x - onSurface(lens, surface, { x: 60, y: 0, z: 0 }).x
    expect(lean(band)).toBeLessThan(lean(page) / 3)
  })

  it('reads the page when nothing stands in the room', () => {
    expect(roomLens([], { width: 1000, height: 700 })).toEqual(pageLens(700))
  })
})

describe('an anchor that names its places (contract version 4, W2-CT)', () => {
  const at = (x: number, y: number, z = 0) => ({ x, y, z })
  const fan: DecorAnchor = { at: at(0.4, 0.2), room: { x: 0.04, y: 0.04 }, places: [at(0.4, 0.2), at(0.46, 0.16), at(0.41, 0.1)] }
  const fanned: Partial<DecorAnchors> = { seal: fan, shelf: { at: at(0.5, 0.3), room: { x: 0.05, y: 0.05 }, step: at(0, -0.06) } }

  it('stands the nth at the nth place it names, and holds as many as it names', () => {
    const standing = stageStandings(['a', 'b', 'c', 'd'].map(name => ({ name, role: 'seal' as const })), fanned)
    expect([...standing.values()]).toEqual([
      { anchor: 'seal', index: 0 }, { anchor: 'seal', index: 1 }, { anchor: 'seal', index: 2 }, { anchor: 'shelf', index: 0 },
    ])
    expect([0, 1, 2].map(index => anchorPoint(fan, index))).toEqual([at(0.4, 0.2), at(0.46, 0.16), at(0.41, 0.1)])
  })

  it('steps on from the last place it names, where it also has a step', () => {
    const both: DecorAnchor = { ...fan, step: at(0, -0.05) }
    expect(anchorPoint(both, 2)).toEqual(at(0.41, 0.1))
    expect(anchorPoint(both, 4)).toEqual({ x: 0.41, y: 0.1 - 0.1, z: 0 })
    // With no step, past its places it stands at the last.
    expect(anchorPoint(fan, 5)).toEqual(at(0.41, 0.1))
  })
})

// ── seats ─────────────────────────────────────────────────────────────

describe('which seat each arrival sits in (version 5)', () => {
  const offer = (host: string, name: string, takes: Partial<Pick<DecorSeat, 'words' | 'roles' | 'asks'>> = {}): StageSeatOffer => ({ host, seat: { name, ...takes } })

  it('gives each seat, in the order offered, the first arrival it takes', () => {
    const arrivals: StageArrival[] = [
      { name: 'flavour', role: 'seal' }, { name: 'pen', role: 'tool' }, { name: 'burn', role: 'seal' }, { name: 'cigar', role: 'beside-header' },
    ]
    const seated = stageSeatings(arrivals, [
      offer('box', 'one', { roles: ['seal'] }), offer('box', 'two', { roles: ['seal'] }), offer('box', 'three', { roles: ['seal'] }),
      offer('ashtray', 'rest', { words: ['cigar'] }), offer('tray', 'groove'),
    ])
    expect([...seated]).toEqual([
      ['flavour', { host: 'box', seat: 'one' }],
      ['burn', { host: 'box', seat: 'two' }],
      ['cigar', { host: 'ashtray', seat: 'rest' }],
      // A seat that says nothing of what it takes takes anything.
      ['pen', { host: 'tray', seat: 'groove' }],
    ])
  })

  it('seats a name once, fills a seat once, and gives a seat that asks for its own guest to nobody', () => {
    const arrivals: StageArrival[] = [{ name: 'pen', role: 'tool' }, { name: 'pen', role: 'tool' }, { name: 'cutter', role: 'tool' }]
    const seated = stageSeatings(arrivals, [
      offer('humidor', 'first', { asks: { word: 'cigar' } }),
      offer('tray', 'groove', { roles: ['tool'] }), offer('tray', 'groove', { roles: ['tool'] }),
    ])
    expect([...seated]).toEqual([['pen', { host: 'tray', seat: 'groove' }]])
  })

  it('never seats a thing in itself, at any remove', () => {
    const arrivals: StageArrival[] = [{ name: 'a', role: 'prop' }, { name: 'b', role: 'prop' }, { name: 'c', role: 'prop' }]
    const seated = stageSeatings(arrivals, [offer('a', 'in'), offer('b', 'in'), offer('c', 'in')])
    // a's seat takes b, never a itself. b's seat may not take a, since b
    // sits in a; it takes c. c's seat is left with a alone, and c sits in b
    // which sits in a: it stays empty.
    expect([...seated]).toEqual([['b', { host: 'a', seat: 'in' }], ['c', { host: 'b', seat: 'in' }]])
  })

  it('seats what would wait on the shelf, and the rest stand without it', () => {
    const arrivals: StageArrival[] = [
      { name: 'sheet', role: 'surface' }, { name: 'pen', role: 'tool' }, { name: 'cutter', role: 'tool' }, { name: 'lighter', role: 'tool' },
      { name: 'tray', role: 'prop' },
    ]
    const first = stageStandings(arrivals, ROOM)
    const waiting = arrivals.filter(arrival => first.get(arrival.name)?.anchor === DECOR_SHELF)
    expect(waiting.map(arrival => arrival.name)).toEqual(['cutter', 'lighter'])
    const seated = stageSeatings(waiting, [offer('tray', 'left', { roles: ['tool'] }), offer('tray', 'right', { roles: ['tool'] })])
    expect([...seated.keys()]).toEqual(['cutter', 'lighter'])
    const standing = stageStandings(arrivals.filter(arrival => !seated.has(arrival.name)), ROOM)
    expect([...standing.keys()]).toEqual(['sheet', 'pen', 'tray'])
    expect([...standing.values()].some(stand => stand.anchor === DECOR_SHELF)).toBe(false)
  })
})

describe('where a guest comes to be (version 5)', () => {
  const near = (got: { x: number; y: number; z: number }, want: { x: number; y: number; z: number }): void => {
    expect(got.x).toBeCloseTo(want.x, 10)
    expect(got.y).toBeCloseTo(want.y, 10)
    expect(got.z).toBeCloseTo(want.z, 10)
  }
  /** A way turned by a quaternion. */
  const turned = (q: { x: number; y: number; z: number; w: number }, v: { x: number; y: number; z: number }) => {
    const u = { x: q.x, y: q.y, z: q.z }
    const cross = (a: typeof u, b: typeof u) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x })
    const t = cross(u, v), tt = cross(u, t)
    return { x: v.x + 2 * (q.w * t.x + tt.x), y: v.y + 2 * (q.w * t.y + tt.y), z: v.z + 2 * (q.w * t.z + tt.z) }
  }

  it('draws a guest as large as the seat\'s room allows, by the rule of an anchor, its middle at the seat', () => {
    const seat = { at: { x: 2, y: 3, z: 1 }, room: { x: 4, y: 2 } }
    // Long and thin: the room's width holds it.
    const long = seatFrame(seat, { x: 8, y: 1, z: 1 })
    expect(long.size).toBe(0.5)
    expect(long.size).toBe(anchorWidth(seat, { x: 8, y: 1 }) / 8)
    // Tall: the room's height holds it.
    expect(seatFrame(seat, { x: 2, y: 4, z: 1 }).size).toBe(0.5)
    near(long.at, seat.at)
    near(long.x, { x: 1, y: 0, z: 0 })
    near(long.y, { x: 0, y: 1, z: 0 })
    near(long.z, { x: 0, y: 0, z: 1 })
  })

  it('draws a guest at its own size where the seat says so, whatever its shape, taken by the point it names (W3-12F)', () => {
    const seat = { name: 'held', at: { x: 2, y: 3, z: 1 }, room: { x: 4, y: 2 }, trueSize: true, by: { z: -1 } }
    for (const extent of [{ x: 8, y: 1, z: 1 }, { x: 2, y: 4, z: 3 }, { x: 0.5, y: 0.5, z: 0.5 }]) {
      const frame = seatFrame(seat, extent)
      expect(frame.size).toBe(1)
      // Its underside at the seat: its middle half its depth above it.
      near(frame.at, { x: 2, y: 3, z: 1 + extent.z / 2 })
    }
    expect(isDecorSeat(seat)).toBe(true)
    expect(isDecorSeat({ ...seat, trueSize: 'yes' })).toBe(false)
  })

  it('lays a guest along the seat\'s right with its up squared to it, right-handed', () => {
    const lying = seatFrame({ at: { x: 0, y: 0, z: 0 }, room: { x: 4, y: 2 }, right: { x: 3, y: 3, z: 0 }, up: { x: 1, y: 0, z: 9 } }, { x: 4, y: 2, z: 2 })
    const r = Math.SQRT1_2
    near(lying.x, { x: r, y: r, z: 0 })
    // What of its up lay along its right is gone; the three are square.
    expect(lying.x.x * lying.y.x + lying.x.y * lying.y.y + lying.x.z * lying.y.z).toBeCloseTo(0, 12)
    expect(Math.hypot(lying.y.x, lying.y.y, lying.y.z)).toBeCloseTo(1, 12)
    expect(lying.y.z).toBeGreaterThan(0.99)
    near(lying.z, { x: lying.x.y * lying.y.z - lying.x.z * lying.y.y, y: lying.x.z * lying.y.x - lying.x.x * lying.y.z, z: lying.x.x * lying.y.y - lying.x.y * lying.y.x })
    // An up along the right is no seat; should one come this far it still
    // stands square, and is never drawn as nothing.
    const askew = seatFrame({ at: { x: 0, y: 0, z: 0 }, room: { x: 1, y: 1 }, right: { x: 0, y: 5, z: 0 }, up: { x: 0, y: 1, z: 0 } }, { x: 1, y: 1, z: 1 })
    expect(Math.hypot(askew.y.x, askew.y.y, askew.y.z)).toBeCloseTo(1, 12)
    expect(askew.x.x * askew.y.x + askew.x.y * askew.y.y + askew.x.z * askew.y.z).toBeCloseTo(0, 12)
    expect(askew.size).toBe(1)
  })

  it('seats a guest by the point of it the seat names, whatever size it is drawn', () => {
    const seat = { at: { x: 0, y: 0, z: 5 }, room: { x: 4, y: 2 }, up: { x: 0, y: 0, z: 1 }, by: { y: -1, x: 1 } }
    const small = seatFrame(seat, { x: 8, y: 2, z: 2 }), large = seatFrame(seat, { x: 4, y: 2, z: 2 })
    // Its underside on the seat, its right end at the seat's place.
    for (const [frame, extent] of [[small, { x: 8, y: 2, z: 2 }], [large, { x: 4, y: 2, z: 2 }]] as const) {
      near(fromFrame(frame, { x: extent.x / 2, y: -extent.y / 2, z: 0 }), seat.at)
    }
    expect(small.at.z).toBeCloseTo(5 + 0.5, 12)
    expect(large.at.z).toBeCloseTo(5 + 1, 12)
  })

  it('says how a frame is turned as a quaternion that turns the axes onto it', () => {
    const frames = [
      seatFrame({ at: { x: 0, y: 0, z: 0 }, room: { x: 1, y: 1 } }, { x: 1, y: 1, z: 1 }),
      seatFrame({ at: { x: 0, y: 0, z: 0 }, room: { x: 1, y: 1 }, right: { x: 0, y: 1, z: 0 }, up: { x: 0, y: 0, z: 1 } }, { x: 1, y: 1, z: 1 }),
      seatFrame({ at: { x: 0, y: 0, z: 0 }, room: { x: 1, y: 1 }, right: { x: -1, y: 0, z: 0 }, up: { x: 0, y: 1, z: 0 } }, { x: 1, y: 1, z: 1 }),
      seatFrame({ at: { x: 0, y: 0, z: 0 }, room: { x: 1, y: 1 }, right: { x: 1, y: 0, z: 0 }, up: { x: 0, y: -1, z: 0 } }, { x: 1, y: 1, z: 1 }),
      seatFrame({ at: { x: 0, y: 0, z: 0 }, room: { x: 1, y: 1 }, right: { x: -1, y: 0.2, z: 0.1 }, up: { x: 0.1, y: -1, z: 0.3 } }, { x: 1, y: 1, z: 1 }),
      seatFrame({ at: { x: 0, y: 0, z: 0 }, room: { x: 1, y: 1 }, right: { x: 0.3, y: -0.2, z: 0.9 }, up: { x: 0.5, y: 0.7, z: 0.1 } }, { x: 1, y: 1, z: 1 }),
      standingFrame({ x: 0, y: 0, z: 0 }, 1, -0.62, 0.4),
    ]
    expect(frameTurn(frames[0]!)).toEqual({ x: 0, y: 0, z: 0, w: 1 })
    for (const frame of frames) {
      const q = frameTurn(frame)
      expect(Math.hypot(q.x, q.y, q.z, q.w)).toBeCloseTo(1, 12)
      near(turned(q, { x: 1, y: 0, z: 0 }), frame.x)
      near(turned(q, { x: 0, y: 1, z: 0 }), frame.y)
      near(turned(q, { x: 0, y: 0, z: 1 }), frame.z)
    }
  })

  it('says the frame of what the stage stands itself as the stage tips and turns it', () => {
    const plain = standingFrame({ x: 5, y: 6, z: 7 }, 3)
    near(fromFrame(plain, { x: 1, y: 2, z: 3 }), { x: 8, y: 12, z: 16 })
    // Tipped toward the viewer: what is up on it leans out of the page.
    const tipped = standingFrame({ x: 0, y: 0, z: 0 }, 1, Math.PI / 2)
    near(fromFrame(tipped, { x: 0, y: 1, z: 0 }), { x: 0, y: 0, z: 1 })
    near(fromFrame(tipped, { x: 0, y: 0, z: 1 }), { x: 0, y: -1, z: 0 })
    // Turned about its upright by a quarter, as the stage turns it (by -yaw).
    const round = standingFrame({ x: 0, y: 0, z: 0 }, 1, 0, Math.PI / 2)
    near(fromFrame(round, { x: 1, y: 0, z: 0 }), { x: 0, y: 0, z: 1 })
    near(fromFrame(round, { x: 0, y: 0, z: 1 }), { x: -1, y: 0, z: 0 })
    // The turn first, then the tilt: both, on one point.
    const both = standingFrame({ x: 0, y: 0, z: 0 }, 2, Math.PI / 2, Math.PI / 2)
    near(fromFrame(both, { x: 1, y: 0, z: 0 }), { x: 0, y: -2, z: 0 })
  })

  it('carries a guest\'s frame out to the world through its host, and a hand\'s reach back in', () => {
    const host = standingFrame({ x: 10, y: 20, z: 0 }, 2, -0.62, 0.3)
    const seat = { at: { x: 1, y: 2, z: 3 }, room: { x: 4, y: 2 }, right: { x: 0, y: 1, z: 0 }, up: { x: 0, y: 0, z: 1 } }
    const within = seatFrame(seat, { x: 8, y: 1, z: 1 })
    const world = frameIn(host, within)
    expect(world.size).toBe(2 * 0.5)
    near(world.at, fromFrame(host, within.at))
    // A point of the guest goes the same way by either road.
    const point = { x: 0.5, y: -0.25, z: 0.75 }
    near(fromFrame(world, point), fromFrame(host, fromFrame(within, point)))
    // What a hand moves in the world, the guest moves in its host's units.
    const reach = { x: 6, y: -4, z: 2 }
    const inside = intoFrame(host, reach)
    near(fromFrame(host, { x: within.at.x + inside.x, y: within.at.y + inside.y, z: within.at.z + inside.z }),
      { x: world.at.x + reach.x, y: world.at.y + reach.y, z: world.at.z + reach.z })
  })

  it('says the room a turned thing covers on the plane the camera looks at', () => {
    const flat = frameBox(standingFrame({ x: 1, y: 2, z: 3 }, 2), { x: 4, y: 1, z: 1 })
    expect(flat).toEqual({ x: 1, y: 2, z: 3, width: 8, height: 2 })
    // A quarter round in the plane: as tall as it was wide.
    const upright = frameBox(frameIn(standingFrame({ x: 0, y: 0, z: 0 }, 1), seatFrame({ at: { x: 0, y: 0, z: 0 }, room: { x: 4, y: 1 }, right: { x: 0, y: 1, z: 0 }, up: { x: -1, y: 0, z: 0 } }, { x: 4, y: 1, z: 1 })), { x: 4, y: 1, z: 1 })
    expect(upright.width).toBeCloseTo(1, 12)
    expect(upright.height).toBeCloseTo(4, 12)
  })

  it('says a frame of the world in its host\'s own units and axes: what carrying it out undoes', () => {
    const host = standingFrame({ x: 10, y: 20, z: -3 }, 2.5, -0.62, 0.3)
    const world = frameIn(standingFrame({ x: 4, y: -1, z: 2 }, 3, 0.4, -1.1), seatFrame({ at: { x: 1, y: 2, z: 3 }, room: { x: 4, y: 2 }, right: { x: 0, y: 1, z: 0 }, up: { x: 0, y: 0, z: 1 } }, { x: 8, y: 1, z: 1 }))
    const inside = frameWithin(host, world)
    const back = frameIn(host, inside)
    near(back.at, world.at)
    near(back.x, world.x)
    near(back.y, world.y)
    near(back.z, world.z)
    expect(back.size).toBeCloseTo(world.size, 12)
    // The world's own axes, said in a host that is only turned, are the
    // host's axes read the other way.
    const facing = frameWithin(host, { at: host.at, x: { x: 1, y: 0, z: 0 }, y: { x: 0, y: 1, z: 0 }, z: { x: 0, y: 0, z: 1 }, size: host.size })
    near(facing.at, { x: 0, y: 0, z: 0 })
    near(facing.x, { x: host.x.x, y: host.y.x, z: host.z.x })
    expect(facing.size).toBe(1)
  })

  it('goes part of the way from one frame to another, always a frame a node can be turned to', () => {
    const from = seatFrame({ at: { x: 1, y: 2, z: 3 }, room: { x: 4, y: 2 }, right: { x: 0, y: 1, z: 0 }, up: { x: 0, y: 0, z: 1 } }, { x: 8, y: 1, z: 1 })
    const to = standingFrame({ x: -5, y: 7, z: 9 }, 3, 0.2, 0.4)
    const same = (got: typeof from, want: typeof from): void => {
      near(got.at, want.at); near(got.x, want.x); near(got.y, want.y); near(got.z, want.z)
      expect(got.size).toBeCloseTo(want.size, 12)
    }
    same(frameToward(from, to, 0), from)
    same(frameToward(from, to, 1), to)
    // Past either end, or no amount at all, is held to the ends.
    same(frameToward(from, to, -2), from)
    same(frameToward(from, to, 7), to)
    same(frameToward(from, to, Number.NaN), from)
    const unit = (v: { x: number; y: number; z: number }): number => Math.hypot(v.x, v.y, v.z)
    const dot = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): number => a.x * b.x + a.y * b.y + a.z * b.z
    for (const amount of [0.1, 0.25, 0.5, 0.75, 0.9]) {
      const between = frameToward(from, to, amount)
      // Its place and size by that much.
      near(between.at, { x: from.at.x + (to.at.x - from.at.x) * amount, y: from.at.y + (to.at.y - from.at.y) * amount, z: from.at.z + (to.at.z - from.at.z) * amount })
      expect(between.size).toBeCloseTo(from.size + (to.size - from.size) * amount, 12)
      // Its axes one long, square to one another, and right-handed.
      for (const axis of [between.x, between.y, between.z]) expect(unit(axis)).toBeCloseTo(1, 12)
      expect(dot(between.x, between.y)).toBeCloseTo(0, 12)
      expect(dot(between.y, between.z)).toBeCloseTo(0, 12)
      const q = frameTurn(between)
      near(turned(q, { x: 0, y: 0, z: 1 }), between.z)
    }
    // Turned half round about its up, it passes between at the half and
    // never through no way at all.
    const round = { ...from, x: { x: -from.x.x, y: -from.x.y, z: -from.x.z }, z: { x: -from.z.x, y: -from.z.y, z: -from.z.z } }
    for (const amount of [0.49, 0.5, 0.51]) {
      const between = frameToward(from, round, amount)
      for (const axis of [between.x, between.y, between.z]) expect(unit(axis)).toBeCloseTo(1, 12)
      expect(dot(between.x, between.y)).toBeCloseTo(0, 12)
    }
  })
})
