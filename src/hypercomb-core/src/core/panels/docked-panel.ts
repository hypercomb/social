// hypercomb-core/src/core/panels/docked-panel.ts
//
// THE DOCKED PANEL, as a primitive. Framework-free by construction: it lives in
// core because a module may only import from core, and because the harness
// (hypercomb-shim) cannot load Angular at all — field decorators throw in JIT
// and its build guard fails the bundle. So the chrome that makes a tool window
// a tool window had to stop being an Angular directive before a behaviour could
// ever own one.
//
// Attach it to any element:
//
//   const panel = attachDockedPanel(aside, {
//     id: 'files-viewer', dockSide: 'right',
//     minWidth: 280, maxWidth: 680, defaultWidth: 340,
//     onClose: () => this.close(),
//   })
//   panel.update({ pairWhen: true })   // an option changed
//   panel.dispose()                    // the element is going away
//
// The Angular shell reaches it through `hcDockedPanel`
// (hypercomb-shared/ui/docked-panel/hc-docked-panel.directive.ts), now a thin
// adapter that owns no behaviour: same inputs, same template usage, delegating
// to this class. Nothing in the 50-odd panels changed when this moved.
//
// docked panel — the shared "docked side panel" chrome: drag-to-resize +
// content-shrink, in ONE place so the docked toolwindows don't each hand-roll
// it. Stamp it on a left- or right-docked panel's root <aside>:
//
//   <aside class="files-panel" hcDockInset="right"
//          hcDockedPanel="files-viewer" dockSide="right"
//          [minWidth]="280" [maxWidth]="680" [defaultWidth]="340"> … </aside>
//
// It:
//   • injects a thin resize grip on the panel's INNER edge (opposite the dock
//     side) — drag it to resize; a steel hairline brightens on hover/drag,
//   • applies the width inline and PERSISTS it participant-local (localStorage,
//     keyed by the id) so the panel reopens at the size you left it,
//   • sets `--hc-panel-scale` on the host — the multiplier every panel's SCSS
//     sizes its body text off. It is DERIVED from the width (content shrinks as
//     the panel narrows, grows as it widens) only while the window's text size
//     is on AUTO; pick a size in the settings and the scale is PINNED there,
//     because text that swells just because you dragged a panel wider is text
//     you did not ask for. This is the only place the var is decided, so a
//     window that sizes itself does not get a second opinion. A
//     calc-multiplier, NOT `zoom`, to avoid softening glyphs under a panel's
//     backdrop-filter (documentation/zoomable-widgets.md),
//   • injects a SETTINGS gear into the panel's header — always visible, a hair
//     left of the close button — opening a small popover of per-window
//     settings. The first is the window's GROUP: a plain text field. Windows
//     whose group text MATCHES share attributes (the width and the text size);
//     a blank one is on its own. Nothing to create, name or delete — the text
//     is the whole model. The second is the TEXT SIZE itself, which is
//     therefore ONE setting per group: set it in any member and every member
//     takes it.
//
// A window that already sizes itself stamps it with `[ownsSize]="false"` and
// gets the settings half only — same gear, same group, its own size. That is
// how the notes strip joins a group without surrendering its edge handles.
// It still takes its place in the LANE: a window owning its width does not get
// to own its position, or two of them would sit on top of each other.
//
// It also puts the panel in its edge's LANE (dock-lanes.ts). An edge holds more
// than one window now — they stack inward from it in the order they were
// opened — and a window pushed out of a full lane is PARKED, not closed, so it
// keeps whatever it had staged. That is what makes gestures BETWEEN two tool
// windows possible at all (dragging a pheromone onto a note being the one that
// was already written on both ends and unreachable).
//
// Pairs with hcDockInset, whose ResizeObserver re-reports the reserved canvas
// inset as the width changes — so resizing keeps every on-screen tile beside
// the panel. Self-contained: the grip is built + styled imperatively (inline,
// bypassing view encapsulation) so no component needs a per-panel grip element
// in its template or SCSS. Shell UI — no essentials import.

import { EffectBus } from '../../effect-bus.js'

// The GROUP model — membership text and shared attributes — lives in
// panel-groups.ts. This file is the chrome that drives it.
import {
  type GroupAttrs, type GroupMember, type SpacingKind, STEEL, TEXT_RANGE, LEADING_RANGE, TRACKING_RANGE, clampToRange,
  CODE_FONTS, DEFAULT_CODE_FONT, codeFont,
  READ_FONTS, DEFAULT_READ_FONT, readFont,
  textThemes, textTheme, createTextTheme, canCreateTextTheme, textThemeChanges,
  type TextTheme,
  members, normalizeGroup, publishAttrs, readGroupAttrs, readMembership, writeMembership,
  readPairing, writePairing, readTextScale, writeTextScale, readSpacing, writeSpacing,
  readCodeFont, writeCodeFont, readLigatures, writeLigatures,
  readReadFont, writeReadFont, readChosenTextTheme, writeChosenTextTheme,
} from './panel-groups.js'

// The EDITOR — how a settings popover is drawn from declared rows, and the one
// stylesheet the gear and the popover share. A new setting is a new row here,
// not new DOM (panel-settings.ts).
import {
  type SettingRow, type SettingsView, type SettingsZone,
  focusSnapshot, installSettingsCss, renderSettings, restoreFocus,
} from './panel-settings.js'

// The LANE model — how many windows an edge holds and where each one sits.
// A side is no longer a single-window slot: it stacks inward from the edge,
// and a window pushed out of a full lane is PARKED, not closed. See
// dock-lanes.ts for why (a built-and-unreachable drag, and silent discard).
import {
  type LaneMember, type LaneSide,
  claimLane, laneHasRoom, layoutLane, releaseLane,
} from './dock-lanes.js'

// The session — how a window is put away while the hive is covered (the
// installer) and brought back on the way home. A docked window joins just by
// handing over its `park`/`unpark` pair; the directive only exists while the
// window is showing, so its own lifetime IS the "currently open" fact.
import { holdWindow, type WindowSession } from './window-session.js'

// The one-window rule — opening a tool window puts the others away, with the
// pheromone palette the single surface allowed to stay beside one.
import { holdToolWindow } from './window-rule.js'
import { setPopoverDismisser } from './tool-windows.js'

type TextThemeOfferResult =
  | { ok: true; state: 'off' | 'current' | 'outdated' | 'pending' }
  | { ok: false; reason: string }
type TextThemeOfferController = {
  defaultHost: () => string
  status: (theme: TextTheme, host: string) => Promise<TextThemeOfferResult>
  set: (theme: TextTheme, host: string, on: boolean) => Promise<TextThemeOfferResult>
}
const getTextThemeOfferController = (): TextThemeOfferController | null =>
  ((window as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.('@diamondcoreprocessor.com/TextThemeOffering')
    ?? null) as TextThemeOfferController | null

const t = (key: string, fallback: string, params?: Record<string, unknown>): string => {
  const i18n = (window as { ioc?: { get?: (k: string) => unknown } }).ioc?.get?.('@hypercomb.social/I18n') as
    { t(k: string, p?: Record<string, unknown>): string } | undefined
  const value = i18n?.t(key, params)
  // The service answers a MISSING key with the key itself — which is not a
  // translation, it is a leak. The declared fallback is the real answer.
  return value && value !== key ? value : fallback
}

/** Every mounted docked panel — the chrome-side view of `members`, used to
 *  repaint gears and popovers when grouping changes anywhere. */
const live = new Set<DockedPanel>()
/** WHICH WINDOW BROUGHT WHICH PAIR — pair id → bringer id. Module-level, not
 *  a field, because the panel instance dies with its element on every park
 *  (the window's `@if` takes the DOM, and the directive with it) while the
 *  question "is the palette the desk's to take" has to survive exactly that:
 *  Escape parks both, the press after brings both back, and the close after
 *  THAT must still take the palette with the desk. Written by
 *  `#openPairIfWanted`, read by `dispose`, ended by `#forgetIfAlone`. */
const broughtBy = new Map<string, string>()
textThemeChanges.addEventListener('change', () => {
  for (const panel of live) panel.refreshTextThemeChoices()
})

/** Shut whichever settings popover is open, if any. Exported for the shell-wide
 *  Escape owner (tool-windows.ts), which unwinds the INNERMOST thing first: a
 *  popover belongs to a window, so it goes before the window does.
 *
 *  It reads the existing `live` set rather than minting a "which popover is
 *  open" signal — the gear already guarantees at most one is open at a time
 *  (`#onGearClick` closes the others), so the fact is already in the DOM. */
export function dismissOpenPopover(): boolean {
  for (const panel of live) if (panel.popoverOpen) return panel.dismissPopover()
  return false
}

// Hand it to the Escape owner rather than letting the Escape owner import this
// file. The original reason is spent — this module carried @angular/core, and
// tool-windows.ts is imported by runtime-initializer, so an import in that
// direction dragged Angular into every boot including the shim's, where the
// field decorators threw at module evaluation. There is no Angular here now,
// but the inversion STAYS: both files are in the same package and tool-windows
// is the one imported early, so importing back would be a plain cycle.
// Registering at module scope keeps the ordering safe either way — this module
// is the only thing that can open a popover, so nothing can be open before this
// line has run. See tool-windows.ts:setPopoverDismisser.
setPopoverDismisser(dismissOpenPopover)

/** A self-sizing window that holds its width in a SIGNAL rather than in the
 *  element's inline style. Such a window must be told, not written to — an
 *  inline width would be clobbered by the next change detection, and the
 *  window's own store would go on disagreeing with what is on screen. The
 *  component implements this and passes itself as `sizeOwner`. */
export interface PanelSizeOwner {
  /** Current width in px. */
  panelWidth(): number
  /** Take a width from the group — clamp and persist it as the window would
   *  for its own drag. */
  setPanelWidth(width: number): void
}

/** The slot reserved for the gear immediately before a header's close button:
 *  the shared 28px action plus a precise 4px gap, so it reads as its own
 *  control rather than a second glyph stuck to the close button.
 *
 *  The gear is a bare glyph — no circle, no plate — and it STANDS, always, in
 *  every tool window's header. It used to appear on hover only: a control that
 *  is invisible until you happen to sweep the right band is a control nobody
 *  finds. Dim-at-rest is the whole restraint — it sits below the close button's
 *  weight without disappearing. Its colours live in the editor's stylesheet
 *  (panel-settings.ts), which is also what the popover is drawn from. */
const HEADER_ACTION = 28
const HEADER_ACTION_GAP = 4
const GEAR_SLOT = HEADER_ACTION + HEADER_ACTION_GAP

/** Everything a window declares about its own chrome. Every field is optional
 *  and carries the same default the directive's `@Input` did, so an adapter can
 *  hand over exactly what its template was given and nothing more. */
export interface DockedPanelOptions {
  id?: string
  dockSide?: 'left' | 'right'
  minWidth?: number
  maxWidth?: number
  defaultWidth?: number
  minScale?: number
  maxScale?: number
  defaultText?: number | null
  ownsSize?: boolean
  sizeOwner?: PanelSizeOwner | null
  launcherControlId?: string
  ownSettings?: (() => SettingRow[]) | null
  pairWindow?: string
  pairOpenEffect?: string
  pairCloseEffect?: string
  pairWhen?: boolean | null
  pairLabel?: string
  hasReadingSurface?: boolean
  hcSession?: WindowSession | null
  dockExclusive?: boolean
  /** The window closes ITSELF — this only asks. The owner keeps its signal,
   *  its launcher state and its teardown path authoritative, which is why this
   *  was an @Output and is a callback now rather than anything cleverer. */
  onClose?: (() => void) | null
}

export class DockedPanel implements GroupMember, LaneMember {

  /** Options are plain fields, so an adapter assigns them and every existing
   *  `GroupMember` / `LaneMember` read (`this.id`, `this.dockSide`, …) still
   *  finds what it always found. */
  constructor(el: HTMLElement, options: DockedPanelOptions = {}) {
    this.#el = el
    assign(this, options)
  }

  /** Stable participant-local id → localStorage width key. */
  id = ''
  /** Screen edge the panel docks against; the grip sits on the opposite edge. */
  dockSide: 'left' | 'right' = 'right'
  minWidth = 280
  maxWidth = 680
  defaultWidth = 360
  /** Content-scale clamp. Floor keeps text readable; ceiling stops a wide panel
   *  ballooning its content. Bounds the PICKED size too, so a panel with a
   *  tighter range is never asked for one it cannot render. */
  minScale = 0.82
  maxScale = 1.4
  /** The text size this window opens at when the participant has never picked
   *  one — `null` (the default) meaning AUTO, the width-derived multiplier.
   *
   *  A window declares a number here when width-derived type would be a change
   *  nobody asked for. The notes window is the case: it is dragged wide to
   *  read a long note, not to be shouted at, and it was typeset at a fixed
   *  size for its whole life — so it opens at exactly that size, with Auto one
   *  press away. Only ever consulted for a window with NO record of its own;
   *  choosing Auto is a choice, and it sticks. */
  defaultText: number | null = null
  /** Does this directive OWN the window's size? True for the panels that have
   *  no sizing of their own — it injects the grip, restores/persists the width
   *  and pins the panel beside the control bar.
   *
   *  False for a window that already sizes itself (the notes strip: its own
   *  edge handles, its own store, and a float mode this directive knows
   *  nothing about). Then the directive carries only the SETTINGS — the gear
   *  and the group — and touches the width solely to hand over what the group
   *  shares, leaving the window's own machinery to persist it. Without this a
   *  self-sizing window could not have a gear at all, and "all windows" would
   *  quietly mean "all windows except the one you write in". */
  ownsSize = true
  /** With `ownsSize` false: where the group's width is handed to, when the
   *  window keeps its width in a signal. Absent → the directive writes the
   *  element's inline width and leaves the window to persist it (the notes
   *  strip, which already observes its own box). */
  sizeOwner: PanelSizeOwner | null = null
  /** Optional controls-rail launcher owned by this window. When supplied, the
   *  common settings gear offers Add/Remove from controls and persists through
   *  the controls bar's participant-local preference map. */
  launcherControlId = ''
  /** Settings only THIS window has — declared by the window, drawn by the
   *  shared editor. A thunk rather than an array so the rows are read at the
   *  moment the popover paints and show the window's current state.
   *
   *  It exists because some settings cannot be hoisted into the shared chrome
   *  without lying: the notes window's reading FACE is typography for prose,
   *  and prose is not what a files list or a history rail holds. They land in
   *  the "This window" zone, beside the pair and the launcher, and their
   *  callbacks are wrapped so a pick repaints the editor — the window changes
   *  its own state and never has to know a popover exists. */
  ownSettings: (() => SettingRow[]) | null = null
  /** A window this one brings up ALONGSIDE itself, because the two are halves
   *  of one gesture — the notes window and the pheromone panel being the pair
   *  that started this: a pheromone is dragged from one onto a row of the
   *  other, so opening notes with no pheromones in reach opens half a tool.
   *
   *  The id of the window to bring; `pairOpenEffect` is how to bring it. On by
   *  default, switched in this window's settings gear, and it only ever fills a
   *  FREE place in the lane — a convenience does not get to push out a window
   *  the participant opened themselves. Fires on open, so closing the pair
   *  leaves it closed. */
  pairWindow = ''
  /** The EffectBus name that opens `pairWindow`. Supplied rather than looked up
   *  because only the window itself knows what opening it means. */
  pairOpenEffect = ''
  /** The EffectBus name that closes `pairWindow`. Needed because a pairing that
   *  is CONDITIONAL (see `pairWhen`) has to be able to take the pair away again
   *  when the condition lapses — otherwise leaving the state that justified the
   *  pair strands it on screen. */
  pairCloseEffect = ''
  /** When the pairing applies. `null` (the default) = whenever this window is
   *  open. A window that is only half of the gesture in ONE of its modes binds
   *  its own condition here — the notes window pairs with the pheromone panel
   *  only while it is FULLSCREEN, because that is the mode whose desk yields
   *  room for a panel beside it. Flipping to false takes the pair away. */
  pairWhen: boolean | null = null
  /** Human name for the paired window in the settings switch. Falls back to the
   *  id, the way a group's membership line already labels its mates. */
  pairLabel = ''
  /** Does this window have a PROSE surface that renders in var(--hc-read)?
   *  The Reading-font picker is offered only where it can change what you are
   *  looking at — the same rule the ligature switch already follows. Most
   *  tool windows are chrome (lists, chips, sigs) and stay mono by design. */
  hasReadingSurface = false
  /** How this window is PUT AWAY and BROUGHT BACK when the hive is covered —
   *  entering the installer parks every showing window, leaving unparks them.
   *  Supplied by the window itself because only the window knows what "stop
   *  showing without forgetting" means for it (a `close()` usually also clears
   *  its content, which is exactly what a park must not do). Absent → the
   *  window simply doesn't take part. */
  hcSession: WindowSession | null = null
  /** Does this window take a place in its edge's LANE? True for a docked
   *  panel. Set false only while a surface is genuinely floating — a floating
   *  window positions itself, so it neither takes a place nor offsets anyone.
   *  Flipping it live is how the notes strip leaves and rejoins the rail. */
  set dockExclusive(value: boolean) {
    const next = value !== false
    if (next === this.#dockExclusive) return
    this.#dockExclusive = next
    if (!this.#initialized) return
    if (next) this.#scheduleLaneClaim()
    else { releaseLane(this); this.#clearLanePlacement() }
  }
  /** The owning component handles this through its normal close method, keeping
   * its signal, launcher state, and teardown path authoritative. */
  onClose: (() => void) | null = null

  readonly #el: HTMLElement
  #grip: HTMLElement | null = null
  #line: HTMLElement | null = null
  #gearBtn: HTMLElement | null = null
  #popover: HTMLElement | null = null
  #group = ''
  /** The picked text scale, or `null` for auto (derive it from the width). */
  #text: number | null = null
  /** Line and letter spacing. `undefined` is never chosen, 0 is handed back to
   *  the window's own stylesheet. */
  #leading: number | undefined = undefined
  #tracking: number | undefined = undefined

  /** The CODE_FONTS key this window reads code in, or `undefined` for "never
   *  chose" — which inherits :root's --hc-code rather than pinning a copy of
   *  today's value of it. */
  #font: string | undefined = undefined

  /** The READ_FONTS key this window reads PROSE in — same "never chose
   *  inherits :root's --hc-read" contract as the code face. */
  #readFace: string | undefined = undefined

  /** Local preference for a creation identity; its bytes live in the pool. */
  #selectedTextTheme: string | undefined = undefined
  #newTextThemeName = ''
  #textThemeMessage = ''
  #textThemeOfferHost = ''
  #textThemeOfferMessage = ''
  #textThemeOfferBusy = false
  #textThemeOfferCheck = 0
  #textThemeOfferState: { key: string; head: string; host: string; result: TextThemeOfferResult } | null = null

  /** Ligatures on the chosen face. Off unless asked for; see readLigatures. */
  #ligatures = false
  #width = 0
  #startX = 0
  #startWidth = 0
  #dragging = false
  #dockExclusive = true
  #initialized = false
  #claimQueued = false
  /** Distance from the docked edge, handed down by the lane. 0 = flush. */
  #laneOffset = 0
  /** Drops this window out of the "currently showing" set when it goes. */
  #releaseSession: (() => void) | null = null
  /** Drops this window out of the one-window rule's set when it goes; told
   *  whether the going was a close (true) or a park. */
  #releaseRule: ((closed?: boolean) => void) | null = null
  /** Set by `parkByShell` for the life of a mount: the window stopped showing
   *  because the shell put it away, not because the participant closed it. */
  #parkedByShell = false
  /** Only when `ownsSize` is false: watches the window's self-driven resize so
   *  its group mates track it, exactly as the grip does for owned panels. */
  #sizeWatch: ResizeObserver | null = null

  /** GroupMember — what this window contributes to, and takes from, its group. */
  get group(): string { return this.#group }
  /** The live width. A settings-only window may not have been measured yet when
   *  it joins a group, so ask its owner (or the element) rather than publishing
   *  0 and collapsing every mate. */
  attrs(): GroupAttrs {
    // `text: undefined` is deliberate, not an omission: publishing AUTO has to
    // clear a size the group was holding, and the key being present is how a
    // mate tells "the group says auto" from "the group has no opinion".
    const text = this.#text ?? undefined
    // FACES ONLY WHEN CHOSEN. `undefined` here means "never chose", and a
    // publish is a live object — `'font' in attrs` is TRUE for an undefined-
    // valued key, so carrying it would make any mate's width drag ERASE the
    // faces of every window that did choose (the stored blob never had this
    // hole: JSON.stringify drops undefined values). There is no "unset"
    // gesture to represent — the pickers only ever set a concrete key — so
    // omitting the undecided is lossless.
    const faces = {
      ...(this.#font !== undefined ? { font: this.#font } : {}),
      ...(this.#readFace !== undefined ? { read: this.#readFace } : {}),
      ...(this.#selectedTextTheme !== undefined ? { theme: this.#selectedTextTheme } : {}),
      ligatures: this.#ligatures,
      ...(this.#leading !== undefined ? { leading: this.#leading } : {}),
      ...(this.#tracking !== undefined ? { tracking: this.#tracking } : {}),
    }
    if (this.ownsSize) return { width: this.#width, text, ...faces }
    return { width: this.sizeOwner?.panelWidth() || this.#width || this.#el.offsetWidth, text, ...faces }
  }

  // ── LaneMember ─────────────────────────────────────────────────────
  /** Which edge this window takes a place on. */
  get laneSide(): LaneSide { return this.dockSide }

  /** Stable id, so an outstanding lane undo can tell whether this window came
   *  back on its own before the undo was spent. */
  get laneId(): string { return this.id }

  /** Come back from a park the shell owes an undo for. Unpark is all this has
   *  to do: showing again remounts the element, and `init()` claims a place in
   *  the lane the ordinary way — the same path every other open takes. */
  returnToLane(): void {
    try { this.hcSession?.unpark() }
    catch (err) { console.error('[hc-docked-panel] returnToLane failed:', err) }
  }

  /** What the next window inboard is offset by. Measured rather than trusted:
   *  a settings-only window may not have been sized yet when it joins, and
   *  publishing 0 would stack the two panels on top of each other. */
  laneWidth(): number {
    if (this.ownsSize) return this.#width || this.#el.offsetWidth
    return this.sizeOwner?.panelWidth() || this.#width || this.#el.offsetWidth
  }

  /** Sit this far in from the edge. Written as a `calc` over the controls-bar
   *  reservation rather than a resolved number, so a bar that docks, undocks
   *  or changes width keeps every window in the lane beside it with no
   *  re-layout — the same variable owned panels already lay out against. */
  placeInLane(offset: number): void {
    this.#laneOffset = Math.max(0, Math.round(offset))
    this.#position()
  }

  /** Pushed out of a full lane. PARK — the participant did not ask for this,
   *  so it must cost them nothing: the window stops showing and keeps its
   *  content, its scope, and anything it had staged. Only a window with no
   *  session of its own falls back to closing, which is the old behaviour and
   *  the only thing such a window can do. */
  evictFromLane(): void {
    if (!this.hcSession) { this.onClose?.(); return }
    try { this.parkByShell() }
    catch (err) {
      console.error('[hc-docked-panel] park failed, closing instead:', err)
      this.onClose?.()
    }
  }

  /** PARK, AND SAY SO. Every park is the shell's doing — the rule, the lane,
   *  Escape's sweep, the installer, a pair leaving with its window — and the
   *  one thing that is NOT a park is the participant's own close (the ×, the
   *  window's word, its door). `dispose()` cannot tell the two apart from the
   *  DOM going away, so the distinction is recorded here, at the only seam
   *  every park passes through: the session the registries hold is a wrapper
   *  whose `park` lands here (`init`), and the panel's own parks call it
   *  directly. The rule reads it on release — a CLOSE restores the window
   *  this one displaced; a park never does (window-rule.ts). */
  parkByShell(): void {
    if (!this.hcSession) return
    this.#parkedByShell = true
    this.hcSession.park()
  }

  /** The session as the registries see it: the window's own, with `park`
   *  routed through `parkByShell`. Built once per mount so the identity checks
   *  in `holdWindow` / `holdToolWindow` match on release. */
  #heldSession(inner: WindowSession): WindowSession {
    return {
      park: () => this.parkByShell(),
      unpark: () => inner.unpark(),
      ...(inner.dismiss ? { dismiss: () => inner.dismiss!() } : {}),
      ...(inner.close ? { close: () => inner.close!() } : {}),
      ...(inner.companion ? { companion: true } : {}),
    }
  }

  /** The element is mounted and the options are set. Angular called this from
   *  `ngOnInit`; `attachDockedPanel` calls it for everyone else. */
  init(): void {
    live.add(this)
    members.add(this)
    this.#initialized = true
    // Showing, from now until this panel's element goes away.
    // The root thunk is what lets the shell-wide Escape owner ask "is the focus
    // inside this window" — the gate that replaced every panel's own listener.
    // Both registries get the SAME wrapper (`#heldSession`), so a park from
    // anywhere is seen as the shell's and a release can say close or park.
    this.#parkedByShell = false
    const held = this.hcSession ? this.#heldSession(this.hcSession) : null
    if (held) this.#releaseSession = holdWindow(this.id, held, () => this.#el)
    // And join the ONE-WINDOW-AT-A-TIME rule, which puts the others away.
    // Separate from the lane on purpose: the lane is about POSITION and a
    // window may sit outside it (the notes desk in fullscreen, every panel on
    // a phone) while still being a window that owns the screen.
    if (held) this.#releaseRule = holdToolWindow(this.id, held)
    // Take a place in this edge's lane. Deferred a microtask so the width set
    // below (or by the window's own first render) is what the lane measures.
    if (this.#dockExclusive) this.#scheduleLaneClaim()
    // Then bring the pair, if this window declares one. Queued AFTER the claim
    // (and separately from it, since a window that owns its own geometry takes
    // no place in the lane yet may still have a pair) so the room check sees
    // the lane this window is actually leaving behind.
    queueMicrotask(() => { if (live.has(this)) this.#openPairIfWanted() })
    // And, as somebody's pair, settle whose it is (see `#forgetIfAlone`).
    this.#forgetIfAlone()
    this.#group = readMembership(this.id)
    // A grouped panel opens at its GROUP's width rather than its own remembered
    // one — that is what "shares attributes" has to mean for a window that
    // wasn't mounted when the group's width last changed.
    const groupAttrs = this.#group ? readGroupAttrs(this.#group) : {}
    const shared = groupAttrs.width
    // Same for the text size, except the window's own record already holds
    // whatever the group last handed it — so it opens at the right size with no
    // mate up, and the group's record only has to override a stale one. With no
    // record at all the window's declared default stands in (`defaultText`);
    // an explicit Auto is a record, so it is never overwritten by it.
    const ownText = readTextScale(this.id)
    this.#text = ('text' in groupAttrs)
      ? (groupAttrs.text ?? null)
      : (ownText === undefined ? this.defaultText : ownText)
    this.#leading = ('leading' in groupAttrs) ? groupAttrs.leading : readSpacing('leading', this.id)
    this.#tracking = ('tracking' in groupAttrs) ? groupAttrs.tracking : readSpacing('tracking', this.id)

    // The faces read the same way — the group's word if the group has one, the
    // window's own record otherwise, and "no record anywhere" left as
    // undefined so :root's default reaches it untouched.
    this.#font = ('font' in groupAttrs) ? groupAttrs.font : readCodeFont(this.id)
    this.#readFace = ('read' in groupAttrs) ? groupAttrs.read : readReadFont(this.id)
    this.#selectedTextTheme = ('theme' in groupAttrs) ? groupAttrs.theme : readChosenTextTheme(this.id)
    this.#ligatures = ('ligatures' in groupAttrs)
      ? groupAttrs.ligatures === true
      : readLigatures(this.id)
    this.#applyFont()

    if (!this.ownsSize) {
      // Settings-only: the window keeps its own size and store. Take the
      // group's width if the group has one, then track what the window does
      // with its own edges so the mates follow. The scale is still ours to set
      // — a window sizing itself does not get to typeset itself as well, or a
      // group's text size would stop at its door.
      this.#installSettings()
      this.#applyScale()
      if (shared === undefined) { this.#watchSize(); return }
      // The window restores its OWN width as it first renders, so take the
      // group's over it a tick later — and stay unwatched until then, or that
      // restore would publish itself as the group's new width on the way past.
      // A timeout, not a frame: a window opened in a backgrounded tab must
      // still land on its group's width.
      setTimeout(() => {
        if (!live.has(this)) return          // closed before the tick
        this.adopt({ width: shared })
        this.#watchSize()
      })
      return
    }

    this.#width = (shared !== undefined) ? this.#clamp(shared) : this.#restoreWidth()
    this.#apply()
    this.#installGrip()
    this.#installSettings()
    // First member of an empty group defines its width.
    if (this.#group && shared === undefined) publishAttrs(this)
  }

  /** The element is going away. Every listener, observer, lane place and
   *  session hold taken in `init` is given back here. */
  dispose(): void {
    this.#initialized = false
    const wasLive = live.delete(this)
    members.delete(this)
    // The pair this window brought goes with it (parked, so it comes back
    // when this window does). Before the lane is released, so the pair is
    // still where the lane put it when its own dispose gives the place back.
    // Once per mount: a second dispose of the same instance (safe, by the
    // contract below) must not park a pair that has since come back.
    if (wasLive) this.#releaseBroughtPair()
    // Out of the lane — whoever is left slides outward to close the gap.
    releaseLane(this)
    // Closed, or parked — either way it is no longer showing. A parked window's
    // session lives on in the parked list, which is what brings it back.
    this.#releaseSession?.()
    this.#releaseSession = null
    // A CLOSE is a release that no park led to: the rule restores what this
    // window displaced on a close, never on a park (see `parkByShell`).
    this.#releaseRule?.(wasLive && !this.#parkedByShell)
    this.#releaseRule = null
    this.#stopListeners()
    this.#closePopover()
    this.#sizeWatch?.disconnect()
    this.#sizeWatch = null
    this.#grip?.removeEventListener('pointerdown', this.#onDown)
    this.#gearBtn?.removeEventListener('click', this.#onGearClick)
    // AND TAKE THE INJECTED CHROME BACK OUT. As a directive this could be
    // skipped: Angular only destroys the directive when it is destroying the
    // host element, so the grip and the gear went with it either way. A
    // primitive has no such guarantee — `dispose()` is called on an element
    // that may well stay on screen (a window leaving the dock for a float, a
    // behaviour swapping its chrome), and every one of those left a dead grip
    // and a dead gear behind, stacking another pair on the next attach.
    this.#grip?.remove()
    this.#grip = null
    this.#gearBtn?.remove()
    this.#gearBtn = null
    this.#line = null
    // The width and the scale were ours to set, so they are ours to give back;
    // the window's own stylesheet decides again from here.
    this.#el.style.removeProperty('--hc-panel-scale')
    this.#leading = this.#tracking = undefined
    this.#applySpacing()
    this.#clearLanePlacement()
  }

  /** Take a place in this edge's lane after the current Angular turn.
   *
   *  Deferred so sibling signal updates stay out of one another's initial
   *  change-detection pass, and so the width this window opens at is settled
   *  before the lane measures it — but still a microtask, so the placement
   *  lands before the browser paints and nothing is seen at the wrong offset.
   *
   *  Two surfaces becoming visible in the same turn now BOTH get a place
   *  (that is the point of a lane); only a third pushes the oldest out. */
  #scheduleLaneClaim(): void {
    if (this.#claimQueued) return
    this.#claimQueued = true
    queueMicrotask(() => {
      this.#claimQueued = false
      if (!this.#initialized || !this.#dockExclusive || !live.has(this)) return
      claimLane(this)
    })
  }

  /** Bring this window's declared pair up beside it.
   *
   *  Four guards, and each is a promise to the participant: only if the pair is
   *  switched ON, only while the condition that justifies it holds, only if it
   *  is not already up, and only into a place the lane actually has free — so a
   *  pairing fills an empty slot and never closes a window somebody opened on
   *  purpose. */
  #openPairIfWanted(): void {
    if (!this.pairWindow || !this.pairOpenEffect) return
    if (this.pairWhen === false) return
    if (!readPairing(this.id)) return
    for (const panel of live) if (panel.id === this.pairWindow) return
    if (!laneHasRoom(this.dockSide)) return
    EffectBus.emit(this.pairOpenEffect, undefined)
    // Remembered, so the pair leaves with this window (`dispose`). A pair that
    // was already up when this window opened is not ours — see the guard above.
    broughtBy.set(this.pairWindow, this.id)
  }

  /** Put the pair away — the condition that justified it has lapsed. Only ever
   *  fired on that transition, so a pair the participant opened for their own
   *  reasons in some other mode is not swept up by it. From here on the pair is
   *  not this window's to take, which is why the memory is cleared with it. */
  #closePair(): void {
    if (broughtBy.get(this.pairWindow) === this.id) broughtBy.delete(this.pairWindow)
    this.#parkPair()
  }

  /** THE PAIR LEAVES WITH THE WINDOW THAT BROUGHT IT. `dispose` runs on a
   *  close AND on a park (both take the element away), and until 2026-10-18
   *  neither touched the pair: close the notes desk and the pheromone palette
   *  the desk had brought stayed standing alone on the right, the hive inset
   *  by its width, tiles sitting left of where they were. On unpark the
   *  element remounts, `init()` runs again and `#openPairIfWanted` brings the
   *  pair back — so this is a park, never a close, and the round trip costs
   *  the participant nothing.
   *
   *  The memory is NOT cleared here: Escape's put-back brings the pair back
   *  beside this window without going through `#openPairIfWanted` (both were
   *  parked by the sweep, both return by it), and the pair must still be this
   *  window's to take on the close after. `#forgetIfAlone` is where the memory
   *  ends — when the pair is up and this window is not. */
  #releaseBroughtPair(): void {
    if (broughtBy.get(this.pairWindow) !== this.id) return
    this.#parkPair()
  }

  /** THE OTHER HALF OF THE MEMORY, asked by the PAIR as it comes up: was I
   *  brought by a window that is not here? Then I am here on the participant's
   *  own account (opened by hand after the desk went), and no window may take
   *  me away as its pair. Deferred a microtask because the put-back remounts
   *  the pair and its bringer in one pass, in no promised order — by the
   *  microtask both are up, and a bringer that is up keeps its claim. */
  #forgetIfAlone(): void {
    if (broughtBy.get(this.id) === undefined) return
    queueMicrotask(() => {
      const by = broughtBy.get(this.id)
      if (by === undefined) return
      for (const panel of live) if (panel.id === by) return
      broughtBy.delete(this.id)
    })
  }

  /** It PARKS the pair where it can, rather than closing it: this is the shell
   *  taking back a window the shell brought, so it must cost nothing — the same
   *  rule the lane already follows when it pushes an occupant out. A pair with
   *  no session of its own falls back to the close effect, which is all such a
   *  window can do.
   *
   *  The `readPairing` guard matters as much as any of it: switch the pairing
   *  off in the gear, open the pair yourself, and leaving the mode used to shut
   *  it anyway — the exact asymmetry `#openPairIfWanted` does not have. */
  #parkPair(): void {
    if (!this.pairWindow) return
    if (!readPairing(this.id)) return
    for (const panel of live) {
      if (panel.id !== this.pairWindow) continue
      if (panel.hcSession) {
        try { panel.parkByShell(); return }
        catch (err) { console.error('[hc-docked-panel] pair park failed, closing instead:', err) }
      }
      break
    }
    if (!this.pairCloseEffect) return
    let up = false
    for (const panel of live) if (panel.id === this.pairWindow) up = true
    if (up) EffectBus.emit(this.pairCloseEffect, undefined)
  }

  /** React to the pairing CONDITION changing while the window is open: entering
   *  the mode brings the pair, leaving it takes the pair away. The window's
   *  mode is a signal on the component, so this arrives as an input change. */
  update(next: Partial<DockedPanelOptions>): void {
    const wasPaired = this.pairWhen
    assign(this, next)
    if (!this.#initialized) return
    if (!('pairWhen' in next) || next.pairWhen === wasPaired) return
    if (next.pairWhen === true) this.#openPairIfWanted()
    else if (wasPaired === true) this.#closePair()
  }

  /** Re-measure the lane because THIS window's width changed — the window
   *  inboard of it has to move with its edge. Cheap and idempotent; safe to
   *  call from a drag's pointermove. */
  #relayoutLane(): void {
    if (this.#dockExclusive && this.#initialized) layoutLane(this.dockSide)
  }

  /** Hand the edge back to the window's own stylesheet. Called when it leaves
   *  the lane while still on screen (docked → floating): a lingering inline
   *  offset would displace a panel that is now positioning itself. */
  #clearLanePlacement(): void {
    this.#laneOffset = 0
    this.#el.style.removeProperty(this.dockSide)
    this.#el.style.removeProperty('--hc-lane-offset')
  }

  /** Self-sizing windows only: the window's own resize becomes the group's,
   *  exactly as the grip's drag does for a panel this directive sizes.
   *
   *  It reports the width the way it was GIVEN — the owner's number, or the
   *  element's border box when we wrote the inline style — never the observer's
   *  `contentRect`. A window whose measured box differs from its set width by
   *  so much as a border would otherwise publish that difference back, its
   *  mates would adopt it, measure their own, and the group would creep a
   *  couple of pixels wider on every hop. */
  #watchSize(): void {
    if (typeof ResizeObserver === 'undefined') return
    this.#sizeWatch = new ResizeObserver(() => {
      const w = this.sizeOwner ? this.sizeOwner.panelWidth() : this.#el.offsetWidth
      if (w <= 0 || w === this.#width) return
      this.#width = w
      // On auto, the window's own resize is what the text reads.
      this.#applyScale()
      // Whatever the window did to its own edges, the lane has to follow — the
      // window inboard of it sits at this width.
      this.#relayoutLane()
      // First measurement of an ungrouped window is just bookkeeping — there
      // is nobody to tell. A grouped one defines/updates the shared width.
      if (this.#group) publishAttrs(this)
    })
    this.#sizeWatch.observe(this.#el)
  }

  #key(): string { return `hc:docked-width:${this.id}` }

  #clamp(w: number): number {
    // Never wider than the room actually left for it, so the close button can't
    // be stranded off-screen — the viewport minus a gutter, minus whatever the
    // lane put between this window and its edge. Without the lane term the
    // inner window of a pair could be sized right off the far side.
    const vpMax = Math.max(this.minWidth, window.innerWidth - 24 - this.#laneOffset)
    return Math.round(Math.max(this.minWidth, Math.min(w, Math.min(this.maxWidth, vpMax))))
  }

  #restoreWidth(): number {
    try {
      const raw = localStorage.getItem(this.#key())
      const n = raw ? parseInt(raw, 10) : NaN
      if (Number.isFinite(n)) return this.#clamp(n)
    } catch { /* ignore */ }
    return this.#clamp(this.defaultWidth)
  }

  #apply(): void {
    this.#el.style.width = `${this.#width}px`
    this.#position()
    this.#applyScale()
  }

  /** THE decision about how big this window's text is, in one place.
   *
   *  Auto reads the width, which is the old behaviour and still the right
   *  default for a panel you drag between a strip and a reading column. A
   *  PICKED size ignores the width entirely — that is the whole point of
   *  picking one. Either way it lands on `--hc-panel-scale`, so no panel needs
   *  to know which of the two it is getting. */
  #applyScale(): void {
    this.#el.style.setProperty('--hc-panel-scale', String(this.#scale()))
  }

  #scale(): number {
    if (this.#text !== null) return clampToRange(this.#text, TEXT_RANGE)
    const auto = this.#measuredWidth() / this.defaultWidth
    return Math.min(this.maxScale, Math.max(this.minScale, auto))
  }

  /** Spacing a window holds lands on the host, and the attribute is what lets the
   *  rule through (panel-settings.ts). No value leaves the stylesheet alone. */
  #applySpacing(): void {
    const put = (kind: SpacingKind, value: string | null): void => {
      if (value === null) this.#el.style.removeProperty(`--hc-panel-${kind}`)
      else this.#el.style.setProperty(`--hc-panel-${kind}`, value)
      this.#el.toggleAttribute(`data-hc-${kind}`, value !== null)
    }
    put('leading', this.#leading ? String(this.#leading) : null)
    put('tracking', this.#tracking ? `${this.#tracking}em` : null)
  }

  /** Put the chosen faces on the host, where everything the window renders
   *  inherits them. A window that never chose sets NOTHING — the property is
   *  removed rather than written with the default, so :root stays the one
   *  place the app's default faces are decided.
   *
   *  Ligatures are a separate property because they are a separate question:
   *  the same face can be read either way, and the code that sizes off
   *  --hc-code should not have to know which face is behind it. */
  #applyFont(): void {
    const face = codeFont(this.#font)
    if (face) this.#el.style.setProperty('--hc-code', face.stack)
    else this.#el.style.removeProperty('--hc-code')
    const reading = readFont(this.#readFace)
    if (reading) this.#el.style.setProperty('--hc-read', reading.stack)
    else this.#el.style.removeProperty('--hc-read')
    if (this.#ligatures) this.#el.style.setProperty('--hc-code-ligatures', 'normal')
    else this.#el.style.removeProperty('--hc-code-ligatures')
    this.#applySpacing()
  }

  /** The width the auto scale reads. A self-sizing window may not have been
   *  measured yet, so fall back through its owner and its box before the
   *  default — never 0, which would floor every panel on first paint. */
  #measuredWidth(): number {
    if (this.ownsSize) return this.#width || this.defaultWidth
    return this.sizeOwner?.panelWidth() || this.#width || this.#el.offsetWidth || this.defaultWidth
  }

  /** Where this window sits against its edge: beside the control bar, then in
   *  by whatever the lane gave it.
   *
   *  The bar is fixed to its edge and publishes what it occupies as
   *  `--hc-controls-<side>` (0 when it is free-floating, on the other edge, or
   *  on mobile), so a panel on the same edge starts just inboard of it. The
   *  lane offset is added on top — 0 for the window flush to the edge, the
   *  outer window's width for the one inboard of it.
   *
   *  Set inline because panels hardcode `right: 0` / `left: 0` in their own
   *  SCSS. Unlike the width, this applies to SELF-SIZING windows too: a window
   *  owning its width still does not get to own its place in the lane, or the
   *  two would overlap. */
  #position(): void {
    const side = this.dockSide
    this.#el.style[side] = `calc(var(--hc-controls-${side}, 0px) + ${this.#laneOffset}px)`
    this.#el.style.setProperty('--hc-lane-offset', `${this.#laneOffset}px`)
  }

  // ── grip ───────────────────────────────────────────────────────────
  #installGrip(): void {
    // Grip on the INNER edge: a right-docked panel resizes from its left edge,
    // a left-docked panel from its right edge.
    const inner = this.dockSide === 'right' ? 'left' : 'right'
    const grip = document.createElement('div')
    grip.setAttribute('data-hc-grip', '')
    grip.setAttribute('role', 'separator')
    grip.setAttribute('aria-orientation', 'vertical')
    Object.assign(grip.style, {
      position: 'absolute', top: '0', bottom: '0', [inner]: '0',
      // `pan-y`, NOT `none`. The grip is a full-height 10px strip down the
      // inner edge, lying over the panel's scrolling list: with `none` a
      // thumb-swipe there scrolled nothing AND silently rewrote the width,
      // persisting it to localStorage and the whole group. `pan-y` lets the
      // browser take a vertical drag — and when it does it fires
      // `pointercancel`, which is ALREADY routed to `#onUp`, so the half-started
      // resize aborts and the stored width is untouched. The disambiguation was
      // written all along; this word is what kept it from ever running.
      // Horizontal drag still resizes, and mouse input is unaffected.
      width: '10px', cursor: 'ew-resize', zIndex: '6', touchAction: 'pan-y',
    } as Partial<CSSStyleDeclaration>)

    const line = document.createElement('div')
    Object.assign(line.style, {
      position: 'absolute', top: '0', bottom: '0', [inner]: '0',
      width: '2px', background: `rgba(${STEEL}, 0)`, transition: 'background 0.12s ease',
      pointerEvents: 'none',
    } as Partial<CSSStyleDeclaration>)
    grip.appendChild(line)

    grip.addEventListener('pointerenter', () => { if (!this.#dragging) this.#tintLine(0.6) })
    grip.addEventListener('pointerleave', () => { if (!this.#dragging) this.#tintLine(0) })
    grip.addEventListener('pointerdown', this.#onDown)

    this.#el.appendChild(grip)
    this.#grip = grip
    this.#line = line
  }

  #tintLine(alpha: number): void {
    if (this.#line) this.#line.style.background = `rgba(${STEEL}, ${alpha})`
  }

  // ── settings gear ──────────────────────────────────────────────────
  /** The settings affordance: a gear in the header band, immediately left of
   *  the close button — after the window's title and its own controls, never
   *  leading them. Close stays hard-right, where every window on the desktop
   *  keeps it; the directive's chrome tucks in beside it rather than pushing a
   *  panel's identity (icon + title) off the head of its own header, or
   *  displacing controls the window built itself.
   *
   *  It is pinned in a strip the directive RESERVES at the end of the header
   *  (see below) rather than dropped into the flex flow — a third flex child
   *  rearranges headers that distribute their own free space. Reserving the
   *  strip keeps it from overlapping anything, in this panel or any future one,
   *  with no per-panel styling: the old bottom-corner lock overlaid the
   *  feedback panel's Send button, and a shared directive must not inflict that
   *  on panels that know nothing about it. The header band is already a fixed
   *  shared height (_toolwindow.scss), so the gear lands at the same spot in
   *  every tool window. Panels whose root has no header get the gear pinned to
   *  the top corner opposite their close button instead.
   *
   *  Just the glyph — no circle, no plate — and it STANDS, always (see
   *  `GEAR_SLOT`), a hair to the left of the close button. */
  #installSettings(): void {
    installSettingsCss()
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.setAttribute('data-hc-panel-settings', '')
    btn.setAttribute('aria-haspopup', 'dialog')
    btn.setAttribute('aria-expanded', 'false')
    Object.assign(btn.style, {
      width: `${HEADER_ACTION}px`, height: `${HEADER_ACTION}px`, padding: '0',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'transparent', border: 'none', borderRadius: '2px',
      cursor: 'pointer', zIndex: '7', transition: 'color 0.12s ease, background-color 0.12s ease',
    } as Partial<CSSStyleDeclaration>)

    const glyph = document.createElement('span')
    glyph.className = 'mat-sym'
    glyph.textContent = 'settings'
    glyph.style.fontSize = '17px'
    glyph.style.pointerEvents = 'none'
    btn.appendChild(glyph)
    btn.addEventListener('click', this.#onGearClick)

    // The header band, whichever element a window builds it from: most tool
    // windows use a real `<header>`, the notes strip a `.cv2-dragbar` div.
    // Both take the shared `tw.header` geometry, so the gear lands identically.
    const header = this.#el.querySelector(':scope > header, :scope > .cv2-dragbar') as HTMLElement | null
    if (header) {
      // Immediately LEFT of the close button, which stays hard-right where
      // every window on this desktop puts it.
      //
      // Out of the flex flow, which matters more than it looks: headers lay
      // their controls out in ways the directive cannot know, and several use
      // `justify-content: space-between`, where adding a child re-splits the
      // free space into one more gap and strands the close button mid-band. So
      // the gear takes no part in the flow — it is pinned, and its space is
      // reserved as a margin on the close button itself, which changes no
      // child count and moves the close button not at all (the margin only
      // eats free space the header was distributing anyway).
      //
      // The close button is the last thing every tool window's header renders,
      // so the last element child is the anchor. Its width is read once here;
      // the slot carries enough slack that a pixel of font drift is invisible.
      const style = getComputedStyle(header)
      if (style.position === 'static') header.style.position = 'relative'
      const pad = parseFloat(style.paddingRight) || 0
      const close = header.lastElementChild as HTMLElement | null
      let inset = pad
      if (close) {
        inset = pad + (close.offsetWidth || HEADER_ACTION) + HEADER_ACTION_GAP
        close.style.marginLeft = `${GEAR_SLOT}px`
      }
      Object.assign(btn.style, {
        position: 'absolute', right: `${inset}px`, top: '50%', transform: 'translateY(-50%)',
      } as Partial<CSSStyleDeclaration>)
      header.appendChild(btn)
    } else {
      // No header to ride in: sit in the top corner on the panel's INNER edge,
      // which is the corner a close button never occupies.
      const inner = this.dockSide === 'right' ? 'left' : 'right'
      Object.assign(btn.style, { position: 'absolute', top: '10px', [inner]: '14px' } as Partial<CSSStyleDeclaration>)
      this.#el.appendChild(btn)
    }
    this.#gearBtn = btn
    this.#renderGearState()
  }

  #t(key: string, fallback: string, params?: Record<string, unknown>): string { return t(key, fallback, params) }

  /** Human label for this window in the group's membership line. The id is the
   *  only name the directive has — panels never tell it their title. */
  #label(): string {
    const base = this.id.replace(/-(viewer|panel|landing|strip)$/, '').replace(/-/g, ' ')
    return base ? base.charAt(0).toUpperCase() + base.slice(1) : this.id
  }

  /** A grouped window's gear lights up, and says which group in its tooltip —
   *  so the header itself tells you the window travels with others, and the
   *  popover is only needed to CHANGE that. */
  #renderGearState(): void {
    const btn = this.#gearBtn
    if (!btn) return
    const group = this.#group
    // The RESTING colour only — as a custom property, so the sheet's `:hover`
    // rule still wins (an inline `color` would outrank it).
    // The panel's own accent when grouped (deepened under a bright look by
    // `identity.accent()`), the quiet ink rung when not — never a literal,
    // which is how this one glyph was unreadable in every bright theme.
    btn.style.setProperty('--hc-gear', group ? 'var(--hc-window-accent)' : 'var(--hc-window-ink-quiet)')
    btn.title = group
      ? this.#t('panel.settings.grouped', `Window settings — ${group}`, { group })
      : this.#t('panel.settings', 'Window settings')
  }

  #onGearClick = (event: MouseEvent): void => {
    event.preventDefault()
    event.stopPropagation()
    if (this.#popover) { this.#closePopover(); return }
    // One settings popover at a time across the whole docked column.
    for (const panel of live) panel.#closePopover()
    this.#openPopover()
  }

  // ── settings editor ────────────────────────────────────────────────
  //
  // The popover is DRAWN FROM DECLARED ROWS (panel-settings.ts). Adding a
  // setting means adding a row to `#view()` below — no elements, no styling,
  // and it lands in every tool window with the same shape and the same rhythm.

  #openPopover(): void {
    const pop = document.createElement('div')
    pop.className = 'hc-settings'
    pop.setAttribute('data-hc-panel-settings-pop', '')
    pop.setAttribute('role', 'dialog')
    pop.setAttribute('aria-label', this.#t('panel.settings', 'Window settings'))
    // UNDER THE GEAR, measured — not a fixed corner. The old inner-edge
    // anchor assumed a panel a few hundred pixels wide, where every corner is
    // near the gear; the chat's full screen made the panel the whole viewport
    // and put the popover over the far-away tiles rail instead. Anchoring on
    // the gear's own measured offset is right at every panel width. The inner
    // edge stays the fallback for a popover opened before the gear exists.
    const panelRect = this.#el.getBoundingClientRect()
    const gearRect = this.#gearBtn?.getBoundingClientRect()
    const anchor: Partial<CSSStyleDeclaration> = gearRect
      ? { right: `${Math.max(10, Math.round(panelRect.right - gearRect.right))}px` }
      : { [this.dockSide === 'right' ? 'left' : 'right']: '10px' } as Partial<CSSStyleDeclaration>
    Object.assign(pop.style, {
      position: 'absolute', top: '2.6rem', zIndex: '9', ...anchor,
    } as Partial<CSSStyleDeclaration>)
    pop.addEventListener('pointerdown', (e) => { e.stopPropagation() })
    // The editor is a place to TYPE — keys must not fall through to the hive's
    // keymap, or naming a group "reference" would trip a dozen shortcuts on the
    // way. Escape still closes it: that listener sits on the window in the
    // CAPTURE phase, so it runs before this.
    pop.addEventListener('keydown', (e) => { e.stopPropagation() })
    pop.appendChild(renderSettings(this.#view()))

    this.#el.appendChild(pop)
    this.#popover = pop
    this.#gearBtn?.setAttribute('aria-expanded', 'true')
    window.addEventListener('pointerdown', this.#onOutside, true)
    // FOCUS THE CONTAINER, not the first control. Three things fall out of it:
    // the popover becomes the innermost thing Escape can unwind (the cascade
    // asks "which window holds the focus", and an unfocusable popover is never
    // the answer); descendants come next in document order, so Tab walks in and
    // then out normally — no trap, and no positive tabindex; and the editor's
    // own `focusSnapshot` returns null for a container, so a settings repaint
    // does not fight us for the caret.
    pop.tabIndex = -1
    pop.setAttribute('aria-modal', 'false')
    pop.focus()
    void this.#refreshTextThemeOfferState()
  }

  #closePopover(): void {
    if (!this.#popover) return
    // Give the focus back to the gear, but ONLY if it is still ours to give —
    // if the participant has clicked away, moving them is the rude thing.
    const held = this.#initialized && this.#popover.contains(document.activeElement)
    this.#popover.remove()
    this.#popover = null
    this.#gearBtn?.setAttribute('aria-expanded', 'false')
    window.removeEventListener('pointerdown', this.#onOutside, true)
    if (held) this.#gearBtn?.focus()
  }

  /** Is this window's settings popover open? Read by the shell-wide Escape
   *  owner, which unwinds the innermost thing first. */
  get popoverOpen(): boolean { return !!this.#popover }

  /** Shut this window's popover. The Escape owner's innermost rung. */
  dismissPopover(): boolean {
    if (!this.#popover) return false
    this.#closePopover()
    return true
  }

  #onOutside = (event: PointerEvent): void => {
    const target = event.target as Node | null
    if (target && (this.#popover?.contains(target) || this.#gearBtn?.contains(target))) return
    this.#closePopover()
  }

  /** WHAT THIS WINDOW'S SETTINGS EDITOR HOLDS — the whole surface, as data.
   *
   *  Three zones, in the order the idea reads:
   *
   *  1. The GROUP string, first, because it is the IDENTITY of everything
   *     under it. Two windows carrying the same string are not "linked to each
   *     other" — they are running the SAME SETTINGS. Committed on Enter/blur
   *     (`change`), never per keystroke, so typing "team" doesn't pass through
   *     "t", "te", "tea" as three different settings sets.
   *  2. What that string carries, in a zone HEADED BY THE STRING — so the
   *     answer to "who does this apply to?" is written directly above the
   *     controls. Ungrouped, the same zone says "This window only".
   *  3. The window's OWN. A pair and a launcher name this window's machinery
   *     and could not be another window's if they tried; keeping them in the
   *     shared zone would make the group's promise a lie.
   *
   *  Adding a setting is adding a row to one of these lists. */
  #view(): SettingsView {
    const group = this.#group
    const mates = [...live].filter(p => p !== this && p.#group !== '' && p.#group === group)
    const names = mates.map(p => p.#label()).join(', ')

    const identity: SettingRow[] = [{
      kind: 'text', key: 'group',
      label: this.#t('panel.group.label', 'Tool window group'),
      value: group,
      placeholder: this.#t('panel.group.placeholder', 'e.g. left rail'),
      hint: !group
        ? this.#t('panel.group.hint', 'Windows sharing this text share these settings.')
        : mates.length
          ? this.#t('panel.group.shared', `Shared with ${names}`, { panels: names })
          : this.#t('panel.group.alone', 'No other open window is in this group yet.'),
      commit: (value) => { this.#setGroup(normalizeGroup(value)) },
    }]

    // Shared: everything the group's string carries. The width is here too —
    // it just has a better control than a row, namely the grip on the edge.
    //
    // The text size is offered UNCONDITIONALLY. There used to be a
    // `scalesText` opt-out for a window typeset in fixed rem/px, where the
    // var reached nothing — the notes strip, its only user. Making that
    // window scale (one `scaled()` function over its sheets) turned out to be
    // the answer, not withholding the control, and a flag no window sets is
    // one more thing to keep true. Every tool window sizes off the var now.
    const shared: SettingRow[] = [{
      kind: 'slider', key: 'text',
      label: this.#t('panel.text.label', 'Text size'),
      value: this.#scale(),
      min: TEXT_RANGE.min, max: TEXT_RANGE.max, step: TEXT_RANGE.step,
      set: this.#text !== null,
      read: value => `${Math.round(value * 100)}%`,
      unsetLabel: this.#t('panel.text.auto', 'Auto'),
      resetLabel: this.#t('panel.text.auto', 'Auto'),
      hint: this.#t('panel.text.hint', 'Auto sizes the text with the window\'s width.'),
      setHint: this.#t('panel.text.hint.pinned', 'Held at this size, whatever the window\'s width.'),
      change: value => { this.#setText(value) },
      reset: () => { this.#setText(null); this.#refreshPopover() },
    }]

    // The spacing of running text. Only a window with a reading surface has
    // any: on the others these could not change what you are looking at.
    if (this.hasReadingSurface) {
      shared.push({
        kind: 'slider', key: 'leading',
        label: this.#t('panel.text.leading', 'Line spacing'),
        value: this.#leading || LEADING_RANGE.resting,
        min: LEADING_RANGE.min, max: LEADING_RANGE.max, step: LEADING_RANGE.step,
        set: !!this.#leading,
        read: value => value.toFixed(2),
        unsetLabel: this.#t('panel.text.default', 'Default'),
        resetLabel: this.#t('panel.text.default', 'Default'),
        change: value => { this.#setSpacing('leading', value) },
        reset: () => { this.#setSpacing('leading', 0); this.#refreshPopover() },
      }, {
        kind: 'slider', key: 'tracking',
        label: this.#t('panel.text.tracking', 'Letter spacing'),
        value: this.#tracking || TRACKING_RANGE.resting,
        min: TRACKING_RANGE.min, max: TRACKING_RANGE.max, step: TRACKING_RANGE.step,
        set: !!this.#tracking,
        read: value => `${value > 0 ? '+' : ''}${(value * 100).toFixed(1)}%`,
        unsetLabel: this.#t('panel.text.default', 'Default'),
        resetLabel: this.#t('panel.text.default', 'Default'),
        change: value => { this.#setSpacing('tracking', value) },
        reset: () => { this.#setSpacing('tracking', 0); this.#refreshPopover() },
      })
    }

    // The face PROSE is read in — the window's normal text: answers, notes,
    // setup paragraphs. First of the two faces because it is most of what a
    // reading window shows; the code face below covers the blocks inside it.
    // Managing both is what lets a window's typography actually look right —
    // one face for sentences, one for code, never one pretending to be both.
    // Offered only by a window that declares a reading surface: elsewhere the
    // control could not change what you are looking at, and a dead control is
    // worse than none (the ligature switch's own rule).
    {
      const selected = textThemes().find(theme => theme.key === this.#selectedTextTheme)
      const currentRead = this.#readFace ?? DEFAULT_READ_FONT
      const currentCode = this.#font ?? DEFAULT_CODE_FONT
      const preset = selected
        ? (selected.read === currentRead && selected.code === currentCode ? selected.key : '')
        : textTheme(this.#readFace, this.#font)
      shared.push({
        kind: 'specimen', key: 'text-theme',
        label: this.#t('panel.text-theme.label', 'Text theme'),
        value: preset,
        sample: 'Aa Gg 123',
        options: textThemes().map(theme => ({
          value: theme.key,
          label: this.#t(`panel.text-theme.${theme.key}`, theme.label),
          family: readFont(theme.read)?.stack ?? 'var(--hc-read)',
        })),
        hint: preset
          ? this.#t('panel.text-theme.hint', 'A paired reading and code face. Fine tune either below.')
          : this.#t('panel.text-theme.custom', 'Choose a theme or fine tune the fonts below.'),
        pick: (value) => { this.#setTextTheme(value) },
      })
      if (this.hasReadingSurface) {
        const prose = this.#readFace ?? DEFAULT_READ_FONT
      shared.push({
        kind: 'specimen', key: 'read-font',
        label: this.#t('panel.read-font.label', 'Reading font'),
        value: prose,
        options: READ_FONTS.map(font => ({
          value: font.key,
          // Face names are themselves in every language; the two that are
          // WORDS (system, match-code) localize.
          label: font.key === 'system'
            ? this.#t('panel.read-font.system', font.label)
            : font.key === 'mono' ? this.#t('panel.read-font.mono', font.label) : font.label,
          family: font.stack,
        })),
        hint: this.#t('panel.read-font.hint', 'Normal text — answers and notes — reads in this face.'),
        pick: (value) => { this.#setRead(value) },
      })
      }
    }

    // The face code is READ in. Offered here rather than in the chat window's
    // own settings because it is not the chat window's question: any tool
    // window that shows a code block, a path or a command asks it, and a group
    // whose windows disagreed about their typeface would not look like one
    // group. The chosen key may be undefined — that is a window inheriting
    // :root's default, which is what the picker shows as selected.
    //
    // Kept BEHIND A FOLD, unlike every other setting here, because most people
    // never read code in a tool window at all: for them this is a five-name
    // list and a ligature switch answering a question they do not have. The
    // zone's own title is the question, so the row inside carries no label of
    // its own — opening the fold IS asking it.
    const face = this.#font ?? DEFAULT_CODE_FONT
    const code: SettingRow[] = [{
      kind: 'specimen', key: 'code-font',
      label: '',
      value: face,
      options: CODE_FONTS.map(font => ({
        value: font.key,
        // Only the system entry is a WORD; the rest are the names of the
        // faces themselves and are the same in every language.
        label: font.key === 'system' ? this.#t('panel.code-font.system', font.label) : font.label,
        family: font.stack,
      })),
      hint: this.#t('panel.code-font.hint', 'Code blocks, paths and commands read in this face.'),
      pick: (value) => { this.#setFont(value) },
    }]
    // Offered ONLY by a face that has them: a switch that cannot change what
    // you are looking at is a worse answer than no switch at all.
    if (codeFont(face)?.ligatures) {
      code.push({
        kind: 'switch', key: 'ligatures',
        label: this.#t('panel.ligatures.label', 'Ligatures'),
        checked: this.#ligatures,
        hint: this.#t('panel.ligatures.hint', 'Draws ->, => and !== as single glyphs. Off keeps every character its own.'),
        toggle: (on) => { this.#setLigatures(on) },
      })
    }

    // This window's own.
    const own: SettingRow[] = []
    if (this.pairWindow && this.pairOpenEffect) {
      // Phrased as what it does rather than as a feature name — the
      // participant is being asked about a habit, not about a mechanism.
      // Switching it ON also brings the pair up right now if there is room: a
      // setting that only takes effect next time is a setting you cannot tell
      // you have changed.
      const name = this.pairLabel || this.pairWindow.replace(/-(viewer|panel|strip)$/, '').replace(/-/g, ' ')
      own.push({
        kind: 'switch', key: 'pair',
        label: this.#t('panel.pair.open-alongside', `Open ${name} alongside`, { window: name }),
        checked: readPairing(this.id),
        hint: this.#t('panel.pair.hint', 'They are two halves of one gesture — a mark is dragged from one onto the other.'),
        toggle: (on) => {
          writePairing(this.id, on)
          if (on) this.#openPairIfWanted()
        },
      })
    }
    if (this.launcherControlId) {
      // UI placement is window chrome, so every slash-first tool window gets
      // the same participant-configurable path onto the controls rail.
      const enabled = this.#launcherEnabled()
      own.push({
        kind: 'action', key: 'launcher',
        label: enabled
          ? this.#t('panel.launcher.remove', 'Remove from controls')
          : this.#t('panel.launcher.add', 'Add to controls'),
        on: enabled,
        run: () => {
          EffectBus.emit('controls:configure', { id: this.launcherControlId, enabled: !this.#launcherEnabled() })
          this.#refreshPopover()
        },
      })
    }

    // …and what only this window has, declared by the window itself.
    if (this.ownSettings) {
      try { for (const row of this.ownSettings()) own.push(this.#repainting(row)) }
      catch (err) { console.error('[hc-docked-panel] ownSettings failed:', err) }
    }

    const zones: SettingsZone[] = [{ key: 'identity', rows: identity }]
    if (shared.length) {
      zones.push({
        key: 'shared',
        title: group
          ? this.#t('panel.settings.zone.shared', `Shared by “${group}”`, { group })
          : this.#t('panel.settings.zone.alone', 'This window only'),
        rows: shared,
      })
    }
    // Shut, and directly under the shared zone: it is shared by the group like
    // everything above it, and the fold is about how OFTEN it is asked, not
    // about who it applies to.
    zones.push({ key: 'code', title: this.#t('panel.code-font.label', 'Code font'), fold: true, rows: code })
    zones.push({
      key: 'create-text-theme', title: this.#t('panel.text-theme.create', 'Create text theme'), fold: true,
      rows: [{
        kind: 'text', key: 'text-theme-name', label: this.#t('panel.text-theme.name', 'Name'),
        value: this.#newTextThemeName, placeholder: this.#t('panel.text-theme.name-example', 'e.g. Studio'),
        commit: value => { this.#newTextThemeName = value.trim() },
      }, {
        kind: 'action', key: 'text-theme-save', label: this.#t('panel.text-theme.save', 'Save current pairing'),
        hint: this.#textThemeMessage || (canCreateTextTheme()
          ? this.#t('panel.text-theme.share-hint', 'Creates a revisioned theme in your hive.')
          : this.#t('panel.text-theme.loading', 'Theme storage is loading.')),
        run: () => { void this.#saveTextTheme() },
      }],
    })
    if (getTextThemeOfferController()) {
      const theme = textThemes().find(item => item.key === this.#selectedTextTheme)
      const host = this.#offerHost()
      const state = this.#textThemeOfferState?.key === theme?.key
        && this.#textThemeOfferState?.head === theme?.head
        && this.#textThemeOfferState?.host === host ? this.#textThemeOfferState.result : null
      const rows: SettingRow[] = [{
        kind: 'text', key: 'text-theme-offer-host',
        label: this.#t('panel.text-theme.offer-host', 'Domain'), value: host,
        placeholder: 'yourdomain.com',
        hint: !theme?.head || !theme.location
          ? this.#t('panel.text-theme.offer-select-hint', 'Choose a saved theme above to share.')
          : this.#t('panel.text-theme.offer-host-hint', 'Choose a domain served by your public host.'),
        commit: value => { this.#setTextThemeOfferHost(value) },
      }]
      if (theme?.head && theme.location && (!state || !state.ok)) {
        rows.push({ kind: 'action', key: 'text-theme-offer-check',
          label: this.#t('panel.text-theme.offer-check', 'Check public status'),
          hint: this.#textThemeOfferMessage || (state && !state.ok ? state.reason : ''),
          run: () => { void this.#refreshTextThemeOfferState() } })
      } else if (theme?.head && theme.location && state?.ok) {
        rows.push({ kind: 'switch', key: 'text-theme-offer',
          label: this.#t('panel.text-theme.offer', 'Offer this theme'),
          checked: state.state !== 'off',
          hint: this.#textThemeOfferMessage || (this.#textThemeOfferBusy
            ? this.#t('panel.text-theme.offer-working', 'Updating the public host…')
            : state.state === 'outdated'
              ? this.#t('panel.text-theme.offer-outdated', 'An older revision is offered. Update it below.')
              : state.state === 'pending'
                ? this.#t('panel.text-theme.offer-pending', 'Signed, but the host has not served this revision yet.')
                : this.#t('panel.text-theme.offer-hint', 'Off removes this listing while keeping its signed bytes.')),
          toggle: on => { void this.#setTextThemeOffer(on) },
        })
        if (state.state === 'outdated' || state.state === 'pending') rows.push({
          kind: 'action', key: 'text-theme-offer-update',
          label: this.#t('panel.text-theme.offer-update', 'Publish current revision'),
          run: () => { void this.#setTextThemeOffer(true) },
        })
      }
      zones.push({ key: 'share-text-theme', title: this.#t('panel.text-theme.share', 'Share text theme'),
        fold: true, rows })
    }
    if (own.length) zones.push({ key: 'window', title: this.#t('panel.settings.zone.window', 'This window'), rows: own })

    return { eyebrow: this.#t('panel.settings.eyebrow', 'Settings'), title: this.#label(), zones }
  }

  /** A window-declared row, with the repaint the shared rows do by hand.
   *
   *  The editor draws from state, so a pick that changes a window's state has
   *  to redraw or the strip you just pressed keeps the old segment lit. Doing
   *  it here — once, for every shape — is what lets a window declare a plain
   *  data row and nothing else. */
  #repainting(row: SettingRow): SettingRow {
    const after = <T>(run: (value: T) => void) => (value: T): void => { run(value); this.#refreshPopover() }
    switch (row.kind) {
      case 'choice': return { ...row, pick: after(row.pick) }
      case 'specimen': return { ...row, pick: after(row.pick) }
      case 'switch': return { ...row, toggle: after(row.toggle) }
      case 'text': return { ...row, commit: after(row.commit) }
      case 'action': return { ...row, run: () => { row.run(); this.#refreshPopover() } }
      // Only the reset redraws: a drag keeps its own row, and a rebuild would drop the thumb.
      case 'slider': return { ...row, reset: () => { row.reset(); this.#refreshPopover() } }
    }
  }

  /** Pick a text size (or `null` for auto). Kept on the window itself so it
   *  reopens at it, and published to the group so the group's other windows
   *  take it too — the setting reads as one per group because it is. */
  #setText(next: number | null): void {
    if (next === this.#text) return
    this.#text = next
    writeTextScale(this.id, next)
    this.#applyScale()
    if (this.#group) publishAttrs(this)
  }

  /** The same, for a spacing. */
  #setSpacing(kind: SpacingKind, next: number): void {
    if (kind === 'leading') this.#leading = next
    else this.#tracking = next
    writeSpacing(kind, this.id, next)
    this.#applySpacing()
    if (this.#group) publishAttrs(this)
  }

  /** Pick the face code reads in. Same shape as the text size, and for the same
   *  reason: kept on the window so it reopens in it, published to the group so
   *  the group reads as one setting. */
  #setFont(next: string): void {
    if (next === this.#font) return
    this.#font = next
    writeCodeFont(this.id, next)
    // A face with no ligatures cannot be showing any, so a switch left on from
    // the last face would be a control claiming an effect it does not have.
    if (!codeFont(next)?.ligatures && this.#ligatures) {
      this.#ligatures = false
      writeLigatures(this.id, false)
    }
    this.#applyFont()
    if (this.#group) publishAttrs(this)
    this.#refreshPopover()
  }

  /** A preset is one change to the same two persisted face choices. Publishing
   *  once keeps grouped windows from briefly showing half of the pairing. */
  #setTextTheme(key: string): void {
    const theme = textThemes().find(item => item.key === key)
    if (!theme || (theme.key === this.#selectedTextTheme
      && theme.read === this.#readFace && theme.code === this.#font)) return
    this.#readFace = theme.read
    this.#font = theme.code
    this.#selectedTextTheme = theme.key
    writeChosenTextTheme(this.id, theme.key)
    writeReadFont(this.id, theme.read)
    writeCodeFont(this.id, theme.code)
    if (!codeFont(theme.code)?.ligatures && this.#ligatures) {
      this.#ligatures = false
      writeLigatures(this.id, false)
    }
    this.#applyFont()
    if (this.#group) publishAttrs(this)
    this.#refreshPopover()
    void this.#refreshTextThemeOfferState()
  }

  async #saveTextTheme(): Promise<void> {
    const label = this.#newTextThemeName.trim()
    if (!label) {
      this.#textThemeMessage = this.#t('panel.text-theme.need-name', 'Enter a name first.')
      this.#refreshPopover()
      return
    }
    const source = textThemes().find(theme => theme.key === this.#selectedTextTheme)?.head
    try {
      const created = await createTextTheme({ label, read: this.#readFace ?? DEFAULT_READ_FONT,
        code: this.#font ?? DEFAULT_CODE_FONT, source })
      if (!created) throw new Error('Theme store unavailable')
      this.#selectedTextTheme = created.key
      writeChosenTextTheme(this.id, created.key)
      this.#newTextThemeName = ''
      this.#textThemeMessage = this.#t('panel.text-theme.saved', 'Saved in your hive.')
      if (this.#group) publishAttrs(this)
    } catch {
      this.#textThemeMessage = this.#t('panel.text-theme.failed', 'Could not save this theme.')
    }
    this.#refreshPopover()
    void this.#refreshTextThemeOfferState()
  }

  #offerHost(): string {
    if (this.#textThemeOfferHost) return this.#textThemeOfferHost
    try { this.#textThemeOfferHost = localStorage.getItem('hc:text-theme-offer-host') ?? '' }
    catch { /* a session without storage can still choose a host */ }
    return this.#textThemeOfferHost || getTextThemeOfferController()?.defaultHost() || ''
  }

  #setTextThemeOfferHost(value: string): void {
    this.#textThemeOfferHost = value.trim().toLowerCase()
    try { localStorage.setItem('hc:text-theme-offer-host', this.#textThemeOfferHost) } catch { /* session only */ }
    this.#textThemeOfferMessage = ''
    void this.#refreshTextThemeOfferState()
  }

  async #refreshTextThemeOfferState(): Promise<void> {
    const controller = getTextThemeOfferController()
    const theme = textThemes().find(item => item.key === this.#selectedTextTheme)
    const host = this.#offerHost()
    const check = ++this.#textThemeOfferCheck
    this.#textThemeOfferState = null
    this.#refreshPopover()
    if (!controller || !theme?.head || !theme.location || !host) return
    let result: TextThemeOfferResult
    try { result = await controller.status(theme, host) }
    catch { result = { ok: false, reason: 'Could not check the public host.' } }
    if (check !== this.#textThemeOfferCheck) return
    this.#textThemeOfferState = { key: theme.key, head: theme.head, host, result }
    this.#refreshPopover()
  }

  async #setTextThemeOffer(on: boolean): Promise<void> {
    if (this.#textThemeOfferBusy) return
    const controller = getTextThemeOfferController()
    const theme = textThemes().find(item => item.key === this.#selectedTextTheme)
    const host = this.#offerHost()
    if (!controller || !theme?.head || !theme.location) return
    this.#textThemeOfferBusy = true
    this.#textThemeOfferMessage = ''
    this.#refreshPopover()
    try {
      const result = await controller.set(theme, host, on)
      this.#textThemeOfferMessage = result.ok
        ? this.#t(on ? 'panel.text-theme.offered' : 'panel.text-theme.withdrawn',
          on ? `Offered on ${host}.` : `Withdrawn from ${host}.`, { host })
        : result.reason
    } catch {
      this.#textThemeOfferMessage = this.#t('panel.text-theme.offer-failed', 'Could not update this offer.')
    } finally {
      this.#textThemeOfferBusy = false
      await this.#refreshTextThemeOfferState()
    }
  }

  /** Pick the face prose reads in — the same shape as `#setFont`, because it
   *  is the same setting asked about the window's other surface. */
  #setRead(next: string): void {
    if (next === this.#readFace) return
    this.#readFace = next
    writeReadFont(this.id, next)
    this.#applyFont()
    if (this.#group) publishAttrs(this)
    this.#refreshPopover()
  }

  #setLigatures(on: boolean): void {
    if (on === this.#ligatures) return
    this.#ligatures = on
    writeLigatures(this.id, on)
    this.#applyFont()
    if (this.#group) publishAttrs(this)
    this.#refreshPopover()
  }

  #launcherEnabled(): boolean {
    if (!this.launcherControlId) return false
    try {
      const map = JSON.parse(localStorage.getItem('hc:controls-enabled-map') ?? '{}') as Record<string, boolean>
      return map[this.launcherControlId] === true
    } catch { return false }
  }

  /** Repaint an open editor from the current view.
   *
   *  It redraws WHOLE rather than patching sections: every row is derived from
   *  state, the surface is a dozen elements, and a settings set that any window
   *  in the group can change has to be able to follow a change made somewhere
   *  else (a mate joining leaves the membership line stale in every open
   *  popover). The caret is carried across, so a repaint triggered by another
   *  window cannot throw you out of the field you are typing in. */
  #refreshPopover(): void {
    const pop = this.#popover
    if (!pop) return
    const snap = focusSnapshot(pop)
    const body = renderSettings(this.#view())
    pop.replaceChildren(body)
    restoreFocus(body, snap)
  }

  /** A pool head can arrive while the settings menu is open. */
  refreshTextThemeChoices(): void {
    this.#refreshPopover()
    if (this.#popover) void this.#refreshTextThemeOfferState()
  }

  // ── group membership ───────────────────────────────────────────────
  /** Join a group (or leave, with `''`). Text that a group already stands for
   *  hands this window its attributes; text nobody has used yet is DEFINED from
   *  this window. Attributes the group has no opinion on are left alone —
   *  joining for the width must not silently retypeset the window. */
  #setGroup(next: string): void {
    if (next === this.#group) return
    this.#group = next
    writeMembership(this.id, next)

    if (next) {
      const attrs = readGroupAttrs(next)
      if (Object.keys(attrs).length) this.adopt(attrs)
      else publishAttrs(this)
    }
    for (const panel of live) { panel.#renderGearState(); panel.#refreshPopover() }
  }

  /** GroupMember — take the group's shared attributes, each clamped to THIS
   *  window's own limits, so a panel that cannot go that wide sits at its limit
   *  rather than breaking layout. */
  adopt(attrs: GroupAttrs): void {
    // The KEY, not the value: a group that says auto still says something, and
    // it has to be able to take a pinned size back off its members.
    if ('text' in attrs) {
      const text = attrs.text ?? null
      if (text !== this.#text) {
        this.#text = text
        writeTextScale(this.id, text)
        this.#applyScale()
        this.#refreshPopover()
      }
    }
    // The faces travel with the size — a group is a settings SET, and a mate
    // that took the group's text size but kept its own typefaces would make
    // that a half-truth.
    if ('font' in attrs || 'ligatures' in attrs || 'read' in attrs || 'theme' in attrs) {
      const font = ('font' in attrs) ? attrs.font : this.#font
      const read = ('read' in attrs) ? attrs.read : this.#readFace
      const ligatures = ('ligatures' in attrs) ? attrs.ligatures === true : this.#ligatures
      const theme = ('theme' in attrs) ? attrs.theme : this.#selectedTextTheme
      if (font !== this.#font || read !== this.#readFace || ligatures !== this.#ligatures
        || theme !== this.#selectedTextTheme) {
        this.#font = font
        this.#readFace = read
        this.#ligatures = ligatures
        this.#selectedTextTheme = theme
        writeCodeFont(this.id, font)
        writeReadFont(this.id, read)
        writeLigatures(this.id, ligatures)
        writeChosenTextTheme(this.id, theme)
        this.#applyFont()
        this.#refreshPopover()
      }
    }
    for (const kind of ['leading', 'tracking'] as const) {
      const value = attrs[kind]
      if (value === undefined || value === (kind === 'leading' ? this.#leading : this.#tracking)) continue
      if (kind === 'leading') this.#leading = value
      else this.#tracking = value
      writeSpacing(kind, this.id, value)
      this.#applySpacing()
      this.#refreshPopover()
    }
    if (attrs.width === undefined) return
    const next = this.#clamp(attrs.width)
    if (next === this.#width) return
    this.#width = next
    if (!this.ownsSize) {
      // Hand the width over and let the window's own machinery persist it —
      // writing our key too would leave two stores disagreeing about one
      // window. Then record what the window ACTUALLY became, so the resize we
      // just caused arrives at `#watchSize` as a width it already knows and is
      // not republished. (A flag cleared on a timer would not do: in a
      // backgrounded tab the timer never runs and the window stops sharing.)
      if (this.sizeOwner) {
        this.sizeOwner.setPanelWidth(next)
        this.#width = this.sizeOwner.panelWidth()
      } else {
        this.#el.style.width = `${next}px`
        this.#width = this.#el.offsetWidth || next
      }
      this.#relayoutLane()
      return
    }
    this.#apply()
    this.#relayoutLane()
    try { localStorage.setItem(this.#key(), String(next)) } catch { /* ignore */ }
  }

  #onDown = (event: PointerEvent): void => {
    if (event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    this.#dragging = true
    this.#startX = event.clientX
    this.#startWidth = this.#width
    this.#tintLine(0.85)
    try { (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId) } catch { /* best effort */ }
    window.addEventListener('pointermove', this.#onMove)
    window.addEventListener('pointerup', this.#onUp)
    window.addEventListener('pointercancel', this.#onUp)
  }

  #onMove = (event: PointerEvent): void => {
    if (!this.#dragging) return
    // Right-docked: dragging the left grip LEFT (clientX↓) widens. Left-docked:
    // dragging the right grip RIGHT widens. Mirror the delta accordingly.
    const dx = this.dockSide === 'right' ? (this.#startX - event.clientX) : (event.clientX - this.#startX)
    this.#width = this.#clamp(this.#startWidth + dx)
    this.#apply()
    // The window inboard rides this edge live, so the pair reads as one lane
    // being resized rather than two panels drifting apart.
    this.#relayoutLane()
    // Grouped: the other members track this drag live, so the grouping is
    // visible as you pull rather than snapping only on release.
    publishAttrs(this)
  }

  #onUp = (): void => {
    if (!this.#dragging) return
    this.#dragging = false
    this.#stopListeners()
    this.#tintLine(0)
    try { localStorage.setItem(this.#key(), String(this.#width)) } catch { /* ignore */ }
    publishAttrs(this)
  }

  #stopListeners(): void {
    window.removeEventListener('pointermove', this.#onMove)
    window.removeEventListener('pointerup', this.#onUp)
    window.removeEventListener('pointercancel', this.#onUp)
  }
}


/** Copy declared options onto the panel. Anything `undefined` is left alone, so
 *  a partial update never wipes a field back to its default — the trap an
 *  `Object.assign` here would set for every caller that sends one key. */
function assign(panel: DockedPanel, options: Partial<DockedPanelOptions>): void {
  for (const [key, value] of Object.entries(options)) {
    if (value !== undefined) (panel as unknown as Record<string, unknown>)[key] = value
  }
}

/** Give an element the docked-panel chrome. Returns the panel so the caller can
 *  `update()` it and MUST `dispose()` it when the element goes away. */
export function attachDockedPanel(el: HTMLElement, options: DockedPanelOptions = {}): DockedPanel {
  const panel = new DockedPanel(el, options)
  panel.init()
  return panel
}
