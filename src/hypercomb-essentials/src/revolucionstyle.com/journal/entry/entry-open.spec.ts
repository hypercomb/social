// The entry a journal has open (D-51): made once by the first keep, whoever
// asks; a keep on its way lands where it was written; another opened never
// changes the one before it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const made = vi.hoisted(() => ({ calls: 0, hold: null as null | Promise<void>, when: [] as unknown[] }))
vi.mock('./entry-create.js', () => ({
  liveEntryHive: () => ({ history: { sign: async () => 'x', currentLayerAt: async () => null }, store: {}, committer: {} }),
  createEntry: async ({ journal, when }: { journal: string[]; when?: number }) => {
    made.when.push(when)
    const name = `entry-${++made.calls}`
    await made.hold
    return { ok: true, segments: [...journal, name], name }
  },
  keepBrought: async () => [],
}))
import { openEntries } from './entry-open.js'

const HOME = ['journal']
beforeEach(() => { made.calls = 0; made.hold = null; made.when = []; openEntries.forget() })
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

  it('is kept with the second it was begun, not the one it was kept at', async () => {
    vi.useFakeTimers()
    try {
      vi.setSystemTime(1_700_000_000_400)
      const opened = openEntries.at(HOME), begun = openEntries.begun(opened)
      expect(begun).toBe(1_700_000_000)
      vi.setSystemTime(1_700_000_090_000)
      expect(openEntries.begun(opened)).toBe(begun)
      await openEntries.make(opened)
      expect(made.when).toEqual([begun])
      expect(openEntries.begun(opened), 'and says the same while it is read back').toBe(begun)
      openEntries.turn(HOME, null)
      expect(openEntries.begun(openEntries.at(HOME)), 'the next one has its own').toBe(1_700_000_090)
      openEntries.turn(HOME, ['journal', 'older'])
      expect(openEntries.begun(openEntries.at(HOME)), 'a kept one says its own').toBeNull()
    } finally { vi.useRealTimers() }
  })

  it('gives a page written before entries were no second of this opening, until something is told of it', async () => {
    vi.useFakeTimers()
    try {
      vi.setSystemTime(1_700_000_000_000)
      const opened = openEntries.at(HOME)
      openEntries.written(opened)
      expect(openEntries.begun(opened, true), 'its words alone').toBeNull()
      expect(openEntries.begun(opened), 'told of now').toBe(1_700_000_000)
      expect(openEntries.begun(opened, true), 'and the same from then on').toBe(1_700_000_000)
      openEntries.turn(HOME, null)
      expect(openEntries.begun(openEntries.at(HOME), true), 'a new page begins with its first words').toBe(1_700_000_000)
    } finally { vi.useRealTimers() }
  })

  it('makes none at the root', async () => {
    expect(await openEntries.make(openEntries.at([]))).toBeNull()
    expect(made.calls).toBe(0)
  })
})
