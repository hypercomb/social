// root.queen.spec.ts — the way back from inside any package (jwize, 2026-12-04: "also make sure the way
// back is clear" · "should be a command line option and url address option"). The word and the address are
// one way: `root` goes to `?root`, which the shell reads before any package code runs.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

;(globalThis as { ioc?: unknown }).ioc ??= { register: () => {}, get: () => undefined }
const { rootAddress } = await import('./root.queen')

const here = dirname(fileURLToPath(import.meta.url))
const SIG = 'a'.repeat(64)

describe('the root word', () => {
  it('opens the root screen on its own: ?root with nothing to take', () => {
    expect(rootAddress('https://jwize.com/', '')).toBe('/?root=')
    expect(rootAddress('https://jwize.com/work/notes?x=1#top', '')).toBe('/work/notes?x=1&root=#top')
  })

  it('takes a name, previous or a signature at once, exactly as the address does', () => {
    expect(rootAddress('https://jwize.com/', 'mobile')).toBe('/?root=mobile')
    expect(rootAddress('https://jwize.com/', ' Desktop  extra')).toBe('/?root=desktop')
    expect(rootAddress('https://jwize.com/', 'previous')).toBe('/?root=previous')
    expect(rootAddress('https://jwize.com/', SIG.toUpperCase())).toBe(`/?root=${SIG}`)
  })

  it('anything else only opens the screen: a word never becomes more than the field holds', () => {
    for (const odd of ['<script>', '9lives', `${SIG}0`, 'a'.repeat(41)]) expect(rootAddress('https://jwize.com/', odd)).toBe('/?root=')
    // An earlier ?root on the address is replaced, never doubled.
    expect(rootAddress('https://jwize.com/?root=old', 'mobile')).toBe('/?root=mobile')
  })

  it('goes by the address and takes nothing itself: the shell\'s screen and its doors decide', () => {
    const source = readFileSync(join(here, 'root.queen.ts'), 'utf8')
    expect(source).toMatch(/location\.assign\(rootAddress\(location\.href, args\)\)/)
    expect(source).not.toMatch(/acquire|applySelection|installPackage|localStorage|sessionStorage|@hypercomb\/runtime/)
    expect(source).toMatch(/readonly command = 'root'/)
  })
})
