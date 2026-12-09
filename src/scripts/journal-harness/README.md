# Journal harness

Takes stills of the cigar journal scene with no hive, measures them, and sets
runs side by side. It is the instrument for CT10 of
`documentation/cigar-journal-master-plan.md` (section 6) and for the measured
lines of the rubric (7.8): V1, V2, V7, and V12's numbers.

Run everything from the monorepo root (`src/`).

## Commands

```bash
# typecheck (this folder has its own tsconfig; it checks against this
# checkout's core source, the same core the bundle takes)
npx tsc -p scripts/journal-harness/tsconfig.json --noEmit

# specs
npx vitest run scripts/journal-harness

# a run: every fixture, four viewports, both Pixis (32 stills, about 5 minutes)
npx tsx scripts/journal-harness/drive-journal.ts --label now

# a smaller run
npx tsx scripts/journal-harness/drive-journal.ts --label try --fixture written,sheet --viewport 1440x900 --build noeval

# a later run, with frame times set against the archived dark scene
npx tsx scripts/journal-harness/drive-journal.ts --label after --baseline before

# before and after, side by side (starts no browser)
npx tsx scripts/journal-harness/sheet.ts before after

# whether two runs took the same stills, byte for byte (exits 1 if not)
npx tsx scripts/journal-harness/same.ts before after

# look at the scene by hand: http://127.0.0.1:4352/eval.html?fixture=default
npx tsx scripts/journal-harness/serve.ts
```

`drive-journal.ts` flags: `--label <word>` (default `run`), `--replace`,
`--fixture a,b`, `--viewport 375x812,...`, `--build eval,noeval`,
`--at <seconds>` (scene time of every still, default 4: the sheet hangs open
and the smoke has its plume), `--bench <seconds>` (frames timed for each page,
default 2, `0` skips), `--baseline <label>`, `--no-build`, `--headed`. It
exits 1 when a capture went wrong (the scene did not come up, the stage has no
capture hook, the page was on the wrong Pixi, a request tried to leave
loopback, the page threw, the artifacts' weights could not be read). A rubric
line that fails is not that: it is what the run measured.

## A run never costs an earlier one

- **A label that holds a run is refused** (a folder holds a run when it has a
  `report.json`), before anything is built. Give the run another label, or pass
  `--replace` to let it take that run's place.
- **The run is taken beside its label**, in `<label>.partial`, made only after
  the bundles are built, port 4352 is bound and the browser is up. A run that
  dies on the way (port taken, a half-edited journal file that does not
  bundle) leaves the label as it was.
- **It moves under its label only when it is whole.** A run that replaces
  another must also be sound: if any capture went wrong the earlier run is
  kept, and the new one stays in `<label>.partial` to be read (the driver says
  so). A `.partial` left by a run that was stopped is cleared by the next run
  of that label.

**`before` is the archive of today's dark scene**, the "before" column of every
before/after sheet. It lives only here, in ignored scratch: no commit holds it,
and it goes if the worktree is removed. Do not `--replace` it unless the stills
of the scene as it stood before Wave 1 are what you are taking.

## What it writes

Only under the repository's ignored `/.tmp/journal-harness/` (one level above
`src/`); it asks `git check-ignore` before it writes and refuses otherwise.

```
.tmp/journal-harness/
  bundle/                       eval.html, noeval.html, journal.<build>.js, pre.js
  <label>/report.json           what was captured and measured
  <label>/manifest.sha256       every file of the run and its SHA-256 (sha256sum -c reads it)
  <label>/<fixture>/<viewport>-<build>.png             the still, as the hook gave it
  <label>/<fixture>/<viewport>-<build>.smoke-off.png   the same frame without smoke
  <label>/<fixture>.sheet.png   the run's own contact sheet
  <label>.partial/              a run being taken, or one that was not let replace <label>
  sheets/<a>-vs-<b>/<fixture>.png, index.html          runs side by side
```

`bundle`, `baseline` and `sheets` are not usable as labels, nor is a word
ending in `.partial` or `.replaced`.

## What it captures

- Fixtures (`fixtures.ts`): `default` (header, cigar, sheet and seals, nothing
  written), `written` (the same with a page of words, so V2 has text),
  `sheet` (the scroll tile alone), `no-float` (the float colour buffer
  extension reported missing before Pixi starts).
- Viewports: 375x812, 768x1024, 1440x900, 1920x1080, at one device pixel.
- Builds: `eval` (plain Pixi, no policy) and `noeval` (the `pixi.js/unsafe-eval`
  Pixi with the bridge's tables, served under the visitor hosts' content
  security policy). Eight stills a fixture.

The page runs the real `JournalSceneDrone` against stand-ins for the hive's
services (`stand-ins.ts`). Only `scene-entry.ts` imports journal source; when
files move, that is the one file to change.

The journal's bees the hive starts with (the registry's bee, every
artifact's bee, the journal's word) are taken from the generated startup
barrel, `hypercomb-essentials/src/side-effects.ts`, as the hive takes them:
`scene-entry.ts` imports `startup:revolucionstyle.com/decor/`, and the
bundler (`bundle-journal.ts`) answers it with every line of the barrel under
that folder, in the barrel's order. A new artifact directory is in the page
once the essentials generator (`node ./scripts/run-prepare.cjs` in
`hypercomb-essentials/`) has listed its bee, with nothing in the harness
edited. The scene's own bee sleeps until its view is entered, so
`scene-entry.ts` imports it by its path.

## Stills

A still is `stage.debug.frame(at)` and nothing else. A stage without the hook
gives no still: the capture is reported as gone wrong. The running canvas is
never read for a still, because its scene time is whatever the scene's clock
said, and two runs could not be compared. (Runs taken before the hook landed
have `hook: false` in their report; their stills are marked provisional on
any sheet that shows them.)

Stills through the hook are byte stable on one machine and one GPU backend:
two runs of the same code give the same bytes (`same.ts`). They differ between
backends (SwiftShader against D3D11), so compare runs only from the same
machine and backend. Playwright's headless Chromium here renders on
SwiftShader; the report names the renderer.

A still is the canvas alone, clear where nothing is drawn; the header is page
text and is not in it. For measuring and for the sheet it is laid over the
scene's own ground, painted from the background the page reports (`ground.ts`).

## Measures

Pure functions over a still (`measures.ts`), thresholds and budgets as data
(`rubric.ts`). Luminance is WCAG relative luminance throughout.

- V1 `light`: median luminance, share of pixels under 0.05.
- V2 `legible`: contrast of ink against ground inside a box (the page the
  artifact reports).
- V7 `smoke`: luminance difference between the smoke-on and smoke-off stills
  inside the plume's box. No artifact declares that box yet, so it is the box
  the two stills differ in (`changedBox`).
- V12 `frameBudget`: median frames a second, 95th-percentile frame time, first
  lit frame. A run here is headless on software GL: with `--baseline` each
  capture gets `relative`, the ratios to the same capture of that run and the
  frame counts they rest on, and NO verdict. With a few dozen frames the 95th
  percentile is nearly the one slowest frame, and two runs of the same code
  differ by half; a longer `--bench` steadies it. V12 and BENCH are passed or
  failed only in the Integrator's bench lane (`judgeFrame`, `judgeBench` in
  `rubric.ts` are for that lane; the driver calls neither).
- `staticCounts`: texture megabytes, triangles and make time for each artifact
  and for the scene, against CT10's budgets. Make time is reported, not judged.
  They are read off `@pixi/3d`'s own fields from outside (`scene-walk.ts`, the
  one file that knows them, specced on hand-made trees). A field the library
  renamed reads as nothing, so a scene that came up with meshes and no
  triangles, or no texture, is a problem with the capture (`countsUnread`),
  never a budget passed.

## What the smoke-off still leaves out

Only what the scene says is smoke, and nothing else. `scene-entry.ts` (the one
file that knows the journal) hands the page a test, `isSmoke`: today a particle
cloud drawn over the scene (blend `normal` or `multiply`). The cigar's other
particle cloud, the ember's glow (blend `add`), stays in the smoke-off still,
so V7 is the plume alone. The rule in words is in every capture's
`open.smokeIs`, and how many nodes it hid is `smokeHidden` (0: the scene has no
smoke and no smoke-off still is written). When the cigar names its plume node
or declares its plume box, `isSmoke` in `scene-entry.ts` is the line to change.

## Limits

- Port 4352 on 127.0.0.1 only; the driver refuses and reports any request to
  another host. The browser is Playwright's Chromium with a fresh profile.
- The header is not measured (it is not in the still); V2 and V7 for the
  header stay with the judges until it is drawn in the 3D pass.
