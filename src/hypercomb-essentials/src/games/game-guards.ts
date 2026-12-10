// games/game-guards.ts
//
// What a game overlay holds while it is open, shared by every game: the
// keymap held for the game, the focused field blurred, keys and pastes and
// drops kept from the hive behind it, the wheel kept to what consumes it.
// The order a key is asked in: an open panel first, then Escape, then a typed
// field, then the game. A stub until the guards are written: installing them
// holds nothing.

/** What the guards ask the game. */
export interface GameGuardHooks {
  /** Why the keymap is held, shown to whoever asks. */
  readonly reason: string
  /** The overlay's root element. */
  readonly root: HTMLElement
  /** True when an open panel takes this key first. */
  panelHolds(event: KeyboardEvent): boolean
  /** True while another surface (the designer) should have every key. */
  yieldTo(): boolean
  /** A game key, down or up. */
  onKey(event: KeyboardEvent, down: boolean): void
  /** The window lost focus: let go of every held key. */
  onBlur(): void
}

/** Installs the guards; the answer takes them all away again. */
export function installGameGuards(_hooks: GameGuardHooks): () => void {
  return () => {}
}
