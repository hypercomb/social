// games/solomon/shell/options.ts
//
// Hexwright's list for the shared options panel, in order: the switches
// (wand aim assist, dowsing hints, the Hush's slow-time, screen shake and
// flash, one per charm held), the sliders (candle burn, music, effects), and
// the buttons ("Look at the parts", "Play on"). A stub until it is written:
// the list is empty.

import type { OptionSpec } from '../../kit/options-panel.js'
import type { optionsDoc } from '../hive/options-doc.js'

/** A charm held in this climb, as its switch names it. */
export interface HeldCharm { readonly id: string; readonly name: string }

export function hexwrightOptionSpecs(
  _doc: ReturnType<typeof optionsDoc>, _heldCharms: readonly HeldCharm[], _openLook: () => void, _playOn: () => void,
): OptionSpec[] {
  return []
}
