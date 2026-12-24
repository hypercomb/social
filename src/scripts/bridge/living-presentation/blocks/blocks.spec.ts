// blocks.spec.ts — the living presentation's pages, pinned.
//
// Every page must stand alone and ask no other host for anything (doctrine
// T7); every medium it names must travel with it; every link must land on a
// page; every plate must stay inside its frame; every beat must have its
// voice; and every picture in captures/ must be on a page. Nothing else checks
// these before a page is planted in a hive.

import { describe, expect, it } from 'vitest'
import { createRequire } from 'node:module'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const require_ = createRequire(import.meta.url)
const { buildBlocks } = require_('./build.cjs')
const content = require_('./content.cjs')
const tour = require_('./tour.cjs')

const { blocks, media } = buildBlocks()
const sigs = new Set(media.map((m: { sig: string }) => m.sig))
const paged = new Set<string>(blocks.map((b: { route: string[] }) => b.route.join('/')))
const plateNames = readdirSync(join(__dirname, 'plates')).filter(f => f.endsWith('.cjs')).map(f => f.slice(0, -4))

/** The page a link names: `./word` one level down, `/a/b` from the root. */
const linkTo = (href: string, route: string[], pages: Set<string>): string => {
  const to = href.startsWith('/') ? href.split('/').filter(Boolean) : href.startsWith('./') ? [...route, href.slice(2)] : null
  if (!to) return href
  if (!pages.has(to.join('/'))) throw new Error(`/${route.join('/')} links to /${to.join('/')}, which has no page`)
  return to.join('/')
}

describe('every page stands alone', () => {
  for (const b of blocks) {
    const at = '/' + b.route.join('/')
    it(`${at} loads nothing from another host`, () => {
      const loads = [
        ...b.page.matchAll(/\b(?:src|srcset|poster|data)=["']\s*(?:https?:)?\/\/[^"']*/gi),
        ...b.page.matchAll(/url\(\s*["']?\s*(?:https?:)?\/\/[^)]*/gi),
        ...b.page.matchAll(/<link\b[^>]*href=["']\s*(?:https?:)?\/\/[^"']*/gi),
        ...b.page.matchAll(/@import\b[^;]*/gi),
        ...b.page.matchAll(/\bfetch\(\s*["'`]\s*(?:https?:)?\/\//gi),
      ].map(m => m[0])
      expect(loads).toEqual([])
    })

    it(`${at} names only media that travel with it`, () => {
      const named = [...b.page.matchAll(/resource:([0-9a-f]{64})/g)].map(m => m[1])
      expect(named.filter(sig => !sigs.has(sig))).toEqual([])
    })

    it(`${at} links only to pages`, () => {
      const hrefs = [...b.page.matchAll(/href="([^"#][^"]*)"/g)].map(m => m[1]).filter(h => !/^https?:/.test(h))
      for (const href of hrefs) expect(() => linkTo(href, b.route, paged)).not.toThrow()
    })
  }
})

describe('the tour is placed whole', () => {
  it('places every scene from 1 to 25 exactly once', () => {
    // on a promoted tile, or waiting with its tile (tree.cjs WAITING)
    expect([...tour.placed(), ...tour.waitingScenes()].sort((a: number, b: number) => a - b)).toEqual(Array.from({ length: 25 }, (_, i) => i + 1))
  })
})

describe('every beat has its voice', () => {
  const beats = Object.entries(content as Record<string, { beats?: { say: string }[], live?: { caption: string }[], figures?: Record<string, { say?: string }> }>)
    .flatMap(([route, block]) => [
      ...(tour.sceneAt(route) ? [] : (block.beats || []).map(b => ({ route, say: b.say }))),
      ...(block.live || []).map(l => ({ route, say: l.caption })),
      ...Object.values(block.figures || {}).filter(f => f.say).map(f => ({ route, say: f.say as string })),
    ])
  it('finds the beats', () => expect(beats.length).toBeGreaterThan(0))
  it('has a recorded voice for every one (blocks/narrate.cjs)', () => {
    expect(beats.filter(b => !tour.T.cachePath(b.say))).toEqual([])
  })
})

/** Every coordinate a plate draws at, read from its attributes and paths. */
const pointsOf = (svg: string): { x: number[], y: number[] } => {
  const x: number[] = [], y: number[] = []
  for (const m of svg.matchAll(/\s(x|x1|x2|cx)="(-?[\d.]+)"/g)) x.push(+m[2])
  for (const m of svg.matchAll(/\s(y|y1|y2|cy)="(-?[\d.]+)"/g)) y.push(+m[2])
  for (const m of svg.matchAll(/<rect\b[^>]*\sx="(-?[\d.]+)"[^>]*\swidth="([\d.]+)"/g)) x.push(+m[1] + +m[2])
  for (const m of svg.matchAll(/<rect\b[^>]*\sy="(-?[\d.]+)"[^>]*\sheight="([\d.]+)"/g)) y.push(+m[1] + +m[2])
  for (const m of svg.matchAll(/points="([^"]+)"/g)) for (const p of m[1].trim().split(/\s+/)) { const [a, b] = p.split(','); x.push(+a); y.push(+b) }
  // A path's absolute commands: H takes an x, V a y, A ends on a point after
  // five other numbers, the rest are x,y pairs. Relative steps are skipped.
  for (const m of svg.matchAll(/\sd="([^"]+)"/g)) {
    for (const [, cmd, args] of m[1].matchAll(/([A-Za-z])([^A-Za-z]*)/g)) {
      const n = args.match(/-?[\d.]+/g)?.map(Number) ?? []
      if (cmd === 'H') x.push(...n)
      else if (cmd === 'V') y.push(...n)
      else if (cmd === 'A') for (let i = 0; i + 6 < n.length; i += 7) { x.push(n[i + 5]); y.push(n[i + 6]) }
      else if (cmd === cmd.toUpperCase() && cmd !== 'Z') for (let i = 0; i + 1 < n.length; i += 2) { x.push(n[i]); y.push(n[i + 1]) }
    }
  }
  return { x, y }
}

describe('every plate stays inside its frame', () => {
  for (const name of plateNames) {
    it(`${name} draws inside its viewBox`, () => {
      const svg: string = require_(`./plates/${name}.cjs`)()
      const [, w, h] = svg.match(/viewBox="0 0 (\d+) (\d+)"/)!.map(Number)
      // markers are drawn in their own little box, not the plate's
      const { x, y } = pointsOf(svg.replace(/<defs>[\s\S]*?<\/defs>/g, ''))
      expect(x.filter(v => v < 0 || v > w)).toEqual([])
      expect(y.filter(v => v < 0 || v > h)).toEqual([])
    })
  }

  it('names a plate that exists for every block that has one', () => {
    const named = Object.values(content as Record<string, { plate?: string }>).map(b => b.plate).filter(Boolean)
    expect(named.filter(p => !plateNames.includes(p as string))).toEqual([])
  })
})

type Figure = { shot?: string; tiles?: string[] }
type Shown = { live?: Figure[]; figures?: Record<string, Figure> }
const blocksShown = Object.values(content as Record<string, Shown>)
const figuresShown = blocksShown.flatMap(b => [...Object.values(b.figures || {}), ...(b.live || [])])

describe('every picture is on a page', () => {
  it('leaves nothing in captures/ that no page shows', () => {
    const shown = new Set([
      ...figuresShown.flatMap(f => f.shot ? [f.shot] : []),
    ])
    const kept = readdirSync(join(__dirname, 'captures')).map(f => f.replace(/\.(webp|png)$/, ''))
    expect(kept.filter(k => !shown.has(k))).toEqual([])
  })

  it('leaves no tile taken out of the hive that no page shows, and shows only tiles taken out', () => {
    const index = JSON.parse(readFileSync(join(__dirname, 'tiles', 'tiles.json'), 'utf8')) as Record<string, { file: string }>
    const shown = new Set(figuresShown.flatMap(f => f.tiles || []))
    expect(Object.keys(index).filter(route => !shown.has(route))).toEqual([])
    expect([...shown].filter(route => !index[route])).toEqual([])
    const files = readdirSync(join(__dirname, 'tiles')).filter(f => f.endsWith('.webp'))
    expect(files.filter(f => !Object.values(index).some(t => t.file === f))).toEqual([])
  })
})

describe('no page shows the demo hive', () => {
  it('carries none of the tour\'s clips filmed in its demo hive', () => {
    const demo = ['hive-navigate.mp4', 'hive-zoom.mp4', 'hive-children.mp4', 'hive-create.mp4']
    expect(media.map((m: { name: string }) => m.name).filter((n: string) => demo.includes(n))).toEqual([])
  })
})

describe('the tile list is the hive\'s own, in sync', () => {
  it('every page carries the chat list\'s stylesheet exactly as the shared module defines it', () => {
    const file = join(__dirname, '..', '..', '..', '..', 'hypercomb-essentials', 'src', 'assistant', 'tiles-rail.css.ts')
    const css = new Function(readFileSync(file, 'utf8').replace(/^export const /gm, 'const ') + '\nreturn RAIL_CSS')() as string
    expect(css).toContain('.hc-rail-row')
    for (const b of blocks as { route: string[]; page: string }[]) expect(b.page.includes(css)).toBe(true)
  })
})

describe('every page says where it goes, once', () => {
  /** Where an element wearing data-part="<part>" starts in the markup (the stylesheet names parts too, so look for the tag). */
  const tagAt = (html: string, part: string): number => html.search(new RegExp(`<[a-z]+[^>]*data-part="${part}"`))
  const hrefs = (html: string, part: string): string[] => {
    const nav = new RegExp(`<nav[^>]*data-part="${part}"[^>]*>([^]*?)</nav>`).exec(html)
    return nav ? [...nav[1].matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map(m => m[1]) : []
  }
  for (const b of blocks as { route: string[]; page: string }[]) {
    const at = '/' + b.route.join('/')
    it(`${at} has no tab row, no step-in row, and every link on it lands on a page`, () => {
      expect(b.page).not.toMatch(/data-part="(tabs|ways|beside)"/)
      for (const href of [...hrefs(b.page, 'tree'), ...hrefs(b.page, 'siblings')]) linkTo(href, b.route, paged)
    })
    it(`${at}: the tree comes first, behind its button, and the siblings sit above the video`, () => {
      const tree = tagAt(b.page, 'tree')
      const scene = tagAt(b.page, 'scene')
      const sibs = tagAt(b.page, 'siblings')
      expect(tree).toBeGreaterThan(-1)
      expect(tree).toBeLessThan(scene)
      if (sibs >= 0) expect(sibs).toBeLessThan(scene)
      expect(b.page).toMatch(/class="ib2 menu-btn" aria-label="Show the tree" aria-expanded="false"/)
      // On a phone the tree is the whole screen and the button stays to put it away (jwize 2026-11-11);
      // wider, it stands in a column of its own and never over the stage.
      expect(b.page).toContain('.page.menu-open .tree{position:fixed;z-index:6;inset:0;')
      expect(b.page).toContain('.page.menu-open .top .menu-btn{position:fixed;')
    })

    it(`${at}: the caption is under the video, and the words panel is hidden for managing alone`, () => {
      const steps = JSON.parse(/<script type="application\/json">([^]*?)<\/script>\s*<\/section>/.exec(b.page)![1]) as { say: string }[]
      const says = [...b.page.matchAll(/<li><button type="button" class="say">/g)]
      expect(says.length).toBe(steps.length)
      expect(says.length).toBeGreaterThan(0)
      expect(b.page).toContain('<ol class="says" hidden data-escape-local aria-label="The words of this scene, a sentence at a time">')
      // jwize 2026-12-08: Manage is obvious. Each row is numbered as the editor counts, with a place for what plays.
      expect(b.page).toContain('<li><button type="button" class="say"><span class="n">01</span><span class="t">')
      expect(b.page).toContain('<span class="manage-word">Manage</span></button>')
      // jwize 2026-12-02: the words are edited, dictated and voiced in manage mode; the button shows in the author's hive alone.
      expect(b.page).toContain('class="ib manage" hidden aria-label="Manage"')
      expect(b.page).not.toContain('class="ib words"')
      // The scene carries how its voice reads what is written, for a sentence voiced in the hive.
      const rules = JSON.parse(/data-say-rules="([^"]*)"/.exec(b.page)![1]!.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')) as [string, string][]
      expect(rules).toContainEqual(['A G P L', 'ay gee pee ell'])
      // the normal narration: one sentence under the video, seen
      expect(b.page).toContain('<div class="caption" aria-live="polite"><p></p></div>')
      expect(b.page).toContain('.caption{position:relative;margin:clamp(10px,2vh,22px) 0 0;')
      // Manage needs the hive's editor itself, not a hive alone: a sealed frame hands the page a stand-in ioc.
      expect(b.page).toContain("const editing = () => !!window.ioc && document.documentElement.dataset.hypercombMode !== 'visitor' && typeof bank()?.edit === 'function'")
      expect(b.page).not.toContain('the words alone come and go')
      // A bank woken after the page arms Manage when it arrives.
      expect(b.page).toMatch(/const dubsChanged = \(\) => \{[^]*?armManage\(\)[^]*?\n  \}/)
      // A visitor's tile list holds only the presentation they came to, never another the hive planted.
      expect(b.page).toContain("const menu = visiting && here.length ? (data.menu || []).filter(n => n.name === here[0]) : (data.menu || [])")
      expect(b.page).toContain('.page.menu-open{grid-template-columns:230px minmax(0,1fr)')
      expect(b.page).toMatch(/aria-label="Full screen"/)
    })
    it(`${at}: a figure that fills its stage, and motion that asks for nothing`, () => {
      // jwize 2026-11-11: "clean and professional with tasteful ux and subtle animations to improve ambience".
      // The ambience breathes slowly and stops for a reader who asked for less motion.
      expect(b.page).toContain('@keyframes ambient{from{opacity:1}to{opacity:.55}}')
      expect(b.page).toMatch(/prefers-reduced-motion:reduce\)\{[^}]*\}[^@]*\.scene::before\{animation:none!important/)
      // Explore more names what lies below only when the row beside it does not already.
      const explore = /<span class="more-wrap">[^]*?<\/span>/.exec(b.page)?.[0] ?? ''
      if (explore && b.route.length === 1) expect(explore).not.toContain('<small>')
    })
    it(`${at}: on a phone the page scrolls, with what is next listed under the player`, () => {
      // jwize 2026-11-11: "the bottom is cut off ... incorporate a scroller list like youtube instead of the
      // tree or in concert". The list is in the page's flow under the scene; the tree keeps its button.
      const list = /<nav class="next" data-part="next" aria-label="Up next">([^]*?)<\/nav>/.exec(b.page)?.[1] ?? ''
      const listed = [...list.matchAll(/<(a|span) class="nx( soon)?"(?: href="\/([^"]+)")?>/g)]
      // every tile once: this page never lists itself, and none is said twice
      const hrefs = listed.map(m => m[3]).filter(Boolean)
      expect(new Set(hrefs).size).toBe(hrefs.length)
      expect(hrefs).not.toContain(b.route.join('/'))
      // what the row above the video offers, the list offers too
      for (const sib of [...b.page.matchAll(/<a class="sib" href="\/([^"]+)"/g)].map(m => m[1])) expect(hrefs).toContain(sib)
      if (listed.length) expect(list).toMatch(/<h2 class="mono-label">(Inside |More in |Beside this)/)
      // drawn on a phone only, where the page is as tall as it needs and clears the browser's bars
      expect(b.page).toContain('.stage>.next{display:none}')
      expect(b.page).toMatch(/@media \(max-width:760px\)\{[^]*?\.page\{padding:12px 12px max\(14px,env\(safe-area-inset-bottom,0px\)\);height:auto;min-height:0\}/)
      expect(b.page).toContain('.stage>.next{display:flex;flex-direction:column;')
      expect(b.page).toMatch(/class="ib2 menu-btn"/)
    })
    it(`${at}: the tree reaches every page, and the siblings share one parent`, () => {
      // the tile list carries the tree as data: every page is in it, and it opens where the page stands
      const data = JSON.parse(/<script type="application\/json" data-rail-tree>([^]*?)<\/script>/.exec(b.page)![1]) as { here: string[]; menu: { href: string | null; children: unknown[] }[] }
      expect(data.here).toEqual(b.route)
      const links: string[] = []
      const walk = (ns: { href: string | null; children: unknown[] }[]): void => { for (const n of ns) { if (n.href) links.push(n.href); walk(n.children as typeof ns) } }
      walk(data.menu)
      const every = new Set(links.map(h => linkTo(h, b.route, paged)))
      for (const r of paged as Set<string>) expect(every.has(r)).toBe(true)
      // On a top page the row is that tile's own first level; below it, the tiles beside this one.
      const parent = b.route.length === 1 ? b.route[0] : b.route.slice(0, -1).join('/')
      for (const href of hrefs(b.page, 'siblings')) {
        expect(linkTo(href, b.route, paged).split('/').slice(0, -1).join('/')).toBe(parent)
      }
    })
    it(`${at}: a page with pages below it offers Explore more, at the right of the row, into its first child's presentation; one without offers nothing`, () => {
      const below = [...paged as Set<string>].filter(r => r.startsWith(b.route.join('/') + '/') && r.split('/').length === b.route.length + 1)
      const button = /<a class="more" data-part="explore" href="([^"]+)" title="Explore more about ([^"]+)"/.exec(b.page)
      if (below.length === 0) { expect(button).toBeNull(); return }
      // one way in, and only one
      expect(b.page.match(/data-part="explore"/g)).toHaveLength(1)
      expect(button).not.toBeNull()
      expect(button![2].trim().length).toBeGreaterThan(2)
      // the way in lands on a child's presentation one level down, whose own row is that level's tiles
      const to = linkTo(button![1], b.route, paged)
      expect(below).toContain(to)
      const there = (blocks as { route: string[]; page: string }[]).find(x => x.route.join('/') === to)!
      for (const href of hrefs(there.page, 'siblings')) expect(linkTo(href, there.route, paged).split('/').slice(0, -1).join('/')).toBe(b.route.join('/'))
      // no card page: the children are presentations, nothing else
      expect(b.page).not.toMatch(/data-part="children"/)
      expect(tagAt(b.page, 'explore')).toBeLessThan(tagAt(b.page, 'scene'))
      if (tagAt(b.page, 'siblings') >= 0) expect(tagAt(b.page, 'explore')).toBeGreaterThan(tagAt(b.page, 'siblings'))
    })
    it(`${at}: the row stays when one of its buttons is pressed`, () => {
      // The buttons are the same names in the same order on every page a button leads to; only the lit one moves.
      const names = (page: string): string[] => {
        const nav = /<nav[^>]*data-part="siblings"[^>]*>([^]*?)<\/nav>/.exec(page)
        return nav ? [...nav[1].matchAll(/<(?:a|span)\b[^>]*class="sib[^"]*"[^>]*>([^]*?)<\/(?:a|span)>/g)].map(m => m[1].replace(/<[^>]*>/g, '').trim()) : []
      }
      const mine = names(b.page)
      for (const href of hrefs(b.page, 'siblings')) {
        const to = linkTo(href, b.route, paged)
        const there = (blocks as { route: string[]; page: string }[]).find(x => x.route.join('/') === to)
        if (!there || there.route.length === 1) continue
        expect(names(there.page)).toEqual(mine)
      }
    })
  }
})
