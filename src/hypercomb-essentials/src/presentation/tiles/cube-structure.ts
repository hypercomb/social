// presentation/tiles/cube-structure.ts
//
// THE CUBE STRUCTURE — the lineage you stand on and the rings under it, each
// tile a cube with an INPUT face and an OUTPUT face (jwize 2026-12-03).
//
// A tile is entered through its input face and what it holds comes out of its
// output face: the page's tiles face you with their inputs, and behind each
// one its own tiles hang off its output. That is one tree, and it has two
// arrangements of the SAME cubes:
//
//   page — the tree in 3D space, grown out of the grid: every tile of the page
//          at its own hexagon seat, the rings under it gathered behind their
//          parent. Seen face-on it is the page.
//   tree — the same cubes moved into a file tree: one row per tile, indented a
//          step per level, the lineage down to where you stand at its head.
//          Seen from the side every cube is a square, its input on the left
//          edge and its output on the right. The tree hangs from its head, and
//          a tile's code takes the rows straight under it (cube-code-rows.ts),
//          so opening a row moves only what is below it.
//
// Depth runs along the same axis in both (a level deeper is further along -Z),
// so going from one to the other is the cubes sliding into rows while the
// camera swings round to the side — never a second drawing.
//
// Pure geometry: no IoC, no DOM, no awaits. Which tiles a page shows is the
// grid's answer (page-cells.ts) and how deep the rings go is the tree's walk
// (tree-walk.ts); this file only composes the two and places the result.

import { limbHue, type TreeNode } from './tree-layout.js'
// The hive's own spiral walk, as a pure function: a ring gathered behind its
// parent, and a page tile the grid gave no seat for, are seated the way the
// grid seats tiles.
import { spiralAxial } from './visual-division.js'

export const CUBES_VIEW = 'cubes'
export const CUBES_KIND = 'visual:cubes:structure'
export const CUBES_COHORT = 'cubes-view'

export type CubeArrangement = 'page' | 'tree'

/** Where a cube stands and how long its edge is. World units are the hive's
 *  pixels; +Y is up, +Z is toward you. */
export type CubePose = { readonly x: number; readonly y: number; readonly z: number; readonly size: number }

/** A cube's `depth` is counted from the place you stand on: the place is 0,
 *  its tiles are 1, and the lineage above it runs -1, -2, … up to the hive. */
export type PlacedCube = TreeNode & {
  readonly page: CubePose
  readonly tree: CubePose
  /** The limb this cube belongs to (the tree's own hue walk); null on the
   *  lineage down to and including the place. */
  readonly hue: number | null
}

export type CubeStructure = {
  readonly cubes: readonly PlacedCube[]
  /** The cube of the place you stand on. */
  readonly place: number
  /** Edge of a page tile's cube. */
  readonly edge: number
  /** The middle of the page's tiles: where the page is centred, and where the
   *  head of the file tree stands. */
  readonly centre: { readonly x: number; readonly y: number }
  /** How many rows the file tree takes from its head down: one for every tile
   *  that is shown, and the rows left under tiles for their code. The last row
   *  stands `rows - 1` rows under `centre.y`. */
  readonly rows: number
}

export type CubeLayoutOptions = {
  /** Circumradius of a hexagon tile, hive pixels. */
  readonly radius: number
  /** Centre-to-centre spacing of the hexagon grid (radius + gap). */
  readonly spacing: number
  readonly flat: boolean
  /** File tree only. Rows to leave straight under a tile's own row for its
   *  code, by cube id: they come before the tile's own tiles. A folded tile
   *  keeps the rows asked for it; ask for none to fold its code away too. */
  readonly codeRows?: ReadonlyMap<number, number>
  /** File tree only. Tiles whose subtree is folded away, by cube id: the tile
   *  keeps its row, and everything under it takes none. */
  readonly folded?: ReadonlySet<number>
}

/** A cube's edge against the hexagon's circumradius. Two neighbours on the
 *  hexagon grid stand 1.5 spacings apart on the tight axis, so anything under
 *  that leaves air between the cubes. */
export const EDGE_PER_RADIUS = 1.3
/** A file-tree cube against a page cube. */
export const TREE_EDGE = 0.62
/** File-tree rhythm, in tree-cube edges: between rows, and the indent a level.
 *  Whatever is drawn beside the cubes (a tile's code rows) keeps the same
 *  rhythm, so it is said once, here. */
export const TREE_ROW = 1.34
export const TREE_INDENT = 1.34
/** The file tree is fitted with its cubes between these two sizes on screen
 *  (px). In the file tree a cube is the THUMBNAIL beside a row of text, so it
 *  stands about as tall as that text (jwize 2026-12-03: "the thumbnails should
 *  be about the height of the text capitalized or there is too much vertical
 *  spacing"): the same size as the glyph of a row of code, which puts a row
 *  about 21px under the last, the rhythm of a file tree. Never smaller: a tall
 *  tree is not shrunk to dots, it is read by moving down it. */
export const TREE_MIN_PX = 13
export const TREE_MAX_PX = 16
/** The margin the file tree keeps from the top and the left of the view, in
 *  tree cubes: a thumbnail is small, so a margin counted in a cube or two would
 *  press the head of the tree into the corner. */
export const TREE_MARGIN = 3.5
/** How far behind its parent a ring hangs, in parent edges (face to face). */
const RING_DROP = 1.0

// ── what the structure holds ───────────────────────────────────────────

/**
 * The lineage down to the place, then the walked rings narrowed to what the
 * page shows. Ring one is the PAGE'S cells in the page's order — a tile a
 * filter removed is gone with everything under it, and a tile a flattening
 * filter gathered from elsewhere stands in the ring as a leaf at its own path.
 * With no page answer the walk stands as it is. Parents precede their children
 * and one parent's children stay together, which is what the layout walks on.
 */
export function composeStructure(
  walked: readonly TreeNode[],
  place: readonly string[],
  page: readonly { readonly label: string; readonly segments: readonly string[] }[] | null,
): { nodes: TreeNode[]; place: number } {
  const out: TreeNode[] = []
  // The lineage: the hive, then each tile on the way down.
  for (let level = 0; level < place.length; level++) {
    out.push({
      id: level, parent: level - 1, sig: '', name: level === 0 ? '' : place[level - 1]!,
      depth: level - place.length, segments: place.slice(0, level), childCount: 1, walked: true,
    })
  }
  const placeId = out.length
  const trunk = walked[0]
  const ringOne = trunk ? walked.filter(node => node.parent === trunk.id) : []
  out.push(trunk
    ? { ...trunk, id: placeId, parent: placeId - 1, depth: 0, segments: [...place] }
    : {
        id: placeId, parent: placeId - 1, sig: '', name: place[place.length - 1] ?? '', depth: 0,
        segments: [...place], childCount: page?.length ?? 0, walked: true,
      })

  const childrenOf = new Map<number, TreeNode[]>()
  for (const node of walked) {
    if (node.parent < 0) continue
    const bucket = childrenOf.get(node.parent)
    if (bucket) bucket.push(node)
    else childrenOf.set(node.parent, [node])
  }

  // Ring one: the page's answer when there is one, else the walk's.
  let ring: Array<{ from: TreeNode | null; id: number }> = []
  if (page) {
    out[placeId] = { ...out[placeId]!, childCount: page.length, walked: true }
    const byName = new Map<string, TreeNode>()
    for (const child of ringOne) if (!byName.has(child.name)) byName.set(child.name, child)
    for (const cell of page) {
      const found = byName.get(cell.label)
      const own = found?.segments?.join('/') === cell.segments.join('/') ? found : null
      const id = out.length
      out.push(own
        ? { ...own, id, parent: placeId, depth: 1 }
        : { id, parent: placeId, sig: '', name: cell.label, depth: 1, segments: [...cell.segments], childCount: 0, walked: true })
      ring.push({ from: own, id })
    }
  } else {
    for (const child of ringOne) {
      const id = out.length
      out.push({ ...child, id, parent: placeId, depth: 1 })
      ring.push({ from: child, id })
    }
  }
  // Ring by ring, so a parent's children land together.
  while (ring.length) {
    const next: typeof ring = []
    for (const parent of ring) {
      if (!parent.from) continue
      for (const child of childrenOf.get(parent.from.id) ?? []) {
        const id = out.length
        out.push({ ...child, id, parent: parent.id, depth: out[parent.id]!.depth + 1 })
        next.push({ from: child, id })
      }
    }
    ring = next
  }
  return { nodes: out, place: placeId }
}

// ── where it stands ────────────────────────────────────────────────────

/** Rings of a hexagon spiral needed to seat `count`. */
const ringsFor = (count: number): number => {
  let rings = 0
  while (1 + 3 * rings * (rings + 1) < count) rings++
  return rings
}

/**
 * Place a composed structure in both arrangements. `seats` is where the page
 * drew each of its tiles (hive pixels, y down, by name); a tile it has no seat
 * for takes the next seat of the spiral.
 *
 * The file tree hangs from its HEAD: its first row stands at `centre.y` and
 * each row after it one step lower, so a row that opens or folds never moves
 * what is above it. `options.codeRows` and `options.folded` shape the file
 * tree alone; the page stands exactly where it would without them.
 */
export function layoutCubes(
  nodes: readonly TreeNode[],
  place: number,
  seats: ReadonlyMap<string, { readonly x: number; readonly y: number }>,
  options: CubeLayoutOptions,
): CubeStructure {
  const radius = options.radius > 0 ? options.radius : 32
  const spacing = options.spacing > 0 ? options.spacing : radius
  const edge = radius * EDGE_PER_RADIUS
  if (nodes.length === 0) return { cubes: [], place: 0, edge, centre: { x: 0, y: 0 }, rows: 0 }

  const childrenOf = new Map<number, number[]>()
  for (const node of nodes) {
    if (node.parent < 0) continue
    const bucket = childrenOf.get(node.parent)
    if (bucket) bucket.push(node.id)
    else childrenOf.set(node.parent, [node.id])
  }

  // ── page: the tiles at their seats, each ring gathered behind its parent ──
  const page = new Array<CubePose>(nodes.length)
  const first = childrenOf.get(place) ?? []
  const hue = new Array<number | null>(nodes.length).fill(null)
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  first.forEach((id, position) => {
    const seat = seats.get(nodes[id]!.name) ?? (() => {
      const at = spiralAxial(position)
      return options.flat
        ? { x: 1.5 * spacing * at.q, y: Math.sqrt(3) * spacing * (at.r + at.q / 2) }
        : { x: Math.sqrt(3) * spacing * (at.q + at.r / 2), y: 1.5 * spacing * at.r }
    })()
    // y up (0 - y: a seat on the axis must not come out as minus zero)
    const y = 0 - seat.y
    page[id] = { x: seat.x, y, z: 0, size: edge }
    hue[id] = limbHue(position)
    minX = Math.min(minX, seat.x); maxX = Math.max(maxX, seat.x)
    minY = Math.min(minY, y); maxY = Math.max(maxY, y)
  })
  const centre = first.length ? { x: (minX + maxX) / 2, y: (minY + maxY) / 2 } : { x: 0, y: 0 }
  for (const node of nodes) {
    // The lineage and the place are where you stand: in front of the page,
    // and not drawn on it (their size there is nothing). The tree gives them
    // their cubes.
    if (node.depth <= 0) {
      page[node.id] = { x: centre.x, y: centre.y, z: edge * (2.4 - node.depth * 1.2), size: 0 }
      continue
    }
    const parent = page[node.id]
    if (!parent) continue
    const kids = childrenOf.get(node.id) ?? []
    if (!kids.length) continue
    const rings = ringsFor(kids.length)
    const pitch = Math.min(parent.size * 0.46, (parent.size * 0.62) / (rings + 0.5))
    const size = pitch * 0.8
    const z = parent.z - (parent.size / 2 + parent.size * RING_DROP + size / 2)
    kids.forEach((id, position) => {
      const at = spiralAxial(position)
      hue[id] = hue[node.id] ?? null
      page[id] = {
        x: parent.x + pitch * (at.q + at.r / 2),
        y: parent.y - pitch * (Math.sqrt(3) / 2) * at.r,
        z, size,
      }
    })
  }

  // ── tree: a file tree — one row per tile, a step in per level ──
  const treeEdge = edge * TREE_EDGE
  const row = new Array<number>(nodes.length).fill(0)
  /** The folded tile a cube is gathered onto, or -1 for a cube with a row. */
  const onto = new Array<number>(nodes.length).fill(-1)
  let rows = 0
  const top = nodes[0]!.depth
  const stack: number[] = nodes.filter(node => node.parent < 0).map(node => node.id).reverse()
  while (stack.length) {
    const id = stack.pop()!
    row[id] = rows++
    // A tile's code stands straight under it, before its own tiles.
    const code = options.codeRows?.get(id) ?? 0
    if (Number.isFinite(code) && code >= 1) rows += Math.floor(code)
    const kids = childrenOf.get(id) ?? []
    if (options.folded?.has(id)) {
      // Folded: the tile keeps its row and everything under it takes none. A
      // fold inside a fold is gathered onto the outer one, the one that shows.
      const hidden = [...kids]
      while (hidden.length) {
        const inside = hidden.pop()!
        onto[inside] = id
        for (const deeper of childrenOf.get(inside) ?? []) hidden.push(deeper)
      }
      continue
    }
    for (let i = kids.length - 1; i >= 0; i--) stack.push(kids[i]!)
  }

  // Hung from its head: a row lower is a row further from `centre.y`, so
  // nothing above a row moves when rows under it come and go.
  const treeAt = (id: number): CubePose => ({
    x: centre.x,
    y: centre.y - row[id]! * treeEdge * TREE_ROW,
    z: (top - nodes[id]!.depth) * treeEdge * TREE_INDENT,
    size: treeEdge,
  })
  const cubes: PlacedCube[] = nodes.map(node => ({
    ...node,
    page: page[node.id] ?? { x: centre.x, y: centre.y, z: 0, size: 0 },
    // A cube under a fold stands on the folded tile with no size: unfolding
    // grows it out of that row, and folding draws it back in.
    tree: onto[node.id]! < 0 ? treeAt(node.id) : { ...treeAt(onto[node.id]!), size: 0 },
    hue: hue[node.id] ?? null,
  }))
  return { cubes, place, edge, centre, rows }
}

/**
 * Where a row of a tile's code sits against the tile's own cube, as drawn
 * seen from the side: `x` to the right (deeper), `y` down. `position` counts
 * the tile's shown code rows from 0, the first one standing one row under the
 * tile; `depth` is how far the row is nested (0 = the first level, which lines
 * up with the tile's own tiles); `edge` is the edge a tree cube is drawn with,
 * unscaled by any hover, in the units the answer is wanted in (screen pixels
 * for a row of DOM text).
 */
export function codeRowOffset(position: number, depth: number, edge: number): { x: number; y: number } {
  return { x: (1 + depth) * edge * TREE_INDENT, y: (position + 1) * edge * TREE_ROW }
}

/** What a view looks at, and half the height of the world it shows there. */
export type CubeFit = {
  readonly target: { readonly x: number; readonly y: number; readonly z: number }
  readonly viewHalf: number
}

/**
 * WHERE THE CAMERA SETTLES ON THE FILE TREE, seen flat from the side in a view
 * `width` by `height` pixels. There +Y is up the screen and -Z runs to the
 * right, so the trunk (the widest z) is the tree's left edge.
 *
 * The tree is a page of text with cubes for icons, so it is framed the way a
 * page is: at a size it can be read at, from its top left corner. A cube is
 * fitted between TREE_MIN_PX and TREE_MAX_PX whatever the tree holds; the head
 * hangs a little under the top of the view; the trunk stands a little in from
 * the left, because every row runs its text out to the right. A tree too tall
 * or too wide for the view is a drag away. Rows that come and go under the
 * head therefore never change the fit of a tree taller than the view, and
 * barely change a shorter one.
 */
export function fitTree(structure: CubeStructure, width: number, height: number): CubeFit {
  const aspect = width / height || 1
  const head = structure.cubes[0]?.tree
  if (!head) return { target: { x: 0, y: 0, z: 0 }, viewHalf: structure.edge * 4 }
  const size = head.size || structure.edge
  // A cube gathered onto a folded tile has no size and no row of its own, and
  // is not measured.
  let minZ = Infinity, maxZ = -Infinity
  for (const cube of structure.cubes) {
    if (!(cube.tree.size > 0)) continue
    minZ = Math.min(minZ, cube.tree.z); maxZ = Math.max(maxZ, cube.tree.z)
  }
  if (minZ === Infinity) minZ = maxZ = head.z
  // The rows count a tile's code as well as the tiles, so the whole is the
  // whole tree and not only the rows a cube stands on.
  const across = maxZ - minZ + size * 3
  // Its margin over the head, and room under the last row for the bar.
  const down = Math.max(0, structure.rows - 1) * size * TREE_ROW + size * (TREE_MARGIN + 4.5)
  // A little over the whole, so the last row clears the bar under it.
  const whole = Math.max(down / 2, across / 2 / aspect) * 1.1
  const closest = (size * height) / (2 * TREE_MAX_PX)
  const furthest = (size * height) / (2 * TREE_MIN_PX)
  const viewHalf = Math.max(closest, Math.min(whole, Math.max(furthest, size * 2.5)))
  return {
    target: {
      x: structure.centre.x,
      y: head.y + size * TREE_MARGIN - viewHalf,
      z: maxZ + size * TREE_MARGIN - viewHalf * aspect,
    },
    viewHalf,
  }
}

/** Are two fits the same view? Within a millionth of what the view shows: a
 *  camera that glided to a fit lands a hair off it, and a hair is not a
 *  reason to glide again. */
export function sameFit(a: CubeFit, b: CubeFit): boolean {
  const hair = 1e-6 * Math.max(Math.abs(a.viewHalf), Math.abs(b.viewHalf))
  return Math.abs(a.viewHalf - b.viewHalf) <= hair
    && Math.abs(a.target.x - b.target.x) <= hair
    && Math.abs(a.target.y - b.target.y) <= hair
    && Math.abs(a.target.z - b.target.z) <= hair
}

/** What a cube's drawn face depends on besides its picture: whose tile it is
 *  (its path), how large the face is drawn (its depth) and the colour of its
 *  liner (its limb). Two cubes with the same word wear the same face, so a
 *  face made for one build can be worn in the next. Null for a cube with no
 *  path of its own, whose face is nobody's to keep. */
export function cubeFaceKey(cube: Pick<PlacedCube, 'segments' | 'depth' | 'hue'>): string | null {
  return cube.segments ? `${cube.segments.join('/')}|${cube.depth}|${cube.hue}` : null
}

/** The cubes that hold a row of the file tree, from its head down: every cube
 *  but the ones gathered onto a folded tile. The order the tree is read in. */
export function cubesInTreeOrder(structure: CubeStructure): PlacedCube[] {
  return structure.cubes.filter(cube => cube.tree.size > 0).sort((a, b) => b.tree.y - a.tree.y)
}

/** A cube's pose `mix` of the way from the page (0) to the tree (1). */
export function poseAt(cube: PlacedCube, mix: number): CubePose {
  const k = Math.min(1, Math.max(0, mix))
  const a = cube.page
  const b = cube.tree
  return {
    x: a.x + (b.x - a.x) * k,
    y: a.y + (b.y - a.y) * k,
    z: a.z + (b.z - a.z) * k,
    size: a.size + (b.size - a.size) * k,
  }
}

// ── the shape: a hexagon tile turning into a cube ──────────────────────

/** Points on the outline: a corner and two points along each side of the
 *  square, which is three flat quads per face once it is a cube. */
export const OUTLINE_POINTS = 12

/** The twelve points of the SQUARE outline (edge 1, centred), counter-
 *  clockwise from the bottom-right corner: up the right side, along the top,
 *  down the left, back along the bottom. */
export function squareOutline(): Array<{ x: number; y: number }> {
  const along = [-0.5, -1 / 6, 1 / 6]
  return [
    ...along.map(y => ({ x: 0.5, y })),
    ...along.map(t => ({ x: -t, y: 0.5 })),
    ...along.map(t => ({ x: -0.5, y: -t })),
    ...along.map(x => ({ x, y: -0.5 })),
  ]
}

/** The same twelve points on a HEXAGON of circumradius `radius`: point `i`
 *  stands at 30 degrees times `i`, less 30 — each a few degrees from its
 *  square partner, so the outline turns a little as it squares up. */
export function hexagonOutline(radius: number, flat = false): Array<{ x: number; y: number }> {
  const corner = flat ? 0 : 30
  return Array.from({ length: OUTLINE_POINTS }, (_, i) => {
    const degrees = -30 + 30 * i
    const within = ((((degrees - corner) % 60) + 60) % 60) - 30
    const reach = (radius * Math.cos(Math.PI / 6)) / Math.cos((within * Math.PI) / 180)
    const angle = (degrees * Math.PI) / 180
    return { x: reach * Math.cos(angle), y: reach * Math.sin(angle) }
  })
}

/** The outline `t` of the way from the hexagon tile (0) to the cube (1), in
 *  units of the cube's edge. */
export function morphOutline(t: number, flat = false): Array<{ x: number; y: number }> {
  const k = Math.min(1, Math.max(0, t))
  const square = squareOutline()
  const hexagon = hexagonOutline(1 / EDGE_PER_RADIUS, flat)
  return square.map((s, i) => ({
    x: hexagon[i]!.x + (s.x - hexagon[i]!.x) * k,
    y: hexagon[i]!.y + (s.y - hexagon[i]!.y) * k,
  }))
}

/** Cover-fit a picture of `aspect` (w/h) onto a square face: the share of the
 *  picture a face shows, and where that share starts. The picture is never
 *  stretched; the longer side is cropped evenly. */
export function squareCover(aspect: number): {
  repeat: { u: number; v: number }
  offset: { u: number; v: number }
} {
  const a = Number.isFinite(aspect) && aspect > 0 ? aspect : 1
  const u = Math.min(1, 1 / a)
  const v = Math.min(1, a)
  return { repeat: { u, v }, offset: { u: (1 - u) / 2, v: (1 - v) / 2 } }
}
