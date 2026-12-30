# The Solomon's Kingdom adventure

The adventure in Solomon's Kingdom is one shell walking a **path of places**, the same
hypergraph pattern the hive uses for tiles and layers (full doctrine:
`src/documentation/solomon-island.md`; the game as a whole, its persisted
words and the Tower: `src/documentation/solomons-kingdom.md`). Wren walks these
kinds of place:

- **The island of Hexmere**: a continuous top-down, three-quarter world.
  Walk anywhere without a screen change; talk, read signs, open caches, use
  the wand on brickwork, and set relic pieces into shrines.
- **Chambers**: rectangular rooms walked by torchlight or daylight: two
  three-floor caverns (Wayfarer, Highland), one interior chain (Wenna's house,
  then her cellar), one area place (the Hollow Grove), and two fought
  overhead places, the Undercroft and the Sump below it. All eleven run on
  the same `ChamberModel`: continuous movement, blocks and plates, keys and
  doors, rune gates, lamp sets, levers, hidden chests, a heart finale, the
  Rising Light. The first nine hold no foes. The Undercroft and the Sump
  carry `foes` (see "Things that live down there" below); chambers never
  open a Hush, which lives only in labyrinth rooms.
- **Labyrinths**: side-on rooms of 16 × 12 tiles (the Sunseed Rooms, the
  Tideglass Rooms, the Pyramid of Accord), native tile layers joined across
  depths, with the wand, embers, relics, `SigilRequirement`-gated walls, a
  learnable stance, two weapons, three spells, and sealed-stone barriers.
- **Side caverns**: long runs and deep shafts on the rooms' engine under a
  camera.
- **Picture scenes**: a painted view whose spots are its entrances.
- **The Tower**: five worlds of ten rooms each, climbed from its foot (see
  "The Tower" below).

Any place can seat into another place's entrance, through a mark the seated
place wears, never a parent holding children. Walking into an entrance goes
**down** into the place seated there; leaving goes **up**, back to exactly
where you came in (`places/place.ts`, `places/story.ts`).

## The guide, and people who notice

`STORY_GUIDE` (`places/story.ts`) is the way through the story as data:
ordered steps, each with the `StoryWhen` that offers it, the `StoryWhen` that
finishes it, one line of text, and an island `target`. `guideStep(facts)`
(`places/attainments.ts`) picks the first offered, unfinished step; the shell
writes it on the place card as **Next · …** and the island points at its
target: a gold marker over it on screen, an arrow on the map's edge when it
is off screen, a ring on the minimap. Reordering steps, or adding one, never
touches the view.

People change what they say the same way. A `WorldPerson` or `WorldResident`
may carry `later: { when, text }[]`, listed in story order. An answered person
speaks the furthest `later` line that holds; a resident says a newly true line
first, once, then keeps it in the lines they cycle through.

## The living world

The island and the Greenwood keep one clock (an hour is 30 seconds). People
have days of their own and walk between their stops, some from one world to
the other; places grow by steps and put new things on the ground; chests fill
again; and each world hides at least five secrets, from close at hand to all
but lost, that are found by hearing a rumour, going where it says at the
hour it asks, and pressing E on the spot. **Secrets x / y** on the map opens
the ledger of what is found and what has only been heard of.

The model is `places/living-world.ts`, drawn by `art/living-paint.ts` through
`shell/rpg-overworld-view.ts`. People, secrets, stages of a place and finds
are members of four pools (`solomon:world-person`, `-secret`, `-stage`,
`-find`): the build carries a set (`places/living-built-ins.ts`), and anyone
adds one by writing a note on a lit tile. Format, needs and the pattern other
applications reuse: `documentation/solomon-living-world.md`.

## Controls

Arrows or WASD walk; E or Enter interacts with the nearest reachable thing;
M steps back one level (out of a Tower room to its foot) or returns to the
island; Escape, or the right mouse button as anywhere in the hive, closes a
dialog or a table, or steps up one place. In a world inside the island (the
Greenwood), walking back onto the Return mark where you came in also steps up
one place; it waits while a secret you have heard of would give itself up on
that spot. In side-on rooms: Space jumps, Z or
J casts or lifts with the wand, X or K throws an ember, R retries the room
(labyrinths), C strikes with a held weapon, V casts a held spell, N cycles
held weapons, and B cycles held spells. I opens the **Items** table from
anywhere. Tab opens the **Options** when no menu or dialog is open; Shift+Tab
only moves focus. Full screen is a menu option only.

Nothing sits outside the land: the place fills the window. The **menu** (the
hexagon at the top right, or Escape on the island) is a settings screen over
the Solomon's Kingdom sigil, its options a locked hive of tiles, and it moves like a
hive: a left click on a tile goes in; a right click, or a left click on the
space around the tiles, comes back out. Under the tiles is one footer row,
"Options · Tab", drawn by the menu itself. Items or Saves entered from the
menu come back out to the menu. Inside the hive the right button is answered
by one `BackGesture` entry scoped to the game, so it never walks the hive's
lineage underneath; the stand-alone harness answers it from the game's root.
Those options are a standard layer, `solomon-maze-v1/menu`, one tile per
option carrying `solomonMenuOption.action`; `SolomonTileSurface.ensureMenu`
seeds it once from `DEFAULT_MENU` (`shell/game-menu.ts`) and reads it back in
order after that. A tile that names no action is shown locked and inert.
Without a hive (the harness), the defaults stand in. Touch controls mirror
all of this: walking, jump, wand, use, **Strike** and **Cast** are real
buttons; weapon and spell cycling (N/B) stays keyboard-only for now.

The header holds the menu, **Options**, and the breadcrumb trail, which
jumps to any ancestor place directly.

While the game is up it holds the keyboard (`games/game-guards.ts`): its keys
never reach the hive, a chord such as Ctrl+P passes to the browser untouched,
and paste and file drops are stopped unless aimed at a text field.

## Push-to-enter and beside-prompts

Every portal in every place (island doors and cave mouths, chamber exits and
entrances, the Rising Light, a labyrinth door) is entered by **walking into
it and holding the direction for a beat** (`PUSH_DELAY`, 0.3 s), or by a
mouse or touch click on its marker. E never enters a portal. Beside a portal,
a bubble names it and its destination, with no key hint: "Stairs down · The
Cistern."

Everything you act on instead of walking through (a chest, a door, a gate, a
lever, a lamp, an alcove, a resident, a labyrinth stele or chest) is an
**E-target**: within reach, its bubble reads "`<name>` · E to `<verb>`."

A third kind reports state and triggers nothing on its own: a chamber
shutter latches itself once its plates are pressed, and a labyrinth barrier
opens itself the instant its attainment is learned. Its bubble is a tag with
no verb: "Sealed stone · it knows the Ward of the Wright."

This one rule holds identically everywhere in the game; no place kind gets
its own beside-prompt logic invented separately.

## The zoom

Crossing between the island and any chamber, area, scene or labyrinth plays
one zoom-and-veil transition, drawn from a coarse picture of the place being
left (`shell/place-veil.ts`): an iris closes on the spot and opens on the new
place, and under reduced motion it cross-fades instead. A labyrinth's own
room-to-room passage keeps its own door veil; the shell's zoom only plays at
the outer boundary. A Hush never survives either transition: arriving always
clears any live exchange before the picture is taken.

## Chambers: caverns, the interior chain, and the Hollow Grove

Wayfarer Cavern (The Wet Steps, The Cistern, The Spring Heart), Highland
Cavern (The Hall of Hours, The Six Roads, The Accord Sanctum), Wenna's house
and cellar, the Hollow Grove, the Undercroft and the Sump all run on
`places/chamber.ts`'s `ChamberModel`. Every mechanic in this list is data on a
`ChamberDefinition` (`places/chamber-places.ts`), never a special case in
code: movement and collision on a 0.25-radius box; push-to-enter portals;
tablets read by proximity; blocks pushed by continuous contact onto plates;
shutters that latch permanently once their plates are pressed; doors
unlocked by a chamber's own key chests (never a cross-chamber count); rune
gates read from a tablet and solved in a taught order; lamp sets (ordered or
not) that reveal hidden chests or the chamber's present artifact; levers;
the wand (crack, rune, spring: fully reversible, never able to trap you);
settling stones that send blocks home; residents who cycle their lines; and
the Rising Light, entered by pushing, that closes a chamber's own finale.

The Hollow Grove (`island/valley-grove`) is the one **area** place: no
shrine, no cavern floor, just a stand of trees the size of nine island
cells, walked in from any of its four edges and pushed back out the same
way. It wears no group mark; its own chest, tablet and resident (Nettle,
the herb-gatherer) are its own content. A deer track in Whisperwood leads
into it too.

### Things that live down there

A chamber may carry `foes`. Two kinds exist, each a persisted word:

- a **prowler** (`prowler`, drawn as a Bramble imp) walks its route, hunts
  Wren on a clear line of sight, loses her after a while, and sends her back
  to where she came in when it catches her; the den resets, with a moment's
  grace;
- a **flitter** (`flitter`, a bat) flies in bursts, crosses water, is never
  crushed, and never hunts: its round is the danger, so a crossing is timed.

The wand lays a stone block on bare floor and lifts it again. It stops
anything; laid on a prowler's square it crushes it; a flitter is only
shooed. Beyond the torch only their eyes show. The Undercroft and the Sump
are the chambers that carry foes today (`places/chamber-foes.spec.ts`,
`places/undercroft-playthrough.spec.ts`,
`places/the-sump-playthrough.spec.ts`). There is no Hush, weapon or spell in
a chamber: that is the labyrinth's own model, which shares no runtime code
with `ChamberModel`.

Every chamber reading, chest, and the artifact or Rising-Light payoff raises
one **gain screen** (below), never a chamber-owned dialog of its own.

## Labyrinths: rooms, relics, and the Hush

**Rooms always start fresh.** Leaving a room forgets it: foes, taken items,
found secrets and laid blocks all reset, and the next visit plays it from its
authored definition. What follows Wren out is only journey-wide state: her
score, lives, candle and kit, and the relics she holds, each awarded once
and never lying in a room again. A save made inside a room still restores
that room as it stood.

Doors are portals (push-to-enter, hued and shaped per destination); relics
(the six wedges and the heart cell of the Hexagon, persisted as the kinds
`triangle`, `hexagon` and `star`) are walk-over pickups that raise a gain
screen as a piece flies into the sigil. `SigilRequirement`-gated walls open
automatically once their relic is held; they are untouched terrain, never an
E-target, never a tag.

**The Hush** is a proximity duel state, gated behind one thing: reading the
**Stele of the Stand**. Until it is read, nothing can open a Hush, so a new
player's first step near any foe is always safe. Once armed, coming within
reach of a grounded fighter (a Bramble imp, Kiln face, Slag tortoise or
Flint hare; kinds `goblin`, `gargoil`, `dragon`, `saramandor`) at roughly the
same height, or a flying Dusk owlet (`neul`) at any height, opens an
exchange: the marked foe and its shots slow to 0.65×, every other foe and
the candle slow to 0.25×, and Wren alone stays at full speed. A kill, a
parting beyond reach, a forgiving hit (it costs candle and a knockback, not a
life), or a 12 s stalemate all end it cleanly; nothing about this ever moves
the camera or changes the screen, and that rule is absolute. Outside a Hush,
everything is exactly as it always was: a touch costs a life, a shot kills.
The Murk, Fizz, Echo and Watch glyph never open a Hush; they stay ordinary
hazards. The "Hush slow-time" switch in the options removes only the slow
tempo; the duel stays.

### Weapons, spells, and the stance

Steles teach a spell or the stance; chests hand over a weapon. Both are
E-gated, read or taken once, and a second E just shows the words again.

| Kind | Id | Use | What it does |
|---|---|---|---|
| Stance | `stand` (The Stand) | — | Arms the Hush. Permanent, never equipped. |
| Weapon | `sickle` (Sickle of the Sun) | C, cycle with N | Close in; a hit that does not finish a foe staggers it. |
| Weapon | `sling` (Tideglass Sling) | C, cycle with N | Thrown and caught; fetches an item it crosses. |
| Spell | `ward` (Ward of the Wright) | V, cycle with B | Costs no wax; turns an incoming hit or shot into a stagger on the attacker. |
| Spell | `ember` (Kindle Ring) | V, cycle with B | Costs wax; flame two tiles wide from the wand's own target cell. |
| Spell | `hold` (Stillflame) | V, cycle with B | Costs wax; stops the room, and in a Hush the marked foe longer. |

The ids are persisted; the names are `places/skill-names.ts`, read by both the
in-room prompt and the attainment registry.

### Barriers

A barrier is a sealed stone wall carrying one requirement (`needs:` a
stance, weapon or spell id). It opens the instant that id enters the kit,
wherever Wren is standing: no brazier, no second unlock step. It re-derives
correctly on every room load, every save restore, and every new skill
learned mid-visit. It is a **tag**, never an E-target: nothing opens it
directly, and E beside one does nothing, exactly like a chamber shutter. The
Sunseed Rooms hold one barrier that needs the Kindle Ring (`ember`), and the
Starbloom Heart one that needs Stillflame (`hold`). Every placement in
`rooms/labyrinth-rooms.ts` sits on solid, reachable ground, approachable from
a side, and never blocks the only route to its own prerequisite.

## The Tower

The Tower stands on the island (its door is `solomons-kingdom-tower`); `/solomons-kingdom
tower` goes straight to its foot. Inside are five worlds of ten rooms each,
the Root Cellars, the Kiln Halls, the Tide Galleries, the Clock Loft and the
Lantern Crown, each with its own danger and a boss at the top, landings
between them where Quill trades glints for help, a hidden Vault in one room a
world, and the Keeper at the summit. A climb is kept per save slot and
resumes at the start of the room it was in. The rooms play on the same engine
as the labyrinths with the Tower's own rules switched on; everything outside
the Tower keeps the classic rules. The full account is
`src/documentation/solomons-kingdom.md`.

### Contribute one charm

Open **Look at the parts** from the options to see each charm's effect
and how to earn it. Each charm starts in the room after you earn it.
Try saving a gem for the climb back up, or spending an ember before
digging out a Purse.

A pack can supply one charm as a single text block. Here is a variation
that rewards dropping foes with longer escapes.

```text
solomon:item 1
id charm-night-flight
name Night Flight
note Taking the key slows foes for four seconds.
look moon-bow
charm key-moon drop 2
end
```

Give it a unique lowercase id. Keep the field order and final newline.
Return the text from a pack supplier's `load()`, or add one string to
`packs/tower-common/tower-common.rows.ts` for a shipped contribution.
Pick an existing icon from `ITEM_LOOK_WORDS` in `parts/content-members.ts`.
The charm line combines an effect, a counter and a count from 1 to 50.
The counters are `drop`, `crush`, `deep` (uncover a deep find), `clean`
(clear a room unharmed) and `wick` (clear with at least half the candle).

| Effect | Shipped charm | Trigger | Reward |
| --- | --- | --- | --- |
| `key-moon` | Moon Bow | Take the key | Foes move at half speed for four seconds |
| `gem-sun` | Sun Prism | Take a Hex gem | Candle burn pauses for three seconds |
| `purse-ember` | Coal Acorn | Take a Purse | One brimming ember if there is space |

Multiple copies of a pickup effect fire once per pickup. Timers refresh
without cutting a longer dial short. The example offers a second way to
earn the Moon Bow effect. Each charm has its own switch in options.
Run `npm test -- tower-common.rows.spec.ts` from `src` to check the shipped
pack's ids, text, unlock thresholds and save round trips.

## Build and share a room

Open `/solomon design`. Select **Fern Loft** and press **Test** to play
an editable example. Keep a copy with **Save**. Each creation has its own
identity, so two people can give their rooms the same name.

1. Walk right to pick up the Twin Shuttle and Amber Lens. At the near edge,
   hold Down and cast with Z. The shuttle lays two stones over the gap.
2. Cross to the far lip. Face right and cast once into the empty space
   before the gem. The lens reveals the Fern Boots.
3. Jump from the golden stone to the key on the right. For extra treasure,
   jump left from the middle ledge to the high shelf. Try casting beside
   the exit before walking through it.

Use the arrows to move, X to fire and E to use a stele or chest. M returns
to editing. Touch screens have a play pad. The Tower also tucks these
room powers into deep Purses in rooms without a keepsake piece.
A relic lasts in the room where you pick it up. It can be collected again
on a fresh attempt.

### Share one block or a puzzle

Pick a brush group, then paint on the grid. Under **Relics** or **Finds**,
choose **Hidden** for one cast or **Deep** for a stone that must be laid
and lifted. A dashed outline marks secrets while editing. Pair a chest
or stele with a barrier that needs its skill under **Puzzles**.

**Copy patch** takes two opposite corners. Tap the same cell twice for
one block. Send the selected code to another builder, who can use
**Paste patch**, **Preview**, then tap the upper-left destination. A brush
selection or Escape cancels placement. Patches hold up to 24 × 24 cells.
Blank spaces are transparent. The start and exit stay with the room.
Use **Undo** or **Redo** for a whole patch or paint stroke. The last 40
edits stay available until you replace the canvas or close the designer.

**Community** shows patches from the hosts you follow. Choose **Place**
and tap a destination to add one to your room. **Share area** asks for
two corners and confirms the public host. Tap the same block twice to
publish just that block. Changes inside the gold border publish automatically,
including undo and redo. Emptying the area withdraws it. Offline updates
wait for the original identity and host. **Stop updating**, closing the
designer or replacing the canvas ends live editing. **Withdraw** removes
the listing. Other builders can keep copies they already placed.

Publishing needs a signing identity and a host that lists your work.
An upload-only grant can store a patch without making it discoverable.
The designer checks the public listing and reads the signed patch back
before saying **Published**. If you see **Check publishing access**, ask
the host operator to approve your publishing identity, then edit the area
again. Withdraw the patch if you no longer want it on the host.

**Export** and **Import** exchange complete rooms. Saving a private draft
or creation never starts public sharing.

## Waystones

Look for the foundations at Old Grove, Mirror Lake, Cliffside and Tidewater.
Enter the trials in any order. The moon adds a ledge after dark. Small public
patches of stone, gems, purses and candles up to three blocks square can
appear in the upper western loft. Waystones show previews from followed
hosts. Use **Next patch** to browse the builders' work, including larger
patches. A small compatible selection appears in the next trial you enter.
The island checks for new work about every 20 seconds during play. Changes
never replace blocks in a trial already underway. Each trial works offline. Winning leaves your draft untouched
and lights a beacon in the current adventure slot. Two beacons link their
plots. Light all four to use **Beacon Call** from the island’s **Waystones**
panel anywhere above ground.

## Items table and the gain screen

Every permanent thing a traveller can hold (relic pieces, cavern treasures,
knowledge, places visited, ways opened, solved gates, island conversations,
permanent abilities, and the stance, weapons and spells) is one row in a
single registry (`places/attainments.ts`). Two surfaces read it:

- **The gain screen** (`shell/gain-screen.ts`): a corner card that plays
  once, the moment something is first held: a piece flies into the sigil, an
  item drops into its group, a "Weapons & Spells" card shows the new skill's
  own art. E (not repeat), Escape, or a click on × close it; there is never a
  second dismiss control.
- **The items table** (I, `shell/items-table.ts`): five tabs, Pieces, Items,
  Knowledge, Places, Tasks. The Items tab opens with a "Held now" group, then
  **Weapons & Spells**: a held one not currently equipped shows an "Equip"
  button; the equipped one shows "Equipped" as plain text; an unheld one is a
  silhouette row. The Stand appears once, among Knowledge and Abilities,
  never duplicated into the weapons group.

What Wren holds right now (the wand, embers, the key, the Stand, a weapon, a
spell, charms, keepsakes, timed effects) is also one list
(`shell/held-items.ts`): a row on the island, in chambers and in labyrinth
rooms, a strip under side caverns and Tower rooms. Each entry has a tooltip
on hover, focus or a long press, read from the same part text the look view
shows; none of them pauses play.

## Saves v3

A save holds a path of places, each visited place's own facts, the
labyrinth's opaque journey blob, carried knowledge, and two small ledgers:
`revealed` (attainment and chest ids whose gain screen has already played)
and `found` (entrance keys stood beside, passed through, or read). A version
1 (one-screen valley) or version 2 (island-coordinate) save migrates forward;
a version 1 scroll-dungeon snapshot migrates into the matching cavern's own
chamber facts. The labyrinth's stance, weapon and spell state rides inside
the same opaque journey blob `LabyrinthJourney.exportState()` and
`.restoreState()` always carried, and an old save simply restores with none
of the three. A version 2 island snapshot that stood where a way in now
blocks (a newer way, an older one, or a shrine that has since opened) resumes
on the nearest clear ground beside it and can walk away; on open ground it
restores exactly (`places/island-resume.spec.ts`). Saves are `hive/adventure-save.ts`; the three
slots are `hive/save-slots.ts`, and starting a slot over also ends that
slot's Tower climb.

## Implementation and reference

The launch drone (`solomon.drone.ts`) opens `shell/overlay.ts`, the one
adventure shell (`shell/place-runtimes.ts` for its `PlaceRuntime` and
`RuntimeShell` contracts). The place graph is `places/place.ts`,
`places/story.ts` and `places/places.ts`; chamber content is
`places/chamber.ts` (the model) and `places/chamber-places.ts` (the
definitions), rendered by `shell/chamber-view.ts`; the island is
`places/island.ts` (the generator) and `places/rpg-overworld.ts` (definition
and model), drawn by `shell/rpg-overworld-view.ts`; labyrinth rooms are the
engine (`engine/`), `places/labyrinth-journey.ts`, `rooms/labyrinth-rooms.ts`
and `shell/labyrinth-view.ts`, drawn by `art/renderer.ts`. The Tower is
`shell/tower-runtime.ts`, `places/tower-run.ts` and `rooms/tower-draw.ts`.
The one reveal, progress and use registry is `places/attainments.ts`, shown
through `shell/gain-screen.ts` and `shell/items-table.ts`.
`shell/designer-overlay.ts` is the room designer's own shell: it shares
`shell/designer.ts` and `rooms/room-format.ts` but has no path, no items
table and no gain screen; E beside a stele or chest there prints straight to
its status line.

Every room, map, picture and tune in the game is authored for it.

## Verification

Run from `src/`, alone: `npx vitest run hypercomb-essentials/src/games/solomon`.
jsdom is the default environment; every view path (chamber, island, and the
room renderer) tolerates a `null` canvas context.

- `places/place.spec.ts`: the path graph: enter and leave, restore's
  longest-valid-prefix, route and step queries, `validateStory`.
- `places/chamber.spec.ts`, `places/chamber.snapshot.spec.ts`: every chamber
  mechanic in isolation, every restore-rejection rule, and the structural
  build checks.
- `places/chamber-playthrough.spec.ts`: a full walkthrough of the nine
  original chambers, push-to-enter timing and refusal, reachability proofs,
  and the pinned push and clue-geometry numbers.
- `places/chamber-foes.spec.ts`, `places/undercroft.spec.ts`,
  `places/the-sump.spec.ts` and their playthroughs: foes on their own
  ground, the wand's stone, and both fought places won with the wand.
- `shell/chamber-view.spec.ts`: the DOM and canvas renderer: cues, dialogs,
  the fresh-chest and artifact gain sequence.
- `places/story.spec.ts`, `places/story-when.spec.ts`,
  `places/attainments.spec.ts`: the story table, the conditions language,
  and every row of the one attainment registry.
- `shell/gain-screen.spec.ts`, `shell/items-table.spec.ts`, `shell/held.spec.ts`:
  open and close rules, queueing, the Weapons & Spells group, held things
  and their tooltips.
- `places/labyrinth.spec.ts`, `places/labyrinth-playthrough.spec.ts`,
  `shell/overlay.spec.ts`, `shell/labyrinth-view.spec.ts`,
  `shell/overlay-guards.spec.ts`, `shell/options.spec.ts`: room state
  (including `kit`, `weapon` and `spell` surviving death, retry, and save and
  restore), a full twelve-room route, the shell's wiring, its key guards and
  back order, and the options.
- `places/battle.spec.ts`: the Hush in isolation: the Stand gate, proximity
  and footing, the time-scale curve, every ending, guard and stagger, both
  weapons, all three spells, steles, chests and barriers, and restoring a v1
  journey with no `kit` at all.
- `places/golden-trace.spec.ts`, `engine/movement.spec.ts`: the engine's
  classic behaviour, pinned tick by tick.
- `shell/designer.spec.ts`: the stele and chest tools and a barrier
  round-trip through save, `sanitizeLevel`, and the ASCII glyphs.
- `hive/adventure-save.spec.ts`, `hive/old-data.spec.ts`,
  `hive/old-island-data.spec.ts`: migrations, the v3 refusal table, and old
  saves of every kind reading unchanged.
- `places/island.spec.ts`, `shell/rpg-overworld.spec.ts`,
  `shell/rpg-overworld.snapshot.spec.ts`: the island: reachability, the wand,
  push and crossing entrances, saves.
- `hive/tile-surface.*.spec.ts`: native layer creation and hydration through
  the real `HistoryService` and `LayerCommitter`.

The Tower's own specs are listed in `src/documentation/solomons-kingdom.md`.
