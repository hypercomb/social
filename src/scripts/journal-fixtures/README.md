# Journal fixtures (W0-15)

A place for every proof of the cigar journal build to run that is not jwize's
hive: a port table, three fixture keys, two fixture hosts on loopback, and a
seeding that fills a fresh browser profile on a dev shell with a journal.
Plan: `documentation/cigar-journal-master-plan.md`, sections 5.4 and 9.1.

Every command runs from `ROOT` (the monorepo's `src/`). Everything generated
(keys, host content, logs, the worker bundle, browser profiles, reports) goes
under `<repo>/.tmp/W0-15/`, which git ignores:

```bash
git check-ignore -v ../.tmp/W0-15/keys.json     # .gitignore: **/.tmp/
```

Never used, never probed, never seeded: **4250** (jwize's dev shell and hive),
**7777** (the machine relay), **4297** (in use), and 4298, 4299 (seen in use
beside it), and the fixed ports the repo's own scripts bind: 4270
(`hypercomb-shim` `start`), 4290 (`docs`), 4336 (`revolucion:preview`).
`ports.json` lists them under `never`.

## Set-up check

```bash
npx tsx scripts/journal-fixtures/setup-check.ts        # --json for the report
```

It only checks, and changes nothing: `node_modules` is there and resolves what
the fixtures and the dev shell need, Playwright's own Chromium is installed,
`hypercomb-core/dist/index.js` exists and is not older than core's source.
It never makes a junction and never builds. When core's build is older than its
source, the remedy is `npm run build:core`, which is the orchestrator's to run.
It also says where `@hypercomb/core` leads through `node_modules`: in a
worktree that is the shared install's checkout, not this tree.

## Ports

A seat's ordinal `n` (its package id in `ports.json` under `seats`) gives it
dev shell `4250 + n`, fixture relay `4400 + n`, fixture worker `4600 + n`.
W0-15 is `n = 1`: 4251, 4401, 4601.

```bash
npx tsx scripts/journal-fixtures/check-ports.ts --seat W0-15   # one seat
npx tsx scripts/journal-fixtures/check-ports.ts                # every seat
npx tsx scripts/journal-fixtures/check-ports.ts --table        # the table only, nothing probed
```

Exit 0 when the table is sound and every port asked about is free.

Sound includes the repo's own scripts: every `package.json` at `ROOT` and two
folders below is read, and no seat may sit on a port one of its scripts binds,
unless the script is that seat's own dev shell (`hypercomb-dev`'s `ng serve`
on a dev port, such as `start:4251`) or `ports.json` keeps the port for that
seat under `scriptPorts`. That is why ordinals 20, 40 and 86 are holes and
W1-05, W1-25 and W3-02 sit at 113, 114 and 115. One port is kept: **4260**,
W0-09's dev port, which `hypercomb-web`'s `start:4260` also binds. W0-09 keeps
it through Stage 0A (it may be running there); never run that script beside
W0-09's dev shell, and move W0-09 to a fresh ordinal when the stage ends.

## Keys

```bash
npx tsx scripts/journal-fixtures/keys.ts            # make once, show the public keys
npx tsx scripts/journal-fixtures/keys.ts --renew    # three new ones (restart hosts, reseed)
```

| name | role |
|---|---|
| ana | the fixture hive's own participant; the relay's writer; a friend of the worker |
| ben | the publisher bound to the worker's zone; a stranger to the relay |
| cleo | a friend of the worker; a stranger to the relay |

Kept in `<repo>/.tmp/W0-15/keys.json`. A secret is never printed.

## The two fixture hosts

| host | origin | what it is |
|---|---|---|
| relay | `http://127.0.0.1:4400+n` | `hypercomb-relay/relay.js` unchanged, as a child: events in memory, content dir under the scratch root, writer ana, `--allow-participants`, `--allow-private-sources`, preloaded with `loopback-only.mjs` (binds 127.0.0.1, connects to loopback only) |
| worker | `http://localhost:4600+n` | `hypercomb-relay/blossom-worker/worker.js` bundled into the scratch root and answered over `node:http`, with in-memory R2 and KV stand-ins; zone `localhost`, publisher ben, friends ana and cleo, `AUTO_GRANT=0`; every `fetch` it makes is fenced to loopback |

```bash
npx tsx scripts/journal-fixtures/hosts.ts start  --seat W0-15   # in the background; returns when both answer
npx tsx scripts/journal-fixtures/hosts.ts status --seat W0-15
npx tsx scripts/journal-fixtures/hosts.ts stop   --seat W0-15   # returns when both ports are free
npx tsx scripts/journal-fixtures/hosts.ts run    --seat W0-15   # the same pair in the foreground, Ctrl+C stops
```

`start` begins with nothing held; `--keep` keeps the relay's content dir.
State, beat and logs: `<repo>/.tmp/W0-15/run/<n>/`.

Who is up is proved, never read off a pid (`lib/holder.ts`). The background
holder makes a random nonce, writes it into `state.json`, answers it on the
seat's own worker port at `/.journal-fixture/holder`, and rewrites a `beat`
file every 200 ms until it has stopped. `start`, `status`, `stop` and `run`
count the holder as up only when it answers its nonce there. `stop` asks it to
stop (a stop file) and ends it only when it was proved and is still beating
with its nonce. A state file nobody answers for (a holder that was hard-killed,
a reboot, a pid Windows has handed to something else) is removed as stale and
NOTHING is killed. The relay child is never killed by its pid: it ends when its
holder goes (`loopback-only.mjs`).

### The proof

```bash
npx tsx scripts/journal-fixtures/prove-hosts.ts --seat W0-15    # report: .tmp/W0-15/reports/prove-hosts-1.json
```

Ports free, both hosts up, then **a row posted to one host is read from the
other origin**, in the one reading the hosts' code allows on loopback: ben posts
a `journal:entry` row (row, list, signed index) to the worker only; ana, the
relay's writer, signs `follow:localhost:<port>` and lists `pool:journal:entry`
on the relay; a reader asking only the relay's origin then gets ben's listing,
his index unchanged and the row's bytes (`relay.js` `pickUpOffered`, the relay
half of B2). Nothing is pushed to the relay. Then both stop and both ports are
free again.

Not proved, and shown not to happen: the other direction. The worker reads a
followed zone over `https://` only (`worker.js` `pickUpOffered`), so a row
posted to the relay stays on the relay; a reader asking both origins sees both
(the union). The relay carries the row, not what the row names: the journal
document stays on the worker (B3 is the worker's).

## The seeding

```bash
npx tsx scripts/journal-fixtures/seed-hive.ts --dry-run                          # the plan; no browser, nothing touched
npx tsx scripts/journal-fixtures/seed-hive.ts --origin http://localhost:4251     # one fresh profile
npx tsx scripts/journal-fixtures/seed-hive.ts --seat W0-15 --twice               # fresh, again (must say nothing), a second fresh; compared
```

Options: `--as ana|ben|cleo|none` (default ana: the hive is that fixture
participant from its first run), `--profile <name>`, `--again`, `--headed`,
`--json`. Report: `.tmp/W0-15/reports/seed-hive-<n>.json`.

It makes `/cigar-journal`, marks it with `/journal here`, makes one child per
trait the hive's journal view declares (today's ten), keeps the journal's words
on `scroll`, and makes four entry tiles (`<cigar>-<date>-<suffix>`, plan D-4),
each with its words in its own `page` slot. Every tile and the mark are lines
said at the command line, sent as the shell's own doors send a line
(`command:submit` with `emitTransient`, never `emit`, so a command line mounted
later can never run it a second time). The words are the one step that is not
a line: the seeding makes the scene's own two calls (`Store.putResource`, then
`LayerCommitter.update` naming only the `page` slot), as the scene does when
the pen is put down. A step whose end is already there is skipped. A seeding
reads the tree back, reloads the page and reads it again.

It works whether the journal loads at boot (today) or sleeps until it is
wanted (after the carve, plan 5.1):

- It waits only for the shell's own services, the `page` slot and the word
  `journal`, awake or listed asleep by the loader. Never for the view or the
  queen.
- It makes and marks the journal tile first. Saying `/journal here` wakes a
  queen that sleeps until her word.
- Whether a tile is a journal is read from the mark on its own layer
  (`DecorationService.list`, kind `visual:journal:scene`, or whatever the
  view's descriptor names once it is known), not from the view.
- Only then does it ask what the view declares. A view that is asleep is woken
  by the loader's own call (`ScriptPreloader.wakeView`, what entering the view
  calls; no line is said). If that is not offered, it says `/journal` and
  `/journal off` (reported as `looked`; nothing in the hive changes). When the
  view still declares nothing, today's ten are used and the tree reports it.
  After the reload the view is woken again the same way before the reading.

How a trait is counted as held: the hive's trait service (`@hypercomb/Traits`)
answers only for a tile it gives traits to, one that opens as the view by an
`opens` default or has a trait opened on it (`commands/trait-read.ts`). The
journal's own mark is not read there, so today `resolveAt` answers nothing for
the seeded tile, and a trait is held by the child of its name (the report says
so in a note). Where the service does answer, every trait must resolve as
`child`.

The browser is Playwright's own Chromium with a fresh profile under
`.tmp/W0-15/profiles/`. All its traffic, loopback included, goes through a
fence on 127.0.0.1 that passes the one origin and nothing else, and refuses on
that origin the paths its server forwards onward (`/anthropic`,
`/claude-bridge-health`, from `hypercomb-dev/proxy.conf.cjs`). Port 4250 is
refused before anything starts.

### The dev shell

The seeding starts no dev shell. Start one on the seat's dev port, never with
`npm start` (its `prestart` builds core and essentials, runs the generators,
and probes and may start a relay on 7777):

```bash
cd hypercomb-dev && npx ng serve --port 4251 --host localhost --configuration development --no-hmr
```

`npm run start:4251` in `hypercomb-dev` is the same line (no pre-step runs for
it). At most six dev shells at once (`ports.json` `maxDevShells`). Stop it when
the seeding is done.

## Checks

```bash
npx tsc -p scripts/journal-fixtures/tsconfig.json          # the fixtures' own typecheck (the build does not check scripts)
npx vitest run scripts/journal-fixtures/                   # every spec; the browser one skips
JOURNAL_FIXTURES_BROWSER=1 npx vitest run scripts/journal-fixtures/seed-run.browser.spec.ts
```

The browser spec runs the seeding in Playwright's Chromium against a stand-in
page (`lib/stand-in-shell.ts`), not a hive: it proves the seeding's machinery
(launch, fence, steps, reload, a second run that says nothing, a second profile
with the same fingerprint), and nothing about the real shell. The stand-in's
bus replays as core's does and its command line is mounted again after every
line, so a line sent with `emit` would come back to it ("ran a line twice").
It runs the journal awake (today), asleep (the loader wakes the view),
asleep with no loader wake (the view is entered and left) and absent.
`in-page.spec.ts` holds the same rules without a browser.
