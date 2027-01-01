// @vitest-environment jsdom
//
// THE BAR UNDER THE TIMELINE, on a page: what the row holds and in what
// elements, what each is called, whose press each is, what stays while it
// plays, where the keys go, how a thing is brought into sight, the marks a
// tick wears, what the plus unfolds, and what covers the viewport.
import { afterEach, describe, expect, it, vi } from 'vitest'
import DATA from './screen-bar.json'
import type { ScreenBarItem } from './screen-bar-items.js'
import { ScreenBar, drawBarMarks, drawBarSeated, openBarChoose, openBarCover, type ScreenBarAsk } from './screen-bar.js'

const C = 'hc-journal-screen'
const CLIP = 'hc-journal-clip'

/** Says the word asked for and what it was filled with, so a name can be read back. */
const say = (word: string, params?: Readonly<Record<string, string | number>>): string =>
  params ? `${word}(${Object.entries(params).map(([name, value]) => `${name}=${value}`).join(';')})` : word
const pointSaid = (id: string): string => `<${id}>`

const note = (point: string | null, text = 'First words'): ScreenBarItem =>
  ({ key: `${point ?? ''}/note`, kind: 'note', point, at: point === null ? null : 0.5, text, go: point === null ? 'words' : `third/${point}` })
const clipItem = (kind: string, point: string | null, signature: string): ScreenBarItem =>
  ({ key: `${point ?? ''}/${signature}`, kind, point, at: point === null ? null : 0.5, signature })
/** One thing a point tells: a line of its block, with its title and its answers. */
const toldItem = (point: string, thing: string, title: string, answers: string[]): ScreenBarItem =>
  ({ key: `${point}/${DATA.tells.rows}/${thing}`, kind: DATA.tells.rows, point, at: 0.5, thing, title, answers, go: `third/${point}/${thing}` })

/** A clip's own element, as clips-shown.ts makes one: its root with its state, its play press, its own clicks. */
function clipNode(state = 'idle'): HTMLElement {
  const root = document.createElement('span')
  root.className = CLIP
  root.setAttribute('data-kind', 'voice')
  root.setAttribute('data-state', state)
  root.addEventListener('click', event => event.stopPropagation())
  const play = document.createElement('button')
  play.type = 'button'
  play.className = `${CLIP}-play`
  root.append(play)
  return root
}

let bar: ScreenBar | null = null
afterEach(() => { bar?.drop(); bar = null; document.body.replaceChildren(); vi.restoreAllMocks() })

function stand(more: Partial<ScreenBarAsk> = {}) {
  const pressed: { key: string; by: HTMLElement }[] = []
  const clips = new Map<string, HTMLElement>()
  const said: string[] = []
  const ask: ScreenBarAsk = {
    say: (word, params) => { said.push(word); return say(word, params) },
    pointSaid,
    clip: signature => {
      let node = clips.get(signature)
      if (!node) clips.set(signature, node = clipNode())
      return node
    },
    pressed: (item, by) => { pressed.push({ key: item.key, by }) },
    ...more,
  }
  bar = new ScreenBar(ask)
  document.body.append(bar.node)
  const row = bar.node.querySelector<HTMLElement>(`.${C}-bar-row`)!
  const shown = (): string[] => [...row.children].map(one => one.getAttribute('data-key') ?? `where:${one.textContent}`)
  const el = (key: string): HTMLElement => row.querySelector<HTMLElement>(`[data-key="${key}"]`)!
  return { bar, row, pressed, clips, said, shown, el }
}

const key = (target: Element, name: string, more: KeyboardEventInit = {}): KeyboardEvent => {
  const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...more })
  target.dispatchEvent(event)
  return event
}

describe('the bar', () => {
  it('is one kept node, a toolbar, with one row in it', () => {
    const { bar, row } = stand()
    expect(bar.node.className).toBe(`${C}-bar`)
    expect(bar.node.tagName).toBe('DIV')
    expect(bar.node.getAttribute('role')).toBe('toolbar')
    expect([...bar.node.children]).toEqual([row])
    const node = bar.node
    bar.lay([note('min-25')], 'min-25', false)
    bar.lay([], null, true)
    expect(bar.node).toBe(node)
  })

  it('is called by what it holds and where: the point in view, or the whole smoke at rest', () => {
    const { bar } = stand()
    bar.lay([note('min-25')], 'min-25', false)
    expect(bar.node.getAttribute('aria-label')).toBe('barCalled(where=<min-25>)')
    expect(bar.node.hasAttribute('data-rest')).toBe(false)
    bar.lay([note(null), note('min-25')], null, true)
    expect(bar.node.getAttribute('aria-label')).toBe('barCalled(where=whole)')
    expect(bar.node.hasAttribute('data-rest')).toBe(true)
    // Near a point that is not in view yet: it is that point's things the row holds.
    bar.lay([note('min-25')], null, false)
    expect(bar.node.getAttribute('aria-label')).toBe('barCalled(where=<min-25>)')
  })

  it('handed a point in two runs, what it keeps and further on what it tells, each has the point\'s name before it, and every item is there once', () => {
    // (The screen hands nothing told at rest: screen-bar-items.ts `screenBarAtRest`. The row lays whatever it is handed, and two runs of one point never share a name's element.)
    const { bar, row, shown, el } = stand()
    const kept = [note(null), note('min-25'), clipItem('picture', 'min-90', 'p-1')]
    const told = [toldItem('min-10', 'burn', 'Burn', ['Even']), toldItem('min-25', 'burn', 'Burn', ['Wavy']), toldItem('min-25', 'draw', 'Draw', ['Easy'])]
    bar.lay([...kept, ...told], null, true)
    expect(shown()).toEqual([
      '/note', 'where:<min-25>', 'min-25/note', 'where:<min-90>', 'min-90/p-1',
      'where:<min-10>', `min-10/${DATA.tells.rows}/burn`, 'where:<min-25>', `min-25/${DATA.tells.rows}/burn`, `min-25/${DATA.tells.rows}/draw`,
    ])
    // Two names for 25 min, two elements: neither run is left without its own.
    const names = [...row.querySelectorAll<HTMLElement>(`.${C}-bar-where`)].filter(one => one.textContent === '<min-25>')
    expect(names).toHaveLength(2)
    expect(names[0]).not.toBe(names[1])
    expect(names[0]!.nextElementSibling).toBe(el('min-25/note'))
    expect(names[1]!.nextElementSibling).toBe(el(`min-25/${DATA.tells.rows}/burn`))
    // Laid again the same, nothing changed and every node is the one it was.
    const before = [...row.children]
    expect(bar.lay([...kept, ...told], null, true)).toBe(false)
    expect([...row.children]).toEqual(before)
    // At the place the point's run is whole again, under one name, the very items they were.
    const press = el(`min-25/${DATA.tells.rows}/draw`)
    bar.lay([toldItem('min-10', 'burn', 'Burn', ['Even']), note('min-25'), told[1]!, told[2]!], 'min-25', false)
    expect(shown()).toEqual(['where:<min-10>', `min-10/${DATA.tells.rows}/burn`, 'where:<min-25>', 'min-25/note', `min-25/${DATA.tells.rows}/burn`, `min-25/${DATA.tells.rows}/draw`])
    expect(el(`min-25/${DATA.tells.rows}/draw`)).toBe(press)
  })
})

describe('laying what is in range', () => {
  it('keeps the very element for the same item, and says whether anything changed', () => {
    const { bar, el, shown } = stand()
    const a = note('min-25'), b = clipItem('video', 'min-25', 'v-1'), c = clipItem('voice', 'min-25', 'a-1')
    expect(bar.lay([a, b], 'min-25', false)).toBe(true)
    const first = el(a.key), second = el(b.key)
    // The same again: nothing changed, nothing touched.
    expect(bar.lay([a, b], 'min-25', false)).toBe(false)
    expect(bar.lay([{ ...a }, { ...b }], 'min-25', false)).toBe(false)
    expect(el(a.key)).toBe(first)
    // One more comes into range: the two that stay are the elements they were.
    expect(bar.lay([a, c, b], 'min-25', false)).toBe(true)
    expect(shown()).toEqual([a.key, c.key, b.key])
    expect(el(a.key)).toBe(first)
    expect(el(b.key)).toBe(second)
    // One leaves: it is gone, and the others are still themselves.
    expect(bar.lay([b], 'min-25', false)).toBe(true)
    expect(shown()).toEqual([b.key])
    expect(el(b.key)).toBe(second)
    // Empty, and filled again.
    expect(bar.lay([], null, false)).toBe(true)
    expect(shown()).toEqual([])
    expect(bar.lay([], null, false)).toBe(false)
  })

  it('an element that keeps its place is not taken out and put back', () => {
    const { bar, row, el } = stand()
    const a = note('min-25'), b = clipItem('video', 'min-25', 'v-1')
    bar.lay([a, b], 'min-25', false)
    const kept = el(b.key)
    const removed = vi.spyOn(kept, 'remove')
    const moved = vi.spyOn(row, 'insertBefore')
    bar.lay([a, b, clipItem('video', 'min-25', 'v-2')], 'min-25', false)
    expect(removed).not.toHaveBeenCalled()
    expect(moved.mock.calls.every(([node]) => node !== kept)).toBe(true)
  })

  it('what belongs to the point in view wears the mark, and nothing else does', () => {
    const { bar, el } = stand()
    const here = note('min-25'), there = note('halfway')
    bar.lay([here, there], 'min-25', false)
    expect(el(here.key).hasAttribute('data-on')).toBe(true)
    expect(el(there.key).hasAttribute('data-on')).toBe(false)
    expect(bar.lay([here, there], 'halfway', false)).toBe(true)
    expect(el(here.key).hasAttribute('data-on')).toBe(false)
    expect(el(there.key).hasAttribute('data-on')).toBe(true)
    bar.lay([note(null), here, there], null, true)
    expect([...document.querySelectorAll('[data-on]')]).toEqual([])
  })

  it('a point\'s name stands before what it holds only where the row holds more than one point\'s', () => {
    const { bar, shown, row } = stand()
    bar.lay([note('min-25'), clipItem('video', 'min-25', 'v-1')], 'min-25', false)
    expect(shown()).toEqual(['min-25/note', 'min-25/v-1'])
    bar.lay([note(null), note('min-25'), clipItem('video', 'min-25', 'v-1'), note('halfway')], null, true)
    // At rest the whole smoke's own lead the row unnamed: the row starts with what is pressed, never with a line of words.
    expect(shown()).toEqual(['/note', 'where:<min-25>', 'min-25/note', 'min-25/v-1', 'where:<halfway>', 'halfway/note'])
    expect(row.firstElementChild!.matches('button')).toBe(true)
    const names = [...row.querySelectorAll<HTMLElement>(`.${C}-bar-where`)]
    expect(names.every(one => one.tagName === 'SPAN' && one.getAttribute('aria-hidden') === 'true')).toBe(true)
    // The same name is the same element when the row is laid again.
    bar.lay([note(null), note('min-25'), note('halfway')], null, true)
    expect([...row.querySelectorAll(`.${C}-bar-where`)]).toEqual(names)
  })
})

describe('what an item is', () => {
  it('a note, a video, a picture and a clip not read yet are presses of the bar\'s own, each with its kind\'s mark', () => {
    const { bar, el } = stand()
    const items = [note('min-25'), clipItem('video', 'min-25', 'v-1'), clipItem(DATA.unread, 'min-25', 'u-1')]
    bar.lay(items, 'min-25', false)
    for (const item of items) {
      const node = el(item.key)
      expect(node.tagName, item.key).toBe('BUTTON')
      expect(node.className, item.key).toBe(`${C}-bar-item`)
      expect(node.getAttribute('type'), item.key).toBe('button')
      expect(node.getAttribute('data-kind'), item.key).toBe(item.kind)
      const svg = node.querySelector('svg')!
      expect(svg.getAttribute('viewBox')).toBe('0 0 20 20')
      expect(svg.getAttribute('aria-hidden')).toBe('true')
      expect(svg.querySelector('path')!.getAttribute('d'), item.key).toBe((DATA.kinds as Record<string, { glyph: string }>)[item.kind]!.glyph)
    }
  })

  it('a press on one tells whoever holds the bar which, and by what', () => {
    const { bar, el, pressed } = stand()
    const outside = vi.fn()
    document.body.addEventListener('click', outside)
    const a = note('min-25'), b = clipItem('video', 'min-25', 'v-1')
    bar.lay([a, b], 'min-25', false)
    el(b.key).click()
    el(a.key).click()
    expect(pressed.map(one => one.key)).toEqual([b.key, a.key])
    expect(pressed[0]!.by).toBe(el(b.key))
    // The press is the bar's: the page under it never hears it.
    expect(outside).not.toHaveBeenCalled()
    document.body.removeEventListener('click', outside)
  })

  it('a thing a point tells is a press of the bar\'s own wearing its thing\'s glyph; one the json does not name wears its kind\'s', () => {
    const { bar, el, pressed } = stand()
    const burn = toldItem('min-25', 'burn', 'Burn', ['A little wavy']), other = toldItem('min-25', 'pairing-of', 'Pairing', ['Rum'])
    bar.lay([burn, other], 'min-25', false)
    for (const item of [burn, other]) {
      const node = el(item.key)
      expect([node.tagName, node.className, node.getAttribute('type')], item.key).toEqual(['BUTTON', `${C}-bar-item`, 'button'])
      expect([node.getAttribute('data-kind'), node.getAttribute('data-opens')], item.key).toEqual([DATA.tells.rows, 'words'])
      // One mark, no length and no picture.
      expect(node.querySelectorAll('svg'), item.key).toHaveLength(1)
      expect(node.querySelector(`.${C}-bar-time,.${C}-bar-thumb`), item.key).toBeNull()
      expect(node.querySelector('svg')!.getAttribute('viewBox')).toBe('0 0 20 20')
    }
    // A thing with a picture of its own is that picture and nothing else: no word is in it.
    expect([el(burn.key).childElementCount, el(burn.key).textContent]).toEqual([1, ''])
    const kinds = DATA.kinds as Record<string, { glyph: string }>
    expect(el(burn.key).querySelector('path')!.getAttribute('d')).toBe(DATA.things.burn.glyph)
    expect(DATA.things.burn.glyph).not.toBe(kinds[DATA.tells.rows]!.glyph)
    expect(el(other.key).querySelector('path')!.getAttribute('d')).toBe(kinds[DATA.tells.rows]!.glyph)
    el(burn.key).click()
    expect(pressed).toEqual([{ key: burn.key, by: el(burn.key) }])
  })

  it('things the json draws no picture for wear one mark and are told apart by their own titles, written beside it', () => {
    // (Found 2026-12-29: two of them at one point were two presses no eye could tell apart, and nothing showed their names.)
    const { bar, el } = stand()
    const pairing = toldItem('min-25', 'pairing-of', 'Pairing', ['Rum']), aroma = toldItem('min-25', 'aroma-of', 'Aroma', ['Sweet']), bare = toldItem('min-25', 'other-of', '', ['Yes'])
    bar.lay([pairing, aroma, bare], 'min-25', false)
    const drawnAs = (key: string): string | null => el(key).querySelector('path')!.getAttribute('d')
    expect(drawnAs(pairing.key)).toBe(drawnAs(aroma.key))
    const said = (key: string): HTMLElement | null => el(key).querySelector<HTMLElement>(`.${C}-bar-said`)
    expect([said(pairing.key)!.textContent, said(aroma.key)!.textContent]).toEqual(['Pairing', 'Aroma'])
    for (const one of [said(pairing.key)!, said(aroma.key)!]) {
      // After the mark; seen, and not said a second time (the press's own name says the title); its own direction.
      expect([one.tagName, one.previousElementSibling?.tagName.toLowerCase(), one.getAttribute('aria-hidden'), one.getAttribute('dir')]).toEqual(['SPAN', 'svg', 'true', 'auto'])
    }
    expect(el(pairing.key).getAttribute('aria-label')).toBe('barHolds(where=barItem(what=Pairing;where=<min-25>);what=Rum)')
    // One with no title has nothing to write: its mark alone.
    expect([said(bare.key), el(bare.key).childElementCount]).toEqual([null, 1])
    // A title that changes is written again on the very element.
    const node = el(pairing.key)
    expect(bar.lay([{ ...pairing, title: 'Paired with' }, aroma, bare], 'min-25', false)).toBe(true)
    expect([el(pairing.key), said(pairing.key)!.textContent]).toEqual([node, 'Paired with'])
    // Nothing kept, and no thing the json draws, has such a word.
    bar.lay([note('min-25'), clipItem('video', 'min-25', 'v-1'), toldItem('min-25', 'burn', 'Burn', ['Even'])], 'min-25', false)
    expect(bar.node.querySelector(`.${C}-bar-said`)).toBeNull()
  })

  it('a press tells the item as it is now, on the element it always was', () => {
    const seen: ScreenBarItem[] = []
    const { bar, el } = stand({ pressed: item => { seen.push(item) } })
    bar.lay([note('min-25', 'First')], 'min-25', false)
    const node = el('min-25/note')
    bar.lay([note('min-25', 'Second')], 'min-25', false)
    expect(el('min-25/note')).toBe(node)
    node.click()
    expect(seen.map(one => one.text)).toEqual(['Second'])
  })

  it('a kind that plays is the clip\'s own element in a holder, and its press is the clip\'s, never the bar\'s', () => {
    const { bar, el, clips, pressed } = stand()
    const item = clipItem('voice', 'min-25', 'a-1')
    bar.lay([item], 'min-25', false)
    const holder = el(item.key)
    expect(holder.tagName).toBe('SPAN')
    expect(holder.className).toBe(`${C}-bar-item`)
    expect(holder.getAttribute('data-kind')).toBe('voice')
    expect(holder.getAttribute('data-opens')).toBe('plays')
    const own = clips.get('a-1')!
    expect(holder.contains(own)).toBe(true)
    expect(own.matches(`span.${CLIP}[data-kind="voice"][data-state]`)).toBe(true)
    // The kind's own mark stands before it.
    expect(holder.firstElementChild!.tagName.toLowerCase()).toBe('svg')
    own.querySelector('button')!.click()
    holder.click()
    expect(pressed).toEqual([])
    // The same clip, the same element, when the row is laid again.
    bar.lay([item, note('min-25')], 'min-25', false)
    expect(el(item.key)).toBe(holder)
    expect(holder.contains(own)).toBe(true)
    expect(bar.item(item.key)).toBe(own.querySelector('button'))
  })

  it('a clip not read yet becomes a video on the same element, and a voice note with the same key', () => {
    const { bar, el } = stand()
    const key = 'min-25/c-1'
    bar.lay([clipItem(DATA.unread, 'min-25', 'c-1')], 'min-25', false)
    const unread = el(key)
    expect(unread.getAttribute('data-kind')).toBe(DATA.unread)
    expect(bar.lay([clipItem('video', 'min-25', 'c-1')], 'min-25', false)).toBe(true)
    expect(el(key)).toBe(unread)
    expect(unread.getAttribute('data-kind')).toBe('video')
    expect(unread.querySelector('path')!.getAttribute('d')).toBe(DATA.kinds.video.glyph)
    // A voice note plays where it lies: the clip's own element takes the place, under the same key.
    expect(bar.lay([clipItem('voice', 'min-25', 'c-1')], 'min-25', false)).toBe(true)
    expect(el(key).tagName).toBe('SPAN')
    expect(el(key).querySelector(`.${CLIP}`)).not.toBeNull()
    expect(document.querySelectorAll(`[data-key="${key}"]`)).toHaveLength(1)
  })

  it('a clip whose element is not there yet is asked for again, and the row says it changed when it comes', () => {
    let there: HTMLElement | undefined
    const { bar, el } = stand({ clip: () => there })
    const item = clipItem('voice', 'min-25', 'a-1')
    bar.lay([item], 'min-25', false)
    expect(el(item.key).querySelector(`.${CLIP}`)).toBeNull()
    expect(bar.item(item.key)).toBeNull()
    expect(bar.lay([item], 'min-25', false)).toBe(false)
    there = clipNode()
    expect(bar.lay([item], 'min-25', false)).toBe(true)
    expect(el(item.key).contains(there)).toBe(true)
    expect(bar.lay([item], 'min-25', false)).toBe(false)
  })

  it('a video says its length once that is known, read the same way everywhere', () => {
    let known: { kind: string; seconds?: number } | undefined
    const { bar, el } = stand({ clipSaid: () => known })
    const item = clipItem('video', 'min-25', 'v-1')
    bar.lay([item], 'min-25', false)
    expect(el(item.key).querySelector(`.${C}-bar-time`)).toBeNull()
    known = { kind: 'video', seconds: 42 }
    expect(bar.lay([item], 'min-25', false)).toBe(true)
    const time = el(item.key).querySelector<HTMLElement>(`.${C}-bar-time`)!
    expect(time.textContent).toBe('0:42')
    expect(time.getAttribute('dir')).toBe('ltr')
  })

  it('a picture kept at a place says no length: its record has no seconds, and none is drawn', () => {
    const asked: string[] = []
    const { bar, el } = stand({
      clipSaid: signature => (signature === 'p-9' ? { kind: 'picture' } : { kind: 'video', seconds: 42 }),
      picture: signature => { asked.push(signature); return document.createElement('img') },
    })
    const picture = clipItem('picture', 'min-25', 'p-9'), video = clipItem('video', 'min-25', 'v-1')
    bar.lay([video, picture], 'min-25', false)
    expect(el(video.key).querySelector(`.${C}-bar-time`)!.textContent).toBe('0:42')
    expect(el(picture.key).querySelector(`.${C}-bar-time`)).toBeNull()
    // It is a press of the bar's own with its small copy on it, asked for by its record's signature.
    expect(el(picture.key).matches(`button.${C}-bar-item[data-kind="picture"][data-opens="cover"]`)).toBe(true)
    expect(el(picture.key).querySelector(`.${C}-bar-thumb`)!.firstElementChild!.tagName).toBe('IMG')
    expect(asked).toEqual(['p-9'])
  })

  it('a clip not read yet that turns out to be a picture is the same press, with its small copy asked for then', () => {
    let known: { kind: string; seconds?: number } | undefined
    const asked: string[] = []
    const { bar, el } = stand({ clipSaid: () => known, picture: signature => { asked.push(signature); return document.createElement('img') } })
    bar.lay([clipItem('clip', 'min-25', 'p-9')], 'min-25', false)
    const before = el('min-25/p-9')
    expect([before.getAttribute('data-kind'), before.querySelector(`.${C}-bar-thumb`), asked]).toEqual(['clip', null, []])
    known = { kind: 'picture' }
    expect(bar.lay([clipItem('picture', 'min-25', 'p-9')], 'min-25', false)).toBe(true)
    expect(el('min-25/p-9')).toBe(before)
    expect([before.getAttribute('data-kind'), before.querySelector(`.${C}-bar-thumb img`) !== null, asked]).toEqual(['picture', true, ['p-9']])
  })

  it('a picture is its own picture, small, a new one each time; its mark where there is none', () => {
    const asked: string[] = []
    const { bar, el } = stand({ picture: signature => { asked.push(signature); return signature === 'p-1' ? document.createElement('img') : undefined } })
    bar.lay([clipItem('picture', null, 'p-1'), clipItem('picture', null, 'p-2'), clipItem('video', null, 'v-1')], null, true)
    const thumb = el('/p-1').querySelector(`.${C}-bar-thumb`)!
    expect(thumb.firstElementChild!.tagName).toBe('IMG')
    // Its own mark is there too, after the picture (the sheet shows it only when the picture is gone): the press is never a blank.
    expect(thumb.nextElementSibling!.tagName.toLowerCase()).toBe('svg')
    expect(el('/p-2').querySelector(`.${C}-bar-thumb`)).toBeNull()
    expect(el('/p-2').querySelector('svg')).not.toBeNull()
    // A picture that never comes takes itself out, as the pages' own does: the mark is what is left, on a press that still presses.
    thumb.firstElementChild!.remove()
    expect([thumb.childElementCount, el('/p-1').querySelector('svg path')!.getAttribute('d')]).toEqual([0, DATA.kinds.picture.glyph])
    // Only a kind that is pictured is asked for a picture.
    expect(asked).not.toContain('v-1')
  })
})

describe('what each is called', () => {
  it('every name is asked for by its word: the kind, where it is, and a note\'s first words', () => {
    const { bar, el, said } = stand()
    bar.lay([note('min-25', 'Nutty, sweet'), clipItem('video', 'min-25', 'v-1'), clipItem('voice', 'min-25', 'a-1'), clipItem('picture', null, 'p-1')], 'min-25', false)
    expect(el('min-25/note').getAttribute('aria-label')).toBe('barHolds(where=barItem(what=barNote;where=<min-25>);what=Nutty, sweet)')
    expect(el('min-25/v-1').getAttribute('aria-label')).toBe('barItem(what=barVideo;where=<min-25>)')
    expect(el('min-25/a-1').getAttribute('aria-label')).toBe('barItem(what=barVoice;where=<min-25>)')
    expect(el('min-25/a-1').getAttribute('role')).toBe('group')
    expect(el('/p-1').getAttribute('aria-label')).toBe('barItem(what=barPicture;where=whole)')
    for (const word of ['barCalled', 'barItem', 'barHolds', 'barNote', 'barVideo', 'barVoice', 'barPicture', 'whole']) expect(said, word).toContain(word)
  })

  it('a thing a point tells is called by its line\'s own title, where it is, and what it says', () => {
    const { bar, el } = stand()
    bar.lay([
      toldItem('min-25', 'burn', 'Burn', ['A little wavy']), toldItem('min-25', 'flavour', 'Flavour', ['Cedar', 'Leather']),
      toldItem('min-25', 'draw', '', ['Easy']), toldItem('min-25', 'strength', 'Strength', []),
    ], 'min-25', false)
    expect(el(`min-25/${DATA.tells.rows}/burn`).getAttribute('aria-label')).toBe('barHolds(where=barItem(what=Burn;where=<min-25>);what=A little wavy)')
    // Its answers are joined as the language joins a list.
    expect(el(`min-25/${DATA.tells.rows}/flavour`).getAttribute('aria-label')).toBe('barHolds(where=barItem(what=Flavour;where=<min-25>);what=barList(list=Cedar;what=Leather))')
    // A line with no title is said by its kind's own word.
    expect(el(`min-25/${DATA.tells.rows}/draw`).getAttribute('aria-label')).toBe(`barHolds(where=barItem(what=${DATA.kinds[DATA.tells.rows as keyof typeof DATA.kinds].said};where=<min-25>);what=Easy)`)
    expect(el(`min-25/${DATA.tells.rows}/strength`).getAttribute('aria-label')).toBe('barItem(what=Strength;where=<min-25>)')
  })

  it('several things at one point are not numbered; answers that change rename the very element', () => {
    const { bar, el } = stand()
    const burn = toldItem('min-25', 'burn', 'Burn', ['Even']), draw = toldItem('min-25', 'draw', 'Draw', ['Easy'])
    expect(bar.lay([burn, draw], 'min-25', false)).toBe(true)
    expect(el(burn.key).getAttribute('aria-label')).toBe('barHolds(where=barItem(what=Burn;where=<min-25>);what=Even)')
    expect(el(draw.key).getAttribute('aria-label')).toBe('barHolds(where=barItem(what=Draw;where=<min-25>);what=Easy)')
    const node = el(burn.key), glyph = node.querySelector('svg')
    // Laid again unchanged, nothing changed.
    expect(bar.lay([burn, draw], 'min-25', false)).toBe(false)
    expect(bar.lay([{ ...burn, answers: ['A little wavy'] }, draw], 'min-25', false)).toBe(true)
    expect(el(burn.key)).toBe(node)
    expect(node.getAttribute('aria-label')).toBe('barHolds(where=barItem(what=Burn;where=<min-25>);what=A little wavy)')
    // Its mark is the one it had: what it says changed, not what it wears.
    expect(node.querySelector('svg')).toBe(glyph)
  })

  it('two of a kind at one point are told apart by their number', () => {
    const { bar, el } = stand()
    bar.lay([clipItem('video', 'second', 'v-1'), clipItem('video', 'second', 'v-2'), clipItem('video', 'halfway', 'v-3')], 'second', false)
    expect(el('second/v-1').getAttribute('aria-label')).toBe('barNth(what=barVideo;n=1;where=<second>)')
    expect(el('second/v-2').getAttribute('aria-label')).toBe('barNth(what=barVideo;n=2;where=<second>)')
    expect(el('halfway/v-3').getAttribute('aria-label')).toBe('barItem(what=barVideo;where=<halfway>)')
  })

  it('no word of its own is written: a bar whose words say nothing shows nothing read', () => {
    const { bar, row } = stand({ say: () => '', pointSaid: () => '' })
    bar.lay([note('min-25', ''), clipItem('video', 'min-25', 'v-1'), note('halfway', '')], 'min-25', false)
    expect(row.textContent).toBe('')
    expect([...row.querySelectorAll('[aria-label]')].map(one => one.getAttribute('aria-label'))).toEqual(['', '', ''])
  })
})

describe('what plays stays', () => {
  it('an item whose clip is playing, or on its way, stays when its point leaves range: first, with its point\'s name', async () => {
    for (const state of DATA.stays) {
      const { bar, el, shown, clips } = stand()
      const voice = clipItem('voice', 'min-25', 'a-1'), near = note('min-25'), far = note('min-90')
      bar.lay([near, voice], 'min-25', false)
      const holder = el(voice.key)
      clips.get('a-1')!.setAttribute('data-state', state)
      // The reader scrubs on: 25 min is out of range.
      expect(bar.lay([far], 'min-90', false)).toBe(true)
      expect(shown(), state).toEqual(['where:<min-25>', voice.key, 'where:<min-90>', far.key])
      expect(el(voice.key)).toBe(holder)
      expect(holder.hasAttribute('data-stays')).toBe(true)
      expect(holder.hasAttribute('data-on')).toBe(false)
      // And on again, to where nothing is: it is still there, alone, under its point's name.
      bar.lay([], null, false)
      expect(shown(), state).toEqual(['where:<min-25>', voice.key])
      // It falls silent: the row lets it go by itself.
      clips.get('a-1')!.setAttribute('data-state', 'idle')
      await Promise.resolve()
      await new Promise(resolve => setTimeout(resolve, 0))
      expect(shown(), state).toEqual([])
      bar.drop()
      document.body.replaceChildren()
    }
  })

  it('one that only waits, or is held, leaves with its point', () => {
    for (const state of ['idle', 'paused', 'failed', 'reading', 'off']) {
      const { bar, shown, clips } = stand()
      const voice = clipItem('voice', 'min-25', 'a-1')
      bar.lay([voice], 'min-25', false)
      clips.get('a-1')!.setAttribute('data-state', state)
      bar.lay([note('min-90')], 'min-90', false)
      expect(shown(), state).toEqual(['min-90/note'])
      bar.drop()
      document.body.replaceChildren()
    }
  })

  it('back in range it is where it belongs again, the same element, no longer marked as staying', () => {
    const { bar, el, shown, clips } = stand()
    const voice = clipItem('voice', 'min-25', 'a-1')
    bar.lay([voice], 'min-25', false)
    const holder = el(voice.key)
    clips.get('a-1')!.setAttribute('data-state', 'playing')
    bar.lay([note('min-90')], 'min-90', false)
    bar.lay([note('min-25'), voice], 'min-25', false)
    expect(shown()).toEqual(['min-25/note', voice.key])
    expect(el(voice.key)).toBe(holder)
    expect(holder.hasAttribute('data-stays')).toBe(false)
  })
})

describe('the keys', () => {
  const items = [note('min-25'), clipItem('voice', 'min-25', 'a-1'), clipItem('video', 'min-25', 'v-1')]
  const stops = (row: HTMLElement): HTMLElement[] => [...row.querySelectorAll<HTMLElement>('button')].filter(one => one.tabIndex === 0)

  it('one press of the row takes the Tab: the first, until the keys have been on another', () => {
    const { bar, row } = stand()
    bar.lay(items, 'min-25', false)
    expect(stops(row)).toEqual([bar.item(items[0]!.key)])
    expect([...row.querySelectorAll<HTMLElement>('button')].map(one => one.tabIndex)).toEqual([0, -1, -1])
    // Focus lands on another (a press of the mouse): that one takes the Tab from then on.
    bar.item(items[2]!.key)!.focus()
    expect(stops(row)).toEqual([bar.item(items[2]!.key)])
    // Laid again, it is still that one; when it is gone, the first again.
    bar.lay([...items, note('halfway')], 'min-25', false)
    expect(stops(row)).toEqual([bar.item(items[2]!.key)])
    bar.lay(items.slice(0, 2), 'min-25', false)
    expect(stops(row)).toEqual([bar.item(items[0]!.key)])
  })

  it('left and right go between the presses, a voice note\'s being the clip\'s own; they stop at the ends', () => {
    const { bar, row } = stand()
    bar.lay(items, 'min-25', false)
    const [a, b, c] = items.map(item => bar.item(item.key)!)
    expect(b!.className).toBe(`${CLIP}-play`)
    a!.focus()
    const right = key(a!, 'ArrowRight')
    expect(bar.keyed(right, false)).toBe(true)
    expect(right.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(b)
    expect(stops(row)).toEqual([b])
    expect(bar.keyed(key(b!, 'ArrowRight'), false)).toBe(true)
    expect(document.activeElement).toBe(c)
    // At the end it stays, and the key is still the bar's.
    expect(bar.keyed(key(c!, 'ArrowRight'), false)).toBe(true)
    expect(document.activeElement).toBe(c)
    expect(bar.keyed(key(c!, 'ArrowLeft'), false)).toBe(true)
    expect(document.activeElement).toBe(b)
    bar.keyed(key(b!, 'ArrowLeft'), false)
    bar.keyed(key(a!, 'ArrowLeft'), false)
    expect(document.activeElement).toBe(a)
  })

  it('where reading runs from the right, the arrows are turned round', () => {
    const { bar } = stand()
    bar.lay(items, 'min-25', false)
    const [a, b] = items.map(item => bar.item(item.key)!)
    a!.focus()
    expect(bar.keyed(key(a!, 'ArrowRight'), true)).toBe(true)
    expect(document.activeElement).toBe(a)
    expect(bar.keyed(key(a!, 'ArrowLeft'), true)).toBe(true)
    expect(document.activeElement).toBe(b)
    expect(bar.keyed(key(b!, 'ArrowRight'), true)).toBe(true)
    expect(document.activeElement).toBe(a)
  })

  it('Home and End go to the ends', () => {
    const { bar, row } = stand()
    bar.lay(items, 'min-25', false)
    const [a, b, c] = items.map(item => bar.item(item.key)!)
    b!.focus()
    expect(bar.keyed(key(b!, 'End'), false)).toBe(true)
    expect(document.activeElement).toBe(c)
    expect(stops(row)).toEqual([c])
    expect(bar.keyed(key(c!, 'Home'), true)).toBe(true)
    expect(document.activeElement).toBe(a)
    expect(stops(row)).toEqual([a])
  })

  it('Enter and Space are the press\'s own: the bar says they are its, and leaves them to the button', () => {
    const { bar } = stand()
    bar.lay(items, 'min-25', false)
    const a = bar.item(items[0]!.key)!
    for (const name of ['Enter', ' ']) {
      const event = key(a, name)
      expect(bar.keyed(event, false), name).toBe(true)
      expect(event.defaultPrevented, name).toBe(false)
    }
  })

  it('any other key is not the bar\'s, nor is one that came from elsewhere, was taken already, or is held with another', () => {
    const { bar } = stand()
    bar.lay(items, 'min-25', false)
    const a = bar.item(items[0]!.key)!
    for (const name of ['Escape', 'ArrowUp', 'ArrowDown', 'PageDown', 'Tab', 'a']) expect(bar.keyed(key(a, name), false), name).toBe(false)
    const outside = document.createElement('button')
    document.body.append(outside)
    expect(bar.keyed(key(outside, 'ArrowRight'), false)).toBe(false)
    expect(bar.keyed(key(a, 'ArrowRight', { ctrlKey: true }), false)).toBe(false)
    const taken = new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })
    a.addEventListener('keydown', event => event.preventDefault(), { once: true })
    a.dispatchEvent(taken)
    expect(bar.keyed(taken, false)).toBe(false)
  })

  it('a clip handed back when its item leaves is as it came: the bar\'s Tab order is not left on it', () => {
    const { bar, clips } = stand()
    const voice = clipItem('voice', 'min-25', 'a-1')
    bar.lay([note('min-25'), voice], 'min-25', false)
    const play = clips.get('a-1')!.querySelector('button')!
    expect(play.getAttribute('tabindex')).toBe('-1')
    bar.lay([note('min-25')], 'min-25', false)
    expect(play.hasAttribute('tabindex')).toBe(false)
  })
})

describe('the row\'s own sight', () => {
  const box = (left: number, width: number): DOMRect => ({ left, right: left + width, width, top: 0, bottom: 44, height: 44, x: left, y: 0, toJSON: () => ({}) })

  it('what the point in view holds is brought into sight by the row\'s own offset, and by nothing else', () => {
    const into = vi.fn()
    Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, writable: true, value: into })
    const { bar, row, el } = stand()
    const here = note('min-25'), there = note('min-90')
    bar.lay([here, there], 'min-25', false)
    row.getBoundingClientRect = () => box(0, 300)
    el(here.key).getBoundingClientRect = () => box(20, 44)
    el(there.key).getBoundingClientRect = () => box(520, 44)
    // Each point's name stands before its item.
    const names = [...row.querySelectorAll<HTMLElement>(`.${C}-bar-where`)]
    expect(names.map(one => one.textContent)).toEqual(['<min-25>', '<min-90>'])
    names[0]!.getBoundingClientRect = () => box(4, 12)
    names[1]!.getBoundingClientRect = () => box(460, 48)
    row.scrollLeft = 0
    // The reader scrubs on to 90 min: its item lies past the row's end.
    bar.lay([here, there], 'min-90', false)
    expect(row.scrollLeft).toBe(520 + 44 - 300)
    // And back: 25 min's item lies before the row's start now, and its name before that. The name comes into sight with it: it is never left cut off at the row's edge.
    el(here.key).getBoundingClientRect = () => box(-244, 44)
    names[0]!.getBoundingClientRect = () => box(-260, 12)
    bar.lay([here, there], 'min-25', false)
    expect(row.scrollLeft).toBe(264 - 260)
    expect(into).not.toHaveBeenCalled()
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView
  })

  it('what is added to the point in view comes into sight, and what was there is left where it lay', () => {
    const { bar, row, el } = stand()
    const here = note('min-25'), added = clipItem('video', 'min-25', 'v-new')
    bar.lay([here], 'min-25', false)
    row.getBoundingClientRect = () => box(0, 300)
    el(here.key).getBoundingClientRect = () => box(20, 44)
    row.scrollLeft = 0
    // Laid again as it was: nothing moves.
    bar.lay([here], 'min-25', false)
    expect(row.scrollLeft).toBe(0)
    // A video is kept at the same place: it lies past the row's end, and is brought in.
    const boxes = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return this.getAttribute('data-key') === added.key ? box(373, 73) : box(20, 44)
    })
    bar.lay([here, added], 'min-25', false)
    boxes.mockRestore()
    expect(row.scrollLeft).toBe(373 + 73 - 300)
  })

  it('an item asked for is brought into sight, the row moved as little as can be; one already in sight moves nothing', () => {
    // (Found 2026-12-29: a thing told is the last of its point's run. Pressed while another point was the one in view, the row was laid for its point from the run's start, and the press, with the keys on it, was left past the row's end.)
    const { bar, row, el } = stand()
    const items = [note('min-25'), clipItem('picture', 'min-25', 'p-1'), toldItem('min-25', 'burn', 'Burn', ['Even']), toldItem('min-25', 'flavour', 'Flavour', ['Cedar'])]
    bar.lay(items, 'min-25', false)
    row.getBoundingClientRect = () => box(0, 358)
    items.forEach((item, at) => { el(item.key).getBoundingClientRect = () => box(80 + at * 100, 44) })
    row.scrollLeft = 0
    // The last lies from 380 to 424 in a row 358 wide: it comes in by exactly what it lacks.
    bar.sight(items[3]!.key)
    expect(row.scrollLeft).toBe(424 - 358)
    // One wholly in sight leaves the row where it is.
    row.scrollLeft = 0
    bar.sight(items[0]!.key)
    bar.sight(items[2]!.key)
    expect(row.scrollLeft).toBe(0)
    // An item the row does not hold moves nothing.
    bar.sight('min-90/note')
    expect(row.scrollLeft).toBe(0)
  })

  it('a press the keys go to is brought into sight the same way', () => {
    const { bar, row } = stand()
    const items = [note('min-25'), clipItem('video', 'min-25', 'v-1')]
    bar.lay(items, 'min-25', false)
    const [a, b] = items.map(item => bar.item(item.key)!)
    row.getBoundingClientRect = () => box(0, 100)
    b!.getBoundingClientRect = () => box(130, 44)
    a!.focus()
    bar.keyed(key(a!, 'ArrowRight'), false)
    expect(row.scrollLeft).toBe(130 + 44 - 100)
  })

  it('the row\'s ends are marked while it has more that way, and only then', () => {
    const { bar, row } = stand()
    let wide = 300
    Object.defineProperty(row, 'scrollWidth', { configurable: true, get: () => wide })
    Object.defineProperty(row, 'clientWidth', { configurable: true, get: () => 300 })
    bar.lay([note('min-25')], 'min-25', false)
    expect(row.hasAttribute('data-more')).toBe(false)
    wide = 900
    bar.lay([note('min-25'), note('halfway')], 'min-25', false)
    expect(row.getAttribute('data-more')).toBe('end')
    row.scrollLeft = 200
    row.dispatchEvent(new Event('scroll'))
    expect(row.getAttribute('data-more')).toBe('start end')
    row.scrollLeft = 600
    row.dispatchEvent(new Event('scroll'))
    expect(row.getAttribute('data-more')).toBe('start')
    // Reading from the right the offset runs below nothing: its ends are told the same way.
    row.scrollLeft = -200
    row.dispatchEvent(new Event('scroll'))
    expect(row.getAttribute('data-more')).toBe('start end')
  })
})

describe('the marks a tick wears', () => {
  // (Which marks a tick wears, each once and by rank, is worked out with no page in sight: screen-bar-items.spec.ts, "the marks a tick wears".)
  it('are drawn as handed in, in order, seen and not said', () => {
    const node = drawBarMarks([DATA.kinds.note.mark, DATA.kinds.voice.mark, DATA.kinds.video.mark], 3)!
    expect(node.tagName).toBe('SPAN')
    expect(node.className).toBe(`${C}-rail-kinds`)
    expect(node.getAttribute('aria-hidden')).toBe('true')
    expect([...node.children].map(one => [one.tagName, one.getAttribute('data-mark')])).toEqual([['I', DATA.kinds.note.mark], ['I', DATA.kinds.voice.mark], ['I', DATA.kinds.video.mark]])
  })

  it('are all there however low the strip: as many as fit stand one over another, and the rest beside them', () => {
    const marks = (node: HTMLElement): (string | null)[] => [...node.children].map(one => one.getAttribute('data-mark'))
    const every = [DATA.kinds.note.mark, DATA.kinds.voice.mark, DATA.kinds.video.mark]
    // A low strip (a fine pointer, large text): one to a column, so they lie side by side; none is left out.
    const low = drawBarMarks(every, 1)!
    expect(marks(low)).toEqual(every)
    expect(low.style.getPropertyValue('--hcs-bar-fits')).toBe('1')
    const two = drawBarMarks(every, 2.9)!
    expect(marks(two)).toEqual(every)
    expect(two.style.getPropertyValue('--hcs-bar-fits')).toBe('2')
    // No more rows are kept than there are marks to stand in them.
    expect(drawBarMarks([DATA.kinds.note.mark, DATA.kinds.voice.mark], 5)!.style.getPropertyValue('--hcs-bar-fits')).toBe('2')
    expect(drawBarMarks([], 3)).toBeNull()
    expect(drawBarMarks([DATA.kinds.note.mark], 0)).toBeNull()
    expect(drawBarMarks([DATA.kinds.note.mark], Number.NaN)).toBeNull()
  })

  it('the mark of what a point tells sits on the tick, and is no part of what stands over it', () => {
    // (Found 2026-12-29: among the marks over the tick it made every column one mark wider, so a note's tick reached a neighbour 10 px away that it had cleared before; and it stood on the tick, beside two marks with nothing under it, or under a third, by how many things were kept.)
    const marks = (node: HTMLElement): (string | null)[] => [...node.children].map(one => one.getAttribute('data-mark'))
    const told = DATA.kinds[DATA.tells.rows as keyof typeof DATA.kinds].mark
    expect(DATA.seated).toContain(told)
    const kept = [DATA.kinds.note.mark, DATA.kinds.voice.mark]
    // What stands over the tick is exactly what stood there before anything told wore a mark: the same marks, the same columns.
    for (const fits of [1, 2]) {
      const with_ = drawBarMarks([...kept, told], fits)!, without = drawBarMarks(kept, fits)!
      expect(with_.outerHTML, String(fits)).toBe(without.outerHTML)
      expect(marks(with_)).toEqual(kept)
    }
    expect(drawBarMarks([DATA.kinds.note.mark, told], 1)!.style.getPropertyValue('--hcs-bar-fits')).toBe('1')
    // A tick whose points only tell has nothing over it.
    expect(drawBarMarks([told], 2)).toBeNull()
    // On the tick: one seat, the same element shape whatever is kept there, seen and not said.
    const seat = drawBarSeated([...kept, told])!
    expect([seat.tagName, seat.className, seat.getAttribute('aria-hidden'), seat.hasAttribute('data-seat')]).toEqual(['SPAN', `${C}-rail-kinds`, 'true', true])
    expect(marks(seat)).toEqual([told])
    expect(drawBarSeated([told])!.outerHTML).toBe(seat.outerHTML)
    expect(seat.style.getPropertyValue('--hcs-bar-fits')).toBe('')
    expect(drawBarMarks(kept, 2)!.hasAttribute('data-seat')).toBe(false)
    // Nothing kept is seated; nothing at all, no seat.
    expect([drawBarSeated(kept), drawBarSeated([])]).toEqual([null, null])
  })
})

describe('what the plus unfolds', () => {
  function unfolded(kinds: readonly string[] = ['note', 'voice', 'video']) {
    const chosen: string[] = []
    let away = 0
    const choose = openBarChoose({ kinds, called: 'Add to 25 min', say, chosen: kind => { chosen.push(kind) }, away: () => { away++ } })
    return { choose, chosen, away: () => away }
  }

  it('is a named group with a press for each kind offered: its mark and its word', () => {
    const { choose } = unfolded()
    expect(choose.node.matches(`div.${C}-bar-choose[role="group"]`)).toBe(true)
    expect(choose.node.getAttribute('aria-label')).toBe('Add to 25 min')
    const ways = [...choose.node.querySelectorAll<HTMLElement>(`button.${C}-bar-way`)]
    expect(ways.map(one => one.getAttribute('data-kind'))).toEqual(['note', 'voice', 'video'])
    expect(ways.map(one => one.textContent)).toEqual(['barNote', 'barVoice', 'barVideo'])
    for (const way of ways) {
      expect(way.getAttribute('type')).toBe('button')
      expect(way.querySelector('svg path')!.getAttribute('d')).toBe((DATA.kinds as Record<string, { glyph: string }>)[way.getAttribute('data-kind')!]!.glyph)
    }
    // A kind nobody here knows is not offered.
    expect(unfolded(['video', 'hologram']).choose.node.querySelectorAll('button')).toHaveLength(1)
    choose.close()
  })

  it('a press says which was chosen; Escape inside it, or a press anywhere else, gives it up once', () => {
    const { bar } = stand()
    const { choose, chosen, away } = unfolded()
    bar.choosing(choose.node)
    const outside = vi.fn()
    document.body.addEventListener('click', outside)
    choose.node.querySelector<HTMLElement>('[data-kind="voice"]')!.click()
    expect(chosen).toEqual(['voice'])
    expect(outside).not.toHaveBeenCalled()
    document.body.removeEventListener('click', outside)
    // A press inside it gives nothing up.
    choose.node.querySelector('button')!.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    expect(away()).toBe(0)
    const escape = key(choose.node.querySelector('button')!, 'Escape')
    expect(away()).toBe(1)
    expect(escape.defaultPrevented).toBe(true)
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    key(choose.node.querySelector('button')!, 'Escape')
    expect(away()).toBe(1)
    choose.close()
  })

  it('a press elsewhere gives it up, and nothing is told once it is closed', () => {
    const { bar } = stand()
    const { choose, chosen, away } = unfolded()
    bar.choosing(choose.node)
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    expect(away()).toBe(1)
    const again = unfolded()
    bar.choosing(again.choose.node)
    again.choose.close()
    again.choose.close()
    expect(again.choose.node.isConnected).toBe(false)
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    key(again.choose.node, 'Escape')
    again.choose.node.querySelector<HTMLElement>('button')!.click()
    expect(again.away()).toBe(0)
    expect(again.chosen).toEqual([])
    expect(chosen).toEqual([])
    choose.close()
  })

  it('unfolds in the bar\'s own row: the keys go to its first press, the arrows between its presses, and it folds away again', () => {
    const { bar, row } = stand()
    bar.lay([note('min-25')], 'min-25', false)
    const { choose } = unfolded()
    bar.choosing(choose.node)
    expect(choose.node.parentElement).toBe(bar.node)
    expect(bar.node.hasAttribute('data-choosing')).toBe(true)
    const ways = [...choose.node.querySelectorAll<HTMLElement>('button')]
    expect(document.activeElement).toBe(ways[0])
    expect(bar.keyed(key(ways[0]!, 'ArrowRight'), false)).toBe(true)
    expect(document.activeElement).toBe(ways[1])
    expect(bar.keyed(key(ways[1]!, 'End'), false)).toBe(true)
    expect(document.activeElement).toBe(ways[2])
    expect(bar.keyed(key(ways[2]!, 'ArrowRight'), true)).toBe(true)
    expect(document.activeElement).toBe(ways[1])
    // The row is still the row, with what it held.
    expect(row.querySelector('[data-key="min-25/note"]')).not.toBeNull()
    // It is a row as the bar's own is: where it holds more than is in sight, its ends say so as it moves.
    expect(choose.node.hasAttribute('data-more')).toBe(false)
    Object.defineProperties(choose.node, { scrollWidth: { configurable: true, value: 600 }, clientWidth: { configurable: true, value: 390 } })
    choose.node.dispatchEvent(new Event('scroll'))
    expect(choose.node.getAttribute('data-more')).toBe('end')
    choose.node.scrollLeft = 210
    choose.node.dispatchEvent(new Event('scroll'))
    expect(choose.node.getAttribute('data-more')).toBe('start')
    bar.choosing(null)
    // Folded away, it is told of nothing more.
    choose.node.scrollLeft = 0
    choose.node.dispatchEvent(new Event('scroll'))
    expect(choose.node.getAttribute('data-more')).toBe('start')
    expect(choose.node.isConnected).toBe(false)
    expect(bar.node.hasAttribute('data-choosing')).toBe(false)
    choose.close()
  })
})

describe('what covers the viewport', () => {
  function covered(within: HTMLElement = document.createElement('img')) {
    let away = 0
    const item = clipItem('video', 'min-25', 'v-1')
    const cover = openBarCover({ item, called: 'Video, 25 min', within, say, away: () => { away++ } })
    document.body.append(cover.node)
    return { cover, within, away: () => away }
  }

  it('is a named group holding what it was handed, whole, and the one press back to the cigar', () => {
    const { cover, within } = covered()
    expect(cover.node.matches(`div.${C}-cover[role="group"]`)).toBe(true)
    expect(cover.node.getAttribute('aria-label')).toBe('Video, 25 min')
    expect(cover.node.getAttribute('data-kind')).toBe('video')
    expect(cover.back.matches(`button.${C}-cover-back[type="button"]`)).toBe(true)
    expect(cover.back.getAttribute('aria-label')).toBe('barBack')
    expect(cover.back.querySelector('svg path')!.getAttribute('d')).toBe(DATA.glyphs.back)
    expect(cover.node.querySelector(`.${C}-cover-within`)!.firstElementChild).toBe(within)
    // The way back comes first for the keys, and after what it holds the press that makes it larger.
    expect([...cover.node.querySelectorAll('button')]).toEqual([cover.back, cover.grow])
    expect(cover.node.firstElementChild).toBe(cover.back)
    expect(cover.node.lastElementChild).toBe(cover.grow)
    cover.close()
  })

  it('can be made larger and smaller again: its press says which, and tells its holder, who sees to where it stands', () => {
    let grown = 0
    const item = clipItem('video', 'min-25', 'v-1')
    const cover = openBarCover({ item, called: 'Video', within: document.createElement('img'), say, away: () => {}, grown: () => { grown++ } })
    const under = vi.fn()
    document.body.addEventListener('click', under)
    document.body.append(cover.node)
    expect(cover.grow.matches(`button.${C}-cover-grow[type="button"]`)).toBe(true)
    expect([cover.grow.getAttribute('aria-label'), cover.grow.querySelector('svg path')!.getAttribute('d')]).toEqual(['barLarger', DATA.glyphs.larger])
    cover.grow.click()
    // It only says so: nothing is moved or marked until its holder answers.
    expect([grown, cover.node.hasAttribute('data-full'), under.mock.calls.length]).toEqual([1, false, 0])
    cover.full(true)
    expect([cover.node.hasAttribute('data-full'), cover.grow.getAttribute('aria-label'), cover.grow.querySelector('svg path')!.getAttribute('d')]).toEqual([true, 'barSmaller', DATA.glyphs.smaller])
    cover.full(false)
    expect([cover.node.hasAttribute('data-full'), cover.grow.getAttribute('aria-label')]).toEqual([false, 'barLarger'])
    cover.close()
    cover.grow.click()
    expect(grown).toBe(1)
    document.body.removeEventListener('click', under)
  })

  it('never stands empty: when what it holds goes out of it by itself it is given up, once', async () => {
    // A photograph that cannot be read takes itself out (journal-pages.ts), and a clip may go to stand elsewhere.
    const picture = document.createElement('img')
    const { cover, away } = covered(picture)
    await Promise.resolve()
    expect(away()).toBe(0)
    picture.remove()
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(away()).toBe(1)
    cover.close()
    // Closed, it is told of nothing more.
    const other = covered()
    other.cover.close()
    other.within.remove()
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(other.away()).toBe(0)
  })

  it('the press, or Escape inside it, gives it up once; the page under it never hears the press', () => {
    const { cover, away } = covered()
    const outside = vi.fn()
    document.body.addEventListener('click', outside)
    cover.back.click()
    expect(away()).toBe(1)
    expect(outside).not.toHaveBeenCalled()
    const escape = key(cover.back, 'Escape')
    cover.back.click()
    expect(away()).toBe(1)
    expect(escape.defaultPrevented).toBe(false)
    document.body.removeEventListener('click', outside)
    cover.close()
    const other = covered()
    const pressed = key(other.cover.back, 'Escape')
    expect(other.away()).toBe(1)
    expect(pressed.defaultPrevented).toBe(true)
    // Any other key is not its own.
    expect(key(other.cover.back, 'ArrowRight').defaultPrevented).toBe(false)
    other.cover.close()
  })

  it('closing takes it out, tells nothing more, and leaves what it held as it was handed in', () => {
    const clip = clipNode('playing')
    const { cover, within, away } = covered(clip)
    cover.close()
    cover.close()
    expect(cover.node.isConnected).toBe(false)
    cover.back.click()
    key(cover.back, 'Escape')
    expect(away()).toBe(0)
    expect(within.getAttribute('data-state')).toBe('playing')
    expect(within.querySelector('button')).not.toBeNull()
  })
})

describe('letting go', () => {
  it('takes the bar out, with everything in it, and hands every clip back as it came', () => {
    const { bar, clips } = stand()
    bar.lay([note('min-25'), clipItem('voice', 'min-25', 'a-1')], 'min-25', false)
    const node = bar.node
    bar.drop()
    expect(node.isConnected).toBe(false)
    expect(node.querySelectorAll('[data-key]')).toHaveLength(0)
    expect(clips.get('a-1')!.querySelector('button')!.hasAttribute('tabindex')).toBe(false)
    expect(bar.item('min-25/note')).toBeNull()
  })
})

describe('what the reviewers found (2026-12-27)', () => {
  const box = (left: number, width: number): DOMRect => ({ left, right: left + width, width, top: 0, bottom: 44, height: 44, x: left, y: 0, toJSON: () => ({}) })
  const later = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 0))

  it('the row is named for the place in view as its holder says it, never for the whole smoke while a place is in view', () => {
    const { bar } = stand()
    // Scrubbed to a place before any point, with nothing in range: the rail and the heading line say "2%", and so does the row.
    bar.lay([], null, false, '2%')
    expect(bar.node.getAttribute('aria-label')).toBe('barCalled(where=2%)')
    // On a point it is the heading's own words for it, not another saying of the point.
    bar.lay([note('min-25')], 'min-25', false, '25 min')
    expect(bar.node.getAttribute('aria-label')).toBe('barCalled(where=25 min)')
    // At rest it is the whole smoke, whatever was said before.
    bar.lay([note(null)], null, true)
    expect(bar.node.getAttribute('aria-label')).toBe('barCalled(where=whole)')
  })

  it('back at rest the row is at its start again; and so it is at a place whose point holds nothing', () => {
    const { bar, row, el } = stand()
    const whole = note(null), here = note('min-25')
    bar.lay([whole, here], null, true)
    row.getBoundingClientRect = () => box(0, 300)
    el(here.key).getBoundingClientRect = () => box(600, 44)
    bar.lay([here], 'min-25', false, '25 min')
    row.scrollLeft = 351
    bar.lay([whole, here], null, true)
    expect(row.scrollLeft).toBe(0)
    // A finger pans the row at rest, and the reader scrubs to a place with no point in view yet.
    row.scrollLeft = 120
    bar.lay([here], null, false, '2%')
    expect(row.scrollLeft).toBe(0)
    // Laid again for the same place, it is left where a finger put it.
    row.scrollLeft = 40
    bar.lay([here, note('min-30')], null, false, '2%')
    expect(row.scrollLeft).toBe(40)
  })

  it('a clip that stayed and falls silent while the keys are on it hands them to the row\'s own press', async () => {
    const { bar, clips, shown } = stand()
    const voice = clipItem('voice', 'min-25', 'a-1'), far = note('min-90')
    bar.lay([voice], 'min-25', false)
    const play = clips.get('a-1')!.querySelector('button')!
    clips.get('a-1')!.setAttribute('data-state', 'playing')
    bar.lay([far], 'min-90', false)
    play.focus()
    expect(document.activeElement).toBe(play)
    // Paused by the keys: it leaves the row, and the keys are not left on nothing.
    clips.get('a-1')!.setAttribute('data-state', 'paused')
    await later()
    expect(shown()).toEqual([far.key])
    expect(document.activeElement).toBe(bar.item(far.key))
    expect(bar.item(far.key)!.tabIndex).toBe(0)
  })

  it('where the row has no press left, whoever holds the bar is told the keys were lost; and never when they were elsewhere', async () => {
    let lost = 0
    const { bar, clips, shown } = stand({ lost: () => { lost++ } })
    const voice = clipItem('voice', 'min-25', 'a-1')
    bar.lay([voice], 'min-25', false)
    clips.get('a-1')!.setAttribute('data-state', 'playing')
    bar.lay([], null, false)
    clips.get('a-1')!.querySelector('button')!.focus()
    clips.get('a-1')!.setAttribute('data-state', 'idle')
    await later()
    expect([shown(), lost]).toEqual([[], 1])
    // The same with the keys somewhere else on the page: nobody is told.
    const other = document.createElement('button')
    document.body.append(other)
    bar.lay([voice], 'min-25', false)
    clips.get('a-1')!.setAttribute('data-state', 'playing')
    bar.lay([], null, false)
    other.focus()
    clips.get('a-1')!.setAttribute('data-state', 'idle')
    await later()
    expect([shown(), lost, document.activeElement]).toEqual([[], 1, other])
  })

  it('a clip that grows wider where it lies has the row\'s ends marked again, and is brought whole into sight', async () => {
    const { bar, row, clips, el } = stand()
    const voice = clipItem('voice', 'min-25', 'a-1')
    bar.lay([note('min-25'), voice], 'min-25', false)
    let wide = 300
    Object.defineProperty(row, 'clientWidth', { configurable: true, get: () => 300 })
    Object.defineProperty(row, 'scrollWidth', { configurable: true, get: () => wide })
    row.getBoundingClientRect = () => box(0, 300)
    row.dispatchEvent(new Event('scroll'))
    expect(row.hasAttribute('data-more')).toBe(false)
    // Pressed: it shows its line and what takes it off, and reaches past the row's end. Nothing was laid again and nothing scrolled.
    wide = 352
    el(voice.key).getBoundingClientRect = () => box(210, 142)
    clips.get('a-1')!.setAttribute('data-state', 'playing')
    await later()
    expect(row.scrollLeft).toBe(52)
    expect(row.getAttribute('data-more')).toBe('start')
    // Its record only just read (reading to idle) is no reason to move the row.
    row.scrollLeft = 0
    clips.get('a-1')!.setAttribute('data-state', 'idle')
    await later()
    expect(row.scrollLeft).toBe(0)
    // Taken off, it is wide again ("Taken off. Undo"): into sight.
    clips.get('a-1')!.setAttribute('data-state', 'off')
    await later()
    expect(row.scrollLeft).toBe(52)
  })

  it('a clip\'s element that was let go is asked for again, and the one that comes stands in the same holder', () => {
    const made: HTMLElement[] = []
    const { bar, el } = stand({ clip: () => { const one = clipNode(); made.push(one); return one } })
    const voice = clipItem('voice', 'min-25', 'a-1')
    bar.lay([voice], 'min-25', false)
    const holder = el(voice.key)
    expect([made.length, holder.contains(made[0]!)]).toEqual([1, true])
    // Laid again unchanged, nothing is asked.
    bar.lay([voice, note('min-25')], 'min-25', false)
    expect(made.length).toBe(1)
    // Whoever keeps the clips let it go (another entry came into sight): its element is out of the page.
    made[0]!.remove()
    // Laid with exactly what it held: it is asked for again all the same.
    bar.lay([voice, note('min-25')], 'min-25', false)
    expect([made.length, el(voice.key), holder.contains(made[1]!), bar.item(voice.key)]).toEqual([2, holder, true, made[1]!.querySelector('button')])
  })
})

describe('what the reviewers found (2026-12-28)', () => {
  const thumbOf = (item: HTMLElement): HTMLElement => item.querySelector<HTMLElement>(`.${C}-bar-thumb`)!
  const size = (img: HTMLImageElement, width: number): void => { Object.defineProperty(img, 'naturalWidth', { configurable: true, value: width }) }

  it('a thumbnail is said to be shown only once its picture has loaded: until then the kind\'s own mark stands, so the press is never a blank', () => {
    const made: HTMLImageElement[] = []
    const { bar, el } = stand({ picture: () => { const img = document.createElement('img'); made.push(img); return img } })
    bar.lay([clipItem('picture', 'min-25', 'p-1')], 'min-25', false)
    const thumb = thumbOf(el('min-25/p-1'))
    // The image is in the thumb with nothing to show yet (its bytes are still being read).
    expect([thumb.firstElementChild, thumb.hasAttribute('data-shown')]).toEqual([made[0], false])
    // It loads: now it is there to see.
    size(made[0]!, 480)
    made[0]!.dispatchEvent(new Event('load'))
    expect(thumb.hasAttribute('data-shown')).toBe(true)
    // The mark is still in the press, after the thumb: the sheet shows the one or the other.
    expect(thumb.nextElementSibling!.tagName.toLowerCase()).toBe('svg')
  })

  it('one that is already loaded when it is handed in is shown at once, and so is anything that is no image', () => {
    const ready = document.createElement('img')
    Object.defineProperty(ready, 'complete', { configurable: true, value: true })
    size(ready, 96)
    const drawn = document.createElement('canvas')
    const { bar, el } = stand({ picture: signature => (signature === 'p-1' ? ready : drawn) })
    bar.lay([clipItem('picture', null, 'p-1'), clipItem('picture', null, 'p-2')], null, true)
    expect([thumbOf(el('/p-1')).hasAttribute('data-shown'), thumbOf(el('/p-2')).hasAttribute('data-shown')]).toEqual([true, true])
  })

  it('an image with no source yet is not taken for a loaded one', () => {
    // An <img> with no src says it is complete; it has no width, and it is not shown.
    const bare = document.createElement('img')
    Object.defineProperty(bare, 'complete', { configurable: true, value: true })
    const { bar, el } = stand({ picture: () => bare })
    bar.lay([clipItem('picture', null, 'p-1')], null, true)
    expect(thumbOf(el('/p-1')).hasAttribute('data-shown')).toBe(false)
  })

  it('bytes that came and will not draw: the image takes itself out and the mark stands for good, on a press that still presses', () => {
    const made: HTMLImageElement[] = []
    const { bar, el, pressed } = stand({ picture: () => { const img = document.createElement('img'); made.push(img); return img } })
    bar.lay([clipItem('picture', null, 'p-1')], null, true)
    const item = el('/p-1'), thumb = thumbOf(item)
    made[0]!.dispatchEvent(new Event('error'))
    expect([thumb.childElementCount, thumb.hasAttribute('data-shown')]).toEqual([0, false])
    expect(item.querySelector('svg path')!.getAttribute('d')).toBe(DATA.kinds.picture.glyph)
    item.click()
    expect(pressed.map(one => one.key)).toEqual(['/p-1'])
    // A late word from the same image changes nothing: it is out of the thumb.
    made[0]!.dispatchEvent(new Event('load'))
    expect(thumb.hasAttribute('data-shown')).toBe(false)
  })
})
