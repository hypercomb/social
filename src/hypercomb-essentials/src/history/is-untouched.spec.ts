// @vitest-environment jsdom
//
// history/is-untouched.spec.ts — ABSENCE IS NOT DOUBT.
//
// `/backup restore` skips its restore point, and the warning that none could
// be taken, on a hive that was never written: a new laptop has nothing to come
// back to (2026-12-23, found on a fresh hypercomb.io). Skipping a safety step
// is only right on a CERTAIN answer, so everything that merely looks empty —
// a folder that could not be read, older history that failed to move across, a
// remembered head whose folder is gone — must answer no.

import { beforeEach, describe, expect, it, vi } from 'vitest'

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

let root = new MemoryDirectory()
const store: Record<string, unknown> = {
  get hypercombRoot() { return root },
  get opfsRoot() { return root },
  getLayerPoolBytes: async (sig: string) => root.files.get(sig)?.bytes ?? null,
  getResourceLocal: async (sig: string) => root.files.get(sig)?.getFile() ?? null,
  writeLayerBytes: async (sig: string, bytes: ArrayBuffer) => {
    const file = await root.getFileHandle(sig, { create: true })
    file.bytes = new Uint8Array(bytes)
  },
}
const services = new Map<string, unknown>([['@hypercomb.social/Store', store]])
;(globalThis as Record<string, unknown>)['get'] = (key: string) => services.get(key)

const { HistoryService } = await import('./history.service.js')

const rootOf = (history: InstanceType<typeof HistoryService>) => history.sign({ explorerSegments: () => [] })

beforeEach(() => { root = new MemoryDirectory() })

describe('isUntouched', () => {
  it('a hive nothing was ever written to is untouched, and asking writes nothing', async () => {
    const history = new HistoryService()
    expect(await history.isUntouched(await rootOf(history))).toBe(true)
    expect([...root.dirs.keys(), ...root.files.keys()]).toEqual([])
  })

  it('one commit, and it is not — for this service and for a fresh one', async () => {
    const author = new HistoryService()
    const at = await rootOf(author)
    await author.commitLayer(at, { name: '', notes: ['n'] } as never)
    expect(await author.isUntouched(at)).toBe(false)
    expect(await new HistoryService().isUntouched(at)).toBe(false)
  })

  it('a remembered head whose folder is gone is a loss, not a blank', async () => {
    const author = new HistoryService()
    const at = await rootOf(author)
    await author.commitLayer(at, { name: '', notes: ['n'] } as never)
    root.dirs.delete(at)
    expect(await author.isUntouched(at)).toBe(false)
  })

  it('a folder that cannot be read answers no', async () => {
    const history = new HistoryService()
    const at = await rootOf(history)
    vi.spyOn(root, 'getDirectoryHandle').mockRejectedValue(new DOMException('busy', 'NoModificationAllowedError'))
    expect(await history.isUntouched(at)).toBe(false)
  })

  it('a store that is not ready answers no', async () => {
    const history = new HistoryService()
    const at = await rootOf(history)
    root = undefined as never
    expect(await history.isUntouched(at)).toBe(false)
  })
})
