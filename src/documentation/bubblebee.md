# Bubblebee

The `/bubble` game. Two bees defend a garden: they blow bubbles to trap the
pests that overrun it, pop the bubbles to defeat the pests, and collect the
treats the pests turn into. Forty rounds across eight worlds, three bonus
rooms, and the wax moth at the end. Every world but the royal chamber has a
gem room, which opens on the way out of a world played through without a
life lost.

It is a bubble-trapping platformer. Most rounds are one screen; rounds 10,
20 and 30 climb three screens, and the view scrolls with the bees. The
genre and its general mechanics (umbrellas, gem rooms, spread shots,
score-digit secrets) are shared with many games. Everything else is this
game's own: its name, the bees, the pests, the boss, the rounds, the art,
the music, the sounds, and every number table and secret rule.

## The rule that is never bent: original work only

Nothing in this folder may reproduce another game: not its name, its
characters, its sprite designs, its level layouts, its music or its look. The
old `/bubble` reconstruction of a commercial game was removed for exactly this
reason. Do not bring any of it back, and do not "match the original" in any
detail. If a choice would make a screen recognisable as another game's
screen, make a different choice.

## How it plays

### Controls

| | One bee | Two bees: yellow | Two bees: blue |
|---|---|---|---|
| Move | A D or ← → | ← → | A D |
| Jump | Space or K (↑ and W too) | ↑ | W |
| Blow a bubble | J (↓ and S too) | ↓ | S |
| Run (with the shoe) | either Shift | right Shift | left Shift |

In a two-bee game Space, K and J belong to nobody, and each bee runs on the
Shift on its own side of the keyboard. Without the shoe a held Shift does
nothing. Holding jump does more than a tap: every bee jumps higher, a bee
with wings flies, and a bee with the umbrella glides (see Moves).

Gamepads: the first pad is the yellow bee and the second the blue one. Use
the d-pad or left stick to move, the bottom button to jump, the right or
left button to blow, and the shoulder buttons or triggers to run. The
button left of start (back, select or view) opens the options. On a touch
screen the yellow bee gets on-screen buttons (no run button), and a tap on
the playfield starts, continues or resumes.

Enter starts a one-bee game or continues; 2 starts a two-bee game; Tab
opens the options; P pauses; M mutes; Escape closes the game (with the
options open, Escape closes only the options). The options, pause, mute and
close buttons sit in the corner.

### Commands

| | |
|---|---|
| `/bubble` | open or close the game |
| `/bubble on`, `/bubble off` | open, close |
| `/bubble round <n>` | open at round *n*, counted from 1 with bonus rooms not counted (the shipped campaign runs 1 to 39, then 40 for the final round). When the hive has its own rounds, *n* is the hive's round *n*. Past the last round the game opens the last one and says so in the activity log |
| `/bubble rounds` | lay the campaign out in the hive as tiles (see The hive) |

### The options

Tab, a pad's options button or the corner Options button opens the options
panel, from the title or in play. The game pauses behind it. P, Escape, a
pad's start or options button, the panel's "Play on" button, or a tap on
the dimmed garden around the panel closes it, and play goes on.

Each bee has its own section: nine switches and a bubble distance.

- **The switches.** High jump, then the eight perks: nectar, shoe, wings,
  umbrella, clover, mint, thistle and rose. Each is On or Off and says in a
  few words what it does. A perk the bee has not found says "not found
  yet", and its switch still works. A perk switched off is kept, unused, and
  works again when switched back on. High jump off makes every jump rise
  like a tap. In a two-bee game the shoe says which Shift runs.
- **The bubble distance.** How far this bee's bubbles go, from 50% to 200%
  in steps of 10%, 100% by default. The clover multiplies on top of it (the
  panel says ×1.5 while the bee has the clover on). Below 100% is a handicap
  the player chose: every round is proven solvable at 100%.

On the title, where nobody plays yet, both bees' sections show. In a game,
the bees in it show. The settings last as long as the game is open, through
new games and continues, and are never saved.

Tab and Shift+Tab, or the up and down arrows, walk the panel's controls and
wrap round. Space or Enter flips a switch. On the distance, the left and
right arrows move a step, Home and End go to the ends, and a pointer drags
it. The panel's words are English only, like every other word the game
draws on its canvas; they do not go through the hive's translations.

### The rules

- **Blowing.** A bee blows a bubble ahead of it. The bubble shoots
  forward, slows to a float within about four tiles (farther with the
  clover, and as the bee's bubble distance says), then floats. A bubble
  that is still shooting catches the first pest it touches. A bee blowing
  with its face against a wall puts a single bubble down where it stands,
  clear of the wall, still able to catch what is already there. A blow
  keeps the round's bubbles to `MAX_FLOATING_BUBBLES` (28) where it can:
  when 28 already float, it first bursts the oldest empty bubble that is
  not waiting on a chain. When none is empty and free to burst (each holds
  a pest, a letter or a special, or waits on a chain), the bubble comes
  anyway (with the thistle, only the level one), and the count stays over
  28 until some burst. Letter and special bubbles rise in whatever the
  count.
- **Floating.** Bubbles rise. Under a block they slide toward the nearest
  opening wide enough to pass through. Near the top they collect at the
  round's gathering point (in a tall round, at the point of the screen they
  are in: see Tall rounds and the view). In a stream they go the stream's
  way. Bubbles burst by themselves after `BUBBLE_LIFE` seconds and flash
  before they do.
- **Popping.** A bee pops a floating bubble by touching it. Falling onto a
  bubble with jump held bounces the bee off it instead, so bubbles are
  stepping stones. A bee on its way up slips through the near part of a
  bubble: it pops the bubble only once the bubble's middle is inside the
  bee, so a jump up into the lower half of a bubble, or up past its side,
  carries the bee out on top of it, ready to bounce. A bee that meets a
  bubble from the side (its middle level with the bee, but outside it)
  pushes it away at `BUBBLE_SHOVE_SPEED` (56 a second, two thirds of a
  walk) and pops it only once its middle is inside the bee: walking, about
  1.4 tiles and 0.4 s on; running, about half a tile and 0.15 s on. A block
  stops the push and the bee catches the bubble up. A bubble a current
  carries into a bee standing still bumps away from it. A bubble a current
  already carries away gets only the speed it still lacks, so it never moves
  off faster than the push: a walking bee always catches it up and pops it
  within a second.
  A pop sets off a **chain**: every bubble within reach of
  a bursting bubble bursts too, one link at a time. A bubble the chain has
  reached waits for its turn: until it bursts it cannot break open, burst by
  itself or drift away. Each pest freed in a chain is defeated. By its place
  in the chain it scores 600, 1 500, 3 000, 5 000, 8 000, 12 000 or 20 000
  (`DEFEAT_SCORES`; every place after the seventh scores 20 000) and becomes
  a richer treat. A chain of three or more sends up a letter.
- **Escape.** A trapped pest breaks free after `ESCAPE_TIME` (9 s), the
  giant hornet after half that (`GIANT_HORNET_ESCAPE_TIME`, 4.5 s). Its
  bubble darkens to orange, then red and shaking, before it does, at the
  same share of its own time (from 6 s and 8 s of 9 for every other pest).
  A pest that breaks free is angry: faster for the rest of the round.
- **Treats.** A defeated pest is thrown up spinning and lands as a treat.
  A bee collects a treat by touching it before it fades.
- **HONEY.** Letter bubbles rise from below now and then. The five letters
  of HONEY, collected by one bee, give that bee an extra life. In a normal
  round they also end the round at once; in a bonus room or the final round
  play goes on.
- **Specials.** A round may name a special bubble that rises now and then.
  Popping it releases one of these:
  - **stinger**: the bee that popped it shoots its own stinger from its
    middle the way it faces, wherever the chain reached the bubble. The
    stinger flies level at `BEE_STINGER_SPEED` (280 a second), defeats
    every pest it crosses, wounds the wax moth (and ends there), passes
    ledges and ends at a solid block. With no bee in play to shoot it, the
    bubble shoots it, the way the popping bee faced, or either way at
    random when no bee popped it.
  - **honey**: a flood falls to the ground and flows along it, pouring off
    edges and turning at walls, and sweeps up the pests in its path.
  - **pollen**: every pest is stunned for a while, and a bee defeats a
    stunned pest by touching it.

  Defeats by a special count in the chain that popped it. The stinger
  bubble was once the spark bubble: a round that still says
  `special: 'spark'` (an older round tile, or a round written before) is
  read as the stinger bubble and plays as one (`specialKindOf`). The
  thunder flower's sparks are a different thing and stay sparks.
- **Power-ups.** Once per normal round, after `POWER_UP_DELAY` (6 s) of
  play, a power-up may grow (`POWER_UP_CHANCE`, four times in ten) on a
  resting spot in view, the farthest from the bees of six drawn at random,
  and waits `POWER_UP_LIFE` (12 s). It is drawn by weight
  (`POWER_UP_WEIGHTS`): nectar, clover and mint 3 each; shoe, umbrella,
  thistle, rose, wax shield and thunder flower 2 each; wings and the
  dandelion 1 each. Eight of them are **perks**:
  - **nectar**: the bee walks faster (×1.35)
  - **shoe**: its run goes 1.6 times as fast (see Moves)
  - **wings**: jump held in the air flies the bee up (see Moves)
  - **umbrella**: jump held while falling glides the bee down (see Moves)
  - **clover**: its bubbles go 1.5 times as far
  - **mint**: it blows quicker (its wait between blows ×0.55)
  - **thistle**: it blows three bubbles in a fan from the same mouth point,
    `THISTLE_FAN_ANGLE` (0.3 radians, about 17 degrees) apart: level and
    two upward on the ground; level, one up and one down in the air.
    Against a wall it blows a single bubble, and in the final round only
    the level one. A fan bubble a block would stop on its first step is not
    blown, and each fan bubble comes only if room can be made for it under
    the 28.
  - **rose**: a treat within `ROSE_REACH` (six tiles, centre to centre) of
    the bee drifts to it at half a walk, through anything between; bonus
    honey drops and gems too, but not power-ups

  A bee keeps its perks from round to round until it loses a life (and a
  continue starts it with none). Each can be switched off in the options.
  The other three act at once:
  - **wax shield**: `WAX_SHIELD_TIME` (8 s) of safety: nothing hurts the
    bee, a pest it touches is defeated, and stingers and scales stop on it.
    Every pest a bee beats while its shield is up, however it beats it,
    lands as the treat two rungs higher on the treat ladder than its place
    in the chain gives (`WAX_SHIELD_TREAT_STEPS`, the top rung at most), with
    a wax-gold glint: a lone pest drops a honeycomb (1000), not a berry
    (500). In a normal round one such pest in four
    (`WAX_SHIELD_ITEM_SHARE`) also drops a power-up beside its treat, drawn
    by the usual weights but never a wax shield, and never a dandelion where
    a warp is barred or one is already kept. The points for the defeat
    itself do not change.
  - **thunder flower**: a ring of eight sparks
  - **dandelion**: carries both bees three rounds ahead, never into or past
    the boss, even when picked up after the round is cleared. Warps do not
    add up: once one is kept, no more dandelions grow in that round. A warp
    skips the world's gem room.
- **Hurry and the smoke.** A normal round left too long hurries: every pest
  turns angry. Soon after, a puff of smoke drifts in from a top corner and
  follows the nearest bee straight through blocks. Touching it costs a life.
  More puffs follow, up to three.
- **Lives.** A bee loses a life when it touches an active pest, a hornet's
  stinger, a scale, the wax moth or the smoke (wind and rain never cost
  one). It comes back at its start, blinking and safe for a moment, with no
  perks. Extra lives come at 30 000 points, then at every 100 000, up to
  nine lives; a bee that already has nine gets no extra one and nothing
  announces it. A bee with no lives left is out, and a bee that loses its
  last life as a round ends is out in the next round too, and after the
  ending. When every bee is out the game is over, and the bees may continue
  within ten seconds: same round, fresh lives, scores back to zero.
- **Edges.** The floor of a one-screen round may have pits. Whatever falls
  through a pit, bee, pest or treat, comes back in at the top of the
  screen. A tall round has a solid floor and never wraps. The top of every
  round is a lid for anything rising.
- **Rounds.** A normal round is cleared when every pest is defeated and has
  landed. The bees then have a few seconds to collect the treats before
  they float, each in a bubble, to the next round. In a tall round each bee
  floats from where it shows on the screen.
- **Bonus rooms.** These have no pests, only honey drops hanging in the air
  and fifteen seconds to collect them. Collecting all of them scores 20 000
  for every bee still in the game.
- **The final round.** The wax moth appears. The bees' bubbles fly faster
  and farther, and every bubble that reaches the wax moth wounds it, as
  does a bee's stinger. The thistle blows only its level bubble here.
  Beating the moth ends the campaign, and after the ending the bees start
  again from round one on a harder lap: faster pests and a sooner hurry.

Every tuning number (a speed, time, distance, chance, count, size or
offset) is in `engine/constants.ts`. No other engine file writes one.
Elsewhere the engine writes only the plain numbers of geometry and counting
(0, a half, 1, 2) and a few named constants of numerical care (an
`EPSILON`, a search step, a unit conversion). `random.ts` keeps its
generator's own constants. `engine/constants.spec.ts` checks every engine
file.

### Moves

- **Running.** A bee with the shoe runs while its run is held:
  `RUN_SPEED_FACTOR` (1.6) times as fast, 134.4 units a second (181.4 with
  nectar too), on the ground and in the air.
- **High jump.** Every bee has it, switched on by default. Jump held longer
  than `HIGH_JUMP_DELAY` (0.11 s) gets a lift of `HIGH_JUMP_TIME` (0.3 s)
  at half gravity, while the bee still rises and jump stays held. A tap or
  a short press rises exactly as a tap always has (72.83 units); a full
  hold rises 102.58 units, about 6.4 rows. A bounce off a bubble or a
  trampoline gets no lift.
- **Wings.** Hold jump in the air to fly. A fresh tank gives about 11
  seconds of powered flight, or about 13 seconds at Wings II or III.
  Let go to save fuel for later. Landing and moving to the next round
  preserve what is left. Wings disappear when the tank runs dry.
- **Umbrella.** Jump held while falling glides: a bee falling faster than
  `GLIDE_FALL_SPEED` (52.5 a second) slows to it as fast as gravity would
  speed it up (from the fastest fall, about a sixth of a second), and then
  falls no faster. A bee with both flies.

### Flourishes

Strike items, stage III powers and the first top trophy in a round can
trigger a flourish. The camera pushes in and the bee holds its pose for
1.15 seconds. Suspended pollen spreads on the release as the camera eases
back out over 0.46 seconds. Choose Full, No flash or Off in the options.

### Trampolines

A `^` in a map is a trampoline: a pad met like a ledge (passed from below
and from the side), on which nothing rests. Each world draws its own.

- A bee that lands on one, or walks onto one, springs off at once at
  `TRAMPOLINE_SPEED` (465) and rises 104.25 units: six rows cleared, not
  seven. With jump held it leaves at `TRAMPOLINE_HELD_SPEED` (530) and
  rises 136.06 units: eight rows cleared, not nine. A bounce ends a flight
  or a glide.
- An active ground pest that lands on one bounces as high as its own jump
  (`TRAMPOLINE_PEST_SPEED`) and drifts on the way it faced; a hopper keeps
  hopping. Anger and laps never change the bounce. A stunned pest lies on
  it, and a trapped one rides its bubble.
- A treat or power-up that lands on one hops up again
  (`TRAMPOLINE_ITEM_SPEED`, the hop of a pest breaking out of its bubble).

### Wind and rain

A round may name its weather: `gusts`, or `storm` (gusts and rain).
Neither ever costs a life.

- **Gusts.** A round with weather starts with exactly `GUST_EVERY` (7 s) of
  calm play, so laying a round out draws nothing from its generator. Then
  leaves stir for `GUST_WARNING` (1.2 s), leaning the way the gust will
  blow, and the gust blows that way for `GUST_TIME` (2.5 s). Each later
  calm lasts `GUST_EVERY` plus up to `GUST_JITTER` (4 s) more, drawn at
  random, and each gust picks its way afresh. While a gust blows it pushes
  a flying or gliding bee sideways at `GUST_PUSH` (84, a walk's speed, so a
  bee flying into it at a walk holds still), any other bee in the air at
  half that (`GUST_AIR_SHARE`), and a bee on the ground not at all.
- **Rain.** In a storm a raindrop starts at the top of the view in a random
  column every `RAIN_EVERY` (0.25 s) and falls at `RAIN_SPEED` (260 a
  second). It is gone on the first block it meets, or below the view. A
  drop that hits a flying or gliding bee knocks it down (at least
  `RAIN_KNOCK`, 120 a second) and keeps it from flying or gliding for
  `RAIN_STUN` (1.2 s). It passes every other bee by.

The round checks reason in still air: a bee can always wait a gust out.

### Tall rounds and the view

A normal round may be taller than one screen: up to `MAX_ROUND_ROWS` (78
rows, three screens). The playfield shows one screen of it at a time, and
the view (`engine/view.ts`, `world.viewTop`) follows the bees in play:

- It aims to keep their middle `VIEW_FOCUS` (0.55) of the way down the
  screen, give or take `VIEW_SLACK`, a plain jump's height by the formula
  (76.05 units; a tap really rises 72.83). Inside the slack it does not
  move.
- Outside the slack it eases after them, closing the gap at `VIEW_FOLLOW`
  (4) a second (a fifteenth of it each step), and it stops at the slack's
  near edge, not at the focus.
  So a tap jump from a round just framed never scrolls the view, and a full
  high jump from there moves it a little at most. But after a climb the
  view rests with the bees a slack above the focus, so the next jump up,
  even a tap in place, moves it again; after a drop it rests with them a
  slack below the focus, and the next drop moves it. On a staircase,
  nearly every step up scrolls.
- However fast a bee goes (a trampoline, a flight, a fall), no bee comes
  nearer an edge than `VIEW_MARGIN` (three tiles). When two bees are too
  far apart for both, the higher one stays in view, and a bee the view has
  lost gets a small arrow in its colour on the edge it left by.
- It never shows past the round's top or floor. A round just laid out is
  framed straight on the bees (on the title, on the yellow bee's start).

A tall round gathers its bubbles screen by screen. Its `gathers` name one
gathering point per 26-row screen, top screen first (the first is the
round's `gather`), and a floating bubble goes to the point of the screen it
is in, so it never has a whole climb to rise. Each pest drops in from the
top of its own screen, and a spider hangs from a block above it on its own
screen, or from that screen's top, never from a screen above. Letter and
special bubbles rise in from just below the view, a power-up grows in view,
the smoke comes in from a top corner of the view, and rain starts at the
view's top. Stingers, sparks and scales end when they leave the round, not
the view. A one-screen round's view never moves.

### Secrets

Two secrets ride along. The game never explains them on screen; this
section does.

- **Lucky scores.** Every award in the game is a whole multiple of 10, so a
  score's last digit is always 0. The secret reads the two digits above it,
  the hundreds and the tens. When the bees float on from a normal round,
  each bee still in the game whose hundreds and tens digits are alike, and
  not 0 (…110, …220, up to …990), earns the secret at that digit. The
  table is this game's own (`LUCKY_SECRETS`):

  | Digits | Secret |
  |---|---|
  | 11 | a shoe |
  | 22 | wings |
  | 33 | an umbrella |
  | 44 | a thistle |
  | 55 | a rose |
  | 66 | a clover |
  | 77 | mint |
  | 88 | a wax shield |
  | 99 | the gem key |

  A bee that floats on with 12 330 points, say, earns an umbrella. The
  secret is given at the start of the next round that is not a bonus or gem
  room (it waits through those; the final round counts): a power-up of that
  kind grows on the resting spot nearest the bee, or, for 99, the bee finds
  the key to the gem room of that round's world. The bee gets a sparkle and
  a chime, and no words. A world has one key: a second does nothing, and so
  does a key in a world with no gem room. A new game or a continue forgets
  every secret still waiting. `luckySecretOf(score)` in `engine/scoring.ts`
  is the rule.
- **Gem rooms.** Each world but the royal chamber has a gem room
  (`GEM_ROOMS` in `rounds/gem-rooms.ts`: seven rooms, `meadow-gem` to
  `storm-gem`). A gem room is a detour, not a campaign round: it has no
  number, and the round count, `/bubble round <n>` and the hive's round
  tiles never hold one. It opens
  when the bees leave the world's last campaign entry (its bonus room,
  where it has one) to go on one round, if
  - the world was played clean: the bees entered its first round in this
    run (a new game, a step, or a warp landing on that very round) and no
    bee has lost a life since; or
  - a bee found the world's gem key.

  A warp skips it, and after a continue the world is no longer clean and
  any gem key found in it is lost. A gem
  room is one screen with no pests and at least eight gems (`*`). Gems hang
  by height: the map's rows split into four even bands, a sky sapphire
  (5000) in the top band, then a leaf emerald (3000), a dew pearl (2000),
  and amber (1000) in the bottom band. The bees have `GEM_ROOM_TIME` (10 s,
  two thirds of a bonus room's), and taking every gem scores
  `GEM_PERFECT_SCORE` (40 000, twice a perfect bonus room) for every bee
  still in the game. Then the game goes on to the next campaign round;
  inside the room, `roundIndex` stays at the round the bees came from. The
  banner says "Gem room", framed by the four gems, and the bonus tune
  plays. A hive's own campaign gets the built-in gem rooms by world.

## Pests

Every pest but the giant hornet is 24 × 24 world units; the giant hornet is
36 × 32 (`GIANT_HORNET_WIDTH`, `GIANT_HORNET_HEIGHT`). Speeds are in
`ENEMY_SPEED`. A pest's speed is multiplied by `ANGRY_SPEED_FACTOR` when it
is angry, and by `1 + LAP_SPEED_STEP` for each lap after the first
(`enemySpeed`). The nearest bee means the nearest bee whose phase is
`playing`. With no such bee, a pest just wanders. "On its level" means the
bee's feet are within half a tile of the pest's feet. The round's own
height, not the screen's, bounds every pest.

Ground pests (ant, beetle, hopper and hornet) fall under `GRAVITY` and move
by the terrain's rules: they stand on blocks, pass up through ledges, wrap
through pits (in a one-screen round), turn at solid walls and bounce off
trampolines while active. Fliers ignore gravity.

| Pest | Ways |
|---|---|
| **ant** | Walks. Turns at a wall. At an edge it walks off with `ANT_EDGE_DROP_CHANCE`, otherwise it turns (one decision per edge). When the nearest bee stands two or more rows higher and `terrain.ledgeAbove(body, 4)` finds a ledge, it jumps (`ENEMY_JUMP_SPEED`), at most every `ANT_JUMP_COOLDOWN` seconds. On the bee's level it turns to face the bee, deciding again at most every half second. |
| **beetle** | Walks and never walks off an edge. When a bee on its level is in front of it within `BEETLE_SIGHT_TILES`, with no solid block between, it aims (stands still and shudders, `BEETLE_AIM_TIME`). Then it charges at `BEETLE_CHARGE_SPEED` for `BEETLE_CHARGE_TIME`, stopping at a wall or an edge, and rests for `BEETLE_REST_TIME`. |
| **hopper** | Waits on the ground for `HOPPER_WAIT_MIN` to `HOPPER_WAIT_MAX` seconds (half as long when angry), facing the nearest bee, then hops. It takes a big hop (`HOPPER_BIG_HOP`) when the bee is two or more rows higher, otherwise a small hop (`HOPPER_SMALL_HOP`). It moves forward at its speed while airborne, turns at walls in the air, and waits again on landing. |
| **hornet** | Walks and never walks off an edge. When a bee on its level is in front of it within `HORNET_SIGHT_TILES`, with no solid block between, and its cooldown is spent, it aims (`HORNET_AIM_TIME`) and fires a stinger (`projectiles.fireStinger`) from its centre. The cooldown is `HORNET_FIRE_COOLDOWN`, or `HORNET_ANGRY_COOLDOWN` when angry. |
| **wasp** | Flies on the diagonal at its speed and bounces off every block, solid or ledge (`terrain.overlapsBlock`), off the lid, off the side walls and off the bottom of the round. It never falls through a pit. |
| **moth** | Flies level at its speed and turns at solid blocks and walls. It passes through ledges. Its height weaves around its anchor (`MOTH_WAVE_AMPLITUDE`, `MOTH_WAVE_PERIOD`), and the anchor drifts toward the nearest bee's height at `MOTH_DRIFT_SPEED`, staying in the round and out of solid blocks. |
| **spider** | Hangs on silk from its anchor: the underside of the nearest block above its home on its own screen, or that screen's top (in a one-screen round, the top of the screen). It runs a cycle: drop at `SPIDER_DROP_SPEED` until it touches a block, drops `SPIDER_MAX_DROP_TILES`, or comes level with a bee within three tiles across; hang for `SPIDER_PAUSE`; climb back at `SPIDER_CLIMB_SPEED`; crawl the anchor sideways two to four tiles, turning at solid blocks and walls; then drop again. |
| **giant hornet** | A big flier that hunts the nearest bee. It turns toward the bee no faster than `GIANT_HORNET_TURN` (1.8 radians a second), so a bee that dodges gains a moment, and flies on at `GIANT_HORNET_SPEED`: 50.4, slower than a bee walks (`WALK_SPEED` × 0.6). Anger and later laps speed it up as for any pest. A solid block stops it only the way it meets it, so it slides along; ledges never stop it; the side walls, the lid and the round's bottom keep it in. With no bee to hunt it flies straight and turns back off whatever stops it. It breaks out of a bubble in half the usual time. Its map letter is `g` (facing left) or `G` (facing right). |

A pest's phases:

1. **Entering.** During the round's intro the pest drops in from above its
   own screen (the top of the round's screen-high band its home is in) to
   its home. It settles over `ENTER_TIME` with an ease-out, and
   becomes active once play has begun (`world.playTime > 0`). It cannot
   hurt a bee or be caught.
2. **Active.** It follows its ways. It hurts a bee it touches
   (`enemyCanHurt`), and a shot bubble can catch it (`enemyIsTrappable`).
3. **Trapped.** It rides its bubble, centred on it. Its bubble decides when
   it breaks free (`releaseEnemy`) or is popped (`defeatEnemy`).
4. **Stunned.** Pollen stops it for `STUN_TIME`. A ground pest still falls.
   A bee's touch defeats it in the chain the pollen came from. A shot bubble
   can catch it too.
5. **Defeated.** The pest is thrown up at `DEFEAT_LAUNCH_SPEED` and sideways
   at `DEFEAT_SPREAD_MIN` to `DEFEAT_SPREAD_MAX`, away from the pop. It
   spins under `DEFEAT_GRAVITY` and bounces off the side walls. For the
   first `DEFEAT_LAND_AFTER` seconds it passes through everything; after
   that it lands on the first block below it that is clear of solid. After
   `DEFEAT_MAX_FLIGHT` it lands where it is, lifted out of any solid block.
   It becomes the treat for its place in the chain (two rungs dearer after
   a shielded defeat, see the wax shield) and leaves `world.enemies`.

## The boss

The wax moth is 64 × 52, with `BOSS_HP` health plus `BOSS_HP_PER_LAP` for
each lap after the first. It drops in to the round's `@` during the intro.
It flies on the diagonal over every block and bounces inside the screen: the
side walls, the lid, and one tile above the floor. Its speed runs from
`BOSS_SPEED` to `BOSS_MAX_SPEED` as its health falls.

- **Storms.** Every `BOSS_STORM_EVERY` seconds, sooner as it weakens, it
  stops and shudders for `BOSS_TELEGRAPH`, then sheds `BOSS_SCALES` scales
  in a downward fan.
- **Minions.** Every `BOSS_SPAWN_EVERY` seconds it sends out a minion moth,
  with at most `BOSS_MINIONS_MAX` alive. Minions are ordinary moths that a
  bubble can catch.
- **Damage.** Every boss-round bubble that reaches the wax moth bursts on it
  for one point of damage (`damageBoss`), and so does a bee's stinger or a
  thunder flower's spark.
- **Defeat.** At no health it dies. Its minions are defeated and its scales
  vanish. It falls, shuddering, for `BOSS_DYING_TIME`, then leaves a crown
  cake. Every bee still in the game scores `BOSS_DEFEAT_SCORE`.

## Rounds

A round is text: 26 rows of 32 characters (up to 78 rows for a tall round)
plus a few named settings: its id, name, world and kind (`normal`, `bonus`,
`gem` or `boss`), `gather`, and where they apply `gathers`, `streams`,
`special`, `hurry` and `weather` (`gusts` or `storm`). The format, its
legend and its checks are in `rounds/round-format.ts`. The legend: `#`
solid block, `=` ledge, `^` trampoline, `.` air, `1` and `2` the bees'
starts, a letter for each pest (`a` ant, `b` beetle, `g` giant hornet, `h`
hopper, `k` hornet, `w` wasp, `m` moth, `s` spider; lower case faces left,
upper case right), `*` a honey drop in a bonus room or a gem in a gem room,
and `@` the wax moth. The same text is what the campaign ships, what a
round tile in the hive carries and what the engine plays. `validateRound`
reports in words everything that would keep a round from playing fairly: a
broken frame, a pit with nothing to land on, a pest standing where no bee
can reach, a wasp, moth or giant hornet shut in where no bee can get to it,
a spider that never drops where a bee or its shot can get to it, a
gathering point out of jump reach, and so on. Every round in the campaign
must come back clean.

`parseRound` refuses a map shorter than 26 rows or not 32 wide ("needs 26
rows of 32 characters") and one longer than 78 ("has N rows: a tall round
has at most 78"). For tall rounds, trampolines, gem rooms and weather,
`validateRound` says:

- `the map needs at most 78 rows`
- `only a normal round may be taller than 26 rows`
- `the floor of a tall round is solid (#) from wall to wall: it has no pits`
- `a N-row map leaves its last screen no room for a gathering point above the floor: give it W rows, or F or more`
- `a tall round needs gathers: a gathering point for each screen, top first`
- `gathers holds a gathering point for each screen, top first: N for this map`
- `the first of gathers must be the gathering point (gather)`
- `the gathering point of screen N must sit in columns 1-30, rows A-B`, `… must be in air`, or `… must be within a jump of somewhere a bee can stand, so its bubbles can be popped`
- `a tall round needs a hurry of 60 to 120 seconds`
- `the yellow bee must start on the bottom screen of a tall round` (or the blue bee)
- `the yellow bee must not start on a trampoline, where nothing rests` (the blue bee, or a ground pest, likewise)
- `the trampoline at column C, row R needs two rows of air above it to bounce into`
- `a gem room holds at least eight gems (*)`
- `a bonus round holds no pests` (and likewise for `gem` and `boss`)
- `honey drops and gems (*) belong in bonus and gem rooms only`
- `unknown weather X`

A round that names the retired `spark` special passes: it is read as the
stinger bubble.

### Designing a round

- **Reach.** A jump climbs four rows: a ledge four rows above where a bee
  stands is reachable, five is not. A jump carries about four tiles across
  on the level, and about three while climbing to a ledge four rows up. Bees
  pass up through ledges (`=`) but not through solid blocks (`#`). Reach is
  read with tap jumps in still air at the plain bubble distance: the high
  jump, running, wings, the umbrella, a bounce with jump held and a helpful
  gust only add to it, so no round may need them.
- **Trampolines.** A bounce off a trampoline (`^`) reaches `TRAMPOLINE_ROWS`
  (six) rows up, and for reach a trampoline counts as a place a bee stands.
  Give each one two rows of air above it, and never put a bee's start or a
  ground pest's home on one. The played checks bounce a bee off every
  trampoline it can reach, so a trampoline at the bottom of a well a bee
  cannot leave is found.
- **Bubble flow.** Bubbles rise, slide along undersides to openings at least
  two tiles wide, and collect at the gathering point. Put the gathering
  point where the bees can get at it: within six rows above somewhere they
  stand. Make sure no pocket traps bubbles where no bee can reach them.
  Streams carry bubbles in rectangles. Use them deliberately (pond and storm
  rounds especially), and check that a stream never parks bubbles out of
  reach.
- **Starts.** The bees start on the floor or a low ledge, one on each side
  as a rule. Keep every pest at least six tiles from a bee's start, or three
  rows above it, so no round begins with a hit.
- **Shape.** Each round needs a clear idea: a staircase, a well, a tower,
  islands, a maze of short ledges, a long gallery. Vary the layouts within a
  world and across worlds. Symmetry is welcome but not required. Leave air:
  a round full of blocks is hard to read and hard to bubble in. Two or three
  pits per world is plenty.
- **Difficulty.** Pest counts per normal round rise through the campaign:
  meadow 3–5, orchard 4–6, honeycomb 5–6, pond 5–7, greenhouse 6–7, night
  garden 6–8, storm 7–9, royal chamber 8–10. A world's rounds use only its
  cast (`rounds/worlds.ts`) and should build up within the world: the first
  round introduces, the fifth tests.
- **Names.** Short and evocative, at most 28 characters ("Clover Steps",
  "The Rain Barrel").
- **Bonus rooms.** These hold no pests, at least eight honey drops (`*`)
  placed for a satisfying sweep, and a layout that rewards movement.
- **Gem rooms.** Kind `gem`, id `<world>-gem`, one screen, no pests and at
  least eight gems (`*`), checked like bonus rooms. Gems higher up are
  dearer.
- **Tall rounds.** Normal rounds only, at most 78 rows. The last row is
  solid `#` from wall to wall (no pits), both bees start on the bottom
  screen, and `gathers` names a gathering point for each 26-row screen, top
  first: the top screen's is `gather`, in rows 1-8 like any round's; each
  lower screen's sits in rows 5-8 of its own screen (rows 31-34, 57-60), in
  air and within a jump of somewhere a bee stands. The last screen must be
  long enough for its point to sit above the floor. A tall round names its
  own `hurry`, 60 to 120 seconds.
- **Weather.** `weather: 'gusts'` or `'storm'`. A round must be solvable in
  still air.
- **The giant hornet.** It is a free flier like the moth: only solid blocks
  stop it. Its body is three columns wide and, centred like any marker on
  the line after its column, pokes into a fourth: it starts in four clear
  columns and two rows, and needs three clear rows to rise or fall through
  a gap. Keep it well away from the bees' starts.
- **The final round.** This is open enough for a 64 × 52 boss to fly, with
  a few ledges to fight from and the `@` placed high in the middle.

#### What `validateRound` cannot see

`validateRound` approximates a jump; it does not play one. Four world specs
(`rounds/meadow-and-orchard.spec.ts`, `rounds/honeycomb-and-pond.spec.ts`,
`rounds/greenhouse-and-night-garden.spec.ts` and
`rounds/storm-and-royal-chamber.spec.ts`) drive the engine's own bee and
bubbles through every round of all eight worlds, the bonus rooms and the
final round included, with the checks in `rounds/played.test.ts`. The bee
there is a tap bee (high jump off) in still air, and a bounce off a
trampoline is a move of its own. A tall round is checked down its whole
height, each screen against its own gathering point. A bubble
let go anywhere in the open must float to the gathering point. In the pond
and the storm, whose currents hold bubbles away on purpose, it must instead
gather or come within a bee's reach, and never stop out of it. A round that
breaks a check by design names it in an allowance in its world's spec:
meadow-5's perch is reached only by bouncing, and the top of storm-1's
one-cell fence post is no place to stand. The specs caught each of these:

- **Reach is generous.** A climb that passes the check can still be
  blocked by the bee's head on a solid corner, or by a solid block between
  the bee and the column it climbs. Build climbed platforms from ledges
  (`=`) and keep solid blocks (`#`) for walls, posts and pillars.
- **The gathering band.** From one row below the gathering point upward, a
  bubble steers straight at it and ignores blocks. A ledge in that band
  catches bubbles on its top; keep the band clear, or within a bee's reach.
- **Openings behind walls.** A bubble under a block slides toward the
  nearest opening in the row above without seeing walls between, so it can
  wedge itself against a wall on the way to a gap behind it. Put gaps beside
  walls, not behind them.
- **Stairs.** Under a staircase of one-row steps, the nearest opening is
  often downhill, so bubbles never climb it. Make steps two rows thick, and
  keep ledges that bubbles must pass two tiles apart.
- **Streams do not slide.** Inside its rectangle a stream only pushes. A
  stream that runs under a block, or past its corner, pins bubbles there:
  keep blocks at least a bubble's radius clear of every stream.
- **Pests need headroom.** Ants and hoppers jump only to a ledge with two
  clear rows above it.
- **Mirroring.** A bee or pest marker is two cells wide and centred on the
  line after its column, so its mirror is column `30 - c` (the giant
  hornet's too, though its body is wider). A honey drop is one cell, so its
  mirror is `31 - c`.
- **Spiders in tall rounds.** A spider's silk hangs from a block on its own
  screen, or from that screen's top. Give it a block above it on its own
  screen.

`validateRound` leans toward calling a pest free. It counts a wasp, a moth
or a giant hornet as free when any opening its body fits through leads to a
bee. A wasp, though, bounces on a fixed diagonal and can miss a small
opening in the side of a box forever: open a wasp's room wide, or from
below. A spider is
read as it hangs. It crawls only along the underside of the block its silk
hangs from (a ledge wall does not stop it), and when it drops it lands on
the first block under its feet, a ledge as well. It counts as free when its
drop comes where a bee can be, or where a bee's shot can catch it. A shot's
bubble is as tall as a bee, so from the end of anywhere a bee stands it
sweeps the rows the bee's body covers standing or jumping there, through
air only (a ledge stops a bubble as a solid block does), out to
`SHOT_REACH_COLUMNS` (twelve) columns past the end. That is how far a bee
carries a shot when it runs off the end, jumps as late as the game allows
and blows on the way down. The number is worked out from the engine's, and
`rounds/round-format.spec.ts` checks it. A spider over a floor pit is free
as well: a bee that walks or jumps into a pit steers for as long as it
falls, and comes back in at the top still falling, so it can be over every
column of the pit, from the bottom row up as high as a jump, and from the
top down to the first block it lands on. The check reads a bee that walks,
jumps, falls and blows. A bee that rides its own bubbles can get higher than
a jump, and the check does not count that.
To let a spider out of a room, open the room below it, let the block it
hangs from reach out past the room's wall, or open a side of the room in
air toward somewhere a bee stands within a shot of it. `validateRound` lets
a spider's drop run until it lands, but the engine's silk stops at ten
tiles, so a spider must be able to drop within a bee's reach, or its shot's,
in ten tiles or less. In a tall round `validateRound` looks for the block a
spider hangs from all the way up the round, while the engine looks only on
the spider's own screen and otherwise hangs it from that screen's top: give
every spider a block above it on its own screen, and the two agree.

### The campaign

`rounds/campaign.ts` lists the eight worlds in order: meadow, orchard,
honeycomb, pond, greenhouse, night garden, storm and royal chamber. Each has
five rounds, in its own file (`rounds/<world>.ts`). Bonus rooms follow the
orchard, the pond and the night garden. The royal chamber's fifth round is
the boss. That makes 43 rounds, labelled Round 1 to Round 39, Final round,
and Bonus room (`roundLabel`). Gem rooms are not in this list: they are
detours (see Secrets), labelled Gem room, and `rounds/gem-rooms.ts` holds
them by world.

What the shipped rounds use (each world's file is the truth):

- **Tall rounds.** Rounds 10, 20 and 30 (`orchard-5` "Up the Old Pear
  Tree", `pond-5` "Bulrush Heights" and `night-garden-5` "The Moonlit
  Trellis") are 78 rows, three screens, each with a gathering point per
  screen, trampolines and a hurry of 100 seconds. Every other round is one
  screen.
- **Trampolines.** In the meadow's gem room, then from the orchard's fourth
  round on, in some rounds of every world but the royal chamber, and in
  four of the seven gem rooms.
- **Giant hornets.** One to a round, from the honeycomb's fourth round on:
  the honeycomb's last two rounds, `pond-5`, the last three of the night
  garden and of the storm, and the royal chamber's second to fourth. None
  in the greenhouse.
- **Weather.** The storm brings it: gusts in its first round, a storm in
  the other four. `pond-5` has gusts too.
- **Gem rooms.** Seven, one for each world but the royal chamber.

## The engine

Plain data and system functions, in `engine/`:

| File | What it is |
|---|---|
| `constants.ts` | every tuning number |
| `types.ts` | every shape the simulation keeps (`World`, `PlayerState`, `EnemyState`, `BubbleState`, `WeatherState`, `BeeSettings`, …), every `GameEvent`, the `GameReadout` |
| `random.ts` | the seeded generator, the engine's only chance, and how each round's seed is mixed from the game's |
| `geometry.ts` | box and circle helpers |
| `terrain.ts` | the blocks and trampolines, and how bodies move against them; `rows`, `height`, and `wraps` (one-screen rounds only) |
| `world.ts` | `createWorld`, events, ids, pop chains, `perkOn`, `viewBottom`, `escapeTimeOf` |
| `currents.ts` | where a floating bubble is carried, and which gathering point it goes to (`gatherPoint`) |
| `scoring.ts` | points, extra lives, HONEY, the lucky score (`luckySecretOf`) |
| `view.ts` | the part of a tall round on screen (`frameView`, `updateView`, `world.viewTop`) |
| `weather.ts` | gusts and rain (`updateWeather`, `windPushOn`) |
| `items.ts` | treats, bonus drops and gems, power-ups, the rose's pull, the wax shield's rewards, the bubble distance (`shotRangeFactor`) |
| `projectiles.ts` | a hornet's stingers, a bee's own stinger, sparks, scales, the honey flood |
| `chaser.ts` | the smoke |
| `enemies.ts` | the pests |
| `boss.ts` | the wax moth |
| `bubbles.ts` | blowing (the thistle's fan included), floating, pushing, trapping cargo, popping, chains |
| `player.ts` | the bees: walking, running, the high jump, flying, gliding, trampolines |
| `interactions.ts` | who touched what, once per step |
| `game.ts` | the state machine (`BubbleGame`), gem-room detours, lucky secrets, each bee's options |

**Imports run one way.** The build refuses a static import cycle among
atoms. The order is:
`constants, types → random, geometry → terrain → world → currents, scoring,
view, weather → projectiles → items, chaser → enemies → boss, bubbles →
player → interactions → game`. A file imports only from files to its left.
Type-only imports are free.

**Each bee's options.** `BubbleGame` keeps one `BeeSettings` per slot for as
long as it lives: `beeSettings(slot)` reads it, `setBeeSwitch(slot, key,
on)` turns the high jump or a perk on or off, and `setShotDistance(slot,
factor)` sets the bubble distance (held to 0.5 to 2). A bee holds its
slot's object by reference, so a change reaches it on its next step. A perk
counts only when the bee holds it and its switch is on (`perkOn`). Nothing
is saved.

**Events.** Besides the round's flow, the bees, the bubbles, the pests and
the boss, a `GameEvent` says when something bounced off a trampoline
(`trampoline`, for a bee or, with `player` -1, a pest or an item), a flight
or a glide began (`fly`, `glide`), a gust warned, started or ended
(`gust`), rain knocked a bee down (`rain-hit`), a lucky score brought its
secret (`lucky`), or a bee's stinger struck a pest or a block
(`stinger-hit`). `defeat` and `treat` say whether the defeat was shielded.

**One step** (`BubbleGame.step`, `STEP` = 1/60 s, while playing):

1. Advance `world.time` and `world.playTime`.
2. Update each bee (`updatePlayer`), then bubbles, pests, the boss,
   projectiles and floods, items, the smoke, the weather (`updateWeather`)
   and the view (`updateView`).
3. Run `resolveInteractions` once.
4. Run the round's timers: hurry, smoke, letters, specials, the power-up and
   the treat room's clock.
5. Check outcomes in this order: a completed HONEY word (it ends only a
   normal round), a warp, a cleared round, all bees out. While the round
   shows CLEAR, a dandelion picked up still warps.

When the bees leave a normal round, each lucky score is noted; the next
round that is not a treat room gives the secrets out as it begins. When
they leave a world's last round, going on one round, the game decides
whether its gem room opens.

Events gathered in `world.events` move into the game's buffer each step. The
shell drains them once a frame for the sound and the art.

**Determinism.** The same seed and the same inputs give the same game. The
engine never calls `Math.random`, `Date` or `performance`. Real time enters
only as whole fixed steps, which the shell counts out.
`engine/engine-purity.spec.ts` holds the engine to it: it fails on
`Math.random`, `Date` or `performance` in any engine or round file outside
a comment.

## Art

The renderer draws at a fixed logical size of 512 × 448: a 32-unit score bar
over the 512 × 416 playfield. It scales that to fit the canvas, centred, and
fills the margin with the world's colour. Everything is drawn with canvas
paths and gradients, at whatever scale the screen gives, so nothing is
blurry.

- **Look.** A storybook garden: bold, round silhouettes with a dark outline
  (about 1.5 units), flat fills and one highlight. Every character reads at
  a glance at tile scale. No pixel-art imitation, no glow effects
  (`shadowBlur` crashes headless GPUs: never use it).
- **The bees.** The yellow bee and the blue bee: round striped bodies,
  little wings that buzz, big eyes. They show a walk cycle, jump and fall
  poses, a blowing pose, a blink while safe, a wax-shield shimmer, and a
  tumble when they lose a life. The perks show on them: running leans the
  bee forward with lines of speed behind, its wings beat big while it
  flies, a petal parasol opens over it while it glides, and the shoe puts
  red clogs on its feet. As it shoots its stinger it flicks its tail, and
  as it beats a pest in its wax shield the shield flares. While carried
  between rounds, each bee rides inside a bubble.
- **The pests.** Each kind has its own silhouette and colour: an ant
  (red-brown), a beetle (metallic green shell), a hopper (leaf green), a
  hornet (orange and black), a wasp (slim, yellow and black), a moth (dusty
  violet), a spider (black, on a silk thread) and the giant hornet (big:
  an orange head with jaws, a dark thorax, an amber abdomen with three
  dark bands, broad beating wings). Angry pests flush red. Aiming pests
  shudder. Stunned pests wear circling pollen. Defeated pests spin upside
  down.
- **The wax moth.** A large, pale, dusty moth with a crown-like crest.
  Wings beat, it flashes white when hit, a health bar sits at the top, and
  it falls apart when it dies.
- **Bubbles.** Translucent honey bubbles with a rim highlight. A trapped pest
  shows inside, and the bubble darkens to orange then red and shakes as the pest
  nears escape, at the same share of that pest's own escape time (so a
  giant hornet's warns sooner). Letter bubbles show their letter, and
  special bubbles their icon. A bubble flashes near the end of its life,
  pops into droplets, and squashes when bounced on.
- **Treats and power-ups.** Each is a small picture in a 16 × 16 square: a
  raspberry, a pear, a chunk of comb, a jar of honey, a sunflower, a cup of
  royal jelly, a ball of golden pollen, the crown cake, a honey drop, and
  the gem room's four gems (an amber teardrop, a dew pearl, a leaf-cut
  emerald, a hex-cut sapphire); for the power-ups, a nectar bell, a red
  clog with a winged heel, a pair of veined wings, a petal parasol, a
  four-leaf clover, a sprig of mint, a thistle head, a rose bud, a wax
  shield, a thunder flower and a dandelion clock. Power-ups bob and wear a
  ring of twinkles. What a pest beaten in a wax shield drops lands with a
  wax-gold glint. A bee's own stinger is a dark tapered dart with a short
  amber trail.
- **Trampolines.** A pad across the top of its cells on springs, or twigs,
  a reed, feet or ropes: each world's own, open below and at the sides like
  a ledge.
- **Worlds.** Each world has its own sky, block material and ledge look, so
  you can tell the eight apart at a glance:
  - meadow: soil and grass
  - orchard: bark and planks
  - honeycomb: amber wax hexagons
  - pond: mossy stones and lily pads
  - greenhouse: glass panes and terracotta
  - night garden: dark hedges and fireflies
  - storm: wet slate and rain
  - royal chamber: gold and violet

  Ledges look different from solid blocks.
- **The score bar.** It shows each bee's score, lives and HONEY letters
  (collected letters lit), the perks it holds (small icons in the lives
  row, packed against the letters; a perk switched off in the options is
  dimmed), the best score, and the round label.
- **Tall rounds.** The sky, backdrop and ambience stay put on the screen;
  the blocks (their own cached layer, every row of the round) and
  everything in the round scroll with the view, moved in whole device
  pixels. A layer is never more than `MAX_BACKING` (8192) device pixels on
  a side: on a big screen a tall round's blocks are painted a little
  smaller and stretched back as they are copied. A bee in play the view has
  lost gets a small arrow in its colour on the edge it left by.
- **Wind and rain.** While a gust warns, a few leaves stir and lean the way
  it will blow; while it blows, streaks and leaves race that way. Each
  raindrop is drawn where the game holds it.
- **Screens.**
  - Title: the wordmark, "Enter: one bee · 2: two bees", the controls,
    "P pause · M mute · Tab options · Esc close", and round 1's pests
    wandering behind.
  - Round banner: the label, world and name. A gem room's is framed by
    its four gems.
  - HURRY: flashing.
  - CLEAR.
  - The treat room's clock: a gem room's runs shorter and counts gems.
  - GAME OVER, with the continue countdown.
  - The ending: the hive saved, the bees dancing, the next lap announced.
- **Effects.** Score pop-ups where points were won, pop droplets, defeat
  stars, treat sparkles, a short screen shake on a lost life or a boss hit
  (`games/juice.ts` has `Shaker`, `ParticleField` and easings), and smoke
  wisps. A bounce on a trampoline squashes a ring out from the pad; a
  flight starts with a flutter of puffs and a glide with one petal
  twirling down; a stinger shot puffs at the bee's tail and throws small
  amber stars from each pest it beats; a raindrop that knocks a bee
  splashes; a lucky score sparkles round its bee, with no words. In a tall
  round an effect stays where it happened in the round. Effects may use
  `Math.random`: they change nothing in the game.

## Sound

All sound is synthesised with Web Audio (`games/audio.ts` `GameAudio`); no
files are fetched.

- **Effects.** Short, bright effects for every `GameEvent` that matters.
  Defeats in a chain climb in pitch with their place in it. A bee's
  trampoline bounce is a springy boing in its own voice (a pest's or a
  treat's is smaller); a flight starts with three quick wing beats and a
  glide with a breath of air; a gust warns with a rustle of leaves, blows
  with a whoosh and drops with a sigh; rain on a wing plips; a lucky score
  rings two bell strikes and a sparkle, the same for every secret; a bee's
  stinger leaves with a rising zip and ends in a block with a thunk; a gem
  glints over its note; the giant hornet drones angrily (a low buzz with a
  growl under it) when it is trapped and when it breaks out.
- **Music.** An original tune per world, plus the title, bonus, boss,
  ending, game-over and round-clear tunes. Hurry plays the world's tune
  faster. The melodies are composed here, as note data in `sound/tunes.ts`.
  They must not quote any existing game or song.
- **Scenes.** `sceneFor(game)` picks the music for the game's state: title,
  the world, bonus (bonus and gem rooms), boss, hurry, game over, ending or
  silence. Through CLEAR the round's music carries on, and the round-clear
  jingle plays over it.
- **Mute.** M mutes, and the shell keeps the choice for the session.

## The shell

`shell/overlay.ts` is the full-screen overlay that the drone mounts lazily
(`games/lazy-overlay.ts`), like the other games' overlays (`roper/overlay.ts`,
`arkanoid/overlay.ts`). It does these things:

- Builds the page: the canvas and the options, pause, mute and close
  buttons in the top corner. The frame keeps their corner clear: on a
  screen with room at the side they sit in the margin, otherwise the frame
  drops below them.
- Maps the keyboard, gamepads and touch to `PlayerInput`s
  (`shell/controls.ts`), a run included while it is held. A tap shorter
  than a frame still counts.
- Opens the options panel (`shell/options-panel.ts`) and pauses for it.
  The panel is shown exactly while the game is paused for it: whatever ends
  the pause closes it. While it is open it gets every key and nothing
  beneath hears one; Escape then closes only the panel, never the game,
  even held. A switch is a `<button role="switch">` that acts on a click
  only, so Space and Enter work it as a click does. The distance is a
  `role="slider"` element, not an `<input>`, so no text-field rule ever
  takes its keys. The panel's styles live in the page's one style element.
- Holds the hive's keymap while it is up (`keymap:hold` with the reason
  `bubblebee`, let go on close), so no hive shortcut acts on a game key. The
  keymap hears every key before the game can stop it.
- Stops a paste, and a file, picture or link dragged onto the game, at the
  window, so nothing lands on a tile under the game and the browser never
  opens a dropped file in place of the hive. A text field above the game
  still takes its paste or drop.
- Runs a requestAnimationFrame loop that counts real time out as whole
  fixed steps, at most five per frame.
- Feeds the events to the art and the sound.
- Pauses when the tab is hidden.
- Pauses with P, a pad's start or the pause button, and silences the music
  while paused. A round hidden with the tab stays paused until the player
  resumes it, so no life is lost unseen.
- Keeps the best score in the store (`Store.putPoolDoc` under the
  `bubblebee:best` pool, declared in core's pool registry as a participant
  document; never `localStorage`). Opening the game on a hive with no score
  creates nothing.
- Reads rounds authored in the hive without blocking the start
  (`hive/round-surface.ts`). A game opened with `/bubble round <n>` starts
  at once on the shipped round *n*. If the hive's rounds arrive while that
  round is still in its intro and nobody has pressed anything, the game
  starts again at the hive's round *n*, counted in the hive's rounds, and
  says so in the activity log when that is not the round it named. A game
  further along keeps playing.

## The hive

The campaign can be laid out in the hive as tiles: one tile per round, under
the `bubblebee-v1` branch at the hive root. Each tile carries the round's text
(`hive/round-tiles.ts`) as a note, so the notes panel shows it and anyone
can edit it. Tiles are named by place and round id (`001-meadow-1`). Rounds
play in order of the number a tile's name starts with (`001`, `5`, `12`),
then by name, then by where the branch lists them; a tile whose name starts
with no number plays after every numbered one. Nothing is written unless a
person asks: `/bubble rounds` writes the tiles. Run again, it only adds the
rounds that are missing: a round already in the branch is never written over, so the
hive's edits always win (and a hive keeps its copy of a round even when a
later build changes the shipped one). When the overlay opens it reads the
branch, and if it holds valid rounds, those rounds are the campaign. If
they arrive after a round has begun, the round in play finishes as it is.
The game finds that round in the hive's list by its id, and the next round,
a continue and a dandelion follow the hive's list from there. A list that
does not hold the round in play is used from the next new game, or the next
lap. Rounds that fail `validateRound` are skipped and reported.

A tile's text names the round's settings one per line, then `map:` and the
rows: 26, or up to 78 for a tall round, whose tile holds all its rows. Its
`gathers: 15 3, 16 31, 15 57` line gives a tall round's gathering point for
each screen (column, then row, top first), and `weather: gusts` or
`weather: storm` its weather (`none`, or no line, for still air). A tile
whose special says `spark`, written before the stinger bubble had its
name, is read as the stinger bubble; its text is left as it is. A gem room
is never a tile: the game opens each world's gem room itself, so a tile
holding one is skipped and reported. The old `bubble-bobble-dos-v1`
branch, if a hive still has it, belongs to that hive's owner and is never
touched.

## Folder layout

```
games/bubble/
  bubble.drone.ts    the game's one behaviour: open, close, state
  bubble.queen.ts    /bubble [on | off | rounds | round <n>]
  identity.ts        what the game is called
  engine/            the simulation (above), the view and the weather included
  rounds/            the round format, the worlds, the campaign, the gem rooms, a file per world
  art/               the renderer and every sprite
  sound/             effects, music, tunes
  shell/             the overlay, controls, page, options panel, best score
  hive/              round tiles
```

Tests sit beside the file they test as `*.spec.ts`. Shared test helpers
are `*.test.ts` (`engine/arena.test.ts`, `art/scene-kit.test.ts`,
`rounds/played.test.ts`, `sound/fake-audio.test.ts`): vitest does not collect them, and neither the
build nor the generated barrels include them. Run the tests from the
monorepo `src/` folder, for example
`npx vitest run hypercomb-essentials/src/games/bubble/engine`.
`engine/campaign-play.spec.ts` plays every round of the campaign, one test
per round, with two wandering bees (high jump off) and checks that nothing
in the world breaks.

## Rules every file here follows

- Private fields are `#field`, never `private`. ESM only, with `.js` on
  relative imports.
- No file other than the drone and the queen registers anything in IoC.
- The names a folder's files export are unique within that folder (the
  generated barrel re-exports them all).
- No static import cycles.
- No `localStorage` or `sessionStorage` writes, and no `removeEntry` or
  `createWritable`.
- No hardcoded 64-hex signatures.
- No `synchronize` dispatch.
- No network requests: no fonts, no CDNs.
- CSS corners stay at 4px or less, or 50% for something round.
