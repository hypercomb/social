// A visitor's entries never reach the tree (D-51): the site they read stands
// as a preview, and only what they wrote themselves can change.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { overVisitorsDesk, visitorDesk } from './visitor-desk.js'

const hive = () => ({
  history: {
    sign: async (at: { explorerSegments: () => readonly string[] }) => `sig:${at.explorerSegments().join('/')}`,
    currentLayerAt: vi.fn(async (sig: string) => sig === 'sig:journal/theirs' ? { name: 'theirs', journal: ['a'] } : null),
  },
  store: { putResource: vi.fn() },
  committer: { importTree: vi.fn(async (_: { segments: readonly string[]; layer: Record<string, unknown> }[]) => undefined), update: vi.fn(async (_at: readonly string[], _layer: Record<string, unknown>) => 'x') },
})
const at = async (from: ReturnType<typeof hive>, segments: string[]) => from.history.currentLayerAt(await from.history.sign({ explorerSegments: () => segments }))

beforeEach(() => visitorDesk.forget())

describe('a visitor\'s desk', () => {
  it('is no desk at all on any other shell', () => {
    const own = hive()
    expect(overVisitorsDesk(own, false)).toBe(own)
  })

  it('holds a new entry and its changes, and commits nothing', async () => {
    const site = hive(), desk = overVisitorsDesk(site, true)
    await desk.committer.importTree([{ segments: ['journal', 'mine'], layer: { name: 'mine', journal: ['b'] } }])
    await desk.committer.update(['journal', 'mine'], { journal: ['c'] })
    expect(await at(desk, ['journal', 'mine'])).toEqual({ name: 'mine', journal: ['c'] })
    expect(visitorDesk.under(['journal']).map(one => one.at)).toEqual([['journal', 'mine']])
    expect(site.committer.importTree).not.toHaveBeenCalled()
    expect(site.committer.update).not.toHaveBeenCalled()
  })

  it('leaves the site\'s own entry as it is', async () => {
    const site = hive(), desk = overVisitorsDesk(site, true)
    await desk.committer.update(['journal', 'theirs'], { journal: ['z'] })
    expect(await at(desk, ['journal', 'theirs'])).toEqual({ name: 'theirs', journal: ['a'] })
    expect(visitorDesk.under(['journal'])).toEqual([])
    expect(site.committer.update).not.toHaveBeenCalled()
  })

  it('takes one off and puts it back whole', async () => {
    const desk = overVisitorsDesk(hive(), true)
    await desk.committer.importTree([{ segments: ['journal', 'mine'], layer: { name: 'mine', journal: ['b'] } }])
    const gone = visitorDesk.take(['journal', 'mine'])!
    expect(await at(desk, ['journal', 'mine'])).toBeNull()
    visitorDesk.put(gone)
    expect(await at(desk, ['journal', 'mine'])).toEqual({ name: 'mine', journal: ['b'] })
  })
})
