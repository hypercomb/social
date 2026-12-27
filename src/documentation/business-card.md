# The business card — the founding creation

> **status: decided 2026-10-04 (jwize); one card built, the rest is discipline.**
> The first card lives on the `jaime-weise` tile and publishes to
> `jaime-weise.hypercomb.com`. The ledger at the end says what is true today.

A business card is the smallest creation that uses everything Hypercomb is for,
and the first one a person wants. One tile, one page, published to the
participant's own address, hosted by whoever serves it, read live by everyone
who holds the address. Two people scan each other and each now holds the
other's address. Nothing was signed up for, nothing was uploaded to anyone,
and the two cards — on two domains, maybe on two machines — are one
application. That is the model of Hypercomb in one object, so it is the
creation the concept is explained with.

## What the card is

- **A creation on a tile, in two parts.** An ordinary tile wears the card
  page (`visual:website:page`) and its own card (`card:data`, a record that
  names the card's JSON by signature), plus a `view:default` mark so the tile
  opens as the card. The page is shared: every card wears the same page
  signature, and the page reads the card from the tile it is mounted on. A
  second person's card is the same page and their own `card:data`, never a
  copy of the page with their name in it. Each part stands alone: the page
  without a card offers to make one, and the card is plain JSON
  ([website-artifact-paradigm.md](website-artifact-paradigm.md)).
- **The current you.** The card carries what is current in your life: your
  roles, your links, your lists. You change it by editing the tile; the
  lineage head is the card. There is no "profile" anywhere else to keep in
  step, and nothing to export.
- **At your own address.** The participant claims a domain
  ([domain-claim.md](domain-claim.md)) and publishes the tile to a name under
  it. The address is the promise ([address-syntax.md](address-syntax.md)):
  `jaime-weise.hypercomb.com` is where the card is, for as long as the
  participant says so.

## What makes it Hypercomb

**Your domain, anyone's machine.** The address is yours; the bytes are served
by whichever host you choose — your own computer serving the hive live
([hosting-from-a-machine.md](hosting-from-a-machine.md)), a Pages deployment,
or a participant who consented to host you
([consent-hosting.md](consent-hosting.md)). Sharing is hosting: the host is
the truth for the address, and switching hosts does not change the address.

**Publishing makes it live.** A publish advances the head that the address
answers with. A visitor who opens the address gets the card as it is now; a
visitor who opens it next year gets the card as it is then. The hive being
served is the application; there is no build of the card apart from the hive
([publishing.md](publishing.md)).

**Every card is compatible with every other.** A card is the same artifact
shape on every domain, so cards do not need to know about each other's hosts.
What one person hands another is an **address**, never a copy: the QR on the
back of the card is the card's address, and scanning it is how you receive a
card. You always arrive holding a reference.

**Publishing your node is joining.** There is no directory to be listed in.
Publishing your own card at your own address is the whole act of joining; the
community you are part of is the set of addresses you hold and the hosts you
follow ([pools-across-hosts.md](pools-across-hosts.md)).

## The Hyperdex

*jwize, 2026-10-05:* the rolodex is called the **Hyperdex**.

The Hyperdex is the participant's collection of the addresses they have been
handed. It is a collection of references, so:

- An entry is an address and the versions of its card you took. The first read
  takes the head; a newer head is offered as an update you take or skip, so a
  contact who changed jobs last week shows **Update** on their row, and nothing
  changes until you choose ([using-a-creation.md](using-a-creation.md),
  "Holding a published item", decided 2026-10-07).
- It is the participant's own and private by default, as every collection is
  ([collections-sharing.md](collections-sharing.md)); handing a card to one
  person does not put it in front of a third.
- It keeps the versions you took, each by its signature. A card its owner
  takes down stops being handed out at their address, which is the owner's
  right, but the version you took stays in your Hyperdex: a version is a
  signature, and its bytes are never deleted.

The exchange is two scans: you scan their code, they scan yours. A one-scan
handshake through a relay is a meeting point, never a store, and is not built.

In the hive the Hyperdex is a private collection, `/hyperdex`, kept in the
collections index like any other. Each entry is a link tile whose link is the
card's address. The contact's name is the tile's name, one level down inside
the collection. The entry never holds the card's bytes or its head signature
as its key, because either would freeze the card. Publishing your card never
publishes your Hyperdex.

## Following is replication

*jwize, 2026-10-05:* "the replication [is] the interaction … you give them a
link and then [they] set up and follow your card. When you make an update or
you push another person's address they can look at it and add [it] to their
rolodex."

There is no follow server, no subscriber list and no message queue. Following
a card is holding its address and reading it, and reading it is replication:
the bytes come from the card's host to the reader when the reader asks. The
whole social layer of the card is that one act, seen from four sides.

1. **You give them a link; they become a host and take a domain; then they
   get a card.** *jwize, 2026-10-05:* "make them a host before they can get a
   card … they need their own domain so they can publicize the changes."
   The link opens your card on its door. A door is read-only: it may show,
   never author or install ([read-only-deployment.md](read-only-deployment.md)),
   so it can only point onward to a host's front door. From there the order is
   fixed:
   1. **A hive**, taken by replication (`replicate(root)`; there is no
      installer).
   2. **A host.** Their hive gets a node that serves it: their own machine
      (Hive ▸ Serve This Hive), a server (`hypercomb-serve`), or a deploy they
      run ([hosting-from-a-machine.md](hosting-from-a-machine.md)). A card is
      sharing, and sharing requires hosting: the host is the truth, and it
      keeps the card available whether or not its owner is online.
   3. **Their own domain**, claimed with `domain claim`
      ([domain-claim.md](domain-claim.md)). The domain is how their changes
      are publicized: each publish advances the signed head that their address
      answers, and every Hyperdex holding that address reads the change from
      there. An address on someone else's domain is theirs only on loan.
   4. **The card**, published from their host to their address. That publish
      is the whole of joining.

   A hive with no host and no domain can still keep a Hyperdex and read every
   card in it. It cannot publish a card. Until it can, the silo below is how
   its owner hands one out.
2. **They follow your card.** They keep your address as an entry in their
   `/hyperdex`, through the same confirm step as any dropped link, so nothing is
   written until they agree. Holding a card's address may also mean following
   its host, since the community is "the set of addresses you hold and the
   hosts you follow".
3. **You make an update; they see it.** You publish, and your door's signed
   head moves. Their card page notices on its own: once per load, a few
   seconds in, it reads each held address's newest door record from its host,
   holds it against your signed index (the index must name that head and bind
   that address to your lineage), and when the head is newer than the version
   they hold, their row says **Update**. They choose Upgrade or Skip, and
   nothing changes until they do; an older head is never offered. In the
   chat, "See who has a newer card" names them, and a press opens that
   person's row in the list on Upgrade and Skip, whichever group is active.
   You never
   push, and you never learn who follows you: a host sees only anonymous
   reads, and keeping a follower list would be tracking.
4. **You send someone a contact.** You hand them another person's address,
   never their card. In person or out of band it is a link or a QR. Through the
   mesh it is a signed offer to that one person that expires within minutes, in
   the shape of the existing consent toast: they accept, and the address lands
   in their `/hyperdex` through the same confirm step, or they decline, and
   nothing is kept. If they are not there when it arrives, it is gone. The
   relay is a meeting point, never an inbox.

## A card before a host: a silo on someone else's domain

*jwize, 2026-10-05:* "a path for them to locally have their own card at your
domain … with you or any contacts they send you or you create by domain
pointing at them … basically you can use local domain as a silo for your apps
but you must trust them or they might disappear."

Before someone is a host with a domain, they can still have a card of their
own. They make it on their own device, in the card page at someone else's
address, and that address becomes their silo:

- **Kept on their device, under that domain.** Their card and their Hyperdex
  live in their browser's storage for that domain, and nowhere else. When
  that storage has no room left the page says so, "This browser has no room
  left. What you add now is gone when you close the page", once each time the
  room runs out. While something is still unkept, a chat first opened begins
  with "This page forgets what you add when you close it." What could not be
  kept is held by the page, and kept as soon as anything fits again.
- **Shared with the people around them.** They can swap cards with the
  domain's owner, keep the contacts people send them, and add contacts by
  address, a domain that points at a person.
- **The card travels inside its link.** The QR is `<domain>/#c=…`, and that
  domain's card page draws whatever card the link carries. The part after `#`
  never reaches the domain's host, so its owner never sees a guest's card
  unless the guest shows it to them.
- **A snapshot, not an address.** Changing the card means handing out a new
  code, and nobody holding the old one sees the change. Live updates need
  their own host and domain.
- **Trust is the price.** If the domain goes away, or its page stops offering
  cards, the silo and everything in it disappear with it.

When they become a host with a domain and publish, their QR carries their own
address, and the card is theirs.

## Templates and themes

*jwize, 2026-10-05:* "make some other themes for the business cards so people
who want something to start with can apply their own information, get ai to add
the middle card imagery, and share their templates across public domains
(indexed) or just by swarming. Then we break the atom of jaime-weise be
jaime-weise/business-card/template (name slots embedded)."

### The rule underneath: break a creation along its program

*jwize, 2026-10-05:* "we're basically reaching for the simplest construct. But
expresses the program efficiently and simply and to follow that pattern as
doctrine, the spoils go to the code reusability when you follow this pattern."

A creation is broken apart the way its program is built, and each part is a
tile. The route names the parts: `jaime-weise/business-card/template` reads as
the person, the creation, and the creation's template. Behaviours ride on
those tiles as decorations, so they stay swappable. Meaning comes from the
pools a part belongs to, never from where it sits. A part is one atom,
referenced from every pool it means and never copied into a second place. Reuse
is what this buys: a template every card can wear is written once.

This is not the retired mirror paradigm. Nothing is kept beside the code: the
tiles are the creation, broken apart.

### How the words map onto pools

Two address rules shape the spelling:

- **A bare word is singular** ([address-syntax.md](address-syntax.md)). The set
  of every template of any kind is the molecule `template`. A tile joins it by
  being named `template`; no list has to be kept.
- **A pool never holds a pool.** The business card's own templates are a
  facet, a collection about one subject, at the root beside every other pool:
  `templates:<sign('business-card')>`. A facet is the one place the plural is
  right.

So "business-card/[templates, other references]" is the facet
`templates:<business-card>` plus reference cells for the rest. "/templates/[…]"
is the molecule `template`. One template is referenced from both and never
copied. Pools list members; marks on the members name their pools.

### The parts of a card

| Part | What it is | Where it lives |
|---|---|---|
| Template | the shared page: the scene, the layout, and the name slots the card fills (name, up to four roles, up to three contact lines) | `visual:website:page`, one signature every card can wear |
| Theme | a JSON object of colours: metal, light, plate, type, middle art, chrome. It names only what it changes; every value it leaves out stays Honeycomb Edge | a starter theme the page carries (the card names it with `h`), or the tile's own (`card:data` → `themeSig`) |
| Card | the person's own fields | `card:data` → `dataSig` |
| Middle picture | an image for the open area, drawn where the comb would be, inside the borders and clear of the type, the icons and the cube | `card:data` → `artSig` |

Every signature a card names sits in the `card:data` payload, so the record's
references carry the theme and the picture to every host and adopter.

A signature inside the card's JSON is declared too (2026-11-15). The card's
page is framed with the bytes its records declare and nothing else, and a
publish carries the same set. A model linked four creations' pictures into
the card's details by signature (`backlinks[].img`) and none reached the
page. Now the writer declares, in the record's `refs`, every signature in the
details and the theme that this device holds as a resource, and what a
pointer among them points at. Only this device is asked: a signature with no
bytes here is an address or a key and is never declared. Writing the same
JSON again declares what a record written earlier did not.

The starter themes are Honeycomb Edge (the card as it was made), Graphite,
Graphite Red and Emerald. A card with no theme is Honeycomb Edge exactly: the
themed scene with no theme was checked byte for byte against the scene before
themes.

### The tree as it stands in the hive

*jwize, 2026-10-05:* "It should be easy to read from hive and represent its
structure."

```
jaime-weise              the card: its page and its own card:data; opens as the card
└─ business-card         opens as hexagons: the card's parts
   └─ template           the shared, themed page and a card of name slots; opens as the card
      ├─ honeycomb-edge  the template in each starter theme: the same page and card,
      ├─ emerald         with card:data naming that theme's JSON by signature;
      ├─ graphite        each opens as the card, so walking in is the preview
      └─ graphite-red
```

Each tile is one part, and every part is readable from the hive: the page is
the `visual:website:page` record, the slots are the template's card, each
theme is its own JSON atom. `jaime-weise` wears `view:default=website`, so it
keeps opening as its card now that it has children, for visitors and, in the
authoring hive, on arrival. `business-card` wears `hexagons`, which stops that
mark cascading onto a tile with no page.

### Making your own from a template, and changing it

The word is `card wear <template>` (`commands/card.queen.ts`). Standing on your
card's tile:

```
card                                        what this card wears
card wear business-card/template/graphite   wear the Graphite template
card wear /jaime-weise/business-card/template/honeycomb-edge
```

Wearing is two references and never a copy: the tile's page becomes the
template's page, and its card keeps its own details and picture and takes the
template's theme. A tile with no card yet starts from the template's card, the
name slots to fill in. Routes are relative to where you stand, or from the
hive root with a leading `/`. Both writes are ordinary commits, so they undo
like any other. Change it in your hive first; visitors see it after the next
publish.

In the silo (a card kept on your device at someone else's domain), the
template's name on the card's editing bar does the same: ‹ and › step through
the templates. The card's link carries the theme's name.

### The middle picture by AI

The picture is made in the hive, never by the published page: `/comfy <prompt>`
with the card's tile selected stores the image by signature, and the card's
`card:data` names it as `artSig`. The generator runs only on the participant's
side. A published card serves only the stored image from its own host.

### Sharing templates

- **By swarming** this works today: a peer at the same route sees the template
  tile and adopting it brings its page and closure.
- **Indexed across public domains** is the `themes:card` meaning, offered from
  a host the way text themes are. It needs hive code and a host deploy, as the
  ledger says.

### Traits on a card

Traits are a Hypercomb primitive, not the card's: [traits.md](traits.md). A
trait is a requirement some tiles have, an interface. It is recorded on the
tile, and what can fill it lives in the word's pool across the hosts you
follow.

Decided by jwize, 2026-10-13: the card's traits are its own. The card already
works, so they are extension points with a working version, not holes to fill.

The business card template has five traits, all filled by the card itself:

```
trait own name role contact portrait picture
```

said standing in `jaime-weise/business-card/template`. `role` covers the up
to four roles and `contact` the up to three contact lines; `picture` is the
middle picture. Nothing is created and the card renders exactly as before.
What changes is what the hive knows: `trait` on the template lists each one
as "its own version", and when tiles named those words exist elsewhere in the
hive, or later on followed hosts, they are listed as versions that could
replace it. `fill <trait> <tile>` picks one; `fill ~ <trait>` goes back to the
card's own. A different card with more traits is a different template that may
reuse every filler this one had. No subdomain is involved: a filler is a tile
named the word, published from its author's own domain.

## On a phone: the list is the root

The card page opens on a phone as a directory of people
([using-a-creation.md](using-a-creation.md), "On a phone, the root is people"):
the default card at the top, then your own cards and the site's card, then
everyone in your Hyperdex, then "Create your own card" until you have one.
Every card you made here has a row of its own, also two with the same name and
email, and cards brought from a file keep that: two of the file's cards are
never folded into one. A card here that was changed since the file was saved
stands for the file's card nearest to it, so the other one still comes and the
file's groups stay with the right cards. The site's card, and a copy of your
card kept from a link, still show as that card's one row.
Each row is the card made small, its name and title. Pulling up from the
bottom of a card shrinks it into its row; past halfway it finishes on its own.
Tapping a row grows it back into the card. The search sits at the top of the
list and is always there. A row whose card has a phone number starts with a
call button, and each of your own rows ends with an edit button. A dock along
the bottom scans, shows your code, shares and edits your own card; its bottom
right corner holds the manage toggle. Turning the card over is one swipe, never
a spin past the side you meant.

Someone using another person's card site can make their own card the default
there, and carry their cards and Hyperdex to another address in a file until
they have a host of their own.

### Chat and Info

*jwize, 2026-12-24:* "Chat / Info"; "no group interface in the business cards
only from the chat we can definitely show click options"; "click the Info link
which shows your card".

Two tabs stand at the top of the page. **Info** is the card, and the list
behind it. **Chat** is where anything can be asked for: the same chat the cigar
journal has ([interview.md](interview.md)). It opens on five common things and
"List all options", and all of it may be typed instead: "find Ada", "make a
group Makers with Ada and Ben", "call Ben", "change my title to Captain".

What is typed is tried in this order: a line on offer, the question that is
open, an option by its label or one of its everyday wordings ("who do I know at
Northwind", "show my groups", "back up my cards"), your own card ("change my
title to Captain", "title: Captain", "remove my phone number"), a group or a
person by name, a card's address, and last a model where there is one. A free
answer, such as where you met somebody, is never taken for a wish unless it is
an option said whole or names a person or a group.

- **Somebody is acted on only by a name they have.** "I met Ann" writes
  nothing on Hannah's card; it says nobody here is called Ann. Two people with
  one name are asked about. "Me" is your own card, and "her" is nobody.
- **Removing, calling and writing wait for a press, or a typed yes.** "Keep
  her" or "remove Ben", typed at "Remove Ben Okafor?", press those lines. A
  line is pressed only by words of its own: "remove the group", typed at that
  question, is about a group and removes nobody. Said in short with "the", a
  line is still its line: "open the card" after Ada was found opens hers, and
  "open the group" opens the group that was just made.
- **"This group", "the group" and "my group"** are the active group, or the
  only one. With neither, the chat asks which. "A group" and "a new group"
  point at none, so they ask which as well. A group that really has the name
  comes first: "rename the to do list to Chores" renames The to do list.
- **"All"** answers what is asked: at "Which group?" it is everyone again, and
  a group half made keeps its people. With nothing asked it lists the options.
- **"None", "remove it" or "take it off"** to a question about your card takes
  that line off, with Undo. "Skip" leaves it as it is, and "yes" asks again. A
  card keeps its name whatever is said. Your own card is deleted where it is
  edited, never from the chat. "Nothing", "done" or "skip" at "What would you
  like to change?" leaves the card as it was.
- **A question left open is drawn afresh** when you come back to it: who is
  kept, which group is active and what your card says are read again, and a
  change made here never goes over an edit that waits on the card itself.
- **A wish nobody can be asked for is not listed.** With no phone number on
  any card, "Call someone" is not among the options, and "call Ada" says she
  has none.
- **What is asked to be shown may be the app's.** "Show settings", "show help"
  and "what is my code" do that option. "What is this" gets the honest "I do
  not know that one" and the short list, never a search for somebody called
  "this".
- **What a model put on a new card is said before the next question.** "Name:
  Sam. Email: sam@example.com. What is your title?" Nothing it read into a
  sentence goes on a card unseen.
- **AI reading is switched on by its own words, said whole.** "Turn on the AI"
  does it. A sentence that only begins so, "let AI read Ada's card", is asked
  about first, and nothing is sent until the line is pressed.
- **A card kept by its address opens when it has been read**, unless by then a
  card is being edited, or the chat is showing with a question open or a
  sentence half typed. Then it is only said, once, "Added to your Hyperdex",
  and the card waits in the list.
- **A read that ends after the page is gone keeps nobody.** In the hive,
  leaving the card page while an address is read lets the read go. Ask for the
  address again. A page that is gone writes nothing, draws nothing, shows no
  scene and says nothing: what the page that is up has kept or removed stays
  so, an upgrade pressed as the page left is offered again, and a mark half
  drawn chooses no card.
- **Somebody removed while a question about them is open is left alone.** The
  place they were met is not noted, and they are put in no group.

Info goes back to the card that was open, else to your own card, else to the
list. The tabs are away while a card is edited.

### Groups

A group is a name and the people in it. Groups are made, filled, renamed and
removed **only in the chat**. A place you met several people, or a company
several work for, is offered as a group ready made.

- **One group is active, or none.** None is everyone, and is the default. The
  active group stays until it is changed, on this device.
- **On an open card, left and right** go to the next person in the active
  group, round and round. **Up and down** go to the next group; everyone is one
  of the places in that round. The arrow keys do the same.
- **The list is not swiped.** It scrolls as always, and pulling up from the
  bottom of a card still opens it. With a group active it shows that group's
  people, in the order a swipe goes, with "Show everyone" under them. A search
  still finds everyone.
- **A group opens on the card last open in it**, else on its first (*jwize:*
  "the first or last active card will be selected when the group is
  activated").
- **The active group shows in the card's frame**: its name, and a small hexagon
  for each person with the one you are at lit. More than nine say "4 of 12".
  Pressing it lists the groups in the chat. With everyone there is nothing at
  all.
- **With no groups nothing changes**: a drag turns the card over as it always
  did. In a group, where a sideways swipe is the next person, the icon at the
  card's corner turns it.
- A group with nobody left in it is passed by. Removing a person takes them out
  of every group. Groups travel in the file with your cards and Hyperdex.

A group leaves the device only in a file you save yourself, and nobody is told
they are in one.

### Editing a card in place

*jwize, 2026-10-07:* "edit the card elements in place … it has to be mobile
friendly dragging and selecting things … the edit screen goes away but we make
everything possible in-line on the card."

There is no edit screen. Editing holds the card flat, face up and still, and
the card is its own editor:

- **Tap a line** to select its block: the name, the roles, or the ways to reach
  you. Tap it again to type straight onto the card. The card redraws the line
  as you type.
- **Drag** a block to move it. **A−** and **A+** size it, and the align button
  steps through left, centre and right. The glass behind the type follows the
  type wherever it goes.
- **A template's default elements** that the card does not have yet are drawn
  faint where they belong. Tap one and type it. Left empty, it stays faint and
  nobody else ever sees it: a card shows only what its owner filled in. The
  business card's default elements are a title, what you make, a role, a
  company, a website and an email. A phone number and more links come from the
  ⋯ menu.
- **The bar** along the bottom changes the template (‹ name ›), records the
  card's mark, makes the card the first one on this site (☆), and holds the
  rest under ⋯: the card's options, a phone, a link, the card's address, saving
  and bringing cards in a file, and delete. Shake is one of the defaults.
- **Card options** shrinks the card into its own row in the list, open on its
  options, while the edit waits in the ring (*jwize:* "make the options for the
  card somehow available and when you come back you are back to the card
  editing"). The row says *Editing*. Tapping it, or *Continue editing*, grows it
  back into the card, still editing. A new card not yet kept has a row of its
  own to land on.
- **Back** and **Done** sit in the top corners.

#### The ring: nothing is lost until you accept

*jwize, 2026-10-07:* "remember the current state so the clipboard ring
remembers your last version as well as each template. That way you don't
accidentally lose anything until you accept a new template."

While you edit a card, the ring holds:
- the card as it was;
- the version you are making;
- your version under every template you try.

Your words follow you from template to template. Where the type sits and how
big it is belong to each template, so going back to a template finds it the
way you left it. The ring is saved as you go: close the page mid-edit and the
next edit picks up where you stopped. Done keeps the version on screen and
empties the ring. Back empties it and keeps nothing, and the card returns to
exactly how it was.

### A row held, and managing

*jwize, 2026-10-07:* "a call icon on the left … more options … by holding down
on the item … an expanded rectangle with the flag and any other options
needed", and "don't make them up yet if you don't know".

- **Hold a row** (or tap its ⋯) and it opens in place into a larger rectangle
  with its options, one to a line, and the list moves just far enough to show
  all of them. A tap in the first moment after a row opens presses no option,
  so the second tap of a double tap never lands on the one that moved under
  the finger. The options are only what was asked for, or what the page
  already does for that kind of row:
  - every row: call, if the card has a phone, and its own entrance flag;
  - your own card: edit and make first;
  - a Hyperdex contact: details, save to the phone's contacts, pass it on, and
    remove.

  A tap anywhere else closes the rectangle and does nothing more.
- **The manage toggle** turns manage mode on. The defaults open full screen
  first. Pulling up, or the list icon, collapses them into the list's top rows
  the way a card collapses into its row. While manage is on, a tap opens any
  row instead of its card. The toggle and the list take the theme's second
  accent (red, not gold), so the mode is never mistaken for the ordinary list.
  It stays on until the toggle is turned off or the page is left: shown again,
  the list is ordinary and the toggle is off. The toggle is the only way in:
  the search keeps its own long-press (paste).
- **The defaults are toggles**: one tap moves a default to its next state, with
  no second level (*jwize:* "just click to change the state instantly"). There
  are two defaults, the only settings that exist: the card entrance, and shake
  to show your card.

### How the page looks

The card is the picture. The page around it is cold, flat and exact, and stays
out of the card's way:

- the ground is near black, and behind the list the card's own scene sinks
  into shadow;
- a row is a flat cell one shade above the ground with a faint hairline, never
  a frame in the first accent. An open row has a firmer hairline and a
  shadow, and its options run down it one to a line, each icon under the
  row's icon and each word under its name;
- a line of the how-to and a card offered on the scribble pad are that same
  cell. Past four and a half of them the pad's cards scroll, so the pad stays
  free to draw on;
- corners are 2 pixels on a button or a field, 3 on a row or a cell, 4 on
  something that floats (a sheet, a toast, the editing bars), and square on a
  line of words;
- nothing glows, nothing is a pill, and no line is dashed;
- the two words, the search and the dock sit on the same frosted glass. Over
  the list the two words and the search are one sheet, and its edge is the
  hairline under the search. Where a browser cannot blur, the glass turns
  nearly solid;
- what you can do is written as words, one to a line: a row's options, and in
  a person's details Nudge, Show card, Save to phone contacts, Pass it on and
  Remove, and under an older version Use this and Forget. Only a form's own
  last step is a filled or framed button (Done while editing, Open under a
  pasted link, Send in the chat), and the one thing to do with a card you
  received (Add to my Hyperdex). Back, beside Done, is a word on the glass;
- a press is answered in the page's own colours, never by the browser's tap
  flash, and what a pointer lights when it passes over is lit only where
  there is a pointer.

The theme of the page's own card sets the page's two accents (`chrome` in
`themes.json`). The first is spent only on what is yours (your own cards) and
on what can be pressed: icons, the words you can press (in a person's
details, "Create your own card"), the main option in the chat, Send while the
box holds words, and the short rule under the open tab. A setting's value and
the word Update on a row wear it too. Other people's names are plain ink. The
second accent is manage mode's: its icon takes a tint and one hard rule, and
each row a faint hairline in it, firmer on the row that is open. A setting says what it is set
to in plain words at the end of its row. The line you draw on the scribble pad
is the first accent, thin, with no glow.

The chat wears the same look: your own words are a quiet block at the far
side, each option is one line that lifts under a pointer or a finger and
points on, and a line you have ticked stays in ink with a light tick in the
accent. Only this page's chat wears it (`card-chat.look.ts`); the journal
keeps its own look through the same shared styles.

A message that comes up for a moment is as wide as its words and sits clear of
the dock, and of the chat's box at its resting height. With a high contrast setting on, what was
drawn only as a ground (the rule under the open tab, manage mode's icon, the
pull handles) takes a system colour so it is still seen.

In the hive the page's styles are scoped to its tile
(`cell-page-css-scope.ts`). That scoper used to take an at-rule for a selector
when a comment stood before it, and the browser then dropped the rule. It now
knows the rule past the comment, but a hive on an earlier revision still runs
the old one. So no comment in `page.css` stands before an at-rule, and
`build.spec.ts` holds the built page to it.

### The entrance

*jwize, 2026-10-07:* asked whether a card's entrance should play every time,
then "at least should be a setting", "with flag as well", and "multi stage
toggle entrance → Starts | Always | Never".

The entrance plays when a card **starts** in someone's hands: shown with the
phone gesture, or received by a scan or a link. It does not play while you
browse: the list, the Hyperdex, or a card read again all open the card at
rest. This rule follows from the act, not from a record of which cards you
have seen, so nothing keeps a viewing history.

The entrance is decided by the first of these that applies:

1. **A phone set to reduce motion** never plays it.
2. **The link's flag** decides for that visit (`?entrance=starts`,
   `?entrance=always` or `?entrance=never`), over the viewer's own choice. A
   kiosk's link can say always.
3. **A card's own flag**: Default, Always or Never, from its row.
4. **The default**: Starts, Always or Never.

## Why this is the founding creation

Each primitive the concept rests on is exercised by the card, and the card is
useful on day one, so it is the creation the concept is explained with:

| Primitive | Where the card uses it |
|---|---|
| A creation is a tile wearing marks | the page and the `view:default` mark |
| The participant's own address | `/domain claim`, then publish to `<name>.<zone>` |
| Hosting by a chosen host, live from the store | the machine that serves `jaime-weise.hypercomb.com` |
| The head is what the address answers | editing the tile and publishing again |
| References, never copies | the QR carries the address; the Hyperdex holds addresses |
| Collections are private, owned, cross-host | the Hyperdex |
| Replication is the only way bytes move | following a card is reading it; joining is taking a hive and publishing a card |
| No tracking | updates are read by the follower; the owner keeps no follower list |
| Consent before anything lands | a sent contact is an offer the receiver accepts or declines |
| No central party | two cards on two domains are one application |

## Ledger — what is true today

| | Status |
|---|---|
| The card page on `jaime-weise`, opening by default, shared with `/share` | built |
| QR of the card's address on the back; scanning adds to the Hyperdex; Hyperdex kept on the device | built, in the page |
| The phone gesture (Quick Tap, shake) opening the card; a scribble choosing between cards | built for the local development build; the published site cannot yet be installed as an app |
| One shared page plus each tile's own card | built. The page carries no card; it reads the `card:data` record on its tile through the hive's own services (and `card.json` beside it when it runs on its own). The cube is the card's own `logo`, so it appears only on cards that name it. The three.js dependency and the animation are still inside the shared page, owed as separate signed parts. |
| Themes | built in the page: Honeycomb Edge, Graphite, Graphite Red and Emerald; a theme from the tile (`themeSig`) or named by the card (`h`); ‹ and › on the editing bar; the page chrome follows the card's theme. `jaime-weise` still wears the page from before themes, by choice |
| The middle picture | built in the page (`artSig`). Making it is `/comfy` today; the hive's AI cannot start a picture on its own yet (`comfy:generate` is not a bridge intent) |
| `jaime-weise/business-card/template` and its theme tiles | built in the hive. The template wears the themed page and a card of name slots; each starter theme is a tile under it wearing the same page and naming its theme. `jaime-weise` keeps its own page and card and wears `view:default=website`; `business-card` wears `hexagons` |
| `templates:<business-card>` facet and `template` membership | membership in `template` is by name, today. The facet needs a writer in the hive (`facet-succession.ts` exists; no word or bridge op writes this facet) |
| The card's traits, its own: `name`, `role`, `contact`, `portrait`, `picture` ([traits.md](traits.md)) | the words are built (`trait own …`); the template has not been given them yet, because the build in the authoring tab predates them. The card page still reads its typed fields; it does not yet ask for a filler |
| Templates indexed across public domains (`themes:card`) | not built. It needs the meaning reserved in the pool registry, an offering handler, and the host worker to list it (today it lists `themes:text` only) |
| The list as the root on a phone; pull a card up into its row, tap a row to grow it; the search always at the top; the dock | built in the card page |
| Editing a card in place: select, type, drag, size, align and change the template on the card; default elements drawn faint; the ring until Done | built in the card page. The ring lives in the browser at that address, not yet in the hive's clipboard pool |
| Each template naming its own default elements | not built. Every template offers the business card's |
| A row held: call on the left, the rectangle of options, the card's own entrance flag | built in the card page. The per-card flag lives in the browser, keyed by the card's name and first way to reach it. Two cards of your own that share both have a row each and share the one flag. Editing your own card carries the flag over; a held card that arrives again under a new name starts without one |
| Manage: the toggle at the dock's corner, the defaults full screen collapsing into the list, toggles that change on one tap, the red accent | built in the card page |
| Card options from the editor, and coming back to the edit from its row | built in the card page |
| The entrance rule (starts, always, never; the link's flag; reduce motion) | built in the card page |
| Making yourself the default on someone's card site; carrying cards and Hyperdex in a file | built in the card page |
| Chat and Info; groups made in the chat; swiping through the people of a group and through the groups | built in the card page (`scripts/business-card/`), 2026-12-24. Not yet on any tile: the cards that are served still wear the page from before |
| The page's source in the repo, put together by a build | built (`scripts/business-card/build.mjs`). The hive's own copy of the page is still one document per tile |
| Staying on the page version you use when the site publishes a newer one | not built ([using-a-creation.md](using-a-creation.md)) |
| Gestures and choosers as drone modules | design — the page carries a registry; nothing is a bee yet |
| The Hyperdex as a collection in the hive, synced across the participant's devices | design — a private `/hyperdex` collection of link tiles. The pieces are built: collections, link tiles, and the confirm step (`link:intake`). Nothing yet writes a scanned or pasted card address into it. |
| Reading a held address at its live head | built — opening a door resolves the signed index |
| A local card at someone else's domain (the silo) | built, in the page. "New card" keeps it on the device, its QR carries the card in a link at that domain, and opening the link shows it with "Add to my Hyperdex". The hive clears a link's `#` part before a page mounts, so the page reads the link it was opened with from the browser's record of the visit, once per load. The card's extra links list does not travel in the link. |
| Moving a silo's card and Hyperdex into your own hive | not built |
| An update notice on a Hyperdex entry: the head you took stays until you upgrade or skip ([using-a-creation.md](using-a-creation.md), "Holding a published item") | built in the card page. A held card keeps the version you took; once per load the page reads each held address's head (door record held against the signed index) and offers a newer one as Update, Upgrade or Skip; the versions are listed with the current on top; Use this re-checks an older version first; Forget drops a version and keeps its bytes; an older head is never offered. It needs a page that can keep things and read addresses: your hive, or an address whose owner turned powers on (committed, not deployed) |
| From a card's door to a hive, a host, a domain and a card, in that order | not built. The door shows nothing onward. Each step exists on its own: a hive by replication (`acquire`), a host (Serve This Hive in the desktop client, `hypercomb-serve`, or a Pages deploy), a domain (`domain claim`), and the card (`/share`). Nothing leads a newcomer through them. The door's `?home=` button is a hosting step for people who already have a hive. |
| Becoming a host without a developer | not built. Serve This Hive opens a port on the participant's own machine. Reaching it from the internet needs a server, a forwarded port or a tunnel in front, which is a developer's job today. |
| No card without a host and a domain | not enforced. Today a guest with no host of their own can publish a branch to the shared hypercomb.com host, and it opens at a path on hypercomb.com. |
| Sending a contact through the mesh | not built. The nearest built channel is the follow-request consent toast. It carries no address yet, and it reaches a person only inside a shared room. |
| Consent-hosted cards | design ([consent-hosting.md](consent-hosting.md)) |
