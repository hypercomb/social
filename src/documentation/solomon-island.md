# Solomon's Kingdom: the island

The adventure above the rooms is Hexmere, an island Wren walks across without the screen ever changing. It grows outward from one busy centre, and it is meant to hold shrines that other people build.

## One primitive: the place — BUILT

Everything in the adventure is the same thing: a **place**. This is the hypergraph, the same pattern Hypercomb uses for tiles and layers. This section described a plan; it is now the shipped shape of the game, verified by `places/place.spec.ts`, `places/story.spec.ts`, and every playthrough spec listed under Verification below. The game as a whole, its persisted words and the Tower are in `documentation/solomons-kingdom.md`.

- **A place** has a view and a map. The view is one of six (`PlaceKind`, `places/place.ts`): the top-down island, a rectangular chamber (torchlit cavern, lit interior, or daylit grove), a side-on labyrinth room, a side-on cavern under a camera, a picture scene, or the Tower.
- **A place holds entrances.** An entrance is a placeholder in the map: a cave mouth, a door, a shrine plot, a town gate. It names no place. Any place can seat into it, through a mark the place itself wears.
- **Walking into an entrance goes down** into the place seated there, a world of its own at its own scale. **Leaving goes back up** to exactly where you came in.
- **There is no special top or bottom.** The island is itself a place and can sit in an entrance of something larger, and any node can become another tree. The world is infinite by composition, not by size.
- **Every place is atomic.** It stands alone, carries its own look, and depends on no parent. That is why a community shrine is simply a place someone made, seated into a plot (still design-only — see Next).

What this built, concretely:

- **Shell.** `shell/overlay.ts` keeps one **path of places** (`PlacePath`, `places/place.ts`), like the hive's lineage, instead of fixed world/room/dungeon modes. One dispatcher (`#request(intent)`) handles every `enter`/`leave`/`home`/`crumb`/`surface`/`design`/`go` navigation (`go` takes the traveller straight to a named place, as `/solomons-kingdom tower` does); one key-handling model routes every key, in every place, with no switch on place kind.
- **Views.** `PlaceRuntime`/`RuntimeShell` (`shell/place-runtimes.ts`) is the one contract every place's runtime implements — `IslandRuntime`, `LabyrinthRuntime`, `ChamberRuntime`, `SceneRuntime` (`shell/scene-runtime.ts`), `TowerRuntime` (`shell/tower-runtime.ts`). A runtime may answer `stepBack()`, so Escape inside it goes one level back before it leaves the place. Push-to-enter (walk into a portal and hold the direction for `PUSH_DELAY`), beside-prompt bubbles, and the zoom-and-veil transition are all one mechanism, cross-substrate (see "Push, prompts and the zoom" below).
- **Saves.** A save (`hive/adventure-save.ts`, version 3) holds the path and each visited place's own facts, keyed by place, plus the labyrinth's own opaque journey blob, carried knowledge, and two small reveal ledgers (see Saves below).
- **Hypercomb.** Places are still plain data, not yet Hypercomb layers — signing, sharing, and seating places as pheromones/decorations remains future work (see Next). Definitions stay plain data specifically so that step stays possible without a rewrite.

## Kinds of place

| Place | View | What you do there | State |
|---|---|---|---|
| **The island** | Top-down, three-quarter | Walk anywhere without a screen change; talk, read signs, open caches, use the wand on brickwork, assemble shrines | Built |
| **Chambers** | Top-down, rectangular | Two three-floor caverns (Wayfarer, Highland), one interior chain (Wenna's house → cellar), one area place (the Hollow Grove), and two fought overhead places (the Undercroft, the Sump) — inscriptions, rune gates, blocks and plates, hidden alcoves, walked by torchlight or, in the house and the grove, daylight. The first nine hold no foes; the Undercroft and the Sump carry prowlers and flitters. No chamber ever opens a Hush. | Built, on one shared `ChamberModel` |
| **Labyrinths** | Side-on, one screen per room | The Sunseed Rooms, the Tideglass Rooms and the Pyramid of Accord, joined across depths; every square is a native tile layer. They also carry a learnable stance, two weapons, three spells, and sealed-stone barriers — the Hush (see below). | Built |
| **Side caverns** | Side-on, long | Long runs and deep shafts on the rooms' jump and wand physics, with a camera | Built |
| **Picture scenes** | One painted view | Spots in the picture are entrances: walk the focus to one and enter it | Built: three, below |
| **The Tower** | Side-on rooms | Five worlds of ten rooms each, climbed from its foot (`documentation/solomons-kingdom.md`) | Built |

**Three-quarter view.** The ground is seen from above. People, trees, houses, brick walls and cliffs are seen from the front, so a person shows their face walking toward you, their side walking past and their back walking away. Anything tall rises into the cell behind it: walk north of a tree or a house and you pass behind it; walk south and you are in front.

## Epicentre first

The island is large (256 × 192 cells), but play is dense rather than spread out. Everything in the first hour sits within a short walk of the start:

- **The Sevenfold Valley** — the original valley, tile for tile: Mira, Oren and Sela, the three shrines, the two caverns. Three gaps in its tree ring now open onto island roads.
- **The Brick Garden** — directly east of the valley. It holds the island's wand puzzles, the Brickwarden who explains them, and three caches.
- **Saltmere** — the harbour town, directly south of the valley.

Lanternwick, Cinderreach, the Spine, Mirror Lake and the four shrine plots are further out. New content is added at the edge of what already exists, so the island fills from the centre outward.

## The island is derived, never stored

`ISLAND_DEF` (in `places/rpg-overworld.ts`) is a small definition: a seed, a size, a mountain spine, forests, lakes, rivers, towns, clearings, hand-made places and the roads between them. `buildIsland` (in `places/island.ts`) derives everything else from it: height, coast, forest, lakes, rivers and bridges. The grid is never saved. A cold client rebuilds the same island from the same definition, and a road that cannot be built throws an error instead of leaving a place unreachable.

A save holds only what the player did: their position, conversations, knowledge, filled sockets, opened caches, and the cells their wand changed.

- World snapshot **version 2** stores island coordinates.
- A **version 1** save (the old one-screen valley) is translated into the valley. A version 1 position outside the valley's own bounds is refused, never guessed.

## Hand-made places

A **stamp** is a small map set into the island tile for tile, the way the valley is. It lists its **gates**: the border cells where roads meet it. Roads route around a stamp's interior and connect at those gates. The Brick Garden is the first stamp.

## The wand on the island

The wand (Z) acts on the cell in front of the cell you are standing in.

| Built cell | After the wand | Walkable after |
|---|---|---|
| `crack` (cracked brick) | `rubble` | yes |
| `rune` (rune plate) | `laid` brick | no |
| `spring` (rune spring) | `stone` (stepping stone) | yes |

Casting again undoes the change. A `seal` stands until every rune plate in the same place holds a brick; then it becomes rubble, and it closes again if a brick is lifted. `brick` is always solid.

Rules that stop the wand trapping you:

- It will not close a cell you are standing in.
- A seal will not close on you.
- Every change can be undone, so no cast can lock you out of a place.

Changes are saved as `<place>:<col>,<row>` in the place's own coordinates. A save therefore survives the island growing or a stamp moving.

The Brick Garden teaches all of it:

- A cracked door opens the walled court.
- Four rune plates open the seal in front of the Brickwright's Coffer.
- Six rune springs make a stone path to the islet chest.
- A cracked brick in a ruined wall hides a nook.

The specs walk each puzzle with real movement and casts, so the puzzles are proven solvable.

## Reading, talking and treasure

- **Signposts** are read by walking up to them. Their words appear in a bubble above the sign and fade as you walk on. E never goes to a sign.
- **Residents** answer a click or E with their next line, spoken in a bubble over their head. People who ask you something (Mira, Oren, Sela) keep a dialog, because they need an answer.
- **Dialogs** close with E, the key that opened them, as well as Escape or ×. There is no "keep exploring" button.
- **Chests** play a short scene the first time they open: the lid swings back in a burst of light and the items rise out. The items go into the journal. A chest behind a seal or a cracked brick stays hidden until the wand opens a way to it.

## Push, prompts and the zoom

One rule, stated once, holding identically for the island, every chamber,
and the labyrinth — no place kind gets its own version:

- **A portal** (island doors/cave-mouths/open-shrines/area-edges, chamber
  exits/entrances/the Rising Light, a labyrinth door) is entered by walking
  into it and holding the direction for `PUSH_DELAY` (0.3s), or a click on
  its marker. E never enters a portal. Beside one, a tag names it and its
  destination, no key hint: "Stairs down · The Cistern."
- **An E-target** (a chest, a door, a gate, a lever, a lamp, an alcove, a
  resident, a labyrinth stele or chest, an island sign or plot) is acted on
  with E or a click, from within reach. Beside one, a bubble reads
  "`<name>` · E to `<verb>`."
- **A tag-only** feature reports state and is never triggered directly — a
  chamber shutter latches itself once its plates are pressed; a labyrinth
  barrier opens itself the instant its own attainment is learned. Its bubble
  carries no verb: "Sealed stone · it knows the Ward of the Wright."

Crossing between the island and any chamber, area, or labyrinth plays one
zoom-and-veil transition, drawn from a coarse picture (`seed()`) of the
place being left. A labyrinth's own room-to-room passage keeps its earlier,
separately-built door veil; the shell's zoom plays only at the outer
island boundary, and never while a Hush (below) is open — entering or
leaving a room always clears one first.

## The story table

One table, `STORY` (`places/story.ts`), is the only reshuffle surface in the game:
a list of `{ entrance, place, arrive? }` rows, each saying which place sits
in which entrance, and where inside it a traveller arrives. Eleven chambers
seat this way today — the two three-floor caverns, the interior chain, the
Hollow Grove, the Undercroft and the Sump — plus the three labyrinths seated into the island's dawn/
tide/pyramid shrines. The Tower, the newer ways and the picture scenes are
appended after every older row, so no older seat moves. `places/places.ts` derives everything the shell's chrome
needs from that one table and the place catalog (`PLACES`): breadcrumb
labels, floor labels within a group, a group's entry place, and which
`GROUPS` mark (`wayfarer-cavern`, `highland-cavern`, `chandlery`) a place
wears — the Hollow Grove wears none, since it is a single area, not a floor
in a group. Reshuffling the story table — moving a cavern to a different
shrine, adding a new floor — is a one-line change to `STORY`; nothing else
in the game encodes a place's position.

## Chambers

`places/chamber.ts`'s `ChamberModel` is the one engine behind every cavern, the
interior chain, the Hollow Grove, the Undercroft and the Sump — eleven `ChamberDefinition`s
(`places/chamber-places.ts`), each a plain map plus its own exits, entrances,
tablets, gates, chests, doors, shutters, levers, plates, blocks, lamps, lamp
sets, alcoves, and residents. One model, one set of rules, for all eleven:
continuous movement on a quarter-tile-radius box; push-to-enter portals that
disarm on arrival and re-arm only once you've stepped well clear; tablets
read by dwelling nearby, never by E; blocks pushed by holding a direction
against them for `PUSH_DELAY`, onto plates that latch a shutter permanently
once every plate in its rule is pressed; doors unlocked by that chamber's
own key chests, never counted across chambers; rune gates read from a
tablet and solved in the order it teaches; lamp sets (ordered or not) that
reveal a hidden chest or the chamber's artifact on completion; a wand
(`places/wand-rules.ts`) that is always fully reversible and can never trap you;
settling stones that send a room's blocks home; and the Rising Light,
entered by pushing, that closes a chamber's own finale. A chamber may also
carry `foes` (the Undercroft and the Sump do; the nine above hold none):
prowlers and flitters with routes, met with the wand's laid stone, never
fought (see "Worlds within worlds" below). There is no Hush, weapon or spell
in a chamber: the Hush (below) lives entirely in the labyrinth, on a
separate model that shares no runtime code with `ChamberModel`.

The Hollow Grove (`island/valley-grove`) is the one **area** place: no
floor, no group, walked in from any of four edges (its own `WorldArea`
mechanism) and pushed back out the same way. Its content — a cracked
boulder, a rune spring turned to a stepping stone, two chests, a bark-marks
tablet, and Nettle the herb-gatherer — is its own, not a re-skin of a cavern.
A deer track in Whisperwood is a second way in.

Every chamber reading, chest, and its artifact/Rising-Light payoff raises
one **gain screen** rather than a view-owned dialog — see "Reading, talking
and treasure" above and the items-table doctrine in
`hypercomb-essentials/src/games/solomon/ADVENTURE.md`.

## The Hush, weapons, spells, and barriers

The labyrinth rooms (Sunseed, Tideglass, the Pyramid of Accord) keep every
pre-existing platforming mechanic untouched — the wand-as-cast/dispel,
embers, doors gated by a `SigilRequirement`, relic pickups — and also
carry a proximity duel state, **the Hush**, gated behind one thing: reading
the **Stele of the Stand**, on bare floor at the very start of Sunseed
Porch, before any platforming at all. Until then, nothing can open a Hush.
Once armed, coming within reach of a grounded fighter (a Bramble imp, Kiln
face, Slag tortoise or Flint hare; kinds `goblin`, `gargoil`, `dragon`,
`saramandor`) at roughly the same height, or a flying Dusk owlet (`neul`) at
any height, locks time around the exchange: the marked foe and its shots slow
to 0.65×, every other foe and the candle slow to 0.25×, and Wren alone stays
at full speed, always. A kill, a parting beyond reach, a forgiven hit (it
costs candle and a knockback, not a life), or a stalemate timer
all end it cleanly. **Nothing about a Hush ever moves the camera, changes
the screen, or crosses a door/zoom transition** — those are hard rules, not
defaults to be revisited. Outside a Hush, everything is exactly as before:
a touch costs a life, a shot kills. Only those five kinds ever open one;
the Murk, Fizz, Echo and Watch glyph (`ghost`, `sparkball`, `demonhead`,
`panel`) stay ordinary hazards.

Steles teach a spell or the stance; chests hand over a weapon — both
E-gated, learned once. One registry (`places/attainments.ts`) — the same one that
tracks every relic piece, treasure, and conversation — carries all six as
real rows, shown through the same gain screen and items table as everything
else, never a second, parallel system:

| Kind | Id | Use | What it does |
|---|---|---|---|
| Stance | `stand` (The Stand) | permanent | Arms the Hush. |
| Weapon | `sickle` (Sickle of the Sun) | C, cycle N | Close in; a non-killing hit staggers a foe. |
| Weapon | `sling` (Tideglass Sling) | C, cycle N | Thrown and caught; fetches an item it crosses. |
| Spell | `ward` (Ward of the Wright) | V, cycle B | No wax; turns an incoming hit or shot into a stagger on the attacker. |
| Spell | `ember` (Kindle Ring) | V, cycle B | Costs wax; flame two tiles wide. |
| Spell | `hold` (Stillflame) | V, cycle B | Costs wax; stops the room, and a marked foe longer. |

A **barrier** is a sealed stone wall carrying one requirement (`needs:` a
stance/weapon/spell id) that opens itself the instant that id is learned,
wherever the player stands — no brazier, no second unlock step. It is
tag-only, exactly like a chamber shutter: nothing opens it directly, and E
beside one does nothing.

Placements live in `rooms/labyrinth-rooms.ts`, entirely inside the
labyrinth's own rooms, a disjoint set from every chamber map above. The
Sunseed Rooms' heart holds a barrier that needs the Kindle Ring (`ember`),
and the Starbloom Heart one that needs Stillflame (`hold`). Every placement
sits on solid, reachable ground, approachable from a side, and never seals
the only route to its own prerequisite.

## Saves

A save (`hive/adventure-save.ts`, version 3) holds the path of places, each
visited place's own facts keyed by place, the labyrinth's journey state as
one opaque blob, carried knowledge, and two small reveal ledgers:
`revealed` (which attainment/chest gain screens have already played) and
`found` (which entrance keys have been stood beside, passed through, or
read). Older saves migrate forward and never lose data: a version 1
(one-screen valley) or version 2 (island-coordinate) world save is
translated into the new path; a version 1 scroll-dungeon snapshot (the
retired single-floor cavern) migrates into its matching cavern's own
chamber facts. The Hush and its `kit`/`weapon`/`spell` needed **no save-
format change at all** — they ride inside the same opaque journey blob the
labyrinth always exported and restored, so an old save simply loads with
none of the three, exactly like an old save loads with no blocks moved.
A version 2 island snapshot standing on a cell where a newer way now sits
(the Tower door, the Spine Stair, the chart-house door) resumes beside it
and can walk away; anywhere else it restores exactly
(`places/island-resume.spec.ts`).

## Community shrines (design, not yet built)

The goal is for players to build their own shrines, with their own puzzle rooms, and set them into the world.

- **A shrine is one artifact.** It holds its rooms (any of the three inner kinds: labyrinth, treasure room or scroller) and its own appearance. It depends on no plot and no island, so it still looks like itself when shared alone.
- **A plot is a placeholder, not a parent.** It has a position, a footprint and an entrance style, and names no shrine. An empty plot is a finished state; the island already has four.
- **A shrine seats onto a plot through a mark the shrine wears.** The position lives on that mark, so one shrine can stand on several plots, on several islands.
- **Discovery follows the pools-across-hosts pattern** (`pools-across-hosts.md`): shrines are found at a pool address, never through a named file.
- **Still to decide:** which shrine a plot shows when several seat on it, and how players find, rate and curate shrines.

## Rendering

- `art/island-paint.ts` paints two canvases. **Ground** sits under the people; **above** sits over them and holds only what rises into the cell behind a thing.
  - Land is soft unions of per-cell discs filled with tileable, procedurally generated textures, so coasts, forest floors and roads have organic edges.
  - Each chunk is baked once; a cast forgets only the chunks around its cell.
  - Relief (`art/island-relief.ts`): hillshade lit from the upper left, ambient occlusion, sea-depth bands, cliff faces in strata with a snow lip and scree, and an inked crest along the Spine, broken where the Spine Stair crosses it.
  - Ways in are baked into the ground (`art/island-features.ts`): caves under knolls or arched into rock, the stair, the deer track under the crowns, trodden gaps into groves, paving at the Tower.
  - A moving view bakes within 4 ms a frame; a cold open bakes everything it shows.
  - Per frame it draws only water glints, drifting cloud shadows and high cloud wisps, motes, wand effects and one baked light grade. No `shadowBlur`.
- `art/island-sprites.ts` draws the walkers, Wren among them; the island only calls `drawWalker`, `lookFor` and `PLAYER_LOOK`.
- `art/island-places.ts` draws shrines, the pyramid, cavern mouths, plots, caches and signposts in the same cartoon language.
- People and entrances are real buttons on a layer that moves with the camera, so the map stays keyboard- and screen-reader-usable.

## Worlds within worlds, caverns, fights and add-ons — BUILT (2026-09-22/23)

Everything below rides the one primitive above: a place is a place, an
entrance is a **mark** a seat puts on a thing — never a kind of thing.

- **Worlds within worlds** (`places/worlds.ts`, `places/rpg-overworld.ts`). A world is a
  `WorldDefinition`: its own generated island (`places/island.ts`, with an
  `edge` of sea, wood or cliff), start, people, signs, caches, doors and
  groves. The Greenwood sits behind the valley's dense grove; the Mossback
  ridge sits behind the Greenwood's signpost (as a story add-on). Anything
  in a world can lead in: a door, an area you walk into, a signpost you
  push against. `registerWorld`/`sanitizeWorld` take a participant's.
- **Twelve fought labyrinth rooms** (`rooms/labyrinth-rooms.ts`): hand-drawn on two
  layers (art + finds), with keyed doors, buried finds behind bricks, and a
  pinned twelve-room fought route. Every square of a room can be seated —
  open air or a stone in the wall.
- **Side-view caverns** (`places/side-cavern.ts`, `shell/side-cavern-view.ts`): long
  runs and deep shafts on the rooms' engine under a camera — the Root Run
  east under the Mossback, the Burrow straight down — with bottomless pits
  (`LevelDef.pits`), a mouth, a way deeper behind the cavern's key, and
  ASCII plans (`drawCavern`) a participant can draw too.
- **Overhead caverns** (`shell/chamber-view.ts`, `art/cavern-paint.ts`):
  a chamber bigger than its window scrolls under an eased camera, with
  three-state fog (unknown / remembered / torch-lit), a minimap of what
  the torch has shown, a `map:` grant that charts it whole, and ground
  with moss, rubble and damp stone. The Undercroft, and the Sump below it.
- **Things live down there** (`foes` on a `ChamberDefinition`): a prowler
  (`prowler`, drawn as a bramble imp) walks its route and hunts her on a clear line of sight,
  loses her after a while, and sends her back to where she came in when it
  catches her — the den resets, with a moment's grace. A flitter (`flitter`, a bat)
  flies in bursts, crosses water, is never crushed, and **never hunts: it
  keeps its round, and its round is the danger** — a crossing is timed.
  Beyond the torch only their eyes show.
- **The wand lays a stone block on bare floor** and lifts it again. It
  stops anything; laid on a prowler's square it crushes it; a bat is only
  shooed. The stone stays where it fell — in a corridor that is a wall of
  your own making, so lift it before going on.
- **Story add-ons** (`places/story-addons.ts`, `hive/story-tiles.ts`, the `story`
  word in `games/story.queen.ts`): a participant's worlds, chambers and
  caverns plus the seats that plug them in, as a tile under the game's
  `stories` layer — read whole or refused whole, seated when the game
  opens; `story plug <sig>`, `story unplug <id>` (hidden, never deleted),
  `story plug <id>`, `story list`. Format and rules:
  `documentation/solomon-story-addons.md`. The Sump's down-stair and the
  Mossback's shut mine are the open invitations.
- **Saves put her back where she stood**: a place already standing when the
  slot is read takes its facts at restore (the island is built at mount).
  Escape / right-click inside a place is "come back out" one level; leaving
  a labyrinth resets its rooms, and re-entry lands at the last room.

## New ways and picture scenes — BUILT (2026-12)

Added after the Tower door, so every older encounter keeps its place and
its seat (`places/island-ways.ts`; each stands at least five cells from
anything older and can be walked to from the start):

- **The Spine Stair**, a switchback stair to a notch in the ridge, seated
  on the scene **The view from the Spine** (`solomons-kingdom-lookout`).
- **The chart-house door** in Lanternwick, seated on **The chart room**
  (`solomons-kingdom-chart-room`).
- **A deer track** into Whisperwood, an area walked into from its edges,
  seated on the Hollow Grove.

A **picture scene** (`places/scene-format.ts`, `places/scenes.ts`) is one
painted view whose spots are its entrances: at most 12, each a shape inside
the picture with a name, read strictly. Pictures are painted by our own
painters (`art/scene-painters.ts`); a scene that names an image is refused
in this release. `shell/scene-view.ts` makes each spot a real button with a
roving tab stop in reading order, one polite live line, hit targets of at
least 24 pixels, and a focus ring that survives forced colours. E, Enter,
Space or a click enters a seated spot; an unseated spot says its line and is
recorded as found.

- The lookout looks over the island: its far cave leads to the Hall of
  Hours, its wood to the Greenwood, and one spot is "The Tower beyond the
  valley".
- The chart room's table holds the island on paper, its pins placed from
  the island's own data: the Spine Stair, the deer track, Wayfarer Cavern.
  Its framed picture is a third scene, **A painting of the Saltmere light**,
  whose lit harbour window leads to Wenna's house. The painting is never
  seated to the Tower.

The scenes' seats are `SCENE_STORY`, appended last to `STORY`.

## The Tower — BUILT (2026-12)

The Tower's door stands at (77.5, 112.5) and seats the place
`solomons-kingdom-tower`. Inside: five worlds of ten rooms each, landings between
them, a hidden Vault in one room a world, and the Keeper at the summit. Its
rooms are not places: the Tower holds no entrances in this release, so
nothing can be seated inside it yet. The whole account is
`documentation/solomons-kingdom.md`.

## Files

Paths are under `hypercomb-essentials/src/games/`.

| File | Role |
|---|---|
| `solomon/places/place.ts` | The place graph: `PlacePath`, seat queries, routing, `PlaceSeed` |
| `solomon/places/story.ts`, `places.ts` | `STORY`, `STORY_BOARDS`, `PLACES`, labels, group and floor derivation |
| `solomon/places/story-when.ts` | `StoryWhen`/`StoryFacts` — the conditions language every reveal and gate reads |
| `solomon/places/attainments.ts` | The one reveal, progress and use registry — pieces, items, knowledge, places, tasks, contributions, abilities, and the six skill rows |
| `solomon/shell/gain-screen.ts`, `items-table.ts` | The corner reveal card and the Items/Pieces/Knowledge/Places/Tasks table |
| `solomon/shell/held-items.ts`, `held-tooltip.ts` | What Wren holds now, as a row or a strip, and its tooltip |
| `solomon/shell/place-runtimes.ts` | `PlaceRuntime`/`RuntimeShell` and the island, labyrinth and chamber runtimes |
| `solomon/hive/adventure-save.ts`, `save-slots.ts` | Save v3, migration from v1/v2 and the retired scroll-dungeon v1; the three slots |
| `solomon/places/chamber.ts` | `ChamberModel` — the one engine behind every chamber |
| `solomon/places/chamber-places.ts` | The eleven `ChamberDefinition`s and their `GROUPS` |
| `solomon/places/worlds.ts` | `WorldDefinition`s beyond the valley (the Greenwood), `registerWorld`, `sanitizeWorld` |
| `solomon/places/side-cavern.ts`, `shell/side-cavern-view.ts` | Side-view caverns drawn from ASCII plans, and their camera view |
| `solomon/places/island-ways.ts` | The Spine Stair, the chart-house door, the deer track and its seat |
| `solomon/places/scene-format.ts`, `scenes.ts`, `entrance.ts` | Picture scenes: the strict reader, the three built-in scenes and their seats, entrance lists |
| `solomon/places/story-addons.ts`, `hive/story-tiles.ts`, `places/mossback.story.ts` | Story add-ons: reading, seating, the hidden pool, the worked example |
| `story.queen.ts` | The `story` word — plug / unplug / list |
| `solomon/shell/chamber-view.ts` | The chamber DOM/canvas renderer |
| `solomon/shell/scene-view.ts`, `scene-runtime.ts`, `place-veil.ts` | The scene view and runtime, and the zoom-and-veil transition |
| `solomon/places/island.ts` | The generator: terrain kinds, stamps, rivers, towns, roads, regions |
| `solomon/art/island-paint.ts`, `island-relief.ts`, `island-features.ts` | Ground and above canvases, relief, baked ways in, atmosphere, wand effects |
| `solomon/art/island-places.ts` | Place sprites |
| `solomon/art/island-sprites.ts` | Walker sprites |
| `solomon/art/island-treasure.ts` | The chest-opening scene, item drawings, and the six skills' gain art |
| `solomon/art/cavern-paint.ts` | Cavern rock, pools, torches, torchlight and remembered passages |
| `solomon/art/scene-painters.ts` | The three scenes' painters |
| `solomon/places/wand-rules.ts` | The island's and chambers' shared wand table — a separate mechanism from the rooms' own wand |
| `solomon/places/rpg-overworld.ts`, `shell/rpg-overworld-view.ts` | `ISLAND_DEF`, people, places, the model (movement, wand, saves), and the view |
| `solomon/engine/` | The side-on rooms' engine, plus the Hush, weapons, spells, barriers, and the Tower's rules, dangers and bosses |
| `solomon/places/labyrinth-journey.ts`, `rooms/labyrinth-rooms.ts`, `shell/labyrinth-view.ts` | A walk through the labyrinths, their rooms, and the room view's DOM tile bake |
| `solomon/art/renderer.ts` | The room's canvas layer |
| `solomon/shell/designer.ts`, `rooms/room-format.ts` | The room designer and the rooms' data shapes |
| `solomon/shell/overlay.ts` | The one adventure shell: path, navigation, dialogs, saves, key routing |
| `solomon/shell/tower-runtime.ts` | The Tower (see `documentation/solomons-kingdom.md`) |

## Verification

Spec paths are under `hypercomb-essentials/src/games/solomon/`.

- `places/place.spec.ts` — enter/leave semantics, path-depth limits, `restore`'s
  longest-valid-prefix, route/step queries, `validateStory`.
- `places/story.spec.ts`, `places/story-when.spec.ts`, `places/attainments.spec.ts` — the story
  table's own reshuffle proofs, the conditions language's truth table, and
  every row of `ATTAINMENTS` (112 unique ids, including the six `skill:`
  rows), `heldAttainments`/`useAttainment`/`useVerb`.
- `places/chamber.spec.ts`, `places/chamber.snapshot.spec.ts` — every chamber mechanic in
  isolation (movement, push timing, plates/shutters, keys, gates, lamp
  sets, levers, the wand, tablets, chests, settling stones, the alcove/
  artifact/Rising-Light/finale, residents) and every restore-rejection rule.
- `places/chamber-playthrough.spec.ts` — a full, pinned walkthrough of the nine
  original chambers (both caverns' three floors each, both interior rooms, the
  grove), push-to-enter/brushing-past/arriving-never-bounces proofs, and
  reachability, push, and clue-geometry numbers.
- `shell/chamber-view.spec.ts`, `shell/gain-screen.spec.ts`, `shell/items-table.spec.ts` — the
  chamber renderer's cues and dialogs, the gain screen's open/close/queue
  rules, and the items table's tabs including Weapons & Spells.
- `places/island.spec.ts`, `shell/rpg-overworld.spec.ts`, `shell/rpg-overworld.snapshot.spec.ts`,
  `places/island-resume.spec.ts`, `hive/old-island-data.spec.ts`
  — the island is deterministic and surrounded by sea; the valley and every
  stamp are set tile for tile; every encounter is reachable on foot and with
  the wand; wand safety rules hold; version 1/2 saves round-trip; a save
  made before the newer ways still reads and resumes.
- `places/labyrinth.spec.ts`, `places/labyrinth-playthrough.spec.ts`,
  `shell/overlay.spec.ts`, `shell/labyrinth-view.spec.ts` — room state
  including `kit`/`weapon`/`spell` surviving death/retry/save, a full
  twelve-room route, and the shell's full push/prompt/gain-screen/items-
  table/save wiring.
- `places/battle.spec.ts` — the Hush in isolation: the Stand gate, proximity and
  footing, the time-scale curve, every ending, guard/stagger, both weapons,
  all three spells, steles/chests/barriers, and restoring a v1 journey with
  no `kit` at all.
- `shell/designer.spec.ts`, `hive/adventure-save.spec.ts` — the stele/chest/barrier
  designer tools round-tripping through save and ASCII glyphs, and every
  save-migration and bounds rule including `revealed`/`found`.
- `places/worlds.spec.ts`, `places/entrances.spec.ts`, `shell/side-cavern.spec.ts` — a world
  builds and its start walks; entrances are marks in every kind of place;
  each cavern is fought through to its way deeper.
- `places/chamber-foes.spec.ts`, `places/undercroft.spec.ts`, `places/the-sump.spec.ts`,
  `places/undercroft-playthrough.spec.ts`, `places/the-sump-playthrough.spec.ts` — foes
  on their own ground, the wand's stone, and both fought overhead places
  driven the way they are played: winnable with the wand, not by luck.
- `places/story-addons.spec.ts`, `games/story.queen.spec.ts` — a bundle read whole or
  refused whole, seated, refused for a taken entrance or a place inside
  itself; the word's plug / unplug / list.
- `places/scene-format.spec.ts`, `places/scene-seats.spec.ts`,
  `shell/scene-view.spec.ts`, `shell/place-veil.spec.ts` — scenes read
  strictly, their seats come last, every spot is a reachable button, and
  the veil swaps exactly once.
- `art/island-features.spec.ts`, `art/island-relief.spec.ts`,
  `places/island-height.spec.ts` — every baked way in sits on honest ground.

Run from `src/`: `npx vitest run hypercomb-essentials/src/games/solomon`.
Full detail, controls, and the player-facing walkthrough of every mechanic
live in `hypercomb-essentials/src/games/solomon/ADVENTURE.md`.

## Next

1. **What lies below**: the Sump's down-stair and the Mossback's old mine
   are seated by nobody — the first add-ons' places, by anyone.
2. **More at the epicentre**: puzzles, residents and caches around Saltmere
   and the valley roads.
3. **Community shrines**: signing a shrine, seating it on a plot, finding
   it across hosts — story add-ons already travel as tiles; shrines would
   ride the same seats.
4. **Mobile touch for weapon/spell cycling** (N/B) — Strike and Cast already
   have touch buttons; cycling stays keyboard-only for now.
5. **Places and scenes from other hosts**, offering your own, and picture
   scenes that carry an image (`documentation/solomons-kingdom.md`, "What follows in
   a later release").
6. **Entrances inside the Tower**: its landing lecterns as seats.
