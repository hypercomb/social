import { afterEach, expect, it, vi } from 'vitest'
import { EffectBus } from '@hypercomb/core'
import { removeTilesAt } from './remove-tiles.js'

vi.mock('../history/layer-placement.js', () => ({
  resolveCurrentLayer: async () => ({ children: ['display', 'other', 'cold'] }),
}))

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('matches a display name by address and retains quiet mode and sibling sigs', async () => {
  const commitChildrenDeltas = vi.fn(async () => 'landed')
  const emit = vi.spyOn(EffectBus, 'emit').mockImplementation(() => undefined)
  const services = {
    commitChildrenDeltas,
    getLayerBySig: async (sig: string) => sig === 'cold' ? null : { name: sig === 'display' ? 'Big_Ideas' : 'Elsewhere' },
  }
  vi.stubGlobal('get', () => services)
  expect(await removeTilesAt(['home'], ['big-ideas'], { quiet: true })).toBe(true)
  expect(commitChildrenDeltas).toHaveBeenCalledWith(['home'], { removes: [{ sig: 'display', label: 'Big_Ideas' }] })
  expect(emit).toHaveBeenCalledWith('cell:removed', { cell: 'big-ideas', segments: ['home'], viaUpdate: true, quiet: true })
  expect(await removeTilesAt(['home'], ['absent'])).toBe(false)
  expect(commitChildrenDeltas).toHaveBeenCalledTimes(1)
})
