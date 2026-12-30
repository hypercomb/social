// scripts/journal-fixtures/lib/worker-bundle.ts
//
// The Cloudflare worker's own code (hypercomb-relay/blossom-worker/worker.js),
// bundled into the scratch root so Node can import it. worker.js is not
// edited and nothing of it is rewritten; the bundle is what `wrangler` would
// make of it, with two things a fixture needs:
//
//   1. ITS ONE PACKAGE IS FOUND. worker.js imports `@noble/curves/secp256k1`
//      (the 1.x name). A worktree has no install of its own in the worker's
//      folder, and the shared install at ROOT/node_modules holds 2.x, which
//      has no such entry: a plain `import('worker.js')` fails here. Three
//      places are tried, and the one used is reported:
//        worker-install   <ROOT>/hypercomb-relay/blossom-worker/node_modules
//        shared-install   the same folder beside the shared install ROOT/node_modules points at
//        adapter          ROOT's 2.x `@noble/curves/secp256k1.js` behind a hex-to-bytes
//                         wrapper for `schnorr.verify` (2.x takes bytes, the worker passes hex)
//
//   2. IT REACHES LOOPBACK ONLY. Every bare `fetch(` in the worker goes through
//      a fence: 127.0.0.1, localhost and [::1] pass, anything else is refused
//      as a network error and noted. The never-used ports and the fixture's own
//      port are refused too. A fixture worker can therefore never call a real
//      host, whatever a posted index asks it to follow.

import { createHash } from 'node:crypto'
import { existsSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { build, type Plugin } from 'esbuild'
import { ROOT, scratch } from './paths.js'
import { loadPortTable } from './ports.js'

export type CurvesSource = 'worker-install' | 'shared-install' | 'adapter'

export interface WorkerBundle {
  /** The bundled module, under the scratch root. */
  readonly file: string
  readonly bytes: number
  /** Where `@noble/curves/secp256k1` came from. */
  readonly curves: CurvesSource
  readonly curvesFile: string
}

export const WORKER_DIR = join(ROOT, 'hypercomb-relay', 'blossom-worker')
export const WORKER_ENTRY = join(WORKER_DIR, 'worker.js')

const CURVES = '@noble/curves/secp256k1'
const ADAPTER_NAMESPACE = 'journal-fixtures-curves-adapter'

/** The fence every bare `fetch(` of the worker is routed through. Plain JavaScript, placed at the
 *  top of the bundle; `__journalFixtureFence` is set per loaded instance by `fenceWorker`. */
const fenceBanner = (never: readonly number[]): string => `
// [journal-fixtures] loopback fence: see scripts/journal-fixtures/lib/worker-bundle.ts
let __journalFixtureFence = { self: [], refused: [] };
const __journalFixtureNever = ${JSON.stringify([...never])};
const __journalFixtureFetch = (input, init) => {
  let url;
  try { url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url); }
  catch { return Promise.reject(new TypeError('[journal-fixtures] fetch of something that is no URL')); }
  const host = url.hostname.toLowerCase();
  const port = Number(url.port || (url.protocol === 'https:' ? 443 : 80));
  const loopback = host === '127.0.0.1' || host === 'localhost' || host === '[::1]';
  const why = !loopback ? 'not loopback'
    : __journalFixtureNever.includes(port) ? 'a never-used port'
    : __journalFixtureFence.self.includes(port) ? 'the fixture worker itself'
    : '';
  if (why) {
    __journalFixtureFence.refused.push({ url: url.origin + url.pathname, why });
    return Promise.reject(new TypeError('[journal-fixtures] the fixture worker reaches loopback only; refused ' + url.origin + ' (' + why + ')'));
  }
  return globalThis.fetch(input, init);
};
`

const fenceFooter = `
// [journal-fixtures] one fence per loaded instance; the fenced fetch itself, for its spec
export const __setJournalFixtureFence = (fence) => { __journalFixtureFence = fence; };
export const __journalFixtureFencedFetch = __journalFixtureFetch;
`

/**
 * Bundle worker.js into the scratch root. Rebuilt on every call (it takes well under a second)
 * and kept under the hash of its own bytes, `bundle/worker-<hash>.mjs`: two processes that
 * bundle at once write the same file or different ones, never half of one.
 */
export async function bundleWorker(): Promise<WorkerBundle> {
  const sharedInstall = dirname(realpathSync(join(ROOT, 'node_modules')))
  const sharedWorkerDir = join(sharedInstall, 'hypercomb-relay', 'blossom-worker')
  let curves: CurvesSource | '' = ''
  let curvesFile = ''

  const findCurves: Plugin = {
    name: 'journal-fixtures-curves',
    setup(esbuild) {
      esbuild.onResolve({ filter: /^@noble\/curves\/secp256k1(\.js)?$/ }, async args => {
        if ((args.pluginData as { direct?: boolean } | undefined)?.direct) return undefined
        const tries: [CurvesSource, string][] = [['worker-install', WORKER_DIR]]
        if (sharedWorkerDir !== WORKER_DIR) tries.push(['shared-install', sharedWorkerDir])
        for (const [source, resolveDir] of tries) {
          // Only an install in that very folder counts: a walk up to ROOT/node_modules is the 2.x
          // package, which answers this name with an error.
          if (!existsSync(join(resolveDir, 'node_modules', '@noble', 'curves', 'package.json'))) continue
          const found = await esbuild.resolve(CURVES, { resolveDir, kind: args.kind, pluginData: { direct: true } })
          if (found.errors.length === 0 && found.path) {
            curves = source
            curvesFile = found.path
            return { path: found.path }
          }
        }
        curves = 'adapter'
        return { path: CURVES, namespace: ADAPTER_NAMESPACE }
      })
      esbuild.onLoad({ filter: /.*/, namespace: ADAPTER_NAMESPACE }, async () => {
        // `direct`: without it this very plugin answers, and the adapter would import itself.
        const real = await esbuild.resolve(`${CURVES}.js`, { resolveDir: ROOT, kind: 'import-statement', pluginData: { direct: true } })
        if (real.errors.length || !real.path) {
          return { errors: [{ text: `no @noble/curves the worker can use: none in ${WORKER_DIR}, none in ${sharedWorkerDir}, and ROOT/node_modules has no ${CURVES}.js` }] }
        }
        curvesFile = real.path
        return {
          resolveDir: ROOT,
          loader: 'js',
          contents: `
            import { schnorr as real } from ${JSON.stringify(real.path)}
            const bytes = value => typeof value === 'string' ? Uint8Array.from(Buffer.from(value, 'hex')) : value
            export const schnorr = { ...real, verify: (sig, message, key) => real.verify(bytes(sig), bytes(message), bytes(key)) }
          `,
        }
      })
    },
  }

  const built = await build({
    entryPoints: [WORKER_ENTRY],
    write: false,
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node20',
    logLevel: 'silent',
    legalComments: 'none',
    // Every free `fetch` identifier in the worker becomes the fence. `env.ASSETS.fetch`, a
    // binding's `.fetch` and the worker's own `fetch(request, env, ctx)` method are property
    // names, not that identifier, and stay as they are.
    define: { fetch: '__journalFixtureFetch' },
    banner: { js: fenceBanner(loadPortTable().never.map(entry => entry.port)) },
    footer: { js: fenceFooter },
    plugins: [findCurves],
  })
  if (!curves) throw new Error(`the bundle of ${WORKER_ENTRY} never asked for ${CURVES}; the worker changed, read lib/worker-bundle.ts`)
  const bytes = built.outputFiles?.[0]?.contents
  if (!bytes?.byteLength) throw new Error(`the bundle of ${WORKER_ENTRY} came out empty`)
  const out = join(scratch('bundle'), `worker-${createHash('sha256').update(bytes).digest('hex').slice(0, 16)}.mjs`)
  if (!existsSync(out)) {
    const part = `${out}.part-${process.pid}`
    writeFileSync(part, bytes)
    try { renameSync(part, out) } catch (error) {
      rmSync(part, { force: true })
      if (!existsSync(out)) throw error
    }
  }
  return { file: out, bytes: bytes.byteLength, curves, curvesFile }
}
