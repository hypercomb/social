// games/solomon/hive/tower-store.fixtures.test.ts
//
// A store in memory for the Tower's records: pools of documents by meaning
// and sub-key, reached only when the spec says the store is ready, so a spec
// can hold hydration back and see what was written before it.

import type { DocumentStoreLike } from '../../../preferences/participant-document.js'

const KEY = (meaning: string, subKey?: string): string => `${meaning}|${subKey ?? ''}`

export class MemoryTowerStore {
  readonly docs = new Map<string, unknown>()
  readonly writes: { meaning: string; subKey: string | undefined; value: unknown }[] = []
  readonly #waiting: ((store: DocumentStoreLike) => void)[] = []
  #ready = false

  /** What a pool holds, as JSON. */
  holds(meaning: string, subKey?: string): unknown { return this.docs.get(KEY(meaning, subKey)) }
  /** Puts a document in a pool, as an earlier session left it. */
  put(meaning: string, value: unknown, subKey?: string): void { this.docs.set(KEY(meaning, subKey), value) }

  /** Hand this to `TowerRecords`: the store answers only once `open()` is called. */
  readonly whenStore = (ready: (store: DocumentStoreLike) => void): void => {
    if (this.#ready) ready(this.#store())
    else this.#waiting.push(ready)
  }

  /** The store is ready: every document waiting now reads its pool. */
  open(): void {
    this.#ready = true
    for (const ready of this.#waiting.splice(0)) ready(this.#store())
  }

  #store(): DocumentStoreLike {
    const pool = (meaning: string): FileSystemDirectoryHandle => ({ name: meaning }) as unknown as FileSystemDirectoryHandle
    return {
      openPool: async meaning => pool(meaning),
      getPool: async meaning => pool(meaning),
      getPoolDoc: async (handle, subKey) => {
        const value = this.docs.get(KEY(handle!.name, subKey))
        return value === undefined ? null : new TextEncoder().encode(JSON.stringify(value)).buffer as ArrayBuffer
      },
      putPoolDoc: async (handle, bytes, subKey) => {
        const value = JSON.parse(new TextDecoder().decode(bytes))
        this.docs.set(KEY(handle.name, subKey), value)
        this.writes.push({ meaning: handle.name, subKey, value })
        return 'written'
      },
    }
  }
}

/** Lets every pending promise and microtask run. */
export async function settle(): Promise<void> {
  for (let turn = 0; turn < 10; turn++) await new Promise(resolve => setTimeout(resolve, 0))
}
