// revolucionstyle.com/decor/artifacts/photo/photo-shape.ts
//
// THE PHOTO FRAME'S SHAPES, AS NUMBERS. A desk frame of a real frame's size
// and proportion, in centimetres: a moulding swept round the picture with
// mitred corners (a gilt fillet at its sight edge, a cove, a round bead, a
// plain outer fall), a paper mat with its window cut at a bevel so the white
// core shows, the picture under the mat, the glass over both, a backing
// board, and the strut that props it on the desk.
//
// FRAME COORDINATES. x to the right, y up the picture, z out of its face,
// the middle of its back at the origin. The desk is the room's own (CT1):
// x right, y up the page, z toward the viewer, so a frame lying face up on
// the desk faces the camera, and one propped on its strut leans its top up
// off the desk, its face turned a little toward the viewer.
//
// Pure numbers, no renderer: the arrays a lent library's shape takes.

/** The arrays a shape is made of (the same as kit/lathe.ts hands over). */
export interface ShapeArrays {
  readonly positions: Float32Array
  readonly normals: Float32Array
  readonly uvs: Float32Array
  readonly indices: Uint32Array
}

export interface Point3 { readonly x: number; readonly y: number; readonly z: number }

// ── what it varies by ─────────────────────────────────────────────────

/** What the moulding is made of: three of the look's woods, or gilt. */
export const PHOTO_MOULDINGS = Object.freeze(['walnut', 'honey', 'pale', 'gilt'] as const)
export type PhotoMoulding = (typeof PHOTO_MOULDINGS)[number]

/** Which way up it stands: as the picture asks (`auto`), or held one way. */
export const PHOTO_SHAPES = Object.freeze(['auto', 'portrait', 'landscape'] as const)
export type PhotoShape = (typeof PHOTO_SHAPES)[number]

/** Which way up it stands, once decided. */
export type PhotoTurn = 'portrait' | 'landscape'

/** The way up a frame stands: as its props hold it, else as the picture it
 *  shows is (wider than tall is on its side), else upright. */
export function photoTurn(shape: PhotoShape, aspect?: number | null): PhotoTurn {
  if (shape === 'portrait' || shape === 'landscape') return shape
  return typeof aspect === 'number' && Number.isFinite(aspect) && aspect > 1 ? 'landscape' : 'portrait'
}

// ── its measures, in centimetres ──────────────────────────────────────

/** What shows inside the moulding (its sight), upright: an 11 by 14 frame. */
export const SIGHT = Object.freeze({ wide: 11, tall: 14 })
/** How far the moulding reaches out from its sight edge, and how high it stands. */
export const MOULDING = Object.freeze({ width: 1.9, height: 1.3 })
/** The mat's border round its window: the same at the sides and the top,
 *  a little more at the foot, as a mat is cut so the picture does not seem
 *  to sink. It runs under the moulding by `under`. */
export const MAT = Object.freeze({ side: 1.7, top: 1.7, foot: 2.0, under: 0.45, bevel: 0.14, thick: 0.15 })
/** How far the picture runs on under the mat or the moulding, out of sight. */
export const PICTURE_UNDER = 0.25
/** The heights, from the back, of what lies inside the moulding. */
export const LEVEL = Object.freeze({ board: 0.3, picture: 0.32, matBottom: 0.33, matTop: 0.48, glass: 0.5 })
/** The backing board runs this far out under the moulding's rabbet. */
export const BOARD_UNDER = 0.45
/** The strut: hinged on the back this far above the middle, this wide and
 *  thick. Propped, it stands out of the back leaning a little toward the
 *  frame's head by `lean` radians, and is just long enough that way to
 *  reach the desk. Folded, it lies along the back toward the head. */
export const STRUT = Object.freeze({ hinge: 2.2, wide: 2.4, thick: 0.22, lean: 0.2 })

/** How far back a frame leans on its strut, in radians from lying flat: its
 *  top up off the desk and its face turned toward the viewer, who looks down
 *  on the desk from in front. */
export const PROP_TILT = 0.36
/** How far it leans looked at up close (one press in): laid back nearly
 *  flat, so its face meets the eye that looks down on the desk, its picture
 *  square to it. Its strut still reaches the desk. */
export const CLOSE_TILT = 0.1
/** How high a frame taken up is raised, at the most, in centimetres. */
export const LIFT_HEIGHT = 3.2
/** How high a frame under the pointer rises: a part of a full lift. */
export const HOVER_LIFT = 0.16
/** How far it leans, taken up: turned a little more toward the viewer. */
export const CARRY_TILT = 0.24
/** How high it hops when a new picture is put in it, in centimetres. */
export const HOP_HEIGHT = 0.7

/** The frame's measures one way up: half its sight, half its outside, and
 *  the mat's window (its middle is a little above the sight's). */
export interface FrameMeasure {
  readonly turn: PhotoTurn
  readonly sight: { readonly x: number; readonly y: number }
  readonly outer: { readonly x: number; readonly y: number }
  /** The mat's window: its left, right, bottom and top. */
  readonly window: { readonly left: number; readonly right: number; readonly bottom: number; readonly top: number }
  /** The deepest it stands, back to the moulding's crown. */
  readonly depth: number
}

export function frameMeasure(turn: PhotoTurn): FrameMeasure {
  const wide = turn === 'portrait' ? SIGHT.wide : SIGHT.tall
  const tall = turn === 'portrait' ? SIGHT.tall : SIGHT.wide
  const sx = wide / 2, sy = tall / 2
  return {
    turn,
    sight: { x: sx, y: sy },
    outer: { x: sx + MOULDING.width, y: sy + MOULDING.width },
    window: { left: -sx + MAT.side, right: sx - MAT.side, bottom: -sy + MAT.foot, top: sy - MAT.top },
    depth: MOULDING.height,
  }
}

/** The opening the picture shows through: the mat's window, or with no mat
 *  the whole sight. */
export function pictureOpening(measure: FrameMeasure, mat: boolean): { readonly left: number; readonly right: number; readonly bottom: number; readonly top: number } {
  return mat ? measure.window : { left: -measure.sight.x, right: measure.sight.x, bottom: -measure.sight.y, top: measure.sight.y }
}

// ── the moulding's profile ────────────────────────────────────────────

/** One point of a profile: how far out from the sight edge, how high off the
 *  back, and whether the surface turns smoothly through it (an arc) or
 *  breaks there (a corner, cut sharp). */
export interface ProfilePoint { readonly out: number; readonly up: number; readonly smooth: boolean }

const point = (out: number, up: number, smooth = false): ProfilePoint => ({ out, up, smooth })

/** Points round an arc, the ends left out: from `from` to `to` radians. */
function arc(cx: number, cy: number, r: number, from: number, to: number, steps: number): ProfilePoint[] {
  const out: ProfilePoint[] = []
  for (let i = 1; i < steps; i++) {
    const a = from + ((to - from) * i) / steps
    out.push(point(cx + r * Math.cos(a), cy + r * Math.sin(a), true))
  }
  return out
}

/**
 * The gilt fillet at the sight edge: the lip that holds the glass, and a
 * small round bead on it that catches the light all round the picture.
 */
export const FILLET_PROFILE: readonly ProfilePoint[] = Object.freeze([
  point(0, LEVEL.glass),
  point(0, 0.7),
  ...arc(0.12, 0.7, 0.12, Math.PI, 0, 6),
  point(0.24, 0.7),
  point(0.28, 0.64),
])

/**
 * The moulding itself, from the fillet out: a cove rising from the fillet,
 * a narrow flat, a step, a round bead at the crown, and the outer fall down
 * to the back; then along the back and up the rabbet the glass sits in.
 */
export const MOULDING_PROFILE: readonly ProfilePoint[] = Object.freeze([
  point(0.28, 0.64),
  ...arc(0.28, 1.0, 0.36, -Math.PI / 2, 0, 5),
  point(0.64, 1.0),
  point(0.76, 1.0),
  point(0.79, 1.06),
  ...arc(1.24, 0.86, 0.44, Math.PI * 0.96, -Math.PI * 0.15, 10),
  point(1.24 + 0.44 * Math.cos(-Math.PI * 0.15), 0.86 + 0.44 * Math.sin(-Math.PI * 0.15)),
  point(MOULDING.width, 0.5),
  point(MOULDING.width, 0),
  point(BOARD_UNDER, 0),
  point(BOARD_UNDER, LEVEL.glass - 0.02),
  point(0.28, LEVEL.glass - 0.02),
])

/** How long one picture of the wood is laid, in centimetres: along the
 *  grain, and across it (round the profile). */
export const GRAIN_TILE = Object.freeze({ along: 9, across: 3 })

const SIDES = [
  // Round the frame counter-clockwise seen from in front: the foot, the
  // right, the head, the left. Each runs from its first corner to its last,
  // and faces out the way given.
  { from: [-1, -1], to: [1, -1], out: [0, -1] },
  { from: [1, -1], to: [1, 1], out: [1, 0] },
  { from: [1, 1], to: [-1, 1], out: [0, 1] },
  { from: [-1, 1], to: [-1, -1], out: [-1, 0] },
] as const

/** The normal of the profile at each end of each of its segments, in the
 *  profile's own plane (out, up): the segment's own where the point breaks,
 *  the mean of the two segments' where it turns smoothly. */
function profileNormals(profile: readonly ProfilePoint[]): { readonly start: [number, number]; readonly end: [number, number] }[] {
  const segment = (i: number): [number, number] => {
    const a = profile[i]!, b = profile[i + 1]!
    const dx = b.out - a.out, dy = b.up - a.up
    const length = Math.hypot(dx, dy) || 1
    // Left of the way the profile runs: up off the top, out off the outer
    // fall, in off the lip, as the profile is walked from in to out.
    return [-dy / length, dx / length]
  }
  const count = profile.length - 1
  const own = Array.from({ length: count }, (_, i) => segment(i))
  const mean = (a: [number, number], b: [number, number]): [number, number] => {
    const x = a[0] + b[0], y = a[1] + b[1]
    const length = Math.hypot(x, y) || 1
    return [x / length, y / length]
  }
  return own.map((normal, i) => ({
    start: i > 0 && profile[i]!.smooth ? mean(own[i - 1]!, normal) : normal,
    end: i < count - 1 && profile[i + 1]!.smooth ? mean(normal, own[i + 1]!) : normal,
  }))
}

/**
 * A profile swept round a frame: each side a strip from corner to corner,
 * its ends cut at forty-five degrees so the four meet in a mitre. The
 * picture runs along each side (`u`, the grain) and round the profile
 * (`v`), in tiles of `GRAIN_TILE`. Each segment has its own corners, so a
 * break in the profile stays sharp in the light; an arc is lit round.
 */
export function sweepArrays(profile: readonly ProfilePoint[], half: { readonly x: number; readonly y: number }): ShapeArrays {
  const segments = profile.length - 1
  const normals2 = profileNormals(profile)
  const across: number[] = [0]
  for (let i = 0; i < segments; i++) {
    across.push(across[i]! + Math.hypot(profile[i + 1]!.out - profile[i]!.out, profile[i + 1]!.up - profile[i]!.up))
  }
  const quads = SIDES.length * segments
  const positions = new Float32Array(quads * 4 * 3)
  const normals = new Float32Array(quads * 4 * 3)
  const uvs = new Float32Array(quads * 4 * 2)
  const indices = new Uint32Array(quads * 6)
  let q = 0
  for (const side of SIDES) {
    for (let i = 0; i < segments; i++) {
      const ends = [profile[i]!, profile[i + 1]!]
      const ns = [normals2[i]!.start, normals2[i]!.end]
      // Corners in order: first corner at the inner end, last corner at the
      // inner end, last corner at the outer end, first corner at the outer.
      const corner = (which: 'from' | 'to', end: 0 | 1): { p: [number, number, number]; n: [number, number, number]; uv: [number, number] } => {
        const pt = ends[end]!
        const sign = side[which]
        const x = sign[0] * (half.x + pt.out), y = sign[1] * (half.y + pt.out)
        const n2 = ns[end]!
        const n: [number, number, number] = [side.out[0] * n2[0], side.out[1] * n2[0], n2[1]]
        // Along the side: from its middle, so the grain is centred on it.
        const along = side.out[0] === 0 ? x : y
        return { p: [x, y, pt.up], n, uv: [along / GRAIN_TILE.along, across[i + end]! / GRAIN_TILE.across] }
      }
      const four = [corner('from', 0), corner('to', 0), corner('to', 1), corner('from', 1)]
      four.forEach((v, k) => {
        positions.set(v.p, (q * 4 + k) * 3)
        normals.set(v.n, (q * 4 + k) * 3)
        uvs.set(v.uv, (q * 4 + k) * 2)
      })
      const base = q * 4
      const order = facing(four.map(v => v.p), four[0]!.n) ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]
      order.forEach((c, k) => { indices[q * 6 + k] = base + c })
      q++
    }
  }
  return { positions, normals, uvs, indices }
}

/** Whether a quad's corners, taken in order, wind counter-clockwise seen
 *  from the way it faces: the side a lent library draws. A quad whose
 *  first three corners lie in a line is asked of its last three. */
function facing(corners: readonly (readonly number[])[], normal: readonly number[]): boolean {
  const turn = (a: readonly number[], b: readonly number[], c: readonly number[]): number => {
    const e1 = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!]
    const e2 = [c[0]! - a[0]!, c[1]! - a[1]!, c[2]! - a[2]!]
    const cross = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!]
    return cross[0]! * normal[0]! + cross[1]! * normal[1]! + cross[2]! * normal[2]!
  }
  const first = turn(corners[0]!, corners[1]!, corners[2]!)
  return Math.abs(first) > 1e-9 ? first > 0 : turn(corners[0]!, corners[2]!, corners[3]!) >= 0
}

// ── flat faces: the mat, the picture, the glass, the board, the strut ─

/** One flat face: its corners in order round it, which way it faces, and
 *  each corner's place in the picture laid on it. */
interface Face {
  readonly corners: readonly (readonly [number, number, number])[]
  readonly normal: readonly [number, number, number]
  readonly uv: readonly (readonly [number, number])[]
}

function facesArrays(faces: readonly Face[]): ShapeArrays {
  const count = faces.length * 4
  const positions = new Float32Array(count * 3)
  const normals = new Float32Array(count * 3)
  const uvs = new Float32Array(count * 2)
  const indices = new Uint32Array(faces.length * 6)
  faces.forEach((face, f) => {
    face.corners.forEach((corner, k) => {
      positions.set(corner, (f * 4 + k) * 3)
      normals.set(face.normal, (f * 4 + k) * 3)
      uvs.set(face.uv[k]!, (f * 4 + k) * 2)
    })
    const base = f * 4
    const order = facing(face.corners, face.normal) ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]
    order.forEach((c, k) => { indices[f * 6 + k] = base + c })
  })
  return { positions, normals, uvs, indices }
}

/** A face's picture laid by the centimetre: `tile` centimetres a picture. */
const laid = (corners: readonly (readonly [number, number, number])[], tile: number, along: 0 | 1 = 0): readonly (readonly [number, number])[] =>
  corners.map(c => [c[along]! / tile, c[along === 0 ? 1 : 0]! / tile] as const)

/** How large one picture of the mat's paper is laid, in centimetres. */
export const MAT_TILE = 2.5

/**
 * The mat: a slab of paper under the glass, from under the moulding in to
 * its window, the window cut at a bevel so its edge slopes down toward the
 * picture and shows the paper's white core. A frame with no mat has none.
 */
export function matArrays(measure: FrameMeasure): ShapeArrays {
  const ox = measure.sight.x + MAT.under, oy = measure.sight.y + MAT.under
  const w = measure.window
  const top = LEVEL.matTop, low = LEVEL.matBottom, b = MAT.bevel
  const z = (x: number, y: number, at: number): readonly [number, number, number] => [x, y, at] as const
  const up: readonly [number, number, number] = [0, 0, 1]
  const faces: Face[] = []
  const flat = (corners: readonly (readonly [number, number, number])[]): void => { faces.push({ corners, normal: up, uv: laid(corners, MAT_TILE) }) }
  // Its face: four trapezoids round the window.
  flat([z(-ox, -oy, top), z(ox, -oy, top), z(w.right, w.bottom, top), z(w.left, w.bottom, top)])
  flat([z(ox, -oy, top), z(ox, oy, top), z(w.right, w.top, top), z(w.right, w.bottom, top)])
  flat([z(ox, oy, top), z(-ox, oy, top), z(w.left, w.top, top), z(w.right, w.top, top)])
  flat([z(-ox, oy, top), z(-ox, -oy, top), z(w.left, w.bottom, top), z(w.left, w.top, top)])
  // The bevel: from the window's edge on the face down and in to its edge
  // at the back, each side sloping toward the middle of the window.
  const h = top - low
  const lean = Math.hypot(h, b)
  const bevel = (corners: readonly (readonly [number, number, number])[], toward: readonly [number, number]): void => {
    const normal = [(toward[0] * h) / lean, (toward[1] * h) / lean, b / lean] as const
    faces.push({ corners, normal, uv: laid(corners, MAT_TILE, toward[0] === 0 ? 0 : 1) })
  }
  bevel([z(w.left, w.bottom, top), z(w.right, w.bottom, top), z(w.right - b, w.bottom + b, low), z(w.left + b, w.bottom + b, low)], [0, 1])
  bevel([z(w.right, w.bottom, top), z(w.right, w.top, top), z(w.right - b, w.top - b, low), z(w.right - b, w.bottom + b, low)], [-1, 0])
  bevel([z(w.right, w.top, top), z(w.left, w.top, top), z(w.left + b, w.top - b, low), z(w.right - b, w.top - b, low)], [0, -1])
  bevel([z(w.left, w.top, top), z(w.left, w.bottom, top), z(w.left + b, w.bottom + b, low), z(w.left + b, w.top - b, low)], [1, 0])
  return facesArrays(faces)
}

/**
 * The part of a picture shown through an opening: the picture fills it and
 * is cut evenly from either side where it is wider or taller than the
 * opening, never stretched. `aspect` is the picture's width over its height;
 * the answer is the part of it, in its own 0..1 across and down (0 at its
 * top row).
 */
export function coverCrop(aspect: number, wide: number, tall: number): { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number } {
  const opening = wide / tall
  if (!(Number.isFinite(aspect) && aspect > 0) || !(opening > 0)) return { left: 0, right: 1, top: 0, bottom: 1 }
  if (aspect > opening) {
    const keep = opening / aspect
    return { left: (1 - keep) / 2, right: 1 - (1 - keep) / 2, top: 0, bottom: 1 }
  }
  const keep = aspect / opening
  return { left: 0, right: 1, top: (1 - keep) / 2, bottom: 1 - (1 - keep) / 2 }
}

/**
 * The picture: a sheet lying under the mat, running on under it (or under
 * the moulding, with no mat) by `PICTURE_UNDER`, so no edge of it shows.
 * `aspect` is the picture's own; it is cut to fill, never stretched.
 */
export function pictureArrays(measure: FrameMeasure, mat: boolean, aspect: number): ShapeArrays {
  const open = pictureOpening(measure, mat)
  const left = open.left - PICTURE_UNDER, right = open.right + PICTURE_UNDER
  const bottom = open.bottom - PICTURE_UNDER, top = open.top + PICTURE_UNDER
  const crop = coverCrop(aspect, right - left, top - bottom)
  const z = LEVEL.picture
  return facesArrays([{
    corners: [[left, bottom, z], [right, bottom, z], [right, top, z], [left, top, z]],
    normal: [0, 0, 1],
    // The picture's top row (v = 0 in a canvas) at +y.
    uv: [[crop.left, crop.bottom], [crop.right, crop.bottom], [crop.right, crop.top], [crop.left, crop.top]],
  }])
}

/** The glass: one pane over the mat, under the fillet's lip. */
export function glassArrays(measure: FrameMeasure): ShapeArrays {
  const x = measure.sight.x + MAT.under, y = measure.sight.y + MAT.under, z = LEVEL.glass
  return facesArrays([{
    corners: [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]],
    normal: [0, 0, 1],
    uv: [[0, 1], [1, 1], [1, 0], [0, 0]],
  }])
}

/** One flat quad facing `+z`, its corners in order round it from the lower
 *  left, its picture laid whole over it (the picture's top row at the third
 *  and fourth corners): a shadow on the desk, a sheen on the glass, numbers
 *  pencilled on the mat. */
export function quadArrays(corners: readonly [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]]): ShapeArrays {
  return facesArrays([{ corners, normal: [0, 0, 1], uv: [[0, 1], [1, 1], [1, 0], [0, 0]] }])
}

/** The glass's sheen: one quad over the sight, a breath above the glass. */
export function sheenArrays(measure: FrameMeasure): ShapeArrays {
  const x = measure.sight.x, y = measure.sight.y, z = LEVEL.glass + 0.004
  return quadArrays([[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]])
}

/** Where the count is pencilled: on the mat's foot, under the window's
 *  right corner, as an archivist numbers a print. Its width and height, cm. */
export const COUNT_LABEL = Object.freeze({ wide: 3.6, tall: 1.1 })

/** The count's quad, on the mat's face, a breath above it. */
export function countArrays(measure: FrameMeasure): ShapeArrays {
  const w = measure.window
  const right = w.right, left = right - COUNT_LABEL.wide
  const top = w.bottom - 0.25, bottom = top - COUNT_LABEL.tall
  const z = LEVEL.matTop + 0.003
  return quadArrays([[left, bottom, z], [right, bottom, z], [right, top, z], [left, top, z]])
}

/** A box: `x`, `y` and `z` its spans, each [from, to]. Its picture laid by
 *  the centimetre, `tile` centimetres a picture. Every face its own corners. */
export function boxArrays(x: readonly [number, number], y: readonly [number, number], z: readonly [number, number], tile: number): ShapeArrays {
  const [x0, x1] = x, [y0, y1] = y, [z0, z1] = z
  const face = (corners: readonly (readonly [number, number, number])[], normal: readonly [number, number, number], along: 0 | 1 = 0): Face =>
    ({ corners, normal, uv: laid(corners, tile, along) })
  return facesArrays([
    face([[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]], [0, 0, -1]),
    face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1]),
    face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0]),
    face([[x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]], [0, 1, 0]),
    face([[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]], [-1, 0, 0], 1),
    face([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], [1, 0, 0], 1),
  ])
}

/** The backing board: inside the rabbet, closing the back. */
export function boardArrays(measure: FrameMeasure): ShapeArrays {
  const x = measure.sight.x + BOARD_UNDER, y = measure.sight.y + BOARD_UNDER
  return boxArrays([-x, x], [-y, y], [0, LEVEL.board], 8)
}

/** The strut, hinged at its top on the back: it runs down `-z` from its
 *  hinge, out of the back, its thickness toward the frame's foot. */
export function strutArrays(measure: FrameMeasure): ShapeArrays {
  const length = strutLength(measure)
  return boxArrays([-STRUT.wide / 2, STRUT.wide / 2], [-STRUT.thick, 0], [-length, 0], 8)
}

/** How long the strut is: from its hinge to the desk, the frame propped
 *  at `PROP_TILT`, standing out of the back at `-STRUT.lean`. */
export const strutLength = (measure: FrameMeasure): number =>
  ((measure.outer.y + STRUT.hinge) * Math.sin(PROP_TILT)) / Math.cos(PROP_TILT + STRUT.lean)

// ── how it stands ─────────────────────────────────────────────────────

/** How the strut stands, in radians: 0 straight out of the back, toward
 *  the foot as it grows, toward the head as it falls below 0. Just so far
 *  out that its foot rests on the desk when the frame leans back `tilt`;
 *  lying flat, it is folded along the back toward the head. */
export function strutSwing(measure: FrameMeasure, tilt: number): number {
  const length = strutLength(measure)
  // Its hinge stands this far up the back from the foot the frame rests on.
  const up = measure.outer.y + STRUT.hinge
  const reach = Math.max(-1, Math.min(1, (up * Math.sin(tilt)) / length))
  // Out of the back and leaning toward the head, so its foot is behind the frame.
  return tilt - Math.acos(reach)
}

/** Where a point of the frame stands on the desk, the frame leaning back
 *  `tilt` on its foot (the middle of its bottom back edge at the desk's
 *  origin) and raised `lift`. */
export function onDesk(measure: FrameMeasure, tilt: number, lift: number, p: Point3): Point3 {
  const y = p.y + measure.outer.y, z = p.z
  const c = Math.cos(tilt), s = Math.sin(tilt)
  return { x: p.x, y: y * c - z * s, z: y * s + z * c + lift }
}

/** How high a frame lying flat stands off the desk: on its folded strut. */
export const lyingLift = (tilt: number): number => (tilt <= 1e-9 ? STRUT.thick : 0)

/** Where the strut's foot meets the desk, the frame leaning back `tilt`. */
export function strutFoot(measure: FrameMeasure, tilt: number): Point3 {
  const swing = strutSwing(measure, tilt), length = strutLength(measure)
  const foot = { x: 0, y: STRUT.hinge - length * Math.sin(swing), z: -length * Math.cos(swing) }
  return onDesk(measure, tilt, lyingLift(tilt), foot)
}

/** The room it takes leaning `tilt`, strut and all, on the desk: its middle
 *  and its size. The frame is centred on it. */
export function frameRoom(measure: FrameMeasure, tilt: number): { readonly centre: Point3; readonly extent: Point3 } {
  const lift = lyingLift(tilt)
  const points: Point3[] = []
  for (const x of [-measure.outer.x, measure.outer.x]) {
    for (const y of [-measure.outer.y, measure.outer.y]) {
      for (const z of [0, measure.depth]) points.push(onDesk(measure, tilt, lift, { x, y, z }))
    }
  }
  // The strut's foot, where it rests on the desk.
  points.push(strutFoot(measure, tilt))
  const span = (axis: 'x' | 'y' | 'z'): [number, number] => [Math.min(...points.map(p => p[axis])), Math.max(...points.map(p => p[axis]))]
  const [x0, x1] = span('x'), [y0, y1] = span('y')
  const [, z1] = span('z')
  // It stands on the desk: its room starts at the desk, wherever its foot is.
  const z0 = 0
  return {
    centre: { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2 },
    extent: { x: x1 - x0, y: y1 - y0, z: Math.max(0.01, z1 - z0) },
  }
}

/** Every shape of one frame, one way up. */
export interface FrameShapes {
  readonly fillet: ShapeArrays
  readonly moulding: ShapeArrays
  readonly mat: ShapeArrays | null
  readonly picture: ShapeArrays
  readonly glass: ShapeArrays
  readonly board: ShapeArrays
  readonly strut: ShapeArrays
}

export function frameShapes(measure: FrameMeasure, mat: boolean, aspect: number): FrameShapes {
  return {
    fillet: sweepArrays(FILLET_PROFILE, measure.sight),
    moulding: sweepArrays(MOULDING_PROFILE, measure.sight),
    mat: mat ? matArrays(measure) : null,
    picture: pictureArrays(measure, mat, aspect),
    glass: glassArrays(measure),
    board: boardArrays(measure),
    strut: strutArrays(measure),
  }
}

/** How many triangles a frame draws. */
export function triangles(shapes: FrameShapes): number {
  const all = [shapes.fillet, shapes.moulding, shapes.mat, shapes.picture, shapes.glass, shapes.board, shapes.strut]
  return all.reduce((sum, arrays) => sum + (arrays ? arrays.indices.length / 3 : 0), 0)
}
