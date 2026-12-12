// games/solomon/parts/parts-switch.ts
//
// Which members a participant has switched off. The record behind it is
// shared with the hosts desk and is not this game's to keep; with no record,
// nothing is off. A run reads it once, at its start.

/** Dispatches 'change' when the off set changes. */
export interface PartsSwitch extends EventTarget {
  /** The signatures of the members of this meaning that are off. */
  off(meaning: string): ReadonlySet<string>
  /** Present only where this side may write the record. */
  set?(meaning: string, sig: string, on: boolean): void
}

const NONE: ReadonlySet<string> = new Set<string>()

/** No record: every member is on, and nothing here can switch one off. */
class NothingOff extends EventTarget implements PartsSwitch {
  off(_meaning: string): ReadonlySet<string> { return NONE }
}

export const NOTHING_OFF: PartsSwitch = new NothingOff()
