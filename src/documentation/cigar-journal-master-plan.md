# The Cigar Journal: Master Plan

Written 2026-12-08 for jwize, to be read before the delegated build is released. It was made by a planning run that only read: eight readers mapped the code and your dated notes, three planners drafted from different angles (craft, community, parallel delivery), two judges scored them, and the merged plan was revised against a critic's review. The planning run edited, built and sent nothing.

Status when written: the base branch is pushed and its pull request is open ([hypercomb/social#282](https://github.com/hypercomb/social/pull/282), on your word the same day). Nothing else in this plan has started.

## 0. How to read this

**Paths.** Every path uses one of these roots.

| Name | Expands to |
|---|---|
| `ROOT` | `C:\Projects\hypercomb\social\src\.claude\worktrees\subdomain-minimal-debug-9544be\src` |
| `ESS` | `ROOT\hypercomb-essentials\src` |
| `REV` | `ESS\revolucionstyle.com` |
| `CORE` | `ROOT\hypercomb-core\src` |
| `SHARED` | `ROOT\hypercomb-shared` |
| `DOC` | `ROOT\documentation` |

**What I verified in the working tree.**

- `REV/decor/` holds ten `.ts` files and 3,565 lines. Nine are tracked; `index.ts` is generated.
- The journal scene is on branch `claude/3d-cigar-ash-smoke-744990`, three commits ahead of `origin/development`, pushed, with pull request 282 open. The 3D journal is not on development yet.
- The guest-key branch `claude/relational-database-concepts-4783e8` exists locally and on origin, nine non-merge commits ahead of development.
- `revolucionstyle.com` is not in `ROOT/hypercomb-essentials/atomized-roots.json`, whose roots are top-level folder names. I could not tell whether it accepts a path below a domain folder.
- `ROOT/hypercomb-essentials/scripts/build-module.ts:75` excludes the whole domain from the built package, so none of this reaches a participant today.
- The only registration of `@hypercomb.social/ViewMode` is `SHARED/core/view-mode.service.ts:181`. The journal queen returns when that service is missing (`REV/decor/journal.queen.ts` 64-65). The minimal host (`ROOT/hypercomb-shim/src/main.ts`) imports runtime modules and never loads shared, so the scene cannot open there today.
- `SHARED/core/view-mode.service.ts` has `TRANSIENT_MODES` at line 48 with `'lounge'` at line 66 and no `'journal'`.
- In this domain only `REV/lounge/lounge-view.drone.ts:64` and `REV/welcome/room-view.drone.ts:58` listen for `view:open-for-tile`. Nothing in `REV/decor/` does.
- A pool meaning is seeded in two core files: `CORE/core/pool-registry.ts` and `CORE/core/pool-kinds.ts` (line 198 `['recipe:entry','set']`, line 252 `['journal:entries','document']`).
- `ESS/side-effects.ts` is generated ("do not edit manually") and lists this domain at lines 295-305. `ROOT/hypercomb-dev/src/app/app.ts:28` is the one import that boots the whole essentials graph in the dev shell.
- A drone sleeps until its view is entered when it declares `renders`, as `ESS/presentation/tiles/cubes-view.drone.ts:234` does (`ESS/sleeping-effects.ts:58`). The journal scene drone declares none and loads at startup.
- `ESS/presentation/tiles/pixi3d-lender.ts` only lends the libraries. It disposes nothing.
- Every package asks for `pixi.js ^8.23.0`, and essentials pins `@pixi/3d` at `0.1.0`. The older note of an 8.22 versus 8.17 skew is stale.
- `storeBlob` in `ROOT/hypercomb-relay/blossom-worker/worker.js` (5655-5683) returns early for bytes already held; line 5658 reads "Same sig == same bytes — nothing to write, nothing to meter".
- `isReservedPoolWord` is exported from `CORE/core/molecule-address.ts:96`. `seedCohortOn(cohort, kinds)` is at `ESS/sharing/behavior-enablement.ts:217` and is called by each view's own queen (for example `ESS/commands/cubes.queen.ts:89`).
- These exist as named: `ESS/pools/entry-parts-tray.ts` (`entryPartsTray`, line 93), `ESS/pools/room-entries.ts` (`shareRoomEntry` 385, `readRoomEntries` 489), `ESS/pools/domain-shelf.drone.ts` with the `SOURCES_*` effects, `DOC/deep-names.md`, and `attachDeepNames` in `worker.js`.
- Your notes: hosts closed on 2026-11-14; "for now these are ai requests" on 2026-11-15; "Yes, one-shot invite" on 2026-12-08; the rule that every task is a branch and a pull request is dated 2026-11-24.

**What I did not verify.**

- Anything about what is live on a host or what tiles exist in your hive. Those statements come from dated notes; I made no network request and did not read your hive. Section 14 lists two probes that would settle them, each only on your word.
- Which specs are red today. Your notes name `lounge-3d.spec`; the baseline run at G0 is the authority.
- The bounds the guest branch leaves in `ESS/pools/offered-pool.ts` after its merge.
- Whether an unmarked trait child opens alone at its own address.
- Whether the fixture worker can inline a locally built package.
- Whether the port ranges in section 5.4 are free.

**Id scheme.**

- Packages are `W<wave>-<nn>`; the hosting track is `H-nn`. A retired id is not reused (W2-24).
- Contracts are `CT1`…, gates `G0`…, milestones `MS1`…`MS3`, rubric lines `V1`…`V12`.
- Owner decisions are `D-n`, outward acts `OA-n`, truth probes `OP-n`.
- Crew letters: B builder, R reviewer, J visual judge, T translator.
- Sizes: S is one sitting, M is a day of one agent, L needs a lead and a second builder.

---

## 1. The hosting check

Plain answers to "just check".

| Your question | Today | Evidence | Missing |
|---|---|---|---|
| As master host, show a QR code so new people can post to my Cloudflare host | **Yes for words, and only for recipe today.** The code can open an entry pool and show its QR; a phone that scans it posts without an account. | `ESS/pools/open-entries-leader.ts:225` (`showRoomQr`), `ESS/pools/open-entries-forms.ts:52` (`registerEntryForm`), worker `putEntryMember` at `worker.js:3501`, caps at 2930-2948 | Recipe is the only registered form (`ESS/recipe/recipe.queen.ts:145-147, 200`). A journal post by QR needs four things: the journal's form (W1-08, W1-09); the un-exclusion (W1-31), because the phone page is a visitor door that runs the package the worker inlines and this whole domain is left out of it; a staged worker deploy (OA-9); and the pool opened on a published page that carries the post bee (OA-14). |
| Same QR, but the newcomer gets storage on my host | **No.** The host is closed. | `AUTO_GRANT = "0"` and three `HOST_FRIENDS` keys in the wrangler files; admission through the grant ledger (`worker.js` 5102-5287, `admit` 5255-5282) | A QR that carries a grant. You closed the hosts on 2026-11-14. On 2026-11-15 you said of access changes: "for now these are ai requests. They are not code pieces to automate." On 2026-12-08, asked whether a one-shot expiring QR invite should replace that rule for enrolment, you answered "Yes, one-shot invite". The direction is settled for enrolment only. None of it is built. |
| A participant shows a QR and sub-hosts others | **No.** Design documents only. | `DOC/access-groups.md`, `DOC/consent-hosting.md`, `DOC/hosted-tenants.md`. Parts exist: `actingKey` (`ROOT/hypercomb-relay/blossom-worker/key-lists.js:108`), `putTenant` (`worker.js:5425`), key lists in core. `keys allow` adds a second device, not a guest. | Sponsored admission, and the QR that offers it. |
| Guests get a number of megabytes | **Partly.** The worker keeps a grant per key. | `getGrant` at `worker.js:6217` | The figure is bytes uploaded per window, not bytes kept. Charging a guest's bytes to the sponsor, and a meter anyone can read, do not exist. |
| The real pool is smaller because signatures are unique | **Yes, and the counting rule exists.** A blob already held is not stored twice. The first uploader alone is charged, the second pays nothing, and the object is marked shared. | `storeBlob` (`worker.js` 5655-5683); relay dedup (`ROOT/hypercomb-relay/relay.js` 308-313) | Metering by size actually stored (`DOC/hosted-tenants.md` section 6 describes it; it is not built), and a rule for a shared blob when its first uploader leaves. |
| Anybody with a machine shares it by QR, against their own data | **No.** | The Node relay accepts writers by flag (`--writers`, `--allow-participants`, `relay.js` 221-226, caps 291-348). The desktop host is read-only (`ROOT/hypercomb-client/crates/serve/src`, `tests.rs:407`). | QR, per-guest allowance, charging, and a writing desktop host. |

Open entry pools have these limits: words only, 4,096 bytes per post, 8 posts per key, 256 per pool, open one day by default and 31 at most, dropped 30 days after closing, Cloudflare worker only. A phone post carries no photograph, and it is lost unless it is brought home before the drop.

**How much hosting the journal needs: very little.** A journal post is a small row in pools that already exist. The journal needs four things, none of them QR enrolment or sub-hosting:

1. The journal's own entry form and pool contribution, and the act that brings phone posts home as entry tiles (W1-08).
2. The pool meanings seeded (W0-03).
3. The guest-key branch merged, so one pool can gather several posters.
4. The first handful of people who want their own journal with pictures granted storage by asking me, as you do today, until the one-shot invite is built.

QR enrolment, sub-hosting and megabyte charging are Track H (section 9.6). It shares one file with the journal (`ESS/pools/offered-pool.ts`), and that file has a single steward. Nothing in the journal waits for it.

---

## 2. What the Cigar Journal is when done

The Cigar Journal is a bright, well-made room you open on a tile. It opens nearly empty, as you ruled: the journal's header in the centre, a small cigar burning to its left, its smoke drifting across the header, and a sheet to write on with a fountain pen. Everything else waits on a shelf until you reach for it: seals, a wheel of flavours, a timepiece, a glass, a stamp. Each object is its own artifact and its own tile; it stands alone, carries its own look and its own settings, and is reused wherever the journal is drawn, whether the room, the wall or a phone. You choose the cigar from a picker, drag an object onto the sheet and it helps you fill in that part of the experience, or press it to go one level deeper, and that depth is the tiles themselves. You choose the room you write in, and the room has traits of its own. When you press the stamp the entry is posted to your own public; Revolucion gathers everyone's entries into its Journal section; and the choices people make (burn times, pairings, moods, brands) flow back as shared lists, so the next person fills in a blank with one press. It is one application with two doors, a section of the Revolucion site and a standalone app. It is light, not dark, and it exists to bring the people who smoke together.

---

## 3. The acceptance script

The whole program is judged against this script on a fixture hive (W0-15). Every wave ends with a part of it that can be shown.

**The first sixty seconds.**

1. The journal opens on a tile. The first lit frame arrives in under a second and a half on a warm cache: a light room, the header centred, the small cigar to its left with a thin line of smoke crossing the header, a blank sheet below, and a shelf at the edge holding the pen, the seals and the other objects.
2. Press the cigar. The room steps back one level and the cigar picker opens. Choose one. The cigar now shows that cigar's vitola and wrapper.
3. Press the sheet and write two lines. The words appear in a hand, and nothing is silently cut off.
4. Drag the "burn" seal from the shelf onto the sheet. A short list of shared answers appears inline. Press one, and it is written into the entry and shown on the sheet.
5. Press the flavour wheel and pick three flavours. Press back once, and the room is exactly where it was.
6. Press the stamp. A small card says who will be able to read this. Only when the number is above zero, it also says how many others have written about this cigar. Press again and it is posted.
7. The wall shows the entry beside others who smoked the same cigar, or an invitation to be the first when there are none.

Every step can be done by keyboard alone and by touch alone, and at 375 points wide.

**The first ten entries.** After ten entries by three fixture participants on two fixture hosts:

- The sheaf holds your earlier sheets and opens any of them.
- The wall groups entries by cigar.
- A choice typed by one participant is offered to the others as a canned answer.
- The brand picker lists the brands people actually wrote about.
- A phone that scans the room's QR can post words and read the night's entries back, and those posts are brought home as entry tiles.
- An entry marked "only me" appears nowhere else.

---

## 4. Where the brief conflicts with your earlier decisions

Each is resolved by a default in section 13 so work can start.

| The brief says | An earlier decision says | How the plan resolves it |
|---|---|---|
| New participants enrol to post on my host by QR | 2026-11-14: hosts closed ("Yes, close it"). 2026-11-15: "for now these are ai requests. They are not code pieces to automate. that may come in the future but for now it is facilitation." 2026-12-08: "Yes, one-shot invite", for enrolment only. | QR posting of words uses open entry pools, which are built. The one-shot invite is Track H. Until it is built, first posters are granted by request (D-13). |
| Guests get a number of megabytes | 2026-10-11: friends are listed in server configuration at 1 GiB, "self-service signed list later". 2026-11-14: closed. The 2026-11-16 "grow, don't cap" ruling is about what the AI is taught and does not bear on storage. | No cap is added to the journal. Allowances exist only in Track H, with the defaults in D-14 and D-32. |
| Participants post to my host server | 2026-11-29: peers host their own data and readers union by convention | Both roads: words by QR into your pool, and own-host publishing for anyone with storage. Revolucion reads the union (D-11). |
| Not dark | The scene built 2026-12-05/06 is a dim lounge (`REV/decor/decor-stage.ts` 136-157, dark gradient at `REV/decor/journal-scene.drone.ts:232`) | Daylight is the default. The dim lounge is kept as a second setting (D-1). Pale smoke on a light ground is the hardest art problem here. |
| A desk that hosts many artifacts; the king treatment | 2026-12-05: the page "just empty with the burning cigar and the journal header"; the smoke "in front of the journal header so they can seamlessly integrate". 2026-12-06: the journal header centred "even with the cigar on the left". | Your composition stands as the default. Other objects wait on a shelf until asked for. The full desk is shown beside it at MS1 as a second variant for you to choose (D-27). |
| The cigar picker is already created | No module by that name exists. The `humidor` seal lists a catalog that is always empty (`REV/cigar/cigar-catalog.service.ts` 94-100; its only writer is the unreachable form at `REV/journal/journal-entry.drone.ts:73-74`). The site has a matcher inside a generated page (`ROOT/scripts/intel-build-revolucion-site.ts:2333`). | The picker is built as an artifact (W2-10), fed by what people write, and it adopts the site's vitola and wrapper art. |
| The experience picker exists | It exists as 41 words in six groups planted by a script (`ROOT/scripts/intel-build-revolucion.ts` 111-123). There is no module. | Built as the "moment" picker (W2-12) on a starter list shipped as data (W1-13), with the site's sentence composer adopted. |
| Brand picker; query Revolucion inventory; suggestions | The site's catalog is marked "INVENTED — no real brands" (`intel-build-revolucion-site.ts:484`). `DOC/el-mercado.md` says no payment rail is planned. | The brand picker lists brands people wrote about and ships no brand list. Suggestions come from cigars people really recorded, labelled by source. No invented cigar is shown as stock. Checkout is left out (D-16, D-31). |
| King-treatment artwork for the cigar | 2026-12-05: Hypercomb band plus a Revolución second band | Bands stay as ruled. The brand picker changes words, not label art (D-7). |
| Retire the old journal form | 2026-11-04: the cigar journal was kept | The old form and worker stay until the scene covers ratings, time and photos, then go on your yes (D-8). |
| Words written on the `scroll` child | Molecule doctrine: a note belongs to the word, so every `scroll` anywhere would share it | The entry becomes a signed document in a slot on the entry tile. The old place is read, never rewritten (D-3). |
| One smoke is one tile | A tile name is `sign(name)`, the same molecule on every host | An entry tile gets a name no one else will produce (D-4). |
| Traits addressed like `cigar.cigar-journal.jwize.com` | `DOC/traits.md` has a section "Not subdomains". `DOC/deep-names.md` and `attachDeepNames` attach the exact host name when a nested lineage is published, and `*.jwize.com` is already routed to the worker. | The address becomes real when you publish. What is unproven is whether an unmarked trait child opens alone there; W2-17 proves or reports it (D-21). |
| "A first class application that can be debugged at cigar-journal.jwize.com" | 2026-11-13: features ship as package updates. The door at a host root runs the minimal host, which has no view modes. | View modes move into the runtime so both shells have them (W1-18). This is app code, not a module, and it needs a minimal-host deploy (D-10). |
| Standalone app and the Journal section of Revolucion | Your traits are planted at `/revolucion/journal`; "never a copy for the app" | One tile, top-level `cigar-journal`, reached from the site by a doorway link. The existing tile is not renamed (D-5, D-28). |
| Participants on phones | 2026-10-24: phone goes to the .com, mobile set aside | The phone post page is a narrow page on the published door. No mobile app work (D-15). |
| Tiles and artifacts others can expand | 2026-11-16 foreign code never runs as you; 2026-11-26 no inline code in input | The community shares data (choices, cigars, entries, settings). Community-written artifact code is left out. An artifact tile's settings are typed fields only. |
| "posting to our own public (or secured by private key or whatnot)" | Sealing a row to named keys is not built. The one working private level is the room secret. | Three reaches now; sealed-to-keys is designed, not built (D-30). |
| About a hundred work packages | 2026-11-24: every task is a branch and a pull request | Every package is its own branch. I recommend one pull request per stage, with per-package commits kept, so you are not asked to merge a hundred stacked requests (D-23). |

---

## 5. How the build is organised

### 5.1 Target layout

```
REV/decor/kit/                 contract, registry bee, scene handle, lathe, helpers,
                               picker panel, settings reader, text layout, stills
REV/decor/look/                tokens, materials, light
REV/decor/stage/               the stage
REV/decor/scene/               thin scene drone, queen
REV/decor/scene/seams/         the fixed seam files the drone imports (CT11)
REV/decor/scene/chrome|writing|reach|narrow/
REV/decor/artifacts/<word>/    one directory per artifact
REV/decor/settings/<word>/     one directory per 3D setting
REV/journal/entry|offer|keep|post|wall|choices|circle|loop|kin|flat|words/
REV/cigar/   REV/experience/   REV/discovery/   REV/wheel/
ROOT/scripts/journal-harness/  ROOT/scripts/journal-fixtures/  ROOT/scripts/journal-post-harness/
```

Every artifact directory has the same six parts:

- `<word>.drone.ts`, the only file that registers. It registers the artifact's word, its role and a dynamic-import loader, and never imports the artifact's code statically.
- `<word>-decor.ts`.
- `<word>.fixtures.ts`.
- `<word>.spec.ts`.
- A `words/` fragment.
- Nothing imported from another artifact.

**Loading.** The scene drone declares `renders = ['journal']`, so it loads when the view is entered, as the cubes view does. A small registry bee in the kit stays awake. It holds the artifact registry and the layer slots, so a sleeping scene never leaves a slot unregistered. Once the journal ships in essentials, a hive that never opens it loads a few small drones and none of the artifact code.

### 5.2 Ownership and stewards

A package owns its paths exclusively and edits nothing else. Hot files have one steward each; a package that needs a change there asks the steward.

| Steward | Owns |
|---|---|
| Kit | `REV/decor/kit/**`, `REV/decor/look/journal-look.ts` |
| Stage | `REV/decor/stage/**` |
| Scene | `REV/decor/scene/journal-scene.drone.ts`, `journal.queen.ts`, the seam signatures, `seams/traits.ts`, and any seam file while no package owns it |
| Core | every file under `CORE` |
| Build | `ROOT/hypercomb-essentials/scripts/build-module.ts`, `scripts/source-filters.spec.ts`, `atomized-roots.json`, `tsup.config.ts` |
| Pools | `ESS/pools/**`, including `offered-pool.ts`, which Track H also needs |
| Words | `SHARED/i18n/*.json`, the parity specs, the assembly of `REV/journal/words/**` |
| Docs | `DOC/**`; a package may own one named file there |
| Ratchet | `ROOT/doctrine.spec.ts`, `ROOT/doctrine.storage-writes.json`; removals only |
| Integrator | the integration branch, all merges, the generated barrels `ESS/side-effects.ts` and `ESS/sleeping-effects.ts`, the bench and capture lanes, the fixture and harness scripts after Wave 0 |

Three rules remove the overlaps the first draft had.

- **Seams.** The carve writes each seam's default at a fixed path that the drone imports. The owning package overwrites that same file. Ownership passes at the start of the package's stage and returns to the Scene steward when it merges. No package edits the drone's imports.
- **Words are a serialized lane.** A package writes its English fragment in its own directory, and translators fill the other 13 locales in that fragment. Only the Words steward assembles fragments into the 14 catalogs, once per stage, in one commit. No package touches a catalog file. One assembler and a standing pool of translators are budgeted for every stage.
- **Barrels.** Only the Integrator regenerates the two barrels, after each merge. No package lists them in its paths.

Only bees register. The registry bee registers the registry and the slots. The scene drone registers the view descriptor. The queen answers the word and its sub-words, and seeds the journal's decoration kinds. Each feature directory has exactly one drone that registers what that directory adds.

### 5.3 Gates

| Gate | Passes when |
|---|---|
| OWN | `git diff --name-only` against the stage base lists only the package's owned paths |
| TYPE | typecheck is clean for every project touched |
| TEST | the package's own specs are green, and the full vitest run from `ROOT` shows no failure outside the baseline recorded at G0 |
| RATCHET | `doctrine.spec.ts` is green, and the diff of the ratchet files shows deletions only |
| WORDS-KEYS | no user-visible string is a bare literal; every key is in the package's English fragment |
| WORDS-PARITY | the package's fragment is complete in all 14 locales before the stage's words are assembled |
| CONTRACT | the artifact passes the shared conformance spec through its fixtures |
| BENCH | measured only in the Integrator's bench lane: 95th-percentile frame time no more than 10% worse than the wave baseline taken in the same lane, V12 holds, and the budgets in CT10 hold |
| JUDGE | two visual judges pass it against V1 to V12 on stills taken in the Integrator's capture lane; a third decides a split |
| REVIEW | a reviewer who did not build it passes the diff against the brief and the binding rules |
| BUILD | the build with the journal included succeeds (the shadow branch until W1-31, the integration branch after) |
| INT | after the merge into the integration branch, the suite shows no new failure and the harness smoke run is green |

**The bench and capture lanes.** About a hundred agents share one machine, and a headless browser loses the GPU. So frame time is measured in one place: a real-GPU browser pane driven by the Integrator, one package at a time, with nothing else rendering. Builders report only relative numbers from their own harness run (their frame time against the baseline, back to back) and the static counts: texture megabytes, triangles and make time. Stills are taken only through `stage.debug.frame()` and `canvas.toDataURL`, never by a page screenshot. A builder's own stills are good enough for the fix loop; the stills that pass JUDGE come from the capture lane.

Standard proof is OWN, TYPE, TEST, RATCHET, WORDS-KEYS and REVIEW. Visual proof adds CONTRACT, BENCH and JUDGE. A package that fails the same gate twice goes back to its steward, not to a third attempt.

### 5.4 Rules for every agent

`DOC/journal-builders-brief.md` (W0-11) is pasted into every prompt. It carries:

- **Authorisation.** An opening paragraph quoting your go-ahead, saying what the agent may do and that later questions are status questions.
- **Model.** Pinned on every call (D-33). Your note records that an unpinned call resolved to a model that failed.
- **Worktrees.** One named branch in one worktree per package, cut from the integration branch. `/claim` before work and `/unclaim` after. Never `git switch` the shared checkout, never stash, never rebase, commit with `--only`.
- **Dependencies.** No `npm install` in a worktree. Tests run through the shared checkout's vitest from `<worktree>\src`. Unlink the `node_modules` junction before removing a worktree. The dev shell loads core's built output, so each worktree runs `npm run build:core` once after it is cut; the fixture script does it.
- **Servers.** Most packages prove themselves through vitest and the hive-less harness and never start a dev shell. Those that need one take a port from the table: dev shell `4250 + n`, fixture relay `4400 + n`, fixture worker `4600 + n`, where `n` is the package's ordinal in `ROOT/scripts/journal-fixtures/ports.json`. At most six dev shells run at once, queued by the Integrator. Never 4250, never 7777, never a second tab on your hive.
- **Fixtures.** All work uses fixture hives in a fresh browser profile on a dev origin. Nothing creates a tile in your hive.
- **New kinds.** Any new decoration kind arrives dark on a hive that has an on-list, and the symptom is a silent return to the hexagons. The bee that adds a kind seeds it with `seedCohortOn`.
- **No sound of its own.** Nothing in the journal plays by itself. A clip or a voice note a person added plays when it is pressed (D-55).
- **Binding rules.** Modules only, importing only from core. Vocabulary in data. Signatures as references. No typed folders. No second protocol where a convention exists. Nothing fetched from a third party. Documentation only in `DOC`. Views read through the grid's resolver, never a private walk of the store. An artifact tile's settings are typed fields, never code.

**The do-not-run list.**

- `ROOT/scripts/intel-build-revolucion-site.ts`, `intel-build-revolucion.ts`, `intel-build-revolucion-lounge.ts`
- `ROOT/scripts/bridge/_rev-wholesale-build.cjs`, `_rev-holes.cjs`, `_rev-census.cjs`, `_rev-read.cjs`, `_rev-tags.cjs`
- `npm run revolucion:deploy`, `revolucion:preview`, `publish:revision`, `deploy:essentials`, `deploy:pluginthematrix`
- `ROOT/scripts/fetch-fonts.cjs`
- anything on port 4250

**Scale.** About 100 packages: roughly 110 builder seats, 110 reviewer seats, 60 judge seats and a standing pool of translators. Give the highest effort to the contracts, the carve, the stage, materials, smoke, the view-mode move and the four pilots. Moves and translations can run lighter.

---

## 6. Contracts frozen before parallel work

Wave 0 writes each as types plus a spec. Nothing in Wave 1 starts until gate G0 freezes them. The four pilot artifacts may reopen CT1 once at G1; after that a change needs the Kit steward and a version bump.

| Id | Contract | Lives at | What it fixes |
|---|---|---|---|
| CT1 | Artifact contract v2, scene handle, setting contract | `REV/decor/kit/decor.ts`, `REV/decor/kit/scene.ts`, `REV/decor/kit/decor-contract.spec.ts` | See below. |
| CT2 | Stage surface | `REV/decor/stage/` | Units in metres, named anchors, quality tiers, context-loss recovery, the capture hook `stage.debug.frame()`. The stage holds no light, ground or exposure of its own; a setting supplies them. |
| CT3 | Entry model | `REV/journal/entry/journal-document.ts` | One smoke is one signed document: when, the cigar (a signature), the setting, the words (a signature), `aspects` keyed by aspect word, ratings, minutes, photos (signatures), and a random salt so a private entry cannot be confirmed by hashing a guess. Each entry is a tile holding the document in a layer slot. A change is a new document and a commit, so undo comes free. |
| CT4 | Post row | `REV/journal/entry/journal-row.ts` | Table `journal:entry`; row `{ "journal:entry": 1, name, journal: <sig>, cover?: <sig> }` under 2 KB. The words-only phone variant canonicalises to the same shape and signature rule. A spec proves `journal:entry` never mixes with the old `journal:entries` document (`CORE/core/pool-registry.ts:435`). |
| CT5 | Cigar record | `REV/cigar/cigar-record.ts` | The canonical cigar (brand, line, vitola, wrapper, origin) hashed to one signature, with no salt. This is the join behind "others who smoked this". The inline phone form hashes identically. |
| CT6 | Aspect words, choice lists and value identity | `REV/cigar/cigar-words.ts` (id type and folding only), `REV/journal/choices/choice-list.ts` | See below. |
| CT7 | Design tokens | `REV/decor/look/journal-look.ts`, `DOC/journal-art-direction.md` | Colour roles, type, spacing in rem, motion times, material preset names, tier names. No colour literal anywhere else. |
| CT8 | Words convention | `REV/journal/words/` | Keys under `journal.`; one fragment per package directory in 14 locales; only the Words steward assembles them. W0-09 decides the destination (D-18). |
| CT9 | Queen sub-words | `REV/decor/scene/journal.queen.ts` | `journal new`, `posts`, `wall`, `here`, `remove`, `off`, each a thin emitter. A spec checks none is a behaviour word of its own; the Scene steward replaces any that collides. My check found no clash for `wall`, `new` or `posts`, but it was not exhaustive. |
| CT10 | Bench and capture interface | `ROOT/scripts/journal-harness/` | See below. |
| CT11 | Scene seams | `REV/decor/scene/seams/` | See below. |

**CT1 in full.** An artifact is:

- a word and a stated **role** (where it belongs in a room: header, beside the header, writing surface, tool, seal, prop, stack, press, frame);
- a **props schema**, `make(context, props)` and `set(props)`, so one artifact shows a particular cigar or a particular ink without being rebuilt;
- a **settings document** kept in a slot on the artifact's own tile, typed fields only, so a tile carries its own version of the artifact;
- place, the two asks (`write`, `use`, today at `REV/decor/decor.ts` 58-60), depth, dispose, a still for the wall, and its fixtures.

A setting is: light, ground, exposure, an anchor for every role including the shelf, look overrides, and its own traits. The conformance spec fails a setting that lacks an anchor for any role, so no later artifact needs to edit a setting.

Two more things are fixed now so later packages need not touch the file. The context carries an optional `extras` field for the extended 3D library (W2-26). And the registry rule: a dedicated artifact registered for a word supersedes the generic seal for that word. The cigar picker, the wheel and the glass each replace a seal by registering, without editing the seals.

**CT6 in full.** Aspect words are the view's trait requirements, today the ten at `REV/decor/decor.ts` 135-139, plus `cut`, `light` and `moment`. Each word resolves to an artifact by registry lookup; the scene never switches on a word, and the view's trait list is derived from what is registered. Each word's answers are a shared list named by the word, with a starter list shipped as a data resource.

A value has a stated identity:

- A starter value has a stable id; its label comes through the catalogs.
- A community value is free text, stored as typed.
- The entry stores the id when one exists and otherwise the typed text.
- Values join across people by the fold. The fold spec includes that "Petit Corona" and "petit-corona" are one value.
- A page written before this build stores English display text; the reader maps a known label to its id on read and never rewrites it.

**CT10 in full.** Four viewports (375×812, 768×1024, 1440×900, 1920×1080), each captured on two builds: the evaluating Pixi, and the no-eval Pixi with its bridge (`ESS/presentation/tiles/pixi3d-no-eval.ts`), which is what the web shell, visitors and hosts run. That is eight stills per fixture. One more fixture reports the float colour buffer extension as missing, so the fallback lighting is always exercised.

The bench reports median frames per second, 95th-percentile frame time, first lit frame, and per artifact: texture megabytes, triangles and make time. Starting budgets, replaced once by measured figures at G1 and then frozen:

| | Per artifact | Cigar pilot | Whole default scene |
|---|---|---|---|
| Texture memory, top tier | 8 MB | 16 MB | 48 MB |
| Triangles | 20,000 | 40,000 | 150,000 |
| Make time on the bench machine | 120 ms | 250 ms | within the 1.5 s first frame |

Stills and sheets are written under the ignored `/.tmp/journal-harness/`.

**CT11 in full.** The drone imports these files and no others. All are in `REV/decor/scene/seams/`.

| Seam file | What the drone calls it for | Default the carve writes | Owner once its stage starts |
|---|---|---|---|
| `draft.ts` | read and write the entry in progress | today's `writeAspect` and page slot | W1-04 |
| `resolve.ts` | find the artifacts a tile asks for | today's lookup | W1-06 |
| `lifecycle.ts` | open, arrival, back, leave, dispose | today's enter and leave | W1-06 |
| `chrome.ts` | frame, loading and empty states | today's dark frame | W1-05 |
| `layout.ts` | role to anchor, and the shelf | today's spots | W1-01 |
| `choices.ts` | offer an aspect's answers | today's `#decide` | W1-07 |
| `entry.ts` | create and open an entry tile | the tile the scene is on | W1-28 |
| `writing.ts` | the writing box | today's text box | W1-22 |
| `reach.ts` | keyboard, touch and reduced-motion routes | none | W1-26 |
| `setting.ts` | which setting the scene uses | today's rig | W1-27, then W2-29 |
| `traits.ts` | the view's trait list, derived from the registry | derived | Scene steward only |
| `narrow.ts` | the arrangement at phone width | pass-through | W2-19 |
| `post-press.ts` | the stamp's press | nothing | W2-17 |

**Pool seeds.** One core package adds `journal:entry`, `journal:setting`, `cigars:record` and `journal:derived` (the journal's recomputable caches) to both `CORE/core/pool-registry.ts` and `CORE/core/pool-kinds.ts`. No package may add a core export, so a shell with an older core still runs the module. Any later seed, including Track H's, goes through the Core steward as its own small package followed by a core rebuild.

---

## 7. Art direction

### 7.1 Palette and roles

Light, warm and businesslike. It extends the light precedent already in the code (`ESS/presentation/tiles/square-tile-view.drone.ts` 801-850). W0-05 re-measures every pair; the contrast spec is the authority, not my arithmetic.

| Role | Value | Use |
|---|---|---|
| Ground | `#f8f3e8` | the room's light and the page behind everything |
| Plate | `#fffdf7` | sheets, cards, panels |
| Sunk | `#efe7d6` | wells, the inside of a picker |
| Ink, loud | `#31241a` | titles, the written hand |
| Ink, plain | `#5c4630` | body text |
| Ink, quiet | about `#75613f` | captions; must still pass 4.5:1 |
| Hairline | `#b8933f` | decorative rules only, never a control's only boundary |
| Gilt and focus | `#8b651b` | focus ring, active edge, control boundaries |
| Accent fill | `#f4ac03` with `#111111` ink | the one primary action; never yellow text |
| Name red | `#7a1616` | the Revolución name and the stamp's wax |
| Shadow | `rgba(58,42,28,…)` | every shadow; never black |
| Flavour families | ten hues chosen in W0-05 | 3:1 against ground, distinct under colour-blind simulation |

### 7.2 Materials

Eight named presets, built in W1-02: leaf, paper, wood, brass, glass, ceramic, ink, leather. The scene today uses painted colour maps, one normal map on the leaf, one metal map on the bands and an emissive ember. It has no clearcoat, sheen, environment lighting, shadows or post-processing. The kit adds only what the renderer supports, detected at run time, with a plain fallback per preset. Every preset is judged on both Pixi builds and on the fixture with the float colour buffer missing.

- **Leaf** shows veining and a soft sheen.
- **Paper** shows fibre and no gloss.
- **Brass** has a highlight that moves with the view.
- **Glass** has a rim and a hint of what is behind it.

### 7.3 Light

One key light from the upper left, like a window; a warm fill; a faint rim. Every object that touches a surface has a contact shadow. Exposure is tuned on a measured pixel of the blank sheet, so paper reads as paper in every setting. Light belongs to the setting, never to the stage.

### 7.4 Type

Source Serif 4 for titles and reading; Inter for controls and numbers. Both are already self-hosted in `ROOT/hypercomb-web/public/fonts`. The hand on the sheet keeps today's font stack (`REV/decor/scroll-decor.ts:55`) with Source Serif 4 italic as the guaranteed fallback. A self-hosted script face is D-6 and needs a download (OA-7). All sizes are in rem. W1-05 checks the fonts are present on both shells. One text layout engine (W1-30) measures and breaks lines for both the painted sheet and the box you type in, so what you type is what is painted.

### 7.5 Motion

- 130 ms for a state change.
- 220 ms for an object settling.
- 360 ms for the step into depth.

Arrivals ease out; the camera eases in and out. Smoke is slow. By your ruling it crosses the journal header; the header is large text and stays at 3:1 under the plume, and the plume never lies over the sheet's body text. With reduced motion, changes cross-fade and the smoke holds still.

### 7.6 Interaction grammar

| Gesture | Meaning |
|---|---|
| Press | Use the object. Its ask is `use`. |
| Drag | Pick it up, from the shelf or from where it lies. It lifts, casts a longer shadow and follows. |
| Drop on the sheet | It writes its part of the entry inline and offers shared answers. Its ask is `write`. |
| Drop on the surface | It is set down there and stays (today `#setDown`, `journal-scene.drone.ts` 368-396). |
| Press instead of drag | Every drag has a press path: focus the object, press, choose "write on the sheet". |
| Expand into depth | One press opens the object's picker. The depth is the object's own child tiles; the participant can switch to hexagons to see them. |
| Back | One press or Escape steps back one level, and leaves the scene only from the level it was entered at. Never more than two levels deep. |

### 7.7 Standards

- The page starts nearly empty. Nothing appears on the surface that the participant did not ask for or that the entry does not hold.
- Nothing is truncated silently; the cut at `scroll-decor.ts:224` goes.
- Empty, loading and error states are designed. A count is shown only when it is above zero; an empty wall shows an invitation.
- Focus is always visible.
- Touch targets are at least 2.75rem.
- The scene does not hide shell chrome unless asked.
- Wall cards are stills, never live 3D.
- The header's text is painted into the 3D pass so the smoke crosses it. The same text is mirrored in the page for assistive tools.
- No sound.

### 7.8 The rubric

Judges score stills against these lines. Thresholds are tuned once on the pilot stills at G1 and then frozen.

| Id | Line | Passes when |
|---|---|---|
| V1 | Light | The default setting's median frame luminance is at least 0.55. No more than 8% of pixels are below 0.05. |
| V2 | Legible | Body text is at least 4.5:1 and large text 3:1, measured on the still. |
| V3 | Palette | No colour literal outside the look file. Judges see no off-palette colour. |
| V4 | Material truth | Each material reads as what it is at normal size, on both Pixi builds. |
| V5 | Light and shadow | One key direction. A contact shadow under every resting object. No black shadow. |
| V6 | Composition | The header is centred. The cigar sits immediately to its left. Header and sheet lie in the central 60%; the cigar beside the header is exempt (D-39) and is held only to sitting beside the header and not being clipped. Nothing is clipped at any of the four viewports. |
| V7 | Smoke | Inside the plume's box, the luminance difference between smoke-on and smoke-off stills is between 0.04 and 0.18. The header under the plume stays at 3:1. No body text lies under the plume. |
| V8 | Clear to use | Every draggable shows it at rest. Hover and press show within 130 ms. Drop targets light. |
| V9 | Depth | One press in, one press back to the same view. Two levels at most. |
| V10 | Words | Nothing silently cut. The longest locale fits. |
| V11 | Reach | Complete by keyboard alone and by touch alone. Reduced motion honoured. 375 wide complete. |
| V12 | Frame budget | In the bench lane at 1440×900: median 55 frames per second or better, 95th percentile 22 ms or less with smoke running, first lit frame within 1.5 s warm. A low tier holds 30 at 375×812. |

After the stage lands, every visual package runs a loop: capture, measure, judge, fix, at most three rounds. The contact sheet shows before and after side by side.

---

## 8. The artifact roster

Each artifact is a tile that fills a trait of the journal view. It stands alone, keeps its own settings document on its own tile (W1-29), and is reused in the room, on the wall as a still, and in the flat journal.

| Artifact | What it is | Its data | Where it is reused | Built in |
|---|---|---|---|---|
| Daylight desk | The default 3D setting | A `journal:setting` record: light, ground, anchors, shelf, look | Any entry; wall backdrop | W1-19 |
| Evening lounge | Today's dim look, kept as a choice | The same record shape | Any entry | W1-20 |
| Terrace, humidor room | Two more settings with their own traits | The same | Any entry | W3-02, W3-03 |
| Setting chooser | Choosing the room, kept per tile | The journal's `setting` trait | The room, the flat journal | W2-29; kept and arranged settings in W3-01 |
| Header | The journal's header: the entry's title and date, with the smoke crossing it | Title in the entry and on the tile's `title` decoration | Room, wall card, flat journal | W1-25 |
| Cigar | The cigar of this smoke: leaf, bands, ember, ash, smoke | The cigar record signature; vitola, leaf shade and band text as props; burn progress | Room, wall still, picker preview | W1-21 |
| Sheet (the scroll) | The writing surface | The words signature | Room, sheaf, flat journal | W1-22 |
| Fountain pen | The tool that writes; pressing it starts writing | Ink colour and nib as props | Room; signing a kept entry | W1-24 |
| Seals | One small object per aspect; eight exist today (`REV/decor/aspect-decor.ts` 194-244) | The aspect's chosen answers | Room, sheet, wall chips | W1-23 |
| Cigar picker | The cigar's depth; it takes the `humidor` word from the seal | Cigar records from your entries and the shared catalog; to-scale vitola and wrapper art | Room, phone page, wall filter | W2-10 |
| Brand picker | Brands people wrote about | Derived from cigar records; no shipped list | Cigar picker, wall filter | W2-11 |
| Moment picker | The experience picker: weather, time, setting, company, mood, drink | Starter list of 41 words plus shared additions; a sentence composed from the picks | Room, phone page | W2-12 |
| Flavour wheel | A light, physical wheel replacing the 2D dark modal | 10 families and 63 flavours as a starter list | Room, wall chips, matching | W2-13 |
| Ratings | Draw, burn, flavour, overall as marks you set; numbers only, the `burn` and `draw` seals keep their words | Numbers in the entry | Room, wall, stats | W2-03 |
| Timepiece | Start, stop and burn time | Minutes in the entry | Room, wall | W2-04 |
| Photo frame | A picture of the smoke | Picture signatures | Room, wall cover | W2-05 |
| Sheaf | Earlier sheets, stacked | The journal's entry tiles | Room, flat journal | W2-01 |
| Stamp | The press that posts, with the reach beside it | Post state and reach | Room, phone page | W2-02 |
| Ashtray, glass, cutter, lighter | Props that carry the cigar's rest, pairing, cut and light | The `pairing`, `cut` and `light` aspects | Room | W2-06 to W2-09 |
| Picker panel | The shared surface every picker opens in, with a row for suggestions | None | Every picker | W1-07 |
| Wall card | A still of an entry | The post row and cover | Wall, door, phone | W2-15 |
| Flat journal | The same entry as plain page and form | The entry document | Screen readers, low tier, phone | W2-18 |

---

## 9. The waves

**Branches.** The Integrator keeps a local integration branch, `journal/integration`, cut from the head of `claude/3d-cigar-ash-smoke-744990`. Each package branch is cut from it at the stage's start and merged back locally when its gates pass. Nothing is pushed without your word.

**If effort runs short, the order of importance is:**

1. All of Wave 0.
2. Stage 1A's foundation and Stage 1B's room and four pilots (MS1).
3. The loop proof, and the scoped un-exclusion (W1-31).
4. The pickers and the setting chooser.
5. The stamp and posting from the room.
6. The remaining props.
7. Wave 3.

Three packages are never cut, whatever else is: W1-31, W3-15 and the rehearsal W3-16. Without them no poster on a phone or a door ever receives the journal.

**Order of edits to `build-module.ts`.** W0-13 (shadow branch only), then W1-31, then W2-26, then W3-15, all by the Build steward.

### 9.1 Wave 0: freeze and carve

Stage 0A runs in parallel. Stage 0B is the carve, after 0A merges.

**Stage 0A**

**W0-01 Artifact contract v2.** Goal: one contract every artifact and setting obeys, with a tile's own version of an artifact in it. Delivers CT1 as written in section 6 and a conformance spec any artifact runs through its fixtures, including the supersede rule. Owns `REV/decor/kit/decor.ts`, `kit/scene.ts`, `kit/decor-contract.spec.ts`, and a re-export stub at `REV/decor/decor.ts`. Depends on nothing. Size M. Crew 1B 2R. Proof: standard; today's three artifacts compile against it unchanged through the stub.

**W0-02 Entry, row and cigar record.** Goal: CT3, CT4 and CT5 as types, canonical forms and specs. Delivers the never-mix spec, the inline-equals-resource hash spec, the salt on an entry and its absence on a cigar record. Owns `REV/journal/entry/journal-document.ts`, `journal-row.ts`, `REV/cigar/cigar-record.ts` and their specs. Depends on nothing. Size M. Crew 1B 2R. Proof: standard.

**W0-03 Pool seeds.** Goal: seed the four meanings once, with their kinds. Owns `CORE/core/pool-registry.ts` and `CORE/core/pool-kinds.ts`. Depends on nothing. Size S. Crew 1B (Core steward) 1R. Proof: standard and the pool census check (`ROOT/doctrine.spec.ts` 962-1045) green; no core export added. The builder reads the census check first. If a new meaning needs a line there, the Ratchet steward adds it and the reviewer confirms it is an entry for a real new pool, never an allowance for a forbidden pattern. After the merge the Integrator runs `npm run build:core` on the integration worktree.

**W0-04 Aspect words, choice lists and value identity.** Goal: CT6. Delivers the folding rule with its spec, the list naming, the starter-resource format, the id-or-typed-text rule, and a spec that the scene resolves artifacts by word. Owns `REV/cigar/cigar-words.ts`, `REV/journal/choices/choice-list.ts` and specs. Depends on nothing. Size S. Crew 1B 1R. Proof: standard.

**W0-05 Art direction and tokens.** Goal: CT7. Delivers `DOC/journal-art-direction.md` and the look file with a contrast spec over every text pair. Owns those two paths and the spec beside the look file. Depends on nothing. Size M. Crew 1B 1R 2J. Proof: standard; judges pass a swatch sheet against V1 to V3.

**W0-06 Capture hook.** Goal: stills without changing the look. Delivers `stage.debug.frame()`. Owns `REV/decor/decor-stage.ts`. Depends on nothing. Size S. Crew 1B (Stage steward) 1R. Proof: standard; a still is byte-stable across two runs.

**W0-07 Harness, measures and rubric.** Goal: CT10. Delivers:

- a standalone bundle of the scene built twice, on the evaluating Pixi and on the no-eval Pixi with its bridge (precedent `ROOT/scripts/lounge3d/bundle-lounge.ts`);
- a driver (precedent `ROOT/scripts/drive-darts-house.cjs`);
- the fixture with the float colour buffer missing;
- the measures for V1, V2, V7 and V12, the static counts, and the contact sheet;
- the archived "before" stills of the dark scene, eight per fixture.

Owns `ROOT/scripts/journal-harness/**`. Depends on W0-06 for the final run. Size L. Crew 2B 2R. Proof: standard; scripts are not typechecked by the build, so the package carries its own typecheck; outputs land only under `/.tmp/journal-harness/`, proven with `git check-ignore`.

**W0-08 Kit helpers.** Goal: shared making tools. Delivers the lathe moved to the kit with a stub, a canvas-texture helper and a dispose helper. Owns `REV/decor/kit/lathe.ts`, `kit/canvas-texture.ts`, `kit/dispose.ts`, and a stub at `REV/decor/lathe.ts`. Depends on nothing. Size S. Crew 1B 1R. Proof: standard.

**W0-09 Words path proof.** Goal: CT8, and the answer to D-18. Delivers one journal key in all 14 locales by both routes: registered by the module, and merged into the shell catalogs under a new parity spec as recipe does. It reports which route reaches both doors. The dev-shell half has no dependency. The door half needs a visitor build that includes this domain, so it waits for W0-13 within the stage; if W0-13 reports the build broken, the door half is re-run at W1-31 and D-18's default stands until then. Owns `REV/journal/words/**` and `SHARED/i18n/journal-keys-parity.spec.ts`. Size M. Crew 1B (Words steward) 1R 2T. Proof: standard and WORDS-PARITY.

**W0-11 Builders' brief.** Goal: one page every prompt carries. Owns `DOC/journal-builders-brief.md`. Depends on nothing. Size S. Crew 1B (Docs steward) 1R. Proof: every command in it was run once and recorded.

**W0-12 Guest-key branch, merged locally and reviewed.** Goal: put `claude/relational-database-concepts-4783e8` under the build without sending anything. Delivers a local merge into the integration branch, a written review of exactly what that branch gives the journal, and the bounds it leaves in `ESS/pools/offered-pool.ts`, named by their exported constants. Owns no source file. Size M. Crew 1B (Integrator) 2R. Proof: no new failure after the merge.

**W0-13 Shadow build branch.** Goal: rehearse shipping from the first day. Delivers branch `journal/shadow-build`, carrying the un-exclusion; it is never merged into integration. It answers three questions in writing: whether the build filter can include some directories of an excluded domain; whether the build requires the domain in the atomized roots; and what in the domain's present code breaks the atomized ratchets. Owns the Build steward's files on that branch only. Depends on nothing; it starts first in the stage. Size S. Crew 1B (Build steward) 1R. Proof: BUILD green, or a list of what breaks it.

**W0-14 Registration debt.** Goal: pay what the ratchet lists for this domain before the atomized ratchets cover it. Delivers each registration moved into a named bee and each allowlist entry deleted (`ROOT/doctrine.spec.ts` 1903-1906):

- `CigarCatalogService` is registered by a new `REV/cigar/cigar-catalog.drone.ts`.
- `FlavorWheelService` is registered by `REV/wheel/flavor-wheel.drone.ts`.
- `JournalService` is registered by `REV/journal/journal-entry.drone.ts`, until W3-14 removes both.

The lounge entry is paid only if it is the same mechanical move; otherwise it is left and reported. Owns those three bees and `REV/cigar/cigar-catalog.service.ts`, `REV/journal/journal.service.ts`, `REV/wheel/flavor-wheel.service.ts`. Depends on nothing. Size M. Crew 1B 1R plus the Ratchet steward. Proof: standard; ratchet diff is deletions only.

**W0-15 Fixture hive and hosts.** Goal: every later proof has a place to run that is not your hive. Delivers:

- a seeding script that fills a fresh browser profile on a worktree dev server with a journal tile, its trait children and a few entries;
- two fixture hosts on loopback: a relay child, and `worker.js` served over `node:http`;
- three fixture keys;
- the port table (`ports.json`) and a check that its ranges are free;
- the worktree set-up step: junction, `build:core`.

Owns `ROOT/scripts/journal-fixtures/**`. Depends on nothing. Size L. Crew 2B 2R. Proof: standard with its own typecheck; a fixture hive seeds cleanly twice; a row posted to one fixture host is read from the other origin.

**Stage 0B**

**W0-10 The carve.** Goal: the target layout with no change anyone can see. Delivers:

- characterisation specs for today's persistence first (`REV/decor/journal-scene.drone.ts` 482-539 and 607-638);
- the three artifact files split into `REV/decor/artifacts/<word>/`, each with a small registering drone that names a dynamic-import loader;
- the eight seals as one data file each, so no later package edits a shared seals file;
- the stage moved to `REV/decor/stage/`, with today's light rig moved verbatim to `REV/decor/settings/evening-lounge/rig.ts` and called from there;
- the awake registry bee in the kit, holding the registry and the `page` slot;
- a thin scene drone that declares `renders = ['journal']`, imports the CT11 seam files with their default bodies, and derives its trait list from the registry;
- the writing box and its styles in `REV/decor/scene/writing/`, apart from the frame;
- the sub-words of CT9 with their spec;
- all stubs removed.

Owns every existing file under `REV/decor/` and the new `REV/decor/scene/`, `REV/decor/artifacts/`, `REV/decor/stage/`, `REV/decor/settings/evening-lounge/rig.ts` and the registry bee. Depends on all of 0A. Size L. Crew 2B 2R with the Scene and Kit stewards. Proof:

- standard;
- before and after stills identical within tolerance at all four viewports on both Pixi builds;
- a spec that the generated startup barrel no longer lists the scene drone or any artifact's code;
- a throwaway artifact directory appears in the scene with no edit outside itself and the regenerated barrel, then is deleted.

**Gate G0.** Contracts frozen and tagged locally. The carve merged. The dark "before" sheet archived. The failing-spec baseline recorded. The bench baseline taken in the bench lane. BUILD status known. The fixture hive seeds cleanly.

### 9.2 Wave 1: the daylight room, with the plain loop alongside

Stage 1A is the foundation, the community loop, the engines and the platform, all in separate files. Stage 1B is the room and the four pilots, after 1A merges. Where a 1A package names another 1A package, it needs it only for its final run.

**Stage 1A — foundation**

**W1-01 Stage v2.** Goal: CT2. Delivers metres, named anchors by role, the shelf, three tiers, recovery from a lost context, and one extra WebGL context at most per open scene. It removes every light, environment, exposure and background from the stage (`decor-stage.ts` 136-157 today) and takes them from the setting; a spec fails if the stage constructs a light. The stage disposes its own application and artifacts. Owns `REV/decor/stage/**` and `seams/layout.ts`. Size L. Crew 2B (Stage steward leads) 2R. Proof: standard, BENCH, a context-loss spec; stills unchanged because the default setting is still today's rig.

**W1-02 Materials and light kit.** Goal: the eight presets and the three-light rig with contact shadows, feature-detected. Owns `REV/decor/look/materials.ts`, `look/light.ts` and specs. Size L. Crew 2B 2R 2J. Proof: visual, judged on a material-ball sheet against V4 and V5 on the evaluating build, the no-eval build, and the fixture with the float colour buffer missing.

**W1-03 Entry store.** Goal: the entry lives in a slot on its tile. Delivers a pure store and one awake drone that registers the slot (`ESS/history/layer-slot-registry.ts`) and commits through `LayerCommitter.update` (`ESS/history/layer-committer.drone.ts:832`). It reads the old place as a fallback and writes forward only. It also delivers a pure reader of the old `journal:entries` records, used only when the participant presses to look at them (D-35). Owns `REV/journal/entry/journal-store.ts`, `entry-slot.drone.ts`, `legacy-entries.ts` and specs. Size M. Crew 1B 2R. Proof: standard; W0-10's characterisation specs still pass; no raw storage write.

**W1-04 Draft seam.** Goal: the one way an artifact reads and writes the entry in progress; successor to `writeAspect` (`REV/decor/decor.ts` 170-193). Words under the pen are kept however the scene is left. Owns `seams/draft.ts` and its spec. Size M. Crew 1B 1R. Proof: standard.

**W1-05 Light chrome, loading and empty states.** Goal: the frame around the scene in the new palette, replacing the dark gradient and chrome. Owns `REV/decor/scene/chrome/**` and `seams/chrome.ts`. Size M. Crew 1B 1R 2J. Proof: visual against V1 to V3 and V10; fonts confirmed on both shells.

**W1-06 Resolver and lifecycle.** Goal: the scene finds its artifacts as traits, can be opened from anywhere a tile can, and leaves cleanly. Delivers:

- resolution through `fillerAt` (`ESS/commands/trait-read.ts:143`);
- an answer to `view:open-for-tile`, so a link or an icon can open the scene on a tile;
- the `arrival` the view descriptor declares;
- back that steps one level (entry to journal) and leaves only at the level the scene was entered at, through `viewExitTarget` (`ESS/presentation/tiles/view-spawn.ts`);
- no close control when the scene is the root of a published door (`isPublishedVisitorShell`, `ESS/sharing/behavior-enablement.ts:417`).

Owns `seams/resolve.ts`, `seams/lifecycle.ts` and specs. Size M. Crew 1B 2R. Proof: standard; a spec that no code walks the store privately; one spec per way in: site link, the wall's room view, the tile's icon, a door's root.

**W1-07 Picker panel and choices.** Goal: the one surface every picker opens in, and the one code path that offers an aspect's answers. Delivers a light, searchable, keyboard-first panel with a row for suggestions, and the single successor to `#decide` (`journal-scene.drone.ts` 399-461). Seals and pickers call it; none replaces it. Owns `REV/decor/kit/picker-panel/**` and `seams/choices.ts`. Size M. Crew 1B 1R 2J. Proof: visual against V8 to V11.

**W1-28 Entry tile: create, name, title, open.** Goal: the act that starts a new smoke. Delivers:

- the name function: cigar slug, date, and a short suffix taken from the entry's first signature or the writer's key, so no two people produce the same molecule;
- refusal of trait words and reserved pool words (`isReservedPoolWord`, `CORE/core/molecule-address.ts:96`);
- the journal's mark on the new tile and the human title on its `title` decoration;
- opening the scene on the new tile.

`journal new` is wired to it in W1-27. Owns `REV/journal/entry/entry-name.ts`, `entry-create.ts`, their specs and `seams/entry.ts`. Depends on W1-03. Size M. Crew 1B 2R. Proof: standard; a spec that two writers in the same minute get different names; a spec that a tile is made only by the participant's own press.

**W1-29 An artifact tile carries its own version.** Goal: tiles as encapsulation. Delivers the reader and writer of an artifact's settings document on the tile that fills the trait, found through `fillerAt`, checked against the artifact's props schema. Unknown fields and anything that is not a typed value are refused. Owns `REV/decor/kit/settings/**`. Size M. Crew 1B (Kit steward leads) 2R. Proof: standard; a spec that the same artifact on two tiles shows two versions; a spec that a field carrying code is refused.

**W1-30 Text layout engine.** Goal: one way to measure and break lines, used by the painted sheet and by the box you type in. Owns `REV/decor/kit/text-layout.ts` and its spec. Size M. Crew 1B 1R. Proof: standard; the same text breaks at the same places by both callers, in the longest locale.

**Stage 1A — the plain loop**

**W1-08 Post contribution and bring home.** Goal: a journal entry can be offered and gathered by the convention recipe already uses, and nothing posted by phone is lost. Delivers:

- one drone that registers the journal's pool contribution (`ESS/pools/pool-contributions.ts:68`, published by `publishLitPools` at 167 on the participant's own Publish) and its entry form (`ESS/pools/open-entries-forms.ts:52`);
- `bring`: on the leader's side, posted rows become entry tiles, keeping the maker's row signature, before the pool drops them.

Owns `REV/journal/offer/**` and `REV/journal/keep/**`. Depends on W1-28 for `bring`. Size L. Crew 2B 2R. Proof: standard; the meaning check that recipe makes (`ESS/recipe/recipe-post.drone.ts:306`) has a journal twin; a spec that a brought entry keeps its maker's signature and is brought once.

**W1-09 Phone post page.** Goal: someone who scans the room's QR can post in words and read the room back. Delivers a narrow light page in your posting pattern: an empty surface, with the aspects as parts pulled onto it from a rail (`ESS/pools/entry-parts-tray.ts`). It:

- posts cigar, moment, a few lines and ratings as words;
- stays under the 4,096-byte cap, and says so when it is near;
- reads back tonight's entries, the same cigar, and the choices used.

Owns `REV/journal/post/**` and `ROOT/scripts/journal-post-harness/**`. Depends on W1-08. Size L. Crew 2B 2R 2J. Proof: visual at 375×812 from a bundle of the page against a stubbed host (listing 200 with `X-Entries-State: open`, PUT 201); and an integration spec against the real `worker.js` on loopback.

**W1-10 The wall.** Goal: everyone's entries in one place, with a way to keep it clean. Delivers:

- a reader over `readOfferedPools` (`ESS/pools/offered-pool.ts:362`), open-entry members and `mergeFeeds` (`ESS/sharing/need-feeds.ts:444`), grouped by cigar record signature, as flat cards until stills land;
- sources that can be switched off, through the domain shelf (`ESS/pools/domain-shelf.drone.ts`, the `SOURCES_*` effects);
- the pool's Hide list applied;
- the writer's profile name read from their signed index;
- counts shown only above zero, and an invitation when the wall is empty.

Owns `REV/journal/wall/**`. Depends on W0-12. Size L. Crew 2B 2R 2J. Proof: visual; a spec that an "only me" entry never appears; a spec that a hidden row and a switched-off source do not appear. Its specs read the pool bounds from the exported constants, never from numbers, because those bounds change in W0-12 and W2-25.

**W1-11 Shared choices reader.** Goal: canned answers that flow back. Delivers a reader and offerer over need-lists (`feedNeed` at `ESS/sharing/need-feeds.ts:174`, `ESS/sharing/need-lists.ts`, `ESS/sharing/contribute.ts`), merged with the starter resource and joined by the fold. Owns `REV/journal/choices/**` except the CT6 file and `choices/offer/`. Size M. Crew 1B 1R. Proof: standard.

**W1-12 Loop proof.** Goal: prove the loop on real hosts before any artwork depends on it. Delivers an integration spec on W0-15's two fixture hosts, two origins, no injected keys (precedent `ESS/recipe/recipe-sharing.hosts.integration.spec.ts`). Three participants post; the wall on the other origin shows them joined by cigar; a choice added by one is offered to another; a phone post is brought home. Loopback only. Owns `REV/journal/loop/**`. Depends on W0-12, W0-15, W1-08, W1-10 and W1-11. Size L. Crew 2B 2R. Proof: the spec is green. This is a G1 exit condition.

**Stage 1A — engines**

**W1-13 Moment words.** Goal: the experience vocabulary as data. Delivers the 41 words in six groups as a starter resource with stable ids, and its reader. Owns `REV/experience/**`. Size S. Crew 1B 1R. Proof: standard and WORDS-PARITY for the 41 words.

**W1-14 Cigar catalog sources.** Goal: a catalog that is never empty once you have written. Delivers the catalog fed from entries and from shared records, each record labelled by its source. Owns `REV/cigar/cigar-catalog.service.ts`, `cigar-catalog.drone.ts`, `REV/cigar/cigar.ts`, and new `REV/cigar/catalog-sources.ts`. Size M. Crew 1B 1R. Proof: standard.

**W1-15 Flavours as data.** Goal: the 63 flavours leave the code. Delivers the starter resource with stable ids and the service reading through the choices convention. Owns `REV/wheel/flavor-data.ts` and `REV/wheel/flavor-wheel.service.ts`. Size S. Crew 1B 1R. Proof: standard and parity for the flavour names.

**W1-16 Match engine.** Goal: suggestions without an invented catalog. Delivers pure matching over flavour and moment sets, returning cigar record signatures, starting from the deleted discovery service (`git show 2ab1d957a^:src/hypercomb-essentials/src/revolucionstyle.com/discovery/discovery.service.ts`). Owns `REV/discovery/**`. Size M. Crew 1B 1R. Proof: standard.

**Stage 1A — platform**

**W1-17 Site link hand-off.** Goal: the Journal link on the Revolucion site opens the scene on the journal tile, wherever that tile stands. Delivers the smallest change to the site view's link handling (`ESS/presentation/tiles/site-view.drone.ts` 2272-2311, hold at 2365-2369): it emits `view:open-for-tile`, which the journal answers after W1-06. Owns that one file. Depends on W1-06. Size S. Crew 1B 2R. Proof: standard; a spec for a link to a tile outside the site's own branch; `ROOT/scripts/drive-site-exit-spawn.cjs` still passes its own checks.

**W1-18 View modes in the runtime.** Goal: the journal opens on every shell, including the minimal host that runs every door and managed site. Delivers:

- the view mode service moved to `hypercomb-runtime`, registered under the same key;
- `SHARED/core/view-mode.service.ts` reduced to a re-export, so the two Angular shells behave as before;
- the minimal host importing it and setting the covered class when a view covers the hexagons;
- `journal` added as a transient view.

This is app code, not a module, and it needs a minimal-host deploy to reach a door (OA-8). Owns the new `ROOT/hypercomb-runtime/src/view-mode.ts` and the runtime index line that exposes it, `SHARED/core/view-mode.service.ts`, `SHARED/core/view-modes.spec.ts`, `ROOT/hypercomb-shim/src/main.ts` and `ROOT/hypercomb-shim/src/surfaces.ts`. Depends on nothing. Size L. Crew 2B 2R. Proof: standard across runtime, shared and the minimal host; the boot-lane ratchet stays green; the view-mode specs pass unchanged; a locally served minimal host opens the scene on a fixture hive.

**Stage 1B — the room and the pilots**

**W1-19 Daylight desk.** Goal: the default setting, in your composition. Delivers light, ground, exposure, an anchor for every role in CT1, and the shelf where objects wait. Owns `REV/decor/settings/daylight-desk/**`. Size L. Crew 2B 1R 2J. Proof: visual, all twelve lines, in both layout variants of D-27.

**W1-20 Evening lounge.** Goal: today's dim look as a full setting, unchanged in mood, with the same anchors. Owns `REV/decor/settings/evening-lounge/**`. Size M. Crew 1B 1R 2J. Proof: visual against the archived "before" stills.

**W1-21 Pilot: the cigar.** Goal: the cigar relit for daylight, showing the cigar that was chosen, with smoke that reads on a light ground. Delivers vitola, leaf shade and band text as props; a repaint when the entry's cigar changes; smoke that crosses the header. The 2026-12-05 look rules hold: the ash end flat, the Hypercomb band and the Revolución second band. Owns `REV/decor/artifacts/cigar/**`. Depends on W1-29. Size L. Crew 2B 2R 2J. Proof: visual, with V7 and V12 as hard numbers; a still for each of three vitolas; the look rules checked as a named line.

**W1-22 Pilot: the sheet.** Goal: a writing surface that never loses a word. Delivers real line fitting in place of the 12.43-line estimate (`scroll-decor.ts` 516-523) through the text layout engine, a second page when the first is full, the hand per D-6, and the box you type in laid out by the same engine. Owns `REV/decor/artifacts/scroll/**`, `REV/decor/scene/writing/**` and `seams/writing.ts`. Depends on W1-30. Size L. Crew 2B 2R 2J. Proof: visual and V10 in the longest locale.

**W1-23 Pilot: the seals.** Goal: one seal maker and the eight seals. A seal only declares its aspect; the answers open through the choices seam. Owns `REV/decor/artifacts/seal/**`. Depends on W1-07. Size M. Crew 1B 1R 2J. Proof: visual, V8 and V9.

**W1-24 Pilot: the fountain pen.** Goal: the first tool. Pressing it starts writing; it rests on the shelf or in a tray; ink colour and nib are its props, kept on its own tile. Owns `REV/decor/artifacts/pen/**`. Depends on W1-29. Size M. Crew 1B 1R 2J. Proof: visual.

**W1-25 Header.** Goal: the journal's header, centred, with the entry's title and date, painted into the 3D pass so the smoke crosses it, and mirrored in the page for assistive tools. Owns `REV/decor/artifacts/header/**`. Size S. Crew 1B 1R 2J. Proof: visual, V2, V6 and V7.

**W1-26 Reach.** Goal: keyboard, touch and reduced motion for the whole scene. It adds routes to what exists; it does not replace the choices path. Owns `REV/decor/scene/reach/**` and `seams/reach.ts`. Size L. Crew 2B 2R 2J. Proof: visual, V8, V9 and V11; steps 1 to 5 of the script by keyboard alone and by touch alone.

**W1-27 Scene wiring 1.** Goal: the thin drone, the queen and the pilots agree. Delivers `journal new` wired to W1-28, the default setting switched to the daylight desk, and the journal's kinds seeded with `seedCohortOn` from the queen. Owns `REV/decor/scene/journal-scene.drone.ts`, `journal.queen.ts`, `seams/setting.ts` and `seams/traits.ts`. Depends on every other 1B package. Size M. Crew 1B (Scene steward) 2R. Proof: standard and INT; on a fixture hive that has an on-list, the journal opens and does not fall back to the hexagons.

**End of Wave 1**

**W1-31 Scoped un-exclusion.** Goal: the journal is in the built package from here on, so a fixture phone and a fixture door can run it. Delivers the journal's directories included in the build on the integration branch (`decor`, `journal` without the old form and its service, `cigar`, `experience`, `discovery`, `wheel`), by whichever route W0-13 found, behind the queen's prototype flag. The lounge and the welcome room stay out. Owns the Build steward's files. Depends on W1-27 and W0-13. Size M. Crew 1B (Build steward) 2R. Proof: BUILD on integration; the atomized ratchets green for what is included; new bee signatures in the manifest; the fixture worker serves the built package to a fixture visitor page that posts one row. If the fixture worker cannot inline a local package, that is reported and the fixture is extended before Wave 2 ends.

**Gate G1.** The pilots report what CT1 lacked and the Kit steward applies one revision. Rubric thresholds and budgets are frozen. The loop proof is green. The scoped build is green.

**MS1.** A contact sheet of the daylight room beside the dark "before" stills at four viewports, in two variants (your composition, and the full desk), and steps 1 to 5 of the script on a fixture hive.

### 9.3 Wave 2: one smoke one sheet, the pickers, posting from the room

All packages run together except where a dependency is named. Every artifact package owns `REV/decor/artifacts/<word>/**`, declares its role so the setting's anchor places it, registers its own word so the trait list picks it up, and carries visual proof. None edits a setting, the seals or the queen.

| Id | Title and goal | Owns | Depends on | Size | Crew |
|---|---|---|---|---|---|
| W2-01 | Sheaf: earlier sheets stacked, any reopened | `artifacts/sheaf/` | W1-03, W1-28 | M | 1B 1R 2J |
| W2-02 | Stamp: the press that posts, with the reach card beside it | `artifacts/stamp/` | W1-08 | M | 1B 1R 2J |
| W2-03 | Ratings: four marks set by hand; numbers only, it does not take the `burn` or `draw` words | `artifacts/ratings/` | G1 | M | 1B 1R 2J |
| W2-04 | Timepiece: start, stop, burn time | `artifacts/timepiece/` | G1 | M | 1B 1R 2J |
| W2-05 | Photo frame: a picture of the smoke, held as a signature | `artifacts/photo/` | W2-16 | M | 1B 1R 2J |
| W2-06 | Ashtray: where the cigar rests and the ash falls | `artifacts/ashtray/` | G1 | S | 1B 1R 2J |
| W2-07 | Glass: the pairing; supersedes the `pairing` seal by registering | `artifacts/glass/` | G1 | M | 1B 1R 2J |
| W2-08 | Cutter: the `cut` aspect | `artifacts/cutter/` | G1 | S | 1B 1R 2J |
| W2-09 | Lighter: the `light` aspect; lights the ember | `artifacts/lighter/` | G1 | S | 1B 1R 2J |
| W2-10 | Cigar picker: the cigar's depth; supersedes the `humidor` seal | `artifacts/humidor/` | W1-07, W1-14, W1-16 | L | 2B 2R 2J |
| W2-11 | Brand picker: brands people wrote about | `artifacts/brand/` | W1-14 | M | 1B 1R 2J |
| W2-12 | Moment picker: six groups, shared additions, and the sentence | `artifacts/moment/` | W1-13 | M | 1B 1R 2J |
| W2-13 | Flavour wheel: light and physical; supersedes the flavour seal | `artifacts/flavour-wheel/`, `REV/wheel/flavor-wheel.drone.ts` | W1-15 | L | 2B 2R 2J |

Four of these carry more than the standard visual proof.

- **W2-10** fills the panel's suggestion row from the match engine over the union of cigars you kept and cigars others shared, each labelled by its source, with no price and no buy control. It ports the to-scale vitola silhouettes and wrapper swatches from the site script (`intel-build-revolucion-site.ts` 1044-1133, read only, never run).
- **W2-12** delivers the sentence composer as a pure function whose output matches the site's for the same picks.
- **W2-13** must pass your wheel invariant as named checks, with a test that clicks for real, because the wheel has been broken twice. The checks are: the notch at three o'clock with its selector station; one list per selected section; wheel and list selecting through one toggle; no pointer capture on press; selected, at-notch and hover as three visibly different states, with the count equal to the selection; and scroll-to-spin updating on every tick.
- **W2-03** keeps the seals' words: a rating is a number in the entry, and the `burn` and `draw` seals still carry their answers.

Kit, scene, community and platform, each with standard proof and judges where marked:

| Id | Title and goal | Owns | Depends on | Size | Crew |
|---|---|---|---|---|---|
| W2-14 | Texture cache and progressive making, so the first frame is fast | `REV/decor/kit/texture-cache.ts`, `kit/progressive.ts` | G1 | M | 1B 1R; BENCH |
| W2-15 | Stills: any artifact or entry rendered once to a picture for the wall | `REV/decor/kit/still.ts` | G1 | M | 1B 1R 2J |
| W2-16 | Signed pictures, held and shown by signature (`ESS/presentation/tiles/picture-urls.ts`, `artifact-content.ts`) | `REV/decor/kit/pictures.ts` | G1 | S | 1B 1R |
| W2-17 | Scene wiring 2: the post press with its counts, `journal posts`, a row of the wall in the room; and a spec that a trait child opens alone at its own address on the fixture worker, or a written report of why not | `seams/post-press.ts`, the scene drone and queen | W2-02, W1-10 | M | 1B (Scene steward) 2R |
| W2-18 | Flat journal: the entry as page and form | `REV/journal/flat/**` | W1-03 | L | 2B 2R 2J |
| W2-19 | Narrow scene: the room at phone width | `REV/decor/scene/narrow/**`, `seams/narrow.ts` | W1-26 | M | 1B 1R 2J |
| W2-20 | Choices in the seals: a typed answer is offered to the lists | `REV/journal/choices/offer/**` | W1-11 | M | 1B 1R |
| W2-21 | Room circle: an entry shared with those who hold a room's secret, through `shareRoomEntry` and `readRoomEntries` (`ESS/pools/room-entries.ts` 385, 489) with meaning `journal:entry` | `REV/journal/circle/**` | W1-08 | M | 1B 2R |
| W2-22 | The wall as a door's face | `REV/journal/wall/door/**` | W1-10, W2-15 | M | 1B 1R 2J |
| W2-23 | Shared cigar catalog, with an importer that only ever dry-runs | `REV/cigar/shared/**` | W1-14 | M | 1B 2R |
| W2-25 | Lists that grow past 64 members without each Publish replacing the list (`ESS/pools/offered-pool.ts:36`) | `ESS/pools/offered-pool.ts` and its spec | W0-12 | L | 2B (Pools steward leads) 2R |
| W2-26 | Vendor `@pixi/3d/extras` as a lazy atom that shares the lent core | `build-module.ts`, `ROOT/hypercomb-essentials/tsup.config.ts`, `ESS/presentation/tiles/pixi3d-lender.ts`, `pixi3d-no-eval.ts` and its spec | W1-31 | M | 1B (Build steward) 2R; BUILD |
| W2-27 | A managed door shows a tile's view (`ESS/sharing/site-manage.view.ts`, `visitor-door.view.ts`) | those two files | W1-18, W1-06 | M | 1B 2R |
| W2-28 | Light QR windows (`ESS/sharing/room-qr.view.ts`, `invite-qr.view.ts`) | those two files | W0-05 | S | 1B 1R 2J |
| W2-29 | Setting chooser, minimal: the journal's `setting` trait filled by one of the registered settings and kept per tile | `REV/decor/settings/pick/**`, `seams/setting.ts` | W1-19, W1-20, W1-07, W1-29 | M | 1B 1R 2J |
| W2-30 | Design: rows sealed to named keys. A document only. | `DOC/journal-sealed-rows.md` | W2-21 | S | 1B 2R |
| W2-31 | Design: the reserve request, meaning what "I would like this cigar" sends and to whom, without payment. A document only. | `DOC/journal-reserve-request.md` | W1-16 | S | 1B 1R |
| W2-32 | Pixi pin, prepared: the exact versions written as a diff and a note on what a deploy that reinstalls without a lockfile would pick up. Not applied. | a note under `/.tmp/journal-harness/`; the version lines only on your yes | G1 | S | 1B (Build steward) 1R |

Notes on three of these.

- **W2-21** proves that a row shared to a room is read by a holder of the room's secret and by no one else on the fixture hosts. Group signatures and key lists are not used: a group signature is a public hash, and a key list makes every listed key an equal publisher. Neither hides a row.
- **W2-26** uses the `extras` field already declared in CT1, so the kit's contract file is not touched. W3-04 depends on it.
- **W2-32** is prepared here because applying it needs an install and changes what a deploy ships. Applying it is OA-20.

W2-24 (keep) was folded into W1-08.

**MS2.** The whole sixty-second script and the ten-entry script run on fixture hives, with a contact sheet of every artifact.

### 9.4 Wave 3: the room, depth, polish, rehearsal

| Id | Title and goal | Owns | Depends on | Size | Crew | Proof |
|---|---|---|---|---|---|---|
| W3-01 | Kept and arranged settings: a room you arranged is kept as a `journal:setting` record and offered in the chooser | `REV/decor/settings/kept/**` | W2-29 | M | 1B 1R 2J | visual |
| W3-02 | Terrace setting | `REV/decor/settings/terrace/**` | MS2 | L | 2B 1R 2J | visual |
| W3-03 | Humidor room setting | `REV/decor/settings/humidor-room/**` | MS2 | L | 2B 1R 2J | visual |
| W3-04 | High-tier finish: whatever post effects the renderer supports, detected, off below the top tier | `REV/decor/look/finish/**` | W2-26 | M | 1B 1R 2J | visual, BENCH, both Pixi builds |
| W3-05 | A setting's own traits: what stands where, per tile | `REV/decor/settings/traits/**` | W3-01 | M | 1B 1R | standard |
| W3-06 | Favourites and your own numbers, as derived caches in the optimize phase, kept in `journal:derived` and keyed by source signature | `REV/journal/kin/stats/**` | MS2 | M | 1B 2R | standard; cold rebuild gives the same result |
| W3-07 | Kindred and pairings, derived locally from the wall | `REV/journal/kin/**` except `stats/` | W1-16 | M | 1B 1R 2J | visual |
| W3-08 | Lounge nights: an evening as an event with a room and its QR (`ESS/calendar/event.ts`, `rsvp.drone.ts`) | `REV/journal/night/**` | W1-09 | M | 1B 2R | standard |
| W3-09 | Recommend and follow: a signed interest on an entry or a writer (`ESS/pheromones/pheromone-deposits.ts`, `ESS/sharing/follow.queen.ts`, `community-lens.ts`) | `REV/journal/follow/**` | W1-10 | M | 1B 2R | standard |
| W3-10 | The scene read-only on a published door, and a writer's own door (`ESS/sharing/behavior-enablement.ts` 217, 417) | `REV/journal/door/**` | W2-27 | L | 2B 2R 2J | visual |
| W3-11 | The site build script points its journal page at the scene through a doorway link to the top-level tile (`intel-build-revolucion-site.ts` 1311, 1740-1787); code only, never run | that script's journal sections | W1-17 | M | 1B 2R | review only |
| W3-12 | Audits: reach, frame budget, longest-locale fit, ratchet census, superseded seals | no source; findings go to stewards | MS2 | M | 4R 2J | findings closed or listed |
| W3-13 | Documentation truth pass: `DOC/journal-decor.md`, a new `DOC/cigar-journal.md`, the stale status line in `DOC/open-entry-pools.md` | those files | MS2 | M | 1B (Docs steward) 1R | every claim cites a file |
| W3-14 | Retire the dark form, its service and the unused worker, only on your yes (`REV/journal/journal-entry.drone.ts`, `journal.service.ts`, `cigar-journal.worker.ts`); removes `doctrine.spec.ts:239` | those files | D-8, W2-03 to W2-05 | S | 1B 1R, Ratchet steward | ratchet diff is deletions |
| W3-15 | Un-exclusion of the remainder: the whole domain is in the package and in the atomized roots. It changes no barrel and no dev-shell import; un-exclusion needs neither. | the Build steward's files | W3-14, everything | M | 1B (Build steward) 2R | BUILD, full ratchets with the domain atomized |
| W3-16 | Local release rehearsal: build the package with the journal in it and load it in the web shell and the minimal host on dev ports by signature comparison, clearing nothing | no source | W3-15 | M | 1B (Integrator) 2R | new bee signatures in the manifest; fixture data unchanged |

W3-14 and W3-15 both end in the ratchet file. They run one after the other, W3-14 first, through the Ratchet steward.

**MS3.** The rehearsal passes and the full contact sheet is ready for you.

### 9.5 Wave 4: the release train

Wave 4 is only outward acts, each on your word, in this order:

1. The base branch's pull request (OA-1, open as 282; its merge is yours).
2. The guest-key branch (OA-2).
3. One pull request per stage, in order (OA-5, OA-6).
4. Shell deploys: the minimal host, because W1-18 changes it, and the web shell if shared changed (OA-8).
5. A staged worker deploy, so visitors and phones receive the package (OA-9).
6. The package revision from a clean worktree, under both channels (OA-10).
7. Lighting the journal's kinds and planting what you ask for (OA-11).
8. Your own Share and Publish (OA-13).

An optional first lounge night follows, once the loop is proven live (OA-14).

### 9.6 Track H: hosting by QR (released separately)

Nothing in the journal waits for this track. Its brief must open with your two sentences side by side. On 2026-11-15: "for now these are ai requests. They are not code pieces to automate. that may come in the future but for now it is facilitation." On 2026-12-08: "Yes, one-shot invite." The second supersedes the first for enrolment only. Closing a host, opening a room and every other access change stay requests to me until you say otherwise. Sub-hosting and megabytes are your wish of the same day with no rules decided, so the builders use the defaults in D-32.

| Id | Title and goal | Owns | Size | Crew |
|---|---|---|---|---|
| H-01 | First posters by request: a written procedure for the grants you ask me to make, until the invite exists | `DOC/journal-first-posters.md` | S | 1B 1R |
| H-02 | Sponsorship rules in core, with test vectors: who may sponsor whom, how deep, how bytes are charged, how a shared blob counts, what removal does | Core steward's files, as its own seed package | M | 1B 2R |
| H-03 | Worker: the one-shot expiring invite that enrols a key, sponsored admission, charging to the sponsor as used, a readable meter | `ROOT/hypercomb-relay/blossom-worker/**` | L | 2B 2R |
| H-04 | Guests listed as offerers, so a sponsor's pool gathers their rows | `ESS/pools/offered-pool.ts` (Pools steward, after W2-25) | M | 1B 2R |
| H-05 | The invite QR and its words: one shot, expiring, shown once and asked once | `ESS/sharing/**` new files | M | 1B 1R 2J |
| H-06 | Storage meter and "keep this journal": a phone poster becomes a storing participant under a sponsor | `REV/journal/keep/enrol/**` | M | 1B 1R 2J |
| H-07 | Relay parity: the Node relay obeys the same rules | `ROOT/hypercomb-relay/relay.js` | M | 1B 2R |
| H-08 | A writing desktop host: design only | one named file in `DOC/` | S | 1B 1R |

---

## 10. The community loop

Each step rests on something already built.

| Step | What happens | The primitive it uses |
|---|---|---|
| Write | An entry is a signed document on its own tile | Layer slots and commits (`ESS/history/layer-slot-registry.ts`, `layer-committer.drone.ts`) |
| Post | The stamp offers the entry's row to your public | Pool contributions and your own Publish (`ESS/pools/pool-contributions.ts`) |
| Post by phone | A scan, a few words, no account | Open entry pools (`ESS/pools/open-entries-*.ts`) and the parts tray (`ESS/pools/entry-parts-tray.ts`) |
| Bring home | Phone posts become entry tiles before the pool drops them | The entry form's `bring`, keeping the maker's signature |
| Gather | Revolucion reads everyone's rows | Offered pools and feed merging (`ESS/pools/offered-pool.ts`, `ESS/sharing/need-feeds.ts`) |
| Keep it clean | A source is switched off; a row is hidden | The domain shelf and the pool's Hide list |
| Join | "Others who smoked this" | One signature per cigar (CT5) |
| Flow back | Your answer becomes everyone's canned answer | Need-lists (`ESS/sharing/need-lists.ts`, `contribute.ts`), joined by the fold |
| A room circle | An entry for those who hold a room's secret | Room entries (`ESS/pools/room-entries.ts`) |
| Find your kind | People whose flavours and moments match yours | The match engine over the wall, derived locally |
| Follow and recommend | A signed interest that travels with the entry | Pheromone deposits, the follow queen and the community lens |
| Meet | A lounge night with a room and its QR | Events, RSVP and the room QR |

**The reaches, shown beside the stamp.** Three are built now:

1. Only me.
2. A room circle: those who hold the room's secret. This is what "by code" meant in the first draft; it is one level, not two.
3. Published. The card calls it "public" when the published journal is also in a community, by your rule of 2026-11-12.

Sealing an entry to named keys is designed in W2-30 and not built (D-30). A new entry starts as "only me" (D-19). The card says plainly that a contribution stays until you unshare it.

---

## 11. The two front doors

**One tile.** There is one journal tile, top-level `cigar-journal`, and never a copy for the app (D-5). The build does not plant it. Your existing `/revolucion/journal` tile is not renamed; its parchment page is hidden first, on your word.

**The section of Revolucion.** The site's Journal link is a doorway to that tile (W1-17, and W3-11 in the site script). It opens the scene on it, and leaving the scene returns to the page it was opened from. The wall is the section's face for a visitor (W2-22), and the scene opens read-only on the published door (W3-10). A published door reads only its own zone, so where each is published matters: the journal under jwize.com, and Revolucion's section wherever `/revolucion` is published today, which OP-1 would confirm (D-28). The script that generates the site is changed in code only; running it is yours (OA-12).

**The standalone app.** There are three ways in:

- In your own hive, the `journal` queen opens the scene on any tile (`journal here`, `journal new`).
- On a published door at a domain of yours, the door lands directly in the journal. cigar-journal.jwize.com becomes a real address when the tile is published, and a trait child such as cigar.cigar-journal.jwize.com is attached the same way; whether the child opens alone there is proven or reported in W2-17.
- On a managed door (W2-27).

Every door and managed site runs the minimal host, which has no view modes today. W1-18 gives it them. Until that is deployed (OA-8), the journal can be opened and debugged in your own hive and on the dev shell, and not at a door. Visitors and phones receive the package from the worker, so a staged worker deploy (OA-9) is also part of reaching them.

---

## 12. Left out, and what is stubbed toward it

**Left out.**

- Payment gateway, checkout, shipping and payment details.
- A real Revolucion inventory and prices.
- Real brand label art.
- Artifact code written by the community.
- Entries sealed to named keys (designed, not built).
- Rewards.
- Sound.
- The parked sticker sidebar and the step-in language.
- Any change to the lounge.
- A mobile app.

**Stubbed toward commerce.**

- Every cigar has one stable signature (CT5), so a later inventory row can join to it without touching the journal.
- The match engine returns suggestions as cigar record signatures (W1-16), and the cigar picker shows them from cigars people really recorded, labelled by source (W2-10).
- The picker panel's suggestion row has no price and no buy control (W1-07).
- The catalog importer exists and only dry-runs, until you say where the inventory is exported from (W2-23, D-31).
- What a reserve request would send, and to whom, is written down and not built (W2-31).
- `DOC/el-mercado.md` stays the standing statement until you change it.

---

## 13. Owner decisions

Each has a default, so nothing waits.

| Id | Decision | Default |
|---|---|---|
| D-1 | The default look | Daylight; the dim lounge kept as a second setting |
| D-2 | The word `cigar` doing two jobs | `cigar` is this smoke's cigar; its depth is the picker, which takes the `humidor` word; no tile renamed |
| D-3 | Where an entry's truth lives | A signed document in a slot on the entry tile; the old place read, never rewritten |
| D-4 | How an entry tile is named | Cigar slug, date and a short unique suffix, never renamed; the human title on the tile's `title` decoration; trait words and reserved pool words refused |
| D-5 | Where the journal tile lives in your hive | Top-level `cigar-journal`, one tile for both doors; the site reaches it by a doorway link; `/revolucion/journal` is not renamed and its parchment page is hidden first; the build never plants anything |
| D-6 | The hand on the sheet | Today's stack with Source Serif 4 italic behind it; a self-hosted script face later |
| D-7 | Bands | Unchanged from 2026-12-05 |
| D-8 | The old dark form and worker | Kept until the scene covers ratings, time and photos; then removed on your yes |
| D-9 | What ships | The journal's directories first (W1-31), the whole domain last (W3-15) |
| D-10 | View modes | Move the view mode service into the runtime so the minimal host has it; shared re-exports it. This is app code and needs a minimal-host deploy. |
| D-11 | Posting roads | Both: words by QR into your pool, and own-host publishing |
| D-12 | The guest-key branch | Merged locally for the build; its own pull request on your word |
| D-13 | QR enrolment and sub-hosting | Your "Yes, one-shot invite" of 2026-12-08 is the direction for enrolment. It is built in Track H when you release that track. Until then, first posters by request. |
| D-14 | How megabytes are counted | As the worker counts today: bytes uploaded per window; the first uploader of a blob pays, a later one pays nothing, and the host stores it once. Counting by size kept is not built and stays a Track H design. |
| D-15 | Phones | A narrow page on the published door |
| D-16 | Inventory and checkout | Left out; stubs only |
| D-17 | Pixi version | Every package already asks for the same version. The exact pin is prepared (W2-32) and applied only on your yes (OA-20). |
| D-18 | Where the journal's words live | The 14 shell catalogs, as recipe does, unless W0-09 shows only module registration reaches both doors |
| D-19 | A new entry's reach | Only me; posting is always a deliberate press |
| D-20 | Table names | `journal:entry`, `journal:setting`, `cigars:record`, and `journal:derived` for recomputable caches. `cigars:record`, not `cigar:record`: `cigars` was already a reserved scope (`cigars:catalog`), so a core older than the seed opens the same address, where `cigar:record` would fold to the tile address `cigar-record` (W0-03, ratified 2026-12-08) |
| D-21 | The dotted trait address | A real address once the tile is published, by the deep-names rule already built; nothing extra is created by this build |
| D-22 | The queen's prototype flag (`REV/decor/journal.queen.ts` 30-32) | Stays on until MS3 |
| D-23 | Pull request grain | One per stage (0A, 0B, 1A, 1B, 2, 3), opened from the integration branch with the per-package commits kept; the guest branch as its own request first. Every package is still its own branch. If you want one request per package, say so and they are opened in merge order. You merge, or say who does. |
| D-24 | Who gets the journal first | Your hive and the Revolucion door; then everyone on the package |
| D-25 | Starter lists | The 41 moment words and the 63 flavours ship; no brand list ships |
| D-26 | Go-ahead | Each outward act separately; none assumed |
| D-27 | The default layout | Your ruling: header centred, the small cigar to its left, smoke crossing the header, the sheet below, the page otherwise empty, every other object on a shelf until dragged out. The full desk with objects set out is shown beside it at MS1 for you to choose or keep as an arrangement. |
| D-28 | Which zone carries what | The journal under jwize.com; Revolucion's section wherever `/revolucion` is published today, confirmed by OP-1 |
| D-29 | `flavour` in the code against `flavors` planted in your hive | The hive's spelling wins; the code follows it; no tile is renamed |
| D-30 | Reaches | Three now: only me, a room circle, published. Sealed to named keys is deferred. |
| D-31 | Suggestions and inventory | Suggestions come only from cigars people recorded, labelled by source. No invented cigar is shown as stock. The importer dry-runs until you say where inventory is exported from. |
| D-32 | Track H rules | A guest keeps their own key. Their bytes are charged to the sponsor as used. Sponsorship goes two levels deep. 100 MB from the master host, 25 MB from a participant. Removal stops writes and keeps reads. It is free. |
| D-33 | Model and effort | The model this plan was written on, `claude-fable-5-2`, pinned on every call for every role unless you name another. Effort varies: highest for contracts, carve, stage, materials, smoke, the view-mode move, pilots and judges; lighter for moves and translations. |
| D-34 | Sound | None |
| D-35 | The old `journal:entries` records | Read only when you press to see them; never brought in automatically |
| D-36 | Adopting someone's journal | Takes the tile only, not their entries |
| D-37 | Where contact sheets go | Stored under the ignored `/.tmp/journal-harness/` and sent to you as files at each milestone |
| D-38 | Replacing a trait | By swapping the tile's code (jwize, 2026-12-09: "we should be able to replace traits by swapping the tile code"). The tile that fills a trait carries, in its `decor` settings document, the signature of the artifact module it runs. The scene loads the artifact for a trait from that signature first, and from the default artifact the package ships only when the tile names none. Swapping the signature swaps the artifact, settings and all; a new version is a new signature. Code runs only from signatures already admitted to your own bees pool (installed with a package or accepted through [code admission](code-admission.md)); an unknown signature fails closed to the default with a quiet notice, never runs. A signature is a reference, not code, so the settings rule that refuses a field carrying code still holds. Every artifact the journal ships is its own module with its own signature, and nothing imports another artifact. Applied at G1 (contract), W1-27 (scene), W1-31 (build) |
| D-39 | The header cigar and the central 60% | Exempt (jwize, 2026-12-11: "Exempt the header cigar"). V6 keeps the header and the sheet inside the middle 60% of the width; the cigar standing beside the header is held only to sitting immediately left of it, level with it, and not clipped. At 375 and 768 wide it lies outside the middle 60%, and that is right. Applied in V6 (section 7.8 and the art direction) and in the harness measure (scripts/journal-harness/composition.ts) |
| D-40 | Reuse | Anything and everything is reused (jwize, 2026-12-18: "we should use our artifacts in multiple places. If they are different we can make another. But the goal is reuse anything and everything. We should detail and break out new traits and units of work."). The same artifact stands in many places; a need that is genuinely different gets another artifact, as its own trait; nothing is a private copy of what an artifact already does. This is what his 2026-12-09 remark about the flavour wheel meant: the wheel is reused, not forbidden a second surface, so the wheel's fan of flavour tags stays. New traits and units of work are detailed in [journal-traits-and-units.md](journal-traits-and-units.md) |
| D-41 | Reuse units | All nineteen reuse units (W3-R01 to W3-R19 in [journal-traits-and-units.md](journal-traits-and-units.md)) are folded into Wave 3 (jwize, 2026-12-18: "Fold all 19 in"), with W3-R20 for the scene leftovers of Wave 2. The orchestrator's working answers to that document's open questions, standing until jwize says otherwise: tag, card, wax mark and band are traits with their own word and also plain parts; the room is Option A (seal box, tools tray, drawer, the stamp set out), which amends D-27; the contract grows to version 5 with seats, optional members only; one cigar size table at the trade's standard sizes; the flavour and humidor seals stay as the small way in |
| D-42 | In the journal you stay in the journal | jwize, 2026-12-20, after the live demo: "make sure that it stays in the mobile view it seems to pop into like some manage view it should only be viewing the application and using the journal this is Consumer facing so there's nothing that's unexpected when you're in the journal you're in the journal." Escape and the back gesture never drop to the hive's own tiles: they step back a level, and at the level the journal was entered at they stay, or return to the page that asked for the journal (a site, a room). The frame's way out is the one deliberate act that leaves. No shell tooling shows while the journal is up. |
| D-43 | A door opens on the desk | jwize, 2026-12-20, after the first look online showed only an empty wall ("doesn't seem that much works on the journal"), asked whether a visitor should get the desk rather than the wall: "Open the desk". The door's wall is no longer laid over the desk on arrival (`journal/door/door-landing.ts`, `wallFirst` left out on the live door); the desk's stamp opens the wall. A door still only reads: writing presses stay refused there. |
| D-44 | A visitor's desk is theirs for the visit | jwize, 2026-12-21, after clicking the seals at the public address and seeing nothing ("no interface is showing when I click the left side icons", "I don't even know how to add anything to the page as a journal entry"), answered the proposal with "Build it". | At a published door every writing press works on the visitor's own page for the visit: seals, the pen, the cigar picker, the stamp's card. Only a press that sends what was written somewhere else is refused (`JOURNAL_SENDING_PRESSES`, `journal/door/door-reads.ts`). A shell started read-only without the visitor mark still refuses every writing press. The door's bee wakes the passive bees for a visitor's desk (`loader:activate`, reason `journal-desk`, never `hive`, so no shell chrome shows, D-42). The visitor shell keeps its store in memory: a refresh starts a clean page and nothing reaches the publisher. Each piece says its name when the pointer or the focus is on it. |
| D-45 | The text editor is the whole screen, with a rail to add things and suggestions as you type; answers are plain rows | jwize, 2026-12-21: "when you go into the text editor it should be full screen and show some icons to the left to click to add things that the other interface might have recommended and intellisense to add those as well so the person who wants to live in there can smoothly do everything", "you click them to add items and you order them as you wish", "make the selectors normal row list items", and of the phone "everything too small". | While the pen is down the sheet is brought to fill the surface beside a rail at the leading edge (`fullSheet`, `decor/scene/writing/writing-desk.ts`), its hand never under the smallest text. The rail (`decor/scene/writing/writing-aids.ts`) stands one button for each thing on the stage that tells the page something, with the artifact's own small picture (`DecorArtifact.glyph`, optional; a seal's is its device) and its word: a press goes to that part's line, opening it where the caret is. Rows under the line being written offer the part's answers, the parts a line could open with, and on the first line the cigars; a press or Tab writes one. The arrows at the rail's foot and Alt with an arrow move the caret's line; Done puts the pen down. Everything only writes words into the box: the words stay the entry. The picker's answers are rows of a list (`PICKER_ROWS_CSS`), which relaxes D-37's handled look for answers only. |
| D-46 | On a phone what waits lies in named cells: five to a row, each thing as large as its cell with its short name under it; the pen and the stamp flank a smaller sheet | jwize, 2026-12-21: "make the phone desk pieces bigger and labeled" | A thing is tagged by the part it writes, else its `shortKey` word, else its label (`narrow/narrow-plan.ts` `nameTall`, `reach/reach-sheet.ts`). |
| D-47 | On a phone the scattered desk is gone. Two tabs. Journal: the entry as large text to read (Page), a launcher four across (Icons), or everything to tick down one scroll (List). Community: everyone's entries, or an interview chat. The tab, and which of the two Community shows, are sticky | jwize, 2026-12-23: "we need to always be in the full view of the journal or in the icon view or the List view"; "chat and community are sticky"; "there's only so much room on a phone" | `decor/scene/pages/`, laid by `seams/pages.ts` where `isNarrow`. The words stay the entry; every way of adding writes them as the desk does. The chat needs no model and uses the participant's own where one is set up. An artifact's `glyph` is its icon. A wide screen keeps the 3D desk. |
| D-48 | On a phone the page and the buttons are never up together: the page takes the full width, the icons are their own full screen, and while the page is written on there is only a bar over it (move a line, Done) with the answers offered as they are typed. No pen is down until the words are pressed. D-45's rail of icons stays on wide surfaces only | jwize, 2026-12-23: "The journal buttons have to be full screen and their mutually exclusive of the Cigar Journal when opened"; "it shouldn't automatically be typing until you click something" | `decor/scene/pages/` |
| D-49 | The pages of D-47 and D-48 are the journal on every surface, a computer's too: the same views in one column, the icons six across. The 3D desk stands whole under them and is not shown; its code and its specs are kept (`characterisation/desk-seen.test.ts`) | jwize, 2026-12-23, asked what a computer should show: "New pages everywhere" | `decor/scene/seams/pages.ts` `wanted` |
| D-50 | Back uncovers the screen before it and never rebuilds it; a picker asks its question, stands in the middle, and an answer pressed again comes off | jwize, 2026-12-23: "when you click back it should never reload just show the previous screen instantly with the save iff any changes are made"; "also before I remember you couldn't toggle things off from within there cigar property pages" | The level under a deeper one is kept (`journal-scene.drone.ts` `#kept`), hidden and inert, its stage resting. `kit/picker-panel` `unchose` |
| D-51 | The first thing kept makes an entry of its own, and the journal has a list of them (My entries: open, new, remove with undo). A visitor's entries are held on their device | jwize, 2026-12-23: "Make sure saving and managing journals works." Amends D-44, whose desk was lost on a refresh | `journal/entry/entry-open.ts` says which entry a journal has open; `seams/entries.ts` lists and looks after them; A visitor's are never written into the tree, where a published site stands as a preview and nothing commits: `journal/entry/visitor-desk.ts` lays them over it, and `journal/entry/visitor-entries.ts` holds them in the browser's own database. Nothing leaves the device by it. Removing a posted entry takes it back first |
| D-52 | A visitor may send an entry to the site they wrote it on. It waits, sealed, until the site's owner publishes it or not, in a Waiting view of their own Community tab | jwize, 2026-12-23: "make sure that this saves to your own domain or a preview for the hosts domain basically a list of not yet approved cigar items that the owner can look at in the viewer and publish from their backend"; then "Build it" | `journal/desk/`. Off until the owner presses "Take entries from visitors", and for 31 days at most (the host's rule for an open entry pool). The owner's signed index names the pool under `journal:desk`, code and all, so anyone may post and anyone may list; each entry is therefore sealed to the owner's own keys, and its public name and title say nothing. The meaning is `journal:waiting`, never `journal:entry` (nothing that reads entries draws one) nor `journal:sealed` (W2-30's). A key drawn for each entry is held with it on the visitor's device: only it can change the entry or take it back, and removing an entry takes it back first. Words, answers and marks travel; pictures do not. Publishing keeps the entry as a tile under its writer's own signature, lights and publishes it, then takes it off the list; declining only takes it off. No change to the host's worker. Limits: 256 entries, 4096 bytes each |
| D-53 | The journal is one strip of pages, swiped left and right. The first is where an entry is added, by Chat or by App (the two tabs at the top); then each entry on its own torn scroll, handwritten, its titles in their inks and each title on the line of its answers. My entries or All entries is chosen at the foot. Choices are lines, never capsules | jwize, 2026-12-23: "what happened to our colored labels and handwritten text adn side scroll illustration."; "the items should be list title on the left otherwise it takes two lines"; "you should be able to view other entries in the gallery by left and right swiping"; "Not the stupid capsules it should say on one line add a new journal entry and on the next line it should say use the application"; "there should be a filter for your own or all somewhere on the screen" | Amends D-47, D-48, D-49 and D-51: the List view, the Community tab and the separate list of entries are gone. `decor/scene/pages/`. The torn edge is the scroll artifact's own (`kit/parts/torn-edge.ts`). On a hive no host is asked for its entries until the reader leaves the first page. The waiting entries of D-52 are the third choice at the foot, for the owner only. The wall, with its sources, Hide and flavour filter, opens by its word, `journal wall`. A page that lay on the journal's own tile is made an entry before another is opened, so it stays in the list |
| D-54 | One live 3D cigar stands over the journal's pages and is the cigar of the entry in sight. Everything the entry tells changes it, at once: the wrapper its leaf, the vitola its shape, the brand its band, the cut its head, the burn its burn line, the light its char, the draw and the strength its smoke and ember, the minutes how far it has burned, the flavours the colours in its smoke, the moment the light it sits in, the marks its gilt; a drink stands beside it | jwize, 2026-12-23: "it should show the cigar cuz each attribute explained the experience. So there should be a 3D representation. You can use the same cigar as we already have but it has to be taking on the attributes of the person's experience Dynamically" | The same cigar artifact as the room's (D-40), told through the one entry in progress it already reads (`DecorScene.draft`). Which answer does what is data beside the artifact, never code. It stays while the strip is swiped and becomes the next entry's cigar; with nothing told it is the plain cigar |
| D-55 | A smoke can be told in thirds (first, second, final), and video or audio can be added to the whole smoke or to one third. Splitting is optional: an entry not split stays as it is. Nothing plays until it is pressed | jwize, 2026-12-24: "also some people like to split the experience into thirds and add videos or audio." | Designed 2026-12-24, built after D-56 and D-57. A third is a heading line in the entry's own words, so an entry that is not split keeps its bytes and older readers still open one that is; a clip is one new optional field naming a small signed record. No clip leaves the device before its entry is published, and where, when and on what it was made is taken out first. A visitor's clips stay on their device. |
| D-56 | Each kind of burn is its own, crisp and ragged as a real one is, never a smooth wave; no two entries burn alike, and one entry always burns the same. When a burn is chosen it is fine-tuned on a ruler of its own, and the cigar changes as it is moved | jwize, 2026-12-24: "the burns need to have variances and be more rigid. It can be dynamic can be fine tuned to serve the type of burn when choosing the burns." | The stops of each answer are data (`journal/choices/choice-tuning.json`). An entry keeps the answer and its stop, so counting by kind stays true. Built 2026-12-24: 18 stops across the five kinds, the same teeth growing and shrinking along a ruler, seeded from the second the entry was begun. |
| D-57 | The cigar stands at the top of the pages, and a press on it opens the whole surface as its close-up: the cigar large, with everything the entry prefers and tells, and its story | jwize, 2026-12-24: "ultimately the cigar can show at the top but maybe if you click we can join the full close up view based on all the preferences and story." | The same stage grows, never a second one. What was told is read part by part, the cigar turning to where it shows. D-55's thirds will join it. Built 2026-12-24 as a first version (the cigar turning to each part beside a strip of paper). Its layout gives way to the journal screen (D-59); the stage, the places and the journey stay. |
| D-58 | Natural imagery and illustration, true to the cigar trade and its culture and exact down to the veins of a leaf, first of all in the choosers and in the places where what was told gathers | jwize, 2026-12-24: "figure out how we can add natural imagery and illustration to really improve the elegancy and depth attention to detail Attention to detail right down to the veins in the leaves but all around the cigar industry and the real culture of it [...] especially these choosers accumulators of it information that should really look incredibly thoughtful in the cigar industry" | The cigar and the other artifacts stay and may all be improved, and the pictures are alive as the cigar is: drawn from what was told, changing at once (jwize, 2026-12-24: "we still need the cigar and other artifacts although everything subject to improvement we want the same dynamic concepts."). In design, with sample screens for jwize to see before it is built. Choosers stay rows (2026-12-21: "make the selectors normal row list items"); no words are drawn into a picture; nothing is fetched from anyone else's host. Designed 2026-12-24: one clean sheet under one window light, every answer drawn as the thing itself, true to size, from data rows; rows show shipped stills and the chosen one is drawn live from the entry's seed. Samples shown to jwize; building in waves. |
| D-59 | The full-screen view of an entry (D-57) is THE JOURNAL SCREEN, the most precise and professional piece in the project: where entries are read, interpreted and experienced. The whole surface is used as one clean composition, and everything else in the journal is shaped to serve it | jwize, 2026-12-24: "The journal screen is the full screen view of what you created and must be the most precise and professional piece in the project this is where we read and interpret, exprience the journals. Everything about this experience tailored to this view", and "maximum use of space and clean" | Nothing covers the cigar, no frame inside a frame, no idle ornament. What it interprets comes only from what was told. Designed 2026-12-24 with measured boxes for 390x844 and 1440x900: the cigar is the page's own timeline, foot first; the rollers, the torn sheet and the second scroll go; the ways out share one line at the foot. |
| D-60 | The wrapper is photo perfect: beside a photograph of a real cigar, at the same size, it holds. Wrappers are divided as burns are, into kinds with their own stops | jwize, 2026-12-24: "it can be divided in the same way we divided the other the concept is okay but requires real world photo-perfect cigar wrapper or it just makes it feel generic." | "Divided" is read as kinds with stops, and as thirds on the journal screen. Made from a photograph of real leaf (jwize, asked: "Use a free one"): StockSnap `Y2G1QVUJXE`, "Cigar Box", CC0, bare leaf only, no brand's band; better photographs replace it by swapping files. No photograph is taken from anyone without a clear right to it. The leaf is grown in code for each of nine kinds and takes its grain from that photograph; 28 leaves with their stops. A stop that differs only in colour and sheen is its kind's leaf with other numbers. |
| D-61 | The chat is the interview every app has, the business card's too ([interview.md](interview.md)). It opens on the five things most often done here, then "List all options", which shows every option there is, one to a line. Anything on a line may be typed instead | jwize, 2026-12-24: "all should have this simple access to interview data inputs for apps including both these"; "remember the app should always offer the five common things it can do in the chat including list all options which show up (one per line) as clickable starting points. And of course just like any other AI chat you can just use the chat to do everything" | Amends D-53, whose chat was the journal's alone. The shared part is `hypercomb-essentials/src/interview/`; it knows no app. The journal gives it its options, its questions and its look (`decor/scene/pages/`). The first five that apply: a new entry, the open one, my entries, everyone's, the app, then a photo and the flavour wheel. The full list adds the page, the pen, the owner's waiting entries, and each thing in the room by its name. An option counts only when the whole of what is typed names it: its line, its tab, the thing's name, or another way of saying it (the `.ways` words, a few for each line in every language). Anything more is an answer or the story, and while something is asked a thing's bare name is an answer. Where a model reads the journal it may also say which option a free sentence asks for ("add a photo please"): that is done as if its line were pressed, and nothing of the sentence is written. Over the box the journal says who reads, with Stop beside it; Stop is kept, and "Let AI read what I type" under "List all options" turns it back. A line on offer typed in its own words is pressed, and is not sent. The model is told the question last asked and asks none of its own. A name on the page is never replaced by what a model heard. What a line adds goes on the entry on the page, and so do the words typed after it. "Something else" leaves the questions for the options and stays with the same entry; when everything has been asked they come back by themselves, with the page to read first |
| D-62 | Under the timeline the journal screen has a moment bar: one row of small marks holding only what is in range of the place scrubbed to (a note, a voice note, a video, a picture). It fills and empties as the rail is scrubbed, and a press opens the thing where it is: a note is read in the text, a voice note plays in the bar with the cigar still in view, a video or a picture stands over the top viewport and hands it back when closed. Each tick on the rail wears a small mark for every kind kept there, and the plus adds a note, a voice note, a video or a picture to the moment in view | jwize, 2026-12-27: "That way we can scrub and view more condensed journals" | In range is the moment and 4% of the smoke either side (the rail's own snap); inside a told third it is everything in that third; at rest it is everything, grouped by moment. On a phone it is one row that moves sideways, never two. Kinds, their order, their marks and what a press does are data (`decor/scene/pages/screen/screen-bar.json`); the bar is `screen-bar.ts` with `screen-bar-items.ts` and `screen-bar-sheet.ts`, mounted by `journal-screen.ts`; clips are shown by `decor/scene/pages/clips/clips-shown.ts` and kept through `decor/scene/seams/setting.ts` `keepsClips`. Nothing plays until it is pressed. After review (2026-12-27): on a low surface (a phone on its side) the bar lies in the strip beside the rail and takes no line from the page; what covers the viewport has a press that makes it larger, over the whole surface, and smaller again; closing it silences only the clip it held, and whatever plays in the bar stops when the bar goes out of sight; a moment that keeps only a clip has no heading in the text, its tick and the bar are where it is seen; a tick left out for want of room has its kinds worn by the tick before it; the clips of an entry are let go when another entry is read; at rest the whole smoke's own lead the row unnamed, so the row starts with something to press at any text size. Left out of this pass, and to be ruled on before anything with the writer on is published: (1) ~~a picture belongs to the whole smoke only, the document has no place for one at a moment~~ (ruled and built 2026-12-28, D-63); (2) the entry document is strict, so a build that does not know `clips` refuses an entry that has one (`screen-bar.json` `takes` ships the reader without the writer); (3) recording is blocked on the published site by its Permissions-Policy, where the sheet offers choosing a file only, and recording has not been tried on a real phone; (4) backup and sharing do not follow a clip record to its media, so a clip may be on one device only. Also not in this pass: the bar in the opened cigar layer, captions or a transcript, moving a clip to another moment. |
| D-63 | A picture can be kept at a moment of the smoke. It is added from the rail's plus exactly as a voice note or a video is, it is kept at the place scrubbed to, the moment bar shows its own small picture while that place is in range, its tick wears the square, and a press opens it large over the top viewport and hands the viewport back when closed. With no place in view the same press keeps it for the whole smoke | jwize, 2026-12-27, shown the moment bar and told that photos at a moment were missing: "Build photos" | A picture is a CLIP: one more kind of the signed clip record (`journal/clips/clip-record.ts`), `{"journal-clip":1,"type":"image/webp","bytes":N,"media":"<sig>","still":"<sig>"}`, named under `clips[place]` of the entry's document as a voice note is (`whole` at rest). It has no length: `seconds` is left out of an image record and refused if present; `still` is its small copy. A video's and a voice note's records keep their exact bytes and signatures. Rejected: a line of hex in the words, a new field in the document, bare picture signatures in `clips[place]`. The plus's Picture opens the clips' own sheet (`decor/scene/pages/clips/clips-take.ts`), which opens the device's own chooser within the same press (`accept="image/*"`, no `capture`, so a phone offers its library or its camera). The photo frame's chooser is not lent and the plus no longer goes there (`scene.choosePicture` is still implemented by nothing). What is kept is never the file as it came. It is drawn again on a canvas (`clips-picture.ts`, through the kit's `redrawPicture`): long edge at most 2048, WebP where the browser writes it (else JPEG; PNG only where a pixel is see-through), turned the way the camera said, and with where and when it was made gone; a small copy of 480 is drawn from that for the bar. A file that cannot be drawn again is refused. The numbers are data (`journal/clips/clips.json` `picture`). A picture counts against the entry's 8 clips with its videos and voice notes. The bar and the tick needed no code, only data (`screen-bar.json`: `kinds.picture.placed`, `tells.clips.picture`). Large, the picture is the clip's own element, so "Take it off" and "Undo" come with it, and it can be made larger over the whole surface. Sharing: a picture's media goes in the row's closure, as a flat photograph's does, so a room share carries it and "Videos and voice notes are not sent to a room" stays true; one this device does not hold whole is said to have stayed behind. A picture larger than a publish carries (8 MiB after it is drawn again) is refused when it is chosen. Older data: nothing is migrated and nothing deleted. The flat `photos` of an entry are read and shown as before and never rewritten as records. A build without this change shows an image record as a clip that could not be reached. Walked 2026-12-28 in the dev shell at 390x844 with touch, on a copied profile: a 4032x3024 JPEG carrying GPS and camera tags was kept as a 2048x1536 WebP with no such tags and a 480x360 small copy, each named by its own hash; it was still at its moment in a new browser session; the same at rest, with a photograph the camera had turned kept upright. Also walked by keyboard alone, with text at 200%, and in Arabic. Three things that walk found were put right: the sheet now reads from the right where the screen does; the bar's small picture is never taller than its press; and a file the entry already names at another moment (the same file is the same clip, and the entry keeps one clip at one place) is answered with "That one is already in this entry. Choose another." where it used to say "It is not in your entry yet." with a "Try again" that could never be a yes. Not done, and to be ruled on with D-62's (2) to (4) before anything with the writer on is published: not tried on a real phone (whether iOS hands a JPEG for a HEIC is unknown); a real publish of an entry with a picture was not made (the offer is specified with stand-in stores); whether any published build already reads clip records was not checked; a picture cannot be moved to another moment. To know: a cover that was opened before its clip's record was read is given up and opened again as what the record turned out to be, which for a video starts it as a press would. |
| D-64 | Each thing a moment of the smoke tells (its burn, its draw, its strength, its flavour, or anything else written under its heading) is an item of the moment bar with an icon of its own. It is shown only while its moment is in range of the place scrubbed to; at rest the row holds only what is kept (ruled 2026-12-29, below). Its tick wears one lozenge for everything told there, on the tick itself. A press takes the text to that line and highlights it, as a note's press does. The whole smoke's own answers are not items | jwize, 2026-12-28: "When you scrub the timeline You should put icons underneath for each of the items that was updated if it's something that you can view that way you can kind of keep track in the timeline of what somebody said most likely it will be somebody said something about the experience but it could be consistency of the burn or something else like that." | This supersedes D-62's "holding only what is in range of the place scrubbed to (a note, a voice note, a video, a picture)": what a moment TELLS is in the row beside what it keeps. "Updated" is read as "said at that moment": everything a moment tells is shown, not only what differs from what stood before, so the bar never disagrees with the text. The bar is therefore on for any entry whose moments tell anything, and on a phone takes its 44 px from the page for entries that kept no note or clip. What a thing wears is data (`decor/scene/pages/screen/screen-bar.json` `things`: rank, mark and glyph by the thing's name; `kinds.told` is the one fallback, for a thing the json does not name, since free text under a heading can tell any part). The four the json names are what a moment is asked (`journal/thirds/thirds.json` `changes`), in the journey's order, each drawn as the journal's own device for it in a 20 by 20 box: the burn a flame, the draw two wisps of smoke, the strength three rising bars, the flavour the wheel (the leaf is the wrapper's picture and is not lent). Inside a moment's run what is kept leads (note, voice note, video, picture) and what is told follows (burn, draw, strength, flavour, then anything else as written), so many properties never crowd out the notes and clips. A tick wears ONE lozenge however many things are told at its moments. Telling one property apart on the tick is a json edit (`things.<name>.mark`), not shipped. An item is named by its line's own title and says its answers ("Burn, 25 min: A little wavy"), and the slider says what a place holds the same way ("25 min: Note, Voice note, Burn, Flavour"). The press is a note's (`opens: words`): the step is the line's own (`thirdRowKey`), the timeline goes to its moment, the viewport closes in on it; in one column the page goes at once to that line in its moment's block and stays there, where a note's press still goes to the head of the page. A press on an item that is already the one read (the reader scrolled or scrubbed away) puts its place and its line back, which a note's press now does too. On the entry being written the press opens no picker. Built in `screen-bar-items.ts` (`screenBarWears`, `screenBarTickMarks`), `screen-bar.ts` (`drawBarMarks`) and `journal-screen.ts`. After review (2026-12-29), eleven findings, all put right: (1) AT REST THE ROW HOLDS ONLY WHAT IS KEPT. Measured at 390 px on a smoke told every five minutes with four things each: with what each moment tells among them, the voice note at 30 min and the picture at 45 min were 1,728 and 2,703 px along the row. The review first put everything kept before everything told at rest and left the choice open; RULED by jwize, 2026-12-29, asked "At rest, should a moment's answers stay in the row, or appear only while scrubbing?": "Only while scrubbing". A moment's answers are items only at a place; at rest the row holds only what is kept (`screenBarAtRest`: every note, voice note, video and picture, the whole smoke's then each moment's in the order smoked), exactly as it was before a moment's answers were items. At a place a moment's run is whole, kept then told. The ticks still wear the lozenge at rest, so the rail says where there is something to scrub to. The bar is still on for an entry whose moments tell answers and keep nothing: its row is empty at rest, in the same room, and fills as the reader scrubs, so no line of text moves. A press on a thing told puts the timeline on its moment, where it stays in the row, marked as the moment in view's. (2) The lozenge SITS ON THE TICK, where the tick crosses the rail's line (`seated` in the json; 8 px, `sizes.seat`), and is no part of the marks over the tick: those are exactly as wide and as high as before, so no tick's marks reach a neighbour they did not reach before, the lozenge has the same seat on every tick, and at one pixel to the unit it is read as a lozenge with the tick through it where at 6 px over the tick it was read as a dot. (3) The burn's flame was drawn again with a second tongue and a notch that one pixel to the unit still shows; it had been read as a water drop there. (4) A thing with no picture of its own (free text can tell any part) wears the fallback mark and has its line's title written beside it ("Pairing", "Aroma"), at most as wide as a clip that plays, so two of them at one moment are told apart by eye. (5) One thing told twice under a heading is one item that says every answer given for it there; it said the first line's and its press went to the last line. (6) A press on a thing told, or on a note, gives up what stands over the viewport, as every other press of the bar does; it used to close a video only when the place had to move for it. (7) After such a press the row comes to the pressed item, which is the last of a long run and had been left past the row's end with the keys on it. (8) Words: the row is "Notes, clips and answers: {where}" (was "Notes and clips"), and the kind of what a moment tells has a word of its own, "Answer" (`journal.screen.bar.told`), for a line with no title; that was "Changed here", which is only true of an answer that differs from the one before. One sentence reworded and one word added, in the 14 languages. Not in this pass: lighting the icon of the line being read; unfolding answers inside the bar; pictures for things beyond the four; the two lines of one thing told twice are still two lines of the text that share one step, and one of them is marked. Looked at 2026-12-29 at 390x844 with touch in both inks, the screen's own code mounted alone on a blank page with a made-up entry (no hive, no shell, a stand-in for the clip's element): the four pictures and the lozenge are told apart in the row and over the ticks, and a press on the burn's icon left its line gilt and in sight. Looked at again after the review the same way, at 390x844 at three pixels and at one pixel to the unit, and at 1440x900 at one: the lozenges on the ticks, the flame, the row at rest and at 25 min, and a title beside the fallback mark. Not walked in the dev shell, by keyboard alone, at 200% text, in a language read from the right, or on a real phone. |

---

## 14. Outward acts

None of these is done without your go-ahead. Everything in Waves 0 to 3 is local.

| Id | Act |
|---|---|
| OA-1 | Push and open the pull request for `claude/3d-cigar-ash-smoke-744990`, the base everything descends from. DONE 2026-12-08 on your word: pull request 282. Merging it is OA-6. |
| OA-2 | Push, open or merge the guest-key branch |
| OA-3 | OP-1: read your hive through the bridge. It would show whether the journal tile exists, where, with which children and spellings, where `/revolucion` is published, and whether the moment words are planted. It drives your tab. |
| OA-4 | OP-2: GET probes of your hosts. They would show which worker deploy is live and whether open pools return their members. |
| OA-5 | Push stage branches and open pull requests |
| OA-6 | Merge pull requests into development |
| OA-7 | Download a font |
| OA-8 | Deploy the web shell or the minimal host. W1-18 makes a minimal-host deploy necessary for any door to open the journal; it moves the pinned bootstrap, so the entrance pins are followed up in the same act, as #277 followed #276. |
| OA-9 | Deploy the worker: staged at 0%, tested by header, then promoted |
| OA-10 | Publish a package revision |
| OA-11 | Plant or change any tile or mark in your hive, including lighting the journal's kinds so your Publish carries them |
| OA-12 | Run any Revolucion build script |
| OA-13 | Your Share and Publish |
| OA-14 | Open an entry pool and show its QR to real people |
| OA-15 | Operator acts on a host: grants, listing the journal's pool, friends |
| OA-16 | Offer a list, a catalog or an event to a host |
| OA-17 | Restart a relay, or change DNS or routes |
| OA-18 | Turn off the queen's prototype flag in a shipped revision |
| OA-19 | Any Track H deploy |
| OA-20 | Apply the Pixi pin: it needs an install and changes what every later deploy ships |

**Before OA-9.** Your notes record that the guest listing, carry pickup and entry pools live on specific work, and that a deploy from a tree without it takes them off live or breaks the jwize.com apex. So:

- Deploy from a clean worktree at the merged commit, and check that it contains the guest branch, commit 702f85d42, #208, #191 and PR 218.
- Diff the worker's toml and `public/content/manifest.json` against what is live.
- Run the cold-load audit.
- After promoting, run the three apex checks from your note on the jwize.com apex.

**Before OA-10.** Publish from a clean worktree with `HYPERCOMB_RELAY_CONTENT_DIR` set, or the ship lands where nothing serves it. Publish under both channels, `essentials` and `debugger`, because managed doors install the second. Check `origin/development..development` for your own unpushed commits. Get a 200 on the root before the announce. Read the pool head after the ship.

**Before OA-14.** A page has one pool. Open the journal's pool on the journal's own page, not on the Revolucion page, whose recipe pool still holds an entry that was never brought home. Bring that entry home first.

---

## 15. Risks and how each is contained

| Risk | Containment |
|---|---|
| Smoke does not read on a light ground | A measured line (V7), a pilot before any other artifact, and a darker backdrop strip behind the plume as the fallback |
| The 3D library is a beta and must run without eval | The kit is the only place that touches it; features are detected; every preset has a plain fallback; BUILD runs from the first day |
| A 3D change works on dev and is blank on the web shell or a door | Every fixture is captured on both the evaluating and the no-eval Pixi builds, and on a fixture without the float colour buffer (CT10) |
| A deploy reinstalls without a lockfile and picks up a different Pixi | The pin is prepared (W2-32) and applied on your yes (OA-20); features are detected, never assumed |
| A second WebGL context is lost or refused | Recovery in the stage (W1-01); wall cards are stills; the flat journal always works |
| One machine cannot run a hundred dev shells or measure frames under load | Most packages never start a shell; six shells at most; frame time measured only in the Integrator's serialized bench lane on the real GPU |
| The suite is already red somewhere | The failing baseline is recorded at G0 and the gate is "no new failure" |
| The artifact contract churns under parallel work | Freeze at G0; one revision at G1 after four pilots; then steward-only |
| Two packages edit one file | Exclusive paths, the OWN gate, stewards for hot files, fixed seam files, roles and anchors instead of edits to a setting, registration instead of edits to the seals or the trait list |
| The words lane backs up | It is serialized on purpose and budgeted: fragments per package, one assembly per stage |
| Generated barrels conflict | Only the Integrator regenerates them; no package claims a line of them |
| Existing words are lost in the move | Characterisation specs before the carve; read the old place forever; write forward only |
| Two people's entries share one molecule and one note list | Entry names carry a unique suffix (D-4), with a spec |
| A private entry is confirmed by hashing a guess | A salt in every entry (CT3) |
| Every hive loads the journal's code at startup once it ships | The scene sleeps until its view is entered; artifacts load on demand; a spec on the startup barrel |
| The domain is excluded, so nothing ships | Shadow build from Wave 0; scoped un-exclusion at the end of Wave 1; the remainder and the rehearsal never cut |
| Atomizing the domain trips the registration ratchet | Debt paid in W0-14 with named bees; one drone per directory from the start |
| Words reach only one door | W0-09 proves the route before any package writes a string |
| A module needs a core the shell does not have | No new core export; seeds are data; core is rebuilt in each worktree after a seed |
| The journal cannot open at a door | View modes move into the runtime (W1-18); the minimal-host deploy is named (OA-8); until then the plan says plainly it opens only in a hive |
| A new decoration kind arrives dark and the scene silently falls back to hexagons | Each bee seeds its own kind; W1-27 proves it on a hive with an on-list; lighting is part of OA-11 |
| A worker deploy from the wrong tree takes live features away or breaks the apex | The preconditions before OA-9 |
| A revision published from a worktree lands where nothing serves it, or reaches only one channel | The preconditions before OA-10 |
| Phone posts are dropped thirty days after the pool closes | `bring` in W1-08, proven in the loop spec |
| Opening the journal's pool recycles the recipe pool | The preconditions before OA-14 |
| Strangers' words appear on your zone | Sources can be switched off and rows hidden (W1-10) |
| A wall that reads zero on the first day | Counts only above zero; an invitation when empty |
| A script writes to your live hive | The do-not-run list in every prompt; fixtures only; fresh browser profile; ports above 4250 |
| Another session is in the same files | `/claim`, worktrees, and small single-file packages for shared files outside the domain |
| Squash merges make stacked branches look dirty | One request per stage; each stage branch merges development into itself before it is opened; never a rebase |
| A journal outgrows 64 posts | W2-25, with one steward for the shared pools file; the wall's specs read the bounds from constants |
| Phone posts carry no picture and little text | Said plainly on the phone page; pictures need storage |
| Someone posts what they meant to keep | "Only me" by default, a card before posting, and a spec that private entries never reach the wall |
| A circle that is not secret | The room circle uses the room secret, proven on the fixture hosts; nothing claims secrecy from a group signature |
| Judges disagree, or drift toward easy passes | Numbers where a number is possible; two judges and a third on a split; thresholds frozen at G1 |
| An agent stalls or runs the wrong model | Pinned model and authorisation paragraph in every prompt; two failures return the package to its steward |

---

## 16. Review and integration

**Branches.** One branch and one worktree per package, cut from `journal/integration` at the stage's start. The Integrator alone merges, in dependency order, with merge commits, and regenerates the barrels after each merge. After each merge the INT gate runs; a red INT reverts that merge and returns the package. At the end of each stage the Words steward assembles that stage's fragments, and the Integrator tags the stage.

**Pull requests.** On your word, the base branch goes first (OA-1), then the guest branch as its own request (OA-2). Then one request per stage, in order, each a branch cut at that stage's tag with every package's commits kept so a reviewer can read them one at a time. Before a stage's request is opened, development is merged into it, never rebased, so it shows only its own stage. The next stage is opened only after the previous one is merged. You merge, or say who does.

**Quality, in four layers, before anything is shown to you.**

1. The builder's own gates.
2. A reviewer who did not build it.
3. For anything visible, two judges on capture-lane stills and bench-lane numbers.
4. The Integrator's run of the whole script on a fixture hive, in the real-GPU browser pane.

**What reaches you.** At MS1, MS2 and MS3 you get a contact sheet as files with before and after side by side, the script steps that now pass, the list of outward acts that are ready, and any decision whose default was not enough. At MS1 you also get the two layout variants of D-27 to choose between.
