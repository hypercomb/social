// typecheck.mjs — `npm run typecheck`: every TypeScript program the build and
// the suite do not check, checked with `tsc --noEmit`.
//
// vitest strips types without reading them, tsup builds without stopping on
// them, and tsx runs a script whatever it says, so a type error in a spec, the
// CLI or an essentials build script reached `development` unseen (PR 221: a
// build script called a function it never imported). The Angular shells are
// not listed: `ng build` checks them.
//
// Each config resolves `@hypercomb/*` to SOURCE, so the check needs nothing
// built, and in a git worktree it reads the worktree's code, never the main
// checkout's dist/. A few run at once; each one's output is printed whole when
// it finishes, and the run fails if any of them did.

import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { availableParallelism } from 'node:os'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const CONFIGS = [
  'hypercomb-essentials/tsconfig.typecheck.json', // the long one: start it first
  'hypercomb-core/tsconfig.json',
  'hypercomb-cli/tsconfig.typecheck.json',
  'hypercomb-runtime/tsconfig.json',
  'hypercomb-shim/tsconfig.json',
  'hypercomb-essentials/tsconfig.scripts.json',
  'tsconfig.spec.json',
]

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const tsc = createRequire(import.meta.url).resolve('typescript/lib/tsc.js')
// Essentials' program alone wants a few GB; three at a time fits a CI runner.
const lanes = Math.max(1, Math.min(3, availableParallelism() - 1))

const check = (config) => new Promise((resolve) => {
  const started = Date.now()
  const child = spawn(process.execPath, ['--max-old-space-size=8192', tsc, '-p', config, '--noEmit'], { cwd: root })
  let output = ''
  child.stdout.on('data', (chunk) => { output += chunk })
  child.stderr.on('data', (chunk) => { output += chunk })
  child.on('close', (code) => {
    const seconds = ((Date.now() - started) / 1000).toFixed(0)
    const errors = (output.match(/error TS\d+/g) ?? []).length
    console.log(`${code === 0 ? 'ok  ' : 'FAIL'} ${config} (${seconds}s${code === 0 ? '' : `, ${errors} error${errors === 1 ? '' : 's'}`})`)
    if (code !== 0) console.log(output.trimEnd())
    resolve(code === 0)
  })
})

const queue = [...CONFIGS]
const results = []
await Promise.all(Array.from({ length: lanes }, async () => {
  while (queue.length) results.push(await check(queue.shift()))
}))

const failed = results.filter(ok => !ok).length
console.log(failed ? `\n${failed} of ${CONFIGS.length} configs have type errors` : `\nall ${CONFIGS.length} configs typecheck clean`)
process.exit(failed ? 1 : 0)
