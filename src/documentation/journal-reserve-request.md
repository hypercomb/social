# The reserve request: "I would like this cigar"

**Status, 2026-12-11: DESIGN ONLY (W2-31 of `cigar-journal-master-plan.md`). Nothing in this document is built,
and no code changed with it.** Written against the working tree of `journal/integration` at `5892d5fe5`; every
fact it rests on is cited in the last section, and where the plan and the code disagree, the code was taken.
Revised once after review (round 1): one-use keys and a seal with no recipient labels, the hand-off in the
fragment, the two roads kept apart, a byte cap, and the life of a desk's code and of its answers.

jwize, 2026-12-08: *"This can give you some suggestions and allow for checkout with shipping as well and payment
information. We leave this for now as far as gateway and payment."* The plan turns that into D-16 (inventory and
checkout left out, stubs only) and D-31 (suggestions only from cigars people recorded, no invented cigar shown as
stock). This page answers the one question the plan leaves for it: what "I would like this cigar" sends, to whom,
without payment, and how it meets a real inventory and a real checkout later.

## 1. In one paragraph

A reserve request is a **note to a shop, not an order**. It names one cigar by its record signature (CT5), how
many, and an optional line in the writer's own words. It is sealed so that only the shop's keys can read it, from
a key made for that one request, and it is left as one member of an open entry pool the shop opened for exactly
this (its **desk**). It carries no price, no payment detail, no address, no email and no telephone number, and the
format refuses them. The shop answers with a sealed card (held, ready, unavailable, done) that only the request's
own one-use answer key opens. Nothing is charged, nothing is promised, and nothing about it appears on the wall,
in the shared lists or in suggestions. Until someone who really holds stock opens a desk, the press does not
appear at all.

## 2. What it rests on

| Need | The built part | Where |
|---|---|---|
| One cigar, one signature, the same for everyone | the cigar record, no salt, inline form hashing like the resource | `REV/cigar/cigar-record.ts` (CT5) |
| A stranger with no host leaves a small signed note in someone's pool | the open entry pool: opened by the leader's index, posted by anyone holding the code, 4 KB a member, ends by itself, hidden by the leader | `ESS/pools/open-entries.ts`, `DOC/open-entry-pools.md` |
| Only named keys read it | the core content cipher, and NIP-44 wraps of one secret per key, tried in turn | `CORE/core/content-cipher.ts` (`sealToSecret`), `ESS/mail/envelope.ts` (v2 wraps, `unwrapKey`) |
| A list the leader keeps beside a pool, outside its limits | the hide list, named in the leader's own index, at most 64 KB | `DOC/open-entry-pools.md`, "Hiding" |
| A leader takes members home before the pool drops them | the entry form's `bring` | `ESS/pools/open-entries-forms.ts` |
| A receipt checked by asking the node you sent to | the sign-up claim's receipt | `DOC/calendar-events.md`, "How someone joins" |
| What the shop might have, without inventing it | the catalog's closed source labels, the match engine's record signatures, the dry-run importer | `REV/cigar/catalog-sources.ts`, `REV/discovery/match.ts`, `REV/cigar/shared/catalog-import.ts` |

**Not built, and needed** (each named again in section 13): a hive keeping a code it was handed
(`DOC/open-entry-pools.md` lists "a hive handed the code remembers it" as not in that change), so even the tag in
the room waits on it; a code fragment that carries more than the code (core's `parsePostCode` is exact today);
a hive posting to a code it holds (road 2); and the recycling walk learning the answers key.

The site already has the gesture, locally: the concierge keeps a "reserve" list in the browser and says
*"Nothing is charged and nothing is sent; a request is just a request"* (`ROOT/scripts/intel-build-revolucion-site.ts`
747-768), and El Mercado pays 20 Embers for it (`ROOT/scripts/lounge3d/store-items.ts:98`). Its cigars are the
site's invented catalog (same script, 484), so that list is **never** carried into a request (D-31), and the
journal pays no Embers (plan section 12 leaves rewards out).

## 3. The rule in ten lines

1. A **shop opens a desk**: an open entry pool of meaning `cigars:reserve`, on a page of its own, whose template
   is the **desk document** naming the keys a request is sealed to.
2. The **desk's code is the invitation**, as for any open entry pool. A hive knows a desk only when it was handed
   that code (a scan, a link the participant pressed), and **only while the desk's `until` is ahead**. No desk is
   named in code, and none is fetched on its own.
3. The **press appears only beside a cigar, and only while a desk is known**. A hive that holds no live desk code
   shows nothing: the page starts nearly empty (plan 7.7). When the desk ends, the press goes with it.
4. A **request is one small document**: the cigar's record signature and its words, a count, an optional line, a
   name to be called by, the key the answer is sealed to, the time and a salt, at most 1,200 bytes. A strict
   reader refuses anything else, so a price, an address or a card number cannot ride along.
5. **Every key a request uses is made for that request**: the key that posts it and the key its answer is sealed
   to. Neither is ever the hive's own key, so nothing public links two requests, or a request to a hive.
6. It is **sealed to the desk's keys only**, in a shape that names no recipient and no sender beyond the one-use
   posting key, and left as **one member** of the desk's pool. The member's public tags say nothing about the
   cigar or the writer.
7. The **shop answers** in a list named in its own index, each answer sealed to the request's one-use answer key
   and found by a tag only the writer can compute. The newest answer stands; the list lives 30 days past its
   desk's end.
8. The writer **changes or takes back** a request the way any open entry is changed or taken back, while they
   still hold its posting key.
9. **Road 2 only:** the writer **keeps their own copy** at home, in a pool that is never offered, never published
   and never read by the wall, the lists or the match engine. Under road 1 nothing is kept at home.
10. **Inventory and checkout join later by signature**: stock by the cigar record signature, an order by the
    request's signature. The request's format never grows a price.

## 4. What it sends: the request document

The plain request, before sealing, is one JSON document spelled one way (the cigar record's rule: fixed key
order, no whitespace, strict reader, refusals by code with their sentences under `journal.reserve.refusal.<code>`):

```json
{ "cigars:reserve": 1,
  "desk":   "<O: the signature of the desk pool's opening record>",
  "cigar":  "<the cigar record's signature (CT5)>",
  "words":  { "brand": "…", "line": "…", "vitola": "…", "wrapper": "…", "origin": "…" },
  "count":  2,
  "line":   "for Saturday, if you can",
  "name":   "Ana",
  "answer": "<64-hex public key, made for this request, the answer is sealed to>",
  "when":   1765400000,
  "salt":   "<32 hex>" }
```

| Field | Rule | Why |
|---|---|---|
| `desk` | required, 64 hex | a request is for one desk; a member copied to another desk's pool does not read as written for it |
| `cigar` | required, 64 hex | the join to stock later, and to everything the journal knows about the cigar |
| `words` | required, CT5's inline form | the shop may not hold the record's bytes; the reader re-folds the words with `makeCigarRecord` and **refuses** the request when they do not hash to `cigar`. This is the same bounded exception to I2 an open entry member already makes |
| `count` | whole number, 1 to 25, default 1 | singles only. A box is a shop's item and has no meaning until inventory defines it (section 11) |
| `line` | optional, one line, at most 280 characters (cut if the measure below says so), same written-word rule as a shared value | what the writer wants to say to the shop |
| `name` | required, one line, at most 48 | what the shop calls the writer at the counter. It is inside the seal, never in a public tag |
| `answer` | required, 64 hex | the public half of a key pair made **for this request only** (section 6, "Keys"), never the hive's identity key |
| `when` | whole seconds | the writer's clock; the host's stamp on the member is the authority for order |
| `salt` | 32 hex, fresh per request | so nobody can confirm "did Ana ask for this cigar" by hashing a guess (the reason CT3 salts an entry) |

**Refused by name, never mended:** any field not listed. That one rule is how the design keeps price, payment,
shipping address, email, telephone, birth date and every other personal or commercial field out: they are not
in the format, so a request carrying one is not a request. A later checkout adds them in its own sealed document,
never here (section 11).

**Size: a cap, checked before sealing.** The plain request's canonical UTF-8 bytes may be at most **1,200
bytes**; past that the writer gets the refusal `tooLarge` (`journal.reserve.refusal.tooLarge`, "This note is too
long for the shop's desk; shorten your line."), and nothing is sealed. The cap exists because the field limits
alone do not bound the bytes: five words of up to 80 UTF-16 units each (`CIGAR_RECORD_LIMITS`), a 280-character
line and a 48-character name come to about 1.2 KB in ASCII and well past 2 KB in Japanese, Chinese, Korean, Hindi
or Arabic, where most characters are three bytes. An estimate of the sealed member at the cap, to be **measured**,
not trusted: the content cipher's header and tag (about 30 bytes) and base64 bring the body to about 1,670
characters; three NIP-44 wraps of a 32-byte secret are about 180 characters each; the event's id, key, signature,
stamp and four tags add about 550. That is about 2.8 KB of the 4,096 a member may hold. The package that builds
the format measures the worst case with the content-room helper the forms already use (`entryRoomLeft`,
`ESS/pools/open-entries.ts:352`) for three wraps and for the line and name written in three-byte characters, and
sets the cap and the line's limit from that measure, lowering either until the worst case fits with room to
spare. The spec holds the cap to the measure.

**Signature.** The request's signature is the hash of the plain canonical bytes. The writer keeps it; it is the
handle for the answer, the change, and a later order. The host never sees it.

## 5. To whom: the desk

**A desk is an open entry pool** of meaning `cigars:reserve`, opened by a shop on a page of its own, through every
step `DOC/open-entry-pools.md` already describes ("Opening, in order"). Three things follow from what is built:

- **A page has one pool.** The desk lives on its own page (Revolucion's would be its humidor page), never on the
  journal's page, whose pool is the journal's posts. Opening the desk must not recycle the journal's pool.
- **A pool ends within 31 days.** A desk is reopened each month; opening the next recycles the last, which is
  why the shop brings requests home (`bring`) before the 30-day drop. A request not brought home in time is
  lost, and the desk's page says so to the shop, as the open entry controls already do.
- **So a desk's code changes every month.** Each reopening is a new opening record `O`, nonce and `until`, so a
  new code. The old code stops working at the old `until`. Therefore:
  - a hive counts a held code as a known desk **only while its `until` is ahead** (read from the opening record
    when the code is kept), and the press and every tag hide the moment it passes. A dead code is kept only so
    the hive can still look for answers to requests it sent (road 2), never to show a press;
  - the shop shows its **current** code on the desk's page and wherever it invites requests (its site's humidor
    page, its card), written by its hive when the desk opens; a code printed at the counter is **reprinted each
    month**, and the desk's page says so to the shop when it reopens;
  - a stable pointer to "this shop's current desk" would remove the reprint. It is not needed for a first desk,
    and if wanted it is a Pools steward's change for every open entry pool, not something the journal invents.

**The desk document** is the pool's template (an open entry pool's opening record names its template by
signature), so no field is added to the opening record:

```json
{ "cigars:desk": 1, "name": "Revolución", "keys": ["<64 hex>", "…"], "count": 25 }
```

`name` is what the press and the card say ("to Revolución"); `keys` are one to three public keys a request is
sealed to (the shop's devices or staff; three because the reader tries at most three wraps, as the mail reader
does); `count` is the most a request may ask, at most the format's 25. The desk document says nothing about
stock, price or hours. Its keys are public, which costs nothing: they are the shop's, and naming them is the
point.

**Who opens a desk.** A shop, through its own hive, as one of its host's people (only they can open a pool). No
desk exists today and none should be opened while the only catalog is the site's invented one (D-31). Opening the
first desk is an outward act on jwize's word, like opening any pool to real people (OA-14), and it belongs to
whoever really holds the cigars.

## 6. How it travels

**Keys.** A request uses two key pairs, both **made for that one request** and used for nothing else:

- the **posting key** signs the member (and every change or take-back of it) and is the seal's sender;
- the **answer key** is the one the shop's answer is sealed to; its public half is the request's `answer`.

Neither is the hive's identity key, the signer's key, a room key or a key used for any other request, so the
member's `pubkey` and the seal reveal nothing anyone can link to the writer or to another request. Where they
are kept follows the road: under road 1 they live only in the desk page's tab and die with it; under road 2 the
hive keeps both secret halves with its other secrets (the signer's keeping, never in a plain pool), and the home
copy of section 9 names them only by their public halves.

**The seal names no one.** The content cipher seals the plain request under a fresh 32-byte secret, and that
secret is wrapped with NIP-44 from the posting key to each desk key:

```
content = { "cigars:sealed": 1, "body": "<base64 of sealToSecret(request, secret)>",
            "wraps": ["<NIP-44 of the secret, posting key -> a desk key>", …] }      one to three wraps
```

No wrap says whom it is for, and the content names no sender: the sender is the member's own `pubkey`, which is
the one-use posting key. A desk key opens it by trying each wrap in turn, at most three, which is how the mail
reader already treats a wrap whose label it does not trust (`unwrapKey`, `ESS/mail/envelope.ts`). Two built
shapes were considered and **not** reused as they are: `sealEnvelope` writes `from` and keys `seals` by each
recipient's public key in the clear, always includes the publisher, and its `door` names a sealed key index
(`ESS/sharing/sealed-envelope.ts`); the mail v2 wrap carries `to`. Either would be safe only because every key
in it is a desk key or a one-use key, and a format that is safe only by care is the wrong one; the shape above
leaves the labels out instead. No new cipher is written: the same content cipher and the same NIP-44 calls, with
fewer fields. If W2-30 (sealed rows) settles a label-free shape for rows, the request takes that one.

**The member.** One kind-30573 member, exactly as an open entry member is spelled:

| Part | Holds | Who can read it |
|---|---|---|
| `pool` tag | `H` | anyone who reads the shop's index |
| `page` tag | a fresh 64-hex per request, reused to change or take it back | anyone with the code |
| `name` tag | the fixed word the desk's words give for every request (for example "a guest") | anyone with the code |
| `title` tag | the fixed word for "a request" | anyone with the code |
| `content`, outside | that it is a sealed request, the body's length, and how many wraps it has (one to three, the desk's key count, which the desk document already says). No recipient label, no sender field | anyone with the code |
| `content`, inside | the request itself | the desk's keys only |
| `pubkey`, `created_at` | the one-use posting key and the host's stamp | anyone with the code |

So the host, and anyone who holds the desk's code (which a shop shows publicly), learns that **a key used for
nothing else** sent the desk **something**, when, and roughly how long it was. It does not learn the cigar, the
count, the name, the line, or which hive sent it; and two requests from the same writer cannot be told to be
from the same writer. The host also sees the network address a post came from, as it does for every post; that
is the host's, not the format's, and the card says "the shop's host sees that a request arrived".

**Two roads, in order.**

1. **From the desk's page.** A phone that scans the shop's code, or a participant who follows a link to the
   desk's page, fills the request on the page. The page makes the two one-use keys for each request (not the one
   key per page load an ordinary open entry post uses), seals and posts it. With nothing handed to it, the page
   asks for the cigar as written words (the brand at least) and computes the record signature with
   `makeCigarRecord`.

   **From the room, road 1 is a hand-off and nothing more.** The tag (section 10) opens the desk's page in a new
   view with the cigar handed **in the fragment**, after the code:

   ```
   https://<the desk's page>/#post=<O>~<nonce>~<cigar record signature>~<base64url of the CT5 inline form>
   ```

   The inline form is the record's own canonical bytes (CT5: unsalted, public by design), so the page has the
   five words the request needs. The page re-folds them with `makeCigarRecord`; if they do not hash to the
   signature beside them, it drops both and asks for the words as above. Both ride in the **fragment, never in a
   query or a path**, for the reason `DOC/open-entry-pools.md` gives for the code itself: the fragment is never
   sent in a request, so the shop's host does not learn which cigar was asked about until the shop opens the
   seal. A name, a key or any personal datum never goes into the address. This needs one change outside the
   journal: core's `parsePostCode` reads a fragment that is exactly a code and nothing more, and the selection
   reader and the site view both ask it (`isPostFragment`) before they leave a fragment alone; the Core steward
   teaches it an optional `~<sig>~<inline form>` tail, which an older shell simply does not announce.

   Under road 1 the room learns nothing back: not whether a request was sent, not its signature, not its keys,
   not its answer. The page's keys die with the tab, so an answer opens only while the tab lives. The page says
   so, and says the shop will answer at the counter.
2. **From the hive itself** (not built). The room fills, seals and posts the member, with the two one-use keys
   kept beside the hive's other secrets, so the answer arrives in the room on any later day and a change or
   take-back works for the life of the pool. This needs what `DOC/open-entry-pools.md` lists under "Not in this
   change": a hive posting to a code it was handed. It is the Pools steward's change, and the reserve request is
   its first caller. **Sections 9 and 10's note, seal, answer card and home copy exist only on this road.**

**What the writer is told before the press**, on a small card beside the seal (on the desk's page under road 1,
in the room under road 2), in plain words: who will read it ("Revolución, and only Revolución"), what anyone else
can see ("that someone sent them something, and when; not who, and not what"), that nothing is charged and
nothing is promised, and how to take it back.

## 7. The answer

A shop cannot answer as members: a key keeps at most eight members in a pool (`ENTRY_LIMITS.perKey`), so a shop
would fall silent after eight answers. It answers the way it hides: by a list it names in its own index, written
as one of its host's people, outside the pool's limits, still readable after the pool closes.

```
index key     reserve-answers:<H>  ->  signature of
              { "cigars:answers": 1, "lines": ["<t>:<signature of the sealed answer atom>", …] }
t             the first 32 hex of sha256("cigars:reserve:answer" NUL <request signature>)
answer, plain { "cigars:answer": 1, "request": "<request signature>",
                "state": "seen" | "held" | "ready" | "unavailable" | "done",
                "until"?: <whole seconds, how long it is held>, "line"?: <one line, at most 280>, "salt": "<32 hex>" }
answer atom   { "cigars:sealed": 1, "body": "<base64 of sealToSecret(answer, secret)>", "wraps": ["<one wrap>"] }
```

- **Only the writer finds their line.** `t` is computed from the request's signature, which is salted and never
  leaves the seal, so nobody else can tell which line answers whom.
- **The answer is sealed to the request's answer key alone**, in the label-free shape of section 6, its one wrap
  sent from a key the shop makes for that answer. The answer key is used nowhere else and is not the posting
  key, so no label, sender or key in the answer links it to the member or to the writer. The shop keeps its
  plain answers in its own hive; it does not need to read them back from the host.
- **No line is a bare signature**, the hide list's rule, so a host that follows every 64-hex string never keeps
  serving something withdrawn.
- **One line per request: the newest answer stands**; history never heals (the sign-up claim's rule), and a
  newer answer replaces the line, so the list never names an older one. `done` closes it: collected, withdrawn or
  expired, whichever the line says.
- **Bounded.** The list is at most **64 KB**, as the hide list is. One line is about 100 bytes and there is one
  per request, and a pool lists at most 256 members, so one pool's list stays near 26 KB; the reader refuses a
  larger list, and the writer side refuses to write one.
- **Lifecycle.** The key `reserve-answers:<H>` outlives its pool by 30 days: a request made late in the month
  can still be answered after the desk reopens. It is dropped by the recycling walk on the first index write
  once its pool is 30 days past its end, so a desk page holds at most two answers keys (this month's and last
  month's) beside its pool's three, and the index stays small. Today the walk drops only `entries:`,
  `entries-closed:` and `entries-hidden:` (`DOC/open-entry-pools.md`, "Recycling"); teaching it this key and its
  later drop is a Pools steward's change, made before the first desk opens.
- **The writer reads the list** only from the desk's own host, only for requests it holds the answer key of:
  while the tab lives under road 1, for the list's whole life under road 2.

## 8. Changing and taking back

The writer re-posts the same `page` from the same posting key with a new request (a changed count or line; it is
a new signature, sealed afresh) or with `gone`, which takes it back: both already in the member's format. Each
counts against the eight a key may leave, which one request never nears. From the desk's page this works while
the tab lives (open entry pools' stated limit); from the hive (road 2) it works for the life of the pool. After
the pool ends only the shop can close a request, with a `done` answer.

## 9. What the writer keeps (road 2 only)

**Under road 1 nothing is kept at home**: the request is made, sealed and posted on the desk's page, and the
hive never holds its bytes, signature or keys. What follows needs road 2.

The plain request bytes, under their signature, and a line in the writer's own `cigars:reserve` pool in their
hive (a document kind: it never replicates), naming the request's signature, the desk's `O`, and the public
halves of its two one-use keys; the secret halves sit with the hive's other secrets. That is the journal's "on
your list", shown as a small stack of notes beside the cigar picker, each with its newest answer.

It is **never** a pool contribution, so Publish never offers it; the wall never reads it; the shared lists never
learn from it; the match engine never sees it; it deposits no pheromone; and it is not a journal entry. A request
is between two parties, and an entry marked "only me" is the nearest thing in the journal: like it, it appears
nowhere else.

## 10. In the room

Rich interaction, by the art direction's rules: a thing you handle, never a form.

**Road 1 (what can come first): the tag alone.**

- **The tag.** On a cigar card in the picker's depth, and on a wall card of a cigar people smoked, a small paper
  tag hangs from the band on a thread, only while a desk is known (section 5). Under the pointer it lifts and
  turns toward you. Pressed, it turns over to show the desk's name ("to Revolución") and opens the desk's page
  with the cigar handed in the fragment (section 6). The room shows nothing afterwards: it does not know whether
  a request was sent.

**Road 2 (after the hive can post to a code): the note, the seal and the answer, in the room.**

- **The note.** Pulled off (dragged) or pressed, the tag opens into a note card addressed in the hand to the shop
  by the desk's name. The count is a row of small cigars laid on the card: press to add one, press the last to
  take one away. "Write a line to the shop" is the blank-card gesture the picker panel already uses. Your name is
  filled from your profile when you have one, and is a written line you can change.
- **The seal.** Pressing the wax seal (the name-red role, the stamp's wax) shows the reach card of section 6;
  pressing again folds the note into an envelope that flies to the shelf. With reduced motion it fades.
- **The answer.** It arrives as a small card tucked under the cigar's tag: "held until Saturday", "ready",
  "not carried". A count is shown only above zero.

**Both roads.**

- **Reach.** The tag is focusable; Enter turns it (road 1) or opens the note (road 2); arrow keys change the
  count; Enter on the seal twice sends; Escape steps back one level. Every touch target is at least 2.75rem.
  Colours only through the look's roles; every word through `journal.reserve.*` keys in the building package's
  own fragment, in fourteen locales.

## 11. Meeting inventory and checkout later

Each later step joins by a signature that exists today, so the journal never changes shape for them.

| Later | How it joins | What does not change |
|---|---|---|
| **The shop's stock** | When jwize names where inventory is exported from (D-31), the importer's writing half (today `CATALOG_IMPORT_MODE = 'dry-run'`) turns each row into a cigar record by `makeCigarRecord`. The shop then keeps a list of record signatures it has on hand, beside its desk. | The cigar record (CT5) and its signature. The picker gains a third source label for "at the shop" only by a reviewed change to the closed list `CATALOG_SOURCES`; the importer already ignores price, stock count and SKU columns and never shows them. |
| **Availability** | The shop's answer says held or unavailable. A live count is a stock feature, never part of the request. | The answer's states. |
| **Boxes and other items** | An inventory item names the cigar record signature and a unit. A request for a box is a later version of the request (`"cigars:reserve": 2`), read beside version 1 forever. | Version 1 requests keep opening. |
| **A quote** | The shop signs a sealed quote that names the request's signature and the item lines with prices. Prices live only in the shop's signed documents. | The request carries no price, ever. |
| **Checkout** | An order is a new sealed document that names the request (or quote) by signature and adds what a sale needs: delivery or collection, a shipping address sealed to the shop, and a payment reference. | The request is immutable; an order points at it. |
| **Payment** | Through a gateway's own hosted page, chosen by the shop. The hive and the journal never see, hold or type a card or bank number; the order keeps only the gateway's reference. This is an outward act per shop, left out now (D-16). | Nothing in the journal. |
| **Age and law** | Tobacco may be sold only to adults, and shipping it is restricted by place. A request is not a sale and asserts nothing; the age check and the shipping rules belong to checkout and to the shop's own obligations. | The request stays free of age and identity data. |

## 12. Roads considered and not taken

- **A sign-up claim** (`rsvp:<event>`): built and admitted on site doors, but its pool is public, opened in a
  public index, never ends, and is for meetings. Requests would be listed for anyone, and the host would need a
  second pool rule.
- **Mail**: sealed and built, but it needs the shop to run the mail Worker on its zone and the writer to have an
  address. It is the natural way to **notify** a shop that a request arrived, later; it is not the request.
- **A pool contribution on the writer's own public**: the convention for rows that travel, but it needs the
  writer to have storage, it is public by design, and the shop would have to follow every writer to see one.
- **A room circle** (`shareRoomEntry`): everyone holding the room's secret would read every request.
- **A new host route**: no second protocol where a convention exists. The open entry pool already is the one
  write a stranger may make into someone's pool, bounded and hideable.
- **Posting with the hive's own key**: it would let an answer reach the room without keeping extra keys, but the
  key is public on the member and would tell anyone with the code which participant asked. One-use keys cost two
  secrets per request.
- **`sealEnvelope` or the mail wrap as they are**: both label recipients in the clear (section 6).

## 13. What building it needs, in order

None of this is scheduled; it is what a later package would take on.

1. **Seeds** (Core steward, data only, no export): `cigars:reserve` as a document kind, and `cigars:answers` if a
   seed is wanted for the shop's side. Both sit in the `cigars` scope that `cigars:catalog` and `cigars:record`
   already hold, so an older core opens the same addresses (the D-20 reasoning).
2. **The request and answer formats** with their strict readers, refusal codes (`tooLarge` among them) and
   specs, beside the cigar record (`REV/cigar/reserve/`): canonical bytes, the 1,200-byte cap set from the
   measure of section 4, the words-hash-to-cigar check, the refused fields, the label-free seal of section 6, the
   answer tag, and a spec that a request never reaches the wall, the lists, the offer or the match engine.
3. **The desk's entry form** (`registerEntryForm` for `cigars:reserve`), its template, and its `bring`, which
   keeps the sealed bytes in the shop's hive.
4. **The answers list** in the shop's hive (write, read, seal, the 64 KB bound) and, from the Pools steward, the
   recycling walk dropping `reserve-answers:<H>` 30 days past its pool's end.
5. **The desk's page form**: the request fill on the visitor page, using the parts tray as every posting form
   does, with one-use keys per request; and, from the Core steward, `parsePostCode` reading the optional cigar
   tail of section 6.
6. **A hive keeps a code it was handed** (Pools steward): the code, the page's address, the desk's name and its
   `until`, read once from the opening record and template. It never posts. Road 1's tag needs it.
7. **The tag that hands off** in the room (road 1): a picker-depth gesture, with judges.
8. **Road 2** (Pools steward): a hive posting to a code it holds, with keys kept beside its other secrets.
9. **The note, the seal, the home copy and the answer card** in the room (road 2), with judges.
10. **Outward, on jwize's word**: opening the first desk, for a shop that really holds the cigars.

## 14. Decisions taken by default, for jwize to overturn

| Id | Question | Default here |
|---|---|---|
| R-1 | Who receives a request | Only a desk a shop opened, sealed to its keys. None exists; none is opened on the invented catalog. |
| R-2 | What it carries | Cigar, count, one line, a name, the answer key; at most 1,200 bytes. No price, payment, address, email or telephone, refused by format. |
| R-3 | How many | 1 to 25 singles; boxes wait for inventory. |
| R-4 | Who can see that a request was made | Anyone holding the desk's code sees that a key used for nothing else sent the desk something, when, and roughly how long; not which hive, and not that two requests share a writer. The host also sees the network address, as for any post. Only the shop sees what. |
| R-5 | Where the press appears | On a cigar in the picker's depth and on the wall, only while the hive holds a desk's code whose `until` is ahead. |
| R-6 | Rewards | None from the journal; the site's Embers for the concierge's local list stay the site's. |
| R-7 | The concierge's local list | Never imported: its cigars are invented. |
| R-8 | Answers under road 1 | Readable only while the desk page's tab lives; the page says the shop answers at the counter. The room learns nothing back. |
| R-9 | Which keys a request uses | Two key pairs made for that request alone (posting, answer); never the hive's identity key. |
| R-10 | The seal's shape | No recipient labels and no sender field; one to three wraps tried in turn. |
| R-11 | How the cigar reaches the desk's page from the room | Its signature and CT5 inline form in the fragment after the code; never a query or a path; never personal data. |
| R-12 | A desk's code each month | New each month; the shop shows the current one and reprints its counter card; no stable pointer until one is wanted for every pool. |
| R-13 | How long answers live | 30 days past their desk pool's end; at most 64 KB a list. |

## 15. Doctrine this bends, named

- **I2** (content by signature): the request carries the cigar's five words beside its signature, and the member
  carries the sealed request inline, for the reason open entry members already give: a poster the host does not
  admit cannot upload an atom. Bounded at 1,200 bytes plain and 4 KB sealed, checked by hash. The room's
  hand-off carries the same words in a fragment for the same reason, checked by the same hash.
- **T9** (insert is a member on your own host): the request is left on the shop's host, as a sign-up is left on
  the organizer's and an open entry on the leader's.

## 16. Facts this page rests on

Verified in the working tree on 2026-12-11.

- `REV/cigar/cigar-record.ts`: `CIGAR_RECORD_MEANING = 'cigars:record'`; no salt, a salted record refused; the
  inline form folds and hashes like the resource (`makeCigarRecord`); strict reader with refusal codes;
  `CIGAR_RECORD_LIMITS` (88-93): a record at most 2 KB, a word at most 80 UTF-16 units.
- `CORE/core/pool-registry.ts` 740 and 775 seed `cigars:catalog` and `cigars:record`; `CORE/core/pool-kinds.ts:210`
  declares `cigars:record` a set.
- `ESS/pools/open-entries.ts:37` `ENTRY_LIMITS`: 4,096 bytes a member, 256 listed, 8 kept per key, a day by
  default and 31 at most; `hiddenBytes` 64 KB (57). `entryRoomLeft` (352) measures the room left for content in a
  member. The member is kind 30573 with tags `pool`, `page`, `name`, `title`, optional `gone`, and text content
  (`DOC/open-entry-pools.md`, "The member").
- `DOC/open-entry-pools.md`: the code is `#post=<O>~<nonce>` and "the fragment is never sent in a request" (87-88);
  a page has one pool; recycling drops `entries:`, `entries-closed:` and `entries-hidden:` (153); hiding is a list
  named in the leader's index, outside the pool's limits, at most 64 KB, and no line is a bare signature; the
  phone page signs with a key made for the page load; "a hive in the full app being handed someone else's code"
  and "a poster's take-back after their tab is gone" are not in that change (472-478), and "a hive handed the
  code remembers it" is "not in this change" (502).
- `CORE/core/post-code.ts:33` `parsePostCode`: exact, nothing before or after the code; `isPostFragment` (40) is
  the one question the selection reader and the site view ask. `hypercomb-shared/core/invite-capture.ts` 217-233
  announces only an exact code.
- `ESS/pools/open-entries-forms.ts:52` `registerEntryForm`, with an optional `bring`.
- `ROOT/hypercomb-relay/blossom-worker/worker.js` 3611 `putRsvpMember`, 3812 `putEntryMember`.
- `CORE/core/content-cipher.ts:239` `sealToSecret` (a header and an AES-GCM tag around the bytes).
- `ESS/sharing/sealed-envelope.ts` 11 and 43-57: `sealEnvelope` returns `{ seal, door, from, seals }`, `seals`
  keyed by each member's public key, the publisher always included, `door` the signature of a sealed key index.
- `ESS/mail/envelope.ts`: v2 wraps are `{ to, epk, wk }` (10, 37-38); `unwrapKey` (106) tries the wrap labelled for
  the reader first, then every wrap in turn; `MAX_WRAPS = 3` (74).
- `REV/cigar/catalog-sources.ts:41` `CATALOG_SOURCES = ['mine', 'shared']`, a closed list.
- `REV/cigar/shared/catalog-import.ts:56` `CATALOG_IMPORT_MODE = 'dry-run'`; price, stock and SKU columns ignored.
  (W2-23, in progress in the same wave when this was written.)
- `REV/discovery/match.ts`: answers cigar record signatures only; `MATCH_THRESHOLD = 0.2` at 58.
- `REV/decor/kit/picker-panel/picker-panel.ts:28`: suggestions are cards labelled with their source; no price and
  no buy control anywhere in the panel.
- `ROOT/scripts/intel-build-revolucion-site.ts` 484 (the invented catalog), 535 and 747-768 (the concierge's local
  reserve list, "Nothing is charged and nothing is sent"); `ROOT/scripts/lounge3d/store-items.ts:98` (20 Embers
  for a reservation). Read only; both are on the do-not-run list.
- `DOC/el-mercado.md`: "there is no payment rail in this feature and none is planned". This page does not change
  that statement; a checkout would.
