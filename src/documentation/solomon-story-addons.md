# Solomon's Kingdom: story add-ons

A story add-on is a participant's piece of the world: places they made — walked
worlds, overhead chambers, side-view caverns — and the **seats** that plug them
into the story. A seat is one relation, `"place P sits in entrance E"`. Anything
in a place can be an entrance: a door, a signpost, a tablet, a chest, a stone in
a room's wall, a patch of open air. What becomes an entrance is decided by the
seat, never by what kind of thing it is.

Code, under `hypercomb-essentials/src/games/solomon/`: `places/story-addons.ts`
(reading and seating), `places/mossback.story.ts` (the worked example),
`hive/story-tiles.ts` and `hive/tile-surface.ts` (where the tiles live). The
game as a whole, and why its stored words keep their spelling:
`documentation/solomons-kingdom.md`.

## Where an add-on lives

Under the game's own branch in the hive, beside its rooms and its menu. The
branch and the layer field keep their first names (`solomon-maze-v1`,
`solomonStory`): they are persisted words, and saved data never heals.

```
solomon-maze-v1/
├── <room tiles>…
├── menu/               one tile per menu option
└── stories/            one tile per story add-on
    └── mossback        solomonStory: { version: 1, bundle: { … } }
```

The first time the game opens it seeds `stories/` with the worked example. After
that **the tiles are the add-ons**. The word for plugging one in is `story`
(`games/story.queen.ts`):

- `story plug <sig>` — reads the JSON bundle stored under that signature,
  refuses it whole with the reason when anything is wrong, and otherwise writes
  it as the tile `stories/<bundle id>` (over any tile of that name).
- `story room <creation> <entrance>` — the one-act path from the Designer:
  a room saved there (its id, or its first eight characters) becomes a
  labyrinth of its own, seated behind the entrance — no JSON. The tile it
  writes is an ordinary add-on (`room-<stem>`), listed and unplugged like
  any other.
- `story unplug <id>` — puts an add-on away: HIDE FIRST, DELETE SECOND. The
  tile stands; the story is not seated until it is plugged again. It is
  concealed in the hive's one hidden pool (`hidden:items`, scope
  `solomon-story`) by the signature of its bytes, and is never deletable.
- `story plug <id>` — takes a put-away add-on back.
- `story list` — what the game holds: each add-on's places and seats, and
  which are unplugged.

Making the tile by hand — a tile under `stories/` whose layer carries
`solomonStory.bundle` — is the same act; editing the tile edits the add-on.

The game reads the tiles when it opens (before it continues a save, so a save
made inside an add-on's place can resume there). An add-on already seated this
session keeps its first reading; a reload picks up edits.

## The bundle

Plain data, JSON-shaped:

```json
{
  "version": 1,
  "id": "mossback",
  "name": "The Mossback",
  "worlds":   [ … WorldDefinition-shaped … ],
  "chambers": [ … ChamberDefinition-shaped … ],
  "caverns":  [ … { id, name, subtitle, theme, meters, art, finds } … ],
  "labyrinths": [ … { id, name, description?, entryRoomId?, rooms: [ { id, level, doors?, depth? } … ] } … ],
  "seats":    [ { "entrance": "greenwood/grove-gate-sign", "place": "mossback" },
                { "entrance": "mossback/old-mine", "place": "mossback-mine" } ]
}
```

- `id`, and every place id: `^[a-z0-9-]{1,64}$`. A place id must be **new** —
  nothing that already stands can be redefined.
- `worlds` read through `sanitizeWorld` (`places/worlds.ts`): ground, people,
  signs, caches, doors, groves — no shrines, riddles or sealed caverns, which
  belong to the valley's own story. A door or area may carry a `look` word; a
  look the game does not know is dropped and the door reads as before, never
  refused.
- `chambers` read through the same build every authored chamber goes through
  (`buildChamber`) and must be arrivable; the map's glyphs are the chamber
  legend's; a chamber may carry `foes`.
- `caverns` are ASCII plans drawn exactly like the game's own (`drawCavern`):
  `art` lines of equal width with one `<` mouth, optional `>` deeper, `:` deep
  finds; `finds` a second layer of item glyphs.
- `labyrinths` are side-on rooms on the rooms' engine, as the Designer saves
  them: each room's `level` reads through the Designer's
  own `sanitizeLevel` and must run; `doors` pair room to room
  (`targetRoomId`/`targetDoorId` by the rooms' short ids) and may be
  `keyed`; room ids are namespaced under the labyrinth's (`<labyrinth>-<room>`);
  no sigil relics or gates — those are the valley's own story. These rooms
  play by the classic rules; the Tower's rules, dangers and bosses are never
  part of an add-on. A labyrinth
  is a **place of its own** (kind `labyrinth`, id = the labyrinth's): seat
  it with `{ "place": "<labyrinth id>" }`. (Never an arrival of the valley's
  one labyrinth place — whose own squares seat other places — or a place
  could end up inside itself.) Its rooms are hydrated into hive tiles on
  first entry like every room; Escape comes back out, and re-entry lands at
  the last room, fresh.
- `seats`: `entrance` is `"<host place>/<entrance id>"`; the host may be a
  built-in place or one in this bundle; the entrance must be something the host
  really has; nothing may be seated behind it yet; `arrive` names one of the
  seated place's arrivals when it has several.
- The whole bundle may weigh at most 256 KB serialized.
- The vocabulary of a bundle is version 1 and stays so: the Tower's own
  words (its rooms' danger, boss and glyph words) are not part of it.

Anything wrong anywhere refuses the **whole** add-on; the game says why, once,
and goes on without it. Refusals: unreadable bundle; a place name that already
stands (every built-in Solomon's Kingdom place added since the Tower is named
`solomons-kingdom-…`, so a bundle that already named a place `tower`, `chart-room` or
`the-lookout` still installs); a seat behind a taken entrance; an entrance the host does not have; a
place nobody knows; and a story that would put a place inside itself (the seats
are checked with `validateStory` together with the built-in story).

## The worked example

`places/mossback.story.ts`: one world, **The Mossback** — the ridge the Greenwood's
signpost names — seated behind that very signpost (`greenwood/grove-gate-sign`).
It carries a shepherd, a cairn, a kite's nest and a shut mine (`old-mine`) —
and behind the mine's timbers, the worked example of a **room** as an add-on:
one side-on room (a key, a Bramble imp, which the bundle names by its kind
word `goblin`, and bricks) drawn as the Designer would save it, seated as the
labyrinth `mossback-mine`. Its bytes never change: an add-on already in a hive
must keep reading the same. The Sump's down-stair stays seated by nobody: the
open invitation.

## What an add-on cannot do (yet)

- Redefine or reseat a built-in place, or an entrance the story already uses.
- Carry attainment rows or guide steps; its places show in crumbs, saves and
  the found-set only.
- Seat anything inside the Tower: it holds no entrances in this release.
- Carry a picture scene, or travel to another host as offered content. Places
  and scenes offered by other hosts, and offering your own, come in a later
  release (`documentation/solomons-kingdom.md`, "What follows in a later release");
  in this release an add-on travels as a tile, plugged by its signature.
