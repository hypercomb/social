// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { answerRuler, type RulerStop } from './answer-ruler.js'

const STOPS: RulerStop[] = ['early', 'plain', 'long', 'down'].map(id => ({ id, label: `Ran ${id}` }))
afterEach(() => { document.body.replaceChildren(); vi.restoreAllMocks() })

function lay(at = 1, dir = 'ltr') {
  const said: string[] = []
  document.body.dir = dir
  const ruler = answerRuler({ host: document.body, called: 'Canoed', stops: STOPS, at, moving: one => said.push(`~${one.id}`), settled: one => said.push(one.id) })
  document.body.append(ruler.node)
  ruler.node.querySelector<HTMLElement>('[role="slider"]')!.style.direction = dir
  const track = ruler.node.querySelector<HTMLElement>('[role="slider"]')!
  track.setPointerCapture = () => {}
  for (const one of [track, track.firstElementChild as HTMLElement]) one.getBoundingClientRect = () => ({ left: 0, right: 300, width: 300, top: 0, bottom: 44, height: 44, x: 0, y: 0, toJSON: () => '' })
  const point = (type: string, x: number): void => { track.dispatchEvent(new MouseEvent(type, { clientX: x, bubbles: true, cancelable: true })) }
  const key = (name: string): void => { track.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })) }
  return { ruler, track, said, point, key, name: () => ruler.node.querySelector('.hc-journal-ruler-name')!.textContent }
}

describe('the ruler under an answer', () => {
  it('is a slider that reads out its stop by name', () => {
    const { track, name } = lay()
    expect([track.getAttribute('aria-label'), track.getAttribute('aria-valuetext'), track.getAttribute('aria-valuenow'), track.getAttribute('aria-valuemax')]).toEqual(['Canoed', 'Ran plain', '2', '4'])
    expect(name()).toBe('Ran plain')
  })

  it('says each stop it passes, and settles where it is let go of', () => {
    const { said, point, name } = lay()
    point('pointerdown', 100); point('pointermove', 205); point('pointermove', 299)
    expect(said.filter(one => !one.startsWith('~')), 'nothing is kept before it is let go of').toEqual([])
    expect(said).toContain('~long')
    expect(name()).toBe('Ran down')
    point('pointerup', 299)
    expect(said.at(-1)).toBe('down')
  })

  it('goes back where the press is taken away', () => {
    const { said, point, name } = lay()
    point('pointerdown', 299); point('pointercancel', 299)
    expect(name()).toBe('Ran plain')
    expect(said.at(-1)).toBe('plain')
  })

  it('is moved a stop at a time by the arrows, to its ends by Home and End', () => {
    const { said, key, track } = lay()
    key('ArrowRight'); expect(said.at(-1)).toBe('long')
    key('End'); expect(said.at(-1)).toBe('down')
    const held = said.length
    key('ArrowRight'); expect(said, 'there is nothing after the last').toHaveLength(held)
    key('Home'); expect(track.getAttribute('aria-valuetext')).toBe('Ran early')
  })

  it('lies the other way where the words do', () => {
    const { key, point, track } = lay(1, 'rtl')
    key('ArrowLeft'); expect(track.getAttribute('aria-valuetext')).toBe('Ran long')
    point('pointerdown', 299); expect(track.getAttribute('aria-valuetext')).toBe('Ran early')
  })

  it('is stood at a stop without a word', () => {
    const { ruler, said, name } = lay()
    ruler.stand(3)
    expect([name(), said]).toEqual(['Ran down', []])
  })
})
