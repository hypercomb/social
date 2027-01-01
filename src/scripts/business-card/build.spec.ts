// scripts/business-card/build.spec.ts
// @vitest-environment node
//
// The page put together, held to what a card's door asks of it
// (documentation/page-parts.md, documentation/business-card.md).

import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { finalizeEvent, getPublicKey } from 'nostr-tools/pure'
import { beforeAll, describe, expect, it } from 'vitest'
import { scopeCellPageCss } from '../../hypercomb-essentials/src/presentation/tiles/cell-page-css-scope.js'
import { PARTS, cardPage, doorScripts } from './build.mjs'

let page = '', scripts: { open: string; body: string }[] = []

beforeAll(async () => {
  page = await cardPage()
  scripts = doorScripts(page)
}, 60_000)

describe('the card page', () => {
  const kept = (name: string): string => readFileSync(fileURLToPath(new URL(name, import.meta.url)), 'utf8')

  it('is one whole document, small enough for a door', () => {
    expect(page.startsWith('<!doctype html>')).toBe(true)
    expect(page).not.toMatch(/\/\*part:/)
    expect(new TextEncoder().encode(page).length).toBeLessThan(2 * 1024 * 1024)
  })

  it('comes out the same each time it is built', async () => {
    expect(await cardPage() === page).toBe(true)
  }, 60_000)

  it('carries every script it runs, and none that would end or hide another', () => {
    expect(scripts.map(one => one.open)).toEqual(['type="application/json" id="themes"', '', 'type="text/plain" id="three-src"', ''])
    for (const { open, body } of scripts) if (!open) expect(() => new Function(body)).not.toThrow()
    expect(() => JSON.parse(scripts[0]!.body)).not.toThrow()
  })

  it('is refused here when a door would refuse it, and says where', () => {
    const themes = 'id="themes">'
    expect(() => doorScripts(page.replace(themes, `${themes}<!--`))).toThrow(/script 1 .*id="themes".* holds "<!--"/)
    expect(() => doorScripts(page.replace(themes, `${themes}<script>`))).toThrow(/script 1 .*id="themes".* holds "<script"/)
    expect(() => doorScripts(page.replace('<script>', '<script src="/other.js">'))).toThrow(/script 2 .*other\.js/)
    expect(() => doorScripts(page + ' '.repeat(2 * 1024 * 1024))).toThrow(/bytes.*id="three-src" \d+/)
  })

  it('asks nobody else for anything', () => {
    expect(page).not.toMatch(/<(?:link|img|script|iframe)[^>]+(?:src|href)=["']https?:/i)
    expect(page.slice(0, page.indexOf('</style>'))).not.toMatch(/@import|url\(/)
  })

  it('keeps every at-rule when a hive scopes its styles to a tile, an older hive included', () => {
    // A hive scopes the page's styles to its tile. Until it was fixed, that scoper took an at-rule for a selector
    // whenever a comment stood before it, and a browser then drops the rule, block and all. Hives on an earlier
    // revision still run it, so no comment may stand before an at-rule here, whatever today's scoper makes of it.
    const styles = [...page.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(found => found[1]!)
    expect(styles.length).toBeGreaterThan(0)
    for (const style of styles) {
      expect(style.match(/\*\/\s*@[^{;]*/g) ?? []).toEqual([])
      expect(scopeCellPageCss(style, '#hc-site-view-host').match(/#hc-site-view-host\s+@[^{]*/g) ?? []).toEqual([])
    }
  })

  it('finds every element it asks its own shell for', () => {
    const shell = kept('page.shell.html'), card = kept('card.js')
    const made = new Set([...`${shell}${card}`.matchAll(/id="([\w-]+)"/g)].map(one => one[1]))
    const asked = new Set([...card.matchAll(/\$\('#([\w-]+)'\)/g)].map(one => one[1]))
    expect([...asked].filter(one => !made.has(one))).toEqual([])
  })

  // The hive runs the page again each time it is shown. A class left on the document from the last time is
  // the next one's look: the list came back in its manage colours with Manage off.
  it('takes every class it puts on the document off again when the hive removes it', () => {
    const card = kept('card.js'), named = (text: string): string[] => [...text.matchAll(/'([\w-]+)'/g)].map(one => one[1]!)
    const put = [...card.matchAll(/(?:documentElement|\bh)\.classList\.(?:add|toggle)\(([^)]*)\)/g)].flatMap(one => named(one[1]!))
    const taken = named(/life\.abort\(\)[^]*?documentElement\.classList\.remove\(([^)]*)\)/.exec(card)?.[1] ?? '')
    expect(put).toContain('managing')
    expect([...new Set(put)].filter(one => !taken.includes(one))).toEqual([])
  })
})

// THE READER IN THE PAGE, run as the page runs it: its own text, against a host
// that serves one small signed card. The page takes a reader that does not start
// for no reader at all, so nothing in it would say that the reader is broken.
describe('the reader the page carries', () => {
  const HOST = 'ada.example.com'
  const signed = (text: string): string => createHash('sha256').update(text).digest('hex')
  const secret = new Uint8Array(32).fill(7), pubkey = getPublicKey(secret)
  const card = JSON.stringify({ v: 1, n: 'Ada' })
  const record = JSON.stringify({ kind: 'card:data', payload: { dataSig: signed(card) } })
  const layer = JSON.stringify({ name: 'ada', decorations: [signed(record)] })
  const head = JSON.stringify({ meta: 1, layer: signed(layer) })
  const index = JSON.stringify(finalizeEvent({ kind: 30564, created_at: 1_700_000_000, tags: [], content: JSON.stringify({
    v: 1, roots: { ada: signed(head) }, addresses: { [HOST]: 'ada' }, doors: { ada: ['example.com'] },
  }) }, secret))
  const door = `/content/${signed(HOST)}/`, indexAt = `/${signed('hive:indexes')}/${pubkey}`
  let text = ''

  /** The reader, asking a host that serves the card, with `changed` in place of what it serves there. */
  const reading = (changed: Record<string, string> = {}) => {
    const served: Record<string, string> = {
      [door]: '00000001', [`${door}00000001`]: JSON.stringify({ layer: signed(head), pubkey, lineage: 'ada', title: 'Ada' }), [indexAt]: index,
      ...Object.fromEntries([card, record, layer, head].map(one => [`/${signed(one)}`, one])), ...changed,
    }
    const answer = async (url: string): Promise<Response> => {
      const body = served[new URL(url).pathname]
      return new Response(body ?? '', { status: body === undefined ? 404 : 200 })
    }
    return new Function('fetch', `${text}\nreturn cardReaderBundle`)(answer) as { head(address: string): Promise<unknown>; card(head: string, host: string): Promise<unknown> }
  }

  beforeAll(async () => { text = await PARTS['card-reader.js']() })

  it('reads where a card stands and the card there', async () => {
    const reader = reading()
    expect(await reader.head(HOST)).toEqual({ head: signed(head), pubkey, lineage: 'ada', title: 'Ada', host: HOST, publishedAt: 1_700_000_000 })
    expect(await reader.card(signed(head), HOST)).toEqual({ dataSig: signed(card), text: card })
  })

  it('takes nothing whose bytes were changed', async () => {
    expect(await reading({ [`/${signed(card)}`]: card.replace('Ada', 'Eve') }).card(signed(head), HOST)).toBeNull()
    expect(await reading({ [indexAt]: index.replace('1700000000', '1700000001') }).head(HOST)).toEqual({ error: 'unverified' })
  })

  it('carries none of the code that loads a hive\'s keys', () => {
    expect(page.includes(text)).toBe(true)
    expect(text).not.toMatch(/anthropic|hc:bridge|localStorage/)
  })
})
