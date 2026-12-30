// hypercomb blossom-worker — the PUBLIC CONTENT ENDPOINT
// Cloudflare Worker speaking the Blossom dialect over an R2 bucket.
//
// Doctrine: swarms resolve around hosts; public content posts to the CDN.
// This is the CDN tier. A host (relay.js) is a participant's living edge —
// it captures, packages, serves, and can say no. The CDN tier is dumber and
// wider: an R2 bucket of sig-named blobs behind Cloudflare's edge, for
// content that is ALREADY public. Private and group content never lands
// here — it stays host-tier (see documentation/consent-hosting.md).
//
// The wire shape is Blossom (BUD-01/02/06) because hypercomb's flat
// `GET /<sig>` heap and Blossom's `GET /<sha256>` are the same URL — a
// signature IS a sha256 of the bytes. Where the dialects differ (upload
// auth), we accept both on their natural routes:
//
//   GET/HEAD /<sig>   open read — immutable, edge-cacheable, Range-capable
//   PUT /<sig>        hypercomb host-sync shape — NIP-98 (kind 27235)
//   PUT /upload       Blossom BUD-02 — kind 24242, t=upload
//   HEAD /upload      Blossom BUD-06 preflight — X-SHA-256/X-Content-Length
//   POST /reach       operator: mark one index's reach before HEAD_ONLY goes on
//   GET  /plans       the plans this host offers; POST (operator) adds one,
//                     DELETE /plans/<sig> (operator) withdraws it from offer
//   PUT  /tenants/<pubkey>  operator: a key's plan and paid-through date
//   GET  /tenant      a key's own tenant record, standing and plan — NIP-98
//   POST /claim       claim a domain — NIP-98 (documentation/domain-claim.md)
//   GET /claim/<name> a claim's public reading: {domain, status, nameservers}
//
// Two guards on every write, independent (same doctrine as relay.js):
//   1. content-integrity — sha256(body) MUST equal the declared sig.
//      Bytes authenticate themselves; a forged sig is computationally
//      impossible. Idempotent: same sig == same bytes, so an existing
//      object returns 200 without a rewrite (dedup is free).
//   2. writer-authorization — a schnorr-signed nostr event proves WHO
//      without ever sending a secret. Instead of relay.js's static
//      --writers allowlist, this tier meters a grant ledger:
//      Pool sign('host:grants')/<pubkey> → { quotaBytes, usedBytes, expiresAt }
//      (KV GRANTS read as a drain source only). Bytes are kept for the
//      host's own people (hostPeople) — never handed to any key that asks
//      (AUTO_GRANT defaults off since jwize 2026-10-11).
//
// Never logs or echoes request bodies. Only dependency: @noble/curves
// (schnorr verify — wrangler bundles it).

// `secp256k1.js` is the one subpath both noble 1.x (this package's lock) and
// 2.x (the monorepo root, which the root vitest suite resolves) export.
import { mainAnswer } from './main-pool.js'
import { schnorr } from '@noble/curves/secp256k1.js'
import {keyMarker} from './domain-history.js'
import { HOST_LISTING_FLOOR, listedMeanings } from '../host-listing.js'
import { nostrJson } from '../nip05-names.js'
import { decodeTransferPack, encodeTransferPack, gunzipBytes, gzipBytes } from '../../hypercomb-runtime/src/transfer-pack.ts'
import { INSTANCE_HEAD_KEY, INSTANCE_HEAD_PATH, formatInstanceHead, parseInstanceHead } from '../../hypercomb-runtime/src/instance-head.ts'
import { KEY_LIST_MEANING } from '../../hypercomb-core/src/core/key-list.ts'
import { publicationAdapter } from './publication-adapter.js'
import { defaults as sessionDefaults } from './session-contract.js'
import { handleSession, invite as sessionPass } from './session.js'
import { inviteDoorPage } from './session-invite-page.js'
import { meetingChat } from './meeting-chat.js'
import { qrSvg } from '../../hypercomb-essentials/src/sharing/qr-code.ts'
import { keyLists } from './key-lists.js'

const SIG_RE = /^[0-9a-f]{64}$/
// A hostname LABEL, per DNS. A lineage is only a name the wildcard can bring to
// life if it is one of these: `install:essentials` is a perfectly good creation
// and not a hostname, and the ledger must never advertise an address DNS refuses
// before the router ever sees it. Checked here, in the one place that decides
// what an implicit name is, so the router and the directory cannot disagree.
const DNS_LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/
const NIP98_KIND = 27235      // NIP-98 HTTP auth (hypercomb host-sync PUTs)
const BLOSSOM_KIND = 24242    // Blossom BUD-02 upload auth
const HIVE_KIND = 30564       // hive index — publisher-signed {lineageKey → head sig} manifest
const AUTH_SKEW_SECS = 60     // freshness window — bounds replay of a captured token
const HIVE_MAX_BYTES = 65_536 // a hive index is a small map, never a byte store
const ROOM_MEMBER_KIND = 30567 // a swarm room member — a key's signed claim in a room pool
const ROOM_MEMBER_MAX_BYTES = 4_096 // a claim names a head; it never carries content

// ── published application domains ───────────────────────────────────────────
//
// SITE_BINDINGS is operator configuration, never publisher content. It binds a
// hostname to the publisher keys allowed to appear there and the lineage each
// key contributes. Publishing still goes through the existing signed hive
// index; the website view is derived from that verified index on every read.
//
// { "pluginthematrix.com": {
//     "title":"Plugin the Matrix", "lineage":"pluginthematrix",
//     "publishers":[{"pubkey":"<64-hex>","label":"Jaime","primary":true}]
//   },
//   "revolucion.pluginthematrix.com": {
//     "title":"Revolución", "lineage":"revolucion",
//     "publishers":[{"pubkey":"<64-hex>","label":"Jaime","primary":true}]
// } }

// Parsed once per env. `resolveSite` calls this, the ledger calls `resolveSite`
// once per candidate door, and a directory read would otherwise re-parse the
// whole binding blob tens of times to answer one request.
const bindingCache = new WeakMap()

// A request's bindings once the operators' signed records are in. Set on a
// per-request VIEW of env (bindingsEnv), never on env itself: an isolate reuses
// one env across requests, and a revoked publisher must be gone on the next read.
const POOL_BINDINGS = Symbol('pool-bindings')

function siteBindings(env) {
  if (env?.[POOL_BINDINGS]) return env[POOL_BINDINGS]
  const cached = bindingCache.get(env)
  if (cached) return cached
  const parsed = parseBindings(env)
  bindingCache.set(env, parsed)
  return parsed
}

function parseBindings(env) {
  let rawBindings
  try { rawBindings = JSON.parse(String(env.SITE_BINDINGS || '{}')) } catch { return {} }
  const bindings = {}
  for (const [rawHost, raw] of Object.entries(rawBindings || {})) {
    const entry = normalizeBinding(rawHost, raw)
    if (entry) bindings[entry[0]] = entry[1]
  }
  return bindings
}

/** One binding, normalized: `[host, binding]`, or null. The SAME rule for an
 *  entry of the wrangler var and for a site inside an operator's signed record,
 *  so the two sources cannot give one zone two shapes. The essentials encoder
 *  (`normalizeBoundSite`, sharing/community-hosts.ts) mirrors it, and
 *  site-bindings.vector.json pins the two together. */
function normalizeBinding(rawHost, raw) {
  if (!raw || typeof raw !== 'object') return null
  const host = String(rawHost || '').trim().toLowerCase()
  const lineage = String(raw.lineage || '').split('/').map((s) => s.trim()).filter(Boolean).join('/')
  if (!host || !lineage) return null
  const publishers = (Array.isArray(raw.publishers) ? raw.publishers : [])
    .map((p) => ({
      pubkey: String(p?.pubkey || '').toLowerCase(),
      label: String(p?.label || '').trim(),
      primary: p?.primary === true,
    }))
    .filter((p) => SIG_RE.test(p.pubkey))
  return [host, {
    title: String(raw.title || lineage.split('/').at(-1) || 'Published Hypercomb').trim(),
    // A site's OWN tab mark, when it has one. Same-origin absolute path
    // only — in practice a content-addressed `/<sig>/name.svg`, which this
    // worker already serves with the type the suffix declares. Saying
    // nothing means the Hypercomb hexagon, which every door carries by
    // default; this is the opt-OUT, not the source of the icon.
    icon: iconPath(raw.icon),
    lineage,
    publishers,
    // WHAT IS DEPLOYED, which the script cannot see: Cloudflare does not hand
    // a worker its own routes, and a binding whose route is commented out
    // resolves here and is never reached. Both default true — saying nothing
    // keeps today's answer.
    //
    // These gate what the directory ADVERTISES, never what `resolveSite`
    // serves. If a request somehow arrives, answer it; routing is the edge's
    // job. Advertising a door that cannot be dialled is this file's job.
    routed: raw.routed !== false,      // is THIS host served?
    wildcard: raw.wildcard !== false,  // is `*.<host>` served?
    // THE FRONT DOOR: this host is a domain's entrance (management + the
    // hives switched on here), not a hive — the shim host card answers it.
    frontDoor: raw.frontDoor === true,
    // AN EXPLICIT DOMAIN opens only what is signed open on it (jwize
    // 2026-10-07, pointblanksolutions.ca: "this is explicitly a business").
    // An index entry signed before doors existed opens everywhere else; here
    // it stays shut until its publisher names this domain in its doors.
    ...(raw.explicitDoors === true ? { explicitDoors: true } : {}),
    // THE LIVE RELAY BEHIND A FRONT DOOR: where its WebSocket upgrades go
    // (relayPassthrough). Deployment wiring, like the route itself.
    ...(validHostName(String(raw.relay || '').trim().toLowerCase()) ? { relay: String(raw.relay).trim().toLowerCase() } : {}),
    // THE FARM: other hosts holding the same heap, asked in order for a bare
    // signature this bucket lacks (readThroughFarm). Hostnames only.
    ...(farmHosts(raw.farm).length ? { farm: farmHosts(raw.farm) } : {}),
    // THE CHANNEL AN ORIGIN HOST INSTALLS: its package pool is derived from
    // the primary publisher's signed `install:<installs>` (installedPackage).
    // Read from the var the worker was deployed with, as the farm is.
    ...(INSTALL_CHANNEL_RE.test(String(raw.installs || '')) ? { installs: String(raw.installs) } : {}),
    // THE PACKAGES A FRONT DOOR OFFERS, by name, its head last: the domain's
    // package pool is derived from the primary publisher's signed
    // `install:<name>` of each (frontDoorPackages). Its page opens the one
    // named `desktop`. Read from the var the worker was deployed with. Unlike
    // `installs`, it says nothing about the farm: a front door's farm stays a
    // mirror of the whole heap (farmMayCopy).
    ...(raw.frontDoor === true && packageNames(raw.packages).length ? { packages: packageNames(raw.packages) } : {}),
  }]
}

/** An install channel name — the `<name>` of `install:<name>`, as publish
 *  makes one (hypercomb-essentials/scripts/publish.ts). */
const INSTALL_CHANNEL_RE = /^[a-z][a-z0-9-]{0,47}$/

/** How many named packages one front door may offer. */
const DOOR_PACKAGES_MAX = 8

/** A binding's offered package names: distinct channel names, in the order given. */
function packageNames(raw) {
  const names = (Array.isArray(raw) ? raw : []).map((name) => String(name || '')).filter((name) => INSTALL_CHANNEL_RE.test(name))
  return [...new Set(names)].slice(0, DOOR_PACKAGES_MAX)
}

/** A binding's farm: distinct lowercase hostnames, in the order given. */
function farmHosts(raw) {
  const hosts = (Array.isArray(raw) ? raw : []).map((h) => String(h || '').trim().toLowerCase()).filter(validHostName)
  return [...new Set(hosts)].slice(0, FARM_MAX)
}

/** An operator-declared site icon, or null. Off-origin is refused rather than
 *  passed through: the visitor fetches this on every load, so an absolute URL
 *  would hand a third party the reader's IP on every page view (see
 *  documentation/no-third-party-requests.md) — and the visitor CSP would block
 *  it anyway, costing the site its mark for nothing. */
function iconPath(raw) {
  const icon = String(raw || '').trim()
  if (!icon.startsWith('/') || icon.startsWith('//')) return null
  return icon
}

function siteBinding(env, hostname) {
  return siteBindings(env)[String(hostname || '').toLowerCase()] || null
}

// Publish IS the naming step: any first-level subdomain of a bound zone is an
// IMPLICIT site — lineage = the label, publishers = the zone's allowlist. No
// per-name configuration; a name goes live the moment an approved publisher's
// signed index carries a root for it, and says "nothing here" until then.
// content.<zone> is the LEGACY write/relay face and is never a site: every
// write now lands at the zone root (isZoneRoot), and content.<zone> keeps
// accepting exactly as before for the installs that have not updated.
//
// A publisher's OWN ADDRESS outranks the label rule: when exactly one of the
// zone's publishers signs `addresses[<host>] = <lineage>` (zonePlaces), the
// request's view carries that site under ADDRESS_SITES. An operator binding
// for exactly the host still wins over both.
const ADDRESS_SITES = Symbol('address-sites')

// THE HOST'S OWN DOOR (jwize 2026-10-05). One origin runs one shell: an apex
// that opens on a creation runs the visitor engine, and the host card — the
// shim, with its own service worker and its own storage — cannot share that
// origin. So every front-door zone keeps its card at one reserved first-level
// name, host.<zone>, whether or not the apex opens on a creation. It is never
// a site and never an own address, and it writes nothing (the zone root does).
const HOST_DOOR_LABEL = 'host'

// THE SWARM DOOR (documentation/swarm-pools.md, step four). One per host:
// swarm.<zone> runs the PARTICIPANT shell pinned to the package the zone's
// publisher signed as `install:swarm`, so everyone in a room runs the same
// code before they attach; the room comes from the link's words. It is served
// exactly as a sandbox door is (serveSandbox: the shell, and a one-member
// host:packages pool), but it is no sandbox — it writes and signs like any
// participant shell. Never a site, never an own address, never a card door.
// The shell's copy of the label: hypercomb-core sandbox-door.ts.
const SWARM_DOOR_LABEL = 'swarm'

// THE MESSAGES DOOR (documentation/messages.md, "Its own address"). The same
// thing for private messages: messages.<zone> runs the participant shell
// pinned to the package signed as `install:messages`, and opens on them. Its
// shell may be another than the swarm door's (MESSAGES_SHELL_ORIGIN).
// The shell's copy of the label: hypercomb-core sandbox-door.ts.
const MESSAGES_DOOR_LABEL = 'messages'

/** The names under a zone that open the participant shell: never a site, never an own address, never a card door. */
const SHELL_DOOR_LABELS = new Set([SWARM_DOOR_LABEL, MESSAGES_DOOR_LABEL])

function resolveSite(env, hostname) {
  const host = String(hostname || '').toLowerCase()
  const bindings = siteBindings(env)
  const exact = bindings[host]
  if (exact) {
    // A FRONT DOOR THAT OPENS ON A CREATION: the zone's publisher signed the
    // apex itself as that creation's own address (zonePlaces). The apex is
    // then the creation's door, and the card answers at host.<zone>.
    const opened = exact.frontDoor === true ? env?.[ADDRESS_SITES]?.get(host) : null
    if (opened) return { site: opened, implicit: false, zone: host, address: true, apex: true }
    return { site: exact, implicit: false, zone: null }
  }
  const zone = bindingZoneOf(bindings, host)
  if (!zone || host === `content.${zone}`) return { site: null, implicit: false, zone: zone ?? null }
  const label = host.slice(0, -(zone.length + 1))
  if (label === HOST_DOOR_LABEL && bindings[zone].frontDoor === true) return { site: null, implicit: false, zone, hostDoor: true }
  // THE HOST NAME IS THE WORKSPACE LOCATION, AT ANY DEPTH (jwize 2026-10-31):
  // `child.parent` reads leaf-first like DNS, so `child.parent.<zone>` is the
  // lineage `parent/child`. One label is the old top-level rule, unchanged.
  const labels = label.split('.')
  if (!labels.every((l) => DNS_LABEL_RE.test(l))) return { site: null, implicit: false, zone }
  const addressed = env?.[ADDRESS_SITES]?.get(host)
  if (addressed) return { site: addressed, implicit: false, zone, address: true }
  const lineage = [...labels].reverse().join('/')
  return {
    site: { title: labels[0], lineage, publishers: bindings[zone].publishers },
    implicit: true,
    zone,
  }
}

/** The bound host a name hangs off, as resolveSite reads it. */
function bindingZoneOf(bindings, host) {
  return Object.keys(bindings).find(h => host !== h && host.endsWith('.' + h))
}

// ── the zone root (jwize 2026-10-03: "publish to the root domain") ───────────
//
// A ZONE ROOT is a bound host no other bound host contains — an apex the var
// binds (front door or not), a claimed apex, or a zone an operator's signed
// record speaks for. It is the write face for everything the hive writes:
// the heap, the signed index, uploads, forget, grants, claims and the host
// AI. A published SITE under it (an implicit label, an explicit non-apex
// binding, a try- door) stays read-only, exactly as before.

function isZoneRoot(env, hostname) {
  const host = String(hostname || '').toLowerCase()
  if (!host) return false
  if (siteOperators(env).some(([zone]) => zone === host)) return true
  const bindings = siteBindings(env)
  if (!bindings[host]) return false
  return !Object.keys(bindings).some((h) => h !== host && host.endsWith('.' + h))
}

// ── own addresses and root paths ─────────────────────────────────────────────
//
// Two more ways a published place is reached, both read only from the zone's
// publishers' VERIFIED signed indexes, so nothing here is configuration:
//
//   • an OWN ADDRESS — `addresses: { "<host>": "<lineage>" }` in the index
//     content. A first-level name under the zone answers that lineage when
//     exactly one publisher of the zone signs it, the lineage is one of that
//     publisher's roots and its doors cover the zone. Two publishers naming
//     one host bind nobody (the label rule answers as before). `content` and
//     the try- labels keep their meaning and are never an address.
//   • a ROOT PATH — https://<zone>/<a>/<b> is the place whose lineage key is
//     `a/b`, on a front-door zone, when a publisher of the zone signs it open
//     there (opensOn). `/` stays the front door; machine paths win first.
//
// Both are read per zone and held for SITE_TTL_MS; a signed index written in
// this isolate drops the copy at once (indexesWritten).

const ADDRESSES_MAX = 64

/** Root paths are served (and listed) only while ROOT_PATHS = "1". The page
 *  they serve is the visitor engine under a path prefix, and that engine must
 *  first ask its own files relative to its document base — until it does, a
 *  root path would hand a reader a page that cannot boot, and the directory
 *  would advertise it. Writes at the zone root and own addresses need no
 *  switch. */
const rootPathsOn = (env) => String(env?.ROOT_PATHS ?? '').trim() === '1'
let indexesWritten = 0
const zonePlacesHeld = new Map()

/** The first segment a root path may never take: the front door's own files
 *  and the worker's named endpoints, which a lineage must not shadow. */
const RESERVED_ROOT_SEGMENTS = new Set([
  'content', 'core', 'pin', 'fonts', 'hive', 'i18n', 'claim', 'upload', 'forget',
  'grant', 'ai', '.well-known', 'index.html', 'main.js', 'env.js', 'theme.css',
  'hypercomb.worker.js', 'hypercomb-core.runtime.js', 'locales.json',
  'manifest.webmanifest', '404.txt', 'llms.txt', 'publications.json', 'trials.json',
])
const RESERVED_ROOT_PREFIX_RE = /^(?:favicon|icon|apple-touch-icon)/

/** A lineage key a root path can name on this zone. */
function rootPathLineage(lineage, binding) {
  const key = String(lineage || '')
  if (!key || key.includes(':') || key === binding?.lineage) return false
  const segments = key.split('/')
  if (segments.some((s) => !s || s !== s.trim())) return false
  const first = segments[0].toLowerCase()
  return !RESERVED_ROOT_SEGMENTS.has(first) && !RESERVED_ROOT_PREFIX_RE.test(first)
}

/** A lowercase multi-label DNS host. */
function validHostName(host) {
  return typeof host === 'string' && host.length > 0 && host.length <= 253
    && host === host.toLowerCase() && host.includes('.')
    && host.split('.').every((label) => DNS_LABEL_RE.test(label))
}

/** One `addresses` entry the index may sign: a lowercase multi-label DNS
 *  host and a non-empty lineage key. */
function validAddressEntry(host, lineage) {
  return validHostName(host)
    && typeof lineage === 'string' && lineage.trim().length > 0 && lineage.length <= 512
}

function validAddresses(raw) {
  if (raw === undefined) return true
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false
  const entries = Object.entries(raw)
  return entries.length <= ADDRESSES_MAX && entries.every(([host, lineage]) => validAddressEntry(host, lineage))
}

/** The entries of a held index's `addresses` this host will read. */
function readAddresses(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  return Object.fromEntries(Object.entries(raw).slice(0, ADDRESSES_MAX)
    .filter(([host, lineage]) => validAddressEntry(host, lineage)))
}

// ── entrances: the participant's signed turn-on ──────────────────────────────
//
// `entrances: { "<host>": { page, powers, from } }` in the same signed index,
// keyed by the APP ADDRESS (jwize 2026-10-07: the Hyperdex lives at
// `business-card.<yourdomain>`), never by a zone root: a root is a plain front
// door that runs no powers. It is read only for a site host under a zone (a
// card door, cardDoorHost), and only from that site's primary publisher, so
// nobody turns on a page at an address they do not hold. Without a `page` the
// entry does nothing. `page` is the card page's signature, H. `powers` is all
// or nothing in this version: exactly keep, camera and read turns them on.
// `from` is the hive's own note of where the page came from; the worker checks
// its shape and never reads it. Any other field is ignored on write and
// dropped on read. Whether the host is the signer's to turn on is judged when
// the index is read, never when it is written.

const ENTRANCES_MAX = 16
const ENTRANCE_POWERS = ['keep', 'camera', 'read']
const ENTRANCE_POWERS_MAX = 8
const POWER_RE = /^[a-z][a-z0-9-]{0,31}$/

/** One `entrances` entry the index may sign. */
function validEntrance(host, raw) {
  if (!validHostName(host) || !raw || typeof raw !== 'object' || Array.isArray(raw)) return false
  const { page, powers, from } = raw
  if (page !== undefined && !(typeof page === 'string' && SIG_RE.test(page))) return false
  if (powers !== undefined && !(Array.isArray(powers) && powers.length <= ENTRANCE_POWERS_MAX
    && powers.every((p) => typeof p === 'string' && POWER_RE.test(p)) && new Set(powers).size === powers.length)) return false
  if (from !== undefined && !(from && typeof from === 'object' && !Array.isArray(from)
    && typeof from.pubkey === 'string' && SIG_RE.test(from.pubkey)
    && typeof from.lineage === 'string' && from.lineage.length > 0 && from.lineage === from.lineage.trim()
    && from.lineage.length <= 512
    && (from.at === undefined || (Number.isSafeInteger(from.at) && from.at >= 0))
    && (from.head === undefined || (typeof from.head === 'string' && SIG_RE.test(from.head))))) return false
  return true
}

/** On write: a malformed `entrances` refuses the whole index. Shape only. */
function validEntrances(raw) {
  if (raw === undefined) return true
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false
  const entries = Object.entries(raw)
  return entries.length <= ENTRANCES_MAX && entries.every(([host, entry]) => validEntrance(host, entry))
}

/** On read: the first ENTRANCES_MAX valid entries of a held index's
 *  `entrances`, `{page?, powers?}` only. An index held from before this check
 *  may carry a bad entry; it is dropped. */
function readEntrances(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  return Object.fromEntries(Object.entries(raw)
    .filter(([host, entry]) => validEntrance(host, entry)).slice(0, ENTRANCES_MAX)
    .map(([host, { page, powers }]) => [host, { ...(page ? { page } : {}), ...(powers ? { powers } : {}) }]))
}

/** Are the powers on? Exactly keep, camera and read; duplicates never pass
 *  validEntrance, so three that include all three is the whole set. */
function entrancePowersOn(entrance) {
  const powers = Array.isArray(entrance?.powers) ? entrance.powers : []
  return powers.length === ENTRANCE_POWERS.length && ENTRANCE_POWERS.every((p) => powers.includes(p))
}

/** Is `host` a name an address may take under `zone`? */
function addressableHost(bindings, host, zone) {
  if (!host.endsWith('.' + zone) || bindings[host]) return false
  if (bindingZoneOf(bindings, host) !== zone) return false
  const label = host.slice(0, -(zone.length + 1))
  if (label === HOST_DOOR_LABEL && bindings[zone]?.frontDoor === true) return false
  return DNS_LABEL_RE.test(label) && label !== 'content' && !SHELL_DOOR_LABELS.has(label) && !SANDBOX_LABEL_RE.test(label)
}

/** A zone's own addresses (`host → site`) and root places (`lineage →
 *  {publisher}`), from its publishers' verified indexes, primary first. */
async function zonePlaces(env, zone, read = indexReader(env)) {
  const bindings = siteBindings(env)
  const binding = bindings[zone]
  const empty = { addresses: new Map(), roots: new Map() }
  if (!binding) return empty
  const paths = binding.frontDoor === true && rootPathsOn(env)
  const key = `${zone}\n${paths ? 1 : 0}\n${binding.lineage}\n${binding.publishers.map((p) => p.pubkey).join(',')}`
  const held = zonePlacesHeld.get(key)
  if (held && Date.now() - held.at < SITE_TTL_MS && held.content === env.CONTENT
    && held.hives === env.HIVES?.get && held.written === indexesWritten) return held.value
  const publishers = [...binding.publishers].sort((a, b) => Number(b.primary) - Number(a.primary))
  const roots = new Map()
  const named = new Map()
  for (const publisher of publishers) {
    const index = await read(publisher.pubkey)
    if (!index) continue
    const selected = { ...publisher, primary: true }
    const signed = (lineage) => SIG_RE.test(String(index.roots?.[lineage] || '').toLowerCase())
    if (paths) {
      for (const lineage of Object.keys(index.roots)) {
        if (roots.has(lineage) || !rootPathLineage(lineage, binding)) continue
        if (!signed(lineage) || !opensOn(index, lineage, zone, env)) continue
        roots.set(lineage, { publisher: selected })
      }
    }
    for (const [host, lineage] of Object.entries(index.addresses ?? {})) {
      // The apex itself, on a front door: the creation the domain opens on.
      const apex = host === zone && binding.frontDoor === true
      if (!apex && !addressableHost(bindings, host, zone)) continue
      if (!signed(lineage) || !opensOn(index, lineage, host, env)) continue
      const claims = named.get(host) ?? []
      if (!claims.some((c) => c.publisher.pubkey === publisher.pubkey)) claims.push({ publisher: selected, lineage })
      named.set(host, claims)
    }
  }
  const addresses = new Map()
  for (const [host, claims] of named) {
    // Contested binds nobody.
    if (claims.length !== 1) continue
    const [{ publisher, lineage }] = claims
    addresses.set(host, { title: lineage.split('/').at(-1), lineage, publishers: [publisher] })
  }
  // A publisher whose index could not be read may hold the winning claim, or
  // contest it: this answer is a guess, so it says so and is never kept.
  if (binding.publishers.some((p) => read.failed?.has(p.pubkey))) return { addresses, roots, unreadable: true }
  const value = { addresses, roots }
  zonePlacesHeld.set(key, { at: Date.now(), content: env.CONTENT, hives: env.HIVES?.get, written: indexesWritten, value })
  return value
}

/** Every own address the zones under `env` carry, `host → site`. */
async function allAddresses(env, read) {
  const found = new Map()
  for (const zone of wildcardZones(siteBindings(env))) {
    for (const [host, site] of (await zonePlaces(env, zone, read)).addresses) found.set(host, site)
  }
  return found
}

/** A view of env whose resolveSite knows these own addresses. */
function withAddresses(env, addresses) {
  if (!addresses?.size) return env
  const view = Object.create(env)
  view[ADDRESS_SITES] = addresses
  return view
}

/** The root place a path names on this zone root — the longest lineage the
 *  decoded segments start with — or null. */
async function rootPlaceAt(env, zone, pathname, read) {
  const raw = pathname.split('/').filter(Boolean)
  if (!raw.length) return null
  let segments
  try { segments = raw.map((s) => decodeURIComponent(s)) } catch { return null }
  const { roots } = await zonePlaces(env, zone, read)
  if (!roots.size) return null
  for (let n = segments.length; n > 0; n--) {
    const lineage = segments.slice(0, n).join('/')
    const place = roots.get(lineage)
    if (!place) continue
    return {
      lineage,
      publisher: place.publisher,
      prefix: '/' + raw.slice(0, n).join('/'),
      rest: '/' + raw.slice(n).join('/') + (n < raw.length && pathname.endsWith('/') ? '/' : ''),
    }
  }
  return null
}

/** The location a root place's revisions live under: sign(<zone>/<lineage>),
 *  beside the sign(<host>) bags of the hostname doors. */
const rootPlaceKey = (zone, lineage) => `${zone}/${lineage}`

/** A root place's head, gated exactly as a hostname door is: the signed index
 *  authorizes it, and its location bag names the current revision. */
async function rootPlaceRoot(env, zone, lineage, publisher, read = indexReader(env)) {
  const index = await read(publisher.pubkey)
  const head = String(index?.roots?.[lineage] || '').toLowerCase()
  if (!SIG_RE.test(head) || !opensOn(index, lineage, zone, env)) return null
  const meta = locationMeta({ lineage, title: lineage.split('/').at(-1) }, publisher.pubkey, head, index)
  if (await currentRouteHead(env, rootPlaceKey(zone, lineage), head, meta, read.locations) !== head) return null
  return { head, pubkey: publisher.pubkey, publishedAt: index.createdAt }
}

async function anyPublishedRoot(env, site, read = indexReader(env), host = '') {
  const publisher = site.publishers?.find(p => p.primary) || site.publishers?.[0]
  return !!publisher && !!await publishedRoot(env, publisher, site.lineage, read, host)
}

// The icon files the shells link and browsers probe unasked. A closed list:
// this hands out shell assets on hosts that otherwise serve only signed
// content, so it names exactly the marks rather than opening a directory.
const MARK_PATHS = new Set([
  '/favicon.ico', '/favicon.svg', '/favicon-16.png', '/favicon-32.png',
  '/favicon-48.png', '/apple-touch-icon.png', '/icon.svg',
  '/icon-192.png', '/icon-512.png',
])

function nothingHere(hostname, zone) {
  const name = zone ? hostname.slice(0, -(zone.length + 1)) : hostname
  return new Response(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="/favicon.ico" sizes="48x48"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><title>nothing here yet</title><body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#0b1218;color:#dce7ef;font:16px/1.6 system-ui,sans-serif"><main style="text-align:center;padding:2rem"><h1 style="font-size:1.3rem;margin:0 0 .5rem">nothing published at ${name}${zone ? '.' + zone : ''}</h1><p style="opacity:.7;margin:0">Publishing a hive named “${zone ? name.split('.').reverse().join('/') : name}” makes this address its website. <a href="https://${zone ?? hostname}/" style="color:#7eb6d6">${zone ?? hostname}</a></p></main>`,
    { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...CORS } },
  )
}

// ── open is a signed mark ────────────────────────────────────────────────────
//
// A door shows a page only while the publisher's SIGNED index names its
// lineage. That entry IS the open mark: only the publisher's key can write it
// (putHive), and it is re-verified on every read (verifiedIndex). Withdrawing
// the entry (unpublish) hides the door again — the bytes stay content-
// addressed, so anyone already holding a signature (a shared link carries the
// sealed head) still resolves it, and nobody without one can find it here.
// There is no global hold and no per-browser override: the retired
// VISITOR_HOLD curtain hid what was signed open and opened what was not.

/** A publisher's index, parsed and signature-checked: `{roots, createdAt}`, or
 *  null when the key holds nothing this host will trust. A store that could
 *  not be READ is not the same as an index that is absent: the key goes into
 *  `failed`, so a caller that must not guess (zonePlaces) can tell. */
async function verifiedIndex(env, pubkey, failed, rawOf = (key) => heldIndexRaw(env, key)) {
  let raw
  try { raw = await rawOf(pubkey) } catch {
    failed?.add(pubkey)
    return null
  }
  let evt
  try { evt = JSON.parse(raw ?? 'null') } catch { return null }
  if (!evt || Number(evt.kind) !== HIVE_KIND) return null
  if (!(await verifyEventSig(evt))) return null
  // Signed by the key, or by a key its list names (key-lists.js); a key list
  // that cannot be read is a store that cannot be read.
  try { if (await anchorKeys.indexSignerRefusal(env, pubkey, evt)) return null } catch {
    failed?.add(pubkey)
    return null
  }
  let content
  try { content = JSON.parse(evt.content) } catch { return null }
  if (!content?.roots || typeof content.roots !== 'object' || Array.isArray(content.roots)
    || !validOfferingDeclarations(content.offerings)) return null
  const doors = content.doors && typeof content.doors === 'object' && !Array.isArray(content.doors) ? content.doors : {}
  return { roots: content.roots, doors, offerings: content.offerings ?? {}, listed: listedMeanings(content),
    addresses: readAddresses(content.addresses), entrances: readEntrances(content.entrances),
    createdAt: Number(evt.created_at || 0) }
}

/** One request's index reads, memoized by pubkey. The ledger asks the same
 *  key for every site it reports; a page passes one reader to its card check,
 *  its gate and its package, and `read.raw` hands the page the very bytes the
 *  gate verified — one storage read of an index per page. A reader never
 *  outlives the request that made it, so an index is never answered stale, and
 *  nothing it holds in flight is ever joined by another request. `failed`
 *  holds the keys whose store read threw. `defer` is the request's waitUntil,
 *  when the caller has one (heldIndexRaw). */
function indexReader(env, defer) {
  const reads = new Map()
  const raws = new Map()
  const failed = new Set()
  const raw = (pubkey) => {
    if (!raws.has(pubkey)) raws.set(pubkey, heldIndexRaw(env, pubkey, defer))
    return raws.get(pubkey)
  }
  const read = (pubkey) => {
    if (!reads.has(pubkey)) reads.set(pubkey, verifiedIndex(env, pubkey, failed, raw))
    return reads.get(pubkey)
  }
  read.failed = failed
  read.raw = raw
  read.locations = locationReads()
  return read
}

// ── the allowlist as content (documentation/signed-site-bindings.md, Plan A) ──
//
// SITE_OPERATORS = {"<zone>": "<operator pubkey>"} names whose signed index
// speaks for a zone's bindings. That index names the zone's binding artifact
// under `binding:<zone>`, and the artifact's bytes must hash to that name.
// When every link holds, the record REPLACES the var's entries for that zone.
// Anything short of it — no operator, no key in the index, missing or forged
// bytes, a malformed record — leaves SITE_BINDINGS in charge, which is exactly
// today's answer. A lost operator key is recovered by redeploying
// SITE_OPERATORS (decided 2026-09-13), the same act that puts a zone's routes
// on this worker in the first place.

const COMMUNITY_HOSTS_POOL = 'community:hosts'
const BINDING_KIND = 'visual:binding:artifact'

/** sign(meaning): SHA-256 of the meaning's UTF-8 bytes, lowercase hex — the
 *  SAME derivation as core's pool registry. A worker that computed another
 *  address would read a pool no client writes, silently; the vector pins it
 *  from both sides. */
async function poolAddress(meaning) {
  return sha256Hex(new TextEncoder().encode(meaning))
}

function siteOperators(env) {
  let raw
  try { raw = JSON.parse(String(env.SITE_OPERATORS || '{}')) } catch { return [] }
  return Object.entries(raw && typeof raw === 'object' ? raw : {})
    .map(([zone, pubkey]) => [String(zone || '').trim().toLowerCase(), String(pubkey || '').trim().toLowerCase()])
    .filter(([zone, pubkey]) => zone && SIG_RE.test(pubkey))
}

const withinZone = (host, zone) => host === zone || host.endsWith('.' + zone)

/** A binding artifact's bytes, believed only when they hash to their name:
 *  the flat heap first, then the `community:hosts` pool that holds it. */
async function bindingBytes(env, sig) {
  for (const key of [sig, `${await poolAddress(COMMUNITY_HOSTS_POOL)}/${sig}`]) {
    try {
      const object = await env.CONTENT?.get?.(key)
      if (!object) continue
      const bytes = new Uint8Array(await object.arrayBuffer())
      if (await sha256Hex(bytes) === sig) return bytes
    } catch { /* try the next place */ }
  }
  return null
}

/** One zone's `[host, binding]` entries from its operator's signed record, or
 *  null unless every link verifies. */
async function operatorRecord(env, read, zone, pubkey) {
  const index = await read(pubkey)
  const sig = String(index?.roots?.[`binding:${zone}`] || '').toLowerCase()
  if (!SIG_RE.test(sig)) return null
  const bytes = await bindingBytes(env, sig)
  if (!bytes) return null
  let record
  try { record = JSON.parse(new TextDecoder().decode(bytes)) } catch { return null }
  if (record?.kind !== BINDING_KIND || record.meaning !== `binding:${zone}` || record.payload?.zone !== zone) return null
  if (!Array.isArray(record.payload.sites)) return null
  const entries = []
  for (const raw of record.payload.sites) {
    const entry = normalizeBinding(raw?.host, raw)
    // A record speaks for its own zone and nothing beyond it.
    if (entry && withinZone(entry[0], zone)) entries.push(entry)
  }
  return entries
}

/** The var's bindings with each operated zone's record in place of that
 *  zone's entries, in the var's order: the directory lists sites in binding
 *  order, and a migrated zone must answer what the var did, byte for byte. A
 *  host inside a deeper operated zone belongs to that zone's record. */
function mergeBindings(fromVar, records) {
  const zones = [...records.keys()].sort((a, b) => b.length - a.length)
  const zoneOf = (host) => zones.find((zone) => withinZone(host, zone)) ?? null
  const merged = {}
  const placed = new Set()
  const place = (zone) => {
    if (placed.has(zone)) return
    placed.add(zone)
    for (const [host, binding] of records.get(zone)) if (zoneOf(host) === zone) merged[host] = binding
  }
  for (const [host, binding] of Object.entries(fromVar)) {
    const zone = zoneOf(host)
    if (zone) place(zone)
    else merged[host] = binding
  }
  for (const zone of records.keys()) place(zone)
  return merged
}

/** A per-request view of env whose bindings include the operators' signed
 *  records and the active claims — or env itself when neither adds one. */
/** How long one isolate trusts the operators' signed bindings and a site's
 *  open answer. Every request routes through them; a change is seen within
 *  this window (the same bound as the bag's newest marker). */
const SITE_TTL_MS = 5_000
const heldBindings = new WeakMap()

async function bindingsEnv(env, read = indexReader(env)) {
  const operators = siteOperators(env)
  // Nothing beyond the var to read: no operated zone, and no claims taken here.
  if (!operators.length && !takesClaims(env)) return env
  const held = heldBindings.get(env)
  if (held && Date.now() - held.at < SITE_TTL_MS && held.hives === env.HIVES?.get
    && held.claims === claimsWritten) return held.view
  const view = await readBindingsEnv(env, read, operators)
  heldBindings.set(env, { at: Date.now(), view, hives: env.HIVES?.get, claims: claimsWritten })
  return view
}

async function readBindingsEnv(env, read, operators) {
  const records = new Map()
  for (const [zone, pubkey] of operators) {
    const entries = await operatorRecord(env, read, zone, pubkey)
    if (entries) records.set(zone, entries)
  }
  const claims = await claimedBindings(env)
  if (!records.size && !claims.length) return env
  const view = Object.create(env)
  const operated = records.size ? mergeBindings(siteBindings(env), records) : siteBindings(env)
  view[POOL_BINDINGS] = withClaims(operated, claims, operators.map(([zone]) => zone))
  return view
}

// ── claimed domains (documentation/domain-claim.md) ─────────────────────────
//
// A participant claims a domain with one word; the nameservers they set at
// their registrar are the proof. An ACTIVE, uncontested claim is a binding
// exactly as an operator would have written it: the apex is the front door,
// every first-level name under it is an implicit site whose only publisher is
// the claimant, and content.<domain> is a write face. The record is the member
// sign(<domain>) of the PRIVATE pool sign('host:claims') — never listed, never
// served; GET /claim/<domain> is the only reading of it.
//
// Claims come after the var and the operators' signed records and never beat
// them: a claim that is, is under, or holds a served host is left out. Only a
// host that takes claims (CF_ACCOUNT_ID) reads them — the bucket is shared
// with deployments no claimed domain is ever routed to.

const HOST_CLAIMS_MEANING = 'host:claims'
/** How long one isolate trusts the active claims it read. An activation in
 *  this isolate is seen at once (claimsWritten); another isolate's within this. */
const CLAIMS_TTL_MS = 60_000
const heldClaims = new WeakMap()
/** Bumped only when the set of bindings changes — an activation. A look, a
 *  check or a contest leaves every binding as it was, so no view is dropped. */
let claimsWritten = 0
/** Marks a binding a claim made, so a policy that admits only what an
 *  operator chose (the host AI, the host's directory) can tell the two apart.
 *  Never serialized. */
const CLAIMED = Symbol('claimed')

const takesClaims = (env) => !!String(env?.CF_ACCOUNT_ID || '').trim()

/** The active claims as `[host, binding]` entries, earliest first. Every
 *  routed request may ask, so this never throws: a bucket that does not
 *  answer leaves the last view standing (none, in a fresh isolate) for
 *  another minute, and the request goes on without the claims. */
async function claimedBindings(env) {
  if (!takesClaims(env) || !env.CONTENT?.list) return []
  const held = heldClaims.get(env.CONTENT)
  if (held && held.claims === claimsWritten && Date.now() - held.at < CLAIMS_TTL_MS) return held.entries
  let records
  try { records = await claimRecords(env) } catch {
    const entries = held?.entries ?? []
    heldClaims.set(env.CONTENT, { at: Date.now(), entries, claims: claimsWritten })
    return entries
  }
  const entries = []
  const active = records
    .filter((record) => record.status === 'active' && !(record.contested?.length))
    .sort((a, b) => (Number(a.activatedAt) || 0) - (Number(b.activatedAt) || 0) || (a.domain < b.domain ? -1 : 1))
  for (const record of active) {
    const entry = normalizeBinding(record.domain, {
      title: record.domain, lineage: record.domain,
      publishers: [{ pubkey: record.pubkey, primary: true }], frontDoor: true,
    })
    if (!entry) continue
    entry[1][CLAIMED] = true
    entries.push(entry)
  }
  heldClaims.set(env.CONTENT, { at: Date.now(), entries, claims: claimsWritten })
  return entries
}

/** Does this key hold an active, uncontested claim? Read from the same held
 *  view the router uses, so an upload pays no extra bucket read. */
async function holdsActiveClaim(env, pubkey) {
  const key = String(pubkey || '').toLowerCase()
  if (!key) return false
  return (await claimedBindings(env)).some(([, binding]) => binding.publishers.some((p) => p.pubkey === key))
}

/** The bindings with each claim added after them — unless it is, is under, or
 *  holds a host already there or an operated zone. A claim never replaces. */
function withClaims(bindings, claims, operatedZones = []) {
  if (!claims.length) return bindings
  const merged = { ...bindings }
  for (const [host, binding] of claims) {
    const served = [...Object.keys(merged), ...operatedZones]
    if (served.some((h) => withinZone(host, h) || withinZone(h, host))) continue
    merged[host] = binding
  }
  return merged
}

/** The bindings a directory on `host` lists. A claimed domain is its
 *  claimant's, not the operator's to advertise: it is listed on its own doors
 *  and nowhere else — never beside the operator's sites on another zone, and
 *  never as a door of the operator's creations. */
function directoryEnv(env, host) {
  const entries = Object.entries(siteBindings(env))
  const kept = entries.filter(([zone, site]) => !site?.[CLAIMED] || withinZone(host, zone))
  if (kept.length === entries.length) return env
  const view = Object.create(env)
  view[POOL_BINDINGS] = Object.fromEntries(kept)
  return view
}

/** Is this host a claimed apex? Asked only where the router deliberately
 *  skips bindingsEnv (a flat read that missed): a host the var or an operator
 *  already answers for is never a claim's, so those pay nothing. */
async function claimedFrontDoor(env, host) {
  if (!takesClaims(env)) return false
  const name = String(host || '').toLowerCase()
  if (Object.keys(siteBindings(env)).some((h) => withinZone(name, h) || withinZone(h, name))) return false
  if (siteOperators(env).some(([zone]) => withinZone(name, zone) || withinZone(zone, name))) return false
  return (await claimedBindings(env)).some(([claimed]) => claimed === name)
}

/** Does this signed index open `lineage` on `host`? An entry WITH doors
 *  is obeyed exactly: only the domains it lists. An entry with NO doors was
 *  signed before doors existed and opens as it did then — everywhere (jwize
 *  2026-09-25: data never heals, older versions keep working). Nothing is
 *  inferred or written; the branch becomes explicit the next time its
 *  publisher publishes with doors. The same reading as the Publish window's
 *  doorOn. */
/** A door may name the port it is reached on (`localhost:4291`). The request
 *  hostname never includes that port, so the name compared is the host alone. */
function hostName(value) {
  return String(value || '').toLowerCase().replace(/:\d{1,5}$/, '')
}

function opensOn(index, lineage, host, env) {
  if (!host) return false
  const listed = index?.doors?.[lineage]
  if (listed === undefined) return !explicitDoorsOn(env, host)
  if (!Array.isArray(listed)) return false
  const h = String(host).toLowerCase()
  const name = hostName(h)
  return listed.some((z) => {
    const zone = String(z || '').toLowerCase()
    if (!zone) return false
    if (h === zone || h.endsWith('.' + zone)) return true
    const bare = hostName(zone)
    return !!bare && (name === bare || name.endsWith('.' + bare))
  })
}

/** Is `host` on a domain that opens only explicitly signed doors? Asked of
 *  the host's own binding, else the zone it hangs off. */
function explicitDoorsOn(env, host) {
  if (!env) return false
  const h = String(host || '').toLowerCase()
  const bindings = siteBindings(env)
  const zone = bindings[h] ? h : bindingZoneOf(bindings, h)
  return !!zone && bindings[zone]?.explicitDoors === true
}

/** WHAT A DOOR IS — the record every numbered marker of its location bag,
 *  `sign(<host>)/000x`, holds. A visitor asks that signature for the newest
 *  marker and reads the door there; no named route describes a site (jwize
 *  2026-09-25: only signatures are queried, and state lives only in pools of
 *  meaning — `/site.json` is retired). Minted only from the publisher's
 *  signed index and the operator's binding. `layer` is the head: the field
 *  every marker has always carried, so a head read never changes. */
function locationMeta(site, pubkey, head, index) {
  const signed = (key) => {
    const value = String(index?.roots?.[key] || '').toLowerCase()
    return SIG_RE.test(value) ? value : ''
  }
  // THE ARRIVAL PLAN, beside the root under the same signature: the bees
  // this branch's first view needs (hypercomb-runtime arrival-plan.ts).
  const plan = signed(`plan:${site.lineage}`)
  // THE PROMOTION (essentials promote.ts): the record that says this head was
  // minified and arrives on a plan. Named, never read, here — the ledger checks
  // it against the head (promotesHead).
  const promoted = signed(`promoted:${site.lineage}`)
  // THE PUBLISHER'S PARTICIPANT-ONLY FEATURES (essentials
  // participant-features.ts): a snapshot of their `features:participant`
  // pool, named under their key. A read-only reader never loads them.
  const quiet = signed('pool:features:participant')
  return {
    layer: head,
    pubkey,
    lineage: site.lineage,
    title: site.title,
    // Absent ⇒ the visitor keeps the Hypercomb mark its shell already links.
    ...(site.icon ? { icon: site.icon } : {}),
    ...(plan ? { plan } : {}),
    ...(promoted ? { promoted } : {}),
    ...(quiet ? { quiet } : {}),
    publishedAt: Number(index?.createdAt || 0),
  }
}

/** Two records describe the same door when all but the stamp agree — so an
 *  index write that leaves this door as it was appends nothing. */
function sameLocationState(a, b) {
  const state = (record) => JSON.stringify(Object.entries(record ?? {})
    .filter(([key]) => key !== 'publishedAt')
    .sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0)))
  return state(a) === state(b)
}

async function publishedRoot(env, publisher, lineage, read = indexReader(env), host = '') {
  let site = null
  let card = false
  if (host) {
    const resolved = resolveSite(env, host)
    site = resolved.site
    // A front door's card keeps no revisions; an apex opened on a creation does.
    card = !!siteBinding(env, host)?.frontDoor && !resolved.apex
    const selected = site?.publishers?.find(p => p.primary) || site?.publishers?.[0]
    if (!site || site.lineage !== lineage || selected?.pubkey !== publisher.pubkey) return null
  }
  const index = await read(publisher.pubkey)
  const head = String(index?.roots?.[lineage] || '').toLowerCase()
  if (!SIG_RE.test(head)) return null
  if (!opensOn(index, lineage, host, env)) return null
  const meta = locationMeta(site ?? { lineage }, publisher.pubkey, head, index)
  // A published route is a location, not a mutable signature alias. The
  // signed index authorizes the route; its hostname bag names the current
  // revision. A disagreement is a closed door until the publisher repairs it.
  if (host && !card
    && await currentRouteHead(env, host, head, meta, read.locations) !== head) return null
  return {
    head,
    pubkey: publisher.pubkey,
    label: publisher.label || publisher.pubkey.slice(0, 12) + '…',
    publishedAt: index.createdAt,
    ...(meta.plan ? { plan: meta.plan } : {}),
    ...(meta.promoted ? { promoted: meta.promoted } : {}),
    ...(meta.quiet ? { quiet: meta.quiet } : {}),
  }
}

/** Does the promotion record `sig` promote THIS head? A record made for an
 *  older head promotes nothing; a branch published again is promoted again. */
async function promotesHead(env, sig, head) {
  if (!SIG_RE.test(String(sig || '')) || !SIG_RE.test(String(head || '')) || !env?.CONTENT?.get) return false
  try {
    const object = await env.CONTENT.get(sig)
    if (!object?.arrayBuffer) return false
    const record = JSON.parse(new TextDecoder().decode(await object.arrayBuffer()))
    return record?.kind === 'promote' && record.head === head && !!(record.arrival || record.derivation)
  } catch { return false }
}

/** One site as the ledger reports it — the same shape for a hand-bound host
 *  and for one the naming rule brought to life. */
async function ledgerEntry(env, read, protocol, host, site, address = false) {
  // `host`/`url` stay what they have always been — the primary door — so a
  // reader that never learns about `hosts` keeps working unchanged. The entry's
  // own host leads the list by force rather than by argument: an invariant a
  // consumer can rely on should not depend on two orderings agreeing.
  const doors = await hostsOfLineage(env, read, site.lineage)
  // An own address is a door no structural rule derives; it leads anyway.
  const own = doors.filter((d) => d.host === host)
  const ordered = [...(own.length || !address ? own : [{ host, implicit: false }]), ...doors.filter((d) => d.host !== host)]
  return {
    host,
    url: `${protocol}//${host}/`,
    hosts: ordered.map((door, i) => ({
      host: door.host,
      url: `${protocol}//${door.host}/`,
      primary: i === 0,
      implicit: door.implicit,
    })),
    title: site.title,
    lineage: site.lineage,
    publishers: await Promise.all(site.publishers.map(async (publisher) => {
      const publication = await publishedRoot(env, publisher, site.lineage, read, host)
      return {
        pubkey: publisher.pubkey,
        label: publisher.label || publisher.pubkey.slice(0, 12) + '…',
        primary: publisher.primary,
        head: publication?.head ?? null,
        publishedAt: publication?.publishedAt ?? null,
        promoted: publication?.promoted ? await promotesHead(env, publication.promoted, publication.head) : false,
      }
    })),
  }
}

/** The hosts a wildcard label can hang off: a bound host that is not itself a
 *  subdomain of another bound host, and whose `*` route is deployed. This is the
 *  apex the zone's `*` DNS record covers, so it is the only place an implicit
 *  name actually answers — and `wildcard: false` says the route is not up yet,
 *  which is the difference between a name being live and a name 404ing. */
function wildcardZones(bindings) {
  const hosts = Object.keys(bindings)
  return hosts.filter((h) => bindings[h].wildcard && !hosts.some((g) => g !== h && h.endsWith('.' + g)))
}

/** The zone a host hangs off — itself when it IS one. */
const zoneOfHost = (zones, host) => zones.find((z) => host === z || host.endsWith('.' + z)) ?? null

/**
 * EVERY address the router serves this lineage at, primary first.
 *
 * One creation answers on as many doors as there are zones carrying it, and
 * reporting only the first was the directory saying `dylan.pluginthematrix.com`
 * while `dylan.hypercomb.com` served the same bytes. A consumer that wanted the
 * other door had to re-derive `<lineage>.<zone>` and probe for it — worker logic
 * living somewhere else, which is how the two drift.
 *
 * Two ways a door exists, in that order of authority:
 *   • an explicit binding naming this lineage — a hand-bound door, and the
 *     primary when there is one;
 *   • the wildcard rule — the lineage read leaf first, under the zone:
 *     `<lineage>.<zone>` for a top-level one, `arkanoid.games.<zone>` for
 *     `games/arkanoid` (resolveSite, "at any depth"). A deep name resolves
 *     here; whether it LOADS is the zone's certificate, which a `*` record
 *     covers one label deep only.
 *
 * Four rules keep this honest, and each of them is a door the list must NOT
 * contain:
 *   • every candidate goes back through `resolveSite` — the directory may never
 *     advertise an address the router would refuse;
 *   • the route has to be deployed (`routed` / `wildcard` on the binding). A
 *     commented-out route resolves here and is never reached from the outside;
 *   • the lineage must actually be PUBLISHED at that door. A zone whose
 *     allowlist does not carry the publisher resolves fine and then serves
 *     "nothing published here", so structure alone is not a door;
 *   • at most one door per zone. A creation bound at a zone's apex is already
 *     there, and `hypercomb.hypercomb.com` is noise, not a second address.
 */
async function hostsOfLineage(env, read, lineage) {
  const bindings = siteBindings(env)
  const zones = wildcardZones(bindings)
  const doors = []
  const claimed = new Set()
  // A hand-bound door is the authority and claims its zone before any wildcard
  // name is asked, so those stay in order. Wildcard zones do not claim one
  // another, so their bags are listed together (newestLocation caps how many
  // lists run). Skipping a zone already claimed means this read does not seed
  // a marker on a name the sequential walk would never have opened.
  const consider = async (candidate) => {
    const host = String(candidate || '').toLowerCase()
    const zone = zoneOfHost(zones, host)
    if (zone && claimed.has(zone)) return null
    const { site, implicit } = resolveSite(env, host)
    if (!site || site.lineage !== lineage) return null
    if (!(await anyPublishedRoot(env, site, read, host))) return null
    return { host, implicit, zone }
  }
  const accept = (door) => {
    if (!door) return
    if (door.zone && claimed.has(door.zone)) return
    if (door.zone) claimed.add(door.zone)
    doors.push({ host: door.host, implicit: door.implicit })
  }
  for (const [host, bound] of Object.entries(bindings)) {
    if (bound.lineage === lineage && bound.routed) accept(await consider(host))
  }
  const segments = String(lineage || '').split('/')
  if (lineage && segments.every((l) => DNS_LABEL_RE.test(l))) {
    const rest = []
    const name = [...segments].reverse().join('.')
    for (const zone of zones) if (!claimed.has(zone)) rest.push(`${name}.${zone}`)
    for (const door of await Promise.all(rest.map(consider))) accept(door)
  }
  return doors
}

// Publishing IS the naming step, so the ledger must report the sites that rule
// brings to life — not only the hand-bound ones. Every TOP-LEVEL root in an
// approved publisher's verified index is already live at `<root>.<zone>`
// (resolveSite), and enumerating only SITE_BINDINGS left those names off the
// directory forever: publishing a new creation went live but never earned a
// plate. Each candidate is resolved back through resolveSite, so this can
// never advertise an address the router would refuse to serve.
/** The host's publications and its open trials: one-file indexes answered at
 *  their pools' own addresses, sign('host:publications') and sign('host:trials'). */
const HOST_PUBLICATIONS_MEANING = 'host:publications'
const HOST_TRIALS_MEANING = 'host:trials'

/** Plates in `jobs`, run `limit` at a time, results in job order. A null entry
 *  is a root place that did not resolve and is left out by the caller. */
async function platesInOrder(jobs, limit) {
  const out = new Array(jobs.length)
  let cursor = 0
  const workers = Array.from({ length: Math.min(limit, jobs.length) }, async () => {
    while (cursor < jobs.length) {
      const index = cursor++
      out[index] = await jobs[index]()
    }
  })
  await Promise.all(workers)
  return out
}

// THE LEDGER ANSWERS FROM THE EDGE (jwize 2026-10-31: "It literally takes 5
// second for the dynamic tiles to show up"). Building it walks every plate's
// bag, 5s measured on hypercomb.com, and the front door's tiles wait on it. It
// is a derivation of signed indexes, so a copy is never wrong for long: a
// request is answered from the edge at once, and one older than the window is
// rebuilt behind the answer. Only the stale answer is the price, one window at
// most on a busy door. The reader still gets no-store: the edge keeps it.
const LEDGER_FRESH_MS = 30_000
const LEDGER_KEEP_S = 86_400
const LEDGER_AT = 'X-Ledger-At'
const ledgerRefreshing = new Set()

async function ledgerAnswer(request, scoped, ctx) {
  const cache = globalThis.caches?.default
  if (!cache || !ctx?.waitUntil || request.method !== 'GET') return servePublications(request, scoped)
  const { protocol, hostname } = new URL(request.url)
  const key = new Request(`${protocol}//${hostname}/publications.json`)
  const keep = async () => {
    const built = await servePublications(request, scoped)
    if (!built.ok) return built
    const held = new Response(built.clone().body, built)
    held.headers.set('Cache-Control', `public, s-maxage=${LEDGER_KEEP_S}`)
    held.headers.set(LEDGER_AT, String(Date.now()))
    ctx.waitUntil(cache.put(key, held))
    return built
  }
  const hit = await cache.match(key)
  if (!hit) return keep()
  if (Date.now() - Number(hit.headers.get(LEDGER_AT)) > LEDGER_FRESH_MS && !ledgerRefreshing.has(key.url)) {
    ledgerRefreshing.add(key.url)
    ctx.waitUntil(keep().catch(() => null).finally(() => ledgerRefreshing.delete(key.url)))
  }
  const answer = new Response(hit.body, hit)
  answer.headers.set('Cache-Control', 'no-store')
  answer.headers.delete(LEDGER_AT)
  return answer
}

async function servePublications(request, scoped) {
  const { protocol, hostname } = new URL(request.url)
  const directory = directoryEnv(scoped, hostname.toLowerCase())
  const read = indexReader(directory)
  const env = withAddresses(directory, await allAddresses(directory, read))
  const bindings = siteBindings(env)
  const sites = []
  // One plate per creation, on BOTH loops. Two bindings naming one lineage used
  // to earn two entries; now that an entry carries every door the creation
  // answers on, they would be the same plate twice.
  const named = new Set()
  const bound = []
  for (const [host, site] of Object.entries(bindings)) {
    if (named.has(site.lineage)) continue
    named.add(site.lineage)
    bound.push(() => ledgerEntry(env, read, protocol, host, site))
  }

  // The names publishing brought to life. An explicit binding already claimed
  // its lineage above; the first zone to name one keeps it, at the address
  // that outranks the others: its OWN ADDRESS, else its ROOT PATH on a
  // front-door zone, else (top-level, legacy) its label under the zone.
  // Which plates exist is decided here, in this order, before any of them
  // lists a bag. The lists then run together (platesInOrder); a root that
  // comes back empty does not claim its lineage, so a later label door can.
  const addressed = []
  for (const zone of wildcardZones(bindings)) {
    for (const [host, site] of (await zonePlaces(env, zone, read)).addresses) {
      if (named.has(site.lineage)) continue
      named.add(site.lineage)
      addressed.push(() => ledgerEntry(env, read, protocol, host, site, true))
    }
  }
  // One lineage can be a root on more than one zone. The first zone that
  // resolves keeps it — a later zone is asked only when the earlier one comes
  // back empty — and the plates stay in the order the zones were walked.
  const rootOrder = []
  const rootTries = new Map()
  for (const zone of wildcardZones(bindings)) {
    for (const [lineage, place] of (await zonePlaces(env, zone, read)).roots) {
      if (named.has(lineage)) continue
      let tries = rootTries.get(lineage)
      if (!tries) { tries = []; rootTries.set(lineage, tries); rootOrder.push(lineage) }
      tries.push({ zone, place })
    }
  }
  const [boundSites, addressedSites, rootedSites] = await Promise.all([
    platesInOrder(bound, LOCATION_READS),
    platesInOrder(addressed, LOCATION_READS),
    platesInOrder(rootOrder.map(lineage => async () => {
      for (const { zone, place } of rootTries.get(lineage)) {
        const entry = await rootPlaceEntry(env, read, protocol, zone, lineage, place)
        if (entry) return entry
      }
      return null
    }), LOCATION_READS),
  ])
  sites.push(...boundSites, ...addressedSites)
  rootOrder.forEach((lineage, index) => {
    const entry = rootedSites[index]
    if (!entry) return
    named.add(lineage)
    sites.push(entry)
  })
  const derived = []
  for (const zone of wildcardZones(bindings)) {
    const publisher = bindings[zone].publishers.find(p => p.primary) || bindings[zone].publishers[0]
    if (!publisher) continue
    const index = await read(publisher.pubkey)
    if (!index) continue
    for (const [lineage, sig] of Object.entries(index.roots)) {
      // Nested lineages need their own custom domain + binding — the
      // wildcard maps a single label, never a path.
      if (named.has(lineage) || lineage.includes('/')) continue
      if (!SIG_RE.test(String(sig || '').toLowerCase())) continue
      const host = `${lineage}.${zone}`
      const resolved = resolveSite(env, host)
      if (!resolved.implicit || resolved.site?.lineage !== lineage) continue
      // Switched off on this domain: the next zone that opens it keeps the plate.
      if (!opensOn(index, lineage, host, env)) continue
      named.add(lineage)
      const site = resolved.site
      derived.push(() => ledgerEntry(env, read, protocol, host, site))
    }
  }
  sites.push(...await platesInOrder(derived, LOCATION_READS))
  // THE DEEP NAMES THAT LOAD. A nested place's own name passes TLS only once
  // it is attached (deep-names.md: the zone's certificate reaches one label),
  // and most nested places are no plate here. So every attached name on every
  // zone this host serves is listed once, with when it was attached (0: before
  // the host kept times), and a hive asks a deep name only once it is here and
  // its certificate can have arrived — never one no certificate covers.
  const deepNames = {}
  for (const zone of wildcardZones(bindings)) Object.assign(deepNames, await attachedDeepNames(env, zone))
  return json(200, { sites, deepNames }, { 'Cache-Control': 'no-store' })
}

/** A root place as the ledger reports it: the zone root is its host, its
 *  path the lineage; the hostname doors that still serve it follow. */
async function rootPlaceEntry(env, read, protocol, zone, lineage, place) {
  const publication = await rootPlaceRoot(env, zone, lineage, place.publisher, read)
  if (!publication) return null
  const path = '/' + lineage.split('/').map(encodeURIComponent).join('/')
  const url = `${protocol}//${zone}${path}`
  const doors = (await hostsOfLineage(env, read, lineage)).filter((d) => d.host !== zone)
  return {
    host: zone,
    url,
    path,
    hosts: [
      { host: zone, url, path, primary: true, implicit: false },
      ...doors.map((door) => ({ host: door.host, url: `${protocol}//${door.host}/`, primary: false, implicit: door.implicit })),
    ],
    title: lineage.split('/').at(-1),
    lineage,
    publishers: [{
      pubkey: place.publisher.pubkey,
      label: place.publisher.label || place.publisher.pubkey.slice(0, 12) + '…',
      primary: true,
      head: publication.head,
      publishedAt: publication.publishedAt,
    }],
  }
}

// GET /<sig>/ — THE DIRECTORY BRANCH (documentation/host-packages-pool.md).
// A pool is a directory, reached at the one address every client derives for
// itself: sign(meaning), trailing slash. The hive's host directory, the offers
// window and every cross-host word search open THIS door and nothing else. A
// live relay answers by readdir; here the heap is R2, so the pool's members
// are the objects under the prefix `<sig>/`, and the listing is their names —
// one per line, text/plain, no-store, because a pool GROWS. A public pool with
// nothing under it is an EMPTY listing (a host with no packages yet), never the
// SPA fallback: a 307 to / or a page of HTML at a pool's address is the one
// answer that makes a live host read as "does not answer".
// Only LISTED pools answer in public: the host contract's floor, plus any
// meaning a site operator's signed index declares in `listed`
// (hypercomb-relay/host-listing.js — the relay reads the same file). Every
// other address is "no pool at this address", so a derivable one (a word's
// pool, a path's history bag) never enumerates what a publisher switched off.
const HOST_OFFERINGS_MEANING = 'host:offerings'

/** How long one isolate trusts the operators' declared listing. Every word is
 *  a cross-host search address, so undeclared probes are common; they must
 *  not each cost an index read and a signature check (the free plan's caps). */
const LISTING_TTL_MS = 60_000
const declaredListings = new WeakMap()

/** The addresses the operators' signed indexes (SITE_OPERATORS) declare,
 *  read at most once per isolate per LISTING_TTL_MS. */
async function declaredListing(env, read) {
  const holder = env.HIVES ?? env
  const held = declaredListings.get(holder)
  if (held && Date.now() - held.at < LISTING_TTL_MS) return held.addresses
  const addresses = new Set()
  for (const pubkey of new Set(siteOperators(env).map(([, pubkey]) => pubkey))) {
    const index = await read(pubkey)
    for (const meaning of index?.listed ?? []) addresses.add(await poolAddress(meaning))
  }
  declaredListings.set(holder, { at: Date.now(), addresses })
  return addresses
}

/** The host's own private ledgers. Each member names a key or a domain and
 *  holds what only its own endpoint may hand out, so no declaration lists
 *  them — not even an operator's signed `listed`. */
const PRIVATE_POOL_MEANINGS = ['host:claims', 'host:grants', 'host:ai-meters', 'host:tenants', 'host:whole-packages', 'host:forgotten', 'history:public', 'content:packs:standing']

/** Is this pool listed here? The floor answers without an index read — the
 *  addresses every follower asks stay on the hot path; anything else is
 *  listed only while an operator's signed index declares it. */
async function listedPool(env, sig, read = indexReader(env)) {
  if ((await Promise.all(HOST_LISTING_FLOOR.map(poolAddress))).includes(sig)) return true
  if ((await Promise.all(PRIVATE_POOL_MEANINGS.map(poolAddress))).includes(sig)) return false
  return (await declaredListing(env, read)).has(sig)
}
const ROUTE_MARKER_RE = /^\d{8}$/
// A business-card template (themes:card) is its theme JSON and an optional
// default picture — hive: hypercomb-essentials/src/sharing/card-template-offering.ts.
const PUBLIC_LEAF_MEANINGS = new Set(['themes:text', 'themes:card'])

/** An optional signed public switch, keyed by a creation's stable location.
 *  The ordinary meaning pool stays private: only these selected locations
 *  enter the public host:offerings projection. */
function validOfferingDeclarations(raw) {
  if (raw === undefined) return true
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false
  return Object.entries(raw).every(([location, offer]) =>
    SIG_RE.test(location) && offer && typeof offer === 'object' && !Array.isArray(offer)
    && typeof offer.meaning === 'string' && offer.meaning.includes(':') && offer.meaning.length <= 160
    && typeof offer.key === 'string' && offer.key.length > 0 && offer.key.length <= 256
    && SIG_RE.test(String(offer.head || ''))
    && typeof offer.title === 'string' && offer.title.trim().length > 0 && offer.title.length <= 120
    && typeof offer.host === 'string' && offer.host.length <= 253
    && offer.host.includes('.') && offer.host.split('.').every(label => DNS_LABEL_RE.test(label)))
}

async function creationLocationMatches(location, offer) {
  return await poolAddress(`${offer.meaning}:${offer.key}`) === location
}

/** A shared bucket must not merge two hosts' equal meaning:key locations.
 *  The URL stays /content/<location>/ on each host; only R2 keys are scoped. */
async function creationBagLocation(host, location) {
  return `locations/${await poolAddress(host.toLowerCase())}/${location}`
}

/** Verify the immediate typed closure before an offering is advertised.
 *  Further references inside arbitrary beehaviors still belong to the
 *  publisher's closure stage; a text theme's layer has no such references. */
async function heldCreationBytes(env, sig, maxBytes = 1_048_576) {
  const object = await env.CONTENT?.get?.(sig)
  if (!object || Number(object.size ?? 0) > maxBytes) return null
  const bytes = new Uint8Array(await object.arrayBuffer())
  return bytes.byteLength <= maxBytes && await sha256Hex(bytes) === sig ? bytes : null
}

async function hasCreationHead(env, offer) {
  if (!PUBLIC_LEAF_MEANINGS.has(offer.meaning)) return false
  const metaBytes = await heldCreationBytes(env, offer.head, 65_536)
  if (!metaBytes) return false
  let meta
  try { meta = JSON.parse(new TextDecoder().decode(metaBytes)) } catch { return false }
  if (!meta || typeof meta !== 'object' || meta.meta !== 1
    || meta.relation !== offer.meaning || !SIG_RE.test(String(meta.layer || ''))
    || ['layer', 'resource', 'dependency', 'bee'].filter(key => meta[key] !== undefined).length !== 1) return false
  const layerBytes = await heldCreationBytes(env, meta.layer)
  if (!layerBytes) return false
  let layer
  try { layer = JSON.parse(new TextDecoder().decode(layerBytes)) } catch { return false }
  if (offer.meaning === 'themes:card') return await cardThemeHeld(env, layer)
  // This first public leaf has no executable reference closure. `source` is
  // only provenance and may name an older revision without being installed.
  return !!layer && typeof layer === 'object' && !Array.isArray(layer)
    && layer.name === 'text-theme'
    && typeof layer.label === 'string' && layer.label.trim().length > 0 && layer.label.length <= 80
    && typeof layer.read === 'string' && layer.read.length > 0
    && typeof layer.code === 'string' && layer.code.length > 0
    && (layer.source === undefined || SIG_RE.test(String(layer.source)))
    && Object.keys(layer).every(key => ['name', 'label', 'read', 'code', 'source'].includes(key))
}
/** A card template's leaf names its closure by signature: the theme (a JSON
 *  object of at most 64 KiB) and, optionally, a default picture (at most
 *  1 MiB). Both must be held here before the template is listed. */
async function cardThemeHeld(env, layer) {
  if (!layer || typeof layer !== 'object' || Array.isArray(layer)
    || layer.name !== 'card-theme'
    || typeof layer.label !== 'string' || layer.label.trim().length === 0 || layer.label.length > 80
    || !SIG_RE.test(String(layer.theme || ''))
    || (layer.picture !== undefined && !SIG_RE.test(String(layer.picture)))
    || (layer.source !== undefined && !SIG_RE.test(String(layer.source)))
    || !Object.keys(layer).every(key => ['name', 'label', 'theme', 'picture', 'source'].includes(key))) return false
  const themeBytes = await heldCreationBytes(env, layer.theme, 65_536)
  if (!themeBytes) return false
  let theme
  try { theme = JSON.parse(new TextDecoder().decode(themeBytes)) } catch { return false }
  if (!theme || typeof theme !== 'object' || Array.isArray(theme)) return false
  return layer.picture === undefined || !!await heldCreationBytes(env, layer.picture)
}

function creationMember(pubkey, location, offer) {
  return { kind: 'host:creation', meaning: offer.meaning, key: offer.key,
    location, pubkey, title: offer.title, host: offer.host }
}

async function retainCreationMember(env, pubkey, location, offer) {
  if (!env.CONTENT?.put || !env.CONTENT?.get) return false
  const bytes = new TextEncoder().encode(JSON.stringify(creationMember(pubkey, location, offer)))
  const name = await sha256Hex(bytes)
  const key = `${await poolAddress(HOST_OFFERINGS_MEANING)}/${name}`
  const existing = await env.CONTENT.get(key)
  if (existing) return await sha256Hex(new Uint8Array(await existing.arrayBuffer())) === name
  const written = await env.CONTENT.put(key, bytes, {
    onlyIf: new Headers({ 'If-None-Match': '*' }),
    httpMetadata: { contentType: 'application/json; charset=utf-8' },
  })
  if (written !== null) return true
  const raced = await env.CONTENT.get(key)
  return !!raced && await sha256Hex(new Uint8Array(await raced.arrayBuffer())) === name
}

/** One location per DNS name. Only a served, signed route may enumerate it;
 *  the ordinary pool route intentionally never lists arbitrary location bags. */
async function routeLocation(env, host) {
  return `${await poolAddress(host.toLowerCase())}/`
}

async function locationMarkers(env, location) {
  if (!env.CONTENT?.list) return null
  const prefix = `${location}/`
  const names = []
  let cursor
  do {
    const page = await env.CONTENT.list({ prefix, cursor, limit: 1000 })
    for (const object of page.objects ?? []) {
      const name = String(object.key ?? '').slice(prefix.length)
      if (ROUTE_MARKER_RE.test(name)) names.push(name)
    }
    cursor = page.truncated ? page.cursor : undefined
  } while (cursor)
  return [...new Set(names)].sort()
}

async function routeMarkers(env, host) {
  return locationMarkers(env, await poolAddress(host.toLowerCase()))
}

/** How long one isolate trusts a location's newest marker. Every page request
 *  gates on it; a write in this isolate drops the entry at once, and another
 *  isolate's write is seen within this window. */
const LOCATION_TTL_MS = 5_000
const newestAt = new Map()
/** How many location bags one request lists at once. The directory used to
 *  walk every plate's bag in a single line — measured on hypercomb.com
 *  2026-10-27, publications.json took 3–6s and the tiles could not draw until
 *  it returned, while one bag was ~100ms. Sixteen keeps that walk wide
 *  without opening a list per plate all at once. */
const LOCATION_READS = 16

/** ONE REQUEST'S BAG READS: at most LOCATION_READS lists at once, and one list
 *  in flight per location, so a directory that asks the same door from several
 *  plates shares the bag read. It lives on the request's reader (indexReader)
 *  and dies with it. It was once per isolate, and a read whose request ended
 *  first never settled: its slot was never given back, and every request that
 *  joined it waited with it — after sixteen, every door page in the isolate
 *  hung until the isolate was recycled (2026-11-02, every *.hypercomb.com door
 *  `canceled` at ~12 s wall and ~10 ms CPU, while the apex answered). */
function locationReads() {
  let active = 0
  const queue = []
  const pending = new Map()
  const gate = (task) => new Promise((resolve, reject) => {
    const start = () => {
      active++
      Promise.resolve().then(task).then(resolve, reject).finally(() => {
        active--
        const next = queue.shift()
        if (next) next()
      })
    }
    if (active < LOCATION_READS) start()
    else queue.push(start)
  })
  return { gate, pending }
}

/** A location's marker names and its newest record — the ANSWER cached per
 *  isolate, a read in flight shared only within `reads`' request. */
async function newestLocation(env, location, reads = locationReads()) {
  const freshEnough = (held) => held && Date.now() - held.at < LOCATION_TTL_MS && held.env === env.CONTENT
  const held = newestAt.get(location)
  if (freshEnough(held)) return held
  const pending = reads.pending.get(location)
  if (pending) return pending
  const promise = reads.gate(async () => {
    const again = newestAt.get(location)
    if (freshEnough(again)) return again
    const names = await locationMarkers(env, location)
    const record = names?.length ? await locationRecord(env, location, names.at(-1)) : null
    const fresh = { names, record, at: Date.now(), env: env.CONTENT }
    newestAt.set(location, fresh)
    return fresh
  })
  reads.pending.set(location, promise)
  try { return await promise }
  finally { if (reads.pending.get(location) === promise) reads.pending.delete(location) }
}

/** One marker's record, or null. Markers are small, immutable JSON. */
async function locationRecord(env, location, name) {
  if (!ROUTE_MARKER_RE.test(name) || !env.CONTENT?.get) return null
  const object = await env.CONTENT.get(`${location}/${name}`)
  if (!object || Number(object.size ?? 0) > 65_536) return null
  const bytes = await object.arrayBuffer()
  if (bytes.byteLength > 65_536) return null
  try {
    const record = JSON.parse(new TextDecoder().decode(bytes))
    return record && typeof record === 'object' && !Array.isArray(record) && SIG_RE.test(String(record.layer)) ? record : null
  } catch { return null }
}

async function locationMarkerHead(env, location, name) {
  const record = await locationRecord(env, location, name)
  return record ? String(record.layer) : null
}

async function routeMarkerHead(env, host, name) {
  return locationMarkerHead(env, await poolAddress(host.toLowerCase()), name)
}

async function putLocationMarker(env, location, name, record) {
  if (!env.CONTENT?.put || !env.CONTENT?.head || !ROUTE_MARKER_RE.test(name) || !SIG_RE.test(String(record?.layer))) return false
  const key = `${location}/${name}`
  // A numbered member is immutable. The conditional R2 put closes the race
  // between two writers that both saw the next number free. There is no
  // transaction with the signed-index KV; reads verify both authorities.
  if (await env.CONTENT.head(key)) return false
  newestAt.delete(location)
  const written = await env.CONTENT.put(key, new TextEncoder().encode(JSON.stringify(record)), {
    onlyIf: new Headers({ 'If-None-Match': '*' }),
    httpMetadata: { contentType: 'application/json; charset=utf-8' },
  })
  return written !== null
}

/** Existing published routes get one absence-only migration marker. Once a
 *  bag exists, a GET never advances it from the index or repairs a mismatch.
 *  The one forward write a GET may make keeps the head exactly where it is: a
 *  newest marker from before doors carried their meta gains a successor with
 *  the SAME head and the meta, so the bag describes its door (data moves
 *  forward; nothing is rewritten or deleted). */
async function currentRouteHead(env, host, signedHead, meta, reads) {
  const location = await poolAddress(host.toLowerCase())
  const { names: markers, record: newest } = await newestLocation(env, location, reads)
  if (!markers) return null
  if (markers.length === 0) {
    if (!SIG_RE.test(String(signedHead))) return null
    if (await putLocationMarker(env, location, '00000000', meta ?? { layer: signedHead })) return signedHead
    // Another first reader may have seeded the same marker. Re-read it;
    // never use this branch to append a changed index head.
    const seeded = await locationMarkers(env, location)
    return seeded?.length ? locationMarkerHead(env, location, seeded.at(-1)) : null
  }
  const latest = newest
  if (!latest) return null
  // A marker from before doors carried their meta is not an authority over
  // the signed index: an older worker passed index writes without advancing
  // bags. Whether it names the signed head or an older one, it gains a
  // successor holding the index's record — a forward commit, nothing
  // rewritten (jwize 2026-09-25: older versions keep working). A marker that
  // DOES carry meta stays the authority: a disagreement there closes the door.
  if (meta && typeof latest.pubkey !== 'string') {
    const next = Number(markers.at(-1)) + 1
    if (Number.isSafeInteger(next) && next <= 99_999_999
      && await putLocationMarker(env, location, String(next).padStart(8, '0'), meta)) return signedHead
    return latest.layer === signedHead ? signedHead : null
  }
  return String(latest.layer)
}

/** Called only after a publisher-authenticated, signed index update. */
async function advanceRouteMeta(env, host, meta) {
  return advanceLocation(env, await poolAddress(host.toLowerCase()), meta)
}

/** Append `record` unless the newest marker already says the same. */
async function advanceLocation(env, location, record) {
  const markers = await locationMarkers(env, location)
  if (!markers) return false
  const latest = markers.at(-1)
  if (latest && sameLocationState(await locationRecord(env, location, latest), record)) return true
  const next = latest ? Number(latest) + 1 : 0
  if (!Number.isSafeInteger(next) || next > 99_999_999) return false
  return putLocationMarker(env, location, String(next).padStart(8, '0'), record)
}

/** A direct bag read is scoped to this route and still gated by its signed
 *  publisher. A caller cannot enumerate private pools by guessing a hash. */
async function serveRouteLocation(request, env, site, member) {
  const host = new URL(request.url).hostname.toLowerCase()
  const read = indexReader(env)
  const approved = site.publishers.find(p => p.primary) || site.publishers[0]
  if (!approved || !await publishedRoot(env, approved, site.lineage, read, host)) {
    return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store', ...CORS } })
  }
  // Head only: the bag lists and serves its newest marker — every marker
  // only where this branch keeps its history public.
  const names = await servedMarkers(env, await routeMarkers(env, host), approved.pubkey, site.lineage)
  if (!names?.length) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store', ...CORS } })
  if (member) {
    if (!names.includes(member)) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store', ...CORS } })
    const object = await env.CONTENT.get(`${await routeLocation(env, host)}${member}`)
    if (!object || !await routeMarkerHead(env, host, member)) {
      return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store', ...CORS } })
    }
    return new Response(request.method === 'HEAD' ? null : object.body, {
      status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=31536000, immutable', ...CORS },
    })
  }
  return new Response(request.method === 'HEAD' ? null : names.join('\n') + '\n', {
    status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...CORS },
  })
}

function selectedHostPublisher(env, host) {
  const site = siteBindings(env)[host]
  return site?.publishers?.find(p => p.primary) || site?.publishers?.[0] || null
}

async function activeCreation(env, host, location, read) {
  const publisher = selectedHostPublisher(env, host)
  if (!publisher) return null
  const index = await read(publisher.pubkey)
  const offer = index?.offerings?.[location]
  if (!offer || offer.host !== host || !PUBLIC_LEAF_MEANINGS.has(offer.meaning)
    || !await creationLocationMatches(location, offer)) return null
  const bag = await creationBagLocation(host, location)
  const markers = await locationMarkers(env, bag)
  if (!markers?.length || await locationMarkerHead(env, bag, markers.at(-1)) !== offer.head) return null
  if (!await hasCreationHead(env, offer)) return null
  return { offer, publisher, markers, bag }
}

/** A declared creation alone opens its location bag on the selected host.
 *  Withdrawn declarations stop enumeration; named immutable bytes remain on
 *  the flat heap. Unknown hashes continue to their normal route. */
async function serveCreationLocation(request, env, host, location, member) {
  const publisher = selectedHostPublisher(env, host)
  if (!publisher) return null
  const read = indexReader(env)
  const index = await read(publisher.pubkey)
  if (!index?.offerings?.[location] || index.offerings[location].host !== host) return null
  const headers = { 'Cache-Control': 'no-store', ...CORS }
  const current = await activeCreation(env, host, location, read)
  if (!current) return new Response(null, { status: 404, headers })
  // Head only: the creation's newest marker alone.
  current.markers = await servedMarkers(env, current.markers)
  if (member) {
    if (!current.markers.includes(member)) return new Response(null, { status: 404, headers })
    const object = await env.CONTENT.get(`${current.bag}/${member}`)
    if (!object || !await locationMarkerHead(env, current.bag, member)) return new Response(null, { status: 404, headers })
    return new Response(request.method === 'HEAD' ? null : object.body, {
      status: 200, headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=31536000, immutable' },
    })
  }
  return new Response(request.method === 'HEAD' ? null : current.markers.join('\n') + '\n', {
    status: 200, headers: { ...headers, 'Content-Type': 'text/plain; charset=utf-8' },
  })
}

/** The public pool discovers open locations in this domain. The location's
 *  sigbag is the revision history; offering members are not root history. */
async function offeredMembers(request, env) {
  const url = new URL(request.url)
  const unaddressed = await bindingsEnv(env)
  const read = indexReader(unaddressed)
  // A DOOR MAY BE ITS PUBLISHER'S OWN ADDRESS (zonePlaces), which outranks the
  // label rule: meetups.<zone> signed as `work/meetups` opens on that branch,
  // not on `meetups`. The offer names the lineage the door really opens on —
  // the label's lineage has another head, and a reader that checks the door's
  // marker against the signed index (host-offerings.ts) dropped the row.
  const addresses = await allAddresses(unaddressed, read)
  const scoped = withAddresses(unaddressed, addresses)
  // The card at host.<zone> (HOST_DOOR_LABEL) lists what its zone offers —
  // it is where the card lives once the apex opens on a creation.
  const named = resolveSite(scoped, url.hostname)
  const host = named.hostDoor ? named.zone : url.hostname.toLowerCase()
  const bindings = siteBindings(scoped)
  const zones = wildcardZones(bindings)
  const portal = bindings[host]?.frontDoor === true || zones.includes(host)
  const offered = new Map()
  const add = async (door, site) => {
    if (site.frontDoor) return
    const publisher = site.publishers?.find(p => p.primary) || site.publishers?.[0]
    if (publisher) {
      // Membership names a stable location. Its signed route authorization
      // can be projected without walking every location bag; the member's
      // reader and the route itself verify the bag's current marker.
      const index = await read(publisher.pubkey)
      if (!SIG_RE.test(String(index?.roots?.[site.lineage] || '').toLowerCase())
        || !opensOn(index, site.lineage, door, scoped)) return
      const key = `${publisher.pubkey}:${site.lineage}:${door}`
      if (!offered.has(key)) offered.set(key, {
        kind: 'host:offering', title: site.title, route: `${url.protocol}//${door}/`,
        lineage: site.lineage, pubkey: publisher.pubkey,
        location: await poolAddress(door),
      })
    }
  }
  for (const [door, site] of Object.entries(bindings)) {
    if (!site.routed || (portal ? !withinZone(door, host) : door !== host)) continue
    await add(door, site)
  }
  if (portal && zones.includes(host)) {
    for (const publisher of bindings[host]?.publishers ?? []) {
      const index = await read(publisher.pubkey)
      if (!index) continue
      for (const [lineage, head] of Object.entries(index.roots)) {
        if (lineage === bindings[host].lineage) continue
        if (!DNS_LABEL_RE.test(lineage) || !SIG_RE.test(String(head || '').toLowerCase())) continue
        const door = `${lineage}.${host}`
        const resolved = resolveSite(scoped, door)
        if (resolved.implicit && resolved.site?.lineage === lineage) await add(door, resolved.site)
      }
    }
    // The zone's own addresses: each is a door its publisher signed onto one
    // branch, at any depth. The zone root's own address is the apex opening on
    // a creation, which is the front door and not an offer of its own.
    for (const [door, site] of addresses) {
      if (door !== host && withinZone(door, host)) await add(door, site)
    }
  } else if (!bindings[host]) {
    const resolved = resolveSite(scoped, host)
    if ((resolved.implicit || resolved.address) && resolved.site) await add(host, resolved.site)
  }
  const publisher = selectedHostPublisher(scoped, host)
  if (publisher) {
    const index = await read(publisher.pubkey)
    for (const [location, offer] of Object.entries(index?.offerings ?? {})) {
      if (offer.host !== host || !await activeCreation(scoped, host, location, read)) continue
      offered.set(`creation:${publisher.pubkey}:${location}`, creationMember(publisher.pubkey, location, offer))
    }
  }
  const encoder = new TextEncoder()
  const members = []
  for (const record of offered.values()) {
    const bytes = encoder.encode(JSON.stringify(record))
    const name = await sha256Hex(bytes)
    members.push({ name, bytes })
  }
  return members.sort((a, b) => a.name.localeCompare(b.name))
}

/** The signed index may publish many kinds of roots. Only route names the
 *  operator actually serves, with this key selected as publisher, get a
 *  location marker — the door's meta record (locationMeta), by host.
 *  Private and package pools never pass this route test. */
async function routeMetaForIndex(env, pubkey, evt) {
  const unaddressed = await bindingsEnv(env)
  const read = indexReader(unaddressed)
  const addresses = await allAddresses(unaddressed, read)
  const scoped = withAddresses(unaddressed, addresses)
  const bindings = siteBindings(scoped)
  const zones = wildcardZones(bindings)
  const index = { ...JSON.parse(evt.content), createdAt: Number(evt.created_at || 0) }
  const found = new Map()
  // Own addresses this key holds: the door's bag is sign(<host>), as for any name.
  for (const [host, site] of addresses) {
    if (site.publishers[0]?.pubkey !== pubkey) continue
    const head = String(index.roots?.[site.lineage] || '').toLowerCase()
    if (SIG_RE.test(head) && opensOn(index, site.lineage, host, scoped)) found.set(host, locationMeta(site, pubkey, head, index))
  }
  // Root places this key holds: the bag is sign(<zone>/<lineage>).
  for (const zone of zones) {
    for (const [lineage, place] of (await zonePlaces(scoped, zone, read)).roots) {
      if (place.publisher.pubkey !== pubkey) continue
      const head = String(index.roots?.[lineage] || '').toLowerCase()
      if (SIG_RE.test(head) && opensOn(index, lineage, zone, scoped)) {
        found.set(rootPlaceKey(zone, lineage), locationMeta({ lineage, title: lineage.split('/').at(-1) }, pubkey, head, index))
      }
    }
  }
  for (const [host, site] of Object.entries(bindings)) {
    if (!site.routed || site.frontDoor) continue
    const selected = site.publishers.find(p => p.primary) || site.publishers[0]
    const head = String(index.roots[site.lineage] || '').toLowerCase()
    if (selected?.pubkey === pubkey && SIG_RE.test(head) && opensOn(index, site.lineage, host, scoped)) {
      found.set(host, locationMeta(site, pubkey, head, index))
    }
  }
  for (const zone of zones) {
    const selected = bindings[zone].publishers.find(p => p.primary) || bindings[zone].publishers[0]
    if (selected?.pubkey !== pubkey) continue
    for (const [lineage, rawHead] of Object.entries(index.roots)) {
      // A nested lineage of DNS labels is a deep name, leaf first
      // (attachDeepNames): its door's bag is advanced like a one-label
      // place's. Left out, a bag a door wrote once named that day's head
      // forever, and a disagreeing bag closes the door (2026-11-26: four
      // jwize.com deep names answered "nothing published" for weeks).
      const segments = lineage.split('/')
      if (!segments.every((label) => DNS_LABEL_RE.test(label)) || lineage === 'content') continue
      const head = String(rawHead || '').toLowerCase()
      const host = `${[...segments].reverse().join('.')}.${zone}`
      if (host.length > 253) continue
      const resolved = resolveSite(scoped, host)
      if (SIG_RE.test(head) && resolved.implicit && resolved.site?.lineage === lineage
        && opensOn(index, lineage, host, scoped)) found.set(host, locationMeta(resolved.site, pubkey, head, index))
    }
  }
  return found
}

// Each door's bag is its own location, so the doors advance side by side, a
// few at a time: one after another, a 126-root index across four zones ran
// past the eight seconds a hive gives the write (2026-11-26), and the doors
// last in line missed that publish. Every door is tried; any one that could
// not move makes the answer false, as before.
const ROUTE_ADVANCE_WIDTH = 8

async function advancePublishedLocations(env, pubkey, evt) {
  const routes = [...await routeMetaForIndex(env, pubkey, evt)]
  let moved = true
  for (let i = 0; i < routes.length; i += ROUTE_ADVANCE_WIDTH) {
    const answers = await Promise.all(routes.slice(i, i + ROUTE_ADVANCE_WIDTH)
      .map(([host, meta]) => advanceRouteMeta(env, host, meta).catch(() => false)))
    if (answers.includes(false)) moved = false
  }
  if (!moved) return false
  const scoped = await bindingsEnv(env)
  const { offerings = {} } = JSON.parse(evt.content)
  for (const [location, offer] of Object.entries(offerings)) {
    if (selectedHostPublisher(scoped, offer.host)?.pubkey !== pubkey) continue
    if (!PUBLIC_LEAF_MEANINGS.has(offer.meaning)) continue
    if (!await hasCreationHead(env, offer)
      || !await retainCreationMember(env, pubkey, location, offer)
      || !await advanceLocation(env, await creationBagLocation(offer.host, location), { layer: offer.head })) return false
  }
  return true
}

async function serveOfferingsPool(request, env, member) {
  const headers = { 'Cache-Control': member ? 'public, max-age=31536000, immutable' : 'no-store', ...CORS }
  if (member) {
    let found = null
    if (env.CONTENT?.get) {
      const held = await env.CONTENT.get(`${await poolAddress(HOST_OFFERINGS_MEANING)}/${member}`)
      if (held) {
        const bytes = new Uint8Array(await held.arrayBuffer())
        if (await sha256Hex(bytes) === member) found = { name: member, bytes }
      }
    }
    if (!found) found = (await offeredMembers(request, env)).find(row => row.name === member)
    return found
      ? new Response(request.method === 'HEAD' ? null : found.bytes, { status: 200, headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' } })
      : new Response(null, { status: 404, headers })
  }
  const members = await offeredMembers(request, env)
  return members.length
    ? new Response(request.method === 'HEAD' ? null : members.map(row => row.name).join('\n') + '\n', { status: 200, headers: { ...headers, 'Content-Type': 'text/plain; charset=utf-8' } })
    : new Response(null, { status: 404, headers })
}

async function servePoolListing(request, env, sig, ctx) {
  const headers = { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...CORS }
  // AN ENTRY POOL is listed to whoever names its opener and its end beside the
  // address (serveEntryListing). Without `by`, or for a pool this host does not
  // know, nothing below changes.
  if (new URL(request.url).searchParams.has('by')) {
    const entries = await serveEntryListing(request, env, sig, ctx)
    if (entries) return entries
  }
  const listed = await listedPool(env, sig)
  // A MEETING'S LIST gathers what the network's other doors hold first.
  if (!listed && await isRsvpPool(env, sig)) await pickUpClaims(env, sig)
  // A ROOM POOL is listed to whoever asks its address — its members only.
  if (!listed && await isRoomPool(env, sig)) {
    const names = await roomMemberNames(env, sig)
    names.sort()
    return new Response(request.method === 'HEAD' ? null : (names.length ? names.join('\n') + '\n' : ''), { status: 200, headers })
  }
  // A DERIVATION'S ATTESTATION POOL is listed to whoever asks its address —
  // the attesters' keys; each one's word is read from their own index. So is
  // A NAME'S PICTURE POOL (its publishers' keys, read the same way). So is
  // A PAGE'S CONTRIBUTION POOL (its contributors' keys, read the same way). So is
  // AN ITEM'S DETAILS POOL (its speakers' keys, read the same way). So is
  // A NEED'S LIST POOL (its offerers' keys, read the same way). So is
  // A MEANING'S OFFERED POOL (its publishers' keys, read the same way). So is
  // an EVENT'S RSVP POOL an organizer opened here, empty or not. So is A
  // PACKAGE ROOT'S ASSESSMENT POOL (the assessors' keys, read the same way). So is
  // A SUBJECT'S SAFETY CLAIM POOL (the claimers' keys, read the same way).
  if (!listed && !await isAttestPool(env, sig) && !await isPicturePool(env, sig) && !await isPagePool(env, sig) && !await isDetailsPool(env, sig) && !await isListPool(env, sig) && !await isOfferedPool(env, sig) && !await isRsvpPool(env, sig) && !await isAssessPool(env, sig) && !await isSafetyPool(env, sig)) {
    // `?held` (2026-11-09): every word, name and record is an address a hive
    // derives and asks of every host it follows, so "no pool here" is the
    // common answer — asked with the flag it is a quiet 204, the same flag
    // and the same meaning as a sig that is not held.
    if (new URL(request.url).searchParams.has('held')) {
      return new Response(null, { status: 204, headers: { ...CORS, 'Cache-Control': 'no-store', 'X-Reason': 'no pool at this address' } })
    }
    return new Response(request.method === 'HEAD' ? null : 'no pool at this address\n', {
      status: 404, headers: { ...headers, 'X-Reason': 'no pool at this address' },
    })
  }
  // THE CALENDAR picks up what the community lists before it answers.
  if (listed && sig === await poolAddress(EVENTS_POOL_MEANING)) await pickUpEvents(env)
  // AN OFFERED POOL AN OPERATOR LISTED carries what the followed zones offer of it first.
  // The floor answers without an index read, so it is never asked this.
  if (listed && !(await Promise.all(HOST_LISTING_FLOOR.map(poolAddress))).includes(sig)) {
    const carriedKey = (await carriedPools(env)).get(sig)
    if (carriedKey) await pickUpOffered(env, carriedKey)
  }
  const prefix = `${sig}/`
  const names = []
  if (env.CONTENT?.list) {
    let cursor
    do {
      const page = await env.CONTENT.list({ prefix, cursor, limit: 1000 })
      for (const obj of page.objects ?? []) {
        const name = String(obj.key ?? '').slice(prefix.length)
        if (name && !name.includes('/')) names.push(name)
      }
      cursor = page.truncated ? page.cursor : undefined
    } while (cursor)
  }
  // A PUBLIC POOL WITH NOTHING IN IT IS AN EMPTY LISTING, not a 404. Every
  // client derives these addresses and asks every door it follows, so a door
  // that publishes nothing is asked all the time — and a browser prints every
  // 404 to the console whatever the page does with it. An empty set is the
  // true answer and a quiet one (hypercomb.io, Update all, 2026-09-25).
  names.sort()
  const listing = names.length ? names.join('\n') + '\n' : ''
  return new Response(request.method === 'HEAD' ? null : listing, { status: 200, headers })
}

/** The shim host card, fetched from its static origin and answered as this
 *  domain's own page. Same path, same query; the origin is configuration. */
async function serveFrontDoor(request, env) {
  const origin = String(env.HOST_DOOR_ORIGIN || '').replace(/\/+$/, '')
  if (!origin.startsWith('https://')) return text(503, 'front door is not configured')
  const url = new URL(request.url)
  const upstream = await fetch(origin + url.pathname + url.search, {
    method: request.method,
    headers: { accept: request.headers.get('accept') || '*/*' },
  })
  const headers = new Headers(upstream.headers)
  headers.set('Access-Control-Allow-Origin', '*')
  // THE CARD NAMES ITS HOST in the HTML a link preview reads, exactly as the
  // shim names the tab once it runs (welcome.ts frontDoorOf): the staged
  // welcome's title, else the host's own name — never the shell's.
  if (upstream.status === 200 && String(upstream.headers.get('content-type') || '').includes('text/html')) {
    const html = await upstream.text()
    const at = html.indexOf('</head>')
    if (at < 0) return new Response(request.method === 'HEAD' ? null : html, { status: 200, headers })
    const host = url.hostname.toLowerCase()
    const named = host.startsWith('host.') && host.slice(5).includes('.') ? host.slice(5) : host
    // The zone's card from its pool (welcomeCard); a static welcome.json only
    // where no publisher has signed one — the file a plain host still stages.
    const signed = await welcomeCard(env, named)
    // A card that carries only a room keeps the staged file's name around it.
    const staged = signed && (signed.title || signed.tagline) ? null
      : await fetch(`${origin}/welcome.json`, { headers: { accept: 'application/json' } })
        .then((r) => r.ok && String(r.headers.get('content-type') || '').includes('json') ? r.json() : null)
        .catch(() => null)
    const card = signed && !signed.title && !signed.tagline && staged && typeof staged === 'object'
      ? { title: String(staged.title ?? ''), tagline: String(staged.tagline ?? ''), links: Array.isArray(staged.links) ? staged.links.slice(0, 12) : [], swarm: signed.swarm }
      : signed
    const welcome = card ?? staged
    const name = String(welcome?.title || '').trim().slice(0, 60) || named
    const tagline = String(welcome?.tagline || '').trim().slice(0, 400) || FRONT_DOOR_TAGLINE
    headers.delete('Content-Length')
    headers.delete('Content-Encoding')
    const body = html.slice(0, at).replace(/<title>[^<]*<\/title>/, () => `<title>${htmlText(name)}</title>`)
      + shareHead(name, request, '/', tagline) + (card ? doorScript(card, 'hc-welcome') : '') + html.slice(at)
    return new Response(request.method === 'HEAD' ? null : body, { status: 200, headers })
  }
  return new Response(request.method === 'HEAD' ? null : upstream.body, { status: upstream.status, headers })
}

/** A ZONE'S CARD IS A POOL OF MEANING, not a file on an origin (jwize
 *  2026-10-07: "it is extensible if it uses pools, otherwise it is not").
 *  Every zone this worker fronts shares one shim origin, so a staged
 *  welcome.json could only ever name all of them at once. The card is an atom
 *  on the heap — `{ title, tagline, links }` — that a publisher of the zone
 *  names in their signed index as `welcome:<zone>`; every card ever named
 *  joins the pool sign('welcome:<zone>') (noteSharedPools), so the history
 *  only grows and replicates like any pool. The CURRENT card is the one the
 *  zone's own publishers sign now: the primary first, then the rest. */
const WELCOME_KEY_RE = /^welcome:[a-z0-9.-]+$/
// A CARD MAY CARRY ITS ZONE'S ROOM (jwize 2026-10-24, `room host <domain>`): a
// sealed swarm link the front door draws as "Join the swarm" at its top. Only
// that one shape passes (host-welcome.ts WELCOME_SWARM_RE, shim welcome.ts):
// an https page and a #swarm=<sig>@<host>~<key> fragment, nothing else.
const WELCOME_SWARM_RE = /^https:\/\/[a-z0-9.-]+(?::\d{1,5})?\/#swarm=[0-9a-f]{64}@[a-z0-9.:[\]-]+~[A-Za-z0-9_-]{43}$/
async function welcomeCard(env, zone) {
  const binding = siteBindings(env)[zone]
  const publishers = [...(binding?.publishers ?? [])].sort((a, b) => Number(b.primary) - Number(a.primary))
  const read = indexReader(env)
  // The NAME and the ROOM are taken apart. The ROOM is the first card's —
  // the first publisher in order who signs a card at all, even an empty one
  // (`room host off` on a card that only carried a room), decides whether the
  // page shows a room, so a later publisher can never put one on a page whose
  // first publisher shows none. An index or a card that could not be read, or
  // an index held that does not verify, is not no card: it decides no room,
  // and only its name falls through. The NAME is the
  // first card that gives one, so a card that only carries a room never takes
  // the name.
  let named = null
  let swarm = null
  for (const publisher of publishers) {
    if (named && swarm !== null) break
    let index = null
    let unread = false
    try { index = await read(publisher.pubkey) } catch { unread = true }
    if (!index) {
      // Held but not verifying is not "no index" either.
      const held = !unread && !read.failed.has(publisher.pubkey) && await read.raw(publisher.pubkey).catch(() => null)
      if ((unread || read.failed.has(publisher.pubkey) || held) && swarm === null) swarm = ''
      continue
    }
    const cardSig = String(index.roots?.[`welcome:${zone}`] || '').toLowerCase()
    if (!SIG_RE.test(cardSig)) continue
    const record = await heapRecord(env, cardSig)
    if (!record || typeof record !== 'object') {
      if (swarm === null) swarm = ''
      continue
    }
    const title = String(record.title ?? '').trim().slice(0, 60)
    const tagline = String(record.tagline ?? '').trim().slice(0, 400)
    const room = typeof record.swarm === 'string' && WELCOME_SWARM_RE.test(record.swarm) ? record.swarm : ''
    if (swarm === null) swarm = room
    // Links ride as data; the shim keeps only what it would stage (welcome.ts parseWelcome).
    if (!named && (title || tagline)) named = { title, tagline, links: Array.isArray(record.links) ? record.links.slice(0, 12) : [] }
  }
  if (!named && !swarm) return null
  return { ...(named ?? { title: '', tagline: '', links: [] }), ...(swarm ? { swarm } : {}) }
}

/** The shim card's own sentence when a host stages none (welcome.ts DEFAULT_TAGLINE). */
const FRONT_DOOR_TAGLINE = 'Discover creations, inspect their source, and choose what to carry into your hive.'

// Some byte mirrors also welcome people. This is a read-side shell on the
// same hostname, not a SITE_BINDINGS entry: the mirror's signed PUT, hive and
// content routes must keep working exactly as before.
function servesHostDoor(env, hostname) {
  return String(env.HOST_DOOR_HOSTS || '').split(/[\s,]+/)
    .some(host => host && host.toLowerCase() === hostname.toLowerCase())
}

// AN ORIGIN HOST keeps the site it already has (jwize 2026-10-07: "route the
// apex through the worker"). hypercomb.com's pages — the host card, /tour/,
// /downloads/, /welcome.json, and the package pool under /content/ that a fresh
// install finds first — stay on their own origin behind the zone's DNS record,
// and this worker becomes the zone root's WRITE FACE. On a host named here the
// worker answers every write, the reads that give back what the hive writes
// (the heap, the signed index) and the machine JSON nobody else serves, and
// hands every other read to that origin unchanged. THE PACKAGE POOL's listing
// `/<sign('host:packages')>/` is the origin's on purpose: the package pool is
// there, and an empty listing here would stop the install's walk before it
// ever asked /content/. (The package under /content/ is the heap's first once
// it holds it — originHostRead.) Every OTHER pool is answered at its address
// like on any door (originPoolListing): what the hive writes here, it reads
// back here.
// The hand-off is fetch(request), which reaches the origin only from a ZONE
// ROUTE — on a custom domain this worker IS the origin and would call itself —
// so the list is the deploy var alone, never a binding or a signed record.
const ORIGIN_OWNED_BY_WORKER = /^\/(?:(?:@resource\/)?[0-9a-f]{64}(?:\/[^/]+)?|hive\/[0-9a-f]{64}|publications\.json|trials\.json|i18n\/[^/]+\.json|\.well-known\/nostr\.json|grant|upload|claim\/[^/]+)$/

function servesOrigin(env, hostname) {
  return String(env.ORIGIN_HOSTS || '').split(/[\s,]+/)
    .some(host => host && host.toLowerCase() === String(hostname || '').toLowerCase())
}

// A POOL AT ITS ADDRESS, ON AN ORIGIN HOST (2026-11-13). Every `/<pool>/` used
// to go to the origin, whose site answers a path it does not hold with its
// page — so the zone root, the one host a fresh hive knows, read as "does not
// answer" for every pool of meaning: a declared one, a name's picture and
// list pools, a page's contributions, an event's list. The keys were written
// to this heap by the index writes this same host took, and could not be read
// back at the address every hive derives.
//
// So the worker answers a pool here as it does on every other door, with two
// things kept as they were:
//   · the package pool stays the origin's, untouched (null: the caller hands
//     the request on exactly as before);
//   · a pool the worker does not list is still the origin's to answer, if it
//     has a listing of its own there. Its PAGE is not one: that is the site
//     answering a path it does not hold, and it stays "no pool at this
//     address" — 204 asked with `?held`, 404 without.
async function originPoolListing(request, env, sig, ctx) {
  if (sig === await poolAddress(HOST_PACKAGES_MEANING)) return null
  // THE OFFERING POOL IS A PROJECTION, never stored keys (offeredMembers): what
  // the zone's publishers signed open here. The heap's listing of that address
  // is empty, so the zone root — the one host a hive that references the
  // domain asks — said it published nothing while every door under it listed
  // itself. Its members were always the worker's (ORIGIN_OWNED_BY_WORKER).
  if (sig === await poolAddress(HOST_OFFERINGS_MEANING)) return serveOfferingsPool(request, env)
  const mine = await servePoolListing(request, env, sig, ctx)
  if (mine.status === 200) return mine
  const theirs = await fetch(request)
  if (theirs.ok && !String(theirs.headers.get('content-type') || '').includes('text/html')) return theirs
  return mine
}

// AN ORIGIN HOST'S PACKAGE, FROM THE HEAP (jwize 2026-10-11: "make each
// publish leave hypercomb.com current"). A publish moves the signed index here
// the moment it stamps, but the package lived only in the origin's staged copy,
// which moves only when someone redeploys the origin — so a cold install, and
// every Update all, kept being offered the previous package. Two reads are now
// the heap's first; whenever it cannot answer one, it goes to the origin
// exactly as it did before:
//   /content/<sig>                    the heap's bytes; a miss is the origin's.
//                                     Never the farm: only a bare /<sig> read
//                                     fills the heap, so the root lands only
//                                     when the replication puts it there.
//   /content/<sign('host:packages')>/ and its 8-digit members — only on a host
//                                     whose binding names the channel it
//                                     installs (`installs`): DERIVED from the
//                                     primary publisher's verified index, the
//                                     one root `install:<installs>` names, and
//                                     only once the heap holds that root's
//                                     WHOLE package (heapHoldsPackage) — the
//                                     worker checks it and never trusts the
//                                     order anyone pulled files in. Complete
//                                     or absent: a heap holding the root but
//                                     not every file under it leaves the
//                                     origin's pool answering. The publish
//                                     pulls the package BEFORE it stamps
//                                     (hypercomb-essentials/scripts/
//                                     replicate-public-host.ts), so the pool
//                                     moves the moment the stamp does. No
//                                     write can make this pool name a root
//                                     the publisher did not sign.
const ORIGIN_ATOM_RE = /^\/content\/([0-9a-f]{64})$/
const ORIGIN_POOL_RE = /^\/content\/([0-9a-f]{64})\/(?:[0-9]{8})?$/

async function originHostRead(request, env, url, defer) {
  const atom = url.pathname.match(ORIGIN_ATOM_RE)
  if (atom) return originAtom(request, env, atom[1])
  const pool = url.pathname.match(ORIGIN_POOL_RE)
  if (pool && pool[1] === await poolAddress(HOST_PACKAGES_MEANING)) return installedPackage(request, env, url, defer)
  return null
}

/** `/content/<sig>` at an origin host: the heap, else the origin as before. */
async function originAtom(request, env, sig) {
  const dest = String(request.headers.get('sec-fetch-dest') || '').toLowerCase()
  const blob = await serveBlob(request, env, sig)
  if (blob.status === 404) return null
  return dest === 'script' || dest === 'worker' || dest === 'sharedworker' ? asScript(blob) : blob
}

/** The package pool an origin host installs from, when its heap holds the
 *  root the publisher signed — else null, and the origin's own pool answers. */
async function installedPackage(request, env, url, defer) {
  const binding = siteBindings(env)[url.hostname.toLowerCase()]
  const publisher = binding?.publishers?.find((p) => p.primary) || binding?.publishers?.[0]
  if (!binding?.installs || !publisher) return null
  try {
    const root = await signedWholePackage(env, await verifiedIndex(env, publisher.pubkey), binding.installs, defer)
    return root ? await answerPackage(request, url, { root }, binding.installs, env) : null
  } catch { return null }
}

/** The root an index names for a channel, once the heap holds that package
 *  WHOLE, else null. */
async function signedWholePackage(env, index, name, defer) {
  const root = String(index?.roots?.[`install:${name}`] || '').toLowerCase()
  return SIG_RE.test(root) && await heapHoldsPackage(env, root, defer) ? root : null
}

/** A FRONT DOOR'S PACKAGES (jwize 2026-12-09: "save a revision and then use
 *  that revision signature … to start my host's package on jwize.com"). The
 *  domain's page is the host card, and its card opens the newest package this
 *  domain offers under the name `desktop` (hypercomb-shim default-entry.ts),
 *  with the one pinned into the card as the floor. This pool is that offer:
 *  one member per name in the binding's `packages`, each DERIVED from the
 *  primary publisher's signed `install:<name>`, so serving a package under a
 *  name is what changes the domain, and no deploy and no write does.
 *
 *  A member's number is its name's place in the list, so it never moves when
 *  another is missing. A package the heap does not hold whole is left out;
 *  with none held there is no pool here and the door lists as it did before.
 *  The LAST name is the domain's head: what a desk compares with the
 *  publisher's current revision. */
async function frontDoorPackages(request, env, url, marker, defer) {
  const binding = siteBindings(env)[url.hostname.toLowerCase()]
  const publisher = binding?.publishers?.find((p) => p.primary) || binding?.publishers?.[0]
  if (!binding?.packages || !publisher) return null
  let members
  try {
    const index = await verifiedIndex(env, publisher.pubkey)
    // One member asked is one package checked: a cold check reads every layer.
    const roots = await Promise.all(binding.packages.map((name, at) =>
      marker && at !== Number(marker) ? null : signedWholePackage(env, index, name, defer)))
    members = new Map(roots.flatMap((root, at) => root ? [[String(at).padStart(8, '0'), `${root}\n${binding.packages[at]}`]] : []))
  } catch { return null }
  if (!marker && !members.size) return null
  const text = marker ? members.get(marker) : `${[...members.keys()].join('\n')}\n`
  return new Response(request.method === 'HEAD' ? null : text ?? 'not a member\n', {
    status: text === undefined ? 404 : 200,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...CORS },
  })
}

// ── a package's closure, by its signed structure ─────────────────────────────
//
// The Node twin is hypercomb-relay/replicate.js resolvePackageClosure (and the
// runtime's deriveInventory): child layers through `cells`, the bees and
// dependencies a layer declares as exact leaves — never 64-hex text mined from
// anywhere else. Two questions use it: does the heap hold a package WHOLE
// (heapHoldsPackage), and is a signature part of a package a farm may give
// (farmMayCopy).

const PACKAGE_CLOSURE_MAX = 8_192
// Layer reads in flight at once, in a sliding window: a slow read holds back
// only itself (lockstep batches each waited for their slowest).
const PACKAGE_WALK_WIDTH = 6
// Leaf heads in flight at once, started as the walk finds them. The runtime
// queues storage calls past its own connection cap, so this keeps the queue
// full without waiting on a batch.
const PACKAGE_HEAD_WIDTH = 24
// A package found whole is a KEPT VERDICT: a member of this private pool named
// by its root (no listing hands it out, no room write may fill it). It counts
// only under the forget generation its walk began in, and only for
// VERDICT_TRUST_MS — after that it is re-earned, behind the answer when the
// request can wait past it. Neither /forget (which moves the generation BEFORE
// it deletes) nor a delete made around the worker (another deployment on this
// bucket, the dashboard) can leave one standing for longer.
const HOST_WHOLE_MEANING = 'host:whole-packages'
// One object, rewritten by every /forget before its first delete; its R2
// version IS the generation a verdict carries.
const HOST_FORGOTTEN_MEANING = 'host:forgotten'
const VERDICT_TRUST_MS = 6 * 60 * 60 * 1000
// The walking isolate's own memo of a whole package — how long it answers
// without asking storage again.
const PACKAGE_WHOLE_MS = 300_000
const PACKAGE_MEMO_HELD = 16
// Memos per bucket (siteOpen keys its answer on env.CONTENT the same way).
const packageMemos = new WeakMap()
function packageMemo(env) {
  const key = env.CONTENT ?? packageMemos
  let memo = packageMemos.get(key)
  if (!memo) packageMemos.set(key, memo = { whole: new Map(), scopes: new Map(), heads: new Map() })
  return memo
}
function remember(map, key, value) {
  map.delete(key)
  if (map.size >= PACKAGE_MEMO_HELD) map.delete(map.keys().next().value)
  map.set(key, value)
}

const bareSig = (value) => String(value ?? '').trim().toLowerCase().replace(/\.(?:js|json)$/, '')

/** The references that define a package layer, or null for anything else. */
function packageLayerRefs(bytes) {
  let record
  try { record = JSON.parse(new TextDecoder().decode(bytes)) } catch { return null }
  if (!record || typeof record !== 'object' || Array.isArray(record) || typeof record.name !== 'string' || !record.name.trim()) return null
  if (!Array.isArray(record.cells) || !Array.isArray(record.bees) || !Array.isArray(record.dependencies)) return null
  const sigs = (values, cells) => {
    const out = []
    for (const value of values) {
      const sig = bareSig(typeof value === 'string' ? value : (cells || (value && typeof value === 'object')) ? value?.sig : '')
      if (!SIG_RE.test(sig)) return null
      out.push(sig)
    }
    return out
  }
  const layers = sigs(record.cells, true)
  const bees = sigs(record.bees)
  const dependencies = sigs(record.dependencies)
  // A layer may name, in `typescript`, the atom that holds its folder's source
  // as written. The slot is optional and no part of the package, so a value
  // that is not a signature names nothing and never makes the layer anything
  // other than a layer.
  const source = bareSig(typeof record.typescript === 'string' ? record.typescript : '')
  return layers && bees && dependencies
    ? { layers, leaves: [...bees, ...dependencies], typescript: SIG_RE.test(source) ? source : null }
    : null
}

/** Walk `root`'s package, reading each LAYER through `layerBytes` (leaves
 *  are never read): `{ layers, leaves, missing, sources }`, or null when what
 *  was read is not a package, or is too large to be one. `onLeaf` hears each
 *  leaf the moment it is found, once. `sources` are the source atoms the
 *  layers name: hosted beside the package and never installed, so they are
 *  not leaves — not counted, not headed, and a package is whole without them. */
async function walkPackage(root, layerBytes, onLeaf) {
  const layers = new Set([root])
  const leaves = new Set()
  const sources = new Set()
  const missing = []
  const queue = [root]
  let broken = false
  const visit = async (sig) => {
    const bytes = await layerBytes(sig)
    if (broken) return
    if (!bytes) { missing.push(sig); return }
    const refs = packageLayerRefs(bytes)
    if (!refs) { broken = true; return }
    for (const child of refs.layers) {
      if (leaves.has(child)) { broken = true; return }
      if (!layers.has(child)) { layers.add(child); queue.push(child) }
    }
    for (const leaf of refs.leaves) {
      if (layers.has(leaf)) { broken = true; return }
      if (!leaves.has(leaf)) { leaves.add(leaf); onLeaf?.(leaf) }
    }
    if (refs.typescript) sources.add(refs.typescript)
    if (layers.size + leaves.size > PACKAGE_CLOSURE_MAX) broken = true
  }
  const reading = new Set()
  while (!broken && (queue.length || reading.size)) {
    while (!broken && queue.length && reading.size < PACKAGE_WALK_WIDTH) {
      const read = visit(queue.shift()).finally(() => reading.delete(read))
      reading.add(read)
    }
    if (reading.size) await Promise.race(reading)
  }
  if (broken) {
    await Promise.allSettled(reading)
    return null
  }
  return { layers, leaves, missing, sources }
}

/** Heads a stream of signatures through a sliding window. `add` as they are
 *  found; `done()` answers whether every one was held — false at the first
 *  that is not (or whose head failed), without waiting on the rest. `stop()`
 *  ends the stream once the answer is known some other way: nothing queued is
 *  headed, and the few heads in flight just finish. */
function headWindow(env, width) {
  const queue = []
  let active = 0
  let absent = false
  let closed = false
  let answer
  const answered = new Promise((resolve) => { answer = resolve })
  const pump = () => {
    while (!absent && active < width && queue.length) {
      const sig = queue.shift()
      active++
      Promise.resolve()
        .then(() => env.CONTENT.head(sig))
        .then((object) => { if (!object) absent = true }, () => { absent = true })
        .finally(() => { active--; pump() })
    }
    if (absent) answer(false)
    else if (closed && !active && !queue.length) answer(true)
  }
  return {
    add: (sig) => { queue.push(sig); pump() },
    done: () => { closed = true; pump(); return answered },
    stop: () => { absent = true; queue.length = 0; answer(false) },
  }
}

/** A layer's bytes from the heap, or null. */
async function heapLayer(env, sig) {
  const object = await env.CONTENT?.get?.(sig)
  return object ? new Uint8Array(await object.arrayBuffer()) : null
}

/** Does the heap hold `root`'s package WHOLE — every layer, bee and
 *  dependency? Only a whole package may be named by a derived pool. */
async function heapHoldsPackage(env, root, defer) {
  const memo = packageMemo(env).whole
  const seen = memo.get(root)
  if (seen !== undefined && Date.now() - seen < PACKAGE_WHOLE_MS) return true
  // A WALK ONCE EARNED IS KEPT. Every cold isolate used to re-walk the whole
  // package — 66 layers, then ~960 leaf heads, about 72 serial storage round
  // trips — before an origin host would answer a participant's pool read: 12 to
  // 15 s on 7 of 16 reads measured 2026-10-23, 26.8 s of a 63–67 s first
  // install. The verdict is a derivation of the root (its closure is held),
  // kept under the forget generation its walk began in (HOST_WHOLE_MEANING).
  // Absent, or of another generation ⇒ the walk, exactly as before.
  const [verdict, stamp] = await Promise.all([wholeVerdictKey(root), forgottenKey()])
  const [held, earned, forgotten] = await Promise.all([
    env.CONTENT?.head?.(root), env.CONTENT?.head?.(verdict), env.CONTENT?.head?.(stamp),
  ])
  if (!held) return false
  const generation = forgetGenerationOf(forgotten)
  if (earned && earned.customMetadata?.generation === generation) {
    const age = Date.now() - (earned.uploaded?.getTime?.() ?? 0)
    if (age < VERDICT_TRUST_MS) {
      remember(memo, root, Date.now())
      return true
    }
    // Past its trust: still the answer, re-earned behind it — the walk never
    // sits in front of a reader when the request can wait past it. One re-walk
    // per isolate per PACKAGE_WHOLE_MS, not one per request. Past twice its
    // trust (a deferred walk cut off at waitUntil's limit never refreshes it)
    // the reader waits for the walk: a stale verdict is believed 12 h at most.
    if (defer && age < 2 * VERDICT_TRUST_MS) {
      remember(memo, root, Date.now())
      defer(earnWholeVerdict(env, root, verdict, generation, true).catch(() => false))
      return true
    }
  }
  return earnWholeVerdict(env, root, verdict, generation, !!earned)
}

/** Walk `root` and keep (or withdraw) its verdict under `generation`. Leaves
 *  are headed as the walk finds them, and the heads stop the moment the
 *  answer is known otherwise. */
async function earnWholeVerdict(env, root, verdict, generation, had) {
  const heads = headWindow(env, PACKAGE_HEAD_WIDTH)
  let whole = false
  try {
    const walk = await walkPackage(root, (sig) => heapLayer(env, sig), heads.add)
    whole = !!walk && !walk.missing.length && await heads.done()
  } finally {
    if (!whole) heads.stop()
  }
  const memo = packageMemo(env).whole
  if (!whole) {
    memo.delete(root)
    if (had) try { await env.CONTENT?.delete?.(verdict) } catch { /* the generation or the clock retires it */ }
    return false
  }
  remember(memo, root, Date.now())
  try {
    await env.CONTENT?.put?.(verdict, new Uint8Array(0), { customMetadata: { generation } })
  } catch { /* unkept is only slower */ }
  return true
}

const wholeVerdictKey = async (root) => `${await poolAddress(HOST_WHOLE_MEANING)}/${root}`
const forgottenKey = async () => `${await poolAddress(HOST_FORGOTTEN_MEANING)}/00000000`
/** The generation a stamp names: its R2 version, unique to every write. */
const forgetGenerationOf = (stamp) => (stamp ? String(stamp.version ?? stamp.etag ?? 'unversioned') : 'none')

/** Move the forget generation: every verdict kept until now stops counting,
 *  and a walk already in flight keeps the old one. */
async function moveForgetGeneration(env) {
  await env.CONTENT.put(await forgottenKey(), new TextEncoder().encode(crypto.randomUUID()))
}

/** Sweep the verdicts the generation already retired — tidiness, never
 *  correctness: a verdict of an old generation counts for nothing. */
async function clearWholeVerdicts(env) {
  packageMemo(env).whole.clear()
  if (!env.CONTENT?.list || !env.CONTENT?.delete) return
  const prefix = `${await poolAddress(HOST_WHOLE_MEANING)}/`
  let cursor
  do {
    const page = await env.CONTENT.list({ prefix, cursor, limit: 1000 })
    await Promise.all((page?.objects ?? []).map((object) => env.CONTENT.delete(object.key)))
    cursor = page?.truncated ? page.cursor : undefined
  } while (cursor)
}

// ── the sandbox door ─────────────────────────────────────────────────────
//
// A MODULE CHANGE IS TRIED IN PUBLIC BEFORE IT GOES LIVE (documentation/
// module-sandbox.md; jwize 2026-09-22). `module commit` in a hive uploads the
// new package to this heap and stamps `install:try-<change>` in the
// publisher's signed index. `try-<change>.<zone>` is its door: a full hive —
// the participant shell, not the read-only visitor — whose own origin names
// that package, so whoever opens it runs the change, reads its code, and can
// draft on top of it. The origin is the sandbox: its storage is its own and
// touches nobody's hive. Promotion is a pointer move elsewhere; withdrawing
// the key closes the door and leaves every file where it was.
//
// The door answers three things itself, and hands everything else to the
// participant shell (SANDBOX_SHELL_ORIGIN — the deployed web shell):
//   /content/<sign('host:packages')>/          the pool, one member
//   /content/<sign('host:packages')>/00000000  `<root>\n<label>`
//   /content/<sig>                             the package's files, from the heap
//   /content/<sign('transfer:packs')>/<root>   the package's transfer pack, if named
//   /<sign(<door host>)>/000x                  what the door is: who published it, and what
//   /<sign('assess:<root>')>/<pubkey>          who assessed it, re-verified as read
const SANDBOX_LABEL_RE = /^try-[a-z0-9](?:[a-z0-9-]{0,55}[a-z0-9])?$/
const HOST_PACKAGES_MEANING = 'host:packages'
// One member per package, named by its root and holding its transfer pack's
// signature (hypercomb-runtime transfer-pack.ts). The door answers it from the
// publisher's `pack:try-<change>`, so only the publisher's key can move it.
const TRANSFER_PACKS_MEANING = 'transfer:packs'

/** The approved publisher whose signed index names this sandbox, and its root. */
async function sandboxRoot(env, site, selected, read = indexReader(env)) {
  const channel = `install:${site.lineage}`
  const publishers = selected ? site.publishers.filter((p) => p.pubkey === selected) : site.publishers
  for (const publisher of publishers) {
    const index = await read(publisher.pubkey)
    const root = String(index?.roots?.[channel] || '').toLowerCase()
    if (!SIG_RE.test(root)) continue
    // Beside the sandbox, the change as a reader needs it and the host AI's
    // reading of it (essentials module-review.ts) — public, by signature.
    const beside = (key) => { const sig = String(index?.roots?.[key] || '').toLowerCase(); return SIG_RE.test(sig) ? sig : null }
    return { root, pubkey: publisher.pubkey, label: publisher.label || '', publishedAt: index.createdAt, change: beside(`change:${site.lineage}`), review: beside(`review:${site.lineage}`), jev: beside(`jev:${site.lineage}`), pack: beside(`pack:${site.lineage}`) }
  }
  return null
}

/** THE ONE PACKAGE A HOST NAME RUNS, answered as its `host:packages` pool
 *  (one member: the root and its name) and its transfer pack. A door answers
 *  it from `install:try-<change>`; a promoted site from `install:<site>`.
 *  Any other path is not this answer's (null). */
async function answerPackage(request, url, found, lineage, env) {
  const pool = await poolAddress(HOST_PACKAGES_MEANING)
  const plain = { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...CORS }
  const body = (value) => (request.method === 'HEAD' ? null : value)
  if (url.pathname === `/content/${pool}/`) return new Response(body('00000000\n'), { status: 200, headers: plain })
  if (url.pathname === `/content/${pool}/00000000`) return new Response(body(`${found.root}\n${lineage}`), { status: 200, headers: plain })
  if (url.pathname.startsWith(`/content/${pool}/`)) return new Response(body('not a member\n'), { status: 404, headers: plain })
  // THE TRANSFER PACK: a cold visitor asks for it by the root it is installing,
  // so it is answered for the root this name serves and for no other. A hint —
  // a name with none says so, and the visitor installs file by file.
  const packs = await poolAddress(TRANSFER_PACKS_MEANING)
  // The publisher's signed word first, else the note this host's operator left
  // beside the package (essentials scripts/pack-public-host.ts).
  if (url.pathname === `/content/${packs}/${found.root}`) {
    const pack = found.pack || await notedPack(env, packs, found.root)
    if (pack) return new Response(body(pack), { status: 200, headers: plain })
  }
  if (url.pathname.startsWith(`/content/${packs}/`)) return new Response(body('no pack\n'), { status: 404, headers: plain })
  return null
}

/** The transfer pack this host's own `transfer:packs` pool names for a root, where it holds the pack; else null. */
async function notedPack(env, packs, root) {
  try {
    const note = await env?.CONTENT?.get?.(`${packs}/${root}`)
    const sig = note ? new TextDecoder().decode(await note.arrayBuffer()).trim().toLowerCase() : ''
    return SIG_RE.test(sig) && await env.CONTENT.head(sig) ? sig : null
  } catch { return null }
}

/** WHAT A PROMOTED SITE RUNS (jwize 2026-09-24: "try.yoursub.domain.com then
 *  when deployed will be on yoursub.domain.com"). `module promote <change>`
 *  stamps the trial's root as `install:<change>` in the publisher's signed
 *  index, so `<change>.<zone>` runs the package `try-<change>.<zone>` ran —
 *  the same signature, moved by one pointer. Read from the publisher the
 *  site's hive is read from; none stamped ⇒ the visitor engine's own package. */
/** Is this site open, and what package does it run? A page asks fresh and
 *  leaves the answer for its host; the bundled, content-addressed assets the
 *  page then pulls reuse it for SITE_TTL_MS instead of re-reading indexes. */
const openSites = new Map()
async function siteOpen(env, site, read, host, reuse) {
  const key = host.toLowerCase()
  const held = openSites.get(key)
  if (reuse && held && Date.now() - held.at < SITE_TTL_MS && held.content === env.CONTENT && held.hives === env.HIVES?.get) return held
  const open = await anyPublishedRoot(env, site, read, host)
  const promoted = open ? await sitePackage(env, site, read) : null
  const answer = { open, promoted, at: Date.now(), content: env.CONTENT, hives: env.HIVES?.get }
  openSites.set(key, answer)
  return answer
}

/** The shared instance head, from the one bin. Absent, or not a head, is null.
 *  The asset copy is not read here: a page already carries the bundle's own
 *  pointer, and this file is how a newer build is named without a redeploy. */
async function readInstanceHead(env) {
  try {
    const object = await env.CONTENT?.get?.(INSTANCE_HEAD_KEY)
    if (!object?.arrayBuffer) return null
    const text = new TextDecoder().decode(new Uint8Array(await object.arrayBuffer()))
    return parseInstanceHead(text)
  } catch { return null }
}

/** `/head` on every name: the same file, never the page, never cached. */
async function serveInstanceHead(request, env) {
  let parsed = await readInstanceHead(env)
  if (!parsed && env.ASSETS?.fetch) {
    try {
      const url = new URL(request.url)
      url.pathname = INSTANCE_HEAD_PATH
      url.search = ''
      const asset = await env.ASSETS.fetch(new Request(url))
      if (asset.ok) parsed = parseInstanceHead(await asset.text())
      else try { await asset.body?.cancel?.() } catch { /* released */ }
    } catch { parsed = null }
  }
  if (!parsed) return text(404, 'no instance head')
  const body = formatInstanceHead(parsed.package, parsed.derivation)
  return new Response(request.method === 'HEAD' ? null : body, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

/** A `/content/` file the asset store does not hold, from the shared bin.
 *  The name is the key: a signature, or a pool member. Hash-named bytes are
 *  safe to keep; a marker that can be rewritten is not. */
async function serveSharedBin(request, env) {
  const pathname = new URL(request.url).pathname
  if (!pathname.startsWith('/content/')) return null
  const key = pathname.slice('/content/'.length).replace(/\/+$/, '')
  if (!key || !env.CONTENT?.get) return null
  const object = await env.CONTENT.get(key)
  if (!object?.arrayBuffer) return null
  const bytes = new Uint8Array(await object.arrayBuffer())
  const member = key.slice(key.lastIndexOf('/') + 1)
  const heldForever = SIG_RE.test(member) || SIG_RE.test(key)
  const indexPool = await poolAddress('install:index')
  const headers = {
    'Content-Type': key.startsWith(`${indexPool}/`) ? 'application/json; charset=utf-8' : 'application/octet-stream',
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': heldForever ? IMMUTABLE : 'no-store',
    'Access-Control-Allow-Origin': '*',
    'X-Content-Type-Options': 'nosniff',
  }
  return new Response(request.method === 'HEAD' ? null : bytes, { status: 200, headers })
}

/** The head of the package pool this page installs from — the newest
 *  host:packages marker, as ensureInstall would read it: the promoted
 *  package's member, the shared instance head, or the bundle's own. */
async function installPointer(request, env, site, promoted) {
  const pool = await poolAddress(HOST_PACKAGES_MEANING)
  if (promoted) return { pool, marker: '00000000', text: `${promoted.root}\n${site.lineage}` }
  // One head for every name that has not published a package of its own.
  // Rewriting it moves every such subdomain together.
  const shared = await readInstanceHead(env)
  if (shared) return { pool, marker: '00000000', text: `${shared.package}\ninstance` }
  if (!env.ASSETS?.fetch) return null
  // The deployed engine's own pointer is a constant of this worker version —
  // the asset store cannot change under a running isolate — so once read it
  // is kept per asset binding, not read as two serial fetches on every page.
  // Only the ANSWER is kept: a read in flight belongs to the request that
  // started it, and a request that ended takes its reads with it.
  const known = bundledPointers.get(env.ASSETS)
  if (known) return known
  const pointer = await bundledPointer(request, env, pool)
  if (pointer) bundledPointers.set(env.ASSETS, pointer)
  return pointer
}
const bundledPointers = new WeakMap()

async function bundledPointer(request, env, pool) {
  try {
    const url = new URL(request.url)
    url.search = ''
    url.pathname = `/content/${pool}/`
    const listing = await env.ASSETS.fetch(new Request(url))
    if (!listing.ok) return null
    const marker = (await listing.text()).split(/\r?\n/).map((name) => name.trim())
      .filter((name) => ROUTE_MARKER_RE.test(name)).sort().at(-1)
    if (!marker) return null
    url.pathname = `/content/${pool}/${marker}`
    const entry = await env.ASSETS.fetch(new Request(url))
    if (!entry.ok) return null
    const text = await entry.text()
    if (text.includes('<')) return null
    const modified = entry.headers.get('last-modified')
    return { pool, marker, text, ...(modified ? { at: modified } : {}) }
  } catch { return null }
}

async function sitePackage(env, site, read = indexReader(env)) {
  const publisher = site.publishers?.find(p => p.primary) || site.publishers?.[0]
  if (!publisher) return null
  const index = await read(publisher.pubkey)
  const sig = (key) => { const value = String(index?.roots?.[key] || '').toLowerCase(); return SIG_RE.test(value) ? value : null }
  const root = sig(`install:${site.lineage}`)
  if (!root) return null
  // THE OPTIMIZED COPY RUNS, THE READABLE ONE STAYS (jwize 2026-11-13: "the
  // application that runs in the consumers root domain is optimized but they
  // have access to the code files"). The hosts desk's Serve names the minified
  // derivation as `minified:<name>` beside `install:<name>` (essentials
  // host-package.ts). Its root must say it was derived from the root
  // `install:<name>` names now: a copy of an older package is not run. Its
  // transfer pack is not the readable one's, so none is answered for it.
  const minified = await minifiedOf(env, sig(`minified:${site.lineage}`), root)
  return minified ? { root: minified, pack: null, readable: root } : { root, pack: sig(`pack:${site.lineage}`) }
}

/** `sig` when it is a minified root derived from `readable` and this host holds it; else null. */
async function minifiedOf(env, sig, readable) {
  if (!sig || sig === readable || !env?.CONTENT?.get) return null
  try {
    const object = await env.CONTENT.get(sig)
    if (!object?.arrayBuffer) return null
    const layer = JSON.parse(new TextDecoder().decode(await object.arrayBuffer()))
    return layer?.derivedFrom === readable && SIG_RE.test(String(layer?.derivation || '')) ? sig : null
  } catch { return null }
}

async function serveSandbox(request, env, site, zone) {
  const url = new URL(request.url)
  const found = await sandboxRoot(env, site, String(url.searchParams.get('publisher') || '').toLowerCase())
  if (!found) return nothingHere(url.hostname, zone)
  const answered = await answerPackage(request, url, found, site.lineage, env)
  if (answered) return answered
  const plain = { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...CORS }
  const body = (value) => (request.method === 'HEAD' ? null : value)
  const moduleMatch = url.pathname.match(/^\/content\/([0-9a-f]{64})$/)
  if (moduleMatch) return serveModule(request, env, moduleMatch[1])
  if (url.pathname.startsWith('/content/')) return new Response(body('not held\n'), { status: 404, headers: plain })
  return serveSandboxShell(request, env, zone)
}

// ── public assessments (documentation/module-sandbox.md) ─────────────────
//
// ANYONE MAY ASSESS A SANDBOX, under their own key: an assessment is a record
// in the heap (verdict + a note, both by signature) that the assessor names in
// their OWN signed index as `assess:<package root>`. The signature on their
// index is the signature on the assessment. The door lists every assessment
// of its root, so the index write keeps a derived list of who assessed which
// root — never trusted on its own: every listed assessor's index is read and
// re-verified, and one who dropped the key is simply not shown.
const ASSESS_KEY_RE = /^assess:([0-9a-f]{64})$/
const ASSESS_VERDICTS = new Set(['accept', 'refuse', 'unclear'])
const JEV_VERDICTS = new Set(['follows', 'unsure', 'breaks'])
const ASSESSMENTS_SHOWN = 50
// A list of the assessment pools this host holds, so the listing route knows
// one when it is asked its address at the ROOT — as attest:pools does for
// attestations. A shared change is read from the root domain, not from a door
// (documentation/module-sandbox.md, "Retiring the door").
const ASSESS_POOLS_MEANING = 'assess:pools'

async function noteAssessors(env, pubkey, evt) {
  let roots = {}
  try { roots = JSON.parse(evt.content)?.roots ?? {} } catch { return }
  for (const key of Object.keys(roots)) {
    const root = ASSESS_KEY_RE.exec(key)?.[1]
    if (!root) continue
    // A member of the root's pool, named by the assessor's key. Membership
    // only: what they said is read, and re-verified, from their index.
    await addPoolMember(env, `assess:${root}`, pubkey)
    await addPoolMember(env, ASSESS_POOLS_MEANING, await poolAddress(`assess:${root}`))
  }
}

/** Is `sig` the address of a package root's assessment pool this host holds? */
async function isAssessPool(env, sig) {
  if (!SIG_RE.test(sig) || !env.CONTENT?.head) return false
  return !!(await env.CONTENT.head(`${await poolAddress(ASSESS_POOLS_MEANING)}/${sig}`))
}

// ── derivation attestations (documentation/derivations.md) ───────────────
//
// ANYONE MAY ATTEST A DERIVATION, under their own key: they re-derive it (the
// hive's `derive verify` word, or verify-minified-package.mjs) and name what
// they found in their OWN signed index as `attest:<record sig>`. The index
// write keeps one derived list per record — the members of
// sign('attest:<record>'), each named by the attester's key — and a list of
// those lists, sign('attest:pools'), so the listing route knows an
// attestation pool when it is asked its address. Membership only: what each
// attester said is read back, and re-verified, from their own index by
// whoever reads the pool. A key that dropped the entry is simply not counted.
const ATTEST_KEY_RE = /^attest:([0-9a-f]{64})$/
const ATTEST_POOLS_MEANING = 'attest:pools'

async function noteAttesters(env, pubkey, evt) {
  let roots = {}
  try { roots = JSON.parse(evt.content)?.roots ?? {} } catch { return }
  for (const key of Object.keys(roots)) {
    const record = ATTEST_KEY_RE.exec(key)?.[1]
    if (!record) continue
    await addPoolMember(env, `attest:${record}`, pubkey)
    await addPoolMember(env, ATTEST_POOLS_MEANING, await poolAddress(`attest:${record}`))
  }
}

/** Is `sig` the address of a derivation's attestation pool this host holds? */
async function isAttestPool(env, sig) {
  if (!SIG_RE.test(sig) || !env.CONTENT?.head) return false
  return !!(await env.CONTENT.head(`${await poolAddress(ATTEST_POOLS_MEANING)}/${sig}`))
}

// ── safety claims (documentation/community-safety-index.md, step 2) ──────
//
// ANYONE MAY CLAIM SOMETHING ABOUT A SIGNATURE, under their own key: "I read
// these bytes, and they are safe to run sealed", or the flag that they are
// not. The claim is a record in the heap that the claimer names in their OWN
// signed index as `safety:<subject sig>`. The index write keeps one derived
// list per subject, the members of sign('safety:<subject>'), each named by the
// claimer's key, and a list of those lists, sign('safety:pools'), so the
// listing route knows a claim pool when it is asked its address. Membership
// only: this host says who to ask and nothing about what they said. Each
// claimer's word is read back, and re-verified, from their own index by
// whoever reads the pool. A key that dropped the entry is simply not counted.
const SAFETY_KEY_RE = /^safety:([0-9a-f]{64})$/
const SAFETY_POOLS_MEANING = 'safety:pools'

async function noteSafetyClaimers(env, pubkey, evt) {
  let roots = {}
  try { roots = JSON.parse(evt.content)?.roots ?? {} } catch { return }
  for (const key of Object.keys(roots)) {
    const subject = SAFETY_KEY_RE.exec(key)?.[1]
    if (!subject) continue
    await addPoolMember(env, `safety:${subject}`, pubkey)
    await addPoolMember(env, SAFETY_POOLS_MEANING, await poolAddress(`safety:${subject}`))
  }
}

/** Is `sig` the address of a subject's safety claim pool this host holds? */
async function isSafetyPool(env, sig) {
  if (!SIG_RE.test(sig) || !env.CONTENT?.head) return false
  return !!(await env.CONTENT.head(`${await poolAddress(SAFETY_POOLS_MEANING)}/${sig}`))
}

// ── pictures for a name (documentation/pools-across-hosts.md, "What a host adds")
//
// PICTURES TRAVEL ONLY THROUGH HOSTS. A tile's name pool is never listed, so a
// publisher names a picture in their OWN signed index as
// `pictures:<sign(name)>` → the tile's own published layer (the Publish act is
// the only writer). The index write keeps one derived list per name — the
// members of sign('pictures:<sign(name)>'), each named by the publisher's key
// — and a list of those lists, sign('pictures:pools'), so the listing route
// knows a picture pool when it is asked its address. Membership only, exactly
// as attestations: what each publisher offers is read back, and re-verified,
// from their own index by whoever reads the pool.
const PICTURES_KEY_RE = /^pictures:([0-9a-f]{64})$/
const PICTURES_POOLS_MEANING = 'pictures:pools'

async function notePicturePublishers(env, pubkey, evt) {
  let roots = {}
  try { roots = JSON.parse(evt.content)?.roots ?? {} } catch { return }
  for (const key of Object.keys(roots)) {
    const name = PICTURES_KEY_RE.exec(key)?.[1]
    if (!name) continue
    await addPoolMember(env, `pictures:${name}`, pubkey)
    await addPoolMember(env, PICTURES_POOLS_MEANING, await poolAddress(`pictures:${name}`))
  }
}

/** Is `sig` the address of a name's picture pool this host holds? */
async function isPicturePool(env, sig) {
  if (!SIG_RE.test(sig) || !env.CONTENT?.head) return false
  return !!(await env.CONTENT.head(`${await poolAddress(PICTURES_POOLS_MEANING)}/${sig}`))
}

// ── contributions to a page (documentation/page-contributions.md) ──────────
//
// EVERYONE CAN DROP THEIR CONTRIBUTIONS IN POOLS (jwize 2026-11-12). An edit to
// somebody else's page never changes it: the contributor puts the edited page
// here and names it in their OWN signed index as `page:<sig of the page they
// edited>`. The index write keeps one derived list per edited page — the members
// of sign('page:<base>'), each named by the contributor's key — and a list of
// those lists, sign('page:pools'), so the listing route knows a page pool when it
// is asked its address. Membership only, exactly as attestations and pictures:
// what each contributor offers is read back, and re-verified, from their own
// index by whoever reads the pool. A key that dropped the entry is not counted.
const PAGE_KEY_RE = /^page:([0-9a-f]{64})$/
const PAGE_POOLS_MEANING = 'page:pools'

async function notePageContributors(env, pubkey, evt) {
  let roots = {}
  try { roots = JSON.parse(evt.content)?.roots ?? {} } catch { return }
  for (const key of Object.keys(roots)) {
    const base = PAGE_KEY_RE.exec(key)?.[1]
    if (!base) continue
    await addPoolMember(env, `page:${base}`, pubkey)
    await addPoolMember(env, PAGE_POOLS_MEANING, await poolAddress(`page:${base}`))
  }
}

/** Is `sig` the address of a page's contribution pool this host holds? */
async function isPagePool(env, sig) {
  if (!SIG_RE.test(sig) || !env.CONTENT?.head) return false
  return !!(await env.CONTENT.head(`${await poolAddress(PAGE_POOLS_MEANING)}/${sig}`))
}

// ── what is said about an item (documentation/item-details.md) ──────────────
//
// MORE ABOUT ONE ITEM IN A COMMUNITY (jwize 2026-11-18: "using pools so that it
// is a proper extension point like everything"). Anybody says more about a
// published item by putting one record here and naming it in their OWN signed
// index as `details:<sign(publisher key + lineage)>`. The index write keeps one
// derived list per item — the members of sign('details:<item>'), each named by
// the speaker's key — and a list of those lists, sign('details:pools'), so the
// listing route knows a details pool when it is asked its address. Membership
// only, exactly as a page's contributions: each reader re-reads the speaker's
// own index and re-checks the record. A key that dropped the entry says nothing.
const DETAILS_KEY_RE = /^details:([0-9a-f]{64})$/
const DETAILS_POOLS_MEANING = 'details:pools'

async function noteDetailSpeakers(env, pubkey, evt) {
  let roots = {}
  try { roots = JSON.parse(evt.content)?.roots ?? {} } catch { return }
  for (const key of Object.keys(roots)) {
    const item = DETAILS_KEY_RE.exec(key)?.[1]
    if (!item) continue
    await addPoolMember(env, `details:${item}`, pubkey)
    await addPoolMember(env, DETAILS_POOLS_MEANING, await poolAddress(`details:${item}`))
  }
}

/** Is `sig` the address of an item's details pool this host holds? */
async function isDetailsPool(env, sig) {
  if (!SIG_RE.test(sig) || !env.CONTENT?.head) return false
  return !!(await env.CONTENT.head(`${await poolAddress(DETAILS_POOLS_MEANING)}/${sig}`))
}

// ── lists for a need (documentation/need-feeds.md) ──────────────────────────
//
// THE SERVERS FEEDING A NEED (jwize 2026-11-12). A participant offers the values
// a need can take — a list record put here — and names it in their OWN signed
// index as `list:<sign(name)>` → the record's signature. The index write keeps
// one derived list per name — the members of sign('list:<sign(name)>'), each
// named by the offerer's key — and a list of those lists, sign('list:pools'), so
// the listing route knows a list pool when it is asked its address. Membership
// only, exactly as pictures: each reader re-reads the offerer's own index and
// re-validates the record.
const LIST_KEY_RE = /^list:([0-9a-f]{64})$/
const LIST_POOLS_MEANING = 'list:pools'

async function noteListOfferers(env, pubkey, evt) {
  let roots = {}
  try { roots = JSON.parse(evt.content)?.roots ?? {} } catch { return }
  for (const key of Object.keys(roots)) {
    const name = LIST_KEY_RE.exec(key)?.[1]
    if (!name) continue
    await addPoolMember(env, `list:${name}`, pubkey)
    await addPoolMember(env, LIST_POOLS_MEANING, await poolAddress(`list:${name}`))
  }
}

/** Is `sig` the address of a need's list pool this host holds? */
async function isListPool(env, sig) {
  if (!SIG_RE.test(sig) || !env.CONTENT?.head) return false
  return !!(await env.CONTENT.head(`${await poolAddress(LIST_POOLS_MEANING)}/${sig}`))
}

// ── who offers each pool (documentation/pools-guests-and-follower-hosts-plan.md, A3) ──
//
// A participant who publishes a pool of meaning stamps `pool:<meaning>` in their
// OWN signed index (essentials pools/offered-pool.ts). The index write lists the
// key as a member of sign('pool:<meaning>'), and the address among the offered
// pools, sign('pool:pools'), so the listing route serves it. Members are KEYS,
// never rows: a reader still reads each key's own signed index and list, and
// checks every hash. Only the keys whose bytes this host keeps anyway count —
// its people (operators, bound publishers, HOST_FRIENDS) and tenants in good
// standing — never an open grant (decided 2026-12-04, D2). A key whose index no
// longer names a pool, or that stopped counting, leaves that listing; the
// bytes stay.
const OFFERED_KEY_RE = /^pool:([a-z0-9-]+:[a-z0-9:-]+)$/
const OFFERED_POOLS_MEANING = 'pool:pools'

async function offersHere(env, pubkey) {
  if (await isHostPerson(env, pubkey)) return true
  const tenant = await tenantOf(env, pubkey, Math.floor(Date.now() / 1000)).catch(() => null)
  return !!tenant && tenantWrites(tenant.standing)
}

// Some `pool:<family>:<name>` keys are not offered pools (`pool:features:participant`
// names a feature list). When the document a key names is held here and is not a
// list `{ meaning, members }` for that meaning, the key is not listed. A document
// not held yet is given the benefit of the doubt: the reader checks it anyway.
const OFFERED_LIST_SCAN_MAX = 256 * 1024

async function isOfferedList(env, meaning, sig) {
  const object = await env.CONTENT?.get?.(sig).catch(() => null)
  if (!object) return true
  if (typeof object.size === 'number' && object.size > OFFERED_LIST_SCAN_MAX) return false
  try {
    const doc = JSON.parse(new TextDecoder().decode(await object.arrayBuffer()))
    return !!doc && doc.meaning === meaning && Array.isArray(doc.members)
  } catch { return false }
}

async function noteOfferedPools(env, pubkey, evt) {
  let roots = {}
  try { roots = JSON.parse(evt.content)?.roots ?? {} } catch { return }
  const named = new Set()
  for (const [key, value] of Object.entries(roots)) {
    const meaning = OFFERED_KEY_RE.exec(key)?.[1]
    const sig = String(value ?? '').toLowerCase()
    if (meaning && meaning.length <= 160 && SIG_RE.test(sig) && await isOfferedList(env, meaning, sig)) named.add(`pool:${meaning}`)
  }
  const registered = await poolMemberNames(env, OFFERED_POOLS_MEANING)
  if (!named.size && !registered.length) return
  const wanted = new Map()
  if (named.size && await offersHere(env, pubkey)) {
    for (const meaning of named) wanted.set(await poolAddress(meaning), meaning)
  }
  if (env.CONTENT?.delete && env.CONTENT?.head) {
    for (const address of registered) {
      if (wanted.has(address) || !SIG_RE.test(address)) continue
      const key = `${address}/${pubkey}`
      if (await env.CONTENT.head(key)) await env.CONTENT.delete(key)
    }
  }
  for (const [address, meaning] of wanted) {
    // The key's own word here outranks a copy carried from elsewhere: the carried mark goes.
    const held = await env.CONTENT.head?.(`${address}/${pubkey}`)
    if (held?.customMetadata?.carried) await env.CONTENT.put(`${address}/${pubkey}`, new Uint8Array(0))
    else await addPoolMember(env, meaning, pubkey)
    await addPoolMember(env, OFFERED_POOLS_MEANING, address)
  }
}

/** Is `sig` the address of an offered pool's listing this host holds? */
async function isOfferedPool(env, sig) {
  if (!SIG_RE.test(sig) || !env.CONTENT?.head) return false
  return !!(await env.CONTENT.head(`${await poolAddress(OFFERED_POOLS_MEANING)}/${sig}`))
}

// ── a host carries what its people follow (pools-guests-and-follower-hosts-plan.md, Part B) ──
//
// THE STANDING ACT (B1): this host carries a followed zone's pool only after
// one of its people signed `follow:<zone>` (community:hosts, as the meetings
// pickup reads it) AND an operator listed the pool's own key, `pool:<meaning>`,
// in their signed `listed` (`hosts list pool:recipe:entry`). Nothing is carried
// by default, and nothing is pushed to anyone. The followed zone is not asked
// for permission (jwize 2026-12-04): signed bytes can be copied by anyone, and
// whether a carried row is trusted is each reader's requirements.
//
// THE PICKUP (B2), when this host's listing is asked, at most once a minute per
// pool per isolate and bounded in time: for each followed zone, its listing of
// who offers the pool; for each key, its signed index there, verified; the
// list that index names and every member it names, each kept only when it
// hashes to its name. The author's index is held here UNCHANGED (decided D3: a
// host may serve it, never alter it), never over one the key wrote here itself,
// and only over an older carried one. The key joins this host's listing marked
// `carried: <zone>`; on a later pickup a key the zone no longer lists, or whose
// index dropped the pool, leaves it. Bytes stay.
//
// What a member names (its pictures, its closure) is not copied up front
// (B3): each signature a carried member names is noted under
// sign('host:carried') with the zone it came from, and the first read that
// misses it here asks that zone, keeps the bytes when they hash to the name,
// and notes what THEY name in turn. Only a signature a carried row names is
// ever asked for, and only of the zone that row came from: never an open
// read-through. An index signed by another key of the author's key list is
// not carried.
const CARRY_KEYS = 32
const CARRY_MEMBERS = 64
const CARRY_PASS_MEMBERS = 512
const CARRY_LIST_MAX = 64 * 1024
const CARRY_MEMBER_MAX = 256 * 1024
const offeredPickedUp = new WeakMap()
const carriedListings = new WeakMap()
// B3: what a carried atom names, read on first miss from the zone it came from.
const CARRIED_REFS_MEANING = 'host:carried'
const CARRIED_REFS_PER_ATOM = 64
const CARRIED_REF_SCAN_MAX = 256 * 1024
const CARRIED_REF_MAX = 4 * 1024 * 1024
const CARRIED_REF_RE = /[0-9a-f]{64}/g

/** The offered pools an operator listed, by address: address → the listed key, `pool:<meaning>`. */
async function carriedPools(env) {
  const holder = env.HIVES ?? env
  const held = carriedListings.get(holder)
  if (held && Date.now() - held.at < LISTING_TTL_MS) return held.pools
  const pools = new Map()
  const read = indexReader(env)
  for (const pubkey of new Set(siteOperators(env).map(([, operator]) => operator))) {
    const index = await read(pubkey).catch(() => null)
    for (const listed of index?.listed ?? []) {
      const meaning = OFFERED_KEY_RE.exec(String(listed))?.[1]
      if (meaning && meaning.length <= 160) pools.set(await poolAddress(listed), listed)
    }
  }
  carriedListings.set(holder, { at: Date.now(), pools })
  return pools
}

/** A key's signed index as a followed zone serves it, or null unless it is that key's own, verified. */
async function carriedIndexFrom(zone, pubkey) {
  const res = await fetchWithin(`https://${zone}/${await poolAddress(HIVE_INDEXES_MEANING)}/${pubkey}?held`)
  if (!res.ok || res.status === 204) return null
  const bytes = await readCapped(res, HIVE_MAX_BYTES)
  if (!bytes) return null
  let evt
  try { evt = JSON.parse(new TextDecoder().decode(bytes)) } catch { return null }
  if (Number(evt?.kind) !== HIVE_KIND || evt.pubkey !== pubkey) return null
  if (!await verifyEventSig(evt) || !validHiveEventContent(evt)) return null
  return evt
}

/** Hold a carried index: never over one the key wrote here, only over an older carried one. */
async function holdCarriedIndex(env, pubkey, evt, zone) {
  const key = `${await poolAddress(HIVE_INDEXES_MEANING)}/${pubkey}`
  const held = await env.CONTENT.head(key)
  if (held && !held.customMetadata?.picked) return
  if (held) {
    try {
      const prior = JSON.parse(await readHeldIndex(env, pubkey) ?? 'null')
      if (Number(prior?.created_at || 0) >= Number(evt.created_at || 0)) return
    } catch { /* an unreadable carried copy is replaced */ }
  }
  try { await edgeCache()?.delete(await indexCacheKey(pubkey)) } catch { /* the window closes it */ }
  await env.CONTENT.put(key, JSON.stringify(evt), {
    httpMetadata: { contentType: 'application/json; charset=utf-8' },
    customMetadata: { picked: zone },
  })
}

/** Bytes a followed zone serves under `sig`, kept here when they hash to it. True when held after.
 *  With `refs`, what newly kept bytes name is noted for fetch-on-miss (B3). */
async function carryAtom(env, zone, sig, max, refs = false) {
  if (await env.CONTENT.head(sig)) return true
  const res = await fetchWithin(`https://${zone}/${sig}`)
  if (!res.ok) return false
  const bytes = await readCapped(res, max)
  if (!bytes || await sha256Hex(bytes) !== sig) return false
  await env.CONTENT.put(sig, bytes, { customMetadata: { picked: zone } })
  if (refs) await noteCarriedRefs(env, zone, sig, bytes).catch(() => {})
  return true
}

/** Note the signatures carried `bytes` name (not held here yet) as readable from `zone`. */
async function noteCarriedRefs(env, zone, self, bytes) {
  if (bytes.byteLength > CARRIED_REF_SCAN_MAX) return
  const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes)
  if (!/^\s*[{[]/.test(text)) return
  const refs = new Set()
  for (const [ref] of text.toLowerCase().matchAll(CARRIED_REF_RE)) {
    if (ref !== self) refs.add(ref)
    if (refs.size >= CARRIED_REFS_PER_ATOM) break
  }
  const address = await poolAddress(CARRIED_REFS_MEANING)
  for (const ref of refs) {
    if (await env.CONTENT.head(ref)) continue
    const key = `${address}/${ref}`
    if (await env.CONTENT.head(key)) continue
    await env.CONTENT.put(key, new Uint8Array(0), { customMetadata: { picked: zone } })
  }
}

/** A bare signature this bucket lacks that a carried row names: read once from
 *  the zone that row came from, kept when it hashes to its name. True when held after. */
async function readThroughCarried(env, sig) {
  if (!env.CONTENT?.put || !env.CONTENT?.head || typeof fetch !== 'function') return false
  const note = await env.CONTENT.head(`${await poolAddress(CARRIED_REFS_MEANING)}/${sig}`).catch(() => null)
  const zone = String(note?.customMetadata?.picked ?? '')
  if (!zone || servedHere(env, zone)) return false
  const key = `carried:${zone}\n${sig}`
  const missed = farmMisses.get(key)
  if (missed !== undefined && Date.now() - missed < FARM_MISS_MS) return false
  farmMisses.delete(key)
  const control = new AbortController()
  const timer = setTimeout(() => control.abort(), FARM_READ_MS)
  try {
    const res = await fetch(`https://${zone}/${sig}`, { signal: control.signal, headers: { accept: '*/*', 'accept-encoding': 'identity' } })
    const bytes = res.ok ? await readCapped(res, CARRIED_REF_MAX) : null
    if (!res.ok) await res.body?.cancel?.()
    if (bytes && await sha256Hex(bytes) === sig) {
      const type = String(res.headers.get('content-type') || '')
      await env.CONTENT.put(sig, bytes, {
        ...(type && type.length <= 255 && !type.includes('text/html') ? { httpMetadata: { contentType: type } } : {}),
        customMetadata: { picked: zone },
      })
      // Its closure is read the same way, when first asked.
      await noteCarriedRefs(env, zone, sig, bytes).catch(() => {})
      return true
    }
  } catch { /* that zone is slow or gone: a miss, as before */ }
  finally { clearTimeout(timer) }
  if (farmMisses.size >= FARM_MISSES_HELD) farmMisses.delete(farmMisses.keys().next().value)
  farmMisses.set(key, Date.now())
  return false
}

async function pickUpOffered(env, listed) {
  if (!env.CONTENT?.put || !env.CONTENT?.list || typeof fetch !== 'function') return
  const seen = offeredPickedUp.get(env.CONTENT) ?? new Map()
  offeredPickedUp.set(env.CONTENT, seen)
  if (Date.now() - (seen.get(listed) ?? 0) < PICKUP_TTL_MS) return
  seen.set(listed, Date.now())
  const followed = (await communityZones(env)).filter(zone => !servedHere(env, zone))
  const address = await poolAddress(listed)
  const meaning = listed.slice('pool:'.length)
  // What this host carried before, and from where; a key listed here by its own word is not touched.
  const carried = new Map()
  const own = new Set()
  let cursor
  do {
    const page = await env.CONTENT.list({ prefix: `${address}/`, cursor, limit: 1000, include: ['customMetadata'] })
    for (const obj of page.objects ?? []) {
      const name = String(obj.key).slice(address.length + 1)
      if (!SIG_RE.test(name)) continue
      const from = String(obj.customMetadata?.carried ?? '')
      if (from) carried.set(name, from)
      else own.add(name)
    }
    cursor = page.truncated ? page.cursor : undefined
  } while (cursor)
  if (!followed.length && !carried.size) return

  let taken = 0
  const kept = new Set()
  const done = new Set()
  const pickFrom = async (zone) => {
    try {
      const res = await fetchWithin(`https://${zone}/${address}/?held`)
      if (res.status === 204 || res.status === 404) { done.add(zone); return }
      if (!res.ok) return
      for (const pubkey of (await listingOf(res)).slice(0, CARRY_KEYS)) {
        if (taken >= CARRY_PASS_MEMBERS) return
        const evt = await carriedIndexFrom(zone, pubkey)
        let roots = {}
        try { roots = JSON.parse(evt?.content ?? '{}')?.roots ?? {} } catch { roots = {} }
        const listSig = String(roots[listed] ?? '').toLowerCase()
        if (!evt || !SIG_RE.test(listSig)) continue
        if (!await carryAtom(env, zone, listSig, CARRY_LIST_MAX)) continue
        let list
        try { list = JSON.parse(new TextDecoder().decode(await (await env.CONTENT.get(listSig)).arrayBuffer())) } catch { continue }
        const members = Array.isArray(list?.members) ? list.members.map(m => String(m).toLowerCase()) : null
        if (list?.meaning !== meaning || !members || members.length > CARRY_MEMBERS || !members.every(m => SIG_RE.test(m))) continue
        for (const sig of members) {
          if (taken >= CARRY_PASS_MEMBERS) break
          if (await carryAtom(env, zone, sig, CARRY_MEMBER_MAX, true).catch(() => false)) taken++
        }
        kept.add(pubkey)
        if (own.has(pubkey)) continue
        await holdCarriedIndex(env, pubkey, evt, zone)
        await env.CONTENT.put(`${address}/${pubkey}`, new Uint8Array(0), { customMetadata: { carried: zone } })
        await addPoolMember(env, OFFERED_POOLS_MEANING, address)
      }
      done.add(zone)
    } catch { /* that host is slow or gone; the rest still answer */ }
  }
  await Promise.race([
    Promise.all(followed.map(pickFrom)),
    new Promise(resolve => setTimeout(resolve, PICKUP_PASS_MS)),
  ])
  // Withdrawn upstream, or no longer followed: the key leaves this listing. Only
  // a zone that answered in full is believed; an unfollowed zone is never asked.
  const following = new Set(followed)
  for (const [pubkey, zone] of carried) {
    if (kept.has(pubkey)) continue
    if (following.has(zone) && !done.has(zone)) continue
    try { await env.CONTENT.delete(`${address}/${pubkey}`) } catch { /* next pickup */ }
  }
}

// ── the calendar (documentation/calendar-events.md) ─────────────────────────
//
// A MEETING IS A RECORD IN A POOL OF MEANING. Its organizer puts the record on
// the host and names it in their OWN signed index as `event:<record sig>`; the
// index write keeps the record's signature as a member of
// sign('calendar:events'), listed to whoever asks that address wherever the
// operator lists the meaning (`hosts list calendar:events`). Every community
// host answers the SAME derived address, so a calendar is the union of one
// address across the hosts a reader carries — nothing named, nothing looked
// up. A door PICKS UP what its community lists (pickUpEvents), so a read-only
// visitor, who may read only this origin, still sees everyone's meetings.
//
// WHO IS COMING is a pool per event, sign('rsvp:<record sig>'), OPENED by the
// organizer's index naming `rsvp:<record sig>`; the pool's address is kept
// among sign('rsvp:pools') so the write and listing routes know it. A member
// is a visitor's own signed claim (kind RSVP_KIND) hashing to its name — the
// one write a stranger may make here: a few hundred bytes, into a pool a key
// this host keeps bytes for opened, under a cap. Readers take each key's
// newest claim.
const EVENT_KEY_RE = /^event:([0-9a-f]{64})$/
const EVENTS_POOL_MEANING = 'calendar:events'
const EVENT_RECORD_KIND = 'event'
const EVENT_MAX_BYTES = 4_096
const RSVP_KEY_RE = /^rsvp:([0-9a-f]{64})$/
const RSVP_POOLS_MEANING = 'rsvp:pools'
const RSVP_KIND = 30568
const RSVP_MAX_BYTES = 2_048
const RSVP_NAME_MAX = 48
const RSVP_POOL_CAP = 1_000
const PICKUP_HOSTS = 16
const PICKUP_MEMBERS = 200
const PICKUP_TTL_MS = 60_000
const PICKUP_FETCH_MS = 3_000
const PICKUP_PASS_MS = 6_000

// AN OPEN ENTRY POOL (documentation/open-entry-pools.md): the other write a
// stranger may make here. Its numbers, in one place; they are the owner's to
// change, and the hive and the page read the same ones from the design.
const ENTRY_KIND = 30573
const ENTRY_MAX_BYTES = 4_096              // a whole member, words and all
const ENTRY_POOL_CAP = 256                 // listed a pool; the write-side count is a brake
const ENTRY_KEY_CAP = 8                    // a key in one pool
const ENTRY_STAMP_SECS = 600               // created_at against the host's clock, either way
const ENTRY_UNTIL_MAX_SECS = 31 * 86_400   // how far ahead a pool's end may be
const ENTRY_KEPT_SECS = 30 * 86_400        // readable after its end; then it has expired
const ENTRY_DROP_PER_REQUEST = 256         // an expired pool's members removed by one request
// The pages of the store's listing one request reads at an entry address. R2
// answers at most 1,000 keys a page, fewer when the page carries metadata, so
// four pages hold a full pool (256) beside thousands of other pools' members;
// an address holding more answers 503 rather than a count or a listing taken
// from part of it. Every post and listing then costs at most four list calls.
const ENTRY_LIST_PAGES = 4
// The list calls an expired pool's drop makes in one request, the one-object
// look at what the address holds among them: a drop is never a walk.
const ENTRY_DROP_LISTS = 2
const ENTRY_NAME_MAX = 48
const ENTRY_TITLE_MAX = 120
// The reader's own rule for one line of text (essentials recipe-template.ts
// `line`), so nothing kept here is later refused for its name or title: a tab
// passes there and here, a line break, another control character or a
// direction embedding, override or isolate does not.
const ENTRY_LINE_REFUSED = /[\u0000-\u0008\u000a-\u001f\u007f\u202a-\u202e\u2066-\u2069]/
// A pool's end as the path spells it: whole seconds, decimal, no other form.
const ENTRY_UNTIL_RE = /^[1-9][0-9]{0,11}$/
// What an entry pool's listing says of its own (serveEntryListing), beside
// X-Reason: the pool's state, the opener's hidden list, the host's clock.
const ENTRY_STATE_HEADER = 'X-Entries-State'
const ENTRY_HIDDEN_HEADER = 'X-Entries-Hidden'
const HOST_TIME_HEADER = 'X-Host-Time'

// THE HOST NETWORK FOR MEETINGS (jwize 2026-10-22: "we create a host network
// for meetings"). A door follows other doors by its own people's signed word —
// `follow:<zone>` in their index, naming the canonical host artifact of that
// zone — and the follows ARE this host's community:hosts pool, which every
// reader can list at its address. Who follows whom is the network: a meeting
// any followed door lists is picked up here (its list opened here too, so a
// reader joins on the door they arrived at), and every door aggregates the
// claims the others hold, so each keeps the whole list. Doors this worker
// serves share one store already; only hosts elsewhere are asked.
const FOLLOW_KEY_RE = /^follow:([a-z0-9.-]+)$/
const HOST_ARTIFACT_KIND = 'visual:host:artifact'
const PICKUP_PER_HOST = 20
// A listing answer is read to this bound; anything longer is not a pool.
const LISTING_MAX_BYTES = 256 * 1024
// How many followers one zone's member records (a host's own people are few).
const FOLLOWERS_MAX = 16
const RSVP_GATHER_TTL_MS = 30_000

/** A host's canonical artifact record — byte for byte what the hive mints
 *  (essentials community-hosts.ts hostArtifactRecord), so one zone is one
 *  signature on every machine. */
const hostArtifactText = (zone) => JSON.stringify({ kind: HOST_ARTIFACT_KIND, meaning: `host:${zone}`, payload: { zone } })

/** Is this key one of the host's own people (operators, bound publishers,
 *  friends) — the keys whose word puts meetings and follows on its doors? */
async function isHostPerson(env, pubkey) {
  return (await hostPeople(env)).has(String(pubkey || '').toLowerCase())
}

async function noteEvents(env, pubkey, evt) {
  let roots = {}
  try { roots = JSON.parse(evt.content)?.roots ?? {} } catch { return }
  const keys = Object.keys(roots)
  if (!keys.some(key => EVENT_KEY_RE.test(key) || RSVP_KEY_RE.test(key))) return
  // Meetings and their lists are the host's own people's to put here.
  if (!(await isHostPerson(env, pubkey))) return
  // A meeting that names the one it REPLACES takes its place: the old record
  // leaves the calendar and is never listed again from this index — a record
  // is fixed by its signature, so a correction is a newer record, not an edit.
  // Read from the same index, so the old key may still stand there.
  const named = []
  for (const [key, value] of Object.entries(roots)) {
    const sig = String(value ?? '').toLowerCase()
    if (SIG_RE.test(sig) && EVENT_KEY_RE.test(key)) named.push(sig)
  }
  const replaced = new Set()
  for (const sig of named) {
    const record = await heapRecord(env, sig)
    const old = String(record?.replaces ?? '').toLowerCase()
    if (record?.kind === EVENT_RECORD_KIND && SIG_RE.test(old) && old !== sig) replaced.add(old)
  }
  for (const [key, value] of Object.entries(roots)) {
    const sig = String(value ?? '').toLowerCase()
    if (!SIG_RE.test(sig)) continue
    if (EVENT_KEY_RE.test(key) && !replaced.has(sig)) await addPoolMember(env, EVENTS_POOL_MEANING, sig)
    const opened = RSVP_KEY_RE.exec(key)?.[1]
    if (opened) await addPoolMember(env, RSVP_POOLS_MEANING, await poolAddress(`rsvp:${opened}`))
  }
  if (replaced.size && env.CONTENT?.delete) {
    const pool = await poolAddress(EVENTS_POOL_MEANING)
    for (const old of replaced) await env.CONTENT.delete(`${pool}/${old}`)
  }
}

/** A host person's follows become members of community:hosts — each the
 *  canonical artifact of the zone it names, kept only when the key's value is
 *  that artifact's signature. One zone is ONE member, and the member records
 *  EVERY follower (customMetadata.follow, comma-joined): a second person's
 *  follow joins the list, a withdrawal leaves it, and only the last one out
 *  removes the member — one unfollow never severs the zone for everyone
 *  (audit 2026-10-23). Members nobody's follow put there stay untouched. */
const followersOf = (obj) => String(obj?.customMetadata?.follow ?? '').split(',').map(k => k.trim()).filter(k => SIG_RE.test(k))

async function noteFollows(env, pubkey, evt) {
  let roots = {}
  try { roots = JSON.parse(evt.content)?.roots ?? {} } catch { return }
  const named = Object.entries(roots).filter(([key]) => FOLLOW_KEY_RE.test(key))
  const pool = await poolAddress(COMMUNITY_HOSTS_POOL)
  const mine = []
  if (env.CONTENT?.list) {
    let cursor
    do {
      const page = await env.CONTENT.list({ prefix: `${pool}/`, cursor, limit: 1000, include: ['customMetadata'] })
      for (const obj of page.objects ?? []) if (followersOf(obj).includes(pubkey)) mine.push(obj)
      cursor = page.truncated ? page.cursor : undefined
    } while (cursor)
  }
  if (!named.length && !mine.length) return
  if (!(await isHostPerson(env, pubkey))) return
  const wanted = new Map()
  for (const [key, value] of named) {
    const zone = publicHostName(FOLLOW_KEY_RE.exec(key)?.[1])
    if (!zone) continue
    const text = hostArtifactText(zone)
    const sig = await sha256Hex(new TextEncoder().encode(text))
    if (String(value || '').toLowerCase() === sig) wanted.set(sig, text)
  }
  const rewrite = async (key, text, followers) => {
    if (!followers.length) { await env.CONTENT.delete(key); return }
    await env.CONTENT.put(key, new TextEncoder().encode(text), {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
      customMetadata: { follow: followers.slice(0, FOLLOWERS_MAX).join(',') },
    })
  }
  for (const obj of mine) {
    const name = String(obj.key).slice(pool.length + 1)
    if (wanted.has(name)) continue
    const bytes = await env.CONTENT.get(obj.key)
    const text = bytes ? new TextDecoder().decode(await bytes.arrayBuffer()) : ''
    await rewrite(obj.key, text, followersOf(obj).filter(k => k !== pubkey))
  }
  for (const [sig, text] of wanted) {
    const key = `${pool}/${sig}`
    const held = await env.CONTENT.head(key)
    const followers = held ? followersOf(held) : []
    if (followers.includes(pubkey)) continue
    await rewrite(key, text, [...followers, pubkey])
  }
}

/** Is `sig` the address of an event's RSVP pool an organizer opened here? */
async function isRsvpPool(env, sig) {
  if (!SIG_RE.test(sig) || !env.CONTENT?.head) return false
  return !!(await env.CONTENT.head(`${await poolAddress(RSVP_POOLS_MEANING)}/${sig}`))
}

/** The zones this host's community:hosts pool names: host artifact records
 *  (essentials community-hosts.ts), each `{ meaning: 'host:<zone>' }`. */
async function communityZones(env) {
  const pool = await poolAddress(COMMUNITY_HOSTS_POOL)
  const zones = new Set()
  for (const name of await poolMemberNames(env, COMMUNITY_HOSTS_POOL)) {
    if (zones.size >= PICKUP_HOSTS) break
    try {
      const obj = await env.CONTENT.get(`${pool}/${name}`)
      if (!obj) continue
      const meaning = String(JSON.parse(new TextDecoder().decode(await obj.arrayBuffer()))?.meaning ?? '')
      const zone = publicHostName(meaning.startsWith('host:') ? meaning.slice('host:'.length).trim() : '')
      if (zone) zones.add(zone)
    } catch { /* a member that will not parse is not a host */ }
  }
  return [...zones]
}

/** GET within the pick-up bound; a slow host costs its timeout, never more. */
async function fetchWithin(url) {
  const control = new AbortController()
  const timer = setTimeout(() => control.abort(), PICKUP_FETCH_MS)
  try { return await fetch(url, { signal: control.signal, headers: { accept: 'text/plain, application/json' } }) }
  finally { clearTimeout(timer) }
}

/** A response's bytes, read to `max` and no further: the stream is cancelled
 *  past the bound and the answer is null — a hostile peer can cost this
 *  worker its timeout and its cap, never its memory (audit 2026-10-23). */
async function readCapped(res, max) {
  const said = Number(res.headers.get('content-length') || 0)
  if (said > max) { try { await res.body?.cancel() } catch { /* closed */ } return null }
  if (!res.body?.getReader) {
    const bytes = new Uint8Array(await res.arrayBuffer())
    return bytes.byteLength <= max ? bytes : null
  }
  const reader = res.body.getReader()
  const parts = []
  let got = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      got += value.byteLength
      if (got > max) { try { await reader.cancel() } catch { /* closed */ } return null }
      parts.push(value)
    }
  } catch { return null }
  const out = new Uint8Array(got)
  let at = 0
  for (const part of parts) { out.set(part, at); at += part.byteLength }
  return out
}

const listingOf = async (res) => {
  const bytes = await readCapped(res, LISTING_MAX_BYTES)
  if (!bytes) return []
  return new TextDecoder().decode(bytes).split('\n').map(line => line.trim().toLowerCase()).filter(line => SIG_RE.test(line))
}

const eventsPickedUp = new WeakMap()

/** PICK UP the network's meetings from the hosts this door FOLLOWS — trust is
 *  an allowance, so only a followed host feeds this calendar; fetch each
 *  record this heap lacks, believe it only when it hashes to its name and is
 *  an event, and keep it — the bytes in the heap, the name in this host's
 *  pool. A meeting's list opens here ONLY when its record names a door of the
 *  followed zone itself: what a followed door merely picked up from elsewhere
 *  is shown, never opened, so no stranger opens writable pools transitively
 *  (audit 2026-10-23). At most once a minute per isolate, bounded in time and
 *  in attempts; hosts this worker serves share this store and are not asked. */
const withinZoneName = (host, zone) => host === zone || host.endsWith('.' + zone)

async function pickUpEvents(env) {
  if (!env.CONTENT?.put || !env.CONTENT?.list || typeof fetch !== 'function') return
  const holder = env.CONTENT
  if (Date.now() - (eventsPickedUp.get(holder) ?? 0) < PICKUP_TTL_MS) return
  eventsPickedUp.set(holder, Date.now())
  const followed = (await communityZones(env)).filter(zone => !servedHere(env, zone))
  if (!followed.length) return
  const pool = await poolAddress(EVENTS_POOL_MEANING)
  const held = new Set(await poolMemberNames(env, EVENTS_POOL_MEANING))
  let picked = 0
  const superseded = new Set()
  const opensHere = async (zone, record) => {
    const host = publicHostName(String(record?.host || ''))
    return !!host && withinZoneName(host, zone)
  }
  const pickFrom = async (zone) => {
    try {
      const listing = await fetchWithin(`https://${zone}/${pool}/`)
      if (!listing.ok) return
      let fromHere = 0
      let attempts = 0
      for (const name of await listingOf(listing)) {
        if (picked >= PICKUP_MEMBERS || fromHere >= PICKUP_PER_HOST || ++attempts > PICKUP_PER_HOST * 3) break
        if (superseded.has(name)) continue
        if (held.has(name)) {
          if (await opensHere(zone, await heapRecord(env, name))) {
            await addPoolMember(env, RSVP_POOLS_MEANING, await poolAddress(`rsvp:${name}`))
          }
          continue
        }
        const record = await fetchWithin(`https://${zone}/${name}`)
        if (!record.ok) continue
        const bytes = await readCapped(record, EVENT_MAX_BYTES)
        if (!bytes || await sha256Hex(bytes) !== name) continue
        let parsed
        try { parsed = JSON.parse(new TextDecoder().decode(bytes)) } catch { continue }
        if (parsed?.kind !== EVENT_RECORD_KIND) continue
        // A meeting that names the one it replaces takes its place here too.
        const old = String(parsed?.replaces ?? '').toLowerCase()
        if (SIG_RE.test(old) && old !== name) {
          superseded.add(old)
          held.delete(old)
          try { await env.CONTENT.delete?.(`${pool}/${old}`) } catch { /* it was not listed */ }
        }
        if (!await env.CONTENT.head(name)) {
          await env.CONTENT.put(name, bytes, {
            httpMetadata: { contentType: 'application/json; charset=utf-8' },
            customMetadata: { picked: zone },
          })
        }
        await addPoolMember(env, EVENTS_POOL_MEANING, name)
        if (await opensHere(zone, parsed)) await addPoolMember(env, RSVP_POOLS_MEANING, await poolAddress(`rsvp:${name}`))
        held.add(name)
        picked++
        fromHere++
      }
    } catch { /* that host is slow or gone; the rest still answer */ }
  }
  await Promise.race([
    Promise.all(followed.map(pickFrom)),
    new Promise(resolve => setTimeout(resolve, PICKUP_PASS_MS)),
  ])
}

/** The meeting an RSVP pool is for: the calendar member whose list address it
 *  is. A pool is a hash, so this is asked of the calendar, never derived. */
async function meetingOfPool(env, pool) {
  for (const name of await poolMemberNames(env, EVENTS_POOL_MEANING)) {
    if (await poolAddress(`rsvp:${name}`) === pool) return { sig: name, record: await heapRecord(env, name) }
  }
  return null
}

const claimsPickedUp = new Map()

/** AGGREGATE A MEETING'S LIST across the network: ask the meeting's own door
 *  and every followed host for the same list address, and keep every claim
 *  this door lacks that passes the same checks a direct write does. Claims
 *  are self-signed, so a door may hold any of them; the newest per key stands
 *  for every reader. Once per RSVP_GATHER_TTL_MS per list per isolate, bounded. */
async function pickUpClaims(env, pool) {
  if (!env.CONTENT?.put || !env.CONTENT?.list || typeof fetch !== 'function') return
  if (Date.now() - (claimsPickedUp.get(pool) ?? 0) < RSVP_GATHER_TTL_MS) return
  claimsPickedUp.set(pool, Date.now())
  const meeting = await meetingOfPool(env, pool)
  const followed = (await communityZones(env)).filter(zone => !servedHere(env, zone))
  // The meeting's own door is asked only when a followed zone vouches for it:
  // the record's host is not a source by its own word (audit 2026-10-23).
  const leader = publicHostName(String(meeting?.record?.host || ''))
  const sources = [...new Set([
    ...(leader && !servedHere(env, leader) && followed.some(zone => withinZoneName(leader, zone)) ? [leader] : []),
    ...followed,
  ])]
  if (!sources.length) return
  const held = new Set((await roomMemberNames(env, pool)))
  let picked = 0
  const pickFrom = async (host) => {
    try {
      const listing = await fetchWithin(`https://${host}/${pool}/`)
      if (!listing.ok) return
      let attempts = 0
      for (const name of await listingOf(listing)) {
        // The gathered list honours the same cap a direct write does.
        if (held.has(name) || picked >= PICKUP_MEMBERS || held.size >= RSVP_POOL_CAP || ++attempts > PICKUP_MEMBERS * 2) continue
        const res = await fetchWithin(`https://${host}/${pool}/${name}`)
        if (!res.ok) continue
        const body = await readCapped(res, RSVP_MAX_BYTES)
        if (!body) continue
        const claim = await checkRsvpClaim(body, pool, name)
        if (!claim.ok) continue
        const key = `${pool}/${name}`
        if (!(await env.CONTENT.head(key))) {
          await env.CONTENT.put(key, body, {
            httpMetadata: { contentType: 'application/json; charset=utf-8' },
            customMetadata: { owner: claim.pubkey, member: '1', rsvp: '1', picked: host },
          })
        }
        held.add(name)
        picked++
        if (claim.profile) await pickUpProfile(env, claim.theirHost, claim.profile, claim.pubkey).catch(() => {})
      }
    } catch { /* that host is slow or gone; the rest still answer */ }
  }
  await Promise.race([
    Promise.all(sources.map(pickFrom)),
    new Promise(resolve => setTimeout(resolve, PICKUP_PASS_MS)),
  ])
}

/** PUT /<rsvp pool>/<member> — a stranger's own signed claim that they are
 *  coming, not coming, or here now (a check-in at the meeting). No NIP-98 and
 *  no grant: the claim's signature is the proof, the pool was opened by a key
 *  this host keeps bytes for, and a claim is a few hundred bytes under a cap.
 *  The same bytes again are already held.
 *
 *  A HOSTED attendee's claim may also name their host and the profile their
 *  own index names there (['host', …], ['profile', <sig>]). The door then
 *  picks that profile up — and its picture — from their host, so readers of
 *  this door see who they are without leaving it (pickUpProfile). */
async function putRsvpMember(request, env, pool, member, ctx) {
  if (!env.CONTENT?.put || !env.CONTENT?.list) return text(503, 'this host holds no pools')
  const body = await request.arrayBuffer()
  const claim = await checkRsvpClaim(new Uint8Array(body), pool, member)
  if (!claim.ok) return text(claim.status, claim.reason)
  const { pubkey, theirHost, profile } = claim
  // Their profile and picture follow the claim — after it, and never in its way.
  const pickUp = () => (profile ? pickUpProfile(env, theirHost, profile, pubkey) : Promise.resolve())

  const key = `${pool}/${member}`
  if (await env.CONTENT.head(key)) return text(200, `member ${member}`)
  const page = await env.CONTENT.list({ prefix: `${pool}/`, limit: RSVP_POOL_CAP })
  if ((page.objects ?? []).length >= RSVP_POOL_CAP) return text(507, 'this event\'s list is full')
  await env.CONTENT.put(key, body, {
    httpMetadata: { contentType: 'application/json; charset=utf-8' },
    customMetadata: { owner: pubkey, member: '1', rsvp: '1' },
  })
  if (typeof ctx?.waitUntil === 'function') ctx.waitUntil(pickUp().catch(() => {}))
  else await pickUp().catch(() => {})
  return text(201, `member ${member}`)
}

/** A claim's bytes as the claim they are, or why not: they hash to their
 *  name, are an RSVP of THIS pool's meeting with a name and an answer, name
 *  their host and profile (when they do) properly, and verify. One check for
 *  a direct write and for a claim picked up from another door. */
async function checkRsvpClaim(bytes, pool, member) {
  const fail = (status, reason) => ({ ok: false, status, reason })
  if (bytes.byteLength > RSVP_MAX_BYTES) return fail(413, 'an rsvp is a claim, not content')
  if (await sha256Hex(bytes) !== member) return fail(400, 'member bytes do not hash to their name')
  let evt
  try { evt = JSON.parse(new TextDecoder().decode(bytes)) } catch { return fail(400, 'body is not a JSON nostr event') }
  if (Number(evt?.kind) !== RSVP_KIND) return fail(400, `wrong event kind (expected rsvp ${RSVP_KIND})`)
  if (String(tagValue(evt, 'pool') || '').toLowerCase() !== pool) return fail(400, 'rsvp is not tagged with this pool')
  const event = String(tagValue(evt, 'event') || '').toLowerCase()
  if (!SIG_RE.test(event) || await poolAddress(`rsvp:${event}`) !== pool) return fail(400, 'rsvp names another event than this pool is for')
  const name = String(tagValue(evt, 'name') || '').trim()
  if (!name || name.length > RSVP_NAME_MAX || /[\u0000-\u001f\u007f]/.test(name)) return fail(400, `an rsvp carries a name of 1 to ${RSVP_NAME_MAX} characters`)
  const going = String(tagValue(evt, 'going') || '')
  if (going !== 'yes' && going !== 'no' && going !== 'here') return fail(400, 'an rsvp says going yes, no or here')
  const theirHost = String(tagValue(evt, 'host') || '').toLowerCase()
  const profile = String(tagValue(evt, 'profile') || '').toLowerCase()
  if (theirHost && !publicHostName(theirHost)) return fail(400, 'an rsvp names its host as a public hostname')
  if (profile && (!SIG_RE.test(profile) || !theirHost)) return fail(400, 'an rsvp names its profile by signature, with the host that holds it')
  const pubkey = String(evt?.pubkey || '').toLowerCase()
  if (!SIG_RE.test(pubkey) || !(await verifyEventSig(evt))) return fail(401, 'invalid rsvp signature')
  return { ok: true, pubkey, theirHost, profile }
}

// ── open entry pools (documentation/open-entry-pools.md) ────────────────────
//
// ONE OF THE HOST'S PEOPLE OPENS A POOL by a key in their own signed index,
// `entries:<H>`, and from then on anyone handed the pool's address may post a
// small signed member there (kind ENTRY_KIND): no grant, no login. The address
// A is the invitation and is never in the index: H is
// sha256("entries:pool" NUL A NUL P NUL until), so only A, the opener's key P
// and the pool's end together name it. The host keeps no list of open pools.
// It asks P's index at every post and every listing, so a pool ends by its own
// `until`, closes within seconds of `entries-closed:<H>` being named, and has
// expired ENTRY_KEPT_SECS after its end, when its members are dropped.
//
// A member is marked with its H beside `member: '1'`. The existing member read
// serves it by name, the two counts and the listing take only this pool's
// members, and a second person opening the same address under their own key
// neither spends this pool's count nor shows in its listing.

/** Where an entry pool stands, from the path alone: `state` is 'open',
 *  'closed', 'expired' or null (this host does not know the pool); `name` is
 *  H, `hidden` the signature of the opener's hidden list when their index
 *  names one, `ai` whether the opener lets whoever holds the address use this
 *  host's AI (aiChat), and `now` the clock reading the answer was taken at. */
async function entryPoolState(env, address, by, until) {
  const now = Math.floor(Date.now() / 1000)
  const pool = { state: null, name: null, hidden: null, ai: false, now }
  if (!SIG_RE.test(String(address ?? '')) || !SIG_RE.test(String(by ?? '')) || !ENTRY_UNTIL_RE.test(String(until ?? ''))) return pool
  pool.name = await poolAddress(`entries:pool\0${address}\0${by}\0${until}`)
  const end = Number(until)
  // EXPIRED is the clock's alone. The path proves which pool (only A, P and
  // until hash to the H its members are marked with), so the leader's hive may
  // drop the pool's keys first and still ask once for its members to go, and
  // nothing but the members of this H can be dropped by asking.
  if (now > end + ENTRY_KEPT_SECS) { pool.state = 'expired'; return pool }
  // The index as the page gate reads it: signature and signer checked on this
  // read, so a pool opened by a device since taken off the key list is gone.
  const roots = (await verifiedIndex(env, by))?.roots ?? {}
  const opened = Object.hasOwn(roots, `entries:${pool.name}`)
  const closed = Object.hasOwn(roots, `entries-closed:${pool.name}`)
  if (!opened && !closed) return pool
  const hidden = String(roots[`entries-hidden:${pool.name}`] ?? '')
  if (SIG_RE.test(hidden)) pool.hidden = hidden
  pool.ai = Object.hasOwn(roots, `entries-ai:${pool.name}`)
  // Closed wins when both keys are named. Only OPEN needs the host's standing:
  // a leader no longer one of its people keeps a closed pool, hidden list and all.
  if (closed || now >= end || !(await isHostPerson(env, by))) pool.state = 'closed'
  else if (end - now <= ENTRY_UNTIL_MAX_SECS) pool.state = 'open'
  return pool
}

const isEntryMember = (object) => object?.customMetadata?.member === '1' && SIG_RE.test(String(object.customMetadata.entry ?? ''))

/** The members kept under `address` that are marked with this pool's H: name,
 *  owner and the store's own upload time. Looped on `truncated`, because a
 *  listing that carries metadata may answer fewer than its limit a page, but
 *  never past `pages` pages: `whole` is false when the walk stopped there with
 *  keys still behind it and fewer than `atMost` found, so the caller knows
 *  `members` is a part. */
async function entryMembers(env, address, name, { atMost = Infinity, pages = ENTRY_LIST_PAGES } = {}) {
  const prefix = `${address}/`
  const members = []
  let cursor
  for (let read = 1; ; read++) {
    const page = await env.CONTENT.list({ prefix, cursor, limit: 1000, include: ['customMetadata'] })
    for (const object of page.objects ?? []) {
      const member = String(object.key ?? '').slice(prefix.length)
      if (!SIG_RE.test(member) || !isEntryMember(object) || object.customMetadata.entry !== name) continue
      const uploaded = new Date(object.uploaded ?? 0).getTime()
      members.push({ name: member, owner: String(object.customMetadata.owner ?? ''), uploaded: Number.isFinite(uploaded) ? uploaded : 0 })
    }
    if (!page.truncated || !page.cursor || members.length >= atMost) return { members, whole: true }
    if (read >= pages) return { members, whole: false }
    cursor = page.cursor
  }
}

/** An expired pool's members leave, ENTRY_DROP_PER_REQUEST a request. The
 *  request proved which pool: only A, P and until together hash to the H the
 *  members are marked with, so nothing of another pool at this address goes.
 *  The clock alone says expired, so any address can be asked: one object is
 *  looked at first, and an address whose first object is no entry member is
 *  left at that one call. Otherwise ENTRY_DROP_LISTS calls in all, and the
 *  next request for the pool takes the next part.
 *  After the answer when the request can wait on it, as a claim's pick-up is. */
function dropExpiredEntries(env, address, name, ctx) {
  const drop = (async () => {
    if (!env.CONTENT?.list || !env.CONTENT?.delete) return
    const first = ((await env.CONTENT.list({ prefix: `${address}/`, limit: 1, include: ['customMetadata'] })).objects ?? [])[0]
    if (!isEntryMember(first)) return
    const { members } = await entryMembers(env, address, name, { atMost: ENTRY_DROP_PER_REQUEST, pages: ENTRY_DROP_LISTS - 1 })
    await Promise.all(members.slice(0, ENTRY_DROP_PER_REQUEST).map((member) => env.CONTENT.delete(`${address}/${member.name}`)))
  })().catch(() => { /* the next request for this pool goes on */ })
  if (typeof ctx?.waitUntil === 'function') { ctx.waitUntil(drop); return null }
  return drop
}

/** GET /<A>/?by=<P>&until=<until> — an entry pool's listing, or null when this
 *  host does not know the pool (the caller then answers as it would without
 *  `by`). The 256 members the host wrote FIRST, by the store's own upload time
 *  and then by name: a poster chooses a member's name and its stamp, never
 *  when the store took it, so entries posted before a flood stay in sight.
 *  Three headers of the host's own say whether the pool is open, closed or
 *  expired, name the opener's hidden list, and give the host's time. A pool
 *  that holds nothing yet is an empty 200, which is how an opening is proved.
 *  An address holding more than ENTRY_LIST_PAGES pages is a 503, never a
 *  listing of the part read; a store that fails is a 503 in words too. */
async function serveEntryListing(request, env, address, ctx) {
  try {
    const params = new URL(request.url).searchParams
    const pool = await entryPoolState(env, address, params.get('by'), params.get('until'))
    if (!pool.state) return null
    const headers = {
      'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...CORS,
      [ENTRY_STATE_HEADER]: pool.state, [HOST_TIME_HEADER]: String(pool.now),
      ...(pool.hidden ? { [ENTRY_HIDDEN_HEADER]: pool.hidden } : {}),
    }
    if (pool.state === 'expired') {
      await dropExpiredEntries(env, address, pool.name, ctx)
      return new Response(request.method === 'HEAD' ? null : '', { status: 200, headers: { ...headers, 'X-Reason': 'this one has expired' } })
    }
    const { members, whole } = env.CONTENT?.list ? await entryMembers(env, address, pool.name) : { members: [], whole: true }
    if (!whole) return text(503, 'this address holds too much')
    members.sort((a, b) => a.uploaded - b.uploaded || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    const names = members.slice(0, ENTRY_POOL_CAP).map((member) => member.name)
    return new Response(request.method === 'HEAD' ? null : (names.length ? names.join('\n') + '\n' : ''), { status: 200, headers })
  } catch {
    return text(503, 'this host could not list the pool')
  }
}

/** Do these tags carry exactly one each of pool, page, name and title, at
 *  most one gone, and nothing else? Each tag is two strings. */
function entryTags(tags) {
  if (!Array.isArray(tags)) return null
  const found = {}
  for (const tag of tags) {
    if (!Array.isArray(tag) || tag.length !== 2 || typeof tag[0] !== 'string' || typeof tag[1] !== 'string') return null
    if (!['pool', 'page', 'name', 'title', 'gone'].includes(tag[0]) || Object.hasOwn(found, tag[0])) return null
    found[tag[0]] = tag[1]
  }
  if (!['pool', 'page', 'name', 'title'].every((name) => Object.hasOwn(found, name))) return null
  if (Object.hasOwn(found, 'gone') && found.gone !== '1') return null
  return found
}

/** One line, as the reader rules it: not blank, no longer than `max` UTF-16
 *  units, no line break, control character or direction override. */
const entryLine = (value, max) => !!value.trim() && value.length <= max && !ENTRY_LINE_REFUSED.test(value)

/** PUT /<A>/<member>?by=<P>&until=<until> — a poster's own signed entry into a
 *  pool one of the host's people opened. No NIP-98 and no grant: holding the
 *  address is the invitation and the member's signature is the proof. The
 *  twelve checks of the design, in its order, and every way out is text(): a
 *  body that will not parse is refused in words like any other, never thrown
 *  to the platform's error page, which carries no CORS and no reason. */
async function putEntryMember(request, env, address, member, ctx) {
  try {
    if (!env.CONTENT?.put || !env.CONTENT?.list) return text(503, 'this host holds no pools')
    const params = new URL(request.url).searchParams

    // 1. The pool is open: decided from the path alone, before the body is read.
    const pool = await entryPoolState(env, address, params.get('by'), params.get('until'))
    if (pool.state === 'expired') {
      await dropExpiredEntries(env, address, pool.name, ctx)
      return text(410, 'this one has expired')
    }
    if (pool.state === 'closed') return text(403, 'this one is closed')
    if (pool.state !== 'open') return text(404, 'no pool is open at this address')

    // 2. The address is free for it: never a pool the host lists, keeps private
    // or writes itself, never an opened sign-up list, and what it already
    // holds, if anything, is entry members. One address is never two kinds.
    const reserved = await listedPool(env, address)
      || (await Promise.all([...PRIVATE_POOL_MEANINGS, ...HOST_WRITTEN_POOL_MEANINGS].map(poolAddress))).includes(address)
      || await isRsvpPool(env, address)
    if (reserved) return text(403, 'this address belongs to another pool')
    const first = ((await env.CONTENT.list({ prefix: `${address}/`, limit: 1, include: ['customMetadata'] })).objects ?? [])[0]
    if (first && !isEntryMember(first)) return text(403, 'this address is not an entry pool')

    // 3. The body, to a hard cap: more is refused before it is held.
    const body = await readCapped(request, ENTRY_MAX_BYTES)
    if (!body) return text(413, `an entry is at most ${ENTRY_MAX_BYTES} bytes`)

    // 4. The bytes hash to the member's name.
    if (await sha256Hex(body) !== member) return text(400, 'member bytes do not hash to their name')

    // 5. Already held in this pool: nothing is written, whatever its stamp says now.
    const key = `${address}/${member}`
    if ((await env.CONTENT.head(key))?.customMetadata?.entry === pool.name) return text(200, `member ${member}`)

    // 6. The seven fields in the fixed spelling. One signed event must have ONE
    // name: any other spelling of it (a space, an escape, a capital letter in
    // the signature) would be another member, and a copy of someone's entry
    // would spend that key's count. So the raw bytes must be exactly what
    // JSON.stringify gives for the fields in this order, and id and sig, which
    // the signed hash does not cover, are held to lowercase hex by rule.
    let evt
    try { evt = JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(body)) } catch { return text(400, 'body is not a JSON nostr event') }
    if (!evt || typeof evt !== 'object' || Array.isArray(evt)) return text(400, 'body is not a JSON nostr event')
    if (evt.kind !== ENTRY_KIND) return text(400, `wrong event kind (expected entry ${ENTRY_KIND})`)
    if (typeof evt.id !== 'string' || typeof evt.pubkey !== 'string' || !SIG_RE.test(evt.pubkey)
      || !Number.isSafeInteger(evt.created_at) || typeof evt.content !== 'string'
      || typeof evt.sig !== 'string' || !/^[0-9a-f]{128}$/.test(evt.sig)) {
      return text(400, 'an entry is the seven fields id, pubkey, created_at, kind, tags, content, sig: lowercase hex and whole numbers')
    }
    const tags = entryTags(evt.tags)
    if (!tags) return text(400, 'an entry carries one pool, page, name and title tag, at most one gone, and no other')
    const spelled = new TextEncoder().encode(JSON.stringify({
      id: evt.id, pubkey: evt.pubkey, created_at: evt.created_at, kind: evt.kind, tags: evt.tags, content: evt.content, sig: evt.sig,
    }))
    if (spelled.byteLength !== body.byteLength || spelled.some((byte, at) => byte !== body[at])) {
      return text(400, 'an entry is spelled one way: the seven fields in order, as JSON.stringify writes them')
    }
    const id = await sha256Hex(new TextEncoder().encode(JSON.stringify([0, evt.pubkey, evt.created_at, evt.kind, evt.tags, evt.content])))
    if (evt.id !== id) return text(400, 'the id is not the lowercase hash of this event')

    // 7. Its pool tag is this H, never the address.
    if (tags.pool !== pool.name) return text(400, 'entry is not tagged with this pool')

    // 8. The stamp is the host's time, either way.
    if (Math.abs(evt.created_at - pool.now) > ENTRY_STAMP_SECS) return text(409, 'entry stamp is more than ten minutes from this host\'s clock')

    // 9. name, title and page keep the reader's rules.
    if (!entryLine(tags.name, ENTRY_NAME_MAX)) return text(400, `an entry carries a name of one line, 1 to ${ENTRY_NAME_MAX} characters`)
    if (!entryLine(tags.title, ENTRY_TITLE_MAX)) return text(400, `an entry carries a title of one line, 1 to ${ENTRY_TITLE_MAX} characters`)
    if (!SIG_RE.test(tags.page)) return text(400, 'an entry names its page by 64 lowercase hex')

    // 10. The signature is valid for its key.
    if (!(await verifyEventSig(evt))) return text(401, 'invalid entry signature')

    // 11. The two counts, of this pool's members only. A brake, not a bound:
    // the store has no transaction, and the listing is what stops at the cap.
    // An address holding more than the pages read is refused, never counted
    // from the part read.
    const { members, whole } = await entryMembers(env, address, pool.name)
    if (!whole) return text(503, 'this address holds too much')
    if (members.length >= ENTRY_POOL_CAP) return text(507, 'this one is full')
    if (members.filter((held) => held.owner === evt.pubkey).length >= ENTRY_KEY_CAP) return text(429, `this key has posted its ${ENTRY_KEY_CAP} here`)

    // 12. Written, marked as an entry member of this H.
    await env.CONTENT.put(key, body, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
      customMetadata: { owner: evt.pubkey, member: '1', entry: pool.name },
    })
    return text(201, `member ${member}`)
  } catch {
    return text(500, 'this host could not take the entry')
  }
}

const PROFILE_MAX_BYTES = 8_192
const PICTURE_MAX_BYTES = 262_144
const PICTURE_TYPES = { png: 'image/png', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif' }

/** A public hostname a profile may be fetched from: dotted DNS labels, no
 *  port, never loopback or a bare address. */
function publicHostName(host) {
  const bare = String(host || '').toLowerCase()
  if (!bare.includes('.') || bare.length > 253 || /^\d+(\.\d+){3}$/.test(bare)) return null
  return bare.split('.').every(label => DNS_LABEL_RE.test(label)) ? bare : null
}

/** What a picture's first bytes say it is — the raster kinds a profile shows. */
function pictureKind(bytes) {
  const b = bytes
  if (b.length < 12) return null
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png'
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg'
  const ascii = (at, t) => [...t].every((c, i) => b[at + i] === c.charCodeAt(0))
  if (ascii(0, 'GIF87a') || ascii(0, 'GIF89a')) return 'gif'
  if (ascii(0, 'RIFF') && ascii(8, 'WEBP')) return 'webp'
  if (ascii(4, 'ftypavif') || ascii(4, 'ftypavis')) return 'avif'
  return null
}

/** Fetch bytes from a public host within a time and size bound, or null. */
async function fetchBounded(url, max, ms = PICKUP_FETCH_MS) {
  const control = new AbortController()
  const timer = setTimeout(() => control.abort(), ms)
  try {
    const res = await fetch(url, { signal: control.signal })
    if (!res.ok || /text\/html/i.test(res.headers.get('content-type') || '')) return null
    return await readCapped(res, max)
  } catch { return null } finally { clearTimeout(timer) }
}

/** PICK UP AN ATTENDEE'S PROFILE from their own host: the kind-0 event their
 *  index names, believed only when it hashes to its name, IS a profile, is
 *  signed by the key that signed the claim, and verifies; then its picture,
 *  when it is one by signature — an https address ending in /<sig> whose bytes
 *  hash to that sig and are a raster image. Both are kept in this door's heap,
 *  so a reader here sees them from this origin. Nothing that fails a check is
 *  kept; a host that is slow or gone costs only its timeout. */
async function pickUpProfile(env, host, sig, pubkey) {
  let bytes = null
  const held = await env.CONTENT.get(sig)
  if (held) bytes = new Uint8Array(await held.arrayBuffer())
  else bytes = await fetchBounded(`https://${host}/${sig}`, PROFILE_MAX_BYTES)
  if (!bytes || await sha256Hex(bytes) !== sig) return
  let evt
  try { evt = JSON.parse(new TextDecoder().decode(bytes)) } catch { return }
  if (Number(evt?.kind) !== 0 || String(evt?.pubkey || '').toLowerCase() !== pubkey) return
  if (!(await verifyEventSig(evt))) return
  let content
  try { content = JSON.parse(String(evt.content || '')) } catch { return }
  if (!held) {
    await env.CONTENT.put(sig, bytes, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
      customMetadata: { picked: host },
    })
  }
  let picture
  try { picture = new URL(String(content?.picture || '')) } catch { return }
  const pictureSig = /^\/([0-9a-f]{64})$/.exec(picture.pathname)?.[1]
  if (picture.protocol !== 'https:' || !pictureSig || !publicHostName(picture.hostname)) return
  if (await env.CONTENT.head(pictureSig)) return
  const image = await fetchBounded(picture.href, PICTURE_MAX_BYTES)
  if (!image || await sha256Hex(image) !== pictureSig) return
  const kind = pictureKind(image)
  if (!kind) return
  await env.CONTENT.put(pictureSig, image, {
    httpMetadata: { contentType: PICTURE_TYPES[kind] },
    customMetadata: { picked: picture.hostname },
  })
}

// ── the community's translations (documentation/community-translations.md)
//
// A TRANSLATOR names a catalog in their OWN signed index as `i18n:<locale>`;
// a hive that lacks keys names its list as `i18n-missing:<locale>`. The index
// write keeps one derived list per locale of who did each — never trusted on
// its own: every listed index is read and re-verified when the locale is
// served, and a key that was dropped is simply not shown. The locale's index
// is answered at the pool's own derived address `sign('i18n:<locale>')` —
// the one-file index every published pool uses — so a hive computes where to
// look. There is no named route (jwize 2026-09-25).
const I18N_KEY_RE = /^i18n:([a-z]{2,3}(?:-[a-z0-9]{2,8})?)$/
const I18N_MISSING_KEY_RE = /^i18n-missing:([a-z]{2,3}(?:-[a-z0-9]{2,8})?)$/
const I18N_LOCALE_RE = /^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/
const I18N_SHOWN = 64

// Who translated a locale and who lacks it are members of the locale's pools,
// sign('i18n:<locale>') and sign('i18n-missing:<locale>'), named by the key;
// the locales this host has heard of are members of sign('i18n:locales'). The
// KV lists that held them before are read as drain sources, never written.
async function noteTranslators(env, pubkey, evt) {
  let roots = {}
  try { roots = JSON.parse(evt.content)?.roots ?? {} } catch { return }
  for (const key of Object.keys(roots)) {
    const translator = I18N_KEY_RE.exec(key)?.[1]
    const missing = I18N_MISSING_KEY_RE.exec(key)?.[1]
    const locale = translator ?? missing
    if (!locale) continue
    await addPoolMember(env, translator ? `i18n:${locale}` : `i18n-missing:${locale}`, pubkey)
    await addPoolMember(env, 'i18n:locales', locale)
  }
}

/** SHARED POOLS BY RECORD (documentation/agent-harness.md, step 5). A key
 *  in a signed index whose meaning is one of these puts the RECORD it points
 *  at into the pool of that meaning — by the record's own signature, so the
 *  pool listing names what a client fetches directly, and the pool is a
 *  history that only grows. Served only where the operator lists the
 *  meaning (`hosts list agent:harness`); the write is an empty marker. */
// `presentation:dubs` (documentation/presentation-dubbing.md): a soundbank —
// one document per dubber naming a take and any edited words for each sentence
// of a presentation — offered with `dub offer @host`, so a community can voice
// a presentation between them.
const SHARED_RECORD_POOLS = new Set(['agent:harness', 'presentation:dubs'])
async function noteSharedPools(env, pubkey, evt) {
  let roots = {}
  try { roots = JSON.parse(evt.content)?.roots ?? {} } catch { return }
  for (const [key, value] of Object.entries(roots)) {
    if (!SHARED_RECORD_POOLS.has(key) && !WELCOME_KEY_RE.test(key)) continue
    const sig = String(value ?? '').toLowerCase()
    if (!SIG_RE.test(sig)) continue
    await addPoolMember(env, key, sig)
  }
}

/** The keys a locale's pool holds, with the KV list it replaced drained in. */
async function localeMembers(env, meaning, legacyKey) {
  const keys = new Set([...await drainedList(env, legacyKey), ...await poolMemberNames(env, meaning)])
  return [...keys].filter((pk) => SIG_RE.test(pk)).slice(-I18N_SHOWN)
}

/** The locale a pool address stands for, when it is one this host has heard of. */
async function localeAtAddress(env, sig) {
  const locales = new Set([...await drainedList(env, 'i18n:locales'), ...await poolMemberNames(env, 'i18n:locales')])
  for (const locale of locales) {
    if (I18N_LOCALE_RE.test(String(locale)) && (await poolAddress(`i18n:${locale}`)) === sig) return locale
  }
  return null
}

async function serveTranslations(request, env, locale) {
  if (!I18N_LOCALE_RE.test(String(locale || ''))) return text(404, 'not found')
  const read = indexReader(env)
  const labels = new Map()
  for (const zone of Object.values(siteBindings(env))) for (const p of zone.publishers ?? []) if (p.label) labels.set(p.pubkey, p.label)
  const translators = []
  for (const pubkey of await localeMembers(env, `i18n:${locale}`, `translators:${locale}`)) {
    const index = await read(pubkey)
    const sig = String(index?.roots?.[`i18n:${locale}`] || '').toLowerCase()
    const record = await heapRecord(env, sig)
    if (record?.kind !== 'i18n-catalog' || record.locale !== locale) continue
    translators.push({ pubkey, label: labels.get(pubkey) || '', catalog: sig, at: Number(index.createdAt || 0) })
  }
  const missing = []
  for (const pubkey of await localeMembers(env, `i18n-missing:${locale}`, `missing:${locale}`)) {
    const index = await read(pubkey)
    const sig = String(index?.roots?.[`i18n-missing:${locale}`] || '').toLowerCase()
    const record = await heapRecord(env, sig)
    if (record?.kind !== 'i18n-missing' || record.locale !== locale) continue
    missing.push({ pubkey, record: sig, keys: (Array.isArray(record.keys) ? record.keys : []).filter((k) => typeof k === 'string').slice(0, 2000), at: Number(index.createdAt || 0) })
  }
  return json(200, { meaning: `i18n:${locale}`, locale, members: translators.map((t) => t.catalog), translators, missing }, { 'Cache-Control': 'no-store' })
}

/** A small JSON record from the heap, or null. */
async function heapRecord(env, sig) {
  if (!SIG_RE.test(String(sig || ''))) return null
  try {
    const obj = await env.CONTENT.get(sig)
    return obj ? JSON.parse(new TextDecoder().decode(await obj.arrayBuffer())) : null
  } catch { return null }
}

/** Who assessed a root: the members of its pool, sign('assess:<root>'), each
 *  named by the assessor's key. The KV list kept before assessors were a pool
 *  is read as a drain source and never written. */
async function assessorsOf(env, root) {
  const keys = new Set([...await drainedList(env, `assessors:${root}`), ...await poolMemberNames(env, `assess:${root}`)])
  return [...keys].filter((pubkey) => SIG_RE.test(pubkey))
}

/** Every current, signed assessment of a package root, newest last. Every
 *  assessor's index is read and re-verified; one who dropped the key is not shown. */
async function assessmentsOf(env, root, read) {
  const out = []
  for (const pubkey of await assessorsOf(env, root)) {
    const index = await read(pubkey)
    const record = String(index?.roots?.[`assess:${root}`] || '').toLowerCase()
    const body = await heapRecord(env, record)
    if (body?.kind !== 'module-assessment' || body.root !== root) continue
    out.push({ pubkey, record, verdict: ASSESS_VERDICTS.has(body.verdict) ? body.verdict : 'unclear', at: Number(index.createdAt || 0) })
  }
  return out.sort((a, b) => a.at - b.at).slice(-ASSESSMENTS_SHOWN)
}

/** WHAT A SANDBOX DOOR IS — the record in its own bag, sign(<try-host>): the
 *  door's twin of locationMeta. The door answers from the publisher's signed
 *  index; the bag is where a reader finds that answer, by signature. */
function sandboxMeta(site, found) {
  return {
    sandbox: true,
    layer: found.root,
    pubkey: found.pubkey,
    lineage: site.lineage,
    title: site.lineage,
    channel: `install:${site.lineage}`,
    ...(found.label ? { publisher: found.label } : {}),
    ...(found.change ? { change: found.change } : {}),
    ...(found.review ? { review: found.review } : {}),
    ...(found.jev ? { jev: found.jev } : {}),
    ...(found.pack ? { pack: found.pack } : {}),
    publishedAt: Number(found.publishedAt || 0),
  }
}

/** A sandbox door's two pools, by signature: its own bag (what it is) and
 *  sign('assess:<root>') (who assessed what it runs). The bag is kept current
 *  as it is read — a record that no longer says what the signed index says
 *  gains a successor, nothing rewritten. Null for any other address. */
async function serveSandboxPools(request, env, site, pool, member) {
  const host = new URL(request.url).hostname.toLowerCase()
  const found = await sandboxRoot(env, site, '')
  if (!found) return null
  const none = () => new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store', ...CORS } })
  const body = (value) => (request.method === 'HEAD' ? null : value)
  const listing = (names) => new Response(body(names.length ? names.join('\n') + '\n' : ''), {
    status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...CORS },
  })
  const record = (value, cache) => new Response(body(JSON.stringify(value)), {
    status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache, ...CORS },
  })
  if (pool === await poolAddress(host)) {
    if (member && !ROUTE_MARKER_RE.test(member)) return none()
    await advanceLocation(env, pool, sandboxMeta(site, found))
    // Head only: the door's newest marker alone.
    const names = await servedMarkers(env, await locationMarkers(env, pool))
    if (!names?.length) return none()
    if (!member) return listing(names)
    const held = names.includes(member) ? await locationRecord(env, pool, member) : null
    return held ? record(held, 'public, max-age=31536000, immutable') : none()
  }
  if (pool === await poolAddress(`assess:${found.root}`)) {
    const assessed = await assessmentsOf(env, found.root, indexReader(env))
    if (!member) return listing(assessed.map((a) => a.pubkey))
    const one = assessed.find((a) => a.pubkey === member)
    return one ? record(one, 'no-store') : none()
  }
  return null
}

// ── the trials on a zone (documentation/module-sandbox.md, "The communal build")
//
// EVERY OPEN TRIAL, LISTED FROM WHAT ITS DOOR SERVES. A trial is an
// `install:try-<change>` key in the verified index of a publisher the zone
// approves; its door is `try-<change>.<zone>`. Each candidate goes through
// resolveSite and sandboxRoot — the two reads the door itself makes — so the
// listing never names a door that answers "nothing here", and where two
// publishers name one trial it lists the one the door serves. Beside each: the
// source files its change touched, the paths it turned off and what it took
// from other builds (the change record), when it was committed, and how the
// host's AI and Jev read it. People's
// assessments stay in each door's sign('assess:<root>') pool, re-verified as read.
const TRIALS_SHOWN = 100

async function serveTrials(request, env, zone) {
  const url = new URL(request.url)
  const bindings = siteBindings(env)
  const trials = []
  if (wildcardZones(bindings).includes(zone)) {
    const read = indexReader(env)
    const listed = new Set()
    const paths = (list) => (Array.isArray(list) ? list : []).filter((path) => typeof path === 'string' && path).slice(0, 20)
    for (const publisher of bindings[zone].publishers) {
      const index = await read(publisher.pubkey)
      for (const key of Object.keys(index?.roots ?? {})) {
        const name = key.startsWith('install:') ? key.slice('install:'.length) : ''
        if (!SANDBOX_LABEL_RE.test(name) || listed.has(name) || trials.length >= TRIALS_SHOWN) continue
        const resolved = resolveSite(env, `${name}.${zone}`)
        if (!resolved.implicit || resolved.zone !== zone) continue
        const found = await sandboxRoot(env, resolved.site, '', read)
        if (!found) continue
        listed.add(name)
        const [change, review, jev] = await Promise.all([
          found.change ? heapRecord(env, found.change) : null,
          found.review ? heapRecord(env, found.review) : null,
          found.jev ? heapRecord(env, found.jev) : null,
        ])
        trials.push({
          name, door: `${url.protocol}//${name}.${zone}${url.port ? ':' + url.port : ''}`,
          package: found.root, pubkey: found.pubkey, publisher: found.label,
          at: Number.isFinite(change?.at) ? change.at : null,
          sections: paths(Array.isArray(change?.changes) ? change.changes.map((file) => file?.section) : []),
          off: paths(change?.off),
          taken: (Array.isArray(change?.taken) ? change.taken : []).filter((pick) => typeof pick?.path === 'string' && pick.path && SIG_RE.test(String(pick?.root || ''))).slice(0, 20).map((pick) => ({ path: pick.path, root: pick.root })),
          ...(found.change ? { change: found.change } : {}),
          ...(found.review ? { review: found.review, reviewVerdict: ASSESS_VERDICTS.has(review?.verdict) ? review.verdict : 'unclear' } : {}),
          ...(found.jev ? { jev: found.jev, jevVerdict: JEV_VERDICTS.has(jev?.verdict) ? jev.verdict : 'unsure' } : {}),
        })
      }
    }
  }
  trials.sort((a, b) => (b.at ?? 0) - (a.at ?? 0))
  return json(200, { zone, trials }, { 'Cache-Control': 'no-store' })
}

// A LOOPBACK ZONE is this machine (scripts/local-content-host.mjs): there a
// door and its zone's content face speak plain http.
const LOOPBACK_ZONE_RE = /^(?:[a-z0-9-]+\.)*localhost$/
// No device for any page this worker serves — a published site or a door.
const PERMISSIONS_POLICY = 'camera=(), microphone=(), geolocation=(), payment=(), usb=()'

/** The participant shell, fetched from where it is deployed. https only, but
 *  a loopback origin on http, for proving the door on one machine.
 *
 *  THE DOOR'S OWN POLICY, on every response it sends, before any package code
 *  runs. A bee cannot widen it. A public door reaches https and wss hosts,
 *  which is how its package reads the hive. A loopback door reaches only
 *  itself and that zone's two http faces — never https:, wss:, or a bare
 *  http: or ws: that would open the rest of this machine (a local model, the
 *  bridge) or the network. It is never framed, posts no form, takes no device
 *  and keeps no cookie. Scripts are left alone on purpose: the shell injects
 *  an import map and loads its bees as blob: modules, and a script-src would
 *  stop the boot. */
// A DOOR'S SHELL FILES LIVE UNDER /shell/. The participant shell's hashed
// bundles share their names' shape (`main-*.js`, `chunk-*.js`, …) with the
// visitor engine's, and `run_worker_first` hands those root paths straight to
// the asset store — which holds the visitor's, not the shell's — so a door's
// page loaded and its scripts 404'd. The door's page is rewritten to ask for
// its own bundles under /shell/ (a path the worker runs first), and /shell/<f>
// is the shell origin's /<f>. Lazy chunks follow by themselves: the bundles
// import each other relative to their own URL. Sites pay nothing for this.
const SHELL_PREFIX = '/shell/'
const SHELL_BUNDLE_RE = /\b(src|href)="\/?((?:main|chunk|polyfills|styles|worker)-[A-Za-z0-9]+\.(?:js|css))"/g
// …AND THE CORE THAT SHELL RUNS. `/hypercomb-core.runtime.js` and `/core/*`
// are asset paths too — the visitor build's copy, as old as this worker's last
// deploy — while the bundles above come from the shell origin. A shell that
// had moved on to a newer core loaded it against the older one and the door
// died ("does not provide an export named 'addressSegment'", 2026-10-24). So
// the page's import-map entry and its core preloads go under /shell/ as well;
// the runtime imports `./core/dist/index.js`, which then follows by itself,
// and the shell asks its import map which core to inspect (core-surface.ts).
const SHELL_CORE_RE = /(["'])\/(hypercomb-core\.runtime\.js|core\/dist\/[\w./-]+\.js)\1/g
// A hashed bundle never changes under its name; the core files do. Left to the
// cache rules every /shell/ file came back fresh for four hours, so a visitor
// returning after a core-changing deploy paired the new shell with yesterday's
// core all the same. Anything under /shell/ that is not a hashed bundle is
// revalidated on every load (its ETag keeps that a 304).
const SHELL_HASHED_RE = /^\/(?:main|chunk|polyfills|styles|worker)-[A-Za-z0-9]+\.(?:js|css)$/

// Before any module. Non-configurable, so the package cannot redefine it.
// An extension that already pinned its own signer stays; nothing else can.
function pinNostrOff(html) {
  const pin = '<script>try{Object.defineProperty(window,"nostr",{value:void 0,writable:false,configurable:false})}catch(e){}</script>'
  const head = /<head[^>]*>/i.exec(html)
  if (!head) return pin + html
  const at = head.index + head[0].length
  return html.slice(0, at) + pin + html.slice(at)
}

// A DEBUGGER SUBDOMAIN LOADS NO ANGULAR (jwize, 2026-11-11: "anything built in
// the debugger (subdomains) should not load angular. This will be our process
// to phase out angular"). A try- door's page is the framework-free shim — the
// same static deployment the front door's card comes from (HOST_DOOR_ORIGIN),
// or DEBUGGER_SHELL_ORIGIN where a machine serves its own. It is never the web
// shell: with neither configured the door says so, and does not fall back to
// the Angular page. What a debugger can do is therefore exactly what has been
// moved out of Angular, and the gap is the work list.
function debuggerShellOrigin(env) {
  return String(env.DEBUGGER_SHELL_ORIGIN || env.HOST_DOOR_ORIGIN || '').replace(/\/+$/, '')
}

// MANAGEMENT ON A SITE'S OWN ADDRESS (jwize, 2026-11-12: "just have a keyboard
// shortcut or some url trigger to set up the key and then once set up the root
// serves correctly", "'@hypercomb' could do that ... to reflect management",
// "the key is enough"). A site door — <name>.<zone> — serves the read-only
// website to everyone. Its owner opens `/@hypercomb` there once: this worker
// marks that browser (a first-party cookie, `hc-manage`, set only by that
// deliberate visit), and from then on every page path on that site door — `/`
// included — is the framework-free shim for that browser, where the owner's
// key (device key or the hive beside it) opens Manage, the chat and the tiles.
// The mark only chooses which page is served; it grants nothing. Without the
// key the shim is the host and the community. `/@hypercomb/leave` takes the
// mark and the shim's service worker away, and the site is the site again.
// Visitors are never marked, so nothing changes for them.
// __Host-: a browser refuses it with a Domain attribute or from a non-secure
// origin, so no sibling subdomain can lay a zone-wide copy that leave cannot clear.
const MANAGE_COOKIE = '__Host-hc-manage'
const MANAGE_PATH = '/@hypercomb'
const MANAGE_LEAVE_PATH = '/@hypercomb/leave'
const MANAGE_MARK_RE = /(?:^|;\s*)__Host-hc-manage=1(?:\s*;|$)/

/** The trigger, with or without its trailing slash, as the shim reads it. */
const isManagePath = (pathname) => pathname === MANAGE_PATH || pathname === MANAGE_PATH + '/'
const isLeavePath = (pathname) => pathname === MANAGE_LEAVE_PATH || pathname === MANAGE_LEAVE_PATH + '/'

/** A visit the owner made on purpose: a top-level page load they typed, or
 *  followed from this same site. A link from elsewhere, a redirect, an image or
 *  a script's request is never one, so nothing but the owner sets the mark. */
function deliberateVisit(request) {
  const dest = String(request.headers.get('sec-fetch-dest') || '').toLowerCase()
  const site = String(request.headers.get('sec-fetch-site') || '').toLowerCase()
  return dest === 'document' && (site === 'none' || site === 'same-origin')
}

/** This browser asked for management on this site door. */
function managing(request) {
  return MANAGE_MARK_RE.test(request.headers.get('cookie') || '')
}

/** The mark, set (a year) or taken away. HttpOnly: no page script reads it; only this worker does. */
function manageCookie(on) {
  return `${MANAGE_COOKIE}=${on ? '1' : ''}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${on ? 31536000 : 0}`
}

/** A zone root this deployment answers: one the edge routes here (a binding
 *  says nothing, or says `routed`), an ORIGIN_HOSTS apex (routed for its writes
 *  only), or a zone an operator's record speaks for, which a claim wired. */
function routedHere(env, host) {
  const binding = siteBindings(env)[host]
  return !binding || binding.routed !== false || servesOrigin(env, host)
}

/** WHERE A SITE DOOR'S WRITES GO (manageRecord.writes; jwize 2026-11-13: "we
 *  are upgrading something that we replicated"). A site door is read-only
 *  (above every route, "published Core hosts are read-only"), so a page on it
 *  that publishes writes at the zone root whose store it reads. Every zone
 *  root of one deployment writes the one store, so when the site's own zone
 *  apex is not routed here (jwize.com is his relay; wrangler.pluginthematrix.toml:
 *  "its writes land on pluginthematrix.com") the write face is the first
 *  zone root that is. Null when no zone root answers here at all. It is a
 *  hint, never an authority: the page checks the host serves the very index
 *  this site reads before it writes anything there. */
function writeFaceFor(env, hostname) {
  const host = String(hostname || '').toLowerCase()
  const roots = [...new Set([...Object.keys(siteBindings(env)), ...siteOperators(env).map(([zone]) => zone)])]
    .filter(candidate => isZoneRoot(env, candidate))
  const own = roots.filter(root => withinZone(host, root)).sort((a, b) => b.length - a.length)[0]
  if (own && routedHere(env, own)) return own
  return roots.find(root => routedHere(env, root)) || null
}

/** What a managed site door's page is told: the site, its title, its primary
 *  publisher, the head their signed index names for it (or none yet), and the
 *  zone root its publish writes to (writeFaceFor). */
async function manageRecord(routed, read, hostname) {
  const site = routed.site
  const publisher = site.publishers?.find(p => p.primary) || site.publishers?.[0]
  let head = null
  if (publisher) {
    try {
      const index = await read(publisher.pubkey)
      const named = String(index?.roots?.[site.lineage] || '').toLowerCase()
      head = SIG_RE.test(named) ? named : null
    } catch { head = null }
  }
  return {
    lineage: site.lineage, title: site.title || site.lineage, publisher: publisher?.pubkey || null, head,
    writes: writeFaceFor(routed.env, hostname),
  }
}

/** Back to the website: the mark goes, and the shim's service worker with it (it would
 *  otherwise keep answering this origin), then `/`. Script only, nothing else. */
function serveManageLeave() {
  const page = '<!doctype html><meta charset="utf-8"><title>Back to the site</title>'
    + '<script>(async function(){try{var r=await navigator.serviceWorker.getRegistrations();await Promise.all(r.map(function(x){return x.unregister()}))}catch(e){}location.replace("/")})()</script>'
  return new Response(page, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Set-Cookie': manageCookie(false),
      'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

/** The trigger opened by anything but the owner's own visit — a link from
 *  another site, a script, a tool driving the browser. Serving the management
 *  page there would be a page that cannot start: unmarked, its own files are
 *  the website's. So it is one link instead, back to the trigger; following it
 *  is a visit from this same site, which is what marks. Never framed. */
function serveManageConfirm() {
  const page = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>Manage this site</title>'
    + '<style>body{margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;'
    + 'background:#0b0d12;color:#e6e8ee;font:16px/1.5 system-ui,sans-serif}a{color:inherit}'
    + '.go{padding:8px 16px;border:1px solid #3a3f4b;border-radius:4px;background:#161a22;text-decoration:none}</style>'
    + '<a class="go" href="/@hypercomb">Manage this site in this browser</a><a href="/">Back to the site</a>'
  return new Response(page, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

/** The site door's management page: the framework-free shim, as a try- door
 *  serves it, but signing stays the owner's (it is not pinned off) — and on the
 *  trigger path the mark is set. */
async function serveManagement(request, env, zone, { setMark = false, manage = null } = {}) {
  // THE PAGE CARRIES WHAT IT MANAGES (hc-manage): the site's name, its title,
  // its publisher and the head they published, so the card shows at once with
  // no round trip. Escaped as every page record is (doorScript).
  // Read only for the page itself: the record is asked when the response is HTML, never for the page's files.
  const served = await serveSandboxShell(request, env, zone, { management: true, inject: manage ? async () => doorScript(await manage(), 'hc-manage') : '' })
  if (!setMark) return served
  const headers = new Headers(served.headers)
  headers.append('Set-Cookie', manageCookie(true))
  headers.set('Cache-Control', 'no-store')
  return new Response(served.body, { status: served.status, headers })
}

async function serveSandboxShell(request, env, zone, { management = false, inject = '' } = {}) {
  const url = new URL(request.url)
  const debuggerDoor = management || SANDBOX_LABEL_RE.test(url.hostname.split('.')[0])
  const messagesDoor = url.hostname.split('.')[0] === MESSAGES_DOOR_LABEL
  const origin = debuggerDoor ? debuggerShellOrigin(env)
    : String((messagesDoor && env.MESSAGES_SHELL_ORIGIN) || env.SANDBOX_SHELL_ORIGIN || '').replace(/\/+$/, '')
  const loopback = /^http:\/\/((?:[a-z0-9-]+\.)*localhost|127(?:\.\d+){3})(:\d{1,5})?$/i.test(origin)
  // The shim's files are its own, at their own paths; only the web shell's
  // bundles are moved under /shell/.
  const upstreamPath = !debuggerDoor && url.pathname.startsWith(SHELL_PREFIX) ? '/' + url.pathname.slice(SHELL_PREFIX.length) : url.pathname
  const upstream = origin.startsWith('https://') || loopback
    ? await fetch(origin + upstreamPath + url.search, {
      method: request.method,
      headers: { accept: request.headers.get('accept') || '*/*' },
    })
    : text(503, debuggerDoor ? 'the debugger shell is not configured' : 'the sandbox shell is not configured')
  const headers = new Headers(upstream.headers)
  headers.delete('content-encoding')
  headers.delete('content-length')
  const port = url.port ? `:${url.port}` : ''
  const loopbackZone = LOOPBACK_ZONE_RE.test(String(zone || ''))
  const local = loopbackZone ? ` http://${zone}${port} http://content.${zone}${port}` : ''
  // worker-src keeps a data: worker (an opaque origin) out; blob: and the
  // shell's own scripts are what a hive's workers are made of. On a loopback
  // zone the scheme list stops at this machine: https: and wss: are how a
  // compromised package would leave, and this header is already in force.
  const connect = loopbackZone
    ? `connect-src 'self' blob: data:${local}`
    : `connect-src 'self' https: wss: blob: data:${local}`
  headers.set('Content-Security-Policy', `${connect}; worker-src 'self' blob:; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'none'`)
  headers.set('Permissions-Policy', PERMISSIONS_POLICY)
  headers.set('Referrer-Policy', 'no-referrer')
  headers.set('Cross-Origin-Opener-Policy', 'same-origin')
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.delete('set-cookie')
  if (!debuggerDoor && url.pathname.startsWith(SHELL_PREFIX) && !SHELL_HASHED_RE.test(upstreamPath)) headers.set('Cache-Control', 'no-cache')
  if (request.method !== 'HEAD' && /text\/html/i.test(headers.get('content-type') || '')) {
    // A try- door's package has full page power, and it arrives only after
    // this document. The signer is pinned here, while the page is still the
    // shell's, so the package cannot put window.nostr back. A swarm door
    // signs; it is not pinned. Nor is a site door's management page: there
    // the owner publishes with their own key (debugger-chat.md, "the key").
    if (management) {
      const extra = typeof inject === 'function' ? await inject() : inject
      if (!extra) return new Response(upstream.body, { status: upstream.status, headers })
      const page = await upstream.text()
      const head = /<head[^>]*>/i.exec(page)
      return new Response(head ? page.slice(0, head.index + head[0].length) + extra + page.slice(head.index + head[0].length) : extra + page, { status: upstream.status, headers })
    }
    if (debuggerDoor) return new Response(pinNostrOff(await upstream.text()), { status: upstream.status, headers })
    const page = (await upstream.text())
      .replace(SHELL_BUNDLE_RE, (_, attr, file) => `${attr}="${SHELL_PREFIX}${file}"`)
      .replace(SHELL_CORE_RE, (_, quote, path) => `${quote}${SHELL_PREFIX}${path}${quote}`)
    return new Response(page, { status: upstream.status, headers })
  }
  return new Response(request.method === 'HEAD' ? null : upstream.body, { status: upstream.status, headers })
}

/** The door's record as page data: JSON with every '<' escaped, so no value
 *  can close the script element. */
function doorScript(record, id = 'hc-door') {
  return `<script id="${id}" type="application/json">${JSON.stringify(record).replace(/</g, '\\u003c')}</script>`
}

/** Past this a publisher's signed index stays off the page and is fetched. */
const PAGE_INDEX_MAX = 65_536

/** The signed index event as page data, exactly its bytes with '<' escaped —
 *  a JSON escape, so the event still verifies byte for byte once parsed. */
function indexScript(raw) {
  return `<script id="hc-index" type="application/json">${raw.replace(/</g, '\\u003c')}</script>`
}

/** Text safe inside an attribute or element body. */
function htmlText(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** THE PAGE NAMES ITS SITE. A link preview (a chat app, a search result, a
 *  bookmark) reads the HTML as served and runs no script, so the site's title
 *  set at boot never reaches it — every shared link read "Published website".
 *  The served page carries the title and the share card itself. */
function shareHead(title, request, base, description = '') {
  const url = new URL(request.url)
  const root = `${url.origin}${base || '/'}`
  const name = htmlText(title)
  const page = htmlText(`${url.origin}${url.pathname}`)
  return `<meta property="og:type" content="website"><meta property="og:title" content="${name}"><meta property="og:site_name" content="${name}">`
    + `<meta property="og:url" content="${page}"><meta property="og:image" content="${htmlText(`${root}apple-touch-icon.png`)}">`
    + `<meta name="twitter:card" content="summary"><meta name="twitter:title" content="${name}">`
    + (description ? `<meta name="description" content="${htmlText(description)}"><meta property="og:description" content="${htmlText(description)}">` : '')
}

const PACKAGE_MEMBER_RE = /^\/content\/([0-9a-f]{64})\/(?:[0-9]{8})?$/

async function serveVisitorAsset(request, env, { spa = true, door = null, install = null, index = null, base = null, title = null } = {}) {
  if (!env.ASSETS?.fetch) return text(503, 'visitor engine is not deployed')
  // The asset store would answer a validator with its own 304, past every
  // header set below; ask it unconditionally so this function always decides.
  if (request.headers.has('if-none-match') || request.headers.has('if-modified-since')) {
    const asked = new Headers(request.headers)
    asked.delete('if-none-match')
    asked.delete('if-modified-since')
    request = new Request(request, { headers: asked })
  }
  let response = await env.ASSETS.fetch(request)
  // Under /content/ a miss is a miss. The engine walks its package pool by
  // marker until the first gap; a page of HTML where a marker should be reads
  // as a member that will not parse, and the old 307 to / read as a host that
  // does not answer.
  if (response.status === 404 && !spa) {
    try { await response.body?.cancel?.() } catch { /* released */ }
    // One bin. A file published under its own name answers here even when
    // this deploy's asset copy does not hold it yet.
    const fromBin = await serveSharedBin(request, env)
    if (fromBin) return fromBin
    return text(404, 'not in this package')
  }
  // A page the asset store does not hold is the shell's to route: the visitor
  // reads the page's route from `location.pathname` (main.visitor.ts), so a
  // deep link into a site (`/2026-10-14`) must be answered AT that path. The
  // store answers an unknown path with a 404 or, for a path shaped like a
  // page, a 307 to `/` — which drops the route and lands every shared link on
  // the site's front page. Either miss is the shell at the asked path.
  const miss = response.status === 404 || (response.status >= 300 && response.status < 400)
  if (miss) {
    // Ask for `/`, never `/index.html`: the store redirects the file name to
    // its directory, so asking by name only produced the same 307 again.
    const url = new URL(request.url)
    url.pathname = '/'
    url.search = ''
    response = await env.ASSETS.fetch(new Request(url, request))
  }
  const headers = new Headers(response.headers)
  // media-src blob: — a page's voice plays as a stream the page builds from
  // parts it verified one by one (MediaSource; jwize 2026-11-05: "stream the
  // audio so it doesn't have to full load"). A blob: URL is minted by the page
  // itself and names nothing off this origin, the same as img-src blob:.
  headers.set('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; frame-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'none'")
  headers.set('Permissions-Policy', PERMISSIONS_POLICY)
  headers.set('Referrer-Policy', 'no-referrer')
  headers.set('X-Content-Type-Options', 'nosniff')
  // A door exists to be pulled FROM. The visitor engine's own assets — the
  // package manifest and the atoms under /content/ above all — are public,
  // immutable and reader-verified, so no request's origin changes the answer;
  // without this header a hive replicating from another origin died as an
  // opaque "Failed to fetch" and the door read as publishing nothing.
  headers.set('Access-Control-Allow-Origin', '*')
  // The install index is JSON the asset server sends with no type (its name
  // has no extension), and the edge compresses only what it knows is text:
  // 221 KB went out raw, the largest thing a visitor loads before the page
  // shows (measured 2026-09-28, revolucion).
  if (response.status === 200 && !response.headers.get('content-type')
      && new URL(request.url).pathname.startsWith(`/content/${await poolAddress(INSTALL_INDEX_MEANING)}/`)) {
    headers.set('Content-Type', 'application/json; charset=utf-8')
  }
  // THE PACKAGE POOL IS TEXT (reach A9): the asset store types the listing
  // `/content/<sign('host:packages')>/` as its directory page, so a door
  // answered `00000000` labelled text/html, where hypercomb.com and
  // answerPackage say text/plain. The listing and its 8-digit markers are
  // lines of text, and never a page this function dresses.
  const packageMember = response.status === 200 && PACKAGE_MEMBER_RE.exec(new URL(request.url).pathname)
  const packagePool = !!packageMember && packageMember[1] === await poolAddress(HOST_PACKAGES_MEANING)
  if (packagePool) headers.set('Content-Type', 'text/plain; charset=utf-8')
  const name = String(door?.title || title || '').trim()
  if (!packagePool && (door || name) && response.status === 200 && String(response.headers.get('content-type') || '').includes('text/html')) {
    let html = await response.text()
    if (name) html = html.replace(/<title>[^<]*<\/title>/, () => `<title>${htmlText(name)}</title>`)
    // A ROOT PLACE's page lives under its path: the document base moves there,
    // so every relative asset the build names is asked under the same prefix.
    if (base) html = html.replace(/<base href="\/"\s*\/?>/, `<base href="${base.replace(/"/g, '%22')}" />`)
    const at = html.indexOf('</head>')
    if (at >= 0) {
      headers.delete('Content-Length')
      headers.set('Cache-Control', 'no-store')
      const body = html.slice(0, at) + (name ? shareHead(name, request, base) : '') + (door ? doorScript(door) : '') + (install ? doorScript(install, 'hc-install') : '') + (index ? indexScript(index) : '') + html.slice(at)
      return new Response(request.method === 'HEAD' ? null : body, { status: 200, headers })
    }
    return new Response(request.method === 'HEAD' ? null : html, { status: 200, headers })
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

/** A ROOT PLACE — https://<zone>/<lineage>… — served exactly as a hostname
 *  door serves its site, with the prefix taken off before the visitor
 *  engine's assets are asked: the page carries its door (the newest marker of
 *  sign(<zone>/<lineage>)), its package pointer and its publisher's signed
 *  index, and its document base names the prefix. */
async function serveRootPlace(request, env, zone, place) {
  const url = new URL(request.url)
  url.pathname = place.rest || '/'
  const inner = new Request(url, request)
  const site = { title: place.lineage.split('/').at(-1), lineage: place.lineage, publishers: [place.publisher] }
  const moduleMatch = url.pathname.match(/^\/content\/([0-9a-f]{64})$/)
  if (moduleMatch) return serveModule(request, env, moduleMatch[1])
  const read = indexReader(env)
  const key = rootPlaceKey(zone, place.lineage)
  const reuse = url.pathname.startsWith('/content/')
  const held = openSites.get(key)
  const opened = reuse && held && Date.now() - held.at < SITE_TTL_MS && held.content === env.CONTENT && held.hives === env.HIVES?.get
    ? held
    : await (async () => {
      const open = !!await rootPlaceRoot(env, zone, place.lineage, place.publisher, read)
      const answer = { open, promoted: open ? await sitePackage(env, site, read) : null, at: Date.now(), content: env.CONTENT, hives: env.HIVES?.get }
      openSites.set(key, answer)
      return answer
    })()
  if (!opened.open) return nothingHere(`${zone}${place.prefix}`, null)
  if (url.pathname.startsWith('/content/')) {
    const answered = opened.promoted && await answerPackage(inner, url, opened.promoted, site.lineage, env)
    if (answered) return answered
    return serveVisitorAsset(inner, env, { spa: false })
  }
  const [located, pointer, signedIndex] = await Promise.all([
    newestLocation(env, await poolAddress(key.toLowerCase())),
    installPointer(inner, env, site, opened.promoted),
    heldIndexRaw(env, place.publisher.pubkey).catch(() => null),
  ])
  const door = located?.record ?? null
  const install = door ? pointer : null
  const index = door && signedIndex && signedIndex.length <= PAGE_INDEX_MAX ? signedIndex : null
  return serveVisitorAsset(inner, env, { door, install, index, base: `${place.prefix}/`, title: site.title })
}

// ── the app address: a card door under a domain ─────────────────────────────
//
// THE HYPERDEX LIVES AT ITS OWN ADDRESS (jwize 2026-10-07). A site host under a
// zone — an own address such as `business-card.<zone>`, an implicit label, or
// an explicit binding that is not a front door — whose site's primary
// publisher signed `entrances[<host>]` with a page H is a CARD DOOR: `/` is the
// bytes H on every device, and every other page path is a 404. One origin is
// one browser storage, so the powers (keeping visitors' cards, the camera,
// reading other hosts) are turned on for THAT address, and a domain's root
// stays a plain front door that runs no powers and that nothing locks: no zone
// root is ever a card door (cardDoorHost).
//
// A CARD-DOOR ORIGIN STAYS ONE. Before an address serves H with its powers
// on, the store must hold `entrance-last:<host>` = `<H> <pubkey>` (HIVES):
// powers never run on a memory that was not kept, and a page whose memory
// cannot be written is served sealed (rememberEntrance). The memory is never
// overwritten by another key. If the signed entrance then goes — withdrawn,
// its lineage unpublished, its doors edited — or the address is won by
// another key (a contest, the label rule, a withdrawn address), or an
// operator rebinds it as a front door or a zone of its own (boundBelowZone),
// `/` gets that H sealed in a sandbox with its powers off, so what visitors
// kept stays unreadable. It never gets the visitor shell or the host card.
// RELEASING AN ADDRESS IS AN OPERATOR ACT: delete the key (`wrangler kv key
// delete --binding HIVES "entrance-last:<host>"`), knowing that whatever runs
// there next can read what visitors kept.
//
// The store has no compare-and-swap and shows a new key elsewhere within
// about a minute. So a second key that wins the address and turns its own
// page on inside that minute, at another location, can still write over the
// first: the narrow window this design accepts.
//
// An index this worker could not READ is not an absent one. While an address
// that has served an entrance cannot be read — or the key that remembers it
// cannot — its page paths get a page that runs nothing. The cost, accepted:
// every site host that is not a zone root reads that key once a minute, and
// gets that page while the store is down.
//
// Machine paths (`/<sig>`, the index, the marks, a `/content/<sig>` module)
// answer as on any site; every other `/content/` path there is a 404.

// No cache may keep an entrance answer, and nothing may ask it back with a
// validator.
const ENTRANCE_CACHE = { 'Cache-Control': 'no-store, private' }
// The card door's own device: the camera, for its Scan button. Nothing else.
const CARD_DOOR_PERMISSIONS = 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()'
// The page plus its inlined reader passes the 1 MiB default.
const CARD_PAGE_MAX = 2_097_152

/** Could `host` be a card door? Never a zone root. An explicit binding that is
 *  not a front door, or a first-level name a site may take under a bound zone
 *  — never `content`, `host` on a front door, or a try- door. */
function cardDoorHost(env, hostname) {
  const host = String(hostname || '').toLowerCase()
  if (!host || isZoneRoot(env, host)) return false
  const bindings = siteBindings(env)
  if (bindings[host]) return bindings[host].frontDoor !== true
  const zone = bindingZoneOf(bindings, host)
  if (!zone) return false
  const label = host.slice(0, -(zone.length + 1))
  if (!DNS_LABEL_RE.test(label) || label === 'content' || SHELL_DOOR_LABELS.has(label) || SANDBOX_LABEL_RE.test(label)) return false
  return !(label === HOST_DOOR_LABEL && bindings[zone].frontDoor === true)
}

/** Was `host` perhaps a card door under an earlier binding? A bound host — an
 *  explicit binding, or a zone an operator speaks for — that sits below
 *  another bound host or operated zone, and that its binding now makes a
 *  front door or a zone root (cardDoorHost says no). Its memory is still read,
 *  so what it served stays sealed (cardDoorOf). A plain apex has nothing above
 *  it and is never asked. */
function boundBelowZone(env, hostname) {
  const host = String(hostname || '').toLowerCase()
  if (!host) return false
  const zones = [...Object.keys(siteBindings(env)), ...siteOperators(env).map(([zone]) => zone)]
  return zones.includes(host) && zones.some((zone) => zone !== host && host.endsWith('.' + zone))
}

// An address's last entrance, held a minute in the isolate: a site host that
// never had one pays one store read a minute, not one a request.
const ENTRANCE_LAST_TTL_MS = 60_000
const entranceLastHeld = new Map()
const entranceLastKey = (host) => `entrance-last:${host}`
// Counts the isolate's store reads, so a request can tell a value read since
// it began from one held from before (rememberEntrance).
let entranceLastReads = 0

/** The page this address last served with its powers on, and whose key signed
 *  it — `{ page, pubkey }` — or null; a value that does not parse is null.
 *  Throws when the store cannot be read: an unknown answer must never open
 *  the origin. A held value counts only when it was read after the read
 *  numbered `after`. */
async function lastEntrance(env, host, after = 0) {
  const kv = env.HIVES
  if (!kv?.get) return null
  const held = entranceLastHeld.get(host)
  if (held && held.kv === kv && held.read > after && Date.now() - held.at < ENTRANCE_LAST_TTL_MS) return held.last
  const [page, pubkey, ...rest] = String((await kv.get(entranceLastKey(host))) ?? '').trim().toLowerCase().split(/\s+/)
  const last = SIG_RE.test(page) && SIG_RE.test(pubkey ?? '') && !rest.length ? { page, pubkey } : null
  entranceLastHeld.set(host, { at: Date.now(), read: ++entranceLastReads, kv, last })
  return last
}

/** Keep H and its signer as the address's memory, BEFORE its powers run.
 *  Returns what the store now holds for the address — `{ page, pubkey }` —
 *  or null when that could not be confirmed. Written only when it changes,
 *  since the store allows few writes a day, and only after the store itself
 *  was asked in this request (`asked`, the read count cardDoorOf saw before
 *  its own read): a null this isolate held from before may be stale. Another
 *  key's memory is never written over: only the operator's delete releases
 *  an address. */
async function rememberEntrance(env, host, page, pubkey, asked) {
  const kv = env.HIVES
  if (!kv?.get || !kv.put || !pubkey) return null
  try {
    let last = await lastEntrance(env, host)
    if (last?.page === page && last.pubkey === pubkey) return last
    last = await lastEntrance(env, host, asked ?? entranceLastReads)
    if (last && (last.pubkey !== pubkey || last.page === page)) return last
    await kv.put(entranceLastKey(host), `${page} ${pubkey}`)
    const kept = { page, pubkey }
    entranceLastHeld.set(host, { at: Date.now(), read: ++entranceLastReads, kv, last: kept })
    return kept
  } catch { return null }
}

/** What this request's host is to a card door. Null for a host that cannot be
 *  one (cardDoorHost) and never could have been (boundBelowZone), and for an
 *  address that neither signs an entrance page nor has served one. Otherwise
 *  `{ entrance, pubkey, asked }` — the page its site's primary publisher
 *  signed, and the read count before this request asked the store — or
 *  `{ entrance: { page }, last }` when only the remembered page is left, which
 *  another key that wins the address gets too, sealed, as does a host rebound
 *  as a front door or a zone of its own — or `{ unreadable }` when the store
 *  that remembers it could not be read, or an index could not be read on an
 *  address that has served an entrance. One that never served one answers a
 *  failed index read as any site does. */
async function cardDoorOf(routed, deployed, host, read = indexReader(routed.env)) {
  const { site } = routed
  const asked = entranceLastReads
  if (!cardDoorHost(routed.env, host) || !site || site.frontDoor === true) {
    if (!boundBelowZone(routed.env, host)) return null
    let last
    try { last = await lastEntrance(deployed, host) } catch { return { unreadable: true } }
    return last ? { entrance: { page: last.page }, last: true } : null
  }
  const publisher = site.publishers?.find((p) => p.primary) || site.publishers?.[0]
  const signed = publisher ? (await read(publisher.pubkey))?.entrances?.[host] : undefined
  const unreadable = routed.unreadable === true || (!!publisher && read.failed.has(publisher.pubkey))
  let last
  try { last = await lastEntrance(deployed, host) } catch { return { unreadable: true } }
  if (unreadable) return last ? { unreadable: true } : null
  if (signed?.page && (!last || last.pubkey === publisher.pubkey)) return { entrance: signed, pubkey: publisher.pubkey, asked }
  return last ? { entrance: { page: last.page }, last: true } : null
}

// A host's card-door verdict, left by each fresh read for the files a page
// then pulls: a /content/ file reuses it for SITE_TTL_MS instead of reading
// the index again, as the open mark is reused (siteOpen). A failed read is
// never kept.
const cardDoorsHeld = new Map()

/** cardDoorOf, or with `reuse` the verdict a recent request left. */
async function heldCardDoor(routed, deployed, host, read, reuse) {
  const held = cardDoorsHeld.get(host)
  if (reuse && held && Date.now() - held.at < SITE_TTL_MS && held.content === deployed.CONTENT
    && held.hives === deployed.HIVES?.get) return held.card
  const card = await cardDoorOf(routed, deployed, host, read)
  if (card?.unreadable) cardDoorsHeld.delete(host)
  else cardDoorsHeld.set(host, { at: Date.now(), content: deployed.CONTENT, hives: deployed.HIVES?.get, card })
  return card
}

/** A page path on a card door: the card at `/`, on every device, and nothing
 *  else. `read` is the reader cardDoorOf used. */
async function answerCardDoor(request, url, routed, deployed, card, read = indexReader(routed.env)) {
  if (url.pathname !== '/') return text(404, 'not here')
  const host = url.hostname.toLowerCase()
  let page = card.entrance.page
  let on = !card.last && entrancePowersOn(card.entrance)
  // A signed entrance waits on the open mark, as every door does. A door
  // closed under it keeps the last page, sealed; with none, nothing runs.
  if (!card.last && !(await siteOpen(routed.env, routed.site, read, host, false)).open) {
    let last
    try { last = await lastEntrance(deployed, host) } catch { last = null }
    if (!last) return cardDoorUnavailable(request)
    page = last.page
    on = false
  }
  const answer = await serveCardDoor(request, routed.env, page, on)
  if (answer.status !== 200 || !on) return answer
  // POWERS RUN ONLY ON A KEPT MEMORY. Unconfirmed, the page goes out sealed;
  // another key's memory found there, that key's page goes out sealed.
  const kept = await rememberEntrance(deployed, host, page, card.pubkey, card.asked)
  if (kept?.page === page && kept.pubkey === card.pubkey) return answer
  return serveCardDoor(request, routed.env, kept?.page ?? page, false)
}

/** The page's inline-script hashes as a browser will split them, or null when
 *  the page is refused. A script with `src` would run bytes nobody verified.
 *  `<!--` or `<script` inside a body moves the browser's own end of the script
 *  away from the first `</script`, so the split here would not be the one the
 *  browser makes. Hashed over LF line endings, as the browser reads them. */
async function cardPageScripts(html) {
  const hashes = []
  const open = /<script(?=[\s/>])([^>]*)>/gi
  const close = /<\/script[\s/>]/gi
  let tag
  while ((tag = open.exec(html))) {
    if (/(?:^|[\s/"'])src(?![\w-])/i.test(tag[1])) return null
    close.lastIndex = open.lastIndex
    const end = close.exec(html)
    if (!end) return null
    const body = html.slice(open.lastIndex, end.index)
    if (/<!--|<script/i.test(body)) return null
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body.replace(/\r\n?/g, '\n')))
    hashes.push(`'sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}'`)
    open.lastIndex = end.index
  }
  return hashes
}

// H → its script hashes, or null when refused. H names its bytes, so the
// verdict never changes; a few pages is all one app address ever turns on.
const cardPageChecks = new Map()
const CARD_PAGE_CHECKS_HELD = 16

/** THE CARD DOOR: the bytes H as the whole document — no shell, no bees.
 *  Only scripts whose hashes come from H may run. Never `'self'`: a flat
 *  `/<sig>` is served as a module to a script fetch, so `'self'` would run
 *  anything in the shared heap. `blob:` is how the page loads its inlined
 *  three.js, and only a script that already passed may make one.
 *
 *  Powers ON: real storage, the camera and https reads. Powers OFF, or the
 *  remembered page: the same bytes in a sandbox — an opaque origin, so kept cards
 *  stay unreadable and no other code ever runs where they live. */
async function serveCardDoor(request, env, page, on) {
  const bytes = await heldCreationBytes(env, page, CARD_PAGE_MAX).catch(() => null)
  if (!bytes) return cardDoorUnavailable(request)
  if (!cardPageChecks.has(page)) {
    if (cardPageChecks.size >= CARD_PAGE_CHECKS_HELD) cardPageChecks.delete(cardPageChecks.keys().next().value)
    cardPageChecks.set(page, await cardPageScripts(new TextDecoder().decode(bytes)))
  }
  const hashes = cardPageChecks.get(page)
  if (!hashes) return cardDoorUnavailable(request)
  const policy = [
    ...(on ? [] : ['sandbox allow-scripts']),
    `script-src ${[...hashes, 'blob:'].join(' ')}`,
    `connect-src 'self'${on ? ' https:' : ''}`,
    "object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
  ].join('; ')
  const answer = new Response(request.method === 'HEAD' ? null : bytes, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': policy,
      'Permissions-Policy': on ? CARD_DOOR_PERMISSIONS : PERMISSIONS_POLICY,
      'Referrer-Policy': 'no-referrer',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'X-Content-Type-Options': 'nosniff',
      ...ENTRANCE_CACHE,
    },
  })
  cardDoorAnswers.add(answer)
  return answer
}

// The card door's own answers: the one page the last guard lets run.
const cardDoorAnswers = new WeakSet()
// Types a browser runs script in when it is sent to one as a page.
const ACTIVE_TYPE_RE = /^\s*(?:text\/html|application\/xhtml\+xml|image\/svg\+xml|text\/xml|application\/xml)\b/i

/** Could this answer run code as a page? A body of an active type, or of no
 *  declared type (which a browser may sniff) — unless its own policy is a
 *  sandbox without scripts, as every heap read's is. */
function runsAsPage(response) {
  if (!response?.body || !response.headers?.get) return false
  const type = response.headers.get('content-type')
  if (type && !ACTIVE_TYPE_RE.test(type)) return false
  return !/(?:^|;)\s*sandbox(?![^;]*allow-scripts)/i.test(response.headers.get('content-security-policy') || '')
}

/** H is missing, fails its hash, or fails the script check: a page that runs
 *  nothing. Never the visitor shell, which would run other code on the
 *  origin that holds kept cards. */
function cardDoorUnavailable(request) {
  return new Response(request.method === 'HEAD' ? null
    : '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>card unavailable</title><body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#0b1218;color:#dce7ef;font:16px/1.6 system-ui,sans-serif"><main style="text-align:center;padding:2rem"><h1 style="font-size:1.3rem;margin:0 0 .5rem">This card can’t be shown right now</h1><p style="opacity:.7;margin:0">Its page is not here, or did not pass its check. Try again later.</p></main>', {
    status: 503,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
      'Permissions-Policy': PERMISSIONS_POLICY,
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      ...ENTRANCE_CACHE,
    },
  })
}

// ── the live relay behind a front door ───────────────────────────────────────
//
// Builds already shipped meet at `wss://<apex>`. When an apex moves onto this
// worker, its binding's `relay` names where the relay now answers, and every
// WebSocket upgrade there is handed on unchanged — same path, same query — and
// the relay's answer (the 101) is returned as it came. Read from the var the
// worker was deployed with, as its routes are: no index is read first.
//
// Every socket handed on reaches relay.js from this worker's egress address,
// so the relay's per-address flood ceiling (a 12,000 burst, 200 a second) is
// one budget shared by everyone who meets here. Enough at demo scale; past
// it, the relay must learn to trust a forwarded address from this worker.
function relayPassthrough(request, env, url) {
  if (String(request.headers.get('upgrade') || '').toLowerCase() !== 'websocket') return null
  const binding = siteBindings(env)[url.hostname.toLowerCase()]
  if (binding?.frontDoor !== true || !binding.relay) return null
  const target = new URL(url)
  target.protocol = 'https:'
  target.host = binding.relay
  return fetch(new Request(target, request))
}

// ── the farm: read-through for bare signatures ───────────────────────────────
//
// A zone's binding may name a FARM: other hosts that hold the same heap, in
// order (`farm: ["relay.pluginthematrix.io"]`). A bare signature this bucket
// does not hold is asked of each in turn as `https://<farm>/<sig>`. Only bytes
// that hash to the name are believed, and they are kept here under that name,
// so the next read is local. A signature is a right to use: a copy can never
// be a different thing, wherever it came from. Nothing but a bare signature
// is read through — no pool, no index, no listing. Read from the var the
// worker was deployed with, as the relay is.

const FARM_MAX = 8
// One deadline for the whole walk over the farm, however many hosts it asks:
// reaching each host, its headers, and any reply that declares no length. A
// stream that declares its length runs on its own clock instead (readFromFarm),
// and FARM_READ_MS is also the longest that stream may go without a byte.
const FARM_READ_MS = 10_000
// The slowest a declared-length stream may run, in bytes a second: that stream
// is ended FARM_READ_MS plus a second for each this many bytes after its
// headers, however steadily it is still arriving.
const FARM_STREAM_FLOOR = 131_072
// The largest file read through: the largest one the asset store holds. It is
// streamed into the bucket, never held whole.
const FARM_READ_MAX = 26_214_400
// A reply whose length is not declared, or is only the compressed length, is
// held whole to be hashed here, so only a small one is taken.
const FARM_BUFFER_MAX = 1_048_576
// A signature every farm host missed is not asked again for a minute.
const FARM_MISS_MS = 60_000
const FARM_MISSES_HELD = 4_096
// Only a settled miss is kept across requests: a read in flight belongs to the
// request that started it, and dies with it, so it is never joined by another.
const farmMisses = new Map()  // `<farm>\n<sig>` → when every host missed it

/** The binding whose farm `hostname` reads through: its own, else its zone's. */
function farmBindingOf(env, hostname) {
  const bindings = siteBindings(env)
  const host = String(hostname || '').toLowerCase()
  return [bindings[host], bindings[bindingZoneOf(bindings, host)]].find((b) => b?.farm?.length) ?? null
}

/** The farm for `hostname`: its own binding's, else its zone's. Never itself. */
function farmOf(env, hostname) {
  const host = String(hostname || '').toLowerCase()
  return (farmBindingOf(env, hostname)?.farm ?? []).filter((farm) => farm !== host)
}

// A FARM ON A BINDING THAT INSTALLS A CHANNEL GIVES PACKAGES, NOTHING ELSE
// (2026-10-12). Such a farm is the publisher's own machine (hypercomb.com's is
// jwize.com), which also serves whatever its relay holds — a swarm
// participant's uploads among it — to anyone holding the signature. Read
// through blindly, any of that became a permanent, ownerless copy here, served
// on every zone this worker routes, and every unknown signature asked was a
// fetch to that machine. So a signature is read through only when it is part
// of a package the publisher put out: the root its signed `install:<installs>`
// names, or the newest member of the farm's own `host:packages` pool — which
// the publish appends to before it stamps, so a revision's files can be pulled
// here BEFORE any index names it. A package's files include the source atoms
// its layers name in `typescript`: the publisher put those out with it. A
// binding with a farm and no `installs` is a heap mirror and reads through as
// before.
const FARM_HEAD_MS = 10_000

/** May `sig` be read through `farm` for `binding`? */
async function farmMayCopy(env, binding, farm, sig) {
  if (!binding?.installs) return true
  for (const root of await farmPackageRoots(env, binding, farm)) {
    if (root === sig || (await farmPackageScope(env, farm, root))?.has(sig)) return true
  }
  return false
}

/** The channel a managed site door installs (shim debugger-package.ts): the
 *  package its publisher keeps under the name `debugger`. */
const DEBUGGER_CHANNEL = 'debugger'

/** The roots whose packages a farm may give: the signed root, the root the
 *  same index names for the debugger and for the swarm and messages doors,
 *  then the farm's newest published package. */
async function farmPackageRoots(env, binding, farm) {
  const roots = []
  const publisher = binding.publishers?.find((p) => p.primary) || binding.publishers?.[0]
  if (publisher) {
    const index = await verifiedIndex(env, publisher.pubkey).catch(() => null)
    for (const channel of [binding.installs, DEBUGGER_CHANNEL, ...SHELL_DOOR_LABELS]) {
      const signed = String(index?.roots?.[`install:${channel}`] || '').toLowerCase()
      if (SIG_RE.test(signed) && !roots.includes(signed)) roots.push(signed)
    }
  }
  const head = await farmPoolHead(env, farm)
  if (head && !roots.includes(head)) roots.push(head)
  return roots
}

/** The newest member of the farm's `host:packages` pool — what its machine
 *  last published. Held for a few seconds at most. */
async function farmPoolHead(env, farm) {
  const memo = packageMemo(env).heads
  const key = farm.join(',')
  const held = memo.get(key)
  if (held && Date.now() - held.at < FARM_HEAD_MS) return held.root
  const pool = await poolAddress(HOST_PACKAGES_MEANING)
  const deadline = AbortSignal.timeout(FARM_READ_MS)
  const textOf = async (response, max) => response.ok ? new TextDecoder().decode(await boundedBytes(response, max) ?? new Uint8Array()) : ''
  let root = null
  for (const host of farm) {
    if (deadline.aborted || root) break
    try {
      const listing = await textOf(await fetch(`https://${host}/${pool}/`, { headers: { accept: 'text/plain' }, signal: deadline }), 262_144)
      if (!listing || listing.includes('<')) continue
      const markers = listing.split(/\r?\n/).map((line) => line.trim()).filter((name) => /^[0-9]{8}$/.test(name)).sort()
      if (!markers.length) continue
      const member = await textOf(await fetch(`https://${host}/${pool}/${markers[markers.length - 1]}`, { headers: { accept: 'text/plain' }, signal: deadline }), 1_024)
      const sig = member.split('\n')[0].trim().toLowerCase()
      if (SIG_RE.test(sig)) root = sig
    } catch { /* the next farm host */ }
  }
  remember(memo, key, { at: Date.now(), root })
  return root
}

/** Every signature in `root`'s package, and every source atom its layers
 *  name, its layers read from the heap or the farm (each hashed, and KEPT
 *  NOWHERE — only the read-through stores). A whole walk is remembered; a
 *  partial one is used once. */
async function farmPackageScope(env, farm, root) {
  const memo = packageMemo(env).scopes
  if (memo.has(root)) return memo.get(root)
  const walk = await walkPackage(root, async (sig) => (await heapLayer(env, sig)) ?? farmLayer(farm, sig))
  if (!walk) return null
  const scope = new Set([...walk.layers, ...walk.leaves, ...walk.sources])
  if (!walk.missing.length) remember(memo, root, scope)
  return scope
}

/** A layer's bytes from the farm, believed only when they hash to its name. */
async function farmLayer(farm, sig) {
  const deadline = AbortSignal.timeout(FARM_READ_MS)
  for (const host of farm) {
    if (deadline.aborted) break
    try {
      const response = await fetch(`https://${host}/${sig}`, { headers: { accept: '*/*', 'accept-encoding': 'identity' }, signal: deadline })
      if (!response.ok) { await response.body?.cancel(); continue }
      const bytes = await boundedBytes(response, FARM_BUFFER_MAX)
      if (bytes && await sha256Hex(bytes) === sig) return bytes
    } catch { /* the next farm host */ }
  }
  return null
}

/** A response's bytes, or null past `maxBytes` — counted as they arrive, so
 *  a farm host that lies about its length cannot make this hold more. */
async function boundedBytes(response, maxBytes) {
  if (Number(response.headers.get('content-length') || 0) > maxBytes) {
    await response.body?.cancel()
    return null
  }
  const reader = response.body?.getReader()
  if (!reader) return new Uint8Array(0)
  const chunks = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(total)
  let at = 0
  for (const chunk of chunks) { bytes.set(chunk, at); at += chunk.byteLength }
  return bytes
}

/** Read `sig` through the farm into this bucket. True once it is held here;
 *  a miss everywhere leaves the 404 exactly as it was. Requests that miss
 *  the same signature at once share one read. */
async function readThroughFarm(env, hostname, sig) {
  const farm = farmOf(env, hostname)
  if (!farm.length || !env.CONTENT?.put) return false
  const key = `${farm.join(',')}\n${sig}`
  const missed = farmMisses.get(key)
  if (missed !== undefined) {
    if (Date.now() - missed < FARM_MISS_MS) return false
    farmMisses.delete(key)
  }
  // Not a miss: a signature outside every package the farm may give is
  // refused, and asked again it is weighed again (a publish may have just
  // made it part of one).
  if (!(await farmMayCopy(env, farmBindingOf(env, hostname), farm, sig).catch(() => false))) return false
  // Two requests for one signature each read it: the write is
  // content-addressed and conditional, so the second lands as already held.
  const held = await readFromFarm(env, farm, sig)
  if (!held) {
    if (farmMisses.size >= FARM_MISSES_HELD) farmMisses.delete(farmMisses.keys().next().value)
    farmMisses.set(key, Date.now())
  }
  return held
}

async function readFromFarm(env, farm, sig) {
  // The walk has FARM_READ_MS, counted once from here and never re-armed, so
  // no host inherits time another was given. While a stream of a declared
  // length is being read the walk's clock ends nothing: that stream has a
  // clock of its own, and when it stops without being kept the walk is back
  // under its first deadline, already over if that has passed.
  const deadline = new AbortController()
  const end = () => deadline.abort()
  let over = false
  let ceiling = null
  let quiet = null
  const walk = setTimeout(() => { over = true; if (ceiling === null) end() }, FARM_READ_MS)
  const stream = {
    // The size of a stream is only a host's claim until the bytes arrive, so
    // it sets the most the stream may take, and the bytes themselves must
    // keep coming: FARM_READ_MS without one ends it as a stalled read always
    // ended.
    begin(ms) {
      ceiling = setTimeout(end, ms)
      quiet = setTimeout(end, FARM_READ_MS)
    },
    arrived() {
      clearTimeout(quiet)
      quiet = setTimeout(end, FARM_READ_MS)
    },
    settle() {
      clearTimeout(ceiling)
      clearTimeout(quiet)
      ceiling = quiet = null
      if (over) end()
    },
  }
  try {
    return await farmCopy(env, farm, sig, deadline.signal, stream)
  } finally {
    clearTimeout(walk)
    clearTimeout(ceiling)
    clearTimeout(quiet)
  }
}

/** The walk itself, ended by `deadline`. `stream` is the clock of a
 *  declared-length stream: `begin(ms)` when its headers are in, `arrived()`
 *  for each chunk, `settle()` when it stops. */
async function farmCopy(env, farm, sig, deadline, stream) {
  for (const host of farm) {
    if (deadline.aborted) break
    try {
      const response = await fetch(`https://${host}/${sig}`, { headers: { accept: '*/*', 'accept-encoding': 'identity' }, signal: deadline })
      if (!response.ok) {
        await response.body?.cancel()
        continue
      }
      // No owner: bytes read through belong to nobody here, so /forget
      // never takes them, as with anything stored before claims existed. On
      // a binding that installs a channel they are a published package's
      // files (farmMayCopy) — load-bearing for every install, as wanted.
      const type = String(response.headers.get('content-type') || '')
      const store = { onlyIf: new Headers({ 'If-None-Match': '*' }),
        ...(type && type.length <= 255 ? { httpMetadata: { contentType: type } } : {}) }
      const declared = response.headers.get('content-length')
      const length = Number(declared)
      const encoded = !/^(?:identity)?$/i.test(String(response.headers.get('content-encoding') || '').trim())
      if (declared !== null && Number.isSafeInteger(length) && length > 0 && !encoded) {
        if (length > FARM_READ_MAX) {
          await response.body?.cancel()
          continue
        }
        // The host answered and said how much it sends. One fixed deadline
        // holds a multi-megabyte file to the time a small one has, so the
        // stream gets time in proportion to its length.
        stream.begin(FARM_READ_MS + Math.ceil(length / FARM_STREAM_FLOOR) * 1000)
        try {
          // Each chunk is seen on its way through, so a stream that stops
          // arriving is told from one that is only long. The fixed length
          // stays last: the bucket takes a stream whose length it knows.
          const seen = new TransformStream({ transform(chunk, controller) {
            if (chunk.byteLength) stream.arrived()
            controller.enqueue(chunk)
          } })
          // Streamed straight into the bucket, which checks the bytes against
          // their name and refuses any other. A host that hides a miss behind
          // a 200 page fails there.
          await env.CONTENT.put(sig, response.body.pipeThrough(seen).pipeThrough(new FixedLengthStream(length)), { ...store, sha256: sig })
          return true
        } finally { stream.settle() }
      }
      const bytes = await boundedBytes(response, FARM_BUFFER_MAX)
      if (!bytes || await sha256Hex(bytes) !== sig) continue
      await env.CONTENT.put(sig, bytes, store)
      return true
    } catch { /* the next farm host, while the deadline lasts */ }
  }
  return false
}

// ── responses ────────────────────────────────────────────────────────────────

// Permissive CORS on everything: content is public, uploaders come from any
// origin (hypercomb.io, operator domains, other Blossom clients).
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, PUT, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, Range, X-SHA-256, X-Content-Length',
  // The last three are an entry pool's listing saying its state (serveEntryListing).
  'Access-Control-Expose-Headers': `ETag, Accept-Ranges, Content-Range, Content-Length, X-Reason, ${ENTRY_STATE_HEADER}, ${ENTRY_HIDDEN_HEADER}, ${HOST_TIME_HEADER}`,
  'Access-Control-Max-Age': '86400',
}

// DOORS WRITE NOTHING (documentation/module-sandbox.md). A sandbox door runs
// its publisher's package with full page power, so a request whose Origin is a
// door — a `try-` first label, on any zone — is told only the reads it may
// make: the router refuses it every write, and its preflight advertises none.
const DOOR_CORS = { ...CORS, 'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS' }

// An OPAQUE origin (`Origin: null`) is treated as a door too: it is what a
// sandboxed srcdoc frame or a data: worker the package opens sends, and no
// writer of ours sends it (the CLI and native clients send no Origin; shells
// have real ones). The limit, said plainly: this stops writes made FROM the
// browser. A signature the package coaxes out of an extension can be replayed
// from elsewhere, so the extension's own prompt — and the door bar's "refuse
// prompts here" — stay the real guard for that.
function fromSandboxDoor(request) {
  const origin = request.headers.get('origin')
  if (origin === 'null') return true
  try { return SANDBOX_LABEL_RE.test(new URL(origin).hostname.split('.')[0]) } catch { return false }
}

// Immutable forever — content-addressed bytes can never change under a sig.
const IMMUTABLE = 'public, max-age=31536000, immutable'

// Plain-text response. The message rides X-Reason too (BUD-06's error
// channel — HEAD responses have no body, so the header carries the why).
function text(status, msg) {
  return new Response(msg + '\n', {
    status,
    // Header values are ByteStrings. Keep the UTF-8 prose in the body and an
    // ASCII-safe equivalent in BUD-06's HEAD/error channel.
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'X-Reason': String(msg).replace(/[^\x20-\x7e]/g, '-'),
      ...CORS,
    },
  })
}

function json(status, obj, extraHeaders = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS, ...extraHeaders },
  })
}

// ── crypto ───────────────────────────────────────────────────────────────────

async function sha256Hex(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

// Bytes, not hex, go to schnorr: noble 2.x refuses hex strings, 1.x takes both.
// Callers have already held `hex` to even-length lowercase-or-upper hex.
function hexBytes(hex) {
  const out = new Uint8Array(hex.length / 2)
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  return out
}

// NIP-01 event verification: id = sha256 of the canonical serialization,
// sig = BIP-340 schnorr over the id. Both checked — an event whose id
// doesn't match its own content is a forgery regardless of the signature.
async function verifyEventSig(evt) {
  if (!evt || typeof evt !== 'object') return false
  if (!SIG_RE.test(String(evt.pubkey || ''))) return false
  if (!/^[0-9a-f]{128}$/i.test(String(evt.sig || ''))) return false
  if (!Array.isArray(evt.tags) || typeof evt.content !== 'string') return false
  const serial = JSON.stringify([0, evt.pubkey, evt.created_at, evt.kind, evt.tags, evt.content])
  const id = await sha256Hex(new TextEncoder().encode(serial))
  if (String(evt.id || '').toLowerCase() !== id) return false
  try { return schnorr.verify(hexBytes(evt.sig), hexBytes(id), hexBytes(evt.pubkey)) } catch { return false }
}

// ── auth events ──────────────────────────────────────────────────────────────

function tagValue(evt, name) {
  return (evt.tags.find((t) => Array.isArray(t) && t[0] === name) || [])[1]
}

function tagValues(evt, name) {
  return evt.tags.filter((t) => Array.isArray(t) && t[0] === name).map((t) => String(t[1] ?? ''))
}

// Authorization: Nostr <base64(event JSON)> — shared envelope for both
// dialects. base64 payload is UTF-8 (clients btoa an encodeURIComponent'd
// string), so decode bytes properly, not via raw atob charcodes-as-text.
function parseAuthEvent(request) {
  const header = String(request.headers.get('authorization') || '').trim()
  const m = /^Nostr\s+(.+)$/i.exec(header)
  if (!m) return null
  try {
    const raw = Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0))
    return JSON.parse(new TextDecoder().decode(raw))
  } catch { return null }
}

// Dialect 1 — NIP-98 (kind 27235), the hypercomb host-sync shape.
// Binds method + full URL + freshness. The payload tag is verified WHEN
// PRESENT; the deployed HostSyncService signs only [u, method] tags, and
// the body is bound implicitly anyway — the URL sig == sha256(body) is
// enforced by the caller (same reasoning as relay.js's writer auth).
// The key it answers is the key the request ACTS AS (key-lists.js actingKey):
// its signer, or the anchor its `['anchor', …]` tag names when that anchor's
// list here holds the signer; a key taken off its own list is refused.
async function verifyNip98(request, evt, expectedMethod = 'PUT', env) {
  if (!evt) return { ok: false, reason: 'missing Nostr authorization header' }
  if (Number(evt.kind) !== NIP98_KIND) return { ok: false, reason: 'wrong auth event kind (expected NIP-98 27235)' }
  if (!(await verifyEventSig(evt))) return { ok: false, reason: 'invalid auth event signature' }
  const now = Math.floor(Date.now() / 1000)
  if (Math.abs(now - Number(evt.created_at || 0)) > AUTH_SKEW_SECS) return { ok: false, reason: 'auth token outside freshness window' }
  if (String(tagValue(evt, 'method') || '').toUpperCase() !== expectedMethod) return { ok: false, reason: 'auth method tag mismatch' }
  let signedUrl
  try { signedUrl = new URL(String(tagValue(evt, 'u'))).href } catch { return { ok: false, reason: 'auth u tag is not a URL' } }
  if (signedUrl !== new URL(request.url).href) return { ok: false, reason: 'auth u tag does not match request URL' }
  return anchorKeys.actingKey(env, evt)
}

// Dialect 2 — Blossom BUD-02 (kind 24242): t tag 'upload', at least one
// x tag equal to sha256(body), expiration in the future, created_at not
// in the future. One event may authorize several blobs (multiple x tags).
async function verifyBud02(evt, bodyHash, env) {
  if (!evt) return { ok: false, reason: 'missing Nostr authorization header' }
  if (Number(evt.kind) !== BLOSSOM_KIND) return { ok: false, reason: 'wrong auth event kind (expected Blossom 24242)' }
  if (!(await verifyEventSig(evt))) return { ok: false, reason: 'invalid auth event signature' }
  const now = Math.floor(Date.now() / 1000)
  if (Number(evt.created_at || 0) > now + AUTH_SKEW_SECS) return { ok: false, reason: 'auth event created_at is in the future' }
  if (!(Number(tagValue(evt, 'expiration') || 0) > now)) return { ok: false, reason: 'auth event expired (or missing expiration tag)' }
  if (!tagValues(evt, 't').includes('upload')) return { ok: false, reason: "auth event missing t tag 'upload'" }
  if (!tagValues(evt, 'x').map((x) => x.toLowerCase()).includes(bodyHash)) return { ok: false, reason: 'no x tag matches the sha256 of the upload' }
  return anchorKeys.actingKey(env, evt)
}

// ── quota (the host's people, and the grant ledger) ──────────────────────────
//
// The ledger is a pool of meaning (jwize 2026-09-25: state lives only in
// pools of meaning): each key's grant { quotaBytes, usedBytes, expiresAt } is
// the member of sign('host:grants') named by the key. Never listed, so never
// public — only GET /grant hands a key its own row. The KV namespace (GRANTS)
// that held it before is read as a drain source and never written.
//
// WHO GETS BYTES (jwize 2026-10-11: "we can't give hosting away for free";
// "Then we can share the host with our friends"). A host keeps bytes for its
// OWN PEOPLE (hostPeople): each zone's operator, every publisher bound to a
// site here (the aiAdmitted set — a claim binds its claimant to publish, not
// to be kept), and every key the operator lists in HOST_FRIENDS. They stand
// on PEOPLE_QUOTA_BYTES at least, their use counted across windows, the
// window rolled forward while they stay listed. A domain claimant stands on
// the claim allowance only while it is one of them too (decision d). Anyone
// else stands on the row they already hold, as it is: an unexpired grant
// keeps working until its fixed expiresAt (consume never extends it), and
// is never re-minted. Policy via env:
//   AUTO_GRANT           '0' (default): no grant is minted for a stranger.
//                        '1' brings back the open guest list — a fresh
//                        DEFAULT_QUOTA_BYTES grant on a first upload, and a
//                        fresh one again when it expires. Never on a host
//                        that cannot give its storage away.
//   HOST_FRIENDS         comma list of 64-hex pubkeys the operator shares the
//                        host with (a redeploy per friend; a self-service
//                        signed list comes later)
//   PEOPLE_QUOTA_BYTES   1073741824 (1 GiB) — the host's people
//   CLAIM_QUOTA_BYTES    1073741824 (1 GiB) — a listed claimant
//   DEFAULT_QUOTA_BYTES  104857600 (100 MB) — a guest, under AUTO_GRANT
//   GRANT_TTL_DAYS       90
//
// The quota is an anti-abuse throttle, not billing: a malicious uploader
// can waste granted bytes, never corrupt a reader (every read is sha256-
// gated at the client). Existing-object PUTs consume nothing — the bytes
// are already here. Missing and expired both close the door (403) unless
// AUTO_GRANT is on. Nothing here ever deletes a byte or a row.
//
// Last write wins; two racing uploads can under-count briefly. Acceptable
// for a throttle — the ceiling holds on the next read.

const HOST_GRANTS_MEANING = 'host:grants'
const HOST_AI_METERS_MEANING = 'host:ai-meters'

/** A private ledger row: the member of sign(meaning) named by the key. Read
 *  from the pool; a row only the KV namespace holds is carried into the pool
 *  the first time it is read (the KV entry is left as it was). */
async function readLedger(env, meaning, member, drainKey) {
  const key = `${await poolAddress(meaning)}/${member}`
  try {
    const object = await env.CONTENT?.get?.(key)
    if (object) return JSON.parse(await object.text())
  } catch { /* unreadable row — try the drain source */ }
  let drained = null
  try { drained = drainKey ? ((await env.GRANTS?.get?.(drainKey)) ?? null) : null } catch { drained = null }
  if (drained === null) return null
  let row = null
  try { row = JSON.parse(drained) } catch { return null }
  if (row !== null && env.CONTENT?.put) {
    try {
      await env.CONTENT.put(key, drained, { onlyIf: new Headers({ 'If-None-Match': '*' }),
        httpMetadata: { contentType: 'application/json; charset=utf-8' } })
    } catch { /* carried next time */ }
  }
  return row
}

async function writeLedger(env, meaning, member, row) {
  await env.CONTENT.put(`${await poolAddress(meaning)}/${member}`, JSON.stringify(row), {
    httpMetadata: { contentType: 'application/json; charset=utf-8' },
  })
}

const readGrant = (env, pubkey) => readLedger(env, HOST_GRANTS_MEANING, pubkey, pubkey)

/** A byte allowance from a var: the fallback when it is unset or blank — an
 *  empty var must never read as a 0-byte allowance. */
function allowance(raw, fallback) {
  if (raw === undefined || raw === null || String(raw).trim() === '') return fallback
  const n = Number(raw)
  return Number.isFinite(n) && n >= 0 ? n : fallback
}

function policy(env) {
  return {
    // OFF unless the deployment says '1' (jwize 2026-10-11): a host that
    // forgets the var gives nothing away.
    autoGrant: String(env.AUTO_GRANT ?? '0').trim() === '1',
    defaultQuota: Number(env.DEFAULT_QUOTA_BYTES ?? 104_857_600),
    peopleQuota: allowance(env.PEOPLE_QUOTA_BYTES, 1_073_741_824),
    claimQuota: allowance(env.CLAIM_QUOTA_BYTES, 1_073_741_824),
    ttlDays: Number(env.GRANT_TTL_DAYS ?? 90),
  }
}

/** HOST_FRIENDS: the keys the operator shares this host with — a comma list
 *  of 64-hex pubkeys, folded to lowercase; anything else in it is ignored. */
function hostFriends(env) {
  return String(env.HOST_FRIENDS || '').toLowerCase().split(',').map((s) => s.trim()).filter((s) => SIG_RE.test(s))
}

/** THE HOST'S PEOPLE — the only keys it keeps bytes for: every key it already
 *  admitted (aiAdmitted: each zone's operator and every bound publisher, never
 *  a claimant) and every friend the operator lists. */
async function hostPeople(env) {
  const people = await aiAdmitted(env)
  for (const friend of hostFriends(env)) people.add(friend)
  return people
}

/** What a key stands on here: the grant it holds, with the allowance this
 *  host gives it applied — never persisted (consume() writes it, only after
 *  bytes land). One person: max(held, PEOPLE_QUOTA_BYTES), raised to
 *  CLAIM_QUOTA_BYTES while it also holds an active claim (documentation/
 *  domain-claim.md — a claimed domain's hives live in this bucket), per
 *  WINDOW as the guest list was: its use counts inside the window it holds,
 *  and a lapsed (or absent) window starts a fresh one at zero — never a
 *  lifetime cap on the host's own people. Anyone else — a claimant the host
 *  does not list among its people too, a friend dropped from HOST_FRIENDS —
 *  stands on the row it holds until that row's own expiry, capped at the
 *  guest ceiling (DEFAULT_QUOTA_BYTES): a claim's or a friend's allowance
 *  ends with its listing (decision d). Upload and GET /grant both ask this,
 *  so the meter says what an upload would be told. */
async function standing(env, pubkey, p, now) {
  const held = await readGrant(env, pubkey)
  const grant = held && typeof held === 'object' ? held : null
  // A TENANT stands on its plan (documentation/hosted-tenants.md): the plan's
  // bytes at least, per window as the host's own people do, while the plan
  // is paid for or in its grace. Lapsed, it stands where anyone else does.
  const tenant = await tenantOf(env, pubkey, now)
  if (tenant && tenantWrites(tenant.standing)) {
    const open = !!grant && Number(grant.expiresAt || 0) > now
    return {
      quotaBytes: Math.max(Number(grant?.quotaBytes || 0), tenant.plan.bytes),
      usedBytes: open ? Number(grant.usedBytes || 0) : 0,
      expiresAt: open ? Number(grant.expiresAt) : now + p.ttlDays * 86_400,
    }
  }
  if (!(await hostPeople(env)).has(pubkey)) {
    return grant && { ...grant, quotaBytes: Math.min(Number(grant.quotaBytes || 0), p.defaultQuota) }
  }
  const claimed = await holdsActiveClaim(env, pubkey)
  const open = !!grant && Number(grant.expiresAt || 0) > now
  return {
    quotaBytes: Math.max(Number(grant?.quotaBytes || 0), p.peopleQuota, claimed ? p.claimQuota : 0),
    usedBytes: open ? Number(grant.usedBytes || 0) : 0,
    expiresAt: open ? Number(grant.expiresAt) : now + p.ttlDays * 86_400,
  }
}

// Would this pubkey be allowed to store `size` more bytes? Returns the
// (possibly freshly minted, NOT yet persisted) grant on ok — persistence
// happens in consume(), only after bytes actually land.
async function admit(env, pubkey, size) {
  const p = policy(env)
  const now = Math.floor(Date.now() / 1000)
  // A lapsed tenant writes nothing more here (reads go on for a while — the
  // visitors are not theirs to strand), unless the host keeps it for its own
  // reasons: an operator, a bound publisher, a friend.
  const tenant = await tenantOf(env, pubkey, now)
  if (tenant && !tenantWrites(tenant.standing) && !(await hostPeople(env)).has(pubkey)) {
    return { ok: false, kind: 'lapsed', reason: 'your hosting plan has lapsed — what you published stays readable for a while; renew to publish again' }
  }
  let grant = await standing(env, pubkey, p, now)
  const expired = !!grant && Number(grant.expiresAt || 0) <= now
  if (!grant || expired) {
    if (!p.autoGrant) {
      return {
        ok: false, kind: expired ? 'expired' : 'missing',
        reason: expired
          ? 'your hosting grant has expired — this host keeps bytes for its own people only; ask its operator to add your key'
          : 'this host keeps bytes for its own people only — ask its operator to add your key',
      }
    }
    grant = { quotaBytes: p.defaultQuota, usedBytes: 0, expiresAt: now + p.ttlDays * 86_400 }
  }
  if (Number(grant.usedBytes || 0) + size > Number(grant.quotaBytes || 0)) {
    return { ok: false, kind: 'exhausted', reason: 'hosting quota used up — this key has no room left for new bytes' }
  }
  return { ok: true, grant }
}

async function consume(env, pubkey, grant, size) {
  grant.usedBytes = Number(grant.usedBytes || 0) + size
  await writeLedger(env, HOST_GRANTS_MEANING, pubkey, grant)
}

// ── plans and tenants (documentation/hosted-tenants.md) ──────────────────────
//
// jwize 2026-10-18: "charge for hosting to get people initiated and move
// them along to host their own servers after." A PLAN is a resource — its
// bytes at their signature on the heap, listed as the member of
// sign('host:plans') named by that signature while the host offers it. Its
// terms never change: new terms are a new plan, and a tenant on the old one
// keeps it until they move. A TENANT is the member of sign('host:tenants')
// named by its key — private, like a grant: what the key is on, paid through
// when, and its sites. No name, no email, no card: billing identity lives
// with the payment provider, which only ever names the key.
//
// STANDING is derived from the paid-through date, never stored:
//   active   paid through a date still ahead
//   grace    TENANT_GRACE_DAYS (14) past it — full service, a notice
//   lapsed   TENANT_READ_DAYS (30) past the grace — writes stop, reads go on
//   dark     past that — the sites close (the door, step 3 of the design)
//
// Written by the operator now (PUT /tenants/<pubkey>); the payment
// provider's webhook will write the same row (sign-up, step 3).
const HOST_PLANS_MEANING = 'host:plans'
const HOST_TENANTS_MEANING = 'host:tenants'
/** The pools only the host itself writes, listed or not. An EMPTY, unlisted
 *  pool reads as a room pool to the room-member write, and the room branch of
 *  servePoolListing then lists it to anyone — so with AUTO_GRANT on, a
 *  stranger's signed room member set out a "plan" the operator never offered,
 *  and its bytes hash to their name (found by review, 2026-10-24, before any
 *  page read the pool). A room member is never written into one of these. */
const HOST_WRITTEN_POOL_MEANINGS = [HOST_PLANS_MEANING]
const PLAN_MAX_BYTES = 4_096

/** A plan's terms, or null when the bytes are not a plan. Every allowance
 *  is a count or a size — never a rate, never a record of anyone. */
function readPlan(raw) {
  let plan
  try { plan = typeof raw === 'string' ? JSON.parse(raw) : raw } catch { return null }
  if (!plan || typeof plan !== 'object' || Array.isArray(plan)) return null
  const name = String(plan.name || '').trim()
  const whole = (n) => Number.isInteger(n) && n >= 0
  if (!name || name.length > 64) return null
  if (!whole(plan.bytes) || !whole(plan.sites) || !whole(plan.rooms) || !whole(plan.people)) return null
  const out = { name, bytes: plan.bytes, sites: plan.sites, rooms: plan.rooms, people: plan.people }
  if (plan.price != null) {
    const price = plan.price
    if (!price || typeof price !== 'object' || !whole(price.amount) || !/^[a-z]{3}$/.test(String(price.currency || ''))
      || !['month', 'year'].includes(price.period)) return null
    out.price = { amount: price.amount, currency: price.currency, period: price.period }
  }
  return out
}

function tenantPolicy(env) {
  return {
    graceDays: allowance(env.TENANT_GRACE_DAYS, 14),
    readDays: allowance(env.TENANT_READ_DAYS, 30),
  }
}

function tenantStanding(record, env, now) {
  const until = Number(record?.until || 0)
  const { graceDays, readDays } = tenantPolicy(env)
  if (now <= until) return 'active'
  if (now <= until + graceDays * 86_400) return 'grace'
  if (now <= until + (graceDays + readDays) * 86_400) return 'lapsed'
  return 'dark'
}
const tenantWrites = (standing) => standing === 'active' || standing === 'grace'

/** The plan held at a signature on the heap, or null. */
async function heldPlan(env, sig) {
  if (!SIG_RE.test(String(sig || ''))) return null
  const bytes = await heldCreationBytes(env, sig, PLAN_MAX_BYTES)
  return bytes ? readPlan(new TextDecoder().decode(bytes)) : null
}

/** A key's tenant record with its plan and standing, or null when the key
 *  is no tenant (or its plan's bytes are gone — a record without terms). */
async function tenantOf(env, pubkey, now) {
  const record = await readLedger(env, HOST_TENANTS_MEANING, pubkey)
  if (!record || typeof record !== 'object') return null
  const plan = await heldPlan(env, record.plan)
  if (!plan) return null
  return { record, plan, standing: tenantStanding(record, env, now) }
}

// ── the invitation door ──────────────────────────────────────────────────────
//
// A meeting on a zone starts with a pass signed by the host's secret. The
// door hands one out only to a key that hosts meetings here: the zone's
// operator, or a key the operator lists in SESSION_HOSTS. The secret never
// leaves the worker; the caller proves itself with one signed request.
function sessionHosts(env, zone) {
  let listed
  try { listed = JSON.parse(String(env.SESSION_HOSTS || '[]')) } catch { listed = [] }
  return [
    ...siteOperators(env).filter(([name]) => name === zone).map(([, operator]) => operator),
    ...(Array.isArray(listed) ? listed : []).map((key) => String(key || '').trim().toLowerCase()).filter((key) => SIG_RE.test(key)),
  ]
}

async function sessionInvite(request, env, origin, zone, readCapped) {
  if (request.method === 'GET') return inviteDoorPage()
  // A hive asks from its own origin (`session <domain>`), so a browser asks
  // first whether it may. Saying yes opens nothing: the door answers a
  // signature in the request and no cookie, so every origin stands where a
  // terminal already stands.
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
  if (request.method !== 'POST') return text(405, 'an invitation is asked for with POST')
  if (!env.SESSION_STORE || !(String(env.SESSION_SECRET || '').length >= 32)) return text(503, 'meetings are not set up on this host')
  const auth = await verifyNip98(request, parseAuthEvent(request), 'POST', env)
  if (!auth.ok) return text(401, auth.reason)
  if (!sessionHosts(env, zone).includes(auth.pubkey)) return text(403, 'only the keys that host meetings here issue invitations')
  const bytes = await readCapped(request, 200)
  if (!bytes) return text(413, 'an invitation is {seats, hours}')
  // The signature names the exact request: what is asked for travels in the
  // payload tag, so a signed request cannot be re-sent with other numbers.
  const asked = parseAuthEvent(request)
  if (String(tagValue(asked, 'payload') || '').toLowerCase() !== await sha256Hex(bytes)) return text(401, 'auth payload tag does not match the request body')
  let input
  try { input = JSON.parse(new TextDecoder().decode(bytes)) } catch { return text(400, 'an invitation is {seats, hours}') }
  const { seats, hours } = input || {}
  if (!Number.isInteger(seats) || seats < 1 || seats > 50 || !Number.isInteger(hours) || hours < 1 || hours > 24) {
    return text(400, 'an invitation is {seats: 1 to 50, hours: 1 to 24}')
  }
  // One signed request, one invitation: its id is kept, and a second arrival
  // of the same request inside the freshness window makes nothing.
  if (!await env.SESSION_STORE.put('invite:' + String(asked.id).toLowerCase(), '1', { onlyIf: { etagDoesNotMatch: '*' } })) return text(409, 'this request already made its invitation')
  const expires = Date.now() + hours * 3600000
  const link = await sessionPass(origin, env.SESSION_SECRET, expires, seats)
  return json(200, { link, qr: qrSvg(link), expires, seats }, { 'Cache-Control': 'no-store' })
}

const isOperator = (env, pubkey) => siteOperators(env).some(([, operator]) => operator === pubkey)

// GET /plans — what this host offers, newest terms last: every member of the
// plans pool whose bytes are a plan. Open: a price is for anyone to read.
async function getPlans(request, env) {
  const members = await poolMembers(env, HOST_PLANS_MEANING)
  const plans = []
  for (const { name } of members) {
    const plan = await heldPlan(env, name)
    if (plan) plans.push({ sig: name, ...plan })
  }
  plans.sort((a, b) => a.price?.amount - b.price?.amount || a.name.localeCompare(b.name))
  return json(200, { plans }, { 'Cache-Control': 'no-store' })
}

// POST /plans — the operator offers a plan: its bytes land at their signature
// and the pool lists it. The same terms twice are the same plan.
async function postPlan(request, env) {
  const auth = await verifyNip98(request, parseAuthEvent(request), 'POST', env)
  if (!auth.ok) return text(401, auth.reason)
  if (!isOperator(env, auth.pubkey)) return text(403, 'only this host\'s operators offer plans')
  let raw
  try { raw = await request.text() } catch { return text(400, 'no plan') }
  if (raw.length > PLAN_MAX_BYTES) return text(413, 'a plan is a few terms, not a document')
  const plan = readPlan(raw)
  if (!plan) return text(400, 'a plan is {name, bytes, sites, rooms, people, price?: {amount, currency, period}}')
  const bytes = new TextEncoder().encode(JSON.stringify(plan))
  const sig = await sha256Hex(bytes)
  const held = await env.CONTENT.head(sig)
  if (!held) {
    await env.CONTENT.put(sig, bytes, { httpMetadata: { contentType: 'application/json; charset=utf-8' }, customMetadata: { owner: auth.pubkey } })
  }
  const member = `${await poolAddress(HOST_PLANS_MEANING)}/${sig}`
  const listed = await env.CONTENT.head(member)
  if (!listed) await env.CONTENT.put(member, bytes, { httpMetadata: { contentType: 'application/json; charset=utf-8' } })
  return json(listed ? 200 : 201, { sig, ...plan }, { 'Cache-Control': 'no-store' })
}

// DELETE /plans/<sig> — withdrawn from offer. The bytes stay: a tenant on it
// keeps its terms, and the record keeps pointing at something.
async function deletePlan(request, env, sig) {
  const auth = await verifyNip98(request, parseAuthEvent(request), 'DELETE', env)
  if (!auth.ok) return text(401, auth.reason)
  if (!isOperator(env, auth.pubkey)) return text(403, 'only this host\'s operators withdraw plans')
  await env.CONTENT.delete(`${await poolAddress(HOST_PLANS_MEANING)}/${sig}`)
  return json(200, { sig, offered: false }, { 'Cache-Control': 'no-store' })
}

// PUT /tenants/<pubkey> — the operator (and later the payment webhook) puts
// a key on a plan, paid through `until`. Body: {plan, until, sites?,
// customer?}. The plan must be bytes this heap holds — offered or withdrawn.
async function putTenant(request, env, pubkey) {
  const auth = await verifyNip98(request, parseAuthEvent(request), 'PUT', env)
  if (!auth.ok) return text(401, auth.reason)
  if (!isOperator(env, auth.pubkey)) return text(403, 'only this host\'s operators set tenants')
  let body
  try { body = await request.json() } catch { return text(400, 'body is not JSON') }
  const plan = String(body?.plan || '').toLowerCase()
  if (!await heldPlan(env, plan)) return text(400, 'plan is not a plan this host holds')
  const until = Number(body?.until)
  if (!Number.isInteger(until) || until <= 0) return text(400, 'until is the paid-through time, in seconds')
  const sites = [...new Set((Array.isArray(body?.sites) ? body.sites : []).map((s) => String(s || '').trim().toLowerCase()).filter(validHostName))]
  const now = Math.floor(Date.now() / 1000)
  const previous = await readLedger(env, HOST_TENANTS_MEANING, pubkey)
  const record = { pubkey, plan, until, sites, since: Number(previous?.since) || now }
  if (body?.customer != null) record.customer = String(body.customer).slice(0, 128)
  else if (previous?.customer) record.customer = previous.customer
  await writeLedger(env, HOST_TENANTS_MEANING, pubkey, record)
  return json(previous ? 200 : 201, { ...record, standing: tenantStanding(record, env, now) }, { 'Cache-Control': 'no-store' })
}

// GET /tenant — a key reads its own row: the record, its standing and the
// plan's terms. Never anyone else's.
async function getTenant(request, env) {
  const auth = await verifyNip98(request, parseAuthEvent(request), 'GET', env)
  if (!auth.ok) return text(401, auth.reason)
  const now = Math.floor(Date.now() / 1000)
  const tenant = await tenantOf(env, auth.pubkey, now)
  if (!tenant) return json(200, { standing: 'none' }, { 'Cache-Control': 'no-store' })
  const { graceDays, readDays } = tenantPolicy(env)
  return json(200, {
    ...tenant.record, standing: tenant.standing, plan: { sig: tenant.record.plan, ...tenant.plan },
    graceUntil: tenant.record.until + graceDays * 86_400,
    readUntil: tenant.record.until + (graceDays + readDays) * 86_400,
  }, { 'Cache-Control': 'no-store' })
}

// ── read side (BUD-01) ───────────────────────────────────────────────────────

function blobHeaders(sig, obj, contentLength) {
  return {
    'Content-Type': obj.httpMetadata?.contentType || 'application/octet-stream',
    'Content-Length': String(contentLength),
    'ETag': `"${sig}"`,
    'Accept-Ranges': 'bytes',
    'Cache-Control': IMMUTABLE,
    // The bytes are immutable but their MIME depends on what the REQUEST is
    // for (module imports get text/javascript), and text goes out gzipped to
    // a client that takes it (gzipBlob) — cache per purpose and encoding.
    'Vary': 'Sec-Fetch-Dest, Accept-Encoding',
    // Strangers' bytes must never become pages acting under this domain:
    // sandbox neuters scripts/forms/top-nav on anything a browser would
    // render (HTML/SVG/XML), nosniff stops type-guessing around it. Media,
    // JSON, and octet-stream consumers are unaffected — hive clients fetch
    // and hash-verify bytes; they never render this origin directly.
    'Content-Security-Policy': 'sandbox',
    'X-Content-Type-Options': 'nosniff',
    ...CORS,
  }
}

// A name suffix (`/<sig>/chrome.css`) declares the PRESENTATION type the way
// a module import does: content-addressed storage holds most bytes as
// octet-stream, and with nosniff the browser refuses those as stylesheets or
// images. sha256 gating is unchanged — the extension only picks the MIME.
const SUFFIX_TYPES = {
  css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8', json: 'application/json; charset=utf-8',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
  webp: 'image/webp', svg: 'image/svg+xml', ico: 'image/x-icon',
  woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', otf: 'font/otf',
  mp3: 'audio/mpeg', mp4: 'video/mp4', webm: 'video/webm', wav: 'audio/wav',
  txt: 'text/plain; charset=utf-8', md: 'text/markdown; charset=utf-8',
}
function suffixType(pathname) {
  const dot = pathname.lastIndexOf('.')
  if (dot < 0) return null
  return SUFFIX_TYPES[pathname.slice(dot + 1).toLowerCase()] ?? null
}

async function serveBlob(request, env, sig, typeOverride) {
  // If-None-Match short-circuit, no R2 op. Content-addressing makes this
  // correct for the tags this host vouches for: the strong `"<sig>"` (the
  // stored bytes) and `W/"<sig>.gz"` (the same bytes, encoded once by the
  // runtime). A bare `W/"<sig>"` is the tag of the hand-gzipped era, when a
  // module or /content/ read could leave gzipped twice — a copy cached then
  // may not hash to its sig, so it gets the bytes again, never a 304. That
  // heals only a copy the browser revalidates: one it still holds as fresh
  // (immutable, a year) is never asked about, and only the client can drop it.
  const unmodified = String(request.headers.get('if-none-match') || '').split(',').map((tag) => tag.trim())
    .find((tag) => tag === `"${sig}"` || tag === sig || tag === `W/"${sig}.gz"`)
  if (unmodified) {
    return new Response(null, { status: 304, headers: { 'ETag': unmodified === sig ? `"${sig}"` : unmodified, 'Cache-Control': IMMUTABLE, ...CORS } })
  }

  // HEAD ONLY: a withdrawn object answers as a miss, so nothing tells it
  // apart from bytes never held — unless it is kept (readStanding: its grace
  // window, its branch's public history, its owner's signed read), and a kept
  // read is never cached as immutable: it may stop being served.
  let standing = 'open'
  const hidden = async (object) => (standing = await readStanding(request, env, object.customMetadata)) === 'hidden'
  const headersFor = (obj, len) => {
    const h = blobHeaders(sig, obj, len)
    if (typeOverride) h['Content-Type'] = typeOverride
    if (standing === 'kept') h['Cache-Control'] = KEPT_CACHE
    return h
  }

  if (request.method === 'HEAD') {
    const head = await env.CONTENT.head(sig)
    if (!head || await hidden(head)) return text(404, 'sig not held')
    return new Response(null, { status: 200, headers: headersFor(head, head.size) })
  }

  // Range per BUD-01: hand the Range header straight to R2; an
  // unsatisfiable/garbled range throws → 416 with the full size.
  const ranged = request.headers.has('range')
  let object
  try {
    object = await env.CONTENT.get(sig, ranged ? { range: request.headers } : undefined)
  } catch {
    const head = await env.CONTENT.head(sig)
    if (!head || await hidden(head)) return text(404, 'sig not held')
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${head.size}`, ...CORS } })
  }
  if (!object) return text(404, 'sig not held')
  if (await hidden(object)) {
    try { await object.body?.cancel?.() } catch { /* released */ }
    return text(404, 'sig not held')
  }

  if (ranged && object.range) {
    const size = object.size
    const offset = object.range.suffix != null ? size - object.range.suffix : (object.range.offset ?? 0)
    const length = object.range.suffix != null ? object.range.suffix : (object.range.length ?? size - offset)
    return new Response(object.body, {
      status: 206,
      headers: { ...headersFor(object, length), 'Content-Range': `bytes ${offset}-${offset + length - 1}/${size}` },
    })
  }
  if (takesGzip(request) && object.size >= GZIP_MIN && object.size <= GZIP_MAX) {
    return gzipBlob(sig, new Uint8Array(await object.arrayBuffer()), headersFor(object, object.size))
  }
  return new Response(object.body, { status: 200, headers: headersFor(object, object.size) })
}

// TEXT GOES OUT COMPRESSED (jwize 2026-10-18: the published experience must
// show soon). The edge compresses only the types it recognises, and content-
// addressed bytes are mostly stored as octet-stream, so a published page went
// out raw: the business card's page, 975 KB on the wire, is 272 KB gzipped.
// A whole read of text-shaped bytes, for a client that takes gzip, is gzipped
// HERE, whatever the zone's own settings. Binary is left as it is (pictures,
// fonts and archives are compressed already), and a range read stays exact.
const GZIP_MIN = 1024
const GZIP_MAX = 8 * 1024 * 1024
const takesGzip = (request) => /\bgzip\b/i.test(String(request.headers.get('accept-encoding') || ''))
/** Text-shaped: the opening KB holds no control byte but tab, newline, form
 *  feed, carriage return and escape — a picture, font or archive header does. */
function looksLikeText(bytes) {
  const n = Math.min(bytes.length, 1024)
  for (let i = 0; i < n; i++) {
    const b = bytes[i]
    if (b === 0x7f || (b < 0x20 && b !== 9 && b !== 10 && b !== 12 && b !== 13 && b !== 27)) return false
  }
  return true
}
function gzipBlob(sig, bytes, headers) {
  if (!looksLikeText(bytes)) return new Response(bytes, { status: 200, headers })
  // Its own weak tag: a revalidation that names it is answered 304, while the
  // hand-gzipped era's bare W/"<sig>" is not (serveBlob).
  const encoded = { ...headers, 'Content-Encoding': 'gzip', 'ETag': `W/"${sig}.gz"` }
  delete encoded['Content-Length']
  delete encoded['Accept-Ranges']
  // THE RUNTIME ENCODES: the body leaves here as the stored bytes, and the
  // header asks for gzip (encodeBody 'automatic', the default). A body gzipped
  // by hand had to carry `encodeBody: 'manual'`, and that flag does not survive
  // a Response re-wrapped with copied headers — asScript, the module path, does
  // exactly that — so the runtime gzipped the gzip, and the bytes a reader got
  // no longer hashed to their signature (found live 2026-10-22 on every R2-held
  // text atom of 1 KB or more read at /content/<sig> or as a module). A header
  // survives any re-wrap: one encode, always.
  return new Response(bytes, { status: 200, headers: encoded })
}

// /content/<sig> — a signed module import from the visitor engine. The same
// immutable blob as the flat read, re-typed: ES modules are refused by the
// browser unless the response carries a JavaScript MIME, and content-addressed
// storage often holds them as octet-stream (or worse, the SPA fallback served
// index.html here). sha256 gating is unchanged — the type is presentation.
async function serveModule(request, env, sig) {
  // The deployed renderer package ships its modules as extension-less
  // content/<sig> asset files — served first (edge-cached), but with no
  // extension the asset host guesses no MIME at all. Fall back to the R2
  // heap for modules that arrive by publish rather than by deploy.
  let response = null
  if (env.ASSETS?.fetch) {
    // The renderer package ships its modules as content/<sig> asset files;
    // probe that shape regardless of which URL shape the import used, so
    // flat-root module imports find deploy-shipped modules too.
    const assetUrl = new URL(request.url)
    assetUrl.pathname = `/content/${sig}`
    response = await env.ASSETS.fetch(new Request(assetUrl, request))
  }
  if (!response || response.status === 404) response = await serveBlob(request, env, sig)
  return asScript(response)
}

/** `/content/<sig>` on a door: this bucket, else the zone's farm. */
async function serveDoorModule(request, env, deployed, sig) {
  const module = await serveModule(request, env, sig)
  if (module.status !== 404 || !await readThroughFarm(deployed, new URL(request.url).hostname, sig)) return module
  return serveModule(request, env, sig)
}

/** The same bytes, typed as a module — a miss or an error is left as it is. */
function asScript(response) {
  if (response.status !== 200 && response.status !== 206 && response.status !== 304) return response
  const headers = new Headers(response.headers)
  headers.set('Content-Type', 'text/javascript; charset=utf-8')
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

/** Bytes the farm just gave this heap say so — the publish's replication
 *  (replicate-public-host.ts) counts what each run copied by it. */
function readThrough(response, from = 'farm') {
  if (response.ok) response.headers.set('X-Read-Through', from)
  return response
}

// ── write side ───────────────────────────────────────────────────────────────

// Shared store: existence → quota → put → meter. Returns a shape the two
// routes dress differently (plain text for /<sig>, BUD-02 descriptor for
// /upload). `size`/`type` reflect what the bucket holds after the call.
async function storeBlob(env, pubkey, sig, body, contentType) {
  const existing = await env.CONTENT.head(sig)
  if (existing) {
    // Same sig == same bytes — nothing to write, nothing to meter. But a
    // SECOND publisher now relies on them: mark the object shared, so the
    // first uploader's "remove from my hosts" can never take it away (see
    // forgetSigs). Rare — identical bytes from two keys — and one rewrite.
    const claim = existing.customMetadata ?? {}
    const type = existing.httpMetadata?.contentType || 'application/octet-stream'
    const theirs = claim.owner && claim.owner !== pubkey
    // Uploaded again — by its owner (a revert) or by another key — withdrawn
    // bytes are servable again (head only, below).
    if ((theirs && claim.shared !== '1') || withdrawn(claim)) {
      const kept = { owner: claim.owner }
      if (theirs || claim.shared === '1') kept.shared = '1'
      const obj = await env.CONTENT.get(sig)
      if (obj) await env.CONTENT.put(sig, obj.body, { httpMetadata: { contentType: type }, customMetadata: kept })
    }
    return { outcome: 'exists', size: existing.size, type }
  }
  const adm = await admit(env, pubkey, body.byteLength)
  if (!adm.ok) return { outcome: 'denied', kind: adm.kind, reason: adm.reason }
  const type = contentType || 'application/octet-stream'
  // THE CLAIM: who put these bytes here. Only an object its owner alone
  // claims can ever be forgotten; anything stored before claims existed has
  // none, and is never deleted.
  await env.CONTENT.put(sig, body, { httpMetadata: { contentType: type }, customMetadata: { owner: pubkey } })
  await consume(env, pubkey, adm.grant, body.byteLength)
  return { outcome: 'stored', size: body.byteLength, type }
}

// POST /forget — REMOVE FROM MY HOSTS (documentation/remove-from-my-hosts.md).
// A publisher (NIP-98, method POST) names sigs it no longer wants held. Each
// is deleted only when the publisher is its sole claimant: the object's owner
// is this key and no other publisher ever uploaded the same bytes. Unclaimed
// (stored before claims), shared, someone else's, or a head the publisher's
// own index still names: kept, with the reason. Deleting is the host
// forgetting — anyone who already holds the bytes keeps them.
const FORGET_MAX = 1000

async function forgetSigs(request, env) {
  const auth = await verifyNip98(request, parseAuthEvent(request), 'POST', env)
  if (!auth.ok) return text(401, auth.reason)
  let body
  try { body = await request.json() } catch { return text(400, 'body is not JSON') }
  const sigs = [...new Set((Array.isArray(body?.sigs) ? body.sigs : []).map((s) => String(s || '').toLowerCase()))]
    .filter((s) => SIG_RE.test(s))
  if (sigs.length === 0) return text(400, 'no sigs named')
  if (sigs.length > FORGET_MAX) return text(413, `at most ${FORGET_MAX} sigs per call`)
  const heads = await publisherHeads(env, await verifiedIndex(env, auth.pubkey))
  const removed = []
  const kept = {}
  const deletable = []
  for (const sig of sigs) {
    if (heads.has(sig)) { kept[sig] = 'still-open'; continue }
    const head = await env.CONTENT.head(sig)
    if (!head) { kept[sig] = 'not-held'; continue }
    const claim = head.customMetadata ?? {}
    if (!claim.owner) { kept[sig] = 'unclaimed'; continue }
    if (claim.owner !== auth.pubkey) { kept[sig] = 'not-yours'; continue }
    if (claim.shared === '1') { kept[sig] = 'shared'; continue }
    deletable.push(sig)
  }
  if (deletable.length) {
    // The forget generation moves BEFORE anything is deleted: every package
    // verdict kept until now stops counting, a walk already in flight keeps
    // the old generation, and a forget that fails here has deleted nothing.
    // It moves AGAIN after the deletes, even when one throws: a walk that
    // began between the moves may have headed a leaf before its delete, and
    // its verdict must count for nothing. Only a walk that starts after the
    // last delete can earn a current one.
    try { await moveForgetGeneration(env) } catch {
      return text(503, 'the forget generation could not move; nothing was deleted')
    }
    try {
      for (const sig of deletable) {
        // The claim is checked again right before its delete: another
        // publisher may have uploaded the same bytes since the first pass.
        const claim = (await env.CONTENT.head(sig))?.customMetadata
        if (!claim) { kept[sig] = 'not-held'; continue }
        if (claim.owner !== auth.pubkey) { kept[sig] = 'not-yours'; continue }
        if (claim.shared === '1') { kept[sig] = 'shared'; continue }
        await env.CONTENT.delete(sig)
        removed.push(sig)
      }
    } finally {
      packageMemo(env).whole.clear()
      try { await moveForgetGeneration(env) } catch { /* the trust window bounds it */ }
    }
    try { await clearWholeVerdicts(env) } catch { /* retired already; the sweep is tidiness */ }
  }
  return json(200, { removed, kept }, { 'Cache-Control': 'no-store' })
}

/** Every head a publisher's index keeps open: each root, each offering's head
 *  and the layer that head names. Nothing these reach is ever forgotten or
 *  withdrawn. sig → the key that opens it: the root's lineage key, or
 *  `offer:<location>` (MANY_ROOTS when two keys name the same sig) — head
 *  only attributes what a head move withdraws to the branch that reached it. */
async function publisherHeads(env, index) {
  const heads = new Map()
  const name = (sig, key) => heads.set(sig, heads.has(sig) && heads.get(sig) !== key ? MANY_ROOTS : key)
  for (const [key, raw] of Object.entries(index?.roots ?? {})) {
    const sig = String(raw).toLowerCase()
    if (SIG_RE.test(sig)) name(sig, key)
  }
  for (const [location, offer] of Object.entries(index?.offerings ?? {})) {
    if (!SIG_RE.test(String(offer?.head || ''))) continue
    name(offer.head, `offer:${location}`)
    const metaBytes = await heldCreationBytes(env, offer.head, 65_536)
    if (metaBytes) {
      try {
        const meta = JSON.parse(new TextDecoder().decode(metaBytes))
        if (SIG_RE.test(String(meta?.layer || ''))) name(meta.layer, `offer:${location}`)
      } catch { /* A malformed head cannot name a protected layer. */ }
    }
  }
  return heads
}

// ── head only (documentation/hosted-tenants.md, "Head only") ─────────────────
//
// jwize 2026-10-18: "Only the head identifier is exposed; we should be careful
// where the old signature can be systematically cached by an attacker." An old
// version a publisher edited away stayed readable at its signature forever, to
// anyone who saved the address — and anyone can save every address by walking
// old layers.
//
// So when a publisher's index moves, what its OLD heads reached and its new
// heads no longer reach is WITHDRAWN: the object is marked, its bytes stay
// (the publisher's own history, and the way out, need them), and a read of it
// answers exactly as a miss does. Only what that publisher alone put here is
// ever withdrawn — never bytes another key uploaded too (`shared`), never
// bytes stored before claims existed. Reached again — a revert, a re-upload,
// another publisher's head — and it is servable again. The publisher's own
// signed read (NIP-98 GET) still gets it.
//
// The heap is shared by everything (packages, pools, swarm tiles), so this is
// a DENY mark on what a head move left behind, never an allowlist of reached
// signatures: nothing that was never in a head is touched.
//
// A walk that runs out of budget withdraws nothing (complete or absent), and
// so does a move whose CURRENT heads are not all held: what they reach cannot
// be known, so nothing may be called left behind (fail closed). Off unless
// HEAD_ONLY is "1"; before turning it on, the operator walks every held index
// once (POST /reach) so bytes one key uploaded and another key's pages use are
// marked shared first.
//
// THE REACH RULE is the Rust host's (hypercomb-client crates/serve genome.rs
// `harvest`): a JSON member's string values that are a whole signature, in
// every field but the REFERENT fields — `prev` (a succession's previous stage
// list), a restore point's `seal`, identities. Those point at the past and are
// never part of the present, so the current head never keeps an old one served.
//
// PUBLIC HISTORY (hosted-tenants.md, "Public history"): a branch whose current
// head carries a `publish:history` decoration with payload {public: true}
// keeps its earlier versions served. Each withdrawal names the branch whose old
// head reached it (`root`) and when (`at`); a move writes the set of this
// key's branches that are public now (the private `history:public` pool), and
// a withdrawn object is served while its branch is in that set — unless the
// host declines (PUBLIC_HISTORY "0"). Bytes two branches reached carry no
// `root`, and stay withdrawn unless the owner reads them.
//
// GRACE: a withdrawn object stays readable for GRACE_MS after `at`, so an
// install or a visitor mid-walk finishes on the version it started. Those
// reads — and the public-history ones — carry a short private cache, never
// the year-long immutable one.
const REACH_READS_MAX = 2000
const REACH_MEMBER_MAX = 65_536
const REACH_BATCH = 48
const GRACE_MS = 10 * 60_000
const KEPT_CACHE = 'private, max-age=60'
/** The REFERENT fields — genome.rs REFERENT_FIELDS, core edge-registry.ts. */
const REFERENT_FIELDS = new Set(['groupSig', 'targetSig', 'prev', 'pubkey', 'seal'])
/** A sig two keys of one index name: attributed to no single branch. */
const MANY_ROOTS = '\u0000many'
const ROOT_ATTRIBUTION_MAX = 256
const HISTORY_PUBLIC_MEANING = 'history:public'
const PUBLISH_HISTORY_KIND = 'publish:history'
const DECORATIONS_READ_MAX = 64
const headOnly = (env) => String(env?.HEAD_ONLY || '') === '1'
const withdrawn = (claim) => claim?.withdrawn === '1'
/** The host's consent to honour a branch's public-history mark (default yes). */
const hostKeepsHistory = (env) => String(env?.PUBLIC_HISTORY ?? '').trim() !== '0'
function inGrace(claim, now = Date.now()) {
  const at = Number(claim?.at)
  return Number.isFinite(at) && at > 0 && now - at < GRACE_MS
}
/** A root key that names a layer head — a branch. `install:`, `plan:`,
 *  `binding:`, `pool:`, `listed:` (`stage:` before it), `shared:`, `follow:`, `event:` and every other
 *  `word:` key name something else, and never carry the mark. */
const branchRoot = (key) => !!key && !/^[a-z0-9-]+:/i.test(key)
/** An install channel's root (`install:<name>`): its revisions never withdraw. */
const packageRoot = (key) => typeof key === 'string' && key.startsWith('install:')

/** The sigs a JSON value reaches: whole-signature strings, referents skipped. */
function harvestSigs(value, out) {
  if (typeof value === 'string') {
    const sig = value.trim().toLowerCase()
    if (SIG_RE.test(sig)) out.push(sig)
  } else if (Array.isArray(value)) {
    for (const item of value) harvestSigs(item, out)
  } else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) if (!REFERENT_FIELDS.has(key)) harvestSigs(item, out)
  }
  return out
}

/** What the heads reach. A large member is reached, not read. Returns
 *  reached (sig → its claim, {} when it has none), origin (sig → the one
 *  head key that reached it, MANY_ROOTS when several did), missing (how many
 *  of the heads themselves are not held) and complete (false when the read
 *  budget ran out before the walk did). `heads` is a Map sig → key or any
 *  iterable of sigs. */
async function reachOf(env, heads) {
  const labelled = heads instanceof Map ? heads : new Map([...heads].map((sig) => [sig, '']))
  const reached = new Map()
  const edges = new Map()
  const seen = new Set(labelled.keys())
  let frontier = [...labelled.keys()]
  let reads = 0
  let missing = 0
  let complete = true
  const decoder = new TextDecoder()
  while (frontier.length) {
    if (reads + frontier.length > REACH_READS_MAX) { complete = false; break }
    reads += frontier.length
    const next = []
    for (let at = 0; at < frontier.length; at += REACH_BATCH) {
      const read = await Promise.all(frontier.slice(at, at + REACH_BATCH).map(async (sig) => {
        const object = await env.CONTENT.get(sig)
        if (!object) return [sig, null, null]
        const claim = object.customMetadata ?? {}
        if (object.size > REACH_MEMBER_MAX) {
          try { await object.body?.cancel?.() } catch { /* released */ }
          return [sig, claim, null]
        }
        return [sig, claim, new Uint8Array(await object.arrayBuffer())]
      }))
      for (const [sig, claim, bytes] of read) {
        if (!claim) { if (labelled.has(sig)) missing++; continue }
        reached.set(sig, claim)
        if (!bytes) continue
        const text = decoder.decode(bytes)
        if (!/^\s*[[{]/.test(text)) continue
        let value
        try { value = JSON.parse(text) } catch { continue }
        const refs = [...new Set(harvestSigs(value, []))]
        edges.set(sig, refs)
        for (const ref of refs) if (!seen.has(ref)) { seen.add(ref); next.push(ref) }
      }
    }
    frontier = next
  }
  // Which head reached what: each sig's label moves none → one key → many at
  // most, so the propagation is bounded by twice the edges.
  const origin = new Map()
  const work = [...labelled]
  while (work.length) {
    const [sig, key] = work.pop()
    const was = origin.get(sig)
    if (was === key || was === MANY_ROOTS) continue
    const now = was === undefined ? key : MANY_ROOTS
    origin.set(sig, now)
    for (const ref of edges.get(sig) ?? []) work.push([ref, now])
  }
  return { reached, origin, missing, complete }
}

/** Rewrite an object's claim. R2 keeps metadata only with the bytes, so the
 *  bytes go back with it — the same rewrite storeBlob makes to mark shared. */
async function reclaim(env, sig, claim) {
  const object = await env.CONTENT.get(sig)
  if (!object) return
  await env.CONTENT.put(sig, object.body, {
    httpMetadata: { contentType: object.httpMetadata?.contentType || 'application/octet-stream' },
    customMetadata: claim,
  })
}

/** What `pubkey`'s heads reach is servable, and marked shared where another
 *  key put it here — so that key's head moving can never withdraw it. */
async function keepReached(env, pubkey, reached) {
  for (const [sig, claim] of reached) {
    const theirs = claim.owner && claim.owner !== pubkey
    if (!withdrawn(claim) && !(theirs && claim.shared !== '1')) continue
    const kept = { owner: claim.owner }
    if (theirs || claim.shared === '1') kept.shared = '1'
    await reclaim(env, sig, kept)
  }
}

/** An index moved from `before` to `after`: withdraw what only the old heads
 *  reached and only this key put here, each named by the branch that reached
 *  it and stamped with the time. Returns how many were withdrawn, or null when
 *  a walk ran out of budget or a current head is not held (nothing is
 *  withdrawn then; what the current heads do reach is still kept). */
async function withdrawSuperseded(env, pubkey, before, after) {
  const was = await publisherHeads(env, before)
  const now = await publisherHeads(env, after)
  // PACKAGE HISTORY IS ALWAYS PUBLIC (jwize 2026-10-25). An install channel's
  // old revisions are build history every install may repair from or roll
  // back to, never private edits — so what an old `install:*` root reached
  // is never withdrawn, whatever else reached it too.
  const packages = new Map([...was].filter(([, key]) => packageRoot(key)))
  const [old, current, kept] = await Promise.all([reachOf(env, was), reachOf(env, now), reachOf(env, packages)])
  await keepReached(env, pubkey, current.reached)
  if (!old.complete || !current.complete || !kept.complete || current.missing > 0) return null
  const at = String(Date.now())
  let count = 0
  for (const [sig, claim] of old.reached) {
    if (current.reached.has(sig) || kept.reached.has(sig) || claim.owner !== pubkey || claim.shared === '1' || withdrawn(claim)) continue
    const root = old.origin.get(sig)
    const mark = { owner: claim.owner, withdrawn: '1', at }
    if (typeof root === 'string' && root !== MANY_ROOTS && branchRoot(root) && root.length <= ROOT_ATTRIBUTION_MAX) mark.root = root
    await reclaim(env, sig, mark)
    count++
  }
  // A landing pack stamped for the previous standing would still name these
  // members. Moving the epoch makes the next read filter; it does not walk
  // them here. /forget does not move it — a missing member stays 'open'.
  if (count > 0) await bumpPackStanding(env)
  return count
}

/** A JSON value held at `sig` that hashes to it, or null. */
async function heldJson(env, sig, maxBytes) {
  if (!SIG_RE.test(String(sig || ''))) return null
  const bytes = await heldCreationBytes(env, sig, maxBytes)
  if (!bytes) return null
  try { return JSON.parse(new TextDecoder().decode(bytes)) } catch { return null }
}

/** Does this branch head say its history is public? The head is the layer
 *  or an envelope whose payload is the layer ({meta:1, layer}); its
 *  `decorations` slot names records, and one {kind:'publish:history',
 *  payload:{public:true}} says yes. Anything absent or unreadable: no. */
async function headKeepsHistory(env, head) {
  let layer = await heldJson(env, head, 1_048_576)
  if (layer && layer.meta === 1 && SIG_RE.test(String(layer.layer || ''))) layer = await heldJson(env, layer.layer, 1_048_576)
  const decorations = Array.isArray(layer?.decorations) ? layer.decorations : []
  for (const sig of decorations.slice(0, DECORATIONS_READ_MAX)) {
    let record = await heldJson(env, String(sig || '').toLowerCase(), 65_536)
    if (record && record.meta === 1 && SIG_RE.test(String(record.resource || ''))) record = await heldJson(env, record.resource, 65_536)
    if (record?.kind === PUBLISH_HISTORY_KIND && record?.payload?.public === true) return true
  }
  return false
}

/** The branches of an index whose current head is public, as the record a
 *  move writes: {roots: {lineageKey: head}, at}. */
async function publicBranches(env, index) {
  const roots = {}
  for (const [key, raw] of Object.entries(index?.roots ?? {})) {
    const head = String(raw || '').toLowerCase()
    if (!branchRoot(key) || !SIG_RE.test(head)) continue
    try { if (await headKeepsHistory(env, head)) roots[key] = head } catch { /* no */ }
  }
  return { roots, at: Date.now() }
}

const publicRootsHeld = new Map()
const PUBLIC_ROOTS_TTL_MS = 30_000
/** The lineage keys `pubkey` keeps public, as its last move recorded them. */
async function publicRoots(env, pubkey) {
  const held = publicRootsHeld.get(pubkey)
  if (held && held.content === env.CONTENT && Date.now() - held.at < PUBLIC_ROOTS_TTL_MS) return held.roots
  let roots = new Set()
  try {
    const object = await env.CONTENT.get(`${await poolAddress(HISTORY_PUBLIC_MEANING)}/${pubkey}`)
    const row = object ? JSON.parse(new TextDecoder().decode(await object.arrayBuffer())) : null
    roots = new Set(Object.keys(row?.roots ?? {}))
  } catch { /* unreadable: none public */ }
  publicRootsHeld.set(pubkey, { roots, at: Date.now(), content: env.CONTENT })
  return roots
}

/** A head move: record which branches are public now (before anything is
 *  withdrawn, so a withdrawal never outruns its branch's mark), then
 *  withdraw what the move left behind. */
async function headMoved(env, pubkey, before, after) {
  let state = { roots: {}, at: Date.now() }
  try { state = await publicBranches(env, after) } catch { /* fail closed: none public */ }
  try { await writeLedger(env, HISTORY_PUBLIC_MEANING, pubkey, state) } catch { /* written next move */ }
  publicRootsHeld.delete(pubkey)
  return before ? withdrawSuperseded(env, pubkey, before, after) : null
}

/** HOW THIS REQUEST MAY READ AN OBJECT — the one predicate every read path
 *  asks: 'open' (not withdrawn, or head only is off), 'kept' (withdrawn but
 *  served — in its grace window, its branch's history is public here, or its
 *  owner's signed read), or 'hidden' (answers as a miss). */
async function readStanding(request, env, claim) {
  if (!headOnly(env) || !withdrawn(claim)) return 'open'
  if (inGrace(claim)) return 'kept'
  if (claim.root && claim.owner && hostKeepsHistory(env) && (await publicRoots(env, claim.owner)).has(claim.root)) return 'kept'
  if (request && await ownerReads(request, env, claim)) return 'kept'
  return 'hidden'
}
const hiddenTo = async (request, env, claim) => (await readStanding(request, env, claim)) === 'hidden'

/** Head only keeps a sigbag's history back too: only its newest marker is
 *  listed or served — all of them where `lineage` (when given) is a branch
 *  whose history `publisher` keeps public here. */
async function servedMarkers(env, names, publisher, lineage) {
  if (!headOnly(env) || !names?.length) return names
  if (publisher && lineage && hostKeepsHistory(env) && (await publicRoots(env, publisher)).has(lineage)) return names
  return names.slice(-1)
}

/** The parsed content of a signed index event, as verifiedIndex reads it. */
function indexContent(evt) {
  try {
    const content = JSON.parse(String(evt?.content ?? ''))
    return { roots: content?.roots ?? {}, offerings: content?.offerings ?? {} }
  } catch { return { roots: {}, offerings: {} } }
}

/** A withdrawn object is still its owner's: their signed read gets it. */
async function ownerReads(request, env, claim) {
  if (!claim?.owner || !request.headers.has('authorization')) return false
  const auth = await verifyNip98(request, parseAuthEvent(request), request.method, env)
  if (!auth.ok) return false
  // THE ARCHIVE IS OPEN TO FRIENDS (jwize 2026-10-25: "you just give elevated
  // access to the friends"). A withdrawn version is hidden from strangers, not
  // from the people this host is shared with: its operators and HOST_FRIENDS
  // read it with their own signed read, as the owner does.
  return auth.pubkey === claim.owner
    || hostFriends(env).includes(auth.pubkey)
    || siteOperators(env).some(([, operator]) => operator === auth.pubkey)
}

// POST /reach — the operator's walk before HEAD_ONLY goes on: one held index
// per call, its heads' reach marked servable and shared where another key put
// the bytes. Body {after?: <pubkey>}; answers {walked, complete, next}. Call
// again with `after: next` until next is null.
async function reachWalk(request, env) {
  const auth = await verifyNip98(request, parseAuthEvent(request), 'POST', env)
  if (!auth.ok) return text(401, auth.reason)
  if (!siteOperators(env).some(([, operator]) => operator === auth.pubkey)) return text(403, 'only this host\'s operators walk its indexes')
  let body = {}
  try { body = await request.json() } catch { /* the first call */ }
  const after = String(body?.after || '').toLowerCase()
  // Every held index: the pool's members, and those only the KV drain source
  // still holds (an index moves into the pool the first time it is read).
  const held = new Set((await poolMembers(env, HIVE_INDEXES_MEANING)).map((m) => m.name))
  if (env.HIVES?.list) {
    let cursor
    do {
      const page = await env.HIVES.list({ cursor })
      for (const key of page.keys ?? []) held.add(key.name)
      cursor = page.list_complete ? undefined : page.cursor
    } while (cursor)
  }
  const keys = [...held].filter((n) => SIG_RE.test(n)).sort()
  const pubkey = keys.find((key) => key > after) ?? null
  if (!pubkey) return json(200, { walked: null, complete: true, next: null }, { 'Cache-Control': 'no-store' })
  const index = await verifiedIndex(env, pubkey)
  const { reached, complete } = await reachOf(env, await publisherHeads(env, index))
  await keepReached(env, pubkey, reached)
  // Which of its branches keep their history public — so turning head only
  // on never hides a branch that said its history is open.
  try {
    await writeLedger(env, HISTORY_PUBLIC_MEANING, pubkey, await publicBranches(env, index))
    publicRootsHeld.delete(pubkey)
  } catch { /* written on its next move */ }
  // The cursor is the key just walked; null once none follows it.
  const next = keys.some((key) => key > pubkey) ? pubkey : null
  return json(200, { walked: pubkey, reached: reached.size, complete, next }, { 'Cache-Control': 'no-store' })
}

// PUT /<sig> — hypercomb host-sync shape (NIP-98). The URL names the
// content; sha256(body) must equal it.
// THE QUESTION BEFORE THE UPLOAD (2026-11-09, the flag relay.js answers):
// `GET /<sig>?takes`, signed as the upload would be (NIP-98, method GET, u =
// this URL), asks "would you take this key's atom?". The answer is always a
// 200 — `{takes:true}`, or `{takes:false,status,reason}` with the code and
// words the upload itself would get — so a hive learns a host is not for it
// without sending bytes or printing an error. Nothing is stored or granted
// (admit only reads, as BUD-06's preflight does).
async function takesSig(request, env) {
  const none = { 'Cache-Control': 'no-store' }
  const auth = await verifyNip98(request, parseAuthEvent(request), 'GET', env)
  if (!auth.ok) return json(200, { takes: false, status: 401, reason: auth.reason }, none)
  const adm = await admit(env, auth.pubkey, 0)
  return adm.ok ? json(200, { takes: true }, none) : json(200, { takes: false, status: 403, reason: adm.reason }, none)
}

async function putSig(request, env, sig) {
  const evt = parseAuthEvent(request)
  const auth = await verifyNip98(request, evt, 'PUT', env)
  if (!auth.ok) return text(401, auth.reason)

  const body = await request.arrayBuffer()
  const actual = await sha256Hex(body)
  if (actual !== sig) return text(400, `hash mismatch: sha256(body)=${actual.slice(0, 12)}… != ${sig.slice(0, 12)}…`)
  const payload = tagValue(evt, 'payload')
  if (payload != null && String(payload).toLowerCase() !== actual) return text(401, 'auth payload tag does not match body sha256')

  const stored = await storeBlob(env, auth.pubkey, sig, body, request.headers.get('content-type'))
  if (stored.outcome === 'denied') return text(403, stored.reason)
  // `stored <sig>` is the swarm's receipt (documentation/swarm-host.md, "The
  // receipt"): the bytes hashed to the signature and the heap holds them —
  // just as true of an atom already held. Any other body costs the swarm a
  // read-back GET per atom, and peers share atoms all the time.
  if (stored.outcome === 'exists') return text(200, `stored ${sig}`)
  return text(201, `stored ${sig}`)
}

// PUT /upload — Blossom BUD-02. The x tag names the content; sha256(body)
// must be among the x tags. Responds with a blob descriptor either way
// (an existing blob is a successful upload that cost nothing).
async function putUpload(request, env) {
  const evt = parseAuthEvent(request)
  const body = await request.arrayBuffer()
  const sig = await sha256Hex(body)
  const auth = await verifyBud02(evt, sig, env)
  if (!auth.ok) return text(401, auth.reason)

  const stored = await storeBlob(env, auth.pubkey, sig, body, request.headers.get('content-type'))
  if (stored.outcome === 'denied') return text(403, stored.reason)
  return json(200, {
    url: new URL(request.url).origin + '/' + sig,
    sha256: sig,
    size: stored.size,
    type: stored.type,
    uploaded: Math.floor(Date.now() / 1000),
  })
}

// HEAD /upload — BUD-06 preflight: would this upload be accepted? Nothing
// is stored, no grant is minted (minting waits for real bytes). The verdict
// rides the status + X-Reason header (HEAD has no body).
async function headUpload(request, env) {
  const declared = String(request.headers.get('x-sha-256') || '').toLowerCase()
  if (!SIG_RE.test(declared)) return text(400, 'missing or malformed X-SHA-256 header')
  const size = Number(request.headers.get('x-content-length'))
  if (!Number.isFinite(size) || size < 0) return text(400, 'missing or malformed X-Content-Length header')

  const auth = await verifyBud02(parseAuthEvent(request), declared, env)
  if (!auth.ok) return text(401, auth.reason)

  // A withdrawn object is not "already held" to anyone it is hidden from — the
  // preflight is no oracle for what head only withdrew; the upload proceeds
  // and lifts the mark (storeBlob).
  const held = await env.CONTENT.head(declared)
  if (held && !await hiddenTo(request, env, held.customMetadata)) return text(200, 'already held — upload will be a no-op')
  const adm = await admit(env, auth.pubkey, size)
  if (!adm.ok) return text(adm.kind === 'exhausted' ? 413 : 403, adm.reason)
  return text(200, 'upload will be accepted')
}

// ── grant status (the quota meter) ───────────────────────────────────────────
//
// GET /grant, NIP-98-authenticated (method tag GET, u = this URL): a pubkey
// may read ITS OWN standing — nothing else, nobody else's. It is what an
// upload would be told (standing): one of the host's people reads the
// allowance it stands on, active, whether or not it has uploaded yet. Reading
// never mints or mutates a grant; `state:'none'` says what an auto-grant
// WOULD give a fresh key (0 with AUTO_GRANT off). Feeds the client's
// share-flow meter ("2.1 MB of 100 MB") and the plain-language over-quota
// moment, and is how an operator checks a device key before a flip.
async function getGrant(request, env) {
  const auth = await verifyNip98(request, parseAuthEvent(request), 'GET', env)
  if (!auth.ok) return text(401, auth.reason)
  const p = policy(env)
  const now = Math.floor(Date.now() / 1000)
  const grant = await standing(env, auth.pubkey, p, now)
  const state = !grant ? 'none' : Number(grant.expiresAt || 0) <= now ? 'expired' : 'active'
  const body = state === 'active'
    ? { state, quotaBytes: Number(grant.quotaBytes || 0), usedBytes: Number(grant.usedBytes || 0), expiresAt: Number(grant.expiresAt || 0) }
    : { state, quotaBytes: p.autoGrant ? p.defaultQuota : 0, usedBytes: 0, expiresAt: null, autoGrant: p.autoGrant }
  return json(200, body, { 'Cache-Control': 'no-store' })
}

// ── hive pointers (path → head, one signed index per publisher) ──────────────
//
// GET/PUT /<sign('hive:indexes')>/<pubkey> — the ONE mutable object per publisher on an
// otherwise immutable heap: a schnorr-signed nostr event (kind 30564) whose
// content is {"v":1,"roots":{"<lineageKey>":"<headSig>", …}} mapping the
// publisher's PUBLIC lineage keys to their current sealed head sigs. This is
// the pointer that makes a statically-hosted hive live: bytes are already
// here under their sigs; the index says which sig is "now".
//
// Trust model mirrors the byte side: the event is signed by the pubkey in
// the path, so a client that pins the pubkey (it rides in the hive-link
// bundle) verifies the index END-TO-END — this worker, or any mirror
// serving the same JSON from a static file, can withhold an index but never
// forge one. Monotonic created_at closes the rollback hole: a replayed
// older index can never overwrite a newer one.
//
// ADDRESSED BY SIGNATURE, HELD IN A POOL (jwize 2026-09-25: only signatures
// are queried; state lives only in pools of meaning). The index is the member
// of sign('hive:indexes') named by its publisher's key:
// GET/PUT /<sign('hive:indexes')>/<pubkey>. The KV namespace (HIVES) that held
// indexes before is read as a drain source and never written.
const HIVE_INDEXES_MEANING = 'hive:indexes'

/** A signed index is self-verifying, so a copy a few seconds old is safe to
 *  hand out: every reader checks the schnorr signature against the key it
 *  pins, and compares the stamp with what it already signed. The edge cache
 *  holds the bytes for INDEX_EDGE_SECONDS per publisher; a write drops the
 *  copy in its own colo, and every other colo catches up within the window. */
const INDEX_EDGE_SECONDS = 5
const indexCacheKey = async (pubkey) =>
  new Request(`https://hive-indexes.invalid/${await poolAddress(HIVE_INDEXES_MEANING)}/${pubkey}`)
const edgeCache = () => globalThis.caches?.default ?? null

/** A publisher's index bytes: the edge copy, else the pool. `defer`, when the
 *  caller holds its request's waitUntil, takes the edge fill off the answer —
 *  on a sporadic door the fill is mostly a miss and a put, and the visitor's
 *  page waited on both. Without it the fill is awaited, as it always was. The
 *  fill is this request's own work, handed to this request's own waitUntil:
 *  nothing here is ever left for another request to finish. */
async function heldIndexRaw(env, pubkey, defer) {
  const edge = edgeCache()
  if (edge) {
    try {
      const hit = await edge.match(await indexCacheKey(pubkey))
      if (hit) return await hit.text()
    } catch { /* read the pool */ }
  }
  const raw = await readHeldIndex(env, pubkey)
  if (edge && raw) {
    const fill = (async () => edge.put(await indexCacheKey(pubkey), new Response(raw, {
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': `public, max-age=${INDEX_EDGE_SECONDS}` },
    })))().catch(() => { /* uncached is only slower */ })
    if (defer) defer(fill)
    else await fill
  }
  return raw
}

async function readHeldIndex(env, pubkey) {
  const key = `${await poolAddress(HIVE_INDEXES_MEANING)}/${pubkey}`
  const object = await env.CONTENT?.get?.(key)
  if (object) return new TextDecoder().decode(await object.arrayBuffer())
  // DRAIN: an index only the KV namespace holds is carried into its pool member
  // the first time it is read, so every later read is one get. The KV entry is
  // left as it was.
  const drained = (await env.HIVES?.get?.(pubkey)) ?? null
  if (drained && env.CONTENT?.put) {
    try {
      await env.CONTENT.put(key, drained, { onlyIf: new Headers({ 'If-None-Match': '*' }),
        httpMetadata: { contentType: 'application/json; charset=utf-8' } })
    } catch { /* read again next time */ }
  }
  return drained
}

async function holdIndex(env, pubkey, evt) {
  indexesWritten++
  try { await edgeCache()?.delete(await indexCacheKey(pubkey)) } catch { /* the window closes it */ }
  await env.CONTENT.put(`${await poolAddress(HIVE_INDEXES_MEANING)}/${pubkey}`, JSON.stringify(evt), {
    httpMetadata: { contentType: 'application/json; charset=utf-8' },
  })
}

// ── the landing pack ─────────────────────────────────────────────────────────
//
// A published site's first view is its head layer and the small layers and
// records a short walk below it. Fetched one by one that was ~176 round trips,
// most of a second at phone speed and all of it latency. The door serves them
// as ONE transfer pack: the member of sign('content:packs') named by the head,
// GET /<sign('content:packs')>/<head> (hypercomb-web setup/content-pack.ts).
//
// A DERIVED RECORD, keyed by its only input: the head's signature names
// exactly one closure, so a pack built once is kept and never rebuilt, and a
// new head simply has no pack yet. It is built only for the head this host's
// door names — nobody can make the host walk an arbitrary tree. Nothing may
// make it load-bearing: the visitor re-hashes every member and fetches loose
// whatever the pack lacks.
//
// The walk takes every 64-hex string in a small JSON member as a reference
// (the reachability rule every byte walker uses) down to CONTENT_PACK_DEPTH
// hops, and packs only members up to CONTENT_PACK_MEMBER_MAX bytes: pictures
// and pages stay loose, the hundreds of tiny layers and records travel
// together. Measured on revolucion 2026-09-26: every sig a cold visitor
// fetched sat within four hops, 404 members, 126 KB before gzip.
const CONTENT_PACKS_MEANING = 'content:packs'
/** The visitor engine's install index pool (hypercomb-runtime install-index.ts). */
const INSTALL_INDEX_MEANING = 'install:index'
const CONTENT_PACK_DEPTH = 4
const CONTENT_PACK_MEMBER_MAX = 16_384
const CONTENT_PACK_MAX = 524_288
const CONTENT_PACK_READS_MAX = 800
const CONTENT_PACK_BATCH = 48
// One private object. Its R2 version is the epoch a stored pack may carry.
// A withdrawal moves it. A pack stamped with the current epoch was filtered
// under that standing, so a later read serves the stored bytes and does not
// head every member. Hosting's pack is a few hundred tiny records; heading
// each of them on every request was the whole wait (measured 2026-11-02:
// 283 members, ~4.3s, and the same on the repeat). Grace is not stamped:
// a member still inside its ten minutes must be stood again when they end.
const PACK_STANDING_MEANING = 'content:packs:standing'
const packStandingKey = async () => `${await poolAddress(PACK_STANDING_MEANING)}/00000000`
async function packEpoch(env) {
  try { return forgetGenerationOf(await env.CONTENT?.head?.(await packStandingKey())) }
  catch { return 'none' }
}
async function bumpPackStanding(env) {
  try { await env.CONTENT?.put?.(await packStandingKey(), new TextEncoder().encode(crypto.randomUUID())) }
  catch { /* the next withdrawal moves it */ }
}

const contentPackHeaders = (length) => ({
  'Content-Type': 'application/octet-stream',
  'Content-Length': String(length),
  'Cache-Control': IMMUTABLE,
  ...CORS,
})

/** The head's landing members, sig → bytes, walked out of the heap. */
async function walkLandingMembers(env, head, request = null) {
  const members = new Map()
  const seen = new Set([head])
  let frontier = [head]
  let reads = 0
  let total = 0
  const decoder = new TextDecoder()
  for (let depth = 0; depth <= CONTENT_PACK_DEPTH && frontier.length; depth++) {
    const next = []
    for (let at = 0; at < frontier.length && reads < CONTENT_PACK_READS_MAX; at += CONTENT_PACK_BATCH) {
      const batch = frontier.slice(at, at + CONTENT_PACK_BATCH).slice(0, CONTENT_PACK_READS_MAX - reads)
      reads += batch.length
      const read = await Promise.all(batch.map(async (sig) => {
        try {
          const object = await env.CONTENT.get(sig)
          if (!object) return null
          // Head only: a member hidden from this request is neither packed nor followed.
          if (object.size > CONTENT_PACK_MEMBER_MAX || await hiddenTo(request, env, object.customMetadata)) { try { await object.body?.cancel?.() } catch { /* released */ } return null }
          return [sig, new Uint8Array(await object.arrayBuffer())]
        } catch { return null }
      }))
      for (const entry of read) {
        if (!entry) continue
        const [sig, bytes] = entry
        if (total + bytes.byteLength > CONTENT_PACK_MAX) continue
        members.set(sig, bytes)
        total += bytes.byteLength
        if (depth === CONTENT_PACK_DEPTH) continue
        const text = decoder.decode(bytes)
        if (!/^\s*[[{]/.test(text)) continue
        for (const match of text.matchAll(/\b[0-9a-f]{64}\b/g)) {
          if (!seen.has(match[0])) { seen.add(match[0]); next.push(match[0]) }
        }
      }
    }
    frontier = next
  }
  return members
}

async function serveContentPack(request, env, host, head) {
  const key = `${await poolAddress(CONTENT_PACKS_MEANING)}/${head}`
  // A pack is its head's closure: once that head is withdrawn, so is the pack.
  const standing = await readStanding(request, env, (await env.CONTENT?.head?.(head))?.customMetadata)
  if (standing === 'hidden') return new Response(null, { status: 404, headers: CORS })
  const held = await env.CONTENT?.get?.(key)
  if (held) {
    const bytes = new Uint8Array(await held.arrayBuffer())
    const epoch = headOnly(env) ? await packEpoch(env) : null
    const current = epoch !== null && held.customMetadata?.epoch === epoch
    const pack = current
      ? { bytes, kept: false }
      : await packWithoutHidden(request, env, bytes)
    // Stamp only the answer just filtered, and only while the epoch is the
    // one that filter saw. A withdrawal during the heads leaves it unstamped.
    if (!current && pack.stamp && epoch !== null && await packEpoch(env) === epoch) {
      try {
        await env.CONTENT.put(key, pack.bytes, {
          httpMetadata: { contentType: 'application/octet-stream' },
          customMetadata: { epoch },
        })
      } catch { /* filtered again next time */ }
    }
    const headers = contentPackHeaders(pack.bytes.byteLength)
    // A pack served only while its head or a member is kept may stop being served.
    if (standing === 'kept' || pack.kept) headers['Cache-Control'] = KEPT_CACHE
    return new Response(request.method === 'HEAD' ? null : pack.bytes, { status: 200, headers })
  }
  // Built only for the head this door names.
  const door = (await newestLocation(env, await poolAddress(host)))?.record
  if (!door || String(door.layer || '').toLowerCase() !== head || !env.CONTENT?.get) {
    return new Response(null, { status: 404, headers: CORS })
  }
  // Walked as a stranger reads: the pack is kept for every reader. The walk
  // already skips a hidden member. Stamp only when no withdrawal moved the
  // epoch while the walk ran.
  const epoch = headOnly(env) ? await packEpoch(env) : null
  const members = await walkLandingMembers(env, head)
  if (!members.has(head)) return new Response(null, { status: 404, headers: CORS })
  const bytes = await gzipBytes(encodeTransferPack([...members]))
  const stable = epoch !== null && await packEpoch(env) === epoch
  try {
    await env.CONTENT.put(key, bytes, stable
      ? { httpMetadata: { contentType: 'application/octet-stream' }, customMetadata: { epoch } }
      : { httpMetadata: { contentType: 'application/octet-stream' } })
  } catch { /* built again next time */ }
  return new Response(request.method === 'HEAD' ? null : bytes, { status: 200, headers: contentPackHeaders(bytes.byteLength) })
}

/** A pack kept from before a head move may hold members the move withdrew.
 *  Under head only, those are left out of the answer. The caller stamps that
 *  answer when nothing in it is only kept for grace, so the next read does
 *  not head every member. The visitor still fetches loose whatever a pack
 *  lacks. Bytes that do not decode as a pack name no member, and go out as
 *  they are. */
async function packWithoutHidden(request, env, bytes) {
  if (!headOnly(env)) return { bytes, kept: false, stamp: false }
  let members = null
  try { members = decodeTransferPack(await gunzipBytes(bytes, CONTENT_PACK_MAX * 4)) } catch { members = null }
  if (!members) return { bytes, kept: false, stamp: false }
  const served = []
  let kept = false
  for (let at = 0; at < members.length; at += CONTENT_PACK_BATCH) {
    const batch = members.slice(at, at + CONTENT_PACK_BATCH)
    const standings = await Promise.all(batch.map(async ([sig]) => SIG_RE.test(sig)
      ? readStanding(request, env, (await env.CONTENT.head(sig))?.customMetadata) : 'open'))
    batch.forEach((member, i) => {
      if (standings[i] === 'kept') kept = true
      if (standings[i] !== 'hidden') served.push(member)
    })
  }
  // A member still in grace must not be stamped: when the grace ends the
  // epoch has not moved, and a stamp would keep serving it.
  return {
    bytes: served.length === members.length ? bytes : await gzipBytes(encodeTransferPack(served)),
    kept,
    stamp: !kept,
  }
}

/** The members of a pool of meaning: the R2 objects under sign(meaning)/, by
 *  name and etag (R2's digest of the bytes — '' when the store gives none). */
async function poolMembers(env, meaning) {
  const pool = await poolAddress(meaning)
  const members = []
  if (!env.CONTENT?.list) return members
  let cursor
  do {
    const page = await env.CONTENT.list({ prefix: `${pool}/`, cursor, limit: 1000 })
    for (const object of page.objects ?? []) {
      const name = String(object.key ?? '').slice(pool.length + 1)
      if (name && !name.includes('/')) members.push({ name, etag: typeof object.etag === 'string' ? object.etag : '' })
    }
    cursor = page.truncated ? page.cursor : undefined
  } while (cursor)
  return members
}

/** The member names of a pool of meaning: the R2 keys under sign(meaning)/. */
async function poolMemberNames(env, meaning) {
  return (await poolMembers(env, meaning)).map(({ name }) => name)
}

/** Membership only: an empty member named `name` under sign(meaning). */
async function addPoolMember(env, meaning, name) {
  const key = `${await poolAddress(meaning)}/${name}`
  if (!env.CONTENT?.put || await env.CONTENT.head?.(key)) return
  await env.CONTENT.put(key, new Uint8Array(0), { onlyIf: new Headers({ 'If-None-Match': '*' }) })
}

/** A KV list a pool replaced: read as a drain source, never written. */
async function drainedList(env, key) {
  try {
    const list = JSON.parse((await env.HIVES?.get?.(key)) ?? '[]')
    return Array.isArray(list) ? list.map(String) : []
  } catch { return [] }
}

function validHiveEventContent(evt) {
  let parsed
  try { parsed = JSON.parse(evt.content) } catch { return false }
  if (!parsed || typeof parsed !== 'object') return false
  const roots = parsed.roots
  if (!roots || typeof roots !== 'object' || Array.isArray(roots)) return false
  for (const [key, sig] of Object.entries(roots)) {
    if (typeof key !== 'string' || !key.trim()) return false
    if (!SIG_RE.test(String(sig || ''))) return false
  }
  // `addresses` — a publisher's own addresses, host → lineage key. Bounded,
  // lowercase hosts, non-empty keys; the 64 KB index cap still holds.
  // `entrances` — the participant's signed turn-on, app address → entrance.
  return validOfferingDeclarations(parsed.offerings) && validAddresses(parsed.addresses)
    && validEntrances(parsed.entrances)
}

async function validOfferingLocations(evt) {
  const { offerings = {} } = JSON.parse(evt.content)
  for (const [location, offer] of Object.entries(offerings)) {
    if (!await creationLocationMatches(location, offer)) return false
  }
  return true
}

/** `work`, handed to the request's waitUntil too, so a caller that hangs up
 *  (a hive gives an index write eight seconds) does not cancel it. Answers
 *  what `work` answers; a throw answers false. */
function keptPastHangUp(work, ctx) {
  const kept = Promise.resolve(work).catch(() => false)
  if (ctx?.waitUntil) ctx.waitUntil(kept)
  return kept
}

/** After the answer where the request can wait on it (attachDeepNames). */
function nameDeepPlaces(env, pubkey, evt, ctx) {
  const naming = attachDeepNames(env, pubkey, evt).catch(() => [])
  if (ctx?.waitUntil) { ctx.waitUntil(naming); return null }
  return naming
}

// PUT /<sign('hive:indexes')>/<pubkey> — NIP-98 proves the CALLER, the body event proves the
// INDEX. Both must ACT AS the path pubkey: a valid guest can't plant an index
// under someone else's key, and a leaked index event can't be replanted by
// a stranger (the NIP-98 envelope binds this URL + freshness). A key the path
// key's list names acts as it (key-lists.js): its index carries
// `['anchor', <path key>]`, and `['prev', <id>]` naming the index it replaced,
// so two places publishing at once cannot drop each other's change. `prev` is
// honoured whenever present; two writes landing in the same instant can still
// race, as the created_at rule always could.
/** What a held index's roots say about its publisher, written into the pools
 *  that list them (translators, assessors, attesters, safety claimers, pictures, contributions,
 *  details, lists, events, follows, shared pools); one pass that fails leaves
 *  the rest to run. After the answer when the request can wait on it
 *  (ctx.waitUntil outlives a caller that hangs up); awaited otherwise, so a
 *  caller with no ctx sees them written.
 *  ONLY FOR THE INDEX STILL HELD: the answer no longer waits for the notes, so
 *  the key's next index can land while these still run, and two passes also
 *  TAKE AWAY (noteEvents drops a meeting a newer record replaces, noteFollows
 *  drops a zone the index stopped following). A pass for an index already
 *  replaced would put back what the newer one took away, so each pass first
 *  reads the held index (from the pool, never the edge copy) and the notes stop
 *  once it is another. */
const INDEX_NOTES = [
  noteTranslators, noteAssessors, noteAttesters, noteSafetyClaimers, notePicturePublishers, notePageContributors,
  noteDetailSpeakers, noteListOfferers, noteOfferedPools, noteEvents, noteFollows, noteSharedPools,
]
async function noteAfterAnswer(env, pubkey, evt, ctx) {
  const stillHeld = async () => {
    try { return String(JSON.parse((await readHeldIndex(env, pubkey)) ?? 'null')?.id || '') === String(evt.id || '') }
    catch { return false }
  }
  const noting = (async () => {
    for (const note of INDEX_NOTES) {
      if (!(await stillHeld())) return
      try { await note(env, pubkey, evt) } catch { /* the next write of this index notes it again */ }
    }
  })()
  if (typeof ctx?.waitUntil === 'function') { ctx.waitUntil(noting); return }
  await noting
}

async function putHive(request, env, pubkey, ctx) {
  const auth = await verifyNip98(request, parseAuthEvent(request), 'PUT', env)
  if (!auth.ok) return text(401, auth.reason)
  if (auth.pubkey !== pubkey) return text(403, 'auth pubkey does not match the hive being written')

  const body = await request.arrayBuffer()
  if (body.byteLength > HIVE_MAX_BYTES) return text(413, 'hive index too large')
  let evt
  try { evt = JSON.parse(new TextDecoder().decode(body)) } catch { return text(400, 'body is not a JSON nostr event') }
  if (Number(evt?.kind) !== HIVE_KIND) return text(400, `wrong event kind (expected hive index ${HIVE_KIND})`)
  let refused
  try { refused = await anchorKeys.indexSignerRefusal(env, pubkey, evt, true) } catch { return text(503, 'the key list held here could not be read') }
  if (refused) return text(403, refused)
  if (!(await verifyEventSig(evt))) return text(401, 'invalid index event signature')
  if (!validHiveEventContent(evt)) return text(400, 'index content is not {"v","roots":{lineageKey: sig}}')
  if (!await validOfferingLocations(evt)) return text(400, 'offering location is not the hash of its meaning and key')

  let stored = null
  try { stored = JSON.parse((await heldIndexRaw(env, pubkey)) ?? 'null') } catch { stored = null }
  if (stored) {
    if (String(stored.id || '') === String(evt.id || '')) {
      await nameDeepPlaces(env, pubkey, evt, ctx)
      // A retry of the index held: its notes may have been cut off with the
      // first write, so they run again (each one only adds what is missing).
      await noteAfterAnswer(env, pubkey, evt, ctx)
      return await keptPastHangUp(advancePublishedLocations(env, pubkey, evt), ctx)
        ? text(200, 'index already current')
        : text(503, 'signed index is held but a route location is not current; retry this index')
    }
    const prev = tagValue(evt, 'prev')
    if (prev == null && String(evt.pubkey).toLowerCase() !== pubkey) {
      return text(400, 'an index signed for its anchor names the index it replaces (a prev tag)')
    }
    if (prev != null && String(prev).toLowerCase() !== String(stored.id || '').toLowerCase()) {
      return text(409, 'this index replaces one that is not the index held here - read it again and retry')
    }
    if (Number(evt.created_at || 0) <= Number(stored.created_at || 0)) {
      return text(409, 'a newer (or same-age) index is already held - refusing rollback')
    }
  }
  if (!env.CONTENT?.put) return text(503, 'this host holds no pools')
  await holdIndex(env, pubkey, evt)
  // Named the moment the index is held, before the bookkeeping below: a hive
  // gives this write eight seconds (bounded-fetch FETCH_DEADLINE_MS), a big
  // index takes longer than that to note, and a caller that hangs up cancels
  // the handler — so naming last meant a held index whose deep names were
  // never asked for (2026-11-25, 125 roots). waitUntil outlives the hang-up.
  await nameDeepPlaces(env, pubkey, evt, ctx)
  // The doors advance from here and outlive a caller that hangs up: the
  // answer still waits on them, and only they can still refuse it.
  const advancing = keptPastHangUp(advancePublishedLocations(env, pubkey, evt), ctx)
  // The notes decide nothing about this answer, and on a big index they were
  // most of its time: measured with jwize's 126-root index at 25 ms a storage
  // call, 170 calls one after another (pictures and events nearly all of it),
  // past the hive's eight seconds, so the hive said "host unreachable" for a
  // write that had landed and the hang-up cut the notes off. They run after
  // the answer now.
  await noteAfterAnswer(env, pubkey, evt, ctx)
  if (!await advancing) {
    return text(503, 'signed index is held but a route location is not current; retry this index')
  }
  if (headOnly(env)) {
    // After the answer: the publish is done; the walk only tidies what it left
    // (and records which branches keep their history public now).
    const tidy = headMoved(env, pubkey, stored ? indexContent(stored) : null, indexContent(evt)).catch(() => null)
    if (ctx?.waitUntil) ctx.waitUntil(tidy)
    else await tidy
  }
  // NOTE: the message rides the X-Reason header (ByteString) — ASCII only.
  return text(stored ? 200 : 201, `hive index updated for ${pubkey.slice(0, 12)}...`)
}

// GET /<sign('hive:indexes')>/<pubkey> — open read, never cached: the whole point of the
// pointer is freshness. The client re-verifies the schnorr signature, so
// serving it needs no auth and grants no trust.
async function getHive(request, env, pubkey) {
  const raw = await heldIndexRaw(env, pubkey)
  // `?held` (2026-11-09): a miss is a quiet 204, not a 404 the browser prints
  // as a red error — the same probe flag the signature branch answers.
  if (raw == null && new URL(request.url).searchParams.has('held')) {
    return new Response(null, { status: 204, headers: { ...CORS, 'Cache-Control': 'no-store', 'X-Reason': 'no hive index for this key' } })
  }
  if (raw == null) return text(404, 'no hive index for this key')
  return new Response(raw, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...CORS,
    },
  })
}

// ── who may sign for an anchor (key-lists.js; documentation/becoming-a-host.md)
//
// GET/PUT /<sign('keys:lists')>/<anchor> — the anchor's whole key-list chain,
// list 0 first. It proves itself, so reading needs no auth and grants no
// trust. A write is NIP-98-signed by a key the chain names, as itself: the
// place that just spent an invite is not on the held list yet.
const anchorKeys = keyLists(verifyEventSig)

async function getKeyList(request, env, anchor) {
  const bytes = await anchorKeys.heldKeyChainBytes(env, anchor)
  if (bytes == null) return text(404, 'no key list for this anchor')
  return new Response(bytes, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...CORS,
    },
  })
}

async function putKeyList(request, env, anchor) {
  const auth = await verifyNip98(request, parseAuthEvent(request), 'PUT', env)
  if (!auth.ok) return text(401, auth.reason)
  const answer = await anchorKeys.offerKeyChain(env, anchor, auth.signer, await request.arrayBuffer())
  return text(answer.status, answer.reason)
}

// ── swarm room pools (documentation/swarm-pools.md) ──────────────────────────
//
// A room is a POOL on this host's one root store: `sign('swarm:' + room
// preimage)`. Its address holds the room's secret, so it cannot be guessed —
// whoever asks it was given it, and that is the whole access to READ it. Its
// members are flat files, each named by its own signature and holding one
// key's signed claim (kind ROOM_MEMBER_KIND, tagged `['pool', <address>]`): the
// host's template, a participant's share head.
//
// PUT /<pool>/<member> — NIP-98 proves the caller; the body is a nostr event
// signed by that same key, tagged with this pool, hashing to `<member>`. The
// writer must be one this host already keeps bytes for (admit). Never into a
// pool this host itself lists or keeps private, and never into an address
// already holding anything but room members — a room pool is made only by
// room members. Listed by address (servePoolListing); read by name below.

/** Does this address hold room members (and nothing else)? One object read.
 *  An entry pool's members wear the room mark beside their own, and an
 *  address whose first object is one is an entry pool, never a room: its
 *  members are listed and read only beside the pool's opener and end. */
async function isRoomPool(env, sig) {
  if (!env.CONTENT?.list) return false
  const page = await env.CONTENT.list({ prefix: `${sig}/`, limit: 1, include: ['customMetadata'] })
  const first = (page.objects ?? [])[0]
  return !!first && first.customMetadata?.member === '1' && !isEntryMember(first)
}

async function roomMemberNames(env, sig) {
  const prefix = `${sig}/`
  const names = []
  let cursor
  do {
    const page = await env.CONTENT.list({ prefix, cursor, limit: 1000, include: ['customMetadata'] })
    for (const obj of page.objects ?? []) {
      const name = String(obj.key ?? '').slice(prefix.length)
      if (SIG_RE.test(name) && obj.customMetadata?.member === '1' && !isEntryMember(obj)) names.push(name)
    }
    cursor = page.truncated ? page.cursor : undefined
  } while (cursor)
  return names
}

async function putRoomMember(request, env, pool, member) {
  const auth = await verifyNip98(request, parseAuthEvent(request), 'PUT', env)
  if (!auth.ok) return text(401, auth.reason)
  if (!env.CONTENT?.put || !env.CONTENT?.list) return text(503, 'this host holds no pools')
  const reserved = await listedPool(env, pool)
    || (await Promise.all([...PRIVATE_POOL_MEANINGS, ...HOST_WRITTEN_POOL_MEANINGS].map(poolAddress))).includes(pool)
  if (reserved) return text(403, 'this pool belongs to the host')
  const first = ((await env.CONTENT.list({ prefix: `${pool}/`, limit: 1, include: ['customMetadata'] })).objects ?? [])[0]
  if (first && first.customMetadata?.member !== '1') return text(403, 'this address is not a room pool')
  // An entry pool's members wear the same mark beside their own; a room member
  // is never written among them, so one address is never both kinds.
  if (isEntryMember(first)) return text(403, 'this address is an entry pool')

  const body = await request.arrayBuffer()
  if (body.byteLength > ROOM_MEMBER_MAX_BYTES) return text(413, 'a room member is a claim, not content')
  if (await sha256Hex(body) !== member) return text(400, 'member bytes do not hash to their name')
  let evt
  try { evt = JSON.parse(new TextDecoder().decode(body)) } catch { return text(400, 'body is not a JSON nostr event') }
  if (Number(evt?.kind) !== ROOM_MEMBER_KIND) return text(400, `wrong event kind (expected room member ${ROOM_MEMBER_KIND})`)
  // The member is the signing DEVICE's own claim; the request may act as the
  // anchor whose key list names that device (key-lists.js actingKey), and then
  // the anchor is the one admitted and charged. For any other key the two are
  // the same key, exactly as before.
  if (String(evt?.pubkey || '').toLowerCase() !== (auth.signer ?? auth.pubkey)) return text(403, 'member is signed by another key than the caller')
  if (String(tagValue(evt, 'pool') || '').toLowerCase() !== pool) return text(400, 'member is not tagged with this pool')
  if (!(await verifyEventSig(evt))) return text(401, 'invalid member signature')

  const key = `${pool}/${member}`
  if (await env.CONTENT.head(key)) return text(200, `member ${member}`)
  const adm = await admit(env, auth.pubkey, body.byteLength)
  if (!adm.ok) return text(403, adm.reason)
  await env.CONTENT.put(key, body, {
    httpMetadata: { contentType: 'application/json; charset=utf-8' },
    customMetadata: { owner: auth.pubkey, member: '1' },
  })
  await consume(env, auth.pubkey, adm.grant, body.byteLength)
  return text(201, `member ${member}`)
}

/** GET /<pool>/<member> — the member's bytes, or null when it is not one (the
 *  caller then falls through to the `/<sig>/<name>` read alias). Immutable:
 *  the name is the hash of the bytes. AN ENTRY POOL'S MEMBER is served only
 *  beside the `by` and `until` of its own pool while that pool is open or
 *  closed (entryPoolState): without them, or once the pool is expired or
 *  recycled, it is answered as not held, so an old code reads nothing after
 *  the leader recycles. Never stored by a cache, which would outlive that. */
async function getRoomMember(request, env, pool, member) {
  const obj = await env.CONTENT?.get?.(`${pool}/${member}`)
  if (!obj || obj.customMetadata?.member !== '1') return null
  const entry = isEntryMember(obj)
  if (entry) {
    const params = new URL(request.url).searchParams
    let readable = false
    try {
      const at = await entryPoolState(env, pool, params.get('by'), params.get('until'))
      readable = (at.state === 'open' || at.state === 'closed') && at.name === obj.customMetadata.entry
    } catch {
      try { await obj.body?.cancel?.() } catch { /* closed */ }
      return text(503, 'this host could not read the pool')
    }
    if (!readable) {
      try { await obj.body?.cancel?.() } catch { /* closed */ }
      return text(404, 'no entry is held here for this pool')
    }
  }
  return new Response(request.method === 'HEAD' ? null : obj.body, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': entry ? 'no-store' : IMMUTABLE,
      'ETag': `"${member}"`,
      'X-Content-Type-Options': 'nosniff',
      ...CORS,
    },
  })
}

// ── claiming a domain (documentation/domain-claim.md) ────────────────────────
//
// POST /claim        NIP-98 (method POST, and a `payload` tag holding the
//                    sha256 of the body), body {"domain":"<name>"}: create the
//                    domain's zone in this host's account and answer the two
//                    nameservers the participant sets at their registrar.
// GET /claim/<name>  public: {domain, status, nameservers}, never the key. A
//                    reader who signs (NIP-98, method GET) is also told `mine`.
//                    Reading a pending claim asks Cloudflare whether the
//                    nameservers moved; the first active read WIRES the domain
//                    (apex + `*` records, two routes to CLAIM_SCRIPT), and a
//                    later read puts back whatever went missing.
//
// The reading is public and the token is the operator's, so Cloudflare is asked
// about one claim at most once per CLAIM_LOOK_SECS while it is pending and once
// per CLAIM_WIRE_SECS once it is active, however many read it. The look is
// recorded before it is made; between looks the record answers.
//
// The operator's whole part is one secret, CLAIM_API_TOKEN (Zone Edit, DNS
// Edit, Workers Routes Edit on the account's zones), beside the vars
// CF_ACCOUNT_ID and CLAIM_SCRIPT. Without the token or the account this host
// takes no claims (503) and makes no API call.
//
// Routes go to CLAIM_SCRIPT — the forwarder, hosts-forwarder.js — never to
// this worker: a `wrangler deploy` replaces every route a script has, so a
// claimed domain routed here would be gone on this worker's next deploy. And a
// claim never TAKES a route: a zone holding a route to any other script is run
// by hand and is never wired, and a domain served here is never activated.
//
// THE OPERATOR APPROVES (jwize 2026-10-31: "I should be able to approve"). A
// claim on a host that has not set CLAIM_OPEN=1 starts as a REQUEST: the record
// alone, status `requested`, no zone and no Cloudflare call, so a refused or
// forgotten request costs the account nothing. An operator of this host reads
// them (GET /claim/requests, signed) and decides (POST /claim/decide, signed
// over its body). Approving makes the zone and the claim goes on as ever:
// the nameservers remain the proof, so a yes never hands anyone a domain they
// do not control. A request names no zone, so refusing one deletes the record.
//
// The nameserver proof names the account, not the key: every zone here gets
// the same pair. So a lapsed claim is taken from its holder only while the
// public DNS shows the domain not yet delegated here.
//
// The operator decides a contested claim, or moves a claim to a participant's
// new key, by EDITING its record: `pubkey` set to the key that holds it, and
// `contested` removed. Never by deleting it. The zone stays in the account, so
// a claim with no record bars its domain for good (409, "ask this host's
// operator") — and deleting that zone as well would hand a domain whose
// nameservers already point here to whoever claims it first.

const CLAIM_LAPSE_SECS = 7 * 86_400   // a pending or contested claim another key may take after this
const CLAIM_CHECK_SECS = 3_600        // at most one activation check an hour per claim
const CLAIM_LOOK_SECS = 300           // a pending claim's zone is read at most every five minutes
const CLAIM_WIRE_SECS = 3_600         // an active claim's wiring is re-asserted at most hourly
const CLAIM_PENDING_DEFAULT = 25
const CLAIM_CONTESTERS_MAX = 8        // a contest has to be on record, not every key in it
const CLAIM_PRUNE_LOOKS = 2           // lapsed claims one new claim may look at to make room
const CLAIM_BODY_MAX = 1_024
const CLAIM_RECORD_MAX = 16_384
const CLAIM_STATUSES = new Set(['requested', 'pending', 'active', 'contested'])
const ZONE_ID_RE = /^[0-9a-f]{32}$/
// A top-level label is letters (or an IDN's xn--): an address like 10.0.0.1
// is four DNS labels and still no domain anyone can claim.
const TLD_RE = /^(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/
// What already answers a name: such a record is proxied, never replaced.
const ANSWER_TYPES = new Set(['A', 'AAAA', 'CNAME'])
const CF_API = 'https://api.cloudflare.com/client/v4'
// The public DNS (DoH, JSON), asked whether a domain already delegates here.
const DNS_JSON = 'https://cloudflare-dns.com/dns-query'

const claimsConfigured = (env) => takesClaims(env) && !!String(env.CLAIM_API_TOKEN || '').trim()
const claimsOpen = (env) => String(env.CLAIM_OPEN || '').trim() === '1'
const claimScript = (env) => String(env.CLAIM_SCRIPT || '').trim() || 'hypercomb-hosts'
const nowSecs = () => Math.floor(Date.now() / 1000)

/** How many claims may wait at once — pending or contested, lapsed or not:
 *  each holds a zone in the operator's account. */
function claimPendingMax(env) {
  const raw = String(env.CLAIM_PENDING_MAX ?? '').trim()
  const max = raw ? Number(raw) : CLAIM_PENDING_DEFAULT
  return Number.isFinite(max) && max >= 0 ? max : CLAIM_PENDING_DEFAULT
}

/** A claimable domain name, folded to lowercase — or null. Checked before the
 *  name reaches any API URL or bucket key: DNS labels only, two at least, no
 *  scheme, port, path, space or trailing dot, 253 characters at most. */
function claimDomain(raw) {
  if (typeof raw !== 'string') return null
  const domain = raw.toLowerCase()
  if (!domain || domain.length > 253) return null
  const labels = domain.split('.')
  if (labels.length < 2 || !labels.every((label) => DNS_LABEL_RE.test(label))) return null
  return TLD_RE.test(labels.at(-1)) ? domain : null
}

/** Is this name already served here — is it, is it under, or does it hold a
 *  host the var binds or a zone an operator signs for? Only those two: a
 *  claim's own binding must not refuse its claimant's second ask. */
function servedHere(env, domain) {
  const served = [...Object.keys(parseBindings(env)), ...siteOperators(env).map(([zone]) => zone)]
  return served.some((host) => withinZone(domain, host) || withinZone(host, domain))
}

const claimKey = async (domain) => `${await poolAddress(HOST_CLAIMS_MEANING)}/${await poolAddress(domain)}`

/** A claim record, believed only in its own shape and at its own address: the
 *  record, null when there is none (or it is not one), undefined when the
 *  bucket did not answer. `contested` is read as a list of keys, or not at all. */
async function readClaimAt(env, key, name) {
  let bytes
  try {
    const object = await env.CONTENT?.get?.(key)
    if (!object || Number(object.size ?? 0) > CLAIM_RECORD_MAX) return null
    bytes = await object.arrayBuffer()
  } catch { return undefined }
  if (bytes.byteLength > CLAIM_RECORD_MAX) return null
  let record
  try { record = JSON.parse(new TextDecoder().decode(bytes)) } catch { return null }
  if (!record || typeof record !== 'object' || Array.isArray(record)) return null
  if (claimDomain(record.domain) !== record.domain || !SIG_RE.test(String(record.pubkey))
    || !CLAIM_STATUSES.has(record.status) || typeof record.zoneId !== 'string') return null
  if (await poolAddress(record.domain) !== name) return null
  if (record.contested === undefined) return record
  const contested = (Array.isArray(record.contested) ? record.contested : []).filter((pubkey) => SIG_RE.test(String(pubkey)))
  return { ...record, contested }
}

async function claimRecord(env, domain) {
  return (await readClaimAt(env, await claimKey(domain), await poolAddress(domain))) ?? null
}

/** This isolate's last reading of each claim record, kept while its etag
 *  holds: a refresh lists the pool once and fetches only what changed. */
const claimReadings = new WeakMap()

/** Every claim this host holds. Throws only when the pool cannot be listed;
 *  a record the bucket does not hand over keeps its last reading. */
async function claimRecords(env) {
  const pool = await poolAddress(HOST_CLAIMS_MEANING)
  const members = (await poolMembers(env, HOST_CLAIMS_MEANING)).filter(({ name }) => SIG_RE.test(name))
  const before = claimReadings.get(env.CONTENT) ?? new Map()
  const after = new Map()
  const records = await Promise.all(members.map(async ({ name, etag }) => {
    const known = before.get(name)
    if (etag && known?.etag === etag) { after.set(name, known); return known.record }
    const record = await readClaimAt(env, `${pool}/${name}`, name)
    if (record === undefined) {
      if (known) after.set(name, known)
      return known?.record ?? null
    }
    if (etag) after.set(name, { etag, record })
    return record
  }))
  if (env.CONTENT && typeof env.CONTENT === 'object') claimReadings.set(env.CONTENT, after)
  return records.filter(Boolean)
}

/** Write a claim record. False, with nothing written, when the record would be
 *  too large to read back, when `fresh` finds one already there, or when the
 *  bucket refuses: a record is never written that cannot be read. */
async function writeClaim(env, record, { fresh = false } = {}) {
  const body = JSON.stringify(record)
  if (new TextEncoder().encode(body).byteLength > CLAIM_RECORD_MAX) return false
  try {
    const written = await env.CONTENT.put(await claimKey(record.domain), body, {
      ...(fresh ? { onlyIf: new Headers({ 'If-None-Match': '*' }) } : {}),
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
    })
    return written !== null
  } catch { return false }
}

/** The public reading of a claim: never the key, never the zone. A reader who
 *  signed is told whether the claim is theirs — `mine` — and nothing more. */
const claimView = (record, reader) => ({
  domain: record.domain, status: record.status, nameservers: record.nameservers ?? [],
  ...(reader ? { mine: record.pubkey === reader } : {}),
})
const claimAnswer = (record, reader = null) => json(200, claimView(record, reader), { 'Cache-Control': 'no-store' })
const unrecorded = () => text(502, 'the claim could not be recorded — ask again')
const servedAnswer = () => text(409, 'this domain is already served here')

/** Written and answered, or refused when the bucket would not take it. */
const recorded = async (env, record) => (await writeClaim(env, record)) ? claimAnswer(record) : unrecorded()

/** When a claim began to wait: a contested one from its contest. */
const waitingSince = (record) =>
  Number(record.status === 'contested' ? record.contestedAt ?? record.claimedAt : record.claimedAt) || 0

/** A claim nobody settled within CLAIM_LAPSE_SECS, pending or contested. An
 *  active claim never lapses. */
const lapsed = (record, now) => record.status !== 'active' && now - waitingSince(record) > CLAIM_LAPSE_SECS

/** Does this key hold a claim that has not settled — pending, or contested on
 *  either side — and has not lapsed? A lapsed claim frees its keys. */
const unsettledBy = (record, pubkey, now) => record.status !== 'active' && !lapsed(record, now)
  && (record.pubkey === pubkey || (record.contested ?? []).includes(pubkey))

const nameserversOf = (zone) => (Array.isArray(zone?.name_servers) ? zone.name_servers : [])
  .map((ns) => claimDomain(String(ns))).filter(Boolean).slice(0, 8)

/** THE ONE DOOR TO THE CLOUDFLARE API. The token rides only here, and only
 *  what a caller needs comes back — never the upstream body. */
async function cloudflare(env, method, path, body) {
  let response
  try {
    response = await fetch(CF_API + path, {
      method,
      headers: {
        authorization: `Bearer ${String(env.CLAIM_API_TOKEN || '').trim()}`,
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
  } catch { return { ok: false, status: 0, code: null, result: null } }
  let payload = null
  try { payload = await response.json() } catch { payload = null }
  const code = payload?.errors?.[0]?.code
  return {
    ok: response.ok && payload?.success === true,
    status: response.status,
    code: Number.isInteger(code) ? code : null,
    result: payload?.result ?? null,
  }
}

// ── a deep name gets its address by itself (jwize 2026-11-18) ────────────────
//
// "we need the domains for development contexts." A name is the workspace
// location at any depth (resolveSite): `knowledge.hyperdex.<zone>` is the
// lineage `hyperdex/knowledge`. The zone's `*` record and its certificate
// reach ONE label, so a deeper name resolves here and never loads — unless the
// exact name is a Workers custom domain, which Cloudflare gives a DNS record
// and a certificate of its own at no cost (proved on jwize.com, 2026-11-18:
// about three and a half minutes from the attach to the first answer).
//
// So an accepted index is the naming step here too. Every nested lineage it
// publishes, on every wildcard zone that carries its publisher and opens it,
// is attached by its exact name. Rules:
//   • the name goes to CLAIM_SCRIPT, the forwarder, never to this worker: a
//     deploy of this worker replaces what is attached to it (hosts-forwarder.js);
//   • a name already attached, to any script, is left exactly as it is, and a
//     zone whose list could not be read attaches nothing: never re-point blind;
//   • nothing is detached. A name whose lineage went away answers the honest
//     "nothing published" page, like any name under the wildcard;
//   • a write attaches at most DEEP_NAMES_PER_WRITE names; the next write, or
//     the same index sent again, carries on.
// It rides the claims' token and account (CLAIM_API_TOKEN, CF_ACCOUNT_ID); the
// token also needs Workers Scripts Edit. Without them no call is made.
const DEEP_NAMES_PER_WRITE = 8

/** The deep names a signed index gives an address: `{ host, zone }` for every
 *  nested lineage of DNS labels this host would serve at that name. */
function deepNamesOf(env, pubkey, content) {
  const bindings = siteBindings(env)
  const names = []
  for (const zone of wildcardZones(bindings)) {
    if (!bindings[zone].publishers?.some((p) => p.pubkey === pubkey)) continue
    for (const [lineage, sig] of Object.entries(content?.roots ?? {})) {
      if (!lineage.includes('/') || !SIG_RE.test(String(sig || '').toLowerCase())) continue
      const segments = lineage.split('/')
      if (!segments.every((l) => DNS_LABEL_RE.test(l))) continue
      const host = `${[...segments].reverse().join('.')}.${zone}`
      if (host.length > 253) continue
      const resolved = resolveSite(env, host)
      if (!resolved.implicit || resolved.site?.lineage !== lineage) continue
      if (!opensOn(content, lineage, host, env)) continue
      names.push({ host, zone })
    }
  }
  return names
}

/** Attach the deep names of an accepted index that are not attached yet.
 *  Answers the hosts it attached. Never throws, never blocks the publish. */
async function attachDeepNames(env, pubkey, evt) {
  if (!claimsConfigured(env)) return []
  let content
  try { content = JSON.parse(String(evt?.content ?? '')) } catch { return [] }
  const wanted = deepNamesOf(env, pubkey, content)
  if (!wanted.length) return []
  const account = String(env.CF_ACCOUNT_ID).trim()
  const zones = new Map()
  const attached = []
  for (const { host, zone } of wanted) {
    if (attached.length >= DEEP_NAMES_PER_WRITE) break
    if (!zones.has(zone)) zones.set(zone, await zoneAttachments(env, account, zone))
    const { id, held } = zones.get(zone)
    if (!held || held.has(host)) continue
    const put = await cloudflare(env, 'PUT', `/accounts/${account}/workers/domains`,
      { hostname: host, service: claimScript(env), environment: 'production', zone_id: id })
    if (put.ok) { attached.push(host); held.add(host) }
  }
  const now = Date.now()
  for (const [zone, { held }] of zones) {
    if (held) await keepAttachedDeepNames(env, zone, held, new Set(attached), now).catch(() => {})
  }
  return attached
}

// WHAT IS ATTACHED, KEPT. The zone's list of attached names is read whenever a
// write attaches (above); it is kept in HIVES as `deep-names:<zone>` =
// { host: attachedAt }, so the ledger can say which nested names load without
// asking Cloudflare on a read. Written only when it changes: the store allows
// few writes a day.
//
// A time only ever errs LATE. A name with no kept time is stamped now, so a
// stale or racing read can only make a hive wait for a certificate longer,
// never ask a name before its certificate exists. The one exception is the
// zone's FIRST keeping (its key never written): every name already attached
// then predates the keeping and is stamped 0, "long since", so names that
// loaded before this was kept go on loading.
const DEEP_NAMES_TTL_MS = 60_000
const deepNamesHeld = new Map()
const deepNamesSeeded = new Map()
const deepNamesKey = (zone) => `deep-names:${zone}`

/** The zone's kept list straight from the store: the object, or null when the
 *  key was never written. Throws when the store cannot be read. */
async function readDeepNames(kv, zone) {
  const raw = await kv.get(deepNamesKey(zone))
  if (raw == null) return null
  const parsed = JSON.parse(String(raw))
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
}

/** The names attached on `zone`, with when: `{ host: attachedAt }`. Read at
 *  most once a minute per isolate; an unreadable store answers {}. */
async function attachedDeepNames(env, zone) {
  const kv = env.HIVES
  if (!kv?.get) return {}
  const held = deepNamesHeld.get(zone)
  if (held && held.kv === kv && Date.now() - held.at < DEEP_NAMES_TTL_MS) return held.value
  let value = {}
  try { value = (await readDeepNames(kv, zone)) ?? await seedDeepNames(env, zone) } catch { value = {} }
  deepNamesHeld.set(zone, { at: Date.now(), kv, value })
  return value
}

/** The zone's id and the names attached on it, from Cloudflare: `{ id, held }`,
 *  held null when the list could not be read. */
async function zoneAttachments(env, account, zone) {
  const found = await cloudflare(env, 'GET', `/zones?${new URLSearchParams({ name: zone, 'account.id': account })}`)
  const id = found.ok && Array.isArray(found.result) ? String(found.result[0]?.id || '') : ''
  let held = null
  if (ZONE_ID_RE.test(id)) {
    const list = await cloudflare(env, 'GET', `/accounts/${account}/workers/domains?${new URLSearchParams({ zone_id: id })}`)
    if (list.ok && Array.isArray(list.result)) held = new Set(list.result.map((d) => String(d?.hostname || '').toLowerCase()))
  }
  return { id, held }
}

/** A zone that has never been kept takes its list once, the first time the
 *  ledger asks, so names attached before this was kept are listed without
 *  waiting for the next publish. A failed or unconfigured try answers {} and
 *  is not retried for a minute. */
async function seedDeepNames(env, zone) {
  if (!claimsConfigured(env)) return {}
  const tried = deepNamesSeeded.get(zone)
  if (tried && tried.kv === env.HIVES && Date.now() - tried.at < DEEP_NAMES_TTL_MS) return {}
  deepNamesSeeded.set(zone, { at: Date.now(), kv: env.HIVES })
  const { held } = await zoneAttachments(env, String(env.CF_ACCOUNT_ID).trim(), zone)
  if (!held) return {}
  return (await keepAttachedDeepNames(env, zone, held, new Set(), Date.now())) ?? {}
}

/** Keep the zone's attached names: everything its list now holds, a name just
 *  attached stamped `now`, one already kept keeping its time, and one with no
 *  kept time stamped `now` too, unless this is the zone's first keeping (0).
 *  Read straight from the store, never the minute's cache. Answers the list. */
async function keepAttachedDeepNames(env, zone, held, justAttached, now) {
  const kv = env.HIVES
  if (!kv?.put || !kv?.get) return null
  const stored = await readDeepNames(kv, zone)
  const first = stored === null
  const before = stored ?? {}
  const next = {}
  for (const host of [...held].sort()) {
    next[host] = justAttached.has(host) ? now
      : Number.isFinite(before[host]) ? before[host]
      : first ? 0 : now
  }
  const same = !first && Object.keys(next).length === Object.keys(before).length
    && Object.entries(next).every(([host, at]) => before[host] === at)
  if (!same) await kv.put(deepNamesKey(zone), JSON.stringify(next))
  deepNamesHeld.set(zone, { at: Date.now(), kv, value: next })
  return next
}

/** A short reason a participant can read and an operator can act on. */
const cloudflareFailed = (what, answer) =>
  text(502, `cloudflare could not ${what} (${answer?.status || 'unreachable'}${answer?.code ? `, code ${answer.code}` : ''})`)

/** Does the public DNS show `domain` delegated to these nameservers already?
 *  The zone cannot say: it reads pending until Cloudflare next looks, so a
 *  holder who moved the nameservers yesterday looks like one who never did.
 *  true, false, or null when the answer could not be read. */
async function delegatedTo(domain, nameservers) {
  let answer
  try {
    const response = await fetch(`${DNS_JSON}?${new URLSearchParams({ name: domain, type: 'NS' })}`,
      { headers: { accept: 'application/dns-json' } })
    if (!response.ok) return null
    answer = await response.json()
  } catch { return null }
  if (answer?.Status === 3) return false   // NXDOMAIN: delegated nowhere
  if (answer?.Status !== 0) return null
  const named = new Set((Array.isArray(answer.Answer) ? answer.Answer : [])
    .filter((record) => Number(record?.type) === 2)
    .map((record) => String(record?.data || '').toLowerCase().replace(/\.$/, '')))
  return nameservers.some((ns) => named.has(ns))
}

/** Point the claimed domain at the forwarder, idempotently. The routes are
 *  read first: one to any other script means the zone is run by hand (the
 *  operator onboarded the domain), and a claim never takes a route — moving it
 *  would break that script's next deploy — so nothing at all is touched. Then
 *  the records: the apex and `*` each get a proxied AAAA 100:: unless an
 *  A/AAAA/CNAME already answers that exact name, which is proxied instead.
 *  Then the routes `<domain>/*` and `*.<domain>/*` to CLAIM_SCRIPT, where
 *  missing. Null, `{ conflict: true }`, or what failed. */
async function wireClaim(env, record) {
  const zone = encodeURIComponent(record.zoneId)
  const script = claimScript(env)
  const routes = await cloudflare(env, 'GET', `/zones/${zone}/workers/routes`)
  if (!routes.ok) return { what: 'read the routes', answer: routes }
  const held = Array.isArray(routes.result) ? routes.result : []
  if (held.some((route) => route?.script !== script)) return { conflict: true }
  for (const name of [record.domain, `*.${record.domain}`]) {
    const listed = await cloudflare(env, 'GET', `/zones/${zone}/dns_records?${new URLSearchParams({ name, per_page: '100' })}`)
    if (!listed.ok) return { what: 'read the DNS records', answer: listed }
    const answering = (Array.isArray(listed.result) ? listed.result : [])
      .filter((r) => String(r?.name || '').toLowerCase() === name && ANSWER_TYPES.has(r?.type))
    if (!answering.length) {
      const added = await cloudflare(env, 'POST', `/zones/${zone}/dns_records`,
        { type: 'AAAA', name, content: '100::', proxied: true, ttl: 1 })
      if (!added.ok) return { what: 'add a DNS record', answer: added }
      continue
    }
    for (const r of answering) {
      if (r.proxied === true) continue
      const proxied = await cloudflare(env, 'PATCH', `/zones/${zone}/dns_records/${encodeURIComponent(String(r.id))}`, { proxied: true })
      if (!proxied.ok) return { what: 'proxy a DNS record', answer: proxied }
    }
  }
  for (const pattern of [`${record.domain}/*`, `*.${record.domain}/*`]) {
    if (held.some((route) => route?.pattern === pattern)) continue
    const routed = await cloudflare(env, 'POST', `/zones/${zone}/workers/routes`, { pattern, script })
    if (!routed.ok) return { what: 'route the domain', answer: routed }
  }
  return null
}

const wiringFailed = (failed) => failed.conflict
  ? text(409, "this domain's routes belong to another worker here — ask this host's operator")
  : cloudflareFailed(failed.what, failed.answer)

/** The zone reads active: wire it, and only then is the claim active — never
 *  on a domain served here, and never over a route another script holds. */
async function activateClaim(env, record) {
  if (servedHere(env, record.domain)) return { failed: servedAnswer() }
  const failed = await wireClaim(env, record)
  if (failed) return { failed: wiringFailed(failed) }
  const now = nowSecs()
  const active = { ...record, status: 'active', activatedAt: now, checkedAt: now, lookedAt: now }
  if (!await writeClaim(env, active)) return { failed: unrecorded() }
  // The bindings changed: every view this isolate holds is stale now.
  claimsWritten += 1
  return { record: active }
}

/** A new zone for this key — refused if the account already holds one by
 *  this name that no claim made (a claim never adopts). */
async function createClaimZone(env, domain) {
  const found = await cloudflare(env, 'GET', `/zones?${new URLSearchParams({ name: domain, 'account.id': String(env.CF_ACCOUNT_ID).trim() })}`)
  if (!found.ok) return { failed: cloudflareFailed('look the domain up', found) }
  if (Array.isArray(found.result) && found.result.length) {
    return { failed: text(409, "this domain is already a zone on this host — ask this host's operator") }
  }
  const created = await cloudflare(env, 'POST', '/zones',
    { name: domain, account: { id: String(env.CF_ACCOUNT_ID).trim() }, type: 'full', jump_start: true })
  if (!created.ok) return { failed: cloudflareFailed('create the zone', created) }
  const zoneId = String(created.result?.id || '')
  if (!ZONE_ID_RE.test(zoneId)) return { failed: text(502, 'cloudflare answered no zone') }
  return { zoneId, nameservers: nameserversOf(created.result) }
}

/** The zone and its record, as one act. A record that cannot be written takes
 *  its zone back with it: a zone no claim made would bar the domain for good.
 *  The router holds this open past a dropped connection (waitUntil). */
async function makeClaim(env, domain, pubkey, now, fresh) {
  const made = await createClaimZone(env, domain)
  if (made.failed) return made.failed
  const record = { v: 1, domain, pubkey, zoneId: made.zoneId, nameservers: made.nameservers, status: 'pending', claimedAt: now }
  if (await writeClaim(env, record, { fresh })) return claimAnswer(record)
  await cloudflare(env, 'DELETE', `/zones/${encodeURIComponent(made.zoneId)}`)
  return unrecorded()
}

/** Room under the cap: forget the longest-lapsed claim whose zone never went
 *  live — still pending at Cloudflare (or already gone) and not delegated here
 *  by the public DNS — and delete that zone with it. No name resolves through
 *  such a zone, so nothing that answers today stops answering. A claim is
 *  looked at once per CLAIM_LOOK_SECS at most. True when room was made. */
async function pruneLapsed(env, waiting, now) {
  if (!env.CONTENT?.delete) return false
  const candidates = waiting
    .filter((record) => lapsed(record, now) && !(now - (Number(record.lookedAt) || 0) < CLAIM_LOOK_SECS))
    .sort((a, b) => waitingSince(a) - waitingSince(b))
    .slice(0, CLAIM_PRUNE_LOOKS)
  for (const record of candidates) {
    if (record.status === 'requested') {
      try { await env.CONTENT.delete(await claimKey(record.domain)) } catch { continue }
      return true
    }
    if (!await writeClaim(env, { ...record, lookedAt: now })) continue
    const zoneId = encodeURIComponent(record.zoneId)
    const zone = await cloudflare(env, 'GET', `/zones/${zoneId}`)
    if (!zone.ok && zone.status !== 404) continue
    if (zone.ok) {
      if (zone.result?.status !== 'pending') continue
      if (await delegatedTo(record.domain, record.nameservers ?? []) !== false) continue
      if (!(await cloudflare(env, 'DELETE', `/zones/${zoneId}`)).ok) continue
    }
    try { await env.CONTENT.delete(await claimKey(record.domain)) } catch { continue }
    return true
  }
  return false
}

/** A signed claim body: `{ pubkey, body, domain }`, or `{ failed }` to answer. */
async function signedClaimBody(request, env, mayAct = () => true) {
  if (!claimsConfigured(env)) return { failed: text(503, 'this host takes no claims') }
  const evt = parseAuthEvent(request)
  const auth = await verifyNip98(request, evt, 'POST', env)
  if (!auth.ok) return { failed: text(401, auth.reason) }
  if (!mayAct(auth.pubkey)) return { failed: text(403, "only this host's operators decide claims") }
  if (!env.CONTENT?.put || !env.CONTENT?.list) return { failed: text(503, 'this host holds no pools') }
  const raw = await request.arrayBuffer()
  if (raw.byteLength > CLAIM_BODY_MAX) return { failed: text(413, 'claim body too large') }
  // NIP-98's payload tag: the signature covers THIS body, so a header lifted
  // from one claim — or coaxed out of an extension — never names another domain.
  if (String(tagValue(evt, 'payload') || '').toLowerCase() !== await sha256Hex(raw)) {
    return { failed: text(401, 'auth payload tag does not match the body') }
  }
  let body
  try { body = JSON.parse(new TextDecoder().decode(raw)) } catch { return { failed: text(400, 'body is not JSON') } }
  const domain = claimDomain(body?.domain)
  if (!domain) return { failed: text(400, 'not a domain name') }
  if (servedHere(env, domain)) return { failed: servedAnswer() }
  return { pubkey: auth.pubkey, body, domain }
}

// GET /claim/requests — an operator reads what waits on their yes.
async function readClaimRequests(request, env) {
  const auth = await verifyNip98(request, parseAuthEvent(request), 'GET', env)
  if (!auth.ok) return text(401, auth.reason)
  if (!isOperator(env, auth.pubkey)) return text(403, "only this host's operators read requests")
  let claims
  try { claims = await claimRecords(env) } catch { return text(502, 'this host could not read its claims — ask again') }
  const now = nowSecs()
  const requests = claims.filter((record) => record.status === 'requested' && !lapsed(record, now))
    .sort((a, b) => waitingSince(a) - waitingSince(b))
    .map(({ domain, pubkey, claimedAt }) => ({ domain, pubkey, claimedAt }))
  return json(200, { requests }, { 'Cache-Control': 'no-store' })
}

// POST /claim/decide — an operator's yes makes the zone, their no forgets the request.
async function decideClaim(request, env, ctx) {
  const signed = await signedClaimBody(request, env, (pubkey) => isOperator(env, pubkey))
  if (signed.failed) return signed.failed
  const { body, domain } = signed
  if (typeof body?.approve !== 'boolean') return text(400, 'say approve: true or false')
  const record = await claimRecord(env, domain)
  if (record?.status !== 'requested') return text(409, 'no request waits for this domain')
  if (!body.approve) {
    try { await env.CONTENT.delete(await claimKey(domain)) } catch { return unrecorded() }
    return json(200, { domain, status: 'refused' }, { 'Cache-Control': 'no-store' })
  }
  const making = makeClaim(env, domain, record.pubkey, nowSecs(), false)
  ctx?.waitUntil?.(making.catch(() => null))
  return making
}

// POST /claim — see the table in documentation/domain-claim.md.
async function postClaim(request, env, ctx) {
  const signed = await signedClaimBody(request, env)
  if (signed.failed) return signed.failed
  const { pubkey, domain } = signed
  const now = nowSecs()
  let claims
  try { claims = await claimRecords(env) } catch { return text(502, 'this host could not read its claims — ask again') }
  // A request nobody answered in a week frees its name, for its own key too.
  const found = claims.find((record) => record.domain === domain) ?? null
  const held = found?.status === 'requested' && lapsed(found, now) ? null : found
  const elsewhere = claims.filter((record) => record.domain !== domain)
  const onePending = () => elsewhere.some((record) => unsettledBy(record, pubkey, now))
    ? text(409, 'this key already has a claim pending — settle it first') : null

  if (held) {
    if (held.pubkey === pubkey || (held.contested ?? []).includes(pubkey)) return claimAnswer(held)
    if (held.status === 'active') return text(409, 'this domain is claimed')
    if (held.status === 'requested') return text(409, "this domain is waiting on this host's operator")
    const refused = onePending()
    if (refused) return refused
    const contested = held.status === 'contested'
    if (contested && !lapsed(held, now)) {
      // One more key against it, while the list has room.
      if ((held.contested ?? []).length >= CLAIM_CONTESTERS_MAX) return claimAnswer(held)
      return recorded(env, { ...held, contested: [...(held.contested ?? []), pubkey] })
    }
    // Its nameservers may already have moved. A pending claim's holder proved
    // control then, and nobody contests or takes it; whose a contested claim's
    // nameservers were is the operator's call.
    const zone = await cloudflare(env, 'GET', `/zones/${encodeURIComponent(held.zoneId)}`)
    if (zone.ok && zone.result?.status === 'active') {
      if (contested) return text(409, "this domain is contested — ask this host's operator")
      const { failed } = await activateClaim(env, held)
      return failed ?? text(409, 'this domain is claimed')
    }
    if (!zone.ok && zone.status !== 404) return cloudflareFailed('read the zone', zone)
    if (!lapsed(held, now)) {
      // Neither key is bound until the operator decides.
      return recorded(env, { ...held, status: 'contested', contested: [pubkey], contestedAt: now })
    }
    if (zone.ok) {
      // Lapsed: this key takes the claim and the zone it made — unless the
      // holder moved the nameservers before Cloudflare looked. The proof names
      // the account, not the key, so whoever held the claim then would win it.
      const listed = nameserversOf(zone.result)
      const nameservers = listed.length ? listed : held.nameservers ?? []
      const delegated = await delegatedTo(domain, nameservers)
      if (delegated === null) return text(502, "this domain's nameservers could not be read — ask again later")
      if (delegated) return text(409, "this domain already points at this host — the claim stays its holder's")
      return recorded(env, { v: 1, domain, pubkey, zoneId: held.zoneId, nameservers, status: 'pending', claimedAt: now })
    }
    // Lapsed, and its zone is gone: a fresh zone, below.
  } else {
    const refused = onePending()
    if (refused) return refused
    if (elsewhere.some((record) => withinZone(record.domain, domain) || withinZone(domain, record.domain))) {
      return text(409, 'a claim already covers this name')
    }
  }

  // Every claim still waiting holds a zone in the operator's account, lapsed
  // or contested alike — so all of them count, and a lapsed one that never
  // went live makes room.
  const waiting = claims.filter((record) => record !== held && record.status !== 'active')
  if (waiting.length >= claimPendingMax(env) && !await pruneLapsed(env, waiting, now)) {
    return text(429, 'too many claims are pending here — try later')
  }

  if (!claimsOpen(env)) {
    return recorded(env, { v: 1, domain, pubkey, zoneId: '', nameservers: [], status: 'requested', claimedAt: now })
  }
  const making = makeClaim(env, domain, pubkey, now, !found)
  ctx?.waitUntil?.(making.catch(() => null))
  return making
}

// GET /claim/<domain> — public; the only reading of the claims pool.
async function readClaim(request, env, rawDomain) {
  let decoded
  try { decoded = decodeURIComponent(rawDomain) } catch { return text(400, 'not a domain name') }
  const domain = claimDomain(decoded)
  if (!domain) return text(400, 'not a domain name')
  // Anyone may read a claim. A reader who signs is told whether it is theirs.
  let reader = null
  if (request.headers.has('authorization')) {
    const auth = await verifyNip98(request, parseAuthEvent(request), 'GET', env)
    if (!auth.ok) return text(401, auth.reason)
    reader = auth.pubkey
  }
  let record = await claimRecord(env, domain)
  if (!record) return text(404, 'no claim for this domain')
  const answer = (current) => claimAnswer(current, reader)
  // Served here by hand: the claim can never be bound, so nothing is asked.
  if (servedHere(env, domain)) return servedAnswer()
  // A host that takes no claims any more still answers what it holds; a
  // contested claim waits on the operator.
  if (!claimsConfigured(env) || record.status === 'contested' || record.status === 'requested') return answer(record)

  const now = nowSecs()
  const every = record.status === 'active' ? CLAIM_WIRE_SECS : CLAIM_LOOK_SECS
  if (now - (Number(record.lookedAt) || 0) < every) return answer(record)
  // The look is recorded before it is made; one that cannot be is not made.
  record = { ...record, lookedAt: now }
  if (!await writeClaim(env, record)) return answer(record)

  if (record.status === 'active') {
    // Re-assert the whole wiring. The claim is active whatever this says;
    // what failed comes back on a later look, and a conflict is the operator's.
    await wireClaim(env, record)
    return answer(record)
  }

  const zone = await cloudflare(env, 'GET', `/zones/${encodeURIComponent(record.zoneId)}`)
  if (!zone.ok) return cloudflareFailed('read the zone', zone)
  if (zone.result?.status === 'active') {
    const { failed, record: active } = await activateClaim(env, record)
    return failed ?? answer(active)
  }
  if (!(now - (Number(record.checkedAt) || 0) < CLAIM_CHECK_SECS)) {
    // Best effort: Cloudflare refuses a check it was asked for recently.
    await cloudflare(env, 'PUT', `/zones/${encodeURIComponent(record.zoneId)}/activation_check`)
    const nameservers = nameserversOf(zone.result)
    record = { ...record, checkedAt: now, ...(nameservers.length ? { nameservers } : {}) }
    await writeClaim(env, record)
  }
  return answer(record)
}

// ── host AI (the immediate-answer tier) ──────────────────────────────────────
//
// POST /ai/ask — the host FIELDS conversational requests so a participant can
// talk to their hive from anywhere and get an answer NOW, without their home
// server being awake. The worker relays to the Anthropic API (Haiku by
// default) and streams the reply straight through as SSE — first tokens in
// well under a second. This is the shallow immediate tier; the home Claude
// Code bridge (ws:2401, full agent) remains the deep one.
//
// Trust model mirrors the byte side — a schnorr-signed NIP-98 event proves
// WHO without secrets:
//   AI_WRITERS set   → allowlist (comma-separated pubkeys): only the
//                      operator's own keys may spend their API money.
//   AI_WRITERS unset → any valid signer, throttled by a per-pubkey per-day
//                      token meter, the member of sign('host:ai-meters')
//                      named by the key ({ day, used }). An
//                      anti-abuse ceiling, not billing — same doctrine as
//                      the byte quota.
//
// Context rides as CONTENT SIGS (signature doctrine — reference, never
// inline): the client names sigs already on this CDN; the worker resolves
// them from R2, inlines capped text, and the model sees the participant's
// actual content. Bytes never ride the request twice.
//
// The API key is a Wrangler secret, never a var:
//   wrangler secret put ANTHROPIC_API_KEY

const AI_Q_MAX = 4_000            // question chars
const AI_CTX_SIGS_MAX = 8         // context sigs per ask
const AI_CTX_EACH_MAX = 16_384    // bytes considered per context sig
const AI_CTX_TOTAL_MAX = 49_152   // total context chars inlined

function aiPolicy(env) {
  return {
    model: String(env.AI_MODEL || 'claude-haiku-4-5'),
    maxTokens: Number(env.AI_MAX_TOKENS || 1024),
    dailyTokens: Number(env.AI_DAILY_TOKENS || 100_000),
    writers: String(env.AI_WRITERS || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean),
    system: String(env.AI_SYSTEM ||
      'You are the assistant of a Hypercomb hive host. Answer briefly and concretely. ' +
      'When tile content is provided as context, ground your answer in it.'),
  }
}

// Per-day token meter (estimate: chars/4 in + max_tokens reserved out). One
// row per key holds only today: a row from another day reads as zero and the
// next write replaces it, so the ledger never grows. Today's row in the old
// KV namespace (`ai:<pubkey>:<day>`) is read as a drain source.
async function aiAdmit(env, pubkey, estimate) {
  const p = aiPolicy(env)
  if (p.writers.length) {
    return p.writers.includes(pubkey)
      ? { ok: true, meter: null }
      : { ok: false, reason: 'this key is not on the AI writers list — ask the operator' }
  }
  // WHOSE WORD COUNTS (module-sandbox.md): a key costs nothing to mint, so a
  // per-key meter bounds nobody. With no list, the host AI answers the people
  // this host already admitted — its zones' operators and bound publishers,
  // the keys whose trials it reviews — and the meter stays their ceiling.
  if (!(await aiAdmitted(env)).has(pubkey)) {
    return { ok: false, reason: 'this host answers its own publishers only — ask from a host that binds your key' }
  }
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  const row = await readLedger(env, HOST_AI_METERS_MEANING, pubkey, null)
  let used = 0
  if (row && typeof row === 'object' && row.day === day) used = Number(row.used) || 0
  else {
    try { used = Number(JSON.parse((await env.GRANTS?.get?.(`ai:${pubkey}:${day}`)) ?? '0')) || 0 } catch { used = 0 }
  }
  if (used + estimate > p.dailyTokens) {
    return { ok: false, reason: 'daily AI allowance used up for this key — try again tomorrow' }
  }
  return { ok: true, meter: { pubkey, day, used, estimate } }
}

/** Every key this host admitted: each zone's operator and every publisher
 *  bound to a site on it (the wrangler var and the operators' signed records).
 *  A claimed domain binds its claimant to publish, not to spend the
 *  operator's AI: a claim is self-service, and this allowance is the
 *  operator's to give. The same set is the root of hostPeople — the keys
 *  this host keeps bytes for — for the same reason. Returns a fresh Set. */
async function aiAdmitted(env) {
  const scoped = await bindingsEnv(env)
  const keys = new Set(siteOperators(env).map(([, pubkey]) => pubkey))
  for (const site of Object.values(siteBindings(scoped))) {
    if (site?.[CLAIMED]) continue
    for (const publisher of site?.publishers ?? []) keys.add(String(publisher?.pubkey || '').toLowerCase())
  }
  return keys
}

async function aiConsume(env, meter) {
  if (!meter) return
  try {
    await writeLedger(env, HOST_AI_METERS_MEANING, meter.pubkey, { day: meter.day, used: meter.used + meter.estimate })
  } catch { /* meter write raced — ceiling holds on next read */ }
}

// Resolve context sigs from the R2 heap into capped text blocks. Non-text or
// missing sigs are skipped silently — context is best-effort, the question
// always goes through.
async function aiContext(request, env, sigs) {
  const parts = []
  let total = 0
  for (const sig of sigs.slice(0, AI_CTX_SIGS_MAX)) {
    if (!SIG_RE.test(String(sig || ''))) continue
    let obj = null
    try { obj = await env.CONTENT.get(sig, { range: { offset: 0, length: AI_CTX_EACH_MAX } }) } catch { obj = null }
    if (!obj) continue
    // Head only: what this request may not read is never fed to the model.
    if (await hiddenTo(request, env, obj.customMetadata)) { try { await obj.body?.cancel?.() } catch { /* released */ } continue }
    let text = ''
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(await obj.arrayBuffer()) } catch { continue }
    if (!text.trim()) continue
    const room = AI_CTX_TOTAL_MAX - total
    if (room <= 0) break
    const clipped = text.slice(0, room)
    total += clipped.length
    parts.push(`--- context ${sig.slice(0, 12)}… ---\n${clipped}`)
  }
  return parts.length ? parts.join('\n\n') + '\n\n' : ''
}

async function aiAsk(request, env) {
  if (!env.ANTHROPIC_API_KEY) return text(503, 'AI is not configured on this host (missing ANTHROPIC_API_KEY secret)')

  const auth = await verifyNip98(request, parseAuthEvent(request), 'POST', env)
  if (!auth.ok) return text(401, auth.reason)

  let body
  try { body = await request.json() } catch { return text(400, 'body is not JSON') }
  const question = String(body?.question || '').trim()
  if (!question) return text(400, 'missing question')
  if (question.length > AI_Q_MAX) return text(413, `question too long (max ${AI_Q_MAX} chars)`)
  const sigs = Array.isArray(body?.context) ? body.context : []
  const wantStream = body?.stream !== false

  const p = aiPolicy(env)
  const context = await aiContext(request, env, sigs)
  const estimate = Math.ceil((question.length + context.length) / 4) + p.maxTokens
  const adm = await aiAdmit(env, auth.pubkey, estimate)
  if (!adm.ok) return text(429, adm.reason)

  const upstream = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: p.model,
      max_tokens: p.maxTokens,
      system: p.system,
      messages: [{ role: 'user', content: context + question }],
      stream: wantStream,
    }),
  })

  if (!upstream.ok) {
    // Never leak the upstream body verbatim (it may include request echoes);
    // status + a terse reason is enough for the client to display.
    return text(upstream.status === 429 ? 429 : 502, `AI upstream error (${upstream.status})`)
  }

  await aiConsume(env, adm.meter)

  if (wantStream) {
    // SSE passthrough — the client parses Anthropic's event shapes directly.
    return new Response(upstream.body, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-AI-Model': p.model,
        ...CORS,
      },
    })
  }
  return new Response(upstream.body, {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-AI-Model': p.model, ...CORS },
  })
}

// ── AI by a link (documentation/invite-links.md) ─────────────────────────────
//
// POST /ai/chat — whoever holds the address of an open entry pool may ask this
// host's AI, while the pool's opener says so by a key in their own signed
// index, `entries-ai:<H>`. The link that lets a person post is the link that
// lets them ask, and it ends for both when the pool closes.
//
// STRICTLY A BYPASS. Two strings go up and one string comes back as text/plain.
// The request sent on is built here, field by field: no tools, no files, no
// addresses to fetch, no model or length of the caller's choosing. Nothing in
// the question or the answer is ever run, resolved or stored.
//
// WHAT IT MAY COST. Every ask is reserved before anything is called, at its
// largest, in one row a pool and one row for the whole host, each written only
// over the version that was read, so asks sent together cannot slip under a
// limit. AI_LINKS is the operator's switch for all of it, off unless '1'.
//
// WHAT NEVER REACHES THE MODEL. Every ask is judged first by a safety model on
// this account (Workers AI). No judge, or an answer that is not a plain yes,
// refuses: it is never sent unjudged. A visitor refused AI_FLAGS_MAX times is
// refused for as long as the pool stands.

const AI_CHAT_MAX_BYTES = 12_288       // the whole request
const AI_CHAT_SYSTEM_MAX = 4_000       // chars
const AI_CHAT_TEXT_MAX = 6_000         // chars
const AI_CHAT_REPLY_TOKENS = 700
const AI_CHAT_VISITORS = 500           // kept in one pool's row
const AI_FLAGS_MAX = 3
const AI_ROW_TRIES = 6
const AI_JUDGE = '@cf/meta/llama-guard-3-8b'

const aiChatOn = (env) => String(env.AI_LINKS ?? '') === '1' && !!env.ANTHROPIC_API_KEY && typeof env.AI?.run === 'function'

/** Change a ledger row by the version it was read at. `change` answers the next
 *  row, or null to leave it; the answer is what was written, null where nothing
 *  was, and it throws when the row would not hold still. */
async function changeAiRow(env, member, change) {
  const key = `${await poolAddress(HOST_AI_METERS_MEANING)}/${member}`
  for (let tried = 0; tried < AI_ROW_TRIES; tried++) {
    const object = await env.CONTENT.get(key)
    let row = null
    try { row = object ? JSON.parse(await object.text()) : null } catch { row = null }
    const next = change(row && typeof row === 'object' ? row : {})
    if (!next) return null
    const wrote = await env.CONTENT.put(key, JSON.stringify(next), {
      onlyIf: object ? { etagMatches: object.etag } : { etagDoesNotMatch: '*' },
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
    })
    if (wrote) return next
  }
  throw new Error('the AI row is busy')
}

/** Who asks, as a name that says nothing about them: it cannot be made without
 *  this host's secret, and it is another name at every pool. */
async function aiVisitor(request, env, pool) {
  const ip = String(request.headers.get('CF-Connecting-IP') || '')
  // A phone on IPv6 changes its address within one network.
  const from = ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip
  return (await sha256Hex(new TextEncoder().encode(`ai:visitor\0${env.ANTHROPIC_API_KEY}\0${pool}\0${from}`))).slice(0, 32)
}

/** Whether the judge says these words may go on. Anything but a plain yes is no. */
async function aiSafe(env, words) {
  const said = await env.AI.run(AI_JUDGE, { messages: [{ role: 'user', content: words }], temperature: 0, response_format: { type: 'json_object' } })
  let verdict = said?.response
  if (typeof verdict === 'string') { try { verdict = JSON.parse(verdict) } catch { return verdict.trim().toLowerCase() === 'safe' } }
  return verdict?.safe === true
}

async function aiChat(request, env) {
  try {
    if (!aiChatOn(env)) return text(503, 'this host has no AI to share')
    // Only the page the link opens: another site's page is refused.
    const origin = request.headers.get('Origin')
    if (origin && origin !== new URL(request.url).origin) return text(403, 'ask from the page the link opens')

    const bytes = await readCapped(request, AI_CHAT_MAX_BYTES)
    if (!bytes) return text(413, 'that is too long')
    let body
    try { body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) } catch { return text(400, 'body is not JSON') }
    const system = typeof body?.system === 'string' ? body.system.trim() : '', words = typeof body?.text === 'string' ? body.text.trim() : ''
    if (!words) return text(400, 'nothing was asked')
    if (system.length > AI_CHAT_SYSTEM_MAX || words.length > AI_CHAT_TEXT_MAX) return text(413, 'that is too long')

    // The address is the invitation, as it is for a post; asking takes the opener's word besides.
    const pool = await entryPoolState(env, body.address, body.by, body.until)
    if (pool.state !== 'open') return text(403, 'this link is not open')
    if (!pool.ai) return text(403, 'this link does not open the AI')
    // Whose word spends the operator's money: the same keys the host AI answers.
    if (!(await aiAdmitted(env)).has(body.by)) return text(403, 'this host\'s AI is not this publisher\'s to share')

    const day = new Date().toISOString().slice(0, 10).replace(/-/g, '')
    const visitor = await aiVisitor(request, env, pool.name)
    const cost = Math.ceil(new TextEncoder().encode(system + words).byteLength / 2) + AI_CHAT_REPLY_TOKENS
    const limit = (value, otherwise) => { const n = Number(value); return Number.isFinite(n) && String(value ?? '').trim() ? n : otherwise }
    const perVisitor = limit(env.AI_VISITOR_DAILY_TOKENS, 40_000), perLink = limit(env.AI_LINK_DAILY_TOKENS, 200_000), perHost = limit(env.AI_LINKS_DAILY_TOKENS, 400_000)

    let refusal = null
    await changeAiRow(env, pool.name, (row) => {
      refusal = null
      const today = row.day === day, used = today ? Number(row.used) || 0 : 0
      const visitors = today ? { ...row.visitors } : {}, flags = { ...row.flags }
      const mine = Number(visitors[visitor]) || 0
      if ((Number(flags[visitor]) || 0) >= AI_FLAGS_MAX) refusal = text(403, 'this link no longer answers you')
      else if (used + cost > perLink) refusal = text(429, 'this link has answered all it can today')
      else if (mine + cost > perVisitor || (!mine && Object.keys(visitors).length >= AI_CHAT_VISITORS)) refusal = text(429, 'you have asked all you can today')
      if (refusal) return null
      visitors[visitor] = mine + cost
      return { day, used: used + cost, visitors, flags }
    })
    if (refusal) return refusal
    await changeAiRow(env, await poolAddress('ai:links'), (row) => {
      const used = row.day === day ? Number(row.used) || 0 : 0
      if (used + cost > perHost) { refusal = text(429, 'this host has answered all it can today'); return null }
      return { day, used: used + cost }
    })
    if (refusal) return refusal

    // Both strings are the caller's, so both are judged.
    if (!(await aiSafe(env, system ? `${system}\n\n${words}` : words))) {
      await changeAiRow(env, pool.name, (row) => {
        const flags = { ...row.flags }
        if (!Object.hasOwn(flags, visitor) && Object.keys(flags).length >= AI_CHAT_VISITORS) delete flags[Object.keys(flags)[0]]
        flags[visitor] = (Number(flags[visitor]) || 0) + 1
        return { ...row, flags }
      })
      return text(422, 'that cannot be answered here')
    }

    const p = aiPolicy(env)
    const upstream = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: p.model, max_tokens: AI_CHAT_REPLY_TOKENS, ...(system ? { system } : {}),
        messages: [{ role: 'user', content: words }], metadata: { user_id: visitor },
      }),
      signal: AbortSignal.timeout(30_000),
    })
    if (!upstream.ok) return text(upstream.status === 429 ? 429 : 502, `the AI did not answer (${upstream.status})`)
    const answer = await upstream.json()
    const said = (Array.isArray(answer?.content) ? answer.content : []).filter((part) => part?.type === 'text' && typeof part.text === 'string').map((part) => part.text).join('')
    return new Response(said, {
      status: 200,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', ...CORS },
    })
  } catch {
    return text(502, 'the AI could not be asked')
  }
}

/** GET /ai/chat — whether this host shares an AI at all. */
const aiChatStands = (env) => aiChatOn(env) ? text(200, 'on') : text(503, 'this host has no AI to share')

// ── NIP-05: who a key is, at this host ───────────────────────────────────────
//
// `/.well-known/nostr.json` (documentation/sealed-audiences.md, Names), from
// the keys this host already serves: the site's publishers, each under its
// binding `label`, the site's primary as `_`. An implicit name answers its
// zone's; a claimed domain its claimant, as `_` alone (a claim carries no
// label). A host with no site — content.<zone>, a contested claim — vouches
// for nobody. Always 200 JSON, CORS `*` as NIP-05 requires; cacheable for a
// minute, since a binding changes at a deploy or a claim, not per request.
function serveNostrJson(request, site, asked) {
  const publishers = site?.publishers ?? []
  const primary = publishers.find((p) => p.primary) || publishers[0]
  const body = JSON.stringify(nostrJson(publishers.map((p) => ({
    pubkey: p.pubkey, primary: p === primary, names: [p.label],
  })), asked))
  return new Response(request.method === 'HEAD' ? null : body, {
    status: 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=60', ...CORS },
  })
}

// ── the always-online meeting point ──────────────────────────────────────────
//
// The swarm meets at wss://<meeting host> (documentation/swarm-host.md, "The
// always-online meeting point"): a memory-only relay in a Durable Object, in
// a script of its own (hypercomb-relay/meet-worker), reached through a
// service binding. Two kinds of host, two scripts, two bindings:
//   • MEET_OPEN_HOSTS → MEET_OPEN (hypercomb-meet-open): wss://hypercomb.com,
//     THE SHIPPED DEFAULT every install dials — open, no access code.
//   • MEET_HOSTS → MEET (hypercomb-meet): wss://pluginthematrix.com, named by
//     a meeting link — coded, behind the recyclable access code.
// They are two scripts because objects of one script may share an isolate:
// an open herd must never slow, or take down, a private meeting. A host named
// in MEET_OPEN_HOSTS goes to MEET_OPEN and nowhere else — with that binding
// missing it is no meeting host at all, never the coded script's.
//
// At a meeting host this worker hands the meeting point three things,
// untouched, and nothing else: a WebSocket upgrade on any path (an access
// code rides its Sec-WebSocket-Protocol header and only the meeting point
// reads it), the NIP-11 answer at `/` (Accept: application/nostr+json only —
// a browser asking for `/` gets the host's own page, which at hypercomb.com,
// an ORIGIN_HOSTS apex, stays Azure's), and /.well-known/hc-meet/*. The bytes
// stay here: PUT /<sig> → R2. With no binding or no host list (tests, another
// deployment) nothing changes.
const MEET_PATH = '/.well-known/hc-meet/'

const namesHost = (list, host) => String(list || '').split(/[\s,]+/).some((h) => h && h.toLowerCase() === host)

function meetingPointFor(request, env, url) {
  const host = url.hostname.toLowerCase()
  const binding = namesHost(env?.MEET_OPEN_HOSTS, host) ? env?.MEET_OPEN
    : namesHost(env?.MEET_HOSTS, host) ? env?.MEET
    : null
  if (typeof binding?.fetch !== 'function') return null
  const upgrade = String(request.headers.get('upgrade') || '').toLowerCase() === 'websocket'
  const info = url.pathname === '/' && /application\/nostr\+json/i.test(request.headers.get('accept') || '')
  if (!upgrade && !info && !url.pathname.startsWith(MEET_PATH)) return null
  return binding.fetch(request)
}

// ── router ───────────────────────────────────────────────────────────────────

export default {
  async fetch(request, env, ctx) {
    const scope = {}
    let response = await router.fetch(request, env, ctx, scope)
    // THE LAST GUARD ON A CARD-DOOR ORIGIN. Every branch is meant to answer
    // such an apex with machine data or its card. Should one ever hand back
    // something a browser would run as a page, a page that runs nothing goes
    // out instead — never other code beside what visitors kept.
    if (runsAsPage(response) && !cardDoorAnswers.has(response) && scope.cardDoorAt) {
      let card
      try { card = await scope.cardDoorAt() } catch {
        const host = new URL(request.url).hostname
        card = cardDoorHost(env, host) || boundBelowZone(env, host) ? { unreadable: true } : null
      }
      if (card) response = cardDoorUnavailable(request)
    }
    return untransformed(await quietMiss(request, response))
  },
}

// EVERY MISS ASKED WITH `?held` IS QUIET (2026-11-09: "we really need to make
// this foolproof"). The signature branch, the signed index and the pool
// listing each answer their own miss 204 when flagged; this is the same rule
// for every read route there is or will be — `/content/<sig>`, a pool member,
// a path nobody thought of — so no branch can be the one that forgot. A
// flagged GET or HEAD that would leave as a 404 leaves as a 204 with no body,
// never cached, saying what the 404 said in X-Reason (its first line) and
// nothing more. Unflagged, nothing changes.
async function quietMiss(request, response) {
  if (response?.status !== 404 || (request.method !== 'GET' && request.method !== 'HEAD')) return response
  if (!new URL(request.url).searchParams.has('held')) return response
  let said = response.headers.get('x-reason') || ''
  if (!said && !/^\s*text\/html\b/i.test(response.headers.get('content-type') || '')) {
    try { said = ((await response.text()).split(/\r?\n/, 1)[0] || '').trim().slice(0, 160) } catch { /* no body */ }
  }
  return new Response(null, { status: 204, headers: { ...CORS, 'Cache-Control': 'no-store', 'X-Reason': said.replace(/[^\x20-\x7e]/g, '') || 'not held' } })
}

// NOTHING REWRITES A PAGE ON ITS WAY OUT. The edge offers to "improve" the
// HTML it proxies: with Web Analytics on a zone, Cloudflare injects its beacon
// (`static.cloudflareinsights.com/beacon.min.js`) into every text/html answer
// — a third-party script no page here asked for, reporting every visitor to a
// host we do not run (documentation/no-third-party-requests.md). Found
// 2026-10-16 on arkanoid.pluginthematrix.com, where the document's CSP blocked
// it; on the apexes without one it loaded. `no-transform` is the directive the
// edge honours — Cloudflare documents that a Cache-Control carrying it is left
// alone — so every page leaves with it, whatever the account's analytics
// switch says and whichever zone this script is routed on next. Only pages:
// the edge rewrites nothing else, and a WebSocket answer must pass untouched.
//
// The price is paid in bytes: `no-transform` also stops the edge compressing a
// page, and a page the worker marks gzip under it still reaches the reader raw
// (hypercomb.com's own pass-through pages, measured 2026-10-24) — so a door is
// its full 72 KB on every visit. Compressing doors again means lifting
// no-transform on zones whose Web Analytics is confirmed off: an owner's call
// (documentation/performance-plan.md), not this function's.
function untransformed(response) {
  if (!/^\s*text\/html\b/i.test(response?.headers?.get?.('content-type') || '')) return response
  const cache = response.headers.get('cache-control') || ''
  if (/(?:^|,)\s*no-transform\s*(?:,|$)/i.test(cache)) return response
  const page = new Response(response.body, response)
  page.headers.set('Cache-Control', cache ? `${cache}, no-transform` : 'no-transform')
  return page
}

const router = {
  async fetch(request, env, ctx, scope = {}) {
    const requestUrl = new URL(request.url)
    const { pathname } = requestUrl
    const method = request.method
    if(env.DOMAIN_PUBLIC_KEYS){
      const marker=pathname.match(/^\/([0-9a-f]{64})\/(\d{4})$/)
      if(marker&&marker[1]===await poolAddress(requestUrl.hostname))
        return keyMarker(request,env,requestUrl.hostname,marker[1],Number(marker[2]))
    }
    // A WebSocket upgrade on a front door with a relay goes to the relay,
    // before any other routing on that host (relayPassthrough).
    const relayed = relayPassthrough(request, env, requestUrl)
    if (relayed) return relayed
    // The var as deployed: the farm is read from it even after `env` becomes
    // this request's view below.
    const deployed = env
    // Which site this host is — resolved once, and only by a branch that needs
    // it. The flat sig read and the pool listing never ask, so the hot path
    // pays no index read for the operators' signed bindings.
    let routing = null
    const route = async () => {
      if (!routing) {
        const scoped = await bindingsEnv(env)
        const resolved = resolveSite(scoped, requestUrl.hostname)
        routing = { env: scoped, ...resolved }
        // A first-level name may be a publisher's OWN ADDRESS, which outranks
        // the label rule. Only a name the label rule would answer pays the read.
        const host = requestUrl.hostname.toLowerCase()
        const bindings = siteBindings(scoped)
        if (resolved.implicit && resolved.zone && wildcardZones(bindings).includes(resolved.zone)
          && addressableHost(bindings, host, resolved.zone)) {
          const places = await zonePlaces(scoped, resolved.zone)
          const addressed = places.addresses.get(host)
          if (addressed) {
            const view = withAddresses(scoped, new Map([[host, addressed]]))
            routing = { env: view, ...resolveSite(view, host) }
          }
          // An index read failed: whose address this is is unknown (cardDoorOf).
          if (places.unreadable) routing.unreadable = true
        }
        // A front door's apex may open on a creation its publisher signed there.
        // Only a front-door zone root pays the read.
        if (resolved.site?.frontDoor === true && isZoneRoot(scoped, host)) {
          const opened = (await zonePlaces(scoped, host)).addresses.get(host)
          if (opened) {
            const view = withAddresses(scoped, new Map([[host, opened]]))
            routing = { env: view, ...resolveSite(view, host) }
          }
        }
      }
      return routing
    }
    // What this host is to a card door (cardDoorOf) — asked once, and only by
    // a page path, a site's /content/ file (which may reuse a recent verdict),
    // a miss the host card would answer, or the last guard. The card's own
    // page reuses its reader.
    let cardDoor
    let cardRead
    // ONE READER PER PAGE. The card check, the gate and the page's carried
    // index ask the same key; sharing this request's reader makes that one
    // storage read, and its edge fill is this request's waitUntil, off the
    // answer. Nothing it holds in flight is ever shared with another request.
    let pageRead
    const pageReader = (scoped) => (pageRead ??= indexReader(scoped, ctx?.waitUntil ? (work) => ctx.waitUntil(work) : undefined))
    const cardDoorAt = async (reuse = false) => {
      if (cardDoor === undefined) {
        const routed = await route()
        cardRead = pageReader(routed.env)
        cardDoor = await heldCardDoor(routed, deployed, requestUrl.hostname.toLowerCase(), cardRead, reuse)
      }
      return cardDoor
    }
    scope.cardDoorAt = cardDoorAt

    // Opt-in session entrance on the operator's origin only. Leave all other
    // routes, published sites and card-only doors on their existing paths.
    const sessionsHere = env.SESSION_ORIGIN === requestUrl.origin && isZoneRoot(env, requestUrl.hostname)
    const sessionShapes = () => publicationAdapter({
      offers: env.SESSION_OFFERS ? JSON.parse(env.SESSION_OFFERS) : sessionDefaults, session:true, authoring:env.SESSION_AUTHORING
    })(request)
    if (sessionsHere && method === 'GET' && /^\/[a-f0-9]{64}$/.test(pathname)
        && request.headers.get('authorization')?.startsWith('Session ')) return handleSession(request,env,readCapped)
    if (sessionsHere && pathname === '/session/invite' && !await cardDoorAt()) return sessionInvite(request, env, requestUrl.origin, requestUrl.hostname.toLowerCase(), readCapped)
    // AN INVITATION OPENS THE APP AT THE ROOT (jwize 2026-12-23: "make the
    // invitation link open straight into the app"). `/` alone is still the
    // community page; `/?session` is the meeting, in the same place. An
    // invitation keeps its address, `/session#<pass>`, so every link and code
    // already handed out, and every hive that checks one, stays good: the
    // redirect names no fragment, so the browser carries the pass across
    // itself and this worker never sees it.
    const sessionPageAsked = sessionsHere && (method === 'GET' || method === 'HEAD') && !requestUrl.searchParams.has('explore')
    if (sessionPageAsked && pathname === '/session' && !await cardDoorAt()) {
      return new Response(null, { status: 302, headers: { Location: '/?session', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } })
    }
    if (sessionPageAsked && pathname === '/' && requestUrl.searchParams.has('session') && !await cardDoorAt()) {
      const page = meetingChat()
      return method === 'HEAD' ? new Response(null, page) : page
    }
    if (sessionsHere && pathname === '/session' && !await cardDoorAt()) return handleSession(request, env, readCapped)
    if (sessionsHere && pathname === '/' + await poolAddress('requirements:records') + '/' && !await cardDoorAt()) {
      return sessionShapes()
    }

    // A SITE DOOR MANAGEMENT MAY OPEN ON (serveManagement): a published site
    // under a zone — never an apex, a front door, the host door, a try- door or
    // the swarm door, which all have pages of their own.
    const managedSiteDoor = async () => {
      const routed = await route()
      const site = routed.site
      if (!site || routed.apex || routed.hostDoor || site.frontDoor) return null
      if (isZoneRoot(routed.env, requestUrl.hostname)) return null
      if (routed.implicit && (SANDBOX_LABEL_RE.test(site.lineage) || SHELL_DOOR_LABELS.has(site.lineage))) return null
      // NOTHING BUT THE CARD RUNS ON A CARD-DOOR ORIGIN: what a visitor keeps
      // there (their Hyperdex) is the card page's alone, so no shim opens on it.
      if (await cardDoorAt()) return null
      // Only a site published here: a made-up name under the zone stays nothing.
      const opened = await siteOpen(routed.env, site, pageReader(routed.env), requestUrl.hostname, true)
      if (!opened.open) return null
      return routed
    }

    // DOORS WRITE NOTHING, at any host this worker serves. A signed request
    // from a door — the visitor's own key through NIP-07, or one the package
    // minted — would write as if the visitor's hive had. Assessing, taking,
    // drafting and committing happen at home, so this sits above every route.
    const fromDoor = fromSandboxDoor(request)
    if (fromDoor && method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
      return text(403, 'a sandbox door writes nothing — do this from your own hive')
    }

    // THE STARTING POINT, the same on every name and ahead of every page: what
    // a person or an AI tool does with this address (main-pool.js).
    if (method === 'GET' || method === 'HEAD') {
      const steps = await mainAnswer(requestUrl.pathname)
      if (steps !== null) {
        return new Response(method === 'HEAD' ? null : steps, {
          headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=300', ...CORS },
        })
      }
    }

    // THE MEETING POINT — ahead of every route, so a dial pays no index read.
    const meeting = meetingPointFor(request, env, requestUrl)
    if (meeting) return meeting

    // Application domains run Core with a narrower host capability profile.
    // The relay host may accept signed writes; a published Core host never
    // does. Keep this boundary above every mutation endpoint so adding another
    // relay feature cannot accidentally grant it to websites.
    //
    // THE ZONE ROOT IS THE WRITE FACE (jwize 2026-10-03). An apex — front door
    // or not, bound, claimed or operated — accepts every write the hive makes;
    // content.<zone> keeps accepting for the installs that have not updated.
    // Every site UNDER a zone stays read-only.
    //
    // A PREFLIGHT IS NOT A WRITE. It is answered below on every host, so the
    // browser sends the write and the hive reads the refusal and its reason
    // ("host said 405: published Core hosts are read-only") instead of a
    // network error it can only call "host unreachable".
    if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
      const routed = await route()
      if (routed.site && !isZoneRoot(routed.env, requestUrl.hostname)) {
        // THE ONE WRITE A SITE DOOR TAKES (documentation/calendar-events.md):
        // a reader's own signed claim into a meeting's list that its organizer
        // opened here. A published page writes only to its own origin, so its
        // join can reach no other face; putRsvpMember checks the claim as it
        // does at the zone root. Every other write stays refused.
        const claim = method === 'PUT' && /^\/([0-9a-f]{64})\/([0-9a-f]{64})$/.exec(requestUrl.pathname)
        // AND A POSTER'S ENTRY (documentation/open-entry-pools.md), into a pool
        // one of the host's people opened: `by` is what routes it, and
        // putEntryMember refuses everything that pool is not open for. Never at
        // a try- door or the swarm door, which take no writes of their own.
        const writelessDoor = routed.implicit && (SANDBOX_LABEL_RE.test(routed.site.lineage) || SHELL_DOOR_LABELS.has(routed.site.lineage))
        if (claim && !writelessDoor && requestUrl.searchParams.has('by')) return putEntryMember(request, env, claim[1], claim[2], ctx)
        // AND A QUESTION TO THE HOST'S AI, by the same address (aiChat).
        if (method === 'POST' && !writelessDoor && requestUrl.pathname === '/ai/chat') return aiChat(request, env)
        if (claim && await isRsvpPool(env, claim[1])) return putRsvpMember(request, env, claim[1], claim[2], ctx)
        return text(405, 'published Core hosts are read-only')
      }
      if (routed.hostDoor) return text(405, 'the host door is read-only — write at the zone root')
    }

    if (method === 'OPTIONS') return new Response(null, { status: 204, headers: fromDoor ? DOOR_CORS : CORS })

    // AN ORIGIN HOST's own site stays its origin's (servesOrigin): every read
    // the worker does not own goes there exactly as it arrived — but for the
    // package the heap holds (originHostRead), read from the var as deployed.
    if ((method === 'GET' || method === 'HEAD') && servesOrigin(env, requestUrl.hostname)
      && !ORIGIN_OWNED_BY_WORKER.test(pathname)) {
      // A pool at its address is the worker's here too, all but the package
      // pool (originPoolListing).
      const pool = pathname.match(/^\/([0-9a-f]{64})\/$/)
      const listing = pool ? await originPoolListing(request, env, pool[1], ctx) : null
      if (listing) return listing
      return (await originHostRead(request, deployed, requestUrl, ctx?.waitUntil ? (work) => ctx.waitUntil(work) : undefined)) ?? fetch(request)
    }

    // A DOOR RUNS NO WORKER FROM THE HEAP. A worker takes its policy from its
    // own script's response, not from the page, and heap bytes carry only
    // `sandbox`, which a worker ignores — so a package that uploads a script
    // and starts it as a (service) worker at its door would escape the door's
    // connect-src and reach the visitor's machine. The shell's own workers are
    // never heap bytes, so on a door host a worker asking for one is refused.
    if (SANDBOX_LABEL_RE.test(requestUrl.hostname.split('.')[0])
      && /^(?:worker|sharedworker|serviceworker)$/.test(String(request.headers.get('sec-fetch-dest') || '').toLowerCase())
      && /^\/(?:(?:@resource\/)?[0-9a-f]{64}(?:\/[^/]+)?|content\/[0-9a-f]{64})$/.test(pathname)) {
      return text(403, 'a sandbox door runs no worker from the heap')
    }

    // DRAIN ROUTES — the retired names, answering the SAME bytes as the
    // signature addresses, for the installs already in use: their update scout
    // and their publish still call these. The addresses are the truth; retire
    // each route once nothing in use calls it (jwize 2026-09-25).
    const drainIndex = pathname.match(/^\/hive\/([0-9a-f]{64})$/)
    if (drainIndex) {
      if (method === 'GET' || method === 'HEAD') return getHive(request, env, drainIndex[1])
      if (method === 'PUT') return putHive(request, env, drainIndex[1], ctx)
      return text(405, 'method not allowed')
    }
    if (method === 'GET' || method === 'HEAD') {
      if (pathname === '/publications.json') return ledgerAnswer(request, (await route()).env, ctx)
      if (pathname === '/trials.json') {
        const routed = await route()
        return serveTrials(request, routed.env, routed.implicit ? routed.zone : requestUrl.hostname)
      }
      const drainLocale = pathname.match(/^\/i18n\/([a-z]{2,3}(?:-[a-z0-9]{2,8})?)\.json$/)
      if (drainLocale) return serveTranslations(request, env, drainLocale[1])
    }

    // A PUBLISHER'S SIGNED INDEX — the member of sign('hive:indexes') named by
    // their key (see putHive/getHive). Before every heap and pool branch, which
    // would read /<sig>/<name> as a named file.
    const indexMatch = pathname.match(/^\/([0-9a-f]{64})\/([0-9a-f]{64})$/)
    // …and a door's LANDING PACK, the member of sign('content:packs') named by
    // its head (serveContentPack).
    if (indexMatch && indexMatch[1] === await poolAddress(CONTENT_PACKS_MEANING)) {
      if (method === 'GET' || method === 'HEAD') return serveContentPack(request, env, requestUrl.hostname.toLowerCase(), indexMatch[2])
      return text(405, 'method not allowed')
    }
    if (indexMatch && indexMatch[1] === await poolAddress(HIVE_INDEXES_MEANING)) {
      if (method === 'GET' || method === 'HEAD') return getHive(request, env, indexMatch[2])
      if (method === 'PUT') return putHive(request, env, indexMatch[2], ctx)
      return text(405, 'method not allowed')
    }
    // …and an ANCHOR'S KEY LIST, the member of sign('keys:lists') named by it.
    if (indexMatch && indexMatch[1] === await poolAddress(KEY_LIST_MEANING)) {
      if (method === 'GET' || method === 'HEAD') return getKeyList(request, env, indexMatch[2])
      if (method === 'PUT') return putKeyList(request, env, indexMatch[2])
      return text(405, 'method not allowed')
    }

    // A SANDBOX DOOR'S POOLS — its own bag and its assessments — answered
    // before the published-route bag and the pool listing, which would read
    // both as private. The label test is free: only a try- host pays a read.
    const sandboxPool = pathname.match(/^\/(?:content\/)?([0-9a-f]{64})\/([0-9a-f]{64}|[0-9]{8})?$/)
    if (sandboxPool && (method === 'GET' || method === 'HEAD') && SANDBOX_LABEL_RE.test(requestUrl.hostname.split('.')[0])) {
      const routed = await route()
      if (routed.site && routed.implicit && SANDBOX_LABEL_RE.test(routed.site.lineage)) {
        const answered = await serveSandboxPools(request, routed.env, routed.site, sandboxPool[1], sandboxPool[2])
        if (answered) return answered
      }
    }

    // A PACKAGE DOOR'S ONE PACKAGE, AT ITS FLAT ADDRESS TOO. A shell probes a
    // host's `host:packages` pool flat first (`/<pool>/`) and takes a "no
    // pool at this address" there as the host's last word — so a door that
    // answered only under /content/ installed nothing. Both spellings are the
    // door's one-member pool (answerPackage).
    const doorPackages = pathname.match(/^\/([0-9a-f]{64})\/([0-9]{8})?$/)
    const doorLabel = requestUrl.hostname.split('.')[0]
    if (doorPackages && (method === 'GET' || method === 'HEAD')
      && (SHELL_DOOR_LABELS.has(doorLabel) || SANDBOX_LABEL_RE.test(doorLabel))
      && doorPackages[1] === await poolAddress(HOST_PACKAGES_MEANING)) {
      const routed = await route()
      if (routed.site && routed.implicit && (SHELL_DOOR_LABELS.has(routed.site.lineage) || SANDBOX_LABEL_RE.test(routed.site.lineage))) {
        const asContent = new URL(request.url)
        asContent.pathname = '/content' + pathname
        return serveSandbox(new Request(asContent, request), routed.env, routed.site, routed.zone)
      }
    }

    // A FRONT DOOR'S NAMED PACKAGES, at both spellings of the pool's address
    // (frontDoorPackages). An apex that opens on a creation is that creation's
    // page, so its own package answers instead.
    const offered = pathname.match(/^\/(?:content\/)?([0-9a-f]{64})\/([0-9]{8})?$/)
    if (offered && (method === 'GET' || method === 'HEAD')
      && siteBindings(deployed)[requestUrl.hostname.toLowerCase()]?.packages
      && offered[1] === await poolAddress(HOST_PACKAGES_MEANING)
      && (await route()).site?.frontDoor === true) {
      const answered = await frontDoorPackages(request, deployed, requestUrl, offered[2], ctx?.waitUntil ? (work) => ctx.waitUntil(work) : undefined)
      if (answered) return answered
    }

    // The only exposed location bag is this DNS door's own hashed name. Its
    // newest numbered marker is the head, but the publisher's signed index
    // must still authorize that exact route and agree with the marker.
    const routeBagPath = pathname.match(/^\/(?:content\/)?([0-9a-f]{64})\/(?:([0-9]{8}))?$/)
    if (routeBagPath && routeBagPath[1] === await poolAddress(requestUrl.hostname.toLowerCase())) {
      if (method !== 'GET' && method !== 'HEAD') return text(405, 'method not allowed')
      const routed = await route()
      if (!routed.site || routed.site.frontDoor) return new Response(null, { status: 404, headers: CORS })
      return serveRouteLocation(request, routed.env, routed.site, routeBagPath[2])
    }

    if (routeBagPath && pathname.startsWith('/content/')
      && !(await listedPool(env, routeBagPath[1]))
      && (method === 'GET' || method === 'HEAD')) {
      const location = routeBagPath[1]
      const scoped = await bindingsEnv(env)
      const creation = await serveCreationLocation(request, scoped, requestUrl.hostname.toLowerCase(),
        location, routeBagPath[2])
      if (creation) return creation
      // An undeclared R2 bag is private even if the static visitor also has
      // files under /content/. With no R2 bag, the established asset path may
      // still answer a shipped directory such as the package pool.
      if ((await locationMarkers(env, await creationBagLocation(requestUrl.hostname.toLowerCase(), location)))?.length) {
        return new Response(null, { status: 404, headers: CORS })
      }
    }

    // A host's offering pool is its live, domain-scoped projection of signed
    // hive heads. The pool address and its members are the entire catalog.
    const offeringPath = pathname.match(/^\/(?:content\/)?([0-9a-f]{64})\/([0-9a-f]{64})?$/)
    if (offeringPath && offeringPath[1] === await poolAddress(HOST_OFFERINGS_MEANING)) {
      if (method === 'GET' || method === 'HEAD') return serveOfferingsPool(request, env, offeringPath[2])
      return text(405, 'method not allowed')
    }

    // A SWARM ROOM's member (putRoomMember) — before the flat endpoint, whose
    // `/<sig>/<name>` read alias would answer it with the POOL's bytes. A read
    // that is not a stored member falls through to that alias unchanged.
    const roomMemberPath = pathname.match(/^\/([0-9a-f]{64})\/([0-9a-f]{64})$/)
    if (roomMemberPath) {
      // An EVENT'S RSVP POOL takes a stranger's signed claim (putRsvpMember);
      // every other address is a room, whose members come from admitted keys.
      if (method === 'PUT') {
        // Named with its opener (`by`), it is an ENTRY POOL's member (putEntryMember).
        if (requestUrl.searchParams.has('by')) return putEntryMember(request, env, roomMemberPath[1], roomMemberPath[2], ctx)
        return await isRsvpPool(env, roomMemberPath[1])
          ? putRsvpMember(request, env, roomMemberPath[1], roomMemberPath[2], ctx)
          : putRoomMember(request, env, roomMemberPath[1], roomMemberPath[2])
      }
      if (method === 'GET' || method === 'HEAD') {
        const held = await getRoomMember(request, env, roomMemberPath[1], roomMemberPath[2])
        if (held) return held
      }
    }

    // Flat sig endpoint — the canonical read: https://<host>/<sig>.
    // Lowercase 64-hex only; this bucket is flat from birth (no legacy
    // typed-dir layout ever lands here, so no fallback probing).
    // `/@resource/<sig>` is accepted as a READ alias: hypercomb clients
    // probe both URL shapes (the relay serves both), and without the alias
    // every @resource probe against this endpoint was a guaranteed 404 —
    // half the console-noise wall of 2026-07-16. Same object, same
    // immutable caching; reads only (writes stay on the canonical shapes).
    // An optional one-segment suffix (`/<sig>/chrome.css`) is a READ-ONLY
    // human name: pages authored in the hive reference shared chrome and art
    // as `resource:<sig>/<name>`, and the visitor rewrites those verbatim.
    // The bytes come from the sig alone; without this the suffixed form fell
    // through to the SPA asset handler, which 307'd to `/` and served the
    // page's stylesheet as index.html — the unstyled-website bug.
    const sigMatch = pathname.match(/^\/(?:(@resource)\/)?([0-9a-f]{64})(?:\/[^/]+)?$/)
    if (sigMatch) {
      const isAlias = !!sigMatch[1]
      const named = pathname.length > pathname.indexOf(sigMatch[2]) + 64
      if (method === 'GET' || method === 'HEAD') {
        // THE PROBE (2026-11-09: "we can't afford to ever have any errors
        // popping up"). A browser prints every 404 as a red console error,
        // and "do you hold this?" is asked of every host before an upload, by
        // the share gate and by publish status — so the answer to a miss was
        // a wall of errors on every publish. `?held` asks that question: a
        // hit answers exactly as without it, a miss answers 204 (no body,
        // never cached). A query flag, not a header, so a probe stays a
        // simple request with no preflight. Hosts that ignore it answer 404
        // as before, so a hive may ask it of any host.
        if (method === 'GET' && !isAlias && !named && requestUrl.searchParams.has('takes')) return takesSig(request, env)
        const probe = requestUrl.searchParams.has('held')
        const miss = (res) => probe && res.status === 404
          ? new Response(null, { status: 204, headers: { ...CORS, 'Cache-Control': 'no-store', 'X-Reason': 'not held' } })
          : res
        // Everything serves from the root — one flat heap, one URL shape.
        // Content-addressed bytes carry no type, so the type comes from the
        // REQUEST: a module import declares itself (Sec-Fetch-Dest: script /
        // worker) and gets a JavaScript MIME; every other consumer gets the
        // stored type. No typed prefix needed for modules either.
        const dest = String(request.headers.get('sec-fetch-dest') || '').toLowerCase()
        const fromHeap = () => (dest === 'script' || dest === 'worker' || dest === 'sharedworker')
          ? serveModule(request, env, sigMatch[2])
          : serveBlob(request, env, sigMatch[2], named ? suffixType(pathname) : null)
        let heap = await fromHeap()
        // The one-file indexes answered at a pool's own derived address —
        // what a published-pool probe fetches: the community's translations,
        // and this host's publications and trials (jwize 2026-09-25: no named
        // route answers them).
        if (heap.status === 404 && !isAlias && !named) {
          if (sessionsHere && !await cardDoorAt()) {
            const shape = await sessionShapes()
            if (shape.status === 200) return shape
          }
          const locale = await localeAtAddress(env, sigMatch[2])
          if (locale) return serveTranslations(request, env, locale)
          if (sigMatch[2] === await poolAddress(HOST_PUBLICATIONS_MEANING)) return ledgerAnswer(request, (await route()).env, ctx)
          if (sigMatch[2] === await poolAddress(HOST_TRIALS_MEANING)) {
            const routed = await route()
            return serveTrials(request, routed.env, routed.implicit ? routed.zone : requestUrl.hostname)
          }
          // A bare signature this bucket lacks: the zone's farm may hold it.
          if (await readThroughFarm(deployed, requestUrl.hostname, sigMatch[2])) heap = readThrough(await fromHeap())
          // …or a carried row names it: the zone the row came from is asked (B3).
          else if (await readThroughCarried(env, sigMatch[2])) heap = readThrough(await fromHeap(), 'carried')
        }
        // An origin host's own root files (its card's pinned bootstrap) live on
        // the origin, not in the heap, so a bare miss asks it. A page there is
        // the origin's SPA answering a path it does not hold — never the bytes,
        // so it stays a miss and a HEAD never reads as held.
        if (heap.status === 404 && !isAlias && !named && servesOrigin(env, requestUrl.hostname)) {
          const held = await fetch(request)
          if (held.ok && !String(held.headers.get('content-type') || '').includes('text/html')) return held
          return miss(heap)
        }
        // A front-door apex also serves the shim's OWN bytes (its pinned
        // bootstrap, its packages), which live with the card, not in the heap.
        // A claimed apex is one too; only a miss on a host the var does not
        // know asks the claims. A card-door origin never does: the card lives
        // at host.<zone>, and its page there would be other code here.
        if (heap.status === 404 && !probe && (siteBindings(env)[requestUrl.hostname.toLowerCase()]?.frontDoor
          || servesHostDoor(env, requestUrl.hostname)
          || await claimedFrontDoor(env, requestUrl.hostname)
          || (await route()).hostDoor) && !await cardDoorAt()) {
          return serveFrontDoor(request, env)
        }
        // A site door being managed in this browser runs the shim, whose own
        // bytes (its pinned bootstrap) live with its deployment, not the heap.
        if (heap.status === 404 && !probe && !isAlias && !named && managing(request) && method === 'GET') {
          const managed = await managedSiteDoor()
          if (managed) {
            const shell = await serveManagement(request, env, managed.zone)
            if (shell.ok && !String(shell.headers.get('content-type') || '').includes('text/html')) return shell
          }
        }
        return miss(heap)
      }
      if (method === 'PUT' && !isAlias && !named) return putSig(request, env, sigMatch[2])
      return text(405, 'method not allowed')
    }

    // The directory branch: a pool at its address, on every door. It sits
    // ABOVE the mark, the site and the relay banner because the address is
    // derived, not chosen — no rewrite may answer it with a page.
    const poolMatch = pathname.match(/^\/([0-9a-f]{64})\/$/)
    if (poolMatch) {
      if (method === 'GET' || method === 'HEAD') return servePoolListing(request, env, poolMatch[1], ctx)
      return text(405, 'method not allowed')
    }

    // The mark answers on EVERY door under a bound zone — a published site, a
    // name with nothing published yet, the relay face, an error page. All of
    // them are Hypercomb, and a browser that gets a 404 here paints the blank
    // globe, which says something untrue about the page. The bytes come from
    // the visitor engine's own asset root (built by
    // `node scripts/build-favicons.cjs`), so they are same-origin everywhere.
    //
    // This is only the DEFAULT: a site that declares its own icon in its
    // descriptor has the visitor replace the <link> tags at boot, and never
    // asks for these paths.
    if (MARK_PATHS.has(pathname) && (method === 'GET' || method === 'HEAD') && env.ASSETS?.fetch) {
      const markUrl = new URL(requestUrl)
      markUrl.search = ''
      const mark = await env.ASSETS.fetch(new Request(markUrl, request))
      if (mark.status === 200) {
        const headers = new Headers(mark.headers)
        headers.set('Cache-Control', 'public, max-age=3600')
        // A mark is a picture, never a page: an SVG one opened on its own
        // runs nothing here.
        headers.set('Content-Security-Policy', 'sandbox')
        headers.set('Access-Control-Allow-Origin', '*')
        return new Response(mark.body, { status: 200, headers })
      }
    }

    const routed = await route()
    const { site, implicit, zone: siteZone } = routed
    env = routed.env
    // The relay face (no site), or a zone root, which writes for its zone.
    const writeFace = !site || isZoneRoot(env, requestUrl.hostname)

    // THE INSTANCE HEAD. One file, the same bytes on every name. A real file
    // wins before any page, card, or sandbox.
    if ((method === 'GET' || method === 'HEAD') && pathname === INSTANCE_HEAD_PATH) {
      return serveInstanceHead(request, env)
    }

    // NIP-05 — THE ONE STANDARDS-FIXED NAMED ROUTE. Not a drain route and not
    // ours to retire: the address is fixed by the standard, and every Nostr
    // client asks exactly this path. It says who each key this host serves IS
    // here (`jaime@pluginthematrix.com`), derived from the bindings and never a
    // second list. Above the front door, the site page and every 404, so no
    // proxy, SPA page or redirect can answer it.
    if (pathname === '/.well-known/nostr.json' && (method === 'GET' || method === 'HEAD')) {
      return serveNostrJson(request, site, requestUrl.searchParams.get('name'))
    }

    if (writeFace && pathname === '/upload') {
      if (method === 'PUT') return putUpload(request, env)
      if (method === 'HEAD') return headUpload(request, env)
      return text(405, 'method not allowed')
    }

    if (writeFace && pathname === '/forget') {
      if (method === 'POST') return forgetSigs(request, env)
      return text(405, 'method not allowed')
    }

    if (writeFace && pathname === '/reach') {
      if (method === 'POST') return reachWalk(request, env)
      return text(405, 'method not allowed')
    }

    if (writeFace && pathname === '/grant') {
      if (method === 'GET') return getGrant(request, env)
      return text(405, 'method not allowed')
    }

    if (writeFace && pathname === '/plans') {
      if (method === 'GET') return getPlans(request, env)
      if (method === 'POST') return postPlan(request, env)
      return text(405, 'method not allowed')
    }
    const planPath = pathname.match(/^\/plans\/([0-9a-f]{64})$/)
    if (writeFace && planPath) {
      if (method === 'DELETE') return deletePlan(request, env, planPath[1])
      return text(405, 'method not allowed')
    }
    const tenantPath = pathname.match(/^\/tenants\/([0-9a-f]{64})$/)
    if (writeFace && tenantPath) {
      if (method === 'PUT') return putTenant(request, env, tenantPath[1])
      return text(405, 'method not allowed')
    }
    if (writeFace && pathname === '/tenant') {
      if (method === 'GET') return getTenant(request, env)
      return text(405, 'method not allowed')
    }

    if (pathname === '/ai/chat') {
      if (method === 'GET') return aiChatStands(env)
      if (method === 'POST' && writeFace) return aiChat(request, env)
      return text(405, 'method not allowed')
    }

    // Host AI — the immediate conversational tier (see aiAsk above).
    if (writeFace && pathname === '/ai/ask') {
      if (method === 'POST') return aiAsk(request, env)
      return text(405, 'method not allowed')
    }

    // Claiming a domain (see postClaim / readClaim above): the claim on the
    // write face, its public reading beside it.
    if (writeFace && pathname === '/claim') {
      if (method === 'POST') return postClaim(request, env, ctx)
      return text(405, 'method not allowed')
    }
    if (writeFace && pathname === '/claim/requests' && method === 'GET') return readClaimRequests(request, env)
    if (writeFace && pathname === '/claim/decide' && method === 'POST') return decideClaim(request, env, ctx)
    const claimPath = pathname.match(/^\/claim\/([^/]+)$/)
    if (writeFace && claimPath) {
      if (method === 'GET') return readClaim(request, env, claimPath[1])
      return text(405, 'method not allowed')
    }


    // THE HOST'S OWN DOOR — host.<zone> is the card, always (HOST_DOOR_LABEL).
    if (routed.hostDoor && (method === 'GET' || method === 'HEAD')) return serveFrontDoor(request, env)
    // An apex that opens on a creation hands the card's own routes to the host
    // door, so a link to /hosts or /@hypercomb still reaches the card.
    if (routed.apex && (pathname === '/hosts' || pathname === '/@hypercomb') && (method === 'GET' || method === 'HEAD')) {
      return new Response(null, { status: 302, headers: { Location: `${requestUrl.protocol}//${HOST_DOOR_LABEL}.${requestUrl.hostname}${pathname}${requestUrl.search}`, ...CORS } })
    }

    // MANAGEMENT ON A SITE DOOR (serveManagement): `/@hypercomb` marks this
    // browser and serves the shim; while marked, every page path here is the
    // shim; `/@hypercomb/leave` takes the mark away. /content/ files and the
    // machine endpoints above are the same for everyone.
    if ((method === 'GET' || method === 'HEAD') && !pathname.startsWith('/content/')
      && (isManagePath(pathname) || isLeavePath(pathname) || managing(request))) {
      const managed = await managedSiteDoor()
      if (managed) {
        if (isLeavePath(pathname)) return serveManageLeave()
        // The mark is set only by a visit the owner made on purpose; any other
        // request for the trigger, unmarked, gets one link back to it
        // (serveManageConfirm) and marks nothing.
        const marking = isManagePath(pathname) && !managing(request)
        if (marking && !deliberateVisit(request)) return serveManageConfirm()
        return serveManagement(request, env, managed.zone, {
          setMark: marking,
          manage: () => manageRecord(managed, pageReader(managed.env), requestUrl.hostname),
        })
      }
    }

    // A CARD DOOR (the app address, above): `/` is its card and every other
    // page path a 404 — never a root place or the visitor shell. /content/
    // files go on below.
    if ((method === 'GET' || method === 'HEAD') && !pathname.startsWith('/content/')) {
      const card = await cardDoorAt()
      if (card?.unreadable) return cardDoorUnavailable(request)
      if (card) return answerCardDoor(request, requestUrl, routed, deployed, card, cardRead)
    }

    // THE FRONT DOOR — an apex is the entrance to its domain, not a hive: the
    // shim host card (HOST_DOOR_ORIGIN, a static Pages deployment) draws it,
    // and lists the hives switched on here from sign('host:publications'). Every
    // machine read stays on this worker — flat sigs and pools are answered
    // above, the index and the ledger here — so the card reads the one heap.
    if (site?.frontDoor && (method === 'GET' || method === 'HEAD')) {
      // A ROOT PATH — https://<zone>/<lineage> — is that published place,
      // served as its own door would be. `/` and everything else stay the card.
      const host = requestUrl.hostname.toLowerCase()
      if (pathname !== '/' && isZoneRoot(env, host)) {
        const place = await rootPlaceAt(env, host, pathname)
        if (place) return serveRootPlace(request, env, host, place)
      }
      // A signature under /content/ is the heap's here as on every site door:
      // the packages this domain offers (frontDoorPackages) are read there. The
      // card's own deployment answers only what the heap and the farm lack.
      const module = pathname.match(ORIGIN_ATOM_RE)
      if (module) {
        const held = await serveDoorModule(request, env, deployed, module[1])
        if (held.status !== 404) return held
      }
      return serveFrontDoor(request, env)
    }

    // A published application domain is a normal Core host over the same heap.
    // Machine endpoints expose only signed coordinates; EVERY human route,
    // including /revisions, receives the shared read-only engine.
    if (site && (method === 'GET' || method === 'HEAD')) {
      // Every open trial on this zone — from its apex or any door on it.
      // A `try-` name under a zone is a sandbox door, not a website.
      if (implicit && SANDBOX_LABEL_RE.test(site.lineage)) return serveSandbox(request, env, site, siteZone)
      // swarm.<zone> and messages.<zone>, each pinned to its own `install:<name>`.
      if (implicit && SHELL_DOOR_LABELS.has(site.lineage)) return serveSandbox(request, env, site, siteZone)
      // Signed module imports — the visitor engine maps bee/dependency
      // imports to /content/<sig>. Same immutable blob as the flat read,
      // but with a JavaScript MIME: browsers enforce strict MIME checks on
      // ES modules, and the SPA fallback was answering these with index.html
      // (an empty/HTML Content-Type), which bricked every module load.
      const module = pathname.match(ORIGIN_ATOM_RE)
      if (module) return serveDoorModule(request, env, deployed, module[1])
      // A card door gives no other /content/ file: the engine's files are not
      // this origin's, and its one page is `/`.
      if (pathname.startsWith('/content/') && await cardDoorAt(true)) return text(404, 'not here')
      // A door — named or wildcard — is a website only while an approved
      // publisher's signed index carries its lineage (the open mark, above).
      // Until then, and again after a withdrawal, an honest 404 page.
      const read = pageReader(env)
      const opened = await siteOpen(env, site, read, requestUrl.hostname, pathname.startsWith('/content/'))
      if (!opened.open) return nothingHere(requestUrl.hostname, implicit ? siteZone : null)
      // A promoted trial: the site runs its publisher's package, not the
      // engine's own.
      if (pathname.startsWith('/content/')) {
        const answered = opened.promoted && await answerPackage(request, requestUrl, opened.promoted, site.lineage, env)
        if (answered) return answered
      }
      // Everything under /content/ is a FILE the build shipped — the package
      // pool above all — and is never held and never a page.
      if (pathname.startsWith('/content/')) return serveVisitorAsset(request, env, { spa: false })
      // THE PAGE CARRIES ITS DOOR: the record the gate just read from the bag
      // at sign(<host>), so the visitor needs no round trip before its plan.
      // …and the head of its host:packages pool, so the install walks no
      // listing and no marker before it starts. The two reads run side by side.
      // …and its publisher's signed index, so the visitor verifies it against
      // the key it pins with no round trip. The reads run side by side.
      const frontDoor = !routed.apex && !!siteBinding(env, requestUrl.hostname)?.frontDoor
      const publisher = site.publishers?.find((p) => p.primary) || site.publishers?.[0]
      const [located, pointer, signedIndex] = frontDoor ? [null, null, null] : await Promise.all([
        newestLocation(env, await poolAddress(requestUrl.hostname.toLowerCase())),
        installPointer(request, env, site, opened.promoted),
        publisher ? read.raw(publisher.pubkey).catch(() => null) : null,
      ])
      const door = located?.record ?? null
      const install = door ? pointer : null
      const index = door && signedIndex && signedIndex.length <= PAGE_INDEX_MAX ? signedIndex : null
      return serveVisitorAsset(request, env, { door, install, index, title: site.title })
    }

    // A zone subdomain that could not even become an implicit site (nested
    // label, garbled name): fail closed with a human answer, never the relay
    // banner. content.<zone> is exempt above — it IS the relay face.
    if (!site && siteZone && requestUrl.hostname !== `content.${siteZone}` && (method === 'GET' || method === 'HEAD')) {
      return nothingHere(requestUrl.hostname, siteZone)
    }

    if ((method === 'GET' || method === 'HEAD') && servesHostDoor(env, requestUrl.hostname)) {
      return serveFrontDoor(request, env)
    }

    // Bare / names the endpoint (relay.js landing instinct, one line).
    if (pathname === '/' && (method === 'GET' || method === 'HEAD')) {
      return text(200, 'hypercomb public content endpoint — GET /<sig> · Blossom BUD-01/02/06')
    }

    return text(404, 'not found')
  },
}
