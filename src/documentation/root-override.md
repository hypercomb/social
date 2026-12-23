# The root screen — set the package root by its signature, before any package code loads

*jwize, 2026-11-13:* "we should have a place where we can do an override and set a
new signature root so that we can host any os." · "before dynamic loads so that we
have an injection point to save a corrupted or compromised build." · "Maybe something
we type into the console but probably should show some interface and input values
from there." · "and have the most recent as well. Maybe this file can only be created
by a remote signer."

And, settling that last thought the same day: "You only have to publish a package. The
override is just so that if something gets compromised it should load the default or a
set replacement." · "the replicator get the package they adopted so it would already
have the signature."

So there is no signing step and no override record. The screen loads **the default**,
or **a replacement the device already holds**: a package adopted here is held here with
its signature.

Everything else that changes what runs is drawn by the package: the hosts desk
([packages-window.md](packages-window.md)), the update notice, the words. A package
that is broken or hostile cannot be trusted to draw its own way out. The root screen
is the shell's.

## Where it stands

The screen is **runtime's**: `hypercomb-runtime/src/root-screen.ts` (the plan, the
take, the list, the form) and `root-ask.ts` (the console's word and the address). It
is plain DOM with its own styles, framework-free, and every shell draws the same one.
It left the Angular shell on 2026-12-01 (*jwize:* "phase out any angular and add this
to our minimal host setup").

A shell hands in only what is its own (`RootScreenShell`): the publisher it ships
with, if any; the participant's own follow record; a schnorr check; and the import
map it caches for the restart.

| Shell | Where | The gate stands |
|---|---|---|
| **Web shell** | `hypercomb-web/src/setup/root-override.ts`, called from `bootstrap()` in `main.ts` as `rootOverrideGate()` | after the packed-store gate, and **before `ensureInstall`, the import map, `DependencyLoader.load`, the boot bees and Angular** |
| **Minimal host** (the shim: what a host's own address serves) | `hypercomb-shim/src/bootstrap/root-screen.ts`, in the pinned bootstrap; `main.ts` awaits `acquisition.rootScreen?.()` | after the packed-store gate and the pinned bootstrap, and **before the host console, `DependencyLoader.load`, the boot bees and the first pulse** |

On a page where the screen is up, no package code has run. This is shell code, and
has to be: it is the one part of the system that must work when the package does
not. The native shell does not have it yet.

## On the minimal host

*jwize, 2026-12-01,* of what a desktop runs at a host's own address: "basically a
signature install of your choice. Basically it's just another operating system that
we manage from hosts … we have access to the hosts setup that we can set a new
signature as the root."

What runs at a host's address in a browser is the root that browser took. A browser
that took none sees the host's front page; one that took a root starts on it, and
`/hosts` (or `/@hypercomb`) is the way back to the hosts setup.

- **No default publisher.** The host compiles in no domain and no key, so nothing is
  "the publisher this shell ships with". The list leads with **what this domain
  offers** (the head of its own `host:packages` pool), and the take goes by the
  origin door.
- **The acquisition stays out of `main.js`.** The screen arrives with the pinned
  bootstrap; `main.js` carries only the asking half, so `hypercomb.root()` answers
  before anything else has loaded.
- **A managed site door stands aside.** It runs the package its publisher names and
  follows it, so another root there would be taken back on the next boot.

### Hosts, the one item the host keeps on the page

*jwize, 2026-12-01:* "add hosts as a primary install item" · "it should allow you to
add a new operating system entrance signature root to allow the behaviors to be
limited to that install. You should be able to follow other domains and use there
packages as well. You should be able to select the items you want active and save a
new root signature for the install that you can host on your machine."

A root taken at a host's address runs alone and the host console steps aside for it.
Everything that could have said `hosts` after that — the command line, the rail's
launcher — is chrome of the Angular shell, which the minimal host does not carry. So
the host itself keeps one quiet word in a corner of every warm page: **hosts**
(`hypercomb-shim/src/bootstrap/hosts-door.ts`).

- **The package answers the hosts desk's door** (`hosts:open`): the desk opens on
  that page, nothing reloaded. The desk is where an install is composed
  ([packages-window.md](packages-window.md)): packages on and off, packages of the
  domains you follow, what runs saved as a root of its own, and that root sent to
  your host. Its *Set another root…* comes back here.
- **Nothing answers** (a root with no desk in it, a package that did not come up):
  the page goes to `/hosts`, the host's own console, drawn before any package code.
  Its *Package replication* carries *Set another root…* and, once a package that
  answers is up, *Choose what runs here…*, which opens the desk.

The word is the host's, not the package's: a root that limits what runs to three
behaviours still has it. It is a button and not a link (a link invites a second tab
on the same hive, and a second tab is a second writer on one store). It steps aside
while the desk is up, and it never stands on a managed site door, a published
website or a sandbox door.

The whole round, as it was run on a scratch minimal host on 2026-12-01 with no
Angular on the page: a root taken on this screen; `hosts`; a package turned off;
*Save as a package…* (the new root's signature; the off list is folded into the
root, so it does not follow the participant to the next root); a second domain
followed and one of its packages turned on; saved again; *Use as the root of* a
relay on the same machine (1,504 files, then the signed pointer); and this screen
listing both saved roots, switching between them, and taking one off the list.

## How it is reached

### The way back

*jwize, 2026-12-04:* "also make sure the way back is clear" · "should be a command line
option and url address option".

From inside any package, on a phone or a desktop, the way back to the choice is one of
two, and they are one path:

- **The command line:** `root` (`hypercomb-essentials/src/commands/root.queen.ts`). It
  goes to this page's own address with `?root` added, so the screen stands before any
  package code. `root mobile`, `root desktop`, `root previous` or `root <sig>` goes to
  `?root=<word>` and takes that root at once. The word can never be switched off:
  it is in `ALWAYS_LIT_WORDS` (`commands/word-enablement.ts`) beside `help` and
  `undo`. There is no on-page button for it: consoles stay minimal.
- **The address:** `?root`, from any page of the host.

On the screen, the host's built-in `mobile` and `desktop` stand under their own
heading, *The way back, built into this host*, above everything else. A line under the
title says how to come back again: *type root on the command line, or add ?root to the
address*. The first visit's card says the same, so a visitor knows before they pick.

- **The console:** `hypercomb.root()`, or `hypercomb.root('<sig>')` to fill the
  field. It only leaves a note for the next boot (`sessionStorage`,
  `hc:root-override`) and restarts, so the screen stands before dynamic loads.
  Each shell's `main.ts` defines it before its boot, so it answers even when the
  hive never comes up; the web App keeps the word on the same object.
- **The address:** `?root` opens the screen with an empty line. `?root=<sig>` or
  `?root=<name>` **takes that root at once**, with no press (below). The parameter is
  taken off the address as it is read.
- **The hosts setup, on the minimal host:** *Manage this hive → Package replication
  → Set the root…* (*Set another root…* once one runs). It is a link to the page's
  own address with `?root`, so it works on a cold host and on one whose package will
  not come up.
- **The hosts desk:** on this origin's pane, *Set another root…* beside *Save as a
  package…*. The desk only says the shell's console word, so the line shows on every
  shell that has the screen and on none that does not.

A note from the console can **open** the screen and **fill** the field; the take is a
press on the screen's own form.

### The address names the root, and nothing else runs

*jwize, 2026-12-04:* "You open by ?root and then nothing should load accept the root
you provide unless it is invalid. If invalid you should go to the ?root screen next
refresh."

`?root=<sig>` (or a name, `?root=desktop`, read as the line reads it) is taken the
moment the screen stands, before the host console, every dependency and every bee. The
package that ran here before never starts on that page: the gate does not let the boot
go on while the take is arriving, and a take restarts the page onto the new root.

- **Taken:** the page restarts onto it. The parameter is already off the address, so
  the restart does not take it twice.
- **It is what runs here already:** that is the root asked for, so the boot goes on.
- **Refused or failed** (not held, not the default, not served by this domain; or its
  files could not all be had): nothing runs. The screen stands with the reason, and
  the address is set back to `?root`, so a refresh comes back to the screen, empty,
  never to the package that ran before.

An address can only **name** a root. Whether it may be taken is still the three doors
below, so a link can never bring in a root nobody here vouches for.

## The line is a small command line

*jwize, 2026-12-02:* "You should be able to go to hosts and set a configuration and
create a named Package and that package can be switched between from other packages
like the current package which is the dashboard." · "we should be able to put some
sort of command line into short circuit the initial load just in case malicious code
gets into the mix. In other words we just go back to a previous package or go to a
new."

A package is switched by its **name**. The screen's field takes one of three things,
and Enter is the press (`rootForWord`, pure):

| Typed | Means |
|---|---|
| a name, like `dashboard` | the package known here under that name: saved in this hive first (its newest), then what this domain offers, then what a carried host lists |
| `previous` (or `back`) | the root that ran here before this one |
| a signature | that root |

`hypercomb.root('dashboard')`, `hypercomb.root('previous')`, `?root=dashboard` and
`?root=previous` open the screen with the word already on the line, so the whole
switch is that and Enter, before anything of the current package has loaded. The
running package says its name beside its signature.

A name only **names** a root: it is read against the list the screen already shows,
and whether the root may be taken is still the three doors below. A word vouches for
nothing. A package saved as `previous` or `back` is reached by its signature. A name
nobody saved or offered, and `previous` when nothing ran before, take nothing and say
so.

Names come from the hosts desk's *Save as a package…* (one lowercase word,
[packages-window.md](packages-window.md)). Two named packages, say `dashboard` and
`mobile`, are two entrances into the same hive, and this is how either is entered.

## A first visit is asked: `mobile` or `desktop`

*jwize, 2026-12-02:* "Perhaps you should have mobile and desktop views named
signatures that are installed by default whichever we choose." · "mobile is the
default for mobile and desktop for desktop."

*jwize, 2026-12-04:* "Ask first."

Two names are the entrances a host may set. On a first visit to a host's own address,
a browser with nothing installed **runs nothing and is asked**
(`hypercomb-shim/src/bootstrap/default-entry.ts`): a small card, *Open this host as*,
with one button per entrance the host can open. The device only orders the question:
on a phone (a coarse pointer on a small screen, the same test the front page uses)
**`mobile`** comes first, anywhere else **`desktop`**. It never picks on its own.
The card's last line says how to come back to the choice later: the `root` word on
the command line, or `?root` on the address. Escape declines, and the front page
stands. Once a name is picked, the front page stays while the package arrives, with
one line at its foot (*Opening desktop… 312 files*), and the page then starts again
on it.

*jwize, 2026-12-08:* "Yes, translate them." The card, its line, and the root screen
stand before the runtime loads any catalog, so on the minimal host they ask for the
visitor's own language first (`loadVisitorWords`, `hypercomb-shim/src/locales.ts`,
handed to the bootstrap as `words`). Only the visitor's locale is loaded, once per
page, and the runtime's own load finds it already resolved; English needs nothing,
because every line carries its English. The wait is at most 1.5 seconds
(`WORDS_WAIT_MS`): a slow link gets the English, never a screen that does not come.

*jwize, 2026-12-09:* "translate the front page and the mobile · desktop switch too."
main.ts asks for the language as boot starts and keeps the splash up until it is here
(again at most 1.5 seconds, `FIRST_PAGE_WORDS_WAIT_MS`), so the front page draws in it
from the first frame. The switch and the card's buttons say *mobile* and *desktop* in
the visitor's words (*Mobil · Desktop*), the same words the card's last line uses; what
a press takes is still the name, and the names typed after `root` stay as they are.

- **The host chooses by naming, and its built-in entrance is the floor.** The name
  means the newest member of the domain's own `host:packages` pool wearing it
  (`npm run publish:revision -- desktop`, or the desk's *Save as a package…* and *Use
  as the root of*), so a host may hold both at once, and the domain's newest is
  always preferred. A domain that offers none under the device's name falls back to
  the entrance the host carries under that name in its own pinned bytes (below, *The
  entrances built into the host*; jwize, 2026-12-04: "the first time you are guided
  to the need either mobile or desktop the signatures for these are embedded"). A
  name neither resolves is not offered; when neither name resolves, nobody is asked
  and the front page stands as before.
- **Only a first visit.** A browser that runs a package, this one or any other the
  participant took, is never moved, and a newer package under the same name is an
  update the participant chooses. Boot does not change what runs.
- **Only at the bare address** (`/`, no query). `/hosts` is the owner managing, a
  handoff is choosing tiles for a hive elsewhere, and neither asks for a package.
- **Not when the root screen was asked for** on that boot: the participant is
  choosing by hand. Not on a managed site door, a published website or a sandbox
  door. Once per package per session, so a pick that will not install leaves the
  front page standing instead of trying on every load.
- **The other entrance is one word away** (below, *The way back*): `root mobile` or
  `root desktop` on the command line, `?root=mobile` on the address. The screen lists
  **every named package this domain offers** (`offeredPackages`: the newest pool
  member under each name), not only its newest.
- **No new door.** A package this domain offers is the same install the host console's
  *Replicate* makes, every file checked against its name, admitted by the gate's SELF
  door or not at all. A built-in entrance goes by the root screen's built-in door: the
  OVERRIDE door, its files from this domain first and then the hosts it names, because
  the pin that verified the host's bytes is what vouches for it.

Nothing installs on a cold host by itself: a package starts only on the visitor's
pick. A pool says what a domain **holds**. On the worker, a front door's pool is
derived from the names its binding lists (`packages`, 2026-12-23): one member for
each `install:<name>` its publisher signed, left out until the host holds that
package whole. So **a domain opens what its owner last served as `desktop`**: save a
package under the name `desktop` on the Hosts desk and serve it from the domain, and
the next first visit that picks desktop gets it. Nothing is redeployed, and serving
an earlier package under the same name is the way back. `publishing-a-revision.md`,
*A front door offers named packages*, has the host's side.

### `mobile` is the host itself, and the choice is kept (2026-12-05)

*jwize, 2026-12-05,* after his phone opened the hive's phone editor from the card:
"We need the host mobile with the commmunity not some broken version." · "it should
also be a minimal build there is no desktop and other stuff just the host and the
commmunity plus the switch between the mobile and desktop views." · "even when I click
the mobile the switch comes up every refresh."

So the two views are not two packages (`hypercomb-shim/src/bootstrap/host-view.ts`):

- **`mobile` is the host's own page**: search, the domain's creations and the hosts
  setup, drawn by the pinned bootstrap. Picking it installs nothing, and on every later
  boot `main.ts` stops before the first dependency, so no package code runs at all. The
  built-in `mobile` entrance is an empty slot, and a domain's package named `mobile` is
  no longer what the card opens.
- **`desktop` is the package** (the domain's newest under that name, the built-in
  entrance as the floor), as before.
- **The choice is kept** in the pool `host:view` (`{ v: 1, view }`, one current
  record, written only by a press), never a browser key. A browser that chose either is
  never asked again, and a pick that would not install is not asked again in that
  session. A browser that never chose keeps what it ran before.
- **The switch**: one quiet line, `mobile · desktop`, the view in effect lit: in the
  middle of the foot on the host's own page, in the corner opposite `hosts` over a
  package (the middle is the package's own there, the empty hive's card). A press keeps
  the choice and starts the page again; `desktop` with nothing installed opens the
  desktop package first.
- **From the address**: `?root=mobile`, or `/root mobile` on the command line, is the
  same press. Without the slash, `root mobile` is read as two words (`mobile` is a word
  of its own), as on every command line.

## What it shows

- the root running now;
- a line for a package's name, `previous`, or a 64-character root signature, and
  **Take this root** (above, "The line is a small command line");
- **Most recent**, each with *Use* (which fills the field):
  - **Built into this host** — first, always: the entrances the shell carries in
    its own verified bytes (below). Never removable;
  - **The default** — next. The root the publisher this shell ships with names in
    their signed index, read and schnorr-checked by the shell (`readInstallChannel`),
    with the date it was signed. It is read against the shell's own publisher record
    (`shellDefaultFollow`, `install-publisher.json`), never the follow record in
    browser storage: that record is exactly what a compromised build could have
    rewritten, and "load the default" has to mean the one it could not touch. A
    shell that ships no publisher (the minimal host) has no such row;
  - **This domain offers** — the head of this domain's own `host:packages` pool. On
    a host's own address it is the first row. The origin door takes it;
  - **Ran here before** — the roots this shell ran before the current one, newest
    first, up to five. The activation record carries them (`previous`, written by
    `activate()` in `hypercomb-runtime/src/acquire.ts` inside the write it already
    makes). A root that is also a saved package wears its name;
  - **Signed by the publisher you follow** — only when you follow a publisher other
    than the default: their signed root, named by the start of their key so a record
    that was changed under you is visible;
  - **Saved in this hive** — the newest members of this hive's own `host:packages`
    pool, by name (a package saved on the hosts desk lands here);
  - what each carried host lists as its head;
- **Continue without changing**, which lets the boot go on. Escape does the same.

### Removing a line

*jwize, 2026-12-01:* "remove installs from the install history as well."

A line this device itself keeps carries **Remove**; the root that runs never does.
It takes the line off the list and nothing else (`hypercomb-runtime/src/root-history.ts`):

| Line | What Remove does |
|---|---|
| **Ran here before** | The root is dropped from the activation record's `previous` (`forgetPreviousRoot` in `acquire.ts`, the record's owner). A history row is a local forget by design |
| **Saved in this hive** | The saved packages pool is append-only, so the member stays. The root is **put away** (a document in the pool of meaning `root:put-away`, written through the Store like every other durable record, never a browser key) and named in a fold under the list, *Removed from this list (n)*, with **Put back**. Hide first ([hide-first-delete-second.md](hide-first-delete-second.md)); nothing on the screen deletes one |

No byte leaves the device and what runs does not move: a removed root that is held
here is still taken by its signature. A root taken again after it was put away goes
back in the list by itself, since taking it is choosing it. What a publisher signed,
what this domain offers and what a host lists are not this device's to remove. The
list of what was put away decides what is **shown**, never what may be taken.

## The entrances built into the host

*jwize, 2026-12-04:* "This way the first time you are guided to the need either mobile
or desktop the signatures for these are embedded and always options to go back to
from ?root even if you divide the packages into other named items."

The minimal host carries two roots by name, `mobile` and `desktop`, in
`hypercomb-shim/src/bootstrap/entrances.json`: a name, a signature, and the hosts that
serve its files. The file is bundled into the pinned bootstrap, never fetched, so the
pin that verified the bootstrap vouches for both.

- **Offered, never run on their own.** They head the screen's list on every host and
  every boot, with *Use* and nothing else: no *Remove*. One is taken only when it is
  chosen, named on the line, or named on the address (`?root=<sig>`).
- **The way back, whatever the domain names next.** A domain may divide its packages
  under other names, or move `desktop` on to a newer root. The word on the line then
  follows the domain (its names come first), and the built-in row stays as the fixed
  way back. A built-in name is used for the word only when nothing else names it.
- **An empty slot is not offered.** A name with no signature yet (no package has
  been published under it) draws no row.
- **Changing one** is an edit to the file and a build. The bootstrap's bytes change,
  so the pin changes, and the host's next deploy carries it.

## What may be taken

No unsigned door is opened. `planOverride` (pure) answers in this order:

| Door | When | How |
|---|---|---|
| **held** | the root was adopted here before — it ran here or was admitted here (the shell's signature store) — and reads as a package root | composed from bytes already held (`applySelection`); no host is asked. This is the rollback, and the "set replacement": the device already has it |
| **built-in** | it is one of the entrances the shell carries in its own bytes (`RootScreenShell.entrances`) | `acquire` through the **OVERRIDE** door, from this domain first and then the hosts the entrance names. The pin that verified the shell's bytes is the vouch, so no index is read and a substituted one does not stop it |
| **signed** | it is exactly the root a verified signed index names: the default's, or that of a publisher you follow | `acquire` through the gate's **OVERRIDE** door (`activation-authority.ts`), from that publisher's hosts, every file checked against its name |
| **origin** | this very domain serves the root's file | `acquire` from this origin; the gate's SELF door decides |

Anything else is refused, with the sentence saying why: not a signature, already
what runs, an index that was substituted (nothing is taken on its word; a held root
is still a rollback, and the default is still the default when it is another
publisher's index that was substituted), or a root nothing vouches for.

- **The root runs alone.** Picks laid over the trunk are released (`alone`), because
  a pick may be exactly what a rescue is leaving. Their bytes stay held.
- **Paths turned off stay off.** That only ever removes code.
- **Complete or absent.** A refusal or a failure leaves what runs exactly as it was.
- **Nothing is deleted,** and the screen keeps no record of its own: taking a root
  is the ordinary activation, so there is no second truth to drift or forge.
- **A trusted signature is not always a root.** The store trusts every signature it
  admitted, layers and draft records among them. Only a layer with packages under
  it and the bundles they import (`readsAsPackageRoot`) is taken as a root.
- Not on a published website (session memory, a publisher's renderer) and not on a
  sandbox door (which writes nothing).

After a take the shell caches the import map the new root makes and restarts onto it.

## Getting a replacement onto a device

Publish the package ([packages-window.md](packages-window.md), "A package of your
own"), and adopt it on the device the ordinary way, through the hosts desk. From then
on the device holds it and the screen can load it, by signature or from *Ran here
before*. A root a device has never adopted is taken there only if it is the default,
a followed publisher signed it, or that domain serves it.

## Ratchets

- `hypercomb-runtime/src/root-screen.spec.ts` — the plan (each door, each refusal,
  held before everything, nothing on a substituted index), what reads as a package
  root, what a word on the line means, the built-in entrances (heading the list, never removable,
  taken through the override door from this domain then their hosts, a moved-on name still
  following the domain) (a name, `previous`, a signature, and nothing
  else), a note from the console only opening the screen and filling the line, the address taking the root
  it names at once while the boot waits (and asking again for the screen when refused), the take calling the
  override door only for a signed root, the default still taken when another index
  was substituted, a root taken by the origin door with no publisher at all, the
  order of the list, the gate drawing only when asked, and no signing code, record or
  framework in the screen.
- `hypercomb-web/src/setup/root-override.spec.ts` — where the gate stands in the web
  shell's `main.ts`, the default read from the publisher that shell ships with and
  never from browser storage, and that nothing of the screen is left in that shell.
- `hypercomb-shim/src/bootstrap/root-screen.spec.ts` — the minimal host: its `mobile` and `desktop` entrances bundled from `entrances.json`, no default
  publisher, the participant's own follow beside, a managed site door standing aside,
  the gate awaited before the host console and every dynamic load, only the asking
  half in `main.js`, and the hosts setup reaching the screen by a link that takes
  nothing.
- `hypercomb-shim/src/bootstrap/default-entry.spec.ts` — a first visit asked (nothing starts without a pick; this device's name first; declining runs nothing); mobile
  on a phone and desktop otherwise, only what the domain offers under that name,
  only on a first visit to the bare address, standing aside for a running package,
  the root screen, a managed door and a published site, once per session when it
  will not install, never awaited by the boot, and no door of its own.
- `hypercomb-runtime/src/host-packages.named.spec.ts` — the newest package under
  each name a domain holds.
- `hypercomb-runtime/src/root-history.spec.ts` — removing a line: a root that ran
  before forgotten in the record with nothing else moved, a saved package put away
  and put back, one taken again going back by itself, and nothing deleted or taken.
- `hypercomb-shim/src/bootstrap/hosts-door.spec.ts` — `hosts` on a warm minimal
  host: the desk when the package answers and the host console when nothing does, a
  button and never a link, stepping aside for the desk, never on a managed site door
  or a published website, put up when the console steps aside, and the console's own
  way to the desk.
- `hypercomb-essentials/src/sharing/host-package.spec.ts` — the desk reaching this
  screen by the shell's word, on this origin only, taking nothing itself.
- `hypercomb-runtime/src/activation-authority.spec.ts` — the OVERRIDE door admits
  only on the shell's word.
- `hypercomb-runtime/src/previous-roots.spec.ts` — the roots that ran before: the one
  being left goes first, the one being taken is never its own past, five kept, and no
  storage write of its own.
