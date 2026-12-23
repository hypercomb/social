// scripts/journal-harness/scene-walk.ts
//
// READING A 3D TREE FROM OUTSIDE, without the library.
//
// The harness never imports `@pixi/3d`: it is handed the node an artifact
// hangs from and reads it by the shape the library gives its nodes today.
// Everything that depends on that shape is in this file, as pure functions
// over a node-shaped object, so a spec can hold each one to a tree made by
// hand (scene-walk.spec.ts) and the page only calls them.
//
// The fields read, all from `@pixi/3d` 0.1 and Pixi 8:
//   node.children, node.visible
//   node.geometry.indices (a typed array), node.geometry.vertexCount
//   node.material._textures[].source.{uid, pixelWidth, pixelHeight,
//                                     autoGenerateMipmaps, mipLevelCount}
//   node.setParticleAt (a particle cloud), node.blendMode (how it is blended)
//
// A FIELD THAT IS NOT THERE READS AS NOTHING, never as a guess: no triangles,
// no texture, not smoke. `countsUnread` (measures.ts) is what notices a scene
// that came up and weighs nothing, and the driver reports it as a problem, so
// a renamed field cannot pass a budget quietly.
//
// No import but types: this file runs in the page and in Node.

import type { ArtifactTally } from './wire.js'

export interface TextureLike {
  source?: {
    uid?: number
    pixelWidth?: number
    pixelHeight?: number
    autoGenerateMipmaps?: boolean
    mipLevelCount?: number
  } | null
}

/** What a node of the 3D tree looks like from outside. */
export interface NodeLike {
  children?: readonly NodeLike[] | null
  visible?: boolean
  geometry?: { indices?: ArrayLike<number> | null; vertexCount?: number } | null
  material?: { _textures?: readonly (TextureLike | null)[] | null } | null
  setParticleAt?: unknown
  blendMode?: unknown
}

/** Every node under and including `node`, parents first. */
export function walk(node: NodeLike | null | undefined, visit: (node: NodeLike) => void): void {
  if (!node) return
  visit(node)
  for (const child of node.children ?? []) walk(child, visit)
}

/** A particle cloud: the one kind of node particles are written into. */
export const isParticleCloud = (node: unknown): boolean =>
  typeof (node as NodeLike | null | undefined)?.setParticleAt === 'function'

/** The blends that add light to what is behind them. */
const GLOWS: readonly unknown[] = ['add', 'screen']

/**
 * A particle cloud that is drawn OVER the scene, as smoke, dust and steam
 * are: one whose blend covers or darkens (`normal`, `multiply`). A cloud that
 * adds light (`add`, `screen`) is a glow, not this. A cloud that does not say
 * how it is blended is not counted either way: it answers false.
 */
export const isCoveringCloud = (node: unknown): boolean => {
  if (!isParticleCloud(node)) return false
  const blend = (node as NodeLike).blendMode
  return typeof blend === 'string' && !GLOWS.includes(blend)
}

/**
 * Put out of sight every node under `root` that `matches` and is in sight,
 * and answer the nodes it hid, so they can be shown again.
 */
export function hideWhere(root: unknown, matches: (node: unknown) => boolean): NodeLike[] {
  const hidden: NodeLike[] = []
  walk(root as NodeLike | null | undefined, node => {
    if (node.visible === false || !matches(node)) return
    node.visible = false
    hidden.push(node)
  })
  return hidden
}

/** Show again what `hideWhere` hid. A node that has been let go since may
 *  refuse; it is no longer anyone's to show. */
export function showAgain(hidden: readonly NodeLike[]): void {
  for (const node of hidden) {
    try { node.visible = true } catch { /* already let go */ }
  }
}

/**
 * One artifact's raw tally: every mesh under its node (anything with a
 * geometry) with its index and vertex counts, and every texture source its
 * materials wear, each once.
 */
export function tallyOf(name: string, makeMs: number, root: unknown): ArtifactTally {
  const meshes: { indices: number; vertices: number }[] = []
  const textures = new Map<number, ArtifactTally['textures'][number]>()
  walk(root as NodeLike | null | undefined, node => {
    if (!node.geometry) return
    meshes.push({ indices: node.geometry.indices?.length ?? 0, vertices: node.geometry.vertexCount ?? 0 })
    for (const texture of node.material?._textures ?? []) {
      const source = texture?.source
      if (!source || typeof source.uid !== 'number') continue
      textures.set(source.uid, {
        id: source.uid,
        width: source.pixelWidth ?? 0,
        height: source.pixelHeight ?? 0,
        mipmapped: !!source.autoGenerateMipmaps || (source.mipLevelCount ?? 1) > 1,
      })
    }
  })
  return { name, makeMs, meshes, textures: [...textures.values()] }
}
