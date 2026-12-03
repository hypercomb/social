// sharing/share-names-carry.ts
//
// THE SHARE NAMES, CARRIED AT BOOT (deployment-stages.md §8). Every index write already names an old-named root
// (`stage:<word>`, `staged:<zone>`) under its new name too (hive-link.ts `carryRenamedRootsForward`, applied in
// putHiveManifestNow). That alone leaves an index nobody writes to holding only the old names. This pass closes the
// gap: once per session, the participant's own index on each host they publish to is read fresh, and when it still
// holds an old name whose new name is absent or behind, it is written back as it is. The write funnel does the
// carry; nothing is deleted, and an index with no old names is never written.

import { carryRenamedRootsForward } from './hive-link.js'
import { fetchHiveIndex, putHiveManifest, type HiveIndexResult, type PutHiveResult } from './hive-pointer.js'
import { publisherKeyHex } from './key-list.client.js'

export interface ShareNamesCarryDeps {
  /** The hosts this hive publishes its index to. */
  hosts?: () => Promise<readonly string[]>
  /** The key whose index this device writes: its anchor's, or its own. */
  publisher?: () => Promise<string>
  fetchIndex?: (host: string, pubkey: string) => Promise<HiveIndexResult>
  putIndex?: typeof putHiveManifest
}

export interface ShareNamesCarryResult {
  /** Hosts whose index was written with the new names. */
  carried: string[]
  /** Hosts whose index had no old name to carry, or that held no index. */
  unchanged: string[]
  /** Hosts that could not be read or refused the write, with why. */
  failed: { host: string; reason: string }[]
}

const SIG_RE = /^[a-f0-9]{64}$/

/** Whether an index's roots still hold an old name whose new name is absent or differs. */
export const holdsUncarriedShareNames = (roots: Readonly<Record<string, string>>): boolean =>
  carryRenamedRootsForward(roots as Record<string, string>, roots) !== roots

/** Carry the share names forward on every host this hive publishes to. Never throws. */
export async function carryShareNamesForward(deps: ShareNamesCarryDeps = {}): Promise<ShareNamesCarryResult> {
  const result: ShareNamesCarryResult = { carried: [], unchanged: [], failed: [] }
  const publisher = String(await (deps.publisher ?? (() => publisherKeyHex()))().catch(() => '')).toLowerCase()
  if (!SIG_RE.test(publisher)) return result
  let hosts: readonly string[]
  try {
    hosts = await (deps.hosts ?? (async () => (await import('./keys.queen.js')).keyListHosts()))()
  } catch {
    return result
  }
  const fetchIndex = deps.fetchIndex ?? ((host: string, pubkey: string) => fetchHiveIndex(host, pubkey, undefined, { fresh: true }))
  const putIndex = deps.putIndex ?? putHiveManifest
  for (const host of new Set(hosts)) {
    const read = await fetchIndex(host, publisher).catch(() => null)
    if (!read?.ok) {
      if (read && read.reason === 'http' && read.status === 404) result.unchanged.push(host)
      else result.failed.push({ host, reason: read ? `could not read the index (${read.reason})` : 'could not read the index' })
      continue
    }
    const { manifest } = read
    if (!holdsUncarriedShareNames(manifest.roots)) { result.unchanged.push(host); continue }
    // The roots go as they are: the write funnel reads again, rebases, and names the old roots under the new names.
    const put: PutHiveResult = await putIndex(host, manifest.roots, manifest.doors ?? {}, manifest.createdAt, manifest.signedContent)
      .catch(error => ({ ok: false, pubkey: '', createdAt: 0, reason: String(error) }))
    if (put.ok) result.carried.push(host)
    else result.failed.push({ host, reason: put.reason ?? 'refused' })
  }
  return result
}

let ran = false

/** Once per session, off the boot path. A read-only shell writes nothing. */
export function carryShareNamesOnce(deps: ShareNamesCarryDeps = {}): Promise<ShareNamesCarryResult | null> {
  if (ran || (globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ === true) return Promise.resolve(null)
  ran = true
  return carryShareNamesForward(deps).catch(() => null)
}
