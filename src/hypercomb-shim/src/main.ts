// hypercomb-shim/src/main.ts
//
// THE FRAMEWORK-FREE SHIM. Phase 5 of the shrink plan, pulled to the front so
// it can be grown into rather than arrived at.
//
// hypercomb-web/src/main.ts already IS this boot — every step below is the
// same call in the same order — except that it ends in bootstrapApplication()
// and this ends in mountSurfaces(). That one line is the whole difference
// today, and it is why the shim is worth standing up now: the boot sequence
// does not have to be invented, only unfused from Angular.
//
// What this deliberately does NOT carry (it lives in web/src/main.ts and
// belongs in the pinned bootstrap bee, plan doc Phase 4):
//   • the cold-install / Start welcome flow
//   • sentinel resync, drift enforcement, upgrade orchestration
//   • the visitor (read-only website) path
// The shim's job is: gate storage, get the SW in control, show the verified
// ESM host console, resolve the module graph, start the runtime, and mount
// what registered. The console is the first UI on both cold and warm boots.
//
// Read the boot-race comments in hypercomb-web/src/main.ts before changing
// the ORDER of anything here. They were paid for.

// ── boot perf trail ──────────────────────────────────────────────────────────
// Same contract as both shells: shared/essentials code calls
// window.__hcBoot('label') unconditionally and no-ops where it is undefined.
;(window as any).__hcBootT0 = performance.now()
;(window as any).__hcBootMarks = [] as string[]
;(window as any).__hcBoot = (label: string, extra?: string) => {
  const t0 = (window as any).__hcBootT0
  if (typeof t0 !== 'number') return
  const t = performance.now() - t0
  const msg = `+${t.toFixed(0)}ms ${label}${extra ? ` ${extra}` : ''}`
  console.log(`[boot] ${msg}`)
  ;(window as any).__hcBootMarks.push(msg)
}
;(window as any).__hcBoot('shim main.ts module evaluated')

;(window as any).__hcNavT0 = 0
;(window as any).__hcNav = (label: string, extra?: string) => {
  const now = performance.now()
  if (label === 'nav:start') (window as any).__hcNavT0 = now
  console.log(`[nav] +${(now - (window as any).__hcNavT0 || now).toFixed(0)}ms ${label}${extra ? ` ${extra}` : ''}`)
}

// ioc.web FIRST — it installs window.ioc, and every module below registers
// into it at module scope. Importing it late means those registrations land
// on an ioc that does not exist yet.
import '@hypercomb/runtime/ioc.web'
// NO TOOL WINDOWS HERE, and that is not an omission. `@hypercomb.social/
// ToolWindows` is the docked-panel escape rung, and a host has no docked
// panels — every panel is still Angular in shared/ui, unreachable from here.
// Its only consumer resolves it optionally and documents the absent case:
// "with no panel showing, this rung answers false and the press falls
// straight through" (essentials/keyboard/escape-cascade.ts). Importing it
// would tie a publishable host to the monorepo to register a service
// nothing here can use. It arrives when panels do — as drones.

// The processor itself, and the key it resolves bees through.
import { BEE_RESOLVER_KEY, hypercomb } from '@hypercomb/core'

// SIDE-EFFECT IMPORT, and it must stay one. `import type` here compiles, ships,
// and silently does nothing: the module's module-scope
// `register('@hypercomb.social/DependencyLoader', …)` never runs, the lookup
// below answers undefined, and `loader?.load?.()` no-ops. The boot then prints
// "DependencyLoader.load done" in 0ms, no namespace bundle is ever imported,
// and every service they register — Settings, AxialService — is simply absent,
// so the renderer's `ready()` gate fails and the hive comes up blank with no
// error anywhere. A type-only import of a self-registering module is a silent
// removal of the module.
import '@hypercomb/runtime/dependency-loader'
import type { DependencyLoader } from '@hypercomb/runtime/dependency-loader'
// THE RUNNER'S OTHER HALF. Imported for its side effect: the module registers
// `@hypercomb.social/ScriptPreloader` at module scope, and BootstrapHistory
// (inside initializeRuntime) resolves it through IoC to import the installed
// bees. Without this import that lookup answers undefined, every boot mounts
// 0 surfaces, and nothing says why — the heap can be complete and verified and
// the hive still comes up empty.
import '@hypercomb/runtime/script-preloader'
// Same shape again: LocalizationService self-registers at module scope, and
// runtime-initializer's whole i18n block is gated on
// `get('@hypercomb.social/I18n')`. Without this import that lookup answered
// undefined, the block never ran, and the shim had NO translations at all —
// while still shipping 2.9 MB of catalogs for the service that never existed.
// Third self-registering module to be missing here; the pattern is the bug.
import '@hypercomb/runtime/i18n.service'
// WHERE YOU STAND. Lineage and navigation were shell services until
// 2026-11-11, so this host had neither: the layer committer found no lineage
// and returned without writing, and a tile a behaviour "made" here was never
// on any page. They are framework-free and live in the runtime package now.
// Navigation first: lineage reads the address through it.
import '@hypercomb/runtime/navigation'
import '@hypercomb/runtime/lineage'
// THE CONSENT DIALOG: every act that waits on a yes (publish, remove, prune,
// keys) asks it. The host's own, as in the Angular shells, framework-free.
import '@hypercomb/runtime/confirm-dialog'
// The chat window, the same one the Angular shells mount (runtime chat-window.ts).
import '@hypercomb/runtime/chat-window'
// WHICH SURFACE IS UP: the hexagons, or a view that covers them. A shell
// service until 2026-12-09, so this host had none, and every queen and view
// drone that asks for it got undefined and handed the surface straight back to
// the hexagons: no view opened on any door (the cigar journal's scene, the
// cubes), and a view asleep until entered never woke. The site view read the
// absence the other way, as "website on": a tile's page mounted wherever one
// stood, under the hexagon canvas. Now a page waits for the website mode, as on
// the shells (`website on`, or a place that opens as its website); a managed
// site door is unchanged. Self-registering at module scope, like the services
// above; the runtime keeps it now, and shared re-exports it. The body marks it
// drives are coverUnderViews (./surfaces), bound below with the surfaces.
import '@hypercomb/runtime/view-mode'
import { PACKED_STORE_MEANING } from '@hypercomb/runtime/packed-store-engine'
import { packedStoreBlocksBoot } from '@hypercomb/runtime/packed-store-gate'
import { initializeRuntime } from '@hypercomb/runtime/runtime-initializer'
import { Store } from '@hypercomb/runtime/store'
import { postCommunityDomainsToServiceWorker } from '@hypercomb/runtime/sw-domains'

// NO ACQUISITION CODE HERE. Not ensure-install, and no longer the shim's own
// replicate either — acquisition is SIGNED CONTENT now, fetched by pinned
// signature and verified before it runs (src/bootstrap-loader.ts). The shim
// keeps exactly three things, and this is the list:
//
//   1. service-worker registration and control
//   2. the packed-store one-way-door gate
//   3. the pinned-sig fetch path
//
// Everything else it does below is RUNTIME, not acquisition: ioc, the store,
// the module graph, the processor pulse. Those cannot be content — they are
// what content runs on.
//
// EVERY IMPORT BELOW IS MODULE-SPECIFIC, never the `@hypercomb/shared/core`
// barrel. The barrel re-exports Angular-flavoured modules, so a single import
// of it pulls @angular/core in — and that does not merely bloat the shim, it
// stops it booting (field decorators throw "not supported in JIT mode" with no
// AOT compiler). `ioc.web` above is what installs the ambient `register()` /
// `get()` globals the narrow modules expect at their module scope, which is
// why narrowing is safe here and the import ORDER is not cosmetic.
import { IMPORT_MAP_STORAGE_KEY, cacheImportMap, resolveImportMap, sessionBound } from './import-map'
// Only the LOADER is compiled in — the acquisition it loads is not. That
// bundle is fetched by signature at boot and verified before it runs, so
// nothing below imports it and the type is the only thing that crosses.
import { loadBootstrap, type BootstrapHandle } from './bootstrap-loader'
import { manageRecord } from './bootstrap/manage-record'
import { standAtManagedSite, type UrlBaseNavigation } from './bootstrap/manage-base'
// Locales resolve by signature from the host, never from this bundle.
import { loadVisitorWords, signatureCatalogs, visitorWordsWithin } from './locales'

import { coverUnderViews, mountSurfaces, scoreboardLine, surfaceReport } from './surfaces'
// Only the ASKING half: the console's word and the address (storage and the
// address, nothing else). The screen itself is acquisition and arrives with
// the pinned bootstrap.
import { askRootOverride } from '@hypercomb/runtime/root-ask'

// THE ROOT SCREEN'S CONSOLE DOOR: `hypercomb.root()`, or `hypercomb.root('<sig>')`
// to fill its field. Defined here, before boot, so it answers even when the
// package that should have come up never does — a broken build is exactly when
// it is needed. It takes nothing: it leaves a note and restarts, and the screen
// then stands before any package code (boot(), below). A package that adds its
// own words to the same object keeps this one.
;(window as unknown as { hypercomb?: Record<string, unknown> }).hypercomb = {
  ...(window as unknown as { hypercomb?: Record<string, unknown> }).hypercomb,
  root: askRootOverride,
}

/** Register the OPFS module server. It serves `/@resource/<sig>` from the
 *  flat root; without it, composed pages 404 their shared chrome. */
const ensureSwControl = async (): Promise<void> => {
  if (!('serviceWorker' in navigator)) return
  try {
    await navigator.serviceWorker.register('/hypercomb.worker.js', { scope: '/' })
    const reg = await navigator.serviceWorker.ready
    if (navigator.serviceWorker.controller) return
    // Hard-reload state: active worker, nothing installing/waiting —
    // controllerchange can never fire, so waiting buys nothing.
    if (reg.active && !reg.installing && !reg.waiting) return
    await new Promise<void>(resolve => {
      navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true })
      setTimeout(resolve, 1500)
    })
  } catch (err) {
    console.warn('[shim] service-worker registration failed', err)
  }
}

/** A published website must NEVER reload itself. Every reload site routes
 *  through here; the visitor carries on with the late-appended map, which
 *  nothing it learns would survive a reload anyway. */
const reloadUnlessVisitor = (why: string): boolean => {
  if ((window as Window & { __HC_READONLY__?: boolean }).__HC_READONLY__ === true) {
    console.log(`[shim] visitor: skipping reload (${why}) — a published website never reloads itself`)
    return false
  }
  location.reload()
  return true
}

/** Late-append the import map, then reload ONCE if it was not live at
 *  module load — the twin of hypercomb-web's attachImportMap. Browsers that
 *  merge late maps (Chrome/Edge 133+) resolve fine either way; the reload
 *  lets index.html's synchronous replay apply the map up front for the rest.
 *  A page the worker does not control (hard reload, DevTools "bypass for
 *  network", no worker) gets a self-typed blob map (import-map.ts). */
const attachImportMap = async (): Promise<void> => {
  const imports = await resolveImportMap()
  const json = JSON.stringify({ imports })
  if ((window as any).__hcImportMapApplied === json) return

  // A map minted for an uncontrolled page holds blob: URLs that die with it —
  // cached, it would replay dead specifiers into the next boot's early script.
  const bound = sessionBound(imports)
  if (!bound) try { localStorage.setItem(IMPORT_MAP_STORAGE_KEY, json) } catch {}

  const script = document.createElement('script')
  script.type = 'importmap'
  script.textContent = json
  document.head.appendChild(script)

  // No dependency aliases resolved (nothing installed yet) → no bare specifier
  // gets resolved this session; the next boot picks the cache up early.
  const aliasMap = (globalThis as any).__hypercombAliasMap as Map<string, string> | undefined
  if (!aliasMap?.size) return

  // The map this session needs was NOT live at module-load time. On a browser
  // that ignored the late append, every dep and bee import is about to fail.
  // Reload once per map per session so index.html applies it up front; the
  // guard means a browser that DID accept the late map never loops.
  // An uncontrolled page reloads once too: after a hard reload the next
  // navigation IS controlled and lands on the cached map. Its blob map is new
  // every boot, so the guard for it is the state, not the map — a page that
  // stays uncontrolled (DevTools bypass, no worker at all) boots on the late
  // blob map and never loops.
  const guardValue = bound ? 'uncontrolled' : json
  let guard: string | null = null
  try { guard = sessionStorage.getItem(IMPORT_MAP_STORAGE_KEY) } catch {}
  if (guard === guardValue) return

  try { sessionStorage.setItem(IMPORT_MAP_STORAGE_KEY, guardValue) } catch { return }
  console.warn(bound
    ? '[shim] the service worker does not control this page — reloading once so it does'
    : '[shim] import map was not live at module load — reloading once to apply it early')
  if (!reloadUnlessVisitor(bound ? 'page not controlled' : 'import map not live')) return
  // Stop boot here; the reload is in flight and nothing below should run.
  await new Promise<never>(() => {})
}

const renderBootFailure = (error: unknown): void => {
  try {
    document.getElementById('hc-splash')?.remove()
    document.querySelector('hc-shim-hosts')?.remove()
    const panel = document.createElement('main')
    panel.setAttribute('role', 'alert')
    panel.style.cssText = [
      'box-sizing:border-box', 'max-width:48rem', 'margin:12vh auto 0', 'padding:1.5rem',
      'color:#dce7ef', 'background:rgba(8,13,19,.94)', 'border:1px solid rgba(126,182,214,.38)',
      'border-radius:6px', 'font:14px/1.55 system-ui,sans-serif',
    ].join(';')
    const heading = document.createElement('h1')
    heading.textContent = 'Hypercomb could not start'
    heading.style.cssText = 'margin:0 0 .75rem;font-size:1.15rem;color:#f1f6fa'
    const detail = document.createElement('pre')
    detail.textContent = error instanceof Error ? (error.stack ?? error.message) : String(error)
    detail.style.cssText = 'white-space:pre-wrap;overflow-wrap:anywhere;padding:.8rem;background:#090d12;color:#9fb4c4;border-radius:4px'
    panel.append(heading, detail)
    document.body.append(panel)
  } catch { /* the console error remains the last-resort diagnostic */ }
}

const boot = async (): Promise<void> => {
  ;(window as any).__hcBoot('shim boot() started')

  // ONE-WAY DOOR GATE. Before ANY module can acquire OPFS. A hive drained
  // into the packed store is not fully present in the flat layout, and
  // booting on it would silently build atop a partial hive. It renders its
  // own explanation and seals storage.
  if (await packedStoreBlocksBoot(await Store.poolSignature(PACKED_STORE_MEANING))) {
    // Its explanation is not left under a front page index.html drew early (bootstrap/early-front.ts).
    document.getElementById('hc-front')?.remove()
    return
  }

  // THE VISITOR'S LANGUAGE (locales.ts), asked for now so it loads beside the
  // bootstrap: the first page the bootstrap draws is in it. English loads nothing.
  void loadVisitorWords()

  await ensureSwControl()
  await postCommunityDomainsToServiceWorker()
  ;(window as any).__hcBoot('sw control done')

  await attachImportMap()
  ;(window as any).__hcBoot('import map attached')

  // A MANAGED SITE DOOR STANDS AT ITS SITE (bootstrap/manage-base.ts): the
  // page's Lineage is [lineage], the site's own tile, never "@hypercomb" — set
  // before any bee reads where it stands, as a site door's URL base always is.
  if (standAtManagedSite(manageRecord(), window.ioc?.get<UrlBaseNavigation>('@hypercomb.social/Navigation'))) {
    ;(window as any).__hcBoot('managed site door: standing at its site')
  }

  // ACQUISITION, BY SIGNATURE. Loaded after the map because the bundle imports
  // `@hypercomb/core` as a bare specifier — the map's core entry is
  // unconditional, so it resolves on the coldest possible boot — and before
  // the module graph, because whatever it installs has to be on disk before
  // the preloader goes looking.
  let acquisition: BootstrapHandle | null = null
  try {
    // `words`: the visitor's language, for the screens the bootstrap draws before initializeRuntime.
    acquisition = await loadBootstrap({ reason: 'cold', cacheImportMap, words: loadVisitorWords })
  } catch (error) {
    console.error('[shim] bootstrap failed to load', error)
  }
  ;(window as any).__hcBoot(
    acquisition ? `bootstrap ${acquisition.pin.slice(0, 12)} running` : 'bootstrap UNAVAILABLE',
  )

  // The verified ESM bootstrap owns the first visible UI. Show its host and
  // replication console before loading any adopted dependency or bee. A cold
  // hive keeps it; a warm hive yields to a surface after the first pulse.
  // The splash stays until the visitor's language is here (at most
  // FIRST_PAGE_WORDS_WAIT_MS), so the front page draws in it.
  await visitorWordsWithin()
  document.getElementById('hc-splash')?.remove()
  if (!acquisition) {
    renderBootFailure(new Error(
      'The host and replication console could not be loaded. The origin must publish /pin and serve the bundle it names.',
    ))
    return
  }
  // THE ROOT SCREEN (bootstrap/root-screen.ts) — what runs at this address is a
  // root taken by its signature, an operating system of the participant's
  // choice, and this is where one is set or put back. Asked for from the
  // console (`hypercomb.root()`), the address (`?root`) or the host console's
  // own "Set the root", it stands HERE: after the one-way door gate, and before
  // the host console, every dependency and every bee — so no package code has
  // run on a page it is drawn on. A take restarts the page; going on without a
  // change falls through. A pin from before the screen existed has none.
  await acquisition.rootScreen?.()
  acquisition.prompt()
  // THE HOST'S DEFAULT PACKAGE FOR THIS DEVICE (bootstrap/default-entry.ts): a first
  // visit to a host that offers a package named `mobile` or `desktop` enters the one
  // for its device. Not awaited — the front page stands while the package arrives, and
  // the page starts again on it. It does nothing once anything is installed here.
  void acquisition.defaultEntry?.()
  ;(window as any).__hcBoot('host console shown before package loading')

  // THE HOST'S OWN VIEW (bootstrap/host-view.ts): a browser that chose `mobile` gets
  // the host and its community, drawn above, and no package code at all — so the
  // boot stops here, before the first dependency. The root word (`root desktop`)
  // and `?root` are the ways out. A pin without it goes on.
  if (await acquisition.standsAlone?.()) {
    ;(window as any).__hcBoot('the host stands alone: the mobile view, no package')
    return
  }

  // Dependency namespaces self-register their services before anything asks
  // for them.
  const loader = window.ioc?.get<DependencyLoader>('@hypercomb.social/DependencyLoader')
  await loader?.load?.()
  ;(window as any).__hcBoot('DependencyLoader.load done')

  // The boot lane: bees whose services the runtime and the shell read before
  // any other bee loads (atomic-modules-plan.md, step 6).
  await window.ioc?.get<{ loadBootBees?: () => Promise<void> }>('@hypercomb.social/ScriptPreloader')?.loadBootBees?.()
  ;(window as any).__hcBoot('boot bees loaded')

  // i18n catalogs, layer materialization, host resolution.
  await initializeRuntime({ logOpfs: false, catalogs: signatureCatalogs })
  ;(window as any).__hcBoot('initializeRuntime done')

  // THE PROCESSOR'S BEE SOURCE. `hypercomb.act()` resolves bees through
  // BEE_RESOLVER_KEY and does nothing at all when it answers undefined — no
  // error, no warning, just an empty pulse. The shells wire this in an
  // Angular `provideAppInitializer`; the shim wires it here. Without it a
  // complete, verified heap still comes up as an empty hive.
  const preloader = window.ioc?.get('@hypercomb.social/ScriptPreloader')
  if (preloader) window.ioc?.register(BEE_RESOLVER_KEY, preloader)

  // Surfaces mount BEFORE the first pulse, and stay live after it: the
  // registry announces every late registration and the reconciler is
  // subscribed, so a bee that registers a surface halfway through the pulse
  // still lands. Mounting first also means the count below is a floor, never
  // a race.
  //
  // The body follows the view mode from here on, as the Angular shells' app.ts
  // does: `hc-view-<mode>`, and `hc-view-covered` with the canvas neutralised
  // under every view that takes the whole surface. Before the pulse, so a bee
  // that opens a view in its first pulse opens it over a covered canvas.
  coverUnderViews()
  const report = mountSurfaces()
  ;(window as any).__hcBoot(`surfaces mounted pre-pulse (${report.mounted} element, ${report.unreachable} unreachable)`)
  ;(window as any).__hcSurfaces = surfaceReport

  // THE FIRST PULSE. This is the whole runner: the processor asks the resolver
  // for bees, imports them, and pulses each one. Everything the hive is —
  // render, navigation, panels, behaviours — arrives from here.
  await new hypercomb().act()
  const live = surfaceReport()
  ;(window as any).__hcBoot(`first pulse done (${live.mounted} element, ${live.unreachable} unreachable)`)

  // The scoreboard, printed every boot. `unreachable` is the number of panels
  // still owing a conversion — counted from shared's barrel at BUILD time,
  // because the shim cannot see them at runtime. It may only go down.
  console.log(scoreboardLine(live), live.angularNames)

  window.dispatchEvent(new Event('hypercomb:runtime-ready'))

  // /hosts is the same management door the full shell exposes. /@hypercomb is
  // its reserved alias for hosts whose content vocabulary already uses the
  // word "hosts". Both remain reachable on a warm host whose installed package
  // owns normal routes. A cold host keeps the console shown above. The
  // test is what actually MOUNTED
  // after a pulse, not what localStorage claims: a hive whose package was
  // half-written, or whose OPFS was cleared under a stale installed-marker, is
  // empty in the way that matters however confident the marker is. Anything
  // that reached a surface boots straight past the automatic cold-host prompt,
  // but remains manageable through the explicit route. The host's own surfaces
  // (the consent dialog) mount with no package at all, so they are not
  // counted: counting them dismissed the front door on every cold host.
  // A MANAGED SITE DOOR (bootstrap/manage-record.ts) is the owner's card and
  // chat, not a host console: once a package is live, the console goes, even
  // on /@hypercomb, which there is the way in rather than the host manager. A
  // cold one keeps the console, which installs the package itself.
  if (manageRecord()) {
    if (live.fromPackage > 0) acquisition.dismiss()
    return
  }
  const managerPath = location.pathname.replace(/\/+$/, '')
  const managerRequested = managerPath === '/hosts' || managerPath === '/@hypercomb'
  if (managerRequested || (live.fromPackage === 0 && live.angular === 0)) {
    console.log(managerRequested
      ? `[shim] ${managerPath} — opening the host console`
      : '[shim] 0 surfaces — no package is live')
  } else {
    acquisition.dismiss()
  }
}

boot().catch(err => {
  console.error('[shim] boot failed', err)
  renderBootFailure(err)
})
