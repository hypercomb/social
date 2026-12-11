# Plan: guests on a host, and hosts that carry what they follow

**Status, 2026-12-04.** PLAN. D1–D3 decided. Order step 1 (A3 + A5.1) is built in code
and specs: the worker's `noteOfferedPools` and `pool:pools`, and the reader's
`offerersOf`. The worker half is LIVE on `pluginthematrix-core` since 2026-12-04
(version `cb6ac87c`). A key is listed on its next index write; indexes written before
that are not noted. The reader half reaches hives with the next essentials package.
Order step 2 (A5.2 + A5.3) is built in code and specs, not yet in a package: 32 keys
a host, 64 rows a key, 512 a host; a member read from a key only the listing names is
marked `guest`, and the recipe catalogue draws it as a `participant` node carrying its
`host`, told to the shelf only while that domain is on. Known limit: the shelf still
heads that group "People in the room", which a guest is not.
Order step 3 (A4) is built in code and tests: `relay.js` lists a writer's key at
`sign('pool:<meaning>')` beside `INDEX_POOL_FAMILIES`, rebuilt when an index moves. It
reaches a machine host when that relay is restarted on this code.
Order step 4, the worker half (B1 + B2), is built and LIVE on `pluginthematrix-core` since 2026-12-04 (version `2e2cbc9b`, with B3):
`pickUpOffered` runs when a listing an operator declared (`listed: ['pool:<meaning>']`)
is asked, at most once a minute per pool, within the pickup's time bound. B3 is built
and live with it: every signature a newly carried member names
is noted under `sign('host:carried')` with its zone, and the first read that misses it
asks only that zone, keeps the bytes when they hash to the name (4 MB at most), and
notes what they name in turn. Two limits remain: an index signed by another key of the
author's key list is not carried, and the relay half of B2 is not built. Extends `pools-as-relational-database.md` (codex `T9`).

jwize, 2026-12-03: *"The way it should work is we deploy to a root domain someone has
followed. If they are a host they can replicate or use it on the host. The relation is
across hosts or hosted by subhosts (people who are allowed to share your server as
guests)."*

## Where the code stands

| The owner's model | Today |
|---|---|
| Deploy to a root domain | Built. Publish leaves members on the named host and stamps `pool:<meaning>` in the publisher's own signed index (`pools/offered-pool.ts`, LEAVING). |
| Someone follows it and reads it | Built, with a condition: a reader learns whose index to read only from the host's `host:publications` ledger (`liveKeysOf`), which lists the publishers an operator BOUND to the zone, at most 8. `relay.js` serves no ledger at all. |
| Across hosts | Built. Up to 16 hosts, union by signature (`readOfferedPools`). |
| Subhosts with their own root domain | Built: a zone bound to the guest's key (`cafesociety.buzz`) lists that guest in its ledger. |
| Guests sharing your own zone | Storage only. `HOST_FRIENDS`, tenants and grant holders can upload and stamp `pool:<meaning>`, but no ledger names them, so no follower ever reads them (`recipe-templates.md`, "Known limit"). |
| A follower who hosts replicates or uses it | Not built for pools. The only path is a person keeping a row and publishing it again from the browser. Host pieces exist but are not wired to pools: `relay.js` `POST /replicate` (writers only), the worker's farm (packages), and the meetings pickup that runs after a signed `follow:<zone>`. |

Both gaps have the same shape as work the hosts already do: a host turns keys in the
signed indexes it holds into a pool listing (`noteEvents`, `noteTranslators`,
`noteListOfferers` in the worker's `INDEX_NOTES`; `INDEX_POOL_FAMILIES` in `relay.js`), and
a host picks records up from the zones its people follow (`calendar:events` pickup). This
plan adds one more of each. No new machinery.

## Part A — a host lists who offers each pool

### A1. The address

A host lists, for each meaning, the **publisher keys** whose held signed index names
`pool:<meaning>`. The listing lives at `sign('pool:<meaning>')`, the index key itself
hashed: the same convention `relay.js` already uses for `pictures:<m>` and `list:<m>`
(`sha256('<family>:<m>')`, members = keys).

Why keys and not row signatures:

- The proof stays where it is. A reader still reads each listed key's signed index and
  its list, and checks every hash (M1, M2). The host's listing only says whom to ask; a
  host that lies can hide a key or name a stranger, never forge a row.
- Withdrawal needs nothing new. A publisher who clears `pool:<meaning>` drops out of the
  listing when the pass reruns on their next index, exactly as `noteFollows` drops a zone.
- It does not collide with `sign(meaning)`, where `published-pools.ts` already expects a
  one-file list of member signatures (`mail:template`). Two shapes at one address would
  break that reader.

**Decided (D1, jwize 2026-12-04):** keys at `sign('pool:<meaning>')`. Not member
signatures at `sign(meaning)`: there the listing would become the enumeration, and
withdrawal would need a contributor list per member.

### A2. Who counts as a guest

The pass admits a key only when the host would keep that key's bytes anyway:

- `isHostPerson`: operators, bound publishers, `HOST_FRIENDS`;
- active or grace tenants (`standing()` already knows them).

Grant holders under `AUTO_GRANT` are left out: an open guest list must not become an
open listing.

**Decided (D2, jwize 2026-12-04):** tenants in active or grace standing count as guests.

### A3. Worker (`hypercomb-relay/blossom-worker/worker.js`)

1. `noteOfferedPools(env, pubkey, evt)` joins `INDEX_NOTES`. For every root key matching
   `^pool:([a-z0-9-]+:[a-z0-9:-]+)$` it adds `pubkey` as a member of
   `sign('pool:<meaning>')`; for every such key the previous held index had and this one
   lacks, it removes the member. Gate as A2. Like every note, it runs only for the index
   still held.
2. Serve the listing through the existing pool listing route, so `?held` and the edge
   copy behave as they do for `calendar:events`.
3. The ledger stays as it is. It still names a zone's primary publisher and its doors; it
   is no longer the only way to find a key.

### A4. Machine host (`hypercomb-relay/relay.js`)

Rebuild the same listing from held indexes, beside `INDEX_POOL_FAMILIES` (the meaning is
a word, not 64 hex, so it needs its own key pattern). Writers only, as the relay already
decides who may write. This also closes "relay serves no ledger": a pool on a machine
host becomes readable by followers.

### A5. Reader (`hypercomb-essentials/src/pools/offered-pool.ts`)

1. `liveKeysOf(zone)` becomes the union of the ledger keys (primary first) and the keys
   listed at `sign('pool:<meaning>')`, de-duplicated. A host without the listing answers
   204 and the read is what it is today: older hosts keep working.
2. Grow the per-host bounds instead of letting guests be crowded out (grow, don't cap):
   `KEYS_MAX` 8 → 32, and the 64-row budget becomes per key rather than per host, with a
   host total of 512.
3. Guests get a face. Each `OfferedMember` already carries its `pubkey`; the shelf
   (`pool-node.ts`, `recipe-entries.ts:523`) shows a guest's rows as a `participant` node
   under the host's domain, so a reader can switch one guest off without switching off
   the host.

## Part B — a follower host carries what it follows

### B1. The standing act

A host carries a followed zone's pools only after one of its people signed
`follow:<zone>` (the act that already drives the meetings pickup) AND the operator listed
the meaning (`hosts list pool:<meaning>`, the same switch `agent:harness` uses). Nothing
is carried by default, and nothing is pushed to a reader (T4). Following stays the
reader's local `community:hosts` list; this is the host's own choice.

**Decided (jwize 2026-12-04):** carrying a followed domain needs no permission from that
domain. *"I am not sure we can't share the friend domains but there is nothing anyone can
do to stop it so let the community be responsible for that."* Signed bytes can be copied
by anyone, so no gate is built against it and none is promised. A carried row keeps its
author's signature (B2.3), so a reader still sees whose it is; whether to trust a carried
row is the reader's own requirements and the community's signatures, not the origin's
consent. The host's OWN opt-in above stays: carrying is the host's choice, never a
default.

### B2. The pickup (worker; relay later)

Beside the meetings pickup, for each followed zone and each listed meaning:

1. Read the zone's `sign('pool:<meaning>')` listing (Part A) and, for each key, its signed
   index from that zone. Verify the schnorr signature, as `fetchHiveIndex` does.
2. Fetch the list document and every member and closure atom it names, each kept only
   when it hashes to its name, within the same caps as the reader.
3. Store the atoms with `customMetadata: { picked: <zone> }`, and the publisher's signed
   index as held, **unchanged**. A carried row keeps its author: the row is its
   signature, and the index proving who offered it is the author's own.
4. Add the key to this host's own `sign('pool:<meaning>')` listing, marked as carried
   from `<zone>`.
5. On the next pickup, a key that is no longer listed upstream, or whose index dropped
   the pool, leaves this host's listing. Bytes stay (H4, M3).

Result: a reader who follows only the follower host sees the rows, under their original
author, and still sees them if the origin goes offline. A reader who follows both sees
one row per signature, as today.

**Decided (D3, jwize 2026-12-04):** a host may serve a carried publisher's signed index
to its readers. It is signed, so a host can serve it but never change it. The only harm
is staleness, and a reader already treats any index as possibly old.

### B3. "Use it on the host" without a copy

Covered by B2's listing plus fetch-on-miss. Built (worker): not by widening the farm,
which reads any missing signature from its hosts, but by a narrower right. When B2 keeps
a member, each signature it names that this host lacks is noted at
`sign('host:carried')/<sig>` with the zone it came from. A bare read that misses here
and is not on the farm asks THAT zone only, keeps the bytes when they hash to the name,
and notes what they name, so a picture's own layers follow it when asked. A miss is not
asked again for a minute. A signature no carried row names is never read through:
following a zone does not make this host a cache of everything on it.

### B4. Keep-then-republish keeps the same row

Independent of hosts: a person who keeps a recipe entry and lights it republishes a NEW
entry, rebuilt from their own tile name (`recipe-entries.ts:274-279`). Keep the maker's
entry signature on the kept tile and offer that, so a re-offer is the same row. Table
sets already work this way.

## Order

1. **A3 + A5.1** (worker pass, reader union). Smallest change that makes guests readable.
   Proof: a spec where a `HOST_FRIENDS` key stamps `pool:recipe:entry` and a follower who
   never bound it reads the row; and the real-host integration spec
   (`recipe-sharing.hosts.integration.spec.ts`) passing WITHOUT injected `keysOf`.
2. **A5.2–A5.3** (bounds, guest nodes on the shelf).
3. **A4** (relay listing).
4. **B1 + B2** (follower pickup on the worker), then the relay.
5. **B3, B4** as needed.

Each lands as its own pull request; worker steps deploy staged (stage at 0 %, test by
override header, promote) and before the essentials revision that reads them.

## Open idea: a type is a set of requirements (not planned)

jwize, 2026-12-04: *"types we have really used are a differentiator for tiles content so
if the stuff is marked by that type's requirements then it fits ... could be something
like type:tile:tag:<or tile or relationship>."*

This fits what exists rather than adding to it. A member that wears the marks a type
requires IS of that type: a type is a filter, never a declaration a member makes about
itself (N4, A3). The pieces are there: marks on members, `requiredMarks` on references,
and the reader's WHERE, which today is a word search because marks are not wired into it
(`pools-as-relational-database.md`, "WHERE"). Wiring WHERE-by-marks is the step that
would make a type usable; a `type:<kind>:<name>` meaning would name the requirement set
itself. Nothing in Part A or B depends on it.

## Not this

- No pairing table, no host-side query, no endpoint that answers a predicate (T9).
- No host re-signs, rewrites or merges anyone's list. Carrying is copying exact bytes.
- No delete. A withdrawn or unfollowed row leaves a listing; its bytes stay valid.
- No second protocol document: when built, the rules go into
  `pools-as-relational-database.md` and this plan is retired.

## Small fixes found on the way (no decision needed)

- `open-entry-pools.md` says nothing in it is built; it is.
- `recipe-templates.md` lists posting from the leader's domain as not built; it is.
- `sharing/hive-pointer.ts` header still names `/hive/<pubkey>`; the index lives at
  `/<sign('hive:indexes')>/<pubkey>`.
- `install-by-replication.md` describes following as holding a sigbag; following is the
  local `community:hosts` list.
- `pools-as-relational-database.md` says a newer version is offered beside the old one;
  each Publish replaces the list with what is lit now.
