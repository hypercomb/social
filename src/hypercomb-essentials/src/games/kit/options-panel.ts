// games/kit/options-panel.ts
//
// One options panel for every game: a dialog of switches, sliders and
// buttons, built from a list each game supplies. A game keeps only its list
// and its own record; the panel keeps nothing.
//
// A switch is a button with role "switch" and changes on a click (Enter and
// Space press it). A slider is a focusable element with role "slider":
// dragged with the pointer, stepped with the arrow keys, sent to its ends
// with Home and End. Tab and Shift+Tab walk the controls and wrap.
//
// The game's key guard stops every key at the window while the panel is
// open, so the panel never hears a key itself: the game hands each one to
// `keyDown`, and `holds` says whether an event belongs to the panel.

export type OptionSpec =
  | { readonly kind: 'switch'; readonly id: string; readonly name: string; readonly does: string; get(): boolean; set(on: boolean): void }
  | {
    readonly kind: 'slider'; readonly id: string; readonly name: string; readonly min: number; readonly max: number; readonly step: number
    get(): number; set(value: number): void; text(value: number): string
  }
  | { readonly kind: 'button'; readonly id: string; readonly name: string; run(): void }

/** What a game may tell the panel besides its list. */
export interface OptionsPanelHooks {
  /** The dialog's heading. */
  readonly title?: string
  /** One line under the heading. */
  readonly note?: string
  /** A click outside the card asks to close: the game resumes. Without it the panel just closes. */
  closed?(): void
}

type SliderSpec = Extract<OptionSpec, { kind: 'slider' }>

/** The value a slider may hold: inside its range, on its step. */
export function sliderValue(spec: Pick<SliderSpec, 'min' | 'max' | 'step'>, raw: number): number {
  if (!Number.isFinite(raw)) return spec.min
  const step = spec.step > 0 ? spec.step : 1
  const snapped = spec.min + Math.round((raw - spec.min) / step) * step
  return Math.min(spec.max, Math.max(spec.min, snapped))
}

const FOCUSABLE = 'button:not(:disabled), [role="slider"]'

function node<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const result = document.createElement(tag)
  result.className = className
  if (text) result.textContent = text
  return result
}

export class OptionsPanel {
  readonly #host: HTMLElement
  readonly #specs: () => readonly OptionSpec[]
  readonly #hooks: OptionsPanelHooks
  #element: HTMLElement | null = null
  #shown: readonly OptionSpec[] = []

  /** `specs` is asked each time the panel opens, so a list may change between openings. */
  constructor(host: HTMLElement, specs: () => readonly OptionSpec[], hooks: OptionsPanelHooks = {}) {
    this.#host = host
    this.#specs = specs
    this.#hooks = hooks
  }

  get host(): HTMLElement { return this.#host }
  get specs(): readonly OptionSpec[] { return this.#specs() }
  get isOpen(): boolean { return !!this.#element }
  /** The dialog while it is open. */
  get element(): HTMLElement | null { return this.#element }

  open(): void {
    if (this.#element) return
    this.#shown = this.#specs()
    this.#element = this.#build(this.#shown)
    this.#host.append(this.#element)
    this.#focusables()[0]?.focus({ preventScroll: true })
  }

  close(): void {
    this.#element?.remove()
    this.#element = null
  }

  /** True when the event happened on the open panel. */
  holds(event: Event): boolean {
    const element = this.#element
    if (!element) return false
    const origin = event.composedPath?.()[0] ?? event.target
    return origin instanceof Node && element.contains(origin)
  }

  /** A key while the panel is open; true when the panel took it. */
  keyDown(event: KeyboardEvent): boolean {
    if (!this.#element) return false
    const key = event.key
    if (key === 'Tab') {
      event.preventDefault()
      this.#moveFocus(event.shiftKey ? -1 : 1)
      return true
    }
    const focused = this.#focusables().find(control => control === document.activeElement)
    if (!focused) return false
    if (focused.getAttribute('role') === 'slider') {
      const spec = this.#shown.find(candidate => candidate.id === focused.dataset['option'])
      if (spec?.kind !== 'slider') return false
      const now = spec.get()
      const next = key === 'ArrowRight' || key === 'ArrowUp' ? now + spec.step
        : key === 'ArrowLeft' || key === 'ArrowDown' ? now - spec.step
          : key === 'Home' ? spec.min
            : key === 'End' ? spec.max
              : null
      if (next === null) return false
      event.preventDefault()
      this.#setSlider(spec, focused, next)
      return true
    }
    if ((key === 'Enter' || key === ' ') && focused instanceof HTMLButtonElement) {
      event.preventDefault()
      // A key held down before the panel opened repeats in: that is no press.
      if (!event.repeat) focused.click()
      return true
    }
    return false
  }

  dispose(): void { this.close() }

  // -- building -----------------------------------------------------------------

  #build(specs: readonly OptionSpec[]): HTMLElement {
    const backdrop = node('div', 'hc-options')
    backdrop.setAttribute('role', 'dialog')
    backdrop.setAttribute('aria-modal', 'true')
    backdrop.setAttribute('aria-label', this.#hooks.title ?? 'Options')
    const style = node('style', '')
    style.textContent = OPTIONS_PANEL_CSS
    const card = node('div', 'hc-options-card')
    card.append(node('h2', 'hc-options-title', this.#hooks.title ?? 'Options'))
    if (this.#hooks.note) card.append(node('p', 'hc-options-note', this.#hooks.note))
    const list = node('div', 'hc-options-list')
    const buttons = node('div', 'hc-options-buttons')
    for (const spec of specs) {
      if (spec.kind === 'switch') list.append(this.#switch(spec))
      else if (spec.kind === 'slider') list.append(this.#slider(spec))
      else buttons.append(this.#button(spec))
    }
    card.append(list, buttons)
    backdrop.append(style, card)
    // A click on the space around the card closes the panel.
    backdrop.addEventListener('click', event => {
      if (event.target !== backdrop) return
      if (this.#hooks.closed) this.#hooks.closed()
      else this.close()
    })
    return backdrop
  }

  #switch(spec: Extract<OptionSpec, { kind: 'switch' }>): HTMLElement {
    const row = node('div', 'hc-options-row')
    const control = node('button', 'hc-options-switch')
    control.type = 'button'
    control.setAttribute('role', 'switch')
    control.dataset['option'] = spec.id
    const words = node('span', 'hc-options-words')
    const name = node('span', 'hc-options-name', spec.name)
    name.id = `hc-options-${spec.id}`
    words.append(name, node('span', 'hc-options-does', spec.does))
    control.setAttribute('aria-labelledby', name.id)
    control.append(node('span', 'hc-options-knob'))
    const paint = (): void => {
      const on = spec.get()
      control.setAttribute('aria-checked', on ? 'true' : 'false')
      control.classList.toggle('on', on)
    }
    paint()
    control.addEventListener('click', () => { spec.set(!spec.get()); paint() })
    row.append(words, control)
    return row
  }

  #slider(spec: SliderSpec): HTMLElement {
    const row = node('div', 'hc-options-row hc-options-slider-row')
    const name = node('span', 'hc-options-name', spec.name)
    name.id = `hc-options-${spec.id}`
    const control = node('div', 'hc-options-slider')
    control.setAttribute('role', 'slider')
    control.tabIndex = 0
    control.dataset['option'] = spec.id
    control.setAttribute('aria-labelledby', name.id)
    control.setAttribute('aria-valuemin', String(spec.min))
    control.setAttribute('aria-valuemax', String(spec.max))
    const fill = node('span', 'hc-options-fill')
    const value = node('span', 'hc-options-value')
    control.append(fill)
    row.append(name, control, value)
    this.#paintSlider(spec, control, sliderValue(spec, spec.get()))
    const dragTo = (clientX: number): void => {
      const box = control.getBoundingClientRect()
      if (!(box.width > 0)) return
      const share = Math.min(1, Math.max(0, (clientX - box.left) / box.width))
      this.#setSlider(spec, control, spec.min + share * (spec.max - spec.min))
    }
    control.addEventListener('pointerdown', event => {
      if (event.button !== 0) return
      control.setPointerCapture?.(event.pointerId)
      control.focus({ preventScroll: true })
      dragTo(event.clientX)
    })
    control.addEventListener('pointermove', event => {
      if (control.hasPointerCapture?.(event.pointerId)) dragTo(event.clientX)
    })
    return row
  }

  #button(spec: Extract<OptionSpec, { kind: 'button' }>): HTMLElement {
    const control = node('button', 'hc-options-button', spec.name)
    control.type = 'button'
    control.dataset['option'] = spec.id
    control.addEventListener('click', () => spec.run())
    return control
  }

  #setSlider(spec: SliderSpec, control: HTMLElement, raw: number): void {
    const next = sliderValue(spec, raw)
    if (next !== spec.get()) spec.set(next)
    this.#paintSlider(spec, control, sliderValue(spec, spec.get()))
  }

  #paintSlider(spec: SliderSpec, control: HTMLElement, value: number): void {
    const text = spec.text(value)
    control.setAttribute('aria-valuenow', String(value))
    control.setAttribute('aria-valuetext', text)
    const span = spec.max - spec.min
    const share = span > 0 ? (value - spec.min) / span : 0
    control.style.setProperty('--hc-options-share', String(share))
    const shown = control.parentElement?.querySelector('.hc-options-value')
    if (shown) shown.textContent = text
  }

  /** The panel's controls in the order they stand on the page. */
  #focusables(): HTMLElement[] {
    if (!this.#element) return []
    return [...this.#element.querySelectorAll<HTMLElement>(FOCUSABLE)]
      .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
  }

  #moveFocus(direction: 1 | -1): void {
    const controls = this.#focusables()
    if (!controls.length) return
    const index = controls.findIndex(control => control === document.activeElement)
    const next = index < 0 ? (direction > 0 ? 0 : controls.length - 1) : (index + direction + controls.length) % controls.length
    controls[next]?.focus({ preventScroll: true })
  }
}

/** The panel's look: plain, square-cornered, readable over any game. */
export const OPTIONS_PANEL_CSS = `
.hc-options{position:absolute;inset:0;z-index:60;display:grid;place-items:center;padding:14px;background:#050a14b8;color:#eef1f6;font:14px system-ui,sans-serif}
.hc-options-card{width:min(100%,440px);max-height:100%;overflow:auto;display:flex;flex-direction:column;gap:12px;padding:20px;border:1px solid #c8d4e455;border-radius:4px;background:#14202f;box-shadow:0 18px 60px #0008}
.hc-options-title{margin:0;font-size:18px}
.hc-options-note{margin:0;font-size:12px;line-height:1.5;color:#b8c6d6}
.hc-options-list{display:flex;flex-direction:column;gap:10px}
.hc-options-row{display:flex;align-items:center;gap:12px}
.hc-options-words{flex:1;display:flex;flex-direction:column;gap:2px}
.hc-options-name{font-size:13px}
.hc-options-does{font-size:11px;color:#a9b8c9}
.hc-options-switch{position:relative;flex:none;width:44px;height:24px;padding:0;border:1px solid #c8d4e477;border-radius:4px;background:#24344a;cursor:pointer}
.hc-options-switch.on{background:#3f7d5c;border-color:#9fe0bc}
.hc-options-knob{position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#eef1f6;transition:left .12s}
.hc-options-switch.on .hc-options-knob{left:23px}
.hc-options-slider-row .hc-options-name{width:110px;flex:none}
.hc-options-slider{position:relative;flex:1;height:24px;border:1px solid #c8d4e455;border-radius:4px;background:#24344a;cursor:pointer;touch-action:none}
.hc-options-fill{position:absolute;left:0;top:0;bottom:0;width:calc(var(--hc-options-share, 0) * 100%);border-radius:4px;background:#5b7fae}
.hc-options-value{width:48px;flex:none;text-align:right;font-size:12px;font-variant-numeric:tabular-nums;color:#d6dfeb}
.hc-options-buttons{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end}
.hc-options-button{padding:7px 12px;border:1px solid #c8d4e466;border-radius:4px;background:#2b4361;color:inherit;font:inherit;font-size:13px;cursor:pointer}
.hc-options button:focus-visible,.hc-options [role="slider"]:focus-visible{outline:2px solid #ffd88a;outline-offset:2px}
@media(prefers-reduced-motion:reduce){.hc-options-knob{transition:none}}
`
