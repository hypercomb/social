// @vitest-environment jsdom
// Options for Solomon's Kingdom: the list (switches, charms, sliders, buttons, written
// through the one options document) and the panel in both overlays — Tab
// opens it and pauses play, every way back to play closes it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_OPTIONS, OPTIONS_MEANING, type SolomonsKingdomOptions, type optionsDoc } from '../hive/options-doc.js'
import { solomonsKingdomOptionSpecs, SOLOMONS_KINGDOM_LOOK_HEADING, SOLOMONS_KINGDOM_OPTIONS_NOTE, OPTION_SLIDER_STEP } from './options.js'
import { MENU_OPTIONS_ROW } from './game-menu.js'
import type { RoomDef } from '../rooms/labyrinth-rooms.js'
import type { LoadedTileRoom } from '../hive/tile-surface.js'
import { SolomonLabyrinthOverlay } from './overlay.js'
import { IslandRuntime } from './place-runtimes.js'
import { SolomonOverlay } from './designer-overlay.js'

const native = vi.hoisted(() => ({ create: vi.fn() }))
vi.mock('../hive/tile-surface.js', async importOriginal => {
  const real = await importOriginal<typeof import('../hive/tile-surface.js')>()
  return { ...real, createSolomonTileSurface: native.create }
})
/** Every level the overlays set on their sound: [channel, 0..1]. */
const audioLevels = vi.hoisted((): [string, number][] => [])
vi.mock('../../audio.js', () => ({
  GameAudio: class {
    muted = true
    unlock(): void {}
    tone(): void {}
    noise(): void {}
    duck(): void {}
    toggleMuted(): boolean { return this.muted = !this.muted }
    startAmbience(): void {}
    stopAmbience(): void {}
    level(channel: string, value: number): void { audioLevels.push([channel, value]) }
    output(): null { return null }
    dispose(): void {}
  },
}))

/** A store that keeps every pool document written, by meaning. Nothing is read back. */
function fakeStore(): { readonly written: { meaning: string; value: unknown }[] } & Record<string, (...args: never[]) => Promise<unknown>> {
  const written: { meaning: string; value: unknown }[] = []
  return {
    written: written as never,
    getPool: async (meaning: string) => ({ meaning }),
    openPool: async () => null,
    getPoolDoc: async () => null,
    putPoolDoc: async (pool: { meaning: string }, bytes: ArrayBuffer) => {
      written.push({ meaning: pool.meaning, value: JSON.parse(new TextDecoder().decode(bytes)) })
      return null
    },
  }
}

/** The level last set on a channel. */
const lastLevel = (channel: string): number | undefined => audioLevels.filter(([name]) => name === channel).at(-1)?.[1]

async function settle(): Promise<void> { for (let i = 0; i < 12; i++) await Promise.resolve() }

describe('the options list', () => {
  /** The options document's two members the list uses, keeping every write. */
  function doc(): { document: ReturnType<typeof optionsDoc>; writes: SolomonsKingdomOptions[] } {
    const writes: SolomonsKingdomOptions[] = []
    let value: SolomonsKingdomOptions = DEFAULT_OPTIONS
    const document = { get value() { return value }, write: (next: SolomonsKingdomOptions) => { value = next; writes.push(next) } }
    return { document: document as unknown as ReturnType<typeof optionsDoc>, writes }
  }

  it('lists the switches, one per charm held, the sliders and the two buttons, in that order', () => {
    const { document } = doc()
    const specs = solomonsKingdomOptionSpecs(document, [{ id: 'slow-wick', name: 'Slow Wick' }], () => {}, () => {})
    expect(specs.map(spec => `${spec.kind}:${spec.id}:${spec.name}`)).toEqual([
      'switch:aimAssist:Wand aim assist',
      'switch:dowsing:Dowsing hints',
      'switch:hush:Hush slow-time',
      'switch:motion:Screen shake and flash',
      'switch:charm:slow-wick:Slow Wick',
      'slider:burn:Candle burn',
      'slider:music:Music',
      'slider:effects:Effects',
      'button:look:Look at the parts',
      'button:play-on:Play on',
    ])
    const burn = specs.find(spec => spec.id === 'burn')
    expect(burn?.kind === 'slider' && [burn.min, burn.max, burn.step]).toEqual([50, 100, OPTION_SLIDER_STEP])
  })

  it('writes every change through the options document, clamping a level to its range', () => {
    const { document, writes } = doc()
    const specs = solomonsKingdomOptionSpecs(document, [{ id: 'slow-wick', name: 'Slow Wick' }], () => {}, () => {})
    const switchOf = (id: string) => specs.find(spec => spec.id === id && spec.kind === 'switch') as Extract<typeof specs[number], { kind: 'switch' }>
    const sliderOf = (id: string) => specs.find(spec => spec.id === id && spec.kind === 'slider') as Extract<typeof specs[number], { kind: 'slider' }>
    switchOf('aimAssist').set(true)
    switchOf('charm:slow-wick').set(false)
    sliderOf('burn').set(10)
    expect(document.value.burn).toBe(50)
    sliderOf('burn').set(400)
    expect(document.value.burn).toBe(100)
    sliderOf('music').set(-5)
    expect(document.value).toMatchObject({ aimAssist: true, charms: { 'slow-wick': false }, music: 0 })
    expect(switchOf('charm:slow-wick').get()).toBe(false)
    expect(writes).toHaveLength(5)
    expect(writes.at(-1)).toMatchObject({ version: 1, aimAssist: true, burn: 100, music: 0, charms: { 'slow-wick': false } })
  })

  it('hands every record it writes to the overlay, once it is written', () => {
    const { document } = doc()
    const heard: SolomonsKingdomOptions[] = []
    const specs = solomonsKingdomOptionSpecs(document, [], () => {}, () => {}, options => heard.push(options))
    const music = specs.find(spec => spec.id === 'music') as Extract<typeof specs[number], { kind: 'slider' }>
    music.set(35)
    expect(heard.map(options => options.music)).toEqual([35])
    expect(heard[0]).toBe(document.value)
  })

  it('says the games’ mute wins over the levels', () => {
    expect(SOLOMONS_KINGDOM_OPTIONS_NOTE).toContain('mute')
    expect(SOLOMONS_KINGDOM_OPTIONS_NOTE).toContain('sit under it')
  })
})

describe('the options panel in the adventure', () => {
  let time = 0, nextFrame = 0
  const pendingFrames = new Map<number, FrameRequestCallback>()
  // One store for the file: the options document is one per page, bound to
  // the store it first finds.
  const store = fakeStore()
  let overlay: SolomonLabyrinthOverlay | null = null

  function frame(): void {
    time += 50
    const callbacks = [...pendingFrames.values()]
    pendingFrames.clear()
    for (const callback of callbacks) callback(time)
  }
  function key(type: 'keydown' | 'keyup', value: string, init: KeyboardEventInit = {}, target: EventTarget = window): KeyboardEvent {
    const event = new KeyboardEvent(type, { key: value, bubbles: true, cancelable: true, ...init })
    target.dispatchEvent(event)
    return event
  }
  function tap(value: string, init: KeyboardEventInit = {}): void { key('keydown', value, init); key('keyup', value, init) }
  const panel = (): HTMLElement | null => document.querySelector('.hc-options')
  const corner = (): HTMLButtonElement => document.querySelector<HTMLButtonElement>('.sol-options-open')!
  const option = (id: string): HTMLElement => document.querySelector<HTMLElement>(`.hc-options [data-option="${id}"]`)!
  const menu = (): HTMLElement => document.querySelector<HTMLElement>('.sol-menu')!

  function mount(): SolomonLabyrinthOverlay {
    const opened: SolomonLabyrinthOverlay = new SolomonLabyrinthOverlay(() => opened.unmount())
    overlay = opened
    opened.mount()
    frame()
    return opened
  }

  beforeEach(() => {
    localStorage.clear()
    time = nextFrame = 0
    pendingFrames.clear()
    store.written.length = 0
    vi.stubGlobal('ioc', { get: (key: string) => (key === '@hypercomb.social/Store' ? store : undefined) })
    native.create.mockReset().mockImplementation(() => ({ ensureRoom: async (room: RoomDef): Promise<LoadedTileRoom> => ({ room, level: room.level, roomSegments: [], tiles: [] }) }))
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    vi.stubGlobal('ResizeObserver', class { observe(): void {} disconnect(): void {} })
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { pendingFrames.set(++nextFrame, callback); return nextFrame })
    vi.stubGlobal('cancelAnimationFrame', (id: number) => pendingFrames.delete(id))
  })

  afterEach(() => {
    if (overlay?.isMounted()) overlay.unmount()
    overlay = null
    document.body.replaceChildren()
    localStorage.clear()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('opens on Tab and pauses play until the options close', () => {
    mount()
    const update = vi.spyOn(IslandRuntime.prototype, 'update')
    frame()
    expect(update).toHaveBeenCalled()
    expect(corner().getAttribute('aria-haspopup')).toBe('dialog')
    expect(corner().getAttribute('aria-expanded')).toBe('false')
    const tab = key('keydown', 'Tab')
    expect(tab.defaultPrevented).toBe(true)
    expect(panel()).not.toBeNull()
    expect(corner().getAttribute('aria-expanded')).toBe('true')
    update.mockClear()
    for (let i = 0; i < 6; i++) frame()
    expect(update).not.toHaveBeenCalled()
    tap('p')
    frame()
    frame()
    expect(update).toHaveBeenCalled()
  })

  it('leaves Shift+Tab to move the focus, never opening the options', () => {
    mount()
    const back = key('keydown', 'Tab', { shiftKey: true })
    expect(panel()).toBeNull()
    expect(back.defaultPrevented).toBe(false)
  })

  it('refuses Tab while the menu or the items table is open', () => {
    mount()
    tap('Escape')
    expect(menu().hidden).toBe(false)
    tap('Tab')
    expect(panel()).toBeNull()
    tap('Escape')
    tap('i')
    expect(document.querySelector<HTMLElement>('.sol-items')?.hidden).toBe(false)
    tap('Tab')
    expect(panel()).toBeNull()
  })

  it('closes on Escape, on P, on Play on, on a click outside the card, and from the corner button reopens', () => {
    mount()
    tap('Tab')
    tap('Escape')
    expect(panel()).toBeNull()
    expect(menu().hidden).toBe(true)
    tap('Tab')
    tap('p')
    expect(panel()).toBeNull()
    tap('Tab')
    ;(option('play-on') as HTMLButtonElement).click()
    expect(panel()).toBeNull()
    corner().click()
    expect(panel()).not.toBeNull()
    panel()!.click()
    expect(panel()).toBeNull()
    expect(corner().getAttribute('aria-expanded')).toBe('false')
  })

  it('leaves Ctrl+P and every other chord to the browser while the options are open, and stays paused', () => {
    mount()
    tap('Tab')
    const update = vi.spyOn(IslandRuntime.prototype, 'update')
    const print = key('keydown', 'p', { ctrlKey: true })
    key('keyup', 'p', { ctrlKey: true })
    const reload = key('keydown', 'r', { metaKey: true })
    const alt = key('keydown', 'x', { altKey: true })
    expect([print.defaultPrevented, reload.defaultPrevented, alt.defaultPrevented]).toEqual([false, false, false])
    expect(panel()).not.toBeNull()
    for (let i = 0; i < 4; i++) frame()
    expect(update).not.toHaveBeenCalled()
  })

  it('closes when anything else resumes play: opening the menu puts the options away', () => {
    mount()
    tap('Tab')
    document.querySelector<HTMLButtonElement>('.sol-menu-open')!.click()
    expect(panel()).toBeNull()
    expect(menu().hidden).toBe(false)
  })

  it('opens from the menu’s footer row, which is chrome and not a tile, and backs out to the menu', () => {
    mount()
    tap('Escape')
    const footer = document.querySelector<HTMLButtonElement>('.sol-menu-footer')!
    expect(footer.textContent).toBe(MENU_OPTIONS_ROW)
    expect([...document.querySelectorAll('.sol-menu-tile')].some(tile => tile.textContent?.includes('Options'))).toBe(false)
    footer.click()
    expect(panel()).not.toBeNull()
    expect(menu().hidden).toBe(true)
    tap('Escape')
    expect(panel()).toBeNull()
    expect(menu().hidden).toBe(false)
  })

  it('keeps the focus inside the panel: Tab and Shift+Tab wrap around its controls', () => {
    mount()
    tap('Tab')
    const controls = [...panel()!.querySelectorAll<HTMLElement>('button, [role="slider"]')]
    expect(document.activeElement).toBe(controls[0])
    key('keydown', 'Tab', { shiftKey: true })
    expect(document.activeElement).toBe(controls.at(-1))
    key('keydown', 'Tab')
    expect(document.activeElement).toBe(controls[0])
    key('keydown', 'Tab')
    expect(document.activeElement).toBe(controls[1])
  })

  it('flips a switch once on Space: the Space let go is kept from pressing the switch a second time', () => {
    mount()
    tap('Tab')
    const aim = option('aimAssist') as HTMLButtonElement
    aim.focus()
    expect(aim.getAttribute('aria-checked')).toBe('false')
    key('keydown', ' ', {}, aim)
    expect(aim.getAttribute('aria-checked')).toBe('true')
    const up = key('keyup', ' ', {}, aim)
    expect(up.defaultPrevented).toBe(true)
    expect(aim.getAttribute('aria-checked')).toBe('true')
    aim.click()
    expect(aim.getAttribute('aria-checked')).toBe('false')
  })

  it('clamps the candle burn to 50 and 100 and writes the record through the document, never to localStorage', async () => {
    mount()
    tap('Tab')
    const burn = option('burn')
    burn.focus()
    key('keydown', 'Home')
    expect(burn.getAttribute('aria-valuenow')).toBe('50')
    key('keydown', 'ArrowLeft')
    expect(burn.getAttribute('aria-valuenow')).toBe('50')
    key('keydown', 'End')
    key('keydown', 'ArrowRight')
    expect(burn.getAttribute('aria-valuenow')).toBe('100')
    key('keydown', 'ArrowLeft')
    await settle()
    const written = store.written.filter(entry => entry.meaning === OPTIONS_MEANING).at(-1)
    expect(written?.value).toMatchObject({ version: 1, burn: 95 })
    expect(Object.keys(localStorage).some(name => name.includes('option'))).toBe(false)
  })

  it('sets its sound’s music and effects levels when it opens and whenever a slider moves', () => {
    audioLevels.length = 0
    mount()
    expect(audioLevels.map(([channel]) => channel)).toEqual(['music', 'effects'])
    tap('Tab')
    for (const [id, channel] of [['music', 'music'], ['effects', 'effects']] as const) {
      option(id).focus()
      key('keydown', 'Home')
      expect(lastLevel(channel)).toBe(0)
      key('keydown', 'ArrowRight')
      expect(lastLevel(channel)).toBe(OPTION_SLIDER_STEP / 100)
    }
  })

  it('lays the look view over the options inside the game; Escape takes it away first, then the options', () => {
    mount()
    tap('Tab')
    ;(option('look') as HTMLButtonElement).click()
    const look = document.querySelector('.sol-adventure > hc-game-look')
    expect(look).not.toBeNull()
    expect(look!.hasAttribute('embedded')).toBe(true)
    expect(look!.getAttribute('catalog')).toBe('@diamondcoreprocessor.com/SolomonsKingdomCatalog')
    tap('Escape')
    expect(document.querySelector('hc-game-look')).toBeNull()
    expect(panel()).not.toBeNull()
    tap('Escape')
    expect(panel()).toBeNull()
  })

  it('names the look view, and takes it away when it closes itself, leaving the options', () => {
    mount()
    tap('Tab')
    ;(option('look') as HTMLButtonElement).click()
    const look = document.querySelector('.sol-adventure > hc-game-look')!
    expect(look.getAttribute('heading')).toBe(SOLOMONS_KINGDOM_LOOK_HEADING)
    look.dispatchEvent(new CustomEvent('close', { bubbles: true }))
    expect(document.querySelector('hc-game-look')).toBeNull()
    expect(panel()).not.toBeNull()
    ;(option('look') as HTMLButtonElement).click()
    expect(document.querySelector('hc-game-look'), 'it opens again').not.toBeNull()
  })

  it('shows what the traveller holds as a row on the island', () => {
    mount()
    frame()
    const row = document.querySelector('.sol-adventure > .sol-held')
    expect(row).not.toBeNull()
    expect(row!.querySelectorAll('.sol-held-item').length).toBeGreaterThan(0)
  })

  it('rounds no corner of its own chrome past 4px', () => {
    mount()
    const css = [...document.querySelectorAll('style')].map(style => style.textContent ?? '').join('\n')
    for (const selector of ['.sol-options-open', '.sol-menu-footer']) {
      const rule = css.slice(css.indexOf(`${selector}{`)).split('}')[0]!
      const radius = /border-radius:([^;]+)/.exec(rule)?.[1]?.trim()
      expect(radius, selector).toBeDefined()
      expect(/^[0-4]px$/.test(radius!), `${selector} ${radius}`).toBe(true)
    }
  })
})

describe('the options panel in the designer', () => {
  let time = 0, nextFrame = 0
  const pendingFrames = new Map<number, FrameRequestCallback>()
  const store = fakeStore()
  let overlay: SolomonOverlay | null = null

  function frame(): void {
    time += 50
    const callbacks = [...pendingFrames.values()]
    pendingFrames.clear()
    for (const callback of callbacks) callback(time)
  }
  function key(type: 'keydown' | 'keyup', value: string, init: KeyboardEventInit = {}): KeyboardEvent {
    const event = new KeyboardEvent(type, { key: value, bubbles: true, cancelable: true, ...init })
    window.dispatchEvent(event)
    return event
  }
  function tap(value: string, init: KeyboardEventInit = {}): KeyboardEvent {
    const down = key('keydown', value, init)
    key('keyup', value, init)
    return down
  }
  function button(label: string, scope: ParentNode = document): HTMLButtonElement {
    const found = [...scope.querySelectorAll<HTMLButtonElement>('button')].find(candidate => candidate.textContent?.trim() === label)
    expect(found, `button ${label}`).toBeTruthy()
    return found!
  }
  const panel = (): HTMLElement | null => document.querySelector('.hc-options')
  const ask = (): HTMLElement | null => document.querySelector('.sol-ask')
  const designerRoot = (): HTMLElement | null => document.querySelector('.sol-overlay')

  function design(): SolomonOverlay {
    const opened: SolomonOverlay = new SolomonOverlay(() => opened.unmount())
    overlay = opened
    opened.mount()
    opened.showDesigner()
    frame()
    return opened
  }
  function playTest(): SolomonOverlay {
    const opened = design()
    button('▶ Test').click()
    frame()
    return opened
  }

  beforeEach(() => {
    localStorage.clear()
    time = nextFrame = 0
    pendingFrames.clear()
    store.written.length = 0
    vi.stubGlobal('ioc', { get: (key: string) => (key === '@hypercomb.social/Store' ? store : undefined) })
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    vi.stubGlobal('ResizeObserver', class { observe(): void {} disconnect(): void {} })
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { pendingFrames.set(++nextFrame, callback); return nextFrame })
    vi.stubGlobal('cancelAnimationFrame', (id: number) => pendingFrames.delete(id))
  })

  afterEach(() => {
    overlay?.unmount()
    overlay = null
    document.body.replaceChildren()
    localStorage.clear()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('opens on Tab in a play test, never while drawing, and Shift+Tab only moves the focus', () => {
    design()
    tap('Tab')
    expect(panel(), 'Tab walks the toolbar while drawing').toBeNull()
    button('▶ Test').click()
    frame()
    expect(tap('Tab', { shiftKey: true }).defaultPrevented).toBe(false)
    expect(panel()).toBeNull()
    expect(tap('Tab').defaultPrevented).toBe(true)
    expect(panel()).not.toBeNull()
  })

  it('refuses Tab while a question is up: Tab walks the question instead', () => {
    design()
    button('Import').click()
    expect(ask()).not.toBeNull()
    tap('Tab')
    expect(panel()).toBeNull()
    expect(ask()!.contains(document.activeElement)).toBe(true)
  })

  // That play waits under the options and picks up after them is step-cap.spec.ts's.
  it('closes on Escape, on P, on Play on and on a click outside the card', () => {
    playTest()
    tap('Tab')
    tap('Escape')
    expect(panel()).toBeNull()
    expect(designerRoot(), 'Escape closed the options, not the designer').not.toBeNull()
    tap('Tab')
    tap('p')
    expect(panel()).toBeNull()
    tap('Tab')
    ;(document.querySelector<HTMLButtonElement>('.hc-options [data-option="play-on"]')!).click()
    expect(panel()).toBeNull()
    tap('Tab')
    panel()!.click()
    expect(panel()).toBeNull()
    expect(designerRoot()).not.toBeNull()
  })

  it('sets its sound’s music and effects levels when it opens and whenever a slider moves', () => {
    audioLevels.length = 0
    playTest()
    expect(audioLevels.map(([channel]) => channel)).toEqual(['music', 'effects'])
    tap('Tab')
    const music = document.querySelector<HTMLElement>('.hc-options [data-option="music"]')!
    music.focus()
    key('keydown', 'End')
    expect(lastLevel('music')).toBe(1)
  })

  it('leaves Ctrl+P and the other chords to the browser while the options are open', () => {
    playTest()
    tap('Tab')
    for (const init of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) expect(tap('p', init).defaultPrevented).toBe(false)
    expect(panel()).not.toBeNull()
  })
})
