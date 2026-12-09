// @vitest-environment jsdom
//
// history/seal-fresh-tab-wrapped-child.spec.ts — A FRESH TAB SEALS THE SAME
// TREE AS THE TAB THAT WROTE IT.
//
// A commit wraps each child in a metadata incidence (`{meta:1, layer,
// relation:'children', slot}`), so a parent's children slot names envelopes,
// never bare layers. The seal asks whether that hint is a marker in the
// child's bag by first unwrapping it to the layer it names. It used to unwrap
// through a map filled only when the envelope's own bytes were read; the grid
// fills the parsed cache from the parent's children manifest keyed by the SLOT
// ENTRY (show-cell's manifest seed), and a parsed-cache hit never reads bytes.
// A fresh tab that had drawn the parent therefore saw the envelope sig, found
// it in no bag, honoured it as an off-lineage pin, and shipped the child the
// parent named at its last commit instead of the child's own head
// (/protocol/simple, 2026-12-06: a reloaded tab sealed the pre-replant pages).

import { describe, expect, it, vi } from 'vitest'

vi.hoisted(() => {
  ;(globalThis as Record<string, unknown>)['get'] = () => undefined
  ;(window as unknown as { ioc: unknown }).ioc = {
    register: () => {}, get: () => undefined, whenReady: () => {},
  }
})

class MemoryFile {
  readonly kind = 'file'
  bytes = new Uint8Array()
  constructor(readonly name: string) {}
  async getFile(): Promise<File> {
    const exact = this.bytes.slice().buffer
    return Object.assign(new Blob([exact]), {
      name: this.name, lastModified: 1,
      arrayBuffer: async () => exact,
      text: async () => new TextDecoder().decode(exact),
    }) as File
  }
  async createWritable() {
    return {
      write: async (value: ArrayBuffer | Uint8Array | string) => {
        this.bytes = typeof value === 'string' ? new TextEncoder().encode(value) : new Uint8Array(value)
      },
      close: async () => {},
      abort: async () => {},
    }
  }
}

class MemoryDirectory {
  readonly kind = 'directory'
  readonly files = new Map<string, MemoryFile>()
  readonly dirs = new Map<string, MemoryDirectory>()
  constructor(readonly name = '') {}
  async getFileHandle(name: string, options: { create?: boolean } = {}) {
    let file = this.files.get(name)
    if (!file) {
      if (!options.create) throw new DOMException('File absent', 'NotFoundError')
      this.files.set(name, file = new MemoryFile(name))
    }
    return file
  }
  async getDirectoryHandle(name: string, options: { create?: boolean } = {}) {
    let directory = this.dirs.get(name)
    if (!directory) {
      if (!options.create) throw new DOMException('Directory absent', 'NotFoundError')
      this.dirs.set(name, directory = new MemoryDirectory(name))
    }
    return directory
  }
  async removeEntry(name: string) {
    if (!this.files.delete(name) && !this.dirs.delete(name)) throw new DOMException('Absent', 'NotFoundError')
  }
  async *entries() {
    for (const entry of [...this.files]) yield entry
    for (const entry of [...this.dirs]) yield entry
  }
}

const root = new MemoryDirectory()
const store = {
  hypercombRoot: root, opfsRoot: root,
  getLayerPoolBytes: async (sig: string) => root.files.get(sig)?.bytes ?? null,
  getResourceLocal: async (sig: string) => root.files.get(sig)?.getFile() ?? null,
  writeLayerBytes: async (sig: string, bytes: ArrayBuffer) => {
    const file = await root.getFileHandle(sig, { create: true })
    file.bytes = new Uint8Array(bytes)
  },
  putResource: async (blob: Blob) => {
    const bytes = new Uint8Array(await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader()
      reader.onerror = () => reject(reader.error)
      reader.onload = () => resolve(reader.result as ArrayBuffer)
      reader.readAsArrayBuffer(blob)
    }))
    const { SignatureService } = await import('@hypercomb/core')
    const sig = await SignatureService.sign(bytes.buffer as ArrayBuffer)
    const file = await root.getFileHandle(sig, { create: true })
    file.bytes = bytes
    return sig
  },
  fetchLayerFromHost: async () => null,
}
const services = new Map<string, unknown>([['@hypercomb.social/Store', store]])
;(globalThis as Record<string, unknown>)['get'] = (key: string) => services.get(key)

const { HistoryService } = await import('./history.service.js')
const { isMetaEnvelope } = await import('@hypercomb/core')

/** /site names its child /site/page at the page's FIRST version; the page
 *  then advances on its own (a leaf-only commit, the parent untouched). */
const staleParent = async (site: string) => {
  const author = new HistoryService()
  const pageLoc = await author.sign({ explorerSegments: () => [site, 'page'] })
  const first = await author.commitLayer(pageLoc, { name: 'page', notes: ['first'] } as never)
  const siteLoc = await author.sign({ explorerSegments: () => [site] })
  await author.commitLayer(siteLoc, { name: site, children: [first] } as never)
  const second = await author.commitLayer(pageLoc, { name: 'page', notes: ['second'] } as never)
  const parent = await author.currentLayerAt(siteLoc)
  const slot = String((parent?.children as string[])[0])
  const firstLayer = await author.getLayerBySig(first)
  const secondLayer = await author.getLayerBySig(second)
  return { slot, first, second, firstLayer, secondLayer }
}

/** The layer the sealed /<site> carries for its one child. */
const sealedChild = async (history: InstanceType<typeof HistoryService>, site: string) => {
  const sealed = await history.sealSubtree([site])
  expect(sealed).toMatch(/^[a-f0-9]{64}$/)
  const top = await history.getLayerBySig(sealed!)
  return history.getLayerBySig(String((top?.children as string[])[0]))
}

describe('sealSubtree in a fresh tab that has drawn the parent', () => {
  it('the parent names its child through a children incidence (the premise)', async () => {
    const { slot, first } = await staleParent('premise')
    expect(slot).not.toBe(first)
    const bytes = await store.getLayerPoolBytes(slot)
    const envelope = JSON.parse(new TextDecoder().decode(bytes!))
    expect(isMetaEnvelope(envelope)).toBe(true)
    expect(envelope.layer).toBe(first)
  })

  it('a fresh tab that never drew the parent carries the child\'s own head', async () => {
    const { secondLayer } = await staleParent('cold')
    expect(await sealedChild(new HistoryService(), 'cold')).toEqual(secondLayer)
  })

  it('a fresh tab whose grid seeded the slot entry from the manifest still carries the child\'s own head', async () => {
    const { slot, firstLayer, secondLayer } = await staleParent('drawn')
    const fresh = new HistoryService()
    // What show-cell does with the parent's children manifest on a draw:
    // the inlined child layer, keyed by the SLOT ENTRY (the envelope sig).
    fresh.seedParsedLayer(slot, firstLayer as never)
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    const child = await sealedChild(fresh, 'drawn')
    const honoured = info.mock.calls.filter(c => String(c[0]).includes('off-lineage hint honored'))
    info.mockRestore()
    expect(honoured).toEqual([])
    expect(child).toEqual(secondLayer)
    expect(child).not.toEqual(firstLayer)
  })

  it('a hint the child\'s bag never held is still honoured when the parent was drawn', async () => {
    // The real off-lineage case must survive the fix: a parent that names a
    // generation its child location never headed at keeps that generation.
    const author = new HistoryService()
    const pageLoc = await author.sign({ explorerSegments: () => ['pinned', 'page'] })
    await author.commitLayer(pageLoc, { name: 'page', notes: ['location'] } as never)
    const elsewhere = await author.sign({ explorerSegments: () => ['elsewhere', 'page'] })
    const minted = await author.commitLayer(elsewhere, { name: 'page', notes: ['minted'] } as never)
    const siteLoc = await author.sign({ explorerSegments: () => ['pinned'] })
    await author.commitLayer(siteLoc, { name: 'pinned', children: [minted] } as never)
    const slot = String(((await author.currentLayerAt(siteLoc))?.children as string[])[0])
    const mintedLayer = await author.getLayerBySig(minted)

    const fresh = new HistoryService()
    fresh.seedParsedLayer(slot, mintedLayer as never)
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    const child = await sealedChild(fresh, 'pinned')
    info.mockRestore()
    expect(child).toEqual(mintedLayer)
  })
})
