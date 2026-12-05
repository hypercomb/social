// cube-structure.spec.ts — one structure, two arrangements of the same cubes.

import { describe, expect, it } from 'vitest'
import type { TreeNode } from './tree-layout.js'
import {
  EDGE_PER_RADIUS, OUTLINE_POINTS, TREE_EDGE, TREE_INDENT, TREE_MARGIN, TREE_MAX_PX, TREE_MIN_PX, TREE_ROW, codeRowOffset,
  composeStructure, cubeFaceKey, cubesInTreeOrder, fitTree, hexagonOutline, layoutCubes, morphOutline, poseAt,
  sameFit, squareCover, squareOutline,
} from './cube-structure.js'

const node = (id: number, parent: number, name: string, depth: number, segments: string[], childCount = 0): TreeNode =>
  ({ id, parent, sig: `sig-${id}`, name, depth, segments, childCount, walked: true })

// The walk from where you stand: place → a (→ a1, a2), b, c (→ c1)
const walked: TreeNode[] = [
  node(0, -1, 'place', 0, ['hall', 'place'], 3),
  node(1, 0, 'a', 1, ['hall', 'place', 'a'], 2),
  node(2, 0, 'b', 1, ['hall', 'place', 'b']),
  node(3, 0, 'c', 1, ['hall', 'place', 'c'], 1),
  node(4, 1, 'a1', 2, ['hall', 'place', 'a', 'a1']),
  node(5, 1, 'a2', 2, ['hall', 'place', 'a', 'a2']),
  node(6, 3, 'c1', 2, ['hall', 'place', 'c', 'c1']),
]
const here = ['hall', 'place']
const cell = (label: string, segments = [...here, label]) => ({ label, segments })
const options = { radius: 40, spacing: 44, flat: false }

describe('composeStructure — the lineage, then what the page shows', () => {
  it('heads the structure with the lineage down to the place', () => {
    const { nodes, place } = composeStructure(walked, here, null)
    expect(nodes.slice(0, 3).map(n => [n.name, n.depth, n.segments])).toEqual([
      ['', -2, []],
      ['hall', -1, ['hall']],
      ['place', 0, ['hall', 'place']],
    ])
    expect(place).toBe(2)
    expect(nodes.map(n => n.parent).slice(0, 3)).toEqual([-1, 0, 1])
  })

  it('keeps the walked rings when no page has answered', () => {
    const { nodes } = composeStructure(walked, here, null)
    expect(nodes.filter(n => n.depth >= 1).map(n => n.name)).toEqual(['a', 'b', 'c', 'a1', 'a2', 'c1'])
  })

  it('takes the page order, and drops a filtered tile with everything under it', () => {
    const { nodes, place } = composeStructure(walked, here, [cell('c'), cell('a')])
    expect(nodes.filter(n => n.depth >= 1).map(n => n.name)).toEqual(['c', 'a', 'c1', 'a1', 'a2'])
    expect(nodes.map(n => n.id)).toEqual(nodes.map((_, i) => i))
    const byName = (name: string) => nodes.find(n => n.name === name)!
    expect(byName('c').parent).toBe(place)
    expect(byName('c1').parent).toBe(byName('c').id)
    expect(nodes[place]!.childCount).toBe(2)
  })

  it('seats a tile gathered from elsewhere as a leaf at its own path', () => {
    const { nodes } = composeStructure(walked, here, [cell('a'), cell('far', ['other', 'far'])])
    const far = nodes.find(n => n.name === 'far')!
    expect(far.segments).toEqual(['other', 'far'])
    expect(far.depth).toBe(1)
    expect(nodes.filter(n => n.parent === far.id)).toEqual([])
  })

  it('a tile whose name matches but whose path differs is not given the walked subtree', () => {
    const { nodes } = composeStructure(walked, here, [cell('a', ['elsewhere', 'a'])])
    expect(nodes.filter(n => n.depth >= 1).map(n => n.name)).toEqual(['a'])
  })

  it('stands the hive alone when nothing was walked at the root', () => {
    const { nodes, place } = composeStructure([], [], [])
    expect(nodes).toHaveLength(1)
    expect(place).toBe(0)
    expect(nodes[0]!.depth).toBe(0)
  })
})

describe('layoutCubes — the same cubes, on the page and in the file tree', () => {
  const seats = new Map([['a', { x: -76, y: 0 }], ['b', { x: 0, y: 0 }], ['c', { x: 76, y: 0 }]])
  const composed = composeStructure(walked, here, null)
  const structure = layoutCubes(composed.nodes, composed.place, seats, options)
  const cube = (name: string) => structure.cubes.find(c => c.name === name)!

  it('stands each page tile at its own seat, y up, on the front plane', () => {
    expect(cube('a').page).toEqual({ x: -76, y: 0, z: 0, size: 40 * EDGE_PER_RADIUS })
    expect(cube('c').page.x).toBe(76)
    expect(structure.centre).toEqual({ x: 0, y: 0 })
    expect(structure.place).toBe(composed.place)
  })

  it('hangs a tile’s own tiles behind it, smaller, off its output', () => {
    const parent = cube('a').page
    for (const name of ['a1', 'a2']) {
      const child = cube(name).page
      expect(child.size).toBeLessThan(parent.size)
      expect(child.z + child.size / 2).toBeLessThan(parent.z - parent.size / 2)
    }
  })

  it('does not draw the place or the lineage on the page', () => {
    for (const name of ['', 'hall', 'place']) {
      expect(cube(name).page.size).toBe(0)
      expect(cube(name).page.z).toBeGreaterThan(0)
    }
  })

  it('is a file tree from the side: a row per tile, a step in per level', () => {
    expect(new Set(structure.cubes.map(c => c.tree.x)).size).toBe(1)
    expect(new Set(structure.cubes.map(c => c.tree.size)).size).toBe(1)
    // Every tile on a row of its own, read from the head down in walk order.
    const order = [...structure.cubes].sort((p, q) => q.tree.y - p.tree.y).map(c => c.name)
    expect(order).toEqual(['', 'hall', 'place', 'a', 'a1', 'a2', 'b', 'c', 'c1'])
    const ys = structure.cubes.map(c => c.tree.y).sort((p, q) => p - q)
    for (let i = 1; i < ys.length; i++) expect(ys[i]! - ys[i - 1]!).toBeGreaterThan(cube('b').tree.size)
    // A level deeper is one indent further along -Z.
    const indent = cube('').tree.z - cube('hall').tree.z
    expect(indent).toBeGreaterThan(cube('b').tree.size)
    expect(cube('place').tree.z - cube('a').tree.z).toBeCloseTo(indent)
    expect(cube('a').tree.z - cube('a1').tree.z).toBeCloseTo(indent)
    expect(cube('a').tree.z).toBeCloseTo(cube('c').tree.z)
  })

  it('hangs the file tree from its head, a row lower per tile', () => {
    const size = structure.edge * TREE_EDGE
    const step = size * TREE_ROW
    expect(cube('').tree.size).toBeCloseTo(size)
    // The head stands where the page is centred; every row after it is lower.
    expect(cube('').tree.y).toBeCloseTo(structure.centre.y)
    const walk = ['', 'hall', 'place', 'a', 'a1', 'a2', 'b', 'c', 'c1']
    walk.forEach((name, row) => expect(cube(name).tree.y).toBeCloseTo(structure.centre.y - row * step))
    expect(structure.rows).toBe(walk.length)
    expect(cube('').tree.z - cube('hall').tree.z).toBeCloseTo(size * TREE_INDENT)
  })

  it('leaves the rows asked for under a tile, before its own tiles', () => {
    const step = structure.edge * TREE_EDGE * TREE_ROW
    const row = (placed: typeof structure, name: string) =>
      Math.round((placed.centre.y - placed.cubes.find(c => c.name === name)!.tree.y) / step)
    const roomy = layoutCubes(composed.nodes, composed.place, seats, {
      ...options, codeRows: new Map([[cube('a').id, 3], [cube('c1').id, 2], [cube('b').id, 0]]),
    })
    // Nothing above the tile moves; its own tiles and everything after go down.
    for (const name of ['', 'hall', 'place', 'a']) expect(row(roomy, name)).toBe(row(structure, name))
    expect(row(roomy, 'a1')).toBe(row(roomy, 'a') + 4)
    for (const name of ['a1', 'a2', 'b', 'c', 'c1']) expect(row(roomy, name)).toBe(row(structure, name) + 3)
    // Rows under the last tile count too: a fit frames them.
    expect(roomy.rows).toBe(structure.rows + 5)
    // The indent is the level's, whatever stands between the rows.
    expect(roomy.cubes.map(c => c.tree.z)).toEqual(structure.cubes.map(c => c.tree.z))
  })

  it('takes a count that is not a whole number of rows as the rows it holds', () => {
    const odd = layoutCubes(composed.nodes, composed.place, seats, {
      ...options, codeRows: new Map([[cube('a').id, 2.9], [cube('b').id, -4], [cube('c').id, Number.NaN]]),
    })
    expect(odd.rows).toBe(structure.rows + 2)
  })

  it('gathers a folded tile’s subtree onto it, and gives it no rows', () => {
    const step = structure.edge * TREE_EDGE * TREE_ROW
    const folded = layoutCubes(composed.nodes, composed.place, seats, { ...options, folded: new Set([cube('a').id]) })
    const at = (name: string) => folded.cubes.find(c => c.name === name)!.tree
    expect(at('a')).toEqual(cube('a').tree)
    for (const name of ['a1', 'a2']) expect(at(name)).toEqual({ ...at('a'), size: 0 })
    // What came after the folded subtree moves up into its rows.
    expect(at('b').y).toBeCloseTo(at('a').y - step)
    expect(at('c1').y).toBeCloseTo(at('a').y - 3 * step)
    expect(folded.rows).toBe(structure.rows - 2)
  })

  it('gathers a fold inside a fold onto the outer one, and leaves no room for what is hidden', () => {
    const place = cube('place').id
    const folded = layoutCubes(composed.nodes, composed.place, seats, {
      ...options,
      folded: new Set([place, cube('a').id]),
      codeRows: new Map([[place, 2], [cube('a').id, 5], [cube('c1').id, 1]]),
    })
    const at = (name: string) => folded.cubes.find(c => c.name === name)!.tree
    for (const name of ['a', 'a1', 'a2', 'b', 'c', 'c1']) expect(at(name)).toEqual({ ...at('place'), size: 0 })
    // The lineage, the place, and the rows the folded place itself keeps.
    expect(folded.rows).toBe(3 + 2)
  })

  it('reads the file tree from its head down, without what a fold hides', () => {
    expect(cubesInTreeOrder(structure).map(c => c.name)).toEqual(['', 'hall', 'place', 'a', 'a1', 'a2', 'b', 'c', 'c1'])
    const shaped = layoutCubes(composed.nodes, composed.place, seats, {
      ...options, folded: new Set([cube('a').id]), codeRows: new Map([[cube('b').id, 4]]),
    })
    expect(cubesInTreeOrder(shaped).map(c => c.name)).toEqual(['', 'hall', 'place', 'a', 'b', 'c', 'c1'])
    // The structure's own order is the build's, and is left as it was.
    expect(shaped.cubes.map(c => c.id)).toEqual(shaped.cubes.map((_, i) => i))
  })

  it('stands the page exactly where it stood, whatever the file tree is asked', () => {
    const shaped = layoutCubes(composed.nodes, composed.place, seats, {
      ...options, codeRows: new Map([[cube('a').id, 7]]), folded: new Set([cube('c').id]),
    })
    expect(shaped.cubes.map(c => c.page)).toEqual(structure.cubes.map(c => c.page))
    expect(shaped.cubes.map(c => c.hue)).toEqual(structure.cubes.map(c => c.hue))
    expect(shaped.centre).toEqual(structure.centre)
    expect(shaped.edge).toBe(structure.edge)
  })

  it('has no rows when there is nothing to place', () => {
    expect(layoutCubes([], 0, new Map(), options).rows).toBe(0)
  })

  it('places a row of code against its tile: one row down, one indent in, then by nesting', () => {
    const edge = 20
    expect(codeRowOffset(0, 0, edge)).toEqual({ x: edge * TREE_INDENT, y: edge * TREE_ROW })
    expect(codeRowOffset(2, 1, edge)).toEqual({ x: 2 * edge * TREE_INDENT, y: 3 * edge * TREE_ROW })
    // The first level of code lines up with the tile's own tiles, and a tile
    // with n rows of code has its first tile on the row after them.
    const size = structure.edge * TREE_EDGE
    const roomy = layoutCubes(composed.nodes, composed.place, seats, { ...options, codeRows: new Map([[cube('a').id, 3]]) })
    const a = roomy.cubes.find(c => c.name === 'a')!.tree
    const a1 = roomy.cubes.find(c => c.name === 'a1')!.tree
    expect(a.z - a1.z).toBeCloseTo(codeRowOffset(0, 0, size).x)
    expect(a.y - a1.y).toBeCloseTo(codeRowOffset(3, 0, size).y)
  })

  it('keeps a limb’s colour down the limb, and none on the lineage', () => {
    expect(cube('place').hue).toBeNull()
    expect(cube('hall').hue).toBeNull()
    expect(cube('a1').hue).toBe(cube('a').hue)
    expect(cube('a').hue).not.toBe(cube('c').hue)
  })

  it('seats a tile the page gave no seat for', () => {
    const unseated = layoutCubes(composed.nodes, composed.place, new Map(), options)
    const at = ['a', 'b', 'c'].map(name => unseated.cubes.find(c => c.name === name)!.page)
    expect(new Set(at.map(p => `${p.x},${p.y}`)).size).toBe(3)
  })

  it('moves a cube in a straight line between the two', () => {
    const a = cube('a1')
    expect(poseAt(a, 0)).toEqual(a.page)
    expect(poseAt(a, 1)).toEqual(a.tree)
    expect(poseAt(a, 0.5).z).toBeCloseTo((a.page.z + a.tree.z) / 2)
  })
})

describe('fitTree — the file tree framed as a page of text, cubes for icons', () => {
  const seats = new Map([['a', { x: -76, y: 0 }], ['b', { x: 0, y: 0 }], ['c', { x: 76, y: 0 }]])
  const composed = composeStructure(walked, here, null)
  const lay = (codeRows: ReadonlyMap<number, number> = new Map()) =>
    layoutCubes(composed.nodes, composed.place, seats, { ...options, codeRows })
  const VIEW = { width: 1440, height: 900 }
  /** How long a tree cube's edge is drawn in a fit, in pixels. */
  const drawn = (structure: ReturnType<typeof lay>, view = VIEW): number => {
    const fit = fitTree(structure, view.width, view.height)
    return (structure.edge * TREE_EDGE * view.height) / (2 * fit.viewHalf)
  }
  const tall = (rows: number) => lay(new Map([[composed.place, rows]]))

  it('never fits a short tree with huge cubes: a cube stays an icon beside its row', () => {
    // Two tiles and a row of code each, in a view 900px tall: fitted to the
    // whole, a cube would be drawn 93px with its rows 125px apart.
    const nodes = composeStructure([node(0, -1, 'place', 0, ['place'], 1), node(1, 0, 'a', 1, ['place', 'a'])], ['place'], null)
    const short = layoutCubes(nodes.nodes, nodes.place, new Map(), { ...options, codeRows: new Map([[1, 1], [2, 1]]) })
    expect(short.rows).toBe(5)
    expect(drawn(short)).toBeCloseTo(TREE_MAX_PX)
    // The hive alone, and the tree of the walk: the same bound.
    const alone = composeStructure([], [], [])
    expect(drawn(layoutCubes(alone.nodes, alone.place, new Map(), options))).toBeCloseTo(TREE_MAX_PX)
    expect(drawn(lay())).toBeLessThanOrEqual(TREE_MAX_PX + 1e-9)
  })

  it('never shrinks a tall tree to dots, and fits every tree between the two sizes', () => {
    expect(drawn(tall(400))).toBeCloseTo(TREE_MIN_PX)
    for (const rows of [0, 1, 4, 6, 9, 14, 20, 60, 400]) {
      const px = drawn(tall(rows))
      expect(px).toBeGreaterThanOrEqual(TREE_MIN_PX - 1e-9)
      expect(px).toBeLessThanOrEqual(TREE_MAX_PX + 1e-9)
    }
    // Between the two the whole tree is what is framed.
    // (thirty-six rows in a view 900px tall: a cube is drawn about 14.9px)
    expect(drawn(tall(27))).toBeGreaterThan(TREE_MIN_PX + 1)
    expect(drawn(tall(27))).toBeLessThan(TREE_MAX_PX - 1)
  })

  it('hangs every tree from its head, a little under the top of the view', () => {
    for (const structure of [lay(), tall(3), tall(400)]) {
      const fit = fitTree(structure, VIEW.width, VIEW.height)
      const head = structure.cubes[0]!.tree
      // The top of the view stands the margin over the middle of the head.
      expect(fit.target.y + fit.viewHalf).toBeCloseTo(head.y + head.size * TREE_MARGIN)
    }
  })

  it('stands the trunk a little in from the left, so the text of every row has the view to run across', () => {
    const aspect = VIEW.width / VIEW.height
    for (const structure of [lay(), tall(400)]) {
      const fit = fitTree(structure, VIEW.width, VIEW.height)
      const trunk = Math.max(...structure.cubes.map(cube => cube.tree.z))
      // Seen from the side -Z runs to the right: the left edge of the view is
      // the widest z it shows, the margin out from the trunk.
      expect(fit.target.z + fit.viewHalf * aspect).toBeCloseTo(trunk + structure.edge * TREE_EDGE * TREE_MARGIN)
    }
  })

  it('does not move for rows that arrive under a tree taller than the view', () => {
    const before = fitTree(tall(100), VIEW.width, VIEW.height)
    const after = fitTree(tall(140), VIEW.width, VIEW.height)
    expect(sameFit(before, after)).toBe(true)
    // A short tree filling in changes its fit by no more than the two sizes allow.
    const empty = fitTree(lay(), VIEW.width, VIEW.height)
    const filled = fitTree(tall(6), VIEW.width, VIEW.height)
    expect(filled.viewHalf / empty.viewHalf).toBeLessThanOrEqual(TREE_MAX_PX / TREE_MIN_PX + 1e-9)
  })

  it('does not measure a cube that a fold gathered away, and answers for an empty structure', () => {
    const folded = layoutCubes(composed.nodes, composed.place, seats, { ...options, folded: new Set([composed.place]) })
    const fit = fitTree(folded, VIEW.width, VIEW.height)
    expect(Number.isFinite(fit.viewHalf) && Number.isFinite(fit.target.y) && Number.isFinite(fit.target.z)).toBe(true)
    const nothing = fitTree(layoutCubes([], 0, new Map(), options), VIEW.width, VIEW.height)
    expect(nothing.target).toEqual({ x: 0, y: 0, z: 0 })
    expect(nothing.viewHalf).toBeGreaterThan(0)
  })
})

describe('sameFit — a camera that is already there is not moved again', () => {
  const fit = { target: { x: 12, y: -340.5, z: 88.25 }, viewHalf: 290.4 }

  it('takes a fit a hair off as the same fit', () => {
    expect(sameFit(fit, { target: { ...fit.target }, viewHalf: fit.viewHalf })).toBe(true)
    // Where a glide lands: a + (b - a), which is not always b to the last bit.
    const landed = (a: number, b: number): number => a + (b - a)
    const off = { target: { x: landed(0.1, 12), y: landed(7.3, -340.5), z: landed(-0.7, 88.25) }, viewHalf: landed(31.7, 290.4) }
    expect(sameFit(fit, off)).toBe(true)
    expect(sameFit(fit, { ...fit, viewHalf: fit.viewHalf * (1 + 1e-9) })).toBe(true)
  })

  it('tells a fit that moved from one that did not', () => {
    expect(sameFit(fit, { ...fit, viewHalf: fit.viewHalf * 1.001 })).toBe(false)
    expect(sameFit(fit, { ...fit, target: { ...fit.target, y: fit.target.y - 1 } })).toBe(false)
    expect(sameFit(fit, { ...fit, target: { ...fit.target, z: fit.target.z + 0.01 } })).toBe(false)
    expect(sameFit(fit, { ...fit, target: { ...fit.target, x: fit.target.x + 0.01 } })).toBe(false)
  })
})

describe('cubeFaceKey — a face drawn for a tile is that tile’s in the next build', () => {
  const composed = composeStructure(walked, here, null)
  const structure = layoutCubes(composed.nodes, composed.place, new Map(), options)
  const cube = (name: string) => structure.cubes.find(c => c.name === name)!

  it('is the same word for the same tile whatever number the build gave its cube', () => {
    // A ring walked deeper: b1 arrives, and c1 is numbered anew behind it.
    const grown = composeStructure([...walked, node(7, 2, 'b1', 2, [...here, 'b', 'b1'])], here, null)
    const more = layoutCubes(grown.nodes, grown.place, new Map(), options)
    const at = (name: string) => more.cubes.find(c => c.name === name)!
    expect(at('b1').id).toBe(cube('c1').id)
    expect(at('c1').id).not.toBe(cube('c1').id)
    // Every tile that stood keeps its word, so it keeps its face.
    for (const name of ['', 'hall', 'place', 'a', 'b', 'c', 'a1', 'a2', 'c1']) {
      expect(cubeFaceKey(at(name))).toBe(cubeFaceKey(cube(name)))
    }
    expect(structure.cubes.map(cubeFaceKey)).not.toContain(cubeFaceKey(at('b1')))
  })

  it('differs with what a face is drawn from: the path, the depth, the limb', () => {
    const a = cube('a')
    expect(cubeFaceKey({ ...a, segments: [...here, 'other'] })).not.toBe(cubeFaceKey(a))
    expect(cubeFaceKey({ ...a, depth: 2 })).not.toBe(cubeFaceKey(a))
    expect(cubeFaceKey({ ...a, hue: (a.hue ?? 0) + 1 })).not.toBe(cubeFaceKey(a))
    // A limb's colour turned (the page order changed): the liner is another colour.
    const turned = composeStructure(walked, here, [{ label: 'c', segments: [...here, 'c'] }, { label: 'a', segments: [...here, 'a'] }])
    const again = layoutCubes(turned.nodes, turned.place, new Map(), options)
    expect(cubeFaceKey(again.cubes.find(c => c.name === 'a')!)).not.toBe(cubeFaceKey(a))
    expect(new Set(structure.cubes.map(cubeFaceKey)).size).toBe(structure.cubes.length)
  })

  it('is nobody’s for a cube with no path, and the hive’s own for the hive', () => {
    expect(cubeFaceKey({ segments: null, depth: 1, hue: 0 })).toBeNull()
    expect(cubeFaceKey(cube(''))).not.toBeNull()
  })
})

describe('the shape — a hexagon tile turning into a cube', () => {
  it('ends as a unit square, three quads to a face', () => {
    const square = morphOutline(1)
    expect(square).toHaveLength(OUTLINE_POINTS)
    for (const p of square) expect(Math.max(Math.abs(p.x), Math.abs(p.y))).toBeCloseTo(0.5)
    expect(square).toEqual(squareOutline())
  })

  it('starts on the hexagon the tile was', () => {
    const radius = 1 / EDGE_PER_RADIUS
    const start = morphOutline(0)
    expect(start).toEqual(hexagonOutline(radius))
    // A point-top hexagon: corners at the circumradius, sides at the inradius.
    const reach = start.map(p => Math.hypot(p.x, p.y))
    expect(Math.max(...reach)).toBeCloseTo(radius)
    expect(Math.min(...reach)).toBeCloseTo(radius * Math.cos(Math.PI / 6))
    expect(start[4]!.x).toBeCloseTo(0)
    expect(start[4]!.y).toBeCloseTo(radius)
  })

  it('runs counter-clockwise the whole way, so no face turns inside out', () => {
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const points = morphOutline(t)
      let area = 0
      points.forEach((p, i) => { const q = points[(i + 1) % points.length]!; area += p.x * q.y - q.x * p.y })
      expect(area).toBeGreaterThan(0)
    }
  })

  it('a flat-top hexagon has a corner on the horizontal', () => {
    const flat = hexagonOutline(1, true)
    expect(Math.hypot(flat[1]!.x, flat[1]!.y)).toBeCloseTo(1)
    expect(flat[1]!.y).toBeCloseTo(0)
  })
})

describe('squareCover — the picture is cropped, never stretched', () => {
  it('shows a square picture whole', () => {
    expect(squareCover(1)).toEqual({ repeat: { u: 1, v: 1 }, offset: { u: 0, v: 0 } })
  })

  it('crops the sides of a wide picture and the ends of a tall one', () => {
    expect(squareCover(2)).toEqual({ repeat: { u: 0.5, v: 1 }, offset: { u: 0.25, v: 0 } })
    expect(squareCover(0.5)).toEqual({ repeat: { u: 1, v: 0.5 }, offset: { u: 0, v: 0.25 } })
  })

  it('takes a picture with no size as square', () => {
    expect(squareCover(Number.NaN).repeat).toEqual({ u: 1, v: 1 })
  })
})
