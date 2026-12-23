// The entry a journal has open (D-51): made once by the first keep, whoever
// asks; a keep on its way lands where it was written; another opened never
// changes the one before it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const made = vi.hoisted(() => ({ calls: 0, hold: null as null | Promise<void> }))
vi.mock('./entry-create.js', () => ({
  liveEntryHive: () => ({ history: { sign: async () => 'x', currentLayerAt: async () => null }, store: {}, committer: {} }),
  createEntry: async ({ journal }: { journal: string[] }) => {
    const name = `entry-${++made.calls}`
    await made.hold
    return { ok: true, segments: [...journal, name], name }
  },
  keepBrought: async () => [],
}))
import { openEntries } from './entry-open.js'

const HOME = ['journal']
beforeEach(() => { made.calls = 0; made.hold = null; openEntries.forget() })
afterEach(() => openEntries.forget())

describe('the entry a journal has open', () => {
  it('is the journal itself until something is opened or kept', async () => {
    await openEntries.settle(HOME)
    expect(openEntries.at(HOME)).toMatchObject({ entry: HOME, fixed: false })
  })

  it('is made once, however many ask at the same moment', async () => {
    const opened = openEntries.at(HOME), told = vi.fn()
    openEntries.hears(HOME, { made: told })
    const both = await Promise.all([openEntries.make(opened), openEntries.make(opened)])
    expect(both).toEqual([['journal', 'entry-1'], ['journal', 'entry-1']])
    expect(await openEntries.make(opened)).toEqual(['journal', 'entry-1'])
    expect(made.calls).toBe(1)
    expect(told).toHaveBeenCalledTimes(1)
    expect(openEntries.homeOf(['journal', 'entry-1'])).toEqual(HOME)
  })

  it('leaves a keep on its way with the entry it was written for', async () => {
    let go = (): void => undefined
    made.hold = new Promise(done => { go = done })
    const first = openEntries.at(HOME), landing = openEntries.make(first)
    openEntries.turn(HOME, null)
    go()
    expect(await landing).toEqual(['journal', 'entry-1'])
    expect(openEntries.at(HOME).entry).toBeNull()
  })

  it('says it is leaving while the one before still stands', () => {
    openEntries.turn(HOME, ['journal', 'a'])
    const seen: unknown[] = []
    openEntries.hears(HOME, { leaving: () => seen.push(openEntries.at(HOME).entry), turned: () => seen.push(openEntries.at(HOME).entry) })
    openEntries.turn(HOME, ['journal', 'b'])
    expect(seen).toEqual([['journal', 'a'], ['journal', 'b']])
  })

  it('makes none at the root', async () => {
    expect(await openEntries.make(openEntries.at([]))).toBeNull()
    expect(made.calls).toBe(0)
  })
})
