# View library

**Retired 2026-10-16 (jwize): the three document views this page introduced**
— Living Brief (`/brief`), Evidence Atlas (`/atlas`) and Knowledge Studio
(`/studio`) — together with their contents picker. Each word now answers that
its view is retired. A tile that wore one keeps its mark
(`visual:document:living-brief`, `visual:document:evidence-atlas`,
`visual:document:knowledge-studio`) and every category, pheromone and note it
read; nothing renders the mark any more, and the Beehaviors panel no longer
lists it. Their modes stay as tombstones in `view-mode.service.ts`, so a
browser that saved one cannot boot into a blank canvas.

Nor does the Beehaviors pool offer them (jwize, same day). The pool lists
every lit kind no module declares as a *foreign* behaviour waiting on its
module, and a retired view leaves exactly that record behind: its mark was
lit while it lived, and the lit-list is never rewritten. Each retire record
therefore names the mark its view wore (`RetiredWord.kinds`), and
`show-features` asks `SlashBehaviourDrone.retiredKind(kind)` — only after its
live census missed, so a module that brings a kind back is listed as live —
before it lists a kind as foreign, in the pool and in a tile's own list alike.

What remains on this page is the Views window, and it is retired too.

## Views toolwindow

> **Retired 2026-08-20:** the Views window (`views-viewer/`) was deleted
> (commit `3e27825bb`, "the icon is the layer's default view, and views come
> home"). Views are rows in the Beehaviors panel now, on a blue ground, and
> `/views` opens that panel on the layer you stand on, narrowed to views. The
> ON/OFF pill became the bulb, the show control the hover Open, the default
> the row's icon, Current layer / Hierarchy the manage strip, and the filters
> the lens — see `behaviors-view-simplification.md`. The rest of this section
> records the window as it was.

`/views` opened the docked Views window. It followed the current category and
discovered render views from `VisualBeeRegistry`, so newly installed view
behaviours appeared without another hardcoded catalogue.

The window **stayed open while you looked at a view**. Clicking a row showed
that view in the container beside the window; clicking the row that was
already showing put the hexagons back. Only one view shows at a time — the
view mode is a single value, so choosing one stops the last, and flipping
between two views is two clicks with nothing to reopen in between. Every full-screen view
surface (website, tree, tutor, slides, workflow) reads `--hc-inset-left` /
`--hc-inset-right` — the CSS mirror of the `viewport:inset` contract every
docked toolwindow already emits — so an open panel is beside the view, never
over it. That is also why the **pheromone window works inside a full-screen
view**: the panels sit at the shared toolwindow layer above the view surfaces,
and the surface makes room.

Rows were ordered **on first, off at the bottom**, under **Active** and
**Inactive** headings, with All / Active / Inactive filters above the list.
Each row carried an ON/OFF pill (attach or remove the behaviour) and, once it
was on, a show / back-to-hexagons control. Turning one on writes its view
declaration onto the layer you are currently inside. Turning a view off
removes only the declaration. Categories, pheromones, notes, and child tiles
are never removed.

A view that declares both reaches (`sourceScopes: ['layer', 'hierarchy']`)
offers **Current layer** or **Hierarchy** on its row's manage strip; the
choice rides the declaration as `payload.sourceScope`, so it is historical,
adoptable, and stable across reloads. No view declares both today — the three
retired views were the ones that did.

After a view is applied, return to the parent and click that tile: a view that
opens on tile click opens in place instead of navigating into the ordinary
child hexagons. Closing the view leaves you on the parent where you opened it.
Views that need an authoring flow instead of a simple attachment show their
slash command. Opening a view did not automatically open the Views window.

A view opened from anywhere else — a tile icon, a slash command — still read
as **SHOWING** in that window, even where the behaviour was not attached at the
cell you were standing on. The window reported what was on the container, never
only what it wrote itself.

The implementation lives in:

- `hypercomb-essentials/src/commands/view-source-scope.ts`
- `hypercomb-essentials/src/commands/views.queen.ts`
