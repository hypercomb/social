// navigation/view-back.ts
//
// THE HARDWARE BACK BUTTON LEAVES A VIEW.
//
// On a phone the way out of a full-screen view is the BACK button — there is
// no Escape key and no right button. Until now only the tile close-up
// (tile-view) answered it: it pushes one synthetic history entry when it opens
// and closes itself when that entry pops. Every other view — slides, the
// scroller, postit, square-tile, publications, brief, game, lounge, document,
// website — left the button to the browser, and the browser's answer is to
// move the LINEAGE under the open surface: the hive walked back a page while
// the view stayed up, and the on-screen back disc is hidden under
// `view:active`, so there was no second chance.
//
// This module generalises the close-up's trap to every view, keyed on the one
// fact every view already publishes — `view:active`, owner-counted by the
// ModeRegistry:
//
//   • `view:active` 0 → 1: push ONE synthetic entry `{ hcView: owner }`. The
//     entry is the trap. The URL does not change, so Navigation and Lineage
//     see nothing, exactly as with the close-up.
//   • popstate while a view is up: that pop consumed the trap. Route it
//     through BackGesture as a right-click would — the TOP owner's registered
//     way out, or a peel to hexagons for a view that never registered
//     (slides, the scroller); an ARRIVAL FACE navigates, which is
//     BackGesture's rule, not ours. Then, once the close has had its chance
//     (REARM_MS), re-arm if any owner remains: a nested owner underneath, or a
//     view that closed nothing. ONE trap per stack, never one per owner — the
//     mode broadcasts only on 0 ↔ 1, so a nested owner is never announced, and
//     one entry re-armed per press covers the whole stack.
//   • `view:active` 1 → 0 while the trap is armed: the view closed by another
//     path (×, Escape, a lineage move). Drop the entry with `history.back()`,
//     but only while it is still the top of the stack (`history.state.hcView`
//     is ours) — a foreign entry pushed above it is never popped — and the pop
//     we issue is recognised and ignored when it lands. A REPLACE made during
//     the close (a view coming back out where it went in: `explorerReplace`,
//     view-spawn.ts) edits OUR entry, which the pop then discards — so the
//     address the close chose is carried across the pop and re-replaced onto
//     the entry underneath. Without this every way back landed on the entrance
//     (found 2026-11-07 with the lift view).
//
// A SHEET THAT DROPS ITS OWN ENTRY says so first (`expectPop`). The phone's
// close-up, deck and add sheet each push an entry and take it back with
// `history.back()` when they close, and that pop lands LATER. A view opened by
// the same press (an icon in the close-up) armed its trap in between, the late
// pop took that trap, and it read as the participant pressing BACK: the view
// closed as it opened. So the trap waits until the sheet's pop has landed.
//
// The close-up keeps its own trap (it also SUSPENDS under surfaces it opened
// and takes the screen back on BACK); while it is open this module stands
// down entirely, so a press is never answered twice.
//
// Imported for its side-effect once via the side-effects barrel; the singleton
// is reachable through IoC for introspection.
//
// IoC key: @diamondcoreprocessor.com/ViewBack

import { EffectBus } from '@hypercomb/core'

/** The slice of `window.history` this module touches — a seam for the spec. */
export type HistoryLike = {
  readonly state: unknown
  pushState(state: unknown, unused: string): void
  back(): void
}

type ModePayload = { active?: boolean; owner?: string }
type BackGestureLike = {
  resolve?: (
    target: Element | null,
    options?: { unregisteredView?: 'lineage' | 'peel' },
  ) => { back: () => void } | null
  backOutOfView?: (peel: () => void) => void
}
type ModeRegistryLike = {
  isActive?: (mode: string) => boolean
  ownersOf?: (mode: string) => readonly string[]
}
type NavigationLike = {
  segmentsRaw?: () => readonly string[]
  replaceRaw?: (segments: readonly string[]) => void
}

/** A closing view tears down on its own schedule (a ViewMode change, then an
 *  async reconcile), so the re-arm waits this long before asking who is still
 *  up. Also long enough for the lineage traversal an ARRIVAL FACE issues to
 *  land first: a push that raced `history.back()` would make that traversal
 *  return to the page it left, and the face would never come down. */
export const REARM_MS = 250

/** How long a sheet's announced pop is waited for. A browser that never
 *  delivers it must not leave the open view without a trap. */
export const POP_WAIT_MS = 500

const VIEW_ACTIVE = 'view:active'
/** Counts traps armed in this page, for their tokens. */
let trapCount = 0
const CLOSE_UP_OWNER = 'tile-view'

type Ioc = { get<T>(key: string): T | undefined }
const ioc = <T>(key: string): T | undefined =>
  (globalThis as { ioc?: Ioc }).ioc?.get<T>(key)

export class ViewBack {
  #history: HistoryLike
  #target: EventTarget
  /** Mirror of the replayed `view:active` aggregate. */
  #active = false
  /** Our synthetic entry is the top of the history stack. */
  #armed = false
  /** We issued `history.back()` to drop our own entry; ignore its landing. */
  #popping = false
  /** The address the current entry carried when we issued that back() — a
   *  close that replaced it chose this place, and the pop must not undo it. */
  #carried: readonly string[] | null = null
  #rearmTimer: ReturnType<typeof setTimeout> | null = null
  /** A sheet dropped its own entry and that pop has not landed yet. */
  #sheetPops = 0
  #sheetTimer: ReturnType<typeof setTimeout> | null = null
  /** The live trap's token ('' before the first arm). */
  #token = ''
  #unsubscribe: () => void

  constructor(history: HistoryLike = window.history, target: EventTarget = window) {
    this.#history = history
    this.#target = target
    this.#target.addEventListener('popstate', this.#onPopState)
    this.#unsubscribe = EffectBus.on<ModePayload>(VIEW_ACTIVE, this.#onActive)
  }

  /** Is the trap up — our entry on top of the history stack? */
  get armed(): boolean { return this.#armed }

  /** A sheet is about to drop the entry it pushed: its pop is not a press. */
  expectPop = (): void => {
    this.#sheetPops++
    if (this.#sheetTimer !== null) clearTimeout(this.#sheetTimer)
    this.#sheetTimer = setTimeout(() => {
      this.#sheetTimer = null
      this.#sheetPops = 0
      if (this.#active) this.#arm()
    }, POP_WAIT_MS)
  }

  #sheetPopLanded = (): void => {
    if (--this.#sheetPops > 0) return
    if (this.#sheetTimer !== null) clearTimeout(this.#sheetTimer)
    this.#sheetTimer = null
    if (this.#active) this.#arm()
  }

  /** Stand down: for a spec that stands an instance up and takes it down. */
  dispose = (): void => {
    this.#target.removeEventListener('popstate', this.#onPopState)
    this.#unsubscribe()
    this.#cancelRearm()
    if (this.#sheetTimer !== null) clearTimeout(this.#sheetTimer)
    this.#sheetTimer = null
    this.#sheetPops = 0
    // A drop still waiting on its microtask must not fire after we are gone:
    // its pop would land on a trap a successor armed.
    this.#popping = false
    this.#carried = null
  }

  #onActive = (payload: ModePayload): void => {
    const active = payload?.active === true
    this.#active = active
    if (active) { this.#arm(); return }
    this.#cancelRearm()
    if (!this.#armed) return
    // The view closed by another path — ×, Escape, a lineage move. Leave the
    // stack exactly as we found it, but never pop an entry that is not ours.
    this.#armed = false
    if (!this.#stateIsOurs()) return
    // The drop waits one microtask: the close that brought us here is one
    // listener on a ViewMode change among several, and a listener AFTER it
    // may still replace the address (a way back armed when the view was
    // stepped into runs after the view's own teardown). Capturing the
    // address once they have all run is what lets the carry below see it.
    this.#popping = true
    queueMicrotask(() => {
      if (!this.#popping) return
      if (!this.#stateIsOurs()) { this.#popping = false; return }
      this.#carried = ioc<NavigationLike>('@hypercomb.social/Navigation')?.segmentsRaw?.() ?? null
      try { this.#history.back() } catch { this.#popping = false; this.#carried = null }
    })
  }

  #onPopState = (): void => {
    if (this.#sheetPops > 0) { this.#sheetPopLanded(); return }
    if (this.#popping) {
      this.#popping = false
      this.#carryAddress()
      // A view came up between our back() and its landing, and the pop took
      // the entry just pushed for it. Push it again.
      if (this.#active && this.#armed && !this.#stateIsOurs()) {
        this.#armed = false
        this.#arm()
      }
      return
    }
    if (!this.#active || this.#closeUpOwnsBack()) return
    if (!this.#armed) {
      // No trap was up for this press — a second press inside REARM_MS, or
      // the traversal an arrival face issued — so the page under the view
      // moved. Whoever is still up gets a trap once things settle.
      this.#scheduleRearm()
      return
    }
    // A STEP BACK INSIDE THE VIEW. The view pushed real places over our
    // trap (`hcOver`, navigation.ts goRaw — the chat's rail walk), and this
    // pop only came down one of them: it landed on another step, or on the
    // trap itself. The trap is still underneath, so the press is the
    // address bar's, not the way out.
    if (this.#stateIsOurTrap() || this.#stateIsAStep()) return
    // This pop consumed our entry: the press means "leave the view".
    this.#armed = false
    this.#back()
    this.#scheduleRearm()
  }

  #arm = (): void => {
    this.#cancelRearm()
    if (this.#armed || this.#sheetPops > 0 || this.#closeUpOwnsBack()) return
    try {
      // A token per trap, so a step pushed above it (navigation.ts copies it
      // as `hcOverTrap`) is known to be THIS trap's, never a stale one's.
      this.#token = `${Date.now().toString(36)}.${++trapCount}`
      this.#history.pushState({ hcView: this.#topOwner(), hcTrap: this.#token }, '')
      this.#armed = true
    } catch {
      /* history unavailable — Escape, × and the exit chips remain */
    }
  }

  /** The same answer a right-click gets, for the top open view — with a view
   *  that never registered peeling to hexagons instead of falling through to
   *  the lineage (a view that is up is the thing to leave). */
  #back = (): void => {
    const gesture = ioc<BackGestureLike>('@diamondcoreprocessor.com/BackGesture')
    const peel = (): void => {
      ioc<{ setMode?: (mode: string) => void }>('@hypercomb.social/ViewMode')?.setMode?.('hexagons')
    }
    const entry = gesture?.resolve?.(null, { unregisteredView: 'peel' })
    if (entry) entry.back()
    else if (gesture?.backOutOfView) gesture.backOutOfView(peel)
    else peel()
  }

  /** Our pop landed on the entry underneath. If the close had replaced the
   *  address on the entry we just dropped, the place it chose is put back
   *  onto the one now current — a replace, so the stack stays as found. */
  #carryAddress = (): void => {
    const carried = this.#carried
    this.#carried = null
    if (!carried) return
    const nav = ioc<NavigationLike>('@hypercomb.social/Navigation')
    const now = nav?.segmentsRaw?.()
    if (!now || !nav?.replaceRaw) return
    if (now.length === carried.length && now.every((s, i) => s === carried[i])) return
    try { nav.replaceRaw(carried) } catch { /* nav not ready */ }
  }

  #scheduleRearm = (): void => {
    this.#cancelRearm()
    this.#rearmTimer = setTimeout(() => {
      this.#rearmTimer = null
      const modes = ioc<ModeRegistryLike>('@diamondcoreprocessor.com/ModeRegistry')
      const up = modes?.isActive ? modes.isActive(VIEW_ACTIVE) : this.#active
      if (up && !this.#armed) this.#arm()
    }, REARM_MS)
  }

  #cancelRearm = (): void => {
    if (this.#rearmTimer === null) return
    clearTimeout(this.#rearmTimer)
    this.#rearmTimer = null
  }

  #owners = (): readonly string[] =>
    ioc<ModeRegistryLike>('@diamondcoreprocessor.com/ModeRegistry')?.ownersOf?.(VIEW_ACTIVE) ?? []

  #topOwner = (): string => this.#owners().at(-1) ?? 'view'

  /** The close-up traps BACK itself, suspended or not. */
  #closeUpOwnsBack = (): boolean =>
    ioc<{ open_?: boolean }>('@diamondcoreprocessor.com/TileViewDrone')?.open_ === true
    || this.#owners().includes(CLOSE_UP_OWNER)

  #stateIsOurs = (): boolean => {
    const state = this.#history.state as { hcView?: unknown } | null | undefined
    return typeof state?.hcView === 'string'
  }

  /** Our LIVE trap is the entry on top again — not a stale one left buried. */
  #stateIsOurTrap = (): boolean => {
    const state = this.#history.state as { hcTrap?: unknown } | null | undefined
    return this.#token !== '' && state?.hcTrap === this.#token
  }

  /** An entry the view pushed ABOVE our live trap while it was up. */
  #stateIsAStep = (): boolean => {
    const state = this.#history.state as { hcOverTrap?: unknown } | null | undefined
    return this.#token !== '' && state?.hcOverTrap === this.#token
  }
}

// navigation/navigation.boot.drone.ts — the boot lane: the shell reads these before any other bee loads registers this (atomic-modules-plan.md): a dependency registers nothing.
