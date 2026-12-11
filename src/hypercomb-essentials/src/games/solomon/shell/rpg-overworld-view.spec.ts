import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SEVENFOLD_VALLEY, componentKey, type ShrineComponent, type WorldHooks } from '../places/rpg-overworld.js'
import { RpgOverworldView, shrinePolygon } from './rpg-overworld-view.js'
import { PLAYER_LOOK, wrenWalkerLook } from '../art/island-sprites.js'

type Point = { x: number; y: number }
/** Twice the signed area of a polygon. */
const area = (points: readonly Point[]): number => points.reduce((sum, point, index) => {
  const next = points[(index + 1) % points.length]!
  return sum + point.x * next.y - next.x * point.y
}, 0) / 2
const distance = (point: Point): number => Math.hypot(point.x - 120, point.y - 120)

function hooks(owned: ShrineComponent[] = []): WorldHooks {
  const inventory = new Set(owned.map(componentKey))
  return { has: piece => inventory.has(componentKey(piece)), grantRelic: () => true, seat: () => true, onEntrance: vi.fn() }
}

describe('the shrine sigil is one hexagon', () => {
  it('draws a heart cell half the size of the rim, standing on a point', () => {
    const heart = shrinePolygon({ kind: 'hexagon' })
    expect(heart).toHaveLength(6)
    for (const point of heart) expect(distance(point)).toBeCloseTo(50, 6)
    expect(heart[0]!.x).toBeCloseTo(120, 6)
    expect(heart[0]!.y).toBeCloseTo(70, 6)
  })

  it('surrounds the heart with six wedges, each with its long side on the rim, that fill the hexagon', () => {
    const rim = 6 * 100 * 100 * Math.sqrt(3) / 4
    let covered = Math.abs(area(shrinePolygon({ kind: 'hexagon' })))
    for (let point = 0; point < 6; point++) {
      const wedge = shrinePolygon({ kind: 'triangle', point })
      expect(wedge).toHaveLength(4)
      expect(distance(wedge[0]!)).toBeCloseTo(100, 6)
      expect(distance(wedge[1]!)).toBeCloseTo(100, 6)
      expect(distance(wedge[2]!)).toBeCloseTo(50, 6)
      expect(distance(wedge[3]!)).toBeCloseTo(50, 6)
      // Outer side 100 (two heart sides), inner side 50, slanted sides 50.
      expect(Math.hypot(wedge[1]!.x - wedge[0]!.x, wedge[1]!.y - wedge[0]!.y)).toBeCloseTo(100, 6)
      expect(Math.hypot(wedge[2]!.x - wedge[3]!.x, wedge[2]!.y - wedge[3]!.y)).toBeCloseTo(50, 6)
      expect(Math.hypot(wedge[3]!.x - wedge[0]!.x, wedge[3]!.y - wedge[0]!.y)).toBeCloseTo(50, 6)
      covered += Math.abs(area(wedge))
    }
    expect(covered).toBeCloseTo(rim, 6)
  })
})

describe('the island view', () => {
  beforeEach(() => { vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null) })
  afterEach(() => { vi.restoreAllMocks() })

  it('names the shrine as a hexagon of wedges around a heart cell', () => {
    const host = document.createElement('div'); document.body.append(host)
    const view = new RpgOverworldView(hooks([{ kind: 'triangle', point: 0 }]))
    const dawn = SEVENFOLD_VALLEY.shrines.find(shrine => shrine.id === 'dawn-shrine')!
    try {
      view.mount(host); Object.assign(view.model.player, { x: dawn.x, y: dawn.y }); view.interact('dawn-shrine')
      const pattern = host.querySelector('.sol-rpg-shrine-pattern')
      expect(pattern?.getAttribute('aria-label')).toBe('Hexagon shrine: six wedges around one heart cell')
      expect(host.querySelector('.sol-rpg-pattern-key')?.textContent).toContain('Numbered wedges surround the heart cell (H)')
      expect(host.textContent).not.toMatch(/triangular|star of/i)
    } finally { view.dispose(); host.remove() }
  })

  it('lets the ground draw the caves it bakes, and keeps the sprites of everything else', () => {
    const host = document.createElement('div'); document.body.append(host)
    const view = new RpgOverworldView(hooks())
    const art = (name: string): HTMLCanvasElement | null => {
      const marker = [...host.querySelectorAll<HTMLElement>('.sol-rpg-place')].find(node => node.getAttribute('aria-label')?.startsWith(`${name},`))
      return marker?.querySelector('canvas') ?? null
    }
    try {
      view.mount(host)
      for (const dungeon of SEVENFOLD_VALLEY.dungeons) expect(art(dungeon.name)?.hidden, dungeon.id).toBe(true)
      for (const shrine of SEVENFOLD_VALLEY.shrines) expect(art(shrine.name)?.hidden, shrine.id).toBe(false)
      for (const sign of SEVENFOLD_VALLEY.signs) expect(art(sign.name)?.hidden, sign.id).toBe(false)
      const tower = SEVENFOLD_VALLEY.doors.find(door => door.look === 'tower')!
      expect(art(tower.name)?.hidden).toBe(false)
    } finally { view.dispose(); host.remove() }
  })

  it('walks Wren in the look she wears, and redraws her when it changes', () => {
    // Only Wren's own canvas draws here; it remembers every fill colour.
    const fills: unknown[] = []
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockImplementation(function (this: HTMLCanvasElement) {
      if (!this.classList.contains('sol-rpg-player')) return null
      const canvas = this
      const target: Record<string | symbol, unknown> = {}
      return new Proxy(target, {
        get(_, key) {
          if (key === 'canvas') return canvas
          if (key in target) return target[key]
          if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => ({ addColorStop: () => {} })
          return () => {}
        },
        set(_, key, value) { target[key] = value; if (key === 'fillStyle') fills.push(value); return true },
      }) as never
    } as never)
    const host = document.createElement('div'); document.body.append(host)
    const view = new RpgOverworldView(hooks())
    try {
      view.mount(host); view.refresh()
      expect(fills).toContain(PLAYER_LOOK.scarf)
      expect(fills).not.toContain(wrenWalkerLook('kiln-red-scarf').scarf)
      fills.length = 0
      view.setHeroLook('kiln-red-scarf')
      expect(fills).toContain(wrenWalkerLook('kiln-red-scarf').scarf)
      expect(fills).not.toContain(PLAYER_LOOK.scarf)
    } finally { view.dispose(); host.remove() }
  })

  it('marks a door with its look, so only a plain door wears the drawn door', () => {
    const host = document.createElement('div'); document.body.append(host)
    const view = new RpgOverworldView(hooks())
    try {
      view.mount(host)
      const doors = [...host.querySelectorAll<HTMLElement>('.sol-rpg-place-door')]
      const looks = doors.map(door => door.dataset['look'])
      for (const door of SEVENFOLD_VALLEY.doors) {
        const marker = doors.find(node => node.getAttribute('aria-label')?.startsWith(`${door.name},`))
        expect(marker?.dataset['look'], door.id).toBe(door.look)
      }
      expect(looks).toContain('pass')
      expect(host.querySelector('style')?.textContent).toContain('.sol-rpg-place-door[data-look]:not([data-look="door"])::before{display:none}')
    } finally { view.dispose(); host.remove() }
  })
})
