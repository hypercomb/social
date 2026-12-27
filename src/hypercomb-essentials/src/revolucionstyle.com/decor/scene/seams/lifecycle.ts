// revolucionstyle.com/decor/scene/seams/lifecycle.ts
//
// SEAM (CT11): open, arrival, back, leave, dispose. Owner: W1-06.
//
// HOW THE SCENE IS OPENED. Four ways in, one rule each.
//
//   - Asked for a tile (`view:open-for-tile` naming the journal): a link on a
//     site, the wall's room handing over a child that opens as a journal,
//     the Views window, the tree. The scene walks to the tile and comes up
//     there, and remembers the surface and the place it was asked from, so
//     leaving lands back on them (presentation/tiles/view-spawn.ts). The
//     runtime wakes the sleeping scene for that ask (script-preloader
//     `wakeView`) and the bus replays it as the scene binds: a replayed ask
//     is answered only when it is the one that woke the scene (stamped
//     fresh, or unstamped while the journal is not up yet), never one from
//     earlier in the session.
//   - The tile's icon: the hive's icon dispatcher walks and flips the
//     surface itself, and owes the way back itself (visual-bee-icons.ts
//     `armWayBack`). The scene only learns where it was entered.
//   - The word, the header toggle, a tile that opens as a journal: the scene
//     comes up where the participant stands; leaving stays put.
//   - A door whose root opens as the journal (a published door, or a shell
//     started read-only; the door's own answer, journal/door/
//     door-standing.ts): the page IS the site. There is no hive behind it to go back to, so at the door's root
//     there is no way out (no close control, Escape and the back gesture
//     change nothing); below it, back steps up toward it. What the root
//     opens as is the hive's own answer (`defaultViewWithinSegments`, the
//     index the visit engine warms before it says where the door is
//     mounted). A door whose root opens as anything else (a site whose link
//     asks for its journal) is NOT sealed by the journal: the journal there
//     is a way in like any other, and leaves back to the site. An answer not
//     known yet is not the journal: the scene offers a way out rather than
//     trap a visitor.
//
// BACK steps one level (an entry back to its journal) and leaves only at the
// level the scene was entered at. CLOSE leaves from any level. Leaving lands
// where `viewExitTarget` says: back on the surface and place the scene was
// asked from, unless the participant was moved since (then they stay). An
// asker that was showing the very tile it handed over (the wall's room, for a
// child that opens as a journal) is never returned to — it would hand the
// tile straight back — so leaving such a scene steps out to the tile's
// parent, the room's own way back, and the parent opens as its own face.
// A switch to another face (the tree, say) is a change of face, not a way
// out: the way back stays owed until the hexagons come up, and coming back
// to the journal takes it up again (as the icon dispatcher's `armWayBack`).
//
// NEVER TRAPS: a scene that cannot be shown goes straight back to the
// hexagons and says why, and leaves by the same rule.
//
// THE ARRIVAL. A published branch that opens as the journal is signed with
// the bees its first view needs (VisualBeeDescriptor.arrival, sharing/
// arrival-derive.ts): the arbiter and the queen are added by the publish;
// `arrival` names the rest, by IoC key, and never a sleeping bee's.

import { EffectBus } from '@hypercomb/core'
import type { BackGesture, BackGestureEntry } from '../../../../navigation/back-gesture.service.js'
import { HEXAGONS, sameSegments, viewExitTarget, type ViewSpawn } from '../../../../presentation/tiles/view-spawn.js'
import { journalDoorStanding } from '../../../journal/door/door-standing.js'
import { JOURNAL_VIEW } from '../../kit/decor.js'
import { sceneService } from '../scene-host.js'
import { JOURNAL_WALL_COVERS, journalSubWordAt, journalSubWordEffect, type JournalSubWordAsked } from '../sub-words.js'

/** The effect a tile is asked to open as a view on. */
const OPEN_FOR_TILE = 'view:open-for-tile'
/** A stamped ask older than this is the bus replaying it, not a press. */
const FRESH_MS = 5_000

type ViewModeShape = EventTarget & { mode: string; setMode(next: string): void }
type ModeRegistryShape = { enter(mode: string, owner: string): void; exit(mode: string, owner: string): void }
type LineageShape = { explorerSegments?: () => readonly string[]; explorerReplace?: (segments: readonly string[]) => void }
type NavigationShape = { goRaw?: (segments: readonly string[]) => void }
type ViewBeeShape = { holdSurfaceOnce?: (to?: readonly string[]) => void }

const viewMode = (): ViewModeShape | undefined => sceneService<ViewModeShape>('@hypercomb.social/ViewMode')
const lineage = (): LineageShape | undefined => sceneService<LineageShape>('@hypercomb.social/Lineage')
const navigation = (): NavigationShape | undefined => sceneService<NavigationShape>('@hypercomb.social/Navigation')

/** Segments as names: strings, trimmed, none empty. */
const names = (segments: unknown): string[] =>
  Array.isArray(segments) ? segments.map(segment => String(segment ?? '').trim()).filter(Boolean) : []

/** Where the participant stands now. */
const here = (): string[] => names([...(lineage()?.explorerSegments?.() ?? [])])

/** Is `at` the tile `floor` or below it? */
const within = (at: readonly string[], floor: readonly string[]): boolean =>
  at.length >= floor.length && floor.every((segment, index) => at[index] === segment)

const fresh = (at: unknown): boolean =>
  typeof at === 'number' && Number.isFinite(at) && Math.abs(Date.now() - at) <= FRESH_MS

/** One time the journal is up: where it was entered, and the way back owed. */
interface Session {
  /** The level the scene was entered at: back leaves only here. */
  entrance: string[]
  /** The surface and place it was asked from, when it was asked. */
  readonly spawn: ViewSpawn | null
  /** The asker was showing the very tile it handed over. */
  readonly handedOver: boolean
}

// The scene's own state. Only the scene's bee binds this seam, once, so it
// lives here; an ask answered in one breath carries its spawn across to the
// session the mode change begins.
let session: Session | null = null
let asked: { to: string[]; spawn: ViewSpawn; at: number } | null = null
/** A way back still owed after the journal gave way to another face: paid
 *  when the hexagons come up, taken up again if the journal does. */
let owed: { session: Session; disarm: () => void } | null = null

/** The root of a door whose root opens as the journal: the page IS the
 *  site, there is nothing behind it. The door's own answer (journal/door/
 *  door-standing.ts): a published door or a shell started read-only, its
 *  root as deep as the publisher's mount (the visit engine says where),
 *  else the first level. Null anywhere else, a door whose root opens as
 *  another face included: there the journal is only a way in. */
function sealedRoot(at: readonly string[]): string[] | null {
  const standing = journalDoorStanding(at)
  return standing.own && standing.root ? [...standing.root] : null
}

/** At the root of a door the journal is the face of: no way out. */
function atDoorRoot(at: readonly string[]): boolean {
  return journalDoorStanding(at).sealed
}

/** The level back stops at: the root of a door the journal is the face of,
 *  else the level the scene was entered at. */
function floorOf(at: readonly string[]): string[] | null {
  const root = sealedRoot(at)
  if (root && within(at, root)) return root
  return session?.entrance ?? null
}

/** Walk to a tile, as the hive's own navigation does. */
function walkTo(to: readonly string[]): void {
  if (sameSegments(here(), to)) return
  const nav = navigation()
  if (nav?.goRaw) nav.goRaw([...to])
  else lineage()?.explorerReplace?.([...to])
}

/** One level up, keeping the journal up through the arrival. False when the
 *  hive has no navigation to take the step. */
function stepUp(at: readonly string[]): boolean {
  const nav = navigation()
  if (!nav?.goRaw || !at.length) return false
  sceneService<ViewBeeShape>('@diamondcoreprocessor.com/ViewBee')?.holdSurfaceOnce?.(at.slice(0, -1))
  nav.goRaw(at.slice(0, -1))
  return true
}

/** The journal came up: a session begins, from the ask that opened it if it
 *  was asked for, else the one still owed from before another face took
 *  over, else where the participant stands. */
function begin(): void {
  const ask = asked && fresh(asked.at) ? asked : null
  asked = null
  const resumed = owed?.session ?? null
  owed?.disarm()
  owed = null
  session = ask
    ? {
      entrance: [...ask.to],
      spawn: ask.spawn,
      handedOver: (ask.spawn.mode || HEXAGONS) !== HEXAGONS && sameSegments(ask.spawn.segments, ask.to),
    }
    : resumed ?? { entrance: here(), spawn: null, handedOver: false }
}

/** The journal went down: pay the way back it owes, if it owes one. Down to
 *  another face is not a way out: the way back stays owed until the
 *  hexagons come up. */
function end(next: string): void {
  const was = session
  session = null
  if (!was?.spawn) return
  if ((next || HEXAGONS) === HEXAGONS) pay(was, next)
  else keep(was)
}

/** Hold the way back across another face, as the icon dispatcher does
 *  (`armWayBack`): one listener, gone once paid or taken up again. */
function keep(was: Session): void {
  owed?.disarm()
  owed = null
  const vm = viewMode()
  if (!vm) return
  const onChange = (): void => {
    const next = String(vm.mode ?? '').trim()
    // Back to the journal: its session takes the record up (begin).
    if (next === JOURNAL_VIEW || (next || HEXAGONS) !== HEXAGONS) return
    if (owed?.session !== was) return
    owed.disarm()
    owed = null
    pay(was, next)
  }
  vm.addEventListener('change', onChange)
  owed = { session: was, disarm: () => vm.removeEventListener('change', onChange) }
}

/** Pay a way back now the hexagons are up. */
function pay(was: Session, next: string): void {
  if (!was.spawn) return
  const current = here()
  const target = viewExitTarget(was.spawn, was.entrance, current, next)
  if (!target) return
  if (was.handedOver) {
    // Back into the asker would hand the tile straight back: out to the
    // parent instead, which opens as its own face.
    if (current.length) navigation()?.goRaw?.(current.slice(0, -1))
    return
  }
  // The surface before the place, as the icon dispatcher restores it.
  if (target.mode !== HEXAGONS) viewMode()?.setMode(target.mode)
  if (sameSegments(here(), target.segments)) return
  const line = lineage()
  if (typeof line?.explorerReplace === 'function') line.explorerReplace([...target.segments])
  else navigation()?.goRaw?.([...target.segments])
}

/** Open the scene on a tile: walk there and bring the journal up, keeping
 *  the surface and place asked from. Already up, the scene follows the walk;
 *  a tile outside where it was entered is a new entrance. */
function openOn(to: readonly string[]): void {
  const vm = viewMode()
  if (!vm) return
  const mode = String(vm.mode ?? '').trim() || HEXAGONS
  if (mode === JOURNAL_VIEW) {
    if (session && !within(to, session.entrance)) session.entrance = [...to]
    walkTo(to)
    return
  }
  // Said before the walk: the arrival may bring the journal up itself.
  asked = { to: [...to], spawn: { view: JOURNAL_VIEW, mode, segments: here() }, at: Date.now() }
  walkTo(to)
  vm.setMode(JOURNAL_VIEW)
}

/** Answer an ask for a tile. `replayed`: the bus handed over its last ask as
 *  the scene subscribed. */
function answer(payload: unknown, replayed: boolean): void {
  const ask = payload as { view?: unknown; segments?: unknown; at?: unknown } | null | undefined
  if (ask?.view !== JOURNAL_VIEW) return
  const stamped = ask.at !== undefined
  if (stamped && !fresh(ask.at)) return
  // Unstamped and replayed: the ask that woke the scene, or one long
  // answered. The journal not up yet says it is the first.
  if (replayed && !stamped && viewMode()?.mode === JOURNAL_VIEW) return
  openOn(names(ask.segments))
}

/** Whether leaving lands on a page that asked for the journal (a site, a
 *  room), not on the hive's own hexagons. */
function owesFace(): boolean {
  const spawn = session?.spawn
  return !!spawn && (spawn.mode || HEXAGONS) !== HEXAGONS
}

/** Leave the scene: back to the hexagons; the mode change pays the way back. */
function exit(): void {
  viewMode()?.setMode(HEXAGONS)
}

export interface SceneLifecycle {
  /** What a published arrival into the journal needs besides the view
   *  arbiter and the queen, by IoC key: the journal's word, the registry,
   *  each artifact's bee, and the trait provider the scene reads through.
   *  The scene itself sleeps until its view is up, and wakes then. The
   *  view's descriptor declares it (`arrival`). */
  readonly arrival: readonly string[]
  /** Whether the journal is the view now. */
  open(): boolean
  /** Back: one level up while deeper than the level the scene was entered
   *  at (an entry back to its journal), else out. Nothing at the root of a
   *  published door whose root opens as the journal. */
  leave(): void
  /** Where `leave` steps to when it steps one level up rather than out:
   *  the level above, while deeper than the level the scene was entered at;
   *  null where it leaves (or, at a door's root, does nothing). The frame
   *  says it on its button (W3-12 owed 1). */
  stepsTo(): readonly string[] | null
  /** Back, as Escape and the back gesture say it (jwize, 2026-12-20: "when
   *  you're in the journal you're in the journal"): one level up while deeper
   *  than the level the scene was entered at; at that level, out only to the
   *  page that asked for the journal (a site, a room). Never out to the
   *  hexagons: the hive's own tiles are reached by the frame's way out alone,
   *  the one deliberate act. */
  back(): void
  /** Whether back does nothing where the participant stands. */
  backStays(): boolean
  /** Out of the scene from any level. Nothing at the root of a published
   *  door whose root opens as the journal. */
  close(): void
  /** Whether the scene offers a way out where the participant stands: never
   *  at the root of a published door whose root opens as the journal. */
  closable(): boolean
  /** Back to the hexagons, saying why. */
  giveUp(message: string): void
  /** Read an entry as a page instead (`journal page`, sub-words.ts): the
   *  flat journal's own bee answers, over whatever is up. For a scene that
   *  cannot be drawn here (W3-12 F24). */
  page(entry: readonly string[]): void
  /** Tell the hive the view is up, or no longer. */
  active(up: boolean): void
  /** Listen for the view changing, for the ways out and for a tile asked to
   *  open as the journal: `change` when the view mode changes, `escape` for
   *  an Escape pressed in the journal, `covered` whenever the journal's wall
   *  goes up over the room or comes down (sub-words.ts `JOURNAL_WALL_COVERS`,
   *  replayed: told at once where the wall is already up). The back gesture
   *  goes back: first out of what the scene says lies open over itself
   *  (`lies`), as Escape does. Answers the way to stop listening. */
  bind(scene: { change: () => void; escape: () => void; covered?: (covered: boolean) => void; lies?: () => boolean }): () => void
}

export const sceneLifecycle: SceneLifecycle = {
  // Never the scene's own key, nor any sleeping bee's: a key named anywhere
  // else keeps that bee from sleeping (scripts/passive-queen.ts). The scene
  // wakes when the arrival brings its view up, as it does everywhere.
  arrival: Object.freeze([
    '@revolucionstyle.com/JournalWordDrone',
    '@revolucionstyle.com/DecorRegistryDrone',
    '@revolucionstyle.com/CigarDecorDrone',
    '@revolucionstyle.com/ScrollDecorDrone',
    '@revolucionstyle.com/SealDecorDrone',
    '@revolucionstyle.com/HeaderDecorDrone',
    '@revolucionstyle.com/PenDecorDrone',
    '@revolucionstyle.com/AshtrayDecorDrone',
    '@revolucionstyle.com/BoxDecorDrone',
    '@revolucionstyle.com/BrandDecorDrone',
    '@revolucionstyle.com/CutterDecorDrone',
    '@revolucionstyle.com/DrawerDecorDrone',
    '@revolucionstyle.com/FlavourWheelDecorDrone',
    '@revolucionstyle.com/GlassDecorDrone',
    '@revolucionstyle.com/HumidorDecorDrone',
    '@revolucionstyle.com/LighterDecorDrone',
    '@revolucionstyle.com/MomentDecorDrone',
    '@revolucionstyle.com/PhotoDecorDrone',
    '@revolucionstyle.com/RatingsDecorDrone',
    '@revolucionstyle.com/SheafDecorDrone',
    '@revolucionstyle.com/StampDecorDrone',
    '@revolucionstyle.com/TimepieceDecorDrone',
    '@revolucionstyle.com/TrayDecorDrone',
    '@revolucionstyle.com/DaylightDeskSettingDrone',
    '@revolucionstyle.com/HumidorRoomSettingDrone',
    '@revolucionstyle.com/TerraceSettingDrone',
    '@revolucionstyle.com/SettingPickDrone',
    '@diamondcoreprocessor.com/TraitQueenBee',
  ]),

  open: () => viewMode()?.mode === JOURNAL_VIEW,

  leave: () => {
    const at = here()
    if (atDoorRoot(at)) return
    const floor = floorOf(at)
    if (floor && within(at, floor) && at.length > floor.length && stepUp(at)) return
    exit()
  },

  stepsTo: () => {
    const at = here()
    if (atDoorRoot(at) || !navigation()?.goRaw) return null
    const floor = floorOf(at)
    return floor && within(at, floor) && at.length > floor.length ? at.slice(0, -1) : null
  },

  back: () => {
    const at = here()
    if (atDoorRoot(at)) return
    const floor = floorOf(at)
    if (floor && within(at, floor) && at.length > floor.length && stepUp(at)) return
    if (owesFace()) exit()
  },

  backStays: () => {
    const at = here()
    if (atDoorRoot(at)) return true
    const floor = floorOf(at)
    if (floor && within(at, floor) && at.length > floor.length) return false
    return !owesFace()
  },

  close: () => {
    if (atDoorRoot(here())) return
    exit()
  },

  closable: () => !atDoorRoot(here()),

  giveUp: message => {
    viewMode()?.setMode(HEXAGONS)
    EffectBus.emit('activity:log', { message, icon: 'local_fire_department' })
  },

  page: entry => {
    const asked: JournalSubWordAsked = { word: 'page', segments: [...entry], rest: '', at: journalSubWordAt() }
    EffectBus.emit(journalSubWordEffect('page'), asked)
  },

  active: up => {
    const modes = sceneService<ModeRegistryShape>('@diamondcoreprocessor.com/ModeRegistry')
    if (up) modes?.enter('view:active', JOURNAL_VIEW)
    else modes?.exit('view:active', JOURNAL_VIEW)
  },

  bind: scene => {
    const vm = viewMode()
    // First, so a session has begun or ended before the scene reconciles.
    const modeChanged = (): void => {
      const mode = viewMode()?.mode ?? ''
      if (mode === JOURNAL_VIEW) { if (!session) begin(); return }
      if (session) end(mode)
    }
    const key = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || viewMode()?.mode !== JOURNAL_VIEW) return
      event.preventDefault()
      event.stopImmediatePropagation()
      scene.escape()
    }
    vm?.addEventListener('change', modeChanged)
    vm?.addEventListener('change', scene.change)
    window.addEventListener('keydown', key, true)

    // The back gesture goes back. At a door's root it is the exact answer
    // and does nothing, so the hive's own rule (an arrival face navigates
    // back) never walks a visitor off the page.
    const entry: BackGestureEntry = {
      owner: JOURNAL_VIEW,
      back: () => { if (scene.lies?.()) scene.escape(); else sceneLifecycle.back() },
      get exact() { return !!scene.lies?.() || sceneLifecycle.backStays() },
    }
    const backOff = sceneService<BackGesture>('@diamondcoreprocessor.com/BackGesture')?.register(entry) ?? null

    // Woken by the mode itself: the session began before the scene listened.
    if (vm?.mode === JOURNAL_VIEW && !session) begin()

    let replaying = true
    const askOff = EffectBus.on(OPEN_FOR_TILE, payload => answer(payload, replaying))
    replaying = false
    // The wall's word, from the wall (journal/wall/wall-mount.ts) by the one name both sides import.
    const coverOff = scene.covered ? EffectBus.on<boolean>(JOURNAL_WALL_COVERS, covered => scene.covered?.(covered === true)) : null

    return () => {
      vm?.removeEventListener('change', modeChanged)
      vm?.removeEventListener('change', scene.change)
      window.removeEventListener('keydown', key, true)
      backOff?.()
      askOff()
      coverOff?.()
      // A way back owed across another face stays armed: it is the hive's
      // exit that pays it, not the scene's (the icon dispatcher's holds the
      // same way).
      session = null
      asked = null
    }
  },
}
