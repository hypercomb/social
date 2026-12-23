# Journal decor: the room's code

The cigar journal opens as a room. What stands in the room is a set of artifacts, each its own module. This page is the map of that code: the contract, the kit, the look, the stage, the scene and its seams, the settings, the artifacts, and the list of what exists.

For what the journal is, its doors, posting and the community loop, read [cigar-journal.md](cigar-journal.md) first. For the reuse audit and the Wave 3 reuse units, read [journal-traits-and-units.md](journal-traits-and-units.md). The specification is [cigar-journal-master-plan.md](cigar-journal-master-plan.md).

**Status, 2026-12-18.** This page describes branch `journal/integration` at commit `f349fdf6a` (Waves 0, 1 and 2). Wave 3 was being built in the same checkout while it was written. Section 10.7 lists the Wave 3 files that were in the tree, uncommitted, when this page was finished.

**What has left the machine.** The prototype scene this build started from, and the first version of this page with it, were pushed on 2026-12-08 as branch `claude/3d-cigar-ash-smoke-744990`, pull request 282 (plan section 14, OA-1). No commit of Waves 0 to 2 is on a remote branch this checkout knows: `git branch -r --contains f349fdf6a` answered nothing on 2026-12-18. By the plan the build makes no other outward act: each one waits for jwize (plan section 14). What is on any host was not checked.

**Paths** are from the monorepo root (`src/`). `REV` is `hypercomb-essentials/src/revolucionstyle.com`; `ESS` is `hypercomb-essentials/src`. A name in backticks after a file is a symbol, or a heading in that file's opening comment.

**"Built, not reached"** means the code is in the tree but no press, word or caller gets to it yet.

---

## 1. The parts

| Part | Where | Owns |
|---|---|---|
| Contract | `REV/decor/kit/decor.ts`, `REV/decor/kit/scene.ts` | What an artifact is, what a setting is, the registry, conformance. What an artifact may ask of the scene |
| Kit | `REV/decor/kit/` | Shared helpers every artifact may import: painting to a texture, turned shapes, line breaking, the picker drawer, tile settings, trait code, stills |
| Look | `REV/decor/look/` | Every colour, type style, space and timing; the eight materials; the light rig and the contact shadow |
| Stage | `REV/decor/stage/` | The renderer, the camera, where each artifact stands, the hands, the capture hook |
| Settings | `REV/decor/settings/` | Rooms: light, ground, exposure, anchors, look |
| Artifacts | `REV/decor/artifacts/<word>/` | One directory per artifact; everything that one thing is |
| Scene | `REV/decor/scene/` | The `journal` view: the order things happen in, and one seam file per part |

Three rules hold the parts apart (`REV/decor/kit/decor.ts`, opening comment):

- A **frame** (the stage) owns the renderer and the camera.
- A **setting** owns the light, the ground and where each role stands.
- An **artifact** owns everything from its own node inwards. It imports no renderer; the 3D library is lent to it (`DecorContext`). It imports no other artifact.

---

## 2. The contract

`REV/decor/kit/decor.ts` is the artifact contract, version 4 (`DECOR_CONTRACT_VERSION`). Its opening comment says what each version added. Every addition since version 1 is optional, so an artifact written for an earlier version still conforms.

### 2.1 An artifact

A `DecorArtifact` has:

- **A word** (`name`) and **a role**. The roles are `header`, `beside-header`, `surface`, `tool`, `seal`, `prop`, `stack`, `press`, `frame` (`DECOR_ROLES`). A role is a place, never a behaviour.
- **A props schema**, with `make(context, props)` and `set(props)`. One artifact shows a particular cigar or ink without being made again (`DecorPropsSchema`, `decorProps`).
- **What it makes** (`DecorInstance`): a `node`, an `extent`, `update`, `dispose`; optionally `tap`, a `rest` pose, a `page` it carries words on, and `portable` when a drag carries it.
- **Named acts** (`DecorAct`): what a press does, by name, so the keys and assistive tools can offer each one.
- **Two asks** a press may make of the frame (`DecorAsk`): `write` and `use`.
- **An aspect**, when it tells a page something (`DecorAspect`): the word its line opens with, and the answers it offers.
- **A still**, **depth**, and **fixtures** (`DecorStill`, `DECOR_DEPTH_LIMIT`, `DecorFixture`).

What the frame tells an artifact is said on the instance: a pointer is over it (`hovered`), it is picked up or set down (`carried`). What an artifact asks of the scene is the scene handle, `DecorContext.scene` (`REV/decor/kit/scene.ts`). The handle may be absent: a bare stage, a still and the harness host nothing, and an artifact then shows its defaults.

### 2.2 A setting

A `DecorSetting` is a room: light, ground, exposure, an anchor for every role and for the shelf (`DECOR_ANCHORS`), look overrides, its own traits, and which roles it sets out (`DecorSettingRecord.setOut`). `conformSetting` fails a setting that lacks an anchor for any role, so no later artifact needs to edit a setting.

### 2.3 The registry

`DecorRegistry` is kept by one bee that stays awake, under `DECOR_REGISTRY_KEY` (`@revolucionstyle.com/DecorRegistry`; `REV/decor/kit/registry.drone.ts`). The same bee declares the two layer slots: `page` and `decor`.

- An artifact **offers** itself: a word, a role, a loader (`offer`).
- A setting is **added** (`addSetting`).
- **A dedicated artifact stands in place of the generic seal of the same word.** The seal waits behind it and is not edited (`superseded`).
- **A module brought by its signature** is held apart from the words: it is handed only to whoever asked for that signature (`module`, `DecorModuleAnswer`).

### 2.4 Conformance

`conformDecor` runs an artifact through its fixtures before it is let into a room. The shared spec is `REV/decor/kit/decor-contract.spec.ts`. Each artifact directory has its own `<word>.fixtures.ts` and spec.

### 2.5 What changes in Wave 3

Unit W3-R01 grows the contract to version 5 with **seats**: an artifact may offer places on itself, and the stage fills them from the registry. Optional members only ([journal-traits-and-units.md](journal-traits-and-units.md) section 3.7; plan D-41). At commit `f349fdf6a` this is not built: one artifact cannot show another. The ashtray says so in its own opening comment (`REV/decor/artifacts/ashtray/ashtray-decor.ts`).

---

## 3. Adding an artifact

An artifact is one directory. Nothing else is edited: no frame, no setting, no list.

| File | What it is |
|---|---|
| `<word>.drone.ts` | The only file that registers. It offers the word, the role and a dynamic-import loader. It never imports the artifact's code statically |
| `<word>-decor.ts` | The artifact |
| `<word>.fixtures.ts` | What conformance runs it with |
| `<word>*.spec.ts` | Its specs |
| `words/words.json` | Its words, in 14 locales, every key under `journal.` |

The model is `REV/decor/artifacts/cigar/`. Its bee stays awake, so the word is offered before anything asks which words the registry answers to (`REV/decor/artifacts/cigar/cigar.drone.ts`).

Two rules a new artifact must keep:

- **No colour literal.** Every colour is a role of the look (`REV/decor/look/journal-look.ts`, opening comment; rubric line V3 in [journal-art-direction.md](journal-art-direction.md)).
- **No import from another artifact.** Shared drawing goes in the kit or the look.

The generated barrels (`ESS/side-effects.ts`, `ESS/sleeping-effects.ts`) list each bee; only the integrator regenerates them (plan section 5.2).

---

## 4. Which artifacts a tile shows

Artifacts are **traits** ([traits.md](traits.md)).

- **The view's own traits are derived, not listed.** The view asks for every word the registry answers to, ordered by role and then by when each word was first heard (`REV/decor/scene/seams/traits.ts`). The old `JOURNAL_TRAITS` list is gone (`REV/decor/kit/decor.ts`, "What version 3 adds").
- **A tile may be given more** with the `trait` word. Each word that names a registered artifact is drawn (`decorWords` in `REV/decor/kit/decor.ts`).
- **A child tile named for the trait fills it.** So the journal tile's children are the parts of its scene.
- **A tile whose own name is an artifact's word shows that artifact alone.** Walking into `cigar` under the journal shows the cigar by itself (`decorWords`).
- **Traits are found through the grid's own resolver**, the trait provider every view uses. The scene reads no store and no layer for this (`REV/decor/scene/seams/resolve.ts`).

### 4.1 The tile's own version

The tile that fills a word keeps a **settings document**: typed fields only, never code. The document is a resource, and the tile's `decor` slot holds its signature. Every change is a new document and a commit, so undo comes free (`REV/decor/kit/settings/decor-settings.ts`; `DecorSettingsDocument` in `REV/decor/kit/decor.ts`).

### 4.2 Replacing a trait by swapping the tile's code

Plan D-38 (jwize, 2026-12-09). The settings document may name the **signature of the artifact module** the tile runs for that word (`DecorSettingsDocument.module`). What stands for a word on a tile is, in order (`REV/decor/kit/trait-code/trait-code.ts`):

1. the module the filling tile names, where it is admitted and offers an artifact for the word;
2. the artifact the package ships.

Only a signature in the hive's own bees pool, marked as an artifact module and not already running as a bee, is ever run ([code-admission.md](code-admission.md)). An unknown signature falls back to the shipped artifact. The frame is handed a hosted artifact, so changing the code or the settings on the tile repaints that one trait where it stands (`REV/decor/kit/trait-code/trait-host.ts`).

Nothing in the journal picks an artifact any other way. The scene never switches on a word.

### 4.3 The address

With the journal on a subdomain, a trait is one label further in: the cigar alone would be `cigar.cigar-journal.<host>`. The address becomes real when the tile is published (plan D-21; [deep-names.md](deep-names.md)). Whether a trait child opens alone there is not proven in any file read for this page.

---

## 5. The scene and its seams

`REV/decor/scene/journal-scene.drone.ts` is the `journal` view. It is only the order things happen in. Every part of the scene is a seam file beside it, in `REV/decor/scene/seams/`, and a package changes a part by rewriting its seam, never the drone (plan CT11).

| Seam | What the drone calls it for |
|---|---|
| `resolve.ts` | Which artifacts the tile asks for, and bringing them |
| `traits.ts` | The view's trait list, derived from the registry |
| `setting.ts` | Which room the scene stands in; the room chooser |
| `chrome.ts` | The frame around the stage, the header's mirror, and the cards shown when the scene cannot be |
| `layout.ts` | Where each artifact stands |
| `narrow.ts` | The same at phone width |
| `writing.ts` | The box a page is written in |
| `choices.ts` | The answers an aspect offers; the one path to the picker drawer and to the flavour wheel |
| `draft.ts` | Reading and keeping the entry in progress |
| `entry.ts` | The tile the scene is made for; the press that starts a new smoke |
| `lifecycle.ts` | Opening, the ways out, going back, disposing |
| `reach.ts` | Keyboard, touch and less-motion routes |
| `post-press.ts` | The stamp's press, answered |

Around the drone:

- **The word.** `REV/decor/scene/journal.queen.ts` answers `journal` and its sub-words (`REV/decor/scene/sub-words.ts`). It is wired at startup by `REV/decor/scene/word/journal-word.drone.ts`, because the scene's own bee sleeps.
- **Sleeping.** The scene's bee declares `renders = ['journal']`, so the hive loads it when the view is entered.
- **It never traps.** Waiting for the registry, a tile that asks for nothing known, a scene that cannot be drawn: each shows a designed card with the way back (`REV/decor/scene/journal-scene.drone.ts`, "Never traps"; `REV/decor/scene/chrome/chrome-states.ts`).
- **The scene is pinned to its tile.** What it reads and keeps goes by the tile it was made for. Walking to another tile makes the scene again for that tile (`REV/decor/scene/seams/entry.ts`, `at` and `watch`).

**One gap to know.** What only the scene can lend an artifact (the entry in progress, keeping, content by signature, the way into depth) is passed through `DecorStageSetup.lend` (`REV/decor/stage/decor-stage.ts`, "What it lends"). No file under `REV/decor/scene` or `REV/decor/settings` supplies it. Until one does, the stage keeps a draft of its own, and `scene.enter()`, `scene.keep()` and `scene.resource()` do nothing for an artifact in the room.

---

## 6. Two ways to lay a scene out

`REV/decor/scene/seams/layout.ts` knows two, by how the stage's camera stands (`DecorStageFraming` in `REV/decor/stage/decor-stage.ts`).

**The page.** The journal's words centred, the artifact in the `beside-header` role small to their left, the rest under the line, and what is carried down the right side with its name. This is the stage's own framing when a setting says nothing.

**The room.** Each artifact stands at its role's anchor in the setting. The first in a role keeps the anchor, a row takes a row, and what has no room waits on the shelf (`stageStandings` in `REV/decor/stage/stage-room.ts`). The camera is fitted to the room. The daylight desk is staged this way (`framing: 'room'` in `REV/decor/settings/pick/setting-rooms.ts`).

**Narrow.** On a surface that is upright, narrow or short (`isNarrow` in `REV/decor/scene/narrow/narrow-plan.ts`), the room is laid out again for a hand: the header line, the sheet under it, everything waiting in rows, the pen under or beside them. Every artifact is then given a spot instead of an anchor (`REV/decor/scene/seams/narrow.ts`).

**The header and the smoke.** The header is an artifact painted into the 3D pass, drawn before the smoke, so the plume lies over the letters (`REV/decor/artifacts/header/header-decor.ts`). Where the room paints a header, the page's own heading is clipped out of sight and the painted words are mirrored for assistive tools (`REV/decor/scene/seams/chrome.ts`, "One header").

---

## 7. The stage

`REV/decor/stage/decor-stage.ts` (plan CT2). Its opening comment is the specification. In short:

- **The room is the setting's.** The stage holds no light, air, exposure or background of its own. It is made in a setting, with that setting's rig.
- **Metres.** A setting's anchors are in metres. The world's own unit is a 128th of a metre (`WORLD_PER_METRE`, `REV/decor/stage/stage-room.ts`). An artifact keeps its own units inside its node; the cigar's are centimetres (`REV/decor/artifacts/cigar/cigar-decor.ts`).
- **Three tiers**: `low`, `mid`, `high` (`TIERS` in `REV/decor/look/journal-look.ts`; `STAGE_TIERS`).
- **One WebGL context**, its own. A lost context is got back, and every artifact is made again as it stood.
- **Hands.** A portable artifact is carried by a drag and set down on what it is let go over. Otherwise a drag turns an artifact and the wheel or a pinch brings it closer. A press that did not drag goes to the artifact.
- **Calm.** Less motion is told to every artifact, and the stage holds its own sway still. The stage follows the browser's `prefers-reduced-motion` until `calm` is set on it (`get calm` / `set calm`). The cigar's smoke holds still (`REV/decor/artifacts/cigar/cigar-smoke.ts`, "Holding still").
- **A still** (`debug.frame(at)`) is drawn from a second cast, stepped at a fixed sixtieth of a second. The same time asked twice is the same picture, byte for byte.

`REV/decor/stage/stage-on.ts` records which stage stands on a surface, so the chrome can ask whether the room paints its own header.

---

## 8. The look, the materials, the light

- **The look is one file**, `REV/decor/look/journal-look.ts`: every colour by the job it does, type, spacing, timing, material names, tier names. The default is `LOOK` (daylight); `EVENING_LOOK` is the dim one. A room's look is the base look with its overrides laid over it (`lookWith`). `journal-look.spec.ts` is the authority on contrast.
- **Eight materials**, by name: leaf, paper, wood, brass, glass, ceramic, ink, leather (`MATERIALS`; built in `REV/decor/look/materials.ts`). A material has no colour of its own: every picture is mixed from the look's tints (`MATERIAL_TINT`). Each takes the road the renderer can carry, with a plain fallback when the float colour buffer is missing (`REV/decor/look/materials.ts`, "Only what the renderer has").
- **Light belongs to the setting.** `REV/decor/look/light.ts` hangs exactly what a setting's record says, and develops the picture straight, with no curve, the same in every room.
- **Contact shadows are painted, not cast**: a soft mask in the look's shadow colour (`makeContactShadow` in `REV/decor/look/light.ts`).

The art direction, the palette's reasons and the rubric are in [journal-art-direction.md](journal-art-direction.md).

---

## 9. Words, aspects and choices

### 9.1 The scroll

The sheet you write on is the `scroll` artifact, `REV/decor/artifacts/scroll/scroll-decor.ts`: a sheet of paper between two rollers with brass ends, torn down both sides. (The characterisation specs cite this heading and "Aspects" below.)

- **The words are painted into the sheet**, so they turn and roll with it.
- **Nothing is cut off.** When a page is full the words go on to a second and a third. The page shows its number, and a ribbon turns to the next (`scroll-decor.ts`, "The words never lose a letter").
- **One text engine** breaks lines for the painted sheet and for the box typed in, so what is typed is what is painted (`REV/decor/kit/text-layout.ts`; `REV/decor/artifacts/scroll/scroll-type.ts`).
- **A press on a roller** rolls it up or lets it down. **A press on the sheet** asks to write (`DecorAsk` `write`).

The writing box is `REV/decor/scene/writing/writing-desk.ts`. The pen has no page of its own; pressed, it asks to write on the room's surface (`REV/decor/artifacts/pen/pen-decor.ts`; `REV/decor/scene/seams/writing.ts`).

### 9.2 Where the words are kept

`REV/decor/scene/seams/draft.ts` is the one way the scene reads and keeps the entry:

- **When the tile is an entry**, the words are kept into the entry's document, in the tile's `journal` slot, through the journal's one store (`REV/journal/entry/journal-store.ts`). Every keep is a new document and one commit.
- **When the tile is not an entry** (a journal written before this build), it is never made into one here. Its page is kept as before: the words are a resource, and their signature is in the `page` slot of the artifact's tile, or of the journal's tile while it has no child of that name.
- **Reading** tries the `journal` slot, then the `page` slot, then the tile's first note. Reading never rewrites.
- **Words under the pen are kept however the scene is left.**

A tile's page is not its notes: notes belong to the tile's word, and a page is one thing that is rewritten.

### 9.3 Aspects

An aspect is an artifact that tells the page something. It carries `aspect` (`DecorAspect` in `REV/decor/kit/decor.ts`): the word its line opens with, and the answers it offers.

- **The eight seals** are one maker and eight data files: `humidor`, `flavour`, `strength`, `wrapper`, `vitola`, `burn`, `draw`, `pairing` (`REV/decor/artifacts/seal/seal.drone.ts`, `REV/decor/artifacts/seal/seals/`). Each is the same wax; what tells one from another is the device pressed into it, a picture and never a letter (`REV/decor/artifacts/seal/seal-decor.ts`).
- **Other artifacts are aspects too**: the humidor, the band book, the moment, the flavour wheel, the glass, the cutter, the lighter, and the timepiece (its line is `Burn time:`; `REV/decor/artifacts/timepiece/timepiece-decor.ts`).
- **Set down on the sheet, or pressed**, an aspect's answers come up in the drawer. One chosen is written into the page's words by `writeAspect`: a new `Part: answer` line, or added after a comma to the line already there. `unwriteAspect` takes one back out (both in `REV/decor/kit/decor.ts`).
- **An aspect that names the entry** (the humidor) writes the page's first line instead (`DecorAspect.names`).
- **The answers land in the entry as answers as well as a line.** The draft seam reads the page's lines back into the document's `aspects`, by aspect word (`REV/decor/scene/seams/draft.ts`, "Keep into an entry").

### 9.4 The drawer

`REV/decor/kit/picker-panel/picker-panel.ts` is the one surface every picker opens in: a shallow wooden tray drawn out of the thing pressed, its answers dealt as paper cards, a blank card for your own words. `REV/decor/scene/seams/choices.ts` is the one code path that opens it:

- **Answers** are the tiles under the aspect's own tile first, then the ones it came with, each answer once. "Once" is by the fold, so a tile `petit-corona` and a shipped "Petit Corona" are one answer (`foldValue` in `REV/cigar/cigar-words.ts`).
- **Flavour goes to the wheel.** The seam hands the flavour word to the wheel's bee and never opens the drawer for it while a wheel is listening (`REV/wheel/flavor-wheel.drone.ts`).

So a choice is added among the hexagons, not in code: a tile under `<journal>/burn/` is offered ahead of the shipped answers.

The frame knows none of this. It only knows an artifact may be `portable` and reports where one was set down.

---

## 10. What exists

Read from the source at commit `f349fdf6a`. Section 1 of [journal-traits-and-units.md](journal-traits-and-units.md) is the same list as the reuse audit reads it. The audit was taken at commit `ef701554f`, and the two commits differ in no source file under `REV`. Where the two lists differ, read this one: it says what nothing reaches. Spec and fixture files are left out.

### 10.1 The 18 artifacts (`REV/decor/artifacts/`)

Word and role are from each `<word>.drone.ts`. "Used outside the room" was checked by searching for imports from outside the artifact's own directory.

| Directory | Word | Role | Used outside the room |
|---|---|---|---|
| `ashtray/` | `ashtray` | prop | No |
| `brand/` | `brand` | prop | No |
| `cigar/` | `cigar` | beside-header | No |
| `cutter/` | `cut` | prop | No |
| `flavour-wheel/` | `flavour` | prop | Its face is opened as an overlay by `REV/wheel/flavor-wheel.drone.ts`, which the flat page and the old form use |
| `glass/` | `pairing` | prop | No |
| `header/` | `header` | header | `header-mirror.ts` is read by `REV/decor/scene/seams/chrome.ts` |
| `humidor/` | `humidor` | prop | No |
| `lighter/` | `light` | prop | No |
| `moment/` | `moment` | prop | No |
| `pen/` | `pen` | tool | No |
| `photo/` | `photo` | frame | No |
| `ratings/` | `ratings` | prop | No |
| `scroll/` | `scroll` | surface | No |
| `seal/` | eight words (section 9.3) | seal | No |
| `sheaf/` | `sheaf` | stack | No |
| `stamp/` | `stamp` | press | Its press protocol (`stamp-press.ts`) is read by `REV/decor/scene/seams/post-press.ts` |
| `timepiece/` | `timepiece` | prop | No |

What each one is, is in [cigar-journal.md](cigar-journal.md) section 4.3.

### 10.2 The kit, the look, the stage

| Unit | What it is | Used by |
|---|---|---|
| `REV/decor/kit/decor.ts` | The contract (section 2) | Everything |
| `REV/decor/kit/scene.ts` | The scene handle | Every artifact |
| `REV/decor/kit/registry.drone.ts` | Keeps the registry; declares the `page` and `decor` slots | Everything |
| `REV/decor/kit/picker-panel/` | The drawer and its cards | `seams/choices.ts`, `settings/pick/setting-chooser.ts`, `REV/journal/flat/flat-journal-mount.ts` |
| `REV/decor/kit/text-layout.ts` | Line breaking and measuring | The sheet, the writing box, header, sheaf, stamp, photo, humidor, moment, ratings, the room card |
| `REV/decor/kit/settings/` | A tile's settings document, read and written | `seams/resolve.ts`, `seams/setting.ts`, trait code, the room chooser |
| `REV/decor/kit/trait-code/` | A trait's code by the tile's module signature | `seams/resolve.ts`, `still.ts` |
| `REV/decor/kit/canvas-texture.ts`, `lathe.ts`, `dispose.ts` | Painting to a texture; turned shapes; letting go | Most artifacts |
| `REV/decor/kit/texture-cache.ts` | A painting kept by the signature of what was painted | The band book, the photo frame, the stamp |
| `REV/decor/kit/pictures.ts` | A picture held and shown by signature | The photo frame; `REV/journal/wall/door/door-face-read.ts` |
| `REV/decor/kit/progressive.ts` | The room lit first, each thing made in turn | **Nobody.** Exported by the kit's index; no caller |
| `REV/decor/kit/still.ts` | Takes an artifact's or an entry's picture for the wall | **Nobody.** No caller outside specs |
| `REV/decor/look/journal-look.ts` | The look | Everything, the pages included |
| `REV/decor/look/materials.ts`, `light.ts` | Materials; the light rig and contact shadow | The artifacts and the settings |
| `REV/decor/stage/` | The stage (section 7) | The scene; `still.ts` |

### 10.3 The scene (`REV/decor/scene/`)

| Unit | What it is |
|---|---|
| `journal-scene.drone.ts` | The view's bee |
| `journal.queen.ts`, `sub-words.ts`, `word/journal-word.drone.ts` | The word, its sub-words, and the bee that wires them at startup |
| `seams/` | The thirteen seam files (section 5) |
| `seams/draft/` | The draft seam's own words |
| `chrome/` | The frame's style sheet and its states |
| `writing/` | The writing box laid over the sheet |
| `reach/` | Handles for the keys and touch; calm; the Escape that puts back what the keys hold |
| `narrow/narrow-plan.ts` | The room at phone width, as arithmetic |
| `scene-host.ts` | Asking the hive for a service; giving the surface a style sheet once |

`REV/decor/characterisation/` holds the specs that pinned the scene's behaviour before it was carved into seams, and the one file that names where the journal lives (`today.test.ts`).

### 10.4 The settings (`REV/decor/settings/`)

| Unit | What it is | State |
|---|---|---|
| `daylight-desk/` | The default room: a desk, a cedar box that is the shelf, two arrangements (`composed`, `set-out`) | Built. The scene asks only for `composed` |
| `evening-lounge/` | The dim room, kept whole | Built, not reached: no bee adds it to the registry |
| `pick/` | The `setting` trait: the room card, the chooser, where the choice is kept | Built, not reached: offered only once a second room is registered (`pick.drone.ts`) |

### 10.5 The pages (`REV/journal/`)

| Unit | What it is | What it reuses from the room |
|---|---|---|
| `entry/` | One smoke is one signed document: document, row, store, name, the press that makes the tile, the reader of old records | Used by everything |
| `offer/` | A lit entry is a row on Publish; the form a phone fills | Data only |
| `keep/` | Bringing phone posts home as entry tiles | Data only |
| `post/` | The page a phone posts from | Nothing from the room; the shared rail `ESS/pools/entry-parts-tray.ts` |
| `wall/` | The wall of posted entries, as a table of cards | Nothing |
| `wall/door/` | The same wall on a published door, with stills | Three helpers from the wall. Built, not reached: nothing opens it |
| `flat/` | The entry as one sheet of paper | The picker drawer and the wheel's face. Built, not reached: nothing says `journal:page` |
| `choices/` | What an answer is; shared answers read and offered | `offer/typed-offer.ts` and `offer/offer-tag.ts` have no caller |
| `circle/` | An entry shared with a room | Data only |
| `loop/` | One integration spec that proves the loop across two fixture hosts | |
| `words/` | The assembler and the gathered words; the one bee that registers translations | |
| `journal-entry.drone.ts`, `journal.service.ts`, `cigar-journal.worker.ts` | The old dark form (plan D-8). Still in the tree; left out of the package build (`hypercomb-essentials/scripts/source-filters.ts`) | Its own everything |

### 10.6 Wheel, cigar, discovery, experience

| Unit | What it is | Used by |
|---|---|---|
| `REV/wheel/flavour-starter.json`, `flavor-data.ts` | The one list: 10 families, 63 flavours | The wheel artifact, the flavour seal, the pages |
| `REV/wheel/flavor-wheel.drone.ts`, `flavor-wheel.service.ts` | Opens the wheel's face as an overlay. There is no second wheel | `seams/choices.ts`, the flat page, the old form |
| `REV/cigar/cigar-record.ts` | One cigar, one signature | The entry, the pages, the humidor, the cigar |
| `REV/cigar/cigar-words.ts` | The fold: when two words about a cigar are one word | Choices, records |
| `REV/cigar/cigar-catalog.service.ts`, `cigar-catalog.drone.ts`, `catalog-sources.ts` | Your cigars and where each came from | The humidor, the band book, the sheaf, the humidor seal, the flat page, the shared catalog, the old form |
| `REV/cigar/shared/` | The shared catalog: offer on Publish, gather when asked, an importer that only dry-runs | The gather is built, not reached: nothing says `cigars:shared-wanted` |
| `REV/discovery/match.ts` | Suggestions from cigars people really recorded | The humidor's and the band book's offers |
| `REV/experience/moment-starter.json`, `moment-words.ts` | The moment's 41 words in six groups | The moment artifact, the humidor's and the band book's offers, the phone page |

`REV/lounge/` and `REV/welcome/` are other features of the domain, not the journal. Both are left out of the package build.

### 10.7 Wave 3 files in the tree, uncommitted, on 2026-12-18

Taken from `git status` on 2026-12-18. The last look was when this page was reviewed. Wave 3 was still being built, so the list is of that moment. These files belong to units being built. They were **not read** for this page, beyond each file's opening lines for the unit it names. So every "No", "Nobody" and "not reached" above is true of commit `f349fdf6a`, and may already be answered by one of these.

Where the unit comes from: its own row in [journal-traits-and-units.md](journal-traits-and-units.md) section 6 or in plan section 9.4 names the path, or the file says the unit in its own opening lines.

| Path | Unit |
|---|---|
| `REV/decor/kit/decor.ts`, `REV/decor/kit/scene.ts`, `REV/decor/stage/decor-stage.ts`, `REV/decor/stage/stage-room.ts` (changed) | W3-R01 (seats; the contract at version 5) |
| `REV/decor/look/surfaces.ts`, `REV/decor/kit/parts/` (new) | W3-R02 (shared recipes and parts) |
| `REV/decor/look/finish/` (new) | W3-04 (the top tier's finish) |
| `REV/cigar/cigar-form.ts` (new) | W3-R06 (the cigar's one form) |
| `REV/decor/scene/seams/still.ts`, `REV/journal/entry/journal-cover.ts` (new); `REV/journal/entry/journal-store.ts`, `REV/journal/entry/entry-slot.drone.ts` (changed) | W3-R08 (stills taken; the entry store's cover) |
| `REV/cigar/catalog-view.ts` (new); `REV/decor/artifacts/seal/seals/humidor.ts`, `REV/journal/flat/flat-journal-mount.ts` (changed) | W3-R13 (one way to choose a cigar) |
| `REV/journal/choices/cigar-chooser.ts`, `cigar-offer.ts`, `house-cigars.ts`, `house-cigars.json` (new); `REV/journal/choices/words/words.json` (changed) | W3-R13. The unit's row does not name these paths; the three `.ts` files each say W3-R13 in their opening lines, `house-cigars.ts` reads the `.json`, and the new words are under `journal.choices.cigar.` |
| `REV/journal/kin/stats/` (new) | W3-06 (your own numbers, as derived caches) |
| `REV/journal/night/` (new) | W3-08 (lounge nights) |
| `REV/journal/follow/` (new) | W3-09 (follow and recommend) |
| `scripts/intel-build-revolucion-site.ts` (changed) | W3-11 (the site's doorway to the scene; code only) |

**Three lines above were already answered in that uncommitted tree.** Each was checked by one search, not by reading the unit:

- **The contract.** Sections 2, 2.5 and 12 say version 4 and no seats. In the changed `REV/decor/kit/decor.ts`, `DECOR_CONTRACT_VERSION` is 5 and its opening comment says what version 5 adds (W3-R01).
- **Stills.** Sections 10.2 and 12 say `REV/decor/kit/still.ts` has no caller. The new `REV/decor/scene/seams/still.ts` imports it, and the changed `REV/journal/entry/entry-slot.drone.ts` imports that seam (W3-R08).
- **The shared catalog's gather.** Section 10.6 says nothing says `cigars:shared-wanted`. The new `REV/cigar/catalog-view.ts` says it (`CIGARS_WANTED`; W3-R13).

The same search found the other gaps still open in that tree: nothing says `journal:page`, no file under `REV/decor/scene` or `REV/decor/settings` supplies `lend`, and `REV/decor/kit/progressive.ts` has no caller.

When a unit is committed, its row moves into the tables above, and the "No" or "Nobody" it answers is changed. This section then goes.

---

## 11. Proof

- **Specs** sit beside the code they prove. Run one file at a time from the monorepo root: `npx vitest run hypercomb-essentials/src/revolucionstyle.com/<path>/<name>.spec.ts` ([journal-builders-brief.md](journal-builders-brief.md), section 5).
- **Conformance**: `REV/decor/kit/decor-contract.spec.ts`.
- **Characterisation**: `REV/decor/characterisation/`.
- **The harness** takes stills with no hive, measures them against the rubric and lays contact sheets: `scripts/journal-harness/` (`README.md` there has the commands).
- **Fixtures**: fixture keys, two loopback hosts and a seeded hive in a fresh browser profile: `scripts/journal-fixtures/`.
- **Doctrine ratchets**: `doctrine.spec.ts` at the monorepo root.
- **Milestones**: `<repo>/.tmp/MS1/index.md` and `<repo>/.tmp/MS2/index.md` say what passed. They are ignored scratch, not in git.

---

## 12. Not done yet

At commit `f349fdf6a`. Each line names the Wave 3 unit that takes it, where one does.

- **One artifact cannot show another.** No seats in the contract (W3-R01).
- **The scene lends the artifacts nothing of the entry** (section 5). So the cigar's depth does not open, and the ratings board, the timepiece and the photo frame do not reach the entry from the room. No unit is named for it; W3-R20 is "the scene leftovers of Wave 2" (plan D-41).
- **The box holds everything too small, and nothing is dragged out to stay** (W3-R09, W3-R10). The stamp refuses a press on the shelf (`REV/decor/artifacts/stamp/stamp-decor.ts`).
- **Only one room can be stood in.** The evening lounge is held back; the terrace and the humidor room are not built (W3-02, W3-03); a room you arranged is not kept (W3-01).
- **Stills are never taken** (`REV/decor/kit/still.ts` has no caller; W3-R08). **Progressive making is never used** (`REV/decor/kit/progressive.ts` has no caller; no unit named).
- **Shared drawing is copied**: tags, cards, wax, bands, the cigar's sizes. The audit is [journal-traits-and-units.md](journal-traits-and-units.md) section 2 (W3-R02 to W3-R07, W3-R11).
- **Two artifacts are over the starting budget** as the harness counted them at Milestone 2: the cigar and the sheet (`<repo>/.tmp/MS2/index.md`, item 13; budgets in plan section 6, CT10).
- **Not measured**: a real GPU, a production build, a real phone.
- **Left out on purpose**: artifact code written by the community, sound, real label art (plan section 12).
