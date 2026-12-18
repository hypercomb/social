// revolucionstyle.com/decor/artifacts/humidor/humidor-shapes.ts
//
// THE BOARDS THE CHEST IS MADE OF, AS SHAPES WHOSE GRAIN RUNS THE RIGHT WAY.
//
// A board's picture is its wood's: rings running one way (look/materials.ts,
// the wood painter draws them along u). A plain block hands every face the
// whole picture once, stretched to that face, so a long wall and its short
// end wear rings of different widths and the lid's top wears them bent into
// waves. Here a face is given its picture BY THE INCH: u runs along the
// board's long side (its grain) and v across it, each in a tile of so many
// inches, so every face of every board wears the same wood at the same
// scale, its rings straight along the board, as a joiner cuts it.
//
// A board's top edges can be CHAMFERED: cut back at forty-five degrees, so
// the lid's top catches a line of light along its edge instead of ending in
// a hard corner.
//
// Pure numbers, no renderer: the arrays a lent library's shape takes.

/** The arrays a shape is made of (the same as kit/lathe.ts hands over). */
export interface ShapeArrays {
  readonly positions: Float32Array
  readonly normals: Float32Array
  readonly uvs: Float32Array
  readonly indices: Uint32Array
}

/** How large one picture of the wood is laid, in inches: along the grain,
 *  and across it. */
export interface GrainTile {
  readonly along: number
  readonly across: number
}

/** One flat face: its corners (in order round it) and which way it faces. */
interface Face {
  readonly corners: readonly (readonly [number, number, number])[]
  readonly normal: readonly [number, number, number]
}

/**
 * A board: `long` along x, `across` along y, `tall` along z, centred on its
 * middle, its grain along `grain`, its picture laid in tiles of `tile`
 * inches, its top edges chamfered by `chamfer` inches (0, square). Each face
 * has its own corners, so its edges stay sharp in the light.
 */
export function boardArrays(long: number, across: number, tall: number, grain: 'x' | 'y', tile: GrainTile, chamfer = 0): ShapeArrays {
  const a = long / 2, b = across / 2, h = tall / 2
  const c = Math.max(0, Math.min(chamfer, a * 0.9, b * 0.9, tall * 0.9))
  const top = h, shoulder = h - c
  const faces: Face[] = [
    // The underside and the four sides, up to where the chamfer starts.
    { corners: [[-a, -b, -h], [-a, b, -h], [a, b, -h], [a, -b, -h]], normal: [0, 0, -1] },
    { corners: [[-a, -b, -h], [a, -b, -h], [a, -b, shoulder], [-a, -b, shoulder]], normal: [0, -1, 0] },
    { corners: [[a, b, -h], [-a, b, -h], [-a, b, shoulder], [a, b, shoulder]], normal: [0, 1, 0] },
    { corners: [[-a, b, -h], [-a, -b, -h], [-a, -b, shoulder], [-a, b, shoulder]], normal: [-1, 0, 0] },
    { corners: [[a, -b, -h], [a, b, -h], [a, b, shoulder], [a, -b, shoulder]], normal: [1, 0, 0] },
    // The top, inset by the chamfer.
    { corners: [[-a + c, -b + c, top], [a - c, -b + c, top], [a - c, b - c, top], [-a + c, b - c, top]], normal: [0, 0, 1] },
  ]
  if (c > 0) {
    const s = Math.SQRT1_2
    faces.push(
      { corners: [[-a, -b, shoulder], [a, -b, shoulder], [a - c, -b + c, top], [-a + c, -b + c, top]], normal: [0, -s, s] },
      { corners: [[a, b, shoulder], [-a, b, shoulder], [-a + c, b - c, top], [a - c, b - c, top]], normal: [0, s, s] },
      { corners: [[-a, b, shoulder], [-a, -b, shoulder], [-a + c, -b + c, top], [-a + c, b - c, top]], normal: [-s, 0, s] },
      { corners: [[a, -b, shoulder], [a, b, shoulder], [a - c, b - c, top], [a - c, -b + c, top]], normal: [s, 0, s] },
    )
  }
  const g = grain === 'x' ? 0 : 1
  const count = faces.length * 4
  const positions = new Float32Array(count * 3)
  const normals = new Float32Array(count * 3)
  const uvs = new Float32Array(count * 2)
  const indices = new Uint32Array(faces.length * 6)
  faces.forEach((face, f) => {
    // The face's own two directions: the one it faces is left out (a
    // chamfer, half up and half out, is laid as the side it leans from);
    // the grain runs along u where the face holds it, and v is the other.
    const drop = Math.abs(face.normal[0]) > 0.5 ? 0 : Math.abs(face.normal[1]) > 0.5 ? 1 : 2
    const inPlane = [0, 1, 2].filter(axis => axis !== drop)
    const u = inPlane.includes(g) ? g : inPlane[0]!
    const v = inPlane.find(axis => axis !== u)!
    face.corners.forEach((corner, k) => {
      const at = f * 4 + k
      positions.set(corner, at * 3)
      normals.set(face.normal, at * 3)
      uvs[at * 2] = corner[u]! / tile.along
      uvs[at * 2 + 1] = corner[v]! / tile.across
    })
    // Two triangles, wound so they face the way the face does.
    const [p0, p1, p2] = face.corners as unknown as [readonly number[], readonly number[], readonly number[]]
    const e1 = [p1[0]! - p0[0]!, p1[1]! - p0[1]!, p1[2]! - p0[2]!]
    const e2 = [p2[0]! - p0[0]!, p2[1]! - p0[1]!, p2[2]! - p0[2]!]
    const cross = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!]
    const along = cross[0]! * face.normal[0] + cross[1]! * face.normal[1] + cross[2]! * face.normal[2]
    const base = f * 4
    const order = along >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]
    order.forEach((corner, k) => { indices[f * 6 + k] = base + corner })
  })
  return { positions, normals, uvs, indices }
}

/** A flat card lying in the x–y plane, facing `+z` (or `-z`), its picture
 *  once across it, its top row at `+y`. */
export function cardArrays(wide: number, tall: number, facing: 1 | -1 = 1): ShapeArrays {
  const a = wide / 2, b = tall / 2
  return {
    positions: new Float32Array([-a, -b, 0, a, -b, 0, -a, b, 0, a, b, 0]),
    normals: new Float32Array([0, 0, facing, 0, 0, facing, 0, 0, facing, 0, 0, facing]),
    // The picture's top row (v = 0 in a canvas) at +y.
    uvs: new Float32Array([0, 1, 1, 1, 0, 0, 1, 0]),
    indices: new Uint32Array(facing === 1 ? [0, 1, 2, 2, 1, 3] : [0, 2, 1, 1, 2, 3]),
  }
}

/** A disc lying in the x–y plane facing `+z`, its picture across it: a
 *  dial's face. */
export function discArrays(radius: number, segments: number): ShapeArrays {
  const n = Math.max(8, Math.floor(segments))
  const positions = new Float32Array((n + 1) * 3)
  const normals = new Float32Array((n + 1) * 3)
  const uvs = new Float32Array((n + 1) * 2)
  const indices = new Uint32Array(n * 3)
  normals[2] = 1
  uvs[0] = 0.5; uvs[1] = 0.5
  for (let i = 0; i < n; i++) {
    const angle = (i / n) * Math.PI * 2
    const x = Math.cos(angle), y = Math.sin(angle)
    positions.set([x * radius, y * radius, 0], (i + 1) * 3)
    normals.set([0, 0, 1], (i + 1) * 3)
    uvs[(i + 1) * 2] = 0.5 + x / 2
    uvs[(i + 1) * 2 + 1] = 0.5 - y / 2
    indices.set([0, i + 1, ((i + 1) % n) + 1], i * 3)
  }
  return { positions, normals, uvs, indices }
}
