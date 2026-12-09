# The cubes view

*The place you stand on, shifted out of the grid into 3D: every tile a cube
with an input and an output, the tree of this lineage standing in space. Turn
it side-on and the same cubes are the icons of a file tree: the tree of code
of the branch you stand on.*

`/cubes` toggles it; `/cubes page` and `/cubes side` choose the arrangement, as
do the **3D** and **Side** buttons on its bar. The renderer is
`hypercomb-essentials/src/presentation/tiles/cubes-view.drone.ts`; where every
cube stands is `cube-structure.ts` (pure, specced); the rows of code under a
tile are shaped by `cube-code-rows.ts` (pure, specced); the pixels are
`cube-scene.ts` (what it keeps and where it leaves the camera are specced
against a 3D library made of plain objects).

---

## What a cube is

A tile, with two faces that mean something.

- **The input** is the face a tile is entered through, the one it turns to you
  on the page. A small teal pin stands in the middle of it.
- **The output** is the opposite face. What the tile holds comes out of it: a
  pin stands on it, and a link runs from that pin to the input of each tile
  inside (out, across, in, square at the turns). The pin is steel when the
  tile only holds tiles, and amber when the tile **makes a face of its own**:
  a website, a view, a behaviour it carries. The name by the cube says which.

So the views, websites and behaviours are read where they are made: on the
output of the tile that carries them, in the structure they come from. What a
tile carries is read where it is written: one pass over the tile's own
decoration records and its layer's slots, through the registry of views
(`VisualBeeRegistry`). It is read for every cube that has a path, in both
arrangements, a few tiles at a time. The grid's index of kinds
(`hasDecorationKindAt`) is not asked: it is warm only for the page being
drawn, and the rings behind it read as carrying nothing. Nothing here keeps a
list.

**Every cube keeps its tile's picture, on all six faces.** A face is drawn once
per tile: the picture cover-fitted and inset in a dark face, its edge
*feathered* so it does not stop abruptly, and a thin rounded *liner* round it
in the limb's colour. The border is the face's own design, the same on every
side. It is never a part standing off the cube. Each side face runs the picture
upright as you come to that face, so the page read from the front and the tree
read from the side both show the tile. A tile with no picture takes the
stand-in the grid would paint.

## One tree, two arrangements

Depth runs along one axis in both: a level deeper is further away from you.

| | where the cubes stand | how it is seen |
|---|---|---|
| **3D** (`page`) | the page's tiles at their own hexagon seats, each tile's own tiles gathered behind it, smaller | in perspective, to turn and move around |
| **Side** (`side`) | the same cubes as a file tree: one row per tile, a step in per level, the lineage from the hive down to where you stand at its head, and under each tile the rows of its code | from the side and flat, so a cube is a square with its input on the left edge and its output on the right, its name beside it |

Going from one to the other is the cubes sliding into rows while the camera
swings round to the side and its lens narrows; at the end the view goes flat
(orthographic). It is never a second drawing. A wheel notch or a drag during
that swing takes the camera in hand, and the turn onto the side is finished at
once: nothing else could finish it (the side view does not turn), and the rows
of code are laid against a tree seen flat. In 3D a swing taken in hand stops
where it is, as before.

**The shift from the grid** is one shape too. A cube's outline is twelve points
that stand on the tile's hexagon when the view opens and on a square when it
has settled, while the slab thickens to a cube. The view opens looking at the
grid exactly as the grid was drawn (its own pan and zoom, read off the same
transform the tile names follow), so the tiles are hexagons where they stood;
they square up, the rings behind them grow out, and the camera comes round.

## The Side arrangement is the tree of code

> "on the treeview it is a special view so the cubes can act as icons but
> really the tree of code is what is exposed in a nicely organized tree for
> any branch" (jwize, 2026-12-03)

Seen from the side a tile's cube is the icon beside its row. Under that row,
indented one step and **before** the tile's own tiles, stand the rows of what
the tile is in code. They are DOM text laid against the cubes, never meshes:
a glyph, the name, a quiet word for the kind, a quiet size.

### The rows, and where each comes from

| rows | what they are | read from |
|---|---|---|
| **tile** | one per tile, the cube its icon | the page's own answer and the tree's walk, as in 3D |
| **makes** | one per behaviour, view or website the tile carries, with its slash word as a quiet tail. It shows no size: the record is a pointer, and its few bytes are not the size of the website | the tile's decoration records (the layer's `decorations` slot, each record read once by signature), the slot a view names and the `website` slot, through `VisualBeeRegistry` (`makesRows`). A kind no view owns is a mark the tile wears (a tag, a title, a reference, a default view) and is not a row |
| **made of** | the tile's composed parts: its page with the shell, scripts, style sheets, traits, pictures and named resources; its card with its fields; its other traits; its files, each with its size | the hive's own composer, `composedParts` (`assistant/composed-parts.ts`), the same one the chat's code tree draws from, with the hive's reader (`hiveParts()`) for everything but one answer: a tile's own tiles and files are read by this view, off the layer (see *Reading*). Child tiles are left out: here they are cubes. The composer lists a page's FILES; the code still written INTO the page (each style sheet and script never moved out, and the markup of a page that was never broken into parts) is read with the hive's own outline of a page (`pageOutline`, `files/page-parts.ts`) and hung under the page's row, named as the hive reads it (`markup.html`, `style-1.css`, `script-2.js`) and sized in bytes (`pageBlockRows`) |
| **source** | under a *makes* row: the running code that quotes its kind, as folders, files and the quoting lines | `codeQuoting(kind)` on the hive tree reader, asked by its key so the reader's module is not loaded for it (`sourceRows`). With no reader, one quiet row says the code is not loaded yet |

The *makes* rows are the same reading as the amber output pin and the words by
a tile's name: one pass feeds all three.

### Unfolding

- A tile's row has a twisty, by its name, when the tile holds tiles or has
  rows of code. Tiles stand open down to the walked rings. A name with no
  twisty keeps the twisty's place, so the names of one column line up and
  none steps aside when its tile's code arrives.
- Folding a tile draws everything under it into its row: its code rows go, and
  its tiles collapse onto it. In 3D nothing changes.
- A tile whose own tiles were not walked has a closed twisty. Opening it walks
  **one ring deeper** (`expandNodes`), so the tree goes as deep as the branch
  does. The ceiling of 360 cubes holds; a tile that could not be opened for it
  says so in a quiet row.
- A tile's first rows of code (*makes* and *made of*) are open. The **source**
  under a *makes* row is shut until it is pressed, and is read then.
- The tiles on the way down to where you stand keep their code shut until
  their twisty is pressed, so the tree opens on the branch and not on the code
  of everything above it. Their twisty folds only their code: the way to where
  you stand is never folded away. So, shut, it is drawn as the glyph for code
  and not as a chevron, which would say the branch standing open under it is
  closed. One opened onto nothing says so in a quiet row (“Nothing else
  here.”), and keeps saying it while the hive is read again.
- What is unfolded is kept by stable keys (the tile's path, then the row's own
  key), never by a cube's number, so it survives a rebuild and a step to
  another place. Stepping into a folded tile opens it.

### Presses

- The twisty, or a row with rows under it: fold or unfold.
- A row with nothing under it opens what it is in the hive's inspect surface
  (`openChatCode`, loaded on the first press): a file or a resource, a source
  file at the quoting line. The glyph of a row that also unfolds (a page, a
  source file, something the tile makes) opens it the same way.
- A tile's cube keeps its press: a click enters the tile, the right button
  steps back.
- The wheel and a drag over the rows still zoom and move the scene.

### Reading

Nothing is written, and nothing is read for the code while the cubes stand in
3D, except what a tile makes (the pins need it). On entering Side the shown
tiles are read from the head of the tree down, three at a time; rows appear as
they arrive and the tree is laid anew at most a few times a second. What was
read is kept per tile path and read again after the hive changes (`cell:added`,
`cell:removed`, `content:wrote`, `decorations:changed`, `history:marker-wrote`,
a change of the page's cells); the rows on screen stand until their new reading
arrives. The limit counts every read that is out, whichever turn of reading
began it: a read left behind by a newer turn still runs to its end, and still
holds its place.

**A tile's own tiles and files are read here, not through the hive tree
reader.** That reader (`HypercombHiveTreeReader.readNode`) is the one every
conversation shares, and each of its reads of a tile keeps a snapshot for the
assistant to check its work against, in a table of 256 that drops the oldest.
A sweep of this tree reads more tiles than that, so it would push out the
snapshots of a chat open beside the cubes and the assistant's next step would
be refused as if the tree had changed. The view reads the level itself
(`resolveLevelLayer`, `childLayersOf`) and the tile's attachment records
(`listAttachments`, newest file of each name, `tileFiles`), which mints
nothing. The source behind a *makes* row is still asked of that reader
(`codeQuoting`), which keeps no snapshot.

If the modules behind a tile's parts cannot be loaded, the failure is not
kept: the next turn of reading asks for them again.

### Laying it out

The file tree hangs from its **head**: row 0 stands still and every row is one
step lower, so opening a row never moves what is above it. A tile's code takes
the rows straight under it (`layoutCubes`, `codeRows` and `folded`).

It is framed the way a page of text is (`fitTree`, pure and specced): a cube
is fitted between 13 and 16 pixels (about the height of a row's text, so a row stands about 21 pixels under the last) whatever the tree holds, because here a
cube is the icon beside a row; the head hangs a little under the top of the
view; the trunk stands three and a half cubes in from the left, and the head as far under the top, because every row
runs its text out to the right. A tree too tall or too wide for the view is a
drag away. So rows that arrive never change the fit of a tree taller than the
view, and a refit to where the camera already stands draws nothing.

Opening a row only moves the cubes (`CubeScene.repose`): no mesh and no face is
made again, and the camera stays where you put it. Until you move the camera
or fold something, it follows the tree while the first reading fills it in.
The same holds for a rebuild: any write in the hive that moves no tile comes
back as the same cubes, and they are only stood where the layout has them.
Cubes that differ (a tile added or removed, a tile opened a ring deeper) are
built anew, but each tile that stood before keeps the face it wore
(`cubeFaceKey`: its path, depth and limb), and a picture handed in again for a
face that already wears it is not decoded or composed again. A cube whose
tile lost its picture is told so, and goes back to its bare face.

The rows are placed on every frame from where the scene draws each tile, and
only while the view has come to rest flat on its side: they are hidden during
the swing. Only the rows on screen have an element; one is filled again only
when what it draws changed, and it ends at the view's right edge at the
latest. None is drawn when a row would be under 13 pixels tall, and a tile's
name goes at that same height and not before, so rows of code never hang
under squares with no name. Down to it the names follow the rows' own text
size. At most 400 parts are listed under one tile; the rest are counted.

## The same engine as the grid

- The place is the hive's one location. The view follows it; it never closes
  on a move.
- Ring one is the grid's own answer for the page (`page-cells.ts`), so every
  filter, hidden tile and the participant filter apply with no code here, at
  the seats the grid drew. The rings under it are the tree's walk
  (`tree-walk.ts`), three deep, at most 360 cubes; a tile opened in the Side
  arrangement is walked a ring deeper.
- A click on a cube enters that tile: a tile of the page through the grid's
  own enter (`tile:enter-request`), a deeper one by its path, a cube on the
  lineage above by walking back up to it. The address moves.
- The right button and the back button step back out one level. Only at the
  level the view was opened on do they leave it for the hexagons.
- Nothing is written from this view.
- A page with no tiles says so (“Nothing on this page to stand as cubes.”) in
  3D only. In the Side arrangement the lineage and the place stand, and the
  place's own code is listed under it.

Drag moves the structure, the wheel zooms on the pointer, and a right-drag or
shift-drag turns it (the side view is flat and does not turn).

Which cube is under the pointer is worked out here, a ray against each box:
the shape is rewritten as it morphs, and the 3D package's own hit test reads a
shape's first bounds and never finds it.

## Not built yet

- Opening what a tile makes from its output in 3D (there the name line is
  read-only; in the Side arrangement its row opens it).
- Behaviours a tile inherits from the tiles above it (a branch-wide website, a
  cascading view) are listed on the tile that carries them, not on each tile
  under it. Whether a behaviour is dormant or hidden is not shown.
- Behaviours no view of the registry owns (the Beehaviors panel's own table of
  capabilities) are not rows.
- A source file lists the lines that quote the kind, not the whole file, its
  size, or what the file talks to (emits, listens, asks for).
- The rows take presses only: there is no keyboard walk of the tree, and no
  search in it.
- Links are hairlines; they do not yet thicken with what they carry.
- The web shell's no-eval Pixi path is checked for the lift view only.
- A page whose tile carries a view of its own may take the surface when you
  step into it, as on any walk.
