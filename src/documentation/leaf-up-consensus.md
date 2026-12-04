# Leaf-up consensus: governance by Merkle tally

**Status, 2026-11-29.** A design. Nothing in it is built. It sits on top of
[community-safety-index.md](community-safety-index.md): it needs that doc's safety claims (step 2 there)
and requirements (step 3) before any of this can run.

**Decided by jwize, 2026-11-29:** *"count domains, many roots, safety only for now"*, and a community
is counted afresh on member change. **2026-11-30:** no new primitives; pools of meaning are the scaffold.
Read against the doctrine codex the same day: see [How this speaks the doctrine](#how-this-speaks-the-doctrine)
and [Decisions](#decisions).

## The idea

jwize, 2026-11-29:

> *"One of the initial years ago grandiose ideas was is it possible to create a digital governance that
> works … the trust communities start to be trusted by the participants by them hosting their trusted lists
> of signatures that are allowed to run in your hive. But at some point we have to work from our leaf level
> down to the root to verify these trusts … each community does a Merkel vote between [its] hierarchy of
> connected communities or maybe it's colony … it creates a secured consensus all the way to the root. And
> then if there's anomalies we can start to explore the actual communities and see who's part of them and
> whether they can be trusted. Now it's time to formalize this democratization."*

So the votes go **up** and the checks go **down**:

- **Up.** Each participant hosts their trusted list. Each community tallies its members' lists into one
  signed result. Each colony tallies its communities' results. The tallies compose to a root.
- **Down.** From any root, anyone can follow a Merkle path to the communities, the members and the claims
  that put a signature on the list, and recompute every step.
- **Anomalies.** Where a recomputation fails, or a community disagrees sharply with its siblings, that is
  where you look: who its members are, and whether you trust them.

## The one property that makes it work

A tally here is **not** an opinion of whoever counted. This is axiom `M1`: a deterministic computation
([deterministic-computation.md](deterministic-computation.md)):

```
tally = rule(inputs)        where every input is a signature, and the rule is a signature too
```

Anyone holding the inputs and the rule gets the same result, byte for byte. A community's tally is
therefore never trusted, only **checked**. If the result signature does not match the recomputation, the
tally is false, and anyone who attested it vouched for something false, which is evidence against them.

That is what most digital democracy lacks: an open count that anyone can redo. Content addressing gives it
to us for free. The question being voted on helps too: a safety claim is about **fixed bytes**, so anyone
can re-read the bytes. The votes can be re-checked, not just counted.

## The shape

The words keep their 11-14 meanings ([glossary.md](glossary.md)):

| Level | What it is | What it is made of |
|---|---|---|
| **participant** | one key, one hive | their own safety claims (`safety:<subject>` in their signed index) |
| **community** | your domains | the domains and keys enrolled in it |
| **colony** | a group of related communities, any source of domains | the communities enrolled in it |
| **root** | the colonies **you** chose to read | the colonies named in your requirements |

Nothing contains anything (`A2`, `A5`): a member **enrols** by wearing the community's mark, and a
community enrols in a colony the same way. Colonies may enrol in colonies. A community can enrol in more
than one colony, so the structure is a **Merkle DAG, not a tree**. Each count takes a leaf once, by its
domain and by its key, however many paths reach it.

## No new primitives: pools of meaning are the scaffold

jwize, 2026-11-30: *"don't the pools of meaning act as the scaffold for this? We don't want to introduce
any new primitives."* They do. Every part is something the doctrine already has (axiom ids from
`doctrine.codex`):

| Part | What it already is | Axiom |
|---|---|---|
| A participant's trusted list | Their signed index, holding `safety:<subject>` claims | `M1` |
| Where claims gather | The pool `sign('safety:<subject>')` on every host, read as a union | `P1`, `M3` |
| Belonging to a community | The **group mark the member wears**, inside the member's own signed bytes | `A3`, `M2` |
| The community's own list | A **sealed enumeration**: member signatures sorted, one per line, signed by its keeper | `M2` |
| A colony | Communities enrolled the same way: a mark worn, and the colony keeper's sealed enumeration | `A5` |
| The pool directory | A replica's memory of those two. Where you *find* members, never the proof of them | `P6`, `M2` |
| The history of a node | Each sealed enumeration is a whole state with its own signature; the keeper's index names the newest, and older ones stay valid | `H1`, `H2` |
| The rule | A resource, named by signature | `I2` |
| A tally | A **derived record**, keyed by the signature of its inputs ([derivations.md](derivations.md), dialect `tally`) | `D1` |
| Checking a tally | Recomputing it from its inputs, trusting nobody; agreement is an attestation | `M1` |
| Your root | Your requirements resource: the colonies you take from | `T5` selection |
| The readings (`safetyOf`, `spotIn`, `recordOf`) | Pure functions over the above; cached in the optimize phase, never truth | `D2`, `D4` |

**Truth stays where it already lives** (`P6`): in each participant's signed bytes (what they claimed, which
marks they wear) and in each keeper's sealed enumeration (whom they admit). A pool is how those are found
across hosts. A tally is derived from them, so a cold reader with no tally at all reaches the same answer
(`D2`, `D3`). That is why the tally needs no record kind of its own, and why nothing here is a new
primitive.

### Leaf: a participant's trusted list

Nothing new. The leaf is the set of safety claims a participant already signs into their own index
(community-safety-index.md §1). Hosting your list is hosting your index (`T1`: sharing requires hosting).
"The participant hosts their trusted list" is literal.

### Node: enrolment both ways, and a sealed enumeration

Belonging takes two signatures, and a member counts only where both agree:

- **The member enrols.** A tile in their hive wears the community's mark, and their published head covers it. This is a fact inside the
  member's own signed bytes, so nobody can enrol you, and leaving is your own act: a withdrawal (`T9`).
- **The keeper admits.** The community's keeper seals its enumeration: the member signatures, sorted, one
  per line, signed (`mathematically-backed-truth-research.md`, "the sealed enumeration"). Two replicas with
  the same set produce the same atom whatever their history, and one extra member is a different signature.

A directory listing is never an input to a count (`M1`). The pool on a host is where a reader discovers
enrolments; what gets counted is the sealed enumeration and each member's own signed bytes.

A pool converges only under union (`M3`), so a member leaving is never an edit to a shared set. It is the
member's withdrawal and the keeper's next sealed enumeration: a new signature, with the old one still valid
for anyone who pinned it (`H2`).

### Naming: the group mark

jwize, 2026-11-30: *"Yes, group mark"*. A community is named the way every set already is
([group-signatures.md](group-signatures.md), `A3`):

```
communityMark = sign('group:community:<keeper domain>:<name>')
colonyMark    = sign('group:colony:<keeper domain>:<name>')
```

- **The mark is a referent with no bytes behind it.** It is not a pool and not a root address, so no user
  name mints one (`P5`). The `group:` prefix keeps it clear of every bag and pool by construction.
- **Two hives that spell the same meaning agree on the mark without exchanging a message.** That is what
  lets a member enrol on their own host and a reader find them from any other.
- **The meaning is scoped by the keeper's domain, and always carries a name after it** (jwize, 2026-12-01,
  taking the recommendation). A community is "your domains", so the domain that keeps it is its natural
  scope, and it ties the name to something that costs money and time to hold. The name is never left off:
  a spelling is permanent, so a keeper's first community must not take the bare domain and leave no room
  for a second.
- **The mark names; it never authorises.** Anyone can spell a meaning and wear the mark. What counts is the
  keeper's sealed enumeration, signed with the keeper's key and kept in the keeper's own signed index.
  Wearing the mark without being admitted is an enrolment nobody counts; being listed without wearing it is
  an admission the member never accepted. Only both together are membership.
- **A spelling is permanent.** `sign()` of a new spelling is a different community forever. Renaming one is
  a migration that members choose to follow, never a rename.

### What already exists for this (read 2026-12-01)

The showcase record and `community:hosts` were read before anything was designed further. The pattern this
section needs is already built, three times:

| Need here | Already built | Where |
|---|---|---|
| A mark worn to say "I belong to this" | A branch wears `host:<zone>`: `groupSignature` of the relation, a pure referent, one membership per host | `sharing/community-hosts.ts` |
| Wearing and dropping a mark | `wearEnrollment`, `dropEnrollment`, `enrollmentsIn`, `relationMeaning(family, name)` | `pheromones/enrollment.ts`, `enrollment-acts.ts` |
| One signed record per zone, kept in the hive and named in the signed index | `showcase:<zone>`: a resource in the hive, the same bytes named in the owner's signed index, written with compare-and-swap so two devices never lose each other's change | `sharing/showcase-record.ts`, `showcase-bridge.ts` |

So:

- **Enrolment is `wearEnrollment` with the meaning `community:<keeper domain>:<name>`.** A tile in the
  member's hive wears the group decoration, exactly as a branch wears `host:<zone>`. It commits as one
  layer, undoes like anything else, and becomes a fact others can count once the member publishes it.
  Which tile wears it is a build decision; the hive's root is the obvious candidate.
- **The sealed enumeration follows the showcase record.** One record per community, a resource in the
  keeper's hive, named in the keeper's signed index, written with the same compare-and-swap.
- **`community:hosts` is a different fact and stays as it is.** It is the hosts *you carry*: your own
  selection, which names nobody. A community's member list is the keeper's statement about others. The two
  must not be merged, for the reason `community-hosts.ts` gives: a fact about what you have and a fact
  about a relation are not the same fact.

One thing this reading changed: I had written that the mark lives "in the member's signed index". Today a
mark is a decoration on a tile, which reaches the signed index only through a published head. The proof is
the same (it is inside the member's signed bytes, `M2`); the place is the tile.

### The tally: a derived record

```json
{
  "v": 1,
  "kind": "tally",
  "from": ["<sig of the sealed enumeration>", "<each member's index signature that was read>"],
  "tool": "<sig of the rule resource>",
  "rows": "<sig of the result rows, sorted by subject>"
}
```

- **Keyed by its inputs, never by name** (`D1`). The same enumeration, the same member indexes and the same
  rule give the same record for everyone. Any input changing is a new key with no record yet.
- `kind: "tally"` is a **dialect**, a member of `derivation:dialects` like `minify`, in **reproduce** mode:
  the transform is deterministic, so the answer to "is this tally right" is yes or no.
- `tool` is the rule, so the rule is data, chosen and named by signature (`B2`).
- **Never load-bearing** (`D2`). No layer references a tally and no gate requires one. A reader who holds
  none computes the same rows cold. Anyone may derive it; a community that stands behind a count is one
  more attester.

A **result row** carries counts, never a yes or no:

```json
{ "subject": "<sig>", "as": "page", "level": "sealed",
  "domains": { "vouch": 6, "flag": 1, "of": 9 },
  "keys": { "vouch": 14, "flag": 1, "unclear": 2, "of": 31 },
  "flaggedBy": ["<sig of a flag path>"] }
```

- **`domains` is the count that rules.** A domain vouches for a subject when at least one key on it vouches
  and none flags; it flags when any key on it flags. The sealed enumeration lists the domains it holds, so the
  count is checkable like everything else. Keys are free; domains cost money and time, so the domain is the
  unit a reader rules on.
- **`keys` is shown, never ruled on alone.** It says how many people stood behind the domains, and a jump in
  it with no jump in `domains` is the "swarm of new keys" anomaly.

### The rule

A rule is a small, pure function over result rows: given the children's rows for a subject, produce this
node's row. The default rule:

```
domains   = per distinct domain, its vouch or flag, summed  (each domain once, however many paths reach it)
keys      = per distinct key, its claim, summed             (each key once)
flaggedBy = union of children's flaggedBy, each extended by one step of path
```

Two rules matter more than the arithmetic:

1. **Counts travel up, never verdicts.** If each level kept only "admitted / not admitted", a majority of
   majorities would decide (51% of 51% of 51% is about 13% of the leaves). Carrying counts keeps the root
   honest about how many domains, and how many people, actually stood behind a subject.
2. **Flags always travel up, with their path.** One `unsafe` claim anywhere below is visible at the root,
   with the route down to who made it. A flag is never outvoted on the way up. Whether a flag *holds back*
   the subject is the **reader's** rule (`heldBy` in their requirements), not the tally's.

### Down: the proof

For any subject at any root there is a path:

```
your requirements → colony's sealed enumeration → community's sealed enumeration
                  → member's signed index → the safety claim → the bytes
```

Each step is a signature inside signed bytes: an enrolment mark, a line of a sealed enumeration, a claim. Checking a count is re-deriving its tally: fetch what
`from` names, run the rule `tool` names, compare `rows`. The reader never needs to trust a host, a
deriver, or a colony: only the signatures.

### Anomalies

An anomaly is anything a reader can compute and point at:

| Anomaly | How it is found | What it means |
|---|---|---|
| **False tally** | Re-deriving a tally disagrees with its `rows` | Whoever derived or attested it vouched for a count that is not the count. Hard evidence |
| **Missing input** | A signature in `from` cannot be fetched from any host | The tally cannot be checked. Treated as unverified, never as true |
| **Outlier** | A community vouches for a subject that its sibling communities flag, or the reverse | Look at its members |
| **Echo** | Many vouches cite the same `checked` resource | One check copied many times. Counted once (see Independence) |
| **Late flag** | A subject a voice vouched for is later flagged with evidence | That voice's track record, a reading anyone can compute |
| **Swarm of new keys** | A community's `of` jumps with keys that have no history | Likely a Sybil wave (see the critique) |

"Explore the actual communities and see who's part of them" is following the path down from the anomaly:
the community's sealed enumeration names its members, their signed indexes hold their claims, the claims name what
they checked.

### Independence

A vouch counts once per distinct `checked` resource. Fifty keys that all cite the same agent's reading are
one reading. This keeps the count about **checks**, not about how many keys repeated a check.

## How a reader uses it

There are many roots, never one: **your root is the colonies you list**. A root is not a gate. It is one more
voice in your requirements (community-safety-index.md §3):

```json
"sealed": { "voices": "<sig of a list>", "need": 1, "tallies": [
  { "node": "<sig of a colony>", "minDomains": 5, "maxFlaggingDomains": 0 }
] }
```

`safetyOf(sig)` reads the tallies you listed, verifies the path it relies on, and reports it in the
"vouched by" line:

> Runs sealed: 6 domains (31 people) across 4 communities in the Makers colony, no flags. Checked through 2
> hosts.

Two hives reading different colonies over the same claims can reach different answers, and both are right
about what they read. Nothing ships a default root: a new hive reads its own key and the people it follows,
as the safety index's defaults already say, until its participant lists a colony.

## Edge, not centre

This is edge computing: every hive computes its own reading. So **everyone's governance is different, and
the difference can be checked.** jwize, 2026-11-29: *"everybody's tally and everybody's governance is
verifiably different but you can look at anybody's governance and verify your spot."*

### The middle is shared, only the top is personal

A community's sealed enumeration and its tally are content-addressed: the same signatures for everyone who reads them. What differs between
two hives is only the top: which colonies each lists, and how strict each one's requirements are. That
tells a reader what a difference means:

| Where two readings differ | What it is |
|---|---|
| **At the top**: different colonies, different requirements | A choice. Both readings are right about what they read |
| **At a shared node**: a re-derivation does not match a tally someone attested | A fault: the false-tally anomaly, evidence against whoever attested it |

Comparing two roots is a Merkle comparison: walk both from the top and descend only where the signatures
differ. The first differing node is where the two governances part, and whether it is a choice or a fault
follows from the table.

### Your spot in anyone's governance

Your spot is your domain and your claims, counted in a community, counted in the colonies above it. Given
any root, you can ask:

```
spotIn(root, domain) → { counted: [path from root to your claim, every step verified] }
                     | { left: <where and why: a rule excluded you, a community does not list your domain,
                                 a tally is behind your latest claim, an input could not be fetched> }
```

Every published enumeration and every tally derivation can be read by anyone, so you can always check your spot in any community's or colony's count. To
check it in someone's **whole** governance, you also need how they read the tallies: their requirements.

### Requirements are publishable, by choice

jwize, 2026-11-29: *"requirements publishable by choice"*.

- **Your requirements are yours, and private by default.** They are a resource in your hive
  (community-safety-index.md §3) and stay there until you say otherwise.
- **Publishing is one act you choose.** It puts your requirements' signature in your own signed index as
  `safety:requirements`; the worker notes it into `sign('safety:requirements')` like any other claim, and
  the last one you publish wins. Withdrawing it is your own act too: your index stops naming it, and copies others already hold stay
  valid bytes (`H2`, `H4`). Nothing publishes them on your behalf, and
  no feature, host or community may require it.
- **Published, your governance can be checked by anyone.** They can compare it with their own, verify their
  spot in it, and see whose judgement you rely on.
- **Published, it can be adopted.** Someone can point their requirements at yours by signature, or copy it
  and change it. That is the fastest way to upgrade, and the reader's line names whose requirements they
  adopted.
- **Unpublished, nothing is lost but the outside check.** You still read the same public tallies; only you
  can verify your own reading. A reader never treats an unpublished governance as suspect for being
  unpublished.

## Integrity is membership

jwize, 2026-11-30: *"the members of the community are essentially the integrity of the community. If the
trust goes down people don't follow them."*

A community has no authority of its own. Its integrity is its members, and its standing is how many keep
following it. No one is banned, punished or voted out: when trust drops, people stop following, and the
community's weight falls with it.

### The loop

- **Following is the only sanction.** A reader drops a colony or community from their requirements and it
  stops counting in their root. That is one reader's edge decision; there is no central body to appeal to
  or to capture.
- **Leaving is counted.** When domains leave a community, its `domains` count falls in every tally above
  it, as soon as the enumeration changes. Staying is a standing vouch for the community.
- **It runs both ways.** Members vouch for the community by staying in it; the community vouches for its
  members by admitting them in its sealed enumeration. A community that admits bad members exposes everyone
  who follows it, so the people following it have reason to watch whom it admits.

### Trust needs a reason you can check

Leaving because others left is herd behaviour, and a rumour can empty a sound community. So the reason
travels with the community, as a **track record** computed from the anomaly readings, never from who left:

| Reading | What it says about a community |
|---|---|
| **Late flags** | Signatures it vouched for that were later flagged with evidence, and by whom |
| **False tallies** | Tallies it signed that did not match a recomputation |
| **New-key waves** | Jumps in `keys` with no jump in `domains` among its members |
| **Echo** | Vouches among its members that cite one `checked` resource |
| **Clean record** | Signatures it vouched for that were checked again later and held |

```
recordOf(node) → { since, vouched, lateFlags: [path], falseTallies: [tally sig], waves: [epoch], held }
```

`recordOf` is a reading anyone can compute from public tallies and claims, the same way for everyone, and
the reader's line carries it:

> Makers colony: 412 signatures vouched since March, 3 later flagged (paths), 0 false tallies.

Each number opens its evidence, down to the claim and the bytes. A follower leaves, or stays, because of
something they can check.

### Following stays cheap, in both directions

If dropping a community is costly, a failing one keeps its weight by inertia; if joining one is costly, a
sound newcomer never gains any. So:

- Dropping or adding a colony is one change to your requirements, and takes effect on your next reading.
- Adopting someone's published requirements (Edge, not centre) moves you to their choice of colonies in one
  step, and the line names whose you adopted.
- Your own history remembers what you followed, as it remembers everything (`H2`). Nobody else keeps that,
  and nothing holds you to it.

## Order of work

1. The safety index's own steps 2 and 3 (claims, requirements, `safetyOf`). Nothing here works without them.
   **This is next** (jwize, 2026-12-01): the claim before the tally, since until people can sign claims
   there is nothing to count. Built: the claim (2026-12-01), then requirements, `safetyOf` and reading
   named voices by key (2026-12-03). A colony can already be named in requirements, by its group mark; it
   is kept and reported as unread until step 2 here gives a count that can be re-derived.
2. The group mark as the enrolment mark (`wearEnrollment`), and sealed enumerations for a community on the
   showcase record's pattern, the `tally` dialect in `derivation:dialects`,
   and the default rule as a resource. A community can be tallied and anyone can re-derive and attest it.
3. Colonies: communities enrolling the same way, DAG dedupe by domain and by key.
4. `tallies` in requirements, and the line that says so. Publishing your requirements by choice, and
   `spotIn`.
5. The anomaly readings: false tally, outlier, echo, late flag. Comparing two roots. A window that walks the
   path down.
6. `recordOf` and the track record in the reader's line, so following follows evidence.

---

## Critique

I think the idea is sound, and it fits what is already here unusually well. Here is where I think it is
strong, where it would break as first stated, and what I changed above because of it.

### Where it is strong

- **Recomputable counts are the real breakthrough.** The weakness of every e-voting system is that you must
  trust whoever counts. Here nobody counts on your behalf; every tally is a pure function of signed inputs.
  That is the part I would lead with when explaining it.
- **The subject is checkable.** Voting on "are these exact bytes safe to run sealed" is close to a factual
  question: the bytes never change, and anyone can re-read them. Governance usually fails on questions of
  value, where there is no ground truth to fall back on. Starting with safety gives the system a long run
  of decisions that can be proven right or wrong, which is how voices earn track records.
- **It needs almost no new machinery.** Signed indexes, pools by `sign(meaning)`, worker notes, Merkle
  layers, history as epochs, rules as resources, derivations and attestations: all exist. The tally is a
  derivation dialect, which is data, not a primitive.

### Where it breaks as first stated

1. **A Merkle tree gives integrity, not consensus.** The root proves *what was counted*, not that it is
   right. "Secured consensus all the way to the root" is true only in the narrow sense that nobody can lie
   about the count. The consensus is the rule; the tree is the receipt. I would say it that way, so no one
   reads a root as "verified safe".

2. **Keys are free, so counting keys is Sybil-open.** One person can mint a thousand keys and a community to
   hold them. Pure leaf counting at the root would let them outvote everyone. What resists this already
   exists: **domains cost money and take time to hold**, and a community is "your domains". So above the
   community level, the natural unit is the domain, not the key. A colony rule can count communities (or
   domains), weight them by age and track record, and treat a wave of new keys as an anomaly rather than a
   majority. I left key counts in the rows but would not let a reader rule on them alone.

3. **One global root would become the authority it was meant to replace.** If there is *the* root, it is
   the thing to capture: bribe or flood the top colonies and the whole tree follows. It would also break
   the doctrine that the consumer decides and that there is never a hardcoded verified list. So in this
   design **there is no single root**. Your root is the colonies *you* chose. Two people can read different
   roots over the same claims and both be right about what they read. The global picture is the union
   index, a reading, never a gate.

4. **Majorities compound on the way up.** If each level passes only a yes or no, a small minority of
   leaves can decide the root, and dissent vanishes. Hence counts, not verdicts, and flags that always
   travel up with their path.

5. **A hierarchy assumes someone decides who belongs where.** Colonies are "any source of domains, your
   own included", so they overlap. That makes it a DAG, and a DAG double-counts unless each tally dedupes
   by leaf. It also means "the hierarchy" is chosen, not given: a colony's member list is itself a claim
   someone signed, and should be checked like one.

6. **Rubber-stamping.** Most people will not read bytes; they will copy a friend or an agent. Without
   independence, a single agent's reading copied by a thousand keys looks like a thousand checks. Counting
   by distinct `checked` resource fixes the arithmetic, though not the habit.

7. **This is open voting, and that is right for safety but not for everything.** Every claim is public and
   signed by its author. For "is this script safe" that is a feature: a voice's record is what gives it
   weight. For governance of values (who may host, what a community allows), public ballots invite
   pressure and retaliation, and secret ballots break recomputation. I would not stretch this machinery to
   value questions until there is a separate answer for those. Building the safety case first, and seeing
   it work, is the honest path to "a digital governance that works".

8. **Liveness.** A tally is a snapshot. Without epochs, a reader cannot say which count they read or when it
   went stale. Hence `from`, and each sealed enumeration being a whole state. Hence also a fresh tally whenever a member changes (Decisions).

### What I would watch

- **Who tallies.** Anyone can derive a community's tally; the community just attests the one it stands
  behind. A rival's re-derivation that disagrees is a false-tally anomaly against the attesters. That is
  healthy, and the reader should show both.
- **Cost of re-deriving.** Recomputing a colony means fetching every input. The collapsed-compute
  principle helps (a verified tally signature is memoized), and readers can verify only the path they rely
  on, not the whole tree.
- **Track record is the long game.** The anomaly readings, especially the late flag, are what turn this from
  counting into reputation over time. They deserve as much care as the tally itself.

## Decisions

jwize, 2026-11-29, answering the open questions: *"count domains, many roots, safety only for now"*.

- **Count domains.** Above the participant, the unit a reader rules on is the domain. Key counts travel with
  it and are shown, never ruled on alone (critique point 2).
- **Many roots.** There is no single or default root. Your root is the colonies you list in your
  requirements; the global picture is the union index, a reading, never a gate (critique point 3).
- **Safety only for now.** Tallies answer one question: is this signature safe, at which level. Questions of
  value (who may host, what a community allows) stay out until there is a ballot answer for them
  (critique point 7).
- **A fresh tally on member change.** jwize, the same day: *"On member change"*. In the doctrine's words:
  derive on miss. See below.
- **Requirements are publishable, by choice.** Private by default, published only by your own act, never
  required. See [Edge, not centre](#edge-not-centre).
- **Named by the group mark.** jwize, 2026-11-30: *"Yes, group mark"*. `sign('group:community:<keeper
  domain>:<name>')`, worn by members; the keeper's sealed enumeration is what counts. See
  [Naming](#naming-the-group-mark).
- **No new primitives.** jwize, 2026-11-30: pools of meaning are the scaffold. Belonging is a mark
  worn plus a sealed enumeration, pools are where they are found, a tally is a derived record, checking is
  recomputation, readings are derived caches. See
  [No new primitives](#no-new-primitives-pools-of-meaning-are-the-scaffold).
- **Integrity is membership.** A community's standing is who keeps following it; following is the only
  sanction, and the track record gives it a reason you can check. See
  [Integrity is membership](#integrity-is-membership).

### When a tally is made: derive on miss

jwize's "on member change" is exactly `D1`: **a changed source is a new signature and no record yet.**
Nothing is re-tallied or updated. A tally is keyed by its inputs, so the moment an input changes, the old
tally is simply the tally of the old inputs, still correct for them, and the new inputs have none until
someone derives it.

- **A community's inputs change** when its sealed enumeration changes (a key or a domain is admitted or
  leaves), or when a member's signed index moves (they signed, changed or withdrew a safety claim).
- **A colony's inputs change** when its own enumeration changes, or when a member community's inputs do.

So one claim moves up the DAG as new signatures, each node once. There is no clock, no monitor (`H5`), and
no one to ask: a reader that misses derives, and the optimize phase caches what it derived (`D4`).

- **Never pushed** (`T4`). A new tally does not change what runs in anyone's hive. The reader's own hive
  requests, the line informs, the human decides.
- **Behind is visible.** A reader who holds a member index newer than the one a tally's `from` names knows
  that tally is of older inputs. The "vouched by" line says so ("1 member has changed since this count"),
  and the reader derives the current one itself. An older tally is not false, only older.
- **Complete or absent** (`D2`). A tally whose inputs could not all be fetched is not written. The reader
  shows what is missing; it never shows a partial count as a count.

## How this speaks the doctrine

Read against `doctrine.codex` on 2026-11-30 (the repo's copy; a hive runs its own `/doctrine` tiles, and
those are the source of truth).

| Axiom | Where this design stands on it |
|---|---|
| `M1` | The whole design. A tally is backed because anyone holding its inputs recomputes it and trusts nobody |
| `M2`, `P6` | Belonging is a mark in the member's signed bytes plus a signed canonical enumeration. The pool directory is never the proof |
| `M3` | Pools are read as a union across hosts; leaving is a withdrawal and a new enumeration, never a replaced set |
| `D1`–`D4` | The tally and every reading are derived records: keyed by input signature, derive on miss, wipe-safe, never load-bearing, never minted as truth |
| `A2`, `A3`, `A5` | No container. Communities and colonies are sets that nest by enrolling; the relation is a mark each member wears |
| `H1`, `H2` | Every enumeration is a whole state; nothing is rewritten; older signatures stay valid |
| `T2` | The count is consulted at admission, when something asks to run. Runtime then trusts the heap |
| `T4` | Nothing is pushed. A changed count informs; the human decides |
| `T5` | The three gates stay apart: **selection** is the colonies you read, **intake** is unchanged, **activation** is `safetyOf` against your requirements. Holding a tally implies none of them |
| `T8` | Only what a hive publishes is read: claims, enumerations, and requirements if their owner chooses |
| `T9` | A count is a query: selection, then marks. No host runs it for you |
| `R2`, `R3` | A safety claim is not a pheromone, and what you follow is not an interest that travels |
| `P4` | Every meaning here carries a colon (`safety:<subject>`, `derived:<sig>`, `attest:<sig>`, `derivation:dialects`) |

**Where the earlier drafts drifted, now corrected:**

1. They called pool membership "truth" and gave pools a "head" and `000x` markers. Pools hold membership or
   derived state, never truth (`P6`); markers belong to lineage bags (`H1`). Membership is now a mark worn
   plus a sealed enumeration (`M2`).
2. They described a colony as "a pool of pools", which is containing. Sets nest by enrolling (`A5`).
3. They minted `sign('community:<name>')` as a pool address from a user's name, against `P5`. A community is
   now named by the group mark, a referent with no bytes (`A3`).
4. They said a community "re-tallies". Nothing updates; a changed input is a new key (`D1`).
5. They said "nothing remembers that you once followed". Your own history does (`H2`).

### Proposed axioms, for jwize

The doctrine changes only by the participant (`C5`). If this design holds, these are the lines I would
propose for the `/doctrine` tiles.

**Held, by jwize's decision (2026-12-01).** They are not placed in any hive yet. They describe a design
nobody has run. They are placed after a real community has been tallied and the tally re-derived by someone
else, when the wording can be checked against what happened.

```
M5<M1,M2,D1: A tally is a derived record over a sealed enumeration and its members' signed claims, keyed by their signatures. It is checked by recomputation, never trusted, and never truth.
M6<M5,T5: Counts travel up, never verdicts; a flag travels up with its path and is never outvoted. Whether a flag holds something back is the reader's rule.
T10<T5,M5: There is no root but the reader's. Selection names the colonies you read; no default root ships, and no tally activates anything.
T11<T8,T10: Requirements are private until their owner publishes them. Nothing may require it.
```
