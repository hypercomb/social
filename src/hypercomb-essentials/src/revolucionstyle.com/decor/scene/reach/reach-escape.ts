// revolucionstyle.com/decor/scene/reach/reach-escape.ts
//
// ESCAPE PUTS BACK WHAT IS HELD, BEFORE IT STEPS BACK.
//
// Escape in the journal belongs to the scene's lifecycle (seams/lifecycle.ts
// `bind`): it listens on the window as the key first arrives, takes the key,
// and steps back (closes the answers, puts the pen down, or leaves). That is
// right for everything but one moment: something picked up by the keys and
// not yet set down. Escape then means "put it back", and the scene must not
// be left under it.
//
// The lifecycle binds when the scene first runs. This module is read when the
// scene's bee is (through the reach seam it imports), which is before that,
// so the listeners here are heard first. The Escape one does nothing at all
// unless a reach is holding something: then that is put back and the key goes
// no further. Everything else, and every other key, passes untouched.
//
// WHAT MOVED LAST. The same early place notes whether the last thing the
// participant did was a key or a hand (a pointer, a finger), because the
// lifecycle takes Escape away from every listener after its own: only one
// laid before it still hears that the keys were used. The reach gives the
// keys back after a panel or the pen goes only when it was the keys.
//
// A press the reach makes itself (the keys pressing a thing through the
// stage, a finger handed on from a pad) passes the window like any pointer's,
// so it is marked as the reach's own (`reachMade`) and not counted as a hand.

/** Something that may take an Escape: answers true when it did. */
export type ReachEscaper = () => boolean

const escapers = new Set<ReachEscaper>()

/** Be asked first about every Escape. Answers the way to stop. */
export function takeEscape(escaper: ReachEscaper): () => void {
  escapers.add(escaper)
  return () => { escapers.delete(escaper) }
}

/** Whether anything took the key. The latest to ask is asked first, then the
 *  one before it, until one takes it. */
export function escapeTaken(): boolean {
  for (const escaper of [...escapers].reverse()) if (escaper()) return true
  return false
}

/** What the participant moved last. */
export type ReachInput = 'keys' | 'hand'

let last: ReachInput = 'hand'

/** Whether the last thing done was a key or a hand. */
export const reachLastInput = (): ReachInput => last

const heard = (event: KeyboardEvent): void => {
  if (event.key !== 'Shift' && event.key !== 'Control' && event.key !== 'Alt' && event.key !== 'Meta') last = 'keys'
  // An input method that is composing owns its Escape (it cancels the
  // composition).
  if (event.key !== 'Escape' || event.isComposing || !escapers.size) return
  if (!escapeTaken()) return
  event.preventDefault()
  event.stopImmediatePropagation()
}

/** The events the reach made itself, which are no one's hand. */
const made = new WeakSet<Event>()

/** Mark an event the reach made itself, before it is sent. */
export function reachMade(event: Event): void {
  made.add(event)
}

/** Whether the reach made this event itself. */
export const isReachMade = (event: Event): boolean => made.has(event)

const handled = (event: Event): void => {
  if (!made.has(event)) last = 'hand'
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('keydown', heard, true)
  window.addEventListener('pointerdown', handled, true)
}
