// celebration/celebration-welcome.ts
//
// THE WELCOME: what somebody who arrives is met with, before Chat and App.
// Both are drawn on one line of writing (celebration-line.ts).
//
//   THE STORY   a network's. Six steps to read, each the same line seen
//               another way: many voices, then one, then the next, the copies
//               a family keeps, somebody asking years on, and a line with
//               nothing on it yet. It begins by lamplight and comes into the
//               day the app is in, and ends on the people who are here.
//   THE COVER   one celebration's. Their picture or the first letter of their
//               name, and around it what people really wrote: each page a
//               voice on the line. A touch on the writing reads that page.
//
// Nobody has to read it: the way in stands at the foot from the first moment,
// a whole row wide. Where less motion is asked for, each step is simply there.
//
// The words are words on the page, read by anything that reads a page; the
// drawing behind them is hidden from it and adds nothing that is not said.
// It reads no hive and no host: what it shows is handed to it.

import { EVENING_LOOK, TYPE_FAMILY, lookVars, lookWith, type Look } from '../revolucionstyle.com/decor/look/journal-look.js'
import { initialOf, listedSays } from './celebration-list.js'
import { WrittenLine, drawLines, type LineClear, type LinePose, type LineVoice } from './celebration-line.js'
import type { CelebrationLook } from './celebration-document.js'
import { ensureWelcomeStyles } from './celebration-welcome-style.js'
import { say, sayCount } from './celebration-words.js'

const C = 'hc-cel-wel'

/** A way out of the welcome, at its foot. */
export interface WelcomeWay { readonly label: string; go(): void }
export interface WelcomePerson { readonly title: string; readonly says: string; go(): void }
export interface WelcomeVoice { readonly words: string; readonly by: string }

export interface Welcome {
  readonly element: HTMLElement
  dispose(): void
}

interface Base {
  readonly look: Pick<CelebrationLook, 'colours'> | null
  /** The ways on, the main one first. Each takes the welcome down itself. */
  readonly ways: readonly WelcomeWay[]
}
export interface StoryOptions extends Base {
  /** Everyone on the network. */
  readonly people: Promise<readonly WelcomePerson[]>
  /** See all of them. */
  readonly all: WelcomeWay
  /** How one is begun, in words, and where to go to do it. */
  readonly own: { readonly says: string; readonly lines: readonly WelcomeWay[] }
}
export interface CoverOptions extends Base {
  readonly title: string
  readonly words: string
  /** Their picture, as an address to show; '' where there is none. */
  readonly picture: Promise<string>
  readonly voices: Promise<readonly WelcomeVoice[]>
  /** Whether a page may be written here now. */
  readonly writes: boolean
  /** One more way, offered once there is a page to read. */
  readonly read?: WelcomeWay
}

// ── small things ────────────────────────────────────────────────────────────

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, part: string, text?: string): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag)
  if (part) node.className = `${C}-${part}`
  if (text !== undefined) node.textContent = text
  return node
}
const press = (part: string, text: string, act: () => void): HTMLButtonElement => {
  const button = el('button', part, text)
  button.type = 'button'
  button.addEventListener('click', event => { event.stopPropagation(); act() })
  return button
}
const clamp = (at: number): number => Math.min(1, Math.max(0, at))
const ease = (at: number): number => { const t = clamp(at); return t * t * (3 - 2 * t) }
const between = (a: number, b: number, t: number): number => a + (b - a) * t
const mixed = (a: string, b: string, t: number): string => {
  const at = (hex: string, i: number): number => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16)
  return `#${[0, 1, 2].map(i => Math.round(between(at(a, i), at(b, i), t)).toString(16).padStart(2, '0')).join('')}`
}
const isRtl = (): boolean => document.documentElement.dir === 'rtl'

/** Where the drawing is free to stand, and where the words are read. */
interface Stage { readonly w: number; readonly h: number; readonly wide: boolean; readonly cx: number; readonly cy: number; /** The free height. */ readonly free: number; readonly clear: LineClear }

interface Painter {
  /** What is to be drawn now; null while there is nothing to draw yet. */
  poses(stage: Stage, intro: number): { readonly poses: readonly LinePose[]; readonly day: number; readonly lit: number | null } | null
  /** The height the words take at the foot of a narrow page. */
  reading(): number
}

/** The stage both are drawn on: the two lights behind, the canvas, and the frames. */
function stageOf(root: HTMLElement, lamp: Look, day: Look, painter: Painter) {
  const dark = el('div', 'light'), light = el('div', 'light'), canvas = el('canvas', 'drawn')
  dark.setAttribute('style', lookVars(lamp)); light.setAttribute('style', lookVars(day))
  for (const node of [dark, light, canvas]) node.setAttribute('aria-hidden', 'true')
  root.prepend(dark, light, canvas)
  const ink = canvas.getContext?.('2d') ?? null
  const still = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const grain = Math.min(3, Math.max(1, globalThis.devicePixelRatio || 1))
  let line: WrittenLine | null = null, filled = false
  let w = 0, h = 0, up = true, frame = 0, began = 0, turned = 0, last = 0
  let stage: Stage | null = null

  const measure = (): void => {
    w = root.clientWidth; h = root.clientHeight
    canvas.width = Math.round(w * Math.min(grain, 2)); canvas.height = Math.round(h * Math.min(grain, 2))
  }
  const standing = (): Stage => {
    const wide = w >= 832, rtl = isRtl()
    if (wide) {
      const at = (x: number): { x: number; y: number } => ({ x: w * (rtl ? 1 - x : x), y: 0 })
      return { w, h, wide, cx: at(0.7).x, cy: h * 0.5, free: h, clear: { from: at(0.52), to: at(0.4) } }
    }
    const free = Math.max(h * 0.34, h - painter.reading())
    return { w, h, wide, cx: w / 2, cy: free * 0.5, free, clear: { from: { x: 0, y: free - 72 }, to: { x: 0, y: free - 6 } } }
  }
  const draw = (now: number): void => {
    if (!up) return
    frame = requestAnimationFrame(draw)
    if (!ink || !line || !w || !h) return
    // A little of it is written in each frame, always ahead of what is shown.
    if (!line.whole) line.work(still ? 400 : 9)
    if (!began && (filled || line.whole)) began = now
    const passed = Math.min(64, now - (last || now))
    last = now
    if (!still) turned += passed * 0.0000045 * (isRtl() ? -1 : 1) * Math.PI
    stage = standing()
    const asked = painter.poses(stage, still ? 1 : began ? clamp((now - began) / 5200) : 0)
    if (!asked) return
    const { poses, day: at, lit } = asked
    // The day comes outward from the writing, as a lamp is carried in, and never as one grey over everything.
    const reach = Math.hypot(w, h) * 0.52, edge = reach * 0.7, out = at * (Math.hypot(w, h) + edge), main = poses[0]!
    light.style.opacity = at > 0 ? '1' : '0'
    const mask = at > 0 && at < 1 ? `radial-gradient(circle at ${main.x}px ${main.y}px,#000 ${out - edge}px,transparent ${out}px)` : ''
    if (light.style.maskImage !== mask) light.style.maskImage = mask
    drawLines(ink, { w, h, grain: Math.min(grain, 2) }, line, poses, turned, {
      reach,
      at(far) {
        const lit = at >= 1 ? 1 : clamp((out - far * reach) / edge)
        // Warm near the middle, quiet far from it.
        return far < 0.4 ? mixed(mixed(lamp.gilt, day.gilt, lit), mixed(lamp.inkLoud, day.inkPlain, lit), far / 0.4) : mixed(mixed(lamp.inkLoud, day.inkPlain, lit), mixed(lamp.inkQuiet, day.inkQuiet, lit), (far - 0.4) / 0.6)
      },
      pen: mixed(lamp.accentFill, day.accentFill, at),
    }, stage.clear, lit)
  }
  const sized = globalThis.ResizeObserver ? new ResizeObserver(measure) : null
  sized?.observe(root)
  queueMicrotask(() => { if (up) { measure(); if (ink) frame = requestAnimationFrame(draw) } })

  return {
    still,
    get stage(): Stage | null { return stage },
    get line(): WrittenLine | null { return line },
    get turned(): number { return turned },
    write(voices: readonly LineVoice[], inner: number, fill: boolean): void {
      if (!ink || !up) return
      line?.drop()
      // The picture of the line is as large as it is ever shown whole, and no larger.
      const outer = Math.min(700, Math.max(400, Math.hypot(root.clientWidth || 400, root.clientHeight || 700) * 0.5))
      filled = fill; began = 0
      line = new WrittenLine({ voices, inner, outer, fill, rtl: isRtl(), family: TYPE_FAMILY.serif, grain: Math.min(Math.max(2, grain * 1.25), 1300 / outer) })
    },
    drop(): void { up = false; cancelAnimationFrame(frame); sized?.disconnect(); line?.drop(); line = null },
  }
}

const footOf = (ways: readonly WelcomeWay[]): HTMLElement => {
  const foot = el('div', 'foot')
  ways.forEach((way, at) => {
    const one = press('way', way.label, () => way.go())
    if (!at) one.dataset['main'] = ''
    foot.append(one)
  })
  return foot
}

// ── the story ───────────────────────────────────────────────────────────────

/** How the line stands at each step: the whole, and up to two copies beside it. `x`, `y`: parts of the free room, from its middle. */
interface Step { readonly at: readonly { readonly x: number; readonly y: number; readonly s: number; readonly a: number; readonly w: number; readonly b: number }[]; readonly day: 0 | 1 }

/** Most of one voice, which is how much is written where only one is. */
const steps = (first: number, wide: boolean): readonly Step[] => {
  const gone = (x = 0, y = 0) => ({ x, y, s: 0.16, a: 0, w: 1, b: 0 })
  const far = wide ? 0.27 : 0.2
  return [
    { day: 0, at: [{ x: 0, y: 0, s: 1, a: 1, w: 1, b: 0 }, gone(), gone()] },
    { day: 0, at: [{ x: 0, y: 0, s: wide ? 2 : 1.75, a: 1, w: first, b: 0.28 }, gone(), gone()] },
    { day: 0, at: [{ x: 0, y: 0, s: 1, a: 1, w: 0.62, b: 0.3 }, gone(), gone()] },
    { day: 1, at: [{ x: -0.2, y: -0.2, s: far, a: 1, w: 1, b: 0 }, { x: 0.25, y: -0.04, s: far, a: 1, w: 1, b: 0 }, { x: -0.1, y: 0.24, s: far, a: 1, w: 1, b: 0 }] },
    { day: 1, at: [{ x: -0.14, y: wide ? -0.16 : -0.2, s: wide ? 0.58 : 0.38, a: 0.62, w: 1, b: 0 }, { x: wide ? 0.24 : 0.22, y: wide ? 0.28 : 0.26, s: wide ? 1.15 : 0.95, a: 1, w: first, b: 0 }, gone()] },
    { day: 1, at: [{ x: 0, y: 0, s: wide ? 1.7 : 1.3, a: 1, w: 0, b: 0.5 }, gone(0.2, 0.2), gone()] },
    { day: 1, at: [{ x: 0, y: wide ? 0 : -0.02, s: wide ? 0.5 : 0.34, a: 1, w: 1, b: 0 }, gone(), gone()] },
  ]
}

/** The steps, by the key their words go under. */
const STORY = ['open', 'first', 'others', 'kept', 'asked', 'own', 'who'] as const
/** The most people named before all of them are. */
const NAMED = 5

export function celebrationStory(o: StoryOptions): Welcome {
  ensureWelcomeStyles(document)
  const day = lookWith(o.look?.colours), lamp = lookWith(EVENING_LOOK)
  const root = el('section', 'root')
  root.setAttribute('aria-label', say('celebration.story.again'))
  const scroll = el('div', 'scroll')
  scroll.tabIndex = 0
  const sections: HTMLElement[] = [], copies: HTMLElement[] = []
  for (const [at, name] of STORY.entries()) {
    const section = el('section', 'step'), copy = el('div', 'copy')
    section.setAttribute('style', lookVars(at < 3 ? lamp : day))
    copy.append(el(at ? 'h2' : 'h1', 'title', say(`celebration.story.${name}`)))
    if (name !== 'who') copy.append(el('p', 'words', say(`celebration.story.${name}.words`)))
    section.append(copy); scroll.append(section)
    sections.push(section); copies.push(copy)
  }
  const go = (at: number): void => scroll.scrollTo({ top: sections[at]!.offsetTop, behavior: stage.still ? 'auto' : 'smooth' })
  copies[0]!.append(press('on', say('celebration.story.on'), () => go(1)))

  // How one is begun is told where it is asked.
  const own = copies[5]!
  const how = press('on', say('celebration.story.own.how'), () => {
    how.remove()
    own.append(el('p', 'words', o.own.says), ...o.own.lines.map(line => press('line', line.label, () => line.go())))
  })
  own.append(how)

  const foot = footOf(o.ways)
  root.append(scroll, foot)
  const where = (): number => {
    const high = scroll.clientHeight
    return high ? Math.min(STORY.length - 1, Math.max(0, scroll.scrollTop / high)) : 0
  }
  let heights: number[] = []
  const reading = (at: number): number => (heights[at] ?? 0) + foot.offsetHeight + 24
  const stage = stageOf(root, lamp, day, {
    reading: () => {
      heights = copies.map(copy => copy.offsetHeight)
      const at = where(), low = Math.floor(at)
      return between(reading(low), reading(Math.min(low + 1, STORY.length - 1)), ease(at - low))
    },
    poses(stand, intro) {
      const line = stage.line, first = line?.voices[0]
      if (!line || !first) return null
      const all = steps(line.along(first.to) / line.along(line.whole ? line.written : line.end), stand.wide)
      let at = where()
      if (stage.still) at = Math.round(at)
      const low = Math.floor(at), high = Math.min(low + 1, all.length - 1), t = ease(at - low)
      const a = all[low]!, b = all[high]!
      const room = { x: stand.wide ? stand.w * 0.52 : stand.w, y: stand.free }
      // The first time it is seen it is being written.
      const begun = 1 - (1 - intro) ** 2.2
      return {
        lit: null,
        day: ease((at - 2.2) / 0.6),
        poses: a.at.map((one, i): LinePose => {
          const two = b.at[i]!
          return {
            x: stand.cx + between(one.x, two.x, t) * room.x * (isRtl() ? -1 : 1), y: stand.cy + between(one.y, two.y, t) * room.y,
            scale: Math.exp(between(Math.log(one.s), Math.log(two.s), t)), alpha: between(one.a, two.a, t),
            written: between(one.w, two.w, t) * (low === 0 && !i ? begun : 1), bare: between(one.b, two.b, t),
          }
        }),
      }
    },
  })
  stage.write(say('celebration.story.voices').split('\n').filter(Boolean).map(words => ({ words })), 22, true)

  // The words of a step give way before those of the next are read, and the foot wears the light it stands in.
  const told = (): void => {
    const at = where()
    sections.forEach((section, i) => {
      const off = Math.abs(at - i)
      copies[i]!.style.opacity = String(1 - ease((off - 0.18) / 0.3))
      section.toggleAttribute('data-now', off < 0.5)
    })
    foot.setAttribute('style', lookVars(at < 2.5 ? lamp : day))
  }
  scroll.addEventListener('scroll', told, { passive: true })
  // A step reached by a key is a step shown.
  scroll.addEventListener('focusin', event => {
    const at = sections.findIndex(one => one.contains(event.target as Node))
    if (at >= 0 && Math.abs(where() - at) > 0.5) go(at)
  })
  told()

  let up = true
  void o.people.catch((): readonly WelcomePerson[] => []).then(people => {
    if (!up) return
    const list = el('ul', 'people')
    for (const one of people.slice(0, NAMED)) {
      const item = el('li', ''), row = press('person', '', () => one.go())
      row.append(el('b', '', one.title))
      if (one.says) row.append(el('small', '', listedSays(one.says)))
      item.append(row); list.append(item)
    }
    copies[6]!.append(...(people.length ? [list] : [el('p', 'words', say('celebration.network.none'))]), ...(people.length > NAMED ? [press('on', o.all.label, () => o.all.go())] : []))
  })
  return { element: root, dispose() { up = false; stage.drop(); root.remove() } }
}

// ── the cover ───────────────────────────────────────────────────────────────

/** The most of one page that goes on the line, and the most pages. */
const VOICE_MOST = 240, VOICES_MOST = 60
/** From the middle to where the writing starts: what stands there is their picture. */
const INNER = 78

const cut = (text: string): string => {
  const flat = text.replace(/\s+/g, ' ').trim(), all = [...flat]
  return all.length > VOICE_MOST ? `${all.slice(0, VOICE_MOST).join('').trimEnd()}\u2026` : flat
}

export function celebrationCover(o: CoverOptions): Welcome {
  ensureWelcomeStyles(document)
  const day = lookWith(o.look?.colours)
  const root = el('section', 'root')
  root.setAttribute('style', lookVars(day))
  root.setAttribute('aria-label', o.title)
  const scroll = el('div', 'scroll'), section = el('section', 'step'), copy = el('div', 'copy')
  section.dataset['now'] = ''
  const who = el('div', 'who'), read = el('div', 'read')
  who.append(el('h1', 'title', o.title))
  for (const text of o.words.split('\n').filter(one => one.trim()).slice(0, 4)) who.append(el('p', 'words', text.trim()))
  const many = el('p', 'many')
  who.append(many)
  read.hidden = true
  read.setAttribute('aria-live', 'polite')
  copy.append(who, read); section.append(copy); scroll.append(section)
  const face = el('div', 'face', initialOf(o.title))
  face.setAttribute('aria-hidden', 'true')
  const foot = footOf(o.ways)
  root.append(scroll, face, foot)

  let voices: readonly WelcomeVoice[] = [], lit: number | null = null, up = true, tall = 0
  const sized = (stand: Stage): number => stand.wide ? 1.15 : Math.min(1, Math.max(0.72, stand.free / 400))
  const stage = stageOf(root, day, day, {
    // A page that is read stands where the cover's words did, so the writing it was chosen from stays put.
    reading: () => {
      if (!who.hidden) { tall = who.offsetHeight; read.style.height = `${tall}px` }
      return tall + foot.offsetHeight + 24
    },
    poses(stand, intro) {
      const line = stage.line
      if (!line) return null
      const scale = sized(stand)
      face.style.transform = `translate(-50%,-50%) translate(${stand.cx}px,${stand.cy}px) scale(${scale})`
      face.style.opacity = '1'
      return { lit, day: 1, poses: [{ x: stand.cx, y: stand.cy, scale, alpha: 1, written: 1 - (1 - intro) ** 2.2, bare: 0.38 * ease(intro * 3) }] }
    },
  })

  const show = (at: number | null): void => {
    lit = at
    const one = at === null ? undefined : voices[at]
    who.hidden = !!one; read.hidden = !one
    if (one) {
      const quote = el('blockquote', '', one.words)
      read.replaceChildren(quote, ...(one.by ? [el('p', 'by', one.by)] : []))
      read.scrollTop = 0
    }
  }
  // A touch on the writing reads that page; anywhere else, it is the cover again.
  section.addEventListener('click', event => {
    const line = stage.line, stand = stage.stage
    if (!line || !stand || copy.contains(event.target as Node)) return
    const at = root.getBoundingClientRect(), scale = sized(stand)
    const x = (event.clientX - at.left - stand.cx) / scale, y = (event.clientY - at.top - stand.cy) / scale
    const cos = Math.cos(-stage.turned), sin = Math.sin(-stage.turned)
    const hit = line.hit(x * cos - y * sin, x * sin + y * cos)
    show(hit === lit ? null : hit)
  })

  void o.picture.catch(() => '').then(src => {
    if (!up || !src) return
    const picture = document.createElement('img')
    picture.alt = ''
    picture.onload = () => { if (up) { face.replaceChildren(picture); face.dataset['picture'] = '' } }
    picture.src = src
  })
  void o.voices.catch((): readonly WelcomeVoice[] => []).then(all => {
    if (!up) return
    voices = all.slice(0, VOICES_MOST)
    many.textContent = all.length ? sayCount('celebration.cover.pages', all.length) : o.writes ? say('celebration.cover.none') : ''
    if (all.length) {
      who.append(el('p', 'hint', say('celebration.cover.touch')))
      if (o.read) foot.append(press('way', o.read.label, () => o.read!.go()))
    }
    stage.write(voices.map(one => ({ words: cut(one.words), by: one.by })), INNER, false)
  })
  return { element: root, dispose() { up = false; stage.drop(); root.remove() } }
}
