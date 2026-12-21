// hypercomb-shim/src/surfaces.ts
//
// The framework-free half of <hc-shell-surfaces>. The registry
// (shared/core/shell-surface-registry.ts) holds two shapes per surface:
//
//   component: Type<unknown>  — an Angular class. Only shared/web/dev can
//                               supply one; the shim cannot render it.
//   element:   string         — a custom-element tag the contributor already
//                               defined. Framework-free by construction.
//
// The shim renders the `element` half and COUNTS the `component` half. That
// count is the migration scoreboard: it starts high and every panel converted
// to an element takes it down by one. When it reaches zero the Angular host
// has nothing left to render and can retire (plan doc, Phase 5).
//
// Reconciler contract, matching the Angular host so behaviour does not change
// under a converted panel:
//   • keyed by surface name — a survivor is NEVER recreated on a re-render
//   • order ascending, unset sorts last; that is the only stacking lever
//   • a surface that self-portals to document.body is left where it moved to
//   • remove() from the registry cascades the node out of the DOM
//
// And the body marks the Angular shells set in app.ts: the active view mode,
// and `hc-view-covered` with the canvas neutralised under a full-surface view
// (coverUnderViews, at the foot of this file).

import { SHELL_SURFACE_REGISTRY_KEY } from '@hypercomb/runtime/shell-surface-registry'
import type { ShellSurface, ShellSurfaceRegistry } from '@hypercomb/runtime/shell-surface-registry'
import { VIEW_MODE_KEY, isTransientMode } from '@hypercomb/runtime/view-mode'
import type { ViewModeService } from '@hypercomb/runtime/view-mode'

/** Surfaces the shim mounted, by name. Survivors are reused, never rebuilt. */
const mounted = new Map<string, HTMLElement>()

/** Names whose registration is Angular-shaped, so the shim skipped them. */
const skipped = new Set<string>()

/** Mounted names that are the host's own (the consent dialog): there with no
 *  package at all, so they never say a package is live. */
const hostOwned = new Set<string>()

/** Entries in shared's shell-surfaces barrel, counted AT BUILD TIME and
 *  injected by build.mjs. It cannot be observed at runtime: those surfaces
 *  register themselves by being imported from that barrel, and the shim never
 *  imports it — so `skipped` is always 0 here, and reporting that number alone
 *  says "migration complete" when it means "none reached me". The barrel IS
 *  the plan doc's scoreboard, so the honest number is the barrel's length. */
declare const __HC_BARREL_ENTRIES__: number
const barrelEntries: number =
  typeof __HC_BARREL_ENTRIES__ === 'number' ? __HC_BARREL_ENTRIES__ : 0

export interface SurfaceReport {
  /** Custom elements the shim actually mounted. */
  mounted: number
  /** Of those, the ones a package contributed: `mounted` less the host's own
   *  surfaces. Zero means no package is live — the cold-host test. */
  fromPackage: number
  /** Angular-shaped registrations that DID reach the registry and were
   *  skipped. Zero in the shim by construction — a drone contributing an
   *  Angular component would be a bug, not a migration step. */
  angular: number
  /** Names of the Angular-shaped registrations that reached the registry. */
  angularNames: string[]
  /** Surfaces that exist but can never reach the shim: shared's Angular
   *  panels, listed in the shell-surfaces barrel. -1 in a pure install, which
   *  does not ship the migration inventory. */
  unreachable: number
}

export const surfaceReport = (): SurfaceReport => ({
  mounted: mounted.size,
  fromPackage: [...mounted.keys()].filter(name => !hostOwned.has(name)).length,
  angular: skipped.size,
  angularNames: [...skipped].sort(),
  unreachable: barrelEntries,
})

/** One line, honest in both halves: what came up, and what still cannot. */
export const scoreboardLine = (report: SurfaceReport): string => {
  const parts = [`${report.mounted} element-shaped mounted`]
  if (report.angular > 0) parts.push(`${report.angular} Angular-shaped skipped`)
  parts.push(
    report.unreachable < 0
      ? 'Angular migration inventory is not part of this build'
      : report.unreachable === 0
        ? 'the shell-surfaces barrel is empty — nothing is out of reach'
        : `${report.unreachable} barrel entries still Angular-shaped, unreachable from the shim`,
  )
  return `[shim] surfaces — ${parts.join(' · ')}`
}

const hostElement = (): HTMLElement => {
  let host = document.getElementById('hc-surfaces')
  if (!host) {
    host = document.createElement('div')
    host.id = 'hc-surfaces'
    // The host must not become a layout or stacking context of its own —
    // every surface positions itself against the viewport, exactly as it
    // did under the Angular host.
    host.style.display = 'contents'
    document.body.appendChild(host)
  }
  return host
}

const render = (registry: ShellSurfaceRegistry): void => {
  const host = hostElement()
  const surfaces: ShellSurface[] = registry.all()
  const live = new Set<string>()

  for (const surface of surfaces) {
    live.add(surface.name)

    if (!surface.element) {
      // Angular-shaped. Nothing to mount here; count it once so the
      // scoreboard does not double-report across re-renders.
      skipped.add(surface.name)
      continue
    }

    if (surface.host) hostOwned.add(surface.name)
    else hostOwned.delete(surface.name)
    if (mounted.has(surface.name)) continue

    // The contributor is responsible for customElements.define — at MODULE
    // scope, so a host without a registry still gets a defined tag. If the
    // definition has not landed yet the browser upgrades the node when it
    // does, so creating it now is safe either way.
    const node = document.createElement(surface.element)
    node.setAttribute('data-hc-surface', surface.name)
    mounted.set(surface.name, node)
  }

  // Teardown: a surface removed from the registry cascades out of the DOM.
  for (const [name, node] of [...mounted]) {
    if (live.has(name)) continue
    node.remove()
    mounted.delete(name)
    hostOwned.delete(name)
  }
  for (const name of [...skipped]) {
    if (!live.has(name)) skipped.delete(name)
  }

  // Order pass. A node is moved only when it is out of place, the way the
  // Angular host does it: moving a node takes it out of the document and puts
  // it back, so its element hears disconnect and connect and its CSS entrance
  // animations play again — an open consent dialog flickered every time a
  // late bee registered a surface. A surface that portaled itself to
  // document.body is deliberately left alone.
  let previous: Node | null = null
  for (const surface of surfaces) {
    const node = surface.element ? mounted.get(surface.name) : undefined
    if (!node) continue
    if (node.parentElement && node.parentElement !== host) continue
    const wanted: Node | null = previous ? previous.nextSibling : host.firstChild
    if (node !== wanted) host.insertBefore(node, wanted)
    previous = node
  }
}

/**
 * Mount every element-shaped shell surface and keep mounting them as modules
 * register late. Returns the first report; call surfaceReport() for the live
 * numbers afterwards.
 */
export const mountSurfaces = (): SurfaceReport => {
  const registry = window.ioc?.get<ShellSurfaceRegistry>(SHELL_SURFACE_REGISTRY_KEY)
  if (!registry) {
    console.warn('[shim] no ShellSurfaceRegistry — no surfaces mounted')
    return surfaceReport()
  }

  render(registry)
  // Bees register their surfaces as their modules evaluate, which continues
  // well past first paint. The registry announces every change.
  registry.addEventListener('change', () => render(registry))
  return surfaceReport()
}

// ── the view a surface opens over the hexagons ───────────────────────────────
//
// The other half of what the Angular shells do in app.ts: mirror the active
// view mode (runtime view-mode.ts) onto <body> — `hc-view-<mode>`, plus the
// generic `hc-view-covered` under every full-surface view — and neutralise the
// Pixi canvas under the covered class. Without it a view opened on this host
// (the journal's scene, a website, a deck) drew UNDER the reparented canvas
// (#pixi-host is fixed at z-index 59989 with a pointer-events:auto canvas):
// the hexagons bled over it and ate its clicks, and the visitor cover and the
// approach, which read the covered class, never saw it come up.

/** The one canvas-suppression rule, as the shells compile it from
 *  hypercomb-shared/styles/_canvas-suppress.scss with
 *  `@include suppress-canvas-under('.hc-view-covered')`. This host compiles no
 *  stylesheet of its own, so it writes the compiled rule; surfaces.spec.ts
 *  compiles the mixin and fails when the two disagree. Visibility and the
 *  canvas's pointer-events, never display:none: the renderer is sized to the
 *  host, and a 0×0 host corrupts its scale. */
export const COVERED_CANVAS_RULE =
  'body.hc-view-covered #pixi-host,body.hc-view-covered #pixi-host canvas{visibility:hidden !important;pointer-events:none !important}'

const COVERED_RULE_ID = 'hc-view-covered-rule'

/** Put the active mode on `body` exactly as the Angular shells do: every
 *  previous `hc-view-*` class goes (modes are open-ended), the current mode's
 *  class comes, and `hc-view-covered` when the mode takes the whole surface. */
export const markViewMode = (body: HTMLElement, mode: string): void => {
  for (const name of [...body.classList]) {
    if (name.startsWith('hc-view-')) body.classList.remove(name)
  }
  body.classList.add(`hc-view-${mode}`)
  if (isTransientMode(mode)) body.classList.add('hc-view-covered')
}

/** Whether <body> already follows the service: one listener, ever. */
let followed = false

/**
 * Keep <body> marked with the active view, from now on, and write the
 * canvas-suppression rule once. Bound through whenReady, so a service that
 * registers after this call is still followed. Idempotent: a second call
 * neither writes a second rule nor binds a second listener.
 */
export const coverUnderViews = (): void => {
  if (!document.getElementById(COVERED_RULE_ID)) {
    const style = document.createElement('style')
    style.id = COVERED_RULE_ID
    style.textContent = COVERED_CANVAS_RULE
    document.head.appendChild(style)
  }
  const ioc = window.ioc
  if (!ioc || followed) return
  followed = true
  const follow = (viewMode: ViewModeService): void => {
    const mark = (): void => markViewMode(document.body, viewMode.mode)
    viewMode.addEventListener('change', mark)
    mark()
  }
  const now = ioc.get<ViewModeService>(VIEW_MODE_KEY)
  if (now) follow(now)
  else ioc.whenReady<ViewModeService>(VIEW_MODE_KEY, follow)
}
