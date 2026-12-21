// revolucionstyle.com/journal/door/door-reads.ts
//
// DOES THIS SHELL ONLY READ (W3-10), said once, for every writer to ask.
// Ten modules each kept a private copy of the question (the flat page, the
// wall, the kin page, the post bee, the entry's making, the interest keep,
// the circle, the night flows, the post press, the still). This is the one
// answer, and the one every writer of the journal asks before it writes: the
// scene's seams, the kit's settings, the cigar catalog and the cigar chooser.
//
//   A shell that only reads is a DOOR: the shell a visitor is served
//   (`isPublishedVisitorShell`, sharing/behavior-enablement.ts, stamped by the
//   web shell's visitor bootstrap), or a shell started read-only
//   (`__HC_READONLY__`, which the minimal host every door runs sets, and
//   which never stamps the visitor mark). On either, nothing on the page is
//   the visitor's to write.
//
// WHAT A DOOR ALLOWS. Reading presses (enter, back, turn a card, lift a
// sheet, open an entry) go through. Every writing press is refused on a shell
// that only reads: the pen, an aspect set down on the page, a thing carried
// onto another, a keep, the room's setting chosen, a post, a new smoke, a
// still taken, a cigar kept in the catalog. One list, so no surface keeps its
// own.
//
// A VISITOR'S DESK IS THEIRS FOR THE VISIT (D-44, jwize 2026-12-21: "Build
// it"). The shell a visitor is served keeps everything in the page's own
// memory (hypercomb-web setup/memory-filesystem.ts): nothing it writes
// reaches the publisher's page or any host, and a refresh drops it. So on
// that shell the desk is used as anywhere: the pen writes, a seal is set
// down, a cigar is chosen. Only what would SEND is refused there
// (`JOURNAL_SENDING_PRESSES`): a post. A shell started read-only that does
// not wear the visitor mark still refuses every writing press, since what
// its store is cannot be told from here.
//
// Light on purpose: it brings nothing but the visitor mark's reader, so the
// kit, the catalog and the seams can ask it without bringing the door's
// standing (door-standing.ts: the root, the mount, the lights) with it.

import { isPublishedVisitorShell } from '../../../sharing/behavior-enablement.js'

/** The presses that write. A shell that only reads refuses every one. */
export const JOURNAL_WRITING_PRESSES = Object.freeze([
  // The stage's asks (kit/decor.ts `DecorAsk`) and its drop.
  'write', 'use', 'drop',
  // The entry's own: a keep through the draft, the scene's lent handle or the room's layout; the room's setting chosen.
  'keep', 'setting',
  // Making and sending: a new smoke, a still, a post to the wall, a cigar kept in the catalog.
  'new', 'still', 'post', 'catalog',
] as const)

export type JournalWritingPress = typeof JOURNAL_WRITING_PRESSES[number]

const WRITING: ReadonlySet<string> = new Set(JOURNAL_WRITING_PRESSES)

/** The presses that send what was written somewhere else. A visitor's desk refuses these and no other. */
export const JOURNAL_SENDING_PRESSES = Object.freeze(['post'] as const)

const SENDING: ReadonlySet<string> = new Set(JOURNAL_SENDING_PRESSES)

/** What the answer reads. Left out, the live shell's. */
export interface JournalReadsDeps {
  /** Is this shell a published door (the visitor mark). */
  visitor?(): boolean
  /** Was this shell started read-only. */
  readOnly?(): boolean
}

/** Was this shell started read-only: the minimal host's mark. */
export const journalStartedReadOnly = (): boolean => {
  try { return (globalThis as { __HC_READONLY__?: unknown }).__HC_READONLY__ === true } catch { return false }
}

/**
 * Does this shell only read: a published door, or a shell started read-only.
 * A shell whose standing cannot be read is taken to read only: a press
 * refused by mistake writes nothing, one let through by mistake writes on
 * someone else's page.
 */
export function journalReadsOnly(deps: JournalReadsDeps = {}): boolean {
  try { return (deps.visitor ?? isPublishedVisitorShell)() || (deps.readOnly ?? journalStartedReadOnly)() } catch { return true }
}

/**
 * Is this the shell a visitor is served: what is written here stays in the
 * page's memory for the visit. A shell whose mark cannot be read is not.
 */
export function journalVisitorsDesk(deps: JournalReadsDeps = {}): boolean {
  try { return (deps.visitor ?? isPublishedVisitorShell)() } catch { return false }
}

/**
 * Is a press refused here. A reading press never is. On a visitor's desk only
 * a sending press is; on any other shell that only reads, every writing press.
 */
export function journalDoorRefuses(press: string, deps: JournalReadsDeps = {}): boolean {
  if (!WRITING.has(press) || !journalReadsOnly(deps)) return false
  return journalVisitorsDesk(deps) ? SENDING.has(press) : true
}
