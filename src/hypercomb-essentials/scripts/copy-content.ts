// hypercomb-essentials/scripts/copy-content.ts
// Copies built module output to all local targets so dev servers can feed OPFS.
// Signature beeline: files are named by their signature, so if a file exists in
// the target with the same name, it IS the correct content. No hashing needed.
//
// Layout-agnostic on purpose: dist emits the FLAT layout (bare sig-named files
// + sig-named bag dirs at the dist root, plus manifest.json — see
// build-module.ts). This script copies whatever 64-hex-named entries dist
// holds; it never creates a typed `__x__` dir. Targets that still carry the
// legacy typed dirs (`__layers__`/`__bees__`/`__dependencies__`/`__resources__`)
// get a SELF-CLEANING drain: per-entry copy → verify → remove into the flat
// target root, then a gated non-recursive rmdir that only succeeds once the
// dir is empty. Nothing is ever deleted before its bytes are confirmed at the
// flat root.
//
// Targets:
//   hypercomb-web/public/content/    — local dev server (feeds OPFS via localInstall)
//   hypercomb-relay/content/         — operator's HTTP host content dir
//                                      (jwize.com serves layer/resource/dependency
//                                      resolution endpoints from here — see
//                                      memory: project_domain_as_identity.md)

import { existsSync, mkdirSync, readdirSync, readFileSync, rmdirSync, rmSync, statSync, unlinkSync } from 'fs'
import { dirname, join, resolve } from 'path'
import { fileURLToPath } from 'url'
import { formatPoolEntry, packageClosure, poolEntries, retentionSet } from './retention.js'
import { hostPackagesPool, poolAddress } from './pool-address.js'
import { entryComplete, healEntry, sweepPartials, writeFileAtomic } from './atomic-copy.js'
import { LEGACY_BUILD_DIRECTORIES, LEGACY_DIRECTORIES } from '../../hypercomb-core/src/core/legacy-dirs.js'
import { TRANSFER_PACKS_MEANING } from '../../hypercomb-runtime/src/transfer-pack.js'
import { TYPESCRIPT_STAGING } from './typescript-atoms.js'
import { shipTypescript, typescriptShipLines } from './typescript-ship.js'
import { feedShipped, shippedNow, type ShippedFeed, type ShippedManifest, type ShippedSource } from './shipped-files.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

const DIST_ROOT = resolve(__dirname, '..', 'dist')

// `additive: true` = persistent pool — never mirror. The operator HOST pool
// holds package content AND user-authored (HostSync PUT) AND adopted/co-hosted
// content, all signature-addressed and deduped. Removing "stale" entries (sigs
// not in the current build) would wipe user/adopted bytes that the build never
// produced. Additive only; reclaiming space is a separate, deliberate GC phase
// (mark-sweep over active roots), never a build-time side effect. Such a
// sweep must also keep the source atoms a published package's layers name
// (hypercomb-relay/replicate.js packageTypescript): they are hosted here
// beside the package and are in no package closure.
// The dev OPFS feed (web public) stays mirrored — it's regenerable.
// The relay's content dir is the machine's — one per machine, however many
// checkouts build into it — so a worktree publishes to the same host as the
// main checkout by naming it (the bridge's owed-stamps.cjs reads the same var).
const TARGETS = [
  { dir: process.env['HYPERCOMB_WEB_CONTENT_DIR'] || resolve(__dirname, '..', '..', 'hypercomb-web', 'public', 'content'), additive: false },
  { dir: process.env['HYPERCOMB_RELAY_CONTENT_DIR'] || resolve(__dirname, '..', '..', 'hypercomb-relay', 'content'), additive: true },
]

// A content entry is anything 64-hex-named at the dist/target root:
// file = leaf bytes, directory = sigbag. Everything else at the target root
// (index.html, app assets, manifest.json) is NEVER touched by the mirror.
const SIG_NAME = /^[0-9a-f]{64}$/i
// LEGACY drain sources at the TARGETS only — dist no longer emits these.
// The three build dirs were only ever written by this script, so their
// content is provably build content at every target. `__resources__` was
// never build-emitted: at the additive relay pool it holds legacy client
// PUTs (user bytes → drain to the flat root, which additive never prunes);
// at mirrored targets its provenance is unknown, and draining it into a
// root that mirror-deletes would eventually destroy it — so it is left
// untouched there.
const LEGACY_BUILD_DIRS = LEGACY_BUILD_DIRECTORIES
const LEGACY_RESOURCES_DIR = LEGACY_DIRECTORIES.resources
const MANIFEST_FILE = 'manifest.json'

// DISCOVERY IS A POOL OF MEANING (documentation/host-packages-pool.md). A host
// publishes its packages by APPENDING one signature per entry to the pool at
// `sign('host:packages')`; the max index is the head. There is no catalogue,
// no filename anyone had to agree on, and nothing stated that the content does
// not already say — a client derives this same address from the same meaning
// and asks for it.
//
// The address is DERIVED, never hardcoded: this is `sign(meaning)`, byte for
// byte what core's `registerPoolMeaning` mints, and it must stay that way or
// the two sides address different directories. The colon is the collision
// rule — `lineageKey` folds every non-alphanumeric to `-`, so no location can
// ever produce this address.
const HOST_PACKAGES_POOL = hostPackagesPool()
// One member per package (hypercomb-runtime/src/transfer-pack.ts), so this
// pool grows and is merged into a target, never skipped as a finished bag.
const TRANSFER_PACKS_POOL = poolAddress(TRANSFER_PACKS_MEANING)
const poolEntryName = (index: number): string => String(index).padStart(8, '0')

// A REVISION IS A DELIBERATE ACT. A build copies bytes; it does not enter the
// additive host's pool — that is what `--publish` does, and only that. The
// member's second line (the label) is the NAME the revision was published
// under; its file date is the revision's date. A plain build's own package
// still reaches the mirrored dev feed as its head, so local iteration is
// unchanged, but it is never a revision a follower could be offered.
const argv = process.argv.slice(2)
const publishing = argv.includes('--publish')
const publishName = ((): string => {
  const at = argv.indexOf('--name')
  return at >= 0 ? String(argv[at + 1] ?? '').trim() : ''
})()

// recursive (name → size) fingerprint, used to verify a bag copy landed
// completely before its source is removed.
const dirFingerprint = (dir: string, prefix = ''): Map<string, number> => {
  const out = new Map<string, number>()
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    const st = statSync(full)
    if (st.isDirectory()) {
      for (const [k, v] of dirFingerprint(full, `${prefix}${name}/`)) out.set(k, v)
    } else {
      out.set(`${prefix}${name}`, st.size)
    }
  }
  return out
}

const fingerprintsMatch = (a: Map<string, number>, b: Map<string, number>): boolean => {
  if (a.size !== b.size) return false
  for (const [k, v] of a) if (b.get(k) !== v) return false
  return true
}

/** Self-cleaning drain of a target's legacy typed dirs into its flat root.
 *  Per entry: copy (if the flat root lacks it or holds a size-mismatched
 *  partial) → verify sizes match → remove the legacy entry. A non-sig-named
 *  straggler is left alone and blocks the final rmdir — the gated,
 *  non-recursive removal only succeeds once the dir is truly empty, so
 *  nothing unconfirmed is ever destroyed. Names are canonicalized: legacy
 *  `<sig>.js` / `<sig>.json` land at the flat root as bare `<sig>`. */
const drainLegacyDirs = (targetDir: string, additive: boolean): number => {
  let drained = 0
  const sources = additive ? [...LEGACY_BUILD_DIRS, LEGACY_RESOURCES_DIR] : LEGACY_BUILD_DIRS
  for (const legacyName of sources) {
    const legacyDir = join(targetDir, legacyName)
    if (!existsSync(legacyDir)) continue
    for (const name of readdirSync(legacyDir)) {
      const srcPath = join(legacyDir, name)
      const st = statSync(srcPath)
      if (st.isDirectory()) {
        // sigbag dir — relocate whole, verify by recursive fingerprint
        if (!SIG_NAME.test(name)) continue // unknown subdir — leave, blocks rmdir
        const tgtPath = join(targetDir, name)
        healEntry(srcPath, tgtPath)
        if (fingerprintsMatch(dirFingerprint(srcPath), dirFingerprint(tgtPath))) {
          rmSync(srcPath, { recursive: true, force: true })
          drained++
        }
      } else {
        const sig = name.replace(/\.(js|json)$/i, '')
        if (!SIG_NAME.test(sig)) continue // not content-addressed — leave
        const tgtPath = join(targetDir, sig)
        healEntry(srcPath, tgtPath)
        if (existsSync(tgtPath) && statSync(tgtPath).size === st.size) {
          unlinkSync(srcPath)
          drained++
        }
      }
    }
    // gated removal: non-recursive on purpose — only an EMPTY (fully
    // drained) legacy dir disappears; stragglers survive to a later run.
    try { rmdirSync(legacyDir) } catch { /* not yet empty */ }
  }
  return drained
}


/** Copy one sig entry (file or bag dir) into the target from the first source
 *  that holds it. Sources are tried in order; the additive pool is passed
 *  first because it never prunes, so it is the complete one. */
const backfillFrom = (sources: string[], name: string, targetDir: string): boolean => {
  for (const src of sources) {
    const srcPath = join(src, name)
    if (!existsSync(srcPath)) continue
    const tgtPath = join(targetDir, name)
    healEntry(srcPath, tgtPath)
    return true
  }
  return false
}

/**
 * THE SHIPPED FILES (shipped-files.ts): pictures the package's code names by
 * signature and asks for one at a time, of the page's own origin
 * (`content/<sig>`) and of no other host. No package names them, so no
 * install carries them, dist does not hold them and retention does not know
 * them: left to the mirror alone, a shell that is not the dev shell had none
 * of them (239 pictures, 0 carried), and one put there by hand was removed
 * as stale by the next build.
 *
 * So their signatures are held in `keep` before any target is mirrored, and
 * the step this returns puts each file in a target under its signature once
 * that target has been mirrored. It never removes a file and it cannot stop
 * a ship: with the files unreadable it keeps nothing and carries nothing,
 * and says so.
 */
export const carryShipped = (
  keep: Set<string>,
  read: () => { sources: readonly ShippedSource[]; manifest: ShippedManifest } = shippedNow,
): ((targetDir: string) => ShippedFeed | null) => {
  let shipped: { sources: readonly ShippedSource[]; manifest: ShippedManifest } | null = null
  try {
    shipped = read()
    for (const row of Object.values(shipped.manifest.files)) keep.add(row.sig)
  } catch (error) {
    console.log(`[copy-content] shipped files — not carried (${error instanceof Error ? error.message : String(error)}); the package ships as before`)
  }
  return targetDir => {
    if (!shipped || !Object.keys(shipped.manifest.files).length) return null
    try {
      return feedShipped(shipped.manifest, shipped.sources, targetDir)
    } catch (error) {
      return { copied: 0, held: 0, failed: [{ name: targetDir, why: error instanceof Error ? error.message : String(error) }] }
    }
  }
}

/** Exported, with the dist it reads as a parameter, so a spec can run the
 *  real copier over a dist of its own (typescript-ship.spec.ts proves it
 *  takes nothing from dist/.typescript). */
export const syncTarget = (
  targetDir: string,
  additive: boolean,
  poolOrder: { sig: string; label: string }[],
  keep: Set<string>,
  peers: string[],
  distRoot: string = DIST_ROOT,
): { copied: number; skipped: number; removed: number; drained: number; healed: number; torn: number } => {
  mkdirSync(targetDir, { recursive: true })

  let copied = 0
  let skipped = 0
  let removed = 0

  // drain BEFORE mirroring so relocated-then-stale entries get pruned in the
  // same run (mirrored targets) and reads keep resolving throughout.
  const drained = drainLegacyDirs(targetDir, additive)
  // A crashed copy leaves `<sig>.partial` beside its target; it is never
  // content, so it goes before anything is judged complete.
  sweepPartials(targetDir)
  let torn = 0

  const srcEntries = new Set(readdirSync(distRoot).filter(n => SIG_NAME.test(n)))
  const tgtEntries = new Set(readdirSync(targetDir).filter(n => SIG_NAME.test(n)))

  // beeline: entry name IS the signature (file = leaf, directory = bag).
  // A name is a CLAIM, not a proof: a copy that died half-way leaves the right
  // name over the wrong bytes. Content-addressing makes equal size the
  // completeness proof, so a target is skipped only when it is complete and a
  // short one is replaced — every copy lands through a temp name and a rename
  // (atomic-copy.ts), so a reader never sees half a file.
  for (const name of srcEntries) {
    // The package pool is written below, from what is PUBLISHED — never copied
    // wholesale from dist, whose one member is the build just made.
    if (name === HOST_PACKAGES_POOL) continue
    // The transfer-packs pool GROWS — a member per package — so a target that
    // already has it takes the members it lacks rather than skipping the
    // folder the way a finished bag is skipped.
    if (name === TRANSFER_PACKS_POOL && tgtEntries.has(name)) {
      copied += healEntry(join(distRoot, name), join(targetDir, name))
      continue
    }
    const srcPath = join(distRoot, name)
    const tgtPath = join(targetDir, name)
    if (tgtEntries.has(name) && entryComplete(srcPath, tgtPath)) {
      skipped++
      continue
    }
    if (tgtEntries.has(name)) torn++
    healEntry(srcPath, tgtPath)
    copied++
  }

  // BACKFILL — the manifest is CHAINED (every past version stays listed), but
  // dist only ever holds the NEWEST build's bytes. A mirrored target that has
  // only ever seen dist therefore advertises ~20 historical versions whose
  // layer bytes it never received (or pruned in an earlier run, before the
  // retention rule below existed): selecting any revision but the newest gave
  // a permanent "No content found" — the row could not heal, because the
  // bytes really were gone. Restore anything the manifest advertises from
  // whichever peer target still holds it (the additive pool is complete).
  let healed = 0
  for (const name of keep) {
    if (srcEntries.has(name) || tgtEntries.has(name)) continue
    if (backfillFrom(peers, name, targetDir)) {
      tgtEntries.add(name)
      healed++
    }
  }

  // manifest.json: every target receives the SAME chained manifest (computed
  // once in main against the deepest existing chain), compare-first so an
  // unchanged re-deploy writes nothing.
  //
  // ORDER MATTERS — files above, manifest here, stale removal LAST. A target
  // is often being SERVED while this mirror runs (ng serve on web public, the
  // relay's content dir), and a reader resolves manifest → sig files with no
  // lock. Written in this order, every instant is consistent: the new files
  // land while the old manifest still points only at old files, the new
  // manifest lands once everything it references is present, and only then do
  // the entries nothing references anymore go. The old order removed stale
  // sigs BEFORE the manifest swap — a reader in that window fetched a
  // manifest that advertised just-deleted bytes, failed the install, and the
  // installer row fossilized "No content found" (2026-08-14).
  const writeDoc = (name: string, json: string): void => {
    const path = join(targetDir, name)
    const existing = existsSync(path) ? readFileSync(path, 'utf8') : null
    if (existing === json) { skipped++; return }
    writeFileAtomic(path, json)
    copied++
  }
  // NO MANIFEST IS WRITTEN. A target that already carries one keeps it — it is
  // a drain artifact for readers that have not moved, and stale removal never
  // touches a non-64-hex name — but nothing refreshes it, and no client reads
  // one. What a host publishes is the pool below.

  // THE POOL, APPENDED. Same window as the manifest — after every file it can
  // name, before anything is removed — so a client that lands mid-ship walks
  // to a head whose bytes are already there.
  //
  // Append-only, and that is load-bearing: the head probe bisects on the
  // promise that entries are gapless and that index i never changes meaning.
  // An entry that is already present is therefore left exactly as it is; if it
  // ever disagreed with the chain that is a fault to report, not to paper over
  // by rewriting history under a client that may be mid-walk.
  const poolDir = join(targetDir, HOST_PACKAGES_POOL)
  mkdirSync(poolDir, { recursive: true })
  poolOrder.forEach((member, index) => {
    const entry = join(poolDir, poolEntryName(index))
    const bytes = formatPoolEntry(member)
    if (existsSync(entry)) {
      const held = readFileSync(entry, 'utf8')
      const heldSig = (held.split('\n')[0] ?? '').trim()
      // The mirrored dev feed is regenerable: its head is the working build
      // and moves with every build, so it is rewritten rather than reported.
      if (heldSig !== member.sig && !additive) {
        writeFileAtomic(entry, bytes)
        copied++
        return
      }
      if (heldSig !== member.sig) {
        // A different package at an index already shipped. Append-only says
        // this cannot happen, so it is a fault to report — never to paper over
        // by rewriting history under a client that may be mid-walk.
        console.warn(`[copy-content] pool entry ${poolEntryName(index)} holds ${heldSig.slice(0, 12)}, chain says ${member.sig.slice(0, 12)} — left as written`)
        skipped++
        return
      }
      if (held.trim() === bytes) { skipped++; return }
      // Same package, fuller bytes: an entry written before members carried
      // their branch mark. The signature — the only line a reader must have —
      // is unchanged, so this adds to an entry rather than rewriting one.
      writeFileAtomic(entry, bytes)
      copied++
      return
    }
    writeFileAtomic(entry, bytes)
    copied++
  })

  // THE STATIC SHIP'S INDEX (documentation/pools-across-hosts.md).
  //
  // A live host answers `GET /<pool>/` by `readdir`. A bucket cannot, so the
  // ship writes the same bytes the live host would compute, at the same
  // address — a directory describing itself. Both host shapes then answer one
  // URL, which is the whole point: nothing is named and nothing is agreed.
  //
  // `index.html` because Pages-style hosts serve it for a directory URL. Azure
  // Static Web Apps needs an explicit rewrite to preserve the listing's text
  // MIME type, so mirrored browser ships also carry the same bytes as
  // `listing.txt`. Neither file is a member and every live reader filters the
  // static renderings out.
  if (!additive) {
    // Members past the working head are earlier builds' heads; the dev feed
    // keeps none of them (append-only is a promise the additive host makes).
    for (const name of readdirSync(poolDir)) {
      if (/^[0-9]{8}$/.test(name) && Number(name) >= poolOrder.length) rmSync(join(poolDir, name), { force: true })
    }
  }
  const listing = poolOrder.map((_, index) => poolEntryName(index)).sort().join('\n')
  const indexPath = join(poolDir, 'index.html')
  if (!existsSync(indexPath) || readFileSync(indexPath, 'utf8') !== listing) {
    writeFileAtomic(indexPath, listing)
    copied++
  } else skipped++
  if (!additive) {
    const listingPath = join(poolDir, 'listing.txt')
    if (!existsSync(listingPath) || readFileSync(listingPath, 'utf8') !== listing) {
      writeFileAtomic(listingPath, listing)
      copied++
    } else skipped++
  }

  // remove stale entries (signatures no longer in source) — STRICTLY
  // whitelisted to 64-hex names so app assets sharing the target root
  // (index.html, worker scripts, manifest.json) are untouchable. Recursive
  // rm handles bag directories. SKIPPED for additive (persistent) pools so
  // a rebuild never deletes user-authored or adopted content sharing the dir.
  //
  // RETENTION AUTHORITY IS THE MANIFEST, not dist. "Stale" means nothing
  // advertises it — a sig referenced by ANY package in the chained manifest is
  // live content, however old the version that references it. Pruning by dist
  // alone deleted every historical version's bytes on the next build while the
  // chain kept offering those versions to install, which is how a target came
  // to advertise 23 revisions it could only serve one of.
  if (!additive) {
    for (const name of tgtEntries) {
      if (name !== HOST_PACKAGES_POOL && !srcEntries.has(name) && !keep.has(name)) {
        rmSync(join(targetDir, name), { recursive: true, force: true })
        removed++
      }
    }
  }

  return { copied, skipped, removed, drained, healed, torn }
}

const main = () => {
  // THE PACKAGE'S TYPESCRIPT, FIRST (typescript-ship.ts; owner, 2026-11-16:
  // "Host the package's TypeScript without installing it, fetched only when a
  // file is opened"). Only a publish carries it, and only to the additive
  // host, so the mirrored dev feed never receives a source atom. It goes
  // before the pool is read so that the atoms are on this machine's host by
  // the time any reader can learn of the package that names them. It cannot
  // throw, and nothing below depends on what it did.
  if (publishing) {
    try {
      const hosts = TARGETS.filter(target => target.additive).map(target => target.dir)
      for (const line of typescriptShipLines(shipTypescript(join(DIST_ROOT, TYPESCRIPT_STAGING), hosts), hosts)) console.log(line)
    } catch (error) {
      console.log(`[copy-content] TypeScript — not copied (${error instanceof Error ? error.message : String(error)}); the package ships as before`)
    }
  }

  if (!existsSync(DIST_ROOT)) {
    console.error('[copy-content] dist/ not found — run build:module first')
    process.exit(1)
  }

  if (!poolEntries(DIST_ROOT, HOST_PACKAGES_POOL).length) {
    console.error('[copy-content] dist carries no host:packages member — run build:module first')
    process.exit(1)
  }

  // ── What this ship publishes ─────────────────────────────────────────────
  // dist carries ONE member: the package just built, and the branch it was
  // built from. There is no chain to merge and no version to mint — a package
  // is named by its own bytes, and where it sits in a host's history is the
  // pool's index, which is a fact about that host rather than about the
  // package. `generation` / `previous` were per-host bookkeeping impersonating
  // a version history; the pool answers the same question by being ordered.

  // The deepest existing pool is the authority (the additive target's, which
  // never prunes), and the package just built is appended if it is not already
  // a member — publishing the same package twice is a no-op, which is what a
  // content-addressed member buys.
  const distMember = poolEntries(DIST_ROOT, HOST_PACKAGES_POOL)[0]
  // PUBLISHED = the additive host's pool alone. The mirrored feed holds a
  // working head on top of it and must never be mistaken for history.
  const published = TARGETS
    .filter(target => target.additive)
    .map(target => poolEntries(target.dir, HOST_PACKAGES_POOL))
    .reduce((deepest, candidate) => (candidate.length > deepest.length ? candidate : deepest), [] as { sig: string; label: string }[])

  let publishedOrder = published
  if (publishing) {
    if (!distMember) { console.error('[copy-content] --publish with no built package'); process.exit(1) }
    const label = publishName || 'essentials'
    // Publishing the head of a name again is a no-op; a package taken back to
    // (a rollback) or moved to another name is a NEW member — the pool is a
    // history, and history only grows.
    const lastUnderName = [...published].reverse().find(entry => entry.label === label)
    if (lastUnderName?.sig !== distMember.sig) publishedOrder = [...published, { sig: distMember.sig, label }]
  }
  const workingHead = distMember && publishedOrder[publishedOrder.length - 1]?.sig !== distMember.sig ? distMember : null
  const poolOrder = workingHead ? [...publishedOrder, workingHead] : publishedOrder
  console.log(`[copy-content] host:packages — ${publishedOrder.length} published, ${workingHead ? `working head ${workingHead.sig.slice(0, 12)} (unpublished)` : `head ${publishedOrder[publishedOrder.length - 1]?.sig.slice(0, 12) ?? '(none)'}`}`)

  // RETENTION IS DERIVED, NOT ADVERTISED (retention.ts). Every signature any
  // published package still needs, walked from its sealed root — the same walk
  // admission does — plus the two bag addresses, recomputed. No document says
  // what may not be deleted; the packages do.
  //
  // Sources are additive-first: that pool never prunes, so it holds the whole
  // deploy history and can answer for a version dist no longer carries. dist
  // itself is included for the package just built, which is in no pool yet.
  //
  // Measured before this replaced the manifest: 3014 signatures either way,
  // and the five the manifest kept that this does not are phantom bag
  // references no host has ever held. A dry run at the mirrored target deleted
  // nothing that the old authority kept.
  const retentionSources = [...[...TARGETS].sort((a, b) => Number(b.additive) - Number(a.additive)).map(t => t.dir), DIST_ROOT]
  const keep = retentionSet(retentionSources, HOST_PACKAGES_POOL)
  for (const member of poolOrder) for (const sig of packageClosure(DIST_ROOT, member.sig)) keep.add(sig)
  const sourceOrder = [...TARGETS].sort((a, b) => Number(b.additive) - Number(a.additive)).map(t => t.dir)
  const carry = carryShipped(keep)

  for (const { dir, additive } of TARGETS) {
    const peers = sourceOrder.filter(d => d !== dir && existsSync(d))
    const { copied, skipped, removed, drained, healed, torn } = syncTarget(dir, additive, additive ? publishedOrder : poolOrder, keep, peers)
    console.log(`[copy-content] ${dir}${additive ? ' (additive/persistent)' : ''}`)
    console.log(`  ${copied} copied, ${skipped} unchanged, ${removed} removed${healed ? `, ${healed} backfilled for older versions` : ''}${torn ? `, ${torn} short copies replaced` : ''}${drained ? `, ${drained} drained from legacy dirs` : ''}`)
    const fed = carry(dir)
    if (fed) console.log(`  shipped files: ${fed.copied} copied, ${fed.held} already held${fed.failed.length ? `, ${fed.failed.length} NOT carried (${fed.failed[0]!.name}: ${fed.failed[0]!.why})` : ''}`)
  }
}

/** Run only as a script: a spec imports syncTarget without shipping anything. */
const invokedDirectly = (): boolean => {
  const entry = process.argv[1]
  if (!entry) return false
  const [a, b] = [resolve(entry), __filename]
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b
}
if (invokedDirectly()) main()
