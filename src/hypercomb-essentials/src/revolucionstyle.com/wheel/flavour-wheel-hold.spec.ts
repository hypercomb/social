// revolucionstyle.com/wheel/flavour-wheel-hold.spec.ts
//
// THE ONE WHEEL, WHEREVER FLAVOUR IS CHOSEN OR SHOWN (W3-R16).
//
// What is proved here, in jsdom, against the bus the wheel listens on:
//   - a page holds the one wheel (`holdFlavourWheel`): null where nothing
//     listens; opened on what the page says, rising from the press; told the
//     whole selection after its own opening, never the value an earlier
//     opening left on the bus; let go when the wheel is set down by its own
//     hand or taken by another opening; closed once;
//   - the wheel's list is ONE list: the flavour seal and the wheel's artifact
//     deal the same function, and neither file keeps a copy;
//   - a stored flavour reads one way everywhere (`flavourOf`), and is shown
//     as the kit's paper tag with its family's hue (`flavourTag`);
//   - the wheel worn small draws every family in the look's hue and holds no
//     colour of its own.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { EffectBus } from '@hypercomb/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flavourHue } from '../decor/look/journal-look.js'
import { FLAVOR_CATEGORIES, FLAVOR_INDEX, FLAVOUR_STARTER, flavourAnswers, flavourOf } from './flavor-data.js'
import { FLAVOUR_TAG_CLASS, flavourTag, flavourWheelMark } from './flavour-tag.js'
import { holdFlavourWheel } from './flavour-wheel-hold.js'

const here = dirname(fileURLToPath(import.meta.url))
const REV = join(here, '..')

/** The wheel's service as far as a hold hears it: whether it is up. */
class StandInService extends EventTarget {
  visible = false
  up(on: boolean): void { this.visible = on; this.dispatchEvent(new Event('change')) }
}

describe('holding the one wheel from a page', () => {
  let service: StandInService
  let opened: unknown[]
  let closed: number
  let offs: (() => void)[]

  beforeEach(() => {
    service = new StandInService()
    ;(globalThis as { ioc?: unknown }).ioc = { get: (key: string) => key === '@revolucionstyle.com/FlavorWheelService' ? service : undefined }
    opened = []
    closed = 0
    offs = []
  })
  afterEach(() => {
    for (const off of offs.splice(0)) off()
    delete (globalThis as { ioc?: unknown }).ioc
  })
  /** The wheel's bee, as the bus sees it: it hears an opening and a closing, and is up between. */
  const wheel = (): void => {
    offs.push(EffectBus.on('wheel:open', payload => { opened.push(payload); service.up(true) }))
    offs.push(EffectBus.on('wheel:close', () => { closed++; service.up(false) }))
  }

  it('is null where no wheel listens: the page offers its own way instead', () => {
    expect(EffectBus.listens('wheel:open')).toBe(false)
    expect(holdFlavourWheel({ chosen: [], changed: () => undefined })).toBeNull()
  })

  it('opens the wheel on what the page says, rising from the press, and hands the page the whole selection after its own opening', () => {
    wheel()
    // An earlier opening's selection, kept on the bus: not this one's.
    EffectBus.emit('wheel:selection-changed', { selected: ['oak'] })
    const changed = vi.fn()
    const hold = holdFlavourWheel({ chosen: ['cedar', 'cedar', ' leather '], from: { left: 10, top: 20, width: 30, height: 40 }, changed })
    expect(hold).not.toBeNull()
    expect(opened).toEqual([{ profile: { selected: ['cedar', 'leather'] }, from: { left: 10, top: 20, width: 30, height: 40 } }])
    expect(changed).not.toHaveBeenCalled()
    EffectBus.emit('wheel:selection-changed', { selected: ['cedar', 'leather', 'black-pepper'] })
    expect(changed).toHaveBeenLastCalledWith(['cedar', 'leather', 'black-pepper'])
    hold!.close()
    hold!.close()
    expect(closed).toBe(1)
    // Let go: nothing more is handed to the page.
    EffectBus.emit('wheel:selection-changed', { selected: [] })
    expect(changed).toHaveBeenCalledTimes(1)
  })

  it('lets go when the wheel is set down by its own hand, and when another page takes it', () => {
    wheel()
    const away = vi.fn()
    const changed = vi.fn()
    holdFlavourWheel({ chosen: [], changed, away })
    // Escape, the rivet, a press off the disc: the service says it is down.
    service.up(false)
    expect(away).toHaveBeenCalledTimes(1)
    expect(closed).toBe(0)
    const second = vi.fn()
    holdFlavourWheel({ chosen: [], changed: vi.fn(), away: second })
    holdFlavourWheel({ chosen: ['oak'], changed: vi.fn() })
    expect(second).toHaveBeenCalledTimes(1)
    expect(closed).toBe(0)
  })
})

describe('the wheel\'s one list and one reading', () => {
  it('is dealt by the flavour seal and the wheel\'s artifact alike, and neither keeps a copy', async () => {
    const { flavourSeal } = await import('../decor/artifacts/seal/seals/flavour.js')
    const { wheelAnswers } = await import('../decor/artifacts/flavour-wheel/flavour-wheel-decor.js')
    expect(wheelAnswers).toBe(flavourAnswers)
    expect((await flavourSeal.aspect.choices()).map(one => one.id)).toEqual(FLAVOUR_STARTER.values.map(value => value.id))
    for (const file of ['decor/artifacts/seal/seals/flavour.ts', 'decor/artifacts/flavour-wheel/flavour-wheel-decor.ts']) {
      const code = readFileSync(join(REV, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
      expect(code, file).not.toMatch(/FLAVOR_INDEX\.values\(\)|FLAVOR_CATEGORIES/)
      expect(code, file).toMatch(/\bflavourAnswers\b/)
    }
  })

  it('reads a stored flavour one way: an id, an English name an older build wrote, and words the wheel does not hold', () => {
    const [id, found] = [...FLAVOR_INDEX.entries()][7]!
    expect(flavourOf(id)).toEqual({ stored: id, id, label: found.note.label, family: found.category.id })
    expect(flavourOf('Black Pepper')).toMatchObject({ id: 'black-pepper', family: FLAVOR_INDEX.get('black-pepper')!.category.id })
    expect(flavourOf('  smoked plum ')).toEqual({ stored: '  smoked plum ', id: '', label: 'smoked plum', family: '' })
  })

  it('shows a flavour as the kit\'s paper tag: cut, holed, its family\'s hue printed as its rule, its id and its stored spelling kept', () => {
    const tag = flavourTag(document, 'cedar', { as: 'button', chosen: true, note: '2' })
    expect(tag.tagName).toBe('BUTTON')
    expect(tag.classList.contains('hc-journal-tag')).toBe(true)
    expect(tag.classList.contains(FLAVOUR_TAG_CLASS)).toBe(true)
    expect(tag.dataset).toMatchObject({ mark: 'hole', cut: 'cut', chosen: 'true', flavour: 'cedar', stored: 'cedar' })
    expect(tag.style.getPropertyValue('--hc-tag-hue')).toBe(flavourHue(FLAVOR_INDEX.get('cedar')!.category.id))
    expect(tag.querySelector('.hc-journal-tag-words')!.textContent).toBe(flavourOf('cedar').label)
    expect(tag.querySelector('.hc-journal-tag-note')!.textContent).toBe('2')
    const written = flavourTag(document, 'smoked plum')
    expect(written.tagName).toBe('SPAN')
    expect(written.style.getPropertyValue('--hc-tag-hue')).toBe('')
    expect(written.dataset['flavour']).toBeUndefined()
  })

  it('wears the wheel small in every family\'s hue from the look, and keeps no colour of its own', () => {
    const mark = flavourWheelMark(document)
    expect(mark.getAttribute('aria-hidden')).toBe('true')
    const raw = mark.getAttribute('style') ?? ''
    for (const family of FLAVOR_CATEGORIES) expect(raw.toLowerCase()).toContain(flavourHue(family.id).toLowerCase())
    for (const file of ['flavour-tag.ts', 'flavour-wheel-hold.ts']) {
      expect(readFileSync(join(here, file), 'utf8'), file).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i)
    }
  })
})
