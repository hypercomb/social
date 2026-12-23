// revolucionstyle.com/journal/door/door-standing.ts
//
// WHERE THE JOURNAL STANDS ON A DOOR (W3-10), said once. The scene's
// lifecycle kept its own copy of "is this a writer's own door's root"
// (decor/scene/seams/lifecycle.ts `sealedRoot`, `atDoorRoot`); this is the
// one answer it asks instead. Whether the shell only reads at all, and which
// presses it refuses, is door-reads.ts: the light question every writer asks.
//
//   A DOOR is a shell that only reads (door-reads.ts `journalReadsOnly`): a
//   published door, or a shell started read-only.
//
//   A WRITER'S OWN DOOR is a door whose root opens as the journal (plan
//   section 11, the second way in: "the door lands directly in the journal").
//   Its root is as deep as the publisher's mount, which the visit engine says
//   (`preview:mode`), else the first level stood on; the hive's root itself
//   when the visitor stands there and nothing was said. At that root there is
//   no hive behind the page to go back to: the scene offers no way out there
//   (`sealed`). The door's wall laid over the scene there can still be left:
//   the room is behind it (door-landing.ts).
//
//   LIT. A door's journal arrives lit because the publisher's lights carry the
//   journal's kind: the writer's hive lit it once by cohort when the journal
//   was first used (`seedCohortOn`, behavior-enablement.ts), and on a visit
//   only the publisher's own withhold leaves it dark (`isBehaviorDormant`).
//   Nothing here lights or seeds anything: a door adds no kind.
//
// Pure where it can be: every live read is a default a spec replaces.

import { EffectBus } from '@hypercomb/core'
import { defaultViewWithinSegments } from '../../../commands/decoration-kind-index.js'
import { isBehaviorDormant, isPublishedVisitorShell } from '../../../sharing/behavior-enablement.js'
import { JOURNAL_KIND, JOURNAL_VIEW } from '../../decor/kit/decor.js'
import { journalStartedReadOnly, type JournalReadsDeps } from './door-reads.js'

/** Where a published door says its creation is mounted (sharing/hive-visit.boot.drone.ts). */
export const JOURNAL_DOOR_PREVIEW = 'preview:mode'

/** Where the journal stands, on a door or not. */
export interface JournalDoorStanding {
  /** The shell is a door: it only reads (a published door, or a shell started read-only). */
  readonly door: boolean
  /** The door's root: as deep as the publisher's mount, else the first level stood on. Null off a door. */
  readonly root: readonly string[] | null
  /** The door's root opens as the journal: a writer's own door. */
  readonly own: boolean
  /** The journal is lit here: on a door, the publisher did not withhold it. */
  readonly lit: boolean
  /** Standing at a writer's own door's root: the scene offers no way out here. */
  readonly sealed: boolean
}

/** What the answer reads. Every part optional; left out, the live hive's. */
export interface JournalDoorStandingDeps extends JournalReadsDeps {
  /** Where the door's creation is mounted, null when it has not said. */
  mount?(): readonly string[] | null
  /** The view a place opens as ('' for the hexagons). */
  viewOf?(segments: readonly string[]): string
  /** Is the journal dormant at a place. */
  dormant?(segments: readonly string[]): boolean
}

const names = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(part => String(part ?? '').trim()).filter(Boolean) : []

/** Where the door says its creation is mounted: the last word of the visit engine, null when it has said none. */
export function journalDoorMount(): string[] | null {
  let mount: string[] | null = null
  const off = EffectBus.on<{ active?: unknown; segments?: unknown } | null | undefined>(JOURNAL_DOOR_PREVIEW, preview => {
    const root = preview?.active === true ? names(preview.segments) : []
    mount = root.length ? root : null
  })
  off()
  return mount
}

/** Off a door: nothing to place, nothing held, the journal as its own hive lights it. */
const OFF_A_DOOR: JournalDoorStanding = Object.freeze({ door: false, root: null, own: false, lit: true, sealed: false })

/**
 * Where the journal stands at `at`: on a door or not, its root, whether it is
 * a writer's own door, whether the journal is lit, and whether this is that
 * door's root, where the scene offers no way out. The scene's lifecycle asks
 * this: `sealedRoot(at)` is `own ? root : null`, `atDoorRoot(at)` is
 * `sealed`.
 *
 * A shell whose standing cannot be read is not called a door here (nothing is
 * laid over a page it cannot place, and the scene offers a way out rather
 * than trap), while door-reads.ts still refuses its writing presses.
 */
export function journalDoorStanding(at: readonly string[], deps: JournalDoorStandingDeps = {}): JournalDoorStanding {
  const here = names(at)
  let door = false
  try { door = (deps.visitor ?? isPublishedVisitorShell)() || (deps.readOnly ?? journalStartedReadOnly)() } catch { door = false }
  if (!door) return OFF_A_DOOR
  let mount: readonly string[] | null = null
  try { mount = (deps.mount ?? journalDoorMount)() } catch { mount = null }
  // As the lifecycle read it: the mount, else the first level stood on (the hive's root itself when standing there).
  const root = Object.freeze(mount?.length ? names(mount) : here.slice(0, 1))
  let own = false
  try { own = (deps.viewOf ?? defaultViewWithinSegments)(root) === JOURNAL_VIEW } catch { own = false }
  let lit = true
  try { lit = !(deps.dormant ?? ((segments: readonly string[]) => isBehaviorDormant(JOURNAL_KIND, segments)))(here) } catch { lit = true }
  const sealed = own && here.length <= root.length
  return Object.freeze({ door, root, own, lit, sealed })
}
