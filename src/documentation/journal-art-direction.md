# Cigar Journal: art direction

This is the direction a builder and a judge both read. A builder reads it to know what to reach for. A judge reads it to know what a still is scored against. It restates section 7 of `documentation/cigar-journal-master-plan.md` with every value measured.

The values themselves live in one file:

- **The look**: `hypercomb-essentials/src/revolucionstyle.com/decor/look/journal-look.ts`. Every colour, type style, spacing step and timing the journal uses, each named by the job it does. It imports nothing, so anything in the journal may import it.
- **The authority on the numbers**: `journal-look.spec.ts` beside it. It measures every pairing this document allows. Where this document and the spec disagree, the spec is right and this document is wrong.
- **The swatch sheet**: a page made from the look file, for judges. It shows every role; every pairing with its measured ratio, on the five surfaces and on the sheet down to its floor; the focus ring bare and cased; a drop target; the ten hues as four kinds of sight see them; the aspect words each in the ink it really gets; the materials, the bands and the type; and the evening look with its hue paper. It is scratch output and not source: `node make-swatches.mjs` in the build's scratch folder (`.tmp/W0-05/`, beside `src`) writes `swatches.html` and renders `swatches.png` at 1440 wide, and it is remade whenever it is wanted.

Contrast in this document is the WCAG 2 ratio, cut to two places and never rounded up. Body text needs 4.5:1. Large text (1.5rem and up) and marks that are not text (a focus ring, a control's edge, a wedge of the wheel) need 3:1. Distance between two colours is OKLab × 100. Under 6, two colours are one colour; 8 is the least two marks should keep.

## 1. What governs

jwize's words govern, and there are four of them.

**Business practices.** The journal is a tool people use in front of other people. It looks like good stationery and a well-kept desk, and it behaves like well-made software: every state is designed, nothing is cut off without saying so, every control can be reached by keyboard and by touch, and every word can be read. Where a choice is between handsome and usable, usable wins.

**Colour coordination.** One palette, held in one file, named by role. A builder never writes a colour. No object brings a colour of its own; an object's material is mixed from the look's tints.

What a judge can check on a still: every colour in it is a role, a hue, an ink or a tint from the look, a mix of two of them, or one of those under the setting's light and shadow. A lit still is full of colours that are not on the swatch sheet, and that is right. The fault is a colour from a family the sheet does not have:

- a green that is not the herb hue, the forest pen ink or the glass;
- a blue that is not slate, blue-black, the smoke or the rim light;
- a neutral grey (ash and oat are warm);
- pure black or pure white anywhere but the bands' print;
- a second saturated accent beside the one yellow.

**Rich interaction, not work UX** (jwize, 2026-12-09: "we are targeting rich interaction not work looking ux"). Business practices govern the colour and the care, not the feel. No surface of the journal may read as a web form or an admin tool: no rows of bordered chip buttons, no grey list of cards with a Close and a Hide button, no search box as the first thing you see. Every choice is a thing you handle. Answers are objects with weight and material (tokens, cards, leaves, labels on a cigar box) that lift under the pointer, tilt toward it, settle with a soft shadow when set down, and fly to the sheet when chosen. A picker opens as something in the room (a drawer sliding out, a box lid lifting, a fan of cards spreading), not a panel appearing. The wall is a table of entries you can lift and turn over, not a grid. Motion is how state is shown: lifting, settling, sliding, fanning, ink drying. Text inputs exist, but behind a "write your own" gesture, never first. Usable still wins over handsome: every one of these has its keyboard and touch path and reduced-motion form, and every word stays readable. A judge failing a still for looking like work software is right.

**Not dark.** The default is daylight: a pale warm ground, dark warm ink, shadows that are brown and soft. The dim lounge the scene had before is kept as a second setting that a participant may choose. It is never what the journal opens as.

## 2. Palette and roles

### 2.1 The daylight look

A role is a job. The right-hand columns are the role's contrast against the ground, a plate and a well.

| Role | Value | Job | on ground | on plate | on sunk |
|---|---|---|---|---|---|
| `ground` | `#f8f3e8` | The room's light and the page behind everything | | | |
| `groundLit` | `#fffdf7` | The ground where the light falls on it: the near stop of its wash | | | |
| `groundFar` | `#efe7d6` | The ground at its edges: the far stop of its wash | | | |
| `plate` | `#fffdf7` | Sheets, cards, panels | | | |
| `sunk` | `#efe7d6` | Wells, the inside of a picker, a plate under the pointer | | | |
| `inkLoud` | `#31241a` | Titles, the written hand, the header | 13.57 | 14.76 | 12.21 |
| `inkPlain` | `#5c4630` | Body text | 7.99 | 8.69 | 7.19 |
| `inkQuiet` | `#74603f` | Captions, hints, an empty sheet's invitation. There is no fainter ink | 5.44 | 5.91 | 4.89 |
| `hairline` | `#b8933f` | Decorative rules only | 2.60 | 2.83 | 2.34 |
| `gilt` | `#8b651b` | Focus ring, active edge, control boundaries | 4.77 | 5.19 | 4.29 |
| `accentFill` | `#f4ac03` | The fill of the one primary action | 1.76 | 1.92 | 1.58 |
| `accentInk` | `#111111` | The words on that fill | 9.66 on the fill | | |
| `nameRed` | `#7a1616` | The Revolución name and the stamp's wax | 9.71 | 10.56 | 8.73 |
| `alert` | `#a63410` | Something failed and needs the participant | 6.08 | 6.61 | 5.47 |
| `shadow` | `#3a2a1c` | Every shadow, at a strength: `shadow(0.28)` is `rgba(58,42,28,0.28)` | | | |
| `smoke` | `#8b95a1` | The plume | | | |
| `lightKey` | `#fff7ea` | The key light: a window, upper left | | | |
| `lightFill` | `#ffe8cc` | The warm fill opposite it | | | |
| `lightRim` | `#f1f5ff` | The faint rim from behind | | | |
| `lightSky` | `#fffaf0` | The air from above | | | |
| `lightBounce` | `#eadfc8` | The air from below: what the desk gives back | | | |

Every value the plan's table gave was measured, and every one passes on the five surfaces as written. One was moved all the same. The plan gave the quiet ink as "about `#75613f`". That value is 4.82:1 in a well, but only 4.49:1 on the sheet's fibre, which is where an empty sheet's invitation is written (see 2.5). `#74603f`, one step deeper, is 4.55:1 there and 4.89:1 in a well. The two are 0.35 apart, which no eye can tell.

Nine roles were added because a builder would otherwise have had to write a colour: the two ends of the ground's wash, `alert`, `smoke`, and the five colours of the light.

### 2.2 What the measurement allows

- **Body text** is `inkLoud`, `inkPlain`, `inkQuiet`, `nameRed` or `alert` on any of the five surfaces. All twenty-five pairings hold 4.5:1; the least is 4.89:1.
- **On the primary action** the words are `accentInk` on `accentFill`: 9.66:1.
- **On wax or on a name plate** the words are `plate` on `nameRed`: 10.56:1.
- **A chosen answer or a short notice** may be `plate` on `inkLoud`: 14.76:1.
- **Gilt** is a mark, or large text: the focus ring, a control's edge, an active edge. It holds 3:1 on every surface (4.29:1 at the least). On anything that is not one of the five surfaces the focus ring is cased; see 7.
- **The header under the smoke** is `inkLoud` or `nameRed`. See 6.3.
- **Words on the sheet** are held to the sheet's floor, not to its flat tint. See 2.5.

The list of allowed pairings is `LOOK_PAIRS` in the look file. A pairing that is not in it is not allowed.

### 2.3 What it forbids

- **No hairline as a boundary.** `hairline` is 2.60:1 on the ground and 2.34:1 in a well. It decorates. A control whose only edge is a hairline has no edge; give it gilt.
- **No yellow writing.** `accentFill` is 1.92:1 on a plate. It is a fill and nothing else.
- **No gilt body text.** In a well it is 4.29:1. Gilt words are 1.5rem or larger.
- **One primary action on a screen.** The accent fill appears once. A second button is a plate with a gilt edge.
- **No colour for "good".** A thing that went well says so in plain ink with a tick. `alert` is the only signal colour, and it never works alone: it stands beside an icon and words that say what failed and what to do.
- **No fainter ink than quiet.** A control that cannot be used now is either not shown, or shown in quiet ink with words that say why. Nothing is greyed toward the ground.
- **No black shadow, and no neutral grey surface.** Shadows are `shadow` at a strength. Ash is a warm grey. The one neutral among the roles is `accentInk`, and it is only ever the words on the accent fill.
- **Pure black and pure white appear in two places only**, and neither reaches the screen as a surface, an ink, an edge or a shadow. `BAND_TINT` holds the two cigar bands' print, which owner decision D-7 keeps as it is; those colours are the label's own. `MAP_DATA` holds the three values a data map is written from (relief, a mask, packed channels); they are numbers, never shown as a colour. See 4.

### 2.4 The evening look

`EVENING_LOOK` holds the dim lounge as the scene stood on 2026-12-08: the same roles, its own colours. The evening setting passes it to `lookWith`, which lays it over the daylight look and keeps only real roles with real colours. All the same pairings are measured in it. Its tightest body pairing is `nameRed` on `groundLit` at 4.56:1. Gilt on its own plate, the focus ring's casing, is 8.98:1.

Three evening values are new, because the old scene never needed them: a name red that reads on the dark (`#d9624f`), an alert (`#f0907c`), and a shadow that is not black (`#070403`). They pass the spec. No judge has seen them on a still yet.

**The flavour colours are printed colours, and in the evening they stay on paper.** On the evening plate most of the wheel cannot be seen at all:

| Family | on the evening plate | Family | on the evening plate |
|---|---|---|---|
| `coffee-chocolate` | 1.00 | `fruit` | 2.47 |
| `earth` | 1.29 | `spice` | 3.25 |
| `nut` | 1.66 | `herbal-floral` | 3.37 |
| `smoke-char` | 1.87 | `sweet` | 5.03 |
| `wood` | 2.29 | `cream-bread` | 5.07 |

Six of the ten fall below 3:1, and no flavour ink or word ink reaches 4.5:1 there (3.15 at best). The evening well is no better. So the rule, in every look:

- **A hue, a flavour ink or a word ink is drawn on `HUE_PAPER`** (`#fffdf7`, the daylight plate), a printed card, and never on a dark look's own plate or well. A picker that shows the wheel asks `huePaper(look)`, never `lookVar('plate')`: it answers with the look's own plate where that carries every hue at 3:1 and every ink at 4.5:1 (every daylight surface does), and with the hue paper where it does not.
- **Words beside them on that paper are in the daylight inks**, read from `LOOK` by name. The evening's own pale inks are 1.26:1 (loud), 1.37:1 (plain) and 2.64:1 (quiet) on the paper.

The spec pins the failure on the evening plate, so this rule cannot be dropped without someone seeing why it was there.

### 2.5 The sheet and its floor

The hand is 1.375rem, which is not large text, so everything written on the sheet needs 4.5:1. The sheet is a plate, but it is not flat: its fibre tint (`#eadfc8`) is darker than a well, and the light across a lit sheet is uneven. So words on the sheet are held to the darkest the sheet may be under them, not to its flat tint.

- **`SHEET_FLOOR` is the fibre tint**, luminance 0.744. Every ink written on the sheet holds 4.5:1 there: the five body inks (quiet the least, 4.55:1), every flavour ink (4.53:1 at the least), every word ink (4.53:1 at the least) and every pen ink (8.13:1 at the least).
- **For the lit scene this is a number to tune against.** Where words are written, the sheet keeps a luminance of `luminance(SHEET_FLOOR)` or more in every setting. A still where the written area falls below it fails V2, even though every flat tint passes.
- **No words on the worn edge** (`#d8c7a0`, luminance 0.580). The quiet ink is 3.61:1 there and the lighter flavour inks about 3.6:1. The edge is wear, not a place to write. Pen inks still hold 6.44:1 there, so a stray stroke stays legible.

## 3. The ten flavour families

One hue a family, in the wheel's order.

| Family | Hue | Named for | on ground | on plate | on sunk | Its ink, for words | ink on the sheet's floor |
|---|---|---|---|---|---|---|---|
| `earth` | `#3b2401` | peat | 13.18 | 14.34 | 11.86 | the hue | 11.04 |
| `wood` | `#6d4704` | oak | 7.43 | 8.08 | 6.68 | the hue | 6.22 |
| `spice` | `#ac414d` | red pepper | 5.24 | 5.70 | 4.71 | `#a8404b` | 4.53 |
| `sweet` | `#bc7300` | honey | 3.39 | 3.69 | 3.05 | `#8e5605` | 4.56 |
| `coffee-chocolate` | `#130f0b` | espresso | 17.23 | 18.75 | 15.50 | the hue | 14.43 |
| `cream-bread` | `#868577` | oat | 3.36 | 3.66 | 3.02 | `#646357` | 4.58 |
| `nut` | `#672136` | chestnut | 10.27 | 11.17 | 9.24 | the hue | 8.59 |
| `fruit` | `#673f99` | plum | 6.90 | 7.51 | 6.21 | the hue | 5.78 |
| `herbal-floral` | `#1d7372` | herb | 5.06 | 5.50 | 4.55 | `#1f6e6c` | 4.53 |
| `smoke-char` | `#2c4266` | slate | 9.13 | 9.93 | 8.21 | the hue | 7.64 |

What the spec holds them to, and what they measure. The three kinds of colour blindness are simulated with the Machado, Oliveira and Fernandes matrices at full severity.

| Sight | Closest two of the ten | Apart | Needs |
|---|---|---|---|
| Full colour | earth and coffee-chocolate | 12.10 | 12 |
| Without the protan cone | earth and nut | 8.12 | 8 |
| Without the deutan cone | spice and herbal-floral | 8.26 | 8 |
| Without the tritan cone | wood and nut | 8.11 | 8 |
| Neighbours on the wheel, full colour | wood and spice | 15.11 | 15 |

Rules:

- **A hue never works alone.** A wedge, a dot or a bar always stands beside its family's word. Ten colours that all hold 3:1 on a pale ground and stay apart for every kind of sight sit near the limit of what colour can do; the word carries the rest.
- **A hue as a mark** is `flavourHue(family)`. Every one holds 3:1 on the ground, a plate and a well.
- **A hue as words** is `flavourInk(family)`: the hue itself for six families, and a deeper colour for the four whose hue does not hold 4.5:1 on the sheet's floor (spice 4.39, herbal-floral 4.23, sweet 2.84, cream-bread 2.81). Every ink holds 4.5:1 on every surface (4.87:1 at the least) and on the floor (4.53:1 at the least).
- **A family is one family however it is typed.** `Earth`, ` EARTH ` and `earth` all answer with earth's colours.
- **A family the wheel was not shipped with** borrows a shipped family's hue and ink, picked by its word, the same on every screen.
- **Hues are printed colours.** They sit on the hue paper in every look (2.4).
- **Cream is not cream.** A pale cream cannot hold 3:1 on a pale page. The family's mark is the colour of oat or stone. Likewise `nut` is the maroon of a chestnut's skin and `fruit` is plum.

### 3.1 Words that wear a colour

An aspect's word on the sheet may wear a colour, to help the eye find its line. It takes one of three `WORD_INKS`: the wheel's own slate (`#2c4266`), herb (`#1f6e6c`) and plum (`#673f99`), so the sheet and the wheel agree.

Only these three, because each of the other seven wheel inks would be taken for a colour that already means something here. Measured in full colour, each sits nearer to a role than two marks should be:

| Left out | Would be taken for | Apart |
|---|---|---|
| peat (earth) | the hand's own ink, `inkLoud` | 3.54 |
| oak (wood) | `inkPlain` | 4.86 |
| pepper (spice) | `alert`, the only signal colour | 5.90 |
| honey (sweet) | `gilt`, which may not be body text | 3.75 |
| espresso (coffee-chocolate) | `accentInk` | 1.19 |
| oat (cream-bread) | `inkQuiet` | 3.83 |
| chestnut (nut) | `nameRed`, the name and the wax | 5.67 |

What the spec holds the three to:

- **Body text** on every surface (4.87:1 at the least), on the sheet's floor (4.53:1) and on the hue paper (5.88:1).
- **Never taken for the name red, the alert or the gilt**, to every kind of sight: at least 8 apart, 10.73 at the closest (herb and gilt without the protan cone).
- **Always a colour beside the hand's own ink**: at least 8 from `inkLoud` to every kind of sight, 13.45 at the closest.
- **Apart from each other** to every kind of sight: 9.01 at the closest (slate and plum without the protan cone).
- **Apart, in full colour, from every other ink and edge role** (10.80 at the closest, herb and quiet ink) **and from every pen ink** (8.81, slate and blue-black).

What is not promised. For someone missing a cone, a word ink can fall near an ordinary ink: plum and plain ink without the tritan cone are 6.34 apart, plum and quiet ink 6.80, herb and quiet ink without the protan cone 6.65, and slate and the forest pen without the tritan cone 4.13. There the word carries the difference, as it always does.

**Words share an ink.** There are thirteen aspect words and three inks. `wordInk(word)` gives each word its ink, the same however it is typed. Today's words get:

| Ink | Words |
|---|---|
| slate | humidor, wrapper, pairing |
| herb | scroll, strength, vitola, burn, draw |
| plum | cigar, flavour, cut, light, moment |

The word, never the colour, says what the line is. Two lines in one ink are two lines, not one kind. The stamp's wax is not a word ink; it is `nameRed`.

## 4. Materials

Eight presets, by name: `leaf`, `paper`, `wood`, `brass`, `glass`, `ceramic`, `ink`, `leather`. The presets themselves are built in `look/materials.ts` (package W1-02). The look file holds what each is painted from.

| Material | Tints | Must read as |
|---|---|---|
| Leaf | The nine wrapper shades, lightest to darkest: claro `#d9b380`, connecticut `#d2a86e`, natural `#b98a52`, sumatra `#a4703c`, habano `#96603a`, colorado `#8a4f2f`, colorado-maduro `#6e3a22`, maduro `#4a2617`, oscuro `#2b1710` | Tobacco leaf: veining, and a soft sheen along the roll |
| Paper | sheet `#fffdf7` (a plate), fibre `#eadfc8` (the sheet's floor), edge `#d8c7a0` | Paper: fibre, no gloss. Words are written on the sheet and over its fibre, never on the edge |
| Wood | pale `#e3cfa8`, honey `#c49a5e`, walnut `#6e4a2c` | Wood: grain along one direction |
| Brass | bright `#d9b96a`, base `#b8933f` (the hairline), shade `#8b651b` (gilt) | Metal: a highlight that moves with the view |
| Glass | tint `#e3ece8`, rim `#a9bdb7`, pour `#c2832a` | Glass: a rim, and a hint of what is behind it |
| Ceramic | glaze `#f6f1e7`, shade `#d3c9b8` | Glazed and heavy: one broad soft highlight |
| Ink | sepia `#31241a`, blue-black `#1e2c44`, oxblood `#7a1616`, forest `#23402c` | What a pen is filled with. Each is body text on the sheet (10.56:1 at the least) and on its floor (8.13:1) |
| Leather | tan `#a66f3c`, cordovan `#5a2a20` | Leather: a fine grain, a dull sheen |

What a cigar burns to is beside them in `BURN_TINT`: ash pale `#dedad2`, mid `#a8a39b`, char `#5c5650`; ember hot `#ffe08a`, glow `#ff8a1c`, deep `#d6480a`.

Two more named sets cover what artifacts paint that is not a material:

- **`BAND_TINT`, the bands' print** (owner decision D-7: the artwork is unchanged). The Hypercomb band: paper `#07070a`, and gold as a run of three, pale `#ffe08a`, gold `#f8b73a`, deep `#d9860b`. The Revolución band: black `#000000`, white `#ffffff`, and its yellow, which is `accentFill`. These are printed on a paper label and belong to it. No surface, ink, edge or shadow of the journal takes one.
- **`MAP_DATA`, the values a data map is written from**: none `#000000`, mid `#808080` (the level a relief map calls flat), full `#ffffff`. A relief stroke is `rgba(MAP_DATA.none, a)` or `rgba(MAP_DATA.full, a)`; a mask starts from `MAP_DATA.none`; a tint that changes nothing is `toNumber(MAP_DATA.full)`. A map that packs one measure into each channel is written with `mapData(red, green, blue)`, each from 0 to 1: a metal map as glTF reads it is `mapData(0, roughness, metalness)`. These are numbers that happen to be written as colours. They never reach the screen as one, so they have no swatch.

These two are the only places the look names pure black or pure white.

Rules:

- **A material has no colour of its own.** Its veins, grain, wear and shading are mixed from its tints with `mix`, `deepen` (toward the shadow) and `soften` (toward the plate). `look/materials.ts` and `look/light.ts` hold no colour literal; the look's spec scans the folder and fails if one appears.
- **Brass is the only metal**, and it is the gilt family. There is no silver, chrome or steel.
- **The bands are unchanged** (owner decision D-7): the Hypercomb band and the Revolución second band keep their artwork, from `BAND_TINT`.
- **Only what the renderer supports.** Each preset detects what it needs at run time and has a plain fallback that still reads as the material. Every preset is judged on both Pixi builds and on the fixture with the float colour buffer missing.
- **The tints are starting points.** They were chosen on a flat swatch. The pilot stills at G1 are where a tint is corrected, in the look file, once.

## 5. Light and shadow

- **One key light, from the upper left, like a window.** `KEY_FROM` is its direction: x −0.5, y 0.75, z 0.45 (x to the right, y up, z toward the viewer). Its colour is `lightKey`.
- **A warm fill** from the other side (`lightFill`) and **a faint rim** from behind (`lightRim`). The air is `lightSky` above and `lightBounce` below.
- **Every shadow falls right and down**, away from the key, whether the stage casts it or the page paints it. Two shadows on one screen never disagree.
- **Everything that rests has a contact shadow.** An object with no shadow under it is floating, and that is a fault.
- **No black shadow.** A shadow is `shadow(alpha)`. The strongest painted shadow in the look is 0.4.
- **Height is shown by the shadow.** `elevation('contact')` is a thing touching the surface; `elevation('rest')` is a card or panel; `elevation('lifted')` is a thing picked up or under the pointer, and its shadow is longer and falls further.
- **Exposure is tuned on the blank sheet.** A measured pixel of the empty sheet must read as paper in every setting, and where words are written the sheet stays at a luminance of 0.744 (`luminance(SHEET_FLOOR)`) or more (2.5).
- **Light belongs to the setting, never to the stage.** A setting states its lamps and takes their colours from the look; the stage holds none.

## 6. Type

### 6.1 Faces

- **Source Serif 4** for titles and reading.
- **Inter** for controls and numbers.
- **The hand** on the sheet keeps the scene's script faces (Segoe Script, Bradley Hand, Snell Roundhand, Apple Chancery, Brush Script MT) and ends in Source Serif 4 italic, which is always there. The stack does not end in `cursive`, because a system's idea of cursive would be tried before the serif. A self-hosted script face is owner decision D-6 and is not part of this.

Both hosted faces are already served by the shell from `hypercomb-web/public/fonts`: Source Serif 4 upright and italic in weights 400 to 600, Inter in 300 to 700. The look uses 400, 500 and 600. Nothing is fetched from anywhere else.

### 6.2 Styles

| Style | Face | Size (rem) | Weight | Line | Used for |
|---|---|---|---|---|---|
| `header` | serif | 2.5 | 600 | 1.15 | The journal's header, painted into the scene. Large text |
| `title` | serif | 1.5 | 600 | 1.2 | A panel's, a card's or a picker's title. Large text |
| `lead` | serif | 1.125 | 400 | 1.5 | The first lines of a reading |
| `body` | serif | 1 | 400 | 1.55 | Reading |
| `caption` | serif | 0.875 | 400 italic | 1.4 | Captions and hints |
| `control` | sans | 0.9375 | 500 | 1.25 | Buttons, fields, answers |
| `label` | sans | 0.8125 | 600 | 1.25 | A small heading over a group; letters set 0.06 apart |
| `number` | sans | 1 | 500 | 1.2 | Counts, minutes, marks out of ten; figures of one width |
| `hand` | hand | 1.375 | 400 italic | 1.95 | The writing on the sheet and the box it is typed in; letters set 0.065 apart. Not large text |

Rules:

- **Sizes are in rem.** Never em, never pixels. A canvas, which has no rem, asks `fontOf(style, pixelsPerRem)`.
- **Nothing is smaller than 0.8125rem.**
- **Large text starts at 1.5rem.** The hosted weights stop at 600, so a heavier weight never makes smaller text count as large.
- **Three weights:** 400, 500, 600.
- **Numbers that line up** use the `number` style.
- **One layout engine** (package W1-30) measures and breaks lines for both the painted sheet and the box you type in, from the same `hand` style, so what you type is what is painted.

### 6.3 The header and the smoke

The header is large text, painted into the 3D pass so the smoke can cross it.

- **In daylight** the header is `inkLoud` (4.94:1 on solid smoke) or `nameRed` (3.53:1). Both hold 3:1 under any amount of plume. `inkPlain` on solid smoke is 2.91:1, which is why no body text ever lies under the plume.
- **In the evening** both the smoke and the words are pale, so the promise has a limit. The header is `inkLoud` only, and holds 3:1 under a plume up to half strength. The evening name red does not hold under the evening plume and stays out from under it.

## 7. Space, touch, corners, focus

- **Spacing steps, in rem:** `hair` 0.0625, `xs` 0.25, `sm` 0.5, `md` 0.75, `lg` 1, `xl` 1.5, `xxl` 2.5, `xxxl` 4. Gaps and padding come from these.
- **Touch:** anything pressed measures at least 2.75rem each way (`TOUCH_MIN_REM`). A small mark may sit inside a larger pressable area.
- **Corners** are the shell's own: `control`, `card`, `floating`, `pill`, `round`. They are small. Stationery has square corners.
- **Focus is always visible.** It is never shown by colour change alone and is never removed.

**The ring, bare and cased.** `focusRing()` is a 0.125rem gilt outline set 0.1875rem off the thing it rings. Bare gilt holds 3:1 on the five surfaces only (4.29:1 at the least), and on the sheet down to its floor (3.99:1). It does not hold on what the scene is made of. Gilt is the brass's own shade (1.00:1 against it), and against a habano leaf it is 1.01:1, tan leather 1.24:1, walnut 1.48:1; against the smoke 1.73:1, the wax 2.03:1, the accent fill 2.70:1, an alert 1.27:1 and a chosen answer in `inkLoud` 2.84:1. Of the 35 material and burn tints, bare gilt holds on only 10. In the evening, bare gilt on the paper sheet is 2.06:1.

So wherever the ring is not on one of the five surfaces, it is **cased in plate**: the gilt has plate on both sides, and its contrast is gilt on plate (5.19:1 in daylight, 8.98:1 in the evening) whatever is behind the two.

- **On the page:** `focusRingCased(look)`, which adds a plate `box-shadow` reaching from the thing's edge out past the ring (0.4375rem: the offset, the ring and a 0.125rem casing), under the gilt outline. The thing's own shadow goes under it: `focusRingCased(look, elevation('rest'))`. Bare `focusRing(look)` is used only where the ring lands on one of the five surfaces.
- **In the scene:** always cased. `focusLines(look)` gives two lines to draw along the object's outline, in order: a plate line 0.375rem wide, then a gilt line 0.125rem wide down its middle.

**A place something can be dropped.** `dropEdge(look)` is a dashed gilt edge 0.125rem wide, drawn just inside the place, so nothing clips it and it is not taken for focus (solid, set off) or for chosen (solid, with a tick). The edge is the whole signal. A plate, the sheet included, cannot light by its fill: it is already the lightest surface there is, and `groundLit` and `plate` are one value. On the open ground the fill may also go to `groundLit`, but that moves only 1.08:1 and is a hint, never the signal. The edge holds 3:1 on every surface, on the sheet's floor (3.99:1) and on its worn edge (3.16:1).

## 8. Motion

| Name | Time | For |
|---|---|---|
| `state` | 130 ms | A state change: hover, press, chosen, a drop edge appearing |
| `settle` | 220 ms | An object settling where it was put |
| `depth` | 360 ms | The step into depth, and the step back |
| `smokeLife` | 6200 ms | How long one wisp of smoke lives |

- **Arrivals ease out** (`EASE.arrive`, `cubic-bezier(0.2,0.7,0.2,1)`): quick to start, gentle to land.
- **The camera eases in and out** (`EASE.camera`, `cubic-bezier(0.65,0,0.35,1)`).
- **The page and the stage agree.** CSS takes `easeCss(ease)`; the stage asks `easeAt(ease, t)` for the same curve.
- **Smoke is slow.** It crosses the header and never lies over the sheet's body text.
- **Reduced motion.** `motionFor(true)` makes every change a cross-fade at 130 ms and tells the scene that nothing travels: the smoke holds still, the camera cuts, an object appears where it was put.
- **Nothing loops for attention.** Only the smoke and the ember move on their own.
- **No sound** (owner decision D-34).

## 9. Interaction grammar

| Gesture | Meaning |
|---|---|
| Press | Use the object. Its ask is `use`. |
| Drag | Pick it up, from the shelf or from where it lies. It lifts, casts a longer shadow and follows. |
| Drop on the sheet | It writes its part of the entry inline and offers shared answers. Its ask is `write`. |
| Drop on the surface | It is set down there and stays. |
| Press instead of drag | Every drag has a press path: focus the object, press, choose "write on the sheet". |
| Expand into depth | One press opens the object's picker. The depth is the object's own child tiles; the participant can switch to hexagons to see them. |
| Back | One press or Escape steps back one level, and leaves the scene only from the level it was entered at. Never more than two levels deep. |

How each state looks. A state is never shown by colour alone.

| State | In the scene | On the page |
|---|---|---|
| At rest, can be picked up | Stands a little proud of the shelf, with a contact shadow and a soft longer one | A plate with a gilt edge and `elevation('rest')` |
| Under the pointer | Rises; its shadow lengthens to `lifted` within 130 ms | The plate becomes `sunk`; the edge stays gilt |
| Pressed | Sits down to `contact` within 130 ms | The same, without the shadow |
| Carried | `lifted`; it follows the pointer | |
| A place it can be dropped | A dashed gilt edge (`DROP.width`) along the place's outline, within 130 ms. On the open ground the surface inside may also go to `groundLit`, as a hint only | `dropEdge()`. On a plate, the sheet included, the fill does not change: the edge is the signal |
| Focused | The cased ring: `focusLines()` drawn along the object's outline, a plate line with the gilt line down its middle | `focusRing()` where the ring lands on one of the five surfaces; `focusRingCased()` anywhere else (on a material, the smoke, wax, the accent fill, a chosen answer) |
| Chosen | A tick, and a heavier gilt edge | A tick beside the words; `sunk` fill with a heavier gilt edge, or `plate` words on `inkLoud` |
| The primary action | | `accentInk` on `accentFill`, once on the screen |
| Failed | | `alert` words with an icon, saying what failed and what to do |

## 10. Standards

- **The page starts nearly empty.** Nothing appears on the surface that the participant did not ask for or that the entry does not hold.
- **Nothing is truncated silently.** Text that does not fit wraps, pages, or says there is more.
- **Empty, loading and error states are designed.** A count is shown only when it is above zero. An empty wall shows an invitation.
- **Focus is always visible**, cased wherever it is not on one of the five surfaces.
- **Touch targets are at least 2.75rem.**
- **The scene does not hide shell chrome unless asked.**
- **Wall cards are stills**, never live 3D.
- **The header's text is painted into the 3D pass** so the smoke crosses it, and the same text is mirrored in the page for assistive tools.
- **Colour is never the only carrier.** A hue has its word, an alert has its icon and words, a chosen answer has its tick, a word ink has its word, a drop target has its dashed edge.
- **No sound.**

## 11. The rubric

Judges score stills against these twelve lines. Thresholds are tuned once on the pilot stills at G1 and then frozen. After the stage lands, every visual package runs a loop: capture, measure, judge, fix, at most three rounds, with before and after side by side.

| Id | Line | Passes when | What the look gives toward it |
|---|---|---|---|
| V1 | Light | The default setting's median frame luminance is at least 0.55. No more than 8% of pixels are below 0.05. | The daylight ground's luminance is 0.899, a plate's 0.982, a well's 0.804. The swatch sheet itself measures a median of 0.899 with about 5.2% of pixels below 0.05. |
| V2 | Legible | Body text is at least 4.5:1 and large text 3:1, measured on the still. | Every allowed pairing is measured in the spec, in both looks. Words on the sheet are measured against its floor, and the lit sheet keeps a luminance of 0.744 or more under words (2.5). A still that fails is using a pairing the look does not allow, or has light on it that the pairing did not expect. |
| V3 | Palette | No colour literal outside the look file. Judges see no off-palette colour: every colour in the still is a role, a hue, an ink or a tint, a mix of two of them, or one of those under the setting's light and shadow. Off-palette is a colour from a family the sheet does not have (section 1 lists them). | One file holds every colour, including the bands' print and the values data maps are written from. The spec scans the look's own folder now; the whole journal is to be scanned once the carve has moved it (see 13). |
| V4 | Material truth | Each material reads as what it is at normal size, on both Pixi builds. | The "must read as" column in section 4. |
| V5 | Light and shadow | One key direction. A contact shadow under every resting object. No black shadow. | `KEY_FROM`, `elevation`, `shadow`. The spec checks that every painted shadow falls right and down and that the shadow colour is neither black nor a neutral grey. |
| V6 | Composition | The header is centred. The cigar sits immediately to its left. Header and sheet lie in the central 60%; the cigar beside the header is exempt (D-39) and is held only to sitting beside the header and not being clipped. Nothing is clipped at any of the four viewports. | The spacing steps. The composition is jwize's ruling (D-27) and is not restated here. |
| V7 | Smoke | Inside the plume's box, the luminance difference between smoke-on and smoke-off stills is between 0.04 and 0.18. The header under the plume stays at 3:1. No body text lies under the plume. | On the daylight ground that window is a plume averaging about 5% to 23% of solid `smoke`. The header holds 3:1 under any amount of it. Section 6.3 gives the evening limit. |
| V8 | Clear to use | Every draggable shows it at rest. Hover and press show within 130 ms. Drop targets light. | The states in section 9 and `MOTION.state`. "Drop targets light" is judged on the dashed gilt edge of `dropEdge`, not on a change of fill: on the sheet the fill cannot change (7). |
| V9 | Depth | One press in, one press back to the same view. Two levels at most. | `MOTION.depth` and `EASE.camera`. |
| V10 | Words | Nothing silently cut. The longest locale fits. | Sizes in rem, the one layout engine, and no style smaller than 0.8125rem. |
| V11 | Reach | Complete by keyboard alone and by touch alone. Reduced motion honoured. 375 wide complete. | `focusRing`, `focusRingCased`, `focusLines`, `TOUCH_MIN_REM`, `motionFor`. |
| V12 | Frame budget | In the bench lane at 1440×900: median 55 frames per second or better, 95th percentile 22 ms or less with smoke running, first lit frame within 1.5 s warm. A low tier holds 30 at 375×812. | The three tiers by name: `low`, `mid`, `high`. |

## 12. Using the look

A builder imports the look and asks for roles.

```ts
import { SPACE, elevation, focusRingCased, fontOf, huePaper, lookVar, lookVars, lookWith, rem, toNumber } from '../look/journal-look.js'

// The look this setting asks for: daylight, with the setting's own changes laid over it.
const look = lookWith(setting.look)
host.style.cssText += lookVars(look)

// On the page: a role as a CSS variable, so a setting's look reaches it.
panel.style.cssText = `background:${lookVar('plate')};color:${lookVar('inkPlain')};font:${fontOf('body')};`
  + `padding:${rem(SPACE.lg)};box-shadow:${elevation('rest')}`

// A picker that shows the wheel sits on the hue paper, in every look.
picker.style.background = huePaper(look)

// In the scene: a role as a number.
lamp.color = toNumber(look.lightKey)
```

- **The scene's host element** is given `lookVars(look)` once, where `look` is `LOOK` or `lookWith(setting.look)`. Everything inside reads roles through `lookVar(...)`, so changing the setting changes the page with it.
- **The focus ring** is `focusRing(look)` where it lands on one of the five surfaces, `focusRingCased(look)` anywhere else on the page, and `focusLines(look)` in the scene.
- **A drop target** is `dropEdge(look)`.
- **A flavour family** is `flavourHue(family)` as a mark and `flavourInk(family)` as words, on `huePaper(look)`. **An aspect's word** that wears a colour is `wordInk(word)`.
- **A colour between two roles** is `mix(a, b, amount)`, `deepen(colour, amount)` or `soften(colour, amount)`. A veil is `rgba(colour, alpha)`. A shadow is `shadow(alpha)` or `elevation(level)`.
- **A band's print** is `BAND_TINT`. **A data map** is written from `MAP_DATA` and `mapData(red, green, blue)`. Neither is a colour for anything else.
- **To check a pairing that is not listed**, measure it: `contrast(a, b)`. If it is to be allowed, it is added to `LOOK_PAIRS`, and the spec then holds it.
- **To check two marks stay apart**, `apart(a, b, sight)` for each of `SIGHTS`.
- **A role is renamed or removed** only by bumping `LOOK_VERSION`. Adding a role does not bump it.
- **A value changes** in the look file, with its spec passing, and nowhere else.

## 13. What W0-05 measured and decided

- **The plan's palette stands, with one step.** Every value of section 7.1 was measured and passes on the five surfaces as written. The quiet ink moved from the plan's "about `#75613f`" to `#74603f`, so it also reads on the sheet's floor (2.1).
- **Nine roles were added** (2.1), and the list of allowed pairings was written down (2.2).
- **The sheet has a floor** (2.5). Everything written on it holds 4.5:1 on the fibre tint, and no word is written on the worn edge.
- **The ten flavour hues were chosen by search**, inside limits that keep each one true to its family, against four demands at once: 3:1 on three surfaces, 8 apart for each kind of colour blindness, 12 apart in full colour, 15 apart for neighbours on the wheel. A search with no family limits at all reached only about 10.8 for the colour-blind figure, so 8 with family-true colours is close to what is possible. Four families needed a deeper ink for words (3).
- **The hues are printed on paper in every look** (2.4). On the evening plate six of the ten cannot be seen.
- **Three word inks, not more** (3.1). The other seven wheel inks would each be taken for a role.
- **The focus ring is cased** wherever it is not on one of the five surfaces (7).
- **A drop target is shown by its edge** (7), because a plate cannot get lighter.
- **The evening look is recorded as it stood**, with three new values (2.4).
- **Material tints, wrapper shades, the bands' print and the data-map values were named** so no artifact needs a literal (4). The nine wrapper shades are the ones the Revolución site already paints.
- **The hand's stack no longer ends in `cursive`** (6.1).
- **No colour for "good", and no ink fainter than quiet** (2.3).

Not proven here, and by whom it will be:

- **V3 across the whole journal.** The spec scans `decor/look/` only. Files outside it still hold the dim lounge's literals until the carve and the packages of Wave 1 replace them. A tree-wide ratchet belongs to the integrator once that is done.
- **V1, V2 and V7 on stills.** They are measured on captured frames by the harness (package W0-07). The figures here are for the tokens, not for a lit scene. The sheet's floor (0.744) is the number the lit scene is tuned against.
- **The material tints, the casing and the three new evening values** have been seen on the swatch sheet and nowhere else. The judges' first look at them is G1.
