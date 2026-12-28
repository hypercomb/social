// revolucionstyle.com/decor/kit/answer-picture/answer-picture.spec.ts
//
// THE PLACE A PICTURE IS SHOWN IN. Nothing before the first frame; the room
// and the name as they were; a late picture in over 130 ms; the newest ask
// alone; never more than 8 ms of drawing in a frame; everything let go.

import { describe, expect, it } from 'vitest'
import type { AnswerPictureAsk, AnswerPictures } from '../decor.js'
import type { PaintCanvas } from '../canvas-texture.js'
import type { Spread } from '../spread.js'
import { LOOK } from '../../look/journal-look.js'
import {
  AT_ONCE_MS, CHOSEN_FADE_MS, EASEL_SPEND_MS, Easel, FRAME_DRAW_MS, LATE_FADE_MS, LESS_MOTION_FADE_MS,
  answerPicture, type AnswerPictureHands, type DecodedPicture,
} from './answer-picture.js'

/** Everything that was promised and can be kept, is. */
const settle = (): Promise<void> => new Promise(done => setTimeout(done, 0))

/** A page's clock and frames, turned by hand. */
function byHand(lessMotion = false) {
  let clock = 0
  let next = 1
  const frames = new Map<number, () => void>()
  const waiting = new Map<string, (bytes: Blob | null) => void>()
  const asked: string[] = []
  const closed: string[] = []
  const cancelled: number[] = []
  const names = new WeakMap<Blob, string>()
  const hands: AnswerPictureHands = {
    bytes: signature => {
      asked.push(signature)
      return new Promise(done => waiting.set(signature, done))
    },
    decode: async bytes => {
      const name = names.get(bytes) ?? ''
      const picture = document.createElement('canvas') as unknown as DecodedPicture & { width: number; height: number }
      picture.width = 20
      picture.height = 10
      ;(picture as { close?: () => void }).close = () => closed.push(name)
      return picture
    },
    frame: run => { frames.set(next, run); return next++ },
    cancelFrame: id => { cancelled.push(id); frames.delete(id) },
    now: () => clock,
    lessMotion: () => lessMotion,
  }
  return {
    hands, asked, closed, cancelled,
    pass: (ms: number): void => { clock += ms },
    /** One frame: everything asked for before it began. */
    frame(): void {
      const due = [...frames]
      frames.clear()
      for (const [, run] of due) run()
    },
    framesWaiting: (): number => frames.size,
    /** A shipped picture's bytes come. */
    async come(signature: string, there = true): Promise<void> {
      const bytes = there ? new Blob([signature]) : null
      if (bytes) names.set(bytes, signature)
      waiting.get(signature)?.(bytes)
      waiting.delete(signature)
      await settle()
    },
  }
}

interface Painted { steps: number; ended: boolean }

/** Pictures of answers 'a', 'b', 'c': a still each, and a painting of `steps` steps that take `stepMs` each. */
function pictures(page: ReturnType<typeof byHand>, steps = 3, stepMs = 0): AnswerPictures & { painted: Painted[] } {
  const painted: Painted[] = []
  return {
    painted,
    has: (id, like) => ['a', 'b', 'c'].includes(id) || ['a', 'b', 'c'].includes(like ?? ''),
    still: id => (['a', 'b', 'c'].includes(id) ? `sig-${id}` : null),
    source: ask => ({ id: ask.id, like: ask.like ?? null, seed: ask.seed, width: ask.width, height: ask.height }),
    paint(ask): Spread<PaintCanvas> {
      const mine: Painted = { steps: 0, ended: false }
      painted.push(mine)
      return (function* (): Spread<PaintCanvas> {
        try {
          for (let i = 0; i < steps; i++) {
            mine.steps++
            page.pass(stepMs)
            yield
          }
          const canvas = document.createElement('canvas')
          canvas.width = ask.width
          canvas.height = ask.height
          canvas.dataset['of'] = ask.id
          return { canvas, ctx: null as unknown as CanvasRenderingContext2D }
        } finally {
          mine.ended = true
        }
      })()
    },
  }
}

const ask = (id: string, more: Partial<AnswerPictureAsk> = {}): AnswerPictureAsk => ({ id, seed: 7, width: 396, height: 116, look: LOOK, ...more })

/** A chooser's row: a press whose name is its label, with a place for the picture. */
function row(label: string): { press: HTMLButtonElement; place: HTMLElement } {
  const press = document.createElement('button')
  const name = document.createElement('span')
  name.textContent = label
  const place = document.createElement('span')
  place.style.cssText = 'display:block;width:198px;height:58px'
  press.append(name, place)
  document.body.append(press)
  return { press, place }
}

describe('a place for an answer\'s picture', () => {
  it('does nothing before the first frame', () => {
    const page = byHand()
    const all = pictures(page)
    const { place } = row('Cedar')
    const slot = answerPicture(place, all, { hands: page.hands })
    slot.show(ask('a'))
    expect(place.children.length).toBe(0)
    expect(page.asked).toEqual([])
    expect(all.painted).toEqual([])
    expect(page.framesWaiting()).toBe(1)
    slot.dispose()
  })

  it('shows the shipped picture at once when it is there in the first frame, with no fade', async () => {
    const page = byHand()
    const { place } = row('Cedar')
    const slot = answerPicture(place, pictures(page), { hands: page.hands })
    slot.show(ask('a'), 'still')
    page.frame()
    expect(page.asked).toEqual(['sig-a'])
    page.pass(AT_ONCE_MS - 4)
    await page.come('sig-a')
    const layer = place.children[0] as HTMLCanvasElement
    expect(place.children.length).toBe(1)
    expect(layer.style.opacity).toBe('1')
    expect(layer.style.transition).not.toContain('opacity')
    slot.dispose()
  })

  it('brings a late picture in over 130 ms: the plain sheet until then, no box, no spinner', async () => {
    const page = byHand()
    const { place } = row('Cedar')
    const slot = answerPicture(place, pictures(page), { hands: page.hands })
    slot.show(ask('a'), 'still')
    page.frame()
    page.pass(400)
    expect(place.children.length).toBe(0)
    await page.come('sig-a')
    const layer = place.children[0] as HTMLCanvasElement
    expect(layer.style.transition).toBe(`opacity ${LATE_FADE_MS}ms linear`)
    expect(layer.style.opacity).toBe('1')
    expect(LATE_FADE_MS).toBe(130)
    slot.dispose()
  })

  it('keeps the room and the name: the same box, the label alone', async () => {
    const page = byHand()
    const { press, place } = row('Black pepper')
    const before = { width: place.style.width, height: place.style.height, display: place.style.display, name: press.textContent }
    const slot = answerPicture(place, pictures(page), { hands: page.hands })
    slot.show(ask('a'))
    page.frame()
    await page.come('sig-a')
    await settle()
    for (let i = 0; i < 4; i++) page.frame()
    expect(place.children.length).toBeGreaterThan(0)
    expect({ width: place.style.width, height: place.style.height, display: place.style.display, name: press.textContent }).toEqual(before)
    for (const layer of [...place.children] as HTMLElement[]) {
      expect(layer.getAttribute('aria-hidden')).toBe('true')
      expect(layer.style.position).toBe('absolute')
      expect(layer.style.pointerEvents).toBe('none')
      expect(layer.textContent).toBe('')
    }
    // nothing but the layers was added, and no word
    expect(place.querySelectorAll(':not(canvas)').length).toBe(0)
    slot.dispose()
  })

  it('shows nothing for an answer nobody described, and its picture for one that is like another', async () => {
    const page = byHand()
    const all = pictures(page)
    const { press, place } = row('My own')
    const slot = answerPicture(place, all, { hands: page.hands })
    slot.show(ask('my own'))
    page.frame()
    await settle()
    expect(place.children.length).toBe(0)
    expect(page.asked).toEqual([])
    expect(all.painted).toEqual([])
    expect(press.textContent).toBe('My own')
    slot.show(ask('my own', { like: 'b' }), 'still')
    page.frame()
    expect(page.asked).toEqual(['sig-b'])
    await page.come('sig-b')
    expect(place.children.length).toBe(1)
    slot.dispose()
  })

  it('lets the newest ask win: an older picture is let go unseen', async () => {
    const page = byHand()
    const all = pictures(page)
    const { place } = row('Cedar')
    const slot = answerPicture(place, all, { hands: page.hands })
    // two asks before a frame: only the second is ever begun
    slot.show(ask('a'), 'still')
    slot.show(ask('b'), 'still')
    page.frame()
    expect(page.asked).toEqual(['sig-b'])
    // a third while the second is still coming
    slot.show(ask('c'), 'still')
    page.frame()
    await page.come('sig-b')
    expect(place.children.length).toBe(0)
    expect(page.closed).toEqual(['sig-b'])
    await page.come('sig-c')
    expect(place.children.length).toBe(1)
    slot.dispose()
  })

  it('stops an older painting where it stands', async () => {
    const page = byHand()
    const all = pictures(page, 50, 2)
    const { place } = row('Cedar')
    const slot = answerPicture(place, all, { hands: page.hands })
    slot.show(ask('a'))
    page.frame()
    await settle()
    page.frame()
    expect(all.painted[0].steps).toBeGreaterThan(0)
    expect(all.painted[0].steps).toBeLessThan(50)
    slot.show(ask('b'))
    expect(all.painted[0].ended).toBe(true)
    const stood = all.painted[0].steps
    for (let i = 0; i < 80; i++) { page.frame(); await settle() }
    expect(all.painted[0].steps).toBe(stood)
    expect(all.painted[1].ended).toBe(true)
    expect([...place.querySelectorAll('canvas')].filter(layer => layer.dataset['of'] === 'a')).toEqual([])
    expect([...place.querySelectorAll('canvas')].filter(layer => layer.dataset['of'] === 'b').length).toBe(1)
    slot.dispose()
  })

  it('brings the entry\'s own picture in over the shipped one in 220 ms, and the shipped one goes', async () => {
    const page = byHand()
    const { place } = row('Cedar')
    const slot = answerPicture(place, pictures(page), { hands: page.hands })
    slot.show(ask('a'))
    page.frame()
    await page.come('sig-a')
    await settle()
    for (let i = 0; i < 3; i++) page.frame()
    const layers = [...place.children] as HTMLCanvasElement[]
    expect(layers.length).toBe(2)
    expect(layers[1].dataset['of']).toBe('a')
    expect(layers[1].style.transition).toBe(`opacity ${CHOSEN_FADE_MS}ms linear`)
    expect(layers[1].style.opacity).toBe('1')
    expect(layers[0].style.opacity).toBe('0')
    expect(CHOSEN_FADE_MS).toBe(220)
    // once it has gone out it is taken away
    page.pass(CHOSEN_FADE_MS + 1)
    page.frame()
    expect(place.children.length).toBe(1)
    slot.dispose()
  })

  it('cross fades in 130 ms where less motion is asked for', async () => {
    const page = byHand(true)
    const { place } = row('Cedar')
    const slot = answerPicture(place, pictures(page), { hands: page.hands })
    slot.show(ask('a'))
    page.frame()
    await page.come('sig-a')
    await settle()
    for (let i = 0; i < 3; i++) page.frame()
    const own = [...place.children].at(-1) as HTMLCanvasElement
    expect(own.style.transition).toBe(`opacity ${LESS_MOTION_FADE_MS}ms linear`)
    expect(LESS_MOTION_FADE_MS).toBe(130)
    slot.dispose()
  })

  it('starts nothing for the same ask again', async () => {
    const page = byHand()
    const all = pictures(page)
    const { place } = row('Cedar')
    const slot = answerPicture(place, all, { hands: page.hands })
    slot.show(ask('a'))
    page.frame()
    await page.come('sig-a')
    await settle()
    for (let i = 0; i < 3; i++) page.frame()
    page.pass(CHOSEN_FADE_MS + 1)
    page.frame()
    expect(page.framesWaiting()).toBe(0)
    slot.show(ask('a'))
    expect(page.framesWaiting()).toBe(0)
    for (let i = 0; i < 3; i++) page.frame()
    await settle()
    expect(all.painted.length).toBe(1)
    expect(page.asked).toEqual(['sig-a'])
    expect(place.children.length).toBe(1)
    slot.dispose()
  })

  it('never holds more than 8 ms of drawing in one frame, however many places paint', async () => {
    const page = byHand()
    const easel = new Easel(page.hands)
    const all = pictures(page, 40, 1.5)
    const slots = [row('One'), row('Two'), row('Three')].map(({ place }) => answerPicture(place, all, { hands: page.hands, easel }))
    slots.forEach((slot, i) => slot.show(ask(['a', 'b', 'c'][i])))
    page.frame()
    await settle()
    let frames = 0
    while (easel.waiting && frames < 400) {
      const before = page.hands.now()
      page.frame()
      expect(page.hands.now() - before).toBeLessThanOrEqual(FRAME_DRAW_MS)
      frames++
    }
    expect(easel.waiting).toBe(0)
    expect(easel.longest()).toBeLessThanOrEqual(FRAME_DRAW_MS)
    expect(EASEL_SPEND_MS).toBeLessThan(FRAME_DRAW_MS)
    // 120 steps of 1.5 ms are 180 ms of drawing: it took many frames
    expect(frames).toBeGreaterThan(20)
    expect(all.painted.every(one => one.steps === 40)).toBe(true)
    slots.forEach(slot => slot.dispose())
  })

  it('never waits on the GPU inside a frame: work that waits is left until the next', () => {
    const page = byHand()
    const easel = new Easel(page.hands)
    let waits = false
    let steps = 0
    let made: PaintCanvas | null = null
    const work = (function* (): Spread<PaintCanvas> {
      // two steps of its own, then three frames of waiting, then two more
      for (let i = 0; i < 2; i++) { steps++; yield }
      waits = true
      for (let i = 0; i < 3; i++) { steps++; yield }
      waits = false
      for (let i = 0; i < 2; i++) { steps++; yield }
      return { canvas: document.createElement('canvas'), ctx: null as unknown as CanvasRenderingContext2D }
    })()
    easel.put(work, done => { made = done }, () => waits)
    page.frame()
    // the two steps, and the first asking: then nothing more this frame, though there was time
    expect(steps).toBe(3)
    page.frame()
    expect(steps).toBe(4)
    page.frame()
    expect(steps).toBe(5)
    expect(made).toBeNull()
    page.frame()
    expect(steps).toBe(7)
    expect(made).not.toBeNull()
    expect(easel.waiting).toBe(0)
    expect(page.framesWaiting()).toBe(0)
  })

  it('begins no step that, as long as its steps have lately been, would carry the frame past 8 ms', () => {
    const page = byHand()
    const easel = new Easel(page.hands)
    const work = (function* (): Spread<PaintCanvas> {
      for (let i = 0; i < 12; i++) { page.pass(3.5); yield }
      return { canvas: document.createElement('canvas'), ctx: null as unknown as CanvasRenderingContext2D }
    })()
    easel.put(work, () => undefined)
    let frames = 0
    while (easel.waiting && frames < 50) { page.frame(); frames++ }
    // two steps of 3.5 ms are 7 ms; a third would be 10.5
    expect(easel.longest()).toBeLessThanOrEqual(FRAME_DRAW_MS)
    expect(frames).toBeGreaterThanOrEqual(6)
  })

  it('lets everything go on dispose', async () => {
    const page = byHand()
    const easel = new Easel(page.hands)
    const all = pictures(page, 50, 2)
    let held = 0
    const readied = Object.assign(all, {
      ready: async (): Promise<boolean> => true,
      hold: (): (() => void) => { held++; return () => { held-- } },
    })
    const { press, place } = row('Cedar')
    const slot = answerPicture(place, readied, { hands: page.hands, easel })
    slot.show(ask('a'))
    page.frame()
    await page.come('sig-a')
    await settle()
    page.frame()
    const layers = [...place.children] as HTMLCanvasElement[]
    expect(layers.length).toBe(1)
    expect(held).toBe(1)
    expect(easel.waiting).toBe(1)
    slot.show(ask('b'))
    slot.dispose()
    expect(place.children.length).toBe(0)
    expect(layers.every(layer => layer.width === 0 && layer.height === 0)).toBe(true)
    expect(easel.waiting).toBe(0)
    expect(all.painted.every(one => one.ended)).toBe(true)
    expect(page.framesWaiting()).toBe(0)
    expect(held).toBe(0)
    expect(press.textContent).toBe('Cedar')
    // what comes afterwards is let go unseen, and nothing more is begun
    slot.show(ask('c'))
    await page.come('sig-b')
    page.frame()
    expect(place.children.length).toBe(0)
    expect(page.framesWaiting()).toBe(0)
    slot.dispose()
  })
})
