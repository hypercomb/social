# Journal decorations — three-dimensional artifacts a journal tile asks for

The cigar journal opens as a scene. What stands in the scene is a set of
decorations, each its own artifact: the first is a lit cigar with a full ash
and smoke. Code: `hypercomb-essentials/src/revolucionstyle.com/decor/`.

## The three parts

| Part | File | Owns |
|---|---|---|
| Artifact | `cigar-decor.ts`, `scroll-decor.ts` | Everything one decoration is: shape, painted surfaces, motion, what a press does. Imports no renderer; the 3D library is lent to it. |
| Frame | `decor-stage.ts` | The renderer, room light, a camera that stands still, and a SPOT on the surface for each artifact (where its middle goes, how wide it is drawn). Each artifact is turned on its own: drag it to turn it, wheel or pinch over it to bring it closer. Takes one artifact or many. |
| View | `journal-scene.drone.ts`, `journal.queen.ts` | The `journal` view: which decorations a tile shows, the way out, the `/journal` word. |

The contract between them is `decor.ts`: a `DecorArtifact` has a `name` and
`make(context)`; what it makes has a `node`, an `extent`, `update`, an optional
`tap` and `dispose`. It may also say how it likes to be looked at (`rest`),
that it carries words (`write`, and `page` for where on it they go), and a
press may ask the frame for something back (`DecorAsk`: `write`). A new decoration is one file that exports an artifact and
one line adding it to the registry (`@revolucionstyle.com/DecorRegistry`, also
reachable by a community module through IoC). No frame is edited.

## The page

The journal page is one scene. On the header line the cigar stands small to
the LEFT of the journal's words (the tile's title, else its name), as the
journal's symbol. The WORDS are centred on the page and the cigar hangs to
their left; it does not push them off centre. Under the line the scroll takes the
room that is left. The header lies behind the scene's clear canvas, so the
smoke crosses in front of the words. No hint line, no panel. A tile that IS a
decoration shows it alone, filling the room.

## The scroll

`scroll-decor.ts`: two rollers with gilt ends and a sheet of parchment torn
down both sides, all painted on canvas. A press on a roller rolls it up or
lets it down. A press on the open page asks to write: the view lays a clear
writing box over the page in the same hand, and when the pen is put down
(click away, or Escape) the words are painted into the sheet, so they roll
and turn with it.

The hand is open: room between the letters and between the lines. The first
line is the cigar's name, in its own red over a small flourish. A line that
opens `Part:` has that word in the part's colour; the colour is taken from
the word itself (the same word, the same ink), so no list of parts lives in
code. An empty page says, faintly, to press and write
(`view.journal.scroll.invite`). Colours show once the pen is down; the
writing box itself is one ink.

The words belong to the scroll's own tile: the child of the journal named
`scroll` (the trait's filler), or the tile itself when the tile is the scroll.
While the journal has no `scroll` child (the view's own version is standing
in), the words are kept on the JOURNAL's tile instead: a layer at a place no
tile's children name is reached by nothing, so it would not travel when the
journal is shared. When a `scroll` child is made later, words kept on the
journal are still read until the child has a page of its own.
The tile's layer holds, in its `page` slot, the signature of the words; the
words are a resource. Every save is a commit, so every version of the page is
in the tile's history. They are NOT the tile's notes: a tile's notes belong
to its word (every tile named `scroll` would read the same page) and are a
list that is added to, where a page is one thing that is rewritten. A page
written before the slot existed is read once from the tile's first note.
Writing does not make a `scroll` tile appear among the hexagons.

The scene is pinned to the tile it was opened on: what it reads and keeps goes
by that tile, never by where the participant has walked since, and walking to
another tile with the view up rebuilds the scene for that tile. However the
scene is left (Escape, the back gesture, a walk away), words still under the
pen are kept first. An emptied page is kept as empty words, so it stays empty.

## Aspects

`aspect-decor.ts`: each aspect of a cigar is its own artifact, a wax seal on
a shelf down the right of the page — `humidor` (which cigar, from the kept
catalog), `flavour` (the flavour wheel's families), `strength`, `wrapper`,
`vitola`, `burn`, `draw`, `pairing`. Each is a trait of the journal like any
other decoration.

An aspect artifact carries `aspect` (decor.ts `DecorAspect`): the word its
line opens with, and the decisions it offers. Drag a seal onto the page (or
press it) and its decisions come up beside the page; each one chosen is
written into the page's words by `writeAspect` — a new `Part: decision` line,
or added after a comma to the line already there. `humidor` sets the first
line instead. An aspect with nothing to choose among (`pairing`) opens its
line and hands over the pen.

The choices are tiles too: every tile under the aspect's own tile
(`<journal>/burn/...`) is offered ahead of the ones the artifact came with,
so a decision is added among the hexagons, not in code.

The frame knows none of this. It only knows an artifact may be `portable`
(carried by a drag, then it goes home) and reports where one was set down.

## Which decorations a tile shows

Decorations are **traits** ([traits.md](traits.md)). The `journal` view declares
the words it wants (`JOURNAL_TRAITS`, today `cigar`); a tile can be given more
with the `trait` word. Each trait whose word names a registered decoration is
drawn, in order. A child tile named for the trait fills it, so the journal
tile's children are the parts of its scene. A tile whose own name is a
decoration shows that decoration alone: walking into `cigar` under the journal
shows the cigar by itself.

That is also the address. With the journal on a subdomain, a trait is one
label further in: `cigar` is a trait of `cigar-journal`, so the cigar alone is
`cigar.cigar-journal.<host>` and the whole scene is `cigar-journal.<host>`.
(The subdomain itself is not set up by this change.)

## Two ways in, one journal

The journal is reached two ways and both must keep working (jwize,
2026-12-06):

- **From the Revolución website, linked as usual.** The journal is a tile in
  the site, and it wears the journal mark (`/journal here`,
  `visual:journal:scene`), so it opens as the scene from where it sits like
  any other tile that opens as a view, and leaving it comes out on the site.
- **Alone, as an app for writing entries.** The same tile at the root of its
  own subdomain: nothing of the site around it, only the page.

It is one tile and one set of words, never a copy for the app. So nothing in
the scene may lean on the site being around it (a header, a menu, a parent to
go back to), and nothing may lean on being alone.

## The cigar

Units are about a centimetre. It lies along its own X axis, head at -X, lit
foot at +X. Every surface is painted on a canvas when the artifact is made, so
it fetches nothing:

- **Leaf** — colour and relief are painted from the same strokes
  (`paintWrapper`), so veins and the spiral lap are lit where they are drawn.
  The lap is also a real step in the shape (`leafSurface`).
- **Bands** — the main band is Hypercomb (black, gold comb, the mark as the
  seal); the narrow second band is Revolución in the colours of their site
  (white, black, yellow `#f4ac03`). Each is painted twice, once in ink and
  once as a map of where the gold is; the second band has no metal.
- **Ash** — the cigar's full width to a blunt, flat end; rings cut where the
  paint darkens (`ashGrooves`).
- **Fire** — a glowing thread at the burn line, the cherry under the ash, a
  small light and a halo.
- **Smoke** — particles that all read one slow field, so they leave as a
  ribbon and break up with height.

A press on the ash knocks it off (the cherry shows, a new ash grows back in
about 48 seconds). A press anywhere else is a draw: the ember flares and a
thicker breath of smoke follows.

## Not done yet

- A filling child only names the decoration; it cannot yet carry its own
  version of it (its own code or settings as a resource).
- The scene has no table, ashtray or second decoration to stand beside.
- The scroll holds one page; words past the bottom are left off. It does not
  yet grow longer as more is written.
- Aspect words and their built-in decisions are English only.
- Choices from child tiles are wired but were not exercised in a hive with
  such tiles.
- Nothing is shared across hives yet: no canned decisions read from other
  hosts, no posting of a journal. No shop.
- One page per journal: an entry (one smoke) has no tile of its own yet.
