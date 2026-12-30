# Configuration, not adoption

**Status: proposed 2026-12-11 (jwize's direction, this document's shape). Nothing
here is built and the doctrine codex is unchanged.** Where this page names a
rule, the rule is a proposal until this line says otherwise. It builds on
[packages-window.md](packages-window.md) (the host directory),
[package-components.md](package-components.md) (composing on the desk),
[install-by-replication.md](install-by-replication.md),
[publishing-a-revision.md](publishing-a-revision.md),
[community-safety-index.md](community-safety-index.md) and
[pools-as-relational-database.md](pools-as-relational-database.md). Axioms are
cited by id from `doctrine.codex`.

What section 7 was checked against: Bubblebee's uncommitted work in the
`driver-on-edge-984a07` worktree, read on 2026-12-11 and not changed. The game
is there, split by family, with its parts view's words. The folders the brief
names (`games/bubble/parts/`, `packs/`) and lane K's
`sharing/package-switch.ts` did not exist in that worktree at the time of
reading, so section 7 says what is there and marks the rest as planned.

## The shift

jwize, 2026-12-11:

> "we're opening up a bunch of servers and we're choosing one configuration for
> ourselves we're not adopting tiles we're not doing other things we adopting a
> configuration … that remove the problem of sharing and stuff it's more like
> configuring"

> "configuring how you like and then that becomes your preferential instance it
> is not that you are sharing your desktop you are sharing a configuration in a
> swarm"

> "These are packages with data sometimes."

Until now a feature moved between people in one of two ways. You **adopted
tiles**: a branch of someone's hive arrived in yours and became content you
then had to keep, merge and tell apart from your own. Or you **shared a
desktop**: your arrangement, with your things in it. Both mix two questions
that have nothing to do with each other: *what runs here* and *what is mine*.

Under this proposal they are separate for good.

- **The hosts are catalogs.** Each one offers packages. You open as many as
  you like and take nothing by looking.
- **You configure.** For each slot a program exposes, you choose which package
  fills it.
- **The result is one signature.** That signature is your **instance**: what
  your install points at.
- **What travels is the configuration.** Someone who takes yours runs the same
  packages. They receive none of your tiles, records, keys or interests,
  because the configuration never named any of them.

Nobody copies anything (A6). A reader selects signed parts; the bytes are
replicated from whichever host holds them (T1).

## 1. The configuration artifact

### The record

A configuration is one canonical document: sorted keys, no wall clock, no
author, no host.

```json
{
  "kind": "configuration",
  "for": "bubblebee",
  "slots": {
    "bubblebee:palette": "<package sig>",
    "bubblebee:rounds":  "<package sig>",
    "bubblebee:tuning":  "<package sig>"
  }
}
```

- `for` is the program word the slots belong to (`bubblebee`), or `hive` for
  a whole instance (section 7, last step).
- `slots` maps a slot meaning to the signature of the package that fills it
  (I2: the field holds a signature, never the package).
- A slot left out is at its default (section 2).

Its signature is sha256 of those bytes (I1). Because nothing personal is in
the record, **two people who make the same choices hold the same signature**.
That is the property everything below rests on: a configuration can be
compared, counted and pointed at without anyone having published a copy of
it.

Who made it, when, and under what name are metadata, and metadata wraps a
payload and never enters it (L2). They ride the meta envelope and the
publisher's signed index, as they do for every other artifact.

### It is already half there

What runs in a hive today is a **trunk** with **picks** over it and some paths
**off** ([packages-window.md](packages-window.md)): `hc:install:picks` and
`hc:install:off-units`. [package-components.md](package-components.md) names
the gap: "The composition they describe has no signature, so it cannot be
named, posted, followed or talked about."

The configuration is that composition given a signature. A slot's choice is a
pick (`{ layer, root }` at a path) addressed by meaning instead of by path,
and a component snapshot ("a pick set with a name") is the same shape one
level down. This page proposes no second composing machine: `applySelection`
still composes and still runs every gate over the composed set.

### Your instance is whatever your install points at

- **The instance is a lineage bag of configuration signatures** (H1). The
  highest marker is what runs now. Each marker is a whole configuration, never
  a diff.
- **Changing a slot is a forward commit** (H2): a new record, a new signature,
  a new marker. Going back is advancing to an older signature. Nothing is
  rewritten.
- **Every run is a signature install.** The startup takes one signature. For a
  bare shell that is `install:essentials`'s package root, as today. For a
  configured instance it is the head of the instance bag. The root screen is
  where you see and change which one; it is the startup, not an override.
- **History is the deploy.** The bag is the instance's whole history. Publishing
  is making its head known; a follower replays nothing, they replicate the head.

### Share, fork, update, pin

| Act | What happens |
|---|---|
| **Share** | Your host serves the record, and your signed index carries a name for it (`config:<name>` → signature, the shape `install:<name>` already has). Sharing requires hosting (T1): a configuration nobody serves is not shared. |
| **Run it as yours** | A reader replicates the record, then each package it names, and appends its signature to their own instance bag. Same signature as yours: there is one configuration and two people running it. |
| **Fork** | Change one slot. That is a new record and a new signature. The fork owes the original nothing and breaks nothing in it. |
| **Update** | A publisher of a package you chose releases a newer one. Your configuration still names the old signature and still runs. An icon says a newer package exists (T4); taking it writes a new configuration. |
| **Pin** | Decline. A configuration names only signatures, signatures never change, and the bytes are never deleted, so a pinned configuration cannot break for as long as some host carries its packages. |
| **Follow** | Hold someone's `config:<name>`. You have a snapshot that cannot go out of date, and you are told when they move ("following means that you have a snapshot now which can't go out of date but you get notifications on update", jwize 2026-11-11). |

### How it sits beside what exists

- **`install:essentials`** is a publisher saying "this package root is current
  under this name". `config:<name>` is anyone saying "this configuration is
  mine under this name". Same mechanism: a signed pointer in a signed index,
  advanced only by its owner's key (T2, authority). `install:essentials` is in
  effect the configuration with one slot that every hive starts from.
- **`host:packages`** stays what it is: the append-only pool of package roots a
  host holds ([host-packages-pool.md](host-packages-pool.md)). It answers "what
  does this host hold"; a slot pool (section 2) answers "what fits here". A
  package is in both, and its bytes are held once.
- **Package GC** gets a clear mark set. The roots are every configuration in
  your instance bag that you have not hidden and deleted (H4), every one you
  publish under a name, and every one you pinned. A package no such
  configuration names is sweepable. Publishing is a hosting promise, so a
  published configuration keeps its packages on your host until you withdraw
  it.
- **The mint** ([build-debug-isolation.md](build-debug-isolation.md)) and the
  desk's "Save as a named package" already turn a composition into one root.
  Whether the instance bag names the configuration record or the root minted
  from it is open question 1.

## 2. Slots are pools of meaning

A **slot** is a name: `bubblebee:rounds`. Its address is `sign('bubblebee:rounds')`,
derived through `Store.poolSignature` and never written as hex (P2). Every new
slot meaning carries a colon (P4), so no tile name can collide with one.

- **The pool is the catalog.** A host that offers a package for a slot leaves
  it as a member of that pool on its own host. The same word is the same
  address on every host (P1), so the slot's catalog is the union across the
  hosts you take from (T9: the table is the name, a row is a member, a query
  is selection then marks, and no host runs it for you).
- **Membership is backed by the package itself.** A pool directory is one
  replica's memory, never proof (M2). The package's root layer says which slot
  it fills and which contract it was built for (section 3), inside its own
  signed bytes. A host listing a package under a slot it does not declare is
  ignored.
- **A new slot needs no code in the shell.** A program that wants to be
  extended at a new point names a slot and reads it. That is the whole act
  (B2).

### One package per slot

The configuration is a map, so a slot holds one signature by construction.
There is no merge to perform and no order to argue about.

Some things are naturally many: rounds, tunes, foes. jwize, 2026-12-09:
content is "pools of meaning that we have to leave behind and then they just
picked up by the location". These stay pools of members, gathered across the
hosts an entrance draws from. The two fit together like this:

| | Chosen | Example |
|---|---|---|
| **A single slot** | one package | the palette, the tuning, the engine's renderer |
| **A set slot** | one **snapshot**: the signature of a canonical member list `{ meaning, members }` | which rounds are in play |

Either way the configuration holds exactly one signature for the slot. A set
slot's snapshot is the component snapshot of
[package-components.md](package-components.md), so it follows the same rule: it
never moves under you, and a host adding a member is a notice, not a change.
Whether a set slot should instead be read live is open question 3.

### Defaults and conflicts

- **Every slot has a default and every program runs on defaults alone.** The
  default is named by the slot's contract and ships with the program that
  reads the slot. An empty configuration is valid (A1: an empty placeholder is
  valid).
- **Off is the default, or nothing.** Turning a part off removes the slot from
  the configuration. A slot whose contract allows "nothing" (an optional
  decoration) may default to empty.
- **A slot nobody here reads is inert.** The configuration keeps it, the view
  shows it shaded, and it starts working if the reader is later installed.
- **A package built for a contract the reader does not accept is refused by
  name** when the selection is composed, exactly as the sideways check refuses
  a missing namespace today. The slot falls back to its default and the view
  says which package, which contract, and what to pick instead.
- **A hole is a refusal, not a partial run** (T2). If a chosen package's
  closure cannot be completed, the new configuration never becomes the head,
  and the previous one keeps running.
- **A package fills one slot.** Something that wants to fill three is three
  packages. A convenient bundle of them is itself a configuration, or a
  component, that someone can take and then change.

## 3. The parts are packages

jwize: parts "should have the code encapsulated so that when they're applied
they work seamlessly. They shouldn't have dependencies."

A part is the signed package shape essentials already ships: a root layer
whose closure is layers, resources, bees and dependencies, flat and
signature-named, replicated by `replicate(root)`. Nothing new is invented for
delivery, verification or storage.

"These are packages with data sometimes":

| Carries | Closure holds | Examples |
|---|---|---|
| **Data only** | layers and resources | rounds, tunings, palettes, words, art, tunes as tune text |
| **Code only** | bees and their dependencies | a renderer, a foe's behaviour, a view |
| **Both** | all four | a new foe with its sprites and its behaviour |

Which of the three a package is gets **derived from its closure, never
declared**. A closure with no bee and no dependency is data. Nobody is asked
to trust a label.

### Behaviors and views are packages too

jwize, 2026-12-11: the packages a configuration selects are "behaviors
including views". So the slots are not only a game's content.

- **A behavior is a slot filled by a package.** A command-line word and the
  queen behind it, a drone that reacts to the hive: each is a code package,
  chosen like any other. Two hosts may offer different packages for the same
  word; your configuration says which one answers here. A word no slot fills
  is simply not in your vocabulary.
- **A view is a slot filled by a package.** How a place is drawn (the grid,
  the list, the launcher, a deck) is a choice, and a different drawing is a
  different package in the same slot.
- **A view is swappable because it owns no data.** Views share the grid engine
  by doctrine: the same data source, drawn differently, never a private walk
  of the tree. A view renders only the family it owns, and a second face is a
  second view (A5). So replacing a view package changes what you see and
  nothing else. Nobody's tiles are read differently, written, or moved, and
  switching back is choosing the earlier configuration.
- **Both are code**, so both go through section 4. A view or behavior from a
  publisher you follow runs in the hive; one that only meets your safety
  requirements runs sealed; anything else leaves the slot on its default.

This is what makes the configured set a whole **preferential instance** and
not a skin: the words you can say, how your places are drawn and what the
programs are made of are all the same kind of choice, in one record.

### No dependencies

A package depends on exactly two things:

1. **The contract of the slot it fills.** This is the one sanctioned
   dependency: "a declared interface that belongs to neither side" (A2).
2. **Core**, which every module on every platform already has (B1).

Never on another package. Three consequences:

- A code part bundles what it needs. It cannot lean on a namespace bundle
  another package's root lists, which is how essentials' own bees share code
  today. The sideways check tightens for parts: an import that is neither core
  nor inside the part's own closure is refused by name.
- A part stays valid if every other part is deleted (A1), so any combination
  of choices composes. There is no dependency graph to solve and no order of
  application.
- Two parts that need to cooperate do it through a third thing both can see:
  a slot contract, or a pool of meaning either can read. Never by importing
  each other.

### The contract

A contract is a small canonical resource:

```json
{
  "kind": "slot-contract",
  "slot": "bubblebee:rounds",
  "carries": "data",
  "shape": "<sig of the shape>",
  "default": "<package sig>",
  "previous": "<sig of the contract this follows>"
}
```

- **`shape`** for data is a set of typed holes, the vocabulary
  `mail/template.ts` already uses: text, url, number, date, resource, list.
  For code it names what the bee registers and which effects it emits and
  listens to. Behaviour a data part wants is named by word from what the
  reader offers; a data shape has no hole that can hold code or markup.
- **`carries`** is the most a filler may be: `data`, or `code`. A slot whose
  contract says `data` refuses any package whose closure holds a bee.
- **Versioning is by signature, and there are no version numbers.** A changed
  contract is a new signature that names the one it follows. A package names
  the contract signature it was built for. A reader lists the contract
  signatures it accepts. Older versions must keep working (H3), so a reader
  that moves to a new contract keeps accepting the old one and heals the old
  shape as it reads it.
- **Signed by its author.** The program that owns the slot publishes the
  contract in its signed index (`contract:<slot>` → signature), so a reader
  can tell the slot owner's contract from someone else's proposal for the
  same word. Anyone may publish a different contract for a slot; a reader
  honours the ones it lists. A contract is also a signature, so safety claims
  can be made about it like anything else.

## 4. Safety by what a package carries

The three gates stay three (T5): **selection** (whose catalogs I open),
**intake** (what I keep), **activation** (what may execute). A configuration
is a selection. Holding one, or the packages it names, activates nothing.

### Data

Data is safe to take from any host, under four conditions that are already
the system's habits:

1. Every byte hashes to its name before it is written (S3, T2).
2. It is read **only through the contract's typed shape**, by the reader's own
   code. A field the shape does not name is dropped.
3. Nothing in it is ever evaluated or mounted as markup. A picture is decoded
   as a picture, so an SVG that carries script is drawn and never run.
4. It is bounded: size and count limits belong to the contract, and a part
   past them is refused.

A data package needs no publisher you follow and no vouch. It reaches the
`shown` level of the safety index, which is "shown as data … nothing runs",
on integrity alone.

### Code

Code is new behaviour, so "foreign code never runs as you" applies in full.
A code package from a configuration runs by one of three routes, and the view
always says which:

| Route | When | Where it runs |
|---|---|---|
| **Yours, or a publisher you follow signed it** | the activation gate's existing doors (self, attested) | in the hive, as packages do today |
| **It meets your requirements** | `safetyOf(sig, 'bundle')` reaches `sealed` under your own `safety:requirements`: the voices you named have vouched, and none has flagged it | in a sealed frame, speaking only the slot's contract; never your key, storage or `window.ioc` |
| **Neither** | everything else | it does not run. The slot stays on its default, and the view says who would have to vouch |

- **Fail closed by signature.** The route is decided by the package's
  signature and the claims about it, never by where it sits in a tree, which
  host offered it, or who shared the configuration.
- **A configuration vouches for nothing.** Taking a friend's configuration is
  taking their *selection*. Each code package in it still meets your gate on
  its own. Their configuration may run fully for them and partly on defaults
  for you; the view shows the difference per slot. Whether following a
  person's configuration should also count their voice is open question 5.
- **Community trust never grants "runs as you".** That is the fourth row of
  the safety index's table and it stays there.
- **Never inline code.** The configuration record has no field that can hold
  code. Neither does a data shape. Code exists only as signed bees in a
  package's closure, where an audit of one signature holds forever.
- **Your requirements grant access.** Stricter requirements keep more slots on
  their defaults; looser ones light more of a shared configuration. The
  consumer decides, and the choice is a document they hold.

## 5. What it replaces and what it keeps

**Replaces, for features only:**

- **Adopting tiles to get a feature.** A game, a view, a behaviour or a look
  arrives as a package chosen in a slot. No branch lands in your hive.
- **Sharing a desktop.** What you hand someone is a configuration signature.

**Keeps:**

- **Your content is yours and is never part of a configuration.** Your tiles,
  their history, your notes, your scores and saves (`bubblebee:best`), your
  interests (R3), your keys, your hosts list and your safety requirements are
  not in the record and cannot be reached from it. The only data a
  configuration brings is data a package itself ships.
- **Sharing content stays share, then publish.** Tiles are still shared and
  published as tiles, and adopting a branch of someone's *content* is still an
  act about content. This page changes how features travel, nothing about how
  writing does.
- **Sharing is hosting.** A configuration is shared when your host serves it.
  You do not have to host the packages it names: they are replicated from
  whoever holds them, and a follower host may carry them. The record names no
  host. Where to ask comes from the reader's own selection of hosts, with
  hints riding the envelope.
- **Host packages, on or off, and a restart.** This stays the one control
  surface for every program. On and off become edits to the configuration:
  one gesture, one record, written the same from the host desk and from
  inside a program. A switch takes effect live where `recompose()` can do it
  honestly and asks for a restart where it cannot, as today.
- **Updates are package updates.** Features still ship through signed
  packages. The consumer requests, an icon informs, the human decides (T4).

**In the swarm:**

- **Found.** Configurations for a program are members of one pool,
  `configuration:<program>`, on each host that offers any. The catalog is the
  union across the hosts you take from (T9). A participant's own named ones
  are in their signed index.
- **Followed.** By `config:<name>` in someone's index: a snapshot and a
  notice.
- **Ranked by interest, by you.** People and agents deposit pheromones on a
  configuration's signature (R1). Your private interests either match or do
  not (R3); a match surfaces it. There is no global ranking and no host that
  sorts for you.
- **Counted.** Identical choices are one signature, so "how many of the hosts
  I read run this" is a count of holders, the overlap number the host
  directory already shows for a package. It informs; it is not a safety claim.

## 6. The resource view is the configuration editor

jwize, 2026-12-09: an interface per game "so we can see resources and see what
they look like and it's a beautiful view and that view can be both in hosts or
right inside the games". One element, two homes. Under this proposal that
view is where a configuration is made.

- **Slots first.** The view opens on the program's slots. Each shows what
  fills it now, drawn as the thing itself: the palette as its colours, a
  round as its board, a foe moving.
- **Open a slot and its catalog fans out.** Every package the hosts you read
  offer for it, each shown as what it looks like, with the host it came from
  and how it would run here: data, yours, vouched (and by whom), or held (and
  what it lacks).
- **Pick, and the signature moves.** The configuration's signature is at the
  top and is recomputed with each choice, the way the package viewer's root
  moves. Nothing is applied yet. The view shows what differs from what runs.
- **Take it.** One act writes the new configuration to the instance bag, then
  switches live or says a restart is needed. A refusal names the slot, the
  package and the reason before the act is offered.
- **History is a row of earlier configurations.** Going back is choosing one.
- **Name it and share it** from the same place: the name becomes
  `config:<name>`, and the view says which hosts serve it.
- **Someone else's configuration opens in the same view,** laid beside yours,
  slot by slot, with the differences lit. "Run as mine" and "start from this"
  (a fork) are the two acts.

It is a place of handled objects, not a settings form: things you can see and
pick up, never rows of switches under headings. The same element mounts in
the host directory beside a program's package and inside the program's own
overlay, and both write the one record. A visitor on a door they do not own
sees it read-only.

## 7. Bubblebee as the first case

Bubblebee's wave 3 plans a parts framework: swappable packs
(`games/bubble/parts/`, `packs/`), switched from the host's packages with a
restart (lane K's `sharing/package-switch.ts`), and a resource view. All of it
is per hive: the packs ship inside the essentials package and the switch is a
local record. That is the seed.

**What the worktree holds today** (read 2026-12-11, uncommitted, mid-build):

- **The game is already cut along family lines:** `engine/`, `rounds/`,
  `art/`, `sound/`, `shell/`, `hive/`, `look/`. These folders are the natural
  slots.
- **Much of it is already data written as words.** A round is 26 rows of 32
  characters plus a few named settings (`rounds/round-format.ts`: "a round can
  be read, edited and shared as words"), and the same text is what the
  campaign ships and what a round tile carries. A world is a record: name,
  cast of pests, special bubble (`rounds/worlds.ts`). A tune is note text
  (`sound/tunes.ts`). These are data parts in everything but the packaging.
- **The parts view has its vocabulary** (`look/look.words.ts`, titled
  "Bubblebee parts"): Sources, Worlds, Rounds, Items and perks, Pests, Bosses,
  Hive mazes, Keepsakes, Tasks, Points ladders, Honey shop, Sounds, with On,
  Off, "Always on", "Off on this hive" and Restart. Those section names are
  the first list of slots, and "Sources" is where the catalog of hosts
  belongs.
- **The participant's own records are already apart:** `bubblebee:best`,
  `bubblebee:honey` and `bubblebee:difficulty` are registered in core as
  per-participant documents, never replicated. That is section 5's line,
  already drawn: none of them can be part of a configuration.
- **Not there yet:** `parts/`, `packs/` and `sharing/package-switch.ts`. The
  record the switch writes, and whether it switches families or members, is
  therefore still open, which is the right moment to give it the shape of
  step 3.

Pests, bosses and items are engine code today (`engine/enemies.ts`,
`engine/boss.ts`, `engine/items.ts`), so they are the code slots of step 5,
or stay built-in behaviours that data parts name by word.

The path:

| Step | Change | What it buys |
|---|---|---|
| **0. Wave 3 as planned** | Parts and packs in the module, on/off per hive, a restart applies | The seams exist: the game already runs with any pack off |
| **1. Name the slots** | Each part family gets a colon meaning (`bubblebee:rounds`, `bubblebee:worlds`, `bubblebee:tunes`, …) and a contract resource; the round and tune text formats are the first two shapes. The built-in packs become each slot's default | The seams have addresses that mean the same on every host |
| **2. Packs become packages** | A data pack is built as its own package root declaring its slot and contract, and can be left in the slot's pool on a host. The game reads its slots through the pool plumbing that exists (`pools/pool-sources.ts`, `pools/offered-pool.ts`; the Solomon's Kingdom session's `pools/content-gather.ts` is the same reader) | A catalog across hosts, for data only. No new trust question: data needs none |
| **3. The switch record becomes a configuration** | The per-hive on/off record is written as the canonical record of section 1 and appended to an instance bag | The composition has a signature. Undo, pin and compare come free |
| **4. Share it** | `config:<name>` in the signed index, membership in `configuration:bubblebee`, the view's "run as mine" and "start from this" | Configurations travel in the swarm. Desktops and tiles do not |
| **5. Code parts** | A slot whose contract carries code, behind the routes of section 4, with the sealed frame speaking the contract | New behaviour from other hosts, never as you |
| **6. The whole instance** | `for: "hive"`: the slots are the packages of the host directory, and the configuration is the signed form of trunk, picks and off-units | "Choosing one configuration for ourselves", for everything |

Steps 1 to 4 need no new safety machinery and are worth doing for Bubblebee
alone. Solomon's Kingdom asks for the same record and the same view
(its plan reads the parts record as `off(meaning) => Set<sig>`), so the record
of step 3 should be built once, in a generic home, and both games register
with it.

## 8. Open questions for jwize

1. **What does the instance bag name: the configuration, or a root minted from
   it?** Recommended: the configuration record is the truth, and the runnable
   root is derived from it (a cold client can rebuild it from the record, D3).
   The alternative is to mint a package root per configuration, as "Save as a
   named package" does now, and publish it as `install:<name>`. That reuses
   every existing reader unchanged, but identical choices stop being one
   signature unless the mint is canonical, and a root does not say which slot
   a branch filled.
2. **One key family or two?** Is a shared configuration `config:<name>`, or is
   it simply `install:<name>` pointing at something a newer shell knows how to
   read? Recommended: a new family, so an older shell never tries to install a
   record it cannot run (H3).
3. **Set slots: snapshot or live?** Recommended above: a snapshot, so a pinned
   configuration never changes when a host adds a round. Your 12-09 words
   ("picked up by the location … depending on what domains they have set up")
   read as live. Both can exist: the entrance gathers live, the configuration
   pins when you ask it to. Which is the default?
4. **Is "one package per slot" strict?** Or may some slots layer several
   packages in an order (a palette over a palette)? Recommended: strict; a
   layered look is a new package.
5. **Does following a person's configuration lend them your trust?** That is,
   may "I run what she runs" count as one of your voices for the code packages
   in it? Recommended: no. Their configuration is a selection; you add them as
   a voice in your requirements if you mean that, which is one deliberate act.
6. **Sealed code parts in a game loop.** A foe's behaviour in a sealed frame
   talks over messages, once per tick. Is that fast enough to be worth
   building, or do code parts start as "followed publisher only" with the
   sealed route later?
7. **May a configuration name a part's settings?** A tuning is a data package,
   so "settings" can always be a package. But a participant nudging one number
   would then mint a package. Is that right (everything is a signature), or
   does the record need a place for small local values?
8. **Does the configuration belong on the hive as tiles?** The doctrine lives
   as tiles so it can be edited by editing. A configuration could too: a
   `configuration` tile, one child per slot, the note naming the package. Or
   is it a record that only the view edits?
9. **Whose word is a slot?** `bubblebee:rounds` is owned by Bubblebee because
   its contract is in its publisher's index. If two publishers offer contracts
   for one word, the reader decides. Is that enough, or should the slot word
   carry the owner?
10. **Which hosts does a shared configuration point at?** The record names
    none by design. Should the share carry host hints, or is "the hosts you
    already read, plus the sharer's" always enough?
11. **Codex.** If this is taken, it reads as a few lines in Reach and Artifact
    (a configuration is a selection of package signatures by slot meaning; a
    part depends only on its slot's contract and core; a configuration vouches
    for nothing). You would lay them out as doctrine tiles; this page does not
    touch the codex.
