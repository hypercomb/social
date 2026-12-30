# Solomon's Kingdom

Solomon's Kingdom is a game of laid and lifted stone. Wren, a wright with a lantern-wand, walks the island of Hexmere, learns its clues, sets the wedges of the Hexagon, and climbs the Tower room by room. Wren, Hexmere, the Tower's rooms and rules, its foes, its pictures and its tunes were made for this game.

The code lives in `hypercomb-essentials/src/games/solomon/`. The player-facing walkthrough of the adventure is `hypercomb-essentials/src/games/solomon/ADVENTURE.md`; the island and its place graph are `documentation/solomon-island.md`; a participant's own places are `documentation/solomon-story-addons.md`.

## Two-player publishing check

From `src`, run `node scripts/drive-kingdom-hive.cjs` with the workspace
dependencies and Chrome installed. The driver runs the content worker over
loopback HTTP with temporary storage. Two isolated browser contexts have
their own signing keys and in-memory stores. They use the game's designer,
host sync service, signed indexes and public discovery. The test first
checks an upload-only guest, grants the second player publishing access on
the temporary worker, and verifies both players' blocks in playable rooms.
One player keeps exploring while the other edits and withdraws a patch.
No public host or existing player account is used.

## The game in its own words

| Word | What it is |
|---|---|
| **Wren** | The hero. She lays a stone into empty air with her wand and lifts it out again. |
| **Hexmere** | The island: valley, roads, towns, caverns and shrines, walked without a screen change. |
| **The Hexagon** | The sigil the adventure builds: six wedges and the heart cell. |
| **The Tower** | Five worlds of ten rooms each, climbed from its foot on the island. |
| **Candle** | The life meter. It burns down in a room; a room won with candle left pays a wax bonus. |
| **Embers** | What the lantern throws (X). |
| **Wisps** | Freed from chimes; enough of them make a spare candle. |
| **Glints** | The Tower's coin: found in rooms and the Vault, and earned by score. |
| **Quill** | The trader at the landing between two worlds. |
| **The Keeper** | Who waits at the summit. |
| **Ward of the Wright**, **Kindle Ring**, **Stillflame** | The three spells (with the Stand, the Sickle of the Sun and the Tideglass Sling, the six skills in `places/skill-names.ts`). |

Things in a room, by the name a player reads: Key, Hex gem, Purse, Chime, Wisp, Ember jar, Brimming jar, Tinder roll, Wax drop, Half drop, Spare candle, Glyph, Star chart, Kite, Sun dial, Moon dial. Foes: Bramble imp, Kiln face, Slag tortoise, Flint hare, Murk, Dusk owlet, Fizz, Echo, Watch glyph; and two rifts, the Echo rift and the Hare warren.

### The words that open it

- `/solomons-kingdom` with `on`, `off`, `design`, `look` or `tower`. `tower` opens the game and goes straight to the Tower's foot.
- `/solomon` is kept, word for word, with `on`, `off` and `design`; anything else toggles the game as it always did.
- Both are one game with one light: `/solomons-kingdom` is folded into the game's own row (`gameWords`), so it goes dark when the game is switched off and is never a word row of its own (`commands/word-enablement.ts`, `games/game-enablement.ts`).
- Aliases: `solomons-kingdom` answers to `wren` and `wright`; `solomon` to `game`.

Both queens live in `solomon.queen.ts` and are registered by `solomon.drone.ts`; the only other registrations are the pack drones (`packs/<pack>/<pack>.drone.ts`), each registering its own pack.

## Persisted words, and why they stay

Saved data never heals: a word that is already in somebody's hive keeps its spelling forever, and a new thing gets a new word. So the game's display names changed and its stored words did not. These keep their spelling:

- **The game's id** `solomon` (`identity.ts` `GAME_ID`): `game:solomon`, `/solomon`, the IoC keys (`@diamondcoreprocessor.com/SolomonDrone` and the rest), the class names, the folder `games/solomon/`.
- **Layers and pools**: `solomon-maze-v1` and its slot keys, `solomon:levels`, `games:solomon-talk`, every `hc:solomon-*` key, the layer fields `solomonTile`, `solomonRoom`, `solomonStory`, `solomonMenuOption`.
- **Kind words** the engine reads and saves hold: items (`fairy`, `seal`, `zodiac`, `hourglass`, `wings`, `pageTime`, `pageSpace`, `princess` …), foes (`goblin`, `gargoil`, `dragon`, `saramandor`, `ghost`, `neul`, `sparkball`, `demonhead`, `panel`), chamber foes (`prowler`, `flitter`), relic kinds (`triangle`, `hexagon`, `star`). The display name is drawn from the word; the word is never rewritten. `rooms/legacy-vocabulary.spec.ts` pins these lists.
- **Snapshot fields** (`fairyCount`, `sealCount`, `zodiacHeld`, `pageTime` …), and every room, place, relic and attainment id.
- **Reader bounds**: `SCROLL_CAP`, `MIRROR_CAP`, `MIRROR_INTERVAL`, `COYOTE_TIME`, `FIRE_COOLDOWN`, every foe's width and height, the snapshot bounds. A save written under them must still read.
- **The /games launcher label** and the in-game title both read Solomon's Kingdom.
- **The story add-on bytes** of the worked example (`places/mossback.story.ts`) do not change: the vocabulary of a story add-on stays version 1.
- **This file's neighbours** keep their names (`solomon-island.md`, `solomon-story-addons.md`), since other documents and code comments link to them.

Every new built-in place id begins `solomons-kingdom-` (`solomons-kingdom-tower`, `solomons-kingdom-lookout`, `solomons-kingdom-chart-room`, `solomons-kingdom-painting`), so a participant's add-on that already named a place `tower` or `the-lookout` still installs (`places/story-addons.spec.ts`).

`originality.spec.ts`, at the game's root, reads every source file, the game kit files and the 14 catalogs for another game's names and for any comment that claims to copy one. Its allow list holds three entries: the launcher label jwize kept, the typed first word `/solomon design`, and the persisted Mossback story bytes. It may only shrink, and its length is pinned.

## The Tower

### The way in

The Tower stands on the island at (77.5, 112.5), its door appended last to `WORLD_DOORS`, seated by the story row `island/solomons-kingdom-tower` (`places/story.ts`). Inside is one place, `solomons-kingdom-tower`, of kind `tower` (`places/places.ts`), played by `TowerRuntime` (`shell/tower-runtime.ts`) on one canvas: the room above, a strip of held things below.

**The one exception to "every place holds entrances": the Tower holds none in this release.** Its place lists `entrances: []` and one arrival, `foot`. Its rooms are not places, so nothing can be seated inside it yet. The lecterns of its landings as entrances (`landing-<n>-lectern`) are deferred to a later release.

### The foot, the landing and the summit

One landing room plays three parts:

- **The foot.** A climb begins or resumes on its stair. Its lectern starts the climb over, after asking. Its way out leaves the Tower. Until the slot's climb record has been read, the foot says "Still reading your climb…" and the stair stays shut.
- **The landing**, between two worlds. Quill stands by three plinths. Walk up to a plinth and press E to buy; walk on to keep your glints. The candle does not burn here.
- **The summit.** After the last world's boss, the Keeper appears in its room; taking her hand ends the climb on a card, and the summit returns Wren to the foot after a few seconds, or at once on E.

Escape, the right mouse button and M step back one level: from a room, the Vault, a landing or the summit to the foot; from the foot out to the island.

### Worlds and rooms

| Storey | World | Danger | Boss | Keepsake set |
|---|---|---|---|---|
| 1 | Root Cellars (`cellar`) | roots | Old Taproot | Gardener's set |
| 2 | Kiln Halls (`kiln`) | crumble | Mother Kiln | Potter's set |
| 3 | Tide Galleries (`tide`) | water | Saltjaw | Beachcomber's set |
| 4 | Clock Loft (`loft`) | dark | the Mainspring | Clockmaker's set |
| 5 | Lantern Crown (`crown`) | draught | the Weathercock | Lamplighter's set |

Each world has ten slots: slot 1 its opener, slot 5 its showcase, slot 10 its boss arena; slots 2 to 4 hold three tier-A pool rooms and slots 6 to 9 four tier-B pool rooms, each set in rank order. This release ships, per world, the world member, the opener, the showcase, the boss arena and seven pool rooms (3 tier A, 4 tier B), plus the shared landing and Vault rooms.

`drawTowerRun(seed, admitted)` (`rooms/tower-draw.ts`) draws a climb from a seed. It is pure: the same seed and the same admitted rooms always draw the same Tower, and each choice draws from its own salted stream (`DrawSalt`), so one never shifts another. A world short of rooms borrows across tiers, then shrinks, and the HUD counts what is there. The climb records its rooms by signature, so a resume never draws again; a slot whose room can no longer be read is redrawn alone from the same stream, and when nothing can take its place a card says so and the climb goes on past it.

### The rules of a Tower room

Tower rooms run on the same engine as every other room, with the Tower's own rules switched on through one value, `RoomRules` (`engine/types.ts`). The island adventure, the labyrinths, the side caverns, the chambers, story add-ons and the designer all keep `CLASSIC_RULES`, bit for bit; the golden traces prove it.

Under the Tower's rules:

- A laid stone lifts with one bump of Wren's head.
- Seven wisps make a life; the lantern holds six embers.
- The foes keep their hitboxes but behave as the Tower's own cast (`foeRules: 'tower'`); a foe member may run a little faster or slower and wake late (`speed`, `wake`).
- Finds: a chime frees a wisp where it rang; a half drop sets the candle to half; a star chart widens the dowsing hum in the room where it was taken; a kite doubles the wax bonus; the sun dial stops the candle for 8 seconds; the moon dial halves the foes' speed for 8 seconds.
- A lost life restarts the same room with its stones as they were left.

Each world brings one **danger** (`engine/danger-<word>.ts`, constants in `engine/danger-constants.ts`):

| Danger | What it does |
|---|---|
| roots | A lifted root stone leaves a stub that warns at 3 s and grows back whole at 4 s. It waits while Wren stands in its cell and crushes a foe that does. An ember on a stub burns it out for the room. |
| crumble | Cracked stone holds 1 s after a body lands (shaking from 0.4 s), is gone 5 s, and shows its outline 0.5 s before it returns. Foes set it off too. Wren's own laid stones never crumble. |
| water | The water rises a row every 6 s to its top, holds 6 s, drains a row every 3 s, and holds low 6 s. In it Wren walks at 0.6 and jumps at 0.75; fizzes and embers die in it; with her head under, the candle burns half again as fast. |
| dark | Wren sees 3 tiles around her lantern, and 1.5 around a sconce she has lit with an ember. |
| draught | Every 6 s: 3 s calm, 1 s warning, 2 s gust. A gust pushes only what is in the air: Wren mid-jump, the owlets. |

Each world ends in a **boss** (`engine/boss-<word>.ts`, constants in `engine/boss-constants.ts`) on a 16 × 12 arena. An ember on an open weak spot is 1 hit, a stone laid into one is 2, and a fall of two tiles is 3, counted only when every stone under the boss is gone. After a hit the boss is spared for 1 s; at half its hits its cycle runs faster. The key (and, in the Lantern Crown, the Keeper) stays hidden until the boss is down, so the door stays shut until then. No boss needs a weapon or a spell.

- **Old Taproot** (8): walks at Wren, plants itself, sends root stones up in a line, then opens its crown over the heart-knot. The root stones sink back when the crown closes.
- **Mother Kiln** (8): on a plinth of two stacked stones; breathes coals along the floor, then vents, dropping every crumbling stone, with her iron door open. Lift both stones of her plinth and she falls.
- **Saltjaw** (8): a crab in a cracked jar on a stone shelf. It swims at Wren while the tide covers it and hides in its jar when left dry. Lifting its shelf is the drop.
- **The Mainspring** (8): its dial hand sweeps round, then it hops where Wren stood; after a few hops it goes home and unwinds, its winding key open to a stone and its dial to an ember.
- **The Weathercock** (10): turns to face Wren and blows a gust with tin feathers along her row, then crows with its comb open; every few turns it struts the floor.

### Glints, the shop, charms, keepsakes and the Vault

The numbers live in `places/tower-numbers.ts`.

- **Glints.** Every 5000 points of score is a glint to spend, and a glint found is one more (and 100 points). Spending never lowers the score.
- **The tally.** A won room counts up its **wax bonus**, what is left of the candle divided by 4 (doubled by a kite). Clearing a world pays 5000.
- **The shop.** Quill's three plinths offer items drawn from the offers that are on and unlocked: Spare candle 8, Ember jar 3, Wax drop 4, Ward Stone 5, and, once a keepsake set unlocks them, Key Whistle 5, Damp Wick 4 and Chime 3. A spare candle is sold at most once a landing.
- **Charms**, earned by how Wren plays, once a climb each: Mason's Thimble (10 crushes, +1 ember at a room's start), Plumb Bob (6 drops, a shorter drop kills), Hazel Fork (3 deep finds, a wider hum), Unsinged Glove (5 clean rooms, one ward a room), Slow Wick (6 rooms won with half the candle, a slower candle). Moon Bow (2 clean rooms) slows foes on key pickup, Sun Prism (3 rooms won with half the candle) pauses the candle on gem pickup, and Coal Acorn (1 deep find) puts a brimming ember in a Purse. See [Contribute one charm](../hypercomb-essentials/src/games/solomon/ADVENTURE.md#contribute-one-charm) for a pack example. A charm earned mid-room is shown on a card at the next room's start, and each has a switch in the options.
- **Keepsakes.** Every pool room has one keepsake slot. Each world's three pieces lie in three of its drawn pool rooms, and the others hold a Purse. A whole set in one climb gives a life, 5000 points, and its unlock for good: Gardener's the Key Whistle, Potter's a red scarf look, Beachcomber's the Damp Wick, Clockmaker's the Chime, Lamplighter's a brass-buckled coat.
- **The Vault.** Every pool room has a vault door hidden in a wall; in one drawn room a world it is live. It hums while dowsing is on, and a cast aimed at it always opens it as an arch. E in the arch enters the Vault: 16 glint spots of which 10 hold a glint, two Purses, no foes, no key, its own candle, and when that runs out Wren simply leaves. The room she left waits as she left it. One use a world.

### Kept between visits

Everything goes through participant documents, never storage of its own, and nothing is written before the document has been read (`hive/tower-docs.ts`):

| Meaning | Scope | Holds |
|---|---|---|
| `solomon:run` | one per save slot (`slot-<n>`) | The climb: seed, plan by signature, where it stands, lives, embers, wallet, charms, keepsakes, held offers, and whether the hosts had answered (`network`). Written at a room's start, a landing, a purchase, a Vault exit and the climb's end, never per frame. |
| `solomon:best` | participant | The best climb, merged by the higher score. |
| `solomon:keepsakes` | participant | Pieces, whole sets and unlocked looks, merged by union. |
| `solomon:options` | participant | The options below. |

A resume restarts the saved room with the stats it had at that room's start; a Tower room is never restored mid-play. Starting a save slot over also ends that slot's climb.

## Options, held things and the look

- **Options** (Tab, when no menu or dialog is open): one generic panel (`games/kit/options-panel.ts`) fed by `shell/options.ts`. Switches: Wand aim assist, Dowsing hints, Hush slow-time, Screen shake and flash (off at first read under reduced motion), and one per charm held. Sliders: Candle burn 50 to 100, Music, Effects. Buttons: "Look at the parts" and "Play on". The games' one mute switch wins over the levels. Every knob only makes a room easier than its proof assumed.
- **Held things** (`shell/held-items.ts`): one list for every place, shown as a canvas strip under a room (the Tower, side caverns) and as a DOM row elsewhere. Each has a tooltip on hover, focus or a long press, and none of them pauses play.
- **The look** (`games/look/game-look.ts`): a framework-free `<hc-game-look>` element listing the game's parts by family (hero, foes, bosses, items, charms, keepsakes, offers, rooms, worlds, tunes, refused), each painted live and never stored. It opens from the options inside the game, and as a shell surface registered by the drone. Its rows come from `hive/catalog.ts`, which is also the one text source for tooltips, the items table and the gain card.
- **Guards** (`games/game-guards.ts`): while the game is up, keys stay with the game, chords like Ctrl+P pass to the browser untouched, and the designer's own keys reach the designer.

**Part names and notes are English only**, like the options. The 14 catalogs carry the command words and their descriptions (`slash.solomons-kingdom`, `command-line.solomons-kingdom`, and the new values of `slash.solomon`, `command-line.solomon`, `slash.story`), nothing else of the parts.

## The content model: pools of meaning

The Tower's content is not a list compiled into the game. It is members of pools of meaning, left behind by whoever made them and picked up by the location that reads them.

- **Members are texts.** Each is canonical UTF-8 whose first line is its meaning and version, read by a strict reader that refuses it whole with one code (`parts/content-members.ts`, `rooms/tower-format.ts`). Its identity is the signature of its bytes, computed at run time.
- **Families**: `solomon:tower-world`, `solomon:tower-room` (opener, showcase, pool, boss, landing and Vault rooms; a boss room names its boss in its header), `solomon:foe`, `solomon:item` (offers and charms), `solomon:tune`. Relations are marks a member wears (`world`, `role`, `tier`, `rank`, `for`), never a list held by a parent; a keepsake set is part of its world member.
- **Closed and open words.** What the engine does is closed: foe behaviours, dangers, bosses, offer and charm effects, looks and glyphs are words in code. Ids of worlds, rooms, foes, items and tunes are open. A persisted kind word (`goblin` … `panel`, `guard`, `prowler`, `flitter`) is taken as a foe or item id only from the built-in supplier; anyone else offering it is refused `id-taken`.
- **Every room carries its proof.** A room's text ends in its `route`: held inputs that win it. `rooms/route-check.ts` replays it on the real engine (foes removed, the danger on), and a room whose route does not win is never drawn. `rooms/tower-rooms.spec.ts` replays every shipped room.
- **Suppliers.** Shipped members come from pack bees, one per world plus `tower-common` (`packs/<world>/<world>.drone.ts`), each adding a supplier to `parts/parts-registry.ts` and loading its rows only when a climb asks. Switching a pack off on the hosts desk takes its members out of the next climb. The built-in supplier (`parts/built-in-supplier.ts`) gives the names and looks of the persisted kinds, the hero and the built-in items.
- **Admission** (`hive/content-pools.ts`): foes, items, tunes, worlds, then rooms, each room read against what was admitted before it. The answer depends only on the member set, never on which supplier or host answered first.
- **Other hosts' content.** `E/pools/content-gather.ts` gathers a game's members (shipped, own, offered), verifies every byte by signature and keeps at most 256 members a meaning. `contentZones()` is the one seam that names where offered content comes FROM: in this release, the hive's own shelf of followed hosts less those switched off. A climb waits at most 1 second for the hosts, then uses what it has, and holds the bytes of every member its plan names.

### What follows in a later release

- **Offering your own rooms and scenes** to other hosts, and reading places and scenes offered by others (`solomon:place`), with picture scenes that carry an image.
- **The entrance owner's choice travels**: the owner of an entrance publishes the list of domains its content is read from, and a visitor reads that list instead of their own shelf. `contentZones()` is where it will plug in.
- **A per-member on/off switch.** The shared parts record belongs to the hosts desk; until it exists, members turn on and off by their pack only.
- **The Tower's inside entrances** (above), and the second wave of pool rooms: seven more a world.
- **Two Kiln Halls routes are hand-written tapes.** `tower-kiln-05` (The Cracked Gallery) and `tower-kiln-p09` (The Slag Run) carry routes written by hand: the solver runs out of its default node budget on both. `checkRoute` replays each tape and the pack spec proves both, so an `HEX_SOLVE=1` authoring run lists them as unproven and leaves the tapes as they are. A stronger solver, or a longer budget for these rooms, is the follow-up.

## The world pass

- **The island** (`art/island-paint.ts`, `art/island-relief.ts`, `art/island-features.ts`): hillshade, cliff strata and scree, terraced roads, dappled shade under the woods, and ways in baked into the ground. The bake stays within 4 ms a frame while the view moves.
- **Three new ways** (`places/island-ways.ts`), added after the Tower so every older encounter keeps its place: the **Spine Stair** up to a notch in the ridge, the **chart-house door** in Lanternwick, and a **deer track** into Whisperwood, seated on the Hollow Grove.
- **Three picture scenes** (`places/scenes.ts`, painted by `art/scene-painters.ts`, played by `shell/scene-runtime.ts`): **The view from the Spine** behind the stair, **The chart room** behind the chart-house door, and **A painting of the Saltmere light** in the chart room's frame. The seated spots are entrances: the lookout's far cave and its wood; the chart room's Spine Stair, Whisperwood and Wayfarer pins and its painting; the painting's lit harbour window. The other spots (the lookout's far Tower and goat path, the chart room's Tidewater plot, the painting's moon, lamp and boat) are unseated and only speak a line. Spots are real buttons with a roving tab stop, one polite live line, and hit targets of at least 24 pixels.
- **Sound** (`sound/`, `games/kit/music.ts`, `games/audio.ts`): a sound for every new event, twelve tunes written as `solomon:tune` texts in `sound/tunes.ts`, a sequencer of our own, and Music and Effects levels under the shared mute.

## Verification

Run from `src/`, alone, since the suite is load-sensitive:

- `npx vitest run hypercomb-essentials/src/games/solomon`, the whole game.
- `npx vitest run doctrine.spec.ts`, the doctrine ratchets.

The specs that hold the Tower up:

- `places/golden-trace.spec.ts`, `hive/old-data.spec.ts`, `hive/old-island-data.spec.ts`, `rooms/legacy-vocabulary.spec.ts`: the pens, labyrinth rooms and side caverns play bit for bit as before, and every kind of old save still reads.
- The 19 classic rooms, the walking map and the designer's Play tab are retired (D33): the designer opens on its canvas and plays a room only as a test, and old creations copied from those rooms still load (`shell/designer-retired-rooms.spec.ts`).
- `engine/tower-rules.spec.ts`, `engine/dangers.spec.ts`, `engine/boss.spec.ts`: each rule, each danger's timeline, each boss beaten on a pinned script with its door shut until it is down.
- `rooms/tower-format.spec.ts`, `rooms/validate-room.spec.ts`, `rooms/route-check.spec.ts`, `rooms/tower-rooms.spec.ts`, `rooms/tower-originality.spec.ts`: room texts read strictly, every shipped route wins, and no room repeats another map.
- `rooms/tower-draw.spec.ts`, `places/tower-run.spec.ts`, `hive/tower-docs.spec.ts`, `shell/tower-runtime.spec.ts`: the draw, the climb's rules, its records and its runtime.
- `packs/<world>/<world>-fights.spec.ts`: each world's rooms, bands and boss fight.
- `parts/content-members.spec.ts`, `hive/content-pools.spec.ts`, `hive/catalog.spec.ts`: members, admission and the catalog.
- `originality.spec.ts`, `dag.spec.ts`, `drone-closure.spec.ts`: no borrowed words, the folder ranks, and a drone that loads only what it needs.
