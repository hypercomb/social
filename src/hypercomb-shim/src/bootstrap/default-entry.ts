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
// installed is ASKED which one to open (jwize, 2026-12-04: "Ask first"). The
// device only orders the question — on a phone `mobile` comes first, anywhere
// else `desktop` — and never picks on its own: NOTHING RUNS UNTIL A PICK. The
// card says how to come back to the choice later: the command line's `root`
// word, or `?root` on the address (jwize: "should be a command line option and
// url address option"), where the built-in entrances head the screen.
//
// THE HOST CHOOSES BY NAMING, AND ITS BUILT-IN ENTRANCE IS THE FLOOR. Which
// package each name means is first the owner's: the newest member of the
// domain's own `host:packages` pool wearing that name. A domain that offers
// none under the device's name falls back to the entrance the host carries in
// its own pinned bytes under that name (entrances.json, jwize 2026-12-04: "the
// first time you are guided to the need either mobile or desktop the
// signatures for these are embedded"). Only when neither names one does the
// front page stand as before. The newest under the name is preferred; the
// built-in signature is the floor, never an override of what the domain says.
//
// MOBILE IS THE HOST ITSELF (jwize, 2026-12-05: "We need the host mobile with
// the commmunity not some broken version" · "just the host and the commmunity
// plus the switch between the mobile and desktop views"). Picking `mobile`
// installs nothing: the choice is kept (host-view.ts) and the front page
// stands, with no package code on later boots either. Only `desktop` is a
// package. A browser that chose either is never asked again — the card used to
// come back on every refresh.
//
// IT IS A FIRST VISIT'S QUESTION AND NOTHING MORE.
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
//   • Not on a front page that is a staged presentation (jwize, 2026-12-23, of
//     the box over hypercomb.com's first page: "Remove and deploy"). A stranger
//     reads the presentation; nobody asked them to set up a host. `?root` still
//     opens the choice, and a host with no presentation still asks.
//   • Once per package per session: a pick that will not install leaves the
//     front page standing instead of trying again on every load.
//   • Declining (Escape) runs nothing; the front page stands.
//
// The other entrance is always one line away: the `root` word on the command
// line (`root mobile`, `root desktop`) or `?root=mobile` on the address.
//
// NO NEW DOOR. The package is this domain's own, served by this domain: the
// install is the same call the host console's Replicate makes, every file
// checked against its name, admitted by the gate's SELF door or not at all.

import { isSandboxDoor } from '@hypercomb/core'
import { offeredPackages } from '@hypercomb/runtime/host-packages'
import { onPhone } from './device'
import { hostZone } from './hosts'
import { writeHostView, type HostView } from './host-view'
import { manageRecord } from './manage-record'
import { readWelcome } from './welcome'
import { acquire, installPackage, installedPackageSig, type HostPackage, type InstallOutcome } from './replicate'
import { builtInEntrances } from './root-screen'
import { say as sayInLanguage, usableEntrances, waitForWords, type Entrance } from '@hypercomb/runtime/root-screen'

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

/** The host's own entrance under a name, when the domain offers none — pure. */
export const builtInAs = (entrances: readonly Entrance[], name: string): Entrance | null =>
  usableEntrances(entrances).find(entry => entry.name === name) ?? null

export type DefaultEntryOutcome = 'entered' | 'host' | 'no-default' | 'not-now' | 'declined' | 'failed'

/** The name of the host's own view: the front page and the community, no package (host-view.ts). */
export const HOST_VIEW_NAME = 'mobile'

/** The names a first visit is asked about, this device's own first — pure. */
export const choiceOrder = (phone: boolean): string[] =>
  phone ? [DEFAULT_ENTRY.phone, DEFAULT_ENTRY.desktop] : [DEFAULT_ENTRY.desktop, DEFAULT_ENTRY.phone]

/** What the entry reaches for, each handed in so the decision can be tested. */
export type DefaultEntryDeps = {
  readonly installed: () => string | null
  readonly phone: () => boolean
  readonly zone: () => string
  readonly offered: (zone: string) => Promise<readonly HostPackage[]>
  readonly install: (pkg: HostPackage, onHeld: (file: string) => void) => Promise<InstallOutcome>
  /** The entrances this host carries in its pinned bytes: the floor under each name. */
  readonly builtIn?: () => readonly Entrance[]
  /** Install a built-in entrance: its files from this domain first, then the hosts it names. */
  readonly installBuiltIn?: (entry: Entrance, onHeld: (file: string) => void) => Promise<InstallOutcome>
  /** ASK FIRST: offer these names (this device's first) and resolve with the one picked, or null when declined. */
  readonly choose: (names: readonly string[]) => Promise<string | null>
  /** Say what is happening, or nothing (null) when it is over. */
  readonly say: (text: string | null) => void
  readonly cacheImportMap?: () => Promise<void>
  readonly restart: () => void
  /** The root screen was asked for on this boot (read BEFORE the screen spends the question). */
  readonly rootAsked: boolean
  /** The view this browser chose before (host-view.ts), or null: a browser that chose is never asked again. */
  readonly chosen?: HostView | null
  /** Keep the view picked. */
  readonly keep?: (view: HostView) => Promise<boolean>
  /** The host's own view was picked: the front page stands, and the switch goes up. */
  readonly onHost?: () => void
  /** Is this front page a staged presentation (welcome.ts)? Then nothing is asked over it. */
  readonly presents?: () => Promise<boolean>
  /** Load the visitor's language before the question or the first line (main.ts's
   *  locales.ts): both stand before the runtime loads any catalog. */
  readonly words?: () => Promise<void>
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

const CHOICE = 'hc-default-entry-choice'

/** THE QUESTION: a small card over the front page, one button per name, this device's first. */
export const askFirst = (names: readonly string[]): Promise<string | null> => new Promise(resolve => {
  document.getElementById(CHOICE)?.remove()
  const card = document.createElement('div')
  card.id = CHOICE
  card.setAttribute('role', 'dialog')
  card.setAttribute('aria-modal', 'false')
  card.setAttribute('aria-labelledby', `${CHOICE}-title`)
  card.style.cssText = [
    'position:fixed', 'left:50%', 'top:50%', 'transform:translate(-50%,-50%)', 'z-index:2147483200',
    'width:min(22rem,calc(100vw - 2rem))', 'box-sizing:border-box', 'padding:1.1rem 1.2rem', 'border-radius:8px',
    'background:rgba(18,20,26,.96)', 'color:#e8e6e1', 'border:1px solid rgba(127,127,127,.35)',
    'font:15px/1.45 system-ui,sans-serif', 'display:flex', 'flex-direction:column', 'gap:.75rem',
  ].join(';')
  const title = document.createElement('p')
  title.id = `${CHOICE}-title`
  title.style.cssText = 'margin:0;font-weight:600'
  title.textContent = sayInLanguage('default-entry.open-as', 'Open this host as')
  const row = document.createElement('div')
  row.style.cssText = 'display:flex;gap:.6rem;flex-wrap:wrap'
  const done = (name: string | null): void => { card.remove(); document.removeEventListener('keydown', onKey, true); resolve(name) }
  names.forEach((name, at) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.dataset['name'] = name
    // The same words the switch at the foot uses; the choice is still the name.
    button.textContent = sayInLanguage(`default-entry.view.${name}`, name[0]!.toUpperCase() + name.slice(1))
    button.style.cssText = [
      'flex:1 1 7rem', 'padding:.6rem .9rem', 'font:inherit', 'cursor:pointer', 'border-radius:4px', 'background:rgba(127,127,127,.14)',
      at === 0 ? 'border:1px solid #d9a441;color:#d9a441;font-weight:600' : 'border:1px solid rgba(127,127,127,.4);color:inherit',
    ].join(';')
    button.addEventListener('click', () => done(name))
    row.append(button)
  })
  const back = document.createElement('p')
  back.style.cssText = 'margin:0;font-size:12.5px;color:#a8a59d'
  back.textContent = sayInLanguage('default-entry.switch-back', 'Switch any time with mobile · desktop at the foot of the page, or add ?root to the address.')
  const onKey = (event: KeyboardEvent): void => { if (event.key === 'Escape') done(null) }
  document.addEventListener('keydown', onKey, true)
  card.append(title, row, back)
  document.body.append(card)
  ;(row.firstElementChild as HTMLButtonElement | null)?.focus()
})

const liveDeps = (rootAsked: boolean, chosen: HostView | null, onHost?: () => void, cacheImportMap?: () => Promise<void>, words?: () => Promise<void>): DefaultEntryDeps => ({
  installed: installedPackageSig,
  phone: onPhone,
  zone: () => hostZone(location.host),
  offered: zone => offeredPackages(zone),
  install: (pkg, onHeld) => installPackage(pkg, [], { onHeld }),
  builtIn: builtInEntrances,
  // The pinned bytes named this root, the same vouch the root screen's built-in door takes.
  installBuiltIn: (entry, onHeld) => acquire(entry.sig, [...new Set([hostZone(location.host), ...entry.hosts.map(hostZone)].filter(Boolean))], { override: true, onHeld }),
  choose: askFirst,
  say,
  ...(cacheImportMap ? { cacheImportMap } : {}),
  restart: () => location.reload(),
  rootAsked,
  chosen,
  keep: writeHostView,
  presents: async () => !!(await readWelcome())?.presentation,
  ...(onHost ? { onHost } : {}),
  ...(words ? { words } : {}),
})

/** Which package a name means here: the domain's newest under it first, the host's own entrance under it the floor. */
type Resolved = { pkg: HostPackage | null; entrance: Entrance | null }

const resolver = async (deps: DefaultEntryDeps): Promise<(name: string) => Resolved | null> => {
  const zone = deps.zone()
  const offers = zone ? await deps.offered(zone).catch(() => [] as readonly HostPackage[]) : []
  const carried = (() => { try { return deps.builtIn?.() ?? [] } catch { return [] } })()
  return name => {
    const pkg = offeredAs(offers, name)
    if (pkg) return { pkg, entrance: null }
    const entrance = deps.installBuiltIn ? builtInAs(carried, name) : null
    return entrance ? { pkg: null, entrance } : null
  }
}

/** Install the package a name means and start the page again on it. Complete-or-absent. */
const open = async (deps: DefaultEntryDeps, name: string, { pkg, entrance }: Resolved): Promise<DefaultEntryOutcome> => {
  const sig = pkg ? pkg.packageSig : entrance!.sig
  // Once per package per session, noted BEFORE the first byte: a default that will not install must not loop.
  try {
    if (sessionStorage.getItem(DEFAULT_ENTRY_TRIED_KEY) === sig) return 'not-now'
    sessionStorage.setItem(DEFAULT_ENTRY_TRIED_KEY, sig)
  } catch { return 'not-now' }
  // The participant may have taken a package by hand while the offer was read.
  if (deps.installed()) return 'not-now'

  let held = 0
  let painting = 0
  const opening = (): string => sayInLanguage('default-entry.opening', 'Opening {name}…', { name })
  const line = (): string => held
    ? sayInLanguage('default-entry.opening-files', 'Opening {name}… {files} files', { name, files: String(held) })
    : opening()
  // The switch's desktop press reaches here with no question asked: its line is the first one drawn.
  if (deps.words) await waitForWords(deps.words)
  deps.say(line())
  const onHeld = (): void => {
    held += 1
    // Files arrive by the hundred: paint at most ten times a second. A timer, not a frame — a hidden tab never runs one.
    if (!painting) painting = window.setTimeout(() => { painting = 0; deps.say(line()) }, 100)
  }
  let outcome: InstallOutcome
  try { outcome = pkg ? await deps.install(pkg, onHeld) : await deps.installBuiltIn!(entrance!, onHeld) } catch { outcome = { ok: false } as InstallOutcome }
  window.clearTimeout(painting)
  if (!outcome.ok) { deps.say(null); return 'failed' }
  deps.say(opening())
  // The restart replays a frozen import map: cache the one this package makes.
  try { await deps.cacheImportMap?.() } catch { /* the boot re-derives it and reloads once */ }
  deps.restart()
  return 'entered'
}

/**
 * Ask a first visit which view to open, and open the one picked. Nothing is
 * installed and nothing runs before the pick. `mobile` is the host itself
 * (host-view.ts): picked, it is kept and the front page stands, with nothing
 * installed. `desktop` is kept and its package installed. A browser that chose
 * either before is never asked again, and a pick that would not install is not
 * asked again in this session (the card used to come back on every refresh).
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
  if (!may || deps.chosen) return 'not-now'
  try { if (sessionStorage.getItem(DEFAULT_ENTRY_TRIED_KEY)) return 'not-now' } catch { return 'not-now' }
  if (await deps.presents?.().catch(() => false)) return 'not-now'
  const resolve = await resolver(deps)
  // The host's own view needs no package; the package view needs one this host can open.
  const names = choiceOrder(deps.phone()).filter(name => name === HOST_VIEW_NAME || resolve(name) !== null)
  // A host with no package to open has only its own view: there is nothing to ask.
  if (names.length < 2) return 'no-default'
  // The participant may have taken a package by hand while the offer was read.
  if (deps.installed()) return 'not-now'

  // ASK FIRST: nothing below this line runs until the visitor picks — in the visitor's own language.
  if (deps.words) await waitForWords(deps.words)
  const name = await deps.choose(names)
  if (name === null || !names.includes(name)) return 'declined'
  if (name === HOST_VIEW_NAME) {
    await deps.keep?.('mobile')
    deps.onHost?.()
    return 'host'
  }
  await deps.keep?.('desktop')
  return open(deps, name, resolve(name)!)
}

/** THE SWITCH'S DESKTOP PRESS on a browser with nothing installed: open the desktop package, no question. */
export const enterDesktop = async (deps: DefaultEntryDeps): Promise<DefaultEntryOutcome> => {
  if (deps.installed()) { deps.restart(); return 'entered' }
  const found = (await resolver(deps))(DEFAULT_ENTRY.desktop)
  if (!found) return 'no-default'
  try { sessionStorage.removeItem(DEFAULT_ENTRY_TRIED_KEY) } catch { /* the guard below still holds */ }
  return open(deps, DEFAULT_ENTRY.desktop, found)
}

/** What the bootstrap hands the entry: whether the root screen was asked for, read before it was shown. */
export const hostDefaultEntry = (rootAsked: boolean, chosen: HostView | null, onHost?: () => void, cacheImportMap?: () => Promise<void>, words?: () => Promise<void>): Promise<DefaultEntryOutcome> =>
  enterDefault(liveDeps(rootAsked, chosen, onHost, cacheImportMap, words)).catch(() => 'failed' as const)

/** What the switch hands the entry for a desktop press. */
export const hostEnterDesktop = (cacheImportMap?: () => Promise<void>, words?: () => Promise<void>): Promise<DefaultEntryOutcome> =>
  enterDesktop(liveDeps(false, 'desktop', undefined, cacheImportMap, words)).catch(() => 'failed' as const)
