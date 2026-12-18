// games/bubble/shell/page.spec.ts

import { afterEach, describe, expect, it, vi } from 'vitest'
import { MousewheelZoomInput } from '../../../navigation/zoom/mousewheel-zoom.input.js'
import { buildBubblePage, type BubblePage } from './page.js'

const STYLE = '#bubblebee-shell-styles'
const pages: BubblePage[] = []

function build(): BubblePage {
  const page = buildBubblePage()
  pages.push(page)
  document.body.appendChild(page.root)
  return page
}

afterEach(() => {
  for (const page of pages.splice(0)) page.remove()
})

describe('the page', () => {
  it('is a full-screen dialog above the hive holding the canvas and four buttons', () => {
    const page = build()
    expect(page.root.getAttribute('role')).toBe('dialog')
    expect(page.root.getAttribute('aria-label')).toBe('Bubblebee')
    expect(Number(page.root.style.zIndex)).toBeGreaterThanOrEqual(2147483000)
    expect(page.root.contains(page.canvas)).toBe(true)
    expect(page.canvas.tagName).toBe('CANVAS')
    for (const button of [page.optionsButton, page.pauseButton, page.muteButton, page.closeButton]) {
      expect(page.root.contains(button)).toBe(true)
      expect(button.type).toBe('button')
      expect(button.querySelector('svg')).not.toBeNull()
    }
    expect(page.closeButton.getAttribute('aria-label')).toBe('Close (Esc)')
    expect(page.pausedBanner.hidden).toBe(true)
    expect(document.querySelector(STYLE)).not.toBeNull()
  })

  it('puts an options button first in the corner, named for its key', () => {
    const page = build()
    const corner = page.optionsButton.parentElement!
    expect(Array.from(corner.children)).toEqual([page.optionsButton, page.pauseButton, page.muteButton, page.closeButton])
    expect(page.optionsButton.type).toBe('button')
    expect(page.optionsButton.getAttribute('aria-label')).toBe('Options (Tab)')
    expect(page.optionsButton.getAttribute('aria-haspopup')).toBe('dialog')
    expect(page.optionsButton.getAttribute('aria-expanded')).toBe('false')
    // Its own drawing: six petals and an open middle.
    expect(page.optionsButton.querySelectorAll('svg path')).toHaveLength(7)
  })

  it('shows the options panel over the play, the paused card hidden behind it while it is open', () => {
    const page = build()
    const panel = document.createElement('div')
    page.setPaused(true)
    page.setOptions(panel)
    expect(page.root.contains(panel)).toBe(true)
    // Under the corner buttons, which stay at hand.
    expect(panel.nextElementSibling).toBe(page.optionsButton.parentElement)
    expect(page.pausedBanner.hidden).toBe(true)
    expect(page.optionsButton.getAttribute('aria-expanded')).toBe('true')
    page.setPaused(true)
    expect(page.pausedBanner.hidden).toBe(true)
    page.setOptions(null)
    expect(panel.isConnected).toBe(false)
    expect(page.optionsButton.getAttribute('aria-expanded')).toBe('false')
    // Still paused: the card comes back.
    expect(page.pausedBanner.hidden).toBe(false)
    page.setOptions(panel)
    page.setPaused(false)
    page.setOptions(null)
    expect(page.pausedBanner.hidden).toBe(true)
  })

  it('shows mute and pause as they are', () => {
    const page = build()
    page.setMuted(true)
    expect(page.muteButton.getAttribute('aria-pressed')).toBe('true')
    expect(page.muteButton.getAttribute('aria-label')).toBe('Sound on (M)')
    page.setMuted(false)
    expect(page.muteButton.getAttribute('aria-pressed')).toBe('false')
    page.setPaused(true)
    expect(page.pausedBanner.hidden).toBe(false)
    expect(page.pausedBanner.textContent).toContain('Paused')
    expect(page.pauseButton.getAttribute('aria-label')).toBe('Play on (P)')
    page.setPaused(false)
    expect(page.pausedBanner.hidden).toBe(true)
  })

  it('says in words why a game could not start', () => {
    const page = build()
    page.showMessage('the engine is not built yet')
    const message = page.root.querySelector<HTMLElement>('[role="alert"]')!
    expect(message.hidden).toBe(false)
    expect(message.textContent).toContain('the engine is not built yet')
  })

  it('keeps its corners at 4px or round, and fetches nothing', () => {
    build()
    const css = document.querySelector(STYLE)!.textContent ?? ''
    for (const [, value] of css.matchAll(/border-radius:([^;}]+)/g)) {
      expect(['50%', '4px'], value).toContain(value.trim())
    }
    expect(css).not.toMatch(/url\(|@import|@font-face/)
  })

  it('owns the wheel over it, so the hive\'s wheel zoom underneath stays still', () => {
    // The hive's own wheel zoom, attached as at boot to a full-screen canvas under the page.
    const hive = document.createElement('canvas')
    document.body.appendChild(hive)
    const ioc = { get: (): undefined => undefined, register: (): void => undefined }
    Object.defineProperty(window, 'ioc', { configurable: true, writable: true, value: ioc })
    const zoom = { zoomByFactor: vi.fn(), zoomToScale: vi.fn(), currentScale: () => 1 }
    const input = new MousewheelZoomInput()
    input.attach(zoom, hive)
    try {
      const page = build()
      expect(page.root.hasAttribute('data-consumes-wheel')).toBe(true)
      page.canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true }))
      expect(zoom.zoomToScale).not.toHaveBeenCalled()
      // The same wheel at the hive itself does zoom it.
      hive.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true }))
      expect(zoom.zoomToScale).toHaveBeenCalledTimes(1)
    } finally {
      input.detach()
      hive.remove()
      Reflect.deleteProperty(window, 'ioc')
    }
  })

  it('gives thumbs a fifth button for the shot range, locked with no letter until a stop is set', () => {
    const page = build()
    const range = page.touchPad.querySelector<HTMLButtonElement>('[data-control="range"]')!
    expect(Array.from(page.touchPad.querySelectorAll<HTMLElement>('[data-control]')).map(button => button.dataset['control']))
      .toEqual(['left', 'right', 'blow', 'jump', 'range'])
    expect(range.querySelector('svg')).not.toBeNull()
    expect(range.classList.contains('bb-locked')).toBe(true)
    expect(range.querySelector('.bb-touch-letter')!.textContent).toBe('')
    page.setRange('L', false)
    expect(range.classList.contains('bb-locked')).toBe(false)
    expect(range.querySelector('.bb-touch-letter')!.textContent).toBe('L')
    expect(range.querySelector<SVGElement>('.bb-touch-lock')!.style.display).toBe('none')
    expect(range.getAttribute('aria-label')).toBe('Shot range: L')
    page.setRange('N', true)
    expect(range.classList.contains('bb-locked')).toBe(true)
    expect(range.querySelector<SVGElement>('.bb-touch-lock')!.style.display).toBe('')
  })

  it('shows "Gathering parts…" only while asked', () => {
    const page = build()
    expect(page.gathering.hidden).toBe(true)
    expect(page.gathering.textContent).toBe('Gathering parts…')
    page.setGathering(true)
    expect(page.gathering.hidden).toBe(false)
    page.setGathering(false)
    expect(page.gathering.hidden).toBe(true)
  })

  it('styles the tooltip: no pointer, a 16rem cap, rem text, a 4px corner', () => {
    build()
    const css = document.querySelector(STYLE)!.textContent ?? ''
    const rule = /\.bb-tooltip\{([^}]*)\}/.exec(css)![1]
    expect(rule).toContain('pointer-events:none')
    expect(rule).toContain('max-width:16rem')
    expect(rule).toContain('border-radius:4px')
    expect(rule).toMatch(/font-size:[\d.]+rem/)
    expect(css).toContain('--bb-ink:')
    expect(css).not.toContain('.bb-slider')
  })

  it('shows the Charms row with five coloured counts and the next unlock, and hides it on null (§1.191)', () => {
    const page = build()
    expect(page.charms.hidden).toBe(true)
    page.setCharms({ coral: 7, saffron: 0, jade: 2, azure: 0, violet: 1 }, 'Next: a fourth shop shelf (7/10 coral)')
    expect(page.charms.hidden).toBe(false)
    expect(page.charms.querySelector('.bb-charms-name')!.textContent).toBe('Charms')
    const counts = Array.from(page.charms.querySelectorAll<HTMLElement>('.bb-charm-count'))
    expect(counts.map(count => count.dataset['colour'])).toEqual(['coral', 'saffron', 'jade', 'azure', 'violet'])
    expect(counts.map(count => count.querySelector('.bb-charm-number')!.textContent)).toEqual(['7', '0', '2', '0', '1'])
    expect(counts[0].getAttribute('aria-label')).toBe('7 coral')
    // Five distinct colours, one a dot.
    const dots = new Set(counts.map(count => count.querySelector<HTMLElement>('.bb-charm-dot')!.style.background))
    expect(dots.size).toBe(5)
    expect(page.charms.querySelector('.bb-charms-next')!.textContent).toBe('Next: a fourth shop shelf (7/10 coral)')
    page.setCharms(null, '')
    expect(page.charms.hidden).toBe(true)
  })

  it('takes itself and its styles away, once, leaving another page its styles', () => {
    const first = build()
    const second = build()
    first.remove()
    first.remove()
    expect(document.body.contains(first.root)).toBe(false)
    expect(document.querySelector(STYLE)).not.toBeNull()
    second.remove()
    expect(document.querySelector('.bb-overlay')).toBeNull()
    expect(document.querySelector(STYLE)).toBeNull()
  })
})
