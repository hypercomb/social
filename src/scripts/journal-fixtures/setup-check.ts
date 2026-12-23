// scripts/journal-fixtures/setup-check.ts
//
// THE WORKTREE SET-UP STEP, AS A CHECK. It changes nothing: it never makes a
// junction, never installs, never builds. It says whether this tree is ready
// for a dev shell and the fixtures, and names what is not.
//
//   npx tsx scripts/journal-fixtures/setup-check.ts
//   npx tsx scripts/journal-fixtures/setup-check.ts --json
//
// What must hold (exit 1 when one does not):
//   1. ROOT/node_modules is there and the packages the fixtures and the dev
//      shell start from resolve through it.
//   2. Playwright's own Chromium is installed (the seeding uses no other browser).
//   3. core's built output exists: hypercomb-core/dist/index.js.
//   4. that output is not older than core's source (spec files aside).
//
// What is only said (never a failure): where `@hypercomb/core` leads through
// node_modules. In a worktree whose node_modules is the shared install, that
// is ANOTHER checkout's core, and whatever resolves core that way (essentials'
// own typecheck and build, a plain `node` import) reads that checkout's build,
// not this tree's.
//
// The remedy for 3 and 4 is `npm run build:core`, which a builder of the cigar
// journal run never runs in ROOT: it is the orchestrator's.

import { existsSync, lstatSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, relative } from 'node:path'
import { readArgs, runMain } from './lib/args.js'
import { ROOT, shown } from './lib/paths.js'

interface Line { readonly what: string; readonly state: 'ok' | 'FAIL' | 'note'; readonly detail: string }

const requireFromRoot = createRequire(join(ROOT, 'package.json'))

/** The newest file under a folder that the build reads: no spec files. */
function newestSource(dir: string): { file: string; at: number } {
  let newest = { file: '', at: 0 }
  const walk = (folder: string): void => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name)
      if (entry.isDirectory()) { walk(path); continue }
      if (/\.spec\.[cm]?[jt]s$/.test(entry.name)) continue
      const at = statSync(path).mtimeMs
      if (at > newest.at) newest = { file: path, at }
    }
  }
  walk(dir)
  return newest
}

const when = (ms: number): string => new Date(ms).toISOString().replace(/\.\d+Z$/, 'Z')
const under = (parent: string, child: string): boolean => {
  const rel = relative(parent, child)
  return !!rel && !rel.startsWith('..') && !rel.includes(':')
}

runMain(async () => {
  const args = readArgs()
  const lines: Line[] = []
  const say = (what: string, state: Line['state'], detail: string): void => { lines.push({ what, state, detail }) }

  // 1. node_modules and what resolves through it.
  const modules = join(ROOT, 'node_modules')
  if (!existsSync(modules)) say('node_modules', 'FAIL', `${shown(modules)} is not there. The set-up makes it a junction to the shared install; this check never does.`)
  else {
    const real = realpathSync(modules)
    const linked = lstatSync(modules).isSymbolicLink() || real !== modules
    say('node_modules', 'ok', linked ? `a link to the shared install ${shown(real)}` : `this tree's own install ${shown(real)}`)
    for (const name of ['@angular/core', '@angular/cli', 'typescript', 'tsx', 'vitest', 'esbuild', 'ws', 'nostr-tools', 'playwright']) {
      try {
        const manifest = requireFromRoot(`${name}/package.json`) as { version?: string }
        say(`resolves ${name}`, 'ok', String(manifest.version ?? ''))
      } catch {
        try { requireFromRoot.resolve(name); say(`resolves ${name}`, 'ok', 'found') }
        catch { say(`resolves ${name}`, 'FAIL', `${name} does not resolve from ${shown(ROOT)}`) }
      }
    }
  }

  // 2. Playwright's own Chromium.
  try {
    const { chromium } = requireFromRoot('playwright') as { chromium: { executablePath(): string } }
    const path = chromium.executablePath()
    say("Playwright's Chromium", existsSync(path) ? 'ok' : 'FAIL', existsSync(path) ? shown(path) : `not installed at ${shown(path)} (the remedy, npx playwright install chromium, is a download: jwize's to run)`)
  } catch (error) {
    say("Playwright's Chromium", 'FAIL', String((error as Error).message ?? error).split('\n')[0] ?? '')
  }

  // 3 and 4. core's built output, against core's source.
  const core = join(ROOT, 'hypercomb-core')
  const built = join(core, 'dist', 'index.js')
  const source = existsSync(join(core, 'src')) ? newestSource(join(core, 'src')) : { file: '', at: 0 }
  if (!existsSync(built)) say("core's built output", 'FAIL', `${shown(built)} is not there. Remedy: npm run build:core (the orchestrator's, never a builder's in ROOT).`)
  else {
    const builtAt = statSync(built).mtimeMs
    say("core's built output", 'ok', `${shown(relative(ROOT, built))}, built ${when(builtAt)}`)
    if (source.at > builtAt) {
      say("core's built output is not older than core's source", 'FAIL',
        `${shown(relative(ROOT, source.file))} changed ${when(source.at)}, after the build of ${when(builtAt)}. Remedy: npm run build:core (the orchestrator's, never a builder's in ROOT).`)
    } else say("core's built output is not older than core's source", 'ok', `newest source: ${shown(relative(ROOT, source.file))}, ${when(source.at)}`)
  }

  // Said, never failed: where @hypercomb/core leads through node_modules.
  try {
    const linkedCore = realpathSync(join(modules, '@hypercomb', 'core'))
    if (linkedCore === realpathSync(core)) say('@hypercomb/core through node_modules', 'note', "this tree's own hypercomb-core")
    else {
      const theirs = join(linkedCore, 'dist', 'index.js')
      const theirsAt = existsSync(theirs) ? statSync(theirs).mtimeMs : 0
      say('@hypercomb/core through node_modules', 'note',
        `ANOTHER checkout's core: ${shown(linkedCore)}${under(ROOT, linkedCore) ? '' : ' (outside this tree)'}, built ${theirsAt ? when(theirsAt) : 'never'}`
        + `${source.at > theirsAt ? `, older than this tree's core source (${when(source.at)})` : ''}.`
        + " Whatever resolves core through node_modules reads THAT build: essentials' own tsconfig has no paths, and a plain node import has none either. tsconfig.base.json (the shells) and vitest.config.ts map @hypercomb/core to this tree's source instead.")
    }
  } catch { say('@hypercomb/core through node_modules', 'note', 'not linked in node_modules') }

  const failed = lines.filter(line => line.state === 'FAIL')
  if (args.has('json')) console.log(JSON.stringify({ root: shown(ROOT), ready: failed.length === 0, lines }, null, 2))
  else {
    console.log(`Set-up check of ${shown(ROOT)} (nothing is changed by it)`)
    for (const line of lines) console.log(`  ${line.state.padEnd(4)} ${line.what}${line.detail ? `: ${line.detail}` : ''}`)
    console.log(failed.length ? `NOT READY: ${failed.length} thing(s) to put right, named above.` : 'READY.')
  }
  return failed.length ? 1 : 0
})
