# The guest-key branch, reviewed for the cigar journal

**Status, 2026-12-08.** REVIEW. Package W0-12 of `cigar-journal-master-plan.md`. This page changes no source file.

The branch `claude/relational-database-concepts-4783e8` (pull request hypercomb/social#267, open) was merged locally into `journal/integration` as `4de16aee0`; the commit before it is `1c64c2cc3`. Nothing was pushed, deployed or published.

What was read: the whole diff `1c64c2cc3..4de16aee0` (38 files, 1,611 lines added, 80 removed), `pools-guests-and-follower-hosts-plan.md`, and `hypercomb-essentials/src/pools/offered-pool.ts` as it stands after the merge. What was run is in "Proof" below. No network request was made to any host; every statement here about what is live on a host comes from that plan's own dated notes and is marked so.

**The short answer.** One pool on one host can now gather several posters, which is what the journal's wall needs. The reader half works in this checkout today. On a real host it works only where the host runs the listing code, and only for keys the host counts as its own people. One ratchet is red because of a file the branch adds. The fix is one line in that file. It is proven here (section 7.1) and not made here: it is the Integrator's (section 8, item 1). **Until it is made, "no new failure after the merge" is false by that one test.**

---

## 1. What the branch gives the posting loop

The journal's loop (master plan, section 10) uses the offered pool for two steps: **Post** (the stamp offers the entry's row from your own root domain) and **Gather** (the wall reads everyone's rows from the hosts you follow). The branch changes Gather and the hosts behind it. Post is untouched.

### 1.1 Guests on a host

Before the branch, a reader learned whose index to read on a host only from the host's `host:publications` ledger: the publishers an operator bound to the zone. A key that was merely allowed to store there (a friend, a tenant) could publish a pool that no follower ever read.

After it, `readOfferedPool` (`offered-pool.ts:346`) asks two things of each host, at once:

- the ledger, as before (`liveKeysOf`);
- the host's listing of who offers the pool, at `sign('pool:<meaning>')`, asked as `/<address>/?held` (`liveOfferersOf`, line 298). The answer is publisher keys, one per line.

The keys read are the ledger's first (its primary leads), then the listing's. A key that only the listing names is a **guest**: each member it offered carries `guest: true` (`OfferedMember`, line 231). The reader's own key on its own host is never a guest.

The listing is never proof. The reader still reads each key's signed index, takes the list that index names, and keeps the list and every member only when the bytes hash to the name asked. A host that lies can hide a key or name a stranger; it cannot forge a row.

A host without the listing answers 204 or 404 and the read is exactly what it was. Older hosts keep working.

### 1.2 Who offers a pool

`readOfferedPools` (line 407) is still the union across hosts, one row per signature. Each row now says who offered it where: `OfferedMemberUnion.offers` is one `OfferedBy { host, pubkey, guest? }` per host that held the row (the first key there that offered it). `host`, `pubkey` and `guest` at the top of the row are those of the first host in the order the hosts were given.

On the hosts, the listing is built from the signed indexes the host holds:

- **Worker** (`hypercomb-relay/blossom-worker/worker.js`): `noteOfferedPools` (line 2936) joins `INDEX_NOTES`. On an index write, every root key matching `^pool:([a-z0-9-]+:[a-z0-9:-]+)$` whose value is a signature adds the publisher to the listing at `sign('pool:<meaning>')`, and registers that address under `sign('pool:pools')` so the listing route serves it. A key the index dropped leaves the listing. Only keys `offersHere` (line 2914) admits are listed: the host's people (each zone's operator, every bound publisher, every `HOST_FRIENDS` key) and tenants whose standing is active or grace. A grant holder who is none of those is not listed. `isOfferedList` (line 2926) keeps a `pool:<x>:<y>` key that names something other than a `{ meaning, members }` list out of the listing.
- **Machine host** (`hypercomb-relay/relay.js`): `indexPoolMembers` (line 1781) lists a key at the same address when its index names `pool:<meaning>` with a signature, and only when the key is one of the relay's `--writers`. A participant admitted by `--allow-participants` is not listed.

`pool:journal:entry`, `pool:journal:setting` and `pool:cigars:record` all match the hosts' key pattern. The pattern is lowercase; the reader's own check (`isOfferedMeaning`) would accept capitals that no host would list.

### 1.3 Hosts that carry what they follow

A host can now hold a followed zone's pool itself, so a reader who follows only that host sees the rows, under their original authors, and still sees them when the origin is offline.

**The standing act.** Nothing is carried by default. A host carries a pool only while both hold:

- one of its people signed `follow:<zone>` in their index; and
- the pool's own key is listed (`hosts list pool:journal:entry`): by an operator on the worker (`carriedPools`, line 3016), by a writer on the relay (`carriedPoolOf`, line 1905). A host's listing takes at most 32 meanings (`MAX_LISTED`, `hypercomb-relay/host-listing.js:29`).

The followed zone is not asked. jwize, 2026-12-04: carrying needs no permission from the domain carried.

**The pickup** runs when the host's own listing of that pool is asked, at most once a minute per pool, bounded in time (`pickUpOffered`: worker line 3130, relay line 1990). For each followed zone it reads that zone's listing; for each key, the key's signed index from that zone, verified; the list the index names; every member the list names, each kept only when it hashes to its name. The author's index is held **unchanged**, never over one the key wrote here itself, and only over an older carried one. The key joins this host's listing as carried from that zone. A key the zone no longer lists, or whose index dropped the pool, leaves the listing once that zone answered in full. Bytes stay.

**What a row names.** A journal row names its document, and the document names its photographs and its words. The pickup copies the list and the members only.

- On the worker, every signature a newly carried member names is noted under `sign('host:carried')` with the zone it came from. The first read that misses it asks that zone only, keeps the bytes when they hash to the name (4 MiB at most), and notes what those bytes name in turn (`readThroughCarried`, line 3098). A miss is not asked again for a minute.
- On the relay, nothing a member names is copied. The relay's own comment says so: "B3 is the worker's".

Neither host carries an index signed by another key of the author's key list.

### 1.4 Two things the branch gives recipes, and not the journal

- **A kept row re-offered is the same row (B4).** A kept recipe tile carries the maker's entry signature in the `recipe-entry` slot (`RECIPE_ENTRY_SLOT`, `hypercomb-essentials/src/recipe/recipe-slot.ts:20`), and while the recipe is unchanged, lighting the tile offers the maker's own entry. This is recipe code. The journal's "bring home, keeping the maker's signature" (master plan, section 10) is a pattern to follow, with nothing here to call.
- **A guest's face on the shelf.** `PoolNode` has `host` (`pools/pool-node.ts:25`); `sourceParticipantNodes` keeps it; the shelf draws such nodes in their own group, "Guests of the domains you follow" (`pools/domain-shelf.element.ts:671`, key `pools.domains.group-guests`, present in all 14 catalogs). Those parts are generic. But turning `offers` into nodes (`recipe/recipe-entries.ts:531`) and telling the shelf who was found (`#announcePeople`, `recipe/recipe-catalogue-view.drone.ts:596`) are recipe code. The wall (W1-10) writes both for itself.

---

## 2. What the journal may rely on locally today

"Locally" means this checkout, vitest, and W0-15's fixture hosts on loopback. No deploy is involved.

| The journal may rely on | Where | Proven here by |
|---|---|---|
| `readOfferedPool` and `readOfferedPools` read a host's guests, mark them, and name who offered each row on each host | `pools/offered-pool.ts` | `pools/offered-pool.spec.ts`, 28 of 28 |
| `OfferedReadIo.offerersOf` can be injected, so a wall spec needs no network | `pools/offered-pool.ts:252` | the same spec; `recipe/recipe-pool.spec.ts` |
| The three exported bounds, by name (section 4) | `pools/offered-pool.ts:38, 40, 52` | the spec asserts each value |
| A guest node with its `host`, its hover title, and the shelf's guests group | `pools/pool-node.ts`, `pools/pool-sources.ts`, `pools/domain-shelf.element.ts` | their three specs, 102 of 102 |
| `relay.js` in this tree lists its writers at `sign('pool:<meaning>')`, and carries a followed zone's pool when a writer follows and lists it | `hypercomb-relay/relay.js` | `relay.integration.test.js`, `relay.carry.test.js`; the relay's whole suite, 230 of 230 |
| `worker.js` in this tree lists its people and tenants, carries, and reads a carried row's pictures on first miss | `hypercomb-relay/blossom-worker/worker.js` | `worker.spec.js` and the two key-list specs, 356 of 356 (see the note below) |
| The whole road on two real servers with no injected keys: a publisher no ledger names is read through the host's listing, as a guest | `recipe/recipe-sharing.hosts.integration.spec.ts` | 4 of 4 (see the note below) |

**A note on the worker in this worktree.** `worker.js:44` imports `@noble/curves/secp256k1`. The worker's package asks for `^1.9.0`, and this worktree has no `hypercomb-relay/blossom-worker/node_modules`; the shared install at `ROOT/node_modules` holds 2.0.1, which no longer exports that subpath. So as the tree stands, neither `node --test worker.spec.js` nor any vitest spec that imports `worker.js` loads. The two "356" and "4 of 4" results above were obtained by pointing that one specifier at the 1.9.7 the main checkout's worker package has installed, through a scratch resolve hook and a scratch vitest config under `/.tmp/W0-12/`. Nothing was installed or linked. The same load failure happens on `development` (the orchestrator's comparison run), so it was there before the merge. It matters to the journal: W0-15's fixture worker and W1-12's loop proof both load `worker.js`, and will meet it.

**For a relay fixture that carries from a loopback zone**, the relay must be started with `--allow-private-sources`; without it a zone named `localhost:<port>` or by IP is never read (`zoneBase`, `relay.js:1878`).

---

## 3. What works only once a host carrying it is deployed

None of these is the build's to do. Each is an outward act on jwize's word.

| For this to be true on a real host | It needs | Stated in the branch's plan (dated notes, not checked here) |
|---|---|---|
| A guest's journal rows on the Cloudflare host are read by followers | The worker running `noteOfferedPools`. A key is listed on its **next index write** after that; an index written before is not noted. | Live on `pluginthematrix-core` since 2026-12-04, version `cb6ac87c`. |
| A follower host on Cloudflare carries `pool:journal:entry` | The worker running `pickUpOffered`; one of its people having signed `follow:<zone>`; an operator having listed `pool:journal:entry`. | Live since 2026-12-04, version `2e2cbc9b`, with the read on first miss. The two standing acts are per pool and are not done for any journal pool. |
| The worker lists only real `{ meaning, members }` lists | The worker carrying commit `82d4c8d71` (`isOfferedList`), dated 2026-12-08. | Later than both recorded deploys, so presumably not live. Without it a non-list key such as `pool:features:participant` is listed too. The reader checks every list, so the journal is unaffected. |
| A journal pool on a machine host is read by followers at all | That relay restarted on this code. Until then a machine host serves no listing and no ledger, so a follower reads nobody there; only the publisher's own key reads back. | "It reaches a machine host when that relay is restarted on this code." |
| A machine host carries a followed pool | The same restart, plus a writer who follows the zone and lists the pool. | The plan's status paragraph still says this half is not built; it is (section 6). |
| A participant's hive reads guests | An essentials revision that carries the reader half. | "The reader half reaches hives with the next essentials package." |
| A visitor or a phone on a published door reads guests | That revision inlined by a worker deploy (master plan, OA-9). | Not in the branch's plan. |

The journal itself is excluded from the built package until W1-31, so nothing of it reaches a participant in any case.

---

## 4. The bounds left in `offered-pool.ts`

**Exported.** These three are the only bounds the journal may read by name. A journal spec reads them from the constants, never from numbers; W2-25 will change them.

| Exported constant | Value | Line | What it bounds | Before the merge |
|---|---|---|---|---|
| `OFFERED_MAX_MEMBERS` | `64` | 38 | Members one key offers of one meaning on one host. The publisher's list is refused above it; a list read from a host is rejected whole above it. | `64`, but one budget for the whole host, shared by all its keys |
| `OFFERED_HOST_MAX_MEMBERS` | `512` | 40 | Members one read takes from one host, across all its keys | did not exist |
| `OFFERED_KEYS_MAX` | `32` | 52 | Publisher keys read on one host: the ledger's, then the listing's. The reader's own key on its own host is added after the cut. | `KEYS_MAX = 8`, not exported |

**Not exported.** These bind the journal just as much, and cannot be read by name. If the wall needs one, the Pools steward exports it; nobody copies the number.

| Module constant | Value | What it bounds |
|---|---|---|
| `HOSTS_MAX` | `16` | Hosts one gathering asks |
| `LIST_MAX_BYTES` | `64 * 1024` | A list document |
| `MEMBER_MAX_BYTES` | `256 * 1024` | One member, unless the caller passes `maxMemberBytes` |
| `OFFERERS_MAX_BYTES` | `64 * 1024` | A host's listing of who offers a pool (new) |
| `LEDGER_MAX_BYTES` | `1_000_000` | A host's ledger |
| `CLOSURE_MAX` | `512` | Atoms one publish carries beside its members |
| `NAME_MAX` | `160` | A meaning's length |
| `HOST_TIMEOUT_MS` | `6_000` | Each request to a host |
| `HOST_CONCURRENCY` (from `sharing/bounded-fetch.ts`) | `6` | Hosts, keys and members asked at once |

**What follows from them.**

- One poster shows at most `OFFERED_MAX_MEMBERS` entries from one host. Publish cuts the lit members to the first `OFFERED_MAX_MEMBERS` before it sends (`membersFor`, `pools/pool-contributions.ts:138`), without a word. The 65th posted smoke is silently not offered. Each Publish replaces the list with what is lit now. This is W2-25's subject.
- A host answers with at most `OFFERED_HOST_MAX_MEMBERS` rows. Eight full lists fill it; the ninth key's rows are not read (the spec proves exactly this).
- At most `OFFERED_KEYS_MAX` keys are read on a host. Both hosts answer their listing sorted by key, and the reader takes it in that order after the ledger's keys. So when a host has more offerers than fit, the same keys lose on every read. The cut is stable, not fair, and there is no paging.
- One gathering holds at most `HOSTS_MAX` × `OFFERED_HOST_MAX_MEMBERS` rows, each up to `MEMBER_MAX_BYTES`, all in memory. A journal row is under 2 KB (CT4). The wall should pass `maxMemberBytes` near that, so a host cannot hand it large members.

**The hosts' own bounds mirror these and are not importable.** Worker: `CARRY_KEYS = 32`, `CARRY_MEMBERS = 64`, `CARRY_PASS_MEMBERS = 512`, `CARRY_LIST_MAX = 64 * 1024`, `CARRY_MEMBER_MAX = 256 * 1024`, `CARRIED_REFS_PER_ATOM = 64`, `CARRIED_REF_SCAN_MAX = 256 * 1024`, `CARRIED_REF_MAX = 4 * 1024 * 1024`, `PICKUP_TTL_MS = 60_000`, `PICKUP_PASS_MS = 6_000`. Relay: `CARRY_ZONES = 16`, `CARRY_KEYS = 32`, `CARRY_MEMBERS = 64`, `CARRY_PASS_MEMBERS = 512`, `CARRY_LISTING_MAX = 256 * 1024`, `CARRY_INDEX_MAX = 64 * 1024`, `CARRY_LIST_MAX = 64 * 1024`, `CARRY_MEMBER_MAX = 256 * 1024`, `CARRY_FETCH_MS = 3_000`, `CARRY_PASS_MS = 6_000`, `CARRY_TTL_MS = 60_000`. A package that raises a reader bound (W2-25) must raise the two hosts' with it, or a carrying host drops what the reader would have taken: a list longer than `CARRY_MEMBERS` is not carried at all.

---

## 5. What the journal must not assume

**About who is read.**

1. **That every poster on a host is read.** Only keys the host lists are found: the ledger's publishers, and the listing's keys. On the worker the listing admits the host's people and tenants in good standing. A poster admitted only by a grant is stored and never listed. So the procedure for first posters (H-01, D-13) must give a standing `offersHere` counts, or the poster's rows sit on the host unread. On the relay only `--writers` are listed.
2. **That every listed key is read.** See `OFFERED_KEYS_MAX` and `OFFERED_HOST_MAX_MEMBERS` above. A count shown on the wall is a count of what was read, never of what exists.
3. **That a guest appears the moment they post.** The worker notes the listing after it answers the index write, and only for an index written since the listing code was deployed. A carrying host picks up at most once a minute, within six seconds, and only when its listing is asked.
4. **That `pubkey` on a row is the entry's author.** It is the first key, in the order read, that offered that signature on that host; the ledger's keys are read before guests. A row someone else kept and offered again from the same host can be named under them. The wall reads the writer's profile name from "their" signed index (W1-10), so it must take the writer from the entry document, or accept this.
5. **That `guest` says anything about trust.** It says only that no ledger binds the key. The reader's own key is never a guest, even on a host where only the listing names it.
6. **That the listing proves anything.** It says whom to ask. A host can leave a key out.

**About the shelf.**

7. **That switching a guest off is kept.** The kept list (`pools:sources`) holds zones and nothing else; a participant node, which is what a guest is, is switched for the session only (`pools/pool-sources.ts`, header). Switching the hosting domain off does persist, and takes its guests with it.
8. **That the shelf learns of guests by itself.** The wall must build the nodes from `offers` and emit `SOURCES_NODES` itself (section 1.4).
9. **That the guests group shows on fixture hosts.** A guest's `host` is kept only when it is a dotted domain name with no port (`HOST_RE`, `pools/pool-sources.ts:147`). A fixture host named `127.0.0.1:<port>` or `localhost:<port>` loses it, and the guest is drawn under "People in the room". A wall spec that proves the group feeds the shelf a domain name.

**About what a host holds.**

10. **That a carried entry is whole.** A carrying worker fetches what the row names only when first asked, from the origin zone, up to 4 MiB a piece; if the origin is gone before that first read, the row is there and its document or photograph is not. A carrying relay never fetches them. The wall must draw a row whose document cannot be read.
11. **That unsharing removes an entry.** Clearing the key is a withdrawal: the row leaves listings, and the bytes stay on the host and on every host that carried them. Carrying needs no consent from the author's domain. The card beside the stamp (section 10 of the master plan: "a contribution stays until you unshare it") should not promise more than "it stops being listed".
12. **That "only me" is protected by anything in this file.** An entry that is never offered is never read; that is the whole protection. The offered pool has no notion of a private row.
13. **That other devices of one author are carried.** An index signed by another key of the author's key list is not picked up.

**About the journal's other roads.**

14. **That this helps a phone post.** Open entry pools are a separate road with their own listing and caps (master plan, section 1). Nothing in the branch touches them.
15. **That the rest of Track H is done.** The reader half of H-04 ("guests listed as offerers") is what this branch built. What Track H still owns is on the hosts: a sponsored guest does not exist, so `offersHere` cannot admit one.

---

## 6. Where the plans and the code disagree

The code wins in each case.

| Document | It says | The code |
|---|---|---|
| `pools-guests-and-follower-hosts-plan.md`, status | "Known limit: the shelf still heads that group 'People in the room'" | Fixed in `faedb503a`: guests have their own group. |
| the same, status | "the relay half of B2 is not built" | Built in `b3ff11d4a`, with `relay.carry.test.js`. |
| the same, B4 | written as work to do | Built for recipes in `807c5cf2c`. |
| the same, status | worker versions `cb6ac87c` and `2e2cbc9b` are live | `82d4c8d71` changed the worker four days later; the page does not say whether that is deployed. |
| `pools-as-relational-database.md`, the paragraph the branch adds | "Two parts of the owner's model are not built yet" | Both are built in this branch. |
| `cigar-journal-master-plan.md`, W1-10 | `readOfferedPools` at `offered-pool.ts:362` | Line 407. |
| the same, W2-25 | the 64-member bound at `offered-pool.ts:36` | `OFFERED_MAX_MEMBERS`, line 38. |
| the same, H-04 | guests listed as offerers is Track H work in `offered-pool.ts` | The reader half is in this branch (section 5, item 15). |
| the same, section 1 | the guest-key branch lets "one pool gather several posters" | True for the reader; on a real host only for keys the host lists (section 5, item 1). |

---

## 7. Proof: is there a new failure after the merge

**Yes, one.** It is in a test file the branch did not touch, and it is caused by a file the branch adds.

### 7.1 The new failure

`doctrine.spec.ts` › "no listener binds every interface by default" names `hypercomb-relay/relay.carry.test.js` as new drift.

- The file is new in `b3ff11d4a`. It did not exist at `1c64c2cc3`.
- The line is `relay.carry.test.js:159`: `again.listen(Number(zone.zone.split(':')[1]), '127.0.0.1', resolve)`. The listener **does** name loopback. The ratchet's pattern reads the first argument up to the first `)`, which here is inside `split(':')`, so it sees a `listen` with no second argument.
- The ratchet's own test, applied to the five relay files the branch changed, as they stood at each commit: at `1c64c2cc3` only `relay.js` matches, and it is on the allowlist; at `4de16aee0` `relay.carry.test.js` matches too. Script: `/.tmp/W0-12/listener-ratchet.cjs`.
- The orchestrator's run of the same spec on `development` (`f92c56e7c`) passes.

The guest branch's own tip (`b3ff11d4a`) contains the ratchet (it was added on 2026-08-16, commit `c39b8d5d6`) and the file, so pull request 267 carries the same red ratchet wherever this spec is run.

**The fix.** It belongs in the branch's file and never in the allowlist: name the port before the call, so the pattern can read the bind address. Line 159 becomes two lines:

```js
    const zonePort = Number(zone.zone.split(':')[1])
    await new Promise(resolve => again.listen(zonePort, '127.0.0.1', resolve))
```

The name is `zonePort`, not `port`: that test already holds `port` (the relay's own, line 133) in the enclosing scope.

**The fix is proven and not made.** This package owns no source file, so `relay.carry.test.js` is unchanged in the tree and the ratchet is still red: `npx vitest run doctrine.spec.ts -t "no listener binds every interface"` fails and names `hypercomb-relay/relay.carry.test.js` (rerun after the review, 2026-12-08). What was proven without touching the file:

| Proof | How | Result |
|---|---|---|
| The ratchet passes the fixed file | The ratchet's three patterns, read out of `doctrine.spec.ts` as it stands, applied to the file as it is and with line 159 replaced (`/.tmp/W0-12/carry-fix-ratchet.mjs`) | as it stands: offender, `.listen(Number(zone.zone.split(':')`; with the fix: clean, no match |
| The test still passes with the fix | `node --import ../../.tmp/W0-12/carry-fix-register.mjs --test relay.carry.test.js` in `hypercomb-relay`: a load hook hands node the file with that one line rewritten in memory, and refuses to run if line 159 is not the text above | 2 of 2 |
| The change applies cleanly | `git apply --check ../.tmp/W0-12/relay.carry.test.fix.patch` from `ROOT` (a check; it changes nothing) | applies |

**The fix alone does not turn the ratchet green while Stage 0A is in flight.** In the rerun the same ratchet named four more files, none of them the branch's and none in its diff: `scripts/journal-fixtures/lib/hosts.ts`, `scripts/journal-fixtures/lib/ports.ts`, `scripts/journal-fixtures/lib/worker-host.ts` and `scripts/journal-harness/serve.ts`. They are new, untracked files of this build's own Stage 0A (the fixture hosts and the harness), written after the baseline was taken; the baseline and the orchestrator's rerun of it both named `relay.carry.test.js` only. Each names loopback in a form the pattern cannot read: `server.listen({ port, host })` (an options object, so the pattern sees one argument) and `server.listen(port, HOST, …)` (a constant that is not `process.env.X || '127.0.0.1'`). They are not counted against the merge. They are their owners' to fix, the same way: `listen(port, '127.0.0.1', …)` with a string literal, or a name declared as `process.env.X || '127.0.0.1'`.

### 7.2 What the branch touched, run here

| What | How | Result |
|---|---|---|
| The nine vitest specs in the diff | `npx vitest run <the nine paths>` from `ROOT` | 8 files pass, 267 tests; `recipe-sharing.hosts.integration.spec.ts` does not load (the `@noble/curves` subpath, section 2) |
| That integration spec | the same, with the scratch config that resolves the worker's dependency | 4 of 4 |
| The two relay test files in the diff | `node --test relay.carry.test.js relay.integration.test.js` in `hypercomb-relay` | 19 of 19 |
| The relay's whole test script (`"test": "node --test *.test.js"`) | the same, all files | 230 of 230 |
| The worker's test script (`node --test worker.spec.js key-lists.spec.js key-lists.worker.spec.js`) | as it stands | does not load: the same subpath |
| The worker's test script | with the scratch resolve hook | 356 of 356 |
| The listener ratchet | `npx vitest run doctrine.spec.ts -t "no listener binds every interface"` from `ROOT` | fails. The baseline and its rerun: names `hypercomb-relay/relay.carry.test.js` only. Run here after the review: that file, and four new Stage 0A files that are not the branch's (7.1) |
| Essentials typecheck | `npx tsc -p hypercomb-essentials/tsconfig.json --noEmit` | no error in a file the branch changed. First run: 22 errors (20 in spec files that are not in the diff, 2 in another Stage 0A builder's `decor-stage.ts`). Second run: 40 (the same 20, and 20 in another Stage 0A builder's `journal/choices/resolve-by-word.spec.ts`). The count moves with the other builders' files; the 20 that were there before do not. |

Every row but the ratchet's was run twice on 2026-12-08, once when this page was written and once after its review, with the same result each time except the typecheck count, as said. The ratchet was run as a spec only after the review; before that its result was read from the baseline.

The relay's tests start relay children on free ports for a few seconds each. `relay.js` has no bind option and listens on every interface (`relay.js:3500`); the tests reach it at `127.0.0.1`. Every child was stopped by its test.

### 7.3 The baseline, test by test

The orchestrator's baseline (`/.tmp/journal-harness/baseline/vitest-pre-wave0.json`) was taken **after** the merge: 1,266 files, 16,064 tests, 22 failed, and one file that did not load. So it cannot by itself say what was red before. Two more of the orchestrator's runs separate the cases: a rerun of the failing files on this tree, and a run of the same files on a `development` worktree at `f92c56e7c`.

"In the diff" means the test's own file is one the branch changed.

| Failing test | In the diff | Rerun here | On `development` | Counted as |
|---|---|---|---|---|
| `doctrine.spec.ts` › no listener binds every interface by default | no | fails | passes | **new with the merge** (7.1) |
| `icons.spec.ts` › ships exactly the icons the source renders (dev, web, shim: 3 tests) | no | fails | fails | there before |
| `parked-panel-toggle.spec.ts` › hosts: the toggle reads the screen | no | fails | fails | there before |
| `hypercomb-shared/core/theme-words.spec.ts` › no default catalog calls anything a pheromone | no | fails | fails | there before. It reads `en.json`, which the branch did change, but the keys it names are `slash.interest` and `slash.deposit`; the branch added only `pools.domains.group-guests`. |
| `hypercomb-essentials/src/sharing/publish-gesture.spec.ts` › every file that touches content:wrote is accounted for | no | fails | fails | there before. No file in the diff contains `content:wrote`. |
| `scripts/lounge3d/lounge-3d.spec.ts` (2 tests) | no | fails | fails for another reason (Pixi not installed in that worktree) | there before; the master plan names this spec as red, and the branch touches nothing it bundles |
| `hypercomb-dev/try-page-door.spec.ts` › the website trial door | no | times out | passes | there before; a 5-second timeout under load |
| `hypercomb-core/src/core/mathematically-backed-truth.spec.ts` (E3, E6: 2 tests) | no | E3 passes, E6 times out | passes | there before; timeouts under load |
| `hypercomb-essentials/src/mail/mime.spec.ts` (2 tests) | no | one times out, one misses its time threshold | passes | there before; timeouts under load |
| `hypercomb-essentials/src/sharing/host-sync.verdict.spec.ts` › BCL-7 / TS-5 | no | that test passes, another in the file fails | passes | there before; a count taken inside a time window, load-dependent |
| `hypercomb-core/src/core/derivation.spec.ts`, `molecule-address.spec.ts`; `hypercomb-essentials/src/commands/lightbox-forget.spec.ts`, `history/pool-bag-collision.spec.ts`, `sharing/folder-sync.spec.ts`, `sharing/swarm-link.spec.ts` (1 test each) | no | pass | not run | there before; each a 5-second timeout in the full run |
| `hypercomb-essentials/src/pools/offered-pool.spec.ts` › gives every key its own budget, and the host one total | **yes** | passes | the test does not exist there | **investigated: not a failure of the code.** The branch added this test. In the full run it hit the 5-second timeout (5,064 ms); alone it passes in 65 ms, with the file at 28 of 28, and it passed in the orchestrator's rerun. |
| `hypercomb-essentials/src/recipe/recipe-sharing.hosts.integration.spec.ts` (the file does not load; 0 of its 4 tests ran) | **yes** | does not load | does not load | **investigated: there before.** The import that fails is `worker.js:44`, identical at `1c64c2cc3`. With the dependency resolved, 4 of 4 pass, including the test the branch rewrote. |

That is all 22 failing tests and the one file. Thirteen of the 22 are timing: twelve 5-second timeouts and one count taken inside a time window, in a full run on a machine that was doing other work. None of those is in a file the branch changed except the one investigated above.

### 7.4 Not run

- The whole vitest suite, before or after. The orchestrator's baseline stands for it.
- Any spec at `1c64c2cc3` itself. The pre-merge state was judged from the `development` run, from `git show` of the files at that commit, and from the ratchet script.
- The listener ratchet as a spec with the fix in place. It reads the file from disk, and the file is not this package's to change; the fixed text was put through the ratchet's own patterns instead (7.1). The Integrator's two commands in section 8 close this.
- Anything against a real host.

---

## 8. For the Integrator and the stewards

1. **The red ratchet. Open, and the only thing between this package and its proof.** Change `hypercomb-relay/relay.carry.test.js:159` to the two lines in 7.1: by hand, or with `git apply ../.tmp/W0-12/relay.carry.test.fix.patch` from `ROOT` while that scratch file exists. Do it on the guest branch so pull request 267 is green too, then merge again; or directly on `journal/integration`. Never add the file to the ratchet's allowlist. Then run both:
   - `npx vitest run doctrine.spec.ts -t "no listener binds every interface"` from `ROOT`: `hypercomb-relay/relay.carry.test.js` must be gone from its list. It is green only when the four Stage 0A files named in 7.1 are fixed by their owners too;
   - `node --test relay.carry.test.js` in `hypercomb-relay`: 2 of 2.

   Until then the G0 baseline carries one failure that is the branch's, and the sentence "no new failure after the merge" may not be written anywhere.
2. **The worker does not load in a worktree.** W0-15 and W1-12 need `@noble/curves/secp256k1` to resolve to a 1.x there. This is a choice for the Integrator: the rules forbid an install or a link in a worktree. The scratch hook and config under `/.tmp/W0-12/` show one way that changes nothing.
3. **The generated keys facade is stale.** `hypercomb-essentials/src/essentials-keys.ts` (generated, ignored) lists `OFFERED_MAX_MEMBERS` and not `OFFERED_HOST_MAX_MEMBERS`, `OFFERED_KEYS_MAX` or `OfferedBy`. It is corrected by the next run of the generators. Nothing imports them from the facade today.
4. **Pools steward.** If the wall needs `HOSTS_MAX` or `MEMBER_MAX_BYTES` by name, export them. Consider moving the `offers`-to-nodes mapping out of recipe code so the wall and recipes share one.
5. **Docs steward.** The three stale statements in `pools-guests-and-follower-hosts-plan.md` and the one in `pools-as-relational-database.md` (section 6) belong to the guest branch's own pull request.
6. **H-01.** Write into the first-posters procedure that a poster must be given a standing the host lists (section 5, item 1).
