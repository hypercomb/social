// revolucionstyle.com/decor/kit/parts/flat-quad.ts
//
// A FLAT PIECE WITH A PICTURE ON IT.
//
// A slip, a card, a band laid flat, a print, the face of a seal, a sheet of
// words: each is one rectangle that wears a painted picture. This is that
// rectangle, once. Pure numbers, as the lathe's are: an artifact hands the
// arrays to whatever 3D library the frame lends it.
//
// It lies in the x-y plane with its middle at the origin and faces the
// viewer (+z). Its picture is upright: the picture's top row (v = 0, as a
// canvas counts) is along its top edge (+y), its left column (u = 0) along
// its left edge (-x).

import type { LatheArrays } from '../lathe.js'

export interface FlatQuadOptions {
  /** Which way it faces: toward the viewer (1, the default) or away (-1).
   *  Seen from behind, its picture is seen from behind too. */
  readonly facing?: 1 | -1
  /** Where its middle is, when that is not the origin: a sheet hung a little
   *  forward of a point is `[0, 0, forward]`; a pad that hangs down from its
   *  top edge is `[0, -tall / 2, 0]`. */
  readonly at?: readonly [number, number, number]
}

/**
 * A flat rectangle `wide` by `tall`: four corners (top left, top right,
 * bottom left, bottom right), two triangles, wound counter-clockwise as seen
 * from the side it faces.
 */
export function flatQuad(wide: number, tall: number, options: FlatQuadOptions = {}): LatheArrays {
  const { facing = 1, at = [0, 0, 0] } = options
  const [x, y, z] = at
  const a = wide / 2, b = tall / 2
  return {
    positions: new Float32Array([x - a, y + b, z, x + a, y + b, z, x - a, y - b, z, x + a, y - b, z]),
    normals: new Float32Array([0, 0, facing, 0, 0, facing, 0, 0, facing, 0, 0, facing]),
    uvs: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
    indices: new Uint32Array(facing === 1 ? [0, 2, 1, 1, 2, 3] : [0, 1, 2, 1, 3, 2]),
  }
}
