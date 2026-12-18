// games/bubble/shell/page.ts
//
// THE PAGE THE GAME IS PLAYED ON. One full-screen layer above the hive:
//
//   - the canvas, filling the viewport (the art fits its 512 × 448 screen
//     inside it and paints the margin itself);
//   - four small round buttons in the top corner: options, pause, mute, close;
//   - a "paused" card over the play, which a tap dismisses;
//   - the options panel (shell/options-panel.ts) over the play while it is open;
//   - on a touch screen, buttons for the yellow bee: walk left and right
//     under the left thumb, blow, jump and the shot range under the right
//     (the range button shows the bee's stop letter, dimmed with a lock
//     until the bee finds the reed pipe);
//   - a "Gathering parts…" line while the run's parts are still being read;
//   - on the title, the Charms row: each colour's count of charms taken, and
//     the next unlock's words (§1.191);
//   - the perk tooltip's styles (shell/perk-tooltip.ts makes the element).
//
// The page only builds and shows. What the buttons DO is the overlay's
// business, and the touch buttons are read by controls.ts through their
// `data-control`. The look is the garden's: cream buttons with a dark brown
// outline, honey when pressed. Icons are inline paths, so nothing is fetched.
// The panel's styles live here too, in the page's one style element.

import { CHARM_COLOURS } from '../engine/types.js'
import type { CharmColour } from '../engine/types.js'
import { BUBBLE_TITLE } from '../identity.js'
import type { BubbleControl } from './controls.js'
import { CHARM_COLOUR_NAMES, type CharmCounts } from './honey-jar.js'

export interface BubblePage {
  readonly root: HTMLDivElement
  readonly canvas: HTMLCanvasElement
  /** The first of the corner buttons. */
  readonly optionsButton: HTMLButtonElement
  readonly pauseButton: HTMLButtonElement
  readonly muteButton: HTMLButtonElement
  readonly closeButton: HTMLButtonElement
  readonly pausedBanner: HTMLDivElement
  readonly touchPad: HTMLDivElement
  /** The "Gathering parts…" line. */
  readonly gathering: HTMLDivElement
  /** Show the mute button as muted or not. */
  setMuted(muted: boolean): void
  /** Show or hide the paused card, and turn the pause button into a play button. */
  setPaused(paused: boolean): void
  /** Put the options panel over the play, or take it away (null). The
   *  paused card stays hidden behind an open panel. */
  setOptions(panel: HTMLElement | null): void
  /** Show the yellow bee's range stop letter on the range button, dimmed with a lock while it is locked. */
  setRange(letter: string, locked: boolean): void
  /** Show or hide "Gathering parts…". */
  setGathering(on: boolean): void
  /** The title's Charms row. */
  readonly charms: HTMLDivElement
  /** Show the Charms row with these counts and the next unlock's words, or hide it (null). */
  setCharms(counts: CharmCounts | null, next: string): void
  /** Say something went wrong, in words, over the play. */
  showMessage(text: string): void
  /** Take the page and its styles off the document. Harmless twice. */
  remove(): void
}

/** Above everything the hive draws, like the other game overlays. */
const OVERLAY_Z = 2147483000
const STYLE_ID = 'bubblebee-shell-styles'
const SVG_NS = 'http://www.w3.org/2000/svg'

interface IconPath {
  readonly d: string
  readonly filled?: boolean
}

/** The options icon, drawn here: six petals round an open middle, half a
 *  flower and half a cog. */
function petalCog(): IconPath[] {
  const point = (radius: number, angle: number): string =>
    `${(12 + radius * Math.cos(angle)).toFixed(2)} ${(12 + radius * Math.sin(angle)).toFixed(2)}`
  const petals = Array.from({ length: 6 }, (_, petal): IconPath => {
    const angle = (petal * Math.PI) / 3 - Math.PI / 2
    return {
      d: `M${point(5.6, angle)}Q${point(8.6, angle - 0.42)} ${point(10.2, angle)}Q${point(8.6, angle + 0.42)} ${point(5.6, angle)}z`,
      filled: true,
    }
  })
  return [...petals, { d: 'M12 8.7a3.3 3.3 0 1 1 0 6.6a3.3 3.3 0 1 1 0-6.6z' }]
}

const ICONS = {
  options: petalCog(),
  close: [{ d: 'M6.5 6.5l11 11' }, { d: 'M17.5 6.5l-11 11' }],
  pause: [{ d: 'M8.5 6v12' }, { d: 'M15.5 6v12' }],
  play: [{ d: 'M8.5 5.8L18.5 12 8.5 18.2z', filled: true }],
  sound: [
    { d: 'M3.8 9.6h3.6L12 6v12l-4.6-3.6H3.8z', filled: true },
    { d: 'M15.4 9.2a4 4 0 0 1 0 5.6' },
    { d: 'M17.9 6.7a7.6 7.6 0 0 1 0 10.6' },
  ],
  muted: [
    { d: 'M3.8 9.6h3.6L12 6v12l-4.6-3.6H3.8z', filled: true },
    { d: 'M15.6 9.6l4.8 4.8' },
    { d: 'M20.4 9.6l-4.8 4.8' },
  ],
  left: [{ d: 'M15.2 5.6L7.6 12l7.6 6.4z', filled: true }],
  right: [{ d: 'M8.8 5.6l7.6 6.4-7.6 6.4z', filled: true }],
  jump: [{ d: 'M5.6 15.4L12 8.2l6.4 7.2' }],
  blow: [{ d: 'M12 5.4a6.6 6.6 0 1 1 0 13.2a6.6 6.6 0 1 1 0-13.2z' }, { d: 'M8.9 10.6a3.3 3.3 0 0 1 2.4-2.4' }],
  // A reed pipe lying aslant, with two finger holes.
  range: [{ d: 'M4.6 17.2L17.4 4.4' }, { d: 'M8.6 13.2l.01 0' }, { d: 'M11.6 10.2l.01 0' }, { d: 'M17.4 4.4l2 2' }],
  lock: [{ d: 'M7.2 11h9.6v7.6H7.2z', filled: true }, { d: 'M9.2 11V8.6a2.8 2.8 0 0 1 5.6 0V11' }],
} satisfies Record<string, readonly IconPath[]>

/** Thumbs walk, jump, blow and change the shot range; there is no run button. */
const TOUCH_BUTTONS: readonly { readonly control: Exclude<BubbleControl, 'run'>; readonly label: string }[] = [
  { control: 'left', label: 'Walk left' },
  { control: 'right', label: 'Walk right' },
  { control: 'blow', label: 'Blow a bubble' },
  { control: 'jump', label: 'Jump' },
  { control: 'range', label: 'Shot range' },
]

export const GATHERING_TEXT = 'Gathering parts…'

/** Each charm colour's dot on the Charms row, bright like the charms themselves. */
const CHARM_DOTS: Readonly<Record<CharmColour, string>> = {
  coral: '#ff7a6a', saffron: '#ffc22e', jade: '#3fcf8a', azure: '#4ab4ff', violet: '#b07cff',
}

// The styles live while a page does; a count keeps one page's removal from
// stripping another's (only one is ever open, but nothing depends on that).
let livePages = 0

function holdStyles(): void {
  livePages++
  if (document.getElementById(STYLE_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = CSS
  document.head.appendChild(style)
}

function releaseStyles(): void {
  livePages = Math.max(0, livePages - 1)
  if (livePages === 0) document.getElementById(STYLE_ID)?.remove()
}

function icon(paths: readonly IconPath[]): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('focusable', 'false')
  for (const part of paths) {
    const path = document.createElementNS(SVG_NS, 'path')
    path.setAttribute('d', part.d)
    path.setAttribute('fill', part.filled ? 'currentColor' : 'none')
    path.setAttribute('stroke', 'currentColor')
    path.setAttribute('stroke-width', part.filled ? '1.6' : '2.4')
    path.setAttribute('stroke-linecap', 'round')
    path.setAttribute('stroke-linejoin', 'round')
    svg.appendChild(path)
  }
  return svg
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  node.className = className
  return node
}

function iconButton(className: string, label: string, paths: readonly IconPath[]): HTMLButtonElement {
  const button = element('button', `bb-icon ${className}`)
  button.type = 'button'
  labelButton(button, label)
  button.appendChild(icon(paths))
  return button
}

function labelButton(button: HTMLButtonElement, label: string): void {
  button.setAttribute('aria-label', label)
  button.title = label
}

function card(heading: string, hint: string): HTMLDivElement {
  const box = element('div', 'bb-card')
  const strong = element('strong', 'bb-card-heading')
  strong.textContent = heading
  const span = element('span', 'bb-card-hint')
  span.textContent = hint
  box.append(strong, span)
  return box
}

/** Build the page, unattached: the overlay puts `root` on the document. */
export function buildBubblePage(): BubblePage {
  holdStyles()

  const root = element('div', 'bb-overlay')
  root.style.zIndex = String(OVERLAY_Z)
  root.setAttribute('role', 'dialog')
  root.setAttribute('aria-modal', 'true')
  root.setAttribute('aria-label', BUBBLE_TITLE)
  // The hive's wheel listeners leave a wheel over a surface with this mark
  // alone, so turning the wheel over the game never zooms the hive under it.
  root.setAttribute('data-consumes-wheel', '')
  root.tabIndex = -1

  const canvas = element('canvas', 'bb-canvas')
  canvas.setAttribute('aria-label', `${BUBBLE_TITLE}: the garden`)

  const corner = element('div', 'bb-corner')
  const optionsButton = iconButton('bb-options-button', 'Options (Tab)', ICONS.options)
  optionsButton.setAttribute('aria-haspopup', 'dialog')
  optionsButton.setAttribute('aria-expanded', 'false')
  const pauseButton = iconButton('bb-pause', 'Pause (P)', ICONS.pause)
  pauseButton.setAttribute('aria-pressed', 'false')
  const muteButton = iconButton('bb-mute', 'Mute (M)', ICONS.sound)
  muteButton.setAttribute('aria-pressed', 'false')
  const closeButton = iconButton('bb-close', 'Close (Esc)', ICONS.close)
  corner.append(optionsButton, pauseButton, muteButton, closeButton)

  const pausedBanner = element('div', 'bb-paused')
  pausedBanner.hidden = true
  pausedBanner.setAttribute('aria-live', 'polite')
  pausedBanner.appendChild(card('Paused', 'Tap, or press P, to play on'))
  let paused = false
  let options: HTMLElement | null = null
  const showBanner = (): void => { pausedBanner.hidden = !paused || options !== null }

  const message = element('div', 'bb-message')
  message.hidden = true
  message.setAttribute('role', 'alert')

  const touchPad = element('div', 'bb-touch')
  // Keys and pads already drive the bees; these are for thumbs only.
  touchPad.setAttribute('aria-hidden', 'true')
  const walk = element('div', 'bb-touch-group bb-touch-walk')
  const act = element('div', 'bb-touch-group bb-touch-act')
  const rangeLetter = element('span', 'bb-touch-letter')
  const rangeLock = icon(ICONS.lock)
  rangeLock.classList.add('bb-touch-lock')
  for (const { control, label } of TOUCH_BUTTONS) {
    const button = element('button', `bb-touch-button bb-touch-${control}`)
    button.type = 'button'
    button.tabIndex = -1
    button.dataset['control'] = control
    button.setAttribute('aria-label', label)
    button.appendChild(icon(ICONS[control]))
    if (control === 'range') button.append(rangeLetter, rangeLock)
    ;(control === 'left' || control === 'right' ? walk : act).appendChild(button)
  }
  // Locked until the overlay says otherwise: no bee has the reed pipe yet.
  const rangeButton = act.querySelector<HTMLButtonElement>('[data-control="range"]')
  rangeButton?.classList.add('bb-locked')
  touchPad.append(walk, act)

  const gathering = element('div', 'bb-gathering')
  gathering.textContent = GATHERING_TEXT
  gathering.hidden = true
  gathering.setAttribute('role', 'status')

  const charms = element('div', 'bb-charms')
  charms.hidden = true
  charms.setAttribute('role', 'status')
  charms.appendChild(element('strong', 'bb-charms-name')).textContent = 'Charms'
  const charmCounts = new Map<CharmColour, HTMLSpanElement>()
  for (const colour of CHARM_COLOURS) {
    const count = element('span', 'bb-charm-count')
    count.dataset['colour'] = colour
    const dot = element('span', 'bb-charm-dot')
    dot.style.background = CHARM_DOTS[colour]
    dot.setAttribute('aria-hidden', 'true')
    count.append(dot, element('span', 'bb-charm-number'))
    charmCounts.set(colour, count)
    charms.appendChild(count)
  }
  const charmNext = element('span', 'bb-charms-next')
  charms.appendChild(charmNext)

  root.append(canvas, touchPad, gathering, charms, pausedBanner, message, corner)

  let removed = false
  return {
    root, canvas, optionsButton, pauseButton, muteButton, closeButton, pausedBanner, touchPad, gathering, charms,
    setCharms(counts: CharmCounts | null, next: string): void {
      charms.hidden = counts === null
      if (!counts) return
      for (const [colour, count] of charmCounts) {
        const number = count.querySelector('.bb-charm-number')
        if (number) number.textContent = String(counts[colour])
        count.setAttribute('aria-label', `${counts[colour]} ${CHARM_COLOUR_NAMES[colour]}`)
      }
      charmNext.textContent = next
    },
    setRange(letter: string, locked: boolean): void {
      rangeLetter.textContent = letter
      rangeLock.style.display = locked ? '' : 'none'
      rangeButton?.classList.toggle('bb-locked', locked)
      rangeButton?.setAttribute('aria-label', locked ? 'Shot range (find the reed pipe)' : `Shot range: ${letter}`)
    },
    setGathering(on: boolean): void {
      gathering.hidden = !on
    },
    setMuted(muted: boolean): void {
      muteButton.replaceChildren(icon(muted ? ICONS.muted : ICONS.sound))
      muteButton.setAttribute('aria-pressed', String(muted))
      labelButton(muteButton, muted ? 'Sound on (M)' : 'Mute (M)')
    },
    setPaused(next: boolean): void {
      paused = next
      showBanner()
      pauseButton.replaceChildren(icon(next ? ICONS.play : ICONS.pause))
      pauseButton.setAttribute('aria-pressed', String(next))
      labelButton(pauseButton, next ? 'Play on (P)' : 'Pause (P)')
    },
    setOptions(panel: HTMLElement | null): void {
      if (panel === options) return
      options?.remove()
      options = panel
      // Under the corner buttons, which stay at hand while the panel is open.
      if (panel) root.insertBefore(panel, corner)
      optionsButton.setAttribute('aria-expanded', String(panel !== null))
      showBanner()
    },
    showMessage(text: string): void {
      message.replaceChildren(card(`${BUBBLE_TITLE} could not start`, text))
      message.hidden = false
    },
    remove(): void {
      if (removed) return
      removed = true
      root.remove()
      releaseStyles()
    },
  }
}

const CSS = `
.bb-overlay{--bb-ink:#3b2614;--bb-panel:#fff6de;--bb-accent:#ffd35a;position:fixed;inset:0;overflow:hidden;outline:none;background:#18261c;color:#3b2614;
  font-family:system-ui,'Segoe UI',Roboto,sans-serif;user-select:none;-webkit-user-select:none;
  -webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;touch-action:none;overscroll-behavior:none}
@supports (height:100dvh){.bb-overlay{height:100dvh}}
.bb-canvas{position:absolute;inset:0;display:block;width:100%;height:100%;touch-action:none}
.bb-corner{position:absolute;z-index:4;display:flex;gap:6px;
  top:calc(8px + env(safe-area-inset-top,0px));right:calc(8px + env(safe-area-inset-right,0px))}
.bb-icon{width:36px;height:36px;padding:0;display:inline-flex;align-items:center;justify-content:center;
  border:2px solid #3b2614;border-radius:50%;background:rgba(255,246,222,.9);color:#3b2614;cursor:pointer;
  box-shadow:0 2px 0 rgba(59,38,20,.55)}
.bb-icon:hover{background:#ffd35a}
.bb-icon:active{transform:translateY(1px);box-shadow:0 1px 0 rgba(59,38,20,.55)}
.bb-icon:focus-visible{outline:2px solid #ffd35a;outline-offset:2px}
.bb-icon[aria-pressed="true"]{background:#ffd35a}
.bb-icon svg{display:block;width:20px;height:20px}
.bb-paused,.bb-message{position:absolute;inset:0;z-index:3;display:flex;align-items:center;justify-content:center;
  padding:16px;background:rgba(24,38,28,.5)}
.bb-paused{cursor:pointer}
.bb-paused[hidden],.bb-message[hidden]{display:none}
.bb-card{max-width:min(420px,100%);padding:14px 22px;text-align:center;background:#fff6de;color:#3b2614;
  border:3px solid #3b2614;border-radius:4px;box-shadow:0 4px 0 rgba(59,38,20,.5)}
.bb-card-heading{display:block;font-size:28px;font-weight:800;letter-spacing:.04em}
.bb-card-hint{display:block;margin-top:4px;font-size:14px;line-height:1.35;overflow-wrap:anywhere}
.bb-touch{position:absolute;left:0;right:0;bottom:0;z-index:2;display:none;justify-content:space-between;
  align-items:flex-end;pointer-events:none;
  padding:0 calc(14px + env(safe-area-inset-right,0px)) calc(14px + env(safe-area-inset-bottom,0px))
    calc(14px + env(safe-area-inset-left,0px))}
@media (pointer:coarse){.bb-touch{display:flex}}
.bb-touch-group{display:flex;align-items:flex-end;gap:14px;pointer-events:auto}
.bb-touch-button{width:64px;height:64px;padding:0;display:flex;align-items:center;justify-content:center;
  border:2px solid rgba(59,38,20,.85);border-radius:50%;background:rgba(255,246,222,.55);color:#3b2614;
  touch-action:none;cursor:pointer}
.bb-touch-button svg{display:block;width:30px;height:30px;pointer-events:none}
.bb-touch-button.bb-down{background:rgba(255,211,90,.95)}
.bb-touch-jump{margin-bottom:34px}
.bb-touch-range{position:relative;width:52px;height:52px;margin-bottom:70px}
.bb-touch-range svg{width:24px;height:24px}
.bb-touch-letter{position:absolute;right:4px;bottom:2px;font-size:.75rem;font-weight:800}
.bb-touch-range .bb-touch-lock{position:absolute;right:2px;bottom:2px;width:14px;height:14px}
.bb-touch-range.bb-locked{opacity:.45}
.bb-touch-range.bb-locked .bb-touch-letter{display:none}
.bb-gathering{position:absolute;left:50%;bottom:calc(18px + env(safe-area-inset-bottom,0px));z-index:3;transform:translateX(-50%);
  padding:4px 12px;font-size:.875rem;font-weight:700;color:var(--bb-ink);background:var(--bb-panel);
  border:2px solid var(--bb-ink);border-radius:4px;pointer-events:none}
.bb-gathering[hidden]{display:none}
.bb-charms{position:absolute;left:50%;bottom:calc(18px + env(safe-area-inset-bottom,0px));z-index:2;transform:translateX(-50%);
  display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:4px 10px;max-width:calc(100% - 24px);box-sizing:border-box;
  padding:4px 12px;font-size:.8125rem;color:var(--bb-ink);background:var(--bb-panel);border:2px solid var(--bb-ink);
  border-radius:4px;pointer-events:none}
.bb-charms[hidden]{display:none}
.bb-charms-name{font-weight:800}
.bb-charm-count{display:inline-flex;align-items:center;gap:4px;font-weight:700}
.bb-charm-dot{width:10px;height:10px;border:2px solid var(--bb-ink);border-radius:50%}
.bb-charms-next{font-style:italic;opacity:.85}
.bb-tooltip{position:absolute;z-index:5;box-sizing:border-box;max-width:16rem;padding:6px 10px;pointer-events:none;
  font-size:.8125rem;line-height:1.35;color:var(--bb-ink);background:var(--bb-panel);border:2px solid var(--bb-ink);
  border-radius:4px;box-shadow:0 2px 0 rgba(59,38,20,.5)}
.bb-tooltip[hidden]{display:none}
.bb-tooltip-name{display:block;font-weight:800}
.bb-options{position:absolute;inset:0;z-index:3;display:flex;align-items:center;justify-content:center;
  padding:calc(52px + env(safe-area-inset-top,0px)) calc(12px + env(safe-area-inset-right,0px))
    calc(12px + env(safe-area-inset-bottom,0px)) calc(12px + env(safe-area-inset-left,0px));
  background:rgba(24,38,28,.6)}
.bb-options-card{box-sizing:border-box;width:min(660px,100%);max-height:100%;overflow:auto;overscroll-behavior:contain;
  touch-action:pan-y;padding:12px 16px 14px;background:#fff6de;color:#3b2614;border:3px solid #3b2614;border-radius:4px;
  box-shadow:0 4px 0 rgba(59,38,20,.5)}
.bb-options-card[data-bees="1"]{width:min(380px,100%)}
.bb-options-title{margin:0;font-size:24px;font-weight:800;letter-spacing:.04em;text-align:center}
.bb-options-hint{margin:2px 0 10px;font-size:13px;line-height:1.35;text-align:center;opacity:.8}
.bb-options-bees{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:12px 18px}
.bb-options-bee{min-width:0}
.bb-options-bee-name{display:flex;align-items:center;gap:8px;margin:0 0 6px;font-size:16px;font-weight:800}
.bb-options-swatch{width:12px;height:12px;border:2px solid #3b2614;border-radius:50%}
.bb-switch{box-sizing:border-box;width:100%;display:grid;grid-template-columns:1fr auto;align-items:center;gap:0 10px;
  margin:0 0 4px;padding:4px 8px;text-align:left;font:inherit;color:inherit;cursor:pointer;
  background:rgba(255,255,255,.6);border:2px solid rgba(59,38,20,.35);border-radius:4px}
.bb-switch:hover{border-color:#3b2614}
.bb-switch[aria-checked="false"]{background:rgba(255,255,255,.2)}
.bb-switch[aria-checked="false"] .bb-switch-name{opacity:.65}
.bb-switch-name{grid-column:1;font-size:14px;font-weight:700}
.bb-switch-state{grid-column:2;grid-row:1 / span 2;min-width:38px;padding:2px 0;text-align:center;font-size:12px;
  font-weight:800;background:#e9dfc6;border:2px solid #3b2614;border-radius:4px}
.bb-switch[aria-checked="true"] .bb-switch-state{background:#ffd35a}
.bb-switch-line{grid-column:1;font-size:12px;line-height:1.25}
.bb-switch-does{opacity:.8}
.bb-switch-found{margin-left:6px;font-size:11px;font-style:italic;opacity:.65}
.bb-switch-found[hidden]{display:none}
.bb-range{margin:6px 0 0;font-size:.75rem;line-height:1.3;opacity:.85}
.bb-options-row{margin:0 0 10px}
.bb-options-row-name{margin:0 0 4px;font-size:1rem;font-weight:800}
.bb-radios{display:flex;flex-wrap:wrap;gap:6px}
.bb-radios[hidden],.bb-options-note[hidden]{display:none}
.bb-radio,.bb-seed-copy,.bb-seed-play,.bb-options-look{padding:4px 10px;font:inherit;font-size:.875rem;font-weight:700;color:var(--bb-ink);
  background:rgba(255,255,255,.6);border:2px solid var(--bb-ink);border-radius:4px;cursor:pointer}
.bb-radio[aria-checked="true"]{background:var(--bb-accent)}
.bb-radio[aria-disabled="true"]{opacity:.55;cursor:default}
.bb-options-line{margin:4px 0 0;font-size:.8125rem;line-height:1.3}
.bb-options-note{margin:4px 0 0;font-size:.75rem;font-style:italic;opacity:.75}
.bb-seed,.bb-seed-typed{display:flex;align-items:center;gap:8px;margin:0 0 4px}
.bb-seed-text{font-family:ui-monospace,Consolas,monospace;font-size:1rem;font-weight:800;letter-spacing:.06em}
.bb-seed-field{width:9rem;padding:4px 8px;font-family:ui-monospace,Consolas,monospace;font-size:.875rem;color:var(--bb-ink);
  background:#fff;border:2px solid var(--bb-ink);border-radius:4px;user-select:text;-webkit-user-select:text}
.bb-options-look{display:block;margin:0 0 10px}
.bb-options-play{display:block;margin:14px auto 0;padding:8px 24px;font:inherit;font-size:16px;font-weight:800;color:#3b2614;
  background:#ffd35a;border:2px solid #3b2614;border-radius:4px;box-shadow:0 2px 0 rgba(59,38,20,.55);cursor:pointer}
.bb-options-play:active{transform:translateY(1px);box-shadow:0 1px 0 rgba(59,38,20,.55)}
.bb-switch:focus-visible,.bb-options-play:focus-visible,.bb-radio:focus-visible,.bb-seed-copy:focus-visible,
.bb-seed-field:focus-visible,.bb-seed-play:focus-visible,.bb-options-look:focus-visible{outline:3px solid #d99a00;outline-offset:1px}
`
