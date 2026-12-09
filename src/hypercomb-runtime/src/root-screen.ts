// hypercomb-runtime/src/root-screen.ts
//
// THE ROOT SCREEN: set the package root by its signature, before any package
// code loads.
//
// jwize, 2026-11-13: "we should have a place where we can do an override and
// set a new signature root so that we can host any os" · "before dynamic loads
// so that we have an injection point to save a corrupted or compromised build"
// · "Maybe something we type into the console but probably should show some
// interface and input values from there" · "and have the most recent as well.
// Maybe this file can only be created by a remote signer."
//
// And 2026-12-01, of what a desktop runs at a host's own address: "basically a
// signature install of your choice. Basically it's just another operating
// system that we manage from hosts … we have access to the hosts setup that we
// can set a new signature as the root" · "phase out any angular and add this to
// our minimal host setup". So the screen lives HERE, in the runtime every shell
// carries, and no longer in the Angular shell: the web shell and the minimal
// host draw the same one, each handing in the little that is its own
// (RootScreenShell).
//
// Everything else that changes what runs — the hosts desk, the update notice,
// the words — is drawn by the package. A package that is broken or hostile
// cannot be trusted to draw its own way out, so this one is the SHELL's:
// plain DOM, shown before a dependency or a bee is imported. On a page where
// it is up, no package code has run.
//
// HOW IT IS REACHED (root-ask.ts)
//
//   • the console: `hypercomb.root()` (or `hypercomb.root('<sig>')` to fill
//     the field). It only leaves a note for the next boot and reloads — the
//     screen then stands before dynamic loads.
//   • the address: `?root` opens the screen with an empty line. `?root=<sig>`
//     or `?root=<name>` TAKES that root at once, before anything else runs
//     (jwize, 2026-12-04: "You open by ?root and then nothing should load
//     accept the root you provide unless it is invalid. If invalid you should
//     go to the ?root screen next refresh."). The doors below still decide:
//     an address can only name a root, never vouch for one. Refused, the
//     screen stands with the reason, the page runs nothing, and the address
//     asks for the screen again, so a refresh lands back here — never on the
//     package that ran before.
//
// ITS FIELD IS A SMALL COMMAND LINE (rootForWord): the name of a package saved
// here, `previous` for the root that ran before this one, or a signature. So
// `hypercomb.root('dashboard')` or `?root=previous`, then Enter, switches the
// package before anything of the current one has loaded.
//
// WHAT MAY BE TAKEN — no unsigned door is opened (planOverride):
//
//   HELD     a root that ran here or was admitted here before (the shell's
//            signature store). It is composed from bytes already held; no host
//            is asked. This is the rollback that saves a bad build, and it is
//            how a package saved on the hosts desk is run again.
//   SIGNED   THE DEFAULT: the root the publisher the shell ships with names
//            in their SIGNED index — schnorr-checked by the shell itself, the
//            same read a first install makes, and read against the shell's OWN
//            publisher record, never the one in browser storage a compromised
//            build could have rewritten. When the participant follows a
//            publisher of their own, that one's signed root is offered beside
//            it, named by its key. Admitted through the gate's OVERRIDE door
//            (activation-authority.ts). A shell that ships no publisher (the
//            minimal host compiles in no domain) has no default: its roots
//            come from the domain it stands on, below.
//   BUILT IN the entrances the shell carries in its own verified bytes: on the
//            minimal host, `mobile` and `desktop` (jwize, 2026-12-04: "the
//            signatures for these are embedded and always options to go back
//            to from ?root even if you divide the packages into other named
//            items"). They head the list on every screen, never removable, and
//            the shell's own bytes are the vouch — the pin that verified them
//            is the trust the whole page already stands on. Offered, never run
//            on their own: one is taken only when it is chosen, or named.
//   ORIGIN   a root this very domain serves — its code already runs here (the
//            gate's SELF door decides, not this file). On a host's own address
//            this is the first thing the list shows: what the host offers.
//
// There is no signing step and no override record (jwize, 2026-11-13: "You only
// have to publish a package. The override is just so that if something gets
// compromised it should load the default or a set replacement" · "the
// replicator get the package they adopted so it would already have the
// signature"). A package adopted here is held here with its signature, so the
// replacement is already on the device: that is the HELD door.
//
// Anything else is refused, with the sentence saying why. The root runs ALONE:
// picks laid over the trunk are released (their bytes stay), because a pick may
// be exactly what a rescue is leaving behind. Paths turned off stay off — that
// only ever removes code. Nothing is deleted.
//
// It writes no record of its own: taking a root is the ordinary activation
// (the installed stamp and manifest acquire.ts writes), so there is no second
// truth to drift, and nothing here to forge.
//
// THE LIST IS THE PARTICIPANT'S (jwize, 2026-12-01: "remove installs from the
// install history as well"). A line this device itself keeps — a root that ran
// here before, a package saved in this hive — carries REMOVE (root-history.ts).
// It takes the line off the list and nothing else: the files stay held, and a
// saved package can be put back from the fold under the list. What a publisher
// signed, what this domain offers and what a host lists are not this device's
// to remove.

import { I18N_IOC_KEY, isSandboxDoor, registerPoolMeaning, type I18nProvider } from '@hypercomb/core'
import { acquire, applySelection, layersIoFor, previousRoots, rootHolder, trustedHere } from './acquire.js'
import { installedPackageSig } from './installed-package.js'
import { headPackage, offeredPackages, readInstallChannel, type ChannelRead, type InstallFollow, type VerifyIndexEvent } from './host-packages.js'
import { HOST_PACKAGES_MEANING, markerIndices, parseMember, poolEntryName } from './host-pool.js'
import { hostZone, listHostZones } from './host-zones.js'
import { askedInAddress, readRootRequest, rootScreenHref } from './root-ask.js'
import { putAwayRoots, putBackRoot, putBackTaken, removeFromHistory } from './root-history.js'

export { ROOT_ASK_KEY, ROOT_PARAM, askRootOverride, askedInAddress, rootScreenHref } from './root-ask.js'

const SIG_RE = /^[a-f0-9]{64}$/
/** How many saved packages and how many of a host's the screen lists. */
const RECENT = 5
/** How far back in the saved packages the screen reads to find them. */
const SAVED_READ = 60

// ── what the shell hands in ─────────────────────────────────────────────────

/** The little that is a shell's own. Everything else on the screen is the same
 *  in every shell. */
export type RootScreenShell = {
  /** THE DEFAULT: the publisher this shell ships with, whatever the
   *  participant's record says — never read from browser storage. Null where
   *  the shell ships none. */
  readonly defaultFollow: () => InstallFollow | null
  /** The participant's own follow record, offered beside the default only when
   *  it names somebody else. */
  readonly ownFollow: () => InstallFollow | null
  /** Schnorr check of one index event. Runtime carries none: the shell's. */
  readonly verify: VerifyIndexEvent
  /** Cache the import map the new root makes, so the restart replays it. A
   *  shell that leaves it out re-derives the map on the next boot. */
  readonly cacheImportMap?: () => Promise<void>
  /** THE BUILT-IN ENTRANCES: roots the shell carries in its own verified bytes,
   *  always offered as the way back. None where the shell carries none. */
  readonly entrances?: () => readonly Entrance[]
  /** THE SHELL'S OWN VIEWS: ways in that are no package at all (the minimal host's
   *  `mobile`, the host and its community). Listed with the entrances; the name
   *  typed on the line opens it instead of taking a root. None where there are none. */
  readonly views?: () => readonly ShellView[]
  /** THE VIEW IN EFFECT: the name of one of `views` when that view, not the installed
   *  package, is what this page runs (the minimal host's `mobile`, host-view.ts). The
   *  screen then names the view as running, and the package is only held here. Null,
   *  or absent, when the installed package is what runs. */
  readonly viewInEffect?: () => Promise<string | null>
  /** A root was chosen here (taken, or named on the address while it already
   *  runs): the shell notes it before the page goes on (the minimal host keeps
   *  the `desktop` view, host-view.ts). */
  readonly chose?: () => Promise<void>
  /** THE VISITOR'S LANGUAGE, loaded before the screen is drawn. The screen can
   *  stand before the runtime has loaded any catalog (the minimal host draws it
   *  ahead of every dependency), so without this it speaks only English. Waited
   *  for at most WORDS_WAIT_MS: a slow link gets the English, never no screen. */
  readonly words?: () => Promise<void>
}

/** The longest a screen drawn before the runtime waits for the visitor's language. */
export const WORDS_WAIT_MS = 1500

/** Wait for the visitor's language, but never longer than `ms`, and never fail. */
export const waitForWords = async (words?: () => Promise<void>, ms = WORDS_WAIT_MS): Promise<void> => {
  if (!words) return
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      Promise.resolve().then(words).catch(() => { /* no catalog: the English stands */ }),
      new Promise<void>(resolve => { timer = setTimeout(resolve, ms) }),
    ])
  } finally { clearTimeout(timer) }
}

/** A view a shell opens by itself, with no root to take. */
export type ShellView = { readonly name: string; readonly open: () => void }

/** A root the shell carries by name, and the hosts that serve its files. */
export type Entrance = { readonly name: string; readonly sig: string; readonly hosts: readonly string[] }

/** The entrances that can be offered: a name, a signature, and no name twice — pure.
 *  Two names may carry the same root (one build published as desktop and
 *  mobile): each name stays offered. */
export const usableEntrances = (entrances: readonly Entrance[] | null | undefined): Entrance[] => {
  const seen = new Set<string>()
  return (entrances ?? []).flatMap(entry => {
    const name = String(entry?.name ?? '').trim().toLowerCase()
    const sig = String(entry?.sig ?? '').trim().toLowerCase()
    if (!name || !SIG_RE.test(sig) || seen.has(name)) return []
    seen.add(name)
    return [{ name, sig, hosts: Array.isArray(entry.hosts) ? entry.hosts.map(String) : [] }]
  })
}

// ── the plan: pure ──────────────────────────────────────────────────────────

export type OverridePlan =
  | { take: true; by: 'held' | 'built-in' | 'signed' | 'origin' }
  | { take: false; why: 'not-a-signature' | 'running' | 'forged' | 'unvouched' }

/** May this root be taken, and by which door? Pure. */
export const planOverride = (q: {
  asked: string
  /** What runs here now. */
  running: string | null
  /** It ran here or was admitted here, and reads as a package root. */
  held: boolean
  /** The shell carries it as one of its entrances. */
  builtIn?: boolean
  /** The root the followed publisher's verified signed index names; null when
   *  none could be read. */
  signed: string | null
  /** A door served an index that is not the followed publisher's. */
  forged: boolean
  /** This domain itself serves the root's file. */
  origin: boolean
}): OverridePlan => {
  const asked = String(q.asked ?? '').trim().toLowerCase()
  if (!SIG_RE.test(asked)) return { take: false, why: 'not-a-signature' }
  if (asked === q.running) return { take: false, why: 'running' }
  if (q.held) return { take: true, by: 'held' }
  // The shell's own verified bytes name it: no index, substituted or not, speaks over that.
  if (q.builtIn) return { take: true, by: 'built-in' }
  // A substituted index is the loudest condition there is: nothing is taken on its word.
  if (q.forged) return { take: false, why: 'forged' }
  if (q.signed === asked) return { take: true, by: 'signed' }
  if (q.origin) return { take: true, by: 'origin' }
  return { take: false, why: 'unvouched' }
}

/** Does a layer record read as a PACKAGE root — not a branch of one, and not a
 *  draft's record? The store trusts every signature it admitted, layers and
 *  draft records among them; a branch taken as the root would boot a hive with
 *  one package of fifty. */
export const readsAsPackageRoot = (record: unknown): boolean => {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return false
  const fields = record as Record<string, unknown>
  if ('draft' in fields) return false
  const filled = (value: unknown): boolean => Array.isArray(value) && value.length > 0
  return filled(fields['cells']) && filled(fields['dependencies'])
}

// ── the command line: pure ──────────────────────────────────────────────────

/** A package's name, as the hosts desk saves one. */
const NAME_RE = /^[a-z][a-z0-9-]{0,39}$/
/** The words that go back to the root that ran here before this one. */
const BACK_WORDS: ReadonlySet<string> = new Set(['previous', 'back'])

export type WordOutcome = { sig: string } | { why: 'not-a-signature' | 'no-previous' | 'no-such-name'; name?: string }

/**
 * WHAT A WORD ON THE SCREEN'S LINE MEANS (jwize, 2026-12-02: "create a named
 * Package and that package can be switched between from other packages like the
 * current package which is the dashboard" · "some sort of command line into
 * short circuit the initial load just in case malicious code gets into the mix
 * … we just go back to a previous package or go to a new"). Pure.
 *
 *   a signature     that root
 *   previous, back  the root that ran here before this one
 *   a name          the package known here under that name: saved in this hive
 *                   first, then what this domain offers, then a carried host
 *
 * It only NAMES a root. Whether that root may be taken, and by which door, is
 * still planOverride's: a name is a convenience over the list the screen
 * already shows and vouches for nothing. A package saved as `previous` or
 * `back` is reached by its signature.
 */
export const rootForWord = (typed: string, known: { before: readonly string[]; named: ReadonlyMap<string, string> }): WordOutcome => {
  const word = String(typed ?? '').trim().toLowerCase()
  if (SIG_RE.test(word)) return { sig: word }
  if (BACK_WORDS.has(word)) return known.before[0] ? { sig: known.before[0] } : { why: 'no-previous' }
  if (!NAME_RE.test(word)) return { why: 'not-a-signature' }
  const sig = known.named.get(word)
  return sig ? { sig } : { why: 'no-such-name', name: word }
}

// ── what is known here ──────────────────────────────────────────────────────

type Recent = { sig: string; from: 'built-in' | 'before' | 'default' | 'signed' | 'saved' | 'here' | 'host'; label: string; where: string; at: string }

/** One publisher's signed word, as the shell read and verified it: the default
 *  this shell ships with, or the publisher the participant follows. */
export type Vouch = { kind: 'default' | 'followed'; read: ChannelRead; hosts: readonly string[]; pubkey: string }

/** Read what each publisher signed: the shell's default always, and the
 *  participant's own follow when it names somebody else. Never throws. */
const readVouches = async (shell: RootScreenShell): Promise<Vouch[]> => {
  const unreachable: ChannelRead = { state: 'unreachable' }
  const ask = async (kind: Vouch['kind'], follow: InstallFollow | null): Promise<Vouch | null> => follow
    ? { kind, read: await readInstallChannel(follow, shell.verify).catch(() => unreachable), hosts: follow.hosts, pubkey: follow.pubkey }
    : null
  const standard = shell.defaultFollow()
  const own = shell.ownFollow()
  const another = !!own && !(standard && own.pubkey === standard.pubkey && own.channel === standard.channel)
  const read = await Promise.all([ask('default', standard), another ? ask('followed', own) : Promise.resolve(null)])
  return read.filter((vouch): vouch is Vouch => !!vouch)
}

/** Where an activation leaves its module sets (acquire.ts). */
const INSTALL_MANIFEST_KEY = 'core-adapter.installed-manifest'

/** The roots that ran here before this one, newest first — what a rescue
 *  reaches for first. Read from the activation record; a hint for the list. */
const ranBefore = (): Recent[] => {
  try {
    return previousRoots(JSON.parse(localStorage.getItem(INSTALL_MANIFEST_KEY) ?? 'null'))
      .map(sig => ({ sig, from: 'before' as const, label: '', where: '', at: '' }))
  } catch { return [] }
}

/** The packages saved in this hive's own `host:packages` pool, newest first:
 *  the ones the list shows, and the ones put away from it (root-history.ts).
 *  A package saved twice is one line, its newest. Read without minting the pool. */
const savedHere = async (putAway: ReadonlySet<string>): Promise<{ shown: Recent[]; away: Recent[]; named: Map<string, string> }> => {
  const shown: Recent[] = []
  const away: Recent[] = []
  /** Each name's newest root, for the screen's line (rootForWord). */
  const named = new Map<string, string>()
  try {
    const store = (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.('@hypercomb.social/Store') as
      { initialize?: () => Promise<void>; hypercombRoot?: FileSystemDirectoryHandle } | undefined
    await store?.initialize?.()
    const root = store?.hypercombRoot
    if (!root) return { shown, away, named }
    const dir = await root.getDirectoryHandle(await registerPoolMeaning(HOST_PACKAGES_MEANING), { create: false })
    const names: string[] = []
    for await (const name of (dir as unknown as { keys(): AsyncIterable<string> }).keys()) names.push(name)
    const seen = new Set<string>()
    for (const index of markerIndices(names).reverse().slice(0, SAVED_READ)) {
      try {
        const file = await (await dir.getFileHandle(poolEntryName(index), { create: false })).getFile()
        const member = parseMember(await file.text())
        if (member && member.label && !named.has(member.label.toLowerCase())) named.set(member.label.toLowerCase(), member.packageSig)
        if (!member || seen.has(member.packageSig)) continue
        seen.add(member.packageSig)
        const entry: Recent = { sig: member.packageSig, from: 'saved', label: member.label, where: '', at: file.lastModified ? new Date(file.lastModified).toISOString() : '' }
        if (putAway.has(entry.sig)) away.push(entry)
        else if (shown.length < RECENT) shown.push(entry)
      } catch { /* an entry that cannot be read is not listed */ }
    }
  } catch { /* no pool here: nothing was saved */ }
  return { shown, away, named }
}

/** Is the root held here as a package root that this shell already trusted? */
const heldAsRoot = async (sig: string): Promise<boolean> => {
  if (!trustedHere(sig)) return false
  try {
    const io = await layersIoFor([])
    const bytes = await io?.read(sig)
    return !!bytes && readsAsPackageRoot(JSON.parse(new TextDecoder().decode(bytes)))
  } catch { return false }
}

// ── the take ────────────────────────────────────────────────────────────────

export type TakeOutcome = { ok: true; by: 'held' | 'built-in' | 'signed' | 'origin' } | { ok: false; why: string; detail?: string }

/** Take one root, by the door the plan names. Complete-or-absent: a refusal or
 *  a failure leaves what runs here exactly as it was. */
export const takeRoot = async (asked: string, vouches: readonly Vouch[], entrances: readonly Entrance[] = []): Promise<TakeOutcome> => {
  const sig = String(asked ?? '').trim().toLowerCase()
  // The publisher whose verified signed index names exactly this root — the default first.
  const voucher = vouches.find(vouch => vouch.read.state === 'named' && vouch.read.packageSig === sig) ?? null
  const signed = voucher ? sig : null
  // A substituted index speaks for nothing; it only stops what nobody else vouched for.
  const forged = !voucher && vouches.some(vouch => vouch.read.state === 'forged')
  const held = SIG_RE.test(sig) ? await heldAsRoot(sig) : false
  const entrance = usableEntrances(entrances).find(entry => entry.sig === sig) ?? null
  // The origin is asked only when nothing else vouches: one request, and none on a rollback.
  const needOrigin = SIG_RE.test(sig) && !held && !entrance && !voucher && !forged
  const origin = needOrigin ? !!(await rootHolder(hostZone(location.host), sig).catch(() => null)) : false
  const plan = planOverride({ asked: sig, running: installedPackageSig(), held, builtIn: !!entrance, signed, forged, origin })
  if (!plan.take) return { ok: false, why: plan.why }

  if (plan.by === 'held') {
    // From what is held: the root alone, no pick laid over it, no host asked.
    const outcome = await applySelection(sig, [], {})
    return outcome.ok ? { ok: true, by: 'held' } : { ok: false, why: 'failed', detail: outcome.error }
  }
  const carried = await listHostZones().catch(() => [] as string[])
  const zones = plan.by === 'signed' && voucher
    ? [...new Set([voucher.read.state === 'named' ? voucher.read.zone : '', ...voucher.hosts, ...carried].map(hostZone).filter(Boolean))]
    : plan.by === 'built-in' && entrance
      // This domain first (its SELF door), then the hosts the entrance names.
      ? [...new Set([location.host, ...entrance.hosts].map(hostZone).filter(Boolean))]
      : [hostZone(location.host)]
  // The shell checked these bytes itself — a publisher's signed index, or its own pinned entrances — before any package code ran.
  const override = plan.by === 'signed' || plan.by === 'built-in'
  const outcome = await acquire(sig, zones, { alone: true, ...(override ? { override: true } : {}) })
  return outcome.ok
    ? { ok: true, by: plan.by }
    : { ok: false, why: 'failed', detail: outcome.error ?? `${outcome.holes.length} file(s) could not be had` }
}

// ── the screen ──────────────────────────────────────────────────────────────

const STYLE = `
.hc-root-screen{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:6vh 16px;box-sizing:border-box;background:rgb(var(--hc-panel-pane,18 20 26));color:var(--hc-window-ink-plain,#e8e6e1);font:15px/1.5 var(--hc-font-ui,system-ui,sans-serif);}
.hc-root-card{width:min(44rem,100%);display:flex;flex-direction:column;gap:.9rem;}
.hc-root-card h1{margin:0;font-size:1.35rem;font-weight:600;}
.hc-root-card p{margin:0;}
.hc-root-quiet{color:var(--hc-window-ink-quiet,#a8a59d);font-size:.86rem;}
.hc-root-name:not(:empty){margin-right:.5rem;color:var(--hc-window-ink-plain,#e8e6e1);}
.hc-root-sig{font-family:var(--hc-font-mono,ui-monospace,Consolas,monospace);font-size:.82rem;overflow-wrap:anywhere;user-select:all;}
.hc-root-form{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;}
.hc-root-form input{flex:1 1 22rem;min-width:0;padding:.55rem .65rem;font:inherit;font-family:var(--hc-font-mono,ui-monospace,Consolas,monospace);font-size:.82rem;color:inherit;background:rgba(127,127,127,.12);border:1px solid var(--hc-window-line,rgba(127,127,127,.4));border-radius:var(--hc-radius-card,3px);}
.hc-root-form input[aria-invalid="true"]{border-color:var(--hc-status-alert,#e0655c);}
.hc-root-screen button{padding:.5rem .9rem;font:inherit;color:inherit;background:rgba(127,127,127,.14);border:1px solid var(--hc-window-line,rgba(127,127,127,.4));border-radius:var(--hc-radius-card,3px);cursor:pointer;}
.hc-root-screen button.primary{border-color:var(--hc-window-accent,#d9a441);color:var(--hc-window-accent,#d9a441);font-weight:600;}
.hc-root-screen button:disabled{opacity:.5;cursor:default;}
.hc-root-screen :focus-visible{outline:2px solid var(--hc-window-accent,#d9a441);outline-offset:2px;}
.hc-root-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:.35rem;}
.hc-root-list li{display:flex;flex-wrap:wrap;align-items:center;gap:.6rem;padding:.45rem .6rem;border:1px solid var(--hc-window-line,rgba(127,127,127,.3));border-radius:var(--hc-radius-card,3px);}
.hc-root-list .what{flex:1 1 14rem;min-width:0;}
.hc-root-list .mark{font-size:.74rem;padding:.05rem .4rem;border:1px solid currentColor;border-radius:99px;opacity:.8;}
.hc-root-screen button.word{padding:.2rem .15rem;border:0;background:transparent;color:var(--hc-window-ink-quiet,#a8a59d);font-size:.86rem;}
.hc-root-screen button.word:hover{color:inherit;text-decoration:underline;}
.hc-root-away > summary{cursor:pointer;color:var(--hc-window-ink-quiet,#a8a59d);font-size:.86rem;}
.hc-root-away .hc-root-list{margin-top:.5rem;}
.hc-root-status[data-bad="true"]{color:var(--hc-status-alert,#e0655c);}
.hc-root-acts{display:flex;flex-wrap:wrap;gap:.6rem;}
`

/** A line in the visitor's language, or its English when no catalog has it yet. */
export const say = (key: string, fallback: string, params: Record<string, string> = {}): string => {
  const fill = (text: string): string => text.replace(/\{(\w+)\}/g, (_, name: string) => params[name] ?? '')
  try {
    const i18n = (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.(I18N_IOC_KEY) as I18nProvider | undefined
    const value = i18n?.t?.(key, params)
    return value && value !== key ? value : fill(fallback)
  } catch { return fill(fallback) }
}

const WHY: Record<string, [string, string]> = {
  'not-a-signature': ['root.why.not-a-signature', 'Type the name of a package saved here, previous, or a root signature: 64 characters, 0 to 9 and a to f.'],
  'no-previous': ['root.why.no-previous', 'No root ran here before this one.'],
  'no-such-name': ['root.why.no-such-name', 'No package named {detail} is saved in this hive or offered by this domain. Its signature can still be entered.'],
  running: ['root.why.running', 'That root is what runs here now.'],
  forged: ['root.why.forged', 'A host served an index that is not the one your publisher signed, so nothing is taken on its word. A root that already ran here can still be taken.'],
  unvouched: ['root.why.unvouched', 'Not taken: that root was never adopted here, it is not the default, and this domain does not serve it.'],
  failed: ['root.why.failed', 'Not taken, and nothing changed: {detail}'],
}

const node = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const made = document.createElement(tag)
  if (className) made.className = className
  if (text) made.textContent = text
  return made
}

/** The order the list is drawn in — pure. THE DEFAULT FIRST, then WHAT THIS
 *  DOMAIN OFFERS (on a host's own address that is the primary item: the host
 *  is where its roots are managed), then what ran here before — the things a
 *  rescue and a first install reach for. A root that ran before says what else
 *  it is: a package saved under a name (its newest), or one a publisher
 *  signed. One line per root: the first place it was found says where it is
 *  from. */
export const recentOrder = <T extends { sig: string; from: Recent['from'] }>(found: {
  /** The shell's own entrances: always first, the way back whatever else is listed. */
  builtIn?: readonly T[]
  signed: readonly T[]
  here: readonly T[]
  before: readonly T[]
  saved: readonly T[]
  hosts: readonly T[]
}): T[] => {
  const known = new Map([...[...found.saved].reverse(), ...found.signed].map(entry => [entry.sig, entry] as const))
  const entries = [
    ...(found.builtIn ?? []),
    ...found.signed.filter(entry => entry.from === 'default'),
    ...found.here,
    ...found.before.map(entry => known.get(entry.sig) ?? entry),
    ...found.signed.filter(entry => entry.from !== 'default'),
    ...found.saved,
    ...found.hosts,
  ]
  const seen = new Set<string>()
  return entries.filter(entry => !seen.has(entry.sig) && !!seen.add(entry.sig))
}

/** Draw the screen and wait: resolves when the participant goes on without a
 *  change. A take restarts the page instead, and never resolves.
 *
 *  `atOnce`: the address named the root, so it is taken now, with no press —
 *  and the root that ran before never gets to start on this page. */
const showRootScreen = (fill: string, shell: RootScreenShell, atOnce = false): Promise<void> => new Promise<void>(resolve => {
  const style = node('style')
  style.textContent = STYLE
  const screen = node('div', 'hc-root-screen')
  screen.setAttribute('role', 'dialog')
  screen.setAttribute('aria-modal', 'true')
  screen.setAttribute('data-hc-root-screen', '')
  const card = node('div', 'hc-root-card')
  const title = node('h1', '', say('root.title', 'Package root'))
  title.id = 'hc-root-title'
  screen.setAttribute('aria-labelledby', title.id)
  const running = installedPackageSig()
  const now = node('p', 'hc-root-quiet', running ? say('root.running', 'Running here now:') : say('root.nothing', 'No package is installed here yet.'))
  // The running package says its name once the list is read (paint): a package is switched by its name.
  const nowName = node('strong', 'hc-root-name')
  if (running) now.append(' ', nowName, node('span', 'hc-root-sig', running))
  // A view of the shell's own may be what runs instead (below): the line waits for the shell's answer
  // rather than naming the installed package first.
  if (shell.viewInEffect) now.hidden = true

  const form = node('form', 'hc-root-form')
  const field = node('input')
  field.type = 'text'
  field.autocomplete = 'off'
  field.spellcheck = false
  field.maxLength = 64
  field.value = fill
  field.placeholder = say('root.placeholder', 'a package name, previous, or a root signature')
  field.setAttribute('aria-label', say('root.field', 'Package name or root signature'))
  const take = node('button', 'primary', say('root.take', 'Take this root'))
  take.type = 'submit'
  form.append(field, take)

  const status = node('p', 'hc-root-status')
  status.setAttribute('role', 'status')
  const tell = (text: string, bad = false): void => { status.textContent = text; status.dataset['bad'] = String(bad) }

  // THE WAY BACK (jwize, 2026-12-04: "also make sure the way back is clear" · "should be a command line option
  // and url address option"): the shell's own entrances under their own heading, and one line saying how to return.
  const backHead = node('p', 'hc-root-quiet', say('root.back', 'The way back, built into this host'))
  const backList = node('ul', 'hc-root-list hc-root-back')
  backHead.hidden = backList.hidden = true
  const howBack = node('p', 'hc-root-quiet hc-root-how-back', say('root.how-back', 'Come back here any time: type root on the command line, or add ?root to the address.'))
  const recentHead = node('p', 'hc-root-quiet', say('root.recent', 'Most recent'))
  const list = node('ul', 'hc-root-list')
  const reading = node('li', 'hc-root-quiet', say('root.reading', 'Reading the default and what this hive holds…'))
  list.append(reading)

  // WHAT WAS PUT AWAY: the saved packages removed from the list, each with the way back.
  const awayFold = node('details', 'hc-root-away')
  awayFold.hidden = true
  const awayHead = node('summary')
  const awayList = node('ul', 'hc-root-list')
  awayFold.append(awayHead, awayList)

  const goOn = node('button', '', say('root.continue', 'Continue without changing'))
  goOn.type = 'button'
  const acts = node('div', 'hc-root-acts')
  acts.append(goOn)
  const note = node('p', 'hc-root-quiet', say('root.note', 'No package code has loaded on this page. A root is taken only if it was adopted here before, it is the default, or this domain itself serves it. It runs alone: picks laid over the package are released. Nothing is deleted.'))

  card.append(title, howBack, now, form, status, backHead, backList, recentHead, list, awayFold, acts, note)
  screen.append(card)
  document.head.append(style)
  document.body.append(screen)
  field.focus()

  // What each publisher signed is read once and reused by the take.
  const vouches: Promise<Vouch[]> = readVouches(shell).catch(() => [])
  // What the shell carries in its own bytes: read once, never asked of a host.
  const entrances = (() => { try { return usableEntrances(shell.entrances?.()) } catch { return [] } })()
  // One row per root: names that share a root read together ("desktop, mobile").
  const builtIn: Recent[] = [...new Set(entrances.map(entry => entry.sig))].map(sig => ({
    sig, from: 'built-in' as const, where: '', at: '',
    label: entrances.filter(entry => entry.sig === sig).map(entry => entry.name).join(', '),
  }))

  // The shell's own views: a name, and what opens it (no root, so nothing to check).
  const views = (() => { try { return (shell.views?.() ?? []).filter(view => NAME_RE.test(view.name)) } catch { return [] } })()

  // WHAT RUNS may be one of those views, not the installed package (jwize, 2026-12-08: "fix the root screen
  // naming desktop while on mobile"). The minimal host's `mobile` runs no package code, so the package it
  // holds is not running: the view is named as running, and choosing the package goes on into it.
  const inView: Promise<string | null> = (async () => {
    try {
      const name = (await shell.viewInEffect?.())?.trim().toLowerCase() ?? ''
      return views.some(view => view.name === name) ? name : null
    } catch { return null }
  })()
  let viewRuns: string | null = null
  void inView.then(name => {
    viewRuns = name
    if (name) {
      nowName.textContent = name
      now.replaceChildren(say('root.running', 'Running here now:'), ' ', nowName)
    }
    now.hidden = false
  })

  const viewRow = (view: ShellView): HTMLLIElement => {
    const li = node('li')
    const what = node('span', 'what')
    what.append(node('span', '', say('root.from.built-in', 'Built into this host: {name}', { name: view.name })))
    li.append(what)
    if (view.name === viewRuns) li.append(node('span', 'mark', say('root.mark.running', 'running')))
    const use = node('button', '', say('root.use', 'Use'))
    use.type = 'button'
    use.addEventListener('click', () => { field.value = view.name; field.removeAttribute('aria-invalid'); field.focus() })
    li.append(use)
    return li
  }

  const row = (entry: Recent): HTMLLIElement => {
    const li = node('li')
    const what = node('span', 'what')
    const label = entry.from === 'built-in'
      ? say('root.from.built-in', 'Built into this host: {name}', { name: entry.label })
      : entry.from === 'before'
      ? say('root.from.before', 'Ran here before')
      : entry.from === 'default'
      ? say('root.from.default', 'The default: signed by the publisher this shell ships with, on {host}', { host: entry.where })
      : entry.from === 'signed'
      ? say('root.from.signed', 'Signed by the publisher you follow ({key}), on {host}', { key: entry.label, host: entry.where })
      : entry.from === 'saved'
        ? say('root.from.saved', 'Saved in this hive: {name}', { name: entry.label })
        : entry.from === 'here'
          ? say('root.from.here', 'This domain offers: {name}', { host: entry.where, name: entry.label })
          : say('root.from.host', '{host} lists: {name}', { host: entry.where, name: entry.label })
    what.append(node('span', '', label), node('br'), node('span', 'hc-root-sig', entry.sig))
    if (entry.at) what.append(' ', node('span', 'hc-root-quiet', entry.at.slice(0, 10)))
    li.append(what)
    if (entry.sig === running && !viewRuns) li.append(node('span', 'mark', say('root.mark.running', 'running')))
    const use = node('button', '', say('root.use', 'Use'))
    use.type = 'button'
    use.setAttribute('aria-label', say('root.use-label', 'Put {sig} in the field', { sig: entry.sig.slice(0, 12) }))
    use.addEventListener('click', () => { field.value = entry.sig; field.removeAttribute('aria-invalid'); field.focus() })
    li.append(use)
    // REMOVE: only a line this device itself keeps, and never the root that runs.
    if ((entry.from === 'before' || entry.from === 'saved') && entry.sig !== running) {
      const remove = node('button', 'word', say('root.remove', 'Remove'))
      remove.type = 'button'
      remove.setAttribute('aria-label', say('root.remove-label', 'Remove {sig} from this list', { sig: entry.sig.slice(0, 12) }))
      remove.addEventListener('click', () => {
        void (async () => {
          await removeFromHistory(entry.sig, entry.from === 'saved')
          tell(say('root.removed', 'Removed from this list. Its files stay held here, so its signature can still be entered above.'))
          await paint()
          field.focus()
        })()
      })
      li.append(remove)
    }
    return li
  }

  const awayRow = (entry: Recent): HTMLLIElement => {
    const li = node('li')
    const what = node('span', 'what')
    what.append(node('span', '', say('root.from.saved', 'Saved in this hive: {name}', { name: entry.label })), node('br'), node('span', 'hc-root-sig', entry.sig))
    const back = node('button', '', say('root.put-back', 'Put back'))
    back.type = 'button'
    back.setAttribute('aria-label', say('root.put-back-label', 'Put {sig} back in the list', { sig: entry.sig.slice(0, 12) }))
    back.addEventListener('click', () => {
      void (async () => {
        await putBackRoot(entry.sig)
        tell(say('root.put-back-done', 'Back in the list.'))
        await paint()
      })()
    })
    li.append(what, back)
    return li
  }

  // What others say is asked ONCE; what this device keeps is read again on every
  // paint, so a line removed or put back shows at once and no host is asked twice.
  const others = (async (): Promise<{ signed: Recent[]; here: Recent[]; hosts: Recent[]; offered: [string, string][]; forged: boolean }> => {
    const self = hostZone(location.host)
    const [read, carried, own, named] = await Promise.all([
      vouches, listHostZones().catch(() => [] as string[]),
      // What this domain itself offers: the origin door takes it (the gate's SELF door decides).
      headPackage(self).catch(() => null),
      // Every NAMED package it offers, not only its newest: a host that sets `desktop` and `mobile`
      // offers both here, and either is entered by its name.
      offeredPackages(self).catch(() => []),
    ])
    const signed: Recent[] = read.flatMap(vouch => vouch.read.state === 'named'
      ? [{ sig: vouch.read.packageSig, from: vouch.kind === 'default' ? 'default' as const : 'signed' as const, label: `${vouch.pubkey.slice(0, 12)}…`, where: vouch.read.zone, at: vouch.read.createdAt ? new Date(vouch.read.createdAt * 1000).toISOString() : '' }]
      : [])
    // One root may be offered under two names: it is one line, and both names enter it.
    const offered = [...(own ? [own] : []), ...named].map(offer => [offer.label.trim().toLowerCase(), offer.packageSig] as [string, string])
    const offers = [...(own ? [own] : []), ...named].filter((offer, at, all) => all.findIndex(other => other.packageSig === offer.packageSig) === at)
    const here: Recent[] = offers.slice(0, RECENT).map(offer => ({ sig: offer.packageSig, from: 'here' as const, label: offer.label, where: offer.zone, at: offer.at }))
    const zones = carried.filter(zone => zone !== self).slice(0, RECENT)
    const heads = await Promise.all(zones.map(zone => headPackage(zone).catch(() => null)))
    const hosts: Recent[] = heads.flatMap(head => head ? [{ sig: head.packageSig, from: 'host' as const, label: head.label, where: head.zone, at: head.at }] : [])
    return { signed, here, hosts, offered, forged: read.some(vouch => vouch.read.state === 'forged') }
  })()

  // What the line can name, kept by each paint: the roots that ran before, and every name read.
  let known: { before: string[]; named: Map<string, string> } = { before: [], named: new Map() }

  async function paint(): Promise<void> {
    const { signed, here, hosts, offered } = await others
    viewRuns = await inView
    const before = ranBefore()
    // A put-away root that was taken again is back in the list (root-history.ts).
    await putBackTaken([running, ...before.map(entry => entry.sig)])
    const saved = await savedHere(new Set(await putAwayRoots()))
    const rows = recentOrder({ builtIn, signed, here, before, saved: saved.shown, hosts })
    // A name is this hive's own first, then what this domain offers, then a carried host's.
    const named = new Map(saved.named)
    // The shell's own entrances come last: a name another source moved on stays theirs, and the row stays the way back.
    for (const [name, sig] of [...offered, ...hosts.map(entry => [entry.label.trim().toLowerCase(), entry.sig] as [string, string]), ...entrances.map(entry => [entry.name, entry.sig] as [string, string])]) {
      if (NAME_RE.test(name) && !named.has(name)) named.set(name, sig)
    }
    known = { before: before.map(entry => entry.sig), named }
    nowName.textContent = viewRuns ?? (running ? ([...named].find(([, sig]) => sig === running)?.[0] ?? '') : '')
    const back = rows.filter(entry => entry.from === 'built-in')
    const recent = rows.filter(entry => entry.from !== 'built-in')
    backList.replaceChildren(...back.map(row), ...views.map(viewRow))
    backHead.hidden = backList.hidden = back.length + views.length === 0
    list.replaceChildren(...(recent.length ? recent.map(row) : [node('li', 'hc-root-quiet', say('root.none', 'Nothing recent could be read. A signature you already have can still be entered above.'))]))
    awayFold.hidden = saved.away.length === 0
    awayHead.textContent = say('root.away', 'Removed from this list ({count})', { count: String(saved.away.length) })
    awayList.replaceChildren(...saved.away.map(awayRow))
  }

  const ready = paint().catch(() => { /* the line still takes a signature */ })
  void ready.then(async () => {
    if ((await others).forged) tell(say(WHY['forged']![0], WHY['forged']![1]), true)
  })

  const close = (): void => { screen.remove(); style.remove(); resolve() }
  goOn.addEventListener('click', close)
  screen.addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); close() } })

  // The take: a press on the form, or the address that named the root.
  const attempt = (): void => {
    const typed = field.value.trim().toLowerCase()
    field.removeAttribute('aria-invalid')
    // A view of the shell's own is opened by the shell: there is no root to check or take. The screen
    // stays up while the shell restarts into it, so no package code starts in between.
    const view = views.find(entry => entry.name === typed)
    if (view) { take.disabled = goOn.disabled = true; view.open(); return }
    take.disabled = true
    goOn.disabled = true
    tell(say('root.taking', 'Checking that root, then taking it…'))
    void (async () => {
      // A name or `previous` is read against the list, so the list is read first.
      await ready
      const word = rootForWord(typed, known)
      let outcome: TakeOutcome
      if ('why' in word) outcome = { ok: false, why: word.why, ...(word.name ? { detail: word.name } : {}) }
      else {
        try { outcome = await takeRoot(word.sig, await vouches, entrances) } catch (error) {
          outcome = { ok: false, why: 'failed', detail: error instanceof Error ? error.message : String(error) }
        }
      }
      // The address named exactly what runs here: that IS the root asked for, so it goes on. So does the
      // package a view of the shell's was standing in front of: choosing it is going on into it.
      if ((atOnce || viewRuns) && !outcome.ok && outcome.why === 'running') {
        try { await shell.chose?.() } catch { /* the page goes on as it was */ }
        close()
        return
      }
      if (!outcome.ok) {
        // A refused address asks again: a refresh comes back to this screen, never to what ran before.
        if (atOnce) askAgainOnRefresh()
        if ('why' in word) field.setAttribute('aria-invalid', 'true')
        const [key, fallback] = WHY[outcome.why] ?? WHY['failed']!
        tell(say(key, fallback, { detail: outcome.detail ?? '' }), true)
        take.disabled = false
        goOn.disabled = false
        return
      }
      tell(say('root.taken', 'Taken. Restarting onto it…'))
      try { await shell.chose?.() } catch { /* the root is taken either way */ }
      // The restart replays a frozen import map: cache the one this root makes.
      try { await shell.cacheImportMap?.() } catch { /* the boot re-derives it and reloads once */ }
      location.reload()
    })()
  }
  form.addEventListener('submit', event => {
    event.preventDefault()
    attempt()
  })
  if (atOnce) attempt()
})

/** Put `?root` back on the address (empty: it opens the screen, it takes nothing). */
const askAgainOnRefresh = (): void => {
  try { history.replaceState(history.state, '', rootScreenHref(location.href)) } catch { /* the screen still stands */ }
}

/**
 * Called by the shell before any dynamic load. Resolves at once when nothing
 * asked for the screen; otherwise when the participant goes on without a
 * change (a take restarts the page). Never on a published website, which runs
 * a publisher's renderer over session memory, nor on a sandbox door, which
 * writes nothing.
 */
export const rootScreenGate = async (shell: RootScreenShell): Promise<void> => {
  if ((globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ === true || isSandboxDoor()) return
  // What the ADDRESS names is taken at once; a note from the console, or a bare `?root`, only opens the screen.
  const named = askedInAddress(location.search)
  const asked = readRootRequest()
  if (asked === null) return
  // Only a shell that hands in a language waits for one: without it the screen draws at once, as it always has.
  if (shell.words) await waitForWords(shell.words)
  await showRootScreen(asked, shell, !!named && asked === named)
}
