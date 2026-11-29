# Leaf-up consensus: governance by Merkle tally

**Status, 2026-11-29.** A design. Nothing in it is built. It sits on top of
[community-safety-index.md](community-safety-index.md): it needs that doc's safety claims (step 2 there)
and requirements (step 3) before any of this can run.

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
tally is false and the tallier signed something false, which is evidence against them.

That is what most digital democracy lacks: an open count that anyone can redo. Content addressing gives it
to us for free. The question being voted on helps too: a safety claim is about **fixed bytes**, so anyone
can re-read the bytes. The votes can be re-checked, not just counted.

## The shape

The words keep their 11-14 meanings ([glossary.md](glossary.md)):

| Level | What it is | Its leaf set |
|---|---|---|
| **participant** | one key, one hive | their own safety claims (`safety:<subject>` in their signed index) |
| **community** | your domains | the members' leaf roots |
| **colony** | a group of related communities, any source of domains | the communities' tally roots |
| **root** | the colonies **you** chose to read | the colonies' tally roots |

Colonies may hold colonies; the rule is the same at every level, the way layers compose recursively.
A community can belong to more than
one colony, so the structure is a **Merkle DAG, not a tree**. Each tally counts a leaf once, by its key,
however many paths reach it.

### Leaf: a participant's trusted list

Nothing new. The leaf is the set of safety claims a participant already signs into their own index
(community-safety-index.md §1). Its root is the Merkle root of those claims, sorted by subject:

```
leafRoot(key) = merkle( sort_by_subject( safety claims in key's signed index ) )
```

Hosting your list is hosting your index. "The participant hosts their trusted list" is literal.

### Node: a tally record

A community, or a colony, publishes one record per epoch:

```json
{
  "kind": "trust-tally",
  "over": "<sig of the member list: keys for a community, tally sigs for a colony>",
  "inputs": "<merkle root of the exact input heads that were counted>",
  "rule": "<sig of the rule resource>",
  "epoch": "<sig of the previous tally of this node, or null>",
  "result": "<merkle root of the result rows, sorted by subject>",
  "at": 1764400000000
}
```

A **result row** carries counts, never a yes or no:

```json
{ "subject": "<sig>", "as": "page", "level": "sealed", "vouch": 14, "flag": 1, "unclear": 2, "of": 31,
  "flaggedBy": ["<sig of a flag path>"] }
```

- `inputs` pins exactly what was counted. Claims change (the last one wins); a tally is a snapshot, and
  `inputs` names the snapshot. This is the history model: the tally's epoch chain is its history.
- `rule` is a resource, so the rule is data, chosen and named by signature. A community changes its rule by
  publishing a new one, and every tally says which rule it used.
- The record lives in the tallier's signed index as `tally:<sig of the node>`, the way assessments live at
  `assess:<root>`. The worker notes it into `sign('tally:<node>')` like any other claim.

### The rule

A rule is a small, pure function over result rows: given the children's rows for a subject, produce this
node's row. The default rule:

```
vouch   = sum of children's vouch       (unique leaves only)
flag    = sum of children's flag        (unique leaves only)
of      = sum of children's of          (unique leaves only)
flaggedBy = union of children's flaggedBy, each extended by one step of path
```

Two rules matter more than the arithmetic:

1. **Counts travel up, never verdicts.** If each level kept only "admitted / not admitted", a majority of
   majorities would decide (51% of 51% of 51% is about 13% of the leaves). Carrying counts keeps the root
   honest about how many people actually stood behind a subject.
2. **Flags always travel up, with their path.** One `unsafe` claim anywhere below is visible at the root,
   with the route down to who made it. A flag is never outvoted on the way up. Whether a flag *holds back*
   the subject is the **reader's** rule (`heldBy` in their requirements), not the tally's.

### Down: the proof

For any subject at any root there is a path:

```
root → colony tally → community tally → member leafRoot → the safety claim → the bytes
```

Each step is a Merkle inclusion proof plus a recomputation. `verifyTally(tally)` fetches the inputs it
names, runs the rule it names, and compares `result`. The reader never needs to trust a host, a tallier,
or a colony: only the signatures.

### Anomalies

An anomaly is anything a reader can compute and point at:

| Anomaly | How it is found | What it means |
|---|---|---|
| **False tally** | `verifyTally` disagrees with `result` | The tallier signed a count that is not the count. Hard evidence |
| **Missing input** | An `inputs` head cannot be fetched from any host | The tally cannot be checked. Treated as unverified, never as true |
| **Outlier** | A community vouches for a subject that its sibling communities flag, or the reverse | Look at its members |
| **Echo** | Many vouches cite the same `checked` resource | One check copied many times. Counted once (see Independence) |
| **Late flag** | A subject a voice vouched for is later flagged with evidence | That voice's track record, a reading anyone can compute |
| **Swarm of new keys** | A community's `of` jumps with keys that have no history | Likely a Sybil wave (see the critique) |

"Explore the actual communities and see who's part of them" is following the path down from the anomaly:
the community's `over` list names its members, their leaf roots name their claims, the claims name what
they checked.

### Independence

A vouch counts once per distinct `checked` resource. Fifty keys that all cite the same agent's reading are
one reading. This keeps the count about **checks**, not about how many keys repeated a check.

## How a reader uses it

The root is not a gate. It is one more voice in your requirements
(community-safety-index.md §3):

```json
"sealed": { "voices": "<sig of a list>", "need": 1, "tallies": [
  { "node": "<sig of a colony>", "minVouch": 20, "maxFlag": 0 }
] }
```

`safetyOf(sig)` reads the tallies you listed, verifies the path it relies on, and reports it in the
"vouched by" line:

> Runs sealed: 31 voices across 4 communities in the Makers colony, no flags. Checked through 2 hosts.

## Order of work

1. The safety index's own steps 2 and 3 (claims, requirements, `safetyOf`). Nothing here works without them.
2. `trust-tally` record, `leafRoot`, the default rule, `verifyTally`. A community can tally and anyone can
   check it.
3. Colony tallies over community tallies, DAG dedupe by key.
4. `tallies` in requirements, and the line that says so.
5. The anomaly readings: false tally, outlier, echo, late flag. A window that walks the path down.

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
  layers, history as epochs, rules as resources: all exist. The tally is one new record kind.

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
   went stale. Hence `inputs` and `epoch`. Open question below: how often a community should re-tally.

### What I would watch

- **Who tallies.** Anyone can compute a community's tally; the community just publishes the one it stands
  behind. A rival's recomputation that disagrees is a false-tally anomaly against the community. That is
  healthy, and the reader should show both.
- **Cost of `verifyTally`.** Recomputing a colony means fetching every input. The collapsed-compute
  principle helps (a verified tally signature is memoized), and readers can verify only the path they rely
  on, not the whole tree.
- **Track record is the long game.** The anomaly readings, especially the late flag, are what turn this from
  counting into reputation over time. They deserve as much care as the tally itself.

## Open questions for jwize

- **Unit above the community: keys or domains?** I recommend domains (the Sybil cost), with key counts
  shown but never ruled on alone.
- **One root or many?** I recommend many: your root is the colonies you read. Is there a role you want a
  shared, well-known root to play, as a default for new hives?
- **Re-tally cadence.** On every member change, on a clock, or when asked?
- **Scope.** Safety only for now, with value questions held back until there is a ballot answer for them?
