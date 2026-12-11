// games/game-guards.ts
//
// What a game overlay holds while it is open, shared by every game: the
// keymap held for the game, the focused field blurred, keys and pastes and
// drops kept from the hive behind it, the wheel kept to what consumes it.
//
// The order a key is asked in, top first:
//   1. another surface has every key (the game says so): nothing is touched;
//   2. an open panel takes the key: no one else hears it, the game routes it,
//      except a Ctrl, Meta or Alt chord, which is stopped and left to the browser;
//   3. Escape: no one else hears it, and it goes to the game's way back;
//   4. a key typed into a text field goes to the field;
//   5. every other key is stopped, so no hive listener hears it;
//   6. a Ctrl, Meta or Alt chord keeps what the browser does with it;
//   7. the game takes the key, and a key it uses does nothing else.
// A key let go always reaches the game first, so no key sticks.
//
// The right button is not guarded here: the hive's back gesture listens in
// the bubble phase, and a game registers its own entry with it.

import { EffectBus } from '@hypercomb/core'
import { deepActiveElement, isTyping, TYPING_SELECTOR } from '../keyboard/typing-focus.js'

/** What the guards ask the game. */
export interface GameGuardHooks {
  /** Why the keymap is held, shown to whoever asks. */
  readonly reason: string
  /** The overlay's root element. */
  readonly root: HTMLElement
  /** True when an open panel has this event: every key while it is open,
   *  and a wheel turned over it (a panel may scroll). */
  panelHolds(event: Event): boolean
  /** True while another surface (a second overlay over this one) should have
   *  every key, paste and drop: this game's guards then touch nothing. */
  yieldTo(): boolean
  /** A key, down or up. Answer true when the game used it, and the browser
   *  then does nothing else with it. */
  onKey(event: KeyboardEvent, down: boolean): boolean | void
  /** The window lost focus: let go of every held key. */
  onBlur(): void
}

/** The drag events a game keeps from the hive behind it. */
const DRAG_EVENTS: readonly string[] = ['dragenter', 'dragover', 'dragleave', 'drop']

/** A drop or paste aimed at a text field belongs to the field. */
function aimedAtTextField(event: Event): boolean {
  const origin = event.composedPath?.()[0] ?? event.target
  if (!origin || typeof (origin as Element).closest !== 'function') return false
  const element = origin as HTMLElement
  return element.isContentEditable || !!element.closest(TYPING_SELECTOR)
}

const chord = (event: KeyboardEvent): boolean => event.ctrlKey || event.metaKey || event.altKey

/** Installs the guards; the answer takes them all away again. */
export function installGameGuards(hooks: GameGuardHooks): () => void {
  const { root } = hooks

  const keyDown = (event: KeyboardEvent): void => {
    if (hooks.yieldTo()) return
    if (hooks.panelHolds(event)) {
      event.stopImmediatePropagation()
      // A chord over a panel is the browser's (print, reload, find): the
      // panel never hears it, and nothing prevents it.
      if (chord(event)) return
      if (hooks.onKey(event, true) === true) event.preventDefault()
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopImmediatePropagation()
      hooks.onKey(event, true)
      return
    }
    if (isTyping(event)) return
    event.stopImmediatePropagation()
    if (chord(event)) return
    if (hooks.onKey(event, true) === true) event.preventDefault()
  }

  const keyUp = (event: KeyboardEvent): void => {
    if (hooks.yieldTo()) return
    const used = hooks.onKey(event, false) === true
    if (hooks.panelHolds(event)) {
      event.stopImmediatePropagation()
      if (chord(event)) return
      // The panel pressed its control on the key going down; the browser's
      // own press of a focused button on Space or Enter let go would be a second.
      if (event.key === ' ' || event.key === 'Enter') event.preventDefault()
      return
    }
    if (isTyping(event)) return
    event.stopImmediatePropagation()
    if (chord(event)) return
    if (used) event.preventDefault()
  }

  const paste = (event: Event): void => {
    if (hooks.yieldTo() || isTyping(event)) return
    event.preventDefault()
    event.stopImmediatePropagation()
  }

  const drag = (event: Event): void => {
    if (hooks.yieldTo() || aimedAtTextField(event)) return
    event.stopImmediatePropagation()
    if (event.type === 'dragleave') return
    event.preventDefault()
    const transfer = (event as DragEvent).dataTransfer
    if (transfer) transfer.dropEffect = 'none'
  }

  const wheel = (event: WheelEvent): void => {
    if (!hooks.panelHolds(event)) event.preventDefault()
    event.stopPropagation()
  }

  const blur = (): void => hooks.onBlur()

  EffectBus.emitTransient('keymap:hold', { reason: hooks.reason })
  ;(deepActiveElement() as HTMLElement | null)?.blur?.()
  root.dataset['consumesWheel'] = ''
  window.addEventListener('keydown', keyDown, true)
  window.addEventListener('keyup', keyUp, true)
  window.addEventListener('paste', paste, true)
  for (const type of DRAG_EVENTS) window.addEventListener(type, drag, true)
  window.addEventListener('blur', blur)
  root.addEventListener('wheel', wheel, { passive: false })

  let installed = true
  return () => {
    if (!installed) return
    installed = false
    window.removeEventListener('keydown', keyDown, true)
    window.removeEventListener('keyup', keyUp, true)
    window.removeEventListener('paste', paste, true)
    for (const type of DRAG_EVENTS) window.removeEventListener(type, drag, true)
    window.removeEventListener('blur', blur)
    root.removeEventListener('wheel', wheel)
    delete root.dataset['consumesWheel']
    EffectBus.emitTransient('keymap:release', { reason: hooks.reason })
  }
}
