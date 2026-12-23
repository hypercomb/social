# Journal shadow build report (W0-13)

Written 2026-12-08 for jwize and the build's orchestrator, by the Build steward's seat in Wave 0, Stage 0A of `cigar-journal-master-plan.md`, and revised the same day after review (round 1: the patch changed and runs F1 to F10 were added; round 2: two permitted ways onto the shadow worktree were tried and neither opened it, runs G1 to G3 were added, and one deliverable is still open, stated below). It answers the three questions package W0-13 was given and records every command and outcome. Nothing was pushed, published or sent anywhere.

## 1. The result

**BUILD is green with the whole `revolucionstyle.com` domain in the package.** Removing the exclusion and changing nothing else gives a package that builds, closes, and carries every import it names:

| | Domain excluded (today) | Domain included |
|---|---|---|
| Layers | 109 | 116 |
| Bees | 373 | 379 |
| Dependencies | 1042 | 1047 |
| TypeScript the package hosts | 1304 files in 49 atoms | 1325 files in 50 atoms |
| Transfer pack | 1524 files, 18.4 MB, 5.2 MB gzip | 1542 files, 18.7 MB, 5.3 MB gzip |
| Closure check | OK | OK |

The three answers, each argued below:

1. **Can the filter include some directories of an excluded domain and leave others out?** Not as written: the list is matched against a top-level folder name only, and a path below a domain in it is ignored without a word. A small change, all inside `build-module.ts`, makes it a list of paths, and makes the build refuse a left-out file that rides inside a unit that is kept. With that change the scoped build planned for W1-31 is green.
2. **Does the build require the domain in `atomized-roots.json`?** No. The domain builds green outside the list. But the loading the plan describes (an artifact's code loads only when its drone asks) happens only under an atomized root. A path below a domain is accepted as a root by both the build and the ratchets.
3. **What in the domain's present code breaks the atomized ratchets?** One ratchet line moves (`lounge/lounge.queen.ts` leaves the frozen list, and the list has to lose that line). The build stays green. The real break is silent: three services that register themselves become lazy atoms nothing imports, so they would never register.

**The branch holds the rehearsal (2026-12-08).** The agents could not write to the shadow worktree (a harness guard ties a session to its own worktree), so the orchestrator applied the patch from its own session, with the same checks the landing script makes (branch, clean tree, patch hash, ignored scratch), and ran the build and the two guards there:

```
commit:   e33b2ceadf467022e079558c9891e31d2abc137d
build:    exit 0  [build-module] closure OK — 116 layers, 379 bees, 1047 deps, no dangling refs [build-module] root signature: 68c7897349077b6706cc78803a4ed0b939162a0aee31af81321652b62bb8dbcb
specs:    source-filters exit 0 (Tests 12 passed (12)), atomized ratchets exit 0 (Tests 2 passed | 73 skipped (75))
status:   0 uncommitted path(s)
```

The root is the shadow worktree's own (not `6c469ca86ff8…`, finding 2). It is unpublished and stays in that worktree: `copy-content` reported `host:packages — 0 published`. The branch is never merged and never pushed.

## 2. Where and how it was run

**The commit.** `4de16aee048f1d33578a1b521878dac28a16a120`, which is both `journal/integration` and `journal/shadow-build` at the time of writing.

**Two places.**

- **The shadow worktree**, `C:/Projects/hypercomb/social/src/.claude/worktrees/journal-shadow-build/src`. The untouched tree was built here once, as the baseline, before the refusal. Its tracked files are unchanged (`git status --short` is empty). It holds only ignored build output: `hypercomb-core/dist/`, `hypercomb-essentials/dist/`, `dist-lib/`, `.build-cache.json`, 119 generated `index.ts` and `*-keys.ts` files, `hypercomb-web/public/content/` and `hypercomb-relay/content/`.
- **The scratch mirror**, `C:/Projects/hypercomb/social/src/.claude/worktrees/subdomain-minimal-debug-9544be/.tmp/W0-13/tree/src`. It is `git archive 4de16aee0` of `src/` (without `inspired-by-humans-org`, `test-results`, `shared-public` and the pictures under `scripts/`) plus `tsconfig.base.json` and `AGENTS.md`, 196 MB. Every experiment that edits a file was run here. `.tmp/` is ignored (`.gitignore:37`).

**The mirror stands for the shadow worktree.** `build-module.ts`, `atomized-roots.json` and `tsup.config.ts` were compared byte for byte, and the domain's file list matches `git ls-files` in the shadow worktree. The two baseline builds emit the same files except five: the three `nostr-tools` vendor atoms, and the root layer and the transfer pack that follow from them. The three atoms differ only in esbuild's path comments (finding 2 in section 6). Every byte made from essentials source is identical.

**Environment.** Node v24.14.1, npm 11.11.0. Neither place has a `node_modules`; Node finds the shared install by walking up.

### Commands and outcomes

In the shadow worktree, from its `src/`, on the untouched tree:

| # | Command | Outcome |
|---|---|---|
| S1 | `npm run build:core` | Green. `dist/index.js` 496.74 KB. |
| S2 | `npm --prefix hypercomb-essentials run build` | **Red.** `[prepare] skipping: tsx is not installed yet`, then `Cannot find src/index.ts` (finding 1). The exit code, 1, was read from the same failure reproduced in the mirror. |
| S3 | `node <shared>/node_modules/tsx/dist/cli.mjs ./scripts/build-anatomy.ts`, then `build-glossary.ts`, then `prepare.ts`, from `hypercomb-essentials/` | Green. `[anatomy] unchanged`, `[glossary] unchanged`, `[prepare] complete (2 written, 3 unchanged)`. No tracked file changed. |
| S4 | `npm --prefix hypercomb-essentials run build` | Green. `dist-lib/index.js` 10.50 MB; the declaration build took 80 s. The library already contains the domain (101 mentions of `revolucionstyle.com`). |
| S5 | `npm --prefix hypercomb-essentials run build:module` | Green. `closure OK — 109 layers, 373 bees, 1042 deps`. Root `c6765d6cb693…`. Both copy targets were inside the shadow worktree. |

In the mirror, from its `src/`. `<shared>` is `C:/Projects/hypercomb/social/src`. Every module build is `npm --prefix hypercomb-essentials run build:module`; every spec run is `node <shared>/node_modules/vitest/vitest.mjs run doctrine.spec.ts hypercomb-essentials/scripts/source-filters.spec.ts`.

| # | State | Build | Root (mirror) | Specs |
|---|---|---|---|---|
| M1 | Untouched. Core built, the three prepare steps run by hand | Green: 109 layers, 373 bees, 1042 deps | `91a4c19ac241…` | not run |
| M2 | `EXCLUDED_DOMAINS = []` | Green: 116 layers, 379 bees, 1047 deps | `6c469ca86ff8…` | 81 of 83 pass; the two reds are not the journal's (finding 6) |
| M3 | `EXCLUDED_DOMAINS = ['revolucionstyle.com/lounge', 'revolucionstyle.com/welcome']`, the filter as written | Green, and identical to M2: both directories are still built | `6c469ca86ff8…` | not run |
| M4 | The patch, with `EXCLUDED_PATHS = ['revolucionstyle.com']` | Green: 109 layers, 373 bees, 1042 deps | `91a4c19ac241…`, the same root as M1 | not run |
| M5 | The patch, with the scoped list (section 3) | Green: 114 layers, 376 bees, 1046 deps | `b26bef79ebdd…` | `source-filters.spec.ts` 12 of 12 |
| M6 | The patch, with `EXCLUDED_PATHS = []` | Green: 116 layers, 379 bees, 1047 deps | `6c469ca86ff8…`, the same root as M2 | 85 of 87 pass; the same two reds |
| M7 | M6 plus `"revolucionstyle.com"` in `atomized-roots.json` | Green: 116 layers, 380 bees, 1061 deps, 940 atoms | `ab9696107964…` | 80 of 83: the same two, plus `a dependency never registers` (section 5) |
| M8 | M6 plus `"revolucionstyle.com/decor"` in `atomized-roots.json` | Green: 116 layers, 379 bees, 1054 deps, 933 atoms | `3b228030bbad…` | 81 of 83: the same two only |
| M9 | M6 plus a probe drone that reaches its code by `import()`; then M8 plus the same probe | Green both times | (probe roots) | not run |
| M10 | The final state: M6, probe removed, list restored | Green: 116 layers, 379 bees, 1047 deps | `6c469ca86ff8…` | `source-filters.spec.ts` 12 of 12 |

Also in the mirror, in the final state: `npm --prefix hypercomb-essentials run build` is green (`dist-lib/index.js` 10.50 MB), and `tsc -p hypercomb-essentials/tsconfig.scripts.json --noEmit` reports 21 errors, none in `build-module.ts` or `source-filters.spec.ts` (finding 7).

A root is the package's identity for that checkout path only (finding 2). The mirror's roots prove that two states are or are not the same package; they are not the roots the shadow worktree would print.

**After review (round 1).** The patch changed in two ways: the build now refuses a left-out file inside a kept unit, and the spec lost three expectations that could not fail (section 3). These runs used a second copy of the mirror at the same depth (`.tmp/W0-13/tree2/src`, so its roots compare with the mirror's), which was removed afterwards; the mirror's two script files were then brought to the same bytes. Commands as above.

| # | State | Outcome |
|---|---|---|
| F1 | The revised patch, `EXCLUDED_PATHS = []` | Green: 116 layers, 379 bees, 1047 deps. Root `6c469ca86ff8…`, the same as M2, M6 and M10: the revision does not move the package |
| F2 | The revised patch, the scoped list of section 3 | Green: 114 layers, 376 bees, 1046 deps. Root `b26bef79ebdd…`, the same as M5 |
| F3 | F2 plus two deliberate leaks: `import './journal.service.js'` in the kept bee `journal/cigar-journal.worker.ts`, and a value import of `../lounge/lounge-room.js` in the kept file `cigar/cigar.ts` | **Red, as intended** (npm exit 1): `CLOSURE CHECK FAILED`, one line for each of `src/revolucionstyle.com/journal/journal.service.ts` and `src/revolucionstyle.com/lounge/lounge-room.ts`, manifest not written. The older log line in the same run read `3 compiled section(s) … (first: src/preload-effects.ts)` |
| F4 | The leaks reverted (both files compared equal to the mirror's), the scoped list still set | **Red, and not because of the journal** (finding 10): `Merkle root unchanged — skipping build entirely`, then `[copy-content] dist carries no host:packages member` |
| F5 | The list set back to `[]` | Green: 116 layers, 379 bees, 1047 deps. Root `6c469ca86ff8…` |
| F6 | The final state, `source-filters.spec.ts` | 12 of 12 (rerun in the mirror after its files were brought level) |
| F7, F8 | The same spec with the scoped list, then with `revolucionstyle.com/lounje` | 12 of 12; then 11 of 12, the red being `every path the build leaves out names something under src/` |
| F9 | The final state, `doctrine.spec.ts -t "one behaviour per feature\|a dependency never registers"` | 2 of 2 |
| F10 | The final state, `tsc -p hypercomb-essentials/tsconfig.scripts.json --noEmit` | 21 errors, none in the two files (as finding 7) |

**Round 2.** Nothing in the patch changed. The mirror's final state was run once more, so the figures the branch is expected to print are fresh; the shadow worktree was only read.

| # | Where | Outcome |
|---|---|---|
| G1 | Mirror, `source-filters.spec.ts` | 12 of 12 |
| G2 | Mirror, `doctrine.spec.ts -t "one behaviour per feature\|a dependency never registers"` | 2 of 2 (73 skipped) |
| G3 | Mirror, `npm --prefix hypercomb-essentials run build:module` | Green: `closure OK — 116 layers, 379 bees, 1047 deps`. Root `6c469ca86ff8…`, manifest unchanged |
| G4 | Shadow worktree, read only: `git apply --check` of the patch; `git status --short`; `git rev-parse HEAD`; `git check-ignore -v .tmp/W0-13/x` | Exit 0; empty; `4de16aee0`; ignored by `.gitignore:37` |

## 3. Question 1: can the filter take part of a domain?

**As written, no.** `EXCLUDED_DOMAINS` is read in four places in `hypercomb-essentials/scripts/build-module.ts`, and each compares one path segment:

| Line | Rule | What it compares |
|---|---|---|
| 109 | The vendor scan | The name of a directory, at any depth |
| 761 | Discovery of sources | `relPath.split('/')[0]`, the top-level folder |
| 786 | The layer tree | A name, and only when `rel` is empty (the top level) |
| 1111 | The TypeScript the package hosts | Through `isCarriedSource` in `source-filters.ts`, line 56: `rel.split('/')[0]` |

A fifth reader of the source tree, `allPackageSources()` at lines 430 to 444, does not consult the list at all (finding 5).

**Evidence.** Run M3 put two paths below the domain in the list. The build was green and byte-identical to the build with an empty list: the same root, and `revolucionstyle.com/lounge` and `revolucionstyle.com/welcome` both still had their layers and bees. The entry excluded nothing and the build said nothing.

**With the patch, yes.** The patch replaces the list of domain names with `EXCLUDED_PATHS`, a list of paths under `src/`, and one rule, `isExcludedRelPath`: a path is left out with everything beneath it. All five readers ask it, and so does the closure check (the limit below). Three runs prove it:

- **M4.** With the whole domain listed, the patched build prints the same root as the untouched build. The change is not a change for today's package.
- **M6.** With an empty list it prints the same root as the plain un-exclusion.
- **M5.** With the list W1-31 describes, the build is green:

  ```
  ['revolucionstyle.com/lounge', 'revolucionstyle.com/welcome',
   'revolucionstyle.com/journal/journal-entry.drone.ts', 'revolucionstyle.com/journal/journal.service.ts']
  ```

  The package then holds layers for `cigar`, `decor`, `journal` and `wheel`, and none for `lounge` or `welcome`. It has three of the domain's bees (`JournalSceneDrone`, `CigarJournalWorker`, `FlavorWheelDrone`); `JournalEntryDrone`, `LoungeViewDrone` and `RoomViewDrone` are gone. `@revolucionstyle.com/journal` shrinks from 4.8 kB to 0.5 kB. The hosted TypeScript drops by exactly the six files left out (1325 to 1319). Every import specifier the domain's units leave external is carried by the package.

**One limit, by construction.** Leaving a path out removes its units: its bees, its namespace bundle, its layer and its hosted TypeScript. It does not remove its bytes from a unit that is kept and imports it by a relative path, because esbuild inlines what a kept entry imports. The present code does not exercise this: nothing kept imports the two excluded journal files for anything but types. A later change that imports an excluded file for a value would carry it.

**The build as it stands does not show such a leak.** It prints `N compiled section(s) are of files the package does not carry (first: …)`, but every build prints that line already, the untouched baseline included, with a count of 1 for `src/preload-effects.ts` (it is in `05-build-module-baseline.log` and every later log). A leak only raises the count, and the one name printed is the first in sorted order, which for any file of this domain stays `src/preload-effects.ts`. Run F3 shows it: two leaked files, and the line read `3 compiled section(s) … (first: src/preload-effects.ts)`. Nobody would notice.

**So the patch makes it an error.** In the closure check, a compiled section of a file under a left-out path now fails the build, one line per file, and the manifest is not written. F3 is the proof: a kept bee that imports the excluded service for its side effect, and a kept namespace file that imports an excluded directory's file for a value, each named, npm exit 1. The check reads the compiled bytes of every unit, whatever its kind (tried through a bee and through a namespace bundle; a lazy atom was not tried), and it is silent for a type-only import (F2, with the type-only imports the domain has today, is green). With the empty list of the shadow branch it has nothing to refuse (F1).

**The spec, and what it does not prove.** `scripts/source-filters.spec.ts` kept its own copy of the list (line 16) and passed it to the filter, so it was green before and after the un-exclusion and would never have noticed either. The patch makes it read the build's list from the text of `build-module.ts` (importing that file would run the build). What the spec then holds is **the list and the shape of the rule**, by four tests:

- the build's text declares the rule in the shape the spec copies, calls it six times, and no longer names the old list;
- the spec's copy of the rule takes a path with everything beneath it and nothing that only shares its spelling;
- every listed path names something under `src/` (a mistyped path fails here: tried with `revolucionstyle.com/lounje`, one test red, F8);
- over the real tree, the filter the build calls carries the journal domain's files when given no list, so only the build's list can keep them out.

It does **not** prove that the build keeps or drops the right files. The spec cannot call the build's function, only a copy of it, and the link between the two is text: a call site that passed the wrong argument (a bare folder name where the path under `src/` is wanted) would leave all four green. The first form of this patch had a test that claimed more ("the domain is hosted in full when nothing is left out"); it compared the copy with itself and could not fail, and it has been cut down to the one assertion in it that was real. **The behaviour is held by the build runs:** M4 (the whole domain listed gives the untouched root), M6 and F1 (the empty list gives the root of the plain un-exclusion), M5 and F2 (the scoped list drops exactly the six files and their units), and F3 (a leak is refused). The route that lets a spec hold it is in section 7: move the rule to `source-filters.ts`, where a spec can import the real function.

## 4. Question 2: does the build need the domain in `atomized-roots.json`?

**No.** Run M2 left `atomized-roots.json` alone and the build was green. A folder outside the list is built the older way: each directory's non-bee files become one namespace bundle, and each bee inlines its own relative imports. `dub` is already built this way today (`@hypercomb/essentials/dub`, one 38.6 kB bundle).

**What the domain becomes outside the list (M2):**

| Unit | Size | Loaded |
|---|---|---|
| `@revolucionstyle.com/decor` | 77.2 kB | At startup: a namespace bundle carries no lazy marker |
| `@revolucionstyle.com/lounge` | 8.8 kB | At startup |
| `@revolucionstyle.com/wheel` | 5.9 kB | At startup |
| `@revolucionstyle.com/journal` | 4.8 kB | At startup |
| `@revolucionstyle.com/cigar` | 3.5 kB | At startup |
| Bee `JournalSceneDrone` | 103.8 kB | At startup: it declares no `renders` |
| Bee `JournalEntryDrone` | 21.0 kB | At startup |
| Bee `FlavorWheelDrone` | 15.6 kB | At startup |
| Bee `LoungeViewDrone` | 11.1 kB | At startup |
| Bee `RoomViewDrone` | 10.9 kB | At startup |
| Bee `CigarJournalWorker` | 0.6 kB | At startup |

Nine of the domain's 21 source files are carried twice or more. Seven `decor` files (`aspect-decor`, `cigar-decor`, `decor-stage`, `decor`, `journal.queen`, `lathe`, `scroll-decor`) are in both the `decor` bundle and the scene bee. `lounge/lounge-room.ts` is in two units. `wheel/flavor-data.ts` is in five. No file that registers itself is carried twice, so nothing registers twice; the cost is weight, and a second copy of any module that keeps state.

**What it becomes inside the list (M7, the whole domain):** 14 lazy atoms, one per non-bee file, each headed by its own specifier (`@hypercomb/essentials/revolucionstyle.com/decor/lathe`), and five barrels of `export *` lines. No file is carried twice. `JournalSceneDrone` falls from 103.8 kB to 27.4 kB. There is no import cycle among the atoms and no specifier collision; the build refuses both, and refused neither.

**A path below a domain is accepted as a root (M8).** The plan could not tell. Both readers use the same rule (`rel === root || rel.startsWith(root + '/')`): `build-module.ts` line 631 and `doctrine.spec.ts` line 1865. With `"revolucionstyle.com/decor"` alone in the list the build is green, the seven `decor` files become lazy atoms, the other four directories stay as they were, and the two atomized ratchets stay green.

**Why the plan needs it anyway (M9).** Section 5.1 of the plan says an artifact's drone registers a dynamic-import loader "and never imports the artifact's code statically", so that a hive that never opens the journal loads "none of the artifact code". A probe was built both ways: a drone whose only reach to its code is `await import('./probe-decor.js')`.

| | Not atomized | `revolucionstyle.com/decor` atomized |
|---|---|---|
| The drone's bee | 1.0 kB, **holds the code**; no `import()` is left in it | 0.3 kB, holds `import("@hypercomb/essentials/revolucionstyle.com/decor/probe-decor")` |
| The code | Also inside `@revolucionstyle.com/decor`, loaded at startup | Its own atom, 0.3 kB, marked lazy |

Outside an atomized root a dynamic import of a relative path is inlined into the bee, and the same code rides the startup bundle as well. The plan's lazy loading exists only under an atomized root.

One more consequence of the same rule: a namespace is the first three path segments (`NAMESPACE_SEGMENTS_MAX`, line 76). Not atomized, everything under `revolucionstyle.com/decor/artifacts/` in the target layout would fold into one bundle, `@revolucionstyle.com/decor/artifacts`, loaded at startup.

## 5. Question 3: what in the domain breaks the atomized ratchets?

There are two atomized ratchets in `doctrine.spec.ts` and three refusals in the build. Line numbers here and elsewhere in this report are the base commit's.

| Guard | With the domain included, not atomized | With the whole domain atomized |
|---|---|---|
| `one behaviour per feature` (line 1873) | Green. It visits only `games/` | Green, for the same reason |
| `a dependency never registers` (line 1891) | Green. Four of the domain's files are on its frozen list | **Red.** `DEBT PAID … lounge/lounge.queen.ts` |
| Build: an atom specifier collides with a namespace | No atoms | None found |
| Build: an import cycle among atoms | No atoms | None found |
| Build: a named import of another bee's value | Not applied | None found |

So un-excluding the domain breaks no ratchet. Atomizing it moves exactly one line, and the build stays green. The table below is every source file of the domain, judged by the ratchet's own expressions (`SELF_REGISTRATION`, `isBehaviour`).

| File | Registers at module scope | Today (not atomized) | If its directory is atomized |
|---|---|---|---|
| `cigar/cigar-catalog.service.ts` | Yes, line 125 | On the frozen list (line 1903) | Stays on the list. **Becomes a lazy atom nothing imports** |
| `cigar/cigar.ts` | No | Clean | Atom, clean |
| `decor/aspect-decor.ts` | No | Clean | Atom, clean |
| `decor/cigar-decor.ts` | No | Clean | Atom, clean |
| `decor/decor-stage.ts` | No | Clean | Atom, clean |
| `decor/decor.ts` | No | Clean | Atom, clean |
| `decor/journal-scene.drone.ts` | Yes (itself, the queen at line 698, the view) | A bee; registering is its act | The same |
| `decor/journal.queen.ts` | No; the scene drone registers it | Clean | Atom the scene bee imports; clean |
| `decor/lathe.ts` | No | Clean | Atom, clean |
| `decor/scroll-decor.ts` | No | Clean | Atom, clean |
| `journal/cigar-journal.worker.ts` | No | A bee | The same |
| `journal/journal-entry.drone.ts` | Yes, line 504 | A bee | The same |
| `journal/journal-entry.ts` | No | Clean | Atom, clean |
| `journal/journal.service.ts` | Yes, line 178 | On the frozen list (line 1904) | Stays on the list. **Becomes a lazy atom nothing imports** |
| `lounge/lounge-room.ts` | No | Clean | Atom, clean |
| `lounge/lounge-view.drone.ts` | Yes, line 251 | A bee | The same |
| `lounge/lounge.queen.ts` | Yes, lines 153 to 157 | On the frozen list (line 1905): outside an atomized root a queen is not a behaviour | **Becomes a bee and leaves the list; the ratchet is red until line 1905 is deleted** |
| `welcome/room-view.drone.ts` | Yes, line 331 | A bee | The same |
| `wheel/flavor-data.ts` | No | Clean | Atom, clean |
| `wheel/flavor-wheel.drone.ts` | Yes, line 428 | A bee | The same |
| `wheel/flavor-wheel.service.ts` | Yes, line 71 | On the frozen list (line 1906) | Stays on the list. **Becomes a lazy atom nothing imports** |

**The break no guard reports.** Not atomized, the three services sit in namespace bundles that load at startup, and they register when the bundle loads. Atomized, each is a lazy atom, and a lazy atom loads only when something imports it. Their importers take types only (`import type { JournalService } from './journal.service.js'`), which leaves no import in the built bee. In the M7 package the three service specifiers are named by their own atoms and by their lazy barrels, and by no bee. So `@revolucionstyle.com/JournalService`, `@revolucionstyle.com/CigarCatalogService` and `@revolucionstyle.com/FlavorWheelService` would never be registered, and the readers (`journal-entry.drone.ts` lines 43 to 91, `aspect-decor.ts` line 182, `flavor-wheel.drone.ts` line 73) would be answered `undefined`. The build is green and the ratchet still lists them as allowed debt. This is the debt the ratchet's comment describes; atomizing turns it from untidy into broken.

**Latent, not red.** If `one behaviour per feature` is widened beyond `games/`, as its comment says it will be, two directories hold two behaviours: `journal/` (`cigar-journal.worker.ts` and `journal-entry.drone.ts`) and, once atomized, `lounge/` (`lounge-view.drone.ts` and `lounge.queen.ts`).

`journal/journal-entry.drone.ts` is also on the frozen list of an unrelated ratchet (`a command is never sent on the last-value-replay channel`, line 239). Including or atomizing the domain does not move it.

## 6. What else the rehearsal found

1. **A worktree without a `node_modules` junction cannot run the essentials library build as written.** `scripts/run-prepare.cjs` looks for `tsx` in exactly two places, the package's own `node_modules` and its parent's. A worktree that finds the install by walking further up has neither, so prepare prints `skipping: tsx is not installed yet`, `src/index.ts` is never generated, and `tsup` stops with `Cannot find src/index.ts` (npm exits 1). Running the three prepare steps by hand with the shared `tsx` is the way round; `build:module` itself needs no workaround.
2. **The package root depends on where `node_modules` sits.** The three `nostr-tools` vendor atoms carry esbuild's path comments (`// ../../../../../node_modules/…` in the shadow worktree, eight levels in the mirror). The same source therefore builds to a different root in a checkout at a different depth. Everything else is path-independent. This predates the journal.
3. **The build script signs with the main checkout's built core.** `await import('@hypercomb/core')` in `build-module.ts` resolves, in the mirror, in the shadow worktree and in the integration worktree alike, to `C:\Projects\hypercomb\social\src\hypercomb-core\dist\index.cjs`. The check a few lines above it (`CORE_DIST`) looks at the worktree's own core. Only `SignatureService` is taken, so this is harmless today.
4. **`source-filters.spec.ts` did not guard the exclusion.** See section 3.
5. **The passive rules read the excluded domain.** `allPackageSources()` walks every source under `src/` and ignores the exclusion, so sources outside the package can decide whether a queen or a view inside it sleeps. The patch filters it. The untouched build and the patched build with the whole domain listed print the same root (M1 and M4), so today's package does not move.
6. **`doctrine.spec.ts` is red at the base commit, for a reason that is not the journal's.** `no listener binds every interface by default` reports `hypercomb-relay/relay.carry.test.js` as new drift. The scan is static and the file is tracked (commit `b3ff11d4a`); line 159 is `again.listen(Number(zone.zone.split(':')[1]), '127.0.0.1', resolve)`, which binds to loopback, but the first argument contains parentheses, so the scan ends inside it and sees no bind address. I saw it in the mirror only; the baseline run at G0 is the authority. A second red, `reserved scratch workspaces are ignored without hiding ordinary source`, is the mirror's own: it sits under the ignored `.tmp/`, so git reports ordinary source there as ignored.
7. **`tsc -p hypercomb-essentials/tsconfig.scripts.json --noEmit` has 21 errors at the base commit**, none in the Build steward's files: 9 in `src/commands/decoration-kind-index.ts`, 6 in `scripts/knowledge-atoms.spec.ts`, 3 in `scripts/replicate-public-host.spec.ts`, and one each in `passive-queen.spec.ts`, `build-glossary.ts` and `build-anatomy.ts`.
8. **The un-excluded package changes every participant's startup, so it must not be published.** None of the domain's six bees sleeps, and its five bundles load at startup: about 263 kB of the journal, the old form, the lounge and the welcome room, and the words `journal` and `lounge`, for a hive that never asked. That is what W1-31's scoped list, the queen's prototype flag and the scene drone's `renders = ['journal']` are for.
9. **Two naming families meet under a domain.** A namespace under a domain is `@revolucionstyle.com/decor`; an atom under the same folder is `@hypercomb/essentials/revolucionstyle.com/decor/lathe`. The build handles both and the barrel joins them. Nothing breaks; it is worth knowing before anyone writes a specifier by hand.
10. **After a refused build, going back to the last green source does not rebuild.** Seen in run F4, and true of any closure failure, not only the new check. The build saves `.build-cache.json` only after a green closure check (`saveCache`, near the end of `build-module.ts`), but it clears `dist/` before building (all but `manifest.json` and the unit cache) and writes the `host:packages` member only after the check. A refused build therefore leaves the cache describing the last green build and a `dist/` that is not that build. When the source returns to that state, the early exit sees no changed input, finds `manifest.json` and the TypeScript staging folder (its whole test that the output is there), prints `Merkle root unchanged — skipping build entirely`, and `copy-content` then stops with `dist carries no host:packages member` (npm exit 1). Any changed input rebuilds (F5 was green); deleting the ignored `hypercomb-essentials/.build-cache.json` should do the same, which was not tried. Whoever sees a refused build should know the next run can be red for this reason alone.

## 7. The route for W1-31, and what is owed

**For the orchestrator, now: the open deliverable.** The branch needs one run of one script by someone the harness lets write to the shadow worktree (`C:/Projects/hypercomb/social/src/.claude/worktrees/journal-shadow-build`). A seat started in the integration worktree is not that, three times so far, and section 1 says why another such seat will not be either. Sending a fourth is wasted. The command:

```
sh C:/Projects/hypercomb/social/src/.claude/worktrees/subdomain-minimal-debug-9544be/.tmp/W0-13/land-on-shadow-branch.sh
```

Three ways to have it run, the cheapest first:

1. **jwize, or the orchestrator's own session if it is not held by the worktree guard, runs the line above in a terminal.** About two minutes. It prints four lines; paste them back.
2. **A seat launched with its working directory set to the shadow worktree** (pinned at launch, not switched into). The guard then names the shadow worktree as that seat's own. That seat cannot write this report, which is in the integration worktree, so it returns the four lines and a seat here puts them in section 1.
3. **Move the shadow worktree to where a seat may switch into it**: `git worktree move` it to `C:/Projects/hypercomb/social/.claude/worktrees/journal-shadow-build` (the repository's own `.claude/worktrees/`, not `src/.claude/worktrees/`), and change `SHADOW` in the script to match. The same holds for any later package the plan gives its own worktree: a seat can enter it only if it is made there.

The script stops unless the branch is `journal/shadow-build`, the worktree is clean, the patch has the hash below and `.tmp/` is ignored there. It reads the patch from this worktree's scratch folder and writes only inside the shadow worktree: the two files, the commit, the build's output, and three logs under that worktree's own ignored `.tmp/W0-13/`. It does what these lines do:

```
cd C:/Projects/hypercomb/social/src/.claude/worktrees/journal-shadow-build
git apply C:/Projects/hypercomb/social/src/.claude/worktrees/subdomain-minimal-debug-9544be/.tmp/W0-13/journal-shadow-build.patch
git add src/hypercomb-essentials/scripts/build-module.ts src/hypercomb-essentials/scripts/source-filters.spec.ts
git commit -m "journal: the shadow build takes the domain in (W0-13, never merged)"
cd src
npm --prefix hypercomb-essentials run build:module
node C:/Projects/hypercomb/social/src/node_modules/vitest/vitest.mjs run hypercomb-essentials/scripts/source-filters.spec.ts
node C:/Projects/hypercomb/social/src/node_modules/vitest/vitest.mjs run doctrine.spec.ts -t "one behaviour per feature|a dependency never registers"
```

Expected: `closure OK — 116 layers, 379 bees, 1047 deps`, a root that is that worktree's own (not `6c469ca86ff8…`, because of finding 2), 12 of 12, and 2 of 2. It never pushes. The script prints four lines (`commit:`, `build:` with the closure line and the root, `specs:` with both counts, `status:` with the number of uncommitted paths left, expected 0); they replace the "What is not done" part of section 1.

The patch file's SHA-256 is `922a7b95f227aae6ee19af21f2eb8d7ba1fad0fac7796aeca1653b65e09b1cdc`; Appendix A is the same text (extracted from this file and compared). The patch's first form, the one the review read, is kept beside it as `journal-shadow-build.round0.patch` (`d872f212…`). `atomized-roots.json` and `tsup.config.ts` need no change: the library build already contains the domain and already leaves `@pixi/3d` external. The shadow worktree's prepare steps have been run (S3), which `build:module` there relies on.

A built package with the domain in it already exists for W0-09's door half: `C:/Projects/hypercomb/social/src/.claude/worktrees/subdomain-minimal-debug-9544be/.tmp/W0-13/tree/src/hypercomb-essentials/dist`, root `6c469ca86ff84c54e146c701449571c53e490977782aa190ff2349c6773ba3c0`, with copies in the mirror's `hypercomb-web/public/content` and `hypercomb-relay/content`. It was built by the patch's first form; the revised patch builds the same root (F1), and the mirror's two script files now hold the revised bytes. It is scratch and may be cleared once the branch holds the commit.

**For W1-31.**

1. Take the patch's mechanism to the integration branch and set the list to what stays out. The list in section 3 was built green.
2. Put the journal's new directories in `atomized-roots.json` as they are carved, starting with `revolucionstyle.com/decor`. A path below the domain works. Without it nothing in the scene loads lazily.
3. Before `cigar`, `journal` or `wheel` is atomized, move each service's registration into a bee. Atomized as they stand, `CigarCatalogService`, `JournalService` and `FlavorWheelService` never register. The three lines then leave the frozen list at `doctrine.spec.ts` 1903, 1904 and 1906, as deletions.
4. `lounge` stays out in W1-31, so line 1905 does not move yet. It leaves the list when `lounge` is atomized.
5. Run the BUILD gate as the pieces: `npm run build:core`, the three prepare steps (or a junction, which makes `run-prepare.cjs` work), `npm --prefix hypercomb-essentials run build`, `npm --prefix hypercomb-essentials run build:module`.
6. **Give the spec the real rule, not a copy.** Add `scripts/source-filters.ts` to the Build steward's files. Export the list and `isExcludedRelPath` from there, import both in `build-module.ts` and in `source-filters.spec.ts`, and assert over the real tree with the real function (for the scoped list: no file under a listed path is carried, every other file of the domain is). The spec's text reading, its copy of the rule and its count of call sites then go away. Until that is done the spec guards the list and the shape of the rule and no more (section 3).
7. **Keep the hard check, and do not rely on the log line.** W1-31 must keep the old form and its service out of the package. The line `N compiled section(s) are of files the package does not carry` cannot show a leak (the baseline count is already 1 and the leaked file is not named). The patch's closure check refuses the build instead and names each file (F3); carry it with the mechanism. If the rule moves to `source-filters.ts`, the check moves its one call with it. A stricter form, if wanted later, is to ask esbuild's metafile whether any input of a kept unit lies under a left-out path; that would also catch a file whose bytes were all shaken out, which the compiled-section check lets through because nothing of it is carried.
8. After a refused build, expect finding 10: change an input or clear `hypercomb-essentials/.build-cache.json` before judging the next run.

**Two ownership gaps the plan should close.**

- `scripts/source-filters.ts` is not among the Build steward's files, though the exclusion is half implemented there (`isCarriedSource`, line 56). The patch keeps the new rule inside `build-module.ts` and passes the filter an empty list. The right home for `isExcludedRelPath` and the list is `source-filters.ts`, where the spec can import them instead of reading text (item 6 above). That needs the file added to the steward's list.
- `scripts/run-prepare.cjs` is nobody's in this plan. One more candidate path, or a walk up, would let a junction-less worktree build.

## Appendix A: the patch

Against `4de16aee0`, as revised after review. Two files; `atomized-roots.json` and `tsup.config.ts` are unchanged. SHA-256 of this text as a file: `922a7b95f227aae6ee19af21f2eb8d7ba1fad0fac7796aeca1653b65e09b1cdc`.

```diff
--- a/src/hypercomb-essentials/scripts/build-module.ts
+++ b/src/hypercomb-essentials/scripts/build-module.ts
@@ -71,8 +71,28 @@
 
 const TARGET = 'es2022'
 
-// domains to exclude from the build output
-const EXCLUDED_DOMAINS: string[] = ['revolucionstyle.com']
+/** WHAT THE BUILD LEAVES OUT, as paths under src/ with forward slashes: a whole
+ *  domain (`revolucionstyle.com`), one directory of a domain
+ *  (`revolucionstyle.com/lounge`) or one file. A path is left out with
+ *  everything beneath it. Every rule that asks what the package holds asks
+ *  `isExcludedRelPath`: discovery, the layer tree, the vendor scan, the
+ *  TypeScript the package hosts, and the sources the passive rules read.
+ *
+ *  Leaving a path out removes its UNITS (its bees, its namespace bundle, its
+ *  layer, its hosted TypeScript). It does not remove its BYTES from a unit
+ *  that is kept and imports it for a value by a relative path: esbuild
+ *  inlines that import. The closure check therefore REFUSES the build when a
+ *  compiled unit shows a section of a file under a path left out, and names
+ *  the file. scripts/source-filters.spec.ts reads this list from this file,
+ *  so it stays on ONE line.
+ *
+ *  THE SHADOW BUILD (journal/shadow-build, never merged): the list is empty,
+ *  so the journal's domain is in the package. The integration branch keeps
+ *  `['revolucionstyle.com']` until the scoped un-exclusion
+ *  (documentation/journal-shadow-build-report.md). */
+const EXCLUDED_PATHS: readonly string[] = []
+const isExcludedRelPath = (relPath: string): boolean =>
+  EXCLUDED_PATHS.some(prefix => relPath === prefix || relPath.startsWith(`${prefix}/`))
 const NAMESPACE_SEGMENTS_MAX = 3
 const PACKAGE_SPECIFIER = '@hypercomb/essentials'
 const PLATFORM_EXTERNALS = ['@hypercomb/core', 'pixi.js']
@@ -105,8 +125,9 @@
   const visit = (dir: string): void => {
     for (const name of readdirSync(dir)) {
       const full = join(dir, name)
+      if (isExcludedRelPath(relative(SRC_ROOT, full).replace(/\\/g, '/'))) continue
       if (statSync(full).isDirectory()) {
-        if (!['node_modules', 'dist'].includes(name) && !EXCLUDED_DOMAINS.includes(name)) visit(full)
+        if (!['node_modules', 'dist'].includes(name)) visit(full)
         continue
       }
       if (!/\.ts$/.test(name) || /\.(spec|test|d)\.ts$|selftest\.ts$/.test(name)) continue
@@ -433,6 +454,7 @@
   const walk = (dir: string): void => {
     for (const entry of readdirSync(dir, { withFileTypes: true })) {
       const full = join(dir, entry.name)
+      if (isExcludedRelPath(relative(SRC_ROOT, full).replace(/\\/g, '/'))) continue
       if (entry.isDirectory()) walk(full)
       else if (/\.ts$/.test(entry.name) && !/\.spec\.ts$/.test(entry.name) && !/^(essentials-keys|side-effects|preload-effects)\.ts$/.test(entry.name)) {
         packageSources!.set(relative(SRC_ROOT, full).replace(/\\/g, '/'), readFileSync(full, 'utf8'))
@@ -757,8 +779,7 @@
     .filter(f => {
       const relPath = relPosix(SRC_ROOT, f)
       if (relPath === 'types' || relPath.startsWith('types/')) return false
-      const domain = relPath.split('/')[0]
-      if (EXCLUDED_DOMAINS.includes(domain)) return false
+      if (isExcludedRelPath(relPath)) return false
       if (isEntry(relPath)) return false
       const relDir = relPosix(SRC_ROOT, dirname(f))
       if (!relDir) return false
@@ -783,7 +804,7 @@
   const names = sortedNames(full)
   for (const name of names) {
     if (!rel && name === 'types') continue
-    if (!rel && EXCLUDED_DOMAINS.includes(name)) continue
+    if (isExcludedRelPath(rel ? `${rel}/${name}` : name)) continue
     const child = join(full, name)
     if (statSync(child).isDirectory()) {
       children.push(readDirTree(root, rel ? `${rel}/${name}` : name))
@@ -1108,7 +1129,7 @@
   // file is opened"). Its digest is asked here because a file of types alone
   // is bundled by no unit: without it such an edit would skip the build and
   // leave the old atom named on the layer.
-  const carried = carriedFiles(SRC_ROOT, rel => isCarriedSource(rel, EXCLUDED_DOMAINS))
+  const carried = carriedFiles(SRC_ROOT, rel => isCarriedSource(rel, []) && !isExcludedRelPath(rel))
   const typescriptSig = typescriptDigest(carried, contentSigOnce)
   let anyInputChanged = !cache || cache.shape !== BUILD_SHAPE || cache.typescriptSig !== typescriptSig
   if (cache && !anyInputChanged) {
@@ -1764,6 +1785,13 @@
       }
       const { missing, outside } = unresolvedSections(compiled(), typescriptAtomList, layered, new Set(carried.map(file => file.path)))
       for (const path of missing) errors.push(`compiled section ${path} has no TypeScript in the source atom its path resolves to`)
+      // A file the build leaves out must not ride in a unit that is kept. The
+      // line below counts every outside section and names only the first, and
+      // every build prints it (src/preload-effects.ts), so a leak would pass
+      // unseen there: it is an error here, one line per file.
+      for (const path of outside) {
+        if (path.startsWith('src/') && isExcludedRelPath(path.slice('src/'.length))) errors.push(`compiled section ${path} is of a file the build leaves out (EXCLUDED_PATHS): a unit that is kept imports it for a value`)
+      }
       if (outside.length) console.log(`[build-module] TypeScript: ${outside.length} compiled section(s) are of files the package does not carry (first: ${outside[0]})`)
     }
 
--- a/src/hypercomb-essentials/scripts/source-filters.spec.ts
+++ b/src/hypercomb-essentials/scripts/source-filters.spec.ts
@@ -13,8 +13,28 @@
 import { typescriptCarries, typescriptPaths } from '../src/assistant/package-typescript.js'
 
 const ESSENTIALS = resolve(dirname(fileURLToPath(import.meta.url)), '..')
+/** A sample list for the filter's own contract. What the build really leaves
+ *  out is BUILD_EXCLUDED below, read from the build. */
 const EXCLUDED = ['revolucionstyle.com']
 
+/** build-module.ts cannot be imported (importing it runs the build), so its
+ *  list and its rule are read from its text. A build that no longer declares
+ *  them this way fails here, not silently. */
+const BUILD_SOURCE = readFileSync(join(ESSENTIALS, 'scripts/build-module.ts'), 'utf8')
+const BUILD_EXCLUDED: readonly string[] = (() => {
+  const list = /^const EXCLUDED_PATHS: readonly string\[\] = \[([^\]]*)\]\r?$/m.exec(BUILD_SOURCE)
+  if (!list) throw new Error('build-module.ts no longer declares EXCLUDED_PATHS on one line')
+  return [...list[1]!.matchAll(/'([^']+)'/g)].map(match => match[1]!)
+})()
+/** This spec's own COPY of the build's rule. The first test of the last block
+ *  holds the build's text to this shape and counts its callers; it cannot see
+ *  what each caller passes. What the rule does inside the build is held by
+ *  build runs, not here (documentation/journal-shadow-build-report.md). */
+const leftOut = (rel: string, paths: readonly string[] = BUILD_EXCLUDED): boolean =>
+  paths.some(prefix => rel === prefix || rel.startsWith(`${prefix}/`))
+/** What the build hosts as TypeScript: build-module.ts, where `carried` is made. */
+const buildCarries = (rel: string): boolean => isCarriedSource(rel, []) && !leftOut(rel)
+
 describe('isCarriedSource — the TypeScript the package hosts', () => {
   it('keeps a plain source file in a folder, at any depth', () => {
     for (const rel of ['assistant/a.ts', 'games/solomon/labyrinth.ts', 'sharing/host.service.ts', 'move/move.drone.ts']) {
@@ -84,7 +104,9 @@
   })
 
   it('carries no file git ignores: no generated index.ts and no keys file', () => {
-    const carried = walk(join(ESSENTIALS, 'src')).filter(rel => isCarriedSource(rel, EXCLUDED))
+    // By the build's own list, so a domain the build takes in is judged too:
+    // prepare.ts writes an index.ts into every folder of it.
+    const carried = walk(join(ESSENTIALS, 'src')).filter(buildCarries)
     expect(carried.length).toBeGreaterThan(100)
     expect(carried.filter(rel => rel.split('/').pop() === 'index.ts' || rel.endsWith('-keys.ts'))).toEqual([])
   })
@@ -96,3 +118,53 @@
     expect(ignored).toEqual(['src/**/index.ts', 'src/**/*-keys.ts'])
   })
 })
+
+describe('what the build leaves out — build-module.ts EXCLUDED_PATHS', () => {
+  const exists = (rel: string): boolean => {
+    try { statSync(join(ESSENTIALS, 'src', rel)); return true } catch { return false }
+  }
+  const walk = (dir: string, rel = ''): string[] => readdirSync(join(dir, rel)).flatMap(name => {
+    const at = rel ? `${rel}/${name}` : name
+    return statSync(join(dir, at)).isDirectory() ? walk(dir, at) : [at]
+  })
+
+  it('the build\'s text declares the rule this spec copies, and calls it at six places', () => {
+    expect(BUILD_SOURCE).toContain('EXCLUDED_PATHS.some(prefix => relPath === prefix || relPath.startsWith(`${prefix}/`))')
+    // Six callers: the vendor scan, the passive rules' sources, discovery,
+    // the layer tree, the hosted TypeScript, and the closure check that
+    // refuses a left-out file inside a kept unit. A count of text, no more:
+    // it does not prove a caller passes the path under src/.
+    expect(BUILD_SOURCE.split('isExcludedRelPath(').length - 1).toBe(6)
+    // The old list matched a top-level folder name only, so a path below a
+    // domain in it excluded nothing and said nothing.
+    expect(BUILD_SOURCE).not.toContain('EXCLUDED_DOMAINS')
+  })
+
+  it('a path is left out with everything beneath it, and nothing that only shares its spelling', () => {
+    const paths = ['revolucionstyle.com/lounge', 'revolucionstyle.com/journal/journal.service.ts']
+    for (const rel of ['revolucionstyle.com/lounge', 'revolucionstyle.com/lounge/lounge.queen.ts', 'revolucionstyle.com/lounge/deep/a.ts', 'revolucionstyle.com/journal/journal.service.ts']) {
+      expect(leftOut(rel, paths), rel).toBe(true)
+    }
+    for (const rel of ['revolucionstyle.com', 'revolucionstyle.com/lounge-two/a.ts', 'revolucionstyle.com/decor/decor.ts', 'revolucionstyle.com/journal/journal.service.spec.ts', 'revolucionstyle.com/journal/journal-entry.ts', 'lounge/a.ts']) {
+      expect(leftOut(rel, paths), rel).toBe(false)
+    }
+    expect(leftOut('revolucionstyle.com/decor/decor.ts', ['revolucionstyle.com'])).toBe(true)
+    expect(leftOut('revolucionstyle.com/decor/decor.ts', [])).toBe(false)
+  })
+
+  it('every path the build leaves out names something under src/', () => {
+    // A path that names nothing excludes nothing, and the build would not say so.
+    expect(BUILD_EXCLUDED.filter(path => !exists(path))).toEqual([])
+    expect(BUILD_EXCLUDED.filter(path => path.includes('\\') || path.startsWith('/') || path.endsWith('/'))).toEqual([])
+  })
+
+  it('over the real tree, the filter alone carries the journal domain: only the build\'s list can keep it out', () => {
+    // The build gives isCarriedSource no list (build-module.ts, where
+    // `carried` is made), so this is the real filter over the real files.
+    // Whether the build then keeps or drops them is NOT asked here: this spec
+    // holds a copy of the build's rule, and a copy compared with itself
+    // proves nothing. Build runs hold that.
+    const domain = walk(join(ESSENTIALS, 'src')).filter(rel => rel.startsWith('revolucionstyle.com/') && isCarriedSource(rel, []))
+    expect(domain.length).toBeGreaterThan(10)
+  })
+})
```

## Appendix B: evidence files

All under `C:/Projects/hypercomb/social/src/.claude/worktrees/subdomain-minimal-debug-9544be/.tmp/W0-13/`, which is ignored scratch and may be cleared. Files `01` to `05` are from the shadow worktree; files `m01` to `m24` are from the mirror; files `f01` to `f10` are from the runs after review.

| File | What it holds |
|---|---|
| `01-build-core.log` … `05-build-module-baseline.log`, `manifest-baseline.json` | Runs S1 to S5 |
| `m01-build-core.log`, `m02-prepare.log`, `m03-build-module-baseline.log` | M1 |
| `m04-build-module-unexcluded.log`, `m04-inspect-unexcluded.txt`, `m04-copies-unexcluded.txt`, `m06-vitest-unexcluded-not-atomized.log` | M2 |
| `m05-build-module-subpath-as-written.log` | M3 |
| `m07-build-module-prefix-whole-domain.log` | M4 |
| `m08-build-module-scoped.log`, `m08-inspect-scoped.txt`, `m08-copies-scoped.txt` | M5 |
| `m09-build-module-prefix-empty.log`, `m14-build-module-final.log`, `m15-vitest-final.log` | M6 |
| `m10-build-module-atomized-domain.log`, `m10-inspect-atomized-domain.txt`, `m10-copies-atomized-domain.txt`, `m11-vitest-atomized-domain.log` | M7 |
| `m12-build-module-atomized-decor.log`, `m12-inspect-atomized-decor.txt`, `m12-copies-atomized-decor.txt`, `m13-vitest-atomized-decor.log` | M8 |
| `m21-probe-not-atomized.txt`, `m22-probe-atomized-decor.txt` and their logs | M9 |
| `m23-build-module-final-after-probe.log`, `m23-manifest-final.json`, `m18-vitest-source-filters-final.log` | M10 |
| `m16-tsc-scripts.log`, `m19-tsc-scripts-final.log`, `m17-essentials-lib-build.log`, `m24-lib-build-without-prepare.log` | The typecheck, the library build, and the library build with prepare skipped |
| `f01-build-module-empty-list.log`, `f02-build-module-scoped.log`, `f03-build-module-scoped-leak.log`, `f04-build-module-scoped-after-leak.log`, `f05-build-module-final.log` | F1 to F5 |
| `f06-vitest-source-filters-final.log`, `f07-vitest-source-filters-scoped.log`, `f08-vitest-source-filters-mistyped.log`, `f09-vitest-atomized-ratchets-final.log`, `f10-tsc-scripts-final.log` | F6 to F10 |
| `journal-shadow-build.patch`, `patch-from-report.patch` | Appendix A as a file, and Appendix A as extracted from this report (the two are equal) |
| `journal-shadow-build.round0.patch` | The patch's first form, before review |
| `g01-vitest-source-filters-final.log`, `g02-vitest-atomized-ratchets-final.log`, `g03-build-module-final.log` | G1 to G3 |
| `land-on-shadow-branch.sh` | The one script that puts the rehearsal on the branch and runs its gates there (section 7). Its steps were run by the orchestrator on 2026-12-08 (section 1). Its three logs (`s06` to `s08`) go under the shadow worktree's own `.tmp/W0-13/`, not here |
| `patchwork/` | The base and final copies of the two files the patch was made from, and the copy the patch was applied to and compared |
| `build-module.final.ts` | `build-module.ts` as the revised patch leaves it |
| `inspect-domain.cjs`, `copies.cjs`, `find-probe.cjs` | The three read-only scripts that made the `inspect`, `copies` and `probe` reports |
| `tree/` | The mirror, with the final state built |
