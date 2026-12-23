// scripts/journal-harness/bundle-journal.ts
//
// THE JOURNAL SCENE, STANDING ALONE, BUILT TWICE (CT10).
//
// scene-entry.ts and everything it reaches (the scene's bee, its stage and
// artifacts, the core they import, the harness's stand-in hive) as one classic
// script that needs no hive and no host. Two builds, because a participant is
// on one of two Pixis:
//
// - `eval`: Pixi as the dev shell bundles it. It writes its uniform code with
//   `new Function`, so its page has no content security policy.
// - `noeval`: the `pixi.js/unsafe-eval` build, made the way the web shell's
//   vendor build makes it (hypercomb-web scripts/build-pixi-vendor.ts): the
//   polyfill first, then Pixi, then the polyfill's two private tables exported
//   under the names essentials' bridge looks for (presentation/tiles/
//   pixi3d-no-eval.ts). Every `pixi.js` import in the bundle, the scene's and
//   `@pixi/3d`'s alike, is sent to that one module, so there is one Pixi. Its
//   page is served under the visitor hosts' policy, which forbids eval
//   (serve.ts), and the scene must still draw.
//
// What both need from the bundler:
//
// - CORE FROM SOURCE. `@hypercomb/core` resolves to this checkout's source,
//   as vitest does, never to whatever built `dist/` node_modules points at.
// - NO THIRD-PARTY REQUEST. `@pixi/3d` names Google's CDN for its Draco
//   decoder and Pixi names jsdelivr for its texture transcoders. Nothing here
//   loads either, but both are rewritten to local paths all the same, as the
//   vendor builds do, so the bundle names no other host. The driver also
//   refuses every request that leaves 127.0.0.1.
// - THE HIVE'S OWN STARTUP LIST. A bee the hive starts with is whatever the
//   generated startup barrel (essentials src/side-effects.ts) lists, so the
//   page starts the same ones: scene-entry.ts asks for `startup:<folder>`
//   and gets every line of the barrel under that folder, in the barrel's
//   order, resolved from the barrel's own folder. An artifact directory the
//   generator has listed is in the page with nothing in the harness edited.
//
// Precedent: scripts/lounge3d/bundle-lounge.ts. Run from the monorepo root.

import type { Plugin } from 'esbuild'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { relative, resolve, sep } from 'node:path'
import { BUILDS, type Build } from './fixtures.js'
import { BUNDLE_DIR, HARNESS, ROOT, assertIgnored } from './paths.js'

const LOCALISED: readonly (readonly [string, string])[] = [
  ['https://www.gstatic.com/draco/versioned/decoders/1.5.7/', '/vendor/draco/'],
  ['https://cdn.jsdelivr.net/npm/pixi.js/transcoders/', '/vendor/transcoders/'],
]

/** The hosts a bundle must not name. */
export const THIRD_PARTIES: readonly string[] = ['gstatic.com', 'jsdelivr.net']

export interface JournalBundle {
  readonly build: Build
  readonly text: string
  /** Every source file with bytes in the output, relative to the monorepo
   *  root, with forward slashes. */
  readonly inputs: readonly string[]
}

const slashed = (path: string): string => path.split(sep).join('/')

/** The folder the generated barrels live in. */
const ESSENTIALS_SRC = resolve(ROOT, 'hypercomb-essentials', 'src')
/** The barrel of every bee the hive starts with (written by the essentials
 *  generator, never by hand). */
export const STARTUP_BARREL = resolve(ESSENTIALS_SRC, 'side-effects.ts')
/** How scene-entry.ts asks for the startup barrel's lines under a folder. */
const STARTUP = /^startup:(.+)$/

/** The startup barrel's modules under `folder` (as the barrel writes them,
 *  `./<folder>...`), in the barrel's order. */
export function startupModules(barrel: string, folder: string): string[] {
  const under = `./${folder.replace(/^\.\//, '')}`
  return [...barrel.matchAll(/^import '([^']+)'\s*;?\s*$/gm)]
    .map(match => match[1]!)
    .filter(path => path.startsWith(under))
}

/** `import 'startup:<folder>'`: the hive's startup barrel, cut to one folder. */
function startupBees(): Plugin {
  const NAMESPACE = 'journal-harness-startup'
  return {
    name: 'journal-harness-startup-bees',
    setup(build) {
      build.onResolve({ filter: STARTUP }, args => ({ path: args.path, namespace: NAMESPACE }))
      build.onLoad({ filter: /.*/, namespace: NAMESPACE }, args => {
        const folder = STARTUP.exec(args.path)?.[1] ?? ''
        const modules = startupModules(readFileSync(STARTUP_BARREL, 'utf8'), folder)
        // A folder the barrel starts nothing in is a mistake, never an empty page.
        if (!modules.length) throw new Error(`journal-harness: the startup barrel starts nothing under ${folder}`)
        return {
          contents: modules.map(path => `import ${JSON.stringify(path)}`).join('\n') + '\n',
          loader: 'js',
          resolveDir: ESSENTIALS_SRC,
          watchFiles: [STARTUP_BARREL],
        }
      })
    },
  }
}

/** Send every `pixi.js` import to one module that is the no-eval Pixi. */
function noEvalPixi(): Plugin {
  const NAMESPACE = 'journal-harness-pixi'
  const inPixi = (rel: string): string => slashed(resolve(ROOT, 'node_modules/pixi.js', rel))
  const contents = [
    "import 'pixi.js/unsafe-eval'",
    "export * from 'pixi.js'",
    `export { uniformParserFunctions as __noEvalUniformParserFunctions } from '${inPixi('lib/unsafe-eval/uniforms/uniformSyncFunctions.mjs')}'`,
    `export { uboParserFunctions as __noEvalUboParserFunctions } from '${inPixi('lib/unsafe-eval/ubo/uboSyncFunctions.mjs')}'`,
    '',
  ].join('\n')
  return {
    name: 'journal-harness-no-eval-pixi',
    setup(build) {
      // The module's own `pixi.js` is the real one.
      build.onResolve({ filter: /^pixi\.js$/ }, args =>
        args.namespace === NAMESPACE ? undefined : { path: 'pixi.js', namespace: NAMESPACE })
      build.onLoad({ filter: /.*/, namespace: NAMESPACE }, () => ({ contents, loader: 'js', resolveDir: ROOT }))
    },
  }
}

async function bundle(entry: string, define: Record<string, string>, plugins: Plugin[]): Promise<{ text: string; inputs: string[] }> {
  const esbuild = await import('esbuild')
  const out = await esbuild.build({
    entryPoints: [resolve(HARNESS, entry)],
    absWorkingDir: ROOT,
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
    write: false,
    metafile: true,
    legalComments: 'none',
    logLevel: 'silent',
    alias: { '@hypercomb/core': resolve(ROOT, 'hypercomb-core/src/index.ts') },
    define: { 'process.env.NODE_ENV': '"production"', ...define },
    plugins,
  })
  let text = out.outputFiles?.[0]?.text
  if (!text) throw new Error(`journal-harness: ${entry} bundled to nothing`)
  for (const [from, to] of LOCALISED) text = text.split(from).join(to)
  const used = Object.values(out.metafile?.outputs ?? {})[0]?.inputs ?? {}
  const inputs = Object.entries(used)
    .filter(([, use]) => use.bytesInOutput > 0)
    .map(([path]) => (path.includes(':') && !/^[A-Za-z]:[\\/]/.test(path) ? path : slashed(relative(ROOT, resolve(ROOT, path)))))
  return { text, inputs }
}

/** The scene and its harness on one of the two Pixis. */
export async function bundleJournal(build: Build): Promise<JournalBundle> {
  const made = await bundle(
    'scene-entry.ts',
    { JOURNAL_HARNESS_BUILD: JSON.stringify(build) },
    build === 'noeval' ? [startupBees(), noEvalPixi()] : [startupBees()],
  )
  return { build, ...made }
}

/** The script each page runs ahead of the scene (page-pre.ts). */
export async function bundlePre(): Promise<string> {
  return (await bundle('page-pre.ts', {}, [])).text
}

/** The file names a bundle folder holds. */
export const pageOf = (build: Build): string => `${build}.html`
export const scriptOf = (build: Build): string => `journal.${build}.js`
export const PRE_SCRIPT = 'pre.js'

/** A page with nothing in it but the two scripts. No inline script: the
 *  no-eval page's policy would refuse one. */
export function pageHtml(build: Build): string {
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>journal harness: ${build}</title>`,
    // No icon to fetch, so no request the server has to refuse.
    '<link rel="icon" href="data:,">',
    '<style>html,body{margin:0;height:100%}</style>',
    '</head>',
    '<body>',
    `<script src="${PRE_SCRIPT}"></script>`,
    `<script src="${scriptOf(build)}"></script>`,
    '</body>',
    '</html>',
    '',
  ].join('\n')
}

/** Build both bundles and their pages into the ignored bundle folder. */
export async function writeBundles(dir: string = BUNDLE_DIR): Promise<{ dir: string; bytes: Record<Build, number> }> {
  assertIgnored(dir)
  mkdirSync(dir, { recursive: true })
  writeFileSync(resolve(dir, PRE_SCRIPT), await bundlePre())
  const bytes = {} as Record<Build, number>
  for (const build of BUILDS) {
    const { text } = await bundleJournal(build)
    writeFileSync(resolve(dir, scriptOf(build)), text)
    writeFileSync(resolve(dir, pageOf(build)), pageHtml(build))
    bytes[build] = Buffer.byteLength(text)
  }
  return { dir, bytes }
}
