// @vitest-environment node
//
// scripts/journal-harness/scene-walk.spec.ts
//
// Reading a 3D tree from outside, held to trees made by hand: what a
// smoke-off still hides, and what an artifact weighs. The trees have the
// shape `@pixi/3d` gives its nodes today (scene-walk.ts names the fields);
// the library itself is not loaded.

import { describe, expect, it } from 'vitest'
import { countsUnread, staticCounts } from './measures.js'
import {
  hideWhere, isCoveringCloud, isParticleCloud, showAgain, tallyOf, walk, type NodeLike, type TextureLike,
} from './scene-walk.js'

const setParticleAt = (): void => {}

/** A particle cloud, as `ParticleContainer3D` is seen from outside: it can be
 *  written into, says how it is blended, and is a mesh of its own. */
const cloud = (blendMode: unknown, capacity: number): NodeLike => ({
  visible: true,
  setParticleAt,
  blendMode,
  geometry: { indices: new Uint16Array(capacity * 6), vertexCount: capacity * 4 },
  material: { _textures: [] },
})

const source = (uid: number, size: number, over: Partial<NonNullable<TextureLike['source']>> = {}): TextureLike =>
  ({ source: { uid, pixelWidth: size, pixelHeight: size, autoGenerateMipmaps: false, mipLevelCount: 1, ...over } })

/** The cigar as it stands today: a body, the ember's glow (one particle,
 *  added light) and the plume (drawn over), under one node. */
function cigar(): { root: NodeLike; body: NodeLike; halo: NodeLike; plume: NodeLike } {
  const leaf = source(11, 1024, { autoGenerateMipmaps: true })
  const body: NodeLike = {
    visible: true,
    geometry: { indices: new Uint32Array(3 * 1000), vertexCount: 600 },
    material: { _textures: [leaf, null, source(12, 512)] },
    children: [{ visible: true, geometry: { indices: new Uint16Array(3 * 20), vertexCount: 40 }, material: { _textures: [leaf] } }],
  }
  const halo = cloud('add', 1)
  const plume = cloud('normal', 64)
  const root: NodeLike = { visible: true, children: [{ visible: true, children: [body] }, halo, plume] }
  return { root, body, halo, plume }
}

describe('walking a tree', () => {
  it('visits every node once, parents first', () => {
    const { root, body, halo, plume } = cigar()
    const seen: NodeLike[] = []
    walk(root, node => seen.push(node))
    expect(seen.length).toBe(6)
    expect(seen[0]).toBe(root)
    expect(seen.indexOf(body)).toBeLessThan(seen.indexOf(body.children![0]!))
    expect(seen).toContain(halo)
    expect(seen).toContain(plume)
  })

  it('walks nothing from nothing', () => {
    const seen: NodeLike[] = []
    walk(null, node => seen.push(node))
    walk(undefined, node => seen.push(node))
    expect(seen).toEqual([])
  })
})

describe('what is smoke', () => {
  it('knows a particle cloud by the one thing only a cloud does', () => {
    expect(isParticleCloud(cloud('normal', 4))).toBe(true)
    expect(isParticleCloud(cigar().body)).toBe(false)
    expect(isParticleCloud({ setParticleAt: 'not a function' })).toBe(false)
    expect(isParticleCloud(null)).toBe(false)
  })

  it('counts a cloud drawn over the scene as smoke, and a cloud that adds light as not', () => {
    expect(isCoveringCloud(cloud('normal', 64))).toBe(true)
    expect(isCoveringCloud(cloud('multiply', 64))).toBe(true)
    // The ember's glow, and its like.
    expect(isCoveringCloud(cloud('add', 1))).toBe(false)
    expect(isCoveringCloud(cloud('screen', 1))).toBe(false)
  })

  it('does not guess about a cloud that does not say how it is blended, or a mesh that is no cloud', () => {
    expect(isCoveringCloud(cloud(undefined, 64))).toBe(false)
    expect(isCoveringCloud(cloud(3, 64))).toBe(false)
    expect(isCoveringCloud({ visible: true, blendMode: 'normal', geometry: { indices: new Uint16Array(6) } })).toBe(false)
  })
})

describe('a smoke-off still of the cigar', () => {
  it('hides the plume and nothing else: the ember\'s glow stays', () => {
    const { root, body, halo, plume } = cigar()
    const hidden = hideWhere(root, isCoveringCloud)
    expect(hidden).toEqual([plume])
    expect(plume.visible).toBe(false)
    expect(halo.visible).toBe(true)
    expect(body.visible).toBe(true)
  })

  it('hiding every particle cloud would take the glow too: that is what the rule is for', () => {
    const { root, halo, plume } = cigar()
    expect(hideWhere(root, isParticleCloud)).toEqual([halo, plume])
  })

  it('counts only what it put out of sight, and puts back only that', () => {
    const { root, plume } = cigar()
    const other = cloud('normal', 8)
    other.visible = false
    root.children = [...root.children!, other]
    const hidden = hideWhere(root, isCoveringCloud)
    expect(hidden).toEqual([plume])
    showAgain(hidden)
    expect(plume.visible).toBe(true)
    // Out of sight before, out of sight after.
    expect(other.visible).toBe(false)
  })

  it('finds nothing to hide on an artifact with no smoke', () => {
    const { body } = cigar()
    expect(hideWhere(body, isCoveringCloud)).toEqual([])
    expect(hideWhere(null, isCoveringCloud)).toEqual([])
  })

  it('lets go of a node that refuses to be shown again', () => {
    const gone = { setParticleAt, blendMode: 'normal', get visible() { return false }, set visible(_: boolean) { throw new Error('destroyed') } }
    const kept = cloud('normal', 4)
    kept.visible = false
    expect(() => showAgain([gone as NodeLike, kept])).not.toThrow()
    expect(kept.visible).toBe(true)
  })
})

describe('what an artifact weighs', () => {
  it('reads every mesh under the node, and every texture source once', () => {
    const tally = tallyOf('cigar', 42, cigar().root)
    expect(tally.name).toBe('cigar')
    expect(tally.makeMs).toBe(42)
    // The body, its child, the glow and the plume each draw.
    expect(tally.meshes).toEqual([
      { indices: 3000, vertices: 600 },
      { indices: 60, vertices: 40 },
      { indices: 6, vertices: 4 },
      { indices: 384, vertices: 256 },
    ])
    // The leaf is worn twice and counted once; the empty slot is skipped.
    expect(tally.textures).toEqual([
      { id: 11, width: 1024, height: 1024, mipmapped: true },
      { id: 12, width: 512, height: 512, mipmapped: false },
    ])
    const counts = staticCounts(tally)
    expect(counts.triangles).toBe(1000 + 20 + 2 + 128)
    expect(counts.textureMegabytes).toBeCloseTo(4 * 4 / 3 + 1, 6)
  })

  it('takes a texture with mip levels of its own as mipmapped', () => {
    const node: NodeLike = { geometry: { indices: new Uint16Array(3) }, material: { _textures: [source(5, 256, { mipLevelCount: 9 })] } }
    expect(tallyOf('seal', 1, node).textures[0]!.mipmapped).toBe(true)
  })

  it('reads an unindexed mesh by its vertices', () => {
    const node: NodeLike = { geometry: { indices: null, vertexCount: 9 } }
    expect(tallyOf('seal', 1, node).meshes).toEqual([{ indices: 0, vertices: 9 }])
    expect(staticCounts(tallyOf('seal', 1, node)).triangles).toBe(3)
  })

  it('reads a renamed field as nothing, never as a guess, and the scene is then told as unread', () => {
    // The same cigar, as a library that renamed its fields would hand it over.
    const renamed: unknown = {
      children: [
        { geometry: { indexBuffer: new Uint32Array(3000), vertices: 600 }, material: { textures: [source(11, 1024)] } },
        { geometry: { indexBuffer: new Uint16Array(384), vertices: 256 }, material: { textures: [] }, setParticleAt, blendMode: 'normal' },
      ],
    }
    const tally = tallyOf('cigar', 42, renamed)
    expect(tally.meshes).toEqual([{ indices: 0, vertices: 0 }, { indices: 0, vertices: 0 }])
    expect(tally.textures).toEqual([])
    // Inside every budget, and so not to be believed: the driver reports these.
    expect(staticCounts(tally).triangles).toBe(0)
    expect(countsUnread([tally])).toEqual(['cigar has 2 meshes and no triangle', 'the scene has 2 meshes and no texture'])
  })

  it('weighs nothing for an artifact with no node', () => {
    expect(tallyOf('seal', 3, null)).toEqual({ name: 'seal', makeMs: 3, meshes: [], textures: [] })
  })
})
