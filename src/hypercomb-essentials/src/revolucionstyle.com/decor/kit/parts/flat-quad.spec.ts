// revolucionstyle.com/decor/kit/parts/flat-quad.spec.ts
//
// The one flat piece: that it is each of the rectangles it was cut from.
//
// Ten artifacts set up their own (documentation/journal-traits-and-units.md,
// 2.2). Each is written out below as its file held it at commit ef701554f.
// Seven are this piece number for number. Three name their corners in
// another order or split the rectangle along its other diagonal: the same
// corners, the same picture on them, the same side facing, which is all a
// renderer draws.

import { describe, expect, it } from 'vitest'
import type { LatheArrays } from '../lathe.js'
import { flatQuad } from './flat-quad.js'

// ── the copies ────────────────────────────────────────────────────────

/** seal/seal-tag.ts 319-327 `sealTagArrays`; sheaf/sheaf-decor.ts 222-230
 *  `cardArrays`; brand/brand-band.ts 322-330 `bandArrays`. */
const upright = (wide: number, tall: number): LatheArrays => {
  const x = wide / 2, y = tall / 2
  return {
    positions: new Float32Array([-x, y, 0, x, y, 0, -x, -y, 0, x, -y, 0]),
    normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
    uvs: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
    indices: new Uint32Array([0, 2, 1, 1, 2, 3]),
  }
}

/** flavour-wheel/flavour-wheel-decor.ts 270-277 and seal/seal-decor.ts
 *  329-337 `faceArrays`: a square, `half` each way. */
const square = (half: number): LatheArrays => ({
  positions: new Float32Array([-half, half, 0, half, half, 0, -half, -half, 0, half, -half, 0]),
  normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
  uvs: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
  indices: new Uint32Array([0, 2, 1, 1, 2, 3]),
})

/** header/header-decor.ts 364-375 `sheetArrays`: hung `forward` of a point. */
const hung = (width: number, height: number, forward: number): LatheArrays => {
  const x = width / 2, y = height / 2
  return {
    positions: new Float32Array([-x, y, forward, x, y, forward, -x, -y, forward, x, -y, forward]),
    normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
    uvs: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
    indices: new Uint32Array([0, 2, 1, 1, 2, 3]),
  }
}

/** scroll/scroll-decor.ts 488-496 `padArrays`: its top edge at y = 0. */
const pad = (wide: number, long: number): LatheArrays => {
  const w = wide / 2
  return {
    positions: new Float32Array([-w, 0, 0, w, 0, 0, -w, -long, 0, w, -long, 0]),
    normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
    uvs: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
    indices: new Uint32Array([0, 2, 1, 1, 2, 3]),
  }
}

/** stamp/stamp-decor.ts 201-209 `quadArrays`: the same corners, its two
 *  triangles named from another corner. */
const stamp = (wide: number, tall: number): LatheArrays => {
  const a = wide / 2, b = tall / 2
  return {
    positions: new Float32Array([-a, b, 0, a, b, 0, -a, -b, 0, a, -b, 0]),
    normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
    uvs: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
    indices: new Uint32Array([2, 3, 1, 2, 1, 0]),
  }
}

/** humidor/humidor-shapes.ts 106-115 `cardArrays`: bottom corners first,
 *  and either way round. */
const humidor = (wide: number, tall: number, facing: 1 | -1 = 1): LatheArrays => {
  const a = wide / 2, b = tall / 2
  return {
    positions: new Float32Array([-a, -b, 0, a, -b, 0, -a, b, 0, a, b, 0]),
    normals: new Float32Array([0, 0, facing, 0, 0, facing, 0, 0, facing, 0, 0, facing]),
    uvs: new Float32Array([0, 1, 1, 1, 0, 0, 1, 0]),
    indices: new Uint32Array(facing === 1 ? [0, 1, 2, 2, 1, 3] : [0, 2, 1, 1, 2, 3]),
  }
}

/** lighter/lighter-shape.ts 363-371 `cardArrays`: its corners round the edge. */
const lighter = (width: number, height: number): LatheArrays => {
  const w = width / 2, h = height / 2
  return {
    positions: Float32Array.from([-w, -h, 0, w, -h, 0, w, h, 0, -w, h, 0]),
    normals: Float32Array.from([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
    uvs: Float32Array.from([0, 1, 1, 1, 1, 0, 0, 0]),
    indices: Uint32Array.from([0, 1, 2, 0, 2, 3]),
  }
}

// ── what a renderer draws of one ──────────────────────────────────────

interface Drawn {
  /** Every corner with what it carries: where, which way it faces, where on the picture. */
  readonly corners: readonly string[]
  /** The area its triangles cover, each counted with the side it shows:
   *  positive when it is wound counter-clockwise seen from where its normal points. */
  readonly shown: number
  readonly triangles: number
}

function drawn(shape: LatheArrays): Drawn {
  const corner = (i: number): string =>
    [shape.positions[i * 3], shape.positions[i * 3 + 1], shape.positions[i * 3 + 2], shape.normals[i * 3], shape.normals[i * 3 + 1], shape.normals[i * 3 + 2], shape.uvs[i * 2], shape.uvs[i * 2 + 1]]
      .map(n => (n! + 0).toFixed(5)).join(' ')
  const corners = Array.from({ length: shape.positions.length / 3 }, (_, i) => corner(i)).sort()
  let shown = 0
  for (let t = 0; t < shape.indices.length; t += 3) {
    const [a, b, c] = [shape.indices[t]!, shape.indices[t + 1]!, shape.indices[t + 2]!]
    const at = (i: number): [number, number] => [shape.positions[i * 3]!, shape.positions[i * 3 + 1]!]
    const [ax, ay] = at(a), [bx, by] = at(b), [cx, cy] = at(c)
    const signed = ((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) / 2
    shown += signed * shape.normals[a * 3 + 2]!
  }
  return { corners, shown: +shown.toFixed(5), triangles: shape.indices.length / 3 }
}

const SIZES: readonly (readonly [number, number])[] = [[1, 1], [8.5, 5.4], [0.62, 2.4], [14, 3.25]]

// ── the piece ─────────────────────────────────────────────────────────

describe('the flat piece', () => {
  it('is four corners and two triangles, facing the viewer, its picture upright', () => {
    const q = flatQuad(4, 2)
    expect(Array.from(q.positions)).toEqual([-2, 1, 0, 2, 1, 0, -2, -1, 0, 2, -1, 0])
    expect(Array.from(q.normals)).toEqual([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1])
    // The picture's top row along the top edge, its left column along the left edge.
    expect(Array.from(q.uvs)).toEqual([0, 0, 1, 0, 0, 1, 1, 1])
    expect(q.indices).toBeInstanceOf(Uint32Array)
    expect(drawn(q)).toMatchObject({ shown: 8, triangles: 2 })
  })

  it.each(SIZES)('is the seal\'s tag, the sheaf\'s slip and the laid band, number for number (%f by %f)', (wide, tall) => {
    expect(flatQuad(wide, tall)).toEqual(upright(wide, tall))
  })

  it('is the wheel\'s face and the seal\'s pressed face, number for number', () => {
    for (const half of [0.5, 1.3, 4]) expect(flatQuad(half * 2, half * 2)).toEqual(square(half))
  })

  it('hung forward of a point, is the header\'s sheet, number for number', () => {
    for (const [wide, tall] of SIZES) expect(flatQuad(wide, tall, { at: [0, 0, 0.04] })).toEqual(hung(wide, tall, 0.04))
  })

  it('hung down from its top edge, is the scroll\'s pad, number for number', () => {
    for (const [wide, long] of SIZES) expect(flatQuad(wide, long, { at: [0, -long / 2, 0] })).toEqual(pad(wide, long))
  })

  it.each(SIZES)('draws what the stamp\'s card, the humidor\'s card and the lighter\'s wall draw (%f by %f)', (wide, tall) => {
    const piece = drawn(flatQuad(wide, tall))
    expect(piece.shown).toBeCloseTo(wide * tall, 4)
    expect(drawn(stamp(wide, tall))).toEqual(piece)
    expect(drawn(humidor(wide, tall))).toEqual(piece)
    expect(drawn(lighter(wide, tall))).toEqual(piece)
  })

  it('turned away, draws what the humidor\'s card turned away draws: its back shown, its picture seen from behind', () => {
    for (const [wide, tall] of SIZES) {
      const away = flatQuad(wide, tall, { facing: -1 })
      expect(drawn(away)).toEqual(drawn(humidor(wide, tall, -1)))
      expect(drawn(away).shown).toBeCloseTo(wide * tall, 4)
      expect(Array.from(away.uvs)).toEqual(Array.from(flatQuad(wide, tall).uvs))
      expect(Array.from(away.positions)).toEqual(Array.from(flatQuad(wide, tall).positions))
    }
  })

  it('makes new arrays each time: a caller may keep or change its own', () => {
    const one = flatQuad(2, 2), other = flatQuad(2, 2)
    expect(one.positions).not.toBe(other.positions)
    one.positions[0] = 99
    expect(other.positions[0]).toBe(-1)
  })
})
