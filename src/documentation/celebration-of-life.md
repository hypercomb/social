# Celebration of life

> **2026-12-29:** people write to a celebration by its keeper's invite link: [invite-links.md](invite-links.md).

> jwize, 2026-12-24: "The memorial is supposed to be a communally hosted space for people who have passed where their families can share the responsibility of curating and backing up and sharing these peoples lives." Its name: "celebration of life network".
>
> And before it: "it's not even the memorial app than it is the standard way of creating a view and sharing information posted by people across servers"; "The layout represents the view of the memorial and should be interchangeable"; "We can send a link as an invite to post information and then share our view which is dependent on the host to moderate and then therefor make live"; "Just like the cigar journal interface or very similar".

> And after it: "Think about this being an application the target chat / app style and the sharing and following aspect"; "I think this one should be very similar to the Cigar Journal app because you're just adding types of resources that show up in some sort of view That's the main consideration."

A celebration is an application: a tile opened as a place people are invited to post to, added to by Chat or by App. **It is the cigar journal's own view with other types of page in it.** The strip of pages, Chat, App, the page being written, My entries, All entries and Waiting are the journal's (`revolucionstyle.com/decor/scene/pages/`), mounted as they are. The celebration brings its types of page, the people who keep it, and a head that says whose life it is. It is kept by several hosts at once, and nobody's host is the one it lives on. Who keeps it is never a list: a keeper **shares** it, and the people who **follow** that keeper can keep a copy. The celebration of life is the first use: a memory book and messages for the family. Nothing in the code below knows that. What may be posted, and how it looks, are documents the celebration names.

Code: `hypercomb-essentials/src/celebration/`. The approval step it shares with the cigar journal: `hypercomb-essentials/src/pools/waiting-*.ts`.

## What it is made of

Four documents, each one JSON object with one signature (I1), each saying what it is by its own first key (`celebration/celebration-document.ts`).

| Document | First key | Lives | Holds |
|---|---|---|---|
| The celebration | `"celebration": 1` | The tile's `celebration` slot | `id`, `title`, `words`, `picture?`, `look?`, `templates[]` |
| A template | `"celebration:template": 1` | A resource, named by the celebration | `meaning`, `description`, `view`, `fields`, `order`, `prompts` |
| A page | `"celebration:page": 1` | A tile under the celebration, and a member of the template's pool | `of`, `meaning`, `values`, `when`, `salt`, `pictures?` |
| A look | `"celebration:look": 1` | A resource, named by the celebration | `name`, `colours` |

**The id.** A celebration's `id` is drawn once and never changes. Every copy of the celebration carries it, on whichever host it lies, and a page says which celebration it belongs to by wearing that id (`of`). That is a mark the page wears, never a parent that holds it, so the same page belongs to the same celebration on every host that carries it.

**A template is a type of page, and the meeting's contract.** Its shape is the one the meeting's memory book already uses (`hypercomb-relay/blossom-worker/session-contract.js`, `meeting-catalog.js`): a `meaning` and the trait words with what each holds. The two that ship are `life:memory` (fields `memory`, `signature`) and `life:condolence` (fields `message`, `signature`), the same names and the same fields as the meeting's. A page made here and one posted in a meeting are rows of one table (T9). A celebration with another kind of thing to post names another template; nothing else changes.

**A look is data, never code.** A look is a name and colours, each a `#rrggbb` under one of the journal look's own names (`revolucionstyle.com/decor/look/journal-look.ts`: `plate`, `ink`, `brass`, ...). Worn, it is the journal's look with those colours laid over it (`celebration/celebration-style.ts` `lookStyle`), so a look that names two colours draws whole, and a colour the journal has no name for is passed over. Two ship (`celebration/celebration-kinds.ts`): **Day**, which names none, and **Evening**, the journal's own evening. A celebration names its look by signature, so wearing another is naming another.

**Strict.** Any of the four may arrive from a stranger's host. A reader refuses what the format does not say, refuses bytes that are not spelled the one way the writer spells them, and refuses bytes that do not hash to their name. Nothing is mended.

## How a page becomes live

A page is live where a keeper offers it. There is no other meaning of "approved".

1. **A keeper writes one.** In their own hive the page is kept as a tile under the celebration, holding the page's own bytes under the page's own signature. It is not offered.
2. **The keeper shares it.** The tile is lit and the keeper publishes: their own signed index on their own host now names the page in the pool its template names (`pool:life:memory`). This is the ordinary lit-tile Publish (`pools/pool-contributions.ts`); the celebration hands in one contribution per page pool (`celebration/celebration-pool.ts`).
3. **Anyone reads it.** The pool is the union of what the reader's hosts offer (their own, then the hosts they follow), one row per signature. A member is kept only when its bytes read as a page, wear this celebration's id, and fit one of its templates.

Stop sharing puts the tile's light out and publishes again. The tile stays.

**Sharing a page shares the celebration.** The celebration's own tile is lit with the first page shared from it, and from then on the keeper's signed index names the celebration itself in `pool:life:celebration`, with its templates, look and picture beside it. That is how anyone who follows the keeper finds it.

## Inviting people

The invitation is the address of the celebration's own published page.

**A page is finished in one place.** Along the bottom, over the bar, stands one row as wide as the page (`pages-finish.ts`), the same under Chat, App and the page itself: *Add a new page*, then *Add your name* where that is missing, then *Send it to the family* for a visitor or *Share this page* for a keeper, then what came of it. It says the page is only the writer's until it is sent. A keeper's *Publish*, *Take entries from visitors* and *Share the link* stand on the same row, and so does *Done* while writing. The cigar journal finishes its entries the same way.

A keeper opens **Waiting** at the foot of the pages and starts taking pages there. That opens a waiting list at the page their celebration is published on, and names it in their signed index under `celebration:desk:<id>`. That gives the keeper an invite link (and a code to scan), and whoever opens the page by it may write a page and send it; opened without it, the page is only read ([invite-links.md](invite-links.md)). What they send is sealed so that only that keeper reads it (`pools/waiting-seal.ts`: compressed, encrypted with a fresh key, the key sealed to at most three of the keeper's keys). It rides in an open entry pool ([open-entry-pools.md](open-entry-pools.md)), whose limits are its limits: words only, 4,096 bytes a page, 31 days, then the keeper presses again.

In the keeper's hive what was sent is listed under **Waiting**, the journal's own waiting list (`celebration/celebration-room.ts` `celebrationWaiting`), each with two things to press:

- **Publish** keeps it as a tile under the celebration, by the bytes its writer sent and so under its writer's signature, lights it, publishes, and takes it off the list.
- **Decline** takes it off the list and keeps nothing.

The family sheet shows the link once pages are being taken, and says where to start when they are not.

Nothing a visitor sends is shared until a keeper publishes it. A visitor's own pages are held on their device (the browser's database for that address) with the key that can take each back; where the browser keeps no database they last for the visit, and the page says so.

**The same approval step is the journal's.** `pools/waiting-seal.ts`, `waiting-read.ts`, `waiting-send.ts` and `waiting-owner.ts` are the cigar journal's waiting desk (D-52) with the journal taken out: a feature says what its list is (`WaitingKind`), where it is named, and what one opened document says. The journal's own files (`revolucionstyle.com/journal/desk/`) are now a thin binding onto them, with the same exports as before.

## Sharing and following: who keeps it

A celebration names nobody who keeps it. The family is found, never listed (`celebration/celebration-pool.ts`):

- **Sharing.** A keeper's host offers the celebration in `life:celebration` and each approved page in the pool its template names.
- **Following.** Whom a hive reads is its participant's own choice (T5): their own host, then the hosts they follow (`pools/content-gather.ts` `contentZones`, the same shelf of hosts every app reads from). A host switched off on the domain shelf is not asked.
- **The family is whoever, among the hosts a keeper follows, offers a celebration of this id.** Each keeper may have changed the name, the words or the look on their own copy; it is the id that makes them keepers of one celebration.

So a family member joins like this, with nothing typed into anybody else's copy:

1. They follow the domain a keeper shares from (the family sheet and the sheet a celebration is begun on both take a domain; it is the hive's ordinary follow).
2. On a tile of their own, the sheet a celebration is begun on lists the celebrations the people they follow share. **Keep a copy here** writes the same bytes to their tile, so the same signature and the same id, with its templates, look and picture read from a host that keeps it and checked by their own hash. Whole or not at all.
3. They share it. Now they are a keeper: the others see them once they follow back.

Following is one-way, as it is everywhere. A keeper sees the pages of the keepers they follow; to be seen by them, they are followed in turn. The family sheet says who, among the hosts followed, keeps a copy, and says so when this keeper's own copy is not shared yet.

Each keeper has their own copy of the celebration tile, their own published page, and their own waiting list.

- **Each keeper approves what comes through their own page.** A page sent through one keeper's page waits for that keeper alone.
- **Every keeper reads the union.** In a keeper's hive **All entries** is the pages every host they follow offers for this celebration, each saying which hosts offer it. **My entries** is the tiles this hive keeps. The family sheet says how many pages another keeper approved that this keeper holds no tile of.
- **Back up** keeps those pages as tiles of this keeper's own, with the pictures they name fetched from a host that offers them and checked by their own hash, then lights and publishes them (`celebration/celebration-backup.ts`). The same bytes are the same signature, so it is the same row offered from one more host. A page whose pictures cannot all be had is not carried: whole or not at all.
- **A published page shows what its own keeper carries.** A visitor's browser asks only the page it is on (no other host hears of the visit). Backing up is therefore what makes another keeper's pages appear on yours. The page tells a visitor which domain to follow to keep a copy themselves.

When every keeper has backed up, each carries the whole celebration, and any one of them can go without anything being lost. Backing up is a press, never a timer: a keeper carries a page because they chose to. A page whose light this keeper put out stays out; a back up does not undo their curating.

A host's operator can also carry a pool without a browser open (`hosts list pool:life:memory`, [pools-guests-and-follower-hosts-plan.md](pools-guests-and-follower-hosts-plan.md)). That carries every celebration's pages in that pool from the hosts followed, not one celebration's.

## The view

The word `celebration` opens the one selected tile, or the tile stood in (`celebration/celebration.queen.ts`). A tile that holds no celebration opens on the sheet one is begun on: a name, a few words, a picture, and under them the celebrations the people followed already share, each with **Keep a copy here**. Beginning writes the celebration with the first kind's templates and look, and makes the tile open as its celebration, which is what its published page shows a visitor. Opened from one page's own tile, it opens on that page.

What is on the screen, top to bottom:

| Part | Whose | Code |
|---|---|---|
| The head: back, picture, name, first line, **Family** | The celebration's | `celebration/celebration-sheets.ts` |
| **Chat** and **App**, the pages, **My entries / All entries / Waiting** | The journal's strip, as it is | `revolucionstyle.com/decor/scene/pages/journal-pages.ts` |
| The sheets over it: beginning, **About** (name, words, picture, look), **Family** | The celebration's | `celebration/celebration-sheets.ts` |

**How the strip is told what a celebration is.** The strip is handed a room (`PagesRoom`), and the celebration's is `celebration/celebration-room.ts`. It answers the strip's questions from the celebration's own documents:

- **The things to add are the fields of its types of page.** With two types, a new page offers `Memory`, `Message`, `From` and `Photograph`. The first one answered that only one type has decides what the page is, and from then on only that type's fields are offered.
- **A page is its words.** The strip's page is lines of words: a first line, `Part: answer` lines, and prose. `celebration/celebration-entry.ts` reads those as a page's values and writes a page back as those words: `signature` is the first line, the type's first other field is its `Part:` line with the prose under it, every other field is a `Part:` line of its own.
- **It is kept when it is a whole page.** The moment the words fill every field the type asks for, a keeper's page is a tile under the celebration, and each change after that is the same tile holding another page (another signature). Until then it is a draft and the head says what is still to write. A visitor's is held on their device and sent from the page.
- **Removing takes the tile off, after taking the page back from everyone if it was shared.** Undo puts the same tile back.

**All entries opens on a list** (jwize, 2026-12-24: "list icons or rows for all entries mode"). A celebration may hold a great many pages, so before the pages to swipe there is one leaf with every one of them on it, newest first: a row each, with a small picture (the page's first photograph, else the first letter of who signed it), who signed it, a line of what they wrote, and what it is, its day and who offers it. A row pressed turns the strip to that page, and the **All entries** tab comes back to the list. The strip says which pages there are and takes the press (`journal-pages.ts` `PagesIndex`, a room's own leaf, which the journal does not ask for and so does not have); the rows are the celebration's (`celebration/celebration-list.ts`), told about each page by the room from what it has already read.

**How the strip speaks for a celebration.** The strip's few lines that say "journal" or "cigar" are asked of a voice first (`pages-words.ts` `pagesVoice`), and the celebration's answers with its own: its invitation to write, its opening line, and the question each field asks, which is the template's own prompt. That seam, the list's leaf above, and their tests (`pages-words.spec.ts`, `pages-index.spec.ts`) are the only changes made to the journal's strip, and the journal behaves as it did.

**The page is a plain sheet, not the journal's scroll** (jwize, 2026-12-24: "The memorial has different graphics so leave the scroll out of it"). The rollers, the torn sides and the worn edge are the journal's own picture. The celebration takes them off with a few rules laid after the strip's (`celebration-style.ts` `PLAIN_PAGE_CSS`), for the page read and the page written, and the journal's sheet is untouched. What is left is the paper's colour and the inks on it, which is where a celebration's own graphics go. None are drawn yet.

**How it wears the look.** The strip's sheets are written for the journal's frame. The celebration lays the same sheets under its own frame's id before the strip mounts (`celebration-style.ts` `layPagesSheets`), so there is one copy of the rules and no second element with the journal's id.

Who is looking decides what a press does:

| | A keeper, in their own hive | A visitor, on a published page |
|---|---|---|
| My entries | The tiles this hive keeps | The pages they wrote on this device |
| All entries | A list, then the pages: their own tiles and what every host they follow offers | A list, then the pages that page's keeper offers |
| Writes a page | Kept as a tile, with pictures; shared when they say | Sent to that page's keeper; words only |
| Waiting | Their waiting list: start, stop, publish, decline | Not shown |
| Family | Inviting, who else keeps a copy, sharing, following, backing up | Not shown; About says which domain to follow |
| The look | Their choice is the celebration's | Reads the keeper's |

## Chat and App

A page is added to in one of two ways, as every app's is ([cigar-journal-master-plan.md](cigar-journal-master-plan.md) D-53). Both are the strip's own, so the celebration has no chat and no form of its own:

- **Chat** asks the template's questions one after another, in the template's order, in the template's own words (`What is a moment with Ada that you would like to remember?`), then says there is nothing more it asks.
- **App** is the things to add as a row to press, each ticked once it is on the page, and the page itself to write on.
- **Both write the same page.** What was answered in Chat is on the page in App, and the other way round.

When the chat every app shares (`interview/`) replaces the strip's own, the celebration has it with no change here: its questions already come from its templates through the room. No second chat is to be written.

## The welcome

> jwize, 2027-01-02: "let's go a little wild and produced an incredibly refined upgrade that really welcomes and tells the story of sharing our memories and the possibilities of leaving legacy."

Somebody who arrives at a published page is met with a welcome, over Chat and App (`celebration/celebration-welcome.ts`, its look in `celebration-welcome-style.ts`). Both kinds are drawn on one thing: **the line** (`celebration/celebration-line.ts`), what people wrote as one line of writing that winds outward, each voice going on from where the last one stopped, and bare past the last of them, waiting for whoever is next.

- **The story**, on a network. Seven steps to scroll: many voices, one, the next, the copies a family keeps, somebody asking years on, a line with nothing on it yet, and the people who are here. It begins by lamplight (`EVENING_LOOK`) and comes into the day the network's own look is. Its voices are examples written for it (`celebration.story.voices`, one to a line, in every language). They are nobody's, and no name stands by them.
- **The cover**, on one celebration. Their picture, else the first letter of their name, and around it the pages that are shared there, each a voice with its writer's name. Nothing on it is made up: with no pages the line is bare, and where a page may be written it says the first words can be yours. A touch on the writing reads that page; App is the same pages for a keyboard or a screen reader.

The way in stands at the foot from the first moment, a whole row wide, so nobody has to read it. It is shown once in a visit, never to somebody who opened one page's own address, and never by itself in a keeper's hive. **Welcome** in the head shows it again, there too.

It draws with a plain 2D canvas and asks no host for anything the page did not already read. The words are ordinary text and the canvas is hidden from a screen reader. Where less motion is asked for, nothing winds or turns and each step is simply there. A line of text is bent by cutting the shaped text into thin slices, so joined scripts stay joined, and a language read from the right winds the other way.

## The network: a list of celebrations, each on its own host

> jwize, 2026-12-30: "shouldn't this be the app"; "the network is like a registry and the pages are the memorials"; "it only makes sense to allow people to host their own memorials It's not really appropriate place to sublet"; "you can't add unless you are a signer"; "You can respond and you make contributions to someone elses but you can't add your own memorial"; "as a sublet, I guess it doesn't matter it is all transparent to that domain".

`celebration network` makes the tile a **network**: a celebration document whose one type of page is a **listing** (`life:listing`, fields `person`, `words`, `address`). It is the same strip, Chat and App, with nothing written on it. Code: `celebration/celebration-network.ts` (what is on it, and asking), `celebration/celebration-network-room.ts` (the room).

- **Chat** is a guide (`journal-pages.ts` `PagesGuide`). Somebody types a name, or presses a line, and is led to that person's own page, where the chat interviews them for a memory or a message. With the owner's AI on, a question it has no answer to goes to the AI, which may use only the facts in `pages-model.ts` `NETWORK_FACTS`. With it off, nothing typed leaves the page.
- **App** is every celebration as a list. A row opens it at its own address.

**What is on it.** Every celebration its own host publishes at an address is there by itself, read from the host's `/publications.json`, its publishers' signed indexes and the tiles they name. A celebration on any other host is there by a listing its network's keeper approved. A visitor's browser asks only the page it is on.

**Who may add one.** Only a host that signs. In the hive that keeps the celebration, **Family**, then **On a network**, takes the network's address (`memorial.hypercomb.com` is offered first) and sends a request: the listing, inside an event signed by that hive's key, sealed to the network's keeper like anything on a waiting list. The keeper opens **Waiting**. A request nobody signed, or signed for another network, is not shown. **Publish** first asks the domain itself whose key that is (`pools/waiting-host.ts` `hostVouches`), and lists nothing unless the domain says it is its own. Then the listing is kept, published, and that host is followed. **Take off** beside a listing removes it.

What a domain carries is that domain's to answer for. If it hosts celebrations for several families, the network sees one host that signs, and each address is one listing.

**Its waiting list is open** (`WaitingOwnerPlace.open`): the code that lets a request in is readable by all, because a request carries its own proof. The owner's AI switch then covers every visitor of the page, within the host's daily limits.

## Limits, said plainly

- **A listing is one address.** A host that keeps ten celebrations asks ten times. It says what it said when it was approved; to change it, ask again.
- **A visitor sends words, not pictures.** A host keeps bytes for its own people. Pictures on a page come from a keeper's hive.
- **Sixty-four pages a pool from one keeper.** A Publish offers at most `OFFERED_MAX_MEMBERS` members of a meaning. A celebration with more shared pages of one kind than that needs the limit raised or the pool paged.
- **A long answer typed in Chat loses its line breaks, and its colons.** The strip's chat takes an answer as one line. Written on the page in App, it is kept as written.
- **A page that is not whole is a draft.** It is kept once every field its type asks for is answered, and one that outgrows a field's limit stays as it was last kept. The head says what is still to write.
- **A page changed is another page.** Changing a page another keeper wrote keeps a page of this keeper's own making under a new signature; the other keeper's stays theirs.
- **Chat or App, and whose entries, are remembered with the journal's.** The strip keeps where a person last stood in one place for every app that mounts it.
- **One voice at a time.** The strip's words are asked of the one app that last mounted it, so two apps' strips up at once would speak as the later one. Nothing mounts two today.
- **All entries does not say when a host did not answer.** It shows what was reached.
- **Sixteen hosts a read.** A hive reads its own host and the hosts it follows, sixteen at most (`pools/pool-sources.ts`), across everything it follows and not per celebration.
- **Following is one-way.** Two keepers who do not follow each other do not see each other's pages, and nothing here tells one that the other exists.
- **The memorial's own graphics are not drawn yet.** The page is a plain sheet in the journal's hand and inks, waiting for them.
- **One arrangement.** The strip is how a celebration is laid out. A look changes its colours; another arrangement is another view to mount in its place, and none is built.
- **Looks are not shared through a pool yet.** A celebration can name any look it holds; nothing offers or finds one, so the two that ship are the two to choose from.
- **One kind.** `life` is the only starting set. A kind is data (`celebration-kinds.ts`), so another is a list of templates and a look.
