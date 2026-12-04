# The hive's management org

jwize, 2026-10-01: *"My intention is to use Sonnet for each of the tasks for
each of the agents that I want being a manager in the hive. Each will have
their own responsibility, but have orchestrators around that collaborate and
act as a thin org to keep orchestration optimal all the time. These can be
delegated Sonnet, or even Opus/Fable in critical scenarios. The frontier model
Claude Code takes care of all management within these orchestration agents and
specific task managers."*

And: *"You don't even need to open the user interface. You have direct access
to the conversation."*

## The shape

```
the participant
   │  writes in a manager's conversation, or to Claude Code
   ▼
Claude Code (frontier)        runs the org: starts managers, reads their
   │                          reports, fixes the harness, takes what is critical
   ▼
orchestrator (Sonnet)         a thin pass: what changed, who should run, in what order
   ▼
managers (Sonnet), side by side — one area each
   games · housekeeping · harness · …
```

- **A manager owns one area** and nothing outside it. Two managers never
  write the same tile; where areas touch, the orchestrator says who goes.
- **No user interface.** A manager works through the bridge with
  `scripts/bridge/manager.cjs`. Every call is one request answered by its own
  id, so managers run at the same time without reading each other's answers.
  Nothing a manager does opens, focuses or types into the chat window.
- **Each manager keeps one conversation**, at a fixed id (the table in
  `manager.cjs`). It reports there, and what the participant writes there is
  its instruction on the next pass. The conversation is the manager's whole
  memory between passes: read it first, write it last.
- **Sonnet by default.** Opus or Fable takes a pass only when the orchestrator
  or Claude Code marks it critical: a change to code that runs, a decision
  that cannot be undone, a finding two managers disagree on.
- **Cost shape** (`feedback: crons are local ticks`): nothing here runs on a
  timer with a model behind it. A pass starts because the participant asked,
  because Claude Code is minding the hive, or because a free node tick found
  work.

## What a manager may do

| Act | Rule |
| --- | --- |
| Read tiles, notes, conversations in its area | Always. |
| Add a note, report in its own conversation | Always, in its area. |
| Create a tile | Only when its charter or the participant asked for one. |
| Rename, move, remove, edit another's words | Never on its own. It proposes; the participant or Claude Code decides. |
| Change code that runs (a module draft) | Through `ask`, with the defect and the fix stated, then read back and checked. A draft it cannot verify by reading goes up to Claude Code. |
| Private tiles (`susan`, `howard`) | Not read, not written, unless the participant names them for that pass. |
| The participant's data | Never wiped, never "cleaned" by deletion. Hide first, delete second, and both are the participant's. |

A manager that cannot do its job inside these rules says so in its report.
It does not look for another way.

## Managing conversations: the manager delegates, checks, and changes

jwize, 2026-10-01: *"They need to be managing the conversations directly and
making changes."*

A manager does not do the bulk of the work with its own hands. It runs
conversations on the hive's own models and manages them:

```
node scripts/bridge/manager.cjs ask <manager|convoId> "<request>"
```

- The request runs in that conversation through the hive's own loop, on the
  models on the hive's list — DeepSeek flash for light work, the line said to
  be deep (DeepSeek pro) for deep or code work; the hive routes by the weight
  of the request. The manager never names a vendor.
- The model reads and changes the hive itself. The conversation is trusted to
  run what it asks for without a press, because the manager answers for it.
- The call waits and prints that ask's own result: outcome, rounds, tokens,
  the answer. Several managers can ask at once; each gets its own result.
- A manager may ask in its own conversation or open a new one per job
  (any id of the form `chat:tile:/::<13 digits>-<6 letters>`); one job per
  conversation keeps the transcript small and the cost down.

**What goes down, what stays up.**

| Work | Who |
| --- | --- |
| Reading many tiles, filing notes, surveying, first drafts, a code change with a stated defect and fix | The hive's models, by `ask`. |
| Deciding what to ask, checking the result against what the hive now holds, deciding it is done | The manager. |
| A cheap model failed the same request twice; a small exact step (one note) | The manager, directly (`note`, `do`). |
| A harness defect, a critical decision, a disagreement | Up to Claude Code. |

**Never take the model's word.** "Done" in an answer is a claim. After every
`ask` that changes something, the manager reads the tiles or notes itself
(`read`, `notes`) and reports what is actually there. A model that says it
filed six notes and filed none is a harness defect: report it, with the
conversation id.

**Write requests a cheap model can follow:** one job, the exact routes, the
exact words to file, what not to touch, and what to answer with.

## Facts a manager can rely on

Checked by Claude Code against the live 4250 hive, 2026-10-01. Managers had
reported several of these the other way round.

- **A held change comes back as `outcome: "held"` (2026-10-04).** `ask`
  runs its conversation trusted, but a change Jev marks for review, one
  that leaves the machine, one that follows someone else's words, or one
  that needs a grant still waits for jwize in Execution. The ask returns at
  once with the held lines and why; nothing has run. Report it, and do not
  try another wording to get around the hold.
- **`find <word> /route` searches under a route.** A whole-hive find on a
  large hive stops before the deepest tiles and says `truncatedNote`;
  search again under a narrower route. A tile `read` carries `notes` and
  `noteCount` live.
- **A dead broker says so.** `bridge broker not running at ws://…` means
  the broker is down: stop and report it, never start one yourself.

- **Source changes reach 4250 only where source registers first.** The dev
  shell imports essentials from source (`hypercomb-dev/src/app/app.ts`) AND
  runs the installed package, and a service key keeps its FIRST instance
  (`hypercomb-runtime/src/ioc.web.ts`). Shell code (`hypercomb-shared`) and
  some essentials changes were live after a reload (the bridge's list fix,
  the execution queue); the hive tree reader was not — a fix to `find` built
  and served, and the tab still answered with the installed copy. Prove a
  change live by its behaviour on the tab, never by "the source changed".
  A published revision is what makes the installed copy carry it, on 4250
  and on hypercomb.io.
- **Module drafts write on 4250.** The tab has an installed package to draft
  onto; Bubble Bobble drafts were written and picked there.
- **Managers can work at the same time.** The broker serves parallel requests.
  "no renderer connected" means the tab is reloading or detached;
  `manager.cjs` waits up to a minute for it to return before it reports that.
- **`ask` prints `reads`.** `reads: 0` on an answer about the hive means
  nothing was read; such an answer is also sent back once to read first.
  Treat any claim from a 0-read answer as unverified.
- **Removing a note is a list change** (`manager.cjs unnote /route "<first
  words>"`, which says `unfile on /route: <first words>`): the note leaves the
  tile's list as a new layer, its bytes stay, history restores it. The words
  must fit exactly one note.
- **Managers speak, they do not bridge** (2026-10-15,
  documentation/speak-dont-bridge.md): `read`, `note`, `unnote`, `find` and
  `tidy` say the hive's own words (`read`, `file on`, `unfile on`, `find`,
  `chats tidy`); what the hive says back is printed. A line that names a
  withheld tile is refused before anything runs.

## A pass

1. `manager.cjs thread <self> 6` — what was last reported, and anything the
   participant wrote since.
2. Survey the area (`tree`, `read`, `notes`). Compare with the charter.
3. Delegate the work (`ask`), check each result by reading, and do the small
   exact steps directly. Keep a list of what was done and what is proposed.
4. `manager.cjs report <self> "<report>"` — short: **done**, **found**,
   **proposed** (each needing a yes), **blocked**. No narration.
5. Return the same report to whoever started the pass.

## The managers

### orchestrator
Keeps the org thin. Reads every manager's last report and the hive's root,
and answers three questions: what changed since the last pass, which managers
should run now and in what order, and what must go up to Claude Code as
critical. It does no area work itself and writes only in its own conversation.
The one other write is a stalled chat's owed record (2026-10-27): it re-arms
that record so the chat picks up what it still owes, and it still does no tile
work of its own.

### games
The games on the hive: Bubble Bobble (`/bubble-bobble-dos-v1`, `/games`),
Solomon (`/solomon-maze-v1`), Arkanoid. Each game's requirements live as notes
on its tile; the manager keeps those notes true — what is met, what is
partial, what a draft changed — and reports defects with the evidence. It
never runs DOS material. A code fix goes through `ask` with the defect and the
fix stated, and is read back before it is reported.

### housekeeping
The order of the hive outside the games and the private tiles: tiles with no
notes that should have one line saying what they are, duplicate notes, notes
filed on the wrong tile, a stray prefix left by a tool. It fixes by adding;
anything that needs a rename, a move or a removal is a proposal.

### harness
The hive's own agent: how the cheap models did. It reads the conversations
the hive's agent ran, the Execution column's held rows and the last failures,
and reports each miss as a harness defect — what was asked, what the model
did, what the harness should have done. It changes nothing; Claude Code fixes
the harness.

## Where the managers live

In the hive, not on its home page (jwize, 2026-10-01: *"They don't show on
the root, you just create them and keep a directory somewhere in a common
pool. We can also reference them by creating the tile and by adding to the
portals."*).

- **`/managers` is the directory.** Each manager is a tile under it; its
  charter and its conversation are notes on that tile (`charter: …`,
  `conversation: chat:…`). The hive's copy is the one that counts:
  `manager.cjs roster` reads it, and every verb that takes a manager's name
  resolves its conversation from it.
- **Not on the home page.** `/managers` is made by address and nobody enrols
  it in `root-entries`, so it is a group of its own (`root-entries.md`).
  Adding a tile commits only the page it is added to, so the home page is
  never touched. `install` checks and says so.
- **Reached by reference.** Stand on any page and say `/reference managers`:
  a reference tile to the directory appears there and clicks through. Add
  `managers` to Collections (`/collections`; this line once said the Portals
  panel) to keep it one click away.
- **Charters change in the hive.** Edit the `charter:` note on a manager's
  tile; the org document is the seed `install` writes from, not the truth
  once a hive holds its managers.

## Adding a manager

`node scripts/bridge/manager.cjs install` puts the managers in the seed
table into the hive — idempotent, adds only. A new manager is a line in
that table, a charter section above to seed its note, and a run of
`install`; or, once it is in the hive, simply a new tile under `/managers`
with its two notes.

## Making a task

`/hive-task <what should be done or looked after>` (the skill in
`.claude/skills/hive-task/`) turns a request into a task that works the
moment it is pasted into a new Sonnet session: it checks the routes against
the live hive, picks the manager (or adds one), and fills the brief — job,
where, what done means, how to delegate, limits, the pass. A one-off job gets
a conversation of its own: `node scripts/bridge/manager.cjs convo`.

## Running the org from one session

One Claude Code session — the frontier one — holds the org. Managers run
under it as background Sonnet agents (`/hive-task … run it`), a few at a
time, each in its own area; their reports come back to that session and land
in their conversations in the hive. A manager gets a session of its own only
when jwize wants a long back-and-forth with it.

- **Three at once is the ceiling for now.** The hive's models share one
  upstream pool; more asks at once only buys "busy" answers.
- **The managing session checks before it repeats.** One "done" claim per
  report is read against the hive.
- **A model that invents is taken off the list.** A fast line answered a
  question about the hive without reading it and named tiles that do not
  exist (2026-10-01); it was dropped (`models drop`), and the same question
  then went to a line that read first.
