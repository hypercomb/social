// sharing/update-scout.service.ts
//
// The signed-sentinel update consumer (install-by-replication.md, step 5):
// once per boot, off the critical path, ask the publisher's hive index
// whether the followed install channel has moved past what this hive runs,
// and light the update pill when it has. The affordance is the EXISTING
// upgrade indicator — this scout only emits `update:available`, tagged
// `source: 'channel'`; adopting it acquires exactly the announced signature
// from the hosts this hive carries (hypercomb-web app.ts).
//
// Demand-driven by doctrine: one check per boot, no push channel, no
// subscriptions to content writes. The consumer asks; the icon is the
// answer; the human decides.
//
// Trust: the follow record PINS the publisher pubkey, and
// fetchHiveManifestFromAny re-verifies the index signature against it
// end-to-end — a host can withhold an index but never substitute one.
//
// WHO is followed comes with the package. `install-publisher.json` names the
// publisher whose signed `install:<channel>` root may move this hive, and it
// is bundled INTO this bee's verified bytes — the build that runs the scout
// names the key allowed to replace it. `stamp-install-channel.ts` writes the
// file when a stamp succeeds, so a fork that stamps with its own key follows
// its own key. A participant's own record overrides the file:
//
//   localStorage['hc:install-follow'] =
//     '{"pubkey":"<64-hex>","hosts":["hypercomb.com"],"channel":"essentials"}'
//   localStorage['hc:install-follow'] = 'off'     // follow nobody
//
// (hosts may be omitted — the standing public content endpoint is the default.
// A host recorded as `content.<zone>` — the retired face — is read as its zone;
// the index read still falls back to that face for old data: zone-door.ts.)
//
// Silence rules — the scout only ever ANNOUNCES a divergence, never argues:
//   - no follow (no record and no key in the file, or 'off') → dormant
//     (the bundled check still runs)
//   - no installed sig recorded   → silent (genesis belongs to install flows),
//     except on a shell that runs its working tree (the dev shell registers
//     its source catalog): nothing there ever installs, so no stamp is not
//     genesis — it is a hive that has not taken the channel's revision yet,
//     and taking it records the revision while the code stays source
//   - index unreachable/forged    → silent (fetchHiveManifestFromAny → null)
//   - channel root absent         → silent
//   - root equals installed sig   → silent (never emits available:false —
//     the shell's bundled check owns that verdict, and clobbering it via
//     the EffectBus last-value replay would hide a real bundled update)

import { EffectBus, packageDoorOf } from '@hypercomb/core'
import { checkRemoteHiveFormat } from './hive-format.js'
import { fetchHiveManifestFromAny } from './hive-pointer.js'
import { installRootOf } from './hive-link.js'

const DEFAULT_FOLLOW_HOST = 'hypercomb.com'
import { foldContentLabel } from './zone-door.js'
import { takeIfAllowed } from './upgrade-allow.js'
// LOAD-BEARING IMPORT. The hive FORMAT check has no registration of its own —
// it reaches the app by riding this module, which side-effects.ts already
// imports. Removing it would make the format warning go silent with no error.
import { announceHiveFormat } from './hive-format.js'
// Data, not code — see the header. Rewritten by a successful stamp.
import INSTALL_PUBLISHER from './install-publisher.json'

export const INSTALL_FOLLOW_KEY = 'hc:install-follow'
/** Which package this hive runs, newest stamp first: every activation path
 *  writes `hc:shim:installed-package` (runtime installed-package.ts); the web
 *  shell's older bundled stamp is only a fallback. Reading the shared stamp is
 *  what stops an adopted channel update from being announced again. */
const INSTALLED_SIG_KEYS = ['hc:shim:installed-package', 'sentinel.sync-signature']
/** Registered only by the dev shell, whose modules are its working tree. */
const SOURCE_CATALOG_KEY = '@hypercomb.social/DevSourceCatalog'
/** Off the boot path — after first paint, bees, and the shell's own
 *  bundled-diff check (which runs at boot). */
const BOOT_CHECK_DELAY_MS = 12_000

const SIG_RE = /^[a-f0-9]{64}$/

export interface InstallFollow {
  pubkey: string
  hosts: string[]
  channel: string
}

/** The participant's follow record, else the publisher this package names.
 *  Null when neither pins a key, or the record says 'off'. A malformed record
 *  is no follow — never a broken boot, and never a reason to fall through to
 *  the package's publisher. */
export function readInstallFollow(
  storage: Pick<Storage, 'getItem'>,
  publisher: unknown = INSTALL_PUBLISHER,
): InstallFollow | null {
  let raw: string | null
  try { raw = storage.getItem(INSTALL_FOLLOW_KEY) } catch { return null }
  if (!raw) return parseFollow(publisher)
  if (raw.trim() === 'off') return null
  try { return parseFollow(JSON.parse(raw)) } catch { return null }
}

function parseFollow(value: unknown): InstallFollow | null {
  if (!value || typeof value !== 'object') return null
  const parsed = value as Record<string, unknown>
  const pubkey = String(parsed['pubkey'] ?? '').trim().toLowerCase()
  if (!SIG_RE.test(pubkey)) return null
  const rawHosts = parsed['hosts']
  const hosts = Array.isArray(rawHosts)
    ? [...new Set(rawHosts.map(h => foldContentLabel(h)).filter(Boolean))]
    : []
  const channel = String(parsed['channel'] ?? '').trim().toLowerCase() || 'essentials'
  // A follow that names no host follows hypercomb.com, the public install's
  // one default host (jwize, 2026-10-05: "There should only be hypercomb.com
  // on the public install"); it used to fall back to a personal domain.
  return { pubkey, hosts: hosts.length ? hosts : [DEFAULT_FOLLOW_HOST], channel }
}

/** The pure verdict: the sig to announce, or null for silence. `roots` must
 *  come from an ALREADY-VERIFIED index. */
export function scoutVerdict(
  roots: Record<string, string>,
  channel: string,
  installedSig: string | null,
  /** The shell runs its working tree and never installs a package. */
  runsSource = false,
): string | null {
  const installed = String(installedSig ?? '').trim().toLowerCase()
  const published = installRootOf(roots, channel)
  if (!SIG_RE.test(installed)) return runsSource ? published : null   // genesis is not an update
  if (!published || published === installed) return null
  return published
}

/** A PACKAGE DOOR's own answer (a sandbox, or the host's swarm door): the
 *  root its one-member `host:packages` pool names — `<root>` then `<label>`,
 *  one per line, at `/content/<sign('host:packages')>/00000000` on the door. */
export async function doorPackageRoot(origin: string, fetcher: typeof fetch = fetch): Promise<string | null> {
  try {
    const bytes = new TextEncoder().encode('host:packages')
    const pool = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join('')
    const res = await fetcher(`${origin.replace(/\/+$/, '')}/content/${pool}/00000000`, { cache: 'no-store' })
    if (!res.ok) return null
    const root = (await res.text()).split('\n')[0].trim().toLowerCase()
    return SIG_RE.test(root) ? root : null
  } catch { return null }
}

type ScoutDeps = {
  fetchManifest?: typeof fetchHiveManifestFromAny
  storage?: Pick<Storage, 'getItem'>
  /** The publisher this package names; defaults to install-publisher.json. */
  publisher?: unknown
  emit?: (payload: Record<string, unknown>) => void
  /** Does this shell run its working tree? Asks IoC for the source catalog. */
  runsSource?: boolean
  /** This page's door origin when it is a package door; null when it is not.
   *  Defaults to the page's own location. */
  door?: string | null
  /** What the door names (test seam); defaults to reading the door. */
  doorRoot?: (origin: string) => Promise<string | null>
}

export class UpdateScoutService {

  /** One demand-driven check. Returns the announced sig, or null. */
  public readonly check = async (deps: ScoutDeps = {}): Promise<string | null> => {
    const storage = deps.storage ?? localStorage
    // A PACKAGE DOOR FOLLOWS ITS DOOR, never the follow record's channel: the
    // swarm door runs what its host signed as `install:swarm` so a whole room
    // runs one package, and an update is the door naming a different root.
    const door = 'door' in deps ? deps.door ?? null : pageDoor()
    if (door) return this.#checkDoor(door, storage, deps)
    const follow = readInstallFollow(storage, 'publisher' in deps ? deps.publisher : INSTALL_PUBLISHER)
    if (!follow) return null

    const fetchManifest = deps.fetchManifest ?? fetchHiveManifestFromAny
    const manifest = await fetchManifest(follow.hosts, follow.pubkey)
    if (!manifest) return null

    // THE FORMAT MARKER'S ONLY CROSS-DEVICE CHANNEL. The local pool crosses no
    // wire, so a declaration written by a newer client on another device could
    // never reach this one. This is a verified index of a publisher this client
    // already follows, which makes it the one place an older client can be told
    // that the hive it syncs from has moved past it. Fire-and-forget: it never
    // gates the update check, and it is silent (no roots key, no fetch) for
    // every hive that declares nothing — which today is all of them.
    void checkRemoteHiveFormat(manifest.roots, follow.hosts).catch(() => null)

    let installed: string | null
    try {
      installed = INSTALLED_SIG_KEYS.map(key => storage.getItem(key)).find(sig => !!sig && SIG_RE.test(sig)) ?? null
    } catch { return null }
    const runsSource = deps.runsSource
      ?? !!(globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.(SOURCE_CATALOG_KEY)
    const sig = scoutVerdict(manifest.roots, follow.channel, installed, runsSource)
    if (!sig) return null

    const emit = deps.emit ?? (payload => EffectBus.emit('update:available', payload))
    emit({ available: true, newCount: 0, newBees: [], packageSig: sig, previous: null, label: '', source: 'channel' })
    // ALLOW, NEVER FORCE: only a participant who said `upgrade allow` has the
    // followed channel taken here; everyone else keeps the notice + button.
    if (!('emit' in deps)) void takeIfAllowed(sig, follow.hosts)
    return sig
  }

  async #checkDoor(door: string, storage: Pick<Storage, 'getItem'>, deps: ScoutDeps): Promise<string | null> {
    const root = await (deps.doorRoot ?? doorPackageRoot)(door)
    if (!root) return null
    let installed: string | null
    try {
      installed = INSTALLED_SIG_KEYS.map(key => storage.getItem(key)).find(sig => !!sig && SIG_RE.test(sig)) ?? null
    } catch { return null }
    if (!installed || installed === root) return null
    const emit = deps.emit ?? (payload => EffectBus.emit('update:available', payload))
    emit({ available: true, newCount: 0, newBees: [], packageSig: root, previous: null, label: '', source: 'door' })
    if (!('emit' in deps)) void takeIfAllowed(root, [new URL(door).host])
    return root
  }
}

/** This page's origin when it is a package door, else null. */
export function pageDoor(): string | null {
  try {
    const here = globalThis.location
    return here && packageDoorOf(here.hostname) ? here.origin : null
  } catch { return null }
}

const scout = new UpdateScoutService()
/** The one scout; hosts.drone.ts registers it (atomic-modules-plan.md). */
export const updateScout = scout
// One check per boot, well after first paint and the shell's bundled check.
if (typeof window !== 'undefined') {
  setTimeout(() => {
    void scout.check()
    // INDEPENDENT of the follow record: the format check reads this hive's own
    // declaration and runs on every boot whether or not a channel is followed.
    // Same discipline as the scout — off the boot path, after first paint, and
    // silent unless this client genuinely cannot read what the hive holds.
    void announceHiveFormat()
  }, BOOT_CHECK_DELAY_MS)
}
