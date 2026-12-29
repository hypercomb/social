// hypercomb-runtime/src/view-mode.ts
//
// ViewMode — the active presentation surface. Mutually exclusive,
// open-ended: any drone or component can activate when the mode matches
// its declared filter and stay inert otherwise. The merkle tree is the
// same across modes — only presentation differs.
//
// MOVED DOWN FROM hypercomb-shared/core/view-mode.service.ts (2026-12-09, the
// cigar journal build's W1-18; plan decision D-10). The minimal host runs every
// door and managed site, and it never loads shared, so no view could open
// there: the queens and the view drones that ask for this service got
// undefined and handed the surface back to the hexagons. It imports no Angular
// and nothing of the shell. The shell file of the same name re-exports it, so
// both Angular shells register the same instance under the same key as before.
//
// One reader took the missing service the other way round: site-view reads
// "no ViewMode" as "website on", so on that host it mounted a tile's page
// wherever one stood, one layer UNDER the hexagon canvas (its host sits at
// 59988, #pixi-host at 59989), where the hexagons covered it and took its
// clicks. With the service there, a page waits for the website mode, as it
// does on the shells: `website on`, or a place that opens as its website
// (`opens as website`, entered through view.bee's arrival). A managed site
// door is unchanged: site-view stands aside there before it reads the mode.
//
// Built-in modes:
//   'hexagons' — default; Pixi canvas + show-cell + layout drones
//   'website'  — HTML/CSS rendering of the layer tree
//
// Adding a mode = registering a renderer drone (or shared component) that
// gates on `viewMode.mode === '<name>'`. No central enum; the string IS
// the contract. Mutual exclusivity falls out of "only one mode is active".
//
// Pattern: EventTarget + 'change' event + getter for current value, same
// as Lineage / SelectionService. Bridges to Angular signals via fromRuntime.
//
// Persistence: in memory only. A mode is never written to the browser, and a
// mode an older build persisted is read once, at construction, for the ground
// it names. Default 'hexagons'.

// global get/register available via ioc.web.ts

/** A view-mode is just a string — unlimited modes, mutual exclusion by
 *  "only one is active." Concrete modes are conventional, not enforced. */
export type ViewMode = string

/** The IoC key every shell and module resolves the service by. */
export const VIEW_MODE_KEY = '@hypercomb.social/ViewMode'

const STORAGE_KEY = 'hc:view-mode'
const DEFAULT_MODE: ViewMode = 'hexagons'

// Transient surfaces hide (or fully cover) the Pixi canvas, so they must
// NEVER be restored on boot: a stale one strands the hive on a blank,
// body-coloured screen with no page mounted (the "white overlay over all
// tiles" regression). They are only ever entered live, and fall back to the
// hexagon canvas across a reload.
//
// MAINTENANCE RULE: every view whose renderer takes over the surface
// belongs here. Hand-maintained because this runtime file cannot import the
// essentials VisualBeeRegistry (dependency direction) — when a new
// full-surface view registers, add its mode string. Missing entries were
// exactly the 2026-07-27 lightbox/tutor boot-strand bug.
//
// IT DRIFTED AGAIN: `document` was missing (found 2026-08-24), and a missing
// entry costs twice — the canvas is never suppressed under the view, and,
// worse, setMode PERSISTED the mode, so the next reload booted into a surface
// with no page mounted and the participant landed on a blank screen. The list
// is now guarded by a ratchet (`hypercomb-shared/core/view-modes.spec.ts` and
// its named-descriptor twin beside it): every view token the essentials side
// registers must appear here, and the ratchet fails the suite when one does
// not. Do not silence it — add the mode.
const TRANSIENT_MODES = new Set<ViewMode>([
  // `home` is retired, but older builds persisted it. Keep it here as a
  // tombstone so an existing browser cannot boot into a mode whose renderer
  // has been removed and strand the participant on a blank canvas.
  'website', 'home', 'slides', 'tree', 'lightbox', 'tutor', 'workflow',
  'postit', 'document',
  // The scroller is the slides surface again (slides-view.drone.ts renders
  // slides, lightbox AND scroller on one opaque full-viewport host) — missed
  // when it registered (2026-09-01), so its canvas was never suppressed and a
  // door opening on it was never covered.
  'scroller',
  // The three document views retired 2026-10-16 — tombstones, like `home`.
  'living-brief', 'evidence-atlas', 'knowledge-studio',
  // `revolucion-welcome` is retired (renamed to `square-tile-view`
  // 2026-08-23) — tombstone for older builds that persisted it.
  'square-tile-view', 'revolucion-welcome', 'revolucion-room',
  // The lounge takes the whole surface — a 3D room (Pixi's own 3D) painted from the
  // tile's own `visual:lounge:room` record, with no hexagons under it.
  'lounge',
  // The cigar journal takes the whole surface — its scene, a room drawn in
  // Pixi's own 3D over the tile it is opened on (revolucionstyle.com/decor/
  // scene/journal-scene.drone.ts), with no hexagons under it. Its descriptor
  // is registered by name (`registry.register(journalView)`), which the
  // literal-block scan never saw; the named-descriptor ratchet does.
  'journal',
  // The publication directory — a bright page of plates built from the
  // host's publish ledger (the bare directory domain's welcome face).
  'publications',
  // A game takes the whole surface — the arcade overlay the tile's own
  // `visual:game:play` record names, with no hexagons under it. This is what
  // lets a published game be a place somebody visits rather than a gesture
  // somebody makes from inside the hive.
  'game',
  // Launcher screens take the whole surface — the place drawn as home screens
  // you swipe between (launcher-view.drone.ts) — so a reload never boots into
  // one with nothing mounted. Missed when it registered (153db8f0d).
  'launcher',
  // The lift view takes the whole surface — the page lifted into a 3D deck
  // drawn by Pixi's own 3D (lift-view.drone.ts), with no hexagons under it.
  'lift',
  // The cubes view takes the whole surface — the place shifted from hexagons
  // into 3D cubes, and the same cubes as a tree seen from the side
  // (cubes-view.drone.ts), on the grid's own location and tiles.
  'cubes',
  // Explore takes the whole surface — the place you stand as its tile list
  // beside what the servers hold for it (sharing/need-feeds.queen.ts), on the
  // same location and tiles as the grid.
  'explore',
  // A recipe takes the whole surface: the page a cook writes into and reads
  // along from (recipe/recipe-view.drone.ts), over the tile it belongs to.
  'recipe',
  // The catalogue takes the whole surface: what is published at a location,
  // listed by who offers it (recipe/recipe-catalogue-view.drone.ts). It is the
  // face a published place opens on when it names no view of its own.
  'catalogue',
  // A celebration takes the whole surface: the pages people posted to a place
  // the family keeps together (celebration/celebration-view.drone.ts), over
  // the tile it belongs to.
  'celebration',
  // Private messages take the whole surface: what people wrote to each other
  // from their own hosts (messages/messages-view.drone.ts).
  'messages',
])

/** True when `mode` is a full-surface (canvas-covering) view. Every shell
 *  keys `body.hc-view-covered` on this so the Pixi canvas is neutralised
 *  under EVERY takeover view, the way it always was under 'website' — the
 *  ground a view transition exposes is then the themed body, never a flash
 *  of hex tiles. */
export function isTransientMode(mode: ViewMode): boolean {
  return TRANSIENT_MODES.has(mode)
}

export class ViewModeService extends EventTarget {
  #mode: ViewMode
  #previous: ViewMode

  constructor() {
    super()
    let stored = ''
    try { stored = (typeof localStorage !== 'undefined') ? (localStorage.getItem(STORAGE_KEY)?.trim() ?? '') : '' }
    catch { /* storage refused (a sandboxed frame) — the ground it is */ }
    // Restore a persisted mode, but never a transient (canvas-hiding) one —
    // booting into a stale 'website' with no page mounted is the white-screen bug.
    this.#mode = (stored && !TRANSIENT_MODES.has(stored)) ? stored : DEFAULT_MODE
    this.#previous = this.#mode
  }

  get mode(): ViewMode {
    return this.#mode
  }

  /** The surface that was up immediately before the current one — THE VIEW
   *  THAT SPAWNED IT. A takeover view is entered from somewhere, and the way
   *  out of it is back to wherever that was; without this every view could
   *  only ever exit to the hexagons, so stepping into a website from a deck
   *  (or any other view) dumped the reader onto the raw grid. One step deep
   *  on purpose: a view is a place you stepped into, not a stack you push. */
  get previous(): ViewMode {
    return this.#previous
  }

  /** True when the active mode equals `name`. Filter helper for drones
   *  that gate on their own view name. */
  is(name: ViewMode): boolean {
    return this.#mode === name
  }

  /**
   * Set the active mode. No-op if unchanged. Clears any mode an older build
   * persisted and dispatches a 'change' event so listeners (including Angular
   * signals bridged via fromRuntime) update.
   */
  setMode(next: ViewMode): void {
    const cleaned = String(next ?? '').trim()
    if (!cleaned) throw new Error('[view-mode] empty mode name')
    if (this.#mode === cleaned) return
    this.#previous = this.#mode
    this.#mode = cleaned
    try {
      // PERSIST NOTHING. A takeover mode must never survive a reload — the
      // hive would boot into a surface with no page mounted and the
      // participant would land on a blank, body-coloured screen. That used to
      // be gated on the hand-maintained TRANSIENT_MODES set, which meant a view
      // missing from the list persisted itself and stranded the next boot
      // (`document` did exactly that until 2026-08-24). The test was then
      // inverted to write the hexagons alone — but the hexagons ARE the
      // default, so writing them restored exactly what writing nothing does.
      // The write went with the move into the runtime (W1-18): the key is
      // only ever cleared, so a mode an older build left behind goes with the
      // first change, and nothing can drift into the dangerous side of this.
      localStorage.removeItem(STORAGE_KEY)
    } catch { /* private mode / storage refused — non-fatal */ }
    this.dispatchEvent(new CustomEvent('change', { detail: { mode: cleaned, previous: this.#previous } }))
  }

  /** Convenience toggle between two modes (default: hexagons ⇄ website). */
  toggle(a: ViewMode = 'hexagons', b: ViewMode = 'website'): ViewMode {
    const next = this.#mode === a ? b : a
    this.setMode(next)
    return next
  }
}

// Self-register at module load — same pattern as Lineage / Navigation / I18n.
register(VIEW_MODE_KEY, new ViewModeService())
