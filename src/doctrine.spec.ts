// doctrine.spec.ts — signature-primitive ratchets
//
// Mechanical guards against backward drift on the core doctrine
// (see documentation/optimize-phase.md and documentation/
// signature-primitive-audit-2026-07.md). Each check compares the set of
// files matching a forbidden pattern against a FROZEN allowlist:
//
//   - a file appearing that is NOT in the list  → new drift. Fix the
//     code; never extend the list.
//   - a listed file no longer matching          → debt paid. Remove it
//     from the list so the ratchet clicks tight.
//
// The lists may only shrink.

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, existsSync, type Dirent } from 'fs'
import { dirname, join, relative, resolve } from 'path'
import { spawnSync } from 'child_process'
import { createRequire } from 'module'
import { BARE_WORD_POOL_MEANINGS, LEGACY_DIRECTORIES, RETIRED_POOL_MEANINGS, SCOPED_POOL_MEANINGS } from '@hypercomb/core'

const ROOT = __dirname
const REPO_ROOT = join(ROOT, '..')

// Every package + shell; worktrees/dist/node_modules excluded.
//
// A RATCHET ONLY HOLDS WHAT IT CAN SEE, so a package missing from this list is
// not merely unchecked — it is an exit. When `hypercomb-runtime` was split out
// of `hypercomb-shared/core` and this list was not extended with it, three
// ratchets reported their `store.ts` entries as DEBT PAID: the file had not
// been cleaned up, it had walked out of the room, and pruning those entries as
// the message invites would have sealed the debt in permanently. Adding a
// package here is part of creating one.
const SCAN_DIRS = [
  'hypercomb-core/src',
  'hypercomb-shared',
  'hypercomb-runtime/src',
  'hypercomb-shim/src',
  'hypercomb-legacy/src',
  'hypercomb-essentials/src',
  'hypercomb-essentials/scripts',
  'hypercomb-web/src',
  'hypercomb-dev/src',
  'hypercomb-avatars/src',
  'hypercomb-sdk/src',
  'hypercomb-cli/src',
]

const SKIP_DIRS = new Set(['node_modules', 'dist', '.angular', '.claude'])

/** SOURCE only. `.d.ts` files are EMITTED ARTIFACTS — a declaration file is a
 *  shadow of the source beside it, so scanning one double-counts a file that
 *  is already scanned (and, being gitignored, it may or may not exist on any
 *  given checkout — a ratchet whose result depends on whether someone has run
 *  `tsc` lately is not a ratchet). Same category as skipping `dist`. */
const isSource = (name: string): boolean =>
  name.endsWith('.ts')
  && !name.endsWith('.d.ts')
  && !name.endsWith('.spec.ts')
  && !name.endsWith('.test.ts')

const stripComments = (src: string): string =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1')

// ─── ONE READ OF THE TREE, SHARED BY EVERY RATCHET ─────────────────────────
//
// Nearly every ratchet below scans the same ~2,400 source files (~30 MB), and
// each used to list and read them for itself: over forty full passes,
// which made this file take 30 s alone and a minute under load, and pushed
// single ratchets past vitest's 5 s default timeout (the suite's own, before
// vitest.config.ts raised it to 20 s) in a full run. So each directory
// is listed once, each file read once and stripped of comments once, and
// every walker reads through these memos.
//
// Nothing is FILTERED here. Each walker keeps its own rules — which names it
// takes, which directories it skips, whether a directory it cannot list is
// skipped or fails the test — so what each ratchet sees is unchanged; only
// the I/O is shared. A failed list or read is never cached: it throws again
// for the next caller, whose own try/catch decides what it means.
const listed = new Map<string, Dirent[]>()
const entriesOf = (dir: string): Dirent[] => {
  let entries = listed.get(dir)
  if (!entries) {
    entries = readdirSync(dir, { withFileTypes: true })
    listed.set(dir, entries)
  }
  return entries
}

const texts = new Map<string, string>()
/** The file's bytes as UTF-8 text, read once per run. */
const textOf = (file: string): string => {
  let text = texts.get(file)
  if (text === undefined) {
    text = readFileSync(file, 'utf8')
    texts.set(file, text)
  }
  return text
}

const codes = new Map<string, string>()
/** The file's text with comments stripped, stripped once per run. */
const codeOf = (file: string): string => {
  let code = codes.get(file)
  if (code === undefined) {
    code = stripComments(textOf(file))
    codes.set(file, code)
  }
  return code
}

const rootPaths = new Map<string, string>()
/** The file's path from ROOT with forward slashes — the spelling every
 *  allowlist uses. */
const fromRoot = (file: string): string => {
  let path = rootPaths.get(file)
  if (path === undefined) {
    path = relative(ROOT, file).replace(/\\/g, '/')
    rootPaths.set(file, path)
  }
  return path
}

const walked = new Map<string, readonly string[]>()
/** Every source file under `dir` (see `isSource`), skipping SKIP_DIRS.
 *  Throws when `dir` (or a directory under it) cannot be listed. */
const walk = (dir: string): readonly string[] => {
  let files = walked.get(dir)
  if (!files) {
    const out: string[] = []
    const visit = (at: string): void => {
      for (const entry of entriesOf(at)) {
        if (entry.isDirectory()) {
          if (!SKIP_DIRS.has(entry.name)) visit(join(at, entry.name))
        } else if (isSource(entry.name)) {
          out.push(join(at, entry.name))
        }
      }
    }
    visit(dir)
    files = out
    walked.set(dir, files)
  }
  return files
}

/** Every source file under each of `dirs` (relative to ROOT), in order. A
 *  directory that cannot be walked is skipped whole — the rule every scan
 *  over SCAN_DIRS has always kept. */
const sourcesIn = (dirs: readonly string[]): string[] => {
  const files: string[] = []
  for (const dir of dirs) {
    let found: readonly string[]
    try { found = walk(join(ROOT, dir)) } catch { continue }
    for (const file of found) files.push(file)
  }
  return files
}

// The shared read happens HERE, before the first ratchet, rather than inside
// whichever ratchet happens to run first: it is setup every ratchet shares,
// and charged to one of them it ate most of that ratchet's budget on a
// loaded machine (vitest's 5 s default then; vitest.config.ts now gives a
// test 20 s and a hook such as this one 40 s). A file that cannot be read is
// left for the ratchet that reads it to report, exactly as before.
beforeAll(() => {
  for (const file of sourcesIn(SCAN_DIRS)) {
    try { codeOf(file) } catch { /* reported by the ratchet that reads it */ }
  }
})

// The memos hold the tree's text twice over, raw and stripped — well over a
// hundred MB. Let it go with this file, even in a runner that keeps modules
// alive from one test file to the next.
afterAll(() => {
  listed.clear()
  texts.clear()
  codes.clear()
  rootPaths.clear()
  walked.clear()
})

/** ONE line, minus any trailing `//` comment — for the line-oriented scans.
 *  `[^:'"\`]` keeps `https://` and a colon-scoped meaning intact. Deliberately
 *  not `stripComments`: a whole-file `/*…*\/` sweep can span a real block when
 *  some string happens to hold the opening token, and a scan that silently
 *  loses a region is worse than one that reads a comment. */
const lineCode = (line: string): string => line.replace(/(^|[^:'"`])\/\/.*$/, '$1')

type Hit = { file: string }

const filesMatching = (pattern: RegExp): string[] => {
  const hits = new Set<string>()
  for (const file of sourcesIn(SCAN_DIRS)) {
    if (pattern.test(codeOf(file))) hits.add(fromRoot(file))
  }
  return [...hits].sort()
}

const assertRatchet = (actual: string[], allowed: string[], rule: string): void => {
  const allowedSet = new Set(allowed)
  const actualSet = new Set(actual)
  const drift = actual.filter(f => !allowedSet.has(f))
  const paid = allowed.filter(f => !actualSet.has(f))
  const msg =
    (drift.length ? `\nNEW DRIFT (${rule}) — fix the code, never extend the allowlist:\n  ${drift.join('\n  ')}\n` : '') +
    (paid.length ? `\nDEBT PAID (${rule}) — remove from the allowlist so the ratchet clicks:\n  ${paid.join('\n  ')}\n` : '')
  expect(drift.concat(paid), msg).toEqual([])
}

/** How many times `pattern` (global) occurs per file, comments stripped. */
const countsMatching = (pattern: RegExp): Record<string, number> => {
  const counts: Record<string, number> = {}
  for (const file of sourcesIn(SCAN_DIRS)) {
    const n = (codeOf(file).match(pattern) ?? []).length
    if (n) counts[fromRoot(file)] = n
  }
  return counts
}

/** The per-SITE ratchet: a file may never gain an occurrence, and a file that
 *  sheds one must have its allowance lowered so the ratchet clicks. Returns the
 *  problems (empty when clean), so several rules report in one failure.
 *  `home` names where the allowance lives, so DEBT PAID says what to edit. */
const countRatchet = (actual: Record<string, number>, allowed: Record<string, number>, rule: string, fix: string, home = 'doctrine.storage-writes.json'): { problems: string[]; msg: string } => {
  const drift = Object.entries(actual)
    .filter(([file, n]) => n > (allowed[file] ?? 0))
    .map(([file, n]) => `${file}: ${n} (allowed ${allowed[file] ?? 0})`)
  const paid = Object.entries(allowed)
    .filter(([file, n]) => (actual[file] ?? 0) < n)
    .map(([file, n]) => `${file}: ${actual[file] ?? 0} (allowed ${n}) — lower it${actual[file] ? '' : ', or remove the entry'}`)
  const msg =
    (drift.length ? `\nNEW DRIFT (${rule}) — ${fix}; never raise an allowance:\n  ${drift.join('\n  ')}\n` : '') +
    (paid.length ? `\nDEBT PAID (${rule}) — update ${home} so the ratchet clicks:\n  ${paid.join('\n  ')}\n` : '')
  return { problems: drift.concat(paid), msg }
}

describe('doctrine ratchets', () => {
  it('raw storage writes may only shrink — durable state goes through the store', () => {
    // documentation/layer-pattern-audit.md, phase 2. State that persists is a
    // list item with history behind it: a layer commit, or `putPoolDoc` (a
    // participant's save keeps every version; what the software writes on its
    // own passes `keep: 'current'`). A raw OPFS delete, a raw OPFS write, or a
    // localStorage key is how state escapes that pattern — the audit found
    // dozens. Every site counted on 2026-10-07 is frozen PER FILE in
    // doctrine.storage-writes.json.
    const allowed = JSON.parse(readFileSync(join(ROOT, 'doctrine.storage-writes.json'), 'utf8')) as Record<string, Record<string, number>>
    const results = [
      countRatchet(countsMatching(/\.removeEntry\(/g), allowed['removeEntry'], 'removeEntry',
        'hide first (documentation/hide-first-delete-second.md); a document that replaces itself passes keep: \'current\''),
      countRatchet(countsMatching(/\.createWritable\(/g), allowed['createWritable'], 'createWritable',
        'write through the store: a layer commit, putResource, or putPoolDoc'),
      countRatchet(countsMatching(/localStorage\??\.setItem\(/g), allowed['localStorage.setItem'], 'localStorage.setItem',
        'durable state belongs in a pool of meaning (putPoolDoc / ParticipantDocument), never a browser key — '
        + 'except a credential: its only home is this device\'s localStorage (llm-keys.ts, nostr-signer.ts, '
        + 'change-channel.ts, the shim\'s device-key.ts) and it never moves into a pool'),
    ]
    expect(results.flatMap(r => r.problems), results.map(r => r.msg).join('')).toEqual([])
  })

  it('a command is never sent on the last-value-replay channel', () => {
    // EffectBus.emit() stores the payload and hands it to EVERY later
    // subscriber (effect-bus.ts, on()). That is right for a STATE and wrong for a
    // COMMAND: a bee that wakes late re-ran the last chord (`history.undo`,
    // `selection.remove`) because `keymap:invoke` was sent with emit(). A command
    // goes out with `EffectBus.emitTransient` (no replay).
    //
    //   `:invoke`  -> never. A chord / command stream is always transient.
    //   `:submit` `:remote-submit` and the `REMOTE_SUBMIT` constant -> never.
    //     A LINE TO RUN is a command too: replayed, it ran again on whatever
    //     command line subscribed next, so a toast pressed before the command
    //     line was up ran its word later, unasked. Every listener of these is
    //     the command line, mounted at boot: none is a door that needs replay.
    //   `:open` `:toggle` `:run` -> frozen below: today's emit()/emitEffect()
    //     sites. Many are DOORS - the listener is a lazily loaded view that
    //     is made by the first press, and the bus's replay of that press is what
    //     opens it (providers-window.door.spec.ts) - so each entry leaves only
    //     after its listener is shown to be mounted at boot, or its door is
    //     taught to carry the press itself. The list may only shrink.
    const sent = /\b(?:emit|emitEffect)\(\s*(?:'[^']*:(invoke|remote-submit|submit|open|toggle|run)'|(REMOTE_SUBMIT)\b)/
    const NEVER: ReadonlySet<string> = new Set(['invoke', 'remote-submit', 'submit', 'REMOTE_SUBMIT'])
    const offenders = (kind: (word: string) => boolean): string[] => {
      const hits = new Set<string>()
      for (const file of sourcesIn(SCAN_DIRS)) {
        for (const m of codeOf(file).matchAll(new RegExp(sent.source, 'g'))) {
          if (kind(m[1] ?? m[2] ?? '')) hits.add(fromRoot(file))
        }
      }
      return [...hits].sort()
    }
    assertRatchet(offenders(word => NEVER.has(word)), [], 'command stream sent with emit() instead of emitTransient()')
    assertRatchet(offenders(word => !NEVER.has(word)), [
      'hypercomb-essentials/src/assistant/agent-log-action.drone.ts',
      'hypercomb-essentials/src/assistant/agent-panel.view.ts',
      'hypercomb-essentials/src/assistant/ai-key.drone.ts',
      'hypercomb-essentials/src/assistant/claude-bridge.worker.ts',
      'hypercomb-essentials/src/assistant/conversation.queen.ts',
      'hypercomb-essentials/src/assistant/harness-tiles.ts',
      'hypercomb-essentials/src/assistant/llm.drone.ts',
      'hypercomb-essentials/src/assistant/llm.queen.ts',
      'hypercomb-essentials/src/assistant/models.queen.ts',
      'hypercomb-essentials/src/assistant/providers-window.view.ts',
      'hypercomb-essentials/src/assistant/skills-window.view.ts',
      'hypercomb-essentials/src/comfy/comfy.queen.ts',
      'hypercomb-essentials/src/commands/aliases/aliases.queen.ts',
      'hypercomb-essentials/src/commands/annotate.queen.ts',
      'hypercomb-essentials/src/commands/ask.queen.ts',
      'hypercomb-essentials/src/commands/background.queen.ts',
      'hypercomb-essentials/src/commands/keywords.queen.ts',
      'hypercomb-essentials/src/commands/lanes.queen.ts',
      'hypercomb-essentials/src/commands/rewind.queen.ts',
      'hypercomb-essentials/src/commands/slash-behaviour.drone.ts',
      'hypercomb-essentials/src/commands/upgrade.queen.ts',
      'hypercomb-essentials/src/commands/visual-bee-icons.ts',
      'hypercomb-essentials/src/commands/website.queen.ts',
      'hypercomb-essentials/src/files/file-drop.drone.ts',
      'hypercomb-essentials/src/format/format.queen.ts',
      'hypercomb-essentials/src/guide/guide.queen.ts',
      'hypercomb-essentials/src/keyboard-desk/keyboard.queen.ts',
      'hypercomb-essentials/src/link/link-open.worker.ts',
      'hypercomb-essentials/src/link/youtube-metadata-queue.ts',
      'hypercomb-essentials/src/presentation/avatars/agent-bee.drone.ts',
      'hypercomb-essentials/src/presentation/tiles/image-update-badge.drone.ts',
      'hypercomb-essentials/src/presentation/tiles/launcher-view.drone.ts',
      'hypercomb-essentials/src/presentation/tiles/layer-deck.drone.ts',
      'hypercomb-essentials/src/presentation/tiles/site-view.drone.ts',
      'hypercomb-essentials/src/presentation/tiles/square-tile-view.drone.ts',
      'hypercomb-essentials/src/presentation/tiles/tile-overlay.drone.ts',
      'hypercomb-essentials/src/recording/recording.queen.ts',
      'hypercomb-essentials/src/revolucionstyle.com/journal/journal-entry.drone.ts',
      'hypercomb-essentials/src/sharing/community.queen.ts',
      'hypercomb-essentials/src/sharing/folder-sync.queen.ts',
      'hypercomb-essentials/src/sharing/host-directory.view.ts',
      'hypercomb-essentials/src/sharing/images.queen.ts',
      'hypercomb-essentials/src/sharing/tile-images.drone.ts',
      'hypercomb-essentials/src/substrate/substrate.queen.ts',
      'hypercomb-essentials/src/tutorial/lessons/expert.lessons.ts',
      'hypercomb-essentials/src/tutorial/tutorial.queen.ts',
      'hypercomb-essentials/src/workflow/workflow.queen.ts',
      'hypercomb-essentials/src/world-models/world-models.queen.ts',
      'hypercomb-runtime/src/chat-window/ui/chat-window/chat-window.ts',
      'hypercomb-shared/ui/command-line/command-line.component.ts',
      'hypercomb-shared/ui/context-window/context-window.component.ts',
      'hypercomb-shared/ui/controls-bar/controls-bar.component.ts',
      'hypercomb-shared/ui/edit-actions/edit-actions.component.ts',
      'hypercomb-shared/ui/features-viewer/features-viewer.component.ts',
      'hypercomb-shared/ui/layout-designer/layout-designer.component.ts',
      'hypercomb-shared/ui/mesh-modal/mesh-modal.component.ts',
      'hypercomb-shared/ui/notes-strip/notes-strip.component.ts',
      'hypercomb-shared/ui/references-window/references-window.component.ts',
      'hypercomb-shared/ui/shell-surfaces/shell-surfaces.component.ts',
      'hypercomb-shared/ui/shortcut-sheet/shortcut-sheet.component.ts',
      'hypercomb-shared/ui/upgrade-indicator/upgrade-indicator.component.ts',
      'hypercomb-shared/ui/workflow-designer/workflow-designer.component.ts',
    ], 'open / toggle / run command sent with emit() instead of emitTransient()')
  })

  it('page-key wipes, forced renders and stray buffer writes may only shrink — invalidation names cells (V2, V3, V7)', () => {
    // documentation/single-paint.md. A handler that wipes `renderedCellsKey`
    // or arms `#forceNextRender` asks for a FULL pass over the page. The rule
    // is that invalidation names cells (`#dirty(label)`) and the page is
    // wiped only by a location or layout-mode change (`#dirtyAll`), whose
    // call sites are frozen too so the debt cannot simply move there. And
    // nothing writes geometry outside the drain: every `#pushBuffer` and
    // `#writeCell*` outside the ledger's two hands (`#writeAttr`,
    // `#pushAttrs`) is a second owner, counted here until it is folded in.
    // Every site counted on 2026-11-04 is frozen PER FILE in
    // doctrine.paint-wipes.json: never raise a count, delete the entry at zero.
    const home = 'doctrine.paint-wipes.json'
    const allowed = JSON.parse(readFileSync(join(ROOT, home), 'utf8')) as Record<string, Record<string, number>>
    const results = [
      countRatchet(countsMatching(/renderedCellsKey = ''/g), allowed["renderedCellsKey = ''"], "renderedCellsKey = ''",
        'name the cells that changed with #dirty(label); the page key is wiped only for a location or layout-mode change (#dirtyAll)', home),
      countRatchet(countsMatching(/#forceNextRender = true/g), allowed['#forceNextRender = true'], '#forceNextRender = true',
        'a forced full pass is a page-wide invalidation; dirty the cells and let the drain write them', home),
      countRatchet(countsMatching(/#dirtyAll\(/g), allowed['#dirtyAll('], '#dirtyAll(',
        'a page-wide invalidation is legal for a location or layout-mode change only; anything else names its cells', home),
      countRatchet(countsMatching(/#pushBuffer\(/g), allowed['#pushBuffer('], '#pushBuffer(',
        'buffers are pushed once per drain (#pushAttrs); mutate state, #dirty the labels and let the drain push', home),
      countRatchet(countsMatching(/#writeCell(?:Scalar|Rgb|Vec4)\(/g), allowed['#writeCell(Scalar|Rgb|Vec4)('], '#writeCell(Scalar|Rgb|Vec4)(',
        'slots are written from their plan by the drain (#slotPlanFor → #writeAttr); fold the writer into the plan', home),
    ]
    expect(results.flatMap(r => r.problems), results.map(r => r.msg).join('')).toEqual([])
  })

  it('reserved scratch workspaces are ignored without hiding ordinary source', () => {
    // This is a behavior check, not a text check: it proves Git will contain a
    // future accidental checkout/dependency tree even when it is created deep
    // inside a package. `--no-index` lets nonexistent probes be checked without
    // creating the very residue this doctrine guards against.
    const ignored = [
      '.tmp/doctrine-probe/node_modules/pkg/index.js',
      'src/hypercomb-dev/.tmp-doctrine-probe/node_modules/pkg/index.js',
      'src/hypercomb-dev/.scratch-doctrine-probe/report.json',
      'src/hypercomb-dev/.audit-doctrine-probe/checkout/package.json',
      'src/hypercomb-dev/.bundle-trace/node_modules/pkg/index.js',
      'src/hypercomb-dev/.test-tmp-doctrine-probe/result.json',
      'src/hypercomb-dev/.audit-head.tar',
      'src/hypercomb-dev/.bundle-trace.tar.gz',
      '.worktrees/doctrine-probe/index.ts',
      '.perf-baseline-doctrine-probe/results.json',
    ]
    const visible = [
      'src/hypercomb-dev/test/fixture.ts',
      'src/hypercomb-core/audit/rules.ts',
      'src/hypercomb-web/bundle/source.ts',
    ]
    // ONE `git check-ignore` answers every probe. A process spawn costs 100-
    // 250 ms on Windows, and one per probe made this among the slowest tests
    // in the file. `--stdin -n -v` answers each path on its own line, in
    // order: `<source>:<line>:<pattern>\t<path>` when a pattern matches it,
    // `::\t<path>` when none does — the verdict a call per path gave by its
    // exit status (0 matched, 1 not; `-v` counts a `!` negation as a match
    // either way) and its `-v` line.
    const probes = [...ignored, ...visible]
    const check = spawnSync('git', ['check-ignore', '--no-index', '--stdin', '-n', '-v'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      input: `${probes.join('\n')}\n`,
    })
    expect(check.error, 'git check-ignore could not run').toBeUndefined()
    // 0 when some probe matched, 1 when none did; 128 is git failing.
    expect([0, 1], `git check-ignore failed: ${String(check.stderr)}`).toContain(check.status)
    const answer = new Map<string, string>()
    for (const line of String(check.stdout).replace(/\\/g, '/').split(/\r?\n/)) {
      const tab = line.lastIndexOf('\t')
      if (tab >= 0) answer.set(line.slice(tab + 1), line.slice(0, tab))
    }
    // A probe with no answer of its own fails here, never passes by silence.
    expect([...answer.keys()], 'git check-ignore must answer every probe').toEqual(probes)

    for (const path of ignored) {
      expect(answer.get(path), `${path} must be covered by a checked-in ignore rule`).not.toBe('::')
      expect(
        answer.get(path),
        `${path} must be ignored by the repository .gitignore, not a local exclude`,
      ).toMatch(/^\.gitignore:\d+:/)
    }
    for (const path of visible) {
      expect(answer.get(path), `${path} is ordinary source and must remain visible`).toBe('::')
    }
  })

  // ─── bridge scripts: a child sig is a LAYER sig, not a resource ──────
  //
  // `scripts/` is scanned on its own here (NOT added to SCAN_DIRS — the other
  // ratchets are about shipped source). Two patterns, one bug, verified live
  // 2026-08-30 against the authoring hive:
  //
  //   1. Decoding a child's NAME with `get-resource`. A parent's `children`
  //      slot holds LAYER sigs; `get-resource` on one answers "resource not
  //      found" for every entry, so the reader reports an EMPTY parent for a
  //      healthy hive — silently, and positively.
  //   2. Growing a parent with `update(..., { children: [...] })`. That is a
  //      SET op; the committer REPLACES the slot. It is only ever as safe as
  //      the read that fed it, and (1) made every such read a lie.
  //
  // Both are retired by scripts/lib/hive-children.mjs: existence per CHILD
  // PATH, creation via `op:'add'` (an APPEND). Anything matching below is a
  // new copy of the bug.

  const scriptFiles = (): string[] => {
    const out: string[] = []
    const walkScripts = (dir: string): void => {
      let entries
      try { entries = entriesOf(dir) } catch { return }
      for (const entry of entries) {
        if (entry.isDirectory()) {
          if (!SKIP_DIRS.has(entry.name) && !entry.name.startsWith('.')) walkScripts(join(dir, entry.name))
        } else if (/\.(ts|cjs|mjs|js)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
          out.push(join(dir, entry.name))
        }
      }
    }
    walkScripts(join(ROOT, 'scripts'))
    return out
  }

  const scriptsMatching = (pattern: RegExp): string[] => {
    const hits = new Set<string>()
    for (const file of scriptFiles()) {
      if (pattern.test(codeOf(file))) hits.add(fromRoot(file))
    }
    return [...hits].sort()
  }

  it('no bridge script decodes a CHILD signature with get-resource', () => {
    // A `children` entry is a LAYER sig. Resolve it with `layer-by-sig` (one
    // hop) or `inflate` (whole subtree) — never `get-resource`, which cannot
    // answer for a layer and whose failure is indistinguishable from an empty
    // parent. Twelve scripts had this, several feeding the empty result into
    // an `update` carrying `children`, which the committer applies by
    // REPLACING the slot. All now read through scripts/lib/hive-children.mjs,
    // which throws rather than under-report.
    //
    // This matches only a LOOP OVER a children array that calls get-resource
    // inside it — `get-resource` on a properties or decoration sig is correct
    // and common, and is not matched.
    const actual = scriptsMatching(
      /(?:of|in)\s*\(?[^\n]{0,60}children[^\n]{0,40}\)?\s*\)?\s*\{?[\s\S]{0,160}?op:\s*['"`]get-resource['"`]/,
    )
    assertRatchet(actual, [], 'child sig decoded as a resource')
  })


  it('synchronize is dispatched only by the processor (plus frozen boot-kick debt)', () => {
    // hypercomb.act()'s finally block is the sole sanctioned dispatcher.
    // (The three shell boot kicks were routed through act('') — debt paid.)
    const actual = filesMatching(/dispatchEvent\s*\(\s*new\s+(?:Custom)?Event\s*\(\s*['"`]synchronize['"`]/)
    assertRatchet(actual, [
      'hypercomb-core/src/core/hypercomb.ts',   // the processor — sanctioned
    ], 'synchronize dispatch')
  })

  it('the root hive\'s membership is a participant act — nothing appends to it by address', () => {
    // The OPFS root is a STORE; the root hive is one hive among hives. Being
    // referenced, adopted or discovered never makes something a member of it.
    // The reference write door used to "promote" every target into the root
    // hive's children (documentation/reference-designer.md, section 4); that
    // code is gone and nothing may write `commitChildrenDeltas([] …)` again.
    // A root append happens only through the committer, from an act the
    // participant made ON the root hive, where the address is the location.
    const actual = filesMatching(/commitChildrenDeltas\s*\(\s*\[\s*\]/)
    assertRatchet(actual, [], 'root-hive membership append by literal address')
  })

  it('no behaviour declares an alias in code — aliases are the participant\'s to give', () => {
    // A behaviour's name is its ONE name. The 54 code-declared alias lists
    // (removed 2026-09-01) put every spelling into autocomplete, the common
    // tongue, and the help surfaces at once — three names for one verb,
    // polluting the census and making the command line harder to read, not
    // easier. The `aliases` seam stays (QueenBee.aliases, SlashBehaviour.
    // aliases) so PARTICIPANT-given aliases can ride it at runtime, but no
    // source file may ever assign one again. Matches any aliases
    // declaration whose array holds a string literal; argument-value
    // normalization maps (LOCALE_ALIASES etc.) are not behaviour names and
    // do not match. Empty allowlist, and it stays empty.
    const actual = filesMatching(
      /\baliases\s*(?::\s*\[\s*['"`]|(?::[^=\n]{0,60})?=\s*\[\s*['"`])/,
    )
    assertRatchet(actual, [], 'code-declared behaviour alias')
  })

  it('no hardcoded 64-hex signatures outside the documented empty-content sentinels', () => {
    // Pool addresses are DERIVED via Store.poolSignature(meaning) /
    // sign(meaning) — never hardcoded. The two allowed files hold the
    // documented sha256-of-empty sentinels only.
    const actual = filesMatching(/['"`][0-9a-f]{64}['"`]/)
    assertRatchet(actual, [
      'hypercomb-runtime/src/store.ts',                                              // EMPTY_CONTENT_SIG
      'hypercomb-essentials/src/history/history.service.ts', // EMPTY_LAYER_*_SIG
    ], 'hardcoded signature')
  })

  it('no build script hashes a pool meaning by hand — scripts/pool-address.ts is the one derivation', () => {
    // P2: pool addresses are DERIVED from the meaning. A script that writes
    // `createHash('sha256').update('host:packages')` (or `sign('x:y')`, or
    // hashes a *_MEANING constant) keeps its own copy of the derivation, and
    // three copies of it is how the stamp, the copy and the build came to
    // spell one pool three ways. Import the constant from where its pool lives
    // and the address from pool-address.ts. Empty allowlist, and it stays empty.
    const colonLiteral = String.raw`['"\x60][^'"\x60\s]*:[^'"\x60\s]*['"\x60]`
    const meaningName = String.raw`[A-Za-z_]*MEANING[A-Za-z_]*`
    const caller = String.raw`(?:createHash\(\s*['"]sha256['"]\s*\)\s*\.update|\bsha256|\bsign|\bpoolSignature)`
    const hashed = new RegExp(String.raw`${caller}\(\s*(?:${colonLiteral}|${meaningName})`)
    const actual: string[] = []
    for (const file of walk(join(ROOT, 'hypercomb-essentials/scripts'))) {
      const rel = fromRoot(file)
      if (rel.endsWith('/pool-address.ts')) continue   // the derivation itself
      if (hashed.test(codeOf(file))) actual.push(rel)
    }
    assertRatchet(actual.sort(), [], 'hand-hashed pool meaning in scripts/')
  })

  it('no new typed-folder (__x__) string literals — legacy names are drain-source constants only', () => {
    // Typed folders are eradicated. The only dirs in OPFS are
    // signature-named (lineage sigbags, sign(meaning) pools). This
    // catches BARE `'__x__'` dir-name literals in code (URL-path
    // fragments like '/content/__bees__/' are legacy fetch aliases, a
    // separate drain). Files below carry legacy names as read-fallback
    // drain constants (or known write debt: layout.service
    // `__layout__`); they may only leave this
    // list as drains complete.
    //
    // The retired names live in ONE map, core's `legacy-dirs.ts`
    // (`LEGACY_DIRECTORIES`); callers import a name from it and never type
    // one. That file is the source of truth, not an allowlist entry, so it is
    // excluded by path. The five sites that used to keep their own copy
    // (copy-content, the website archive, history, the content broker, the
    // swarm walk) now consult it.
    const actual = filesMatching(/['"`]__[a-z][a-z0-9_-]*__['"`]/)
      .filter(file => file !== 'hypercomb-core/src/core/legacy-dirs.ts')
    assertRatchet(actual, [
      'hypercomb-shared/core/initializers/location-parser.ts',
      'hypercomb-runtime/src/store.ts',
      'hypercomb-essentials/src/editor/viewport-store.ts',
      'hypercomb-essentials/src/move/layout.service.ts',
      'hypercomb-essentials/src/sharing/feedback-channel.drone.ts',
      'hypercomb-essentials/src/sharing/host-sync.service.ts',
      'hypercomb-essentials/src/sharing/retired-push-pool.ts',
    ], 'typed-folder literal')
  })

  it('the retired directory names have one source, the core map, and nothing opens one by a typed name', () => {
    // 1. The non-underscore retired names (`hypercomb.io`, `overrides`,
    //    `translations`) are ordinary words, so the literal ratchet above cannot
    //    see them; what gives them away is being handed to a directory call.
    //    Empty allowlist.
    const opened = filesMatching(/(?:getDirectoryHandle|removeEntry|getFileHandle)\(\s*['"`](?:hypercomb\.io|overrides|translations)['"`]/)
      .filter(file => file !== 'hypercomb-core/src/core/legacy-dirs.ts')
    assertRatchet(opened, [], 'retired directory opened by a typed name')

    // 2. The store keeps its own LEGACY_*_DIRECTORY constants for its drains
    //    (it is the one other file allowed to spell them). Every one must be a
    //    name the map knows, so the two cannot drift apart: a retired name added
    //    to the store without the map would be a dir the swarm walk would publish.
    const known = new Set<string>(Object.values(LEGACY_DIRECTORIES))
    const store = textOf(join(ROOT, 'hypercomb-runtime/src/store.ts'))
    const declared = [...store.matchAll(/LEGACY_[A-Z_]+_DIRECTORY\s*=\s*'([^']+)'/g)].map(m => m[1]!)
    expect(declared.length, 'store.ts LEGACY_*_DIRECTORY constants did not parse').toBeGreaterThan(10)
    expect(declared.filter(name => !known.has(name)), 'a store legacy directory missing from LEGACY_DIRECTORIES').toEqual([])
  })

  it('shell templates mount only structural chrome — every other surface is registry-fed', () => {
    // The shell-surface registry drain (2026-07-09) emptied app.html of
    // hand-mounted panels: surfaces self-register via registerShellSurface()
    // and the barrel (shared/ui/shell-surfaces/shell-surfaces.barrel.ts) is
    // the ONE list. Only bound/structural chrome may appear as a template
    // tag. Adding a new <hc-*> tag to a shell template reintroduces the
    // web/dev drift bug class — register the surface instead. A structural
    // tag leaving a template = debt paid; remove it here so the ratchet
    // clicks tight.
    const TEMPLATE_ALLOW: Record<string, string[]> = {
      'hypercomb-web/src/app/app.html': [
        'app-header', 'hc-controls-bar', 'hc-edit-actions', 'hc-mesh-header',
        'hc-shell-surfaces', 'hc-sync-indicator', 'hc-upgrade-indicator', 'router-outlet',
      ],
      // `<app-header>` (web's app.html) is a thin wrapper whose template mounts
      // the command line: the tag lives HERE, one hop out of app.html, where
      // this ratchet used to be blind to it while dev mounted it in app.html.
      'hypercomb-web/src/app/header/header.html': ['hc-command-line'],
      'hypercomb-dev/src/app/app.html': [
        'hc-command-line', 'hc-controls-bar', 'hc-edit-actions', 'hc-mesh-header',
        'hc-shell-surfaces', 'hc-sync-indicator', 'hc-upgrade-indicator', 'router-outlet',
      ],
    }
    const tagsIn = (file: string): string[] => {
      const html = readFileSync(join(ROOT, file), 'utf8')
      return [...new Set(
        [...html.matchAll(/<([a-z][a-z0-9]*(?:-[a-z0-9]+)+)[\s>]/g)].map(m => m[1]),
      )].sort()
    }
    for (const [file, allowed] of Object.entries(TEMPLATE_ALLOW)) {
      assertRatchet(tagsIn(file), allowed, `template surface (${file})`)
    }

    // PARITY. The two shells mount the same structural chrome; web reaches the
    // command line through `<app-header>`, so its set is app.html with that
    // wrapper expanded into header.html. A tag one shell mounts and the other
    // does not is the web/dev drift bug class this registry exists to end.
    const web = [...new Set([
      ...tagsIn('hypercomb-web/src/app/app.html').filter(tag => tag !== 'app-header'),
      ...tagsIn('hypercomb-web/src/app/header/header.html'),
    ])].sort()
    expect(web, 'web (app.html + header.html) and dev (app.html) mount the same structural chrome')
      .toEqual(tagsIn('hypercomb-dev/src/app/app.html'))
  })

  it('shell bootstrap never imports the side-effectful shared UI index', () => {
    // Every component re-exported by @hypercomb/shared/ui registers a shell
    // surface at module scope. Importing one structural component through that
    // index therefore evaluates the whole panel graph and defeats the lazy
    // shell-surface boundary. Leaf imports keep first paint structural.
    const actual = filesMatching(/(?:from\s*|import\s*)['"]@hypercomb\/shared\/ui['"]/)
    assertRatchet(actual, [], 'shared UI index import')
  })

  it('no Angular outside the shells — core, the modules, the runtime and the shim import none', () => {
    // jwize, 2026-11-11: "angular can't be in the core", and "anything built
    // in the debugger (subdomains) should not load angular. This will be our
    // process to phase out angular."
    //
    // A debugger subdomain is served the framework-free shim, which loads
    // core, the runtime and the modules and nothing else. One Angular import
    // in any of them is Angular on that page — or a bundle that will not
    // build. So what moves OUT of the shell (the chat was the first) lands in
    // a place that cannot quietly bring Angular with it.
    //
    // The one entry is a TYPE import (`Type`, for the Angular-shaped half of
    // a surface registration), erased at build. It is frozen debt: it goes
    // when the last Angular surface does. Never add a second.
    const FRAMEWORK_FREE = [
      'hypercomb-core/src/', 'hypercomb-essentials/src/', 'hypercomb-essentials/scripts/',
      'hypercomb-runtime/src/', 'hypercomb-shim/src/', 'hypercomb-sdk/src/', 'hypercomb-cli/src/',
    ]
    const hits = filesMatching(/(?:from\s*|import\s*\(\s*|import\s+)['"]@angular\//)
      .filter(file => FRAMEWORK_FREE.some(dir => file.startsWith(dir)))
    assertRatchet(hits, [
      'hypercomb-runtime/src/shell-surface-registry.ts',
    ], 'Angular outside the shells')
    // And that one stays a type import: nothing of Angular's runs there.
    const registry = codeOf(join(ROOT, 'hypercomb-runtime', 'src', 'shell-surface-registry.ts'))
    for (const line of registry.split('\n').filter(line => /@angular\//.test(line))) {
      expect(line, 'the runtime may name an Angular TYPE only').toMatch(/^\s*import type /)
    }
  })

  it('the shell-surface barrel may only shrink — new chrome is an element drone, not a component', () => {
    // THE MIGRATION SCOREBOARD, made mechanical.
    //
    // Every entry here is a shell surface that still lives in the Angular
    // shell instead of being an `element:` drone in essentials, and is
    // therefore UNREACHABLE from the framework-free harness
    // (hypercomb-shim). The shim boots, acquires signed content and runs
    // every behaviour — but mounts none of this chrome, because it cannot
    // load Angular at all (field decorators throw in JIT and the build
    // guard fails the bundle).
    //
    // The list went 47 -> 48 -> 52 across three sessions while exactly ONE
    // element-shaped surface existed in all of essentials
    // (tutorial/tutorial-overlay.view.ts). Migration that loses ground is
    // not migration, and nothing was watching. Now something is:
    //
    //   a new entry  -> NEW DRIFT. Contribute the surface as a custom
    //                   element through the ShellSurfaceRegistry
    //                   (`element:` shape) from essentials instead. If it
    //                   genuinely cannot be one yet, adding a line here is
    //                   a deliberate act with a reason, not a default.
    //   a gone entry -> DEBT PAID. Remove it so the ratchet clicks tight.
    //
    // `hypercomb-shim/build.mjs` counts the same lines and prints them as
    // the scoreboard on every shim build; this makes the count a test.
    const barrel = readFileSync(
      join(ROOT, 'hypercomb-shared/ui/shell-surfaces/shell-surfaces.barrel.ts'), 'utf8')
    // Relative imports only: those are Angular components still owed a port. A
    // line importing a runtime element (`@hypercomb/runtime/...`) is a surface
    // that already runs without Angular in both shells — the ratchet's goal.
    const entries = [...barrel.matchAll(/^import '(\.[^']+)'/gm)]
      .map(m => m[1].replace(/^\.\.\//, ''))
      .sort()
    assertRatchet(entries, [
      "action-card/action-card.component",
      "activity-log/activity-log.component",
      "aggregate-index/aggregate-index.component",
      "aggregate-index/sources/collections.source",
      "aggregate-index/sources/websites.source",
      "aliases-panel/aliases-panel.component",
      "backgrounds-window/backgrounds-window.component",
      "camera-capture/camera-capture.component",
      "command-palette/command-palette.component",
      "contact-card/contact-form.component",
      "contact-card/contact-hover.component",
      "context-window/context-window.component",
      "docs-overlay/docs-overlay.component",
      "example-hives/example-hives-offer.component",
      "features-viewer/features-viewer.component",
      "files-viewer/files-viewer.component",
      "flex-editor/flex-editor.component",
      "format-painter/format-painter.component",
      "history-viewer/history-viewer.component",
      "icon-picker/icon-picker.component",
      "landing-badge/landing-badge.component",
      "layout-designer/layout-designer.component",
      "markup-overlay/markup-overlay.component",
      "mesh-modal/mesh-modal.component",
      "notes-strip/notes-strip.component",
      "notes-viewer/notes-viewer.component",
      "observe-viewer/observe-viewer.component",
      "participants/participants-sidebar.component",
      "pheromone-tiles/pheromone-tiles.component",
      "portal/portal-overlay.component",
      "preview-banner/preview-banner.component",
      "publish-panel/publish-panel.component",
      "references-window/references-window.component",
      "rewind-window/rewind-window.component",
      "sensitivity-bar/sensitivity-bar.component",
      "sequence-viewer/sequence-viewer.component",
      "shortcut-sheet/shortcut-sheet.component",
      "toast/toast.component",
      "trust-prompt/trust-prompt.component",
      "tutorials-window/tutorials-window.component",
      "website-nav/website-nav.component",
      "workflow-designer/workflow-designer.component",
      "youtube-viewer/youtube-viewer.component",
    ], 'Angular-shaped shell surface')
  })

  it('derived-cache manifests are written only by the store, the optimize phase, and the render backfill', () => {
    // The commit path mints truth only. writeChildrenManifest is called
    // from the ManifestOptimizerDrone (processor optimize phase) — the ONE
    // door — and store.ts defines it. The show-cell render backfill used to
    // write it too; it now enqueues the parent and the phase mints the pack.
    const actual = filesMatching(/writeChildrenManifest/)
    assertRatchet(actual, [
      'hypercomb-runtime/src/store.ts',
      'hypercomb-essentials/src/history/manifest-optimizer.drone.ts',
    ], 'children-manifest writer')
  })

  it('sealSubtree callers may only shrink — the recursive seal is a courtesy, never a new dependency', () => {
    // documentation/hypergraph-molecule-lineage.md, the seal register: the
    // recursive seal is DEMOTED, kept as the reader for every sealed root
    // already in the world, and retired in favour of the flat head map. A
    // publication that takes a sealed walk instead of the flat map is
    // ordering a new client to walk. The definition file is on the list
    // because it seals its own descendants; everything else is the frozen
    // set of callers that still ride the walk. Empty the list, retire the
    // walk.
    const actual = filesMatching(/\bsealSubtree\s*\(/)
    assertRatchet(actual, [
      'hypercomb-essentials/src/commands/snapshot.queen.ts',
      'hypercomb-essentials/src/history/builds-slot.ts',
      'hypercomb-essentials/src/history/history.service.ts',
      'hypercomb-essentials/src/history/layer-placement.ts',
      'hypercomb-essentials/src/sharing/publish-branch.ts',
      'hypercomb-essentials/src/sharing/publish-status.drone.ts',
      // TEMPORARY EXCEPTION, jwize 2026-10-18 (option 1 of three): `serve at
      // <domain>` is a publication like publish — a visitor walks carried
      // child sigs, and only a sealed tree carries each child's current
      // version. Nothing mints or reads the signed head map yet (step 7 of
      // hypergraph-molecule-lineage.md); when it lands, publish and serve
      // leave this list together.
      'hypercomb-essentials/src/sharing/serve.queen.ts',
      'hypercomb-essentials/src/sharing/swarm.drone.ts',
    ], 'sealSubtree caller')
  })

  it('children-bearing layer commits ride the LayerCommitter FIFO — no inline-children commitLayer', () => {
    // A direct history.commitLayer(...) whose assembled layer carries a
    // `children` key is a read-modify-write OUTSIDE the committer's
    // serialised commit chain: interleaved with a FIFO commit on the same
    // bag, last-marker-wins silently drops the other commit's child — true
    // tile loss (the reference.queen clobber, fixed 2026-07-11). Children
    // mutations must ride LayerCommitter (update / importTree /
    // commitChildrenDeltas / commitSlot* / bootstrapIfEmpty).
    //
    // Heuristic: a bare `children` token between `commitLayer(` and the
    // first `)`. Catches inline `{ ..., children: [...] }` layer literals
    // (multi-line included), `children` property shorthand, and
    // `children?:` in a commitLayer type member that invites the pattern.
    // KNOWN LIMITS it cannot see: a layer assembled in a variable and
    // passed whole — the committer's own `commitLayer(sig,
    // machine.output())` (sanctioned), flatten.queen's byte-verbatim head
    // re-commit, and history.service's promoteToHead / mergeEntries
    // (frozen debt: they address a one-way locationSig that cannot reach
    // the committer's segments-based API — see the comment block at their
    // definition). Empty allowlist: never write an inline-children
    // commitLayer again.
    const actual = filesMatching(/commitLayer\s*\([^)]*\bchildren\b/)
    assertRatchet(actual, [], 'inline-children commitLayer')
  })

  it('no literal control bytes in source — use escape sequences', () => {
    // A literal NUL (or other C0 control) byte in a string literal is
    // invisible in every editor and gets silently STRIPPED by common
    // tooling. That exact failure turned layer-committer's path
    // separator `join('\u0000')` into `join('')` (22d905a0) — decode
    // split per CHARACTER, every create committed its child under a
    // bogus per-letter path, and tiles vanished on creation. Control
    // characters in source must be written as escape sequences
    // ('\u0000', '\x1f', ...) — never as raw bytes. Empty allowlist:
    // this may never regress.
    const hits = new Set<string>()
    // eslint-disable-next-line no-control-regex
    const control = new RegExp('[\\x00-\\x08\\x0b\\x0c\\x0e-\\x1f]')
    for (const file of sourcesIn(SCAN_DIRS)) {
      // RAW read — comments included; a control byte anywhere is a hazard.
      if (control.test(textOf(file))) hits.add(fromRoot(file))
    }
    assertRatchet([...hits].sort(), [], 'literal control byte')
  })

  it('view:active is emitted only by the ModeRegistry — never a raw boolean broadcast', () => {
    // A full-surface mode (view:active) broadcast as a single-slot boolean by
    // whoever emitted last was a real desync bug class: a modal/photo closing
    // over an open website view emitted view:active{false} and unhid the chrome
    // UNDER the still-open view, which never re-asserted true (2026-07-22). The
    // cure is owner-counted state — ModeRegistry.enter/exit, active while ANY
    // owner holds, aggregate emitted (by dynamic `mode` var, never the literal)
    // only on a 0<->1 transition. Every surface must route through enter()/exit()
    // instead of emitting the literal. Empty allowlist: a direct
    // emit('view:active') may never return — register an owner instead.
    const actual = filesMatching(/(?:emitEffect|EffectBus\.emit(?:Transient)?)\s*(?:<[^>]*>)?\s*\(\s*['"`]view:active['"`]/)
    assertRatchet(actual, [], 'raw view:active emit')
  })

  it("viewport source 'user' means a GESTURE — automatic paths that merely persist use 'auto-persist'", () => {
    // `source: 'user'` answers TWO questions at once: persist this framing, AND
    // the participant asked for it. The second half makes zoomToFit announce
    // `viewport:fit`, which the control bar reads as permission to DISCARD the
    // page's hand framing and hand it back to the global fit switch. Automatic
    // callers only ever wanted the first half, and every one of them said so in
    // its own comment ("'user' so it STICKS") while taking both — so a
    // first-tile add, a first-visit render, or a tutorial zoom demo silently
    // stripped a framing the participant had set, and the page re-fitted (i.e.
    // "shrank") from then on. 'auto-persist' is the honest half: it persists,
    // it never announces.
    //
    // Allowlist = the paths that really are a gesture. If you are adding a
    // caller and reaching for 'user' to make a fit STICK, you want
    // 'auto-persist' — do not extend this list.
    const actual = filesMatching(/zoomToFit\s*\?*\.?\s*\(\s*[^)]*['"`]user['"`]/)
    assertRatchet(actual, [
      'hypercomb-essentials/src/navigation/zoom/fit.queen.ts',        // /fit
      'hypercomb-essentials/src/navigation/zoom/zoom.drone.ts',       // `0`/`r` keymap + pinch-below-min
      'hypercomb-essentials/src/sequence/sequence-cycle.drone.ts',    // the `a` recompose keypress
      'hypercomb-shared/ui/controls-bar/controls-bar.component.ts',                            // the fit button
    ], "automatic zoomToFit claiming source 'user'")
  })

  it('multi-anchor producers end their pass with build-record — atomicity is not optional', () => {
    // The build-revisions standard (documentation/build-revisions.md): a
    // pass that mints resources AND stamps more than one anchor must end
    // with `build-record`, so the whole build is ONE restorable step.
    // Heuristic: a script under scripts/ containing `put-resource` plus
    // `decoration-add`/`bag-set` is a producer; lacking `build-record` it
    // appears here. The allowlist has two frozen tiers: single-anchor
    // producers where a build record is n/a by design, and KNOWN DEBT —
    // multi-anchor producers not yet wired. Wiring one = remove it here
    // AND in scripts/audit-atomicity.cjs (the live twin) so both click.
    // The debt tier is now EMPTY: every multi-anchor producer in the tree
    // ends its pass with a record, so what remains below is only the
    // single-anchor set. A new name in either list means a producer shipped
    // unsealed.
    const scriptsDir = join(ROOT, 'scripts')
    const files: string[] = []
    const walkScripts = (dir: string): void => {
      for (const entry of entriesOf(dir)) {
        if (entry.name.startsWith('.') || entry.name === 'node_modules') continue
        const full = join(dir, entry.name)
        if (entry.isDirectory()) walkScripts(full)
        else if (/\.(cjs|mjs|ts|js)$/.test(entry.name)) files.push(full)
      }
    }
    walkScripts(scriptsDir)

    const unwired: string[] = []
    for (const file of files) {
      const rel = fromRoot(file)
      if (rel === 'scripts/audit-atomicity.cjs') continue        // the auditor names every token
      let code: string
      try { code = textOf(file) } catch { continue }
      const producer = code.includes('put-resource') && (code.includes('decoration-add') || code.includes('bag-set'))
      if (producer && !code.includes('build-record')) unwired.push(rel)
    }

    assertRatchet(unwired.sort(), [
      // single-anchor by design — build record n/a (page-slot chain already versions them)
      'scripts/ai-inside/test-edge-aihive.cjs',
      'scripts/bridge/_dashboard-refresh.cjs',
      'scripts/bridge/_put-file.cjs',
      'scripts/bridge/_tutor-deck.cjs',
      'scripts/build-hypercomb-articles.cjs',
      'scripts/meaning-loop-phase1.ts',
    ].sort(), 'unwired multi-anchor producer')
  })

  it('referent-field skips live in the edge registry — never inline in a walker', () => {
    // Sig-shaped fields split into EDGES (dependencies whose bytes must
    // travel: children/content/refs) and REFERENTS (addresses/identities
    // with NO bytes behind them: groupSig, targetSig). Treating a referent
    // as an edge is the permanent-404 bug class; missing an edge strands
    // content on fresh adopters. The edge registry
    // (hypercomb-core/src/core/edge-registry.ts) is the ONE declaration —
    // walkers consult isReferentField()/EDGE_FIELDS, never an inline
    // comparison. This catches `=== 'groupSig'`-style skips creeping back
    // into a walker (or a new walker minting its own local list). Empty
    // allowlist: register the field instead.
    const actual = filesMatching(/[=!]==\s*['"`](?:groupSig|targetSig)['"`]/)
    assertRatchet(actual, [], 'inline referent-field comparison')
  })

  it('no NEW bare-word pool meaning — a new pool meaning must carry a colon', () => {
    // Pools of meaning and lineage sigbags share ONE flat OPFS root
    // namespace:
    //   pool address = sign(meaning)              = sha256(meaning)
    //   bag address  = sign(lineageKey(segments)) = sha256(<slug>)
    // `lineageKey` preserves letters and digits, so a BARE-WORD meaning
    // hashes to exactly the same directory as a same-named root tile —
    // sign('clipboard') IS the bag of a root tile called `clipboard`.
    // Committing there writes markers into the pool, and /flatten then
    // HARD-DELETES every sig-named member it finds (the pool's contents).
    //
    // A colon fixes this by construction: lineageKey folds every
    // non-letter/number to '-', so no location can ever produce one.
    // Every NEW pool meaning must be scoped (`websites:menu`,
    // `usage:dwell`). The bare-word list is FROZEN — it may only shrink,
    // as existing meanings are migrated away WITH a drain plan (sign() of
    // a new spelling mints a different address forever, so an unplanned
    // rename strands every existing member).
    // Fail LOUDLY and accurately if the frozen list didn't load. Run from
    // a directory without vitest.config.ts and `@hypercomb/core` resolves
    // to the nearest node_modules — in a worktree, the MAIN checkout's
    // dist — where this export may not exist. `new Set(undefined)` is an
    // empty set, which would report every pre-existing meaning as new
    // drift and send you hunting a regression that isn't there.
    expect(
      Array.isArray(BARE_WORD_POOL_MEANINGS) && BARE_WORD_POOL_MEANINGS.length > 0,
      'BARE_WORD_POOL_MEANINGS did not load from @hypercomb/core — run vitest from `src/` ' +
      '(where vitest.config.ts maps @hypercomb/* to source), not from the repo root.',
    ).toBe(true)

    const frozen = new Set(BARE_WORD_POOL_MEANINGS)
    const found = new Map<string, string>()  // meaning → first file
    const decl = /(?:^|\b)[A-Z_]*MEANING[A-Z_]*\s*(?::[^=]*)?=\s*'([^']+)'/gm
    for (const file of sourcesIn(SCAN_DIRS)) {
      // Skip auto-generated facades. `essentials-keys.ts` mirrors EVERY
      // exported symbol name to its module path, so any export named
      // `*_MEANING` reappears there as `MEANING = '@domain/path/module'` —
      // a module path, colon-less, and not a declaration at all. Scanning
      // it reports a false bare-word meaning for a pool whose real
      // spelling is perfectly fine. The frozen list is untouched.
      if (/^\/\/\s*auto-generated/.test(textOf(file))) continue
      for (const m of codeOf(file).matchAll(decl)) {
        const meaning = m[1]
        if (meaning.includes(':')) continue           // collision-proof
        if (!found.has(meaning)) found.set(meaning, fromRoot(file))
      }
    }
    const drift = [...found].filter(([meaning]) => !frozen.has(meaning))
    expect(
      drift.map(([meaning, file]) => `${meaning}  (${file})`),
      '\nNEW BARE-WORD POOL MEANING — it collides with a same-named root tile.\n' +
      'Give it a colon (e.g. "thing:records") instead of adding it to the list.\n',
    ).toEqual([])
  })

  // ── THE SEED CENSUS MUST BE COMPLETE, NOT MERELY CORRECT ────────────
  //
  // The pool registry is IN MEMORY ONLY — two Maps rebuilt from
  // `SEED_MEANINGS` on every page load, plus whatever `registerPoolMeaning`
  // happens to derive during that session. Nothing about it persists. So an
  // unseeded meaning is not "registered a little later": it is INVISIBLE to
  // `isPoolAddress` for the whole window between boot and the first time
  // some code path addresses that particular pool — and a `/flatten`, a GC
  // pass or a consolidation sweep inside that window sees a sig-named
  // directory it cannot identify and treats it as a lineage sigbag. Pruning
  // a bag hard-deletes its sig-named members, which for a pool is its whole
  // contents. That is the incident this registry exists to prevent, and
  // self-extension alone does not prevent it — self-extension is what makes
  // the registry survive a module it has never heard of, whereas the SEED is
  // what makes it correct on the very first call.
  //
  // `community:hosts` and `host:packages` were both missing from the seed:
  // one names every machine willing to serve bytes, the other is reached by
  // `ensure-install` on the BOOT path. Neither had ever been registered at
  // the moment a boot-time root walk would meet it.
  //
  // These two ratchets close the loop. The first fixes the SPELLING of the
  // constants so the census below can see them all; the second is the census.
  // Fix an unseeded meaning by adding it to `SCOPED_POOL_MEANINGS` (with a
  // colon — the bare-word list may only shrink), never by narrowing a walker
  // or weakening a prune guard.
  it('every constant handed to a pool call is named *MEANING* or *POOL*', () => {
    // What makes the census check COMPLETE rather than best-effort. The
    // census cannot follow an identifier across files, so it reads
    // declarations by NAME; this ratchet is the other half of that bargain —
    // if a meaning reaches `getPool` through a constant, the constant's name
    // says so, and the census sees it. Lowercase arguments are exempt: a
    // `getPool(meaning)` pass-through spells nothing, and the caller that
    // does spell it is covered by the census.
    const ARG = /(?:registerPoolMeaning|poolSignature|getPool)\s*\??\.?\s*\(\s*([^,)]*)/g
    // ARG can only match a line naming one of its three calls, and lineCode
    // only ever cuts a line short, so a file naming none of them has nothing
    // to find — skipping it spares a line-by-line pass and changes no result.
    const CALLS = /registerPoolMeaning|poolSignature|getPool/
    const offenders: string[] = []
    for (const file of sourcesIn(SCAN_DIRS)) {
      const raw = textOf(file)
      if (/^\/\/\s*auto-generated/.test(raw)) continue
      if (!CALLS.test(raw)) continue
      for (const line of raw.split(/\r?\n/)) {
        for (const m of lineCode(line).matchAll(ARG)) {
          // Strip `Store.` / `#` so a static or private field is judged by
          // its own name.
          const token = m[1].trim().replace(/^.*[.#]/, '')
          if (!/^[A-Z][A-Z0-9_]*$/.test(token)) continue   // literal, dynamic, or a declaration
          if (/MEANING|POOL/.test(token)) continue
          offenders.push(`${token}  (${fromRoot(file)})`)
        }
      }
    }
    expect(
      [...new Set(offenders)].sort(),
      '\nA POOL MEANING CONSTANT MUST SAY SO IN ITS NAME — rename it to carry\n' +
      'MEANING or POOL, so the seed-census ratchet below can see its value.\n',
    ).toEqual([])
  })

  it('the seed census covers every pool meaning the tree derives', () => {
    // Same guard as the bare-word ratchet: if the import resolved to a stale
    // `dist` without these exports, `new Set(undefined)` is empty and every
    // meaning in the tree reports as unseeded.
    expect(
      Array.isArray(SCOPED_POOL_MEANINGS) && SCOPED_POOL_MEANINGS.length > 0,
      'SCOPED_POOL_MEANINGS did not load from @hypercomb/core — run vitest from `src/`.',
    ).toBe(true)
    // Exactly what SEED_MEANINGS is made of. A RETIRED spelling counts as
    // seeded for the very reason this ratchet exists: its directory is still
    // on disk, and a root walk must be told it is a pool rather than prune it
    // as a lineage sigbag. It is not an exemption — nothing may write it.
    const seeded = new Set([...BARE_WORD_POOL_MEANINGS, ...SCOPED_POOL_MEANINGS, ...RETIRED_POOL_MEANINGS])

    // Two spellings, both line-oriented. A meaning and its quotes are always
    // on one line here, and matching per line keeps a type annotation
    // elsewhere in the file from swallowing a declaration — a multi-line
    // pattern silently ate two real pools while this was being written.
    const NAMED = /\b([A-Z][A-Z0-9_]*)\s*(?::[^=\n]*)?=\s*'([^']*)'/
    const INLINE = /(?:registerPoolMeaning|poolSignature|getPool)\s*\??\.?\s*\(\s*'([^']*)'/g

    const found = new Map<string, string>()          // meaning → first file
    const note = (meaning: string, file: string): void => {
      // A meaning is a bare word or a colon-scoped one. A slash, an `@` or a
      // space means an IoC key or a module path — `essentials-keys.ts`
      // mirrors every exported symbol to its module path, so `*_POOL` names
      // reappear there as `'@assistant/changes'`, which addresses nothing.
      if (!meaning || /[@/\s]/.test(meaning)) return
      if (!found.has(meaning)) found.set(meaning, file)
    }
    // A line is noted only for a name holding MEANING or POOL (NAMED) or for
    // one of INLINE's three calls, and lineCode only ever cuts a line short,
    // so a file naming none of them has nothing to note — skipping it spares
    // a line-by-line pass and changes no result.
    const NOTABLE = /MEANING|POOL|registerPoolMeaning|poolSignature|getPool/
    for (const file of sourcesIn(SCAN_DIRS)) {
      const raw = textOf(file)
      if (/^\/\/\s*auto-generated/.test(raw)) continue
      if (!NOTABLE.test(raw)) continue
      const where = fromRoot(file)
      for (const line of raw.split(/\r?\n/)) {
        const code = lineCode(line)
        const named = NAMED.exec(code)
        if (named && /MEANING|POOL/.test(named[1])) note(named[2], where)
        for (const m of code.matchAll(INLINE)) note(m[1], where)
      }
    }
    // A floor, so a broken walk reads as a broken ratchet and not as a pass.
    expect(found.size, 'the pool-meaning census could not be read').toBeGreaterThan(40)

    const unseeded = [...found].filter(([meaning]) => !seeded.has(meaning))
    expect(
      unseeded.map(([meaning, file]) => `${meaning}  (${file})`).sort(),
      '\nPOOL MEANING MISSING FROM THE SEED CENSUS — until some code path\n' +
      'derives it, `isPoolAddress()` does not know this directory is a pool,\n' +
      'and a root walk that runs first can prune it as a lineage sigbag.\n' +
      'Add it to SCOPED_POOL_MEANINGS in hypercomb-core/src/core/pool-registry.ts\n' +
      '(or RETIRED_POOL_MEANINGS, if it is a spelling nothing writes any more).\n',
    ).toEqual([])
    // The reverse is NOT an error: the seed may hold RESERVED spellings
    // (`pheromones:deposits`, `hives:names`) that nothing derives yet. A
    // reservation costs nothing and claims the address before a typo can.
  })

  it('no plaintext credential in a content-addressed write, a decoration payload, or an EffectBus payload', () => {
    // A KEY IS NEVER CONTENT. An API key that reaches `putResource` is
    // signed, deduplicated, and cached forever under an address anyone
    // holding the signature can fetch; one that reaches a decoration payload
    // or a layer slot rides the merkle tree into every peer that adopts the
    // tile; one that reaches an EffectBus payload is replayed to every late
    // subscriber, including surfaces that log what they receive. All three
    // are unrecoverable — content is immutable, and a shared hive cannot be
    // un-shared. Rotating the key is the only remedy, and only if anyone
    // notices.
    //
    // So credentials have exactly ONE home: the core LlmKeyStore
    // (hypercomb-core/src/core/llm-keys.ts), which writes localStorage and
    // nothing else. This ratchet is the negative half of that contract,
    // enforced mechanically before the hive learns to hold N provider keys.
    //
    // Heuristic: a credential-shaped identifier appearing inside the argument
    // list of a write that leaves the device's own volatile memory. `[^)]`
    // bounds each match to the first close-paren, so a later unrelated
    // `apiKey` in the same function cannot trip it. Reads (`getItem`) and
    // storage-key CONSTANTS (`*_KEY`/`*_STORAGE`, matched as whole words that
    // these patterns deliberately do not contain) are not credentials. It sees
    // only what is spelled inside the call's first parentheses — bytes built a
    // line earlier pass it — so the structural half is the next test.
    //
    // Empty allowlist, and it stays empty. If you need to persist something
    // key-shaped, it belongs in LlmKeyStore; if you need to ANNOUNCE that a
    // key changed, emit the provider id and let the listener re-read.
    const SINKS =
      'putResource|putPoolDoc|putBee|putLayer|commitLayer|commitSlot[A-Za-z]*|writeChildrenManifest'
      + '|emitEffect|EffectBus\\.emit(?:Transient)?|decorationAdd|addDecoration'
    const CREDENTIALS = 'apiKey|api_key|apikey|secretValue|password|credential|bearerToken|accessToken|authToken'
      + '|secretHex|secretKey|nsec|privateKey'
    const actual = filesMatching(
      new RegExp(`(?:${SINKS})\\s*(?:<[^>]*>)?\\s*\\([^)]{0,400}?\\b(?:${CREDENTIALS})\\b`, 'i'),
    )
    assertRatchet(actual, [], 'plaintext credential in a persisted or broadcast payload')

    // A SECRET IS ANNOUNCED, NEVER CARRIED. A payload field named `secret`
    // (the swarm room's passphrase) rode `mesh:secret`, `mesh:secret-draft` and
    // `mesh:open-modal`, and the bus replayed it to every late subscriber —
    // the bridge's `effect-last` handed it off the page. Emit a notice; the
    // listener re-reads the SecretStore. Empty allowlist, and it stays empty.
    const SECRET_FIELD = new RegExp(`(?:${SINKS})\\s*(?:<[^>]*>)?\\s*\\([^)]{0,400}?[{,]\\s*secret\\s*[:,}]`)
    assertRatchet(filesMatching(SECRET_FIELD), [], 'secret field in a persisted or broadcast payload')

    // The PERSISTED face, with the wider vocabulary a secret goes by. Kept off
    // the bus sinks only because a notice may NAME what changed.
    const PERSISTED_SINKS = 'putResource|putPoolDoc|putBee|putLayer|commitLayer|commitSlot[A-Za-z]*|writeChildrenManifest'
      + '|decorationAdd|addDecoration|putArtifactMeta|putOptimization'
    const SECRETS = `${CREDENTIALS}|secret\\w*|nsec\\w*|private_?key\\w*|mnemonic|passphrase`
    assertRatchet(
      filesMatching(new RegExp(`(?:${PERSISTED_SINKS})\\s*(?:<[^>]*>)?\\s*\\([^)]{0,400}?\\b(?:${SECRETS})\\b`, 'i')),
      [], 'secret-shaped identifier in a persisted payload',
    )
  })

  it('a credential is never read in a file that persists — a key cannot reach a pool by being nearby', () => {
    // SECRETS NEVER ENTER A POOL (jwize 2026-10-07): a private key or an API
    // key lives in this device's localStorage and nowhere else — never a pool,
    // a resource, an event, an export or a public place. A document pool keeps
    // every version and folder-sync copies every pool, so one that slips in is
    // permanent. The argument-list check above cannot see a key inside `bytes`
    // built a line earlier; this one sees where a key's VALUE is handed back,
    // and keeps that out of any file that writes a pool, a resource or a
    // layer. A credential's storage key spelled as a value counts as a read —
    // that is the shape a localStorage-to-pool migration would take.
    // `has()`/`configured()` hand no key back and are not reads.
    const READS = new RegExp(
      String.raw`\bllmKeyStore\s*\??\.\s*get\s*\(|\bgetApiKey\s*\(|\bresolveSecretKeyHex\b|\bNOSTR_SECRET_KEY\b`
      + String.raw`|[=(:,]\s*['"\x60]hc:(?:nostr:secret-key|change-channel:secret|anthropic-api-key|llm:[\w-]+:key)['"\x60]`,
    )
    const PERSISTS = /\bputPoolDoc\s*\??\.?\s*\(|\bgetPool\s*\??\.?\s*\(|\bParticipantDocument\b|\bputResource\s*\??\.?\s*\(|\bcommitLayer\s*\(|\.createWritable\s*\(|\bputArtifactMeta\s*\(|\bputOptimization\s*\(|\baddDecoration\s*\(|\bdecorationAdd\b|\bputBee\s*\(|\bputLayer\s*\(|\bwriteChildrenManifest\s*\(/
    const readers: string[] = []
    const coResident: string[] = []
    for (const file of sourcesIn(SCAN_DIRS)) {
      if (/^\/\/\s*auto-generated/.test(textOf(file))) continue
      const code = codeOf(file)
      if (!READS.test(code)) continue
      const name = fromRoot(file)
      readers.push(name)
      if (PERSISTS.test(code)) coResident.push(name)
    }
    // The floor: the three homes are seen as readers, so a broken pattern
    // fails here instead of passing vacuously — and, being readers, they are
    // held to persisting nothing but localStorage.
    for (const home of [
      'hypercomb-core/src/core/llm-keys.ts',
      'hypercomb-essentials/src/sharing/nostr-signer.ts',
      'hypercomb-essentials/src/assistant/change-channel.ts',
      'hypercomb-shim/src/bootstrap/device-key.ts',
    ]) expect(readers).toContain(home)
    // translation.service.ts is the last deprecated getApiKey() caller (its
    // key rides a request header; only translated text is stored). Moving it
    // to callModel pays this off.
    assertRatchet(coResident.sort(), ['hypercomb-essentials/src/commands/translation.service.ts'], 'credential read in a file that persists')
  })

  it('no page global names the signing key', () => {
    // `window.NOSTR_SECRET_KEY` once outranked the device's key: anything that
    // set it had later events signed under a key the page reported for
    // nobody, and nothing recorded the switch. The key lives in this device's
    // storage only (nostr-signer.ts). Empty allowlist, and it stays empty.
    assertRatchet(filesMatching(/\bNOSTR_SECRET_KEY\b/), [], 'page-global signing key')
  })

  it('a sandbox door is recognised in ONE place — never by a local try- regex', () => {
    // At `try-<change>.<zone>` the page runs a PUBLISHER'S package, so what the
    // shell does differently there — no keys, no signer, the door bar, the
    // courtesy refusals — hangs on one question: is this a door? Five copies
    // of the label rule once answered it (the install gate, the door bee, the
    // trial list, the module words), each free to drift from the host's. Ask
    // hypercomb-core/src/core/sandbox-door.ts (`sandboxDoorOf`,
    // `isSandboxDoor`, `isSandboxLabel`) instead. Strips of the prefix
    // (`/^try-/`) are not a door rule and do not match; `try-` followed by a
    // character class does. Empty allowlist, and it stays empty.
    const actual = filesMatching(/try-\[/).filter(file => file !== 'hypercomb-core/src/core/sandbox-door.ts')
    assertRatchet(actual, [], 'local sandbox-door regex')
  })

  it('no tool window closes a SIBLING by name — the lane decides what fits, and it parks', () => {
    // A window that shuts another one runs the OTHER's `close()`, which is the
    // participant's own verb: it empties gathered lists, selections, brushes
    // and drafts. Sharing an edge is the LANE's business (dock-lanes.ts), and
    // the lane PARKS what it displaces so the displacement costs nothing.
    //
    // This rule has had to be deleted TWICE — once from the command line's
    // notes/feedback/pheromones trio, once from files/features/observe — so it
    // is mechanical from here. A window may still emit its OWN close (that is
    // the channel the Escape cascade and the tutorial drive); what it may not
    // do is emit somebody else's.
    const UI = join(ROOT, 'hypercomb-shared/ui')
    const offenders: string[] = []
    let dirs: string[] = []
    try { dirs = entriesOf(UI).filter(d => d.isDirectory()).map(d => d.name) } catch { dirs = [] }

    for (const dir of dirs) {
      let files: readonly string[] = []
      try { files = walk(join(UI, dir)) } catch { continue }
      // Scoped to LANE OCCUPANTS. Free-floating chrome (the controls bar, the
      // format painter) legitimately closes the strip it launches — it is that
      // strip's toggle, not a rival for its edge.
      const isDockedWindow = files.some(f =>
        f.endsWith('.html') && /hcDockedPanel/.test(textOf(f)))
      if (!isDockedWindow) continue
      // 'files-viewer' owns 'files:*'; 'notes-strip' owns 'notes:*'.
      const own = dir.split('-')[0]
      for (const file of files) {
        if (file.endsWith('.spec.ts')) continue
        for (const m of codeOf(file).matchAll(/emit\s*(?:<[^>]*>)?\s*\(\s*['"`]([a-z-]+):(?:viewer-)?close['"`]/g)) {
          if (m[1] !== own) offenders.push(`${fromRoot(file)} → ${m[1]}`)
        }
      }
    }
    assertRatchet(offenders.sort(), [], 'sibling window close')
  })

  it('no listener binds every interface by default', () => {
    // A listening socket with no `host` binds 0.0.0.0 — the whole LAN. For the
    // claude bridge that is not a config nit: the broker relays ops that create
    // tiles, write resources and commit layers on a LIVE hive, so a remote
    // sender that reaches the port can ask the machine to do work on its
    // owner's data. Every listener therefore names its bind address, and the
    // default is loopback; going wide is an explicit env opt-in guarded by
    // HYPERCOMB_BRIDGE_TOKEN.
    //
    // Scanned separately from SCAN_DIRS/isSource: servers live in `scripts/`
    // as .cjs, which the main walk deliberately skips.
    const SERVER_DIRS = ['scripts', 'hypercomb-cli/src', 'hypercomb-relay', 'hypercomb-essentials/scripts']
    const isServerSource = (name: string): boolean =>
      /\.(ts|cjs|mjs|js)$/.test(name) && !name.endsWith('.d.ts') && !name.endsWith('.spec.ts')
    const walkAll = (dir: string, out: string[] = []): string[] => {
      for (const entry of entriesOf(dir)) {
        if (entry.isDirectory()) {
            // Dot-dirs here are vendored browser profiles (bundled third-party
          // extension code), not our source.
          if (!SKIP_DIRS.has(entry.name) && !entry.name.startsWith('.')) walkAll(join(dir, entry.name), out)
        } else if (isServerSource(entry.name)) out.push(join(dir, entry.name))
      }
      return out
    }

    // `port:` in a server options literal with no `host:` beside it, or a
    // `.listen(port, …)` whose second argument is not a bind-address string.
    const PORT_NO_HOST = /new\s+WebSocketServer\s*\(\s*\{(?![^}]*\bhost\s*:)[^}]*\bport\s*:/
    // Every `.listen(port, second)`: `second` is undefined when absent.
    const LISTEN_CALL = /\.listen\s*\(\s*[^,)]+\s*(?:\)|,\s*([^,)]+))/g
    const STRING_LITERAL = /^['"]/
    // The sanctioned env opt-in: `const X = process.env.Y || '127.0.0.1'`
    // declared in the same file — loopback unless someone sets it on purpose.
    const loopbackDefault = (code: string, name: string): boolean =>
      new RegExp(`\\b${name}\\s*=\\s*process\\.env\\.\\w+\\s*\\|\\|\\s*['"](?:127\\.0\\.0\\.1|localhost|::1)['"]`).test(code)
    const listensWide = (code: string): boolean => {
      for (const m of code.matchAll(LISTEN_CALL)) {
        const second = (m[1] ?? '').trim()
        if (!second) return true
        if (STRING_LITERAL.test(second)) continue
        if (/^[A-Za-z_$][\w$]*$/.test(second) && loopbackDefault(code, second)) continue
        return true
      }
      return false
    }

    const offenders: string[] = []
    for (const dir of SERVER_DIRS) {
      let files: string[]
      try { files = walkAll(join(ROOT, dir)) } catch { continue }
      for (const file of files) {
        const code = codeOf(file)
        if (PORT_NO_HOST.test(code) || listensWide(code)) {
          offenders.push(fromRoot(file))
        }
      }
    }
    assertRatchet(offenders.sort(), [
      // The deployed public nostr relay — being reachable IS its job.
      'hypercomb-relay/relay.js',
      // Dev swarm/content relay: a phone on the same wifi must reach it to
      // test peer sync, so loopback would defeat the only thing it is for.
      // It serves and accepts sig-addressed bytes (PUT verifies the hash) and
      // relays nostr events — it can NOT drive the hive the way the bridge can.
      'scripts/local-relay.ts',
    ], 'default-wide listener bind')
  })

  it('border-radius stays on the shape ladder (rounded is reserved for round things)', () => {
    // THE SHAPE LADDER — hypercomb-shared/ui/_shape.scss.
    //
    // Hypercomb is drawn out of hexagons, so the chrome around them is square
    // by default and rounds only where roundness MEANS something. The ladder
    // tops out at 4px on a rectangle (control 2 / card 3 / floating 4); above
    // that a corner stops reading as "lifted" and starts disagreeing with the
    // canvas underneath it.
    //
    // The vocabulary existed before this ratchet, but only inside
    // `_toolwindow.scss` — so it governed the tool windows while everything
    // else drifted to 8px, 12px, 14px and 2rem, one component at a time. That
    // is precisely the failure mode a ratchet exists for.
    //
    // EXEMPT: `50%`, `999px`, `99px`, and elliptical percentage forms. Those
    // are genuinely round things — avatars, dots, knobs, status pills, toggle
    // tracks — which the ladder never claimed. Only px/rem lengths on
    // rectangles are drift.
    const STYLE_DIRS = [
      'hypercomb-shared',
      'hypercomb-essentials/src',
      'hypercomb-web/src',
      'hypercomb-dev/src',
    ]
    const isStyleSource = (name: string): boolean =>
      /\.(scss|css|html|ts)$/.test(name) && !name.endsWith('.d.ts') && !name.endsWith('.spec.ts')
    const walkStyles = (dir: string, out: string[] = []): string[] => {
      for (const entry of entriesOf(dir)) {
        if (entry.isDirectory()) {
          if (!SKIP_DIRS.has(entry.name) && !entry.name.startsWith('.')) walkStyles(join(dir, entry.name), out)
        } else if (isStyleSource(entry.name)) out.push(join(dir, entry.name))
      }
      return out
    }

    // Parse the VALUES rather than pattern-matching them: a regex that tries
    // to say "a number 6 or over" also says 999px, and squaring every pill in
    // the app is the one way this ratchet could do harm. So: pull each
    // border-radius value, read its px/rem lengths as numbers, and let the
    // exemptions be exemptions.
    //
    // The value ends at a quote as well as at `;`/`{`/`}`: a drone view writes
    // its styles as an ARRAY of fragments — `'border-radius:…', 'font-size:…'`
    // — with no semicolons until `.join(';')`, so a value that stopped only at
    // `;` swallowed every fragment after it and read their lengths as this
    // declaration's. That accused three already-swept files of drift they do
    // not have, which is the one way a ratchet loses its authority.
    // TWO SPELLINGS, because both are used and only one used to be checked.
    // The CSS form stops at a quote or a newline as well as `;{}`: a drone view
    // writes its styles as an ARRAY of fragments joined later, so a value with
    // no trailing semicolon would otherwise run past the closing quote and read
    // the NEXT fragment's lengths as its own.
    // The JS form — `borderRadius: '10px'` inside an Object.assign(el.style, …)
    // — is where every miss in the first sweep hid, because a CSS-shaped scan
    // cannot see it at all. It gets its own pattern rather than a footnote.
    const RADIUS_DECL = /border-radius:([^;{}'"`\n]+)/g
    const RADIUS_PROP = /borderRadius\s*[:=]\s*(['"`][^'"`\n]*['"`])/g
    const LENGTH = /(-?[0-9]*\.?[0-9]+)(px|rem)/g
    const overLadder = (code: string): boolean => {
      for (const decl of [...code.matchAll(RADIUS_DECL), ...code.matchAll(RADIUS_PROP)]) {
        const value = decl[1]
        for (const len of value.matchAll(LENGTH)) {
          const n = Number(len[1])
          const px = len[2] === 'rem' ? n * 16 : n
          // 999px / 99px are the pill: a length so large it can only mean
          // "round this end off entirely", which is the exemption, not drift.
          if (px >= 48) continue
          if (px > 4) return true
        }
      }
      return false
    }

    const offenders: string[] = []
    for (const dir of STYLE_DIRS) {
      let files: string[]
      try { files = walkStyles(join(ROOT, dir)) } catch { continue }
      for (const file of files) {
        if (overLadder(codeOf(file))) {
          offenders.push(fromRoot(file))
        }
      }
    }
    assertRatchet(offenders.sort(), [
      // THE ARCADE IS ITS OWN ROOM. The game overlays are not app chrome —
      // they are a cabinet screen laid over it, with their own vector-juice
      // rules (chunky HUD panels, fat score plates). The ladder governs the
      // hive's interface; it does not govern a game's.
      //
      // Solomon's Key is one of these rooms (Jaime, 2026-09-13): its boards
      // (door shapes, the island, the ruins) and its own gain card, Items
      // panel and menu all render inside the full-screen game shell, never
      // over the hive.
      'hypercomb-essentials/src/games/arkanoid/overlay.ts',
      'hypercomb-essentials/src/games/bubble/overlay.ts',
      'hypercomb-essentials/src/games/roper/overlay.ts',
      'hypercomb-essentials/src/games/solomon/chamber-view.ts',
      'hypercomb-essentials/src/games/solomon/gain-screen.ts',
      'hypercomb-essentials/src/games/solomon/items-table.ts',
      'hypercomb-essentials/src/games/solomon/labyrinth-overlay.ts',
      'hypercomb-essentials/src/games/solomon/labyrinth-view.ts',
      'hypercomb-essentials/src/games/solomon/overlay.ts',
      'hypercomb-essentials/src/games/solomon/rpg-overworld.ts',
    ], 'border-radius above the shape ladder')
  })

  // ─── a tool window never names an INK ────────────────────────────────
  //
  // Every panel used to paint its labels from a literal picked against a dark
  // pane — `#eaf3f9` for a title, `rgba(207, 226, 238, 0.62)` for a lede, the
  // authored pastel for an icon. Under a bright look the pane goes cream and
  // the text stays where it was: 625 such declarations, measuring as low as
  // 1.09:1 — present in the DOM, invisible on screen.
  //
  // The vocabulary that replaced them is in `ui/_toolwindow.scss`:
  //   weight   → var(--hc-window-ink-quiet | -plain | -loud)
  //   identity → var(--hc-window-accent | -quiet), --hc-window-on-accent
  //   ground   → var(--hc-window-tint | -strong), --hc-window-wash
  //   a colour that is the POINT → tw.ink(<colour>)  (the --hc-deepen knob)
  //
  // This guards the ink side, which is where the damage was: a `color`,
  // `fill` or `stroke` set to a LIGHT literal. Dark literals are left alone —
  // they read correctly on the bright panes and the dark themes measure clean.
  // 0.28 luminance is the floor because the band from there to 0.35 is where
  // the semantic violets and reds sit (#b48ad8 is 0.33), light enough to
  // measure ~3.5:1 on cream while looking safe in the source.
  //
  // Empty allowlist, and it stays empty. Proof for the whole surface is
  // `node scripts/drive-toolwindow-contrast.cjs`, which opens each window in
  // each theme and composites every run of text over the ground it actually
  // has; it reported 0 runs under target when this was frozen.
  it('no tool-window stylesheet paints text from a light literal', () => {
    const walkStyles = (dir: string, out: string[] = []): string[] => {
      for (const entry of entriesOf(dir)) {
        if (entry.isDirectory()) {
          if (!SKIP_DIRS.has(entry.name) && !entry.name.startsWith('.')) walkStyles(join(dir, entry.name), out)
        } else if (entry.name.endsWith('.scss')) out.push(join(dir, entry.name))
      }
      return out
    }

    const parseColour = (raw: string): [number, number, number] | null => {
      const c = raw.trim()
      let m = /^#([0-9a-f]{3})$/i.exec(c)
      if (m) return [parseInt(m[1][0] + m[1][0], 16), parseInt(m[1][1] + m[1][1], 16), parseInt(m[1][2] + m[1][2], 16)]
      m = /^#([0-9a-f]{6})$/i.exec(c)
      if (m) return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)]
      m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*[\d.]+\s*)?\)$/i.exec(c)
      if (m) return [+m[1], +m[2], +m[3]]
      return null
    }
    // WCAG relative luminance — the same number the driver measures with, so
    // the ratchet and the reading can never disagree about what "light" is.
    const luminance = ([r, g, b]: [number, number, number]): number => {
      const chan = (v: number): number => {
        const x = v / 255
        return x > 0.03928 ? Math.pow((x + 0.055) / 1.055, 2.4) : x / 12.92
      }
      return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b)
    }

    const offenders: string[] = []
    let files: string[]
    try { files = walkStyles(join(ROOT, 'hypercomb-shared/ui')) } catch { files = [] }
    for (const file of files) {
      const code = codeOf(file)
      const decl = /(^|[\s;{])(color|fill|stroke)\s*:\s*(#[0-9a-f]{3,6}|rgba?\([\d.,\s]*\))\s*(?=[;}])/gim
      let hit
      while ((hit = decl.exec(code))) {
        const rgb = parseColour(hit[3])
        if (rgb && luminance(rgb) > 0.28) {
          offenders.push(fromRoot(file))
          break
        }
      }
    }
    assertRatchet(offenders.sort(), [], 'a light ink literal in a tool window')
  })

  // ── ICONS RESOLVE BY LIGATURE, AND THE FONT IS A SUBSET ──────────────────
  //
  // A `.mat-sym` element's text IS the glyph name, and the shipped Material
  // Symbols font carries only the names the UI is known to render
  // (scripts/icon-names.cjs → scripts/fetch-fonts.cjs → public/fonts/icons.txt
  // per shell). A name that reaches a template without reaching the subset
  // does not blank: the global `.mat-sym` stack falls back to system-ui and
  // the ligature renders as a WORD in the middle of the UI — "CABLE" over the
  // roper row, "AR" and "BJE" clipped in the rail. It has shipped that way
  // three times. This is the mechanical guard: everything the extractor can
  // prove is rendered must be in every shell's list, or the fix is
  // `node scripts/fetch-fonts.cjs <shell>/public/fonts inter … material-symbols`
  // — never a smaller list.
  // ── THE MODEL'S VOCABULARY IS THE CENSUS, NOT A LIST IN THE SHELL ────
  //
  // `hypercomb-grammar.ts` once carried `CALLABLE_FORMS`: five behaviour names
  // and their argument shapes, written by hand, in the shell, beside the
  // parser. Being a second copy of a list, it drifted the way second copies
  // always drift — toward less than exists. A participant asked a local model
  // to delete a tile and was told there is no delete behaviour, because
  // `/remove` was not among the five, though it had shipped for months and any
  // participant could type it.
  //
  // Authority now lives on each behaviour (`QueenBee.machine`) and the shell
  // module derives from the live census. This ratchet is what stops the table
  // growing back: the grammar module may not NAME a behaviour. If a new verb
  // needs offering to a model, the fix is a `machine` block on that verb — in
  // the file that implements it, beside the parser that reads its arguments.
  it('the model grammar module names no behaviour', () => {
    // The parser moved down to core (core/machine-plan.ts, 2026-11-11) and
    // the shell file became its door; the rule follows the code, and still
    // holds for the door.
    const grammar = [
      join(ROOT, 'hypercomb-core', 'src', 'core', 'machine-plan.ts'),
      join(ROOT, 'hypercomb-runtime', 'src', 'chat-window', 'ui', 'chat-window', 'hypercomb-grammar.ts'),
    ].map(file => textOf(file)).join('\n')

    // The live census: every command word a queen or a manual provider claims.
    const census = new Set<string>()
    for (const file of walk(join(ROOT, 'hypercomb-essentials', 'src'))) {
      if (file.endsWith('.spec.ts')) continue
      const code = codeOf(file)
      for (const m of code.matchAll(/(?:readonly )?command = '([a-z][a-z0-9-]*)'/g)) census.add(m[1])
      for (const m of code.matchAll(/\{ name: '([a-z][a-z0-9-]*)', description:/g)) census.add(m[1])
    }
    expect(census.size, 'the behaviour census could not be read').toBeGreaterThan(80)

    // Every word the shell module states, outside its own prose.
    const named = new Set<string>()
    const code = stripComments(grammar)
    for (const m of code.matchAll(/['"`]\/?([a-z][a-z0-9-]*)['"`]/g)) {
      if (census.has(m[1])) named.add(m[1])
    }

    expect(
      [...named].sort(),
      'the shell must not name behaviours for machine use — declare `machine` on the behaviour instead',
    ).toEqual([])
  })

  // Its own timeout, because its cost is not this file's to share: requiring
  // scripts/icon-names.cjs runs THAT script's walk — ~1,850 files read and
  // matched against its ligature patterns — and the point of the ratchet is
  // to check the very list the font build uses, so the shared read above
  // cannot stand in for it. It measured 2.1-2.9 s by itself and 3.5 s on a
  // loaded machine, too close to vitest's own 5 s default. The 20 s here
  // equals vitest.config.ts's suite-wide hang guard today, and is kept
  // deliberately independent of it: this test's bound is set by the script's
  // walk, so it stays put if the suite default ever moves.
  it('every icon the UI renders ships in every shell\'s icon subset', { timeout: 20_000 }, () => {
    const require = createRequire(import.meta.url)
    const wanted = require('./scripts/icon-names.cjs') as string[]
    expect(wanted.length).toBeGreaterThan(100)
    const shells = ['hypercomb-web', 'hypercomb-dev', 'hypercomb-shim']
    const stale: string[] = []
    for (const shell of shells) {
      const list = join(__dirname, shell, 'public', 'fonts', 'icons.txt')
      if (!existsSync(list)) { stale.push(`${shell}: no icons.txt`); continue }
      const have = new Set(readFileSync(list, 'utf8').split('\n').map(s => s.trim()).filter(Boolean))
      for (const name of wanted) if (!have.has(name)) stale.push(`${shell}: ${name}`)
    }
    expect(stale, 'rendered icon names missing from a shipped subset — rerun scripts/fetch-fonts.cjs').toEqual([])
  })

  // ── PRUNE SAFETY ─────────────────────────────────────────────────────────
  //
  // THE RATCHET THAT REPLACES THE BARE-WORD SPELLING GUARD.
  //
  // Under the molecule direction a tile NAME is itself a pool address, minted
  // by any participant on any host who types a word — so no registry can
  // enumerate the dangerous case, and no denylist can protect it. What CAN be
  // held mechanically is the shape of the code: anything that removes a
  // directory recursively must have consulted `directory-safety.ts` first,
  // where the rule (THE ENTRY DECIDES, NEVER THE DIRECTORY) lives.
  //
  // Phrased as a DEPENDENCY, not as a pattern match, on purpose: a dependency
  // is satisfiable by fixing the code, whereas a pattern that fires on sites
  // that are safe by other means can only be satisfied by growing an
  // allowlist. The allowlist below is therefore FRESH — it names code that is
  // now SEEN rather than unscanned — and it may only shrink.
  //
  // Note the two scan surfaces this adds. `SCAN_DIRS` is `.ts` only, and the
  // largest concentration of unguarded full-root wipes in the tree is not
  // TypeScript: ~35 harness files under `scripts/` and `hypercomb-relay/`
  // each carry a verbatim `for await ([name] of root.entries())
  // root.removeEntry(name, { recursive: true })`. They are not user-reachable,
  // but they are the thing a future implementer copy-pastes into a
  // diagnostic, and until now they were outside every ratchet.

  /** Files a prune-safety scan reads: source in any language the tree ships,
   *  minus emitted artifacts and specs. Deliberately wider than `isSource`. */
  const isPruneScannable = (name: string): boolean =>
    /\.(ts|js|cjs|mjs|html)$/.test(name)
    && !name.endsWith('.d.ts')
    && !name.endsWith('.spec.ts')
    && !name.endsWith('.test.ts')

  const pruneWalk = (dir: string, out: string[] = []): string[] => {
    const entries = (() => {
      try { return entriesOf(dir) } catch { return [] }
    })()
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) pruneWalk(join(dir, entry.name), out)
      } else if (isPruneScannable(entry.name)) {
        out.push(join(dir, entry.name))
      }
    }
    return out
  }

  // `hypercomb-client/app/ui` only: `frontend/` and `host-shell/main.js` are
  // BUILT BUNDLES (the same category as `dist`), and scanning an artifact
  // double-counts a source file that is already scanned.
  const PRUNE_SCAN_DIRS = [
    ...SCAN_DIRS,
    'hypercomb-client/app/ui',
    'hypercomb-dev/public',
    'hypercomb-relay',
    'scripts',
  ]

  const pruneFilesMatching = (pattern: RegExp, exclude: RegExp): string[] => {
    const hits = new Set<string>()
    for (const dir of PRUNE_SCAN_DIRS) {
      let files: string[]
      try { files = pruneWalk(join(ROOT, dir)) } catch { continue }
      for (const file of files) {
        const code = codeOf(file)
        if (pattern.test(code) && !exclude.test(code)) {
          hits.add(fromRoot(file))
        }
      }
    }
    return [...hits].sort()
  }

  it('a recursive directory removal consults directory-safety', () => {
    // The GUARD side: importing the module is not enough, one of its
    // primitives must actually be named. `hardDeleteVetoFor` is the veto for
    // "may I remove this whole directory", `planNamedRemovalFor` for "may I
    // remove the names I minted", `documentSweepVetoFor` for a one-current-
    // document pool, and `classifyDirectoryEntry` for a per-entry decision.
    const CONSULTS = /hardDeleteVetoFor|planNamedRemovalFor|documentSweepVetoFor|classifyDirectoryEntry|directory-safety/
    const RECURSIVE = /removeEntry\([^)]*\{\s*recursive/

    // FRESH allowlist. Every entry below was read in the 2026-09 prune-safety
    // pass and is listed with the reason it is safe. It may only SHRINK.
    const allowed = [
      // ── Verified safe by a different, sufficient guard ──────────────────
      // (sweep.queen.ts used to sit here on the strength of `isLegitName`
      // admitting every 64-hex name. It kept its OWN marker regex — 4-hex,
      // where every other reader uses 8 digits — so a marker minted by
      // `markerName()` classified as a stray to quarantine. It now calls
      // `classifyDirectoryEntry` and the allowlist entry is gone.)
      // The shim's own classifier — the file directory-safety.ts was written
      // FROM. Its root removeEntry ignores `recursive` entirely and no-ops on
      // content; only NativeSigDirectory deletes, and by name.
      'hypercomb-runtime/src/native-filesystem.ts',
      // Removes only the addresses its own seed() created; its header states
      // it never enumerates the root looking for things to delete.
      'hypercomb-shared/core/packed-store-scale-probe.ts',
      // (The two plaintext-folder removers once listed here as inert are gone:
      // the command line's remove ops commit through /remove's queen, and the
      // cut-paste destination form was retired, 2026-10-14/15.)
      // ── The retired Angular app ─────────────────────────────────────────
      'hypercomb-legacy/src/app/common/opfs/file-explorer/opfs-file-explorer.component.ts',
      'hypercomb-legacy/src/app/common/opfs/opfs-manager.ts',
      // ── HARNESS RESET, DRIVEN PROFILE ONLY ──────────────────────────────
      // Each of these wipes the whole OPFS root to start a scenario from
      // nothing. Pointed at a real profile instead of a driven one they
      // destroy a participant's entire hive. They are listed rather than
      // fixed because they are throwaway drivers — but they are now SEEN, so
      // the next copy of the pattern shows up as drift.
      'hypercomb-relay/audit-browser-adopt-image.cjs',
      'hypercomb-relay/audit-getresource-miss.cjs',
      'hypercomb-relay/audit-late-join-recovery.cjs',
      'hypercomb-relay/audit-layerless-visuals.cjs',
      'hypercomb-relay/audit-live-second-joiner.cjs',
      'hypercomb-relay/audit-sw-resource-fallback.cjs',
      'hypercomb-relay/audit-swarm-union-adopt.cjs',
      'scripts/drive-existing-data-repro.cjs',
      'scripts/drive-filter-audit.cjs',
      'scripts/drive-incognito-sync-test.cjs',
      'scripts/drive-late-joiner-test.cjs',
      'scripts/drive-local-tiles-test.cjs',
      'scripts/drive-real-late-joiner.cjs',
      'scripts/drive-reload-late-joiner.cjs',
      'scripts/drive-swarm-sync-test.cjs',
      'scripts/verify-adopt-cross-port.cjs',
      'scripts/verify-adopt-in-place.cjs',
      'scripts/verify-double-adopt.cjs',
      'scripts/verify-exploration-presence.cjs',
      'scripts/verify-interest-signal.cjs',
      'scripts/verify-label-auto-adopt.cjs',
      'scripts/verify-label-input.cjs',
      'scripts/verify-multi-adopt.cjs',
      'scripts/verify-open-for-subscribers-toggle.cjs',
      'scripts/verify-participant-panel.cjs',
      'scripts/verify-peer-index-honored.cjs',
      'scripts/verify-presence-banner.cjs',
      'scripts/verify-readopt-dedup.cjs',
      'scripts/verify-registry-fix.cjs',
      'scripts/verify-share-flow.cjs',
      'scripts/verify-subscribe-and-follow.cjs',
      'scripts/verify-subscribe-consent-toast.cjs',
      'scripts/verify-subscribe-trail-and-merkle.cjs',
      'scripts/verify-toggle-rejoin.cjs',
    ]

    assertRatchet(
      pruneFilesMatching(RECURSIVE, CONSULTS),
      allowed,
      'a recursive removeEntry must consult directory-safety.ts — THE ENTRY DECIDES, NEVER THE DIRECTORY',
    )
  })

  it('no directory entry name is turned into a number by parseInt', () => {
    // THE ROOT CAUSE IS `parseInt`, NOT THE MISSING REGEX.
    // `parseInt('99999999ab3f…', 10)` returns the PREFIX 99999999 — it stops
    // at the first non-digit — so pairing it with an `isNaN` reject is the
    // exact check its prefix semantics defeats. `Number` of the same name is
    // NaN. One marker minted from that prefix is `String(100000000)
    // .padStart(8, '0')` — nine digits, which every reader's /^\d{8}$/ then
    // rejects forever, with no repair path short of renaming on disk.
    //
    // So the sanctioned spelling is `classifyDirectoryEntry(...) === 'marker'`
    // followed by `Number(name)`, and `parseInt` near a directory walk is
    // drift. Empty allowlist: every site was fixed in the same pass.
    const offenders: string[] = []
    for (const dir of PRUNE_SCAN_DIRS) {
      let files: string[]
      try { files = pruneWalk(join(ROOT, dir)) } catch { continue }
      for (const file of files) {
        const code = codeOf(file)
        // A directory walk anywhere in the file, and a parseInt over
        // something that reads like an entry name. Deliberately coarse: a
        // regex that tries to BIND the walk to the parse cannot survive
        // `of (bag as any).entries()`, which is how every one of these sites
        // was actually spelled — it would pass vacuously. Verified against
        // the pre-fix revisions of history.service.ts and
        // computation.service.ts: both match this pair.
        if (!/\.(entries|keys)\s*\(\s*\)/.test(code)) continue
        if (!/parseInt\s*\(\s*(?:\w*[Nn]ame|entry\.name|e\.name)\b/.test(code)) continue
        offenders.push(fromRoot(file))
      }
    }
    assertRatchet(
      [...new Set(offenders)].sort(),
      [],
      'parseInt over a directory entry name — classify with classifyDirectoryEntry, then use Number',
    )
  })

  it('no door judges a machine call for itself — admission is asked, never re-derived', () => {
    // DEFAULT-ELSEWHERE. Four surfaces turn language into execution here, and
    // for a while each judged machine callers on its own: one was default-deny,
    // one filtered concealed verbs, one weighed destruction against a hand-kept
    // set of four names that had already drifted (`/cut` was never on it), and
    // one weighed nothing at all. The differences were not a design — they were
    // the order the doors were written in.
    //
    // An admission rule in four copies does not fail safe. It fails OPEN at
    // whichever copy was not updated, which is the same shape as the pool
    // lists that drifted until `/flatten` deleted a pool, and as
    // `CALLABLE_FORMS`, which told a participant this hive has no delete
    // behaviour. So the judgement lives once, in core's `machine-admission`,
    // and a door supplies only WHO is calling and which census row the spoken
    // word resolves to.
    //
    // What this forbids is narrow and exact: weighing a DECLARED reach or scope
    // against a literal anywhere but the gate. Declaring one (`reach: 'editing'`
    // on a behaviour) is untouched — that is a behaviour describing itself,
    // which is the whole point. Empty allowlist: the gate compares by ladder
    // position, so there is nothing here to grandfather.
    const actual = filesMatching(
      /\bmachine\s*[?!]?\.\s*(?:reach|scope)\s*[!=]==\s*['"`]/)
    assertRatchet(actual, [], 'a door re-deriving machine admission instead of asking the gate')
  })

  it('every IoC key somebody resolves is a key somebody registers', () => {
    // A LOOKUP THAT NAMES NOTHING IS SILENT. `ioc.get` is exact-match and
    // returns `undefined` for an unknown key, and nearly every consumer treats
    // undefined as "that capability isn't here yet" — a legitimate state during
    // boot. So a key that NO ONE registers does not throw, does not warn, and
    // does not fail a test: it degrades to the absent-service branch forever.
    //
    // This is not hypothetical. The hypercomb-runtime carve-out (ce9eb3720)
    // rewrote store.ts's four broker/mesh/history/host-sync lookups from
    // '@diamondcoreprocessor.com/X' to '@X' so the new package would not name
    // an essentials namespace — a correct instinct — but nothing registered the
    // short names. For two and a half weeks Store.getResource could not fetch a
    // single remote byte: `if (!broker?.fetchBySig) return null` on every call.
    // Swarm tiles arrived without their images and nothing anywhere said why.
    // The spec that covered it registered the short key itself, so it passed.
    //
    // The runtime-contract keys are the fix and the reason this ratchet exists:
    // a package that must not name a namespace resolves a bare capability name,
    // and the provider registers BOTH. This check simply proves the two halves
    // still meet. Empty allowlist — an unregistered key is never correct.
    const gets = new Map<string, Set<string>>()   // key → files resolving it
    const registered = new Set<string>()
    const constKeys = new Map<string, string>()   // CONST_NAME → '@literal'
    const sources: { rel: string; code: string }[] = []

    // `.spec` files are excluded from `walk`, which matters here: a test that
    // registers its own stub must not be able to satisfy production's lookup.
    for (const file of sourcesIn(SCAN_DIRS)) {
      sources.push({ rel: fromRoot(file), code: codeOf(file) })
    }

    // A key is very often declared once and shared, so resolve the indirection
    // before judging anything: `const FOO_KEY = '@x/Y'` then `register(FOO_KEY)`.
    for (const { code } of sources) {
      for (const m of code.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*['"`](@[^'"`]+)['"`]/g)) {
        constKeys.set(m[1], m[2])
      }
    }

    for (const { rel, code } of sources) {
      // `[\s\S]*?` spans the newline in a wrapped `register(\n  '@x/Y',\n …)`.
      for (const m of code.matchAll(/\bregister\s*\??\.?\s*\(\s*[\s\S]{0,40}?(['"`](@[^'"`]+)['"`]|([A-Za-z_$][\w$]*))/g)) {
        const literal = m[2]
        if (literal) { registered.add(literal); continue }
        const viaConst = m[3] ? constKeys.get(m[3]) : undefined
        if (viaConst) registered.add(viaConst)
      }
      for (const m of code.matchAll(/\bget\s*(?:<[^>]*>)?\s*\(\s*['"`](@[^'"`]+)['"`]/g)) {
        const key = m[1]
        if (!gets.has(key)) gets.set(key, new Set())
        gets.get(key)!.add(rel)
      }
    }

    // Scoped to NAMESPACE-FREE keys — '@ContentBrokerDrone', not
    // '@domain.com/Thing'. A bare capability name is precisely the
    // runtime-contract form: the shape a package reaches for when it must not
    // name a provider's namespace, and therefore the shape whose two halves
    // are written in different packages by different hands and can drift apart
    // without one file looking wrong. Namespaced keys are left to their own
    // owners; several are registered through provider-specific helpers
    // (publishService, and a couple of genuine orphans worth their own pass)
    // and folding them in here would make this ratchet about something else.
    const isRuntimeContractKey = (key: string): boolean => !key.includes('/')

    const orphans: string[] = []
    for (const [key, files] of gets) {
      if (!isRuntimeContractKey(key)) continue
      if (registered.has(key)) continue
      for (const file of files) orphans.push(`${key}  ←  ${file}`)
    }
    assertRatchet(
      orphans.sort(),
      [],
      'a namespace-free IoC key resolved but never registered — the lookup silently answers undefined forever',
    )
  })
  // ── ATOMIC MODULES (documentation/atomic-modules-plan.md) ─────────────────
  // The atomized domains — the one list scripts/build-module.ts reads too.
  const ATOMIZED_ROOTS: readonly string[] =
    (JSON.parse(readFileSync(join(ROOT, 'hypercomb-essentials/atomized-roots.json'), 'utf8')) as { roots: string[] }).roots
  // Every spelling the side-effect barrel generator (scripts/prepare.ts) knows,
  // plus optional chaining (`ioc?.register`, `whenReady?.<T>(`), type
  // arguments holding `=>`, and an unindented module-scope `x.register(…)`.
  // A whenReady that ADDS (a shell surface into its registry) is registration
  // too, and so is a module-scope call-result registration (`hostIoc()?.register?.(`).
  // The assistant's own doors into the map count at module scope:
  // `publishService` (an IoC register that polls until the shell map holds
  // it), `registerLlmProvider` (the IoC provider registry), and a whenReady
  // that `addProvider`s a slash provider. Called inside a function they run
  // when a bee asks, which is the bee's act. A table a module keeps for
  // itself (screensaver motions, bubble styles, published-pool handlers) is
  // not the hive and is not counted.
  const SELF_REGISTRATION = /\bioc\s*\??\.\s*register\s*(?:\?\.)?\s*(?:<[^>]*>)?\s*\(|registerShellSurface\s*\(|^(?:publishService|registerLlmProvider)\s*\(|\bwhenReady\s*(?:\?\.)?\s*(?:<[\s\S]{0,200}?>)?\s*(?:\?\.)?\s*\([\s\S]{0,400}?\.(?:register|add|addProvider)\s*(?:\?\.)?\s*\(|^register\s*(?:<[^>]*>)?\s*\(|^[\w$.]+(?:\(\))?\s*\??\.\s*register\s*(?:\?\.)?\s*\(/m
  const registersItself = (file: string): boolean => SELF_REGISTRATION.test(codeOf(file))
  const inAtomizedRoot = (file: string): boolean => {
    const rel = relative(join(ROOT, 'hypercomb-essentials/src'), file).replace(/\\/g, '/')
    return ATOMIZED_ROOTS.some(root => rel === root || rel.startsWith(`${root}/`))
  }
  /** A behaviour the hive registers — the build's own rule (build-module.ts
   *  isBee): drones and workers, and in an atomized domain every queen that
   *  registers itself, because a word is a behaviour too. */
  const isBehaviour = (file: string): boolean =>
    /\.(drone|worker)\.ts$/.test(file) || (/\.(queen|bee)\.ts$/.test(file) && inAtomizedRoot(file) && registersItself(file))

  it('one behaviour per feature — a game directory holds exactly one drone', () => {
    // documentation/atomic-modules-plan.md: a feature is ONE behaviour the
    // hive registers plus any number of dependency atoms it never registers.
    // Games are the production line; the rule widens to every feature dir as
    // each domain is atomized. Nesting is fine — a dependency may hold
    // dependencies — but a bee never holds another bee.
    const over: string[] = []
    const visit = (dir: string): void => {
      let entries: Dirent[]
      try { entries = entriesOf(dir) } catch { return }
      const bees = entries.filter(e => e.isFile() && isSource(e.name) && isBehaviour(join(dir, e.name))).map(e => e.name)
      if (bees.length > 1) over.push(`${fromRoot(dir)}: ${bees.join(', ')}`)
      for (const e of entries) if (e.isDirectory() && !SKIP_DIRS.has(e.name)) visit(join(dir, e.name))
    }
    visit(join(ROOT, 'hypercomb-essentials/src/games'))
    expect(over, 'a game directory grew a second behaviour — make it a dependency the one bee wires').toEqual([])
  })

  it('a dependency never registers — registration is the bee\'s act (frozen debt drains)', () => {
    // A non-bee file that calls ioc.register / registerShellSurface, or
    // wires a registry through whenReady, behaves as a behaviour without
    // being one, so the hive's behaviour count lies. The bee wires; the
    // dependency exports. Games paid first (queens + the neon-grid theme).
    const actual: string[] = []
    for (const file of walk(join(ROOT, 'hypercomb-essentials/src'))) {
      if (isBehaviour(file)) continue
      if (registersItself(file)) actual.push(fromRoot(file))
    }
    assertRatchet(actual.sort(), [
      'hypercomb-essentials/src/assistant/llm-provider-registry.ts',
      'hypercomb-essentials/src/revolucionstyle.com/cigar/cigar-catalog.service.ts',
      'hypercomb-essentials/src/revolucionstyle.com/journal/journal.service.ts',
      'hypercomb-essentials/src/revolucionstyle.com/lounge/lounge.queen.ts',
      'hypercomb-essentials/src/revolucionstyle.com/wheel/flavor-wheel.service.ts',
    ], 'dependency self-registration')
  })

  it('essentials never reads the origin-wide swarm flag — membership is per tab', () => {
    // `hc:mesh-public` lives in localStorage, which every tab on the origin
    // shares, and the shell rewrites it from each tab's own session at boot.
    // A second tab that opened unjoined therefore silenced the JOINED tab
    // mid-meeting — no beacon, no publish, no new subscription — while its UI
    // still said joined (second-tab-silences-joined-tab). Membership is this
    // tab's: `isJoinedHere()` in hypercomb-essentials/src/sharing/
    // membership.ts, seeded from the tab's session and following
    // `mesh:public-changed`. The literal may appear in comments; in code,
    // never. Empty allowlist, and it stays empty.
    const actual: string[] = []
    for (const file of walk(join(ROOT, 'hypercomb-essentials/src'))) {
      if (/['"`]hc:mesh-public['"`]/.test(codeOf(file))) actual.push(fromRoot(file))
    }
    assertRatchet(actual.sort(), [], 'origin-wide swarm flag read in essentials')
  })

  it('a shell surface binds a late module service when it arrives — never once at construction', () => {
    // On the web shell the essentials bees load from OPFS AFTER the shell
    // surfaces are built; only the boot lane loads first. `fromRuntime(get(KEY))`
    // listens only if KEY is registered at that moment, so for any other key
    // it never listens on hypercomb.io — the toasts, the command palette and
    // the shortcut sheet were all dead live that way (2026-10-23,
    // documentation/shell-surfaces.md "Binding to a module service"). Bind
    // through window.ioc.whenReady instead. The boot-lane keys are read from
    // the source, never listed here. Empty allowlist, and it stays empty.
    const bootKeys = new Set<string>()
    for (const file of walk(join(ROOT, 'hypercomb-essentials/src'))) {
      const text = textOf(file)
      if (!/\.boot\.drone\.ts$/.test(file) && !/readonly lane = 'boot'/.test(text)) continue
      for (const m of text.matchAll(/register\(\s*'(@diamondcoreprocessor\.com\/[A-Za-z]+)'/g)) bootKeys.add(m[1])
    }
    const actual: string[] = []
    for (const dir of ['hypercomb-shared', 'hypercomb-web/src']) {
      for (const file of walk(join(ROOT, dir))) {
        for (const m of codeOf(file).matchAll(/fromRuntime\(\s*get(?:<[^>]*>)?\(\s*'(@diamondcoreprocessor\.com\/[A-Za-z]+)'/g)) {
          if (!bootKeys.has(m[1])) actual.push(`${fromRoot(file)}: ${m[1]}`)
        }
      }
    }
    expect(bootKeys.has('@diamondcoreprocessor.com/InputGate'), 'the boot-lane scan found nothing — its pattern drifted').toBe(true)
    assertRatchet(actual.sort(), [], 'module service bound once at construction')
  })

  it('a mesh address is a computed signature — never a word written into the source', () => {
    // THE SIGNATURES ARE THE ONLY THING THAT CAN BE QUERIED (relay.js address
    // gate, nostr-mesh #addressable): a relay refuses a read or a write at
    // anything but a 64-hex signature, so a word handed to the mesh is a
    // channel that is silently deaf — and on a relay before the gate, one
    // every scanner could hear. An address is derived (sign(word \0 room \0
    // secret), a layer sig), never written down: no string literal, and no
    // string constant naming a word, as the address of subscribe,
    // ensureStartedForSig, awaitReadyForSig or publish. The one entry is the
    // content broker's drained ask word ('broker:fetch'); it leaves with the
    // last build that asks there. The allowlist may only shrink.
    const literal = /\.(?:subscribe|ensureStartedForSig|awaitReadyForSig)\(\s*['"`]|\.publish\(\s*[^,()]+,\s*['"`]/
    // Every per-constant pattern below opens with one of these calls, so a
    // file that makes none of them cannot match one — skipping it spares
    // building a RegExp for each of its constants and changes no result.
    const meshCall = /\.(?:subscribe|ensureStartedForSig|awaitReadyForSig|publish)\(/
    const actual: string[] = []
    for (const file of walk(join(ROOT, 'hypercomb-essentials/src'))) {
      if (/\.spec\.ts$/.test(file)) continue
      const code = codeOf(file)
      const where = fromRoot(file)
      if (literal.test(code)) actual.push(where)
      if (!meshCall.test(code)) continue
      for (const m of code.matchAll(/\bconst\s+([A-Z][A-Z0-9_]*)\s*=\s*['"`]([^'"`]*)['"`]/g)) {
        if (/^[0-9a-f]{64}$/.test(m[2])) continue
        const use = new RegExp(`\\.(?:subscribe|ensureStartedForSig|awaitReadyForSig)\\(\\s*${m[1]}\\b|\\.publish\\(\\s*[^,()]+,\\s*${m[1]}\\b`)
        if (use.test(code)) actual.push(`${where}:${m[1]}`)
      }
    }
    assertRatchet(actual.sort(), [
      'hypercomb-essentials/src/sharing/content-broker.boot.drone.ts:LEGACY_ASK_WORD',
    ], 'mesh address written as a word')
  })

  it('no shipped default names a home machine — the public install names only hypercomb.com', () => {
    // jwize, 2026-10-11: "we can't rely on my computer being on that is
    // ridiculous for my setup" → "yes, open default on hypercomb.com". The
    // home machine jwize.com is no relay, byte mirror, example roster or
    // example text a public install ships. An operator may still CHOOSE it
    // (a relay list they set, a meeting link, a fallback list) — that is
    // their data, never this source. Comments are history and are not
    // scanned; specs and operator-run scripts are not shipped. The allowlist
    // is empty and stays empty.
    const quoted = /['"`][^'"`\n]*\bjwize\.com\b/
    const actual: string[] = []
    for (const file of sourcesIn(SCAN_DIRS.filter(d => d !== 'hypercomb-essentials/scripts'))) {
      if (quoted.test(codeOf(file))) actual.push(fromRoot(file))
    }
    // What a shell serves as data: the first-boot rosters and the rest of public/.
    for (const shell of ['hypercomb-web/public', 'hypercomb-dev/public']) {
      for (const name of readdirSync(join(ROOT, shell))) {
        if (!name.endsWith('.json')) continue
        if (/\bjwize\.com\b/.test(readFileSync(join(ROOT, shell, name), 'utf8'))) actual.push(`${shell}/${name}`)
      }
    }
    assertRatchet(actual.sort(), [], 'a shipped default naming jwize.com')
  })

  it('the shipped meeting point, the room words\' shipped point and the read floor are one host', () => {
    // The default relay (nostr-mesh LIVE_RELAY), the point the comparison
    // words treat as "the default" (D4, presence-status SHIPPED_POINT) and the
    // host a cold install READS from (the shell's DEFAULT_HOST_ZONES) must
    // move together: a default relay the words do not know changes every
    // default room's pair. None of them is an upload host (the ratchet below).
    // The package floor's MEETING_POINT too: a package whose bytes do not name
    // it is moved, so a default that moved without it would move every current
    // package as if it were old.
    const literal = (file: string, re: RegExp): string => re.exec(readFileSync(join(ROOT, file), 'utf8'))?.[1] ?? ''
    const relay = literal('hypercomb-essentials/src/sharing/nostr-mesh.drone.ts', /^const LIVE_RELAY = '([^']+)'/m)
    expect(relay).toBe('wss://hypercomb.com')
    expect(literal('hypercomb-web/src/setup/package-floor.ts', /^export const MEETING_POINT = '([^']+)'/m)).toBe(relay)
    const host = new URL(relay).host
    expect(literal('hypercomb-shared/ui/presence-banner/presence-status.ts', /^export const SHIPPED_POINT = '([^']+)'/m)).toBe(host)
    expect(literal('hypercomb-runtime/src/host-zones.ts', /^export const DEFAULT_HOST_ZONES: readonly string\[\] = \['([^']+)'\]/m)).toBe(host)
  })

  it('no shipped default upload host — nothing seeds a hosts pool, and the swarm uploads only where the participant named', () => {
    // jwize 2026-10-11: "we can't give hosting away for free"; "Let's just
    // make sure that there isn't a default host"; "the source of truth is the
    // host field". A swarm's bytes go to the page's publish marks, else the
    // host field (the meeting point the participant entered), else nowhere —
    // and a READ host (DEFAULT_HOST_ZONES, the update scout, example hives)
    // is never a place anyone's bytes are written. The allowlist is empty and
    // stays empty.
    const read = (file: string): string => readFileSync(join(ROOT, file), 'utf8')
    // 1. Nothing plants a host in the hosts pool on its own: no shipped
    //    source names a seed, or adds a host it was not given.
    const seeds: string[] = []
    const seed = /\bSEED_HOST\b|\b(?:addCommunityHost|addHostZone)\(\s*['"`]/
    for (const file of sourcesIn(SCAN_DIRS)) if (seed.test(codeOf(file))) seeds.push(fromRoot(file))
    assertRatchet(seeds.sort(), [], 'a shipped seed host')
    // 2. The resolver reads only what the participant named: a branch's
    //    publish marks and the host field — never the hosts pool, never the
    //    meeting point's card, never a host of its own.
    const resolver = stripComments(read('hypercomb-essentials/src/sharing/swarm-hosts.ts'))
    expect(resolver).not.toMatch(/listCommunityHosts|COMMUNITY_HOSTS_POOL|community:hosts|readPool|relayParticipants|HOSTS_SEEDED_KEY|hc:hosts:seeded/)
    expect(resolver).not.toMatch(/['"`][a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?['"`]/)
    // 3. A meeting point's card offers no one's bytes a home: packages from
    //    before 2026-10-11 read PARTICIPANTS as an upload tier.
    for (const toml of ['hypercomb-relay/meet-worker/wrangler.meet-open.toml', 'hypercomb-relay/meet-worker/wrangler.meet.toml']) {
      const participants = /^PARTICIPANTS\s*=\s*"([^"]*)"/m.exec(read(toml))?.[1] ?? ''
      expect(['all', 'zones'], toml).not.toContain(participants.trim().toLowerCase())
    }
  })

  it('no side word writes to a host nobody named — the public host is the participant\'s, and the public content host is READ only', () => {
    // jwize 2026-10-11: "make sure that there isn't a default host";
    // hypercomb.com "is for testing purposes and may be retired". profile,
    // features, harness offer, language offer/missing, module's publishing
    // words, arrival, vocabulary and the publish panel used to fall back to
    // the compiled public content host (or a standing pluginthematrix.com)
    // when the participant named none, so a word with no host wrote to one
    // nobody chose. Now: the host the word names, else the public host the
    // participant NAMED, else the word refuses and asks for @<host>.
    const read = (file: string): string => readFileSync(join(ROOT, file), 'utf8')
    // 1. The participant's public host has no default.
    expect(/^const DEFAULT_PUBLIC_HOST_DOMAIN = '([^']*)'/m.exec(read('hypercomb-essentials/src/sharing/host-sync.service.ts'))?.[1]).toBe('')
    // 2. `PUBLIC_CONTENT_HOSTS[0]` — the one compiled host — stays only where
    //    it is READ (a profile show, a module word that only reads a sandbox,
    //    the publish panel's read door) or where the plan left it on purpose
    //    (the domain claim request; the operator's own deploy stamp). This
    //    list may only shrink.
    const actual: string[] = []
    for (const file of sourcesIn(SCAN_DIRS)) if (/PUBLIC_CONTENT_HOSTS\[0\]/.test(codeOf(file))) actual.push(fromRoot(file))
    assertRatchet(actual.sort(), [
      'hypercomb-essentials/src/assistant/claude-bridge.worker.ts',
      'hypercomb-essentials/src/assistant/module.queen.ts',
      'hypercomb-essentials/src/commands/domain.queen.ts',
      'hypercomb-essentials/src/sharing/profile.queen.ts',
      'hypercomb-essentials/src/sharing/publish-status.drone.ts',
    ], 'the compiled public content host used outside a read')
  })

  // ─── PERFORMANCE RATCHETS (documentation/performance-plan.md, Step 0) ──
  //
  // The scoreboard's static half: three costs that need no browser to see,
  // frozen on 2026-10-23 so the waves can only lower them. P5 forbids field
  // telemetry, so a number that is not held locally is not held at all — and
  // a cost that may grow between measurements is not a cost anyone owns. Same
  // rule as every ratchet above: a new site is drift (fix the code), a site
  // that leaves is debt paid (lower the allowance so the ratchet clicks).

  it('no new always-on ticker — the frame loop\'s consumers may only shrink', () => {
    // An idle hive paints 120 frames a second, under covering views and on
    // published doors alike, because every `ticker.add` is a callback the
    // frame loop runs on EVERY frame until someone removes it. Wave 4 stops
    // the ticker under covers, and true render-on-demand needs an animating
    // refcount across exactly these consumers — so the set must not grow
    // while that work is owed. A new animation rides a consumer that already
    // exists; it does not hang another callback on the loop.
    //
    // Counted per FILE (tile-overlay holds two). Spelled to see a HELD ticker
    // as well as `app.ticker.add` — trait-silhouette keeps the ticker in a
    // field and calls `ticker.add(step)` — and through `?.` or a non-null
    // `!.`. Scanned over every package, not only essentials, so a shell
    // cannot grow one either; the retired Angular app's scheduler is the one
    // entry outside essentials.
    const { problems, msg } = countRatchet(
      countsMatching(/\bticker\s*[?!]?\.\s*add\s*\(|\bTicker\s*\.\s*shared\s*[?!]?\.\s*add\s*\(/g),
      {
        'hypercomb-essentials/src/presentation/avatars/agent-bee.drone.ts': 1,
        'hypercomb-essentials/src/presentation/avatars/avatar-swarm.drone.ts': 1,
        'hypercomb-essentials/src/presentation/screensaver/screensaver.drone.ts': 1,
        'hypercomb-essentials/src/presentation/tiles/pixi-host.worker.ts': 1,        // scene-text resolution refresh
        'hypercomb-essentials/src/presentation/tiles/spotlight.drone.ts': 1,
        'hypercomb-essentials/src/presentation/tiles/tile-name.drone.ts': 1,
        'hypercomb-essentials/src/presentation/tiles/tile-overlay.drone.ts': 2,
        'hypercomb-essentials/src/presentation/tiles/tile-selection.drone.ts': 1,
        'hypercomb-essentials/src/presentation/tiles/trait-silhouette.drone.ts': 1,
        'hypercomb-legacy/src/app/core/controller/render-scheduler.ts': 1,          // the retired app
      },
      'always-on ticker.add',
      'animate through a consumer that already exists instead of hanging a new callback on the frame loop',
      'the allowance in this test',
    )
    expect(problems, msg).toEqual([])
  })

  it('executable blob URLs may only shrink — and the unhashed fetch-to-blob paths only drain', () => {
    // P1: every executed byte is verified against its signature. A blob: URL
    // carries no integrity — whatever runs from it is whatever the Blob was
    // made of — so the hash check must happen BEFORE the Blob exists, and
    // every place that makes one is a place the check can be skipped. Two
    // tiers, both per file:
    //
    //   1. EVERY executable blob: a Blob literal typed as JavaScript, or a
    //      blob URL handed straight to import() or a Worker. Today's sites
    //      read verified bytes (Store.getBee, Store.getDependencyBytes,
    //      the shim's resolveVerified) except the three below. A new one is a
    //      new path to audit, so it is drift; the sanctioned way to run a
    //      module is a URL the import map gives an integrity entry.
    //   2. The FETCH-FED subset: a mint whose last eight lines — the mint
    //      itself included, so `new Blob([await (await fetch(u)).text()], …)`
    //      counts — call fetch() and name no hash check (digest / sha256 /
    //      sign / verif — never `unverified` — / integrity). These run a
    //      host's bytes unverified — the visitor fallbacks in
    //      resolve-import-map.ts (the install-index door that
    //      cannot serve modules at the root, and the XCOPY read-only visitor,
    //      which also takes OPFS text unhashed) and the shim's copy of the
    //      second. Wave 2 hashes them first; then they leave and this tier
    //      stays empty.
    //
    // KNOWN LIMITS: a Blob typed through a constant (`{ type: JS_MIME }`), or
    // built far from its fetch, is not seen. This is a tripwire for the
    // spelling the tree actually uses, not a proof.
    const EXECUTABLE_BLOB = /new\s+Blob\s*\(\s*\[[^\]]{0,200}\]\s*,\s*\{\s*type\s*:\s*['"`](?:text|application)\/(?:x-)?(?:java|ecma)script|\bimport\s*\(\s*URL\.createObjectURL\s*\(|\bnew\s+(?:Shared)?Worker\s*\(\s*URL\.createObjectURL\s*\(/g
    const FETCHED = /\bfetch\s*\(/
    const HASHED = /digest\s*\(|sha256|\bsign\s*\(|(?<!un)verif|integrity/i
    const fetchFed: Record<string, number> = {}
    for (const file of sourcesIn(SCAN_DIRS)) {
      const code = codeOf(file)
      for (const m of code.matchAll(EXECUTABLE_BLOB)) {
        const tail = code.slice(0, (m.index ?? 0) + m[0].length).split('\n').slice(-8).join('\n')
        if (!FETCHED.test(tail) || HASHED.test(tail)) continue
        const where = fromRoot(file)
        fetchFed[where] = (fetchFed[where] ?? 0) + 1
      }
    }
    const results = [
      countRatchet(countsMatching(EXECUTABLE_BLOB), {
        'hypercomb-runtime/src/dependency-loader.ts': 1,     // Store.getDependencyBytes — hashed
        'hypercomb-runtime/src/store.ts': 1,                 // getBee's verified buffer — hashed
        'hypercomb-shim/src/bootstrap-loader.ts': 1,         // resolveVerified — hashed
        'hypercomb-shim/src/import-map.ts': 2,               // one hashed, one fetch-fed
        'hypercomb-web/src/setup/resolve-import-map.ts': 3,  // one hashed, two fetch-fed
      }, 'executable blob URL',
      'run the module from a URL with an import-map integrity entry, or hash the bytes before the Blob exists',
      'the allowance in this test'),
      countRatchet(fetchFed, {
        'hypercomb-shim/src/import-map.ts': 1,
        'hypercomb-web/src/setup/resolve-import-map.ts': 2,
      }, 'unhashed fetch-to-blob execution',
      'hash the fetched bytes against their signature before making the Blob',
      'the allowance in this test'),
    ]
    expect(results.flatMap(r => r.problems), results.map(r => r.msg).join('')).toEqual([])
  })

  it('the eager boot-lane closure may only shrink — a boot bee pulls in nothing new', () => {
    // The boot lane (atomic-modules-plan.md, step 6) is what a visit
    // evaluates before ANY other bee loads: the bees that declare
    // `readonly lane = 'boot'` and everything they import statically. The
    // audit measured it built at 823 KB / 64 modules; every one of them is a
    // parse and an evaluation on the critical path of every boot, participant
    // and visitor alike.
    //
    // Computed from SOURCE, so it needs no build: the build's own lane
    // declaration (build-module.ts LANE_RE — never a file suffix), then every
    // static relative import, transitively, inside essentials (which imports
    // itself only relatively). `import type` and a named import of types only
    // are erased and not counted; a dynamic `import()` is lazy and not counted
    // — that is the way OUT of the lane.
    //
    //   a new file  -> NEW DRIFT. Import it lazily from the bee that needs
    //                  it, after boot, or keep it out of the boot graph.
    //   a gone file -> DEBT PAID. Remove it so the ratchet clicks tight.
    //
    // Bytes are a BUILD number and are not frozen here; the module set is the
    // source-side proxy that moves with them. The externals are frozen too,
    // so a vendor (pixi) cannot enter the lane through a boot import.
    const ESSENTIALS = join(ROOT, 'hypercomb-essentials/src')
    const BOOT_LANE = /readonly\s+lane\s*(?::[^=]+)?=\s*['"]boot['"]/
    // The clause may hold only names, braces, commas and `*` — and never the
    // word `import` or `export` — so a match can never run from one statement
    // into the next one's `from`. Without that last rule a local
    // `export type { A }` swallowed the value import after it and erased it.
    const STATIC = /\b(import|export)\s+(type\s+)?((?:(?!\b(?:import|export)\b)[\w$*{},\s])*?)\s*from\s*['"]([^'"]+)['"]|\bimport\s*['"]([^'"]+)['"]/g
    const erased = (keyword: string, typeOnly: string | undefined, clause: string): boolean => {
      if (typeOnly) return true
      const named = /^\{([^}]*)\}$/.exec(clause.trim())
      return keyword === 'import' && !!named
        && named[1].split(',').map(s => s.trim()).filter(Boolean).every(s => /^type\s/.test(s))
    }
    const toFile = (from: string, spec: string): string | null => {
      const base = resolve(dirname(from), spec.replace(/\.js$/, ''))
      for (const candidate of [`${base}.ts`, join(base, 'index.ts')]) if (existsSync(candidate)) return candidate
      return null
    }

    const roots = walk(ESSENTIALS).filter(file => BOOT_LANE.test(codeOf(file)))
    expect(roots.length, 'no boot-lane bee found — the lane declaration moved, fix this walk').toBeGreaterThan(0)
    const closure = new Set<string>()
    const externals = new Set<string>()
    const unresolved: string[] = []
    const visit = (file: string): void => {
      if (closure.has(file)) return
      closure.add(file)
      for (const m of codeOf(file).matchAll(STATIC)) {
        const spec = m[4] ?? m[5]
        if (m[4] && erased(m[1], m[2], m[3])) continue
        if (!spec.startsWith('.')) { externals.add(spec); continue }
        const next = toFile(file, spec)
        if (next) visit(next)
        else unresolved.push(`${fromRoot(file)} -> ${spec}`)
      }
    }
    roots.forEach(visit)
    // A walk that cannot follow an import under-reports, which reads as debt
    // paid. Fail on it instead.
    expect(unresolved, 'boot-lane import the walk could not resolve').toEqual([])

    assertRatchet([...externals].sort(), [
      '@hypercomb/core',
      'nostr-tools/nip19',
      'nostr-tools/pure',
    ], 'external module in the eager boot lane')
    assertRatchet([...closure].map(file => fromRoot(file)).sort(), [
      'hypercomb-essentials/src/commands/commands.boot.drone.ts',
      'hypercomb-essentials/src/commands/decoration-kind-index.ts',
      'hypercomb-essentials/src/commands/decoration-manifest.ts',
      'hypercomb-essentials/src/commands/decoration.service.ts',
      'hypercomb-essentials/src/commands/publish-lights.ts',
      'hypercomb-essentials/src/commands/visual-bee-registry.ts',
      'hypercomb-essentials/src/commands/website-binding.ts',
      'hypercomb-essentials/src/commands/website-slot.ts',
      'hypercomb-essentials/src/history/builds-slot.ts',
      'hypercomb-essentials/src/history/canonical-layer.ts',
      'hypercomb-essentials/src/history/child-sig-guard.ts',
      'hypercomb-essentials/src/history/head-index.ts',
      'hypercomb-essentials/src/history/history-cursor.service.ts',
      'hypercomb-essentials/src/history/history.boot.drone.ts',
      'hypercomb-essentials/src/history/history.service.ts',
      'hypercomb-essentials/src/history/layer-diff.ts',
      'hypercomb-essentials/src/history/layer-placement.ts',
      'hypercomb-essentials/src/history/layer-slot-registry.ts',
      'hypercomb-essentials/src/history/lineage-key.ts',
      'hypercomb-essentials/src/history/marker-meta.ts',
      'hypercomb-essentials/src/history/preload-policy.ts',
      'hypercomb-essentials/src/history/seal-preference.ts',
      'hypercomb-essentials/src/history/snapshots-slot.ts',
      'hypercomb-essentials/src/navigation/back-gesture.service.ts',
      'hypercomb-essentials/src/navigation/browser-menu.ts',
      'hypercomb-essentials/src/navigation/hex-detector.ts',
      'hypercomb-essentials/src/navigation/input-gate.service.ts',
      'hypercomb-essentials/src/navigation/input-mode-stack.service.ts',
      'hypercomb-essentials/src/navigation/mode-registry.service.ts',
      'hypercomb-essentials/src/navigation/navigation.boot.drone.ts',
      'hypercomb-essentials/src/navigation/view-back.ts',
      'hypercomb-essentials/src/pheromones/enrollment-acts.ts',
      'hypercomb-essentials/src/pheromones/enrollment.ts',
      'hypercomb-essentials/src/preferences/mobile-pheromones.ts',
      'hypercomb-essentials/src/presentation/grid/hex-geometry.ts',
      'hypercomb-essentials/src/presentation/tiles/local-resource-reference.ts',
      'hypercomb-essentials/src/presentation/tiles/session-hide.store.ts',
      'hypercomb-essentials/src/presentation/tiles/tile-public.ts',
      'hypercomb-essentials/src/sharing/adopt-descendants.ts',
      'hypercomb-essentials/src/sharing/behavior-enablement.ts',
      'hypercomb-essentials/src/sharing/code-trust.ts',
      'hypercomb-essentials/src/sharing/community-hosts.ts',
      'hypercomb-essentials/src/sharing/content-broker.boot.drone.ts',
      'hypercomb-essentials/src/sharing/decoration-closure.ts',
      'hypercomb-essentials/src/sharing/feature-hidden.ts',
      'hypercomb-essentials/src/sharing/first-available-host.ts',
      'hypercomb-essentials/src/sharing/hive-format.ts',
      'hypercomb-essentials/src/sharing/hive-link.ts',
      'hypercomb-essentials/src/sharing/hive-pointer.ts',
      'hypercomb-essentials/src/sharing/hive-visit.boot.drone.ts',
      'hypercomb-essentials/src/sharing/host-sync.service.ts',
      'hypercomb-essentials/src/sharing/membership.ts',
      'hypercomb-essentials/src/sharing/names.service.ts',
      'hypercomb-essentials/src/sharing/nostr-signer.ts',
      'hypercomb-essentials/src/sharing/passive-replication-queue.ts',
      'hypercomb-essentials/src/sharing/retired-push-pool.ts',
      'hypercomb-essentials/src/sharing/sharing.boot.drone.ts',
      'hypercomb-essentials/src/sharing/signature-replication.service.ts',
      'hypercomb-essentials/src/sharing/swarm-hosts.ts',
      'hypercomb-essentials/src/sharing/text-theme-offering.ts',
      'hypercomb-essentials/src/sharing/visitor-door.view.ts',
      'hypercomb-essentials/src/sharing/visual-hosts.ts',
      'hypercomb-essentials/src/sharing/zone-door.ts',
    ], 'module in the eager boot-lane closure')
  })

})

describe('the no-default-host mark is one string in two places', () => {
  it('the mesh and the package floor carry the same mark', () => {
    const read = (p: string): string => readFileSync(join(ROOT, p), "utf8")
    const pick = (text: string): string => (/NO_DEFAULT_HOST_MARK = '([^']+)'/.exec(text) ?? [])[1] ?? ''
    const mesh = pick(read('hypercomb-essentials/src/sharing/nostr-mesh.drone.ts'))
    expect(mesh).toBeTruthy()
    expect(pick(read('hypercomb-web/src/setup/package-floor.ts'))).toBe(mesh)
  })
})

describe('a read of a host has a deadline', () => {
  it('no bare fetch of a host URL in sharing/ — it goes through fetchWithDeadline (or carries its own signal); the list only shrinks', () => {
    // T7 / T1: bytes reach a reader by replication from hosts the participant
    // follows, so every act that reads a host is as slow as the slowest host
    // it asks. A bare `fetch(url, init)` with no signal waits as long as the
    // browser does; one hung host stalled publish and status. The helper is
    // sharing/bounded-fetch.ts (`fetchWithDeadline`, `mapBounded`,
    // `firstBounded`): it bounds the requests that exist and adds none.
    //
    // A call is BARE when it is a free `fetch(` (not `.fetch(`, `#fetch(`, a
    // method declaration) whose argument list never names a `signal`. The
    // files below still hold one today; never add to them — route the read
    // through `fetchWithDeadline` — and delete an entry when its file is paid.
    const SHARING = 'hypercomb-essentials/src/sharing/'
    const bare = (code: string): boolean => {
      for (const m of code.matchAll(/(?<![\w$.#])fetch\s*\(/g)) {
        const open = (m.index ?? 0) + m[0].length
        let depth = 1
        let at = open
        while (at < code.length && depth > 0) {
          const ch = code[at++]
          if (ch === '(') depth++
          else if (ch === ')') depth--
        }
        const args = code.slice(open, at)
        // `fetch(signature: string): …` is a method declaration, not a call.
        if (/^\s*\w+\s*:/.test(args)) continue
        if (!/\bsignal\b/.test(args)) return true
      }
      return false
    }
    const actual: string[] = []
    for (const file of walk(join(ROOT, SHARING))) {
      if (bare(codeOf(file))) actual.push(fromRoot(file))
    }
    assertRatchet(actual.sort(), [
      'hypercomb-essentials/src/sharing/arrival-plan-publish.ts',
      'hypercomb-essentials/src/sharing/community-translations.ts',
      'hypercomb-essentials/src/sharing/derivation-attestation.ts',
      'hypercomb-essentials/src/sharing/derive-verify.ts',
      'hypercomb-essentials/src/sharing/domain-claim.ts',
      'hypercomb-essentials/src/sharing/example-hives.worker.ts',
      'hypercomb-essentials/src/sharing/hive-format.ts',
      'hypercomb-essentials/src/sharing/hosts.queen.ts',
      'hypercomb-essentials/src/sharing/key-list.client.ts',
      'hypercomb-essentials/src/sharing/meeting-invite.join.ts',
      'hypercomb-essentials/src/sharing/promote.ts',
      'hypercomb-essentials/src/sharing/publications-ledger.ts',
      'hypercomb-essentials/src/sharing/sealed-publish.ts',
      'hypercomb-essentials/src/sharing/text-theme-offering.ts',
    ], 'bare fetch of a host URL')
  })
})

describe('a question a host may answer "no" is asked quietly', () => {
  it('no fetch of a pool listing outside sharing/pool-listing.ts — the list only shrinks', () => {
    // jwize 2026-11-09: "I still see these 404 errors all the time ... this
    // needs to be enforced somehow so that we never reach this state in the
    // first place." A pool is a directory at `sign(meaning)/`; every word,
    // name and record is an address a hive derives and asks of EVERY host it
    // follows, and most hold nothing there. A browser prints each 404 as a
    // red console line whatever the page does with it — three names over
    // twenty hosts was sixty errors on a hive working as designed.
    //
    // The listing is asked ONE way: `askPoolListing` / `readPoolListing`
    // (sharing/pool-listing.ts) — with `?held` (a host that knows the flag
    // answers the miss 204), once at a time, and a miss remembered. A new
    // `fetch(\`${origin}/${pool}/\`)` anywhere else is a new wall of errors:
    // call the helper. The one file below owns its own walk (the package
    // floor, read before essentials exists) and asks with the flag itself.
    const LISTING = /(?<![\w$.#])fetch\s*\(\s*`[^`]*\$\{[^}`]+\}\/\$\{[^}`]+\}\/(?:\?held)?`/
    const actual: string[] = []
    for (const dir of ['hypercomb-essentials/src', 'hypercomb-runtime/src', 'hypercomb-shared', 'hypercomb-shim/src', 'hypercomb-web/src', 'hypercomb-dev/src']) {
      for (const file of walk(join(ROOT, dir))) {
        const path = fromRoot(file)
        if (/\.spec\.ts$/.test(path) || path.endsWith('sharing/pool-listing.ts')) continue
        if (LISTING.test(codeOf(file))) actual.push(path)
      }
    }
    assertRatchet(actual.sort(), [
      'hypercomb-runtime/src/host-packages.ts',
    ], 'fetch of a pool listing')
  })

  it('every host shape answers a flagged miss 204 at its outermost answer', () => {
    // The rule lives once per host, where no route can be the one that
    // forgot (documentation/public-content-endpoint.md, "The held probe").
    // Removing any of the three brings the errors back for every hive that
    // follows that host.
    const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8')
    expect(read('hypercomb-relay/blossom-worker/worker.js')).toMatch(/return untransformed\(await quietMiss\(request, response\)\)/)
    expect(read('hypercomb-relay/relay.js')).toMatch(/createServer\(\(req, res\) => \{\s*quietMisses\(req, res\)/)
    expect(read('hypercomb-client/crates/serve/src/lib.rs')).toMatch(/reply\.status == 404 && asks_held\(target\)/)
  })

  it('an upload is asked for before it is sent, and both writing hosts answer the question', () => {
    // jwize 2026-11-09: "a server is not eligible for serving something and
    // it still tries." A host that does not take this key is never sent the
    // bytes: host sync asks `GET /<sig>?takes` first (#askTakes), and
    // relay.js and the worker answer it in a 200 with the refusal the upload
    // would get (documentation/public-content-endpoint.md). Drop the ask, or
    // either answer, and the first sign is again a red 401 per upload.
    const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8')
    const sync = read('hypercomb-essentials/src/sharing/host-sync.service.ts')
    expect(sync).toMatch(/if \(!this\.#takes\.has\(host\)\) \{\s*const refused = await this\.#askTakes\(target, url\)\s*if \(refused\) return refused/)
    expect(read('hypercomb-relay/relay.js')).toMatch(/req\.method === 'GET' && asksTakes\(req\) && !fromSandboxDoor\(req\)\) \{ tryWriteContent\(req, res\); return \}/)
    expect(read('hypercomb-relay/blossom-worker/worker.js')).toMatch(/requestUrl\.searchParams\.has\('takes'\)\) return takesSig\(request, env\)/)
  })
})
