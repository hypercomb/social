// sharing/zone-door.ts
//
// THE ROOT IS THE DOOR (jwize 2026-10-03: "when you publish you always publish
// to the root domain … make sure it is retired across the board").
//
// A host is a ZONE, and the hive talks to the zone itself: byte PUTs, the
// signed index PUT, forget, grant, claim and AI asks all go to
// `https://<zone>/…`. The `content.<zone>` face is RETIRED as a write target —
// the worker still answers there for old installs, and nothing new may aim at
// it.
//
// Two rules live here, once, so no module keeps its own spelling of them:
//
//   WRITES — `zoneDoor(host)` folds a leading `content.` label away. A stored
//   setting written before the retirement (`hc:public-host:domain`, a kept
//   claim, a follow record) is READ as its zone, so an updated hive keeps
//   publishing to the same place with no action. Nothing stored is rewritten
//   here; the folded value is what gets saved next time.
//
//   READS — `readDoorsOf(hosts)` asks every zone root, and only zone roots
//   (jwize 2026-10-12). The worker keys indexes and atoms by signature, never
//   by host, so `content.<zone>` serves exactly what `<zone>` serves: asking
//   it as well only doubled every miss in the console (and a zone with no
//   `content.` record in DNS failed to resolve outright).
//
// And the address a creation lives at: its OWN ADDRESS `https://<label>.<zone>`
// when the participant gave it one, declared in the signed hive index as
// `addresses: { "<label>.<zone>": "<lineage key>" }`, else the host's implicit
// door at its top place's subdomain where the host opens one (creationUrl).
// Root paths are off on the hosts.

import { addressSegment } from '@hypercomb/core'
import { lineageKey } from '../history/lineage-key.js'

const LOOPBACK_RE = /^((?:[a-z0-9-]+\.)*localhost|127(?:\.\d+){3}|\[?::1\]?)(?::\d{1,5})?$/i
const CONTENT_LABEL = 'content.'

/** A host as a bare authority: no scheme, no path, no trailing dot, lower case. */
export const bareHost = (raw: unknown): string => {
  const text = String(raw ?? '').trim().toLowerCase()
    .replace(/^@/, '')
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
  return (text.split(/[/?#]/)[0] ?? '').replace(/\.+$/, '')
}

export const isLoopbackHost = (raw: unknown): boolean => LOOPBACK_RE.test(bareHost(raw))

/** A bare hostname: labels joined by dots, no scheme, no path, no port. The
 *  target is concatenated into request URLs, so anything else is refused
 *  rather than normalised — a half-understood value is how you publish to
 *  somewhere you did not mean to. */
export const HOST_DOMAIN_RE = /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/

/** MAY A PUBLISH UPLOAD TO THIS HOST? A domain without a port — a tunnel's
 *  name is one — or a host on this machine (any `*.localhost`, 127.x or ::1,
 *  port allowed, spoken over plain http). A LAN address with a port is
 *  neither: nothing there takes uploads (Serve This Hive is read-only) and an
 *  https page cannot reach plain http on the network anyway. The ONE rule:
 *  the publish refuses such a host up front by name, and the upload queue
 *  (HostSyncService.addPublishNodes) never takes it as a node. */
export const isPublishNode = (raw: unknown): boolean => {
  const domain = foldContentLabel(raw)
  return HOST_DOMAIN_RE.test(domain) || LOOPBACK_RE.test(domain)
}

/**
 * The ZONE a host names: a leading `content.` label folded away. Only a label
 * in front of a real zone is plumbing — `content.com` is a domain of its own
 * and stays as it is. `content.localhost:4291` is the loopback content face
 * and folds to its machine, `localhost:4291`.
 */
export const foldContentLabel = (raw: unknown): string => {
  const bare = bareHost(raw)
  if (!bare.startsWith(CONTENT_LABEL)) return bare
  const rest = bare.slice(CONTENT_LABEL.length)
  return rest.includes('.') || LOOPBACK_RE.test(rest) ? rest : bare
}

/** Where a WRITE to this host goes: the zone root. Never `content.<zone>`. */
export const zoneDoor = (raw: unknown): string => foldContentLabel(raw)

/** The retired `content.<zone>` face of a zone — only to find LOCAL records
 *  named before the retirement (receipts, observations). Never asked over the
 *  network. Empty for loopback (a machine has no DNS label in front of it). */
export const legacyContentFace = (raw: unknown): string => {
  const zone = foldContentLabel(raw)
  if (!zone || !zone.includes('.') || LOOPBACK_RE.test(zone)) return ''
  return `${CONTENT_LABEL}${zone}`
}

/**
 * Every door worth READING from for these hosts, in order: each zone root,
 * deduplicated. A host given as `content.<zone>` reads as its zone.
 */
export const readDoorsOf = (hosts: readonly unknown[]): string[] => {
  const roots: string[] = []
  for (const host of hosts ?? []) {
    const zone = foldContentLabel(host)
    if (zone && !roots.includes(zone)) roots.push(zone)
  }
  return roots
}

/** A SITE IS NOT A WRITE DOOR (the worker's isZoneRoot: a bound host that
 *  another bound host contains is a published site, and refuses every write —
 *  "publish to the root domain", jwize 2026-10-03). Among doors named
 *  together, one that sits under another (`protocol.hypercomb.com` beside
 *  `hypercomb.com`) is a site on that zone, served from the zone's own store:
 *  its writes and reads go to the zone. Answers the zone it folds into, or
 *  the door itself. Loopback and ported doors are machines of their own and
 *  never fold. Before this, a site named as a domain was PUT to on every
 *  publish, refused at the preflight, and the console filled with errors. */
export const siteZoneOf = (door: unknown, doors: readonly unknown[]): string => {
  const own = foldContentLabel(door)
  if (!own || LOOPBACK_RE.test(own) || own.includes(':')) return own
  let zone = own
  for (const other of doors ?? []) {
    const candidate = foldContentLabel(other)
    if (!candidate || candidate === own || LOOPBACK_RE.test(candidate) || candidate.includes(':')) continue
    if (own.endsWith('.' + candidate) && candidate.length < zone.length) zone = candidate
  }
  return zone
}

/** Write doors with every site folded into its zone (siteZoneOf), order kept,
 *  duplicates dropped. */
export const writeDoorsOf = (doors: readonly unknown[]): string[] => {
  const out: string[] = []
  for (const door of doors ?? []) {
    const zone = siteZoneOf(door, doors)
    if (zone && !out.includes(zone)) out.push(zone)
  }
  return out
}

/**
 * ONE PER HOST, A SITE ONLY FOR WHAT IT ADDS — for READS across hosts
 * (jwize, 2026-11-14: "subdomains should be ignored here — all files should
 * come from the root"; "they could override if you add something to the
 * subdomain but shouldn't show otherwise"). Each named host is a zone ROOT,
 * or a SITE under a root named beside it (siteZoneOf). A root is always asked
 * and shown. A site is asked too, and shown only with what its root does not
 * hold; a site holding the same as its root, as every door onto one store
 * does, is not a host of its own. A site whose root is not named is a root,
 * and a ported or loopback host is always one. `content.<zone>` is the zone.
 */
export const zonesOf = (hosts: readonly unknown[]): { roots: string[]; sites: { host: string; root: string }[] } => {
  const named = readDoorsOf(hosts)
  const roots: string[] = []
  const sites: { host: string; root: string }[] = []
  for (const host of named) {
    const root = siteZoneOf(host, named)
    if (root === host) roots.push(host)
    else sites.push({ host, root })
  }
  return { roots, sites }
}

/** `https://` for a real zone, `http://` for loopback. */
export const originOf = (raw: unknown): string => {
  const bare = bareHost(raw)
  return bare ? `${LOOPBACK_RE.test(bare) ? 'http' : 'https'}://${bare}` : ''
}

// ── where a creation lives ─────────────────────────────────────────────

/** The DEFAULT address of a creation published to `zone`: the zone's root
 *  path, `https://<zone>/<segment>/<segment>`. The hive root is the zone. */
export const rootPathUrl = (zone: unknown, segments: readonly string[]): string => {
  const origin = originOf(foldContentLabel(zone))
  if (!origin) return ''
  const path = (segments ?? []).map(s => String(s ?? '').trim()).filter(Boolean).map(addressSegment).join('/')
  return path ? `${origin}/${path}` : origin
}

const DNS_LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/

/** THE DOMAIN ITSELF as an own address — `@`, the zone apex's own name in
 *  DNS. A creation given `@` on a front-door domain is what the bare domain
 *  opens on; the host card then answers at `host.<zone>` (jwize 2026-10-05:
 *  pointblanksolutions.ca opens on its creation, and shows off its hosting). */
export const APEX_LABEL = '@'

/** The first-level name a front door keeps its card at — never a creation's. */
export const HOST_DOOR_LABEL = 'host'

/** Why a label cannot be an own address, or '' when it can. `content` is the
 *  retired write face, `host` is a front door's card, `swarm` and `messages`
 *  open the app and `try-*` names a module sandbox — all belong to the host, never to a creation. `@` is the domain
 *  itself. */
export const ownAddressRefusal = (label: unknown): '' | 'not-a-label' | 'reserved' => {
  const text = String(label ?? '')
  if (text === APEX_LABEL) return ''
  if (!DNS_LABEL_RE.test(text)) return 'not-a-label'
  if (text === 'content' || text === HOST_DOOR_LABEL || text === 'swarm' || text === 'messages' || text.startsWith('try-')) return 'reserved'
  return ''
}

export const isOwnAddressLabel = (label: unknown): boolean => ownAddressRefusal(label) === ''

/** A name folded to a DNS label — the default own address for a tile is its
 *  last segment through this. '' when nothing usable is left. */
export const foldDnsLabel = (raw: unknown): string =>
  String(raw ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 63)
    .replace(/-+$/g, '')

/** The own-address host for a label on a zone, or '' when either is unusable.
 *  `@` is the zone itself. */
export const ownAddressHost = (label: unknown, zone: unknown): string => {
  const z = foldContentLabel(zone)
  if (!z || LOOPBACK_RE.test(z) || !isOwnAddressLabel(label)) return ''
  return label === APEX_LABEL ? z : `${String(label)}.${z}`
}

/** The lineage key already holding `<label>.<zone>` in a signed `addresses`
 *  map, or '' when the address is free. Two trees can share a name; only one
 *  can answer at an address, and this is how the publish finds the one that does. */
export const addressHolder = (addresses: Record<string, string> | undefined, zone: unknown, label: unknown): string => {
  const host = ownAddressHost(label, zone)
  return host ? String(addresses?.[host] ?? '') : ''
}

/** The signed `addresses` map, leniently: a host that is not `<label>.<zone>`
 *  with a usable label, or a lineage key the roots do not name, drops that
 *  entry — never the whole index. */
export const readAddresses = (raw: unknown, roots: Record<string, string>): Record<string, string> => {
  const out: Record<string, string> = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const [host, key] of Object.entries(raw as Record<string, unknown>)) {
    const k = String(key ?? '')
    const h = bareHost(host)
    const dot = h.indexOf('.')
    if (dot <= 0 || !(k in roots)) continue
    if (ownAddressHost(h.slice(0, dot), h.slice(dot + 1)) !== h) continue
    out[h] = k
  }
  return out
}

/// ── the entrance an app address runs ───────────────────────────────────
//
// POWERS ARE OFF BY DEFAULT, AND THE PARTICIPANT TURNS THEM ON
// (documentation/using-a-creation.md). The Hyperdex app lives at its OWN
// ADDRESS — `business-card.<zone>` — and its powers are turned on for THAT
// address, never for a domain's root: a separate address is a separate browser
// storage, so the cards visitors keep live at the app address, and the root
// stays a plain front door that can change freely. The signed index may carry
// `entrances: { "<host>": { page, powers, from } }`, keyed by the host:
//
//   page    the one card page (htmlSig) the participant previewed — the bytes
//           the address serves at `/`, by signature;
//   powers  what that page may do there; version 1 is all or nothing, so only
//           exactly `keep`, `camera` and `read` turn anything on;
//   from    whose page this is followed from, `at`: the followed index's stamp
//           (whole seconds) when the participant turned it on, and `head`: the
//           followed lineage's head layer then. Only a later stamp AND a moved
//           head can offer an update. Read by the hive only; the host ignores
//           it.
//
// An entry counts only while the same index BINDS its host to a lineage
// (`boundLineage`): its own address, or the implicit `<key>.<zone>` label of a
// published key, on a domain the key's doors open. Every read and every write
// drops an entry whose host is no longer bound — so unpublishing, closing a
// door or moving an address takes the entrance with it. The host remembers the
// last page it served with powers and serves it sealed; releasing that is an
// operator act.

/** The powers a card door may be given — keep the visitor's cards, use the
 *  camera, read other hosts. Version 1 grants all three or none. */
export const ENTRANCE_POWERS = ['keep', 'camera', 'read'] as const
export type EntrancePower = (typeof ENTRANCE_POWERS)[number]

export interface ZoneEntranceFrom {
  pubkey: string
  lineage: string
  /** The followed index's `created_at` when this page was turned on. */
  at?: number
  /** The followed lineage's head layer signature when it was turned on. */
  head?: string
}

export interface ZoneEntrance {
  page?: string
  powers?: EntrancePower[]
  from?: ZoneEntranceFrom
}

/** What an index says about where its creations live — the three maps that
 *  decide whether an entrance's host is bound. */
export interface EntranceBinding {
  roots: Record<string, string>
  addresses?: Record<string, string>
  doors?: Record<string, readonly string[]>
}

const ENTRANCE_SIG_RE = /^[a-f0-9]{64}$/
const MAX_FOLLOWED_LINEAGE = 512
const MAX_HOST = 253
/** The host refuses a powers list longer than this (worker ENTRANCE_POWERS_MAX). */
const ENTRANCE_POWERS_MAX = 8
/** The host refuses an index naming more (worker ENTRANCES_MAX). */
export const ENTRANCES_MAX = 16

/** An entrance's host: lower case, at most 253 characters, more than one
 *  label, every label a DNS label — or '' when `raw` is not one. Loopback has
 *  no DNS labels in front of it, so it is never one. */
export const entranceHost = (raw: unknown): string => {
  const h = bareHost(raw)
  if (!h || h.length > MAX_HOST || LOOPBACK_RE.test(h)) return ''
  const labels = h.split('.')
  return labels.length > 1 && labels.every(label => DNS_LABEL_RE.test(label)) ? h : ''
}

/** THE LINEAGE AN INDEX BINDS `host` TO, or ''. Its own address first (an
 *  `addresses` entry — a `<label>.<zone>` or an apex claim); otherwise the
 *  implicit label: `<key>.<rest>` names the published key `key` when `key` is
 *  an own-address label (never `@`). Either way only while the key's doors
 *  are unset or open on the host (or a zone it sits under) — the host's own
 *  reading (worker `opensOn`): an own address on a domain the creation was
 *  switched off for binds nothing there, so its entrance goes with the door
 *  and never comes back on by itself when the door reopens. An entrance
 *  counts only while this is not empty. */
export const boundLineage = (index: EntranceBinding | null | undefined, host: unknown): string => {
  const h = bareHost(host)
  if (!index || !h) return ''
  const opens = (key: string): boolean => {
    const zones = index.doors?.[key]
    if (zones === undefined) return true
    return zones.some(z => {
      const zone = String(z ?? '').trim().toLowerCase()
      return !!zone && (h === zone || h.endsWith(`.${zone}`))
    })
  }
  const own = index.addresses?.[h]
  if (own && opens(own)) return own
  const dot = h.indexOf('.')
  if (dot <= 0) return ''
  const label = h.slice(0, dot)
  if (label === APEX_LABEL || !isOwnAddressLabel(label) || !(label in (index.roots ?? {}))) return ''
  return opens(label) ? label : ''
}

/** EVERY ADDRESS A CREATION RUNS AN ENTRANCE AT — the hosts the Publish panel
 *  offers an Entrances block for, each with the domain it sits under. On every
 *  domain the creation is open on (its doors; with none signed, every domain
 *  in `zones`), each own address the index gives it under that domain, and
 *  `<key>.<zone>` when the key is an address label no own address took. Never
 *  a domain itself — a root is a plain front door — never an address under a
 *  domain the creation is switched off for, and nothing at all for a creation
 *  that is not live. A nested key (`a/b`) is no label, so it has only its own
 *  addresses. */
export const entranceAddresses = (
  creation: { key: string; live: boolean; doors: readonly string[] | null },
  zones: readonly string[],
  addresses: Record<string, string>,
): { host: string; zone: string }[] => {
  if (!creation.live) return []
  const out: { host: string; zone: string }[] = []
  const seen = new Set<string>()
  const open = [...new Set(zones.map(z => bareHost(z)).filter(Boolean))]
    .filter(zone => creation.doors === null || creation.doors.some(d => bareHost(d) === zone))
  for (const zone of open) {
    const hosts = Object.entries(addresses)
      .filter(([host, key]) => key === creation.key && host !== zone && host.endsWith(`.${zone}`))
      .map(([host]) => entranceHost(host))
      .filter(Boolean)
    const implicit = creation.key !== APEX_LABEL && isOwnAddressLabel(creation.key) ? entranceHost(`${creation.key}.${zone}`) : ''
    if (implicit && !(implicit in addresses)) hosts.push(implicit)
    for (const host of hosts.sort()) {
      if (seen.has(host) || host === zone) continue
      seen.add(host)
      out.push({ host, zone })
    }
  }
  return out
}

/** One entry's SHAPE, leniently: an invalid field is dropped, never the
 *  entry; an unknown field (a leftover `other` included) is dropped; an entry
 *  with nothing valid left is null. Powers without a page mean nothing and
 *  are dropped with it. A powers list that is not a short list of unique
 *  known powers is dropped whole — a field this hive cannot read never turns
 *  powers on. */
export const readEntrance = (raw: unknown): ZoneEntrance | null => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const entry = raw as Record<string, unknown>
  const out: ZoneEntrance = {}
  const page = String(entry['page'] ?? '').trim().toLowerCase()
  if (ENTRANCE_SIG_RE.test(page)) out.page = page
  const powers = entry['powers']
  if (out.page && Array.isArray(powers) && powers.length <= ENTRANCE_POWERS_MAX
    && new Set(powers).size === powers.length
    && powers.every(p => (ENTRANCE_POWERS as readonly unknown[]).includes(p))) {
    out.powers = ENTRANCE_POWERS.filter(p => powers.includes(p))
  }
  const from = entry['from']
  if (from && typeof from === 'object' && !Array.isArray(from)) {
    const f = from as Record<string, unknown>
    const pubkey = String(f['pubkey'] ?? '').trim().toLowerCase()
    const lineage = String(f['lineage'] ?? '').trim()
    const at = f['at']
    const head = String(f['head'] ?? '').trim().toLowerCase()
    if (ENTRANCE_SIG_RE.test(pubkey) && lineage && lineage.length <= MAX_FOLLOWED_LINEAGE) {
      out.from = {
        pubkey, lineage,
        ...(Number.isSafeInteger(at) && (at as number) >= 0 ? { at: at as number } : {}),
        ...(ENTRANCE_SIG_RE.test(head) ? { head } : {}),
      }
    }
  }
  return Object.keys(out).length > 0 ? out : null
}

/** The signed `entrances` map, leniently: a key that is not a host, a host
 *  the index does not bind (`boundLineage`), or an entry with nothing valid in
 *  it drops that entry — never the whole index; at most sixteen are kept. The
 *  same rules normalize every write (putHiveManifest), against the roots,
 *  addresses and doors that write signs. */
export const readEntrances = (raw: unknown, index: EntranceBinding): Record<string, ZoneEntrance> => {
  const out: Record<string, ZoneEntrance> = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const host = entranceHost(key)
    if (!host || !boundLineage(index, host)) continue
    const entry = readEntrance(value)
    if (entry && (host in out || Object.keys(out).length < ENTRANCES_MAX)) out[host] = entry
  }
  return out
}

/** Are this entrance's powers on? Version 1: a page AND exactly the three. */
export const isPoweredEntrance = (entrance: ZoneEntrance | null | undefined): boolean => {
  const powers = entrance?.powers ?? []
  return !!entrance?.page && powers.length === ENTRANCE_POWERS.length && ENTRANCE_POWERS.every(p => powers.includes(p))
}

/** The own address a lineage key holds on `zone`, as its label, or ''. */
export const ownLabelOn = (addresses: Record<string, string> | undefined, zone: unknown, key: string): string => {
  const z = foldContentLabel(zone)
  for (const [host, k] of Object.entries(addresses ?? {})) {
    if (k === key && host === z) return APEX_LABEL
    if (k === key && host.endsWith(`.${z}`)) {
      const label = host.slice(0, host.length - z.length - 1)
      if (isOwnAddressLabel(label)) return label
    }
  }
  return ''
}

/** Where a creation is shown on `zone` — only an address the host opens
 *  (worker resolveSite + publishedRoot), never one that answers "nothing
 *  published here":
 *
 *    - its own address, when the signed index gives it one (a label or `@`);
 *    - else `<top>.<zone>/<the rest>` (jwize, 2026-10-15: "we need to go to the
 *      subdomains") — but the host maps the label to the lineage VERBATIM, so
 *      only when the top key already is that label (`Meetings` has no
 *      subdomain), and for a nested creation only when its top place is
 *      itself open there (`topOpen`; the wildcard maps one label, never a path);
 *    - on a loopback zone, the root path a local host still serves.
 *
 *  '' when there is none: the creation needs an own address to be reached. */
export const creationUrl = (
  zone: unknown,
  segments: readonly string[],
  key: string,
  addresses?: Record<string, string>,
  topOpen: (topKey: string) => boolean = () => false,
): string => {
  const label = ownLabelOn(addresses, zone, key)
  const own = label ? ownAddressHost(label, zone) : ''
  if (own) return originOf(own)
  // The hive root is the zone itself; a local host still serves root paths.
  if (isLoopbackHost(zone) || !(segments ?? []).some(s => String(s ?? '').trim())) return rootPathUrl(zone, segments)
  return implicitUrl(zone, segments, key, topOpen)
}

/** Whether a top place is open on `zone` by a signed index: published, and
 *  either listing that zone among its doors or listing none (open wherever
 *  the index is served) — creationUrl's `topOpen` for a nested creation. */
export const topOpenIn = (
  roots: Record<string, string> | undefined,
  doors: Record<string, readonly string[]> | undefined,
  zone: unknown,
): ((topKey: string) => boolean) => {
  const z = foldContentLabel(zone)
  return topKey => !!roots && topKey in roots
    && (doors?.[topKey] === undefined || (doors[topKey] ?? []).some(d => foldContentLabel(d) === z))
}

/** The host's implicit door for a creation with no own address, or '' (see
 *  creationUrl): the top key must already be a DNS label, and a nested
 *  creation's top place must be open on the zone. */
export const implicitUrl = (
  zone: unknown,
  segments: readonly string[],
  key: string,
  topOpen: (topKey: string) => boolean = () => false,
): string => {
  const parts = (segments ?? []).map(s => String(s ?? '').trim()).filter(Boolean)
  if (parts.length === 0) return ''
  const topKey = parts.length > 1 ? lineageKey([parts[0]]) : String(key ?? '')
  if (!topKey || foldDnsLabel(topKey) !== topKey) return ''
  if (parts.length > 1 && !topOpen(topKey)) return ''
  return subdomainUrl(zone, parts)
}

/** A NESTED PLACE'S OWN NAME (jwize 2026-11-18: "opening it up on a child going
 *  left is child.hyperdex"): the route read leaf first, under the zone —
 *  `knowledge/hyperdex` on `jwize.com` is `hyperdex.knowledge.jwize.com`, the
 *  way the host reads a name at any depth (worker resolveSite). Its own origin,
 *  so its own place in the browser, where `<top>.<zone>/<the rest>` shares the
 *  top place's. The host maps labels to the lineage VERBATIM, so only when
 *  every segment of the key already is a DNS label. '' for a top-level place
 *  (the wildcard has it), a loopback zone, or a name too long to be one.
 *  Whether it ANSWERS yet is deep-name-live.ts's to say. */
export const deepNameHost = (zone: unknown, key: string): string => {
  const z = foldContentLabel(zone)
  const segments = String(key ?? '').split('/')
  if (!z || LOOPBACK_RE.test(z) || segments.length < 2) return ''
  if (!segments.every(segment => DNS_LABEL_RE.test(segment))) return ''
  const host = `${[...segments].reverse().join('.')}.${z}`
  return host.length <= 253 ? host : ''
}

/** `<top>.<zone>/<the rest>` for a place, or '' when its top name cannot be a
 *  subdomain there (the hive root, a loopback zone, a reserved name). */
export const subdomainUrl = (zone: unknown, segments: readonly string[]): string => {
  const parts = (segments ?? []).map(s => String(s ?? '').trim()).filter(Boolean)
  if (parts.length === 0) return ''
  const origin = originOf(ownAddressHost(foldDnsLabel(parts[0]), zone))
  if (!origin) return ''
  const rest = parts.slice(1).map(addressSegment).join('/')
  return rest ? `${origin}/${rest}` : origin
}

/** The next `addresses` map after giving `key` the own address `label` on
 *  `zone` (or, with no label, taking its address on that zone away). Any other
 *  key holding that host loses it — one host names one creation. */
export const withOwnAddress = (
  addresses: Record<string, string> | undefined,
  zone: unknown,
  key: string,
  label: string | null,
): Record<string, string> => {
  const z = foldContentLabel(zone)
  const next: Record<string, string> = {}
  for (const [host, k] of Object.entries(addresses ?? {})) {
    if (k === key && (host === z || host.endsWith(`.${z}`))) continue
    next[host] = k
  }
  if (label) {
    const host = ownAddressHost(label, z)
    if (host) next[host] = key
  }
  return next
}
