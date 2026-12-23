# Cigar Journal: traits and units of work

This document serves decision D-40 of [the master plan](cigar-journal-master-plan.md) (jwize, 2026-12-18): "I meant we should use our artifacts in multiple places. If they are different we can make another. But the goal is reuse anything and everything. We should detail and break out new traits and units of work."

It is an audit of what Waves 0 to 2 built, read from the source on `journal/integration`, and a list of the work that follows from it. Nothing was run; every claim is from reading files. No code was changed.

Paths are written from `REV` = `hypercomb-essentials/src/revolucionstyle.com`. Line numbers are as of commit `ef701554f`. Spec and test files are left out.

Three earlier rulings frame every proposal here:

- **Rich interaction, never work-looking UX.** Handled objects, drawers, fans of cards; no forms.
- **A trait is replaced by swapping the tile's code (D-38).** Every artifact is its own module, and none imports another.
- **Atomic units, broken apart** (`CLAUDE.md`, [the artifact paradigm](website-artifact-paradigm.md)). Each part is an artifact in its own right; relations are marks the members wear, never a parent that holds them.

## The short version

- **The 18 artifacts are used in one place each: the room.** The flat page, the wall, the door and the phone's post page mount none of them. Each draws its own stand-ins. The code that takes an artifact's picture for the wall (`REV/decor/kit/still.ts`) has no caller.
- **The picker drawer is the one thing already reused well.** Humidor, brand, moment, the room chooser and the flat page all open the same drawer and the same cards.
- **The look is honoured almost everywhere.** No file outside `REV/decor/look` hardcodes a colour, except the old dark form. What is repeated is recipes (how paper, wood grain, a brass head, a wax drop or a ruled line is painted), not colours.
- **The biggest single copy is the door, which is the wall written again.** Roughly 250 lines of constants, style and card building.
- **The cigar is drawn three times and its sizes are kept twice, and the two tables disagree.**
- **One artifact cannot show another, and the contract has no way to ask.** The ashtray says so in its own header. This is the root of most private copies, and of the room's arrangement problem.

---

## 1. What exists

### 1.1 The 18 artifacts (`REV/decor/artifacts/*`)

Every one reaches the room through the registry and is used **in the room only** today, unless a note says otherwise.

| Artifact | Word | Role | What it is | Used outside the room |
|---|---|---|---|---|
| ashtray | `ashtray` | prop | A ceramic dish; says where a cigar would rest in it but draws none | No |
| brand | `brand` | prop, aspect | A band book: the maker's picker, with flattened bands | No |
| cigar | `cigar` | beside-header | The lit cigar: leaf, two house bands, ember, ash, smoke | No |
| cutter | `cut` | prop, aspect | A guillotine cutter; says how the cap was cut | No |
| flavour-wheel | `flavour` | prop, aspect | A paper volvelle and its fan of flavour tags | Its face is lifted by `REV/wheel/flavor-wheel.drone.ts` 44, 220, which the flat page and the old form open |
| glass | `pairing` | prop, aspect | The glass: what was had with the cigar | No |
| header | `header` | header | The entry's title and day | `header-mirror.ts` is read by `REV/decor/scene/seams/chrome.ts` 42 |
| humidor | `humidor` | prop, aspect | A cedar box of cigars with a to-scale vitola chart in its lid: the cigar picker | No |
| lighter | `light` | prop, aspect | The lighter; says how it was lit | No |
| moment | `moment` | prop, aspect | A deck of cards: where, when, with whom | No |
| pen | `pen` | tool | A fountain pen on a leather tray; pressing it starts writing | No |
| photo | `photo` | frame | A picture frame and its waiting print | No |
| ratings | `ratings` | prop | A wooden board with four marks you set | No |
| scroll | `scroll` | surface | The sheet you write on | No |
| seal | eight words | seal, aspect | Eight wax seals, one per aspect: `humidor`, `flavour`, `strength`, `wrapper`, `vitola`, `burn`, `draw`, `pairing` (`seal.drone.ts` 23-32) | No |
| sheaf | `sheaf` | stack | Earlier sheets, stacked, with a count slip | No |
| stamp | `stamp` | press | The press that posts, with its reach card | Its types are read by `REV/decor/scene/seams/post-press.ts` 77 |
| timepiece | `timepiece` | prop, aspect | A pocket watch: start, stop, burn time | No |

### 1.2 The kit, the look and the stage (shared by every artifact)

| Unit | What it is | Used by |
|---|---|---|
| `REV/decor/kit/decor.ts` | The contract: roles, anchors, props, the registry, conformance | Everything |
| `REV/decor/kit/scene.ts` | What an artifact may ask of the scene that hosts it | Every artifact |
| `REV/decor/kit/picker-panel/` | The drawer every picker opens in, and its cards | `seams/choices.ts` 61, `settings/pick/setting-chooser.ts` 28, `journal/flat/flat-journal-mount.ts` 61 |
| `REV/decor/kit/text-layout.ts` | Line breaking and measuring for painted words | Scroll, writing box, sheaf, header, stamp, photo, humidor |
| `REV/decor/kit/settings/` | An artifact tile's own settings document | The scene |
| `REV/decor/kit/trait-code/` | Swapping a trait by the tile's module signature (D-38) | The scene |
| `REV/decor/kit/registry.drone.ts` | Registers the registry | Everything |
| `REV/decor/kit/still.ts` | Takes an artifact's picture for the wall | **Nobody.** No caller outside specs |
| `REV/decor/kit/canvas-texture.ts`, `texture-cache.ts`, `lathe.ts`, `pictures.ts`, `progressive.ts`, `dispose.ts` | Painting to a texture, keeping it by signature, turned shapes, held pictures, stand-ins while things are made | Artifacts |
| `REV/decor/look/journal-look.ts` | Every colour, type style, space, timing | Everything, the pages included |
| `REV/decor/look/materials.ts` | Leaf, paper, wood, brass, glass, ceramic, ink, leather | Most artifacts and the desk |
| `REV/decor/look/light.ts` | The light rig and the contact shadow | 17 artifacts, the desk, the room card |
| `REV/decor/stage/` | The frame: renderer, camera, where each thing stands | The scene |

### 1.3 The scene (`REV/decor/scene/**`)

| Unit | What it is |
|---|---|
| `journal-scene.drone.ts`, `journal.queen.ts`, `word/` | The journal view and its word |
| `seams/choices.ts` | The one path that offers an aspect's answers in the drawer |
| `seams/draft.ts`, `entry.ts` | Reading and writing the entry in progress |
| `seams/layout.ts`, `narrow.ts`, `narrow/narrow-plan.ts` | Where things stand on the page, and the room at phone width |
| `seams/post-press.ts` | Answers the stamp's press; draws the small pile of wall cards in the room |
| `seams/setting.ts`, `traits.ts`, `resolve.ts`, `lifecycle.ts`, `chrome.ts`, `reach.ts`, `writing.ts` | Choosing the room, which words stand, resolving them, the frame's chrome and states |
| `writing/writing-desk.ts`, `writing-lines.ts` | The writing box laid over the sheet |
| `reach/` | Keyboard, touch and less-motion routes over the stage |
| `chrome/` | The frame's style sheet and states |

### 1.4 The settings (`REV/decor/settings/**`)

| Unit | What it is |
|---|---|
| `daylight-desk/` | The default room: a desk, a wooden box (the shelf), two arrangements (`composed`, `set-out`) |
| `evening-lounge/` | The dim room; its shelf is an anchor with no box drawn |
| `pick/` | The `setting` trait: a room card standing in the room (`setting-pick-decor.ts`), and the chooser that opens the shared drawer |

### 1.5 The pages (`REV/journal/**`)

| Unit | What it is | What it reuses from the room |
|---|---|---|
| `flat/` | The entry as one sheet of paper, for low tier, screen readers and narrow doors | The picker drawer and the wheel face. No artifact |
| `wall/` | The wall of posted entries, as word cards | Nothing |
| `wall/door/` | The same wall on a published door, with a still when a row carries one | Three small helpers from the wall |
| `post/` | The page a phone sees to post into a leader's pool | Nothing from the journal; the shared `pools/entry-parts-tray.ts` rail |
| `choices/` | An aspect word's answers: starter list, shared answers, typed offers, the offer tag | `offer/offer-tag.ts` has no caller |
| `entry/` | One smoke is one signed document; store, name, row | Used by everything |
| `offer/`, `keep/`, `circle/`, `words/` | Offering lit entries, bringing phone posts home, room circles, the word catalogs | Data only |
| `journal-entry.drone.ts`, `journal.service.ts`, `cigar-journal.worker.ts` | The old dark form (D-8). Still live | Its own everything, nine private colours included |

### 1.6 Wheel, cigar, discovery

| Unit | What it is | Used by |
|---|---|---|
| `REV/wheel/flavor-data.ts`, `flavour-starter.json` | The one list of 10 families and 63 flavours | The wheel artifact, the flavour seal, the drawer, flat page, post page, offers, old form |
| `REV/wheel/flavor-wheel.drone.ts`, `flavor-wheel.service.ts` | Opens the wheel artifact's face as an overlay. There is no separate old 2D wheel any more | `seams/choices.ts` 150, flat page, old form |
| `REV/cigar/cigar-record.ts` | The one cigar record | Flat, post, wall, circle, keep, entry, sheaf, humidor, cigar |
| `REV/cigar/cigar-words.ts` | When two words about a cigar are the same word | Humidor, offers |
| `REV/cigar/cigar-catalog.service.ts`, `shared/` | Your cigars and the shared catalog | Humidor, brand, flat page, old form |
| `REV/discovery/match.ts` | Suggestions from cigars people really recorded | `humidor-offer.ts` 50 and `brand-offer.ts` 39 only |

---

## 2. Reuse found wanting

Each item says what was built more than once, where, which to keep, and where it should be reused. Items marked **not duplicated** were checked and are clean.

### 2.1 Paper tags: seven private builds, no shared one

A paper tag is a small slip with a word on it. No tag imports another.

| Tag | Where | Medium |
|---|---|---|
| The wheel's fan of flavour tags | `REV/decor/artifacts/flavour-wheel/flavour-wheel-face.ts` style 211-223, 231-233; build 819-864; pointer tip 931-937 | Page elements |
| Seal tag | `REV/decor/artifacts/seal/seal-tag.ts` 39-79, paint 223-315; laid in `seal-decor.ts` 475-532 | Painted, on a 3D quad |
| Offer tag (string, brass eyelet, press and fly-away) | `REV/journal/choices/offer/offer-tag.ts` build 156-222, style 361-436 | Page elements |
| Flat page answer tags and shelf tags | `REV/journal/flat/flat-journal-page.ts` 869-892, 1121-1131; `flat-journal-style.ts` 212-227, 283-286 | Page elements |
| Post page tokens | `REV/journal/post/journal-post-page.ts` 433-458; `journal-post-style.ts` 89-104 | Page elements |
| Humidor cigar tag | `REV/decor/artifacts/humidor/humidor-paint.ts` 220-278; laid in `humidor-decor.ts` 951-983 | Painted, on a 3D quad |
| Sheaf count slip | `REV/decor/artifacts/sheaf/sheaf-face.ts` 336-427 | Painted, on a 3D quad |

What is copied:

- **The flat page's tag and the post page's token are the same tag written twice**: shape, punched hole, three-step tilt, hover lift. The hole is identical at `flat-journal-style.ts` 223-224 and `journal-post-style.ts` 99-100; the tilt at 214-216 and 91-93.
- **The fly-away motion is written twice**: `flat-journal-page.ts` 578-596 and `journal-post-page.ts` from 420.
- **The cut-corner outline is drawn three times**: `flavour-wheel-face.ts` 211, `offer-tag.ts` 395-396, and painted at `seal-tag.ts` 268-281.
- **Three painters each paint a slip of paper with words for a flat quad**: seal, humidor, sheaf.
- **The offer tag, the most complete of them, is used by nothing.** `layOfferTag` (`offer-tag.ts` 126) has no caller.

**Not duplicated:** the daylight desk draws no tags. It only restates the seal tag's measurements as bare numbers (`daylight-desk.ts` 221-227), which is a small copy of data, not of drawing. The "write here" tag of the reach layer (`REV/decor/scene/reach/reach-sheet.ts` 116-124) is a one-off with a folded corner nobody else draws.

**Keep:** the offer tag's look for page elements (string, eyelet, cut outline, press states, right-to-left, less motion), and the seal tag's painter for 3D (line breaking, smallest text size, cut and rough edges). Both move to the kit as one paper tag (section 3.1). **Reuse in:** the wheel's fan, the flat page, the post page, the seals, the humidor, the sheaf, the wall's chips when it gets them.

### 2.2 Cards: one shared card, and four private entry cards

**Not duplicated, and the model to follow:** picking a cigar, a brand, a moment and a room all go through one drawer and one card (`REV/decor/kit/picker-panel/picker-panel.ts`, card build 430-451, style 921-971). `humidor-offer.ts` 147-158, `brand-offer.ts` 169-175 and `moment-offer.ts` 176-233 are data only. The room chooser adds a picture window to the same card (`setting-chooser.ts` 85-115). The room's picture is painted once (`setting-picture.ts`) and shared by the chooser and the room card.

What is copied is the **card of a posted entry**, built four times:

| Entry card | Where |
|---|---|
| Wall card | `REV/journal/wall/wall-view.ts` constants 164-206, style 215-366, `card()` 544-614 |
| Door print | `REV/journal/wall/door/door-face-view.ts` constants 149-196, style 219-396, `card()` 591-695 |
| The pile of wall cards in the room | `REV/decor/scene/seams/post-press.ts` 508-553, 607-633 |
| The phone page's room slips | `REV/journal/post/journal-post-page.ts` 655-678; `journal-post-style.ts` 173-186 |

- **The door is the wall written again.** The two constant blocks differ in 27 lines out of about 90, mostly comments and the door's four additions. The flip structure, the pointer tilt (wall 599-611, door 681-693) and the pile's band tag (wall 264-267 and 622-636, door 268-271 and 702-712) are built twice. The door already imports three helpers from the wall (line 74) but not these.
- **"How a card lies" (a small turn worked out from its name) is written three times**: `pickerLie` (`picker-panel.ts` 244-251), `wallLie` (`wall-view.ts` 136-142), `lie` (`post-press.ts` 508-513). A fourth is `lieOf` in `offer-tag.ts` 352-356.
- **The room chooser finds its cards by searching for the label text** (`setting-chooser.ts` 167-171), because the shared card has no picture slot. Fragile, though not a copy.

On the 3D side, **a flat paper rectangle with a painted face** is set up separately in the moment deck (`moment-cards.ts` 134-156, paper 424-442), the stamp's reach card (`stamp-paint.ts` 232-261; `stamp-decor.ts` 201-209), the photo's waiting print (`photo-print.ts` 101-178), the humidor's chart and tags (`humidor-shapes.ts` 106-115) and the lighter (`lighter-shape.ts` 363). The quad at `seal-tag.ts` 319-327 and `sheaf-decor.ts` 222-230 is the same arrays.

**Not duplicated:** the stamp's reach card is a different object from a wall card (it shows where an entry is posted). The room card is the chooser's card in 3D with the same picture.

**Keep:** the picker's card, lifted out of the drawer into a card of its own with a picture slot and an optional back (section 3.2). **Reuse in:** the wall, the door (the wall card with its cover shown), the room's pile, the phone's slips, the room chooser.

### 2.3 The cigar: drawn three times, measured twice

| Cigar | Where | Medium |
|---|---|---|
| The cigar artifact | `REV/decor/artifacts/cigar/cigar-shapes.ts` 28-394 (sizes 59-72, body 212-243), `cigar-paint.ts`, `cigar-decor.ts` | 3D |
| The humidor's cigars and its lid chart | `REV/decor/artifacts/humidor/humidor-vitolas.ts` 35-202 (sizes 47-60, outline 98-112, turned shape 135-171), `humidor-chart.ts` 95-165, `humidor-decor.ts` 801-814, 870-886 | 3D and painted |
| The flat page's small cigar | `REV/journal/flat/flat-journal-page.ts` 192-280 (`cigarArt` 223-280) | Drawn as a small vector picture, one shape for every vitola |

- **The two size tables disagree.** Toro is ring 52 in the cigar and 50 in the humidor; churchill 47 and 48; panatela 34 and 38; torpedo 6.125 and 6 inches (`cigar-shapes.ts` 59-72 against `humidor-vitolas.ts` 47-60). The same cigar is a different size depending on which object shows it.
- **The list of vitola names is kept five times**: `cigar-shapes.ts` 28-31, `humidor-vitolas.ts` 47-60, `seal/seals/vitola-starter.json`, `REV/journal/journal-entry.ts` 5-8, `journal-entry.drone.ts` 152-154. The last two spell `petit corona` with a space.
- **"Which leaf colour does this wrapper word mean" is written four times**: `cigar-chosen.ts` 55-58, `humidor-vitolas.ts` 191-199, `cutter/cutter-decor.ts` 129-132, `flat-journal-page.ts` 192-196. Only the humidor's understands "Maduro San Andrés". The cutter's default shade is `colorado` (`cutter-decor.ts` 95); the other three default to habano.
- **"Is its head pointed" is decided three ways**: a taper number, a shape word, and a pattern on the name (`flat-journal-page.ts` 200).

**Not duplicated:** the leaf colours themselves are one table (`MATERIAL_TINT.leaf`, `journal-look.ts` 317-327). The ashtray draws no cigar. The wall, door, sheaf and stamp draw none. The vitola seal's little cigar is an emblem, not a rendering.

**Keep:** one vitola table and one outline, in `REV/cigar/` because it is what a cigar is, not how one object draws it. The cigar artifact's model is the richer one (belly, taper, lit state); the humidor's flat outline is the one a chart needs. **Reuse in:** the cigar, the humidor, the chart, the cutter, the flat page. Better still, the humidor and the flat page show **the cigar artifact itself** (section 4).

### 2.4 Cigar bands: seven drawings of three ideas

| Band | Where |
|---|---|
| The two house bands on the cigar (D-7) | `REV/decor/artifacts/cigar/cigar-paint.ts` 126-331 |
| The same two bands, redrawn flat | `REV/journal/flat/flat-journal-page.ts` 256-276 |
| The maker's band on a humidor cigar (initials) | `REV/decor/artifacts/humidor/humidor-paint.ts` 172-210 |
| The collector's flattened band (crest, full name) | `REV/decor/artifacts/brand/brand-band.ts` 102-309 |
| The flat page's name band (a ribbon you write on) | `REV/journal/flat/flat-journal-page.ts` 638-643, 726-779, crest 328-337 |
| The wall pile's band | `REV/journal/wall/wall-view.ts` 197-201, 261-268, 616-627 |
| The door pile's band | `REV/journal/wall/door/door-face-view.ts` 182-186, 265-272, 696-711 |

- The wall's and the door's are character-for-character copies.
- The flat page redraws the house bands, with a gold circle where the real band has the hexagon mark.
- Humidor, brand and the flat page each designed their own "maker's band": initials, a crest, a ribbon.

**Not duplicated:** the house band colours are one table (`BAND_TINT`, `journal-look.ts` 364-370), and nobody has private band colours.

**Keep:** the cigar's painter as the one house band; `brand-band.ts` as the one maker's band. **Reuse in:** the humidor's cigars, the flat page, the wall and door piles.

### 2.5 Wax marks: five drawings

| Wax | Where |
|---|---|
| The seals | `REV/decor/artifacts/seal/seal-decor.ts` device 191-244, face 248-289, puddle 314-326 |
| The stamp's pressed mark and its brass die | `REV/decor/artifacts/stamp/stamp-paint.ts` 485-539, 359-377; `stamp-decor.ts` 293-295, 561-588 |
| The flat page's wax check | `REV/journal/flat/flat-journal-page.ts` `sealArt` 310-326, used at 776 and 1166 |
| The door's wax dot | `REV/journal/wall/door/door-face-view.ts` 190, 255-256 |
| The picker's chosen tick | `REV/decor/kit/picker-panel/picker-panel.ts` 954 |

The seal and the stamp each paint lit wax, a beaded ring, an emblem, and a turned puddle, both under the name `waxProfile`. The flat page redraws the stamp's hexagon seal. The door's dot and the picker's tick are the same gradient. The hexagon helper is copied at `cigar-paint.ts` 128-136 and `stamp-paint.ts` 262-271.

**Not duplicated:** the wax colour is one token (`LOOK.nameRed`).

**Keep:** the seal's painter and puddle, as one wax mark that takes an emblem (section 3.3). **Reuse in:** the stamp, the flat page, the door, the picker.

### 2.6 Holders: two wooden boxes, one tray, three "parts waiting" rails

| Holder | Where |
|---|---|
| The desk's box (the shelf): floor, paper lining, four walls, lips, lift-off lid | `REV/decor/settings/daylight-desk/desk-scenery.ts` 121-154, 203-275 |
| The humidor's body: floor, four walls, cedar lining, swinging lid, five in a row | `REV/decor/artifacts/humidor/humidor-decor.ts` 144-157, 209-232 |
| The pen's leather tray | `REV/decor/artifacts/pen/pen-shape.ts` 427-470 |
| The picker drawer (wooden tray, sunk well, front lip, brass pull) | `REV/decor/kit/picker-panel/picker-panel.ts` 387-391, 922-943 |
| The flat page's ledge of tags | `REV/journal/flat/flat-journal-page.ts` 1112-1135; `flat-journal-style.ts` 274-286 |
| The post page's parts rail | `REV/journal/post/journal-post-page.ts` 357-375, using `pools/entry-parts-tray.ts` |

- The desk's box and the humidor are two private builds of the same thing: a lined wooden box with a lid that holds a row of objects.
- "The parts not yet on the page; pick one to add" is built three times: the room's shelf, the flat page's ledge, the post page's rail.
- The arithmetic of laying things in rows is written three times: `daylight-desk.ts` 281-346, `seams/layout.ts` 157-185, `narrow/narrow-plan.ts` 146-158 and 410-428.

**Not duplicated:** the picker drawer is already shared. The seal has no box of its own; the seals lie in the desk's box. The ashtray is a dish for one cigar, a different job. The evening lounge's shelf is a row with nothing drawn.

**Keep:** the desk's box as the one box; the picker drawer as the one drawer. Both become traits of their own (section 3.6).

### 2.7 Contact shadows: shared well, with three private builds

**Not duplicated, mostly:** `makeContactShadow` (`REV/decor/look/light.ts` 329) is used by 17 of the 18 artifacts, the desk and the room card. The header casts none. On the pages, every shadow comes from the look's `elevation()` and `shadow()`.

Private builds beside it: the cutter (`cutter/cutter-shadow.ts` 178-239, its own mask, quads and material), the photo (`photo-decor.ts` 455-476), the ratings pegs (`ratings-decor.ts` 397-408, 436-438). They take the look's shadow colour; none paints black. These may be genuinely different (a shadow with a hole through it, a shadow behind glass), so each should be checked before it is folded in.

### 2.8 The writing hand and ruled lines: shared in 3D, copied on the pages

**Not duplicated:** every painted surface breaks its lines through `layoutText` (`REV/decor/kit/text-layout.ts` 184) and takes its hand from the look: sheet, writing box, sheaf, header, stamp, photo captions. Nobody outside the look spells the hand's fonts.

What is copied:

- **Ruled paper is written five times in page style**: `flat-journal-style.ts` 181 and 302 (the same line twice, with its pitch typed as a bare number at 50), `wall-view.ts` 334, `door-face-view.ts` 370, `picker-panel.ts` 890.
- **Splitting text into letters is copied five times**: `text-layout.ts` 440-447 (kept private), `scroll-type.ts` 130-135, `writing-lines.ts` 34-39, `sheaf-face.ts` 100-103, `moment-cards.ts` 226-228.
- **The writing box sets its own type** beside the sheet's (`writing-lines.ts` 47-74 against `scroll-type.ts` 178-222) and builds its font by hand at 51 and again at `writing-desk.ts` 497.

**Keep:** `layoutText` and the scroll's typesetting. The kit shares its letter splitter; the look gains one ruled-paper recipe.

### 2.9 Flavour: the list is one; the picking is not

**Not duplicated:** the families and flavours live in one file (`REV/wheel/flavour-starter.json`, read by `flavor-data.ts` 89-113). There is no second, older wheel still drawn: `REV/wheel/flavor-wheel.drone.ts` lifts the artifact's own face. This is the reuse D-40 asks for, already done once.

What is not reused:

- **The phone's post page never opens the wheel.** Flavour there is ordinary chips and "Write your own" (`journal-post-page.ts` 406-536).
- **The flat page opens the wheel but draws its own flavour tags** with a hue dot (`flat-journal-page.ts` 846-897), instead of the wheel's own tags.
- **The flavour seal offers the same answers as the wheel** (`seal/seals/flavour.ts` 28-36, which calls itself a debt). Two objects in the room for one word.
- The wall and the door show no flavour at all.

### 2.10 Choosing a cigar: five ways

1. The humidor artifact (`humidor-offer.ts`: cards 147-174, suggestions 218, typed words 297).
2. The humidor seal, with its own list (`seal/seals/humidor.ts` 14-27).
3. The flat page, with its own items and no suggestions (`flat-journal-mount.ts` 698-744), plus the band you write on.
4. The post page, as typed fields.
5. The old form (`journal-entry.drone.ts` 143-167).

Twin code behind them: `humidor-catalog.ts` 17-51 and `brand-catalog.ts` 18-50 are the same file apart from names, with a third at `flat-journal-mount.ts` 98-144; `humidorQuery` (`humidor-offer.ts` 176-185) and `brandQuery` (`brand-offer.ts` 193-202) are identical; a block of small helpers is copied between `humidor-offer.ts` 73-113 and `brand-offer.ts` 52-66, 219-229.

**Keep:** the humidor's offer. It is the only one with suggestions from real records.

### 2.11 Ratings, time and photo on the pages

- **Ratings are built three times, four with the old form**: the board artifact, the flat page's marks (`flat-journal-page.ts` 899-973), the post page's dots (`journal-post-page.ts` 539-577), the old stars (`journal-entry.drone.ts` 169-210). The words are shared (one `post-form.json`); the object is not.
- **Time is built twice**: the timepiece has its own clock (`timepiece-clock.ts`); the flat page has its own watch, dial and minute steps (`flat-journal-page.ts` 340-389, 975-1110; `flat-journal-model.ts` 105, 283-289), sharing nothing.
- **Photos are shown only by the frame artifact.** The flat page shows a count (`flat-journal-page.ts` 1201).
- The flat page also draws its own pen (284-307).

### 2.12 Material recipes outside the look

**Not duplicated:** colours. Outside `REV/decor/look` there are no hardcoded colours in the artifacts, settings, scene, kit, stage, or any page, except nine in the old form (`journal-entry.drone.ts` 10-18). The shared materials are used across 15 artifacts and the desk.

What is repeated is the recipe, with the shared tints:

- **Wood grain in page style**: `picker-panel.ts` 908-912 and `flat-journal-style.ts` 68-73.
- **Paper, fibre, lattice, cloth, foil in page style**: `wall-view.ts` 177-199 and `door-face-view.ts` 160-184 (verbatim), `picker-panel.ts` 887, `flat-journal-style.ts` 59-64.
- **The brass head** (one gradient, four places): `picker-panel.ts` 904, `wall-view.ts` 203, `door-face-view.ts` 188, `offer-tag.ts` 385.
- **Painted wood grain**: `ratings/ratings-face.ts` 108-133, instead of the wood material's maps.
- **Painted paper stock**: `moment-cards.ts` 424-440, `brand-band.ts` 235-237, `humidor-paint.ts` 140, 192, 258; the kit's paper tile is laid by two separate helpers (`sheaf-face.ts` 192, `stamp-paint.ts` 210-226).
- **Brass and glaze made by hand**: `lighter-decor.ts` 374-416, `ashtray-decor.ts` 246-257, `humidor-paint.ts` 45-61.

### 2.13 The gap underneath: one artifact cannot show another

The ashtray's header says it plainly (`ashtray-decor.ts` 22-28): it knows where a cigar rests, it draws none because nothing imports another artifact, and the contract "has no member for that yet". The humidor answered the same gap by drawing its own cigars. The flat page answered it by drawing its own everything. The wall answered it with "until the artifacts give stills" (`wall-view.ts` 10), and the still-taker was built and never called.

So the copies in 2.3, 2.4, 2.6 and 2.11 are one missing piece seen from several sides. Section 3.7 proposes it.

---

## 3. Traits to break out

Two kinds of unit come out of the audit. Both respect D-38: no artifact imports another.

- **A shared part** lives in the kit and the look, which every artifact may already import. It is a way of drawing, used inside other things. Tag, card, wax mark, band and the cigar's form start here.
- **A trait** is an artifact with its own word, found in the registry, standing on its own tile, replaceable by swapping the tile's code. The holders are traits from the start. A shared part is also offered as a trait wherever it can stand alone in a room.

Whether tag, card, wax and band should be traits with words at once, or shared parts first, is open question 1.

### 3.1 The paper tag

| | |
|---|---|
| Word | `tag` |
| Role | A shared part; as a trait, `prop` |
| Shows | A slip of paper with one word or short line, a string hole or brass eyelet, a slight turn worked out from its word, its own shadow |
| Props | `words`; `note` (a pencilled second line); `hue` (a flavour family, or none); `mark` (hole, eyelet, or none); `chosen` (yes or no); `cut` (corners cut or round) |
| Two forms | Page elements, and painted for a 3D quad, from one description |
| Used by | The wheel's fan; the flat page's answers and ledge; the post page's tokens; seal tags; humidor cigar tags; the sheaf's count slip; offers; later the wall's flavour chips |
| Cut from | `journal/choices/offer/offer-tag.ts` 156-222 and 361-436 (page form); `decor/artifacts/seal/seal-tag.ts` 223-327 (painted form) |

### 3.2 The card

| | |
|---|---|
| Word | `card` |
| Role | A shared part; as a trait, `prop` |
| Shows | A paper card with a title, a pencilled note, an optional picture window, an optional back you can turn to; lifts and tips under the pointer; a wax tick when chosen |
| Props | `title`; `note`; `picture` (a signature, or none); `back` (yes or no); `chosen`; `size` (small for a pile, full for a wall) |
| Used by | The picker drawer; the room chooser (which stops searching by label); wall cards; door prints (the wall card with its still shown); the room's pile; the phone's room slips |
| Cut from | `decor/kit/picker-panel/picker-panel.ts` 244-251, 430-451, 885-900, 921-971; the flip and the back from `journal/wall/wall-view.ts` 544-614 |

The painted 3D card (moment deck, reach card, waiting print, humidor chart) shares one quad and one paper stock with the tag; see unit W3-R02.

### 3.3 The wax mark

| | |
|---|---|
| Word | `wax` |
| Role | A shared part; the seals and the stamp are the traits that wear it |
| Shows | A pressed puddle of wax with a beaded ring and an emblem, lit from the upper left; flat for a page, turned for the room |
| Props | `emblem` (hexagon, initials, or one of the eight seal devices); `beads`; `pressed` (fresh or set) |
| Used by | The eight seals; the stamp's pressed mark and its die; the flat page's wax check; the door's posted dot; the picker's chosen tick |
| Cut from | `decor/artifacts/seal/seal-decor.ts` 191-326 |

### 3.4 The band

| | |
|---|---|
| Word | `band` |
| Role | A shared part; as a trait, `prop` (a loose band lying on the desk) |
| Shows | A cigar band, wrapped round a cigar or lying flat. Two kinds: the house bands (D-7, unchanged) and a maker's band with the maker's name |
| Props | `kind` (house, second house, maker); `maker` (words); `flat` (yes or no) |
| Used by | The cigar; the humidor's cigars; the band book; the flat page's cigar and name band; the wall and door piles' head |
| Cut from | `decor/artifacts/cigar/cigar-paint.ts` 126-331 (house); `decor/artifacts/brand/brand-band.ts` 102-309 (maker) |

### 3.5 The cigar's form (data, not a new trait)

The `cigar` trait already exists. What is broken out is what a cigar **is**: one table of vitola sizes, one outline for any vitola (flat and turned), one answer to "which leaf is this wrapper word", one answer to "is the head pointed". It goes in `REV/cigar/`, beside the record.

Cut from `cigar-shapes.ts` 28-72 and 212-243, and `humidor-vitolas.ts` 47-60, 98-171, 191-199. The disagreeing sizes are settled once (open question 4).

### 3.6 The holders: box, tray, drawer

Three traits, each a thing that holds other things at a size you can read and use.

| | Box | Tray | Drawer |
|---|---|---|---|
| Word | `box` | `tray` | `drawer` |
| Role | A new role, `holder` (or `prop` until the contract adds one) | Same | Same |
| Shows | A lined wooden box with a lid that lifts or swings; a row or two inside | A shallow dish with a rolled lip, open, things lying in it | A drawer front with a brass pull; shut, it shows only its label; pulled, it shows rows |
| Props | `places` (how many); `rows`; `lining` (paper, cedar, leather); `lid` (lift, swing, none); `label` | `places`; `lining`; `label` | `places`; `rows`; `label`; `open` |
| Holds | Small things of one kind: the seals; cigars | A few tools: cutter, lighter, pen | Many things, out of sight until wanted |
| Used by | The desk's seal box; the humidor's body; the terrace and humidor-room settings (W3-02, W3-03) | The pen's tray; a tools tray on the desk | The room's "everything else"; the flat page's ledge; the picker (already a drawer) |
| Cut from | `daylight-desk/desk-scenery.ts` 121-154, 203-275; `humidor/humidor-decor.ts` 144-157, 209-232 | `pen/pen-shape.ts` 427-470 | `kit/picker-panel/picker-panel.ts` 387-391, 922-943 |

A holder needs the next piece to hold anything.

### 3.7 Seats: how one artifact shows another without importing it

This is a contract addition, not an artifact. Today a setting has anchors and the stage stands artifacts at them. The addition lets **an artifact** offer places too:

- An artifact may name **seats**: places on itself, each saying what it will take (a word such as `cigar`, a role such as `seal`, or anything) and how much room it has.
- The stage fills a seat from the registry, exactly as it fills a setting's anchor. The guest is made by its own module, with its own tile's settings, and is replaceable by D-38 like any other.
- A guest in a seat is drawn at the seat's room, takes presses as it would anywhere, and can be dragged out to its own anchor.

With seats: the ashtray's rest holds the real cigar; the humidor holds real cigars at vitola scale; a box holds the seals; a tray holds the tools; a card's picture window can hold a still of anything. No artifact imports another, and nothing is a parent in the paradigm's sense: the holder lends a place, the guest keeps its own tile.

Cut from: the ashtray's `rests` and `cigarInRest` (`ashtray-shape.ts` 815-840), which is this idea already written for one case; and the stage's anchor filling (`stage/stage-room.ts` 73-112).

### 3.8 Stills that are actually taken

Not a new trait: `REV/decor/kit/still.ts` exists whole and is called by nothing. A still is how a 3D artifact appears on a page that has no stage (the wall, the door, the flat page at low tier, the phone). Wiring it is the difference between "the cigar artifact on a wall card" and a fifth drawing of a cigar.

---

## 4. Places an existing artifact should also be used

| Artifact | Should also be used | Instead of |
|---|---|---|
| Cigar | In the humidor, at vitola scale (by seat). In the ashtray's rest. As a still on wall cards, door prints and the flat page's header | The humidor's own cigars; `cigarArt` on the flat page; nothing on the wall |
| Humidor | Wherever a cigar is chosen: the flat page, the post page, the wall's filter. Its offer is the one path | The flat page's own list; the humidor seal's list; the old form |
| Flavour wheel | The post page. The wall's filter ("show me cedar"). Its tags as the flat page's flavour tags and the wall's chips | The post page's chips; the flat page's own tags; the flavour seal's list |
| Stamp | Wherever something is posted: the flat page, the phone's post page, the wall's "take back". Its press protocol (`stamp-press.ts`) already speaks on the bus, so a page can raise the same press | Each page's own post control and wax check |
| Ratings | The flat page and the post page, as the same four marks (the board's model, drawn flat) | Flat `marks`, post dots, old stars |
| Timepiece | The flat page, using the artifact's clock | The flat page's own watch and dial |
| Photo | The flat page (the print, not a count); wall cards as the cover | A number |
| Pen | The flat page's pen | `penArt` |
| Header | Wall cards and door prints, as the title's hand (the roster in section 8 of the plan already says so) | Each card's own title style |
| Brand (band book) | The wall's filter by maker; the head of a pile | The pile's own band |
| Moment | The post page, as the deck | Chips |
| Sheaf | The flat page ("earlier sheets") | Nothing there today |
| Seals | On a kept sheet and on wall cards, as the wax mark with the aspect's emblem | Nothing there today |
| Setting chooser | The flat page (the roster says so) | Nothing there today |
| Picker drawer | Already everywhere. Keep it so | |

Where it is honestly **not** worth reusing the 3D object: a phone posting by QR on a slow connection should not load the stage. There the reuse is the still, the shared parts (tag, card, wax, band) and the shared data, not the live artifact.

---

## 5. The room's arrangement problem

### What happens today

- The default room sets out four things: header, cigar, sheet, pen (`daylight-desk.ts` 458-466; `settings/pick/setting-rooms.ts` 52-62, 86-96). That is D-27.
- Everything else waits in the desk's one box. By registration that is 13 objects and 8 seals, and the room card; the review counted 19 on screen. I did not run it to see which are missing.
- The box was sized for "the eight seals and one more" (`daylight-desk.ts` 268-269), each in a room of 2.9 cm (line 205). It never refuses: past nine it shrinks everything (`fittedRows`, 281-293). With about twenty waiting, by my arithmetic from that function, each thing gets about 2.1 cm. The stamp is drawn about 9 mm wide. These are thumbnails.
- **The stamp cannot be pressed there because it refuses itself**: `stamp-decor.ts` 914 returns on the shelf, 868 offers no acts there. The stage would have passed the press through (`decor-stage.ts` 1487-1500).
- **"Until dragged out" is not built.** A carried thing that is not an aspect dropped on the page eases back home (`journal-scene.drone.ts` 345-348; `decor-stage.ts` 1254). Nothing moves a thing from the shelf to its own place. The `set-out` arrangement exists (`daylight-desk.ts` 470-477) but the scene only ever asks for the default.
- The humidor cannot be carried at all (`humidor-decor.ts` 1136).

So the problem is three things at once: one holder for unlike things, a size nothing can be used at, and no way out of it.

### In terms of this document

The box is a private part of one setting. If holders are traits (3.6) filled by seats (3.7), a room is arranged by choosing holders and saying what each takes. Each holder keeps few enough things to show them at a size you can read, and a guest in a seat takes presses like any other.

### Option A: three holders by kind, and the stamp stands out

- **The seal box** keeps the eight seals at full size, as it was sized to.
- **A tools tray** beside the pen holds the cutter, the lighter, the ashtray and the glass: things you would really leave out.
- **A desk drawer** under the sheet holds the paper things: band book, moment deck, wheel, ratings board, timepiece, photo, sheaf, room card. Shut, it is a brass pull and a label. One press opens it one level in, at full size, in rows.
- **The stamp is set out**, at its own press anchor, because posting is the one act that must never be hunted for.
- The humidor stands out too, or is the drawer's first thing; it is the cigar's depth and is reached by pressing the cigar in any case.

For: every object is readable or one press away; the page stays close to D-27's emptiness (three small holders and a stamp); the holders are reused by the terrace and the humidor room. Against: it sets out one thing D-27 did not name, and needs seats and three holders built first.

### Option B: one drawer for everything, opened as depth

The page is exactly D-27: header, cigar, sheet, pen, and one drawer front. Pressing the drawer opens it one level in, filling the view, with all twenty things in rows at full size. Drag one out and it goes to its own place and stays. The stamp becomes pressable inside the open drawer.

For: the emptiest page; the smallest build (one holder). Against: posting is always two presses away; twenty unlike things in one drawer is still a junk drawer; the seals lose their box.

### Option C: use the full desk that already exists

Make `set-out` the default: every role at its own place, the box only for overflow.

For: almost no new code; everything is usable at once. Against: it is the arrangement D-27 chose against ("the page otherwise empty"); it reuses nothing; the seals alone are eight objects on the desk.

### Recommendation

**Option A**, with "drag out and it stays" built for all three options, since D-27 already asks for it and it does not exist. Option A is the one the ruling points at: the holders are broken out, each is its own trait, and each is reused in more than one room.

**This is jwize's decision.** Setting out the stamp amends D-27 in one respect, and only he can say so. If he keeps D-27 exactly, Option A still works with the stamp in the tools tray at a size it can be pressed at.

---

## 6. Units of work

Ordered so shared things come first. Sizes: S is a day's package, M a few, L a stage-sized one. Every unit ends with the ratchets and the journal's specs green, and with the copies it names deleted, not left beside the new thing.

| Id | Goal | Owns | Reuses | Removes as duplicate | Proof | Size | Depends on | Master plan |
|---|---|---|---|---|---|---|---|---|
| **W3-R01** | Seats: an artifact offers places; the stage fills them from the registry; a guest takes presses and can be dragged out. Contract version 5 | `REV/decor/kit/decor.ts`, `kit/scene.ts`, `REV/decor/stage/**` (contract and stage stewards) | The stage's anchor filling; the ashtray's `rests` | Nothing yet | Conformance; a fixture where the ashtray holds the real cigar | L | none | New. A contract change, so it passes gate G1. Changes W3-05 |
| **W3-R02** | Shared recipes: page-style paper, fibre, wood grain, brass head, ruled paper, wax drop in the look; one flat quad, one paper stock painter, one letter splitter, one hexagon, one "how it lies" in the kit | `REV/decor/look/surfaces.ts` (new), `REV/decor/kit/parts/**` (new) | `journal-look.ts`, `materials.ts`, `text-layout.ts` | The copies in 2.2 (lie, quad, paper stock), 2.5 (hexagon), 2.8 (ruled paper, letter splitter), 2.12 (page recipes) | Stills unchanged on the contact sheet | M | none | New. Feeds W3-12's audit |
| **W3-R03** | The paper tag, page form and painted form | `REV/decor/kit/parts/tag/**` | R02 | `offer-tag.ts` look; `seal-tag.ts` painter; flat and post tag style; the wheel's tag style; humidor and sheaf slips; both fly-aways | Visual, each surface before and after | M | R02 | New |
| **W3-R04** | The card, with picture slot and back; the drawer keeps using it | `REV/decor/kit/parts/card/**`; `kit/picker-panel/**` | R02 | The picker's private card; the chooser's label search | Visual; the pickers unchanged | M | R02 | New. Touches W2-29's chooser |
| **W3-R05** | The wax mark | `REV/decor/kit/parts/wax/**` | R02 | The stamp's seal painter and puddle; `sealArt`; the door's dot; the picker's tick | Visual | S | R02 | New. Feeds W3-12 (superseded seals) |
| **W3-R06** | The cigar's form: one size table, one outline, one wrapper-to-leaf, one pointed-head | `REV/cigar/cigar-form.ts` (new) | `cigar-words.ts`, `MATERIAL_TINT.leaf` | Both size tables; four wrapper readers; three pointed-head rules; the stray name lists | A spec that the cigar and the humidor draw one size for one vitola | M | question 4 | New |
| **W3-R07** | The band: house and maker's, wrapped and flat | `REV/decor/kit/parts/band/**` | R02, `BAND_TINT` | The flat page's bands; the humidor's band painter; the wall and door pile bands | Visual; D-7 bands pixel-compared | M | R02 | New |
| **W3-R08** | Stills taken: an entry's cover is made when it is kept or posted, and a row carries it | `REV/decor/scene/seams/still.ts` (new); the entry store's cover field | `kit/still.ts` as it stands | Nothing; it makes dead code live | A posted fixture entry has a cover signature; the door shows it | M | none | New. Unblocks W2-15's "still of an entry"; needed by W3-10 |
| **W3-R09** | Holders as traits: `box`, `tray`, `drawer` | `REV/decor/artifacts/box/**`, `tray/**`, `drawer/**` | R01, R02, shared materials | The desk's box in `desk-scenery.ts`; the pen's tray; (the humidor's body in R11) | Conformance; contact sheet | L | R01 | New. Used by W3-02 and W3-03 |
| **W3-R10** | The room arranged with holders; drag out and it stays; the stamp pressable; kept per tile | `REV/decor/settings/daylight-desk/**`, `evening-lounge/**`, `seams/layout.ts`, `narrow/**` | R09 | Three copies of row arithmetic; the stamp's shelf refusal | Visual at 375, 768, 1440; the acceptance script's posting step | L | R09, question 2 | Amends D-27. Absorbs most of W3-05; changes W3-01 |
| **W3-R11** | The cigar everywhere: real cigars in the humidor and the ashtray by seat; the humidor's body is a `box` | `REV/decor/artifacts/humidor/**`, `ashtray/**`, `cigar/**` | R01, R06, R07, R09 | The humidor's cigars, band and body; its vitola table | Visual; vitola chart to scale | L | R01, R06, R07, R09 | New |
| **W3-R12** | One wall card: the wall, the door, the room's pile and the phone's slips | `REV/journal/wall/**`, `seams/post-press.ts` pile, the post page's slips | R04, R07, R08 | `door-face-view.ts` constants, style and card; the pile's card; the slips | Visual; door and wall from one fixture | L | R04, R07, R08 | Changes W3-10 (the door reads the same card) |
| **W3-R13** | One way to choose a cigar | `REV/cigar/catalog-view.ts` (new, the one catalog shim); flat mount's cigar path; the humidor seal | The humidor's offer; `discovery/match.ts` | `brand-catalog.ts` or `humidor-catalog.ts` twin; the flat page's own items; twin queries and helpers; the humidor seal's list | Standard; suggestions appear on the flat page | M | none | Feeds W3-12 (superseded seals) and W3-14 |
| **W3-R14** | The flat page made of the units: tags, wax, band, the cigar's still, the pen's still, the print | `REV/journal/flat/**` | R03, R05, R07, R08, R13 | `cigarArt`, `penArt`, `sealArt`, `crestArt`, its tag and grain style | Visual at low tier; screen-reader pass unchanged | L | R03, R05, R07, R08 | Changes W2-18's page; nothing in Wave 3 |
| **W3-R15** | Ratings and time once: the board's four marks and the watch's clock as shared models, drawn flat on the pages | `REV/journal/marks/**` (new), flat and post rating and time code | `ratings-marks.ts`, `timepiece-clock.ts` moved where pages may read them | Flat `marks`, `burn`, `watchArt`, minute steps; post dots | Standard; one entry reads the same in room, flat and post | M | none | Prepares W3-14 (the old form's stars and duration go with it) |
| **W3-R16** | The wheel wherever flavour is chosen or shown: the post page, the wall's filter and chips; the flavour seal steps aside | `REV/journal/post/**` flavour path; `REV/journal/wall/**` filter; `seal/seals/flavour.ts` | The wheel's face; R03 | The post page's flavour chips; the flat page's flavour tags; the flavour seal's list | Visual; the wheel opens on a phone within budget | M | R03 | Feeds W3-07 (kindred) and W3-12 |
| **W3-R17** | The stamp wherever something is posted: flat page, post page and wall raise the stamp's own press | flat and post posting paths | `stamp-press.ts`, `seams/post-press.ts`, R05 | Each page's own post control and wax check | The acceptance script posts from each surface | M | R05 | Touches W3-10 |
| **W3-R18** | Shadows and materials sweep: fold the private shadows into the shared one where they are the same; ratings grain from the wood maps; brass and glaze from the presets | cutter, photo, ratings, lighter, ashtray files | `light.ts`, `materials.ts` | `cutter-shadow.ts` if the same; `ratings-face.ts` grain; hand-made brass | Stills compared; BENCH not worse | S | none | Part of W3-12's audit, done rather than listed |
| **W3-R19** | The writing box sets type as the sheet does | `REV/decor/scene/writing/**` | `scroll-type.ts`, `text-layout.ts` | `deskTypeset`'s own typesetting and hand-built fonts | What you type is what is painted, pixel-compared | S | R02 | New |

**Existing Wave 3 packages this changes:**

- **W3-01** (kept and arranged settings): an arrangement now keeps which holder each thing is in. Do it after R10.
- **W3-02, W3-03** (terrace, humidor room): build them from the holder traits, after R09.
- **W3-05** (a setting's own traits): largely absorbed by R01 and R10.
- **W3-10** (the scene on a published door): reads the one wall card (R12) and its stills (R08).
- **W3-12** (audits): its "superseded seals" finding is answered by R13 and R16; its ratchet census gains a check that no artifact file draws a cigar, a band, a tag or wax of its own.
- **W3-13** (documentation truth pass): links this document.
- **W3-14** (retire the dark form): removes the fourth copy of ratings, time and cigar choosing, and the nine private colours. Unchanged, still on jwize's yes.
- **W3-15, W3-16**: unchanged; they run after all of the above.

**First cut, if effort is short:** R02, R06, R08, R12. They remove the largest copies (door against wall, the two size tables) and make the artifacts appear outside the room for the first time, without the contract change.

---

## Open questions for jwize

1. **Part or trait?** Should tag, card, wax mark and band each be a trait with its own word and tile from the start (replaceable by D-38), or shared kit parts first and traits when a room wants one standing alone? The units above assume parts first.
2. **The arrangement.** Option A (seal box, tools tray, drawer, stamp set out), B (one drawer, opened as depth), or C (the full desk)? And may the stamp stand out, which amends D-27?
3. **Seats.** May the contract grow so an artifact can hold another (version 5)? It is the piece that lets the humidor hold real cigars and a box hold the seals, and it is a contract change after the freeze.
4. **Which cigar sizes are right?** The cigar and the humidor disagree on toro, churchill, panatela and torpedo. Name the reference, or say which table wins.
5. **Two objects for one word.** The flavour seal and the wheel, and the humidor seal and the humidor, answer the same word. Retire those two seals, or keep them as the small way in that opens the larger object?
