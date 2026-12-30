// Run with --local for the local worker or --publish for the dedicated game hostname.
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { execFileSync } = require('node:child_process')
const { buildSync } = require('esbuild')
const root = path.resolve(__dirname, '../..')
const modules = path.dirname(path.dirname(require.resolve('esbuild/package.json')))
const wrangler = process.env.KINGDOM_WRANGLER || path.join(root, 'hypercomb-relay/blossom-worker/node_modules/wrangler/bin/wrangler.js')
const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'kingdom-publish-'))
try {
  fs.mkdirSync(path.join(cwd, 'public'))
  for (const name of ['index.html', 'wrangler.toml']) fs.copyFileSync(path.join(__dirname, name), path.join(cwd, name === 'index.html' ? 'public/index.html' : name))
  const compile = (entry, name) => buildSync({
    absWorkingDir: root, entryPoints: [path.join(__dirname, entry)], bundle: true, minify: true,
    nodePaths: [modules], platform: 'browser', format: 'esm', outfile: path.join(cwd, name),
    alias: { '@hypercomb/core': './hypercomb-core/src/index.ts', '@hypercomb/shared': './hypercomb-shared', '@hypercomb/runtime': './hypercomb-runtime/src' },
  })
  compile('client.js', 'public/game.js')
  compile('worker.js', 'worker.mjs')
  const args = process.argv.includes('--local') ? ['dev','--local','--port','4796'] :
    ['deploy', ...(process.argv.includes('--publish') ? [] : ['--dry-run'])]
  const command = process.argv.includes('--test') ? [path.join(__dirname, 'test.cjs')] : [wrangler, ...args]
  execFileSync(process.execPath, command, { cwd, stdio: 'inherit', env: { ...process.env, KINGDOM_WRANGLER: wrangler, WRANGLER_SEND_METRICS: 'false', WRANGLER_LOG_PATH: path.join(cwd, 'worker.log') } })
} finally { fs.rmSync(cwd, { recursive: true, force: true }) }
