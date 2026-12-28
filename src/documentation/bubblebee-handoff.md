# Bubblebee handoff: taking the bubble game over

**Status: written 2026-12-24 for a person who adopts development of the
`/bubble` game with Claude Code, starting from a plain copy of the source
folder and no git.** Section 3 was run on a clean copy with no git data, on
Windows 11 with Node 24.14.1 and npm 11.11.0, and says what was seen at each
step. Section 8 holds jwize's design asks, collected from the sessions that
built the game. Where a line there says "in the code", a name search found it
on `development`. Nobody has played the game end to end since wave 3 was
integrated, so "in the code" is not "works".

Read with it: [bubblebee.md](bubblebee.md) (the brief: rules, engine, rounds,
art, sound), [configuration-not-adoption.md](configuration-not-adoption.md)
(the proposed direction for how a game's parts travel), `CLAUDE.md` in `src/`
and `AGENTS.md` at the repository root.

## 1. What you are taking over

An original bee game: two bees trap garden pests in bubbles and pop them for
honey. It is a module in essentials, at
`hypercomb-essentials/src/games/bubble`: about 200 source files and 115 spec
files, roughly 47,000 lines of TypeScript without the specs. It opens as a
full-screen overlay over the hive when someone types `/bubble`.

It was merged on 2026-12-18 ([pull request 299](https://github.com/hypercomb/social/pull/299))
paused in the middle of its third wave of features:

- **In:** waves 1 and 2, and wave 3's foundation, feature lanes and
  integration.
- **Not done:** wave 3's content (20 rounds for each world), its art pass, a
  final validation, and a review that tries to break it.
- **Not played end to end** since the integration.

## 2. Which copy of the source you have

**You have the public line.** jwize handed over `development` as it stood on
2026-12-24, plus this page. Section 3 was proven at commit `78ddd20e5`. One
commit landed after it the same day (`609a1fbee`, the Solomon game's new
name); it touches nothing in the bubble game, the lockfile or the build
scripts. The game's tests were run again on it and pass the same; the
install and the app were not run again. Write down the commit your
folder came from, or the branch and the day you downloaded it: without git,
that note is the only way to say later what you changed.

As of that day there are three lines of work. Only the first is public, and
the other two are not part of the handoff.

| Line | Where it is | What it holds |
|---|---|---|
| `development` (and `main`, one commit behind it) | GitHub, `hypercomb/social` | The game as merged on 12-18, unchanged since. A download from GitHub is this. |
| `task/bubble-honey-relay` | jwize's machine only: 17 commits from 12-23 and 12-24, not pushed | Bees, pests and bosses modelled in 3D with projected scenery, an arena and an entrance for each boss, bounce links and combos, secret rooms, a 50-level arcade campaign (`rounds/arcade.ts`), recorded sounds, and a standalone page build (`hypercomb-essentials/scripts/bubble-arcade.cjs`). Its copy of [bubblebee.md](bubblebee.md) is about 160 lines longer than the public one. |
| `game/beeble-booble` | jwize's machine only: one commit, not pushed | The visible name becomes "Beeble Booble" across 46 files. It is not part of the line above, and the two change the same files. |

The second line changes many of the files you will change (the engine, the
art, the sound, the brief), and nothing merges the two for you. Before a
large change to those folders, ask jwize whether that line is going to land,
so the same work is not done twice.

The three lines also disagree about the name. The code on the first two says
Bubblebee. jwize chose "Beeble Booble" on 2026-12-23 as the name people read.
The commit subjects of 12-24 say "Bubble Bee". Whatever the visible name
becomes, these keep the old word so that saves and round tiles are still
found: the command `/bubble`, the pools `bubblebee:best`, `bubblebee:honey`
and `bubblebee:difficulty`, the part header `bubblebee:<kind>`, and the hive
branch `/bubblebee-v1`.

## 3. Set up

You need Node 20.19 or newer (CI and this check used 24.14.1) and the whole
repository folder, not only `src/`: `tsconfig.base.json` sits beside `src/`
and every package reads it. Git is not needed to install, build, test or run.

From `src/`:

```bash
npm ci
```

This installs every workspace from the committed lockfile. It also runs
essentials' `prepare`, which writes the generated barrels the game's imports
need: every `src/**/index.ts` and `src/essentials-keys.ts` in
`hypercomb-essentials`. Those files are ignored by git, so a fresh copy has
none until this runs. If `hypercomb-essentials/src/index.ts` is missing
afterwards, run `npx tsx ./scripts/prepare.ts` from `hypercomb-essentials`.

```bash
npm run build:packages
```

Core, then the runtime, then essentials. The development app loads core from
its built `dist/`, so a change in `hypercomb-core` needs `npm run build:core`
again. A change inside the game does not: the development app imports
essentials as source.

```bash
npm run start:dev
```

The development app on `http://localhost:4250`. Before it serves, its
`prestart` step builds core and essentials again by itself, so the build
above may not be needed first; starting straight after `npm ci` was not
tried. That step also starts a local Nostr relay on port 7777 when none is
running there.

Then, in the browser:

1. A new hive opens on a welcome card. Choose "Start empty".
2. Click the command line at the top (its hint reads "share intent...") and
   type `/bubble`, then Enter. The line drops the slash and runs the word.
3. The title screen comes up with the four difficulty levels. Enter starts a
   one-bee game, J blows a bubble, Space jumps, Escape closes the game.

What was seen on the clean copy, 2026-12-24:

| Step | Result |
|---|---|
| `npm ci` | Finished without errors. Both generated files were there. npm reported 78 known vulnerabilities in the dependency tree; nothing was changed about them. |
| `npm run build:packages` | Finished without errors. |
| The app | Started on a spare port (4391, not 4250, which was in use). Compiled in about a minute after the prestart builds. |
| `/bubble` | The game opened on a new hive with nothing switched on by hand. Round 1 started, and a blown bubble trapped an ant. |
| The browser console | One error, "An unknown error occurred when fetching the script", from the page load. Its cause was not looked into; the game ran. |

Not seen: the relay being started by the prestart step (one was already
running on the machine used), and anything past the first seconds of round 1.

If `/bubble` ever answers that the game is switched off, light it in
Beehaviors, which is where every game's switch lives.

## 4. Test

Run the game's specs from `src/`, never from a package folder:

```bash
npx vitest run hypercomb-essentials/src/games/bubble
```

On the clean copy this gave 103 spec files passed and 12 skipped, 3,112 tests
passed, in about 40 seconds. The 12 skipped files are the pack specs: each
skips itself while its pack has nothing drawn (`parts/pack-checks.test.ts`).
When you draw a pack, its spec starts to run.

- A spec is `*.spec.ts`, beside the file it tests. A shared helper is
  `*.test.ts`: vitest does not collect it and the build leaves it out.
- `engine/campaign-play.spec.ts` plays every round of the campaign with two
  wandering bees. The four world specs under `rounds/` drive a real bee and
  real bubbles through every round.
- The whole repository's suite (`npm test`) is about 1,265 spec files and is
  sensitive to load. Run it alone, with nothing else building.
- `npm run typecheck` from `src/` checks the types. Pull request 299 recorded
  20 errors in essentials at the time, none of them in the game.

## 5. Where things are

```
games/bubble/
  bubble.drone.ts    the game's one behaviour: open, close, state
  bubble.queen.ts    /bubble [on | off | rounds | round <n>]
  identity.ts        what the game is called
  engine/            the simulation: plain data and system functions, deterministic
  rounds/            the round format, the worlds, the campaign, the gem rooms
  art/               the renderer and every sprite
  sound/             effects, music, tunes as note data
  shell/             the overlay, controls, options panel, best score, honey jar, chosen difficulty
  hive/              rounds as hive tiles
  parts/             the parts contract: every swappable part as a row of text, and the plan made from them
  packs/             thirteen packs, each its own drone: eight worlds, bosses, mazes, keepsakes, tasks, shop
  look/              the parts view: what each part looks like, on or off
```

[bubblebee.md](bubblebee.md) describes the first eight in full. It does not
yet describe `parts/`, `packs/` or `look/`; their file headers do.

The game leans on little outside its folder:

- `@hypercomb/core`, for the queen, the effect bus and the pool registry.
- Its neighbours in `games/`: `audio.ts`, `juice.ts`, `lazy-overlay.ts` and
  `game-enablement.ts`.
- Four files elsewhere in essentials: `preferences/participant-document.ts`,
  `keyboard/keymap.service.ts`, `keyboard/typing-focus.ts` and
  `navigation/zoom/mousewheel-zoom.input.ts`.

And little outside its folder knows about it: the three `bubblebee:*` pool
meanings in `hypercomb-core/src/core/pool-registry.ts` and `pool-kinds.ts`,
the package switch in `hypercomb-essentials/src/sharing/package-switch.ts`,
one `slash.bubble` and one `command-line.bubble` line in each language file
under `hypercomb-shared/i18n/`, and one alias line in
`commands/aliases/alias-suggestions.ts`.

## 6. Working with Claude Code

- Open `src/` as the project folder. Claude Code reads `src/CLAUDE.md` by
  itself; that file is the map of the whole repository and its rules.
- Have it read [bubblebee.md](bubblebee.md) and this page before the first
  change. The sessions that built the game kept their own notes, and those
  notes do not travel with the folder. This page is what replaces them.
- A first message that does the whole setup:

  ```
  Read documentation/bubblebee-handoff.md and documentation/bubblebee.md.
  Then run section 3 of the handoff here: install, build, start the
  development app, and run the game's tests. Tell me what each step
  printed and stop at the first one that fails.
  ```
- `AGENTS.md` at the repository root says where scratch files may go. Keep
  test output, screenshots and trial builds in the operating system's
  temporary folder.
- The rules every file in the game follows are at the end of
  [bubblebee.md](bubblebee.md): `#field` and never `private`, `.js` on
  relative imports, imports one way through the engine, every tuning number
  in `engine/constants.ts`, no `Math.random`, `Date` or `performance` in the
  engine, no storage writes outside the store, no network requests.
- Doctrine ratchets (`src/doctrine.spec.ts`) run with the suite. When one
  fails, fix the code. Never add to an allowlist.
- To look at a change without the whole shell, bundle a small page with
  esbuild that imports `engine/game.ts` and `art/renderer.ts` and draws to a
  canvas. `art/scene-kit.test.ts` holds helpers for that.

## 7. Working without git

What the platform carries for the game today, and what it does not:

| | Carried by the hive | How |
|---|---|---|
| **Rounds** | Yes | `/bubble rounds` writes the campaign as one tile for each round under `/bubblebee-v1`. The tile's note is the round's text, and the game plays the hive's rounds. Editing a note edits the round, and the hive's history is the version control. A round that fails `validateRound` is skipped and reported. |
| **Every other part** (items, bosses, mazes, keepsakes, tasks, the shop) | No | They are TypeScript rows in `packs/`. `parts/hive-supplier.ts` is the only reader that reaches the store, and it reads rounds only. |
| **The game's code** | To read only | A published package hosts its TypeScript beside it, and the chat's code view shows it. Nothing in the hive compiles it. |
| **Tile files as a folder** (`workspace checkout /<route>`, `workspace commit`) | Not for the game | It carries a tile's website page, its card and its attached files. A round is a note, which is none of those. |

So code changes need a way back that the platform does not give yet. With no
git, the workable one is small: keep your changes inside `games/bubble`, and
send that folder back with the commit you started from. Changes inside that
folder can be laid over the base and compared file by file. A change outside
it (a pool meaning in core, a language line) should be listed by hand.

Sharing a round with someone else is the hive's own act and needs none of
this: the round tiles are tiles.

## 8. jwize's design asks

The first rule comes before every ask.

**Original work only.** Nothing in the game may reproduce another game: not
its name, its characters, its sprite designs, its level layouts, its music or
its look. The first `/bubble` was a reconstruction of a commercial game and
was removed for that reason. Genre mechanics are shared by many games and are
fine. If a choice would make a screen recognisable as another game's screen,
make a different one. A hive may still hold an old `/bubble-bobble-dos-v1`
branch: it is that hive owner's data and is never touched.

What the three status words mean: **in the brief** is described in
[bubblebee.md](bubblebee.md) as how the game plays; **in the code** was found
by name on `development` and has not been played through; **not done** was
not found or is known to be unfinished.

### Controls, look and feel (2026-12-09)

| Ask | Status |
|---|---|
| One bee: Space or K jumps, J blows. Z and X are retired. Two bees keep the arrows and WASD, and Space and J belong to nobody there. | In the brief |
| Bubbles are honey coloured. A trapped pest's bubble darkens to orange, then red. Never amber: it would read as honey. | In the brief |
| The active perks always show as icons in the score bar. Hover, or press and hold, for the name, the effect, the switch state and where it came from. | Icons in the brief; the details on hover in the code |
| "Real graphical improvements", and better art wherever possible. | Not done as a pass. The unpushed line of 12-23 and 12-24 goes furthest. |
| Prizes are drawn larger and stay a little longer. | Not checked |

### Moves, perks and options (2026-12-09)

| Ask | Status |
|---|---|
| The shoe: hold Shift to run. | In the brief |
| Wings: hold jump in the air to fly. | In the brief |
| Hold jump for a higher jump, as a switch. A tap stays the height it always was. | In the brief |
| The umbrella: hold jump while falling to glide. With wings and flying on, jump flaps. | In the brief |
| Shot kinds as on and off switches: clover long, mint quick, thistle spread, rose magnet. | In the brief |
| A bubble distance slider for each bee. | In the brief |
| Tab opens a paused options panel with the switches and the slider, for each bee. | In the brief |
| Flying has a bar that must refill, "so it is not always active". | Partly. The brief describes a tank that runs dry and takes the wings with it. No refill was found. |
| The shot range is switched in play, never in a pause: a three-stop toggle, Normal, Medium, Long, unlocked by a long-range special. | In the code (`RANGE_STOPS`). The title screen names its keys: L, with the reed pipe. |
| Most perks stack in stages: mint faster, wings longer, and so on. Multi-stage power-ups last only for their round. | In the code (stages I to III) |

### Bubbles and specials (2026-12-09)

| Ask | Status |
|---|---|
| A bee rising into a bubble passes partway. The bubble bursts only once its middle is inside the bee. | In the brief |
| Bubble push: side contact shoves a bubble at two thirds of a walk and pops it only when its centre is inside the bee. | In the brief |
| The stinger bubble replaces the lightning special. Popping it shoots the popping bee's own stinger the way it faces. An old `spark` reads as `stinger`. The thunder flower keeps its sparks. | In the brief |
| Wax shield: pests beaten while it is up drop treats two rungs higher, and one in four drops a power-up, never another shield. | In the brief |
| A guided stinger item: only sometimes, only on rounds with stinger bubbles. A popped stinger bubble fires toward each of the four directions that holds a pest, several at once. | In the code (`engine/compass.ts`) |
| Bubbles hold much longer on early rounds, so chains are reachable. | Not checked |
| A slow-release item in three colours that lasts 1, 3 or 5 levels. Passive items expire on schedule whether the bee dies or not, and show in their own part of the score bar, apart from the abilities. | Partly. One passive item exists (`hushbell`). The three colours were not found. |

### Rounds and worlds (2026-12-09 to 2026-12-11)

| Ask | Status |
|---|---|
| Trampolines. | In the brief |
| Rounds 10, 20 and 30 are tall and scroll. The final boss stays one screen. | In the brief |
| A gem room after a world played with no life lost. A gem room is a detour and never an entry in the campaign, so the hive's round tiles keep their numbers. | In the brief |
| Giant hornets as a new pest. Wind and other dangers that hit flying bees. | In the brief |
| Score-digit secrets with the game's own table. | In the brief |
| **20 rounds in each world, 160 in a run.** Slots 1, 5, 10, 15 and 20 are fixed specials, 10 and 20 tall. The other 15 are drawn for each run from the world's pool of 30. That is 40 fixed maps and 240 pool maps. | **Not done.** The plan and the draw exist (`parts/plan.ts`, `parts/run-seed.ts`), but all eight world packs are empty and say "Not drawn yet". Until one world is complete the game plays the flat campaign of 43 rounds. |
| Every tenth level is a very long vertical climb whose goal is not clearing pests: puzzles, keys that open a door, other goals. | Goal kinds in the code (`keys`, `levers`, `tide`, `carry`); no such rounds drawn |
| Levels are "all too simple". Rounds must need the bubble bounce. No blocking material: open maps and single-row ledges. Fewer bounce pads. | Waits on the 20 rounds |
| A boss for every world, each an original creature, fought after the world's last round. | In the code: eight boss kinds and a boss pack |
| The boss roster. The giant Japanese hornet is the final boss, after round 160. Five main bosses close worlds 4 to 8: the bullfrog (pond), the mantis (greenhouse), the orb spider (night garden), the storm cloud (storm), then the hornet. Three more close worlds 1 to 3 and turn up now and then at the top of a round-10 climb: the stag beetle (meadow), the caterpillar (orchard), the wax moth (honeycomb). A pack may add others. | Kinds in the code; the placement waits on the 20 rounds |
| A hive maze: a top-down hex maze room, timed, with coloured door hexes that teleport and a high-value treasure. Its door opens after a world's third round, or with a full keepsake set. A detour, never a campaign entry. | In the code (a maze pack with one maze for each world) |

### Items, rewards and the shop (2026-12-09 to 2026-12-11)

| Ask | Status |
|---|---|
| A special item on nearly every round: a round with none is the odd one. Families: weapon, speed, mobility, and strikes (the clear-all `swarm-call`, the projectile `pollen-burst`). | In the code |
| Skill spawns: counters for each bee (blows, pops, jumps, traps, big chains, bubble bounces, distance) whose thresholds queue a perk for the next round. The numbers are the game's own. | In the code |
| Item sets: three keepsakes in each world. A full set gives an extra life and a set bonus. | In the code (a keepsake pack) |
| Round tasks: many rounds carry one shown, timed or hard task that unlocks an action or a points item. | In the code (a task pack) |
| Points items that grow: each round's item is worth more while collected, ending in a large bonus on the world's last round. | In the code (ladders) |
| Trophy ladder: every defeat that is not a pop (a stinger, an item, a shield bump) drops a ladder item that climbs with each round. | In the code |
| Tally treats: at a won round, when the score's digits add up to a multiple of 10, treats fall at the end. The tens digit picks the kind, and the sum divided by 10 is the count. | In the code |
| One bonus charm in each round, colourful, counted by colour toward unlocks. | In the code (five charm colours). The title screen shows the five counts and the next unlock. |
| A shop between worlds. Honey is pots earned with points, and spending never lowers the score. | In the code (a shop pack) |
| Honey is saved across runs: one jar for each hive, in the `bubblebee:honey` pool. | In the code (`shell/honey-jar.ts`) |
| Flourish: a big power-up zooms in on the bee with flashes. An original effect, safe for people sensitive to flashing, with the options Full, No flash and Off. | In the brief |

### Difficulty (2026-12-09)

| Ask | Status |
|---|---|
| Different levels of difficulty. Normal stays exactly today's numbers. | In the code (`easy`, `normal`, `hard`, `extreme`). The title screen offers the four. |
| The chosen level is saved across reloads, through the store and never `localStorage`. | In the code (`shell/chosen-difficulty.ts`) |
| An Extreme level "for fun": point multipliers, richer rewards for wins by projectiles and special items, stronger pests and bosses. | In the code as a level; its rewards were not checked |

### The game as swappable parts (2026-12-09 to 2026-12-11)

jwize, 2026-12-09: "This is going to be a user defined and shareable framework
so the items will be swappable and we can create custom runtimes as well. If
encapsulated right we can do everything through the hosts packages by turning
things on and off and restarting this is how I want all programs to be
managed."

| Ask | Status |
|---|---|
| Every kind of content (items, levels, perks, pests, rooms) is a swappable part. Behaviour stays code in signed modules; a content pack is data that names built-in behaviours. | In the code (`parts/parts-format.ts`: eleven kinds of part, each a row of text) |
| Parts are switched on and off through the host's packages, and a restart applies it. Never a second switchboard inside the game. | In the code (`sharing/package-switch.ts`) |
| A view for each game that shows its resources and what they look like, "a beautiful view", in the hosts and inside the game: one view, two homes. | In the code (`look/`) |
| What travels between people is a configuration of packages, never tiles and never a desktop. | Proposed, not built: [configuration-not-adoption.md](configuration-not-adoption.md), whose section 7 is the path for this game |

### Felt problems, in his words

- 2026-12-11: the game is "still really boring". The tally treats, the trophy
  ladder and the item on nearly every round were his answers to that.
- 2026-12-11: the levels are "all too simple". See the rounds table.

Neither has been answered by playing the result.

### What the unpushed line adds

None of this is in your folder. These come from the commit subjects of
`task/bubble-honey-relay`. The asks behind them were made in another session
and are not recorded here, so treat the list as where jwize's thinking went
after the public line, not as work to repeat.

- Bounce to link nearby bubbles into chains two bees can share; links last
  four seconds for each bounce.
- Base bubble and trap times 25% longer, and doubled on the first bounce.
- Bees, pests and bosses as articulated 3D models with hit lighting and
  finishing moves; layered, lit scenery across all eight worlds.
- A dedicated arena, a cinematic introduction and attack effects for each of
  the eight bosses.
- Stacked bounce and fruit combos, secret trios, a limit on multishot.
- Recorded arcade impact sounds and an instrumental theme. A spoken combo
  announcer was added and then removed.
- Ride routes, harvest bonuses, riding through ceilings to hidden rooms,
  world seals, wall entrances, five ordered secrets and local JSON packs.
- 50 levels, with deathless milestones and timed hunts in place of arcade
  intermissions.
- A standalone page build of the game.

## 9. Where to start

1. Settle the name with jwize (section 2).
2. Play it. Nobody has since wave 3 went in. Write down what breaks.
3. Draw the rounds: one world complete (5 fixed and 30 pool rounds) is the
   smallest step that makes the wave 3 plan run at all.
4. Bring [bubblebee.md](bubblebee.md) up to the code: `parts/`, `packs/`,
   `look/`, the shop, difficulty and the bosses are not in it.
