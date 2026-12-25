# Solomon: the living world

The overworld of the Solomon game is not a board of things that open once. It
keeps time, its people have days of their own, its places grow, its chests
fill again, and what is hidden in it is found by listening. Everything in it
is contributed the same way: a note on a tile, picked up as a member of a pool
of meaning.

Code: `hypercomb-essentials/src/games/solomon/places/living-world.ts` (the
model), `places/living-members.ts` (the member texts),
`places/living-built-ins.ts` (what the build carries), `art/living-paint.ts`
(what is drawn), `hive/living-content.ts` (the gather), `solomon-world.ts`
(the offer), and `pools/note-members.ts` (the part every application can use).

## What a traveller sees

- **One clock for every world.** An hour is 30 seconds; a day is 12 minutes.
  The journey starts at 08:00. Dawn is 05 to 07, day 07 to 18, dusk 18 to 20,
  night the rest. Weather (clear, mist, rain) is decided per three hours from
  the day and the hour, so it is the same for everyone at the same moment of
  their journey. The first hours are always clear.
- **People with days.** Each person has a temper, something they want, and
  stops through the day: an hour, a world, a spot, what they are doing there,
  and what they say while doing it. Where a person stands is worked out from
  the clock alone, so nothing about them is saved. They walk between stops on
  the ground a traveller can walk, and some cross from one world to another.
  When the way between two stops is longer than the time between them, the
  person hurries and arrives as the hour begins.
  Twenty things can be done: fishing, hunting, foraging, trading, mending,
  smithing, stargazing, patrolling, gardening, carving, lamplighting, sleeping,
  sketching, digging, singing, watching, herding, praying, walking, idle.
- **Places that grow.** A place has steps. A step is reached when what it
  asks for holds (days passed, a secret found, a rumour heard, another place
  grown, a story condition). Reaching it is announced once, puts things on the
  ground (a stall, a boat, a lantern post, a bonfire, …), and gives the people
  there something new to say.
- **Chests that fill again.** A find names a chest and what it asks for. When
  that holds, the chest is shut again with something new inside.
- **Secrets.** Nothing is marked on a map. A person lets a rumour slip when
  asked at the right hour, in the right weather, or once something else is
  known. A secret anyone speaks of gives itself up only to someone who has
  heard of it, on its spot, while everything it asks for holds, by pressing E.
  Four depths:

  | Tier | Called | What it asks |
  |---|---|---|
  | 1 | Close at hand | A local points at it |
  | 2 | Well hidden | The right hour, weather, or company |
  | 3 | Deep | Something learned in another world |
  | 4 | All but lost | All of that at once, and other secrets found first |

  Each world carries at least five, with every tier present, and every one can
  be found (`places/living-world.spec.ts` finds them all, the hardest last).
- **A ledger.** "Secrets x / y" opens what the land keeps: found ones in full,
  heard ones with the rumours as they were said, and the rest as "Not yet
  heard of".

Rumours and found secrets are knowledge, shared by every world of one journey,
which is how something learned in one world opens something in another.

## What a need can be

Stages, finds, secrets and rumours all ask in the same words:

| Need | Holds when |
|---|---|
| `{"phase":["dusk","night"]}` | it is one of those parts of the day |
| `{"weather":["rain","mist"]}` | the weather is one of those |
| `{"heard":"white-stag.1"}` | that rumour (secret id, rumour number, counted from 0) was heard, or that secret is already found |
| `{"secret":"hidden-seam"}` | that secret was found, in any world |
| `{"stage":"island/saltmere","min":2}` | that place has grown that far |
| `{"days":3}` | that many whole days have passed |
| `{"story":…}` | a story condition holds (`places/story-when.ts`) |
| `{"still":6}` | (a search) the traveller has stood still that many seconds |
| `{"beside":"island/ode"}` | (a search) that person stands within five cells of the traveller, where they are drawn: someone kept by a talk counts where the talk keeps them |
| `{"trail":[[72.5,63.5],[72.5,72.5]]}` | (a search) those spots were walked in order first; a trail left unwalked for an hour of the world is lost and starts again |

A list of needs holds when every one holds. The same need twice in one list is
refused. A `story` condition is one of `knows`, `done`, `has`, `not`, `all`,
`any`, at most four deep and six wide.

## Contributing: a note on a tile

A person, a secret, a stage and a find are each a member of their own pool of
meaning:

| Pool | A member is |
|---|---|
| `solomon:world-person` | someone who lives in the world |
| `solomon:world-secret` | something hidden, and who lets it slip |
| `solomon:world-stage` | one step of a place's growth |
| `solomon:world-find` | what a chest holds when it fills again |

To add one, write a note on any tile of your hive. The first line names the
pool and its version; the rest is the member as JSON, laid out however you
like:

```
solomon:world-person 1
{
  "id": "kestrel",
  "who": "island/kestrel",
  "name": "Kestrel",
  "role": "Kite maker",
  "color": "#7fb0d8",
  "temper": "Cheerful, easily distracted by wind",
  "wants": "To fly a kite from the top of the Spine",
  "lines": ["A kite is a letter you post to the sky."],
  "stops": [
    { "hour": 7, "world": "island", "x": 84.5, "y": 141.5, "doing": "carving", "says": "Spars first. Paper is the easy part." },
    { "hour": 13, "world": "island", "x": 70.5, "y": 134.5, "doing": "watching", "says": "The bay wind is steady after noon." },
    { "hour": 20, "world": "island", "x": 84.5, "y": 141.5, "doing": "sleeping", "says": "No wind at night worth the string." }
  ]
}
```

In a stop, `says`, `via` and `from` are optional:

- `says` is the line spoken there. Without it the person has nothing to say
  about what they are doing.
- `via` and `from` belong to a stop in another world than the stop before it.
  `via` is where the person leaves the world they were in, and `from` is where
  they enter the world of this stop, each as `[x, y]`. They walk to `via`, are
  gone from one world, and an hour after setting out they walk on from `from`.
  When the stop before lasts less than two hours, the crossing takes half of
  it instead of an hour. Without `via` they vanish where they stood; without
  `from` they appear on the stop itself.

A stop that crosses from the island into the Greenwood, out by the valley's
grove and in by the wood's gate:

```
{ "hour": 10, "world": "greenwood", "x": 37.5, "y": 48.5, "doing": "trading", "says": "Kites for tall trees. I know.", "via": [65.5, 115.5], "from": [36.5, 47.5] }
```

### A secret

```
solomon:world-secret 1
{
  "id": "lost-kite",
  "world": "island",
  "name": "The Lost Kite",
  "tier": 2,
  "x": 71.5,
  "y": 135.5,
  "reach": 2,
  "verb": "search",
  "needs": [{ "phase": ["day"] }, { "still": 4 }],
  "hints": [
    { "by": "island/kestrel", "text": "My best kite came down in the reeds by the bay. Stand still there in daylight and you will see the tail.", "needs": [{ "phase": ["day", "dusk"] }] }
  ],
  "close": "Reeds, and something bright caught in them. It will not show while you move.",
  "found": { "words": "A red kite, its string wound round a reed. A folded note is tied to the tail.", "items": [{ "kind": "note", "name": "Kestrel's flight notes" }] },
  "gossip": "Somebody found a kite in the reeds. Kestrel has not stopped smiling."
}
```

- `tier` is 1 to 4. `reach` is how near the spot counts, from 0.5 to 6.
- `verb` is one of `search`, `dig`, `fish`, `listen`, `wait`, `call`.
- `needs` is what must hold at the moment of the search. `hints` are the
  rumours, each told by the person named in `by` while its own needs hold; a
  secret with no hints can be stumbled on.
- `close` is what the ground says to someone who has heard of the secret and
  searches on its spot too early.
- `found` is what is shown when it gives itself up: words, and up to five
  items. An item's `kind` is one of `note`, `gem`, `coins`, `feather`, `key`,
  `great-key`, `map`, `lodestone`, `lantern`.
- `gossip` is what two other people of that world say once it is found; it
  may be empty. It is never told by someone who gave a hint or whose name is
  in it.
- Nobody is shown where a tier 3 or tier 4 secret lies; a tier 1 or 2 heard
  of glints when everything but the search itself holds.
- A world inside the island is left by walking back onto the spot it was
  entered by. A secret may lie there: the way out waits while a secret that
  has been heard of would give itself up on that spot, and takes the
  traveller out again once it is found. Do not put a secret that asks for
  someone `beside` it there; whoever comes for it is walked out when that
  person is elsewhere.

### A stage

```
solomon:world-stage 1
{
  "id": "kite-field-1",
  "world": "island",
  "place": "kite-field",
  "step": 1,
  "name": "The Kite Field",
  "needs": [{ "secret": "lost-kite" }],
  "arrives": "Kestrel has strung a line of flags along the bay. People stop to look up.",
  "props": [{ "look": "banner", "x": 71.5, "y": 133.5 }, { "look": "bench", "x": 73.5, "y": 134.5 }],
  "lines": [{ "by": "island/kestrel", "text": "You found her! Come and fly one. The field is open." }]
}
```

- `place` names the place that grows and `step` (1 to 12) says which step
  this is; other members ask for it as `{"stage":"island/kite-field","min":1}`.
- `arrives` is announced once, when the step is reached.
- `props` are what then stands on the ground, at most 12 for a step. A `look`
  is one of `stall`, `lantern-post`, `banner`, `boat`, `well`, `bonfire`,
  `statue`, `flower-bed`, `crates`, `scaffold`, `fish-rack`, `tent`,
  `standing-stone`, `cart`, `bell`, `beehive`, `signal-fire`, `bench`. A world
  shows at most 96 at once, and the game's own come first.
- `lines` are what the people named in `by` say from then on.

### A find

```
solomon:world-find 1
{
  "id": "court-kite",
  "world": "island",
  "cache": "court-cache",
  "step": 2,
  "needs": [{ "secret": "lost-kite" }],
  "name": "The Coffer, With a Tail",
  "lore": "Somebody has shut the coffer on a length of kite string. What it is tied to is inside.",
  "items": [{ "kind": "feather", "name": "Kite-tail feather" }, { "kind": "coins", "name": "A reel's worth of coins" }]
}
```

`cache` is the chest that fills again, `step` (1 to 12) orders its fillings,
and `needs` is what must hold before it shuts with this inside.

When the tile is lit, the note is a member:

- **In your own game at once.** The game reads the notes of your lit tiles
  when it opens and takes every one that reads as a member. A note that does
  not read is left out and nothing else is disturbed.
- **For everyone who follows your host**, when you publish: the member is
  offered under its pool, and their game gathers the union of the hosts they
  follow.

The note is turned into one canonical text (header line, one line of JSON
with every field in a fixed order, one final line feed), so the same member
written two ways has one signature. Every field is checked, and all are
required except a stop's `says`, `via` and `from`. A member that breaks a rule
is refused whole. The rules:

- A field the family does not have is refused, and so is a missing one.
- Names are at most 40 characters, a spoken line 240, a longer passage (what
  a secret or a find shows) 480.
- Positions and hours are in halves (`84`, `84.5`): a cell or the middle of
  one, from 0 to 256; an hour from 0 to 23.5. No two stops of one person
  share an hour.
- An `id` is lower-case letters, digits and hyphens, 2 to 32 characters,
  starting with a letter. A `who` is `world/id`. A colour is `#rrggbb` in
  lower case.
- At most 12 stops and 8 lines for a person, 8 needs in a list, 6 hints for a
  secret, 6 spots in a trail, 12 props and 8 lines for a stage, 5 items in
  what is found.
- A person or a secret is at most 6 kilobytes as its canonical text, a stage
  4, a find 2.

Two members that claim the same seat are one seat: a person by `who`, a stage
by world, place and step, a secret and a find by `id`. A seat is kept by
whoever claims it first: what the build carries, then your own notes, then
what hosts offer. So a member adds to the world (a newcomer, a further step of
a town, another secret, another filling of a chest) and never displaces what
is already there; a member that claims a taken seat is refused and counted.

A world is named by its id (`island`, `greenwood`). A member names the world
it belongs to, so a member is picked up wherever that world is walked.

## The pattern, for every application

`hypercomb-essentials/src/pools/note-members.ts` is not about the game. It is
the way any application lets people contribute what it shows:

1. Name a pool of meaning for each kind of thing (`family:kind`).
2. Give a `draft(note)` that answers the member's canonical text, or `null`
   when the note is not one of yours.
3. `noteMemberContribution(family, label)` registers it with the pool
   contributions, so publishing a hive offers the members its lit tiles
   carry.
4. `litNoteMembers(family)` reads the same notes for immediate use at home,
   and `gatherContent` unions them with the hosts a hive follows.

Nothing is listed in code. What an application shows is whatever its pools
hold at the location it is opened from, and every tile is a place something
can be left.
