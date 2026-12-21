// revolucionstyle.com/wheel/flavour-wheel-hold.ts
//
// HOLDING THE ONE WHEEL FROM A PAGE (W3-R16). Flavour is chosen on the wheel
// and nowhere else: the wheel's bee (flavor-wheel.drone.ts) and its service
// are the one selection, wherever flavour is asked for. A page that asks for
// flavour (the phone's post page, the wall's filter) does not keep a list or
// a selection of its own: it opens the wheel on what it already says, and
// from then on is told what the wheel holds, until the wheel is set down.
//
// This is that hold, the same one the room's choices seam keeps
// (decor/scene/seams/choices.ts `toWheel`), for a page with no scene:
//
//   - null where no wheel is listening (a page with no wheel loaded): the
//     page offers its own way to write a flavour instead;
//   - `wheel:open` with the flavours the page says, and the box the press
//     was on, for the disc to rise from and set down onto;
//   - every `wheel:selection-changed` after its own opening is handed to the
//     page, the whole selection by stored spelling; the value the bus kept
//     from an earlier opening is not this one's;
//   - the wheel set down by its own hand (Escape, the rivet, a press off the
//     disc) is heard through its service and lets go (`away`); so is the
//     wheel taken by another opening;
//   - `close()` puts the wheel away (`wheel:close`), once.
//
// Registers nothing; reads the wheel's service through the IoC only to hear
// it set down.

import { EffectBus } from '@hypercomb/core'

const WHEEL_OPEN = 'wheel:open'
const WHEEL_CLOSE = 'wheel:close'
const WHEEL_PICKED = 'wheel:selection-changed'
const WHEEL_SERVICE = '@revolucionstyle.com/FlavorWheelService'

/** A box on the page, as `getBoundingClientRect()` answers one. */
export interface FlavourWheelBox {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

/** What a page asks the wheel for. */
export interface FlavourWheelAsk {
  /** The flavours the page already says, by their stored spelling. */
  readonly chosen: readonly string[]
  /** The box the press that asked was on: the disc rises from it and is set down onto it. */
  readonly from?: FlavourWheelBox | null
  /** What the wheel holds now, the whole selection, by stored spelling, in the order chosen. */
  changed(selected: readonly string[]): void
  /** The wheel was set down, or taken by another opening: the page has it no more. */
  away?(): void
}

/** A page's hold on the wheel. */
export interface FlavourWheelHold {
  /** Put the wheel away, once (nothing where it is already down). */
  close(): void
}

/** How a page is handed the wheel: the hold, or null where there is no wheel to hold. */
export type FlavourWheelOpener = (ask: FlavourWheelAsk) => FlavourWheelHold | null

/**
 * What a page wears on its root to be set aside while the wheel is up over
 * it (the post page, the wall, the flat page): the wheel's bee lays the
 * look's paper ground between the page and the disc, faded in as the disc
 * rises, so the page's words never read between the wheel's tags. The room
 * wears none: what stands behind the wheel there are its artifacts.
 */
export const WHEEL_GROUND = 'data-wheel-ground'

type WheelShown = EventTarget & { readonly visible: boolean }

const wheelService = (): WheelShown | undefined => {
  const found = (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.(WHEEL_SERVICE)
  return found instanceof EventTarget && 'visible' in found ? found as WheelShown : undefined
}

const plainBox = (box: FlavourWheelBox | null | undefined): FlavourWheelBox | undefined =>
  box && [box.left, box.top, box.width, box.height].every(Number.isFinite)
    ? { left: box.left, top: box.top, width: box.width, height: box.height }
    : undefined

const storedList = (values: readonly unknown[] | undefined): string[] => {
  const out: string[] = []
  for (const value of values ?? []) {
    const text = typeof value === 'string' ? value.trim() : ''
    if (text && !out.includes(text)) out.push(text)
  }
  return out
}

/** Open the one wheel for a page and hold it: null where no wheel is listening. */
export function holdFlavourWheel(ask: FlavourWheelAsk): FlavourWheelHold | null {
  if (!EffectBus.listens(WHEEL_OPEN)) return null
  const service = wheelService()
  let ready = false
  let up = true

  const release = (closing: boolean, away: boolean): void => {
    if (!up) return
    up = false
    offPicked()
    offOpen()
    service?.removeEventListener('change', shut)
    if (closing) EffectBus.emitTransient(WHEEL_CLOSE, {})
    if (away) ask.away?.()
  }

  // The bus hands a new listener the last selection at once: an older
  // opening's, not this one's, so it is let pass.
  const offPicked = EffectBus.on<{ readonly selected?: readonly unknown[] } | undefined>(WHEEL_PICKED, profile => {
    if (!ready || !up) return
    ask.changed(storedList(profile?.selected))
  })
  // Another page opening the wheel takes it: this hold lets go without closing it.
  const offOpen = EffectBus.on(WHEEL_OPEN, () => { if (ready && up) release(false, true) })

  // Set down by its own hand: its service says it is no longer up.
  function shut(): void {
    if (!up || !service || service.visible) return
    release(false, true)
  }
  service?.addEventListener('change', shut)

  const from = plainBox(ask.from)
  EffectBus.emitTransient(WHEEL_OPEN, { profile: { selected: storedList(ask.chosen) }, ...(from ? { from } : {}) })
  ready = true
  return { close: () => release(true, false) }
}
