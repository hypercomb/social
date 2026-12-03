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

### The view switch: community, the package, hosts

*jwize, 2026-12-03, on a laptop that showed the front page at his own domain:* "my
laptop shows the community view not the desktop view" · "Maybe if we put a way to
change views in the search that might work? or some easy way to switch between the
two" · "or the hosts view we talked about".

A host's own address has three places, and the host keeps their three words on every
page of it, in one order (`hypercomb-shim/src/bootstrap/view-switch.ts`):

| Word | Where it is | A press |
|---|---|---|
| **community** | the host's front page: the search, what the domain shows, the domains this browser follows. A cold host draws it; on a warm one it stands at `/hosts`. | from a package, goes to `/hosts` |
| **the package's name** (`desktop`, `mobile`, or the name the running root wears on this domain; `package` when it wears none) | what runs, at the host's bare address | from the front page, goes to `/`. Where nothing runs yet it is the package the domain offers for this device, and the press **enters** it |
| **hosts** | where what runs is chosen | over a package, its hosts desk when it has one; otherwise, and always from the front page, this root screen |

The word you are on is marked and does nothing. On the front page the three stand in
one line under the search; over a running package they are the host's quiet corner,
where `hosts` stood alone until 2026-12-03.

- **The search takes the words too.** On the front page, a line that is exactly one
  of the words on the switch, then Enter, is a press on it. Anything else typed there
  is a search, as before, and a line that names a domain to add is still that.
- **Entering by hand is the first visit's install.** Where nothing runs and the domain
  offers a package under the device's name, the package word enters it exactly as the
  default below does (`enterPackage` in `default-entry.ts`): the domain's own package,
  served by the domain, every file checked, then the page starts again at `/`. A press
  is the participant choosing, so none of the first-visit rules apply to it.
- **A host that offers nothing for the device** shows `community` and `hosts` only.
- It is the host's, not the package's, it is buttons and never links, it steps aside
  while the desk is up, and it never stands on a managed site door, a published
  website or a sandbox door.

### Hosts, the word the host keeps on the page

*jwize, 2026-12-01:* "add hosts as a primary install item" · "it should allow you to
add a new operating system entrance signature root to allow the behaviors to be
limited to that install. You should be able to follow other domains and use there
packages as well. You should be able to select the items you want active and save a
new root signature for the install that you can host on your machine."

A root taken at a host's address runs alone and the host console steps aside for it.
Everything that could have said `hosts` after that — the command line, the rail's
launcher — is chrome of the Angular shell, which the minimal host does not carry. So
the host itself keeps the word on the page: **hosts**, one of the three words of
the view switch above (`hypercomb-shim/src/bootstrap/hosts-door.ts` is what the word
does; the switch draws it).

- **The package answers the hosts desk's door** (`hosts:open`): the desk opens on
  that page, nothing reloaded. The desk is where an install is composed
  ([packages-window.md](packages-window.md)): packages on and off, packages of the
  domains you follow, what runs saved as a root of its own, and that root sent to
  your host. Its *Set another root…* comes back here.
- **Nothing answers** (a root with no desk in it, a package that did not come up, or
  the front page, which stands before any package code): the page starts again on
  this root screen. Until 2026-12-03 it went to `/hosts`, the host's console; that
  is the switch's `community` now. The console's *Package replication* still carries
  *Set another root…* and, once a package that answers is up, *Choose what runs
  here…*, which opens the desk.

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

- **The console:** `hypercomb.root()`, or `hypercomb.root('<sig>')` to fill the
  field. It only leaves a note for the next boot (`sessionStorage`,
  `hc:root-override`) and restarts, so the screen stands before dynamic loads.
  Each shell's `main.ts` defines it before its boot, so it answers even when the
  hive never comes up; the web App keeps the word on the same object.
- **The address:** `?root`, or `?root=<sig>`. The parameter is taken off the address
  as it is read.
- **The hosts setup, on the minimal host:** *Manage this hive → Package replication
  → Set the root…* (*Set another root…* once one runs). It is a link to the page's
  own address with `?root`, so it works on a cold host and on one whose package will
  not come up.
- **The hosts desk:** on this origin's pane, *Set another root…* beside *Save as a
  package…*. The desk only says the shell's console word, so the line shows on every
  shell that has the screen and on none that does not.

A note or a link can **open** the screen and **fill** the field. Neither can take a
root: that is a press on the screen's own form.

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

## The host's default: `mobile` on a phone, `desktop` on a desktop

*jwize, 2026-12-02:* "Perhaps you should have mobile and desktop views named
signatures that are installed by default whichever we choose." · "mobile is the
default for mobile and desktop for desktop."

Two names are the entrances a host may set. On a first visit to a host's own address,
a browser with nothing installed enters the one for its device
(`hypercomb-shim/src/bootstrap/default-entry.ts`): a phone (a coarse pointer on a
small screen, the same test the front page uses) takes the newest package this domain
offers as **`mobile`**, anything else takes **`desktop`**. The front page stands while
the package arrives, with one line at its foot (*Opening desktop… 312 files*), and
the page then starts again on it.

- **The host chooses by naming.** A domain that offers no package under the device's
  name has no default and its front page stands as before. Nothing changes for a host
  until its owner publishes under one of the two names
  (`npm run publish:revision -- desktop`, or the desk's *Save as a package…* and *Use
  as the root of*). The name means the newest member of the domain's own
  `host:packages` pool wearing it, so a host may hold both at once.
- **Only a first visit.** A browser that runs a package, this one or any other the
  participant took, is never moved, and a newer package under the same name is an
  update the participant chooses. Boot does not change what runs.
- **Only at the bare address** (`/`, no query). `/hosts` is the owner managing, a
  handoff is choosing tiles for a hive elsewhere, and neither asks for a package.
- **Not when the root screen was asked for** on that boot: the participant is
  choosing by hand. Not on a managed site door, a published website or a sandbox
  door. Once per package per session, so a default that will not install leaves the
  front page standing instead of trying on every load.
- **The other entrance is one line away:** `hypercomb.root('mobile')` on a desktop,
  `hypercomb.root('desktop')` on a phone. The screen lists **every named package this
  domain offers** (`offeredPackages`: the newest pool member under each name), not
  only its newest.
- **No new door.** The package is this domain's own, served by this domain: the same
  install the host console's *Replicate* makes, every file checked against its name,
  admitted by the gate's SELF door or not at all.

This is the one case where a cold host installs by itself, and it is the owner's,
opt-in per host. A pool says what a domain **holds**.

### A front door on the worker offers by name

A machine host has its `host:packages` pool on disk. A **front door** on the edge
worker (jwize.com since 2026-11-26) had none: its pool answered an empty listing, so
the domain could offer nothing and every device stayed on the front page. That is
what a laptop at jwize.com showed on 2026-12-03.

A front door whose **deployed** binding names what it offers answers that pool
derived (`hypercomb-relay/blossom-worker/worker.js` `frontDoorPackages`):

```json
"jwize.com": { "frontDoor": true, "offers": ["mobile", "desktop"], … }
```

- One member per name: `/<sign('host:packages')>/0000000N` is `<root>\n<name>`, the
  root the door's primary publisher signs as `install:<name>`. A name's place in the
  list is its member's place in the pool, so the **last** name is the pool's head.
- **Complete or absent, per name.** A name is listed only once the shared heap holds
  its root's whole package. A publish under a name other than the public host's
  channel now sends its files to that heap too (`pullNamedToPublicHost` in
  `hypercomb-essentials/scripts/publish.ts`), and never stops for it: a door that
  lacks the files keeps offering the package it had.
- `offers` changes nothing about the farm. A front door that mirrors its machine
  keeps mirroring it, unlike `installs`, which narrows a farm to package files.
- **Turning it on is the owner's decision**, because of the default above: once a
  door offers `desktop`, a first desktop visit to its bare address enters that
  package instead of staying on the front page. The deployed binding names no
  `offers` until the owner says so.

## What it shows

- the root running now;
- a line for a package's name, `previous`, or a 64-character root signature, and
  **Take this root** (above, "The line is a small command line");
- **Most recent**, each with *Use* (which fills the field):
  - **The default** — first. The root the publisher this shell ships with names in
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

## What may be taken

No unsigned door is opened. `planOverride` (pure) answers in this order:

| Door | When | How |
|---|---|---|
| **held** | the root was adopted here before — it ran here or was admitted here (the shell's signature store) — and reads as a package root | composed from bytes already held (`applySelection`); no host is asked. This is the rollback, and the "set replacement": the device already has it |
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
  root, what a word on the line means (a name, `previous`, a signature, and nothing
  else), the address and the console only opening the screen and filling the line, the take calling the
  override door only for a signed root, the default still taken when another index
  was substituted, a root taken by the origin door with no publisher at all, the
  order of the list, the gate drawing only when asked, and no signing code, record or
  framework in the screen.
- `hypercomb-web/src/setup/root-override.spec.ts` — where the gate stands in the web
  shell's `main.ts`, the default read from the publisher that shell ships with and
  never from browser storage, and that nothing of the screen is left in that shell.
- `hypercomb-shim/src/bootstrap/root-screen.spec.ts` — the minimal host: no default
  publisher, the participant's own follow beside, a managed site door standing aside,
  the gate awaited before the host console and every dynamic load, only the asking
  half in `main.js`, and the hosts setup reaching the screen by a link that takes
  nothing.
- `hypercomb-shim/src/bootstrap/default-entry.spec.ts` — the host's default: mobile
  on a phone and desktop otherwise, only what the domain offers under that name,
  only on a first visit to the bare address, standing aside for a running package,
  the root screen, a managed door and a published site, once per session when it
  will not install, never awaited by the boot, and no door of its own.
- `hypercomb-runtime/src/host-packages.named.spec.ts` — the newest package under
  each name a domain holds.
- `hypercomb-runtime/src/root-history.spec.ts` — removing a line: a root that ran
  before forgotten in the record with nothing else moved, a saved package put away
  and put back, one taken again going back by itself, and nothing deleted or taken.
- `hypercomb-shim/src/bootstrap/view-switch.spec.ts` — the view switch: what the
  package word stands for (the running root's name, the device's offer, or nothing),
  the three words in one order with the current one marked, what each press does
  from each place, the search's typed word, the corner over a package and the line
  on the front page, buttons and never links, and no door of its own.
- `hypercomb-relay/blossom-worker/worker.spec.js` — a front door's packages by name:
  derived from the signed index, each name at its own place and only once its package
  is whole, an incomplete one not walked again for a minute, nothing derived without
  a deployed `offers`, and the farm left a mirror.
- `hypercomb-shim/src/bootstrap/hosts-door.spec.ts` — the `hosts` word: the desk
  when the package answers and the root screen when nothing does, never on a managed
  site door or a published website, drawing nothing itself, and the console's own
  way to the desk.
- `hypercomb-essentials/src/sharing/host-package.spec.ts` — the desk reaching this
  screen by the shell's word, on this origin only, taking nothing itself.
- `hypercomb-runtime/src/activation-authority.spec.ts` — the OVERRIDE door admits
  only on the shell's word.
- `hypercomb-runtime/src/previous-roots.spec.ts` — the roots that ran before: the one
  being left goes first, the one being taken is never its own past, five kept, and no
  storage write of its own.
