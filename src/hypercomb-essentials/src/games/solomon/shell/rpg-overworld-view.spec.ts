import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SEVENFOLD_VALLEY, componentKey, type ShrineComponent, type WorldHooks } from '../places/rpg-overworld.js'
import { RpgOverworldView, shrinePolygon } from './rpg-overworld-view.js'
import { PLAYER_LOOK, wrenWalkerLook } from '../art/island-sprites.js'
import { BUILT_IN_LIVING } from '../places/living-built-ins.js'
import { EMPTY_LIVING, type LivingContent, type LivingPerson, type LivingProp, type LivingSecret } from '../places/living-world.js'

/** What the saved conversations hold, and what the model would answer. */
const talks = vi.hoisted(() => ({ saved: [] as { role: 'user' | 'assistant'; text: string; at: number }[], asked: [] as string[][], reply: (): Promise<string | null> => Promise.resolve(null) }))
vi.mock('../hive/resident-chat.js', () => {
  const talk = (residentId: string) => ({ kind: 'resident-talk', residentId, turns: [...talks.saved] })
  return {
    readResidentTalk: async (id: string) => talk(id),
    appendResidentTurn: async (id: string, role: 'user' | 'assistant', text: string) => { talks.saved.push({ role, text, at: Date.now() }); return talk(id) },
    askResident: (_resident: unknown, given: { turns: { text: string }[] }) => { talks.asked.push(given.turns.map(turn => turn.text)); return talks.reply() },
  }
})
const stopReveal = vi.hoisted(() => vi.fn())
vi.mock('../art/island-treasure.js', async original => ({ ...await original<object>(), playChestReveal: () => stopReveal }))

type Point = { x: number; y: number }
/** Twice the signed area of a polygon. */
const area = (points: readonly Point[]): number => points.reduce((sum, point, index) => {
  const next = points[(index + 1) % points.length]!
  return sum + point.x * next.y - next.x * point.y
}, 0) / 2
const distance = (point: Point): number => Math.hypot(point.x - 120, point.y - 120)

function hooks(owned: ShrineComponent[] = []): WorldHooks {
  const inventory = new Set(owned.map(componentKey))
  return { has: piece => inventory.has(componentKey(piece)), grantRelic: () => true, seat: () => true, onEntrance: vi.fn() }
}

it('previews live contributions, preserves selection and removes a withdrawn patch from an open plot', () => {
  const host = document.createElement('div')
  document.body.append(host)
  const trial = vi.fn()
  const view = new RpgOverworldView({ ...hooks(), seat: () => false, onTrial: trial })
  const offer = (letter: string) => ({
    host: 'example.org', sig: letter.repeat(64), pubkey: letter.repeat(64),
    stamp: { format: 'solomon:stamp:1' as const, width: 1, height: 1, cells: [{ col: 0, row: 0, tool: 'brick' as const }] },
  })
  try {
    view.mount(host)
    view.model.land('grove-plot')
    view.interact('grove-plot')
    const exhibit = host.querySelector<HTMLElement>('.sol-rpg-exhibit')!
    expect(exhibit.hidden).toBe(true)
    view.setPatches([offer('a'), offer('b')])
    expect(host.querySelectorAll('.sol-rpg-patch')).toHaveLength(4)
    const first = exhibit.textContent
    exhibit.querySelector('button')!.click()
    const second = exhibit.textContent
    expect(second).not.toBe(first)
    view.setPatches([offer('b'), offer('a')])
    expect(exhibit.textContent).toBe(second)
    view.setPatches([offer('c')])
    expect(exhibit.textContent).toContain('cccccccc')
    expect(exhibit.querySelector('button')!.hidden).toBe(true)
    host.querySelector<HTMLButtonElement>('.sol-rpg-primary')!.click()
    expect(trial).toHaveBeenCalledWith('grove-plot', expect.any(Boolean), expect.any(Function), offer('c').sig)
    view.setPatches([])
    expect(host.querySelectorAll('.sol-rpg-patch')).toHaveLength(0)
  } finally { view.dispose(); host.remove() }
})

it('links only completed waystones and accepts a non-linear route', () => {
  const host = document.createElement('div')
  document.body.append(host)
  const known = new Set<string>()
  const view = new RpgOverworldView({ ...hooks(), seat: () => false, knows: id => known.has(id),
    learn: id => known.add(id), onTrial: (_, __, won) => won() })
  try {
    view.mount(host)
    for (const id of ['cliff-plot', 'grove-plot']) {
      view.model.land(id)
      view.interact(id)
      expect(host.textContent).not.toContain('Travel to ')
      host.querySelector<HTMLButtonElement>('.sol-rpg-primary')!.click()
      expect(known.has('waystone:' + id)).toBe(true)
      if (known.size === 1) view.closeDialog()
    }
    const travel = [...host.querySelectorAll('button')].filter(b => b.textContent?.startsWith('Travel to '))
    expect(travel).toHaveLength(1)
    travel[0]!.click()
    expect(view.model.player).toMatchObject({ x: 162, y: 42 })
    known.add('waystone:lakeside-plot')
    known.add('waystone:tidewater-plot')
    view.model.land('dawn-shrine')
    host.querySelector<HTMLButtonElement>('.sol-rpg-secrets')!.click()
    expect(host.textContent).toContain('Beacon Call')
    expect([...host.querySelectorAll('button')].filter(b => b.textContent?.startsWith('Travel to '))).toHaveLength(4)
  } finally { view.dispose(); host.remove() }
})

describe('the shrine sigil is one hexagon', () => {
  it('draws a heart cell half the size of the rim, standing on a point', () => {
    const heart = shrinePolygon({ kind: 'hexagon' })
    expect(heart).toHaveLength(6)
    for (const point of heart) expect(distance(point)).toBeCloseTo(50, 6)
    expect(heart[0]!.x).toBeCloseTo(120, 6)
    expect(heart[0]!.y).toBeCloseTo(70, 6)
  })

  it('surrounds the heart with six wedges, each with its long side on the rim, that fill the hexagon', () => {
    const rim = 6 * 100 * 100 * Math.sqrt(3) / 4
    let covered = Math.abs(area(shrinePolygon({ kind: 'hexagon' })))
    for (let point = 0; point < 6; point++) {
      const wedge = shrinePolygon({ kind: 'triangle', point })
      expect(wedge).toHaveLength(4)
      expect(distance(wedge[0]!)).toBeCloseTo(100, 6)
      expect(distance(wedge[1]!)).toBeCloseTo(100, 6)
      expect(distance(wedge[2]!)).toBeCloseTo(50, 6)
      expect(distance(wedge[3]!)).toBeCloseTo(50, 6)
      // Outer side 100 (two heart sides), inner side 50, slanted sides 50.
      expect(Math.hypot(wedge[1]!.x - wedge[0]!.x, wedge[1]!.y - wedge[0]!.y)).toBeCloseTo(100, 6)
      expect(Math.hypot(wedge[2]!.x - wedge[3]!.x, wedge[2]!.y - wedge[3]!.y)).toBeCloseTo(50, 6)
      expect(Math.hypot(wedge[3]!.x - wedge[0]!.x, wedge[3]!.y - wedge[0]!.y)).toBeCloseTo(50, 6)
      covered += Math.abs(area(wedge))
    }
    expect(covered).toBeCloseTo(rim, 6)
  })
})

describe('the island view', () => {
  beforeEach(() => { vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null) })
  afterEach(() => { vi.restoreAllMocks() })

  it('names the shrine as a hexagon of wedges around a heart cell', () => {
    const host = document.createElement('div'); document.body.append(host)
    const view = new RpgOverworldView(hooks([{ kind: 'triangle', point: 0 }]))
    const dawn = SEVENFOLD_VALLEY.shrines.find(shrine => shrine.id === 'dawn-shrine')!
    try {
      view.mount(host); Object.assign(view.model.player, { x: dawn.x, y: dawn.y }); view.interact('dawn-shrine')
      const pattern = host.querySelector('.sol-rpg-shrine-pattern')
      expect(pattern?.getAttribute('aria-label')).toBe('Hexagon shrine: six wedges around one heart cell')
      expect(host.querySelector('.sol-rpg-pattern-key')?.textContent).toContain('Numbered wedges surround the heart cell (H)')
      expect(host.textContent).not.toMatch(/triangular|star of/i)
    } finally { view.dispose(); host.remove() }
  })

  it('lets the ground draw the caves it bakes, and keeps the sprites of everything else', () => {
    const host = document.createElement('div'); document.body.append(host)
    const view = new RpgOverworldView(hooks())
    const art = (name: string): HTMLCanvasElement | null => {
      const marker = [...host.querySelectorAll<HTMLElement>('.sol-rpg-place')].find(node => node.getAttribute('aria-label')?.startsWith(`${name},`))
      return marker?.querySelector('canvas') ?? null
    }
    try {
      view.mount(host)
      for (const dungeon of SEVENFOLD_VALLEY.dungeons) expect(art(dungeon.name)?.hidden, dungeon.id).toBe(true)
      for (const shrine of SEVENFOLD_VALLEY.shrines) expect(art(shrine.name)?.hidden, shrine.id).toBe(false)
      for (const sign of SEVENFOLD_VALLEY.signs) expect(art(sign.name)?.hidden, sign.id).toBe(false)
      const tower = SEVENFOLD_VALLEY.doors.find(door => door.look === 'tower')!
      expect(art(tower.name)?.hidden).toBe(false)
    } finally { view.dispose(); host.remove() }
  })

  it('walks Wren in the look she wears, and redraws her when it changes', () => {
    // Only Wren's own canvas draws here; it remembers every fill colour.
    const fills: unknown[] = []
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockImplementation(function (this: HTMLCanvasElement) {
      if (!this.classList.contains('sol-rpg-player')) return null
      const canvas = this
      const target: Record<string | symbol, unknown> = {}
      return new Proxy(target, {
        get(_, key) {
          if (key === 'canvas') return canvas
          if (key in target) return target[key]
          if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => ({ addColorStop: () => {} })
          return () => {}
        },
        set(_, key, value) { target[key] = value; if (key === 'fillStyle') fills.push(value); return true },
      }) as never
    } as never)
    const host = document.createElement('div'); document.body.append(host)
    const view = new RpgOverworldView(hooks())
    try {
      view.mount(host); view.refresh()
      expect(fills).toContain(PLAYER_LOOK.scarf)
      expect(fills).not.toContain(wrenWalkerLook('kiln-red-scarf').scarf)
      fills.length = 0
      view.setHeroLook('kiln-red-scarf')
      expect(fills).toContain(wrenWalkerLook('kiln-red-scarf').scarf)
      expect(fills).not.toContain(PLAYER_LOOK.scarf)
    } finally { view.dispose(); host.remove() }
  })

  it('marks a door with its look, so only a plain door wears the drawn door', () => {
    const host = document.createElement('div'); document.body.append(host)
    const view = new RpgOverworldView(hooks())
    try {
      view.mount(host)
      const doors = [...host.querySelectorAll<HTMLElement>('.sol-rpg-place-door')]
      const looks = doors.map(door => door.dataset['look'])
      for (const door of SEVENFOLD_VALLEY.doors) {
        const marker = doors.find(node => node.getAttribute('aria-label')?.startsWith(`${door.name},`))
        expect(marker?.dataset['look'], door.id).toBe(door.look)
      }
      expect(looks).toContain('pass')
      expect(host.querySelector('style')?.textContent).toContain('.sol-rpg-place-door[data-look]:not([data-look="door"])::before{display:none}')
    } finally { view.dispose(); host.remove() }
  })
})

describe('the living world on screen', () => {
  let host: HTMLDivElement
  let view: RpgOverworldView
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    host = document.createElement('div'); document.body.append(host)
    talks.saved.length = 0; talks.asked.length = 0; talks.reply = () => Promise.resolve(null); stopReveal.mockClear()
  })
  afterEach(() => { view.dispose(); host.remove(); vi.restoreAllMocks() })

  const settle = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 0))
  const sized = (): void => {
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(880)
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(520)
  }
  const mounted = (living: LivingContent = EMPTY_LIVING): RpgOverworldView => {
    view = new RpgOverworldView({ ...hooks(), living })
    view.mount(host)
    return view
  }
  const place = (id: string) => view.model.encounters.find(candidate => candidate.id === id)!
  const standBy = (id: string): void => { Object.assign(view.model.player, { x: place(id).x, y: place(id).y }) }
  const bubble = (id: string) => host.querySelector<HTMLElement>(`.sol-rpg-bubble.is-shown[data-for="${id}"]`)
  const say = (id: string, text: string): void => {
    bubble(id)!.querySelector<HTMLInputElement>('input')!.value = text
    bubble(id)!.querySelector<HTMLButtonElement>('.sol-rpg-chat-send')!.click()
  }
  const newcomer: LivingPerson = {
    id: 'pim', who: 'island/pim', name: 'Pim', role: 'Tinker', color: '#aabbcc', temper: 'Cheerful.', wants: 'Tin.', lines: ['Hello.'],
    stops: [{ hour: 0, world: SEVENFOLD_VALLEY.id, x: SEVENFOLD_VALLEY.start.x, y: SEVENFOLD_VALLEY.start.y, doing: 'idle' }],
  }
  const withNewcomer: LivingContent = { ...EMPTY_LIVING, persons: [newcomer] }
  const arrived = (): boolean => host.querySelector('.sol-rpg-place[aria-label^="Pim,"]') !== null

  it('still talks to everyone where they are after content that brings nobody new', () => {
    mounted(BUILT_IN_LIVING)
    view.setLiving({ ...BUILT_IN_LIVING, secrets: BUILT_IN_LIVING.secrets.slice(1) })
    view.model.clock.advance(360)
    view.update(0.1)
    const here = view.model.encounters.filter(candidate => candidate.kind === 'resident' && view.model.present(candidate.id))
    expect(here.length).toBeGreaterThan(4)
    for (const { id } of here) {
      standBy(id); view.interact(id); view.refresh()
      expect(bubble(id)?.style.left, id).toBe(`${place(id).x * 32}px`)
      view.dismiss()
    }
  })

  it('keeps the guide on a resident who walks after new content', () => {
    sized(); mounted(BUILT_IN_LIVING)
    view.setGuide('ode')
    const from = { x: place('ode').x, y: place('ode').y }
    view.setLiving({ ...BUILT_IN_LIVING, secrets: BUILT_IN_LIVING.secrets.slice(1) })
    const gone = (): number => Math.hypot(place('ode').x - from.x, place('ode').y - from.y)
    for (let hour = 0; hour < 24 && !(gone() > 5 && view.model.present('ode')); hour++) { view.model.clock.advance(30); view.update(0.1) }
    expect(gone()).toBeGreaterThan(5)
    // Stood beside him, the camera has him in view, so the mark is over him.
    for (let i = 0; i < 40; i++) { standBy('ode'); view.update(0.1) }
    const mark = host.querySelector<HTMLElement>('.sol-rpg-guide-mark')!
    expect(mark.hidden).toBe(false)
    expect(parseFloat(mark.style.left)).toBeCloseTo(place('ode').x * 40, 1)
  })

  it('holds the resident being spoken with, and lets them go however the chat closes', async () => {
    mounted()
    const speaking = vi.spyOn(view.model, 'speakingWith')
    const open = async (): Promise<void> => {
      speaking.mockClear(); standBy('tamsin'); view.interact(); await settle()
      expect(speaking.mock.calls).toEqual([['tamsin']])
    }
    await open(); view.interact()
    expect(speaking).toHaveBeenLastCalledWith(null)
    await open(); bubble('tamsin')!.querySelector<HTMLButtonElement>('.sol-rpg-chat-close')!.click()
    expect(speaking).toHaveBeenLastCalledWith(null)
    await open(); view.model.player.x += 6; view.refresh()
    expect(speaking).toHaveBeenLastCalledWith(null)
    await open(); view.dispose()
    expect(speaking).toHaveBeenLastCalledWith(null)
  })

  it('never puts a refusal in a resident\'s mouth', async () => {
    mounted(); standBy('tamsin'); view.interact('tamsin'); await settle()
    vi.spyOn(view.model, 'talk').mockReturnValue({ ok: false, message: 'Walk closer to speak with them.' })
    say('tamsin', 'Are you there?'); await settle()
    expect(talks.saved.map(turn => turn.text)).toContain('Are you there?')
    expect(JSON.stringify(talks.saved)).not.toContain('Walk closer')
    expect(bubble('tamsin')?.textContent).not.toContain('Walk closer')
    expect(host.querySelector('.sol-rpg-status')?.textContent).toContain('Walk closer')
  })

  it('leaves a chat closed when the answer comes late, and still saves it', async () => {
    let answer = (_text: string): void => {}
    talks.reply = () => new Promise(resolve => { answer = resolve })
    mounted(); standBy('tamsin'); view.interact('tamsin'); await settle()
    say('tamsin', 'What do you fish?'); await settle()
    view.dismiss(); answer('Herring.'); await settle()
    expect(view.isSpeaking).toBe(false)
    expect(talks.saved.at(-1)?.text).toBe('Herring.')
  })

  it('shows a rumour in the chat but does not save it', async () => {
    const rumour = 'When the bell rings, look under the pier.'
    const secret: LivingSecret = {
      id: 'pier', world: SEVENFOLD_VALLEY.id, name: 'The Pier', tier: 1, x: 5, y: 5, reach: 1, verb: 'search', needs: [],
      hints: [{ by: 'island/tamsin', text: rumour, needs: [] }], close: '', found: { words: '', items: [] }, gossip: '',
    }
    mounted({ ...EMPTY_LIVING, secrets: [secret] })
    standBy('tamsin'); view.interact('tamsin'); await settle()
    expect(bubble('tamsin')?.textContent).toContain(rumour)
    say('tamsin', 'Which pier?'); await settle()
    const shown = bubble('tamsin')!.textContent!
    expect(shown.indexOf(rumour)).toBeGreaterThan(-1)
    expect(shown.indexOf('Which pier?')).toBeGreaterThan(shown.indexOf(rumour))
    expect(talks.saved.map(turn => turn.text)).not.toContain(rumour)
    expect(talks.saved[0]?.text).toBe('Which pier?')
    // Whoever answers for them knows what they just said: it is what is being asked about.
    expect(talks.asked.at(-1)).toEqual([rumour, 'Which pier?'])
  })

  it('shows a line told of someone who has nothing to say, and does not save it as theirs', async () => {
    const quiet: LivingPerson = {
      id: 'zed', who: 'island/zed', name: 'Zed', role: 'Stranger', color: '#112233', temper: 'Quiet.', wants: 'Peace.', lines: [],
      stops: [{ hour: 0, world: SEVENFOLD_VALLEY.id, x: SEVENFOLD_VALLEY.start.x + 1, y: SEVENFOLD_VALLEY.start.y, doing: 'fishing' }],
    }
    mounted({ ...EMPTY_LIVING, persons: [quiet] })
    standBy('zed'); view.interact('zed'); await settle()
    expect(bubble('zed')?.textContent).toContain('Zed is busy fishing and only nods.')
    expect(talks.saved).toEqual([])
  })

  it('takes new people only once the chat is closed', async () => {
    mounted(); standBy('tamsin'); view.interact('tamsin'); await settle()
    const input = bubble('tamsin')!.querySelector<HTMLInputElement>('input')!
    input.value = 'half a thou'
    view.setLiving(withNewcomer); view.update(0.1)
    expect(bubble('tamsin')?.querySelector('input')).toBe(input)
    expect(input.value).toBe('half a thou')
    expect(arrived()).toBe(false)
    view.dismiss()
    expect(arrived()).toBe(true)
    expect(view.model.encounters.some(candidate => candidate.id === 'pim')).toBe(true)
  })

  it('takes new people only once an opened chest is closed, and hands them to the model if the view goes first', () => {
    mounted()
    const cache = SEVENFOLD_VALLEY.caches[0]!
    standBy(cache.id); view.interact(cache.id)
    expect(view.isDialogOpen).toBe(true)
    view.setLiving(withNewcomer)
    expect(view.isDialogOpen).toBe(true)
    expect(host.querySelector('[role=dialog]')).not.toBeNull()
    view.closeDialog()
    expect(arrived()).toBe(true)
    view.interact(cache.id); view.setLiving(EMPTY_LIVING); view.dispose()
    expect(view.model.encounters.some(candidate => candidate.id === 'pim')).toBe(false)
  })

  it('stops a running chest reveal when it is taken down', () => {
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockImplementation(function (this: HTMLCanvasElement) {
      return this.classList.contains('sol-rpg-treasure') ? {} : null
    } as never)
    mounted()
    const cache = SEVENFOLD_VALLEY.caches[0]!
    standBy(cache.id); view.interact(cache.id)
    expect(stopReveal).not.toHaveBeenCalled()
    view.dispose()
    expect(stopReveal).toHaveBeenCalledTimes(1)
  })

  it('fills the cue again after everyone is drawn anew', () => {
    mounted(); standBy('mira'); view.refresh()
    const words = host.querySelector('.sol-rpg-cue')?.textContent
    expect(words).toContain('Mira')
    view.setLiving(withNewcomer)
    expect(arrived()).toBe(true)
    // The newcomer stands at the start, not beside Mira, so the cue is the same one.
    expect(host.querySelector('.sol-rpg-cue')?.textContent).toBe(words)
  })

  it('spends nothing on props and glints that are off screen', () => {
    sized(); mounted()
    const { x, y } = view.model.player
    const props: LivingProp[] = [{ look: 'bonfire', x, y }, { look: 'bonfire', x: x + 60, y }]
    vi.spyOn(view.model.living, 'props').mockReturnValue(props)
    vi.spyOn(view.model.living, 'glints').mockReturnValue([{ id: 'near', x, y }, { id: 'far', x: x + 60, y }] as never)
    view.update(0.25); for (let i = 0; i < 5; i++) view.update(0.25)
    const near = host.querySelectorAll<HTMLElement>('.sol-rpg-prop'), glints = host.querySelectorAll<HTMLElement>('.sol-rpg-glint')
    expect(near).toHaveLength(1)
    expect(glints).toHaveLength(1)
    expect(near[0]!.hidden).toBe(false)
    expect(near[0]!.style.left).toBe(`${x * 40}px`)
    // Walk away: it is hidden once, and nothing more is written to it.
    view.model.player.x = x + 60; view.refresh()
    for (let i = 0; i < 20; i++) view.update(0.25)
    expect(near[0]!.hidden).toBe(true)
    expect(glints[0]!.hidden).toBe(true)
    const left = near[0]!.style.left
    near[0]!.style.left = '1px'
    for (let i = 0; i < 5; i++) view.update(0.25)
    expect(near[0]!.style.left).toBe('1px')
    near[0]!.style.left = left
    expect(host.querySelectorAll('.sol-rpg-prop:not([hidden])')).toHaveLength(1)
  })
})
