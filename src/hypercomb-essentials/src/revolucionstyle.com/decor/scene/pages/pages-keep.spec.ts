// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { forgetStanding, keepReads, keepStanding, PAGES_STANDING_MEANING, readsKept, standingKept } from './pages-keep.js'

const settle = (): Promise<void> => new Promise(done => setTimeout(done, 0))

/** A store that holds records by name in one pool, as the hive's does. */
function store() {
  const docs = new Map<string, ArrayBuffer>(), pool = {}
  const made = {
    docs, broken: false,
    getPool: async (meaning: string) => meaning === PAGES_STANDING_MEANING ? pool : null,
    openPool: async (meaning: string) => meaning === PAGES_STANDING_MEANING && docs.size ? pool : null,
    getPoolDoc: async (_: object, name = '') => { if (made.broken) throw new Error('locked'); return docs.get(name) ?? null },
    putPoolDoc: async (_: object, bytes: ArrayBuffer, name = '') => { docs.set(name, bytes); return name },
  }
  ;(window as { ioc?: unknown }).ioc = { get: (key: string) => key === '@hypercomb.social/Store' ? made : undefined }
  return made
}
const kept = (at: ReturnType<typeof store>, name: string): unknown => JSON.parse(new TextDecoder().decode(at.docs.get(name)!))

beforeEach(() => forgetStanding())
afterEach(() => { delete (window as { ioc?: unknown }).ioc })

describe('whether a model may read what is typed', () => {
  it('is yes until it is stopped, and is kept beside the tabs as a record of its own', async () => {
    const at = store()
    expect(await readsKept()).toBe(true)
    keepReads(false); await settle()
    expect(await readsKept()).toBe(false)
    expect(kept(at, 'reads')).toEqual({ on: false })
    keepStanding({ add: 'app', show: 'mine' }); await settle()
    expect(kept(at, 'tabs')).toEqual({ add: 'app', show: 'mine' })
    expect(kept(at, 'reads'), 'neither is written over the other').toEqual({ on: false })
  })

  it('is read back the next time the journal is up', async () => {
    store()
    keepReads(false); await settle()
    forgetStanding()
    expect(await readsKept()).toBe(false)
    keepReads(true); await settle()
    forgetStanding()
    expect(await readsKept()).toBe(true)
  })

  it('is no where the choice cannot be read, for it may have been to stop', async () => {
    const at = store()
    keepReads(true); await settle()
    forgetStanding()
    at.broken = true
    expect(await readsKept()).toBe(false)
    expect(await standingKept(), 'the tabs open as the first time').toEqual({ add: 'chat', show: 'all' })
    at.broken = false
    expect(await readsKept(), 'and is read again once it can be').toBe(true)
  })

  it('is held in the page where there is no store', async () => {
    expect(await readsKept()).toBe(true)
    keepReads(false)
    expect(await readsKept()).toBe(false)
  })
})
