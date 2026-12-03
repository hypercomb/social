// hypercomb-shim/src/bootstrap/showcase-record.ts
//
// WHAT A DOMAIN SHOWCASES (jwize 2026-10-24: "your visitors should only see
// your showcase not your connections"). The owner keeps their domains as a
// list in their own hive; opening one, they turn its items on or off for
// their showcase, or show all of it. What they chose is ONE signed record per
// domain — an atom named in their signed index as `showcase:<zone>`, the same
// path a zone's card takes (`welcome:<zone>`) — so a front door, which holds no
// key and cannot tell its owner from a visitor, draws exactly what the owner
// signed and nothing else.
//
// The record's shape is held to the same check here and in the hive that
// writes it (hypercomb-essentials sharing/showcase-record.ts): a module may not
// import the shim, and the shim may not import a module.

import { KEY_LIST_MEANING, SignatureService, moleculeKey, verifyKeyListChain, type SignedKeyList } from '@hypercomb/core'
import { verifyEvent } from 'nostr-tools/pure'

const SIG = /^[0-9a-f]{64}$/
const ZONE = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/
const LOOPBACK = /^(?:[a-z0-9-]+\.)*localhost(?::\d{1,5})?$/

/** One item turned on: whose it is and which of their lineages. */
export type ShowcaseItem = { readonly pubkey: string; readonly lineage: string }
/** A domain's showcase: the items turned on, and the domains shown in full. */
export type ShowcaseRecord = { readonly zone: string; readonly items: readonly ShowcaseItem[]; readonly domains: readonly string[]
  /** The named pages after All, when the owners made any. */
  readonly communities?: readonly ShowcaseCommunity[]
  /** How the page is drawn; absent, as hexagons. */
  readonly view?: ShowcaseView }

/** HOW A PAGE IS DRAWN (jwize 2026-10-25: "a rendering aspect that keeps the
 *  same images and properties but allows a more traditional row of four
 *  launcher. The default is hexagons for the brand"; "a way on the groups to
 *  change launcher renderings"). The tiles, their pictures and their
 *  properties never change; only the shape they are drawn in does. A closed set
 *  of names here, in the order a sideways swipe walks them while managing —
 *  a name this reader does not know is not a view, and the page is drawn as
 *  hexagons. A new idea is another name in this list, drawn by both readers. */
export const SHOWCASE_VIEWS = ['hex', 'launcher', 'iphone', 'list', 'tiles'] as const
export type ShowcaseView = (typeof SHOWCASE_VIEWS)[number]
export const parseView = (raw: unknown): ShowcaseView | undefined =>
  (typeof raw === 'string' && (SHOWCASE_VIEWS as readonly string[]).includes(raw) ? raw as ShowcaseView : undefined)

const VIEW_LABELS: Record<ShowcaseView, string> = { hex: 'Hexagons', launcher: 'Launcher', iphone: 'iPhone', list: 'List', tiles: 'Tiles' }
/** The words a person sees for a template. */
export const viewLabel = (view: ShowcaseView): string => VIEW_LABELS[view]

/** The template a sideways step lands on. Absent is hexagons, the brand's default. */
export const stepView = (current: ShowcaseView | undefined, by: -1 | 1): ShowcaseView => {
  const at = Math.max(0, SHOWCASE_VIEWS.indexOf(current ?? 'hex'))
  return SHOWCASE_VIEWS[(at + by + SHOWCASE_VIEWS.length) % SHOWCASE_VIEWS.length]!
}

/** A community: a named page of the showcase — a filter over what it already
 *  shows, never a way to show more (jwize 2026-10-25: "you create a community
 *  that is the name"; "swiping between your communities"). */
export type ShowcaseCommunity = { readonly name: string; readonly items: readonly ShowcaseItem[]; readonly domains: readonly string[]
  /** How this community's page is drawn; absent, it is drawn as All is. */
  readonly view?: ShowcaseView }

/** The most communities a showcase carries, and the longest name a community has. */
export const COMMUNITIES_MAX = 24
export const COMMUNITY_NAME_MAX = 40

/** A community's name as it may be shown: no format or control characters, runs
 *  of space folded, cut to 40 code points. '' when it is not a name. */
export const communityName = (raw: unknown): string => {
  if (typeof raw !== 'string') return ''
  const clean = raw.replace(/\p{Cf}/gu, '').replace(/[\p{Cc}\s]+/gu, ' ').trim()
  return [...clean].slice(0, COMMUNITY_NAME_MAX).join('').trim()
}

/** The identity of a community: its name folded the way a molecule folds a
 *  name, so 'Games!' and 'games' are one community. '' for a name that is none
 *  or that is the built-in first page, `all`. */
export const communityKey = (name: unknown): string => {
  const clean = communityName(name)
  const key = clean ? moleculeKey(clean) : ''
  return key && key !== 'all' ? key : ''
}

const parseItems = (raw: unknown): ShowcaseItem[] =>
  (Array.isArray(raw) ? raw as unknown[] : []).slice(0, 2000)
    .map(row => row as Record<string, unknown> | null)
    .filter((row): row is Record<string, unknown> => !!row && SIG.test(String(row['pubkey']))
      && typeof row['lineage'] === 'string' && row['lineage'].length > 0 && row['lineage'].length <= 200)
    .map(row => ({ pubkey: String(row['pubkey']), lineage: String(row['lineage']) }))

const parseDomains = (raw: unknown): string[] =>
  (Array.isArray(raw) ? raw as unknown[] : []).slice(0, 200)
    .filter((domain): domain is string => typeof domain === 'string' && ZONE.test(domain))

/** The communities a record names, believed only as far as each survives its
 *  check. A community that asks for access this reader does not understand is
 *  dropped, never shown: an unknown gate fails closed. */
export const parseCommunities = (raw: unknown): ShowcaseCommunity[] => {
  const seen = new Set<string>()
  const out: ShowcaseCommunity[] = []
  for (const row of (Array.isArray(raw) ? raw as unknown[] : []).slice(0, COMMUNITIES_MAX)) {
    const entry = row as Record<string, unknown> | null
    if (!entry || typeof entry !== 'object') continue
    if (entry['access'] !== undefined && entry['access'] !== 'public') continue
    const name = communityName(entry['name'])
    const key = communityKey(name)
    if (!key || seen.has(key)) continue
    seen.add(key)
    const view = parseView(entry['view'])
    out.push({ name, items: parseItems(entry['items']), domains: parseDomains(entry['domains']), ...(view ? { view } : {}) })
  }
  return out
}


/** What a domain's owners sign, as far as its page needs: the showcase they
 *  chose, and where each of their lineages opens (`doors`; a lineage with no
 *  doors is absent, and opens nowhere the page will showcase). Two flags say
 *  how far the read got, because "nothing" and "could not read" are not the
 *  same answer: `reached` is false when no owner's index could be read at all,
 *  and `unreadable` is true when an index names a showcase that could not be
 *  fetched, verified or understood. Either way the page shows nothing rather
 *  than guess at what the owners meant. */
export type ZoneOwners = {
  readonly showcase: ShowcaseRecord | null
  /** pubkey → lineage → the domains its signed doors name. */
  readonly doors: ReadonlyMap<string, ReadonlyMap<string, readonly string[]>>
  readonly reached: boolean
  readonly unreadable: boolean
  /** Heads the first owner lists as live (`listed:live`, `stage:live` in an older index). Absent when that
   *  index has no live list: a door is enough, as it was before the list
   *  existed. Present: a head that is not in it is not on the visitor site,
   *  even when a door still names the domain. */
  readonly live?: ReadonlySet<string>
  /** The zone's own site an owner's index was read from, when the zone itself holds none (readZoneOwners).
   *  The zone's records live there, so its ledger is the one that names this zone's sites as they are now. */
  readonly from?: string
  /** WHAT IS STAGED FOR THE COMMUNITY (jwize 2026-11-15: "you have unlocked them from their domains and staged them for
   *  public access"): the owners' signed `shared:<zone>` record (`staged:<zone>` in an older index), the same shape as the showcase, which every device of
   *  theirs reads and writes. Never drawn for a visitor: publishing makes the showcase from it. Absent when no owner
   *  signed one, or it could not be read. */
  readonly staged?: ShowcaseRecord
}

/** Does an owner's signed doors open this lineage on this domain, by name?
 *  Unknown when the key is not one of the domain's owners. */
export const doorsOpen = (owners: ZoneOwners, pubkey: string, lineage: string, zone: string): boolean | undefined => {
  const byLineage = owners.doors.get(pubkey)
  if (!byLineage) return undefined
  return (byLineage.get(lineage) ?? []).some(door => door === zone || zone.endsWith(`.${door}`))
}

/** Has the owner's Publish window turned this lineage OFF for this domain: its signed doors list domains, and this one is
 *  not among them? A lineage with no doors at all names no domain to leave out (jwize 2026-11-16: favorites, published
 *  in the community with no doors, did not show): only an explicit list hides what the community names. */
export const doorsClosed = (owners: ZoneOwners, pubkey: string, lineage: string, zone: string): boolean => {
  const listed = owners.doors.get(pubkey)?.get(lineage) ?? []
  return listed.length > 0 && !listed.some(door => door === zone || zone.endsWith(`.${door}`))
}

/** The index key — and the pool's meaning — for one domain's showcase. */
export const showcaseKey = (zone: string): string => `showcase:${zone}`

/** The index key of what is shared with a domain's community: the showcase as it will be once published.
 *  MIRRORED: essentials sharing/showcase-record.ts sharedKey. */
export const sharedKey = (zone: string): string => `shared:${zone}`

/** THE WORD IS SHARE (2026-12-01). Old index root prefix → the one that replaced it. A reader takes the new name first
 *  and the old one only where the new is absent; a writer writes the new name, and on an index that already holds an old
 *  name the old name moves with it (carryRenamedRootsForward). MIRRORED: essentials sharing/hive-link.ts. */
const RENAMED_ROOT_PREFIXES: readonly (readonly [legacy: string, current: string])[] = [['stage:', 'listed:'], ['staged:', 'shared:']]

const currentRootKey = (key: string): string | null => {
  for (const [legacy, current] of RENAMED_ROOT_PREFIXES) if (key.startsWith(legacy) && key.length > legacy.length) return current + key.slice(legacy.length)
  return null
}

/** What `roots` names under `key`: the new name, or the old one where the new is absent. When both are named and
 *  differ, the OLD one wins: a newer writer keeps the two equal, so they differ only after a device on an older
 *  version moved the old name, which then holds the newer list. */
export const rootUnderEitherName = (roots: Readonly<Record<string, unknown>> | undefined, key: string): unknown => {
  if (!roots) return undefined
  let old: unknown
  for (const [legacy, current] of RENAMED_ROOT_PREFIXES) {
    if (key.startsWith(current) && key.length > current.length) { old = roots[legacy + key.slice(current.length)]; break }
  }
  if (roots[key] !== undefined) return old !== undefined && old !== roots[key] ? old : roots[key]
  return old
}

/** THE DUAL POINTER (essentials hive-link.ts): each old-named root is named under its new name where that is free;
 *  where both are named and differ, the one this write moved (against `previous`, the index it replaces) wins, and
 *  with no `previous` the new name does. Nothing is deleted; a fresh index gets no old name. */
export const carryRenamedRootsForward = (roots: Record<string, string>, previous?: Readonly<Record<string, unknown>>): Record<string, string> => {
  const out = { ...roots }
  for (const [key, value] of Object.entries(roots)) {
    const current = currentRootKey(key)
    if (!current) continue
    if (!(current in roots)) { out[current] = value; continue }
    if (roots[current] === value) continue
    if (previous === undefined || previous[current] !== roots[current]) out[key] = roots[current]!
    else out[current] = value
  }
  return out
}

/** Do two records name the same creations (order and duplicates aside)? */
export const sameItems = (a: readonly ShowcaseItem[], b: readonly ShowcaseItem[]): boolean => {
  const left = new Set(a.map(itemId))
  const right = new Set(b.map(itemId))
  return left.size === right.size && [...left].every(id => right.has(id))
}

/** The index key of the author's live list: the heads a visitor site may show (`stage:live` in an older index). */
const LIVE_ROOT = 'listed:live'

/** Bytes at `sig` whose hash is `sig`, from either face of the origin. */
const verified = async (origin: string, sig: string, limit: number): Promise<unknown | null> => {
  for (const path of [`/${sig}`, `/content/${sig}`]) {
    const atom = await fetchJson(`${origin}${path}`, limit)
    if (!atom || atom === 'missing' || await SignatureService.sign(atom.bytes) !== sig) continue
    return atom.value
  }
  return null
}

/** The heads an author's `listed:live` claim lists, or null when the claim
 *  cannot be read. An empty set is a list that names nothing. */
const readLiveHeads = async (origin: string, root: string, owner: string): Promise<ReadonlySet<string> | null> => {
  if (!SIG.test(root)) return null
  const claim = await verified(origin, root, 65_536) as { kind?: unknown; tags?: unknown; pubkey?: unknown } | null
  if (!claim || Number(claim.kind) !== 30565) return null
  // The owner's own claim: a list another key signed is not this owner's word, however it came to be named.
  if (String(claim.pubkey ?? '').toLowerCase() !== owner.toLowerCase()) return null
  try { if (!verifyEvent(claim as never)) return null } catch { return null }
  const tag = (Array.isArray(claim.tags) ? claim.tags : []).find(row => Array.isArray(row) && row[0] === 'h') as unknown[] | undefined
  const head = String(tag?.[1] ?? '').toLowerCase()
  if (!SIG.test(head)) return null
  const list = await verified(origin, head, 262_144) as { succession?: unknown; members?: unknown } | null
  if (!list || list.succession !== 1 || !Array.isArray(list.members)) return null
  const members = list.members.map(sig => String(sig).toLowerCase()).filter(sig => SIG.test(sig)).slice(0, 500)
  const heads = new Set<string>()
  for (let at = 0; at < members.length; at += 8) {
    const batch = await Promise.all(members.slice(at, at + 8).map(async sig => {
      const envelope = await verified(origin, sig, 8_192) as { layer?: unknown } | null
      const layer = typeof envelope?.layer === 'string' ? envelope.layer.toLowerCase() : ''
      return SIG.test(layer) ? layer : ''
    }))
    for (const layer of batch) if (layer) heads.add(layer)
  }
  // A list that names members we could not read is not an empty list.
  if (members.length && heads.size === 0) return null
  return heads
}

/** A record, believed only as far as each field survives its check; null when
 *  it is not this zone's showcase. */
export const parseShowcase = (raw: unknown, zone: string): ShowcaseRecord | null => {
  const record = raw as Record<string, unknown> | null
  if (!record || typeof record !== 'object' || record['kind'] !== 'host:showcase' || record['zone'] !== zone) return null
  const items = parseItems(record['items'])
  const domains = parseDomains(record['domains'])
  const communities = parseCommunities(record['communities'])
  const view = parseView(record['view'])
  return { zone, items, domains, ...(communities.length ? { communities } : {}), ...(view ? { view } : {}) }
}

/** A read that failed is `null`; a host that answers that it holds nothing is `'missing'` — an owner
 *  with no index here yet is not an owner who could not be read. */
const fetchJson = async (url: string, limit: number): Promise<{ bytes: ArrayBuffer; value: unknown } | null | 'missing'> => {
  try {
    const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(8_000) })
    if (response.status === 404) return 'missing'
    if (!response.ok || Number(response.headers.get('content-length') ?? 0) > limit) return null
    const bytes = await response.arrayBuffer()
    return bytes.byteLength <= limit ? { bytes, value: JSON.parse(new TextDecoder().decode(bytes)) } : null
  } catch { return null }
}

/** The keys the anchor's signed key list on this zone names, or null when the zone holds no list that
 *  verifies (core key-list.ts; becoming-a-host.md, "Letting another place publish for you"). Asked only
 *  for an index the anchor did not sign itself. */
const listedSigners = async (origin: string, anchor: string): Promise<ReadonlySet<string> | null> => {
  const pool = await SignatureService.sign(new TextEncoder().encode(KEY_LIST_MEANING).buffer as ArrayBuffer)
  const read = await fetchJson(`${origin}/${pool}/${anchor}`, 1_048_576)
  if (!read || read === 'missing' || !Array.isArray(read.value)) return null
  // nostr-tools caches a verdict on the object it is handed; a copy keeps that off the chain.
  const verdict = verifyKeyListChain(anchor, read.value as SignedKeyList[], event => {
    try { return verifyEvent(structuredClone(event) as never) } catch { return false }
  })
  return verdict.ok ? new Set(verdict.keys) : null
}

/** Is this index the owner's? Signed by the owner, or by a key the owner's list names on an event that
 *  says it is for this owner — the tag stops one event standing under another anchor that lists the key. */
const signedFor = async (origin: string, event: Record<string, unknown>, owner: string): Promise<boolean> => {
  const signer = String(event['pubkey'] ?? '').toLowerCase()
  if (signer === owner) return true
  if (!SIG.test(signer)) return false
  const tags = Array.isArray(event['tags']) ? event['tags'] as unknown[] : []
  if (!tags.some(tag => Array.isArray(tag) && tag[0] === 'anchor' && String(tag[1] ?? '').toLowerCase() === owner)) return false
  return (await listedSigners(origin, owner))?.has(signer) === true
}

/** Where a zone is read and written: plain http on this machine. */
export const zoneOrigin = (zone: string): string => `${LOOPBACK.test(zone) ? 'http' : 'https'}://${zone}`

/** One owner's signed index on a zone, checked: its kind, whose it is, its signature, and that its
 *  content is a map. `'missing'` when the zone answers it holds none; null when it could not be read
 *  or did not pass. */
export const readOwnerIndex = async (zone: string, owner: string): Promise<{ event: Record<string, unknown>; content: Record<string, unknown> } | 'missing' | null> => {
  if (!SIG.test(owner) || (!ZONE.test(zone) && !LOOPBACK.test(zone))) return null
  const origin = zoneOrigin(zone)
  const indexes = await SignatureService.sign(new TextEncoder().encode('hive:indexes').buffer as ArrayBuffer)
  const index = await fetchJson(`${origin}/${indexes}/${owner}`, 524_288)
  if (index === 'missing') return 'missing'
  const event = index?.value as Record<string, unknown> | undefined
  if (!event || Number(event['kind']) !== 30564 || !await signedFor(origin, event, owner)) return null
  try { if (!verifyEvent(structuredClone(event) as never)) return null } catch { return null }
  let content: unknown
  try { content = JSON.parse(String(event['content'] ?? '')) } catch { return null }
  return content && typeof content === 'object' && !Array.isArray(content) ? { event, content: content as Record<string, unknown> } : null
}

/** The record a showcase atom at `sig` on `host` holds for `zone` (the host itself unless the zone's index
 *  lives elsewhere), or null when it cannot be fetched, verified or understood. */
export const readShowcaseAtom = async (host: string, sig: string, zone: string = host): Promise<ShowcaseRecord | null> => {
  if (!SIG.test(sig)) return null
  const value = await verified(zoneOrigin(host), sig, 262_144)
  return value ? parseShowcase(value, zone) : null
}

const itemId = (item: ShowcaseItem): string => `${item.pubkey}\n${item.lineage}`
const byCode = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** A record's bytes, canonical: the same record is always the same signature. The hive writes the same
 *  bytes (hypercomb-essentials sharing/showcase-record.ts showcaseBytes); the shim spec holds them together. */
export const showcaseBytes = (showcase: ShowcaseRecord): Uint8Array => {
  const sortedItems = (items: readonly ShowcaseItem[]): { pubkey: string; lineage: string }[] =>
    [...new Map(items.map(item => [itemId(item), item])).values()]
      .sort((a, b) => byCode(itemId(a), itemId(b)))
      .map(item => ({ pubkey: item.pubkey, lineage: item.lineage }))
  const sortedDomains = (domains: readonly string[]): string[] => [...new Set(domains)].sort(byCode)
  const seen = new Set<string>()
  const communities: { name: string; items: { pubkey: string; lineage: string }[]; domains: string[]; view?: ShowcaseView }[] = []
  for (const community of showcase.communities ?? []) {
    const name = communityName(community.name)
    const key = communityKey(name)
    if (!key || seen.has(key) || communities.length >= COMMUNITIES_MAX) continue
    seen.add(key)
    const view = parseView(community.view)
    communities.push({ name, items: sortedItems(community.items), domains: sortedDomains(community.domains), ...(view ? { view } : {}) })
  }
  return new TextEncoder().encode(JSON.stringify({
    kind: 'host:showcase', zone: showcase.zone, items: sortedItems(showcase.items), domains: sortedDomains(showcase.domains),
    ...(communities.length ? { communities } : {}),
    ...(parseView(showcase.view) ? { view: parseView(showcase.view) } : {}),
  }))
}

/** Is this creation in the showcase by name? */
export const showcasesItem = (showcase: ShowcaseRecord, item: ShowcaseItem): boolean =>
  showcase.items.some(row => itemId(row) === itemId(item))

/** The record with one creation put in, or taken out — out of every community too, as the hive's
 *  toggleItem does: a community only ever filters what the showcase shows. */
export const toggleShowcaseItem = (showcase: ShowcaseRecord, item: ShowcaseItem): ShowcaseRecord => {
  const id = itemId(item)
  if (!showcasesItem(showcase, item)) return { ...showcase, items: [...showcase.items, item] }
  return {
    ...showcase,
    items: showcase.items.filter(row => itemId(row) !== id),
    ...(showcase.communities ? { communities: showcase.communities.map(community =>
      ({ ...community, items: community.items.filter(row => itemId(row) !== id) })) } : {}),
  }
}

/** How many of a zone's own sites are asked for an index the zone itself does not hold. */
const SITE_READS_MAX = 3

/** The zone's own sites an index may be read from: names under the zone, never the zone itself and
 *  never another domain's, the first few, each once. */
export const zoneSites = (zone: string, hosts: readonly string[]): string[] => {
  const under = `.${zone.toLowerCase()}`
  const sites: string[] = []
  for (const raw of hosts) {
    const host = String(raw ?? '').toLowerCase()
    if (!ZONE.test(host) || !host.endsWith(under) || sites.includes(host)) continue
    sites.push(host)
    if (sites.length === SITE_READS_MAX) break
  }
  return sites
}

/**
 * ONE OWNER'S INDEX FOR A ZONE, WHERE ITS READERS READ IT (jwize 2026-11-14: "when I update my community on my
 * phone it doesn't stick and it doesn't get data from the other side either"). A zone's apex and its sites can be
 * different machines: jwize.com is the home relay, while every <name>.jwize.com reads the store the index is
 * published to. The relay also answers with an index of its own, a stray copy a write through it once started
 * (one root, no doors, no showcase), and believing it hid every showcase signed at the store, while every toggle
 * signed at the relay was lost to the store's readers (and, before 2026-11-14, to the relay's own restarts).
 *
 * So the zone's own sites decide: the first site under the zone that answers with an index the owner signed is
 * the owner's index here. Only when no site holds one is the apex asked to decide. `at` is the host it was read
 * from. A writer signs where the same event is served (device-owner.ts indexHomeFor), so readers and writers
 * meet on one index. 'missing' when every host answers it holds none; null when nothing verified and at least
 * one host could not be read.
 */
export const readZoneIndex = async (
  zone: string, owner: string, sites: readonly string[] = [],
): Promise<{ read: { event: Record<string, unknown>; content: Record<string, unknown> }; at: string } | 'missing' | null> => {
  const elsewhere = zoneSites(zone, sites)
  const [apex, ...under] = await Promise.all([zone, ...elsewhere].map(host => readOwnerIndex(host, owner).catch(() => null)))
  for (const [i, there] of under.entries()) if (there && there !== 'missing') return { read: there, at: elsewhere[i]! }
  if (apex && apex !== 'missing') return { read: apex, at: zone }
  if (apex === null || under.some(there => there === null)) return null
  return 'missing'
}

/**
 * What the zone's owners sign now — the primary owner first — read from the
 * zone itself and checked here: each index by its signature, the showcase by
 * its name. The first owner who NAMES a showcase decides it: if that one cannot
 * be read, the next owner's is not a stand-in. Every owner's doors are kept, so
 * the page shows only what they published here.
 *
 * THE ZONE'S SITES ANSWER WHERE ITS APEX HOLDS NONE (jwize 2026-11-13: "make
 * sure our minimal version is able to get information from the subdomain. This
 * would start from our community"). A zone's apex and its sites can be
 * different machines: jwize.com is the home relay, which keeps no index by
 * design, while every <name>.jwize.com is served from the store the index is
 * written to. A visitor at jwize.com was told "Nothing is published here yet."
 * So each owner's index is read where readZoneIndex finds it: the zone's own
 * sites (`sites`, names under the zone from its ledger) first, the apex only
 * when no site holds one (2026-11-14: the relay's stray copy hid the store's).
 * Its key list, its showcase and its live list are read from the same address.
 * Nothing is trusted for where it came from: the index is the owner's by its
 * signature, the showcase by its name.
 */
export const readZoneOwners = async (zone: string, owners: readonly string[], sites: readonly string[] = []): Promise<ZoneOwners> => {
  const doors = new Map<string, ReadonlyMap<string, readonly string[]>>()
  let showcase: ShowcaseRecord | null = null
  let live: ReadonlySet<string> | null = null
  let liveRead = false
  let staged: ShowcaseRecord | null = null
  let stagedRead = false
  // `failed`: an owner this read could not see — a network error, a bad answer, a signature that
  // does not verify. One such owner makes the whole read unknown, because what they signed may be
  // the very thing that narrows or widens the rest.
  let failed = false
  let unreadable = false
  let decided = false
  const listed = owners.filter(key => SIG.test(key)).slice(0, 8)
  if (!ZONE.test(zone) && !LOOPBACK.test(zone)) return { showcase, doors, reached: false, unreadable }
  let from: string | undefined
  for (const pubkey of listed) {
    const found = await readZoneIndex(zone, pubkey, sites)
    if (found === 'missing') continue
    if (!found) { failed = true; continue }
    const { read } = found
    const origin = zoneOrigin(found.at)
    if (found.at !== zone) from ??= found.at
    const content = read.content as { roots?: Record<string, unknown>; doors?: Record<string, unknown> }
    const opened = new Map<string, readonly string[]>()
    for (const [lineage, listed] of Object.entries(content?.doors ?? {})) {
      if (Array.isArray(listed)) opened.set(lineage, listed.filter((door): door is string => typeof door === 'string').map(door => door.toLowerCase()))
    }
    doors.set(pubkey, opened)
    if (!liveRead) {
      liveRead = true
      const root = String(rootUnderEitherName(content?.roots, LIVE_ROOT) ?? '').toLowerCase()
      if (SIG.test(root)) live = await readLiveHeads(origin, root, pubkey)
    }
    const stagedSig = String(rootUnderEitherName(content?.roots, sharedKey(zone)) ?? '').toLowerCase()
    if (!stagedRead && SIG.test(stagedSig)) {
      // The first owner who names a staged list decides it, as the showcase is decided.
      stagedRead = true
      const value = await verified(origin, stagedSig, 262_144)
      staged = value ? parseShowcase(value, zone) : null
    }
    if (decided) continue
    const sig = String(content?.roots?.[showcaseKey(zone)] ?? '').toLowerCase()
    if (!SIG.test(sig)) continue
    decided = true
    for (const path of [`/${sig}`, `/content/${sig}`]) {
      const atom = await fetchJson(`${origin}${path}`, 262_144)
      if (!atom || atom === 'missing' || await SignatureService.sign(atom.bytes) !== sig) continue
      const record = parseShowcase(atom.value, zone)
      if (record) { showcase = record; break }
    }
    if (!showcase) unreadable = true
  }
  return { showcase, doors, reached: listed.length > 0 && !failed, unreadable, ...(live ? { live } : {}), ...(from ? { from } : {}), ...(staged ? { staged } : {}) }
}
