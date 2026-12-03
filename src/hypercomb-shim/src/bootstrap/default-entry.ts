// hypercomb-shim/src/bootstrap/default-entry.ts
//
// THE HOST'S DEFAULT PACKAGE FOR THIS DEVICE.
//
// jwize, 2026-12-02: "This could include either the dashboard or the mobile
// view and that's how they should be entered." · "Perhaps you should have
// mobile and desktop views named signatures that are installed by default
// whichever we choose." · "mobile is the default for mobile and desktop for
// desktop."
//
// A package has a name (the hosts desk's *Save as a package…*, a publish under
// a name), and two names are the entrances a host may set: `mobile` and
// `desktop`. On a first visit to a host's own address, a browser with nothing
// installed enters the one for its device: a phone takes the newest package
// this domain offers as `mobile`, anything else takes `desktop`.
//
// THE HOST CHOOSES BY NAMING. A domain that offers no package under the
// device's name has no default, and its front page stands exactly as before —
// so nothing changes for a host until its owner publishes under one of the two
// names. Which package each name means is the owner's: the newest member of
// the domain's own `host:packages` pool wearing that name.
//
// IT IS A FIRST VISIT'S DEFAULT AND NOTHING MORE.
//
//   • Only while nothing is installed here. A browser that runs a package —
//     this one or any other the participant took — is never moved: boot does
//     not change what runs (documentation/packages-window.md), and a newer
//     package under the same name is an update the participant chooses.
//   • Only at the host's bare address (`/`, no query). A path or a question is
//     a way into something in particular — `/hosts` is the owner managing, a
//     handoff is choosing tiles for a hive elsewhere — and none of them asks
//     for a package.
//   • Not on a boot where the root screen was asked for: the participant is
//     choosing by hand.
//   • Not on a managed site door (it installs its publisher's own package), a
//     published website or a sandbox door.
//   • Once per package per session: a default that will not install leaves the
//     front page standing instead of trying again on every load.
//
// The other entrance is always one line away: `hypercomb.root('mobile')` on a
// desktop, `hypercomb.root('desktop')` on a phone (runtime root-screen.ts).
//
// BY HAND, THE SAME ENTRANCE (jwize, 2026-12-03: "some easy way to switch between
// the two"). The host's view switch (view-switch.ts) names the package this
// domain offers for this device beside `community`, and a press on it enters
// the package exactly as a first visit would (enterPackage): every file
// checked, then the page starts again on it. A press is the participant
// choosing, so none of the first-visit rules above apply to it.
//
// NO NEW DOOR. The package is this domain's own, served by this domain: the
// install is the same call the host console's Replicate makes, every file
// checked against its name, admitted by the gate's SELF door or not at all.

import { isSandboxDoor } from '@hypercomb/core'
import { offeredPackages } from '@hypercomb/runtime/host-packages'
import { onPhone } from './device'
import { hostZone } from './hosts'
import { manageRecord } from './manage-record'
import { installPackage, installedPackageSig, type HostPackage, type InstallOutcome } from './replicate'

/** The two names a host sets its entrances under. */
export const DEFAULT_ENTRY = { phone: 'mobile', desktop: 'desktop' } as const

/** sessionStorage: the default package already tried in this session. */
export const DEFAULT_ENTRY_TRIED_KEY = 'hc:default-entry'

/** The name this device enters by default — pure. */
export const defaultEntryName = (phone: boolean): string => phone ? DEFAULT_ENTRY.phone : DEFAULT_ENTRY.desktop

/** May a default be entered on this boot at all? Pure. */
export const mayEnterDefault = (q: {
  /** What runs here now. */
  installed: string | null
  /** The page's path and question. */
  pathname: string
  search: string
  /** The root screen was asked for on this boot. */
  rootAsked: boolean
  managed: boolean
  readonly: boolean
  sandbox: boolean
}): boolean =>
  !q.installed && !q.rootAsked && !q.managed && !q.readonly && !q.sandbox
  && (q.pathname === '/' || q.pathname === '') && (q.search === '' || q.search === '?')

/** The package a domain offers under a name: its newest member wearing it. Pure. */
export const offeredAs = (offers: readonly HostPackage[], name: string): HostPackage | null =>
  offers.find(offer => offer.label.trim().toLowerCase() === name) ?? null

export type DefaultEntryOutcome = 'entered' | 'no-default' | 'not-now' | 'failed'

/** What the entry reaches for, each handed in so the decision can be tested. */
export type DefaultEntryDeps = {
  readonly installed: () => string | null
  readonly phone: () => boolean
  readonly zone: () => string
  readonly offered: (zone: string) => Promise<readonly HostPackage[]>
  readonly install: (pkg: HostPackage, onHeld: (file: string) => void) => Promise<InstallOutcome>
  /** Say what is happening, or nothing (null) when it is over. */
  readonly say: (text: string | null) => void
  readonly cacheImportMap?: () => Promise<void>
  readonly restart: () => void
  /** The root screen was asked for on this boot (read BEFORE the screen spends the question). */
  readonly rootAsked: boolean
}

const STRIP = 'hc-default-entry'

/** One quiet line at the foot of the front page while the package arrives. */
const say = (text: string | null): void => {
  let strip = document.getElementById(STRIP)
  if (text === null) { strip?.remove(); return }
  if (!strip) {
    strip = document.createElement('div')
    strip.id = STRIP
    strip.setAttribute('role', 'status')
    strip.style.cssText = [
      'position:fixed', 'left:50%', 'bottom:calc(1rem + env(safe-area-inset-bottom, 0px))', 'transform:translateX(-50%)',
      'z-index:2147483200', 'max-width:calc(100vw - 2rem)', 'box-sizing:border-box', 'padding:.45rem .9rem', 'border-radius:99px',
      'background:rgba(18,20,26,.92)', 'color:#e8e6e1', 'border:1px solid rgba(127,127,127,.35)',
      'font:13px/1.4 system-ui,sans-serif', 'white-space:nowrap', 'overflow:hidden', 'text-overflow:ellipsis',
    ].join(';')
    document.body.append(strip)
  }
  strip.textContent = text
}

const liveDeps = (rootAsked: boolean, cacheImportMap?: () => Promise<void>): DefaultEntryDeps => ({
  installed: installedPackageSig,
  phone: onPhone,
  zone: () => hostZone(location.host),
  offered: zone => offeredPackages(zone),
  install: (pkg, onHeld) => installPackage(pkg, [], { onHeld }),
  say,
  ...(cacheImportMap ? { cacheImportMap } : {}),
  restart: () => location.reload(),
  rootAsked,
})

/**
 * Enter this host's default package for this device, when it names one and
 * this is a first visit. Complete-or-absent: anything short of a whole,
 * verified package leaves the front page as it was.
 */
export const enterDefault = async (deps: DefaultEntryDeps): Promise<DefaultEntryOutcome> => {
  const may = mayEnterDefault({
    installed: deps.installed(),
    pathname: location.pathname,
    search: location.search,
    rootAsked: deps.rootAsked,
    managed: !!manageRecord(),
    readonly: (globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ === true,
    sandbox: isSandboxDoor(),
  })
  if (!may) return 'not-now'
  const name = defaultEntryName(deps.phone())
  const zone = deps.zone()
  const pkg = zone ? offeredAs(await deps.offered(zone).catch(() => []), name) : null
  if (!pkg) return 'no-default'

  // Once per package per session, noted BEFORE the first byte: a default that will not install must not loop.
  try {
    if (sessionStorage.getItem(DEFAULT_ENTRY_TRIED_KEY) === pkg.packageSig) return 'not-now'
    sessionStorage.setItem(DEFAULT_ENTRY_TRIED_KEY, pkg.packageSig)
  } catch { return 'not-now' }
  // The participant may have taken a package by hand while the offer was read.
  if (deps.installed()) return 'not-now'

  return enterPackage(pkg, name, deps)
}

/** What entering a package reaches for. */
export type EnterDeps = Pick<DefaultEntryDeps, 'install' | 'say' | 'cacheImportMap' | 'restart'>

/**
 * Enter one package this domain offers: every file, each checked against its
 * name, then the page starts again on it. Complete-or-absent: anything short of
 * the whole package leaves the page as it was. The one install both entrances
 * share — a first visit's default (enterDefault) and a press on the view
 * switch's package word (enterByHand).
 */
export const enterPackage = async (pkg: HostPackage, name: string, deps: EnterDeps): Promise<'entered' | 'failed'> => {
  let held = 0
  let painting = 0
  const line = (): string => held ? `Opening ${name}… ${held} files` : `Opening ${name}…`
  deps.say(line())
  const onHeld = (): void => {
    held += 1
    // Files arrive by the hundred: paint at most ten times a second. A timer, not a frame — a hidden tab never runs one.
    if (!painting) painting = window.setTimeout(() => { painting = 0; deps.say(line()) }, 100)
  }
  let outcome: InstallOutcome
  try { outcome = await deps.install(pkg, onHeld) } catch { outcome = { ok: false } as InstallOutcome }
  window.clearTimeout(painting)
  if (!outcome.ok) { deps.say(null); return 'failed' }
  deps.say(`Opening ${name}…`)
  // The restart replays a frozen import map: cache the one this package makes.
  try { await deps.cacheImportMap?.() } catch { /* the boot re-derives it and reloads once */ }
  deps.restart()
  return 'entered'
}

/**
 * A press on the view switch's package word, on a host where nothing runs yet.
 * The page starts again at the host's bare address, where a package runs —
 * never on the console's own path, which would keep the console over it.
 */
export const enterByHand = (pkg: HostPackage, name: string, cacheImportMap?: () => Promise<void>): Promise<'entered' | 'failed'> =>
  enterPackage(pkg, name, {
    install: (asked, onHeld) => installPackage(asked, [], { onHeld }),
    say,
    ...(cacheImportMap ? { cacheImportMap } : {}),
    restart: () => location.assign('/'),
  }).catch(() => 'failed' as const)

/** What the bootstrap hands the entry: whether the root screen was asked for, read before it was shown. */
export const hostDefaultEntry = (rootAsked: boolean, cacheImportMap?: () => Promise<void>): Promise<DefaultEntryOutcome> =>
  enterDefault(liveDeps(rootAsked, cacheImportMap)).catch(() => 'failed' as const)
