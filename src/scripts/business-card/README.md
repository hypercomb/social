# The business card page

The page every business card wears ([business-card.md](../../documentation/business-card.md)),
kept in parts and put together into the one document that is served
([page-parts.md](../../documentation/page-parts.md)).

```
node scripts/business-card/build.mjs              writes .tmp/business-card/page.html and prints its signature
npx vitest run scripts/business-card              its specs
```

| Part | What it is |
|---|---|
| `page.shell.html` | the markup, with a `/*part:…*/` where each other part goes |
| `page.css`, `themes.json` | how it looks |
| `card.js` | the page: the open card, the list, editing, keeping, the groups' swipes, and what the chat may do (`chatPage`) |
| `card-reader.entry.ts` | reads a card at its address, with the hive's own checks of signatures and of who published it, bundled |
| `card-reader.core.ts` | the names the reader takes from core, and nothing else of core: the page must not carry the code that loads a hive's keys, and the build stops if it does |
| `card-chat.entry.ts` | the chat, bundled: `card-chat.ts` on the shared part, `hypercomb-essentials/src/interview/` ([interview.md](../../documentation/interview.md)) |
| `card-chat.look.ts` | the chat's styles, in the card's colours |
| `groups.ts` | groups of people: what is kept, who is next, who is meant by typed words. Pure |
| `animation.js` | the 3D card and its world |
| three.js | bundled from the installed package. Its signature is pinned in `build.mjs`: a new version stops the build until somebody has looked at the card |

## What a door asks of the page

A card's door runs the page by the hashes of its scripts, and answers with
nothing when it refuses one. The build holds the whole page to the same rule
and stops, saying which part or script is at fault, before it prints a
signature: one document under 2,097,152 bytes, no script from elsewhere, no
`<!--` or `<script` inside a script, and none of these or `</script` in any part.

`build.spec.ts` also checks that the page finds every element it asks its shell
for and takes every class it puts on the document off again when the hive
removes it, and runs the reader the page carries against a small signed card,
and against one whose bytes were changed. It also expects no comment to stand
before an at-rule in the built page's styles, and passes them through the
hive's own scoper: a hive on an earlier revision loses any at-rule a comment
stands before.

`page.spec.ts` runs the built page itself, in a window of its own with the
scene stood in for: what it does when this browser has no room left, what a
page the hive has taken away must not do (write, draw, say, finish its
scribble pad, show its scene), and how cards come in from a file. It reaches
into the page by a handle put in beside `window.businessCard`, and says so
plainly where the build no longer has the words it looks for.

## Looking at it

Serve `.tmp/business-card/` from this machine and open it. With no hive around
it the page reads the site's card from a `card.json` beside it. People and
groups are kept in that address's own storage.

## Getting it onto a card

The build puts nothing in a hive and publishes nothing. Wearing the new page is
the participant's own act:

1. In the hive, put the page on the tile
   (`say.cjs "website page {page.html}" --file page.html=<path>`, or a workspace commit).
2. Look at it there.
3. Share and publish the tile. A door with powers turned on names one page
   signature, so its owner turns them on again for the new page.

Several tiles may wear a card page. Each moves only when its own tile is changed.
