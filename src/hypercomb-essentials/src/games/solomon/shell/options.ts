// games/solomon/shell/options.ts
//
// The list for Solomon's Kingdom for the shared options panel, in order: the switches
// (wand aim assist, dowsing hints, the Hush's slow-time, screen shake and
// flash, one per charm held), the sliders (candle burn, music, effects), and
// the buttons ("Look at the parts", "Play on"). Every change is written
// through the one options document, never anywhere else, and then handed to
// the overlay (the music and effects levels are its sound's).

import type { OptionSpec } from '../../kit/options-panel.js'
import { BURN_MAX, BURN_MIN, LEVEL_MAX, type SolomonsKingdomOptions, type optionsDoc } from '../hive/options-doc.js'

/** A charm held in this climb, as its switch names it. */
export interface HeldCharm { readonly id: string; readonly name: string }

/** The panel's heading. */
export const SOLOMONS_KINGDOM_OPTIONS_TITLE = 'Options'
/** The line under the heading: the games' one mute switch wins over the levels. */
export const SOLOMONS_KINGDOM_OPTIONS_NOTE =
  'Tab walks the options, Space or Enter switches one, the arrow keys set a level. P or Esc plays on. '
  + 'Sound on or off is the games’ own mute; the music and effects levels sit under it.'
/** The heading of the look view laid over the options. */
export const SOLOMONS_KINGDOM_LOOK_HEADING = "Solomon's Kingdom parts"
/** How far one arrow press moves a slider. */
export const OPTION_SLIDER_STEP = 5

type Flag = 'aimAssist' | 'dowsing' | 'hush' | 'motion'
type Level = 'burn' | 'music' | 'effects'

const FLAGS: readonly { readonly field: Flag; readonly name: string; readonly does: string }[] = [
  { field: 'aimAssist', name: 'Wand aim assist', does: 'Marks the cell your wand will reach.' },
  { field: 'dowsing', name: 'Dowsing hints', does: 'A hum near a hidden find, and wisps drift toward it.' },
  { field: 'hush', name: 'Hush slow-time', does: 'Time slows when a foe squares up to you.' },
  { field: 'motion', name: 'Screen shake and flash', does: 'The screen shakes and flashes on a hit.' },
]

const LEVELS: readonly { readonly field: Level; readonly name: string; readonly min: number; readonly max: number }[] = [
  { field: 'burn', name: 'Candle burn', min: BURN_MIN, max: BURN_MAX },
  { field: 'music', name: 'Music', min: 0, max: LEVEL_MAX },
  { field: 'effects', name: 'Effects', min: 0, max: LEVEL_MAX },
]

const inRange = (value: number, min: number, max: number): number =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : max

/** The list, read from and written to `doc`; `changed` hears each new record once it is written. */
export function solomonsKingdomOptionSpecs(
  doc: ReturnType<typeof optionsDoc>, heldCharms: readonly HeldCharm[], openLook: () => void, playOn: () => void,
  changed: (options: SolomonsKingdomOptions) => void = () => {},
): OptionSpec[] {
  const change = (patch: Partial<SolomonsKingdomOptions>): void => {
    doc.write({ ...doc.value, ...patch })
    changed(doc.value)
  }
  const specs: OptionSpec[] = FLAGS.map(flag => ({
    kind: 'switch' as const, id: flag.field, name: flag.name, does: flag.does,
    get: () => doc.value[flag.field],
    set: (on: boolean) => change({ [flag.field]: on }),
  }))
  for (const charm of heldCharms) {
    specs.push({
      kind: 'switch', id: `charm:${charm.id}`, name: charm.name, does: 'A charm earned on this climb. Off, it gives nothing.',
      get: () => doc.value.charms[charm.id] !== false,
      set: (on: boolean) => change({ charms: { ...doc.value.charms, [charm.id]: on } }),
    })
  }
  for (const level of LEVELS) {
    specs.push({
      kind: 'slider', id: level.field, name: level.name, min: level.min, max: level.max, step: OPTION_SLIDER_STEP,
      get: () => doc.value[level.field],
      set: (value: number) => change({ [level.field]: inRange(value, level.min, level.max) }),
      text: (value: number) => `${value}%`,
    })
  }
  specs.push({ kind: 'button', id: 'look', name: 'Look at the parts', run: openLook })
  specs.push({ kind: 'button', id: 'play-on', name: 'Play on', run: playOn })
  return specs
}
