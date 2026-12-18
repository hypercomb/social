// @vitest-environment jsdom
//
// The held items: one list for every place, in its order; each item's
// tooltip says its part's one description; hovering a held item never stops
// the room; a long press shows the tooltip and is never read as "go back".

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The strip's boxes are the art lane's to draw; here they follow the held
// strip's geometry (box i at 8 + 24 i, two below the strip's top, 20 square).
vi.mock('../art/hud.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../art/hud.js')>()),
  heldBoxes: (items: readonly { id: string }[], _viewW: number, stripY: number) =>
    items.map((held, index) => ({ id: held.id, x: 8 + index * 24, y: stripY + 2, w: 20, h: 20 })),
}))

// The item icons are watched, and still drawn by the art lane's own painter.
vi.mock('../art/item-sprites.js', async importOriginal => {
  const original = await importOriginal<typeof import('../art/item-sprites.js')>()
  return { ...original, drawItemIcon: vi.fn(original.drawItemIcon) }
})

import type { Engine } from '../engine/engine.js'
import { drawItemIcon } from '../art/item-sprites.js'
import type { TowerRunDoc } from '../places/tower-run.js'
import { GLINT_POINTS } from '../places/tower-numbers.js'
import { attainmentById } from '../places/attainments.js'
import { DEFAULT_OPTIONS } from '../hive/options-doc.js'
import { HELD_PART_TEXT, partText } from '../hive/catalog.js'
import { NOTHING_OFF } from '../parts/parts-switch.js'
import { BUILT_IN_ITEMS } from '../parts/built-ins.js'
import { SIDE_CAVERNS } from '../places/side-cavern.js'
import { HELD_CSS, HELD_LINGER_MS, HELD_PRESS_MS, heldItems, mountHeldRow, type HeldItem } from './held-items.js'
import { LABYRINTH_ROOM_CSS } from './labyrinth-view.js'
import { ITEMS_CSS } from './items-table.js'
import { GAIN_CSS } from './gain-screen.js'
import { HELD_TIP_ID, HeldTooltip, heldLines } from './held-tooltip.js'
import { SideCavernRuntime } from './side-cavern-view.js'
import { MAX_STEPS_PER_FRAME } from './fixed-step.js'
import { LabyrinthJourney } from '../places/labyrinth-journey.js'
import type { RuntimeShell } from './place-runtimes.js'
import { Renderer } from '../art/renderer.js'

/** A room's state as the held list reads it. */
function engineWith(extra: Record<string, unknown> = {}): Engine {
  return {
    score: 0, ammo: [], items: [], kit: [], weapon: null, spell: null, holdT: 0, wardT: 0, world: { tower: null },
    ...extra,
  } as unknown as Engine
}

function climb(extra: Partial<TowerRunDoc> = {}): TowerRunDoc {
  return {
    version: 1, active: true, seed: 1, plan: { storeys: [], shop: [] }, network: 'none',
    phase: { kind: 'room', world: 2, slot: 3 }, score: 0, lives: 3, wisps: 0, ammo: [], ammoCap: 6,
    kit: [], weapon: null, spell: null, glintsFound: 0, glintsSpent: 0, charms: [], queued: [], held: [],
    counters: { crush: 0, drop: 0, deep: 0, clean: 0, wick: 0 }, pieces: [], vaultUsed: [], bought: [],
    ...extra,
  }
}

const item = (id: string, extra: Partial<HeldItem> = {}): HeldItem => ({ id, look: id, switchable: false, on: true, source: 'start', ...extra })

/** A pointer event of the given kind (jsdom has no PointerEvent). */
function pointer(type: string, pointerType: string, x = 0, y = 0): Event {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y })
  Object.defineProperty(event, 'pointerType', { value: pointerType })
  return event
}

afterEach(() => {
  vi.useRealTimers()
  document.body.replaceChildren()
})

describe('the held list', () => {
  it('lists the purse, wand, embers, key, Stand, weapon, spell, charms, keepsakes and timed effects, in that order', () => {
    const engine = engineWith({
      score: GLINT_POINTS * 2 + 10, ammo: [false, true, false], items: [{ kind: 'key', taken: true }],
      kit: ['stand', 'sickle', 'hold'], weapon: 'sickle', spell: 'hold', holdT: 2.5,
      world: { tower: { sun: 4, moon: 0 } },
    })
    const run = climb({
      glintsFound: 3, glintsSpent: 1,
      charms: [{ id: 'plumb-bob', from: 'skill', effect: 'drop-short' }],
      pieces: ['seed-tin'],
      held: [
        { offer: 'offer-wax-drop', world: 0, effect: 'wax-drop' },
        { offer: 'offer-slow-sand', world: 2, effect: 'slow-sand' },
        { offer: 'offer-chime', world: 1, effect: 'chime' },
      ],
    })
    const items = heldItems(engine, null, run, DEFAULT_OPTIONS, NOTHING_OFF)
    expect(items.map(held => held.id)).toEqual([
      'glint', 'wand', 'embers', 'key', 'stand', 'sickle', 'hold', 'plumb-bob', 'seed-tin', 'offer-wax-drop', 'offer-slow-sand', 'pageTime',
    ])
    // The purse holds whole glints of score, plus found, less spent.
    expect(items[0]!.count).toBe(2 + 3 - 1)
    expect(items.find(held => held.id === 'embers')!.count).toBe(3)
    expect(items.find(held => held.id === 'hold')!.timeLeft).toBe(2.5)
    expect(items.find(held => held.id === 'pageTime')!.timeLeft).toBe(4)
    expect(items.find(held => held.id === 'plumb-bob')).toMatchObject({ switchable: true, on: true, source: 'skill' })
  })

  it('shows a charm switched off as off, and nothing of a climb that is over', () => {
    const run = climb({ charms: [{ id: 'slow-wick', from: 'skill', effect: 'candle-slow' }] })
    const off = heldItems(engineWith(), null, run, { ...DEFAULT_OPTIONS, charms: { 'slow-wick': false } }, NOTHING_OFF)
    expect(off.find(held => held.id === 'slow-wick')).toMatchObject({ switchable: true, on: false })
    expect(heldItems(engineWith(), null, { ...run, active: false }, DEFAULT_OPTIONS, NOTHING_OFF).map(held => held.id)).toEqual(['wand'])
  })

  it('reads the kit from the journey when no room is under way', () => {
    const journey = { kit: ['stand', 'sling'], weapon: 'sling', spell: null } as unknown as LabyrinthJourney
    expect(heldItems(null, journey, null, DEFAULT_OPTIONS, NOTHING_OFF).map(held => held.id)).toEqual(['wand', 'stand', 'sling'])
  })
})

describe('the tooltip', () => {
  it('is a role="tooltip" whose words are the part row: name, what it does, switch, where from, time left', () => {
    const tooltip = new HeldTooltip(document.body)
    expect(tooltip.element.getAttribute('role')).toBe('tooltip')
    expect(tooltip.element.id).toBe(HELD_TIP_ID)
    tooltip.showFor(item('wand'), new DOMRect(10, 40, 20, 20))
    expect(tooltip.isShown).toBe(true)
    expect([...tooltip.element.children].map(line => line.textContent)).toEqual([
      HELD_PART_TEXT['wand']!.name, HELD_PART_TEXT['wand']!.note, 'Always on', 'From: the start',
    ])
    // A skill's words are its attainment's: the items table reads the same.
    const sickle = attainmentById('skill:sickle')!
    expect(partText('sickle')).toEqual({ name: sickle.title, note: sickle.words })
    expect(heldLines(item('sickle', { source: 'found' }))).toEqual([sickle.title, sickle.words, 'Always on', 'From: found in a room'])
    // A member's words are the member's own: the dial the room handed over.
    const dial = BUILT_IN_ITEMS.find(member => member.id === 'pageTime')!
    expect(heldLines(item('pageTime', { source: 'found', timeLeft: 3.1 }))).toEqual([dial.name, dial.note, 'Always on', 'From: found in a room', '4 s left'])
    // A charm says where its switch is.
    expect(heldLines(item('plumb-bob', { switchable: true, on: false, source: 'shop' })).slice(-2)).toEqual(['Off (switch in Options, Tab)', 'From: the shop'])
    // A folded box lists every name it holds.
    tooltip.showFor([item('wand'), item('key')], new DOMRect(0, 0, 20, 20))
    expect(tooltip.element.textContent).toBe(`${HELD_PART_TEXT['wand']!.name}${partText('key')!.name}`)
    tooltip.dispose()
  })
})

describe('the DOM row', () => {
  let tooltip: HeldTooltip
  let root: HTMLElement
  beforeEach(() => {
    root = document.createElement('div')
    document.body.append(root)
    tooltip = new HeldTooltip(root)
  })
  afterEach(() => { tooltip.dispose() })

  it('is a .sol-held list of buttons, each named and described by the tooltip', () => {
    const row = mountHeldRow(root, { tooltip })
    row.update([item('wand'), item('embers', { count: 4 })])
    expect(row.element.classList.contains('sol-held')).toBe(true)
    expect(row.element.getAttribute('role')).toBe('list')
    const buttons = [...row.element.querySelectorAll('button')]
    expect(buttons.map(button => button.getAttribute('aria-label'))).toEqual([HELD_PART_TEXT['wand']!.name, `${HELD_PART_TEXT['embers']!.name}, 4`])
    expect(buttons.every(button => button.getAttribute('aria-describedby') === tooltip.id)).toBe(true)
    expect(buttons[1]!.querySelector('.sol-held-count')!.textContent).toBe('4')
    // A row tabs onto its items, and says which tooltip it uses.
    expect(buttons.every(button => button.tabIndex === 0)).toBe(true)
    expect(row.tooltip).toBe(tooltip)
    row.dispose()
    expect(root.querySelector('.sol-held')).toBeNull()
  })

  it('paints the game’s own item icon when no painter is given, so a row on the island is never blank boxes', () => {
    const fakeContext = new Proxy({}, { get: (target: Record<string | symbol, unknown>, key) => key in target ? target[key] : () => ({ addColorStop: () => {} }), set: (target, key, value) => { target[key] = value; return true } })
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(fakeContext as never)
    const painter = vi.mocked(drawItemIcon)
    painter.mockClear()
    try {
      const row = mountHeldRow(root, { tooltip })
      row.update([item('wand')])
      const button = row.element.querySelector('button')!
      expect(button.querySelector('canvas')).not.toBeNull()
      expect(painter).toHaveBeenCalledTimes(1)
      expect(painter.mock.calls[0]!.slice(1)).toEqual(['wand', 20, 0])
      row.dispose()
    } finally {
      getContext.mockRestore()
    }
  })

  it('hands out the tooltip it made, so a place can share it; a hidden mirror is read, never tabbed onto', () => {
    const own = mountHeldRow(root)
    const made = root.querySelectorAll('[role="tooltip"]')
    expect(made).toHaveLength(2)
    expect(own.tooltip.element).toBe(made[1])
    const mirror = mountHeldRow(root, { tooltip: own.tooltip, visuallyHidden: true })
    mirror.update([item('wand'), item('embers', { count: 2 })])
    const buttons = [...mirror.element.querySelectorAll('button')]
    expect(buttons).toHaveLength(2)
    expect(buttons.every(button => button.tabIndex === -1 && button.getAttribute('aria-describedby') === own.tooltip.id)).toBe(true)
    expect(root.querySelectorAll('[role="tooltip"]')).toHaveLength(2)
    mirror.dispose()
    own.dispose()
    expect(root.querySelectorAll('[role="tooltip"]')).toHaveLength(1)
  })

  it('shows the tooltip on hover and on focus, and hides it when the pointer leaves', () => {
    const row = mountHeldRow(root, { tooltip })
    row.update([item('wand'), item('key')])
    const key = row.element.querySelectorAll('button')[1]!
    key.dispatchEvent(pointer('pointermove', 'mouse'))
    expect(tooltip.isShown).toBe(true)
    expect(tooltip.element.firstElementChild!.textContent).toBe(partText('key')!.name)
    row.element.dispatchEvent(pointer('pointerleave', 'mouse'))
    expect(tooltip.isShown).toBe(false)
    key.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    expect(tooltip.isShown).toBe(true)
  })

  it('shows the tooltip after a long press, cancels it on a drag, and lets it go after the touch lifts', () => {
    vi.useFakeTimers()
    const row = mountHeldRow(root, { tooltip })
    row.update([item('wand')])
    const wand = row.element.querySelector('button')!
    wand.dispatchEvent(pointer('pointerdown', 'touch', 10, 10))
    vi.advanceTimersByTime(HELD_PRESS_MS - 1)
    expect(tooltip.isShown).toBe(false)
    vi.advanceTimersByTime(1)
    expect(tooltip.isShown).toBe(true)
    wand.dispatchEvent(pointer('pointerup', 'touch', 10, 10))
    vi.advanceTimersByTime(HELD_LINGER_MS - 1)
    expect(tooltip.isShown).toBe(true)
    vi.advanceTimersByTime(1)
    expect(tooltip.isShown).toBe(false)
    // A press that moves is a drag: no tooltip.
    wand.dispatchEvent(pointer('pointerdown', 'touch', 10, 10))
    wand.dispatchEvent(pointer('pointermove', 'touch', 30, 10))
    vi.advanceTimersByTime(HELD_PRESS_MS)
    expect(tooltip.isShown).toBe(false)
  })

  it('never lets a long press reach the back gesture; a right click still does', () => {
    vi.useFakeTimers()
    const back = vi.fn()
    window.addEventListener('contextmenu', back)
    try {
      const row = mountHeldRow(root, { tooltip })
      row.update([item('wand')])
      const wand = row.element.querySelector('button')!
      wand.dispatchEvent(pointer('pointerdown', 'touch'))
      vi.advanceTimersByTime(HELD_PRESS_MS)
      const menu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
      wand.dispatchEvent(menu)
      expect(back).not.toHaveBeenCalled()
      expect(menu.defaultPrevented).toBe(true)
      wand.dispatchEvent(pointer('pointerdown', 'mouse'))
      wand.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
      expect(back).toHaveBeenCalledTimes(1)
    } finally {
      window.removeEventListener('contextmenu', back)
    }
  })
})

describe('one id each', () => {
  it('gives no two tooltips alive at once the same id, and a row is described by its own', () => {
    const first = new HeldTooltip(document.body)
    const second = new HeldTooltip(document.body)
    expect(first.id).toBe(HELD_TIP_ID)
    expect(second.id).not.toBe(first.id)
    expect(document.querySelectorAll(`#${second.id}`)).toHaveLength(1)
    const row = mountHeldRow(document.body, { tooltip: second })
    row.update([item('wand')])
    expect(row.element.querySelector('button')!.getAttribute('aria-describedby')).toBe(second.id)
    row.dispose()
    first.dispose()
    // The first id is free again once its tooltip is gone.
    const third = new HeldTooltip(document.body)
    expect(third.id).toBe(HELD_TIP_ID)
    second.dispose()
    third.dispose()
  })

  it('lets a side cavern use the overlay’s one tooltip, and leaves it hidden, not gone, when it goes', () => {
    const journey = new LabyrinthJourney()
    const shell = {
      journey: () => journey, leave: () => {}, enter: () => {}, message: () => {}, sound: () => {}, seat: () => null, seatSeed: () => null,
    } as unknown as RuntimeShell
    const host = document.createElement('div')
    document.body.append(host)
    const shared = new HeldTooltip(document.body)
    const runtime = new SideCavernRuntime(host, SIDE_CAVERNS[0]!, shell, shared)
    expect(host.querySelector('[role="tooltip"]')).toBeNull()
    expect(document.querySelectorAll('[role="tooltip"]')).toHaveLength(1)
    expect(host.querySelector('.sol-held')!.getAttribute('aria-label')).toBe('Held')
    shared.show(item('wand'), 0, 0)
    runtime.dispose()
    expect(shared.element.isConnected).toBe(true)
    expect(shared.isShown).toBe(false)
    shared.dispose()
  })
})

describe('corners', () => {
  it('rounds no corner in the held strip, the room, the items table or the gain card past 4px, unless it is a half', () => {
    for (const css of [LABYRINTH_ROOM_CSS, ITEMS_CSS, GAIN_CSS, HELD_CSS]) {
      for (const [, value] of css.matchAll(/border-radius:\s*([^;}!]+)/g)) {
        for (const corner of value!.trim().split(/[\s/]+/)) expect(corner === '50%' || (corner.endsWith('px') || corner === '0') && Number.parseFloat(corner) <= 4, value).toBe(true)
      }
    }
  })
})

describe('the strip under a side cavern', () => {
  it('shows a held item on hover while the cavern keeps stepping', () => {
    const journey = new LabyrinthJourney()
    const shell = {
      journey: () => journey, leave: () => {}, enter: () => {}, message: () => {}, sound: () => {}, seat: () => null, seatSeed: () => null,
    } as unknown as RuntimeShell
    const host = document.createElement('div')
    document.body.append(host)
    const cavern = SIDE_CAVERNS[0]!
    const runtime = new SideCavernRuntime(host, cavern, shell)
    runtime.show({ from: 'above', seat: { entrance: 'x/y', place: cavern.id }, arrive: 'mouth' })
    const still = { left: false, right: false, up: false, down: false }
    runtime.update(1 / 60, still)
    // The canvas is drawn one CSS px to a room px, at the page's corner.
    const canvas = host.querySelector('canvas')!
    const viewW = Math.min(20, cavern.level.cols) * 32, viewH = Math.min(12, cavern.level.rows) * 32
    canvas.getBoundingClientRect = () => new DOMRect(0, 0, viewW, viewH + 24)
    // The wand sits in the first box of the strip under the room.
    canvas.dispatchEvent(pointer('pointermove', 'mouse', 8 + 10, viewH + 2 + 10))
    const tip = host.querySelector<HTMLElement>('[role="tooltip"]')!
    expect(tip.hidden).toBe(false)
    expect(tip.firstElementChild!.textContent).toBe(HELD_PART_TEXT['wand']!.name)
    const life = runtime.run.engine.life
    for (let step = 0; step < 30; step++) runtime.update(1 / 60, still)
    expect(runtime.run.engine.life).toBeLessThan(life)
    expect(tip.hidden).toBe(false)
    // A screen reader reads the same items from a list it can reach.
    expect(host.querySelector('.sol-held.sol-held-hidden button')!.getAttribute('aria-label')).toBe(HELD_PART_TEXT['wand']!.name)
    runtime.dispose()
  })

  it('paints the strip with the renderer’s one held painter, under the room, after the top bar', () => {
    const journey = new LabyrinthJourney()
    const shell = {
      journey: () => journey, leave: () => {}, enter: () => {}, message: () => {}, sound: () => {}, seat: () => null, seatSeed: () => null,
    } as unknown as RuntimeShell
    // Any drawing call on the canvas is a no-op; the renderer's own passes are watched.
    const fakeContext = new Proxy({}, { get: (target: Record<string | symbol, unknown>, key) => key in target ? target[key] : () => ({ addColorStop: () => {} }), set: (target, key, value) => { target[key] = value; return true } })
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(fakeContext as never)
    const order: string[] = []
    const world = vi.spyOn(Renderer.prototype, 'drawWorld').mockImplementation(() => { order.push('world') })
    const hud = vi.spyOn(Renderer.prototype, 'drawHud').mockImplementation(() => { order.push('hud') })
    const heldPass = vi.spyOn(Renderer.prototype, 'drawHeld').mockImplementation(() => { order.push('held') })
    try {
      const host = document.createElement('div')
      document.body.append(host)
      const cavern = SIDE_CAVERNS[0]!
      const runtime = new SideCavernRuntime(host, cavern, shell)
      runtime.show({ from: 'above', seat: { entrance: 'x/y', place: cavern.id }, arrive: 'mouth' })
      runtime.update(1 / 60, { left: false, right: false, up: false, down: false })
      const viewW = Math.min(20, cavern.level.cols) * 32, viewH = Math.min(12, cavern.level.rows) * 32
      expect(heldPass).toHaveBeenCalled()
      const [items, boxes, , width, stripY, label] = heldPass.mock.calls.at(-1)!
      expect(items.map(held => held.id)).toEqual(['wand'])
      expect(boxes.map(box => box.id)).toEqual(['wand'])
      expect([width, stripY, label]).toEqual([viewW, viewH, cavern.name])
      expect(order.slice(-3)).toEqual(['world', 'hud', 'held'])
      runtime.dispose()
    } finally {
      world.mockRestore(); hud.mockRestore(); heldPass.mockRestore(); getContext.mockRestore()
    }
  })

  it('steps the cavern on the one fixed clock: at most the cap a frame, and a stall is dropped, not owed', () => {
    const journey = new LabyrinthJourney()
    const shell = {
      journey: () => journey, leave: () => {}, enter: () => {}, message: () => {}, sound: () => {}, seat: () => null, seatSeed: () => null,
    } as unknown as RuntimeShell
    const host = document.createElement('div')
    document.body.append(host)
    const cavern = SIDE_CAVERNS[0]!
    const runtime = new SideCavernRuntime(host, cavern, shell)
    runtime.show({ from: 'above', seat: { entrance: 'x/y', place: cavern.id }, arrive: 'mouth' })
    const step = vi.spyOn(runtime.run, 'step')
    const still = { left: false, right: false, up: false, down: false }
    runtime.update(1, still)
    expect(step).toHaveBeenCalledTimes(MAX_STEPS_PER_FRAME)
    step.mockClear()
    runtime.update(1 / 60, still)
    expect(step.mock.calls.length).toBeLessThanOrEqual(1)
    runtime.dispose()
    host.remove()
  })
})
