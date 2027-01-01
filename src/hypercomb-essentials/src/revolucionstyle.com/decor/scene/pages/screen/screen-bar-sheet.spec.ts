// HOW THE BAR UNDER THE TIMELINE IS LAID: the sheet's own rules, held to
// what the journal screen's sheet keeps (rem and data, logical directions,
// the six inks, nothing boxed, nothing that moves where less motion is
// asked for), and to the two sheets it stands beside.
import { describe, expect, it } from 'vitest'
import { CLIPS_CSS, CLIP_CLASS } from '../clips/clips-sheet.js'
import DATA from './screen-bar.json'
import { SCREEN_BAR_CLIP, SCREEN_BAR_CLIP_UNDER, SCREEN_BAR_MARKS, SCREEN_BAR_SCREEN, screenBarCss } from './screen-bar-sheet.js'
import { SCREEN_CLASS } from './screen-sheet.js'

const C = `.${SCREEN_CLASS}`
const css = screenBarCss
/** The sheet without its comments. */
const plain = css.replace(/\/\*[\s\S]*?\*\//g, '')
/** Every rule: what it is for, and what it says. Rules inside a query are read as they stand. */
const rules = [...plain.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(one => ({ of: one[1]!.trim(), says: one[2]! }))
/** A rule's selectors: parted at the commas that are not inside a bracket. */
const selectors = (of: string): string[] => {
  const out: string[] = []
  let deep = 0, from = 0
  for (let at = 0; at < of.length; at++) {
    if (of[at] === '(') deep++
    else if (of[at] === ')') deep--
    else if (of[at] === ',' && deep === 0) { out.push(of.slice(from, at).trim()); from = at + 1 }
  }
  out.push(of.slice(from).trim())
  return out
}
const ruleOf = (selector: string): string => {
  const found = rules.filter(one => selectors(one.of).includes(selector))
  expect(found.length, selector).toBeGreaterThan(0)
  return found.map(one => one.says).join(';')
}
const MOTION = '@media (prefers-reduced-motion:no-preference){'

describe('the bar\'s sheet stands beside the screen\'s and the clips\'', () => {
  it('writes the screen\'s class and the clip\'s as those sheets do', () => {
    expect(SCREEN_BAR_SCREEN).toBe(SCREEN_CLASS)
    expect(SCREEN_BAR_CLIP).toBe(CLIP_CLASS)
    // The clips' own rules stand under this; the bar's rules for a clip stand under it too, with more after it.
    expect(CLIPS_CSS).toContain(`${SCREEN_BAR_CLIP_UNDER} .${CLIP_CLASS}`)
    // Rules that dress a clip or a part of one: not those that only ask whether a clip is there, or say what is no clip.
    const forClips = rules.filter(one => one.of.includes(`.${CLIP_CLASS}`) && !one.of.includes(':has(') && !one.of.includes(`:not(.${CLIP_CLASS})`))
    expect(forClips.length).toBeGreaterThan(10)
    for (const one of forClips) for (const selector of selectors(one.of)) {
      expect([`${SCREEN_BAR_CLIP_UNDER} ${C}-`, `${SCREEN_BAR_CLIP_UNDER} :is(${C}-`].some(under => selector.startsWith(under)), selector).toBe(true)
    }
  })

  it('is one sheet of whole rules, every one for a part the bar owns', () => {
    expect(typeof css).toBe('string')
    expect(css.split('{').length).toBe(css.split('}').length)
    const own = [`${C}-bar`, `${C}-cover`, `${C}-rail-kinds`]
    for (const one of rules) {
      if (one.of.startsWith('@') || one.of === 'from' || one.of === 'to') continue
      expect(own.some(part => one.of.includes(part)), one.of).toBe(true)
    }
    for (const part of ['-bar', '-bar-row', '-bar-item', '-bar-where', '-bar-choose', '-bar-way', '-cover', '-cover-back', '-cover-within', '-rail-kinds']) {
      expect(plain, part).toContain(`${C}${part}{`)
    }
  })
})

describe('every size is rem or data', () => {
  it('the json\'s sizes are handed in as custom properties', () => {
    const z = DATA.sizes
    for (const said of [
      `--hcs-bar-press:max(${z.least}px,min(${z.highCoarse}rem,${z.most}px))`, `--hcs-bar-glyph:${z.glyph}rem`, `--hcs-bar-thumb:${z.thumb}rem`,
      `--hcs-bar-gap:${z.gap}rem`, `--hcs-bar-mark:${z.mark}rem`, `--hcs-bar-mark-gap:${z.markGap}rem`, `--hcs-bar-wide:${z.wide}rem`, `--hcs-bar-fade:${z.fade}rem`, `--hcs-bar-seat:${z.seat}rem`,
    ]) expect(plain).toContain(said)
  })

  it('no pixel is written but the press\'s own least and most, and no other measure than rem', () => {
    const rest = plain.replace(/--hcs-bar-press:[^;}]+/, '').replace(/,0px\)/g, ')')
    expect(rest.match(/\d(px|pt|vh|vw|vmin|vmax|ch|ex)\b/g)).toBeNull()
    // `em` only as the end of `rem`.
    expect(rest.match(/(?<![a-z])\d*\.?\d+em\b/g)).toBeNull()
  })

  it('nothing read is under 1rem', () => {
    const sizes = [...plain.matchAll(/font:[^;}]*?(\d*\.?\d+)rem\//g)].map(one => Number(one[1]))
    expect(sizes.length).toBeGreaterThan(5)
    for (const size of sizes) expect(size).toBeGreaterThanOrEqual(1)
    expect(plain).not.toMatch(/font-size:/)
  })

  it('what is pressed is as wide and as tall as a finger needs: 2.75rem, never under 44 pixels', () => {
    expect(plain).toContain('--hcs-bar-press:max(44px,min(2.75rem,56px))')
    for (const part of ['-bar-item', '-bar-way']) {
      expect(ruleOf(`${C}${part}`), part).toContain('min-inline-size:var(--hcs-bar-press)')
      expect(ruleOf(`${C}${part}`), part).toMatch(/(^|;)block-size:var\(--hcs-bar-press\)/)
    }
    expect(ruleOf(`${C}-cover-back`)).toMatch(/(^|;)inline-size:var\(--hcs-bar-press\);block-size:var\(--hcs-bar-press\)/)
    // The clip's own press, small in the bar, is no smaller.
    const play = ruleOf(`${SCREEN_BAR_CLIP_UNDER} ${C}-bar ${C}-bar-item .${CLIP_CLASS} .${CLIP_CLASS}-play`)
    expect(play).toContain('min-inline-size:var(--hcs-bar-press)')
    expect(play).toMatch(/;block-size:var\(--hcs-bar-press\)/)
    // The row is as tall as the press though the bar is lower under a fine pointer.
    expect(ruleOf(`${C}-bar-row`)).toContain('block-size:max(100%,var(--hcs-bar-press))')
  })
})

describe('the colours are the screen\'s six', () => {
  it('no colour is written, and no custom property of the screen\'s is read but the six, the bar, the strip and the margin', () => {
    expect(plain).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    expect(plain).not.toMatch(/\b(rgb|rgba|hsl|hsla|color-mix|oklch|lab)\(/)
    const read = new Set([...plain.matchAll(/var\((--[a-z0-9-]+)/g)].map(one => one[1]!))
    const allowed = ['--hcs-gilt', '--hcs-hair', '--hcs-plain', '--hcs-words', '--hcs-name', '--hcs-ground', '--hcs-bar', '--hcs-strip', '--hcs-m', '--shape']
    for (const name of read) expect(allowed.includes(name) || name.startsWith('--hcs-bar-'), name).toBe(true)
    for (const name of ['--hcs-bar', '--hcs-strip', '--hcs-m', '--hcs-gilt', '--hcs-hair', '--hcs-plain', '--hcs-words', '--hcs-ground']) expect(read.has(name), name).toBe(true)
  })

  it('sets none of what it reads from the screen', () => {
    expect(plain).not.toMatch(/--hcs-(bar|strip|m|gilt|hair|plain|words|name|ground)\s*:/)
    expect(plain).not.toMatch(/--hcs-(?!bar-)[a-z0-9-]+\s*:/)
  })
})

describe('it reads from the right where the language does', () => {
  it('no rule places or sizes a thing by a side: logical directions only', () => {
    expect(plain).not.toMatch(/[{;]\s*(left|right|top|bottom|width|height|min-width|max-width|min-height|max-height)\s*:/)
    expect(plain).not.toMatch(/(margin|padding|border)-(left|right|top|bottom)/)
    expect(plain).not.toMatch(/text-align:\s*(left|right)/)
    expect(plain).not.toMatch(/to (left|right)/)
    expect(ruleOf(`${C}-bar`)).toContain('inset-inline:0')
    expect(ruleOf(`${C}-cover`)).toContain('inset-inline:0')
  })

  it('the fade at the row\'s ends runs the other way there, and the play wedge is never turned round', () => {
    expect(plain).toContain(`${C}[data-rtl] :is(${C}-bar-row,${C}-bar-choose)[data-more]`)
    for (const one of rules.filter(rule => rule.of.includes('[data-rtl]'))) expect(one.of, one.of).not.toContain('rail-kinds')
    expect(plain).not.toMatch(/scaleX\(-1\)/)
  })
})

describe('less motion', () => {
  it('nothing moves or fades outside the query that allows it', () => {
    const at = plain.indexOf(MOTION)
    expect(at).toBeGreaterThan(0)
    const before = plain.slice(0, at)
    expect(before).not.toMatch(/transition|animation|@keyframes/)
    const within = plain.slice(at)
    expect(within).toMatch(/transition:color/)
    expect(within).toMatch(/@keyframes/)
    // It is the last thing on the sheet: nothing follows it.
    expect(within.trimEnd().endsWith('}\n}'.trim())).toBe(true)
    expect(plain.split(MOTION).length).toBe(2)
  })
})

describe('nothing is boxed', () => {
  it('no item, way or cover has a box, a card, a capsule or a pill round it', () => {
    expect(plain).not.toMatch(/box-shadow/)
    // The one round thing is a tick's dot; the one outline a tick's hollow square. (A corner said to be none, which takes a clip's own corner off it, is no round thing.)
    const round = rules.filter(one => /border-radius:(?!0(;|$))/.test(one.says))
    expect(round.map(one => one.of)).toEqual([`${C}-rail-kinds>i[data-mark="dot"]`])
    const edged = rules.filter(one => /(^|;)border(-(?!radius)[a-z-]+)?:/.test(one.says))
    expect(edged.map(one => one.of)).toEqual([`${C}-rail-kinds>i[data-mark="square"]`])
    for (const part of ['-bar-item', '-bar-way', '-cover-back', '-bar-where', '-bar-row', '-bar']) expect(ruleOf(`${C}${part}`), part).not.toMatch(/background/)
  })
})

describe('one row', () => {
  it('never wraps, scrolls sideways under a finger, and shows no scrollbar', () => {
    for (const part of ['-bar-row', '-bar-choose']) {
      const row = ruleOf(`${C}${part}`)
      expect(row, part).toContain('flex-wrap:nowrap')
      expect(row, part).toContain('overflow-x:auto')
      expect(row, part).toContain('overflow-y:hidden')
      expect(row, part).toContain('touch-action:pan-x')
      expect(row, part).toContain('white-space:nowrap')
      expect(row, part).toContain('padding-inline:var(--hcs-m,1rem)')
    }
    // Nothing wraps but the chooser in a narrow bar (below): the bar's own row never does.
    expect(plain.match(/flex-wrap:wrap/g)).toHaveLength(1)
  })

  it('in a narrow bar every choice of the plus is in sight: what the chooser\'s row cannot hold goes onto another line, and nothing has to be dragged', () => {
    // Found 2026-12-28: at 390 px the fourth choice, Picture, was cut off, and at twice the text size two of the four were off screen.
    const narrow = `@container (max-inline-size:${DATA.sizes.said}rem){${C}-bar:not([data-beside])>${C}-bar-choose{`
    expect(plain).toContain(narrow)
    const says = plain.slice(plain.indexOf(narrow) + narrow.length).split('}')[0]!
    for (const said of ['flex-wrap:wrap', 'block-size:auto', 'min-block-size:max(100%,var(--hcs-bar-press))', 'overflow:visible', 'gap:0 .5rem']) expect(says, said).toContain(said)
    // And the four lie on one line of a phone: drawn a little closer there (found 2026-12-28: Picture stood alone on a second line at 390 px).
    expect(plain).toContain(`@container (max-inline-size:${DATA.sizes.said}rem){${C}-bar:not([data-beside])>${C}-bar-choose>${C}-bar-way{gap:.375rem}}`)
    // No end fades where nothing is out of sight; and beside the rail (a low surface) it is one row still.
    expect(narrow).toContain(':not([data-beside])')
    // A way is never squeezed: each keeps its mark, its word and a finger's height on whichever line it lies.
    const way = ruleOf(`${C}-bar-way`)
    for (const said of ['flex:none', 'block-size:var(--hcs-bar-press)', 'min-inline-size:var(--hcs-bar-press)']) expect(way, said).toContain(said)
  })

  it('fades at an end only while there is more that way, the chooser as the row does', () => {
    const more = `:is(${C}-bar-row,${C}-bar-choose)`
    expect(ruleOf(`${more}[data-more]`)).toContain('mask-image:linear-gradient(90deg')
    expect(ruleOf(`${C}[data-rtl] ${more}[data-more]`)).toContain('mask-image:linear-gradient(270deg')
    expect(ruleOf(`${more}[data-more~="start"]`)).toContain('--hcs-bar-from:var(--hcs-bar-fade)')
    expect(ruleOf(`${more}[data-more~="end"]`)).toContain('--hcs-bar-to:var(--hcs-bar-fade)')
  })

  it('in a narrow bar the chooser is only what can be added: where it is added is not written a second time', () => {
    expect(ruleOf(`${C}-bar`)).toContain('container-type:inline-size')
    expect(plain).toContain(`@container (max-inline-size:${DATA.sizes.said}rem){${C}-bar-choose-said{display:none}}`)
  })

  it('takes its height from the screen, lies under the viewport, and is not there where the view has no strip', () => {
    const bar = ruleOf(`${C}-bar`)
    expect(bar).toContain('block-size:var(--hcs-bar,0px)')
    expect(bar).toContain('inset-block-start:100%')
    expect(plain).toContain(`${C}-view[data-stripless] ${C}-bar{display:none}`)
    // What covers the viewport leaves the strip, and the rail in it, in sight.
    expect(ruleOf(`${C}-cover`)).toContain('inset-block:0 var(--hcs-strip,0px)')
    expect(ruleOf(`${C}-cover`)).toContain('background:var(--hcs-ground)')
  })
})

describe('the marks a tick wears', () => {
  it('every mark a kind or a thing names has its shape', () => {
    const marks = [...new Set([...Object.values(DATA.kinds), ...Object.values(DATA.things)].map(one => one.mark))]
    expect(Object.keys(SCREEN_BAR_MARKS).sort()).toEqual([...marks].sort())
    for (const mark of marks) expect(plain).toContain(`${C}-rail-kinds>i[data-mark="${mark}"]{`)
  })

  it('stand one over another as far as the strip has room, and the rest beside them', () => {
    const kinds = ruleOf(`${C}-rail-kinds`)
    expect(kinds).toContain('display:grid')
    expect(kinds).toContain('grid-auto-flow:column')
    expect(kinds).toContain('grid-template-rows:repeat(var(--hcs-bar-fits,1),auto)')
    expect(kinds).toContain('justify-content:center')
  })

  it('lie above the rail\'s line, in the plain ink, and in gilt on the tick in view', () => {
    const kinds = ruleOf(`${C}-rail-kinds`)
    expect(kinds).toContain('inset-block-end:calc(100% + var(--hcs-bar-mark-gap))')
    expect(kinds).toContain('color:var(--hcs-plain)')
    expect(kinds).toContain('pointer-events:none')
    expect(plain).toContain(`:is([data-on]>${C}-rail-kinds,${C}-rail-kinds[data-on]){color:var(--hcs-gilt)}`)
  })

  it('what a point tells sits on the tick itself, where it crosses the rail\'s line: the same seat on every tick, larger than a mark over it', () => {
    // (Found 2026-12-29: among the marks over the tick it widened every column and had no place of its own; and at 6 px, where one pixel is one pixel, a lozenge was read as a small dot.)
    const seat = ruleOf(`${C}-rail-kinds[data-seat]`)
    // In the middle of the tick, whatever the tick's height: by the tick's own half, and the seat's.
    expect(seat).toBe('inset-block:calc(50% - var(--hcs-bar-seat)/2) auto')
    expect(ruleOf(`${C}-rail-kinds[data-seat]>i`)).toBe('inline-size:var(--hcs-bar-seat);block-size:var(--hcs-bar-seat)')
    // After every shape's own rule, so a shape that is wider over the tick is the seat's size on it.
    expect(plain.indexOf(`${C}-rail-kinds[data-seat]>i{`)).toBeGreaterThan(Math.max(...Object.keys(SCREEN_BAR_MARKS).map(mark => plain.indexOf(`${C}-rail-kinds>i[data-mark="${mark}"]{`))))
    expect(DATA.sizes.seat).toBeGreaterThan(DATA.sizes.mark)
    // Every mark the json seats has a shape, and it is the mark of what a point tells.
    for (const mark of DATA.seated) expect(Object.keys(SCREEN_BAR_MARKS), mark).toContain(mark)
    expect(DATA.seated).toContain(DATA.kinds[DATA.tells.rows as keyof typeof DATA.kinds].mark)
    // It is laid the same way wherever reading starts: nothing of it names a side.
    for (const one of rules.filter(rule => rule.of.includes('[data-seat]'))) expect(one.says).not.toMatch(/inline-(start|end)/)
  })
})

describe('what the reviewers found (2026-12-29)', () => {
  it('the title of a thing with no picture of its own is read in the row: the row\'s own type, never under 1rem, never wider than a clip that plays, and "…" past that', () => {
    const said = ruleOf(`${C}-bar-said`)
    for (const one of ['flex:none', 'max-inline-size:var(--hcs-bar-wide)', 'overflow:hidden', 'text-overflow:ellipsis', 'white-space:nowrap']) expect(said, one).toContain(one)
    expect(said).toMatch(/font:500 1rem\/1\.3 /)
    expect(said).not.toMatch(/background|border|box-shadow/)
  })
})

describe('a clip, small in the bar and whole over the viewport', () => {
  it('in the bar it is its length and, while it is heard, its mark, its line and what takes it off', () => {
    const small = `${SCREEN_BAR_CLIP_UNDER} ${C}-bar ${C}-bar-item .${CLIP_CLASS}`
    const heard = `:is(${DATA.widens.map(state => `[data-state="${state}"]`).join(',')})`
    expect(ruleOf(`${small} .${CLIP_CLASS}-name`)).toContain('clip-path:inset(50%)')
    expect(ruleOf(`${small} .${CLIP_CLASS}-mark`)).toContain('display:none')
    expect(plain).toContain(`${small} .${CLIP_CLASS}-line,${small} .${CLIP_CLASS}-off{display:none}`)
    expect(ruleOf(`${small}${heard} .${CLIP_CLASS}-mark`)).toContain('display:block')
    expect(ruleOf(`${small}${heard} .${CLIP_CLASS}-line`)).toContain('display:block')
    expect(ruleOf(`${small}${heard} .${CLIP_CLASS}-play`)).toContain('min-inline-size:var(--hcs-bar-wide)')
    expect(ruleOf(`${small}${heard} .${CLIP_CLASS}-off`)).toContain('display:grid')
    expect(ruleOf(`${small} .${CLIP_CLASS}-line>i`)).toContain('background:var(--hcs-gilt)')
  })

  it('over the viewport a video is as large as the room lets it be whole, and a picture is never cropped', () => {
    const whole = `${SCREEN_BAR_CLIP_UNDER} ${C}-cover ${C}-cover-within .${CLIP_CLASS}`
    expect(ruleOf(`${whole}[data-kind="video"] .${CLIP_CLASS}-play`)).toContain('aspect-ratio:var(--shape,16/9)')
    expect(ruleOf(`${whole}[data-kind="video"] .${CLIP_CLASS}-play`)).toContain('100cqb')
    expect(ruleOf(`${C}-cover-within`)).toContain('container-type:size')
    expect(ruleOf(`${C}-cover-within>:not(.${CLIP_CLASS})`)).toContain('object-fit:contain')
    expect(ruleOf(whole)).toContain('color:var(--hcs-words)')
  })
})

describe('a picture kept at a place, whole over the viewport', () => {
  const whole = `${SCREEN_BAR_CLIP_UNDER} ${C}-cover ${C}-cover-within .${CLIP_CLASS}`
  const full = `${SCREEN_BAR_CLIP_UNDER} ${C}-cover[data-full] ${C}-cover-within .${CLIP_CLASS}`
  const PICTURE = '[data-kind="picture"]'

  it('the picture is never cropped: it lies whole in its press, over the viewport and over the whole surface', () => {
    const still = ruleOf(`${whole}${PICTURE} .${CLIP_CLASS}-still`)
    expect(still).toContain('object-fit:contain')
    expect(still).not.toMatch(/object-fit:cover/)
    expect(still).toContain('position:absolute;inset:0')
    expect(still).toContain('inline-size:100%;block-size:100%')
    // No size of its own caps it, and nothing hides it (the clip's own rule for a still put away still stands).
    expect(still).toContain('max-inline-size:none;max-block-size:none')
    expect(still).not.toMatch(/display:/)
    // Made larger the same rule holds: no rule for the full cover says otherwise of the picture itself.
    expect(rules.filter(one => one.of.includes('[data-full]') && one.of.includes(`${PICTURE} .${CLIP_CLASS}-still`))).toEqual([])
    expect(rules.filter(one => one.of.includes(PICTURE)).every(one => !/object-fit:cover/.test(one.says))).toBe(true)
    // The rule for a plain picture (a flat photograph) is as it was.
    expect(ruleOf(`${C}-cover-within>:not(.${CLIP_CLASS})`)).toContain('object-fit:contain')
  })

  it('the clip fills what the cover holds, and its press fills it with no shape, ground or corner of its own', () => {
    const root = ruleOf(`${whole}${PICTURE}`)
    expect(root).toContain('inline-size:100%;block-size:100%')
    // What takes it off has a column one press wide (found 2026-12-28: the video's wider one, sized for a length a picture does not have, left a picture 103 px wide at twice the text size).
    expect(root).toContain('grid-template-columns:minmax(0,1fr) var(--hcs-bar-press)')
    expect(root).not.toContain('var(--hcs-bar-side)')
    const play = ruleOf(`${whole}${PICTURE} .${CLIP_CLASS}-play`)
    for (const said of ['position:relative', 'inline-size:100%;block-size:100%', 'min-inline-size:0;min-block-size:0', 'padding:0', 'aspect-ratio:auto', 'border-radius:0', 'background:none']) expect(play, said).toContain(said)
    expect(play).not.toContain('--shape')
    // Over the whole surface it has the whole width.
    expect(ruleOf(`${full}${PICTURE}`)).toContain('grid-template-columns:minmax(0,1fr) auto')
    expect(ruleOf(`${full}${PICTURE} .${CLIP_CLASS}-play`)).toContain('grid-column:1/-1;grid-row:1')
  })

  it('its name is out of sight once an image shows, and read until then', () => {
    expect(ruleOf(`${whole}${PICTURE}[data-picture] .${CLIP_CLASS}-name`)).toContain('clip-path:inset(50%)')
    expect(rules.filter(one => selectors(one.of).includes(`${whole}${PICTURE} .${CLIP_CLASS}-name`))).toEqual([])
  })

  it('what takes it off, what it says and what puts it back stand where a video\'s do', () => {
    const off = ruleOf(`${whole}${PICTURE} .${CLIP_CLASS}-off`), video = ruleOf(`${whole}[data-kind="video"] .${CLIP_CLASS}-off`)
    expect(off).toBe(video)
    expect(ruleOf(`${full}${PICTURE} .${CLIP_CLASS}-off`)).toContain('grid-column:2')
    expect(ruleOf(`${whole}${PICTURE} .${CLIP_CLASS}-say`)).toContain('grid-column:1/-1')
    expect(ruleOf(`${whole}${PICTURE} .${CLIP_CLASS}-gone`)).toContain('grid-column:1/-1')
    // Taken off, it is no longer the whole of the room: what puts it back stands in the middle.
    const gone = ruleOf(`${whole}${PICTURE}[data-state="off"]`)
    expect(gone).toContain('margin:auto')
    expect(gone).toContain('inline-size:auto;block-size:auto')
    // The inks are the cover's own for any clip.
    expect(ruleOf(`${whole} .${CLIP_CLASS}-off`)).toContain('color:var(--hcs-plain)')
  })

  it('reads from the right where the language does: no rule for it names a side or is turned round', () => {
    const mine = rules.filter(one => one.of.includes(PICTURE))
    expect(mine.length).toBeGreaterThan(8)
    for (const one of mine) {
      expect(one.says, one.of).not.toMatch(/(^|;)\s*(left|right|top|bottom|width|height)\s*:/)
      expect(one.says, one.of).not.toMatch(/-(left|right|top|bottom)\b/)
      expect(one.of, one.of).not.toContain('[data-rtl]')
      expect(one.of.startsWith(`${SCREEN_BAR_CLIP_UNDER} ${C}-cover`), one.of).toBe(true)
    }
  })
})

describe('what the reviewers found (2026-12-27)', () => {
  const small = `${SCREEN_BAR_CLIP_UNDER} ${C}-bar ${C}-bar-item .${CLIP_CLASS}`
  const whole = `${SCREEN_BAR_CLIP_UNDER} ${C}-cover ${C}-cover-within .${CLIP_CLASS}`
  const full = `${SCREEN_BAR_CLIP_UNDER} ${C}-cover[data-full] ${C}-cover-within .${CLIP_CLASS}`
  /** How heavy a selector is beyond its ids: its classes, attributes and pseudo-classes, the way the cascade counts them. */
  const weight = (selector: string): number => (selector.replace(/:(is|not|where|has)\(/g, '(').match(/\.[A-Za-z]|\[|:[a-z]/g) ?? []).length

  it('a point\'s name never crowds out what is pressed: it is as wide at most as leaves one press in sight, and ends in "…" past that', () => {
    const where = ruleOf(`${C}-bar-where`)
    expect(where).toContain('max-inline-size:max(4rem,calc(100cqi - var(--hcs-m,1rem)*2 - var(--hcs-bar-press) - var(--hcs-bar-gap)*2))')
    for (const says of ['overflow:hidden', 'text-overflow:ellipsis', 'white-space:nowrap', 'flex:none']) expect(where, says).toContain(says)
    // The measure it is capped by is the bar's own width.
    expect(ruleOf(`${C}-bar`)).toContain('container-type:inline-size')
    // The hairline before a later name is drawn on the name itself, and from the right where reading starts there.
    expect(ruleOf(`${C}-bar-where:not(:first-child)`)).toContain('var(--hcs-hair)')
    expect(ruleOf(`${C}[data-rtl] ${C}-bar-where:not(:first-child)`)).toContain('background-position:100% 50%')
  })

  it('a clip taken off shows only what puts it back: the rule is heavier than the play press\'s own, which would keep a dead press in sight', () => {
    const off = `${small}[data-state="off"]>:not(.${CLIP_CLASS}-gone)`
    expect(ruleOf(off)).toBe('display:none')
    const play = `${small} .${CLIP_CLASS}-play`
    expect(ruleOf(play)).toContain('display:inline-flex')
    expect(weight(off)).toBeGreaterThan(weight(play))
    // The clips' own rule for it, which the play press's outweighed, is one lighter.
    expect(CLIPS_CSS).toContain(`.${CLIP_CLASS}[data-state="off"]>:not(.${CLIP_CLASS}-gone){display:none}`)
    // (The rules for a clip that is heard are for other states: none of them is "off".)
    expect(DATA.widens).not.toContain('off')
  })

  it('a picture\'s icon is its picture once that is there to see, and the kind\'s mark until then and where it never came: never a blank press', () => {
    // Found 2026-12-28: the mark was hidden as soon as an image element stood in the thumb, loaded or not, so a slow or broken picture left an empty press.
    expect(plain).toContain(`${C}-bar-thumb:empty,${C}-bar-thumb:not([data-shown]),${C}-bar-thumb[data-shown]:not(:empty)+svg{display:none}`)
    // Nothing else hides the mark of a press of the bar's own.
    expect(plain).not.toContain(`${C}-bar-thumb:not(:empty)+svg`)
  })

  it('a picture\'s icon is never taller than its press, so the line under the one in view stays clear of it at any text size', () => {
    // It stands from the press's top and is as tall as the press less the room the gilt line needs: the line (2 px, 4 px up) lies clear under it. Wider than tall, so more of the picture is told (found 2026-12-28: 32 px square said nothing, and the line crossed it).
    expect(plain).toContain(`${C}-bar-thumb{flex:none;align-self:flex-start;display:block;inline-size:var(--hcs-bar-thumb);block-size:calc(var(--hcs-bar-press) - .625rem);margin-block-start:.125rem;overflow:hidden;pointer-events:none}`)
    expect(DATA.sizes.thumb * 16).toBeGreaterThan(DATA.sizes.least - 0.625 * 16)
    // The picture's foot (2 + press - 10) is above the line's head (press - 6).
    expect(0.125 + -0.625).toBeLessThan(-0.375)
  })

  it('a row with more past its edge says so: a small gilt chevron in the margin at that end, which takes no press', () => {
    // Found 2026-12-28: at rest on a phone a picture lay past the right edge with nothing saying the row goes on.
    const end = `${C}-bar:has(>${C}-bar-row[data-more~="end"])::after`, start = `${C}-bar:has(>${C}-bar-row[data-more~="start"])::before`
    expect(plain).toContain(`${end},${start}{content:"";position:absolute;`)
    const says = plain.slice(plain.indexOf(`${end},${start}{`)).split('}')[0]!
    for (const said of ['pointer-events:none', 'background:var(--hcs-gilt)', 'clip-path:polygon(']) expect(says, said).toContain(said)
    // Read from the right it points the other way; and it is gone while the chooser is up.
    expect(plain).toContain(`${C}[data-rtl] ${end}{transform:rotate(180deg)}`)
    expect(plain).toContain(`${C}-bar[data-choosing]::before,${C}-bar[data-choosing]::after{display:none}`)
  })

  it('a video over the viewport is sized with what stands beside it counted in, and nothing of the clip\'s own sheet holds it larger', () => {
    const play = ruleOf(`${whole}[data-kind="video"] .${CLIP_CLASS}-play`)
    // The column beside it is as wide as its length and what takes it off need, and that is what is taken off the width.
    expect(plain).toContain('--hcs-bar-side:max(var(--hcs-bar-press),3rem)')
    expect(ruleOf(`${whole}[data-kind="video"]`)).toContain('grid-template-columns:auto var(--hcs-bar-side)')
    expect(play).toContain('block-size:min(calc(100cqb - 1rem),calc((100cqi - var(--hcs-bar-side) - .5rem)/(var(--shape,16/9))))')
    // The clip sheet's least sizes for a press (3rem each way) would outweigh the size worked out at large text.
    expect(play).toContain('min-block-size:0')
    expect(play).toContain('min-inline-size:0')
    expect(ruleOf(`${whole}[data-kind="video"] .${CLIP_CLASS}-time`)).toContain('min-block-size:0')
    expect(ruleOf(`${whole}[data-kind="video"] .${CLIP_CLASS}-off`)).toContain('inline-size:var(--hcs-bar-press);block-size:var(--hcs-bar-press)')
  })

  it('what the cover holds is never cut off above: it is in the middle by its own margins, which give way where there is no room', () => {
    const within = ruleOf(`${C}-cover-within`)
    expect(within).not.toMatch(/place-items|align-items|align-content/)
    expect(within).toContain('overflow:hidden auto')
    expect(ruleOf(`${C}-cover-within>*`)).toBe('margin:auto')
    // A clip's own sheet says `margin:0` with more weight than that: the clip is given its margins by a rule of its own, or it would be stretched over the whole cover with its line and its length far from the video (seen in Chromium, 2026-12-27).
    expect(ruleOf(whole)).toContain('margin:auto')
    expect(CLIPS_CSS).toMatch(/\.hc-journal-clip\{[^}]*margin:0/)
  })

  it('made larger the cover lies over the whole surface, above the page and the ways, its presses along its top', () => {
    const cover = ruleOf(`${C}-cover[data-full]`)
    expect(cover).toContain('inset:0')
    expect(cover).toContain('grid-template-rows:var(--hcs-bar-press) minmax(0,1fr)')
    // Over the viewport (3) and the ways (4); under the opened viewport and the sheet a clip is taken on.
    expect(Number(/z-index:(\d+)/.exec(cover)![1])).toBe(5)
    expect(ruleOf(`${C}-cover[data-full] ${C}-cover-within`)).toContain('grid-column:1/-1;grid-row:2')
    expect(ruleOf(`${C}-cover-grow`)).toMatch(/inline-size:var\(--hcs-bar-press\);block-size:var\(--hcs-bar-press\)/)
    // There a video has the whole width: its length and what takes it off stand under it.
    expect(ruleOf(`${full}[data-kind="video"] .${CLIP_CLASS}-play`)).toContain('calc(100cqi/(var(--shape,16/9)))')
    expect(ruleOf(`${full}[data-kind="video"] .${CLIP_CLASS}-time`)).toContain('grid-row:3')
    // Its line lies in the row between them, not over the clip's foot where the clips' sheet pins it.
    expect(ruleOf(`${full}[data-kind="video"] .${CLIP_CLASS}-line`)).toContain('position:static;grid-column:1/-1;grid-row:2')
  })

  it('on a low surface the bar lies in the strip, as high as the strip, wherever the screen puts it', () => {
    const beside = ruleOf(`${C}-bar[data-beside]`)
    expect(beside).toContain('inset-block:auto 0')
    expect(beside).toContain('block-size:var(--hcs-strip,var(--hcs-bar-press))')
    expect(beside).toContain('inset-inline:auto')
  })
})
