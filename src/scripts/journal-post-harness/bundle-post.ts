// scripts/journal-post-harness/bundle-post.ts
//
// Two bundles, both with `@hypercomb/core` taken from this checkout's source
// (as vitest and scripts/journal-harness/bundle-journal.ts take it):
//
// - the PAGE: page-entry.ts and the journal's post bee it reaches, one
//   classic script for the browser;
// - the ROOM: room-seed.ts, an ES module for Node, which the stub host uses
//   to make its room with the journal's own code.
//
// Both are written under `<repo>/.tmp/W1-09/` only.

import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { HARNESS, OUT, ROOT } from './paths.js'

const shared = {
  absWorkingDir: ROOT,
  bundle: true,
  target: 'es2022',
  write: false,
  legalComments: 'none',
  logLevel: 'silent',
  alias: { '@hypercomb/core': resolve(ROOT, 'hypercomb-core/src/index.ts') },
  define: { 'process.env.NODE_ENV': '"production"' },
} as const

const one = async (entry: string, options: Record<string, unknown>): Promise<string> => {
  const esbuild = await import('esbuild')
  const out = await esbuild.build({ ...shared, entryPoints: [resolve(HARNESS, entry)], ...options })
  const text = out.outputFiles?.[0]?.text
  if (!text) throw new Error(`journal-post-harness: ${entry} bundled to nothing`)
  return text
}

/** The page's script, as text. */
export const bundlePage = (): Promise<string> => one('page-entry.ts', { format: 'iife', platform: 'browser' })

/** The room module, written to the scratch folder; its path. */
export async function bundleRoom(): Promise<string> {
  const text = await one('room-seed.ts', { format: 'esm', platform: 'node' })
  mkdirSync(OUT, { recursive: true })
  const file = resolve(OUT, `room-seed.${process.pid}.mjs`)
  writeFileSync(file, text)
  return file
}
