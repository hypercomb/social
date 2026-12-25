// celebration/celebration-fake-hive.ts
//
// A HIVE IN MEMORY, for the celebration's specs: layers by route, bytes by
// their own hash, and a committer that writes a layer and names it under its
// parent. It keeps only what the celebration asks of a hive.

import { SignatureService } from '@hypercomb/core'
import type { CelebrationHive } from './celebration-store.js'

type Layer = Record<string, unknown>

export interface FakeHive extends CelebrationHive {
  readonly layers: Map<string, Layer>
  readonly bytes: Map<string, Blob>
  /** Routes that cannot be read just now. */
  readonly cold: Set<string>
  /** Stop the committer writing: a hive viewing its past. */
  frozen: boolean
}

const key = (segments: readonly string[]): string => segments.join('/')

/** jsdom's Blob has no `arrayBuffer()`; a FileReader reads it. */
const bytesOf = (blob: Blob): Promise<ArrayBuffer> => new Promise((done, fail) => {
  const reader = new FileReader()
  reader.onload = () => done(reader.result as ArrayBuffer)
  reader.onerror = () => fail(reader.error)
  reader.readAsArrayBuffer(blob)
})

export function fakeHive(): FakeHive {
  const layers = new Map<string, Layer>()
  const bytes = new Map<string, Blob>()
  const cold = new Set<string>()
  const write = (segments: readonly string[], layer: Layer): void => {
    if (hive.frozen) return
    layers.set(key(segments), { ...layers.get(key(segments)), ...layer })
    if (!segments.length) return
    const parent = key(segments.slice(0, -1))
    const held = layers.get(parent) ?? { name: segments[segments.length - 2] ?? '' }
    const children = Array.isArray(held['children']) ? held['children'] as string[] : []
    layers.set(parent, { ...held, children: children.includes(key(segments)) ? children : [...children, key(segments)] })
  }
  const hive: FakeHive = {
    layers, bytes, cold, frozen: false,
    history: {
      sign: async lineage => key(lineage.explorerSegments()),
      currentLayerAt: async (at, stats) => {
        if (cold.has(at)) { if (stats) stats.cold = true; return null }
        return layers.get(at) ?? null
      },
      // A child is named by its route here, so the same lookup answers both.
      getLayerBySig: async sig => layers.get(sig) ?? null,
    },
    store: {
      getResource: async sig => bytes.get(sig) ?? null,
      putResource: async blob => {
        const held = await bytesOf(blob)
        const sig = await SignatureService.sign(held)
        bytes.set(sig, { size: held.byteLength, type: blob.type, arrayBuffer: async () => held.slice(0) } as unknown as Blob)
        return sig
      },
    },
    committer: {
      update: async (segments, layer) => { write(segments, layer) },
      importTree: async updates => { for (const update of updates) write(update.segments, update.layer) },
    },
  }
  return hive
}
