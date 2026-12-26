# Switchable history — pick each item's version, then snapshot

*2026-12-01. Design; nothing here is built. jwize, after a `/backup restore`
question showed that one undo cannot reverse a restore: "seems like you would
want to selectively turn on and off history items to snapshot a new state",
then "we should be able to look at single behaviors as a revision list so we
can choose those in the behaviors window", and "the history matters here as
well but we manage them independently of the tiles".*

Two histories, one gesture each. **Tiles:** every place picks which of its
own versions is on; the picks are staged, previewed, and made live by a
snapshot. **Behaviors:** every behavior shows the revisions of the code that
brings it, and one is picked in the Beehaviors window. The two never write to
each other. A tile snapshot does not capture behavior revisions, and picking a
behavior revision does not touch a tile.

## Related documents

- [history-sigbag-as-root.md](history-sigbag-as-root.md): sigbags, markers, max = head, the time axis.
- [universal-history-plan.md](universal-history-plan.md): per-page leaf-only commit; the global clock was planned there but not built.
- [revision-mode.md](revision-mode.md): the per-location cursor and Make HEAD.
- [hive-snapshots.md](hive-snapshots.md): `/snapshot`, `/restore`, the seal, and why the install set is not in a snapshot.
- [beehaviors-and-packages.md](beehaviors-and-packages.md): a beehavior has no code version of its own; packages carry revisions and picks.

## Why: where the gap is today

Commit is **per page, leaf-only**: an edit appends one marker in its own
place's sigbag and the cascade to the parent is stopped. The view reads each
place's own head, so a parent's stored `children[]` signatures are frozen at
the parent's last commit and are never used for display (`history.service.ts`,
`sealSubtree`'s comment).

Consequences:

- **"The hive at a moment" is not one signature.** The root's earlier marker
  does not pin its descendants, so stepping the root back changes the root layer
  and nothing below it.
- **A hive-wide gesture writes N markers in N bags.** `applySealAt`
  (`history/seal-restore.ts`) appends one marker at every place that differs,
  for `/restore` and for `/backup restore` alike. Undo is per place, so one undo
  cannot reverse it.
- **The way back is a restore point.** When this was written `/backup restore`
  took one only when the hive already had snapshots; since 2026-12-03 it always
  does (question 3). A place on its own still has only its own undo.

None of this is wrong for editing. Per-page history is what makes an edit
cost one marker and keeps an undo on one page. What it does not give is a
hive-wide choice. This document adds one without adding transactions or
branches: history stays linear, and a past state comes forward only by
Make HEAD ([revision-mode.md](revision-mode.md)).

## Part 1 — Tiles

### The unit: a place picks one of its own versions

Every place (a location sigbag) has one pick:

| Pick | Meaning |
|---|---|
| **latest** (the default) | its head marker, as today |
| **an earlier marker** | that marker's layer |
| **hidden** | not reachable from the parent (hide first; nothing is deleted) |

Turning a history item **off** means picking the marker before it. Nothing
else is new: a pick only ever names a marker that is already in the bag.

### Gesture groups: one row for one act

One act often writes markers in many places at once: a paste of thirty tiles,
a restore, an import. The history list shows such an act as **one row**, and
switching the row switches every place in it together. A single place can
still be switched on its own.

A group is a **label, never a transaction**. Each marker stays an ordinary
marker in its own bag; nothing commits or rolls back as a unit. The label is
the act's time and name, recorded in each marker (see *The time in a marker*),
so the grouping is read from the markers and kept nowhere else.

### Rewind to a moment is a preset

"The hive as it was at T" sets every place's pick to **its last marker at or
before T**, never the nearest one: a marker just after T is a change made
after that moment. A place with no marker before T did not exist then.

Each bag is numbered in write order, so its times only rise and the lookup is
a binary search over its marker numbers: about ten reads for a thousand
markers. Over a hive of 12,634 places that is seconds, paid only when you
rewind.

"Before the last restore" is the same preset by group instead of by clock,
and works even where the times are unreliable (below).

### Staged, previewed, then a snapshot

- **While you switch, nothing is written.** The picks are a staged view: the
  grid draws each place at its pick, through the same grid engine as every
  view (no private walk).
- **The preview says what would change**: *40 places go back, 12 tiles added
  since would leave, 3 removed since would come back.*
- **Snapshot** does two things:
  1. appends one marker at every place whose pick differs from its head,
     through `applySealAt`'s promotion (Make HEAD; byte-identical content
     writes nothing);
  2. names the result in the snapshot index, as `/snapshot` does, so this
     exact state is one `/restore` away.
- **Leaving without a snapshot** drops the picks. Nothing was written, so
  nothing needs undoing.

### Keep newer tiles by default

A rewind usually means "give me the old version back", not "erase what I made
since". So by default:

- a place that existed at T takes its version at T;
- a tile added after T **stays in its parent's list** at its latest pick.

**The union rule.** If a parent is switched back to before a child existed
while the child is still on, the child is kept in the parent's list. A tile
you left on never disappears because of its parent's pick. Dropping the newer
tiles too ("exactly as it was") is an explicit choice, and it hides them.

### No longer shown

Every bag stays on disk whether or not a parent lists it. A **No longer
shown** list reads the bags whose head is not reachable from the current root
and offers each one back. It covers a rewind, an accidental restore and a
removed tile alike. It is derived on demand and never stored.

### The time in a marker

A marker's time is read from the file's `lastModified` today
(`history.service.ts`: `at: file.lastModified`). That holds while the file
stays where it was written, but anything that copies a marker resets it: the
legacy-bag drain (copy, verify, remove) and a restore on a new device both
do. Order survives a copy; the date does not.

**Proposal:** write the time and the act into the marker record:

```json
{ "layer": "<sig>", "at": 1796155862081, "act": "<sig of the act label>" }
```

`MarkerRecord` already allows optional fields. New markers carry `at`;
older ones fall back to `lastModified`. Rewind by group or by marker number
never needs it.

## Part 2 — Behaviors

### What a behavior's revision is

[beehaviors-and-packages.md](beehaviors-and-packages.md) settles that **a
beehavior has no code version of its own**: packages carry the revisions, and
a beehavior reflects the code that runs. This design keeps that. A behavior's
revision list is **read from the package paths that bring it** (the join in
that document's §1):

- walk the revision history of each path that brings the behavior;
- keep a row only where the bee(s) the behavior traces to changed signature,
  so runs of identical revisions collapse;
- date each row by its package revision.

The behavior's identity across revisions is its registered key and words,
never a signature: the signature is the revision.

### Choosing one in the Beehaviors window

Each Beehaviors row gets a revision picker beside its bulb, defaulting to
**latest**. A pick is written as a **pick on the package path** that brings
it (`hc:install:picks`, the record the hosts desk already keeps). There is
still one record. The Beehaviors window becomes a second way to set it, and
says so:

- **Other behaviors move with it.** A package path brings many behaviors, so
  the picker lists *also changes: mail desk, 1 view* before you confirm.
- **The cost is the package's.** A pick recomposes the install, sometimes
  with a restart, and the picker says so rather than pretending to be an
  instant bulb.
- **The way back still holds.** A path carrying `PACKAGE_WAY_BACK_WORDS`
  refuses a pick that would remove those words, as its switch already does.

This reverses one line of beehaviors-and-packages.md §2 ("neither window
gets the other's switch") **for revisions only**. The bulb stays the
Beehaviors window's alone; the off-switch stays the hosts desk's alone.

### An old revision must still run

An older bee was built against the core and dependencies of its day:

- the row records the dependency signatures that revision shipped with, and
  a pick brings them along by signature;
- if it still cannot load on this core (an export it imports is gone), the
  revision is marked **not compatible with this build** and cannot be picked;
  it fails closed rather than at startup.

### Its own history

Picks change over time and that history matters too, but it is not the
tiles' history. Today `hc:install:picks` is a single local record with no
past. Proposal: the pick set becomes a resource, and each change appends a
marker to its own lineage sigbag, so picks get undo, a revision list and
Make HEAD by the same primitive as tiles. It stays **local install state**:
not in a tile snapshot, not in a seal, not on a host
([hive-snapshots.md](hive-snapshots.md) §1).

What does stay with tiles is unchanged: the **lights and decorations** a tile
wears (where a behavior acts) are layer slots, so they rewind and snapshot
with that tile. "Independent" means *which code runs* and *what your tiles
say* each have their own history.

## What this does not do

- **No branches, no transactions, no detached head.** Every write is an
  appended marker; a group is a label.
- **No cascade.** Commit stays leaf-only; nothing here re-enables the climb to
  the root.
- **No second source of truth for membership.** A tile is shown iff it is
  reachable from the current root; "hidden" and "no longer shown" are reads
  of that, not flags.
- **No joint snapshot.** A tile snapshot never pins code, and a code pick
  never moves a tile.

## Open for jwize

1. **The second door.** Choosing a revision in the Beehaviors window means
   two windows can set one package pick. Is that the intent, or should the
   Beehaviors picker show the list read-only and open the hosts desk at that
   path?
2. **Union by default.** Should a rewind keep tiles added since by default
   (proposed), or should "exactly as it was" be the default?
3. **`/backup restore` meanwhile.** *Answered 2026-12-03: "make restore always
   take a restore point".* It takes one every time, names it in its message, and
   asks before going on when none could be kept (`backup.queen.ts` `#makeLive`).
   A hive that was never written, such as a new laptop's, has nothing to come
   back to: no point is taken and nothing is asked (2026-12-24).

## Order of work

1. `/backup restore` always takes a restore point (done; question 3).
2. `at` and `act` in the marker record.
3. The staged pick view for tiles, with rewind-to-T and by-group presets.
4. Preview, snapshot, and the union rule.
5. The No longer shown list.
6. The behavior revision list (needs the join from beehaviors-and-packages.md
   §1), then the picker, then the picks' own history.
