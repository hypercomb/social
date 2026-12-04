# Claiming a domain — one word

**Status:** BUILT 2026-10-01 (jwize: "make it so: claim domain with one
command"). Live once the operator has set the claim token (below) and the
worker, the forwarder and an essentials revision are deployed.

## What the participant does

```
domain claim inspiredbyhumans.org
```

1. The hive asks its host for the domain and answers with two nameservers.
2. The participant sets them at their registrar. That change is the proof
   that they control the domain; nothing else is asked of them.
3. The hive keeps checking. When Cloudflare sees the nameservers, the domain
   is theirs: its apex is their front door, every `<name>.<domain>` is a place
   they can switch on in the Share window, and nobody else can share there.

The key that claims is the key that publishes, so claim from the hive you
publish from. Keys live per origin.

## What the operator does

Once, ever: create a Cloudflare API token and store it on the worker.

| Permission | Why |
|---|---|
| Zone · Zone · Edit | create the claimed zone, read its status, ask for an activation check |
| Zone · DNS · Edit | the apex and `*` records |
| Zone · Workers Routes · Edit | route the domain to the forwarder |

Resources: all zones in the account. Then, from `hypercomb-relay/blossom-worker/`:

```bash
npx wrangler secret put CLAIM_API_TOKEN --config wrangler.pluginthematrix.toml
```

Nothing per participant: no binding to edit, no redeploy, no `connect`.

## How it works

### The forwarder

Every `wrangler deploy` replaces ALL of a script's routes (wrangler's own
comment: "PUT will delete previous routes on this script"). Routes a claim
adds to the main worker would vanish on its next deploy. So claimed domains
route to a second script, `hypercomb-hosts`, which only hands the request to
the main worker over a service binding:

```js
export default { fetch: (request, env) => env.HOST.fetch(request) }
```

Its config (`wrangler.hosts.toml`) declares no routes, so deploying it never
touches them. It is deployed once and changes only if forwarding does; the
main worker keeps deploying as it always has. The request URL survives the
binding, so the main worker resolves the claimed hostname exactly as if it
were routed there itself.

### The operator approves

jwize, 2026-10-31: *"I should be able to approve."* A claim starts as a
**request**: its record with status `requested`, no zone, no Cloudflare call.
An operator of the host (a `SITE_OPERATORS` key) says `domain requests` to see
what waits, then `domain approve <domain>` or `domain refuse <domain>`. A yes
makes the zone under the REQUESTER's key and the claim goes on as below; the
requester's hive tells them the nameservers within a minute. A no deletes the
request. Nothing else changes: the nameservers remain the proof, so a yes never
hands anyone a domain they do not control. A request unanswered for seven days
frees its name. `CLAIM_OPEN=1` lifts the review and makes zones at once.

Routes: `GET /claim/requests` (NIP-98, operators only) and `POST
/claim/decide` (`{domain, approve}`, NIP-98 with `payload`, operators only).

### The worker

**`POST /claim`** — NIP-98 signed (method `POST`, `u` = the URL, and a
`payload` tag holding the sha256 of the exact body, so a lifted header can
claim nothing else), body `{"domain":"<name>"}`. Taken on a host's write face
— the ZONE ROOT (`https://<zone>/claim`), never on a published site under it,
like every other write. `content.<zone>` is the legacy write face: it still
accepts, for installs that have not updated, and nothing new points at it.

| Case | Answer |
|---|---|
| no `CLAIM_API_TOKEN` or `CF_ACCOUNT_ID` | 503 — this host takes no claims |
| not a domain name | 400 |
| the domain is, is under, or holds a zone in `SITE_BINDINGS` / `SITE_OPERATORS` | 409 — already served here |
| the zone exists in the account and no claim made it | 409 — ask this host's operator (a claim never adopts a zone) |
| this key already holds the claim | 200 — the claim as it stands (idempotent) |
| another key holds an ACTIVE claim | 409 — claimed |
| another key holds a PENDING claim, not expired | the claim becomes CONTESTED: neither key is bound until the operator decides |
| another key's pending claim is older than 7 days | it lapses; this key takes the claim and the zone it made |
| this key already has a different claim pending | 409 — one pending claim per key |
| `CLAIM_PENDING_MAX` (default 25) pending claims already | 429 — try later |
| the domain is under or above another claim | 409 — a claim already covers this name |
| otherwise | the zone is created (`type: full`, `jump_start: true`) — 200 `{domain, status:'pending', nameservers}` |

`jump_start` is Cloudflare's scan of the common records (mail among them), not
a transfer. What it misses stops answering once the nameservers move, and the
participant cannot add it back: the zone lives in the host's account. Anyone
with mail on the domain should check it the day the claim goes active.

Before a lapsed or contested claim changes hands, the worker asks public DNS
where the domain is delegated: if it already points at the zone's
nameservers, the holder has proved control and keeps it. The pending cap
counts every waiting claim (contested and lapsed too), and at the cap a new
claim prunes the longest-lapsed claim whose zone never activated.

**`GET /claim/<domain>`** — public. Answers `{domain, status, nameservers}`
(`pending`, `active` or `contested`, never the key; signed with NIP-98 GET it
adds `mine`). It asks Cloudflare at most every 5 minutes while pending and
every hour once active, so an anonymous caller cannot spend the token's rate
limit; between looks it answers the stored record. While pending it asks for
an activation check at most once an hour. The first time it reads the zone
active, it WIRES the domain,
idempotently: proxied `AAAA 100::` records for the apex and `*` unless a
record already answers that name (an existing A/AAAA/CNAME is switched to
proxied instead), and the routes `<domain>/*` and `*.<domain>/*` to the
forwarder unless they are there already (a route pointing at another script
is taken over only for a domain no operator serves). Then the claim is
`active`. Every look after that re-asserts the records and the routes, so
wiring lost to anything comes back within the hour.

**The record** is the member `sign(<domain>)` of the pool
`sign('host:claims')` in the content bucket:
`{v:1, domain, pubkey, zoneId, nameservers, status, claimedAt, activatedAt?,
contested?:[pubkeys], checkedAt?}`. The pool is not public: it is never
listed, and `GET /claim/<domain>` is the only reading of it.

**The binding.** Each active, uncontested claim is a binding exactly as an
operator would have written it:

```json
{ "<domain>": { "title": "<domain>", "lineage": "<domain>",
  "publishers": [{ "pubkey": "<claimant>", "primary": true }], "frontDoor": true } }
```

so the apex is the front door (the shim host card), every
`<name>.<domain>`, at any depth, is an implicit site whose only publisher is the claimant,
and the apex itself is the domain's write face (`content.<domain>` still
accepts, as a legacy face). Claims are merged into the bindings
the router reads (beside the operators' signed records) and held for a
minute per isolate; a failed read keeps the last view and never fails a
request. An operator's binding or signed record always wins, and a claim
that overlaps one is left out. A claimed domain appears in its own
directory (`/publications.json` on that domain), never in the operator's.
A claim does not admit its key to the host's AI, which spends the
operator's money.

### The hive

`domain claim <domain> [@<host>]` — the participant's word: the model channel
is refused it (the queen has no `machine` block), though the local bridge's
operator door can still say it. The host defaults to the public content
host; `@<zone>` is read as that zone's write face — the zone root itself.

- **pending** — a toast names the two nameservers, which are also copied to
  the clipboard when the browser allows it. The hive checks every minute
  while it is open, and again at every boot until the claim settles (kept in
  `localStorage` under `hc:domain-claims`; 7 days, then it stops asking).
  Saying the word again checks at once.
- **active** — the public reading never names the key, so before saying
  "yours" the hive asks again with the signed POST, which answers only the
  holder. Then a toast: the domain is yours. The domain is added to the
  hive's Hosts (`hosts:add`), so the Share window shows it as a switch.
- **contested** / **refused** — a toast with the reason.

## Opening the domain on a creation

A claimed apex is its host's front door: the card, with the creations
switched on here. The claimant can instead open the bare domain on one of
their creations (jwize 2026-10-05, for pointblanksolutions.ca: the domain is
both the offer and the proof of the hosting). In the Share window, on the
domain's row, Own address → **Make it the front page of `<domain>`**. That
signs `addresses["<domain>"] = "<lineage>"` in the index; the label is `@`,
the apex's own name in DNS.

- The apex then serves that creation through the visitor engine, exactly as
  any door serves its site: its page, its tiles, every view and filter.
- One origin runs one shell (the card and the visitor engine each bring their
  own service worker and storage), so the card moves to **`host.<domain>`**.
  That first-level name is reserved on every front door: never a site, never
  an own address, and read-only. `/hosts` and `/@hypercomb` on the apex
  redirect there.
- The apex stays the zone root, so every write still lands there.
- **Use the root path** on the same row puts the card back at the apex.

## What the front door shows

The card a visitor sees is a **showcase** (jwize 2026-10-24: "like your tiles
with the beautiful images showing and they lead to the subdomains"). A
domain's hives are its subdomains, so the page is:

- **A lean header** (jwize 2026-10-24: "this area needs to be lean"): one
  small brand row (the mark, the domain's name, its sentence on one line, the
  count) and the **search across the full width** beneath it.
- **Only this domain's showcase** (jwize 2026-10-24: "your visitors should
  only see your showcase not your connections"). The owners of a domain (the
  keys its own root names in the ledger, `/publications.json`) sign what it
  shows as `showcase:<zone>`: an atom `{ kind: 'host:showcase', zone, items:
  [{ pubkey, lineage }], domains: [zone] }` named in their signed index, the
  same path a zone's card takes (`welcome:<zone>`). The page reads the index
  from the domain itself, checks its signature and the atom's name, and draws
  exactly the items it names plus everything on the domains it shows in full.
  A domain with no showcase yet draws what opens on it. Visitors never see
  the owner's other domains. The owner keeps those in their own hive: their
  community, one row per domain, where a creation is turned on or off for the
  showcase (shim `showcase-record.ts`).
- Every name is one tile; it wears the picture its hive's own tile wears, or
  a cover drawn from its signature. Give a hive's top tile a picture and it
  appears here at the next publish.
- **Everything on the page is a tile** (jwize, 2026-10-25: "everything in
  your home page should be a tile … the extensions and minimal and everything
  is just an automaton or we break the architecture. They have deployed
  webpages that we can navigate to"). The staged links (each may name an `icon`
  from a closed set: `tour`, `app`, `host`, `download`, `extension`, `docs`,
  `source`) and the platform's own doors (the tour, the app, documentation,
  source, licensing) are hexagons in this domain's row, after its hives: the
  same shape, a glyph for a picture, and a link for a click. No membership
  panel and no card grid remain.
- **Communities** (jwize, 2026-10-25): when the owners signed named pages in
  the showcase, a strip of names sits under the search: **All**, then each
  community, and a sideways swipe on a phone turns the pages, round the ends.
  A community only filters this domain's row; the followed domains stay the
  master list (`showcase.md`, "Communities").
- **How a page is drawn** (jwize, 2026-10-25): the same tiles in the brand's
  hexagons (the default), or in another template the record names (`view`):
  the row launcher, the iPhone launcher, a list of blocks, or a square column. The owners
  choose it per page and per community; `?view=` asks for one on the address
  (`showcase.md`, "How a page is drawn").
- **Follow a domain** (jwize, 2026-10-25): a search line that names a domain
  this browser does not follow offers **Follow <domain>** (when nothing matches
  it says so too); an input at the foot follows one as well, fixed to the bottom
  of a phone. The domain must answer the way a host does, across origins and
  with a good status and the right shape: `/pin` with a signature, or
  `/publications.json`, or `/content/manifest.json` (a domain that merely allows
  cross-origin reads is not a host, and one under this domain is never followed
  here). Then it is kept in this browser's `community:hosts` and becomes a row, open,
  with what it publishes: its own ledger (`/publications.json`), cut to the
  names under its own domain and drawn as its own word, never as proof of who
  owns a name here; and the creations it holds itself. The routes its offering
  pool names are not followed: only this domain's own pool is read for them.
- **On a desktop** the setup waits behind the Manage icon, beneath the list:
  **Manage this hive**, whose *Creations and sources* is the gallery that turns
  a domain's offerings on here, and whose *Package replication* holds **Set the
  root…**, the way to the root screen ([root-override.md](root-override.md)).
  It is the dashboard and the hosting. A phone shows the list, nothing else.

Choosing tiles for a hive elsewhere (`?home=`) is a task, not a visit: that
page keeps the gallery and its return bar.

**Viewing a front door before it is live.** `node scripts/preview-front-door.cjs`
opens a real browser window at the domain's own address (`--domain <zone>`,
`hypercomb.com` by default) with the shell built from your working tree and the
data the domain's own, live: nothing is uploaded or signed. `--phone` is a touch
phone (hold a tile, swipe the pages); `--no-build` reuses the last build.

**One tile per name.** Every publish of one name is one tile on the page
(jwize 2026-10-24: "an aggregate so we don't duplicate tiles on the home
pages"). A tap goes to its content; holding it (or a right-click, the menu key, or Space) opens its details: every version, this domain's pinned first,
and under each version every domain it opens on, each its own link. Identical
publishes (one head) are one row however many domains or people carry them;
the tile counts its owners when there is more than one. What the ledger
verified leads every choice; a domain's pool counts only for addresses under
that domain.

## Turning a publish off

An owner turns a publish off from any front door (jwize 2026-10-24: "if it is
my domain I should be able to unpublish directly from hypercomb.com because I
have the ownership key"). In a tile's versions, **Yours? Manage it** shows a
*Your hive* field and, on each verified owner's row, **Off on <this domain>**
and **Off everywhere**.

- **The front door holds no key and never asks for one.** Off hands the row
  to the owner's own hive: `<hive>/#turn-off=<request>`, the row's public
  coordinates in the fragment (no server sees it). The hive is hypercomb.io
  unless the owner types another, such as `http://localhost:4250`.
- **The hive acts only with the key it already holds** — it never mints one
  for a link — reads what the turn-off would write, and asks with that result
  in front of the owner: the index key (beside the link's title when they
  differ) and which domains it stays open on. On a yes it signs the index,
  records the result, drops the domain from the branch's host marks (or its
  next publish would open it again), and goes back to the front door.
- **The link never chooses a door.** Anyone can make a link, so its domain is
  only ever the one taken out: the index is read and written through the
  owner's own publishing hosts. A refusal (another key, a newer head, an index
  that cannot be read) stays in the hive; only a written turn-off goes back,
  and only to a domain the index really opened it on.
- **Turning off is reversible.** Only `doors[key]` moves: off here takes the
  domain out of the list, off everywhere writes `[]`. The head stays in
  `roots`, so a domain is turned back on from the Share window without sharing
  again. A publish that opens on every domain (its index names no list) is
  turned off here from the Share window, where its domains are chosen; the front door
  offers Off everywhere for it. Unpublishing stays its own act.
- **One writer per hive.** A hive tab admits one writer, so a hand-off that
  lands while the hive is open in another tab is passed to that tab over a
  same-origin channel; the new tab says where to look.

Code: `hypercomb-shim/src/bootstrap/turn-off-link.ts` and the versions sheet
in `showcase.ts`; `hypercomb-shared/core/invite-capture.ts` (the capture and
relay); `hypercomb-essentials/src/sharing/publish-turn-off.ts` (the one
validator), `publish-turn-off.drone.ts` (the hive's side) and `setHiveDoors` in
`publish-branch.ts`.

## What the front door calls itself

A link to a claimed domain previews under the domain's own card, not the
shell's name. The card is a **pool of meaning**, never a file:

```
hosts welcome pluginthematrix.com Plugin the Matrix | Creations worth carrying
```

signs an atom `{ kind: 'host:welcome', zone, title, tagline, links }`, sends it
to your host and names it in your signed index as `welcome:<zone>`. The host
adds every card ever named to the pool `sign('welcome:<zone>')`, so the
history only grows and replicates like any pool; the front door wears the card
the zone's own publishers sign now (primary first). The worker writes it into
the page itself (`<title>`, the share card, and `#hc-welcome` for the shim),
because a link preview runs no script.

Why not `welcome.json`: every zone a worker fronts is served from one shim
origin, so a staged file can only name all of them at once, and only whoever
deploys the origin can change it. The file is still read where no card is
signed — a plain static host with no worker in front of it.

## Contested and lost claims

A contest lapses 7 days after it began. Before that, the operator decides it
by editing the record (`sign('host:claims')/sign(<domain>)` in the content
bucket): set `pubkey` to the winner and drop `contested`. A participant who
lost their key is moved the same way, by setting `pubkey` to their new key.
Deleting the record does NOT free the domain: the zone stays in the account,
and a claim never adopts a zone. Releasing a claim, and moving a claim to
another key, are not words yet.

## Related

- [hosting-from-a-machine.md](hosting-from-a-machine.md) — the three ways to run a host
- [deployment-stages.md](deployment-stages.md) — sharing requires hosting
- `hypercomb-relay/blossom-worker/scripts/connect-domain.mjs` — the operator's
  manual path, still used for domains the operator runs themselves
