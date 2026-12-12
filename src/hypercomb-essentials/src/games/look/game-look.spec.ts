// @vitest-environment jsdom
//
// The look view element: families as tabs, rows with name, note, source and
// a live picture, keyboard all the way, a switch only where the catalog may
// switch, and corners no rounder than the house style allows.

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { EffectBus } from '@hypercomb/core'
import { GAME_LOOK_OPEN, GAME_LOOK_TAG, defineGameLook, type LookCatalog, type LookFamily, type LookRow } from './game-look.js'

const row = (id: string, extra: Partial<LookRow> = {}): LookRow =>
  ({ id, name: `Name ${id}`, note: `Note ${id}`, source: 'built-in', on: true, draw: () => {}, ...extra })

function catalogOf(families: LookFamily[], switches = false): LookCatalog & { toggled: [string, boolean][] } {
  const catalog = new EventTarget() as LookCatalog & { toggled: [string, boolean][] }
  catalog.toggled = []
  catalog.families = () => families
  if (switches) catalog.toggle = (id, on) => { catalog.toggled.push([id, on]) }
  return catalog
}

const FAMILIES: LookFamily[] = [
  { id: 'foes', name: 'Foes', rows: [row('a'), row('b', { source: 'pack', on: false }), row('c', { source: 'offered' })] },
  { id: 'empty', name: 'Empty', rows: [] },
  { id: 'items', name: 'Items', rows: [row('d', { play: vi.fn() })] },
]

function mount(catalog: LookCatalog, attributes: Record<string, string> = { embedded: '', open: '' }): HTMLElement {
  const element = document.createElement(GAME_LOOK_TAG) as HTMLElement & { catalog: LookCatalog | null }
  element.catalog = catalog
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value)
  document.body.append(element)
  return element
}

const key = (target: Element, name: string): void => {
  target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }))
}

beforeAll(() => {
  // jsdom draws nothing: each picture is a context that records its draws.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() =>
    ({ setTransform() {}, clearRect() {} }) as unknown as CanvasRenderingContext2D) as unknown as typeof HTMLCanvasElement.prototype.getContext)
  defineGameLook()
})

afterEach(() => { document.body.replaceChildren() })

describe('<hc-game-look>', () => {
  it('is defined once, on first use', () => {
    expect(customElements.get(GAME_LOOK_TAG)).toBeTruthy()
    expect(() => defineGameLook()).not.toThrow()
  })

  it('shows each family with rows as a tab, and the first family’s rows with name, note, source and a picture', () => {
    const element = mount(catalogOf(FAMILIES))
    const tabs = [...element.querySelectorAll('[role="tab"]')]
    expect(tabs.map(tab => tab.textContent)).toEqual(['Foes (3)', 'Items (1)'])
    expect(tabs[0]!.getAttribute('aria-selected')).toBe('true')
    const rows = [...element.querySelectorAll('.hc-look-row')]
    expect(rows.map(each => (each as HTMLElement).dataset['part'])).toEqual(['a', 'b', 'c'])
    expect(rows[1]!.querySelector('strong')!.textContent).toBe('Name b')
    expect(rows[1]!.querySelector('span')!.textContent).toBe('Note b')
    expect(rows.map(each => each.querySelector('small')!.textContent)).toEqual(['Built in', 'From a pack', 'Offered by a host'])
    expect(rows[1]!.classList.contains('is-off')).toBe(true)
    expect(rows.every(each => each.querySelector('canvas'))).toBe(true)
  })

  it('paints every row live with its own painter', () => {
    const draw = vi.fn()
    mount(catalogOf([{ id: 'foes', name: 'Foes', rows: [row('a', { draw })] }]))
    expect(draw).toHaveBeenCalledWith(expect.anything(), 48, 0)
  })

  it('moves between families with the arrows, Home and End, and down into the rows', () => {
    const element = mount(catalogOf(FAMILIES))
    key(element.querySelector('[role="tab"]')!, 'ArrowRight')
    expect(element.querySelector('[aria-selected="true"]')!.textContent).toBe('Items (1)')
    expect(document.activeElement).toBe(element.querySelector('[aria-selected="true"]'))
    key(document.activeElement!, 'ArrowRight')
    expect(element.querySelector('[aria-selected="true"]')!.textContent).toBe('Foes (3)')
    key(document.activeElement!, 'End')
    expect(element.querySelector('[aria-selected="true"]')!.textContent).toBe('Items (1)')
    key(document.activeElement!, 'Home')
    key(document.activeElement!, 'ArrowDown')
    expect((document.activeElement as HTMLElement).dataset['part']).toBe('a')
    key(document.activeElement!, 'ArrowDown')
    expect((document.activeElement as HTMLElement).dataset['part']).toBe('b')
    key(document.activeElement!, 'End')
    expect((document.activeElement as HTMLElement).dataset['part']).toBe('c')
    key(document.activeElement!, 'Home')
    key(document.activeElement!, 'ArrowUp')
    expect(document.activeElement!.getAttribute('role')).toBe('tab')
  })

  it('closes on Escape and says so', () => {
    const element = mount(catalogOf(FAMILIES))
    const closed = vi.fn()
    element.addEventListener('close', closed)
    key(element.querySelector('.hc-look-row')!, 'Escape')
    expect(element.hasAttribute('open')).toBe(false)
    expect(closed).toHaveBeenCalledTimes(1)
    expect(element.querySelector('.hc-look-panel')).toBeNull()
  })

  it('shows a switch only where the catalog may switch, and Space on a row flips it', () => {
    const readOnly = mount(catalogOf(FAMILIES))
    expect(readOnly.querySelector('[role="switch"]')).toBeNull()
    readOnly.remove()
    const catalog = catalogOf(FAMILIES, true)
    const element = mount(catalog)
    const switches = [...element.querySelectorAll('[role="switch"]')]
    expect(switches.map(each => each.getAttribute('aria-checked'))).toEqual(['true', 'false', 'true'])
    ;(switches[1] as HTMLElement).click()
    key(element.querySelector('.hc-look-row')!, ' ')
    expect(catalog.toggled).toEqual([['b', true], ['a', false]])
  })

  it('names the hosts a row was offered by, and gives a row with no switch of its own none', () => {
    const catalog = catalogOf([{ id: 'foes', name: 'Foes', rows: [
      row('a', { source: 'offered', hosts: ['one.example', 'two.example'] }), row('b', { switchable: false }),
    ] }], true)
    const element = mount(catalog)
    expect(element.querySelector('[data-part="a"] small')!.textContent).toBe('Offered by a host · one.example, two.example')
    expect(element.querySelector('[data-part="a"] [role="switch"]')).not.toBeNull()
    expect(element.querySelector('[data-part="b"] [role="switch"]')).toBeNull()
  })

  it('plays a row that can play, and redraws when the catalog changes', () => {
    const families = [...FAMILIES]
    const catalog = catalogOf(families)
    const element = mount(catalog)
    key(element.querySelector('[role="tab"]')!, 'End')
    ;(element.querySelector('.hc-look-play') as HTMLElement).click()
    expect(families[2]!.rows[0]!.play).toHaveBeenCalled()
    families[2] = { id: 'items', name: 'Items', rows: [row('d'), row('e')] }
    catalog.dispatchEvent(new CustomEvent('change'))
    expect(element.querySelector('[aria-selected="true"]')!.textContent).toBe('Items (2)')
  })

  it('reads its catalog from an IoC key, and the shell’s own opens on the effect, never on a replay', () => {
    const catalog = catalogOf(FAMILIES)
    const ioc = { get: (name: string) => (name === '@game/Catalog' ? catalog : undefined), whenReady: () => {} }
    vi.stubGlobal('ioc', ioc)
    try {
      EffectBus.emit(GAME_LOOK_OPEN, { catalog: '@game/Catalog' })
      const element = document.createElement(GAME_LOOK_TAG)
      document.body.append(element)
      expect(element.hasAttribute('open')).toBe(false)
      EffectBus.emit(GAME_LOOK_OPEN, { catalog: '@game/Catalog' })
      expect(element.hasAttribute('open')).toBe(true)
      expect(element.querySelectorAll('.hc-look-row')).toHaveLength(3)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('the shell’s own copy stays hidden until opened, then redraws when the catalog behind its key changes', () => {
    const families: LookFamily[] = [{ id: 'foes', name: 'Foes', rows: [row('a')] }]
    const holder = catalogOf(families)
    vi.stubGlobal('ioc', { get: (name: string) => (name === '@game/Holder' ? holder : undefined), whenReady: () => {} })
    try {
      const element = document.createElement(GAME_LOOK_TAG)
      document.body.append(element)
      expect(element.querySelector('.hc-look-panel')).toBeNull()
      expect(getComputedStyle(element).display).toBe('none')
      // The game hands its catalog to the holder while the view is shut: nothing shows.
      families[0] = { id: 'foes', name: 'Foes', rows: [row('a'), row('b')] }
      holder.dispatchEvent(new CustomEvent('change'))
      expect(element.querySelector('.hc-look-panel')).toBeNull()
      EffectBus.emit(GAME_LOOK_OPEN, { catalog: '@game/Holder' })
      expect(getComputedStyle(element).display).toBe('block')
      expect(element.querySelectorAll('.hc-look-row')).toHaveLength(2)
      families[0] = { id: 'foes', name: 'Foes', rows: [row('a'), row('b'), row('c')] }
      holder.dispatchEvent(new CustomEvent('change'))
      expect(element.querySelectorAll('.hc-look-row')).toHaveLength(3)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('takes its keys from an overlay that holds every key at window capture', () => {
    const catalog = catalogOf(FAMILIES, true)
    const element = mount(catalog) as HTMLElement & { keyDown(event: KeyboardEvent): boolean }
    // The game guards: every key stops at window capture and is handed to the view.
    const used: boolean[] = []
    const guard = (event: KeyboardEvent): void => {
      event.stopImmediatePropagation()
      const answer = element.keyDown(event)
      used.push(answer)
      if (answer) event.preventDefault()
    }
    window.addEventListener('keydown', guard, true)
    try {
      ;(element.querySelector('[role="tab"]') as HTMLElement).focus()
      key(document.activeElement!, 'ArrowRight')
      expect(element.querySelector('[aria-selected="true"]')!.textContent).toBe('Items (1)')
      key(document.activeElement!, 'Home')
      key(document.activeElement!, 'ArrowDown')
      expect((document.activeElement as HTMLElement).dataset['part']).toBe('a')
      key(document.activeElement!, ' ')
      expect(catalog.toggled).toEqual([['a', false]])
      // A key the view has no use for is left alone.
      key(document.activeElement!, 'q')
      expect(used.at(-1)).toBe(false)
      key(document.activeElement!, 'Escape')
      expect(element.hasAttribute('open')).toBe(false)
      // Closed, it uses nothing.
      expect(element.keyDown(new KeyboardEvent('keydown', { key: 'ArrowRight' }))).toBe(false)
    } finally {
      window.removeEventListener('keydown', guard, true)
    }
  })

  it('keeps focus where it was when the catalog changes, and on the tab when that row is gone', () => {
    let families = FAMILIES
    const catalog = catalogOf([])
    catalog.families = () => families
    catalog.toggle = (id, on) => {
      families = families.map(family => ({ ...family, rows: family.rows.map(each => (each.id === id ? { ...each, on } : each)) }))
      catalog.dispatchEvent(new CustomEvent('change'))
    }
    const element = mount(catalog)
    ;(element.querySelector('[role="tab"]') as HTMLElement).focus()
    key(document.activeElement!, 'ArrowDown')
    key(document.activeElement!, 'ArrowDown')
    expect((document.activeElement as HTMLElement).dataset['part']).toBe('b')
    catalog.dispatchEvent(new CustomEvent('change'))
    expect((document.activeElement as HTMLElement).dataset['part']).toBe('b')
    expect((document.activeElement as HTMLElement).tabIndex).toBe(0)
    // Space flips b's switch; the catalog redraws, and focus stays on b.
    key(document.activeElement!, ' ')
    expect(element.querySelector('[data-part="b"] [role="switch"]')!.getAttribute('aria-checked')).toBe('true')
    expect((document.activeElement as HTMLElement).dataset['part']).toBe('b')
    // A focused switch stays focused too.
    ;(element.querySelector('[data-part="c"] [role="switch"]') as HTMLElement).focus()
    catalog.dispatchEvent(new CustomEvent('change'))
    expect(document.activeElement).toBe(element.querySelector('[data-part="c"] [role="switch"]'))
    // The row is gone: its family's tab takes focus, never the page.
    families = [{ id: 'foes', name: 'Foes', rows: [row('a')] }]
    catalog.dispatchEvent(new CustomEvent('change'))
    expect(document.activeElement).toBe(element.querySelector('[role="tab"][aria-selected="true"]'))
  })

  it('rounds no corner past 4px', () => {
    const element = mount(catalogOf(FAMILIES))
    const css = element.querySelector('style')!.textContent!
    const radii = [...css.matchAll(/border-radius:\s*([^;}]+)/g)].map(match => match[1]!.trim())
    expect(radii.length).toBeGreaterThan(0)
    for (const radius of radii) expect(radius === '50%' || Number.parseFloat(radius) <= 4, radius).toBe(true)
  })
})
