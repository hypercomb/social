# The community safety index

**Status, 2026-12-03.** A design, built in steps. Built: authorship no longer comes from naming a
signature (M1, below); the safety claim exists and can be signed and read (step 2, "Built: the safety
claim"); the reader's side exists: your requirements, `safetyOf`, and the voices you name read by key
(step 3, first half, "Built: your requirements and `safetyOf`"); and the page gate asks it, with a
"vouched by" line beside the page (step 3, second half, "Built: the page gate and the 'vouched by'
line", reviewed a second time the same day). Mail is not built. Nothing is live until an essentials package
carries it.

## The point

jwize, 2026-11-27:

> *"you're creating a global index [for] Safety verified scripts images and content that gives you an
> incredible new possibility for experience on the web."*

People sign claims about a signature: "I read these bytes, and they are safe to run sealed." Hosts gather
those claims into pools named by the signature. Taken together, across every host, the pools are **one
global index of safety-verified scripts, images and content**. Anyone can ask it, by signature, "who has
vouched for this, and for what?"

Per-page access is only one way to read the index. The product is the index itself: on such a web, any
verified piece can be used anywhere, safely, at the level your own filter allows.

## The rule

jwize, answering whether someone else's page should ever run as yours (audit M1):

> *"if it is signature trusted in your community then it should let you know somehow. But the idea is all
> assets can be approved by trust community supplied signatures and the consumer sets the safety
> requirements and then therefor gets access to the content. Also the receive of the email would get a
> fallback template of there own but if they allow those trusts they can have any level of dynamic content
> you can imagine. You filter parameters set the requirements and therefor upgrade your experience, though
> you can put your own in place and override if you please."*

So:

1. **Authorship is not access.** A page is yours only when this hive wrote its bytes (M1). Community trust
   is a separate, third route to running something, beside "yours" and "reviewed by you".
2. **The community supplies evidence; the consumer decides.** Members sign claims about a signature. Your
   **requirements** say whose claims count, how many you need, and for which level of access. An asset that
   meets them gets that level. Stricter requirements keep you safer, looser ones upgrade your experience.
3. **It always says so.** When something runs because of community trust, the page says who vouched for it
   and which of your requirements it met. It is never silent.
4. **Mail falls back to your own template.** A received message is shown in your own fallback template
   unless the sender's template meets your requirements. If it does, you get the sender's template, up to
   any level of dynamic content.
5. **You can always override.** You can put your own template or asset in place of anyone's.

This is the 10-07 doctrine made explicit: scents inform, and the truster weighs them by whose they are
(`read-only-deployment.md`, "Discovered security: scents in community pools"). The weighing is now a
document you hold, not a habit of the code.

## What exists today

There are four kinds of signed claim about a signature. Only the safety claim reaches a gate: the page gate (step 3).

| Claim | Record | Where it lives | Who reads it |
|---|---|---|---|
| **Assessment** of a module trial | `module-assessment`, verdict accept / refuse / unclear (`assistant/module-review.ts`) | The assessor's own signed index as `assess:<root>`. The worker adds their key to `sign('assess:<root>')` and that pool to `assess:pools` (`blossom-worker/worker.js` `noteAssessors`) | The trial door's review panel. `countedAssessors` counts only your own key and the one publisher you follow; everyone else is a number |
| **Safety claim** (step 2, 2026-12-01) | `safety-claim`, verdict safe / unsafe / unclear, at most a level (`sharing/safety-claim.ts`) | The claimer's own signed index as `safety:<subject>`. The worker adds their key to `sign('safety:<subject>')` and that pool to `safety:pools` (`noteSafetyClaimers`) | The `safety <subject>` word, across every host the hive knows, weighed by your requirements (`safetyOf`, step 3); and the page gate, for a page it holds (step 3) |
| **Derivation attestation** | the attester re-derived the bytes (`sharing/derivation-attestation.ts`) | `attest:<record>` in the attester's index; the worker's `noteAttesters` | `derive verify` and the package views |
| **Pheromone deposit** | an interest signal, nostr kind 30218 (`pheromones/pheromone-deposits.ts`) | Local only, never published | The intake filter. A pheromone says what interests someone, never what is safe, so it is not a safety claim |

And around them:

- **The page gate reads claims for a held page** (step 3, second half). `featureNeedsReview` and
  `runsSealed` (`sharing/feature-availability.ts`) are unchanged; a page they hold is then asked of your
  requirements (`sharing/page-safety-gate.ts`) by the site view and the post-it view, and runs sealed
  when they are met.
- **The brood's vouches are not wired up.** `recordVouch` and the `brood:rules` vouch policy exist in
  `hypercomb-core/src/core/brood.ts` and `brood-rules.ts`, but nothing provides `BROOD_TRUST_IOC_KEY` and
  nothing calls `recordVouch`. Brood records are local and unsigned.
- **The older readers ask one host.** The assessment reader asks the trial's own door, not every host you
  know. The safety claim reader asks every host (step 2).
- **The requirement model exists, and the page gate asks it** (step 3). The "vouched by" line stands
  beside a page your voices let run, and on the card or post-it of one they do not. The older
  `publish.entrance.scents*` strings in the i18n catalogs still have no caller.
- **Mail** has a three-gate template model (`mail-templates.md`, "three gates"): `unknown` shows the
  sender's copy in a frame with no scripts, `held` renders through a template you hold, and `admitted`
  (step 4) is not built.

## The design

### 1. One claim type

A **safety claim** is a signed statement about the bytes at one signature. It is its own record kind, like
`module-assessment`. It is not a pheromone kind: it says what the claimer found, not what interests them.

```json
{
  "kind": "safety-claim",
  "subject": "<sig of the bytes>",
  "as": "page",
  "verdict": "safe",
  "level": "sealed",
  "powers": [],
  "checked": "<sig of a resource: what was read, run or derived, and how>",
  "at": 1764300000000
}
```

- `as`: what the bytes are, so a reader knows which gate the claim speaks to: `page`, `script`, `image`
  (an SVG can carry script), `content`, `template` or `bundle`.
- `verdict`: `safe`, `unsafe` or `unclear`. An `unsafe` claim is a **flag**.
- `level`: the most the claimer vouches for (see section 3). `powers` names the powers, by their words,
  when `level` is `sealed-with-powers`.
- `checked`: a signature, never inline text. The resource says what was done: read by hand, run sealed
  and watched, re-derived from source, read by an agent.

The record lives in **the claimer's own signed index** as `safety:<subject>`, exactly as an assessment
lives at `assess:<root>`. The signature on their index is the signature on the claim. A claimer holds one
claim per subject, and a new one replaces the old: the last one wins.

Today's assessments and attestations are read as claims too. An `accept` assessment of a module trial
reads as a safe claim about that package at the level the trial ran. An attestation reads as a claim that
the bytes are what their source builds. Nothing is converted or rewritten.

### 2. The index

The worker notes each claim the way it notes assessments: on an index write, every `safety:<subject>` key
adds the claimer's key to the pool `sign('safety:<subject>')`, and adds that pool to `safety:pools`.
`GET /<sign('safety:<subject>')>/` lists who has claimed something about the subject. Membership only: what
they said is read from their own signed index and their record by signature, and re-verified by the reader.
Nothing a host says about a claim is taken on trust.

**The global index is the union of those pools across every host.** The reader asks every host the hive
knows (its community hosts and the hosts it publishes to), not one. A host that has never seen a claimer
simply does not list them. The local hive keeps a derived cache of what it read, keyed by the subject
signature, and never treats it as truth.

### 3. Your requirements

Your **requirements** are a document in your hive, a resource kept in the `safety:requirements` pool. For
each level of access, they say whose claims count, how many you need, and what holds an asset back.

| Level | What it allows | Default requirement |
|---|---|---|
| `shown` | Shown as data: text and pictures, nothing runs | None: this is how a foreign page shows today |
| `sealed` | Runs in the sealed frame: scripts, an opaque origin, no network, no hive (`page-run-gate.ts`) | One safe claim at `sealed` or above from your own key or someone you follow |
| `sealed-with-powers` | Sealed, plus the powers you name (`using-a-creation.md`, "Powers are off by default") | Your own key only |
| (never) | Runs as you: your key, your storage, `window.ioc` | Community trust never grants this |

```json
{
  "kind": "safety-requirements",
  "levels": {
    "sealed": { "voices": "<sig of a list of keys>", "need": 1, "heldBy": "any-flag" },
    "sealed-with-powers": { "voices": "<sig of a list of keys>", "need": 2, "heldBy": "any-flag" }
  },
  "templates": { "fallback": "<sig of your own mail template>" },
  "override": { "<subject sig>": "<sig of what you put in its place>" }
}
```

- `voices` points at a list of keys, by signature, so a list can be shared: you can adopt a friend's
  voices or a whole community's, and that upgrades your experience in one step.
- `heldBy: "any-flag"`: one `unsafe` claim from any listed voice holds the asset back, however many vouch
  for it. This is the strict default.
- The defaults are strict: your own key and the people you follow. Nothing runs on a stranger's word until
  you add them.

### 4. One reading: `safetyOf(sig)`

One function answers every gate:

```
safetyOf(sig, as) → { level, met: <which requirement>, vouched: [keys], flagged: [keys], short: <what is missing> }
```

It reads the claims about `sig` across your hosts, keeps the ones your requirements count, and returns
the highest level they meet. It is the only place the requirements are interpreted, so no gate keeps its own
copy of the rule.

### 5. The gates ask it

- **Pages.** `featureNeedsReview` gains a third way through: a page whose `safetyOf` meets `sealed` may run,
  beside your review and a trusted domain. It still runs sealed (`pageRunsSealed` is unchanged), with the
  powers you granted when it meets `sealed-with-powers`.
- **Mail.** `templateTrust` (`mail/template-pool.ts`) gains `admitted`: a sender's template whose `safetyOf`
  meets your template requirement renders with its dynamic content. Otherwise the message is shown in your
  own fallback template.
- **Later:** bees through the brood (the dead vouch policy, `code-admission.md` D3), pictures and SVG, a
  room's bundle, a part seated in a page.

### 6. It says so

Wherever community trust lets something run, a line says why, next to it:

> Runs sealed: vouched for by alice and bob, which meets your rule of two voices from people you follow.

And where it does not:

> Held: 1 of the 2 voices you require. Flagged by carol.

Each name opens that person's claim: what they checked, and when. The line is the "let you know somehow"
in jwize's answer.

### 7. Mail: your own template first

When a sender's template does not meet your requirements, **your own fallback template** renders the
sender's typed fields: their words and pictures, laid out your way, with nothing of theirs that runs. The
sender's copy stays one press away, shown as it is today. When their template does meet your requirements,
you get it, with all of its dynamic content. You can always set your own template for a sender, or for
everyone.

### 8. Override

Any asset can be replaced by one you choose: `override` maps a subject signature to what you put in its
place, your own template, page or picture. An override is yours, so it runs at the level your own work does.

## Decision for jwize: community trust stops at sealed

**Recommendation: community trust can reach "sealed, with the powers you grant", and never "runs as you".**

Running as you means running in the hive's own document, with your signing key, your storage and every
service in reach. One mistaken or bought claim would then be a total breach, and hive code can still read
the signing key (`hc:nostr:secret-key`, `trust-boundary-and-the-extension-question.md` §10). A sealed frame
with named powers can be as dynamic as any web page, and the worst a bad one can do is what its powers
allow. Running as you stays for what this hive wrote, and what you bring home by hand.

This doc treats that as decided, and it can be changed.

## Built: authorship is not access (M1, 2026-11-28)

Before this, naming a signature made it "authored", and an authored page runs as the hive
(`inline-code-in-input-audit.md` M1):

- `website page <sig>` marked any held resource, a peer's page among them (`commands/website.queen.ts`).
- `/lounge here <sig>` marked any bundle (`revolucionstyle.com/lounge/lounge.queen.ts`).
- The bridge marked whatever a request named: `decoration-add`, `bag-set`, `bag-add`, `update`
  (`assistant/claude-bridge.worker.ts`).
- `changes accept` types received sentences through the participant's own door, so any of these could be
  reached from outside.

Now only writing the bytes marks them (`sharing/authored-sigs.ts`):

- `website page <sig>` dresses the tile and marks nothing. The line says when the page is not this hive's
  own and so runs sealed.
- `/lounge here <sig>` makes the cell a room and marks nothing. A bundle this hive did not write does not
  run, and the line says so.
- The bridge marks only the bytes it put itself (`put-resource`) when a page writer names them. A page or
  bundle the request only names stays what it was.
- A snippet the participant pastes into the hive tab's console stores its pages through
  `WebsiteQueenBee.writeOwnPage(html)`, which writes the bytes and marks them. The living presentation's
  planting snippet uses it (`scripts/bridge/living-presentation/plant.cjs --blocks`), so its pages still run
  as the hive.
- Pages already marked stay marked. Nothing is unmarked by this change.

## Built: the safety claim (step 2, 2026-12-01)

jwize, 2026-12-01: the claim is built first, before any tally, because until people can sign claims there
is nothing to count.

**What is built**

- **The record** (`sharing/safety-claim.ts`): `safety-claim` with `subject`, `as`, `verdict`, `level`,
  `powers`, `checked` and `at`, as in section 1. `checked` holds a signature and a record that holds text
  there is not a claim (I2). The signature is an envelope with one hop to the claimer's words (L2). A
  record names powers exactly when its level is `sealed-with-powers`. There is no level above that one, so
  a claim cannot say "runs as you".
- **The key**: the claim is named in the claimer's own signed index as `safety:<subject>`. One per subject,
  and signing again replaces it.
- **The worker's note** (`blossom-worker/worker.js`, `noteSafetyClaimers`): on an index write, each
  `safety:<subject>` key adds the claimer's key to `sign('safety:<subject>')` and that pool to
  `sign('safety:pools')`. The pool is listed at its own address. It holds keys and nothing else (P6).
- **The reader** (`readSafetyClaims`): asks every host the hive knows for the subject's pool, which is the
  hosts it can ask (the community hosts it carries, the ones its broker reads from, the public content
  host) and the hosts it publishes to (its standing targets and the zones it holds). A listed key counts
  only when an index that key signed names a record, the record's bytes hash to that name, and the record
  is a claim about exactly this subject (M1, M2). A flag fails closed (jwize, 2026-12-03): when the
  claimer's index on any host still names an `unsafe` claim, that flag counts (`SafetyReading.flags`),
  whatever their newest index says. Otherwise the claimer's newest index on any host is their word, and
  a newest index that dropped the key is a withdrawal.
- **The word** (`sharing/safety.queen.ts`):
  - `safety <subject>` reads who claimed what, across every host. `on <host>` asks that host only
    (changed 2026-12-03; as first built it asked that host as well as every other).
  - `safety claim <subject> <as> <verdict> [<level>] [with <powers>] <how you checked it> on <host>` signs
    a claim with your key on that host. There is no default host: a line that names none signs nothing.

**Choices made while building, open to change**

- A safe claim that names no level vouches for `sealed`. An `unsafe` or `unclear` claim that names none
  takes `shown`, the level at which nothing runs.
- Saying how it was checked is required. The words are stored as their own resource.
- A claim is signed on one named host at a time, as an attestation is. Signing on a second host is a
  second line.
- Membership in a pool is never taken away by the worker, so a host keeps listing a key that withdrew.
  The reader drops it, because that key's newest index no longer names the subject. A flag is the
  exception: it stands until no host's copy of that key's index names it.
- The word keeps its arguments verbatim (`QueenBee.rawArgs`), as `derive`, `module` and `models` do. A
  claim line names words that are behaviours themselves: `template` is something a claim can be about, and
  how it was checked is the claimer's prose. The command line gives such a line to `safety` whole, so none
  of them runs (`sharing/safety.queen.dispatch.spec.ts`, `ui/command-line/raw-args.spec.ts`).

**Known limits of the reader**

- **A withdrawal is seen only where the claimer was listed.** An index is per host: a claimer signs one on
  each host they write to, and the same key's index on two hosts can differ. The reader takes a key's index
  only from the hosts whose pool lists that key, and the newest of those is the claimer's word. So dropping
  `safety:<subject>` on a host that listed the claim withdraws it. A newer index on a host that never
  listed the claimer is not read, and cannot withdraw a claim that another host still holds. To withdraw,
  drop the key on each host the claim was signed on.
- **A listing is cut at 200 keys per host** (`CLAIMERS_PER_HOST`). Anyone who may write an index on a host
  can name `safety:<subject>` under many keys, and push real claimers out of the first 200. A junk key
  never becomes a claim, but it can hide one. Step 3 answers this, and it is built: the voices your
  requirements name are read directly, each by its key, and never depend on a listing that was cut. The
  listing stays what it is here, a way to discover who has spoken.

**What is not live, and not built**

- **The note is not live** until the worker is deployed. Until then a claim can be signed, and it sits in
  the claimer's index, but no host lists the claimer in the subject's pool, so `safety <subject>` finds
  nobody. An index written before the deploy is noted the next time it is written.
- **The word is not live** until an essentials package that carries it is published.
- Only the worker notes claims. The relay and the native host do not yet.
- **Only the page gate reads a claim to decide anything** (step 3, below): a held page may run sealed
  when your requirements are met. Mail does not yet.
- The local derived cache of what was read (section 2) is not built. Every read asks the hosts.
- Assessments and attestations are not read as claims yet (the last paragraph of section 1).

## Built: your requirements and `safetyOf` (step 3, first half, 2026-12-03)

The reader's side. A claim was evidence nobody weighed; now a hive can say whose claims count for it, and
ask what the claims about a signature mean **for it**. Nothing is gated, shown or hidden because of the
answer: the page gate and the "vouched by" line are the second half of step 3, left for their own change
because they are the first time community trust lets something run.

**What is built**

- **Your requirements** (`sharing/safety-requirements.ts`): for each level that takes one (`sealed`,
  `sealed-with-powers`), the voices whose claims count, how many you need, and `heldBy: any-flag`. The
  document names each voice list by signature (I2), so two levels that count the same people hold one list
  (A6), and a list is a resource that can be shared.
- **A voice is a key, and the domain you say it speaks for.** jwize, 2026-11-29: count domains. Voices you
  put on one domain count once: the domain vouches when at least one of its keys vouches and none flags,
  and it flags when any does. A voice you name no domain for counts as itself. Key counts are carried
  beside the count that rules, and are shown, never ruled on.
- **Private by default, and nothing ships.** The document is kept in this hive, in the pool
  `safety:requirements`, through the store. There is no default document, no default voice and no default
  root: a hive that has set nothing requires nothing, and then **nothing counts as safe for it on anyone's
  word**. A kept document that cannot be read whole (a voice list missing, a rule this reader does not
  know, a field it does not know, any spelling but the one it writes) is no requirements at all: nothing
  counts, and the word says so. The voice lists are kept without announcing a write (`emit: false`), so
  the opt-in backup to your own host, which sends every announced resource, never carries them.
- **Published only by your own act.** `safety requirements publish on <host>` sends the document and its
  voice lists to that host and names the document in your own signed index there as `safety:requirements`.
  `safety requirements withdraw on <host>` takes the key out again; copies others hold stay valid bytes
  (H2). Nothing else publishes them, and nothing asks whether you have.
- **`safetyOf(subject, as, claims, requirements)`** (`sharing/safety-of.ts`): a pure derivation (D1, M1).
  The same claims and the same requirements give the same answer, with no host, clock or store asked. It
  returns the highest level met (`shown` when none is), and for every level the why: who vouched, who
  flagged, who was unclear, who said nothing that counts, how many more voices are needed, and whether a
  flag holds it back. Claimers you did not name are a number and nothing more.
  - A vouch counts only for what it says the bytes are (`as`), and only up to the level it names.
  - A flag from a voice you listed holds the subject back whatever the flagger took the bytes to be, and
    however many vouch. Since the page gate's second review (2026-12-03, below) it holds every level you
    require, at whichever level you listed the voice.
  - `sealed-with-powers` is met only for powers that enough of your counted voices name.
- **The voices you name are read by key** (`readSafetyClaims`, its fourth argument; `readSafetyOf`). Each
  named key's own signed index is read on every host asked, listed there or not, so a listing cut at 200
  keys or flooded with junk cannot hide one. An index read only by name can add a claim and never
  withdraw one: a host that never listed the key may hold an index of theirs that never named the subject,
  and that silence is not a withdrawal. Where a host lists the key, past the cut of 200 too, a newer index
  that dropped it still withdraws, as in step 2. Every index is read fresh, never from a miss the tab
  remembered, and one host is asked for at most 16 at a time (`SAFETY_INDEX_READS`).
- **The word** (`sharing/safety.queen.ts`). Every argument is a typed field; no line carries code.
  - `safety <subject>` now ends with the answer against your requirements, one per kind of thing the
    claims speak of. `safety <subject> <as>` answers for one kind.
  - `safety <subject> on <host>` asks that host only, for the claims and for the answer alike. With no
    host named, every host the hive knows is asked.
  - `safety requirements` shows what you require.
  - `safety require <level> voice <key|me> [of <domain>]`, `safety require <level> need <number>`.
  - `safety drop <level> voice <key|me>`, `safety drop <level>`.
  - `safety require <level> colony <keeper domain>:<name> domains <number> [flags <number>]` (and
    `community`), `safety drop <level> colony <keeper domain>:<name>`.
  - `safety requirements publish on <host>`, `safety requirements withdraw on <host>`. No default host.
  - A `require` or `drop` line that names a host changes nothing and says so: what you require changes in
    this hive only, `on <host>` is not `of <domain>`, and `drop sealed on <host>` must never empty a level.
  - A line that changes nothing (a voice not listed, a need past 1,000, a level already empty) says so and
    keeps nothing. A level holds at most 500 voices and 50 counts; past that a new one is refused and
    nothing is dropped to make room.

**A colony is kept, and not counted.** A colony or community you take a count from is named by its group
mark, `sign('group:colony:<keeper domain>:<name>')`, derived from the words and never typed in (A3, P5). It
is kept in your requirements as `tallies: [{ node, name, minDomains, maxFlaggingDomains }]`, and `safetyOf`
reports it as **unread**: sealed enumerations and tallies are not built
([leaf-up-consensus.md](leaf-up-consensus.md), step 2 there), and a count nobody can re-derive is never
read as a count (M1). A level that names only a colony is never met today.

**Where this differs from the design above, on purpose**

- **No default requirement.** Section 3's table gives defaults (your own key and the people you follow).
  This build ships none: nothing is derived for a level you have not set. It is the strict side, and it
  costs nothing while no gate asks. Decided, below.
- **The page gate and the "vouched by" line are not in this half** of step 3.
- **A voice list holds keys with the domain you say each speaks for**, not keys alone. The domain is your
  own word in your own filter (selection, T5). It is not a backed fact about the key (M2): that needs the
  keeper's sealed enumeration, which is not built.
- `templates` and `override` in the document (sections 7 and 8) are not built.
- **Publishing writes the index key only.** The worker does not yet note who has published requirements
  into `sign('safety:requirements')`, so a published document is read by knowing its owner's key.
  Adopting someone's published requirements is not built.

**Read against the doctrine codex** (the repo's copy, 2026-12-03)

| Axiom | Where this stands on it |
|---|---|
| `I2`, `A6` | A voice list is a resource named by signature; the same list is one resource for every level that uses it |
| `S3` | A voice list is believed only when its bytes hash to the name the document gives it |
| `M4` | A document or voice list is read only in the one spelling it is written in: read, spelled again, it is the same bytes |
| `L2` | **Not applied, by decision (jwize, 2026-12-04).** The document names each voice list directly, as section 3 gives the format (`"voices": "<sig of a list of keys>"`), with no meta envelope. Step 2's claim wraps what was checked in an envelope |
| `A3`, `P5` | A colony is a group mark, a referent with no bytes. No user name mints a pool address |
| `P4` | Every new meaning carries a colon: `safety:requirements` |
| `D3` | Requirements are state a cold client cannot rebuild, so they have their own pool of meaning, as `community:host-groups` does |
| `M1`, `M2` | `safetyOf` recomputes from claims read out of signed indexes. A listing never makes a claim count: it says who to ask, and where it names a key, that the key's newer silence is a withdrawal. A count that cannot be re-derived is not counted |
| `M3` | Claims are read as a union across hosts; silence on a host that never listed a key withdraws nothing |
| `D1`, `D2` | An answer is derived, never kept, never load-bearing |
| `T4`, `T5` | Nothing is pushed. Voices are selection; activation is untouched |
| `T8` | Requirements are read by nobody until their owner publishes them: no announced write, so no backup carries them |
| `H2` | Withdrawing unnames the document; the bytes stay valid |
| `R2`, `R3` | A requirement is not an interest, and a claim is not a pheromone |
| `B1`, `B4`, `B5` | Essentials imports core only; nothing writes storage raw; every string has an i18n key |

The proposed axioms `M5`, `M6`, `T10` and `T11` stay held, as decided, and are not placed.

**What is not live**

- **Nothing here is live** until an essentials package that carries it is published. The worker is
  unchanged.

**Reviewed, 2026-12-03.** An independent review (five reviewers, one skeptic per finding) raised 28
findings at 22 places, before the page gate rests on this. Fixed here, each with a test that fails
without its fix:

- The private voice lists were written with an announcing put, so the opt-in backup to your own host would
  have sent them. They are now kept silently.
- A host said on a `require` or `drop` line was dropped: `voice <key> on <host>` kept the voice with no
  domain, and `drop sealed on <host>` emptied the level. Such a line is now refused.
- A named voice listed past the 200-key cut could not withdraw by silence. The whole listing now decides.
- Reading every named voice by key filled the tab's five-minute memory of hosts with no index, which then
  hid a voice's first index there. Reads are fresh. `withdraw` read through the same memory and could say
  your index named no requirements when it did; it reads fresh too.
- Named voices were asked of a host all at once; now at most 16 at a time.
- At the caps a new voice or count silently pushed out whichever sorted last; a need past 1,000 was
  ignored with a success message; a line that changed nothing said it was kept. Each now says so and keeps
  nothing. A document larger than the reader opens is never kept.
- `openSafetyRequirements` ignored fields it did not know, so a document with a rule a newer build added
  would read as looser. It now requires the one spelling (M4).
- `safetyOf` trusted `need`; a rule with need 0 was met with nobody vouching (unreachable through the word,
  which refuses it). It now holds the floor itself. At `sealed-with-powers`, when voices vouch for
  different powers, `short` said nothing was missing; it now counts voices behind one power, and the word
  says why.
- The read line said "read from 0 of N hosts" for claims found by key; it now counts the hosts that held a
  claim. "Kept in this hive only" was said after a publish too; it now says a host holds only what you last
  published there.

- **Step 2's reader took the newest index across hosts, not the newest claim.** Indexes are per host, and
  any write to a host re-signs that host's index. So a voice who vouched on host B, later flagged on host A,
  and then wrote anything unrelated to B was read as vouching. This was so before this change; `safetyOf`
  turned it into an answer. **Fixed by failing closed** (jwize, 2026-12-03, built with the page gate
  below): a flag the voice's index still names on any host counts, in the reader and in `safetyOf`,
  however new a vouch elsewhere is. A flag goes only when the voice takes it out of their index on every
  host that named it.

Not changed, by decision:

- **L2**, above: each voice list stays named directly, as section 3 gives it, with no meta envelope
  (jwize, 2026-12-04).

**Decided by jwize, 2026-12-03**

1. **No default requirement.** A hive counts nobody until its participant names a voice. Section 3's
   default (your own key and the people you follow) is not derived.
2. **The page gate is next, in its own change.** It lets a page whose `safetyOf` meets `sealed` run sealed,
   with the "vouched by" line beside it. It does not wait for tallies.
3. **`safety <subject> on <host>` asks that host only.** Built here. With no host named, every host the
   hive knows is asked.
4. **The private document stays under the one meaning `safety:requirements`** for now: the same meaning a
   host would list publishers under. The two never meet today (one is in your hive, the other on a host).
5. **A flag fails closed across hosts.** When one voice's indexes on two hosts name different claims and
   one is a flag, the flag counts, whatever their newest index says. Built with the page gate, below.

## Built: the page gate and the "vouched by" line (step 3, second half, 2026-12-03)

The first time community trust lets something run. Decided by jwize, 2026-12-03: a page whose `safetyOf`
meets `sealed` runs sealed, with the "vouched by" line beside it, and the gate does not wait for tallies.

**What is built**

- **The decision** (`sharing/page-safety-gate.ts`, `pageSafetyDecision`): pure, from the answer
  `safetyOf` gave about the page's signature as a `page`. The most the page may do: `shown`, `sealed` or
  `sealed-with-powers`. A level is taken only when the answer is about these bytes, as a page, and that
  level is required, met and held back by no flag. Anything else is `shown`.
- **Failing closed.** No requirements, requirements that cannot be read whole, no host to ask: `shown`. So
  is anything that could change what a voice you named said and could not be read: their index on a host
  that does not answer, or answers with an index that is not theirs; a host's listing that could not be
  read, when their index there is silent and as new as their word (the silence may be a withdrawal); a
  record of theirs no host served whole (it may be a flag). The line names those hosts. The hosts asked get
  20 seconds together (`PAGE_SAFETY_DEADLINE_MS`), so a host that never answers holds the page, never the
  gate. Nothing ships, so a fresh hive's held pages stay held, as before. A hive that set nothing
  asks no host anything, shows no line, and creates nothing: its requirements are read with the store's
  read-only open (`openPool`), so asking never grows an empty `sign('safety:requirements')` pool on a hive
  that never set any. Writing them still opens the pool to create it.
- **One flag holds every level.** A flag from a voice you listed, at any level, holds the page at every
  level you require: a flag says the bytes are unsafe, not unsafe at one level, and each level runs
  everything the one below it does. `safetyOf` holds each required level (`held`), and the decision checks
  every level's flags again.
- **Only your voices are read.** The gate reads the indexes and records of the voices your requirements
  name, and nobody else's (`readSafetyClaims` with `voicesOnly`): only they can change what it decides. Each
  host's listing is still read, so a voice's silence where a host lists them still withdraws. The `safety`
  word still reads everyone, to show who has spoken.
- **Where it is asked.** Only for a page the gate already holds (`featureNeedsReview`: foreign, not
  yours, not reviewed, not from a trusted domain, under no root you allowed). The site view (a cell's page)
  and the post-it view ask it. Your review, a trusted domain and your own authorship are unchanged and
  come first.
- **Never as you.** A page your voices let through mounts only in the sealed frame
  (`page-run-gate.ts` `sealedPageDocument`: an opaque origin, scripts only, no network, the wrapper that
  refuses navigation), whatever else is true of it. There is no level above `sealed-with-powers`. A vouch
  is for the page's bytes only: a part another tile would seat into it (a division member, a trait filler)
  is seated only when that part may run on its own (`mayRunPage`), and its hole shows the page's own
  version otherwise. A page that runs sealed for any other reason still seats every part (2026-11-16).
- **It runs only while the word stands.** A surface keeps a page running on your voices' word only while
  it is asked again under the same requirements document. The gate tells the surface the requirements'
  signature just before it asks the hosts, and never when it reuses an answer; under any others the page
  comes down first, and the card or the post-it says your voices are being asked. A page that ran on your
  review or a trusted domain comes down before your voices are asked, once it is held. A change made with
  the `safety` word (`safety:requirements-changed`) makes both surfaces ask again at once. The review card
  stays until the sealed page stands, and a page your voices let run whose bytes are not in this hive keeps
  the card, which says so. A held post-it shows its text while your voices are asked.
- **`sealed-with-powers` runs sealed, with none.** The decision names the powers enough of your voices
  vouched for, and the line says so, but no sealed frame takes powers yet (`using-a-creation.md`: powers
  are given at a card's own address by the worker, not to a frame in the hive). Kept as built (jwize,
  2026-12-04): no powers is strictly less than what your voices allowed.
- **The line** (`vouchedByLine`): one plain sentence for every decision a hive with requirements gets.
  - Runs: "Runs sealed: vouched for by alice.com, bob.com, which meets your rule of 2 of your 2 voices for
    sealed." At `sealed-with-powers` it adds that enough of them name the powers, and that a sealed page
    is not given powers yet.
  - Held: "Held: 1 of the 2 voices you require for sealed. Flagged by carol.com." It is measured against
    the lowest level you require, names every voice you listed that flagged, at whatever level, and adds
    a count taken from a colony that is not read yet. Strangers are not read, so they are never counted.
  - Not weighed: your requirements could not be read whole, no host to ask, or the hosts could not be
    read, named when they are known.
  - While your voices are asked: "Asking the voices you named whether it may run, sealed…"
  - No line at all when you set no requirements: there is no voice of yours to name, and a hive that has
    not opted in sees its held pages exactly as before.
  - A voice is named by the domain you put it on, else by the first twelve hex of its key, as the
    `safety` word names it. Voices on one domain are named once.
  - The line is a row of its own below a sealed page, never over it (site view and post-it view alike),
    or a sentence on the review card or under the inert post-it's notice for a held page. It changes in
    place, so a pass that asks again never blanks it. With a line to show, the review card no longer says
    that nothing runs until you review the page.
- **Reused briefly, never kept.** One tab reuses an answer for the same page under the same requirements
  document for a minute (`PAGE_SAFETY_REUSE_MS`), in memory only, keyed by the page signature and the
  requirements document's signature (D1). The answer is weighed with exactly the requirements its key
  names, read once, so a change made while the hosts are asked cannot be kept under the old key. Any
  change to what you require asks again at once. An answer that could not be read whole holds the page,
  and is reused for 15 seconds (`PAGE_SAFETY_RETRY_MS`), so a surface that reconciles on every pass does
  not ask every host each time. A clock that stepped back reuses nothing.
- **The `safety` word** no longer says "nothing runs because of this answer": it says a page held for
  review runs sealed when it reaches `sealed`, never as you. It lists a flag another host still holds
  beside the claimer's newest word, names every voice you listed whose flag holds a level, and says which
  hosts could not be read for your voices, and that nothing runs on the answer until they can be. A signed
  claim no longer says nothing runs because of one: it says the claim counts only for readers who name its
  signer as a voice.

**Fixed here because the gate rests on it: a flag any host still holds counts (fail closed)**

The open item from the review of the first half: step 2's reader takes a claimer's newest index across
hosts as their word, and any write re-signs a host's index. So a voice who flagged on host A, vouched on
host B and then wrote anything to B was read as vouching, and the gate would have run the page. Now the
reader also returns `flags` (`SafetyReading.flags`): every `unsafe` claim about the subject that some
host's current index for a key still names, when that is not the key's newest word. `safetyOf` holds a
level back for any of them, as for any flag from a voice you listed. jwize chose this way (fail closed,
2026-12-03); ordering by the claim's own `at` was not built. A flag is withdrawn by dropping the key on
each host that names it, as step 2 already said for any claim. Only a flag is read this way: an older
vouch on another host never adds a voice. A flag is read for every key, but only a voice you listed holds
a level back; a stranger's flag holds nothing back. The `safety` word's list shows such a flag beside the
key's newest word.

**Reviewed again, 2026-12-03.** A second independent review of the gate as merged (#263; six reviewers)
found ways it could let a page run that should stay held, and places where it said the wrong thing. Fixed
in the follow-up, each with a test that fails without its fix:

- A flag from a voice listed at one level did not hold a page that another level was met for. It holds
  every level now.
- A host that did not answer, or a record no host served whole, counted as silence, so a flag held only
  there was lost and the page ran. Both hold the page now, and the line names the hosts.
- One host that never answered stalled the gate, and a held post-it drew nothing until every host had.
  The hosts get 20 seconds together, and the post-it shows its text, held, while they are asked.
- A vouch for a page also seated and ran the parts other tiles fill into it, which nobody vouched for.
  Those parts seat only when they may run on their own.
- Both surfaces kept a page running while your voices were asked again, even under requirements that no
  longer let it run, and a page that ran on your review stayed up while they were asked once it was held.
  A page stays up only under the same requirements now.
- The gate read every stranger a host listed, on every held page. It reads your voices only, and a record
  past 256 KiB is not read.
- The line covered the foot of the sealed page, and the site view's card and line flickered on every pass.
  The line has a row of its own and changes in place.
- A failed read was kept for a minute as "Held: 0 of N"; it is kept for 15 seconds, as could not be read.
  A clock that stepped back kept an answer longer; it no longer does.
- Text said nothing runs because of a claim, the review card said nothing runs until you review the page,
  and file headers said no gate asks.

Then, 2026-12-04, from what that review's last probes showed, each again with a test that fails without it:

- A pass that joined an ask still waiting on the hosts was never told which requirements it was under, so a
  page up under other requirements stayed up until the answer came. It is told now, and the page comes
  down first; an answer already given is reused without telling anyone.
- A filler chosen by a mark (`fill`) names its layer, not where its tile stands, and was judged where the
  vouched page stands. It stays out of a page your voices let run.
- A vouched page kept a part seated after its review was taken back, until something rebuilt the page. It
  remembers what it seated, and is built again once any part would be decided otherwise.
- A record read stopped at the first answer a host gave, even a site's own fallback page, and read a body
  with no length to its end. Bytes are taken only when they are the signature's, the other shape is asked
  otherwise, and no more than 256 KiB is ever read.
- An unread answer that took longer than its 15 seconds to come was stale on arrival, so a down host was
  asked on every pass. Its 15 seconds count from when it came.
- A post-it whose vouched bytes were not here was drawn as text under the last answer's line on every pass,
  then drawn again. It is left alone until the answer. The `safety` word counts a flag held elsewhere as
  the unsafe word it is.

**Read against the doctrine codex** (the repo's copy, 2026-12-03)

| Axiom | Where this stands on it |
|---|---|
| `T5` | Activation stays its own gate: the voices you name are selection, and the gate only asks for a page activation already holds. Holding the bytes grants nothing, and a vouch for a page activates none of the parts seated into it |
| `T4` | Nothing is pushed: the page asks your hosts when you open it, and a hive that set nothing asks none |
| `M1`, `M2` | The decision recomputes from claims read out of signed indexes and your own requirements; a listing never makes a claim count |
| `M3` | A flag is read as a union across hosts: silence on one host does not lift a flag another still holds, and a host that could not be read is never silence |
| `D1`, `D2` | The decision is derived, keyed by the page and requirements signatures, held a minute in memory and never written |
| `I2` | The line names voices by key and your domain word; nothing inline is stored |
| `T8` | Only what claimers published is read |
| `B1`, `B4`, `B5`, `B6` | Essentials imports core only; no storage write is added; every string has an en and ja key; `#` fields |

No new primitive, pool or record kind. The proposed axioms `M5`, `M6`, `T10` and `T11` stay held, and are
not placed.

**Not built, and open**

- **Powers in a sealed frame.** `sealed-with-powers` runs sealed with no powers, as decided (jwize,
  2026-12-04). Granting the named powers to a frame needs a power channel the frame does not have.
- **Each name does not open that person's claim yet** (section 6). The line is text.
- **An old copy of a voice's index keeps an old flag alive.** Any flag a host still names counts
  (jwize, #261), so a host that keeps serving an older index of a voice, from when they flagged, holds pages
  back after they replaced the flag everywhere they write. It only holds, never runs, but the voice cannot
  lift it on a host they do not write to. Kept (jwize, 2026-12-04): a flag wins across hosts, as #261
  built it.
- **A host can withdraw a vouch.** A host that lists a voice and serves a newer authentic index of theirs
  that does not name the subject withdraws their vouch there. That too only holds a page back.
- **Held parts in other sealed pages.** A part the review gate holds is seated, and runs sealed, in a page
  that runs sealed on your review, a trusted domain, or your own page with a sealed part (2026-11-16). A
  page your voices let run seats only parts that may run on their own. jwize, 2026-12-04: such a part may
  always be let in, but only by clicking through a disclaimer. Not built: its own change.
- **A filler chosen by a mark, in your own page.** It is judged where your page stands, not where its tile
  stands (2026-11-16); a filler whose tile sits under an adopted root could be seated into a page that runs
  as the hive. Not changed here; to be checked on its own.
- **The sealed bar is announced late.** The line below a sealed page is a live region inserted with its
  text, so a screen reader may not read it when the page first stands.
- **The other surfaces.** A part seated in a page, a room's bundle (`room-view.drone.ts` refuses any page
  that would run sealed), the features panel's "blocked" stamp (`show-features.drone.ts` still reads only
  `featureNeedsReview`), mail (step 4), pictures and SVG, bees. Each is later work.
- **Who is asked learns what you open.** With requirements set, opening a held page asks every host the
  hive knows about that page's signature. That is how the index is read (section 2); a reader who wants
  fewer hosts asked has no way to say so yet.

**What is not live**

- Nothing here is live until an essentials package that carries it is published. The worker is unchanged.

## Order of work

1. **M1 and this doc.** Built.
2. **The claim type**: the record, the `safety:<subject>` index key, the worker's note into
   `sign('safety:<subject>')` and `safety:pools`, the reader across hosts, and a word to sign a claim.
   **Built, 2026-12-01** (above). The index exists and can be read once the worker is deployed.
3. **Your requirements**: the document, `safetyOf`, the page gate, and the "vouched by" line. **Built,
   2026-12-03** (above), in two halves: the document, `safetyOf`, reading named voices by key, and the
   words; then the page gate (site view and post-it view) and the "vouched by" line.
4. **Mail**: your own fallback template, and `admitted` in the template gate.
5. **Later**: bees through the brood, pictures and SVG, and AI agents signing claims with their own keys.
   An agent's claim counts only when you list its key, like anyone's.

## Open questions

- Should a claim name the exact powers it vouches for, or only a level? (This doc says both: `level`, and
  `powers` when the level carries powers.)
- ~~Should requirements be published, so others can adopt yours by signature?~~ **Decided, jwize
  2026-11-29: publishable by choice.** Private by default; publishing puts `safety:requirements` in your own
  signed index, and nothing may require it. See [leaf-up-consensus.md](leaf-up-consensus.md), "Edge, not
  centre".
- How old may a claim be before it stops counting? A claim is about fixed bytes, so it does not go stale
  the way a review of a living site does, but the claimer's judgement may.
- ~~When one voice's indexes on two hosts name different claims, which is their word: the newest claim by
  its own time, or any flag?~~ **Decided, jwize 2026-12-03: any flag** (fail closed), built with the page
  gate (`SafetyReading.flags`), and kept (jwize, 2026-12-04). Between two claims that are not flags, the newest index still decides.
- ~~Should a requirements document name its voice lists through meta envelopes (L2)?~~ **Decided, jwize
  2026-12-04: no.** Each voice list is named directly, as section 3 gives it.
- ~~Should `sealed-with-powers` run sealed with no powers until a sealed frame can take powers, or be held
  at `shown`?~~ **Decided, jwize 2026-12-04: run sealed with no powers**, as built. No powers is strictly
  less than what your voices allowed.
- ~~Should the `safety` word's list show a flag a voice's index still names on another host, beside that
  voice's newest word?~~ **Decided, jwize 2026-12-04: keep it listed**, as built: the flag is the voice's
  word (#261).
