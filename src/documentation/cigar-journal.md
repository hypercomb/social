# The Cigar Journal

The one page that explains the journal: what it is, how you get in, what stands in the room, how an entry is kept and posted, how people find each other through it, and what is left out.

**Status, 2026-12-18.** This page describes the code on branch `journal/integration` at commit `f349fdf6a`: Waves 0, 1 and 2 of [the master plan](cigar-journal-master-plan.md). Wave 3 was being built in the same checkout while this was written. Its uncommitted files were not read, so every "not built" and "not reached" here is true of that commit and may already be answered by a Wave 3 unit. Section 9 lists what Wave 3 changes, and [journal-decor.md](journal-decor.md) section 10.7 lists the Wave 3 files that were in the tree.

**What has left the machine.** The prototype scene this build started from was pushed on 2026-12-08 as branch `claude/3d-cigar-ash-smoke-744990`, pull request 282 (plan section 14, OA-1). The plan records that request as open, its merge waiting for jwize (plan section 14, OA-6); the host was not asked whether that is still so. No commit of Waves 0 to 2 is on a remote branch this checkout knows: `git branch -r --contains f349fdf6a` answered nothing on 2026-12-18. By the plan the build makes no other outward act: each one waits for jwize (plan section 14). What is on any host was not checked, and no sentence on this page says what is live on one.

**Three words used on purpose.**

- **Built**: the code is in the tree, and a spec or a milestone run exercised it.
- **Built, not reached**: the code is in the tree, but no press, word or caller gets to it yet.
- **Not built**: there is no code.

**Paths.** Every path is from the monorepo root (`src/`).

| Short | Means |
|---|---|
| `REV` | `hypercomb-essentials/src/revolucionstyle.com` |
| `ESS` | `hypercomb-essentials/src` |
| `CORE` | `hypercomb-core/src` |

Every claim names the file it was read from. A name in backticks after a file is a symbol or a heading in that file's opening comment. A claim with only a plan reference (a section, or a decision `D-n`) is a decision, not a fact about the code.

**Companion pages.**

- [cigar-journal-master-plan.md](cigar-journal-master-plan.md): the specification, the waves, the decisions.
- [journal-decor.md](journal-decor.md): the room's code in detail, and the list of what exists.
- [journal-traits-and-units.md](journal-traits-and-units.md): the reuse audit (D-40) and the Wave 3 reuse units.
- [journal-art-direction.md](journal-art-direction.md): the look, the materials, the rubric.
- [journal-builders-brief.md](journal-builders-brief.md): how the build is run.
- [open-entry-pools.md](open-entry-pools.md): posting from a phone by a code.
- [journal-sealed-rows.md](journal-sealed-rows.md) and [journal-reserve-request.md](journal-reserve-request.md): two designs that are not built.
- [traits.md](traits.md): what a trait is.

---

## 1. What it is

The Cigar Journal is a room you open on a tile. It is the hive's `journal` view (`JOURNAL_VIEW` in `REV/decor/kit/decor.ts`; the view's bee is `REV/decor/scene/journal-scene.drone.ts`).

- **The room is light.** The default look is daylight, and the dim lounge is kept as a second look (`REV/decor/look/journal-look.ts`, opening comment). The default room is the daylight desk (`REV/decor/settings/daylight-desk/daylight-desk.ts`).
- **Everything in the room is its own artifact.** A cigar, a sheet, a pen, a seal: each carries its own shape, surfaces, motion and what a press does, and imports no other artifact (`REV/decor/kit/decor.ts`, "A decoration is its own artifact").
- **Each artifact is a trait of the journal.** The view asks for every word the artifact registry answers to. A child tile named for the word fills it (`REV/decor/scene/seams/traits.ts`, `REV/decor/scene/seams/resolve.ts`).
- **One smoke is one signed document on its own tile** (`REV/journal/entry/journal-document.ts`).
- **A new entry is for its writer alone.** It is posted only by a deliberate press (plan D-19; `REV/journal/wall/wall-read.ts`, "What never reaches the wall").
- **It exists to bring people together.** Posted entries gather on a wall, grouped by cigar (`REV/journal/wall/wall-read.ts`). Section 8 is the whole loop.
- **Every word is in 14 languages.** Each package keeps a fragment under its own `words/` directory, and one assembler gathers them (`REV/journal/words/assemble-words.mjs`, `REV/journal/words/journal-words.ts`).
- **No sound** (plan D-34). A search of `REV/decor` and `REV/journal` on 2026-12-18 found no code that plays audio.

It is one application with two doors: a section of the Revolución site, and a standalone app. Both open the same tile (plan D-5).

---

## 2. The two front doors

**One tile, never a copy.** The plan names it: top-level `cigar-journal` (plan D-5 and section 11). The build plants no tile in anyone's hive. Every run used fixture hives (`scripts/journal-fixtures/README.md`).

### 2.1 In your own hive

The word is `journal` (`REV/decor/scene/journal.queen.ts`).

| You type | What happens | Answered by |
|---|---|---|
| `/journal` | Opens or closes the scene on the tile you stand on | the queen |
| `/journal here` | Marks the tile so it opens as the journal, and makes the journal its default view | the queen |
| `/journal unmark` | Takes that mark off | the queen |
| `/journal off` | Back to the hexagons | the queen |
| `/journal new` | Starts a new smoke in the journal you stand in, and opens it | the queen, through `REV/decor/scene/seams/entry.ts` |
| `/journal posts` | Opens the pools' "Collect from phones" card with the journal's form | the queen says `ENTRY_POSTS_WANTED` (`ESS/pools/open-entries-forms.ts`) |
| `/journal wall` | Opens the wall | `REV/journal/wall/journal-wall.drone.ts` |

The list of sub-words is `JOURNAL_SUB_WORDS` in `REV/decor/scene/sub-words.ts`. Each is a thin emitter: the queen says `journal:<word>` and its owner answers once.

Three things to know:

- **The word is still a prototype.** `slashPrototype = true` in `REV/decor/scene/journal.queen.ts` hides it until the workshop shelf is opened (plan D-22).
- **The mark is `visual:journal:scene`** (`JOURNAL_KIND` in `REV/decor/kit/decor.ts`). On a hive that keeps an on-list, the queen lights it once as a cohort, so the journal does not arrive dark (`seedCohortOn`, called in `REV/decor/scene/journal.queen.ts`).
- **`journal page` is built, not reached.** The flat journal's bee wakes on `journal:page` (`REV/journal/flat/flat-journal.drone.ts`). But `page` is not in `JOURNAL_SUB_WORDS`, and no other source file says that effect.

### 2.2 As the Journal section of Revolución

- **A link on the site hands over to the view.** When a site link points at a tile that opens as a view, the site view asks for that view the way a tile's icon does (`view:open-for-tile`), and remembers the page it was pressed on (`ESS/presentation/tiles/site-view.drone.ts`, `#handTo`; package W1-17).
- **Leaving lands back on the page** (`REV/decor/scene/seams/lifecycle.ts`, "How the scene is opened", the first way in).
- **The wall is the section's face for a visitor.** It is built for a published door: it reads only the door's own zone, and each card shows a still when the row carries one (`REV/journal/wall/door/door-face.ts`, `door-face-read.ts`). **Built, not reached**: nothing outside `REV/journal/wall/door/` opens it yet. That is Wave 3's W3-10.
- **The site's own page.** The generated site has its page at `/revolucion/journal` (`scripts/intel-build-revolucion-site.ts`). Pointing it at the scene through a doorway link is Wave 3's W3-11. On 2026-12-18 that script held an uncommitted change that adds the doorway (`JOURNAL_DOOR`). It is code only; running the script is jwize's (plan OA-12).

### 2.3 As a standalone app

- **A published door whose root opens as the journal.** The page is the site. There is nothing behind it, so at the door's root the scene offers no way out, and below the root, back steps up toward it (`REV/decor/scene/seams/lifecycle.ts`, the fourth way in).
- **A managed door.** When the card tile carries a default view, that view is the door's face (`ESS/sharing/site-manage.view.ts`, "The card tile's own face"; package W2-27).
- **The minimal host has view modes.** The view-mode service moved into the runtime (`hypercomb-runtime/src/view-mode.ts`). `journal` is one of its whole-surface modes, and the minimal host imports it (`hypercomb-shim/src/main.ts`). The shared shell re-exports it (`hypercomb-shared/core/view-mode.service.ts`). This is app code: a door can open the journal only after a minimal-host deploy (plan D-10, OA-8).
- **The address.** `cigar-journal.<host>` becomes real when the tile is published, by the deep-names rule (plan D-21; [deep-names.md](deep-names.md)). Not proven in any file read for this page: whether a trait child such as `cigar.cigar-journal.<host>` opens alone there.

### 2.4 From a phone

A phone that opens the leader's page with a post code gets the journal's post page. Its bee sleeps until the shell announces the code (`entries:code`), and it draws nothing for a code that is not the journal's (`REV/journal/post/journal-post.drone.ts`). No mobile app is part of this (plan D-15).

---

## 3. The room

### 3.1 What you see

The journal opens in the daylight desk, in jwize's composition: the header centred, the small cigar to its left with its smoke crossing the header, the sheet below, the pen in its tray, and every other object waiting in a box at the foot of the page (`REV/decor/scene/seams/setting.ts`, opening comment; plan D-1, D-27).

- **The composition is data.** The desk's `composed` arrangement sets out four roles: `header`, `beside-header`, `surface`, `tool`. Everything else waits on the shelf (`COMPOSED` in `REV/decor/settings/daylight-desk/daylight-desk.ts`).
- **A full desk exists too.** The `set-out` arrangement stands every role at its own place (`SET_OUT`, same file). The scene only ever asks for the default (`DESK_ARRANGEMENT_DEFAULT`, used in `REV/decor/settings/pick/setting-rooms.ts`).
- **The smoke crosses the header.** The header is painted into the 3D pass and is always drawn before the smoke (`REV/decor/artifacts/header/header-decor.ts`, "The smoke crosses it"). The same words are mirrored in the page for assistive tools (`REV/decor/artifacts/header/header-mirror.ts`; `REV/decor/scene/seams/chrome.ts`, "One header").
- **The page is bare on purpose.** No hint line, no panel (`REV/decor/scene/seams/chrome.ts`, quoting jwize, 2026-12-05).

### 3.2 What a hand does

| Gesture | Meaning | Where |
|---|---|---|
| Press | Use the object. A press that did not drag goes to the artifact it landed on | `REV/decor/stage/decor-stage.ts`, "Hands" |
| Drag a portable thing | It is carried, and set down on whatever it is let go over | same |
| Set an aspect down on the sheet | Its answers are offered in a drawer beside the sheet. One chosen is written into the entry | `REV/decor/scene/seams/choices.ts` |
| Press the sheet | A writing box opens over it, set in the sheet's own lines | `REV/decor/scene/writing/writing-desk.ts`; `REV/decor/artifacts/scroll/scroll-decor.ts`, "The box is set as the sheet is" |
| Back or Escape | One level back. The scene is left only from the level it was entered at | `REV/decor/scene/seams/lifecycle.ts` |

- **Every press has a route with no pointer.** The reach layer lays a handle over each thing, for the keys and for touch, and each press it makes is the stage's own (`REV/decor/scene/seams/reach.ts`, `REV/decor/scene/reach/reach-layer.ts`).
- **Less motion.** The stage holds every sway still and tells each artifact, so the cigar's smoke holds still (`REV/decor/stage/decor-stage.ts`, "Calm").
- **At phone width** the room is laid out again for a hand: the header line, the sheet under it, everything waiting in rows under the sheet. Each thing is given a spot meant to be at least a finger's reach across, and its handle is laid over that spot (`REV/decor/scene/seams/narrow.ts`; `TOUCH_MIN_REM` in `REV/decor/scene/narrow/narrow-plan.ts`). Measured at 375x812 at Milestone 2, with the desk set out, each waiting thing was 48 px on its longer side and as little as 28 px on its shorter: the stamp stood 28 by 48 (`<repo>/.tmp/MS2/index.md`, the artifact sheet's table). Section 3.4 says what that did to the stamp.

### 3.3 It never traps

Loading, waiting for its parts, unable to draw: each state is a designed card with what is missing, a way to try again and the way back (`REV/decor/scene/seams/chrome.ts`, `REV/decor/scene/chrome/chrome-states.ts`). A lost WebGL context is got back. One lost again and again is given up on, and the hive returns to the hexagons (`REV/decor/stage/decor-stage.ts`, "A lost context"; `REV/decor/scene/journal-scene.drone.ts`, "Never traps").

### 3.4 What is wrong with the room today

Milestone 2 ran the acceptance script on fixture hives. Its sheet is in the ignored scratch folder (`<repo>/.tmp/MS2/index.md`, not in git). The sixty-second script passed 4 of its 7 steps. Four of its findings about the room are confirmed in the source:

- **Things in the box are too small to use.** The box shrinks everything once more than it was sized for wait in it (`fittedRows` in `REV/decor/settings/daylight-desk/daylight-desk.ts`).
- **The stamp cannot be worked in the default room.** At desk width it waits on the shelf, where it names no act and answers no press (`REV/decor/artifacts/stamp/stamp-decor.ts`: `if (shelf) return list` in `acts`, and `if (shelf || !pressed) return` in `tap`). At phone width it is not on the shelf, and a tap turns its card up. But at 375x812 the card was drawn about 28 px wide and could not be read, and its three reach tokens, about 9 px across, lay under the stamp's own touch pad, so a tap on one turned the card down again (`<repo>/.tmp/MS2/index.md`, "What fell short", item 3).
- **Nothing moves a thing from the shelf to its own place.** The only arrangement asked for is the default (`REV/decor/settings/pick/setting-rooms.ts`).
- **The scene lends the artifacts nothing of the entry.** What only the scene can lend (the entry in progress, keeping, content by signature, the way into depth) goes through `DecorStageSetup.lend` (`REV/decor/stage/decor-stage.ts`, "What it lends"). No file under `REV/decor/scene` or `REV/decor/settings` supplies it, so the stage keeps a draft of its own (same comment). An artifact that reads and writes through that draft (the ratings board, the timepiece, the photo frame, the cigar's chosen cigar) therefore does not reach the entry on the tile. Milestone 2 saw the result: pressing the cigar opens no picker, and no entry made in the room carried a cigar record. The seals do reach the entry, because the scene itself writes their answers through the draft seam (`REV/decor/scene/seams/draft.ts`).

Wave 3 answers these with holders (a seal box, a tools tray, a drawer), the stamp set out, and seats: [journal-traits-and-units.md](journal-traits-and-units.md) section 5, Option A; plan D-41.

---

## 4. The artifacts and their tiles

### 4.1 What an artifact is

One module per artifact, in its own directory under `REV/decor/artifacts/<word>/`. The rules are the contract, `REV/decor/kit/decor.ts` (version 4, `DECOR_CONTRACT_VERSION`):

- **A word and a role.** The role says where it belongs in a room: `header`, `beside-header`, `surface`, `tool`, `seal`, `prop`, `stack`, `press`, `frame` (`DECOR_ROLES`). A room has an anchor for every role and for the shelf, so no room is edited when an artifact arrives.
- **Props.** `make(context, props)` and `set(props)`: the one cigar artifact shows a particular cigar without being made again.
- **It registers through one small bee.** `<word>.drone.ts` offers the word, the role and a loader to the registry. The artifact's code is imported only when the word is wanted (`REV/decor/artifacts/cigar/cigar.drone.ts` is the model).
- **It imports no renderer.** The 3D library is lent to it (`DecorContext`).
- **It passes conformance** through its own fixtures (`conformDecor`; `REV/decor/kit/decor-contract.spec.ts`).

### 4.2 Its tile

Each artifact is a trait of the journal, so a child tile named for the word fills it ([traits.md](traits.md); `REV/decor/scene/seams/resolve.ts`). That tile carries two things:

- **Its own settings.** A settings document, typed fields only, kept as a resource. The tile's `decor` slot holds its signature. Every change is a new document and a commit (`REV/decor/kit/settings/decor-settings.ts`; `DECOR_SETTINGS_SLOT` in `REV/decor/kit/decor.ts`).
- **Its own code, by signature.** The settings document may name the signature of the artifact module the tile runs. That module then stands in place of the shipped artifact. Swapping the signature swaps the artifact (plan D-38; `REV/decor/kit/trait-code/trait-code.ts`, `REV/decor/kit/trait-code/trait-host.ts`). Only code already admitted to the hive's own bees pool runs. Anything else falls back to the shipped artifact ([code-admission.md](code-admission.md)).

A tile whose own name is an artifact's word shows that artifact alone (`decorWords` in `REV/decor/kit/decor.ts`).

### 4.3 The eighteen

All are in `REV/decor/artifacts/`. Words and roles are read from each directory's `<word>.drone.ts`. What each is, is from the opening comment of its `<word>-decor.ts`. The last column is what the artifact is made to tell the entry; section 3.4 says which of them cannot reach the entry from the room yet.

| Artifact | Word | Role | What it is | What it tells the entry |
|---|---|---|---|---|
| Header | `header` | header | The entry's title and day, painted so the smoke crosses it | Nothing. It shows the tile's title |
| Cigar | `cigar` | beside-header | The lit cigar: leaf, two house bands, ember, ash, smoke. A press draws on it or knocks the ash | Nothing. It shows the cigar the entry names (`cigar/cigar-chosen.ts`) |
| Sheet | `scroll` | surface | Paper between two rollers. Words are painted into it, and go on to a second page, never cut | The words |
| Pen | `pen` | tool | A fountain pen on a leather tray. Pressed, it asks to write | Nothing of its own |
| Seals | `humidor`, `flavour`, `strength`, `wrapper`, `vitola`, `burn`, `draw`, `pairing` | seal | Eight wax seals, one per aspect (`seal/seal.drone.ts`) | That aspect's answers |
| Humidor | `humidor` | prop | A cedar-lined chest with a to-scale vitola chart in its lid: the cigar picker | Which cigar |
| Band book | `brand` | prop | A leather pad of flattened bands: the makers people wrote about. No maker is shipped | The maker |
| Moment | `moment` | prop | A stack of cards: where, when, with whom, over what | The moment |
| Flavour wheel | `flavour` | prop | A paper volvelle on a brass rivet | The flavours |
| Glass | `pairing` | prop | What was had with the cigar | The pairing |
| Cutter | `cut` | prop | A double-guillotine cutter | How it was cut |
| Lighter | `light` | prop | A brass pocket lighter | How it was lit |
| Ashtray | `ashtray` | prop | A glazed dish with rests | Nothing |
| Ratings | `ratings` | prop | A pegging board, one row of five holes for each mark | Marks, 1 to 5 |
| Timepiece | `timepiece` | prop | A brass stopwatch | Minutes burned |
| Photo | `photo` | frame | A desk frame and its print | Pictures, by signature |
| Sheaf | `sheaf` | stack | Earlier sheets, stacked and pinned | Nothing. It reads earlier entries |
| Stamp | `stamp` | press | A desk seal, a stick of wax and a card: the press that posts | Nothing. It posts (section 7) |

Three notes on the table:

- **A dedicated artifact stands in place of the seal of the same word.** The humidor, the wheel and the glass each register a word a seal also answers. The registry stands the dedicated one and the seal waits behind it. The seal is not edited (`DecorRegistry` in `REV/decor/kit/decor.ts`, `superseded`).
- **The flavour wheel is one wheel.** The artifact keeps no list of its own. Its wedges are the list in `REV/wheel/flavour-starter.json` (10 families, 63 flavours), and a press opens the wheel's own bee (`REV/decor/artifacts/flavour-wheel/flavour-wheel-decor.ts`, `REV/wheel/flavor-wheel.drone.ts`).
- **Each artifact is used in the room only.** The flat page, the wall, the door and the phone page draw their own stand-ins. The reuse audit lists every copy ([journal-traits-and-units.md](journal-traits-and-units.md), section 2). Wave 3's reuse units remove them (plan D-40, D-41).

One more thing has a word: the room card, `setting` (section 5).

### 4.4 Choosing an answer

Every picker opens the same drawer: a wooden tray drawn out beside the thing pressed, its answers dealt as paper cards, with a blank card for your own words (`REV/decor/kit/picker-panel/picker-panel.ts`). The one code path that offers an aspect's answers is `REV/decor/scene/seams/choices.ts`.

What an answer is, is fixed once (`REV/journal/choices/choice-list.ts`):

- A starter value has a stable id. Its label comes from the catalogs.
- Anything else is kept as typed.
- Two answers are one when their folds are equal, so "Petit Corona" and "petit-corona" are one value (`foldValue` in `REV/cigar/cigar-words.ts`).

Starter lists are data files beside the artifact that offers them. Three examples: `REV/decor/artifacts/seal/seals/burn-starter.json`, `REV/decor/artifacts/cutter/cut-starter.json`, `REV/experience/moment-starter.json` (41 words in six groups).

---

## 5. The settings

A setting is a room: its light, ground, exposure, an anchor for every role and the shelf, its look, and its own traits (`DecorSetting` in `REV/decor/kit/decor.ts`; its conformance is `conformSetting`). Light belongs to the setting, never to the stage (`REV/decor/look/light.ts`; `REV/decor/stage/decor-stage.ts`, "The room is the setting's").

| Setting | State | Where |
|---|---|---|
| Daylight desk | **Built**, the default. One key light from the upper left, a warm fill, a faint rim. Exposure is tuned on the blank sheet | `REV/decor/settings/daylight-desk/` |
| Evening lounge | **Built, not reached.** The dim room, kept whole as a setting. No bee adds it to the registry, so no journal can stand in it | `REV/decor/settings/evening-lounge/rig.ts`; held back in `REV/decor/settings/pick/pick.drone.ts` |
| Setting chooser | **Built, not reached.** A room card stands in the room and, pressed, deals every room as a card in the shared drawer. It is offered only once a second room is registered, and none is | `REV/decor/settings/pick/` |
| Terrace, humidor room | **Not built.** Wave 3: W3-02, W3-03 | plan section 9.4 |
| Kept and arranged settings | **Not built.** Wave 3: W3-01 | plan section 9.4 |

Why the lounge is held back is written in `REV/decor/settings/pick/pick.drone.ts`: the scene must lend every artifact the room's look, and must be made again when a room is chosen. When both hold, adding the lounge is one line in that bee.

The room a journal stands in is the journal's `setting` trait, kept on the tile that fills it (`REV/decor/settings/pick/setting-choice.ts`). A journal that keeps none stands in the daylight desk (`REV/decor/scene/seams/setting.ts`).

---

## 6. An entry

**One smoke is one JSON document with one signature** (`REV/journal/entry/journal-document.ts`):

```
{ "journal": 1, when, cigar?, setting?, words?, aspects?, ratings?, minutes?, photos?, salt }
```

- **Anything that can be shared is a signature**, never inline: the cigar's record, the words, every picture.
- **The salt** is 16 random bytes. Without it, anyone who saw a private entry's signature could rebuild the entry by guessing.
- **The entry lives on its own tile.** The tile's layer names the document in its `journal` slot. A change is a new document and one commit, so every version is in the tile's history (`REV/journal/entry/journal-store.ts`, `REV/journal/entry/entry-slot.drone.ts`).
- **The tile's name is an address nobody else mints**: the cigar's slug, the day, and six hex of the entry's first signature, for example `padron-1964-anniversary-2026-12-09-3f9a1c`. The human title is the tile's `title` decoration (`REV/journal/entry/entry-name.ts`, `REV/journal/entry/entry-create.ts`; plan D-4).
- **Old pages are read, never rewritten.** A journal written before this build keeps its words in the `page` slot or in the tile's first note. The store reads those as a fallback (`REV/journal/entry/journal-store.ts`, "Read"; plan D-3).
- **The old `journal:entries` records** are read only when asked (`REV/journal/entry/legacy-entries.ts`; plan D-35). **Built, not reached**: no source file calls the store's `legacy()` yet.

**One cigar is one signature** (`REV/cigar/cigar-record.ts`). A cigar's record is five folded words (brand, line, vitola, wrapper, origin) with no salt. Two people who wrote about the same cigar name the same signature. That is the join behind "others who smoked this".

**The same entry as a plain page.** The flat journal shows an entry as one sheet of paper, for a screen reader, a low tier or a shell with no WebGL. It reads and keeps through the same store (`REV/journal/flat/flat-journal-mount.ts`). It is built, not reached (section 2.1).

---

## 7. Posting and the wall

### 7.1 The stamp

The stamp is the press that posts (`REV/decor/artifacts/stamp/stamp-decor.ts`). Pressed, its card turns up and asks who can read this. It holds three tokens, one per reach (`STAMP_REACHES` in `REV/decor/artifacts/stamp/stamp-press.ts`):

| Reach | Who can read it | How |
|---|---|---|
| Only me | The writer | Nothing is sent. Every stamp starts here |
| A room circle | Those who hold the room's secret | The room's own entries, asked under the journal's table (`REV/journal/circle/journal-circle.ts`, on `ESS/pools/room-entries.ts`) |
| Published | Anyone who reads the writer's host. The card says "public" where the journal is also in a community | The entry tile is lit and every lit pool is published. The journal's row lands in `journal:entry` on the writer's own host (`REV/journal/offer/journal-offer.ts`, on `ESS/pools/pool-contributions.ts`) |

The stamp only asks, on the effect bus. One seam answers (`REV/decor/scene/seams/post-press.ts`, "The reaches"). Its rules:

- A press never leaves an entry readable wider than the reach pressed.
- Taking back returns the entry to only me.
- Whether the post went is whether the journal's own pool went.

Sealing an entry to named keys is designed and not built ([journal-sealed-rows.md](journal-sealed-rows.md); plan D-30).

**Two warnings from Milestone 2** (`<repo>/.tmp/MS2/index.md`, "What fell short", items 1 and 3):

- A participant cannot work the stamp in the room yet (section 3.4). Every post in the milestone runs was made by saying the stamp's message on the bus.
- A first post to the worker fixture host often answered "not posted", and in three of four such cases the host held the row anyway. Until that is fixed in `REV/decor/scene/seams/post-press.ts`, "only me" cannot be promised after a failed press.

### 7.2 What is posted

A row, at most 2 KB (`REV/journal/entry/journal-row.ts`):

```
{ "journal:entry": 1, name, journal, cover? }
```

`journal` is the entry document's signature. `cover` is a picture's. The table is `journal:entry`. It is never the old `journal:entries`, which is one participant's private list (same file, "Never the old `journal:entries`"). Both meanings are seeded in `CORE/core/pool-registry.ts` and `CORE/core/pool-kinds.ts`.

### 7.3 Posting from a phone

A leader opens the journal for posts (`journal posts`) and shows a code. A phone that scans it posts a words-only entry with no account (`REV/journal/post/journal-post.drone.ts`, `journal-post-page.ts`, `journal-post-entry.ts`). What the phone is asked to fill is the journal's form (`REV/journal/offer/journal-form.ts`), handed to the pools by `REV/journal/offer/journal-offer.drone.ts`. The limits are the open entry pool's: words only, 4,096 bytes a post ([open-entry-pools.md](open-entry-pools.md); `REV/journal/post/journal-post-entry.ts`, "The room").

The host drops phone posts thirty days after the pool closes. Before then the leader presses "Bring them", and each post becomes an entry tile under its maker's signature (`REV/journal/keep/journal-keep.ts`).

The phone page itself was walked in a browser: a fresh Playwright Chromium at 375x812 against a stub host (empty, parts added, over the cap, posted, the room read back), and a spec runs the same page against the real worker (`scripts/journal-post-harness/README.md`). Not run in a browser at Milestone 2: the whole path, a code shown by a leader and scanned on a published visitor page (`<repo>/.tmp/MS2/index.md`, "What fell short", item 8). The protocol half of that path is proven by `REV/journal/loop/journal-loop.hosts.integration.spec.ts`.

### 7.4 The wall

The wall is a reader. It is the union of `journal:entry` rows from the sources the participant chose (`REV/journal/wall/wall-read.ts`):

- **Offered**: each followed domain that is switched on, read through `ESS/pools/offered-pool.ts`.
- **Posted**: each pool this device opened for posts.

It never looks at the participant's own tiles. A row is on the wall only because its writer put it there.

It is drawn as a table of paper cards, not a grid. The cards of one cigar lie in a pile under that cigar's band. A card lifts under the pointer and turns over when pressed. An empty table is one blank card inviting the first entry (`REV/journal/wall/wall-view.ts`, `REV/journal/wall/wall-mount.ts`).

Keeping it clean: a source is switched off on the domain shelf, and the leader of a pool can lay a row face down for every reader (`REV/journal/wall/wall-mount.ts`, on `setEntryHidden` in `ESS/pools/open-entries-flows.ts`).

Two things the wall does not do yet:

- **Cards carry words, not pictures.** The code that takes an artifact's or an entry's picture exists (`REV/decor/kit/still.ts`) and has no caller outside specs. Wave 3's W3-R08 wires it.
- **It is opened only by its word.** After a post, the room should lay a small pile of wall cards for the same cigar (`REV/decor/scene/seams/post-press.ts`). Milestone 2 found that no entry made in the room carried a cigar record, so no pile appeared and the wall put every entry in one pile.

---

## 8. The community loop

Each step rests on something the hive already had. The first column is the plan's (section 10).

| Step | What happens | State | Where |
|---|---|---|---|
| Write | An entry is a signed document on its own tile | Built | `REV/journal/entry/` |
| Post | The stamp offers the entry's row to your public | Built. Not workable by hand in the room yet (sections 3.4, 7.1) | `REV/decor/scene/seams/post-press.ts`, `REV/journal/offer/` |
| Post by phone | A scan, a few words, no account | Built. The page was walked in a browser against a stub host (`scripts/journal-post-harness/`). The whole path, a leader's code on a published page, was not run in a browser at Milestone 2 (section 7.3) | `REV/journal/post/`, `ESS/pools/open-entries.ts` |
| Bring home | Phone posts become entry tiles | Built | `REV/journal/keep/journal-keep.ts` |
| Gather | The wall reads everyone's rows | Built | `REV/journal/wall/wall-read.ts` |
| Keep it clean | Switch a source off; hide a row | Built | `REV/journal/wall/wall-mount.ts` |
| Join | "Others who smoked this" | Built in the reader. At Milestone 2 no entry made in the room carried a cigar record | `REV/cigar/cigar-record.ts`, `REV/journal/wall/wall-read.ts` |
| Flow back | Your answer becomes everyone's canned answer | Reader and offerer built. Only the moment picker reads others' answers. The tag that offers a typed answer has no caller | `REV/journal/choices/shared-choices.ts`, `offer-choice.ts`, `offer/typed-offer.ts`; `REV/decor/artifacts/moment/moment-offer.ts` |
| A shared cigar catalog | The cigar each lit entry names is offered on Publish. Others' are gathered when asked | Offer built. Gathering is built, not reached: the bee answers `cigars:shared-wanted`, and no source file says it | `REV/cigar/shared/cigar-shared.drone.ts` |
| A room circle | An entry for those who hold a room's secret | Built | `REV/journal/circle/journal-circle.ts` |
| Suggestions | Cigars people really recorded, ranked by what their writers said | Built. Used by the humidor and the band book only | `REV/discovery/match.ts` |
| Find your kind | People whose flavours and moments match yours | Not built. Wave 3: W3-07 | plan section 9.4 |
| Follow and recommend | A signed interest on an entry or a writer | Not built. Wave 3: W3-09 | plan section 9.4 |
| Meet | A lounge night with a room and its code | Not built. Wave 3: W3-08 | plan section 9.4 |

---

## 9. What Wave 3 changes

Wave 3 is the plan's section 9.4 plus the reuse units of [journal-traits-and-units.md](journal-traits-and-units.md) section 6 (plan D-41). It was in flight on 2026-12-18. Each line is something this page calls "not built" or "not reached".

| This page says | The unit that changes it |
|---|---|
| The box holds everything too small; the stamp cannot be pressed | W3-R09 (holders: box, tray, drawer), W3-R10 (the room arranged, the stamp set out) |
| One artifact cannot show another | W3-R01 (seats; the contract grows to version 5, optional members only) |
| Stills are never taken; wall cards carry words | W3-R08 |
| The door is the wall written again | W3-R12 |
| The cigar is drawn three times, from two size tables | W3-R06, W3-R11 |
| Tags, cards, wax and bands are each built several times | W3-R02 to W3-R05, W3-R07 |
| The flat page draws its own everything | W3-R13 to W3-R17 |
| The scene lends nothing of the entry; `journal page` is not reached | Not assigned by name. W3-R20 is "the scene leftovers of Wave 2" (plan D-41), and the plan does not list what it covers |
| No terrace, no humidor room, no kept settings | W3-01 to W3-03, W3-05 |
| No kindred, lounge nights, follow | W3-07 to W3-09 |
| The wall on a door is not opened | W3-10 |
| The site's page does not open the scene | W3-11 (code only) |
| The old dark form is still in the tree | W3-14, only on jwize's yes (plan D-8) |
| Only the journal's directories are in the package | W3-15 |

When a unit lands, the line it changes on this page should be changed with it. [journal-decor.md](journal-decor.md) section 10.7 names three lines the uncommitted tree had already answered on 2026-12-18.

---

## 10. What is left out

Decided, not forgotten (plan section 12).

- Payment, checkout, shipping.
- A real Revolución inventory and prices. Suggestions come only from cigars people recorded (`REV/discovery/match.ts`). The catalog importer reads an export and says what it would import. It writes nothing (`REV/cigar/shared/catalog-import.ts`; plan D-31).
- Real brand label art. The band book draws no real label (`REV/decor/artifacts/brand/brand-decor.ts`).
- Artifact code written by the community. A tile may name a module only by a signature already admitted to the hive (section 4.2).
- Entries sealed to named keys: designed only ([journal-sealed-rows.md](journal-sealed-rows.md)).
- A reserve request: designed only ([journal-reserve-request.md](journal-reserve-request.md)).
- Rewards. Sound. A mobile app. Any change to the lounge.
- The parked sticker sidebar and the step-in language (plan section 12).
- QR enrolment, sub-hosting and megabyte allowances: Track H, released separately (plan section 9.6). The journal waits for none of it.

**Still in the tree, on purpose.** The old dark form (`REV/journal/journal-entry.drone.ts`, `REV/journal/journal.service.ts`, `REV/journal/cigar-journal.worker.ts`) stays until jwize says to remove it (plan D-8). The package build leaves it out (`EXCLUDED_PATHS` in `hypercomb-essentials/scripts/source-filters.ts`).

---

## 11. How it loads, ships and is proven

**Loading.**

- The scene's bee sleeps until the view is entered (`renders = ['journal']` in `REV/decor/scene/journal-scene.drone.ts`).
- The word and the view are wired at startup by a small bee (`REV/decor/scene/word/journal-word.drone.ts`).
- The registry and the two layer slots are kept by a bee that stays awake (`REV/decor/kit/registry.drone.ts`).
- Each artifact's bee is small and imports the artifact only when asked. A hive that never opens the journal loads none of the artifact code (`REV/decor/artifacts/cigar/cigar.drone.ts`, opening comment).
- The wall, the flat page and the phone page each sleep until their own effect (`wakesOn` in `REV/journal/wall/journal-wall.drone.ts`, `REV/journal/flat/flat-journal.drone.ts`, `REV/journal/post/journal-post.drone.ts`).

**Shipping.** Six of the domain's directories are in the package, built as atomic modules: `cigar`, `decor`, `discovery`, `experience`, `journal`, `wheel` (`hypercomb-essentials/atomized-roots.json`; package W1-31). Left out: the old form's three files, `lounge` and `welcome` (`EXCLUDED_PATHS`, as above). The build published no package revision: that is an outward act and waits for jwize (plan section 14, OA-10). What any host carries was not checked.

**Pools.** Four meanings are seeded in core: `journal:entry`, `journal:setting`, `cigars:record`, and `journal:derived` for recomputable caches (`CORE/core/pool-registry.ts`, `CORE/core/pool-kinds.ts`).

**Proof.**

- Each package has its own specs beside its code.
- `scripts/journal-harness/` takes stills of the scene with no hive and measures them against the rubric (`scripts/journal-harness/README.md`). Stills come from the stage's own hook, `stage.debug.frame(at)`. It draws a second cast, and the same time asked twice is the same picture (`REV/decor/stage/decor-stage.ts`, "A still").
- `scripts/journal-fixtures/` gives fixture keys, two fixture hosts on loopback, and a seeded hive in a fresh browser profile (`scripts/journal-fixtures/README.md`).
- `scripts/journal-post-harness/` proves the phone page against a stub host (`scripts/journal-post-harness/README.md`).
- Milestone sheets say what passed: `<repo>/.tmp/MS1/index.md` and `<repo>/.tmp/MS2/index.md`. They are ignored scratch, sent to jwize as files (plan D-37).

**Not measured anywhere yet:** a real GPU, a production build, a real phone (`<repo>/.tmp/MS2/index.md`, "Gates").
