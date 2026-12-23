// view-modes.named.spec.ts — a view registered BY NAME is a transient mode too.
//
// view-modes.spec.ts reads every `registry.register({ view: … })` written as an
// object literal. The cigar journal's view is not written that way: its
// descriptor is a named constant in one file (`export const journalView = {
// view: JOURNAL_VIEW, … }`, decor/scene/journal.queen.ts) and its bee registers
// it from another (`registry.register(journalView)`, decor/scene/word/). The
// literal scan never saw it, so `journal` was missing from the list and passed
// — the drift the ratchet exists to stop, a fourth time. This is its twin for
// the named shape: each `.register(<name>)` whose name is a descriptor holding
// a `view:` token, the token resolved through the constant it names, must be a
// transient mode.
//
// The same reading rules as the literal scan: source only, generated files
// skipped (the build's `essentials-keys.ts` redeclares view constants as IoC
// keys), and a `behavior: 'navigation'` view is never a mode.
//
// Moved with the service: the list it checks lives in the runtime
// (hypercomb-runtime/src/view-mode.ts) and this door re-exports it.

import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

;(globalThis as { register?: unknown }).register = (): void => {}
const shellDoor = await import('./view-mode.service')
const runtime = await import('@hypercomb/runtime/view-mode')

const ESSENTIALS = join(__dirname, '..', '..', 'hypercomb-essentials', 'src')

const walk = (dir: string, out: string[] = []): string[] => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) walk(path, out)
    else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts') && !entry.name.endsWith('.test.ts')) out.push(path)
  }
  return out
}

const constantsIn = (code: string): Map<string, string> => new Map(
  [...code.matchAll(/(?:^|\n)\s*(?:export\s+)?const\s+([A-Z][A-Z0-9_]*)\s*=\s*'([^']+)'/g)].map(m => [m[1], m[2]] as [string, string]))

/** `const name(: Type)? = { … }` closed at the start of a line: a descriptor
 *  written as a named object. Its body is kept for the `view:` reading. */
const descriptorsIn = (code: string): Map<string, string> => new Map(
  [...code.matchAll(/(?:^|\n)(?:export\s+)?const\s+([a-z][A-Za-z0-9_]*)\s*(?::[^=\n]+)?=\s*\{([\s\S]*?)\n\}/g)]
    .filter(m => /\n\s*view:\s*/.test(m[2]))
    .map(m => [m[1], m[2]] as [string, string]))

interface Source { file: string; code: string; constants: Map<string, string>; descriptors: Map<string, string> }

const sources = (): Source[] => walk(ESSENTIALS)
  .map(file => ({ file: relative(ESSENTIALS, file).replace(/\\/g, '/'), code: readFileSync(file, 'utf8') }))
  .filter(({ code }) => !code.startsWith('// auto-generated'))
  .map(source => ({ ...source, constants: constantsIn(source.code), descriptors: descriptorsIn(source.code) }))

/** Every view registered by naming its descriptor: `view → where it was read`. */
const namedViews = (): Map<string, string> => {
  const all = sources()
  const constants = new Map<string, string[]>()
  for (const { constants: own } of all) {
    for (const [name, value] of own) constants.set(name, [...(constants.get(name) ?? []), value])
  }
  const descriptors = new Map<string, Source[]>()
  for (const source of all) {
    for (const name of source.descriptors.keys()) descriptors.set(name, [...(descriptors.get(name) ?? []), source])
  }
  const views = new Map<string, string>()
  for (const caller of all) {
    for (const m of caller.code.matchAll(/\.register\(\s*([a-z][A-Za-z0-9_]*)\s*\)/g)) {
      const name = m[1]
      // The caller's own declaration first, then the one file that declares it.
      const home = caller.descriptors.has(name) ? caller : (descriptors.get(name)?.length === 1 ? descriptors.get(name)![0] : undefined)
      const block = home?.descriptors.get(name)
      if (!home || !block) continue
      if (/\n\s*behavior:\s*'navigation'/.test(block)) continue
      const token = /\n\s*view:\s*(?:'([^']+)'|([A-Z][A-Z0-9_]*))\s*,/.exec(block)
      if (!token) continue
      const shared = token[2] ? constants.get(token[2]) ?? [] : []
      const view = token[1] ?? home.constants.get(token[2]) ?? (new Set(shared).size === 1 ? shared[0] : undefined)
      expect(view, `unresolved view constant ${token[2]} in ${home.file} (registered in ${caller.file})`).toBeTruthy()
      views.set(view!, `${home.file} → ${caller.file}`)
    }
  }
  return views
}

describe('view modes — a view registered by name is transient too', () => {
  it('finds the views registered by name (the scan itself is alive)', () => {
    expect(namedViews().get('journal')).toBe(
      'revolucionstyle.com/decor/scene/journal.queen.ts → revolucionstyle.com/decor/scene/word/journal-word.drone.ts')
  })

  it('each one covers the canvas and never restores on boot', () => {
    const open = [...namedViews()].filter(([view]) => !shellDoor.isTransientMode(view)).map(([view, where]) => `${view} (${where})`)
    expect(open).toEqual([])
  })

  it('the shell door is the runtime list, not a second copy of it', () => {
    expect(shellDoor.isTransientMode).toBe(runtime.isTransientMode)
    expect(shellDoor.ViewModeService).toBe(runtime.ViewModeService)
  })
})
