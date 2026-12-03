// hypercomb-shim/src/bootstrap/device-owner.ts
//
// GOING LIVE FROM A PHONE (documentation/phone-showcase-signing.md, part 2; jwize
// 2026-11-04: "once in our community we can promote it by clicking to go live").
//
// The owner bridge (owner-bridge.ts) asks a hive beside the page to sign. A phone
// has no hive beside it. A browser that accepted its owner's invite
// (device-invite.ts) has its own key on the owner's list instead, and this is the
// same bridge answered by that key: hello says whose index this browser writes
// (the anchor), and a toggle does what the hive's applyToggle + signShowcase do —
// read the anchor's index and showcase on the zone, switch the one item, upload the
// new record, and sign the index again, tagged `['anchor', <anchor>]` and
// `['prev', <the index it replaces>]` so the host takes it as the anchor's and two
// places writing at once cannot drop each other's change.
//
// The index write touches ONE root and carries every other field of the index it
// read, read fresh right before signing — never a stale copy (hive-pointer.ts says
// why: a stale copy would sign powers the owner had turned off).

import { SignatureService, deriveMinifiedLayer, minifyModuleBody, nip98Authorization, nip98Template, ownedMinifyTool } from '@hypercomb/core'
import { readDeviceBinding, type DeviceBinding } from './device-binding'
import { putKeyChain, readKeyChain } from './device-invite'
import { deviceSigner, type DeviceSigner } from './device-key'
import type { OwnerBridge, OwnerDetails, OwnerResult, OwnerStage, OwnerToggle, OwnerView } from './owner-bridge'
import { cleanParts, detailsBytes, detailsKey } from './item-details'
import {
  parseView, readOwnerIndex, readShowcaseAtom, readZoneIndex, sameItems, showcaseBytes, showcaseKey, showcasesItem, sharedKey, toggleShowcaseItem, carryRenamedRootsForward, rootUnderEitherName,
  zoneOrigin, type ShowcaseItem, type ShowcaseRecord,
} from './showcase-record'

const SIG = /^[0-9a-f]{64}$/
const HIVE_INDEX_KIND = 30564
const HIVE_LINK_VERSION = 1

const sha = (bytes: Uint8Array | string): Promise<string> =>
  SignatureService.sign((typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes).slice().buffer as ArrayBuffer)

const authFor = (signer: DeviceSigner, url: string, anchor: string, payload?: string): string =>
  nip98Authorization(signer.sign(nip98Template(url, 'PUT', Date.now() / 1000, payload, [['anchor', anchor]])))

/** Does the zone hold the anchor's list with this browser's key on it? When it does not, the list is
 *  carried from a host the binding names. A host takes nothing this key signs for the anchor without it. */
export const carryChain = async (zone: string, binding: DeviceBinding, signer: DeviceSigner): Promise<boolean> => {
  const here = await readKeyChain(zone, binding.anchor)
  if (here && here !== 'none' && here.keys.includes(signer.pubkey)) return true
  if (!here) return false
  for (const source of binding.sources) {
    if (source === zone) continue
    const there = await readKeyChain(source, binding.anchor)
    if (!there || there === 'none' || !there.keys.includes(signer.pubkey)) continue
    if (here !== 'none' && there.chain.length <= here.chain.length) continue
    if ((await putKeyChain(zone, binding.anchor, there.chain, signer)).ok) return true
  }
  return false
}

/** Does the zone serve the atom `sig`? Null when it could not be asked. `?held`: a host that knows the
 *  flag answers a miss 204, not a 404 the console prints as an error — so only a 200 is held, and an
 *  HTML answer is a page standing in for a miss. */
export const heldOn = async (zone: string, sig: string): Promise<boolean | null> => {
  try {
    const there = await fetch(`${zoneOrigin(zone)}/${sig}?held`, { method: 'HEAD', cache: 'no-store' })
    return there.status === 200 && !(there.headers.get('content-type') ?? '').toLowerCase().includes('text/html')
  } catch { return null }
}

/** What the browser itself said when a request gave no answer it could read, in brackets. */
const said = (error: unknown): string => {
  const words = (error instanceof Error ? error.message : String(error ?? '')).replace(/\s+/g, ' ').trim().slice(0, 120)
  return words ? ` (${words})` : ''
}

/** A write that gave no readable answer is sent again, twice, a little later each time: a dropped
 *  connection and a host that was busy for a moment both pass. A host that ANSWERS is never asked
 *  again here, whatever it said. */
const SEND_PAUSES_MS = [1_200, 3_500]
const send = async (url: string, init: () => RequestInit): Promise<Response> => {
  for (let attempt = 0; ; attempt++) {
    try { return await fetch(url, init()) } catch (error) {
      if (attempt >= SEND_PAUSES_MS.length) throw error
      await new Promise(resolve => setTimeout(resolve, SEND_PAUSES_MS[attempt]))
    }
  }
}

/** Put one atom on the zone as the anchor's, unless it already serves it, and read it back: its bytes
 *  hashed ('bytes'), or only that it is held now ('held', for a closure of many, where the host hashed
 *  the body against its name before it wrote). Null when the zone serves it; else the reason, in words
 *  that name it `what`. */
export const uploadAtom = async (
  zone: string, bytes: Uint8Array, sig: string, anchor: string, signer: DeviceSigner,
  what = 'the showcase', readBack: 'bytes' | 'held' = 'bytes',
): Promise<string | null> => {
  const url = `${zoneOrigin(zone)}/${sig}`
  // A host that could not be asked is not one that holds it: the PUT says whether it is reachable.
  if (await heldOn(zone, sig)) return null
  // WHAT FAILED, AND WHAT THE BROWSER SAID. Every failure here used to read
  // "<zone> could not be reached", with the error thrown away: a publish from
  // business-card.jwize.com said so of a host that answered every other
  // request the same minute, and nothing told which step it was (2026-11-15).
  // Signing is not the network, so it is tried apart from it; the upload is
  // sent again before it is given up; and the reason names the piece.
  let authorization: () => string
  try { const first = authFor(signer, url, anchor); authorization = () => first } catch (error) {
    return `this browser could not sign the upload of ${what}${said(error)}`
  }
  try {
    // Signed afresh for each send: the envelope carries the time it was made.
    let sends = 0
    const put = await send(url, () => ({ method: 'PUT', headers: { Authorization: sends++ ? authFor(signer, url, anchor) : authorization() }, body: bytes.slice().buffer as ArrayBuffer }))
    if (put.status === 401 || put.status === 403) {
      const reason = put.headers.get('X-Reason')
      return `${zone} does not take uploads from this browser's key${reason ? ` (${reason})` : ''}`
    }
    if (!put.ok) return `${zone} refused ${what} (HTTP ${put.status})`
    if (readBack === 'held') return await heldOn(zone, sig) ? null : `${zone} took ${what} but does not serve it back`
    const back = await fetch(url, { cache: 'no-store' })
    if (!back.ok || await sha(new Uint8Array(await back.arrayBuffer())) !== sig) return `${zone} took ${what} but does not serve it back`
    return null
  } catch (error) { return `${zone} could not be reached to upload ${what}${said(error)}` }
}

/** The anchor's next index, signed by this browser's key: `content` as given, tagged as the anchor's and
 *  as following `before` (the index it replaces, read fresh), so the host takes it as the anchor's and two
 *  places writing at once cannot drop each other's change. Never dated before what it follows. */
export const signIndex = (
  signer: DeviceSigner, anchor: string, before: Record<string, unknown> | null, content: Record<string, unknown>,
): Record<string, unknown> => signer.sign({
  kind: HIVE_INDEX_KIND,
  created_at: Math.max(Math.floor(Date.now() / 1000), Number(before?.['created_at'] ?? 0) + 1),
  tags: [['anchor', anchor], ...(before ? [['prev', String(before['id'] ?? '')]] : [])],
  content: JSON.stringify({ ...content, v: content['v'] ?? HIVE_LINK_VERSION }),
})

/** PUT a signed index on the zone. Null when it took it; 'stale' when it holds a newer index than the one
 *  this followed (read again and sign again); else the reason, in words. */
export const putIndex = async (zone: string, anchor: string, event: Record<string, unknown>, signer: DeviceSigner): Promise<null | 'stale' | string> => {
  const indexes = await sha('hive:indexes')
  const url = `${zoneOrigin(zone)}/${indexes}/${anchor}`
  const body = JSON.stringify(event)
  const payload = await sha(body)
  try {
    const put = await send(url, () => ({ method: 'PUT', headers: { Authorization: authFor(signer, url, anchor, payload), 'Content-Type': 'application/json' }, body }))
    if (put.status === 409) return 'stale'
    if (!put.ok) return `${zone} refused the index (${put.status}${put.headers.get('X-Reason') ? `: ${put.headers.get('X-Reason')}` : ''})`
  } catch (error) { return `${zone} could not be reached to write the index${said(error)}` }
  return null
}

/** The lineages the anchor's doors open on this zone. */
const openOn = (zone: string, anchor: string, content: Record<string, unknown>): ShowcaseItem[] => {
  const doors = content['doors'] && typeof content['doors'] === 'object' ? content['doors'] as Record<string, unknown> : {}
  return Object.entries(doors)
    .filter(([lineage, listed]) => lineage && lineage.length <= 200 && Array.isArray(listed)
      && listed.some(door => { const name = String(door).toLowerCase(); return name === zone || zone.endsWith(`.${name}`) }))
    .map(([lineage]) => ({ pubkey: anchor, lineage }))
}

type Attempt = OwnerResult | 'stale'

/** The index key a branch's promotion is named under. MIRRORED: essentials sharing/promote.ts promotedPointer. */
export const promotedPointer = (lineage: string): string => `promoted:${lineage}`

/** The promotion record, canonical. MIRRORED: essentials sharing/promote.ts promotionRecord. A phone sends no
 *  arrival plan (it is read from the hive's own tiles), so it names only the minified derivation. */
export const promotionRecord = (head: string, derivation: string): string =>
  JSON.stringify({ v: 1, kind: 'promote', head, arrival: null, derivation })

const promotes = (text: string | null, head: string): boolean => {
  try {
    const record = JSON.parse(text ?? '') as { kind?: unknown; head?: unknown; arrival?: unknown; derivation?: unknown }
    return record?.kind === 'promote' && record.head === head && (record.arrival !== null || record.derivation !== null)
  } catch { return false }
}

/** The bytes the zone serves at `sig`, or null. An HTML answer is a page standing in for a miss. */
const servedBytes = async (zone: string, sig: string): Promise<Uint8Array | null> => {
  try {
    const response = await fetch(`${zoneOrigin(zone)}/${sig}`)
    if (!response.ok || (response.headers.get('content-type') ?? '').toLowerCase().includes('text/html')) return null
    return new Uint8Array(await response.arrayBuffer())
  } catch { return null }
}

/**
 * GOING LIVE IS THE PROMOTE, FROM A PHONE TOO (jwize 2026-11-13: "from a mobile point of view enter then click
 * manage, turn on all the stuff. Then it is in community which you then turn on some items (the minification)").
 * The head the anchor published here is minified from the bytes the zone already serves, the derived files and
 * the record go up as the anchor's, and the record's signature is returned for the same index write that puts the
 * tile in the showcase. Null when that head is already promoted. The readable layers stay where they are.
 */
export const promoteHere = async (
  zone: string, lineage: string, roots: Readonly<Record<string, string>>, anchor: string, signer: DeviceSigner,
): Promise<{ readonly ok: true; readonly record: string | null } | { readonly ok: false; readonly reason: string }> => {
  const head = String(roots[lineage] ?? '').toLowerCase()
  if (!SIG.test(head)) return { ok: false, reason: `${lineage} is not published on ${zone} yet` }
  const named = String(roots[promotedPointer(lineage)] ?? '').toLowerCase()
  if (SIG.test(named)) {
    const bytes = await servedBytes(zone, named)
    if (promotes(bytes ? new TextDecoder().decode(bytes) : null, head)) return { ok: true, record: null }
  }
  let tree: Awaited<ReturnType<typeof deriveMinifiedLayer>>
  try {
    tree = await deriveMinifiedLayer(head, sig => servedBytes(zone, sig), async body => minifyModuleBody(body), await ownedMinifyTool())
  } catch (error) {
    return { ok: false, reason: `${lineage} could not be optimized (${error instanceof Error ? error.message : 'unreadable'})` }
  }
  const files = new Map(tree.files)
  files.set(tree.derivation.sig, tree.derivation.bytes)
  files.set(tree.membership.dialect, tree.membership.dialectBytes)
  const recordBytes = new TextEncoder().encode(promotionRecord(head, tree.derivation.sig))
  const record = await sha(recordBytes)
  files.set(record, recordBytes)
  for (const [sig, bytes] of files) {
    const refused = await uploadAtom(zone, bytes, sig, anchor, signer, `the optimized ${lineage}`, 'held')
    if (refused) return { ok: false, reason: refused }
  }
  return { ok: true, record }
}

/** What one read of the anchor's index holds for the zone: the signed showcase and staged list (null when none is
 *  named), and `open`, what the anchor's doors publish here — what a zone with no showcase yet is showing. */
type Records = { readonly showcase: ShowcaseRecord | null; readonly staged: ShowcaseRecord | null; readonly open: () => ShowcaseItem[] }
/** What a change writes: the next showcase and/or staged list (a record left out is left as it is), and the creations
 *  going live, the anchor's own of which are optimized first. Null when it changes nothing. */
type Writes = { readonly showcase?: ShowcaseRecord; readonly staged?: ShowcaseRecord; readonly live?: readonly ShowcaseItem[] }
export type Change = (records: Records) => Writes | null

const sameItem = (a: ShowcaseItem, b: ShowcaseItem): boolean => a.pubkey === b.pubkey && a.lineage === b.lineage

const toggleChange = (request: OwnerToggle): Change => ({ showcase: current, open }) => {
  const zone = request.zone
  const item: ShowcaseItem = { pubkey: request.pubkey, lineage: request.lineage }
  const live = request.on ? [item] : []
  if (current) return showcasesItem(current, item) === request.on ? null : { showcase: toggleShowcaseItem(current, item), live }
  // No record yet: everything published here is shown. Putting one in records those and it (never only it: every other
  // tile would leave the page); taking one out records the rest. MIRRORED: the hive's showcase-bridge.ts applyToggle.
  const shown = open()
  if (request.on) return { showcase: { zone, items: [...shown.filter(row => !sameItem(row, item)), item], domains: [] }, live }
  if (!shown.some(row => sameItem(row, item))) return null
  return { showcase: { zone, items: shown.filter(row => !sameItem(row, item)), domains: [] } }
}

/** The look everyone is shown. Hexagons is the absence of a view. A zone with no record yet keeps showing what it
 *  publishes: the record that first names a look names those too. */
const viewChange = (request: OwnerView): Change => ({ showcase: current, open }) => {
  const view = parseView(request.view)
  const next = view && view !== 'hex' ? view : undefined
  if ((current?.view ?? undefined) === next) return null
  const { view: _gone, ...rest } = current ?? { zone: request.zone, items: open(), domains: [] as string[] }
  return { showcase: next ? { ...rest, view: next } : rest }
}

/** STAGE (jwize 2026-11-15: "you have unlocked them from their domains and staged them for public access"). The staged
 *  list changes; the showcase does not. A zone with nothing staged yet starts from what its visitors see now, so the
 *  first change stages everything already public beside it. */
export const stageChange = (request: OwnerStage): Change => ({ showcase, staged, open }) => {
  const base = staged?.items ?? showcase?.items ?? open()
  const items = [...base.filter(row => !request.off.some(gone => sameItem(gone, row))),
    ...request.on.filter(row => !base.some(kept => sameItem(kept, row)))]
  if (sameItems(base, items)) return null
  return { staged: { zone: request.zone, items: items.map(row => ({ pubkey: row.pubkey, lineage: row.lineage })), domains: [] } }
}

/** PUBLISH, THE ONE FINAL ACT (jwize 2026-11-15: "the community items are compiled and made available for all visitors
 *  no matter what computer"). Every staged creation not yet live goes into the showcase (its look, its domains shown in
 *  full and its communities stay), and each one newly going live is optimized first. Nothing comes out here. */
export const publishChange = (zone: string): Change => ({ showcase, staged, open }) => {
  if (!staged) return null
  const current = showcase ?? { zone, items: open(), domains: [] as string[] }
  // PUBLISH ONLY ADDS (jwize 2026-11-16: "They have to be globally In Sync, Last one wins"). What comes out comes out at
  // once, on whichever device takes it out; a staged list that lacks a live creation (another device put it live since,
  // or the old staging left it out) must not take it out again on a later Publish.
  const adding = staged.items.filter(item => !current.items.some(row => sameItem(row, item)))
  if (showcase && !adding.length) return null
  // The FIRST record starts from the staged list itself: it began as what visitors saw (the doors), and what was taken
  // out of it since must not go live again with the record that starts the showcase.
  return {
    showcase: showcase ? { ...current, items: [...current.items, ...adding] } : { ...current, items: [...staged.items] },
    live: adding,
  }
}

/** The bare domains among a ledger's addresses: zone roots, the only hosts that take writes (a site door is
 *  read-only). */
const zoneRoots = (hosts: readonly string[]): string[] =>
  hosts.map(host => String(host ?? '').toLowerCase()).filter(host => /^[a-z0-9-]+\.[a-z0-9-]+$/.test(host))

/** How many hosts are asked whether they serve the index the zone's readers read. */
const WRITERS_MAX = 8

/**
 * WHERE THIS ZONE'S SHOWCASE IS SIGNED (jwize 2026-11-14: "either side if they have the key can add or remove
 * items from the published list"). The index the zone's readers read (showcase-record.ts readZoneIndex: its
 * sites first, the apex only when none holds one) decides, and the write goes to a host that serves that very
 * signed event: the zone itself when it does, else one of `writers` (the hosts the key's binding names, then the
 * zone roots its ledger lists: pluginthematrix.com for *.jwize.com, whose apex is the owner's own relay). The
 * hive signs at the same home (essentials sharing/showcase-record.ts showcaseHome), so a phone and a desktop
 * write one record; this write's `prev` tag makes the host refuse it when the index moved since it was read.
 *
 * The zone when no host holds an index yet (the first one is started there); `{ split }` when the readers' index
 * is served by no host that takes writes (nothing is written then: a write elsewhere would start a second index
 * the readers never see); null when the readers' index could not be read.
 */
export const indexHomeFor = async (
  zone: string, anchor: string, sites: readonly string[], writers: readonly string[],
): Promise<string | { split: string } | null> => {
  const found = await readZoneIndex(zone, anchor, sites)
  if (found === null) return null
  if (found === 'missing' || found.at === zone) return zone
  const id = String(found.read.event['id'] ?? '')
  const asked = [...new Set([zone, ...writers.map(host => String(host ?? '').toLowerCase())])]
    .filter(host => host && host !== found.at).slice(0, WRITERS_MAX)
  for (const host of asked) {
    const there = await readOwnerIndex(host, anchor).catch(() => null)
    if (there && there !== 'missing' && String(there.event['id'] ?? '') === id) return host
  }
  return { split: found.at }
}

/** One read-change-sign of the anchor's showcase and staged list for the zone, at `home` (indexHomeFor). 'stale' when
 *  the host holds a newer index than the one read: read again. */
const attempt = async (home: string, zone: string, change: Change, anchor: string, signer: DeviceSigner): Promise<Attempt> => {
  const read = await readOwnerIndex(home, anchor)
  if (!read) return { ok: false, reason: `could not read your index on ${home}` }
  const content: Record<string, unknown> = read === 'missing' ? { v: HIVE_LINK_VERSION, roots: {} } : read.content
  const roots = content['roots'] && typeof content['roots'] === 'object' ? content['roots'] as Record<string, string> : {}
  const key = showcaseKey(zone)
  const named = String(roots[key] ?? '').toLowerCase()
  let current: ShowcaseRecord | null = null
  if (SIG.test(named)) {
    current = await readShowcaseAtom(home, named, zone)
    if (!current) return { ok: false, reason: 'could not read the showcase' }
  }
  const stagedNamed = String(rootUnderEitherName(roots, sharedKey(zone)) ?? '').toLowerCase()
  let staged: ShowcaseRecord | null = null
  if (SIG.test(stagedNamed)) {
    staged = await readShowcaseAtom(home, stagedNamed, zone)
    if (!staged) return { ok: false, reason: 'could not read what is shared' }
  }
  const writes = change({ showcase: current, staged, open: () => openOn(zone, anchor, content) })
  if (!writes || (!writes.showcase && !writes.staged)) return { ok: true, changed: false }
  // The anchor's own creations going live are optimized first, and named in the same index write.
  const extra: Record<string, string> = {}
  for (const item of writes.live ?? []) {
    if (item.pubkey !== anchor) continue
    const promoted = await promoteHere(home, item.lineage, roots, anchor, signer)
    if (!promoted.ok) return { ok: false, reason: promoted.reason }
    if (promoted.record) extra[promotedPointer(item.lineage)] = promoted.record
  }
  for (const [name, record, what] of [[key, writes.showcase, 'the showcase'], [sharedKey(zone), writes.staged, 'the shared list']] as const) {
    if (!record) continue
    const bytes = showcaseBytes(record)
    const sig = await sha(bytes)
    const refused = await uploadAtom(home, bytes, sig, anchor, signer, what)
    if (refused) return { ok: false, reason: refused }
    extra[name] = sig
  }

  const before = read === 'missing' ? null : read.event
  const put = await putIndex(home, anchor, signIndex(signer, anchor, before, { ...content, roots: carryRenamedRootsForward({ ...roots, ...extra }, read === 'missing' ? {} : roots) }), signer)
  if (put === 'stale') return 'stale'
  if (put) return { ok: false, reason: put }
  return { ok: true, changed: true }
}

/** One read-change-sign of what the anchor says about one item (item-details.ts): the record goes up and the index
 *  names it under the item's details pool; no parts takes the name out. 'stale' when the index moved: read again. */
const detailsAttempt = async (home: string, request: OwnerDetails, anchor: string, signer: DeviceSigner): Promise<Attempt> => {
  const read = await readOwnerIndex(home, anchor)
  if (!read) return { ok: false, reason: `could not read your index on ${home}` }
  const content: Record<string, unknown> = read === 'missing' ? { v: HIVE_LINK_VERSION, roots: {} } : read.content
  const roots = { ...(content['roots'] && typeof content['roots'] === 'object' ? content['roots'] as Record<string, string> : {}) }
  const item: ShowcaseItem = { pubkey: request.pubkey, lineage: request.lineage }
  const key = await detailsKey(item)
  const parts = cleanParts(request.parts)
  if (!parts.length) {
    if (!(key in roots)) return { ok: true, changed: false }
    delete roots[key]
  } else {
    const bytes = detailsBytes(item, parts)
    const sig = await sha(bytes)
    if (roots[key] === sig) return { ok: true, changed: false }
    const refused = await uploadAtom(home, bytes, sig, anchor, signer, 'the details')
    if (refused) return { ok: false, reason: refused }
    roots[key] = sig
  }
  const put = await putIndex(home, anchor, signIndex(signer, anchor, read === 'missing' ? null : read.event, { ...content, roots: carryRenamedRootsForward(roots, read === 'missing' ? {} : content['roots'] as Record<string, string>) }), signer)
  if (put === 'stale') return 'stale'
  return put ? { ok: false, reason: put } : { ok: true, changed: true }
}

/** How many times a write that lost the race to another device is read and applied again before giving up. */
const STALE_TRIES = 8

/** Creations a stage request names, believed only when each names a key and a lineage. */
const validItems = (items: unknown): boolean => Array.isArray(items) && items.length <= 500
  && items.every(item => {
    const row = item as Partial<ShowcaseItem> | null
    return SIG.test(String(row?.pubkey ?? '')) && typeof row?.lineage === 'string' && !!row.lineage && row.lineage.length <= 200
  })

export type DeviceOwnerDeps = {
  readonly signer?: () => DeviceSigner | null
  readonly binding?: () => Promise<DeviceBinding | null>
  /** Every address the zone's ledger names (its sites, and the zone roots that may take its writes). */
  readonly sites?: () => Promise<readonly string[]>
}

/** The bridge answered by this browser's own key, for one zone. Hello answers '' — this browser is a
 *  visitor — unless it holds a key, a binding, and the zone holds the anchor's list naming that key. */
export const deviceOwner = (zone: string, deps: DeviceOwnerDeps = {}): OwnerBridge => {
  const signerOf = deps.signer ?? (() => deviceSigner(false))
  const bindingOf = deps.binding ?? readDeviceBinding
  const sitesOf = deps.sites ?? (async (): Promise<readonly string[]> => [])
  let ready: Promise<{ signer: DeviceSigner; anchor: string; home: string } | null> | null = null
  /** Why no key of this browser's answers here, for a toggle that asks anyway. */
  let why = 'this browser is not on your key list here'
  const ensure = () => ready ??= (async () => {
    const signer = signerOf()
    if (!signer) return null
    const binding = await bindingOf()
    if (!binding) return null
    const sites = await sitesOf().catch((): readonly string[] => [])
    const home = await indexHomeFor(zone, binding.anchor, sites, [...binding.sources, ...zoneRoots(sites)])
    if (!home) { why = `could not read your index for ${zone}`; return null }
    if (typeof home !== 'string') { why = `no host that takes your writes serves the index visitors read at ${home.split}`; return null }
    if (!await carryChain(home, binding, signer)) { why = `${home} does not hold your key list with this browser on it`; return null }
    return { signer, anchor: binding.anchor, home }
  })().catch(() => null)
  let lane: Promise<unknown> = Promise.resolve()
  // One at a time: each is a read-change-sign of the same record.
  type Held = { signer: DeviceSigner; anchor: string; home: string }
  const act = (valid: boolean, change: Change): Promise<OwnerResult> =>
    run(valid, held => attempt(held.home, zone, change, held.anchor, held.signer))
  const run = (valid: boolean, once: (held: Held) => Promise<Attempt>): Promise<OwnerResult> => {
    const going = lane.then(async (): Promise<OwnerResult> => {
      const held = await ensure()
      if (!held) return { ok: false, reason: why }
      if (!valid) return { ok: false, reason: 'bad request' }
      // OPTIMISTIC, WITH A CHECK (jwize 2026-11-16: "just before updating you check the current head hasn't changed";
      // "if the other tries it sees the changes and adds the difference to the changes already made"; "so shouldn't ever
      // fail"). Each attempt reads the index fresh and applies this change (a difference: on, off, publish) to what it
      // finds; the host refuses a write whose `prev` is not its head, and then it is read and applied again. Another
      // device of yours writing at that moment only ever costs a retry, a moment later each time.
      for (let tries = 0; tries < STALE_TRIES; tries++) {
        if (tries) await new Promise(settle => setTimeout(settle, 150 * tries + Math.floor(Math.random() * 150)))
        const result = await once(held).catch((): OwnerResult => ({ ok: false, reason: 'failed' }))
        if (result !== 'stale') return result
      }
      return { ok: false, reason: 'your index kept changing underneath; try again' }
    })
    lane = going.catch(() => undefined)
    return going
  }
  return {
    hello: async () => (await ensure())?.anchor ?? '',
    toggle: request => act(request.zone === zone && SIG.test(request.pubkey) && !!request.lineage && request.lineage.length <= 200, toggleChange(request)),
    view: request => act(request.zone === zone && !!parseView(request.view), viewChange(request)),
    stage: request => act(request.zone === zone && validItems(request.on) && validItems(request.off), stageChange(request)),
    publish: request => act(request.zone === zone, publishChange(zone)),
    details: request => run(request.zone === zone && SIG.test(request.pubkey) && !!request.lineage && request.lineage.length <= 200
      && Array.isArray(request.parts), held => detailsAttempt(held.home, request, held.anchor, held.signer)),
  }
}

/** The first owner that answers hello is the one that signs: the hive beside the page when there is one,
 *  else this browser's own key. Null when there is neither. */
export const eitherOwner = (...owners: readonly (OwnerBridge | null)[]): OwnerBridge | null => {
  const present = owners.filter((owner): owner is OwnerBridge => !!owner)
  if (!present.length) return null
  let chosen: OwnerBridge | null = null
  return {
    hello: async () => {
      // ALL ASKED AT ONCE (jwize 2026-11-16: the confirm "takes a few seconds to show"). A hive that shares no origin
      // with this page never answers, and asking it first held this browser's own key back by its whole wait; now
      // that wait and the key's own reads run together. The first in the list that answers with a key still signs.
      const asked = present.map(owner => owner.hello().catch(() => ''))
      for (const [at, answer] of asked.entries()) {
        const key = await answer
        if (key) { chosen = present[at]!; return key }
      }
      return ''
    },
    toggle: request => chosen ? chosen.toggle(request) : Promise.resolve({ ok: false, reason: 'no key of yours answers here' }),
    view: request => chosen?.view ? chosen.view(request) : Promise.resolve({ ok: false, reason: 'no key of yours answers here' }),
    stage: request => chosen?.stage ? chosen.stage(request) : Promise.resolve({ ok: false, reason: 'no key of yours answers here' }),
    publish: request => chosen?.publish ? chosen.publish(request) : Promise.resolve({ ok: false, reason: 'no key of yours answers here' }),
    details: request => chosen?.details ? chosen.details(request) : Promise.resolve({ ok: false, reason: 'no key of yours answers here' }),
    // Only a hive hands out invites; where the one that answered cannot, the page is told so.
    invite: request => chosen?.invite ? chosen.invite(request) : Promise.resolve({ ok: false, reason: 'only your hive can invite a phone' }),
  }
}
