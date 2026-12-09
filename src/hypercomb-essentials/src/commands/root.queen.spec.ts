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

  // jwize, 2026-12-05: "fix root mobile on the command line". `mobile` is a behaviour of its own,
  // so read as a sentence `root mobile` ran two words. The word after root is root's.
  it('keeps the word after it: `root mobile` is one word with its root, never a sentence of two', async () => {
    const { RootQueenBee } = await import('./root.queen')
    const { planOwnLine, planLine } = await import('./utterance/line-plan.js')
    const { readUtterance } = await import('./utterance/utterance-reading.js')
    const queen = new RootQueenBee()
    expect(queen.rawArgs).toBe(true)
    const census = [{ name: 'root', rawArgs: queen.rawArgs }, { name: 'mobile' }, { name: 'desktop' }]
    // The real reader. Without the mark the sentence names both words, which was the bug.
    const unmarked = [{ name: 'root' }, { name: 'mobile' }, { name: 'desktop' }]
    expect(readUtterance('root mobile', unmarked)?.actions.map(action => action.command)).toEqual(['root', 'mobile'])
    const read = (line: string) => readUtterance(line, census)
    for (const word of ['mobile', 'desktop', 'previous', SIG]) {
      const own = planOwnLine(`root ${word}`, `/root ${word}`, 'command', { census, read })
      expect(own, word).toMatchObject({ kind: 'word', steps: [{ command: 'root', args: word }] })
      expect(own.steps).toHaveLength(1)
      // A line said from outside (the say door, a bridge) reads it the same way.
      expect(planLine(`root ${word}`, { census, read, grant: { reach: 'destructive', scope: 'network', granted: [] } }).steps).toMatchObject([{ command: 'root', args: word }])
    }
  })

  it('stays awake, so the command line knows the word is root\'s before it reads the line', async () => {
    // A sleeping queen's stand-in carries only her word and description (scripts/passive-queen.ts).
    expect(readFileSync(join(here, '..', 'sleeping-effects.ts'), 'utf8')).not.toMatch(/commands\/root\.queen/)
    expect(readFileSync(join(here, '..', 'side-effects.ts'), 'utf8')).toMatch(/^import '\.\/commands\/root\.queen'$/m)
  })

  it('completes the roots it takes by name', async () => {
    const { RootQueenBee } = await import('./root.queen')
    const queen = new RootQueenBee()
    expect(queen.slashComplete('')).toEqual(['mobile', 'desktop', 'previous'])
    expect(queen.slashComplete('m')).toEqual(['mobile'])
    expect(queen.slashComplete('De')).toEqual(['desktop'])
    expect(queen.slashComplete('mobile extra')).toEqual([])
  })

  it('goes by the address and takes nothing itself: the shell\'s screen and its doors decide', () => {
    const source = readFileSync(join(here, 'root.queen.ts'), 'utf8')
    expect(source).toMatch(/location\.assign\(rootAddress\(location\.href, args\)\)/)
    expect(source).not.toMatch(/acquire|applySelection|installPackage|localStorage|sessionStorage|@hypercomb\/runtime/)
    expect(source).toMatch(/readonly command = 'root'/)
  })
})
