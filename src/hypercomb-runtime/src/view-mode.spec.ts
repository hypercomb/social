// hypercomb-runtime/src/view-mode.spec.ts — the view mode, in the runtime.
//
// The service moved down from hypercomb-shared/core (2026-12-09, the cigar
// journal build's W1-18) so the minimal host, which never loads shared, has
// it: every queen and view drone resolves it, and without it no view opened on
// a door. What it answers is unchanged. Two things moved with it on purpose:
// the journal's scene is a full-surface view, and the mode is never written to
// the browser (writing the hexagons, the default, restored exactly what
// writing nothing does).

// ioc.web first, as every host loads it: it installs window.ioc and the bare
// register() the module registers through at module scope.
import './ioc.web'
import { beforeEach, describe, expect, it } from 'vitest'
import { VIEW_MODE_KEY, ViewModeService, isTransientMode } from './view-mode'

const STORAGE_KEY = 'hc:view-mode'

describe('the view mode in the runtime', () => {
  beforeEach(() => { localStorage.clear() })

  it('registers one service at import, under the key the shells and modules have always asked for', () => {
    expect(VIEW_MODE_KEY).toBe('@hypercomb.social/ViewMode')
    const service = window.ioc.get(VIEW_MODE_KEY)
    expect(service).toBeInstanceOf(ViewModeService)
    expect(window.ioc.get(VIEW_MODE_KEY)).toBe(service)
  })

  it('the journal takes the whole surface, beside the views that always did', () => {
    for (const view of ['journal', 'website', 'lounge', 'cubes', 'recipe', 'catalogue', 'scroller', 'document']) {
      expect(isTransientMode(view), view).toBe(true)
    }
    expect(isTransientMode('hexagons')).toBe(false)
  })

  it('boots on the hexagons when nothing was kept', () => {
    const vm = new ViewModeService()
    expect(vm.mode).toBe('hexagons')
    expect(vm.previous).toBe('hexagons')
    expect(vm.is('hexagons')).toBe(true)
  })

  it('never boots into a view that covers the canvas, the journal included', () => {
    for (const view of ['journal', 'website', 'home', 'lounge']) {
      localStorage.setItem(STORAGE_KEY, view)
      expect(new ViewModeService().mode, view).toBe('hexagons')
    }
  })

  it('still reads a ground an older build kept', () => {
    localStorage.setItem(STORAGE_KEY, '  hexagons  ')
    expect(new ViewModeService().mode).toBe('hexagons')
    localStorage.setItem(STORAGE_KEY, 'pools')
    expect(new ViewModeService().mode).toBe('pools')
  })

  it('says each change once, with the view it came from', () => {
    const vm = new ViewModeService()
    const heard: unknown[] = []
    vm.addEventListener('change', event => heard.push((event as CustomEvent).detail))
    vm.setMode('journal')
    vm.setMode('journal')
    vm.setMode(' hexagons ')
    expect(heard).toEqual([
      { mode: 'journal', previous: 'hexagons' },
      { mode: 'hexagons', previous: 'journal' },
    ])
    expect(vm.mode).toBe('hexagons')
    expect(vm.previous).toBe('journal')
  })

  it('refuses an empty mode', () => {
    const vm = new ViewModeService()
    expect(() => vm.setMode('  ')).toThrow(/empty mode/)
    expect(vm.mode).toBe('hexagons')
  })

  it('writes nothing to the browser, and clears what an older build left at the first change', () => {
    localStorage.setItem(STORAGE_KEY, 'pools')
    const vm = new ViewModeService()
    vm.setMode('journal')
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    vm.setMode('hexagons')
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    // And a reload after either lands on the ground.
    expect(new ViewModeService().mode).toBe('hexagons')
  })

  it('toggles between two modes, the hexagons and the website by default', () => {
    const vm = new ViewModeService()
    expect(vm.toggle()).toBe('website')
    expect(vm.toggle()).toBe('hexagons')
    expect(vm.toggle('hexagons', 'journal')).toBe('journal')
    expect(vm.mode).toBe('journal')
  })
})
