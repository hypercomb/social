// sharing/room-qr.view.ts
//
// THE ROOM, AS A CODE TO POINT A PHONE AT (jwize 2026-11-24: "when in real life
// we need a QR code to join the swarm"). The leader puts it on the screen
// everyone can see; a phone's camera reads it and opens the room's link, which
// asks once before joining. The code is the link and nothing more (T7: nothing
// here is fetched), so it carries exactly what `/invite` would have copied.
//
// It is drawn large on purpose: a code read from the back of a room has to be
// most of the screen. It stays until it is closed, because a room's link does
// not run out the way a device invite does (invite-qr.view.ts is that one).
//
// IT IS A MODAL DIALOG. While it is up the keyboard is its own: Escape closes
// it and nothing else, Enter presses its focused button and nothing else, Tab
// goes round its buttons, and no key reaches the hive or the room selector it
// may have been opened over. Closing gives the focus back to what opened it.
//
// THE ROOM'S NAME IS NEVER MARKUP. It can arrive verbatim from a meeting link
// somebody else wrote, so it is only ever set as text or as an attribute value
// on an element that already exists. The drawing is asked for with the link
// alone.
//
// IT IS LIGHT (jwize 2026-12-08: "Business practices color coordination and
// not dark"). It is a printed card laid on a pale veil, not a dark slab over
// the hive, and it stays light whatever theme the shell wears: its colours
// are the journal's daylight look (decor/look/journal-look.ts), written once
// in QR_WINDOW_ROLES below and not imported (the scoped build keeps this file
// and leaves the journal out). Only the type and the timing are the shell's.
// The code itself stays dark modules on white, the only contrast a camera
// across a room reads for certain.
//
// Pure DOM and no state beyond the one open window. It registers nothing.

import { EffectBus } from '@hypercomb/core'
import { qrSvg } from './qr-code.js'

/**
 * The roles both code windows paint from, declared on their own root. They
 * are the journal's daylight look, by the role named beside each, and they
 * are the values themselves, never a fallback behind the shell theme: a
 * participant whose theme is dark (or whose machine asks for dark, which the
 * shell's tokens follow when no theme is chosen) still gets a light window.
 * `color-scheme:light` keeps the browser's own parts (a scrollbar, the focus
 * of a native control) light too. The type and the timing still come from
 * the shell, so the windows read as its own. This is the only place either
 * window holds a colour. A triple is `r, g, b` for `rgb()` / `rgba()`.
 */
export const QR_WINDOW_ROLES = `
  color-scheme:light;
  --qr-pane:255,253,247;/* plate */
  --qr-shadow:58,42,28;/* shadow */
  --qr-ink-loud:#31241a;/* inkLoud */
  --qr-ink-plain:#5c4630;/* inkPlain */
  --qr-ink-quiet:#74603f;/* inkQuiet */
  --qr-edge:#8b651b;/* gilt: a control's edge */
  --qr-under:#efe7d6;/* sunk: a plate under the pointer */
  --qr-ring:#8b651b;/* gilt: the focus ring */
  --qr-title-font:var(--md-font-display,'Source Serif 4',Georgia,serif);
  --qr-ui-font:var(--md-font-ui,Inter,system-ui,sans-serif);
  --qr-settle:var(--md-dur-medium,220ms);
  --qr-change:var(--md-dur-short,130ms);
  --qr-ease:var(--md-easing-emphasized,cubic-bezier(.2,0,0,1));`

const STYLE_ID = 'hc-room-qr-styles'
/** The name the hive's keymap is held under while the code is up. */
const KEYMAP_REASON = 'room-qr'

export interface RoomQrWords {
  /** The heading: which room this joins. */
  readonly title: string
  /** One line under the code: what opening it does. */
  readonly note: string
  readonly copy: string
  readonly copied: string
  readonly close: string
}

let open: HTMLElement | null = null
let offKey: (() => void) | null = null
/** What held the focus when the code opened: where it goes back to. */
let opener: HTMLElement | null = null

export function closeRoomQr(): void {
  if (!open) return
  offKey?.()
  offKey = null
  open.remove()
  open = null
  EffectBus.emitTransient('keymap:release', { reason: KEYMAP_REASON })
  const back = opener
  opener = null
  if (back?.isConnected) back.focus()
}

/**
 * Show `link` as a code until it is closed. False when it cannot be drawn: a
 * link too long for a code, or no page to draw on. `onCopy` is the same copy
 * `/invite` makes, for whoever is at the keyboard and not holding a phone.
 */
export function showRoomQr(link: string, words: RoomQrWords, onCopy?: () => Promise<unknown> | void): boolean {
  // The link and nothing else: a label handed to the drawing becomes markup.
  const svg = typeof document === 'undefined' ? null : qrSvg(link)
  if (!svg) return false
  closeRoomQr()
  const focused = document.activeElement
  const returnTo = focused instanceof HTMLElement && focused !== document.body ? focused : null
  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement('style')
    style.id = STYLE_ID
    // A pale veil over the hive, and on it a card that settles into place
    // with a soft shadow. The code lies on the card like a printed label,
    // lifted a hair; it never tilts or moves, because a camera is reading it.
    // The buttons lift under the pointer and settle when pressed. With
    // reduced motion the card only fades in and nothing lifts.
    style.textContent = `
.hc-room-qr{${QR_WINDOW_ROLES}
  position:fixed;inset:0;z-index:100001;display:grid;place-items:center;padding:1rem;
  background:rgba(var(--qr-pane),.8);-webkit-backdrop-filter:blur(.375rem);backdrop-filter:blur(.375rem);
  font-family:var(--qr-ui-font);color:var(--qr-ink-loud);outline:none;animation:hc-room-qr-fade var(--qr-settle) ease-out}
.hc-room-qr-card{width:min(34rem,100%);max-height:100%;overflow:auto;box-sizing:border-box;padding:1.5rem 1.5rem 1.25rem;
  display:grid;gap:1rem;justify-items:center;background:rgb(var(--qr-pane));border-radius:var(--hc-radius-floating,4px);
  box-shadow:0 0 0 1px rgba(var(--qr-shadow),.08),0 .125rem .375rem rgba(var(--qr-shadow),.1),0 1.5rem 3.5rem -.75rem rgba(var(--qr-shadow),.3);
  animation:hc-room-qr-settle var(--qr-settle) var(--qr-ease)}
.hc-room-qr-title{margin:0;font-family:var(--qr-title-font);font-size:1.75rem;font-weight:600;line-height:1.2;
  text-align:center;color:var(--qr-ink-loud);overflow-wrap:anywhere}
.hc-room-qr-code{width:clamp(10rem,calc(100dvh - 17rem),100%);line-height:0;border-radius:.25rem;overflow:hidden;
  box-shadow:0 0 0 1px rgba(var(--qr-shadow),.12),0 .5rem 1.25rem -.375rem rgba(var(--qr-shadow),.3)}
.hc-room-qr-code svg{display:block;width:100%;height:auto}
.hc-room-qr-note{margin:0;max-width:30rem;color:var(--qr-ink-plain);text-align:center;font-size:1rem;line-height:1.45;overflow-wrap:anywhere}
.hc-room-qr-actions{display:flex;gap:.75rem;flex-wrap:wrap;justify-content:center}
.hc-room-qr-actions button{min-height:2.75rem;min-width:7rem;padding:.5rem 1.25rem;border-radius:var(--hc-radius-control,2px);
  border:1px solid var(--qr-edge);background:rgb(var(--qr-pane));color:var(--qr-ink-loud);
  font:500 .9375rem/1.2 var(--qr-ui-font);cursor:pointer;box-shadow:0 1px 2px rgba(var(--qr-shadow),.14);
  transition:transform var(--qr-change) ease-out,box-shadow var(--qr-change) ease-out,background-color var(--qr-change) ease-out}
.hc-room-qr-actions button:hover{background:var(--qr-under);transform:translateY(-.125rem);
  box-shadow:0 .5rem 1rem -.375rem rgba(var(--qr-shadow),.35)}
.hc-room-qr-actions button:active{transform:translateY(0);box-shadow:0 0 1px rgba(var(--qr-shadow),.2)}
.hc-room-qr-actions button:focus-visible{outline:2px solid var(--qr-ring);outline-offset:2px}
.hc-room-qr-actions button[data-done]::before{content:'\\2713';margin-inline-end:.4rem}
@keyframes hc-room-qr-fade{from{opacity:0}}
@keyframes hc-room-qr-settle{from{opacity:0;transform:translateY(.75rem) scale(.98);
  box-shadow:0 0 0 1px rgba(var(--qr-shadow),0),0 0 0 rgba(var(--qr-shadow),0),0 .25rem .5rem 0 rgba(var(--qr-shadow),.1)}}
@media (prefers-reduced-motion:reduce){
  .hc-room-qr-card{animation-name:hc-room-qr-fade}
  .hc-room-qr-actions button,.hc-room-qr-actions button:hover,.hc-room-qr-actions button:active{transform:none;transition:none}}`
    document.head.appendChild(style)
  }

  const box = document.createElement('div')
  box.className = 'hc-room-qr'
  box.setAttribute('role', 'dialog')
  box.setAttribute('aria-modal', 'true')
  box.setAttribute('aria-label', words.title)
  box.setAttribute('data-consumes-wheel', '')
  // It can hold the focus itself, so a press on the card's words leaves the
  // focus in the dialog and not on the page behind it.
  box.tabIndex = -1
  // A press outside the card closes it, the way the room selector's backdrop does.
  box.addEventListener('click', event => { if (event.target === box) closeRoomQr() })

  const card = document.createElement('div')
  card.className = 'hc-room-qr-card'
  const title = document.createElement('h2')
  title.className = 'hc-room-qr-title'
  title.textContent = words.title
  const art = document.createElement('div')
  art.className = 'hc-room-qr-code'
  // The one markup set here is the drawing made from the link's bytes: two
  // shapes of digits and path commands, under a label that is not ours to
  // choose. The room's name goes on the drawn element afterwards, as a value.
  art.innerHTML = svg
  art.querySelector('svg')?.setAttribute('aria-label', words.title)
  const note = document.createElement('p')
  note.className = 'hc-room-qr-note'
  note.textContent = words.note

  const actions = document.createElement('div')
  actions.className = 'hc-room-qr-actions'
  if (onCopy) {
    const copy = document.createElement('button')
    copy.type = 'button'
    copy.textContent = words.copy
    copy.addEventListener('click', () => {
      // Done says so in plain ink with a tick (the tick is the stylesheet's).
      void Promise.resolve(onCopy()).then(() => {
        copy.textContent = words.copied
        copy.setAttribute('data-done', '')
      }, () => undefined)
    })
    actions.appendChild(copy)
  }
  const close = document.createElement('button')
  close.type = 'button'
  close.textContent = words.close
  close.addEventListener('click', closeRoomQr)
  actions.appendChild(close)

  card.append(title, art, note, actions)
  box.appendChild(card)
  document.body.appendChild(box)
  open = box
  opener = returnTo

  // THE KEYBOARD IS THE DIALOG'S WHILE IT IS UP. The hive's keymap has listened
  // on the window since boot, so it hears a press before this does and would
  // turn Escape into the escape cascade and the room selector's dismiss: it is
  // held, and released on every close. Every key then stops here, so nothing
  // added later or further down (the selector's own Enter is START) hears one.
  // Stopping a key does not cancel what it does to the focused control: Enter
  // and Space still press this dialog's buttons.
  EffectBus.emitTransient('keymap:hold', { reason: KEYMAP_REASON })
  const onKey = (event: KeyboardEvent): void => {
    event.stopImmediatePropagation()
    if (event.key === 'Escape') {
      event.preventDefault()
      closeRoomQr()
      return
    }
    const at = document.activeElement
    // Focus that has left the dialog comes back, and that press does nothing
    // to whatever it was sitting on.
    if (!box.contains(at)) {
      event.preventDefault()
      close.focus()
      return
    }
    if (event.key !== 'Tab') return
    // Tab goes round the dialog's own buttons and never out to the page.
    const stops = [...actions.querySelectorAll('button')]
    const last = stops[stops.length - 1]!
    if (at !== box && at !== (event.shiftKey ? stops[0] : last)) return
    event.preventDefault()
    ;(event.shiftKey ? last : stops[0]!).focus()
  }
  window.addEventListener('keydown', onKey, true)
  offKey = () => window.removeEventListener('keydown', onKey, true)
  close.focus()
  return true
}
