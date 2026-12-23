// games/solomon/shell/designer-retired-rooms.spec.ts
//
// The campaign of fixed rooms is retired: the designer opens on its canvas,
// with no Play tab, no walking map, no list of built-in rooms to start from
// and no ending to reach. What a participant made before the retirement
// still loads: a saved level copied from one of those rooms (its size, its
// theme and every old kind word kept) and a canvas left holding one come back
// whole, open for editing, and play as a test.

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { LEGACY_MAPS } from '../rooms/legacy-maps.test.js'

let SolomonOverlay: typeof import('./designer-overlay.js').SolomonOverlay
let Designer: typeof import('./designer.js').Designer
let loadCreations: typeof import('../hive/creations-store.js').loadCreations
let EMPTY: typeof import('../rooms/room-format.js').EMPTY
let WALL: typeof import('../rooms/room-format.js').WALL
let BRICK: typeof import('../rooms/room-format.js').BRICK

/** The terrain of a retired room the fixture still holds. */
const RETIRED_MAP = 'classic-03'
/** The legacy keys a level and the canvas were kept under before the pools. */
const LEGACY_LEVELS_KEY = 'hc:solomon-levels'
const LEGACY_DRAFT_KEY = 'hc:solomon-designer:draft'

// The first import transforms the whole designer graph; pay it once here.
beforeAll(async () => {
  await Promise.all([import('./designer.js'), import('./designer-overlay.js'), import('../hive/creations-store.js')])
}, 60_000)

beforeEach(async () => {
  localStorage.clear()
  document.body.replaceChildren()
  vi.resetModules()
  ;({ SolomonOverlay } = await import('./designer-overlay.js'))
  ;({ Designer } = await import('./designer.js'))
  ;({ loadCreations } = await import('../hive/creations-store.js'))
  ;({ EMPTY, WALL, BRICK } = await import('../rooms/room-format.js'))
})

/** A level as a participant saved it from a retired room: that room's own
 *  terrain and size, its theme, and every old kind word it could carry. */
function retiredCopy(name: string): Record<string, unknown> {
  const map = LEGACY_MAPS.find(each => each.id === RETIRED_MAP)!
  const rows = map.rows.length, cols = map.rows[0]!.length
  const tiles = map.rows.flatMap(row => [...row].map(cell => cell === '#' ? WALL : cell === 'B' ? BRICK : EMPTY))
  const open: { col: number; row: number }[] = []
  for (let row = 1; row < rows - 1; row++) for (let col = 1; col < cols - 1; col++) {
    if (tiles[row * cols + col] === EMPTY && tiles[(row + 1) * cols + col] !== EMPTY) open.push({ col, row })
  }
  const kinds = ['key', 'seal', 'zodiac', 'wings', 'pageTime', 'pageSpace', 'princess', 'jewel']
  const items = kinds.map((kind, index) => ({ ...open[2 + index]!, kind, ...(kind === 'seal' ? { secret: true, hidden: true, deep: true } : {}) }))
  return {
    name, cols, rows, tiles, theme: 'abyss', lifeStart: 15000,
    player: open[0], door: open[open.length - 1],
    enemies: [{ ...open[12]!, kind: 'gargoil', dir: -1 }], items, mirrors: [],
  }
}

const button = (text: string, scope: ParentNode = document): HTMLButtonElement | undefined =>
  [...scope.querySelectorAll<HTMLButtonElement>('button')].find(each => each.textContent?.trim() === text)

describe('the designer after the fixed rooms retired', () => {
  it('opens on its canvas: no Play tab, no walking map, no built-in rooms to start from', () => {
    const overlay = new SolomonOverlay(() => overlay.unmount())
    overlay.mount()
    expect(document.querySelector('.sol-tab')).toBeNull()
    expect(button('Play')).toBeUndefined()
    expect(button('🗺 Map')).toBeUndefined()
    expect(document.querySelector('.sol-name')?.closest('.sol-hidden')).toBeNull()
    expect(document.querySelector('.sol-help')?.textContent).not.toMatch(/map|cavern/i)
    button('📂 Creations')!.click()
    expect(document.querySelector('.sol-creations')?.textContent).not.toMatch(/built-in/i)
    overlay.unmount()
  })

  it('still loads a level saved as a copy of a retired room, edits it and plays it as a test', () => {
    const saved = retiredCopy('Crystal Cavern copy')
    localStorage.setItem(LEGACY_LEVELS_KEY, JSON.stringify([saved]))
    const creations = loadCreations()
    expect(creations).toHaveLength(1)
    const level = creations[0]!.level
    expect([level.name, level.cols, level.rows, level.theme]).toEqual(['Crystal Cavern copy', saved['cols'], saved['rows'], 'abyss'])
    expect(level.items.map(item => item.kind)).toEqual(['key', 'seal', 'zodiac', 'wings', 'pageTime', 'pageSpace', 'princess', 'jewel'])
    expect(level.items.find(item => item.kind === 'seal')).toMatchObject({ secret: true, deep: true })

    const overlay = new SolomonOverlay(() => overlay.unmount())
    overlay.mount()
    overlay.showDesigner()
    button('📂 Creations')!.click()
    const panel = document.querySelector<HTMLElement>('.sol-creations')!
    expect(panel.textContent).toContain('Crystal Cavern copy')
    const question = (): HTMLElement | null => document.querySelector('.sol-ask')
    button('Edit', panel)!.click()
    if (question()) button('Replace it', question()!)!.click()
    expect(document.querySelector<HTMLInputElement>('.sol-name')!.value).toBe('Crystal Cavern copy')

    button('▶ Test')!.click()
    expect(overlay.engine?.level.name).toBe('Crystal Cavern copy')
    expect([overlay.engine?.level.cols, overlay.engine?.level.rows]).toEqual([saved['cols'], saved['rows']])
    expect(overlay.engine?.state).toBe('playing')
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    expect(overlay.engine).toBeNull()
    expect(overlay.isMounted()).toBe(true)
    overlay.unmount()
  })

  it('still restores a canvas left holding a retired room, and Restart plays that room again', () => {
    const draft = retiredCopy('Long March copy')
    localStorage.setItem(LEGACY_DRAFT_KEY, JSON.stringify({ level: draft, editingId: null, tool: 'brick' }))
    const designer = Designer.restore()
    expect([designer.level.name, designer.level.cols, designer.level.theme, designer.tool]).toEqual(['Long March copy', draft['cols'], 'abyss', 'brick'])

    const overlay = new SolomonOverlay(() => overlay.unmount())
    overlay.mount()
    overlay.showDesigner()
    expect(document.querySelector<HTMLInputElement>('.sol-name')!.value).toBe('Long March copy')
    button('▶ Test')!.click()
    const engine = overlay.engine!
    expect(engine.level.items.some(item => item.kind === 'princess')).toBe(true)
    // Restart replays the room on the canvas: there is no next room to go to.
    button('↻ Restart')!.click()
    expect(overlay.engine).not.toBe(engine)
    expect(overlay.engine?.level.name).toBe('Long March copy')
    overlay.unmount()
  })
})
