# Leaf-up consensus: governance by Merkle tally

**Status, 2026-11-29.** A design. Nothing in it is built. It sits on top of
[community-safety-index.md](community-safety-index.md): it needs that doc's safety claims (step 2 there)
and requirements (step 3) before any of this can run.

**Decided by jwize, 2026-11-29:** *"count domains, many roots, safety only for now"*, and a community
re-tallies on member change. **2026-11-30:** no new primitives; pools of meaning are the scaffold. See
[Decisions](#decisions).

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

A tally here is **not** an opinion of the tallier. It is a deterministic computation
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

| Level | What it is | Its members |
|---|---|---|
| **participant** | one key, one hive | their own safety claims (`safety:<subject>` in their signed index) |
| **community** | your domains | a pool of the members' domains and keys |
| **colony** | a group of related communities, any source of domains | a pool of community pools |
| **root** | the colonies **you** chose to read | the colony pools named in your requirements |

Colonies may hold colonies, the way layers compose recursively. A community can belong to more than one
colony, so the structure is a **Merkle DAG, not a tree**. Each count takes a leaf once, by its domain and by
its key, however many paths reach it.

## No new primitives: pools of meaning are the scaffold

jwize, 2026-11-30: *"don't the pools of meaning act as the scaffold for this? We don't want to introduce
any new primitives."* They do. Every part of the tree is something that already exists:

| Part of the tree | What it already is |
|---|---|
| A participant's trusted list | Their signed index; its head signature is the leaf |
| A safety claim | `safety:<subject>` in that index, noted by the worker into `sign('safety:<subject>')` (community-safety-index.md) |
| A community | A pool of meaning, `sign('community:<name>')`, whose members are its domains and keys |
| A colony | A pool whose members are community pools (a pool of pools) |
| The Merkle tree | Pools holding pools; each pool's head is a signature over its members |
| An epoch, and the history of a node | The pool's own history: its `000x` markers, the max is the head |
| The rule | A resource, named by signature |
| A tally | A **derivation** ([derivations.md](derivations.md)): dialect `tally`, `from` = the node's pool head and every member head it read, `tool` = the rule's signature. A member of `derived:<pool head>` |
| Checking a tally | Re-deriving it; a re-derivation that agrees is an attestation (`attest:<record>`), one that does not is a flag |
| Your root | Your requirements resource, naming the pools you read |
| Readings (`safetyOf`, `spotIn`, `recordOf`) | Pure functions over pools: derived caches in the optimize phase, keyed by the input signatures, never truth ([optimize-phase.md](optimize-phase.md)) |

Only two things are **truth** here, and both already exist: who is in a pool (its members, signed by
whoever keeps it), and what each participant claimed (their signed index). **A tally is not truth.** It is
derived from those, so it can always be rebuilt, by anyone, from layers alone. That is the optimize phase's
own test, and it is why the tally needs no record kind of its own.

### Leaf: a participant's trusted list

Nothing new. The leaf is the set of safety claims a participant already signs into their own index
(community-safety-index.md §1), and its head signature already covers them. Hosting your list is hosting
your index. "The participant hosts their trusted list" is literal.

### Node: a pool, and its tally as a derivation

A community is a pool. Keeping it means adding and removing members, the way every pool is kept; its head
moves with each change, and its history is its epochs.

Its tally is a derivation record, the shape derivations.md already gives everything made from something else:

```json
{
  "v": 1,
  "kind": "tally",
  "from": ["<the community pool head>", "<each member head it read>"],
  "tool": "<sig of the rule resource>",
  "rows": "<sig of the result rows, sorted by subject>"
}
```

- `kind: "tally"` is a **dialect**, registered as a member of `derivation:dialects` like `minify`. A dialect
  is data, not a primitive.
- `from` pins exactly what was counted. Claims change (the last one wins); the derivation names the
  snapshot.
- `tool` is the rule, so the rule is data, chosen and named by signature. A community changes its rule by
  naming a new one.
- The record is a member of `derived:<community pool head>`. Anyone may derive it, and anyone who
  re-derives it and agrees adds an attestation. A community that stands behind a count is simply one more
  attester.

A **result row** carries counts, never a yes or no:

```json
{ "subject": "<sig>", "as": "page", "level": "sealed",
  "domains": { "vouch": 6, "flag": 1, "of": 9 },
  "keys": { "vouch": 14, "flag": 1, "unclear": 2, "of": 31 },
  "flaggedBy": ["<sig of a flag path>"] }
```

- **`domains` is the count that rules.** A domain vouches for a subject when at least one key on it vouches
  and none flags; it flags when any key on it flags. The community pool lists the domains it holds, so the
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
your requirements → colony pool → community pool → member's signed index → the safety claim → the bytes
```

Each step is a pool membership plus a signature. Checking a count is re-deriving its tally: fetch what
`from` names, run the rule `tool` names, compare `rows`. The reader never needs to trust a host, a
deriver, or a colony: only the signatures.

### Anomalies

An anomaly is anything a reader can compute and point at:

| Anomaly | How it is found | What it means |
|---|---|---|
| **False tally** | Re-deriving a tally disagrees with its `rows` | Whoever derived or attested it vouched for a count that is not the count. Hard evidence |
| **Missing input** | A head in `from` cannot be fetched from any host | The tally cannot be checked. Treated as unverified, never as true |
| **Outlier** | A community vouches for a subject that its sibling communities flag, or the reverse | Look at its members |
| **Echo** | Many vouches cite the same `checked` resource | One check copied many times. Counted once (see Independence) |
| **Late flag** | A subject a voice vouched for is later flagged with evidence | That voice's track record, a reading anyone can compute |
| **Swarm of new keys** | A community's `of` jumps with keys that have no history | Likely a Sybil wave (see the critique) |

"Explore the actual communities and see who's part of them" is following the path down from the anomaly:
the community pool names its members, their signed indexes hold their claims, the claims name what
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

A community's pool and its tally are content-addressed: the same signatures for everyone who reads them. What differs between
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

Every pool and every tally derivation is public, so you can always check your spot in any community's or colony's count. To
check it in someone's **whole** governance, you also need how they read the tallies: their requirements.

### Requirements are publishable, by choice

jwize, 2026-11-29: *"requirements publishable by choice"*.

- **Your requirements are yours, and private by default.** They are a resource in your hive
  (community-safety-index.md §3) and stay there until you say otherwise.
- **Publishing is one act you choose.** It puts your requirements' signature in your own signed index as
  `safety:requirements`; the worker notes it into `sign('safety:requirements')` like any other claim, and
  the last one you publish wins. Withdrawing it removes the key. Nothing publishes them on your behalf, and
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
  it, on the next re-tally (member change). Staying is a standing vouch for the community.
- **It runs both ways.** Members vouch for the community by staying in it; the community vouches for its
  members by listing their domains in its pool. A community that admits bad members exposes everyone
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
- Nothing remembers that you once followed a community, and nothing holds you to it.

## Order of work

1. The safety index's own steps 2 and 3 (claims, requirements, `safetyOf`). Nothing here works without them.
2. Community pools (`sign('community:<name>')`), the `tally` dialect in `derivation:dialects`, and the
   default rule as a resource. A community can be tallied and anyone can re-derive and attest it.
3. Colony pools of community pools, DAG dedupe by domain and by key.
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
   went stale. Hence `from` and the pool's history. Hence also a re-tally on every member change (Decisions).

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
- **Re-tally on member change.** jwize, the same day: *"On member change"*. See below.
- **Requirements are publishable, by choice.** Private by default, published only by your own act, never
  required. See [Edge, not centre](#edge-not-centre).
- **No new primitives.** jwize, 2026-11-30: pools of meaning are the scaffold. Communities and colonies are
  pools, a tally is a derivation, checking is attestation, readings are derived caches. See
  [No new primitives](#no-new-primitives-pools-of-meaning-are-the-scaffold).
- **Integrity is membership.** A community's standing is who keeps following it; following is the only
  sanction, and the track record gives it a reason you can check. See
  [Integrity is membership](#integrity-is-membership).

### When a tally is made

A node re-tallies whenever one of its inputs changes:

- **A community** re-tallies when its member list changes (a key or a domain joins or leaves), or when a
  member's signed index head moves (they signed, changed or withdrew a safety claim).
- **A colony** re-tallies when its community list changes, or when a member community's pool or tally
  moves. A colony's members are its communities, so a community's new tally *is* a member change for it.

So one claim moves up the DAG as a ripple: the member's index head changes, their community re-tallies, each
colony holding that community re-tallies, and so on, each node once. There is no clock and no one to ask.

- **One change, one tally.** Changes that arrive together (a member signing ten claims in one pass) make one
  new tally, not ten. Each tally still names exactly the input heads it counted, so coalescing never hides
  what was counted.
- **Who notices.** The community's own hive sees a member's head move the way it already sees any signed
  index change (the worker's note). Anyone else can notice too, re-derive, and attest.
- **Behind is visible.** A reader who sees a member head newer than the one a tally's `from` names knows
  the tally is behind. The "vouched by" line says so ("1 member has changed since this count"), and the
  reader may recompute that node itself. A behind tally is not false, only old.
