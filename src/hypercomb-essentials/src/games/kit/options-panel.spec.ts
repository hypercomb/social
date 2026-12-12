// @vitest-environment jsdom
// The shared options panel: switches that change on a click, sliders that
// step and clamp, buttons, focus that wraps, and a look with square corners.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { OptionsPanel, OPTIONS_PANEL_CSS, sliderValue, type OptionSpec } from './options-panel.js'

let host: HTMLElement
let state: { on: boolean; level: number; ran: number; closed: number }

function specs(): OptionSpec[] {
  return [
    { kind: 'switch', id: 'glow', name: 'Glow', does: 'Makes it glow.', get: () => state.on, set: on => { state.on = on } },
    { kind: 'slider', id: 'level', name: 'Level', min: 50, max: 100, step: 5, get: () => state.level, set: value => { state.level = value }, text: value => `${value}%` },
    { kind: 'button', id: 'go', name: 'Play on', run: () => { state.ran++ } },
  ]
}

function key(panel: OptionsPanel, value: string, init: KeyboardEventInit = {}): { used: boolean; event: KeyboardEvent } {
  const event = new KeyboardEvent('keydown', { key: value, bubbles: true, cancelable: true, ...init })
  return { used: panel.keyDown(event), event }
}

beforeEach(() => {
  host = document.createElement('div')
  document.body.append(host)
  state = { on: false, level: 100, ran: 0, closed: 0 }
})

afterEach(() => { document.body.replaceChildren() })

describe('the options panel', () => {
  it('opens as a modal dialog of switches, sliders and buttons, focus on the first control', () => {
    const panel = new OptionsPanel(host, specs, { title: 'Options', note: 'A note.' })
    expect(panel.isOpen).toBe(false)
    panel.open()
    const dialog = host.querySelector('[role="dialog"]')!
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(dialog.textContent).toContain('A note.')
    const toggle = dialog.querySelector<HTMLButtonElement>('[role="switch"]')!
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    expect(document.activeElement).toBe(toggle)
    const slider = dialog.querySelector<HTMLElement>('[role="slider"]')!
    expect(slider.tabIndex).toBe(0)
    expect([slider.getAttribute('aria-valuemin'), slider.getAttribute('aria-valuemax'), slider.getAttribute('aria-valuenow'), slider.getAttribute('aria-valuetext')])
      .toEqual(['50', '100', '100', '100%'])
    expect(dialog.querySelector('[data-option="go"]')?.textContent).toBe('Play on')
    panel.close()
    expect(panel.isOpen).toBe(false)
    expect(host.querySelector('[role="dialog"]')).toBeNull()
  })

  it('flips a switch on a click and on Enter or Space pressed on it, never on a Space let go', () => {
    const panel = new OptionsPanel(host, specs)
    panel.open()
    const toggle = host.querySelector<HTMLButtonElement>('[role="switch"]')!
    toggle.click()
    expect(state.on).toBe(true)
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    toggle.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', bubbles: true, cancelable: true }))
    expect(state.on).toBe(true)
    expect(key(panel, ' ').used).toBe(true)
    expect(state.on).toBe(false)
    expect(key(panel, ' ', { repeat: true }).used).toBe(true)
    expect(state.on).toBe(false)
    expect(key(panel, 'Enter').used).toBe(true)
    expect(state.on).toBe(true)
  })

  it('steps a slider with the arrows, jumps with Home and End, and clamps it to its range', () => {
    const panel = new OptionsPanel(host, specs)
    panel.open()
    const slider = host.querySelector<HTMLElement>('[role="slider"]')!
    slider.focus()
    expect(key(panel, 'ArrowRight').used).toBe(true)
    expect(state.level).toBe(100)
    key(panel, 'ArrowLeft')
    expect(state.level).toBe(95)
    expect(slider.getAttribute('aria-valuenow')).toBe('95')
    expect(slider.getAttribute('aria-valuetext')).toBe('95%')
    key(panel, 'Home')
    expect(state.level).toBe(50)
    key(panel, 'ArrowDown')
    expect(state.level).toBe(50)
    key(panel, 'End')
    expect(state.level).toBe(100)
    expect(sliderValue({ min: 50, max: 100, step: 5 }, 12)).toBe(50)
    expect(sliderValue({ min: 50, max: 100, step: 5 }, 260)).toBe(100)
    expect(sliderValue({ min: 50, max: 100, step: 5 }, 73)).toBe(75)
    expect(sliderValue({ min: 50, max: 100, step: 5 }, Number.NaN)).toBe(50)
  })

  it('walks the controls with Tab and Shift+Tab, and wraps at either end', () => {
    const panel = new OptionsPanel(host, specs)
    panel.open()
    const controls = [...host.querySelectorAll<HTMLElement>('[role="switch"], [role="slider"], [data-option="go"]')]
    expect(document.activeElement).toBe(controls[0])
    const tab = key(panel, 'Tab')
    expect(tab.used).toBe(true)
    expect(tab.event.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(controls[1])
    key(panel, 'Tab')
    expect(document.activeElement).toBe(controls[2])
    key(panel, 'Tab')
    expect(document.activeElement).toBe(controls[0])
    key(panel, 'Tab', { shiftKey: true })
    expect(document.activeElement).toBe(controls[2])
  })

  it('runs a button, and asks the game to close on a click outside the card', () => {
    const panel = new OptionsPanel(host, specs, { closed: () => { state.closed++ } })
    panel.open()
    host.querySelector<HTMLButtonElement>('[data-option="go"]')!.click()
    expect(state.ran).toBe(1)
    host.querySelector<HTMLElement>('.hc-options-card')!.click()
    expect(state.closed).toBe(0)
    host.querySelector<HTMLElement>('.hc-options')!.click()
    expect(state.closed).toBe(1)
  })

  it('holds only the events that happen on it, and takes no key while closed', () => {
    const panel = new OptionsPanel(host, specs)
    const outside = new KeyboardEvent('keydown', { key: 'Tab' })
    expect(panel.keyDown(outside)).toBe(false)
    panel.open()
    const inside = new Event('wheel', { bubbles: true })
    host.querySelector('.hc-options-card')!.dispatchEvent(inside)
    expect(panel.holds(inside)).toBe(true)
    const beside = new Event('wheel', { bubbles: true })
    host.dispatchEvent(beside)
    expect(panel.holds(beside)).toBe(false)
  })

  it('asks for its list on every opening', () => {
    let count = 1
    const panel = new OptionsPanel(host, () => specs().slice(0, count))
    panel.open()
    expect(host.querySelectorAll('[data-option]')).toHaveLength(1)
    panel.close()
    count = 3
    panel.open()
    expect(host.querySelectorAll('[data-option]')).toHaveLength(3)
  })

  it('rounds no corner past 4px, except round things at 50%', () => {
    const radii = [...OPTIONS_PANEL_CSS.matchAll(/border-radius:([^;}]+)/g)].map(match => match[1]!.trim())
    expect(radii.length).toBeGreaterThan(0)
    for (const radius of radii) expect(radius === '50%' || /^[0-4]px$/.test(radius), radius).toBe(true)
  })
})
