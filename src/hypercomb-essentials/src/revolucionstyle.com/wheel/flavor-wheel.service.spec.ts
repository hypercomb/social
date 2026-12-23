import { afterEach, describe, expect, it } from 'vitest'
import { EffectBus } from '@hypercomb/core'
import { FLAVOUR_STARTER, FLAVOR_CATEGORIES } from './flavor-data.js'
import { FlavorWheelService } from './flavor-wheel.service.js'

// THE WHEEL'S SELECTION, READ THROUGH THE CHOICES CONVENTION (W1-15, CT6).

afterEach(() => { delete (globalThis as { ioc?: unknown }).ioc })

describe('the flavour wheel service', () => {
  it('offers the flavour starter list', () => {
    const wheel = new FlavorWheelService()
    expect(wheel.word).toBe('flavour')
    expect(wheel.list).toBe(FLAVOUR_STARTER)
  })

  it('selects by id and keeps the id', () => {
    const wheel = new FlavorWheelService()
    wheel.toggle('black-pepper')
    expect(wheel.isSelected('black-pepper')).toBe(true)
    expect(wheel.profile).toEqual({ selected: ['black-pepper'] })
    expect(wheel.count).toBe(1)
  })

  it('counts two spellings of one flavour as one selection', () => {
    const wheel = new FlavorWheelService()
    wheel.toggle('Black Pepper')
    expect(wheel.profile.selected).toEqual(['black-pepper'])
    expect(wheel.isSelected('black-pepper')).toBe(true)
    wheel.toggle('black-pepper')
    expect(wheel.count).toBe(0)
  })

  it('opens a profile written before this build, holding English names, as the ids', () => {
    const wheel = new FlavorWheelService()
    const old = { selected: ['Black Pepper', 'Charred Wood', 'Dark Chocolate', 'cedar', 'cedar'] }
    wheel.open(old)
    expect(wheel.profile.selected).toEqual(['black-pepper', 'charred-wood', 'dark-chocolate', 'cedar'])
    expect(old.selected).toEqual(['Black Pepper', 'Charred Wood', 'Dark Chocolate', 'cedar', 'cedar'])
    expect(wheel.visible).toBe(true)
  })

  it('keeps a flavour the community added as it was typed, and joins its spellings', () => {
    const wheel = new FlavorWheelService()
    wheel.toggle('  Leather  Saddle ')
    expect(wheel.profile.selected).toEqual(['Leather Saddle'])
    expect(wheel.isSelected('leather-saddle')).toBe(true)
    wheel.toggle('LEATHER saddle')
    expect(wheel.count).toBe(0)
  })

  it('selects a whole family, and a second press clears it', () => {
    const wheel = new FlavorWheelService()
    const spice = FLAVOR_CATEGORIES.find(family => family.id === 'spice')!.flavors.map(flavour => flavour.id)
    wheel.toggle(spice[0])
    expect(wheel.isCategoryPartiallySelected(spice)).toBe(true)
    wheel.selectCategory(spice)
    expect(wheel.isCategoryFullySelected(spice)).toBe(true)
    expect(wheel.count).toBe(spice.length)
    wheel.selectCategory(spice)
    expect(wheel.count).toBe(0)
  })

  it('says when the selection changes', () => {
    const wheel = new FlavorWheelService()
    let changes = 0
    wheel.addEventListener('change', () => changes++)
    let last: unknown
    const off = EffectBus.on<{ selected: string[] }>('wheel:selection-changed', profile => { last = profile })
    wheel.toggle('honey')
    expect(changes).toBe(1)
    expect(last).toEqual({ selected: ['honey'] })
    off?.()
  })

  it('names a stored value: a starter flavour by its catalog word, anything else as typed', () => {
    const wheel = new FlavorWheelService()
    ;(globalThis as { ioc?: unknown }).ioc = {
      get: () => ({ t: (key: string) => (key === 'journal.choice.flavour.honey' ? 'Miel' : key) }),
    }
    expect(wheel.labelOf('honey')).toBe('Miel')
    expect(wheel.labelOf('Honey')).toBe('Miel')
    expect(wheel.labelOf('Leather Saddle')).toBe('Leather Saddle')
    expect(wheel.labelOf(42)).toBe('')
    expect(wheel.familyLabelOf('smoke-char')).toBe('Smoke char')
  })

  it('joins what people said with the starter list, starters first', () => {
    const wheel = new FlavorWheelService()
    const joined = wheel.choices([
      { text: 'Black Pepper', by: 'b' },
      { text: 'leather saddle', by: 'a' },
      { text: 'Leather Saddle', by: 'c' },
    ])
    expect(joined).toHaveLength(64)
    expect(joined.find(value => value.id === 'black-pepper')?.by).toEqual(['b'])
    expect(joined.at(-1)).toMatchObject({ key: 'leather-saddle', by: ['a', 'c'] })
  })
})
