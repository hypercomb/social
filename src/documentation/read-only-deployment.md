# Read-only deployment — creations as published websites

## Core invariant

Everything runs on Hypercomb Core. `hypercomb.io`, DCP, a publication directory
such as `pluginthematrix.com`, and a participant site such as
`revolucion.pluginthematrix.com` are host profiles of the same engine. A signed
creation or beehavior that resolves in one Core resolves in every other Core.
The published profile is only narrower in authority: it may resolve and render
public signed content and answer same-origin `GET`/`HEAD` requests, but it may
not author, persist, install, publish, upload, open arbitrary network channels,
or invoke DCP.

DCP is therefore not a separate application paradigm. It is Core with the
authoring and publishing capabilities granted. A public website is Core with
those capabilities withheld. The content format, signature semantics, Merkle
traversal, resolver and renderer stay identical across both.

This is the [Tree of Life Core doctrine](tree-of-life-core.md): stores hold
DNA, relays carry signals, and Core metabolizes signatures into beehavior. A
published domain is a participant because it runs a narrower Core, not merely
because its server holds public objects.

### Every application host is a Core host

This is a protocol requirement, not a branding preference. Any domain that
claims to be a Hypercomb application MUST boot Hypercomb Core. A domain that
only serves `GET /<signature>` bytes is a content mirror, not an application
host. Running Core puts every application in the same signed address space and
lets it connect directly to `hypercomb.io` through the ordinary resolve,
handoff and adoption protocol—without a domain-specific translation API.

“Connected directly” does not mean implicitly trusted, continuously connected,
or entitled to personal hive data. It means both ends speak the same Core
protocol and can exchange signed references when the consumer deliberately
asks them to. The consumer remains the authority at every crossing.

There are distinct trust decisions:

| Decision | What it grants | Default |
|---|---|---|
| View public signed content | Resolve and render immutable public bytes | Allowed in the read-only profile |
| Run or adopt application code in `hypercomb.io` | Execute that publisher's beehaviors in the personal hive | Explicit adoption and code consent |
| Use a provider domain for an account or storage | Let that normal web origin hold consumer data and mediate its services | Only by an allowance: a community standard's, or the consumer's own override after a review (below) |
| Copy personal hive data to a provider | Send specifically selected signed content out of the personal hive | Explicit, scoped consumer action |

The current `pluginthematrix.com` website profile implements only the first
row. It has no persistent origin store and no write channel. A future trusted
provider profile may add origin-local accounts, storage or transactions, but
that is ordinary website/platform trust: the consumer is choosing that domain
as a provider. It never follows merely from the fact that both sides run Core.
Browser-origin separation keeps that provider relationship tight and natural:
the consumer's state at one provider does not silently become another
provider's state or the contents of their personal `hypercomb.io` hive.

### Trust is an allowance, never a tap

*jwize, 2026-10-07*, asked how a card door should let someone without a host
keep their cards and use the camera: "Trust is only based on some
predetermined allowances based on community standards and or your overridden
things. However, overriding should always be preceded by some form of review
either by humans or AI agents but [more] reviews the better."

And: "you can allow certain fields like text and others but if it is code
then it needs to be community verified. One breach can be total breach."

**Data and code are allowed differently.**
- **Data can be allowed by field.** Text and other plain fields, such as what
  a card holds or a held address, are values that never run. A community
  standard can allow them, and so can the participant's own choice.
- **Code needs community verification.** Anything that runs needs it before it
  is allowed anything more than showing signed content: a page, a bee, a
  template's script, a slot's filler script. That includes keeping storage in
  its origin or using the camera, because the code holds those powers.
  Verification is the same review a module change gets before it is adopted:
  the reader's own AI audit, Jev's reading, the host AI and public
  assessments. More reviews are better. One breach can be a total breach, so
  no single person's say-so is enough for code.

What a door may do comes from one of two places:
- **A community standard's allowance**, decided in advance for that kind of
  creation. For example: a card door whose page the community has verified
  may keep the visitor's cards in its origin and use the camera to scan.
- **The participant's own override.** An override always comes after a
  review, by people or AI agents, and for code that review is community
  verification.

There is no "trust this site" button. A single tap is not a review.

**On your own domain, your review is the one that turns it on.** *Decided
2026-10-07 (jwize):* powers are off by default, and a domain's participant
turns them on from their own hive, for one page version, after previewing it
and signing their own review of it. Other voices' scents are shown beside it,
to read; they never turn it on, and none is required. Visitors already trust
whoever runs a domain (below, "A separate address is not trust in its host"),
so the review that turns a domain's page on is the one by the person who
answers for that domain. Community verification is what you ask of someone
else's code before it runs in your own space. How it is built:
[using-a-creation.md](using-a-creation.md), "Powers are off by default, and the
participant turns them on".

**Discovered security: scents in community pools.** *jwize, 2026-10-07:* "these
publications become staging areas where people leave their scents to be
picked up by the truster. This allows another level of security … discovered
security by community pools, and that being an explicit playground area for
everyone. Then we can add flagged domains as well. Pools allow for everything
and anything."

- **Publications are the playground.** Anything published can be tried where
  it is published, on its own origin, by anyone. Trying something adopts
  nothing. It is an explicit staging area for everyone.
- **People leave scents.** A scent is a pheromone ([pheromones.md](pheromones.md)):
  a signed claim on a signature, left by a person or by an agent that read the
  thing. "I reviewed this page", "it is safe to keep its data", "it did
  something it should not" are all scents. It never labels what something is.
  It is someone's claim.
- **Scents gather in community pools on hosts.** Anyone can read them.
  Pools allow for anything, including a pool of **flagged domains**: scents
  that warn against a domain.
- **The truster picks them up.** The truster is whoever decides: your own hive
  before it adopts code, or a host before it gives a door's page a power. It
  reads the pools and weighs each scent by whose it is, through the people and
  agents it chooses to listen to. No scent is authority on its own. Trust is
  discovered from the community, not declared by a list.
- **Community verification is scents.** A page or module is verified for a
  truster when enough scents from the voices that truster listens to say so.
  A flag from those same voices can take it away. For the card page today, the
  first scents are jwize's reviews.

**Values a door keeps today.** Each value is named, with the only values it
may hold, so it can never carry anything else, such as an identity. The visitor
shell (`hypercomb-web/src/index.visitor.html`, `KEPT`) reads it from the
browser's own storage and writes it back. Everything else still ends with the
page.

| Key | Values | What it is | Allowed |
|---|---|---|---|
| `bc.howto` | `true` / `false` | The card page's How-to was shown, so it opens by itself only once | jwize, 2026-10-07: "make it remember the how-to on doors too" |

**Values a card door keeps, once its participant turns it on.** A card door
has no visitor shell: the host serves the one page version its participant
turned on as the whole document, so the browser's storage at that address is
the page's own. The page checks every value as it loads, each on its own, and
drops what breaks its rule, because other code may have run at that address
before. In your hive the same checks run, but nothing you keep is ever cut.

| Key | Rule | At most |
|---|---|---|
| `bc.cards` | Your own cards: `{id, card, mark}`. `id` is `c<n>`; `card` holds only a card's own fields; `mark` is 64 number pairs, or nothing | 16 |
| `bc.current`, `bc.default` | An id in `bc.cards` (`bc.default` may also be `site`, or empty) | — |
| `bc.hyperdex` | The people you keep. `id` is `d<n>`; a note of where you met, at most 300 characters; then either a card received as a link, or an address with the versions you took (`sig`, `data`, `at`, `publishedAt`) | 500 people, 16 versions each |
| `bc.groups` | Groups of the people you keep: `{id, name, of, at}`. `id` is `g<n>`; `name` at most 40 characters; `of` holds ids of people and of your own cards; `at` is the one last open | 64 groups |
| `bc.group` | The active group: an id in `bc.groups`, or empty for everyone | — |
| `bc.sigs` | A card's text by its SHA-256: a card, at most 65,536 characters, checked against its name on every load | — |
| `bc.next` | The last id given out in each list, so an id is never given twice | — |
| `bc.entrance`, `bc.entranceFor`, `bc.shake`, `bc.howto` | The page's own settings: fixed words, or `true` / `false` | — |

Never kept on a card door: `bc.base` (the share address is the domain itself),
`bc.ring` (an edit in progress ends with the page), `bc.chooser`, and `bc.hear`
(whether a model may read what is typed: only your own hive has one). Times are
kept to the day and ids count up, so nothing kept says more about you than
what you put on a card. The current version of each card you keep is held
against its head again on every load; a version its head does not carry is
dropped.

**A separate address is not trust in its host.** *jwize:* "You can use
subdomains and hosted friends but you are still at risk if they deploy a
backdoor." And: "or any domain but the same is true." Any address you
use but do not run, whether a friend's subdomain, a community host or any
other domain, keeps your data apart from other sites, but not from its host. Whoever runs the host decides what code the
address serves, and can change it at any deploy: the shell, the worker, the
page. Verifying a signed version tells you what that version does. It cannot
stop a host from serving something else in its place. So data kept at an
address is only as safe as whoever runs it. Your own domain on your own host
is the only place where you are that someone.

**More than one entry point segregates the danger.** *jwize:* "It is always
best to secure by one or even better multiple host entry points that would
segregate the dangers further." One host entry point you run is good. Several
are better. Put different things behind different hosts, so a breach at one
reaches only what that host serves. And the same signed item, read through
more than one host, lets a reader notice when one of them serves something
else.

## The hosting model (settled 2026-08-28)

A publish **is** the website deployment. There is no separately maintained
static-site copy of a creation and no per-site application build. DCP seals a
creation into a Merkle root, pushes every missing signature object, proves the
closure is publicly readable, and only then advances the publisher-signed hive
index. The domain is a human entrance to that signed tree.

**Open is a signed mark (2026-09-22).** A door — named or wildcard — shows a
page, its descriptor and its engine files only while the publisher's signed
index names its lineage. Publish writes the entry (open); unpublish withdraws
it (hidden: an honest 404 on the door). The bytes are never removed, so anyone
already holding a signature — a shared link carries the sealed head — still
resolves it, and nobody without one can find it from the domain. The earlier
global `VISITOR_HOLD` curtain and its per-browser cookie are retired.


```text
custom domain
  → Hypercomb Core (read-only host capabilities)
  → domain binding (publisher public key + lineage key)
  → verified signed hive index
  → current Merkle root
  → public GET /<signature> traversal
  → the ordinary Hypercomb renderer
```

To the browser this is conventional HTTPS hosting. Cloudflare supplies DNS,
TLS, caching and compression. Visitors use only public `GET`/`HEAD` requests;
DCP's existing NIP-98/signed-index path protects `PUT`. A Cloudflare account
token, shared publish password, VM, Keycloak instance and application database
are not part of the publication path.

### Domain behavior

The bare `pluginthematrix.com` domain opens the signed `/pluginthematrix`
creation. That creation is the public directory of approved participant sites.
`revolucion.pluginthematrix.com` opens the signed `/revolucion` creation. Both
are ordinary Core applications and support meaningful navigation paths
(`/revisions`, `/journal`, `/lounge`, and so on). Those are coordinates in a
creation, not storage filenames or Worker-rendered pages. Unknown application
paths load the same Core and are interpreted after its signed root mounts.

The small conventional host surface is:

```text
GET /                 visitor engine; opens the designated current root
GET /<sign(host)>/    the door's own bag: its numbered markers, newest last
GET /<sign(host)>/000x one marker — what the door is (below), immutable
GET /<sign('host:publications')> configured hosts plus their verified signed heads
GET /<64-hex sig>     immutable public object from the shared heap
HEAD /<64-hex sig>    object presence/metadata probe
```

**A door describes itself in its own bag, by signature (2026-09-25).** Only
signatures are queried, and state lives only in pools of meaning, so there is
no `/site.json`. The door's hostname, signed — `sign('revolucion.pluginthematrix.com')`
— is a bag whose newest marker is the door's record: `{ layer, pubkey,
lineage, title, icon?, plan?, quiet?, publishedAt }`, `layer` being the
published head. The worker appends a marker only on a signed index update
that changes the door (blossom-worker `locationMeta`), and a marker from before
doors carried their meta gains a successor with the same head on its first
read. The listing is no-store; every marker is immutable.

`/<sign('host:publications')>` is a machine coordinate, not an alternate
server application. Human routes—including `/revisions`—always enter Core. The
`/pluginthematrix` directory creation reads `/<sign('host:publications')>` and renders
the approved published sites as square plates — the **publications view**
(`/publications`, kind `visual:publications:view`; reader
`sharing/publications-ledger.ts`, renderer
`presentation/tiles/publications-view.drone.ts`), a normal signed beehavior.
The creation carries the mark plus a `view:default`, so the bare domain's
welcome IS the directory: publishing a lineage adds its plate, unpublishing
removes it, and nothing on the page is hand-maintained. The registry lists
only operator-approved publisher keys and only reports roots whose hive
indexes verify. Arbitrary objects present in R2 never become listings.

### Opaque storage, signed meaning

Published objects are stored under bare 64-character SHA-256 addresses. Their
storage references intentionally carry no filename, folder, owner or purpose.
Meaning lives in signed parent records and pheromones; a parent says how a
referenced signature participates in the creation. HTTP `Content-Type` is a
delivery hint, not authority: bytes are hash-verified before use, the signed
tree supplies interpretation, and untrusted directly-renderable objects stay
sandboxed.

Public means fetchable, not mutable or secret. Content addressing makes public
objects safe to cache forever and impossible to replace beneath an existing
URL. New bytes mint a new signature; rollback advances the signed pointer to an
older root whose closure remains held.

### Visitor storage contract: no OPFS

The participant shell owns a persistent OPFS hive. A published website does
not. Its complete source of truth already exists in the immutable public heap,
so the visitor configuration MUST install a session-only in-memory filesystem
before importing the normal runtime. The real
`navigator.storage.getDirectory()` implementation is never called.

The adapter exists to preserve the proven Core/renderer interfaces while
module bytes and the selected closure are unfolded. It is scratch space only:
refresh discards it. Network objects use the browser's ordinary HTTP cache;
decoded records may be retained in memory for the session. The visitor Core
profile must not request persistent storage, initialize a participant hive, run DCP,
or expose authoring/publish/install surfaces. Preview-head commit refusal is the
write gate over the rendered creation; a shell-level `__HC_READONLY__` flag is
also installed so every remaining write door can fail closed explicitly.

The visitor HTML is separate from the participant shell: no PWA/install
metadata, third-party font requests, Hypercomb title or platform-branded loading
screen is emitted. The creation supplies its own identity after the signed root
mounts.

The page installs a network capability gate before runtime import. It permits
same-origin `GET`/`HEAD` only, maps signed module imports to immutable
`/content/<signature>` URLs, and disables WebSocket, beacon, cross-origin and
mutation requests. The edge response repeats the boundary with a Content
Security Policy. Publisher writes occur only in DCP, never in the website lens.

### Adding domains and publishers

The engine is deployed once and reused. A domain binding contains configuration,
not content:

```json
{
  "host": "revolucion.pluginthematrix.com",
  "publisher": "<64-hex public key>",
  "lineage": "revolucion",
  "title": "Revolución"
}
```

Adding a publisher means approving a display label and public key for that
curated domain. Adding a domain means pointing DNS at the Cloudflare entrance
and registering its binding. Neither operation creates another server or
another copy of the engine. Private keys remain in the publisher's DCP/browser
profile and never land on Cloudflare.

The content relay and application hosts may share one Worker and one public
signature heap, but they do not share authority. Relay hostnames expose the
signed write protocol used by DCP. Every site hostname UNDER a zone — an
implicit `<label>.<zone>`, an explicit non-apex binding, a `try-` door — is
failed closed above those routes: all non-`GET`/`HEAD` methods return `405`.
**The zone root is the write face (2026-10-03):** an apex in `SITE_BINDINGS`
(front door or not), a claimed apex, or a `SITE_OPERATORS` zone accepts the
same signed writes as the relay. For this installation `pluginthematrix.com`
takes the writes and `revolucion.pluginthematrix.com` is a GET-only Core host.
`content.pluginthematrix.com` is the legacy relay face: still absent from
`SITE_BINDINGS`, still accepting for installs that have not updated, never a
new target.

A published place is reached at, in order of precedence (worker.js
`zonePlaces`, `rootPlaceAt`):

1. **An operator binding** for exactly that host.
2. **Its own address** — the publisher's signed index content may carry
   `addresses: { "<host>": "<lineage key>" }` (≤64 entries, lowercase hosts,
   non-empty keys). A first-level name under a bound zone answers that lineage
   when exactly one publisher of the zone signs it, the lineage is one of that
   publisher's roots and its doors cover the zone. Two publishers naming one
   host bind nobody. `content` and `try-*` keep their meaning.
3. **Its root path** on a front-door zone — `https://<zone>/<a>/<b>` is the
   place whose lineage key is `a/b`, when a publisher of the zone signs it open
   there (`doors`, or no doors per the pre-doors rule). `/` stays the front
   door; machine paths win first; the front door's own files (`/pin`,
   `/core/…`, `/main.js`, …) are never a lineage. The place's revisions live
   in the bag `sign(<zone>/<lineage>)`, and its page carries that door record
   and a document base of `/<a>/<b>/`. Served only while the worker var
   `ROOT_PATHS = "1"`: the visitor engine must first ask its files relative
   to that base and strip the prefix from its route (hypercomb-web).
4. **Its label** — the legacy implicit `<label>.<zone>` for a top-level
   lineage, which keeps answering.

`/publications.json` lists each place at the first of 2–4 it has.

### Go-live runbook

The repository owns one repeatable harness. From
`hypercomb-relay/blossom-worker`, `npm run deploy:pluginthematrix` first builds
the visitor configuration and then deploys `wrangler.pluginthematrix.toml` plus
its assets. This is a separate Worker configuration containing no `jwize.com`
route. A new participant or domain does not need a new build.

The deployable asset directory contains only the current signed renderer
package and its sigbags, not the participant distribution's historical package
catalog. The creation itself is never copied into that shell bundle: it remains
in the shared public signature heap and is selected by the signed hive index.

The one-time supervised sequence is:

1. Deploy the Worker with `npm run deploy:pluginthematrix`; Cloudflare creates
   the relay and application custom-domain routes and their certificates.
2. In DCP, publish `/pluginthematrix` and `/revolucion` to the zone root
   `pluginthematrix.com`. This pushes every missing signature object,
   proves each closure with public reads, and writes the publisher-signed
   `/hive/<public-key>` index.
3. Copy that public key (never the private key) into both domain publisher
   allowlists in `blossom-worker/wrangler.pluginthematrix.toml`, with its display label.
   **Completed locally 2026-08-28:** the supervised `/behaviors` test publish
   identified Jaime's key; only the public key is pinned in both bindings.
4. Verify the door's bag `/<sign(host)>/`, `/<sign('host:publications')>`, `/revisions`, `/`, one deep link
   such as `/journal`, and a direct `GET /<signature>`. The machine descriptors
   must name the signed current roots; `/revisions` must be rendered by Core;
   forged or unapproved indexes must remain invisible.

The allowlists deliberately pin that publisher rather than choosing an
arbitrary writer merely because the writer has objects in the shared heap. A
site still fails closed until this key publishes the exact lineage bound to its
hostname (`pluginthematrix` or `revolucion`).

*(Phase 1 visitor/host implementation and the dedicated Plugin the Matrix
configuration were completed locally 2026-08-28; the supervised Cloudflare
deploy and first `/revolucion` publish landed the same day. The
`/pluginthematrix` directory creation itself was published 2026-08-28: the
bare domain now opens the publications view over the live registry.)*

**This is the canonical way to publish a hive** — how a participant shares
their digital content with consumers. Publish a creation as a **read-only
deployment**: a website on its own domain, running the real runtime and the
creation's beehaviors, that a visitor uses with **zero install**. Nothing
inside that installation is updatable — the installation IS the deployment.
Updating it means republishing to the server; the next page load has the new
head. A later, explicitly granted host profile may add voluntary post-back;
the present public profile is deliberately `GET`/`HEAD` only.

**This is not the participant/authoring profile.** It is still Hypercomb Core,
but the visitor is looking at a published website and the creation is the
entire identity of the site. No header bar, no controls
bar, no hive chrome, no branding, no management console, no editor, no
install prompt, no DCP. The deployment carries *just enough of the
application to bin-deploy and run the kiosked experience, whatever it is* —
the creation defines the experience; the harness only boots the runtime,
loads the beehaviors, and renders. Title, favicon, and theme come from the
creation, not from the shell. This harness converges with the shim from
[everything-is-a-beehavior.md](everything-is-a-beehavior.md): everything
above hypercomb-core arrives as beehaviors in the signed closure — views,
games, the creation itself — and hosted websites snap into the same shim.

That is the default, not a ceiling. **Nothing stops a creation from
presenting a hexagon interface — or from linking back to Hypercomb and
letting the visitor deliberately enter the hive.** The spectrum
runs from pure kiosk (no hive visible at all) through hex-rendered sites, up
to a full gateway: the same engine is underneath either way, so a site that
wants to be a door into the hive just declares it. What's stripped is the
management tooling, never the possibility of participation.

The trust boundary sits exactly at that door. **You experience the creation
as a safe website — no trust decision needed**: nothing of yours is stored
on the origin, nothing is written, walking away costs nothing. **Adopting it
— making it run inside hypercomb.io, where your hive lives — is what needs
community trust**: the one real adopt gesture, code consent, signed
dependencies, the domain allowlist. The published site is the
try-before-trust tier; the gate is crossed only when the visitor chooses to
bring the creation home.

And the door only opens from the inside: nothing on a published site can
push itself into a hive — the client pulls a chosen signature and verifies
the bytes. **When you open the door from the inside, you are accepting your
own request** — requester and acceptor are the same person performing the
same act, which is why no external party can ever open it for you. What you
accept is **the layer metadata that resolves the hive from the website you
were just on**: the site carries its own meta layer (head, place, publisher),
and accepting it is the whole handshake — no other format, no other channel.

Adoption from a published site is also a **warm start**: since the website
is there, all the dependencies and resources resolve instantly — the origin
already serves the full closure, so the pull that follows your acceptance is
cache-hits from the very site you were just on, not cold fetches from
somewhere else.

### The handshake

The caller brings the domain with the request and uses it to get resources —
because a domain is only a WHERE, never a WHAT. The protocol (already built
in `sharing/hive-visit.boot.drone.ts` for hive-links; the resolver's `--from` is
the same move from the command line):

1. **The meta layer names everything**: publisher pubkey, place (segments),
   the domains that serve the bytes, and a head hint for when the index is
   cold.
2. **Resolve "now" against the publisher, not the host**: fetch the signed
   hive index from any of the named domains and verify it against the
   pinned pubkey (`hive-pointer.ts`) — no host can substitute a head.
3. **Bring the domain to the broker**: `noteDomainsForSig(head, domains)` —
   the caller teaches its own byte tier where this closure lives. The
   domains ride along with every subsequent request precisely because they
   authenticate nothing.
4. **Pull and prove**: walk the closure from those domains, sha256-gating
   every byte against its name. The signature is the trust; the domain is
   disposable transport — any domain serving the right bytes is
   interchangeable with any other.

There is no step where the host is believed. The handshake is: *you name a
publisher and a place; the publisher's signature names the head; the head
names every byte; the domain merely delivers them.*

**The elegant form: one signature, resolved against where you stand.**
Can a domain be passed along safely? **With the Merkle proof — yes.** A
passed domain has no power over content: every byte must hash to its name
or it is refused, so a lying source achieves nothing and any domain serving
the right bytes is interchangeable with any other. The proof is what
disarms the transport. What remains is only a soft consideration — which
servers your client calls is a privacy courtesy, not a security boundary —
and the elegant default makes even that moot, because the domain usually
doesn't need passing at all. It is already in one of two places:

- **Under your feet.** Adopting from a published site, the byte source is
  `location.origin` — the door you walked through IS the oasis, and you
  chose to walk through it. The meta layer degenerates to a bare signature
  (plus the publisher pubkey for later updates); the where is implicit in
  the being-there.
- **Inside verified bytes you accepted.** For roaming resolution — mirrors,
  R2, a friend's desktop — additional oases are CONTENT of the publisher's
  own sig-verified meta layer (its hosting incidences), pulled from where
  you stand. They inherit the publisher's authorship because they sit
  behind the signature; a link-crafter cannot inject them.

And sharing needs no special link format carrying hosts: **share the
website's URL** — the link IS the domain, and clicking it is the same
deliberate trust act as all web navigation. Every entrance becomes the
standing-there case. One web.

An eventual "add to Hypercomb" hand-off must be an explicit visitor action.
The current website profile sends `Referrer-Policy: no-referrer`, so adoption
must not depend on ambient referrer data. It can use a user-selected signed
meta layer or a URL the visitor deliberately opens; the receiving Core still
verifies the publisher, head and every fetched byte.

The resolver CLI's `--from` stays honest under this rule: an operator
typing a source at their own terminal is the standing act itself — the
operator chooses their oasis the way a visitor chooses a link. What is
forbidden is a domain arriving inside a message someone else composed.

And the presentation isn't one declared mode — it is **any number of
whatever views you had configured in the publish**. View marks live on the
branches (the default-view cascade: nearest mark wins), so they ride the
closure like everything else: a site plays back its configured views exactly
as they stood at publish time — a website page here, a square-tile deck
there, hexagons where a layer says so. Nothing extra to invent for
presentation; the publish already captured it.

**The server setup is a resolver.** The minimum install for a server is a
tool anybody can use: put in a **signature** and a **domain**, and it
materializes the exact install to disk. The signature is a deterministic
Merkle root — resolving it walks the closure, fetches every referenced sig
(from R2 or any content host), sha256-verifies each byte against its name,
and writes flat sig-named files. Same bytes, every time, on anyone's server:
the signature IS the install.

- **Update = put in the new signature.** Only missing sigs are fetched (the
  delta — unchanged content already sits on disk under the same name), the
  manifest repoints, done. **Rollback = resolve an older signature** — old
  sigs never die.
- **The resolved folder IS the pool.** Same flat layout the engine reads
  natively — the server disk plays exactly the role OPFS plays in the
  client. The site then runs straight from that folder with the same engine,
  just without the tools to manage anything: data changes only by signature,
  only by the owner.
- **Owner sourcing, two ways**: publish the closure to R2 and let the
  resolver pull it down — or skip R2 and upload the flat files straight to
  their own server plus a manifest file naming the head signature (the
  simpler, self-contained option). Both converge on the identical folder.
- Natural home: `hypercomb-cli` — `hypercomb install <sig> --from <url>
  --to <dir>` alongside the existing `build` and `inspect`. That makes
  "anybody can use it" literal: no repo checkout, no bridge, just Node.

**The xcopy contract** survives as the degenerate path: run the resolver
locally, get the folder, copy it to the server (`xcopy`, FTP, drag-and-drop —
anything) and it just works. Either way, the folder that lands on the server
is the hard acceptance criterion, and it has design teeth:

- Works on ANY server that can serve static files — plain nginx, Apache,
  cPanel hosting. No Azure or Cloudflare assumptions, no server-side build,
  no CI, no rewrite rules, no MIME configuration, no custom headers, no
  service-worker requirement.
- **Deep links ride the hash**, never paths — doctrine already says hash =
  tile selection and no view navigates the document, so a dumb server only
  ever serves `index.html` and the SPA-fallback config becomes a nicety, not
  a requirement.
- **Extensionless sig files are only ever `fetch()`ed**, never ES-imported
  from the server, so whatever MIME type the host guesses is irrelevant.
  Execution happens from the local cache after the sha256 gate — one more
  reason the silent-install-then-run model is right for this.

**Native to self-hosting.** This must be native to the technique already
running jwize.com: a local relay serving flat sig content from the machine's
own pool, fronted by a tunnel that puts a real domain on it. Run the
installer, get the desktop app, host your own domain's website from your own
computer — or point the resolver at a remote server when you'd rather not
(probably preferable for always-on sites). The desktop app already holds the
pool; serving a published site is the same relay surface plus the website
harness at the domain root. That removes ALL the friction from starting: the
files are already there, and there is nothing to verify per-visitor — it's
safe because visitors never store their own data on the site's origin.

**The full circle.** This lands the web back where it started: a
consumer-owned server — central or not, a cloud box or the desktop app on
your own computer — serving your own content on your own domain. From the
outside it is just web serving, one web, plain GETs. The twist is the engine
it runs on: **hypercomb-core, to be exact** — the zero-dependency primitives
(signatures, IoC, EffectBus, the drone base) — so every page is
signature-proven, every folder is a pool, every site is a host, and
everything served can be experienced safely, shared onward, or adopted into
a hive.

This also closes the visitor half of the standing update gap: publisher
republish = every visitor current, because a visitor holds no state that can
go stale.

## Why this is mostly assembly, not invention

| Needed | Already exists |
|---|---|
| Serve sig-addressed content from a static host | Proven by the DCP bundle (flat `<sig>` files + `manifest.json` on Azure SWA) and the R2 worker |
| Walk + verify a creation's closure at publish time | `scripts/publish-content.ts` (seed → BFS → sha256 gate) |
| Resolvable "current head of a branch" pointer | Signed hive index (`sharing/hive-pointer.ts`, `fetchHiveManifestFromAny`) — pubkey-verified, host-independent |
| Render a foreign branch with ZERO writes | `history.seedPreviewHead` + the preview state (`sharing/hive-visit.boot.drone.ts`): session-only virtual head, commits refused, refresh forgets |
| Localize a closure as inert cache, not adoption | `broker.adopt(head, { layersOnly, silent })` |
| Strip UI without forking templates | Shell-surface registry — inclusion IS registration; a surface that never registers never mounts |
| Load signed bees + deps into a running shell | `ensure-install.ts` bundled path (`installFromBundled`), import map, `ScriptPreloader` |
| Self-host a domain from your own computer | The jwize.com stack: local relay serving the flat pool (`hypercomb-relay`), cloudflared tunnel putting the domain on it; the desktop app holds the same pool |

The genuinely new pieces: the **resolver** (`hypercomb install` — the pull
twin of publish-content's push walk), a **website build configuration** of
the shell, a **baked site descriptor**, and a **boot path** that
auto-installs silently from its own origin and enters the preview state
permanently.

## Superseded static-folder sketch (historical)

> The sketch below records the earlier xcopy/static-host exploration. It is
> not the deployed Cloudflare architecture. The settled implementation above
> uses one shared Worker asset bundle, derives heads from the verified signed
> hive index on every boot, and gives visitor Core a session-memory filesystem
> rather than OPFS. It remains useful for future self-hosted resolvers.

### The deployed folder

```
<site>/
├── index.html + harness bundles   # website build: boot runtime + render, nothing else
├── hypercomb-core.runtime.js, vendor/pixi.runtime.js
├── content/
│   ├── manifest.json              # the module package (bees, deps, layers)
│   └── <sig> …                    # module bytes AND the creation's closure, flat
├── <sign(host)>/00000000          # the door's record, in its own bag (below)
└── (optional SPA-fallback config per host — the site must also work without one)
```

The door's record — the one deployment-specific file, a marker in the bag at
`sign(<host>)`. The site's identity (title, favicon, theme) is derived from the
creation at publish time and baked into `index.html`; the record carries only
what boot needs:

```json
{
  "layer": "<64-hex branch head sig>",
  "lineage": "revolucion",
  "pubkey": "<publisher pubkey>",
  "title": "Revolución"
}
```

The head is baked at publish time, so the deployment is immutable and
cache-forever except the bag listing + `content/manifest.json` (serve those
no-store). Republish = new sigs land, a new marker names them, done.

### Visitor boot

1. Read the door's own bag, `sign(<host>)`, newest marker. No sentinel, no DCP iframe, no install prompt, no
   packed-store gate, no `hypercomb:start-install` flow.
2. **Silent module install from own origin** — reuse the bundled-install path
   (`fetchBundledPackage` → `installFromBundled`), sha256-gated as always, no
   consent card: visiting the site is consuming the site, exactly like any
   website's JS. OPFS on this origin is pure cache — visitor origins hold no
   user data. Boot compares the origin manifest each load (the inverse of the
   hive's push-only contract, and deliberately so: on a visitor origin the
   domain owner IS the publisher).
3. **Localize + preview** — `noteDomainsForSig(head, [location.origin])`,
   `broker.adopt(head, { layersOnly, silent })`, `seedPreviewHead(segments,
   head)`, navigate to the creation. Permanent preview: no adopt/dismiss
   banner, no exit into an empty hive.
4. Beehaviors run through the one real render path, foreign-script
   verification gates intact.

### Every published site is an open host

Because the deployed folder IS the pool, the bin deploy + harness satisfy
the host requirements automatically — publishing a site makes you a content
host without doing anything extra. Any participant can go to their installer,
add the published domain, and consume from it over plain GET requests: flat
`<sig>` bytes, the manifest, and the **pools of meaning** that shipped with
the deployment. The pools are open oases of knowledge — publicly readable,
signature-addressed, drinkable by anyone's installer for adoption, sync, or
dependency resolution. A published website and a content host are the same
artifact seen from two sides: a visitor's browser renders it; a
participant's installer resolves from it.

Publishing, then, is **the language to publish pools of meaning**: what a
publish names is which pools go out (the creation's branch head plus the
pools its beehaviors read). A deployment is a published set of pools — the
vocabulary of the publish command is meanings, not file paths.

And the communication language is **always layers — meta layers everywhere**.
That is the dialect of the Hypercomb communication protocol, the same way a
single event shape is the dialect of Nostr: one message shape for
everything, with meaning distinguished by content and marks (as Nostr does
with kinds), never by minting a new format. Meta-information about content
travels as layers too — announcing a published head IS broadcasting a meta
layer, just the same as broadcasting a Nostr message. The practical consequence for tooling like the
resolver: it mints NO bespoke side-formats — its output is flat sig files,
and any "what's current" pointer rides the existing layer/sigbag doctrine.

**It is the perfect reciprocal format to achieve sharing and installation.**
One format, two directions: what a publisher shares is byte-for-byte what an
installer consumes — publish pushes the closure out, resolve pulls it in,
and the same signed pool sits at both ends. Every install is shareable as it
stands; every share is installable as it stands. Nothing is converted,
repackaged, or re-verified between the two — the signature already proved it.

This payoff is exactly why the architecture insists, at all cost, on making
everything **atomic and generic** — and on using **pheromones to separate
things where they don't coincide**. Atomic pieces travel in a closure;
generic machinery runs them anywhere; marks, not code, say what each piece
is. A capability like this deployment doesn't have to be built so much as
assembled — the discipline already paid for it.

### Future post-back — a separate, explicit capability

The current public profile has no post-back door: its browser gate and edge
router permit only same-origin `GET`/`HEAD`. A future profile could grant one
specific, user-triggered feedback capability for a message, order, answer or
other deliberate payload. That would be a new capability grant, not something
a creation acquires merely by declaring an endpoint. It must remain explicit,
non-ambient and independently documented before it is enabled.

### Read-only guarantees (belt and suspenders)

- **Structural**: the app lives on a preview head — commits are already
  refused there, nothing reaches lineage.
- **Gate**: a `readonly` shell flag (from `site.json` presence) that
  HistoryService/commit paths check, so a stray write path fails loudly
  instead of minting truth on a visitor origin. Doctrine ratchet candidate.
- **Stripped chrome**: no editor, no toolwindows, no install/upgrade UI, no
  publish surfaces — visitor surface barrel (below).

### Stripping the management console

The barrel (`shell-surfaces.barrel.ts`) is the ONE list, so the website build
swaps in `shell-surfaces.website.barrel.ts` via Angular `fileReplacements`
(this introduces the project's first fileReplacement — currently none exist).
**The website barrel defaults to EMPTY** — this isn't Hypercomb, so no header,
no controls bar, no toolwindows, nothing authoring-shaped. Surfaces mount only
when the creation's own views need them (module-side surfaces already gate
themselves by registration — a bee that doesn't ship never mounts its UI, and
a view that needs a surface registers it). The pixi host and router shell are
structural, not chrome, and stay.

Bee pruning (shipping only render-critical bees + the creation's beehaviors
instead of the full essentials package) is a later optimization — the first
cut ships the full signed package and relies on the surface barrel + readonly
gate. Signatures make the pruning safe to add later without format changes.

## Superseded phase plan (historical)

**Phase 1 — visitor boot mode** (in `hypercomb-web`)
- `main.visitor.ts` + a `visitor` configuration in angular.json
  (fileReplacements for main + the surface barrel; production optimization).
- `site.json` loader; silent own-origin install; permanent preview seed;
  `readonly` flag exposed on the shell.
- Acceptance: `ng build --configuration visitor` + any static file server →
  the creation renders and navigates with NO install prompt, NO writes
  (lineage bags and truth pools untouched — OPFS diff empty outside cache
  pools), and refresh re-resolves identically.

**Phase 2 — read-only hardening**
- The commit-path gate; verify every write door (history, folder-sync,
  clipboard persistence, settings) either no-ops or stays session-local.
- Doctrine ratchet: visitor build may not register authoring surfaces.

**Phase 3 — the resolver + `publish:site`**
- **BUILT (2026-08-25)**: `hypercomb install <sig> --from <url> [--from …]
  --to <dir> [--verify] [--max <n>]` in `hypercomb-cli`
  (`src/commands/install.ts`): the pull twin of publish-content's push walk —
  resolve the Merkle closure from any content host over the one contract
  (`<base>/<sig>`), sha256-gate every byte before it touches disk (staged
  `.part` write + rename, so a crash can't leave a torn file the delta skip
  would trust), mine refs from text payloads, refuse lying sources, report
  holes. Present files are never refetched but ARE mined, so resolving a new
  signature over an existing folder fetches only the delta; an older
  signature is a rollback. Honors the meta-layers dialect: NO bespoke
  side-formats — output is flat sig files only. Six-case contract spec
  (`install.spec.ts`) + verified live: a 9-sig closure resolved from
  content.jwize.com with zero holes, rerun = 9 present / 0 fetched.
- `scripts/publish-site.ts`: assemble the full deployable folder locally —
  website harness build + resolver output + baked `site.json`. One command,
  no git required. `npm run publish:site -- /revolucion --out
  ../deploy/revolucion`.
- Acceptance = the xcopy contract: publish (or resolve) → serve the folder
  with the dumbest static server available (defaults, zero config) →
  Playwright pass (`npm run shot`) proves render + navigation + a beehavior
  firing, including a hash deep link opened cold. Then: resolve a SECOND
  signature over the same folder and prove the delta property (only new sigs
  written, site now serves the new head).

**Phase 4 — first real domain**
- Ship one creation (revolucion is the natural candidate) to its own domain
  via Azure SWA or Cloudflare Pages; document the recipe here.
- Decide the growth affordance: an optional "open in Hypercomb" door that
  hands the visitor a hive-link (the adopt path already exists) — off by
  default until decided.

**Phase 5 — self-host from the desktop app**
- Fold the resolver + website harness into the jwize.com self-host stack:
  the desktop app (or the relay it runs) serves a published site at the
  domain root from its own pool, tunnel-fronted. Installer → desktop app →
  your domain, no third-party server at all.
- The relay already serves flat `<sig>`; the delta is serving `index.html` +
  harness + manifest per hosted domain, keyed by the same head signature the
  resolver would install.

## Resolved and remaining questions

1. **Resolved — no OPFS**: visitor Core installs a session-memory filesystem
   before runtime import. Ordinary HTTP caching retains immutable network bytes.
2. **The hive door is per-creation, not policy** — presentation needs NO new
   vocabulary: the site plays back any number of the views configured in the
   publish (view marks ride the closure via the default-view cascade). The
   only declaration left to decide is the participation door — the mark that
   says "this site leads into the hive".
3. **Resolved — signed head indirection**: the Worker verifies the allowlisted
   publisher's signed hive index and derives `site.json` at request time.
4. **One signature for the whole site** — should the harness itself
   (index.html + runtime bundles) live inside the signed closure, so the
   install signature covers the ENTIRE site, engine included? That is the
   purest form of "put a signature in and that is the exact install" — and
   it makes engine upgrades ride the same resolve. First cut ships the
   harness alongside the closure; folding it in is the ratchet to aim for.

Related: [everything-is-a-beehavior.md](everything-is-a-beehavior.md) ·
[publishing.md](publishing.md) ·
[embedded-sites.md](embedded-sites.md) ·
[install-push-only.md](install-push-only.md) ·
[infrastructure.md](infrastructure.md)
