// core/edge-registry.ts
//
// THE EDGE REGISTRY — which fields of a signature-bearing record are EDGES
// (dependencies whose bytes must travel) and which are REFERENTS (addresses
// or identities with no bytes behind them, which must never be fetched).
//
// WHY THIS EXISTS. Everything that computes reachability — the share/adopt
// closures, host-sync push, package publish — must agree with every writer
// about which sig-shaped values are edges. The two failure directions are
// asymmetric and both have happened:
//
//   - Treating a REFERENT as an edge sends every closure walker on a
//     permanent 404 cascade across all byte hosts (the `groupSig` lesson:
//     a group signature is sha256('group:'+meaning) — pure identity, no
//     bytes exist behind it anywhere, by construction).
//   - Missing a real edge leaves referenced bytes out of a bundle: content
//     that 404s on a fresh adopter, or worse — a precise sweeper deleting
//     live data. (GC deliberately over-approximates — any 64-hex string
//     counts — so GC is immune; the PRECISE walkers are the exposure.)
//
// That knowledge was hardcoded per-walker (decoration-closure skipped
// `groupSig`/`targetSig` inline). This registry is the one declaration both
// directions consult, in the same spirit as the pool registry: ask the
// registry, never keep a local list. A doctrine ratchet in doctrine.spec.ts
// forbids new inline referent-field comparisons.
//
// THE LIFE PRIMITIVE (documentation/life-primitive.md): every new reference is
// a meta signature. Exactly one typed payload key (`layer`, `resource`,
// `dependency`, or `bee`) is the envelope's content hop. A Life Layer's named
// refs are meta edges; its `children` is the only collection. `content` and
// `refs` remain during the legacy drain. Any new legacy dependency field is
// still a protocol decision and must be added here.

/**
 * Fields whose signature values are DEPENDENCIES — bytes that must travel
 * in any closure that carries the record. Frozen: extending this list is a
 * protocol-level decision (every walker and the native client must agree),
 * never a per-feature convenience.
 *
 *   - `layer`    — a meta envelope's growable layer payload.
 *   - `resource` — a meta envelope's raw resource-byte payload.
 *   - `dependency` — a meta envelope's raw module/dependency payload.
 *   - `bee`      — a meta envelope's raw behavior payload.
 *   - `children` — a node's ordered composition (meta signatures).
 *   - `content`  — a node's content hop (the meta-resource envelope, the
 *     generic node's "what this node says" slot).
 *   - `refs`     — a decoration record's self-declared flat closure.
 *   - `members`  — a succession atom's ordered envelope sigs
 *     (`{succession:1, signer, prev, members, at}`, the molecule model's
 *     head atom — essentials/molecule/facet-succession.ts). The members ARE
 *     the collection; their bytes must travel with any closure that carries
 *     the head. `prev`, beside it, is the referent it always was.
 */
export const EDGE_FIELDS: readonly string[] = Object.freeze([
  'layer',
  'resource',
  'dependency',
  'bee',
  'children',
  'content',
  'refs',
  'members',
])

/**
 * Sig-shaped fields that are REFERENTS — an address or identity a record
 * points AT, never bytes it owns. A closure carries dependencies, not
 * referents; fetching one 404s forever on every byte host.
 *
 *   - `groupSig`  — a group signature, sha256('group:'+meaning): pure
 *     identity, no bytes behind it by construction (core/group-signature.ts).
 *   - `targetSig` — a reference's LINEAGE address (a bag, not content) or a
 *     retire-pointer at a feedback item: in every use, a pointer at a
 *     referent.
 *   - `prev` — a succession atom's predecessor (`documentation/hypergraph-
 *     molecule-lineage.md`). THE PREDECESSOR IS NOT A DEPENDENCY. A head names
 *     the members to render; `prev` names the generation before it, which a
 *     reader needs only to TIME TRAVEL or to refuse a fork. Carrying it would
 *     make every closure the entire history of the thing: an adversarial
 *     review of the molecule prototype measured 123 atom fetches to render one
 *     member, and — because `prev` chains the whole past into merkle
 *     reachability — made prune provably unimplementable, since a faithful GC
 *     over every head frees nothing, ever. Both defects dissolve here, in one
 *     line, using the distinction this file already draws. Walk `prev`
 *     deliberately (history, fork refusal); never as part of a closure.
 *   - `pubkey` — the PUBLISHER of a signed head map (`core/head-map.ts`) and,
 *     more generally, an IDENTITY: a 64-hex verifying key, not an address any
 *     host has bytes for. It is compared against the key a reader asked for and
 *     is never dereferenced, so treating it as an edge is the permanent-404
 *     bug class exactly as `groupSig` was.
 *   - `seal` — a restore point's (snapshots-slot.ts) or a build revision's
 *     (builds-slot.ts) sealed EARLIER state: `sealSubtree` at that moment, a
 *     whole past tree. It is the same kind of pointer as `prev` — read
 *     deliberately to restore, never carried. Carrying it put every restore
 *     point's entire earlier hive into the current genome, and from there
 *     onto hosts (layer-pattern-audit.md rule 6: only the genome leaves;
 *     history never does — jwize 2026-10-18: "only the head identifier is
 *     exposed").
 *   - `sourceSha256` — the FINGERPRINT of an outside source a record was
 *     derived from (carried by hives' old `bubble-bobble-dos-v1` branches,
 *     written by a game reconstruction since removed). It is compared, never
 *     fetched: no host holds those bytes, and the genome census counted that
 *     branch as missing a resource that was never meant to exist
 *     (2026-11-12). It stays a referent so those branches stay readable.
 *
 * May grow as new referent fields are minted — adding here is how a new
 * pointer field opts out of every precise walker at once.
 */
export const REFERENT_FIELDS: readonly string[] = Object.freeze([
  'groupSig',
  'targetSig',
  'prev',
  'pubkey',
  'seal',
  'sourceSha256',
])

const edgeSet: ReadonlySet<string> = new Set(EDGE_FIELDS)
const referentSet: ReadonlySet<string> = new Set(REFERENT_FIELDS)

/** Is `field` a dependency-carrying edge field of the uniform node model? */
export const isEdgeField = (field: string): boolean => edgeSet.has(field)

/** Is `field` a known referent field — sig-shaped but never bytes to carry?
 *  Precise closure walkers must skip these; treating one as an edge is the
 *  permanent-404 bug class. */
export const isReferentField = (field: string): boolean => referentSet.has(field)

const SIG_RE = /^[0-9a-f]{64}$/i

/**
 * The signatures a record's EDGE FIELDS declare, shallow — the sigs found
 * directly in `children` / `content` / `refs` at the record's top level.
 * Lowercased, deduped. This is the uniform-node walk: precise walkers that
 * adopt the node model can use it as-is; walkers with historical per-kind
 * hops (decoration-closure) layer those on top.
 */
export const edgeSigsOf = (record: Record<string, unknown>): string[] => {
  const out = new Set<string>()
  for (const field of EDGE_FIELDS) {
    const value = record[field]
    if (typeof value === 'string') {
      if (SIG_RE.test(value)) out.add(value.toLowerCase())
    } else if (Array.isArray(value)) {
      for (const item of value) {
        if (typeof item === 'string' && SIG_RE.test(item)) out.add(item.toLowerCase())
      }
    }
  }
  return [...out]
}
