// revolucionstyle.com/journal/flat/flat-journal.drone.spec.ts
//
// The flat journal's bee: it registers itself, wakes on `journal:page` alone,
// and answers each ask once, opening the page on the tile the ask names.

import { describe, expect, it, vi } from 'vitest'
import { EffectBus } from '@hypercomb/core'

const registered = new Map<string, unknown>()
;(window as unknown as { ioc: unknown }).ioc = {
  register: (key: string, value: unknown) => { registered.set(key, value) },
  get: () => undefined,
}

const { FlatJournalDrone, FLAT_JOURNAL_EFFECT } = await import('./flat-journal.drone.js')

describe('the flat journal\'s bee', () => {
  it('registers itself and sleeps until `journal:page` is said', () => {
    expect(registered.get('@revolucionstyle.com/FlatJournalDrone')).toBeInstanceOf(FlatJournalDrone)
    const drone = registered.get('@revolucionstyle.com/FlatJournalDrone') as InstanceType<typeof FlatJournalDrone>
    expect(drone.wakesOn).toEqual([FLAT_JOURNAL_EFFECT])
  })

  it('opens the page on the tile asked, once for each ask', () => {
    const drone = new FlatJournalDrone()
    const open = vi.fn()
    drone.page = { open } as never
    EffectBus.emit(FLAT_JOURNAL_EFFECT, { word: 'page', segments: ['cigars', 'friday'], rest: '', at: 90_001 })
    EffectBus.emit(FLAT_JOURNAL_EFFECT, { word: 'page', segments: ['cigars', 'friday'], rest: '', at: 90_001 })
    expect(open).toHaveBeenCalledOnce()
    expect(open).toHaveBeenCalledWith(['cigars', 'friday'])
    EffectBus.emit(FLAT_JOURNAL_EFFECT, { word: 'page', segments: ['cigars'], rest: '', at: 90_002 })
    expect(open).toHaveBeenLastCalledWith(['cigars'])
    EffectBus.emit(FLAT_JOURNAL_EFFECT, { word: 'page', segments: [], rest: '' })
    expect(open).toHaveBeenCalledTimes(2)
  })
})
