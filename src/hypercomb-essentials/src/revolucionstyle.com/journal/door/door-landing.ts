// revolucionstyle.com/journal/door/door-landing.ts
//
// THE DOOR'S LANDING (W3-10): where the wall built for a published door
// (journal/wall/door/door-face.ts, W2-22, drawn with the one wall card of
// W3-R12 and the stills of W3-R08) is reached. "The wall is the section's
// face for a visitor" (plan section 11): on a door, when the journal is what
// the visitor is looking at and they stand in the journal itself (not in one
// of its entries, nor a trait of one), the door's wall is laid as its face.
//
//   - It is laid over the journal's room, and can always be left: Close or
//     Escape take it down and the room is there, reading only. That holds at
//     the root of a writer's own door too: the room is behind the wall there
//     as well, and it is the scene's lifecycle that keeps the visitor on the
//     page at that root (no way out of the scene), never the wall.
//   - Left, it stays down while the visitor is anywhere in that journal: in
//     the room, in an entry they walk into from it, and back. It is laid
//     again only once they have walked out of that journal and come back.
//   - A card's "Open the entry" walks to its tile on this door, as the
//     journal's view (door-open.ts); the face comes down as the hive walks,
//     and the scene shows the entry, reading only. Back from the entry steps
//     up to the journal, and the face is laid again unless it was left.
//   - Which cards can be opened here is read once, as the face is laid:
//     the documents the journal's own tiles hold (door-open.ts
//     `journalDoorHeld`), before the wall is drawn. The face is told
//     (`openable`), so a guest's card (a post the zone hosts, kept in its
//     writer's own journal) offers no "Open the entry" where the face asks.
//   - A card pressed whose entry no tile here holds after all (the hive
//     changed under the wall, or a face that does not ask) says so on the
//     tag that was pressed: the tag is marked refused (never disabled, so
//     its focus stays) and carries the sentence under its words, read out as
//     it is said; the hive's activity line says it too.
//   - Never over an entry, never over another view or the hexagons, never
//     where the publisher withheld the journal, never off a door. A door is
//     never invited to begin an entry: the face is given no `write`, so an
//     empty wall says there is nothing shared yet, and asks for nothing.
//   - The door's wall reads only the door's own zone (door-face-read.ts);
//     nothing here reads anything else.
//
// D-43 (jwize, 2026-12-20, "Open the desk"): a door opens on the DESK. The
// wall is laid over it on arrival only where the landing is handed
// `wallFirst`; the live door is not, so everything above describes a door
// that asks for its wall first. The desk's stamp opens the wall either way.
//
// The watcher is pure over its deps; the live ones are the hive's view mode,
// its lineage, and the door face itself.

import { TAG_NOTE_CLASS } from '../../decor/kit/parts/tag/tag-page.js'
import { JOURNAL_VIEW } from '../../decor/kit/decor.js'
import { JOURNAL_DOOR_HOST_ID, JournalDoorFace, type JournalDoorDeps } from '../wall/door/door-face.js'
import { readJournalDoor, type JournalDoorRead } from '../wall/door/door-face-read.js'
import { ENTRY_CARD } from '../wall/wall-card.js'
import type { WallCard } from '../wall/wall-read.js'
import { journalDoorHeld, journalDoorIsEntry, openJournalDoorCard, type JournalDoorOpenDeps } from './door-open.js'
import { journalDoorStanding, type JournalDoorStanding } from './door-standing.js'

/** As much of a face as the landing handles. */
export interface JournalDoorFaceLike {
  open(): void
  close(): void
  readonly isOpen: boolean
}

/** What the landing reads and makes. */
export interface JournalDoorLandingDeps {
  /** Where the journal stands at a place. */
  standing(at: readonly string[]): JournalDoorStanding
  /** Where the visitor stands. */
  here(): readonly string[]
  /** The face the hive shows ('' or 'hexagons' for the grid). */
  mode(): string
  /** Hear the visitor walk, or the face change. Answers the way to stop. */
  onChange(changed: () => void): () => void
  /** Is a place an entry, or a trait of one (else it is the journal). */
  isEntry(at: readonly string[]): Promise<boolean>
  /** The door's wall for the journal at `at`, laid over its room: it can be left. */
  face(at: readonly string[]): JournalDoorFaceLike
  /**
   * Is the wall laid as the journal's face on arrival. Left out, it is not:
   * the desk opens (D-43, jwize 2026-12-20: "Open the desk"), and the wall is
   * reached from the desk, by its stamp.
   */
  readonly wallFirst?: boolean
}

type ViewModeShape = EventTarget & { mode?: string }
type LineageShape = EventTarget & { explorerSegments?: () => readonly string[] }

const live = <T>(key: string): T | null => {
  try { return (globalThis as { ioc?: { get?<V>(key: string): V | undefined } }).ioc?.get?.<T>(key) ?? null } catch { return null }
}

const keyOf = (at: readonly string[]): string => JSON.stringify(at)

/** Is `at` the place `journal`, or below it? */
const within = (at: readonly string[], journal: readonly string[]): boolean =>
  at.length >= journal.length && journal.every((part, index) => at[index] === part)

let refusals = 0

/**
 * Say on a card's own "Open the entry" tag, on the door's wall, why it cannot
 * be opened here: the tag is marked refused (never disabled, so its focus
 * stays where the visitor put it) and carries the sentence under its words,
 * in the tag's own note, read out as it is said. Answers whether the tag was
 * found. Until the wall can say which cards open (integrator note), this is
 * the door's own word on the card.
 */
export function journalDoorSayOnCard(card: Pick<WallCard, 'sig'>, message: string, root: Pick<Document, 'getElementById'> = document): boolean {
  const host = root.getElementById(JOURNAL_DOOR_HOST_ID)
  if (!host || !message) return false
  const place = [...host.querySelectorAll<HTMLElement>('[data-sig]')]
    .find(one => one.dataset['sig'] === card.sig && !!one.querySelector('[data-part="open"]'))
  const press = place?.querySelector<HTMLElement>('[data-part="open"]')
  const tag = press?.parentElement
  if (!press || !tag) return false
  let note = tag.querySelector<HTMLElement>('[data-part="elsewhere"]')
  if (!note) {
    note = tag.ownerDocument.createElement('p')
    note.className = `${ENTRY_CARD}-acts-note ${TAG_NOTE_CLASS}`
    note.dataset['part'] = 'elsewhere'
    note.id = `${JOURNAL_DOOR_HOST_ID}-elsewhere-${++refusals}`
    note.setAttribute('role', 'status')
    tag.append(note)
  }
  // Emptied, then said on the next turn: a status a reader has already heard is heard again.
  const said = note
  said.textContent = ''
  setTimeout(() => { said.textContent = message }, 0)
  press.setAttribute('aria-disabled', 'true')
  press.setAttribute('aria-describedby', said.id)
  return true
}

/** What the live landing may be handed: how a card's entry is opened (door-open.ts), and how the face reads (door-face.ts). */
export interface JournalDoorLandingOptions {
  readonly open?: JournalDoorOpenDeps
  /** The face's own deps, less what the landing decides: that it can be left, how a card opens, which cards open, and that it never invites writing. */
  readonly face?: Omit<JournalDoorFaceDeps, 'leavable' | 'open' | 'openable' | 'write'>
}

/**
 * The face's deps as the landing hands them: the wall's own, and which
 * cards can be opened here. A face that asks (the wall owners' `openable`,
 * integrator note) offers "Open the entry" only on those; one that does not
 * ask offers it on every card, and the press says why where it cannot.
 */
export type JournalDoorFaceDeps = JournalDoorDeps & {
  /** Can this card's entry be opened on this door: a tile here holds it. */
  openable?(card: WallCard): boolean
}

/**
 * The face's deps for the journal at `at`: laid over its room (it can be
 * left), each card opening its entry here, never inviting writing, and told
 * which cards a tile here holds. Which ones is read once, as it is laid, and
 * the wall is drawn only once that is known, so no card offers to open what
 * is not here.
 */
export function journalDoorFaceDeps(at: readonly string[], open: JournalDoorOpenDeps = {}, face: JournalDoorLandingOptions['face'] = {}): JournalDoorFaceDeps {
  const reading = journalDoorHeld(at, open).catch((): ReadonlyMap<string, readonly string[]> => new Map())
  let held: ReadonlyMap<string, readonly string[]> | null = null
  void reading.then(known => { held = known })
  const read = face.read ?? ((zone: string): Promise<JournalDoorRead> => readJournalDoor(zone, face.io ?? {}))
  return {
    ...face,
    read: zone => Promise.all([read(zone), reading]).then(([answer]) => answer),
    leavable: true,
    // Not known yet (never, once the wall is drawn): the press decides, and says why where it cannot.
    openable: card => !held || held.has(String(card?.journal ?? '')),
    open: card => { void openJournalDoorCard(at, card, open) },
  }
}

/** The live hive's deps. */
export function liveJournalDoorLanding(options: JournalDoorLandingOptions = {}): JournalDoorLandingDeps {
  const open: JournalDoorOpenDeps = { refused: (card, message) => { journalDoorSayOnCard(card, message) }, ...options.open }
  const viewMode = (): ViewModeShape | null => live<ViewModeShape>('@hypercomb.social/ViewMode')
  const lineage = (): LineageShape | null => live<LineageShape>('@hypercomb.social/Lineage')
  return {
    standing: at => journalDoorStanding(at),
    here: () => { try { return [...(lineage()?.explorerSegments?.() ?? [])] } catch { return [] } },
    mode: () => String(viewMode()?.mode ?? '').trim(),
    onChange: changed => {
      const targets = [lineage(), viewMode()].filter((target): target is EventTarget => !!target?.addEventListener)
      for (const target of targets) target.addEventListener('change', changed)
      return () => { for (const target of targets) target.removeEventListener('change', changed) }
    },
    isEntry: at => journalDoorIsEntry(at, open),
    face: at => new JournalDoorFace(journalDoorFaceDeps(at, open, options.face)),
  }
}

/**
 * Watch a door for the journal standing in itself, and lay the door's wall
 * as its face then; take it down as the visitor walks into an entry or away.
 * Answers the way to stop watching (the face comes down too). Does nothing at
 * all off a door.
 */
export function watchJournalDoor(deps: JournalDoorLandingDeps = liveJournalDoorLanding()): () => void {
  if (!deps.standing(deps.here()).door) return () => undefined
  // A door opens on the desk; the wall is laid over it only where the door asks for that.
  if (!deps.wallFirst) return () => undefined
  /** The face laid, and the place it was laid for. */
  let shown: { at: readonly string[]; key: string; face: JournalDoorFaceLike } | null = null
  /** The journal whose face the visitor left: not laid again while they stay in it. */
  let left: readonly string[] | null = null
  let ticket = 0
  let stopped = false

  const down = (): void => {
    const face = shown?.face
    shown = null
    if (face?.isOpen) face.close()
  }

  const consider = (): void => {
    if (stopped) return
    const at = [...deps.here()]
    const key = keyOf(at)
    // A face the visitor took down is remembered for its journal, wherever they stand now.
    if (shown && !shown.face.isOpen) { left = shown.at; shown = null }
    // Out of that journal, it is forgotten: walking back in lays it again.
    if (left && !within(at, left)) left = null
    if (shown && shown.key === key && deps.mode() === JOURNAL_VIEW) return
    down()
    if (deps.mode() !== JOURNAL_VIEW || left) return
    const standing = deps.standing(at)
    if (!standing.door || !standing.lit) return
    const mine = ++ticket
    void deps.isEntry(at).catch(() => true).then(entry => {
      // Never over an entry, nor after the visitor walked on, left it, or the face changed.
      if (stopped || entry || mine !== ticket || shown || left) return
      if (keyOf(deps.here()) !== key || deps.mode() !== JOURNAL_VIEW) return
      const face = deps.face(at)
      shown = { at, key, face }
      face.open()
      // A face that would not go up is not held as laid.
      if (!face.isOpen) shown = null
    })
  }

  const off = deps.onChange(() => { ticket++; consider() })
  consider()
  return () => {
    stopped = true
    off()
    down()
  }
}
