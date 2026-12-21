// scripts/journal-harness/material-balls/bundle-balls.ts
//
// THE MATERIAL-BALL PAGE, BUILT TWICE: on the evaluating Pixi and on the
// no-eval one, made as ../bundle-journal.ts makes the journal's (the
// `pixi.js/unsafe-eval` build with its two tables exported under the names
// essentials' bridge looks for, every `pixi.js` import sent to that one
// module; core from this checkout's source; the two third-party URLs the 3D
// library and Pixi name rewritten to local paths). That file keeps its
// bundler to itself, so the few lines it takes are here again.
//
// The pages are `eval.html` and `noeval.html`, so ../serve.ts serves the
// second under the visitor hosts' policy, which forbids eval.
//
// Everything is written under the ignored `/.tmp/W1-02/` only. Run from the
// monorepo root (src/).

import type { Plugin } from 'esbuild'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { BUILDS, type Build } from '../fixtures.js'
import { ROOT, assertIgnored } from '../paths.js'

/** Where this package's proof is kept. */
export const BALLS_OUT = resolve(ROOT, '..', '.tmp', 'W1-02')
export const BALLS_BUNDLE = resolve(BALLS_OUT, 'bundle')

const HERE = resolve(ROOT, 'scripts/journal-harness/material-balls')

const LOCALISED: readonly (readonly [string, string])[] = [
  ['https://www.gstatic.com/draco/versioned/decoders/1.5.7/', '/vendor/draco/'],
  ['https://cdn.jsdelivr.net/npm/pixi.js/transcoders/', '/vendor/transcoders/'],
]

const slashed = (path: string): string => path.split('\\').join('/')

/** Send every `pixi.js` import to one module that is the no-eval Pixi. */
function noEvalPixi(): Plugin {
  const NAMESPACE = 'material-balls-pixi'
  const inPixi = (rel: string): string => slashed(resolve(ROOT, 'node_modules/pixi.js', rel))
  const contents = [
    "import 'pixi.js/unsafe-eval'",
    "export * from 'pixi.js'",
    `export { uniformParserFunctions as __noEvalUniformParserFunctions } from '${inPixi('lib/unsafe-eval/uniforms/uniformSyncFunctions.mjs')}'`,
    `export { uboParserFunctions as __noEvalUboParserFunctions } from '${inPixi('lib/unsafe-eval/ubo/uboSyncFunctions.mjs')}'`,
    '',
  ].join('\n')
  return {
    name: 'material-balls-no-eval-pixi',
    setup(build) {
      build.onResolve({ filter: /^pixi\.js$/ }, args =>
        args.namespace === NAMESPACE ? undefined : { path: 'pixi.js', namespace: NAMESPACE })
      build.onLoad({ filter: /.*/, namespace: NAMESPACE }, () => ({ contents, loader: 'js', resolveDir: ROOT }))
    },
  }
}

async function bundle(entry: string, define: Record<string, string>, plugins: Plugin[]): Promise<string> {
  const esbuild = await import('esbuild')
  const out = await esbuild.build({
    entryPoints: [resolve(HERE, entry)],
    absWorkingDir: ROOT,
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
    write: false,
    legalComments: 'none',
    logLevel: 'silent',
    alias: { '@hypercomb/core': resolve(ROOT, 'hypercomb-core/src/index.ts') },
    define: { 'process.env.NODE_ENV': '"production"', ...define },
    plugins,
  })
  let text = out.outputFiles?.[0]?.text
  if (!text) throw new Error(`material-balls: ${entry} bundled to nothing`)
  for (const [from, to] of LOCALISED) text = text.split(from).join(to)
  return text
}

export const ballsPage = (build: Build): string => `${build}.html`
export const ballsScript = (build: Build): string => `balls.${build}.js`
export const BALLS_PRE = 'balls-pre.js'

/** A page with nothing in it but the two scripts: no inline script, which
 *  the no-eval page's policy would refuse. */
export function ballsHtml(build: Build): string {
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    `<title>material balls: ${build}</title>`,
    '<link rel="icon" href="data:,">',
    '</head>',
    '<body>',
    `<script src="${BALLS_PRE}"></script>`,
    `<script src="${ballsScript(build)}"></script>`,
    '</body>',
    '</html>',
    '',
  ].join('\n')
}

/** Build both pages into the ignored bundle folder. */
export async function writeBallBundles(dir: string = BALLS_BUNDLE): Promise<Record<Build, number>> {
  assertIgnored(dir)
  mkdirSync(dir, { recursive: true })
  writeFileSync(resolve(dir, BALLS_PRE), await bundle('balls-pre.ts', {}, []))
  const bytes = {} as Record<Build, number>
  for (const build of BUILDS) {
    const text = await bundle('balls-entry.ts', { MATERIAL_BALLS_BUILD: JSON.stringify(build) }, build === 'noeval' ? [noEvalPixi()] : [])
    writeFileSync(resolve(dir, ballsScript(build)), text)
    writeFileSync(resolve(dir, ballsPage(build)), ballsHtml(build))
    bytes[build] = Buffer.byteLength(text)
  }
  return bytes
}
