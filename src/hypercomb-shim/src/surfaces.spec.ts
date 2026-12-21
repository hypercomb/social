// hypercomb-shim/src/surfaces.spec.ts — a view opens over the hexagons on the
// minimal host.
//
// The minimal host runs every door and managed site, and until 2026-12-09 it
// had no view mode at all: the service lived in shared, which this host never
// loads, so every queen that asked for it got undefined and handed the surface
// back to the hexagons. The runtime keeps the service now (the cigar journal
// build's W1-18); this host imports it, and marks <body> as the Angular shells
// do, so the canvas is neutralised under a view that covers it.

// ioc.web first, as main.ts loads it: the runtime modules register through it.
import '@hypercomb/runtime/ioc.web'
import { VIEW_MODE_KEY, ViewModeService } from '@hypercomb/runtime/view-mode'
import { compileString } from 'sass'
import { beforeEach, describe, expect, it } from 'vitest'
import { COVERED_CANVAS_RULE, coverUnderViews, markViewMode } from './surfaces'

// The shim compiles with no Node types (its tsconfig: `types: []`), so the one
// Node module this spec reads files through is typed here, not imported by name.
const builtin = (name: string): Promise<unknown> => import(/* @vite-ignore */ name)
const { readFileSync } = await builtin('node:fs') as { readFileSync(path: URL, encoding: 'utf8'): string }
const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8')

const MAIN = read('./main.ts')
const code = (source: string): string =>
  source.split('\n').filter(line => !line.trimStart().startsWith('//')).join('\n')

/** The declarations of a compiled rule, order and spacing aside. */
const rules = (css: string): { selectors: string[]; declarations: string[] } => {
  const flat = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').trim()
  const at = flat.indexOf('{')
  return {
    selectors: flat.slice(0, at).split(',').map(s => s.trim()).sort(),
    declarations: flat.slice(at + 1, flat.lastIndexOf('}')).split(';')
      .map(d => d.replace(/\s*:\s*/, ':').replace(/\s*!\s*important/, ' !important').trim())
      .filter(Boolean).sort(),
  }
}

describe('the body marks a view leaves on the minimal host', () => {
  beforeEach(() => { document.body.className = '' })

  it('marks the mode, and the covered class under a view that takes the whole surface', () => {
    markViewMode(document.body, 'journal')
    expect([...document.body.classList].sort()).toEqual(['hc-view-covered', 'hc-view-journal'])
  })

  it('drops every earlier view mark, and the covered class on the way back to the hexagons', () => {
    document.body.classList.add('hc-view-website', 'hc-view-covered', 'kept')
    markViewMode(document.body, 'hexagons')
    expect([...document.body.classList].sort()).toEqual(['hc-view-hexagons', 'kept'])
  })

  it('a view nobody listed as covering is marked, never covered', () => {
    markViewMode(document.body, 'pools')
    expect([...document.body.classList]).toEqual(['hc-view-pools'])
  })
})

describe('the body follows the view mode from boot on', () => {
  it('follows the one service, writes the canvas rule once, and binds once', () => {
    const service = window.ioc.get<InstanceType<typeof ViewModeService>>(VIEW_MODE_KEY)!
    expect(service).toBeInstanceOf(ViewModeService)
    coverUnderViews()
    coverUnderViews()
    expect(document.querySelectorAll('style#hc-view-covered-rule')).toHaveLength(1)
    expect(document.getElementById('hc-view-covered-rule')!.textContent).toBe(COVERED_CANVAS_RULE)
    expect(document.body.classList.contains('hc-view-hexagons')).toBe(true)

    let heard = 0
    const count = (): void => { heard++ }
    const classList = document.body.classList
    const add = classList.add.bind(classList)
    classList.add = (...names: string[]): void => { if (names.includes('hc-view-journal')) count(); add(...names) }
    try {
      service.setMode('journal')
    } finally {
      classList.add = add
    }
    expect(heard, 'one listener, however many calls').toBe(1)
    expect(document.body.classList.contains('hc-view-covered')).toBe(true)

    service.setMode('hexagons')
    expect(document.body.classList.contains('hc-view-covered')).toBe(false)
    expect(document.body.classList.contains('hc-view-journal')).toBe(false)
  })

  it('the canvas rule is the shells\' one rule, compiled from its mixin', () => {
    const mixin = read('../../hypercomb-shared/styles/_canvas-suppress.scss')
    const compiled = compileString(`${mixin}\n@include suppress-canvas-under('.hc-view-covered');`, { style: 'compressed' }).css
    expect(rules(COVERED_CANVAS_RULE)).toEqual(rules(compiled))
    // Visibility and pointer-events on the canvas, never display: a 0x0 host
    // corrupts the renderer's scale.
    expect(COVERED_CANVAS_RULE).not.toMatch(/display/)
    expect(COVERED_CANVAS_RULE).toMatch(/#pixi-host canvas/)
  })
})

describe('where main.ts stands the view mode', () => {
  const MAIN_CODE = code(MAIN)

  it('loads the service as a side effect, after ioc.web and never through a barrel', () => {
    const at = MAIN_CODE.indexOf("import '@hypercomb/runtime/view-mode'")
    expect(at).toBeGreaterThan(MAIN_CODE.indexOf("import '@hypercomb/runtime/ioc.web'"))
    expect(MAIN_CODE).not.toMatch(/from '@hypercomb\/runtime'/)
    expect(MAIN_CODE).not.toMatch(/@hypercomb\/shared/)
  })

  it('binds the body before the surfaces mount and before the first pulse, and after the host may stand alone', () => {
    const cover = MAIN_CODE.indexOf('coverUnderViews()')
    expect(cover).toBeGreaterThan(MAIN_CODE.indexOf('if (await acquisition.standsAlone?.())'))
    expect(cover).toBeLessThan(MAIN_CODE.indexOf('const report = mountSurfaces()'))
    expect(cover).toBeLessThan(MAIN_CODE.indexOf('await new hypercomb().act()'))
  })

  it('the pinned bootstrap stays out of it: no view mode is asked for by name there', () => {
    // A named import in the bootstrap of something newer than the doors serve
    // falls back to the old pin (the bootstrap keeps core external). The view
    // mode is compiled into main.js, never asked for there.
    const boot = code(read('./bootstrap/index.ts'))
    expect(boot).not.toMatch(/view-mode/)
  })
})
