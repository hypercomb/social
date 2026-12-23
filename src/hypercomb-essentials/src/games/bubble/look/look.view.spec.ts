// games/bubble/look/look.view.spec.ts
//
// The look's element: its sections drawn from a catalog, its switch through
// the desk's one PackageSwitch, an off pack shown as off, the full-screen
// contract taken and let go, Escape closing only the look, the seed preview
// through layOutCampaign with its marks, and the embedded instance's palette
// and way back. The composition, the plan and the seed reader are the parts
// lane's: here they answer what each case hands them.

import { createHash } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const fake = vi.hoisted(() => {
  const services = new Map<string, unknown>()
  const ioc = {
    register(key: string, value: unknown): void { services.set(key, value) },
    get: (key: string): unknown => services.get(key),
    whenReady(key: string, callback: (value: unknown) => void): void { if (services.has(key)) callback(services.get(key)) },
  }
  ;(window as unknown as { ioc: unknown }).ioc = ioc
  return {
    ioc,
    services,
    catalog: { rows: [], refused: [] } as { rows: unknown[]; refused: unknown[] },
    planned: { plan: null, items: [], notes: [] } as { plan: unknown; items: unknown[]; notes: string[] },
    laid: [] as unknown[],
    laidCalls: [] as unknown[][],
  }
})

vi.mock('../parts/compose.js', () => ({ composeParts: async () => fake.catalog }))
vi.mock('../parts/plan.js', () => ({ planCampaign: () => fake.planned }))
vi.mock('../parts/run-seed.js', () => ({ readRunSeed: (text: string) => (text === 'K7Q-3MZP' ? 42 : null) }))
vi.mock('../shell/honey-jar.js', () => ({ loadHoney: async () => 7 }))
vi.mock('../sound/tunes.js', () => ({ playTunePreview: () => () => undefined }))
vi.mock('../engine/campaign-plan.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../engine/campaign-plan.js')>()),
  layOutCampaign: (...args: unknown[]) => { fake.laidCalls.push(args); return fake.laid },
}))

import { EffectBus, I18N_IOC_KEY } from '@hypercomb/core'
import { RecordingContext } from '../art/scene-kit.test.js'
import { PASSIVE_LOOKS } from '../art/palette.js'
import { arenaPlan, arenaRound } from '../engine/arena.test.js'
import type { CampaignPlan, LaidRound, PlannedRound, PlannedWorld } from '../engine/campaign-plan.js'
import { KEEPSAKE_TRAPS, KEEPSAKE_TRIGGERS } from '../engine/constants.js'
import { createPlayer } from '../engine/player.js'
import { keepsakeHintText, taskCardText } from '../engine/task-fit.js'
import type { ItemEffect, PlannedItem, SectionLayout } from '../engine/types.js'
import { canonicalPartText } from '../parts/parts-format.js'
import type { PartKind, PartRow, PartValue } from '../parts/parts-format.js'
import { bubbleParts } from '../parts/parts-registry.js'
import type { PartSupplier } from '../parts/parts-key.js'
import { ROUND_ROWS } from '../rounds/round-format.js'
import type { RoundDefinition } from '../rounds/round-format.js'
import type { LookContext } from './look.drone.js'
import { BubbleLookElement, LOOK_SECTIONS, LOOK_TAG, LOOK_WINDOW, lookTaskText } from './look.view.js'

// Every canvas paints into a recording context: the real art runs, and nothing reaches a screen.
HTMLCanvasElement.prototype.getContext = function getContext(this: HTMLCanvasElement) {
  return new RecordingContext(this).ctx
} as unknown as HTMLCanvasElement['getContext']
if (!customElements.get(LOOK_TAG)) customElements.define(LOOK_TAG, BubbleLookElement)

// ── the parts ────────────────────────────────────────────────────────────

/** A row's signature: sha256 over the UTF-8 text, which equals SignatureService.sign for text. */
const sha = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex')
function row<K extends PartKind>(kind: K, value: PartValue[K], id = ''): PartRow<K> {
  const text = canonicalPartText(kind, value)
  return { kind, sig: sha(text), text, id, value }
}
const from = (name: string) => [{ name, standing: 'pack' as const, index: 0 }]

const item = (id: string, name: string, effect: ItemEffect, does = `${name} does`, weight = 0): PlannedItem =>
  ({ id, name, does, effect, look: effect, weight })
const ITEMS: PlannedItem[] = [
  item('hushbell', 'Hushbell', 'hushbell', 'Trapped pests sleep far longer'),
  item('waggle-compass', 'Waggle compass', 'waggle-compass', 'Stinger bubbles you pop fire at pests up, down, left, right'),
  item('reed-pipe', 'Reed pipe', 'reed-pipe', 'Your shots reach further'),
  item('thistle', 'Thistle', 'thistle', 'Blow a spray of bubbles', 2),
  item('clover', 'Clover', 'clover', 'Bubbles fly further', 3),
  item('wax-shield', 'Wax shield', 'wax-shield', 'One hit taken for you', 1),
]

const LAYOUT: SectionLayout = {
  id: 'standard', name: 'Standard', slots: 20, fixed: [1, 5, 10, 15, 20], tall: [10, 20],
  easy: [2, 3, 4, 6, 7, 8, 9], hard: [11, 12, 13, 14, 16, 17, 18, 19],
  gate: 5, challenge: 15, wander: 10, bonus: null, keepsakes: [3, 8, 13], tasks: [],
}
const planned = (definition: RoundDefinition): PlannedRound => ({ sig: sha(definition.id), definition })
const OPENER = arenaRound({}, { id: 'meadow-1', name: 'Meadow gate' })
const CLIMB = arenaRound({ 3: '.....D........................' }, { id: 'meadow-10', name: 'Meadow climb', goal: 'keys' }, ROUND_ROWS * 3)
const EASY = arenaRound({}, { id: 'meadow-e1', name: 'Easy one' })
const HARD = arenaRound({}, { id: 'meadow-h1', name: 'Hard one' })
const WORLD: PlannedWorld = {
  id: 'meadow', name: 'Meadow', look: 'meadow', layout: LAYOUT,
  fixed: { 1: planned(OPENER), 10: planned(CLIMB) }, easy: [planned(EASY)], hard: [planned(HARD)],
  bonus: [], gem: null, boss: null, maze: null, keepsakes: null, keepsakeNames: null, ladder: null,
  offers: [{ item: ITEMS[3], price: 4 }], tasks: [],
}
const PLAN: CampaignPlan = { ...arenaPlan(WORLD), items: ITEMS }

const opener = row('round', OPENER, OPENER.id)
const CATALOG = {
  rows: [
    { row: opener, from: from('games/bubble/packs/bubble-meadow') },
    { row: row('round', CLIMB, CLIMB.id), from: from('games/bubble/packs/bubble-meadow') },
    { row: row('world', { id: 'meadow', name: 'Meadow', look: 'meadow', section: 'standard' }, 'meadow'), from: from('built-in') },
    { row: row('place', { part: opener.sig, world: 'meadow', at: { kind: 'slot', slot: 1 } }), from: from('games/bubble/packs/bubble-meadow') },
    { row: row('offer', { item: 'thistle', price: 4, world: 'any' }), from: from('built-in') },
    {
      row: row('task', { id: 'chain-3', word: 'chain', count: 3, seconds: 20, pest: null, reward: { kind: 'points', look: 'berry', value: 500 }, world: 'any', tier: 'any' }, 'chain-3'),
      from: from('games/bubble/packs/bubble-tasks'),
    },
    {
      row: row('task', { id: 'trap-ants', word: 'trap', count: 3, seconds: 20, pest: 'ant', reward: { kind: 'points', look: 'berry', value: 300 }, world: 'any', tier: 'any' }, 'trap-ants'),
      from: from('games/bubble/packs/bubble-tasks'),
    },
    {
      row: row('keepsakes', { id: 'meadow-keepsakes', keepsakes: [
        { look: 'buttercup-locket', name: 'Buttercup locket' },
        { look: 'grass-whistle', name: 'Grass whistle' },
        { look: 'ladybird-button', name: 'Ladybird button' },
      ] }, 'meadow-keepsakes'),
      from: from('built-in'),
    },
    ...ITEMS.map(each => ({ row: row('item', each, each.id), from: from('built-in') })),
  ],
  refused: [{ from: 'games/bubble/packs/bubble-meadow', problems: ['meadow-9: it needs 26 rows'] }],
}

const supplier = (name: string, path: string | null, standing: PartSupplier['standing'], label: string): PartSupplier =>
  ({ name, path, standing, label, load: async () => [] })

// ── the services ─────────────────────────────────────────────────────────

interface Seen { modes: string[]; gate: string[]; back: string[]; keymap: string[]; toggled: string[]; opened: unknown[] }
let seen: Seen
let switchAnswer: { ok: boolean; live: boolean; reason: string | null }
let switchRefusal: string | null

function services(withSwitch = true): void {
  fake.services.clear()
  const owners: string[] = []
  fake.ioc.register('@diamondcoreprocessor.com/ModeRegistry', {
    enter: (mode: string, owner: string) => { if (mode === 'view:active') owners.push(owner); seen.modes.push(`enter ${mode} ${owner}`) },
    exit: (mode: string, owner: string) => { if (mode === 'view:active') owners.splice(owners.indexOf(owner), 1); seen.modes.push(`exit ${mode} ${owner}`) },
    ownersOf: () => [...owners],
  })
  fake.ioc.register('@diamondcoreprocessor.com/InputGate', {
    lock: (reason: string) => seen.gate.push(`lock ${reason}`),
    unlock: (reason: string) => seen.gate.push(`unlock ${reason}`),
  })
  fake.ioc.register('@diamondcoreprocessor.com/BackGesture', {
    register: (entry: { owner: string }) => { seen.back.push(`register ${entry.owner}`); return () => seen.back.push(`release ${entry.owner}`) },
  })
  fake.ioc.register('@hypercomb.social/Install', {
    installedSig: () => 'tree',
    nodesOf: async () => [
      { path: 'games/bubble', name: 'bubble', layerSig: '', bees: ['b'], children: [], description: 'The game', base: '' },
      { path: 'games/bubble/look', name: 'look', layerSig: '', bees: ['l'], children: [], description: 'The look', base: '' },
      { path: 'games/bubble/packs/bubble-meadow', name: 'bubble-meadow', layerSig: '', bees: ['m'], children: [], description: 'Meadow rounds', base: '' },
      { path: 'games/bubble/packs/bubble-pond', name: 'bubble-pond', layerSig: '', bees: ['p'], children: [], description: 'The pond world', base: '' },
      { path: 'games/bubble/packs/bubble-tasks', name: 'bubble-tasks', layerSig: '', bees: ['t'], children: [], description: 'Round tasks', base: '' },
    ],
    offUnits: () => new Set(['games/bubble/packs/bubble-pond']),
  })
  if (withSwitch) fake.ioc.register('@diamondcoreprocessor.com/PackageSwitch', {
    switchable: async () => switchRefusal,
    toggle: async (path: string) => { seen.toggled.push(path); return switchAnswer },
  })
}

const settled = async (): Promise<void> => { for (let i = 0; i < 6; i++) await new Promise(done => setTimeout(done, 0)) }

let look: BubbleLookElement
const shadow = (): ShadowRoot => look.shadowRoot as ShadowRoot
const all = (selector: string): HTMLElement[] => [...shadow().querySelectorAll<HTMLElement>(selector)]
const one = (selector: string): HTMLElement => {
  const found = shadow().querySelector<HTMLElement>(selector)
  if (!found) throw new Error(`no ${selector}`)
  return found
}
const texts = (selector: string): string[] => all(selector).map(node => node.textContent ?? '')
async function show(section: string): Promise<void> {
  one(`.lk-rail-item[data-section="${section}"]`).click()
  await settled()
}

beforeEach(() => {
  seen = { modes: [], gate: [], back: [], keymap: [], toggled: [], opened: [] }
  switchAnswer = { ok: true, live: true, reason: null }
  switchRefusal = null
  fake.catalog = CATALOG
  fake.planned = { plan: PLAN, items: ITEMS, notes: ['pond-1 left out: its world is off'] }
  fake.laid = []
  fake.laidCalls = []
  services()
  for (const each of bubbleParts.suppliers()) bubbleParts.remove(each.name)
  bubbleParts.add(supplier('built-in', null, 'built-in', 'Built into the game'))
  bubbleParts.add(supplier('games/bubble/packs/bubble-meadow', 'games/bubble/packs/bubble-meadow', 'pack', 'Meadow rounds'))
  bubbleParts.add(supplier('games/bubble/packs/bubble-tasks', 'games/bubble/packs/bubble-tasks', 'pack', 'Round tasks'))
})

afterEach(() => {
  EffectBus.emit('bubble-look:render', { open: false })
  look?.remove()
})

async function openLook(path = 'games/bubble'): Promise<void> {
  look = document.createElement(LOOK_TAG) as BubbleLookElement
  document.body.append(look)
  EffectBus.emit('bubble-look:render', { open: true, path })
  await settled()
}

describe('the look, full screen', () => {
  it('opens on the bus, and renders every section from the catalog', async () => {
    await openLook()
    expect(look.hasAttribute('open')).toBe(true)
    expect(texts('.lk-honey')).toEqual(['Honey: 7 pots'])
    expect(all('.lk-rail-item').map(node => node.dataset.section)).toEqual([...LOOK_SECTIONS])
    // Worlds: the scene, the order and the name, its 20 slots, the fixed ones ringed, the tall ones tall.
    expect(texts('.lk-world .lk-name')).toEqual(['1. Meadow'])
    expect(all('.lk-slot')).toHaveLength(20)
    expect(all('.lk-slot.lk-fixed').map(node => node.dataset.slot)).toEqual(['1', '10'])
    expect(all('.lk-slot.lk-tall').map(node => node.dataset.slot)).toEqual(['10', '20'])
    expect(one('.lk-slot[data-slot="2"]').title).toBe('Slot 2 · Warm-up pool')
    expect(one('.lk-slot[data-slot="11"]').title).toBe('Slot 11 · Main pool')
    expect(one('.lk-slot[data-slot="2"]').textContent).toBe('1')
    // Rounds: each with where it is placed.
    await show('rounds')
    expect(texts('.lk-round .lk-name')).toEqual(['Meadow gate', 'Meadow climb'])
    expect(all('.lk-round')[0].textContent).toContain('Meadow · Slot 1')
    // Tasks in the look's words.
    await show('tasks')
    expect(texts('.lk-task .lk-name')).toEqual(['Chain 3 pests in 20 s', 'Trap 3 ants in 20 s'])
    // Every section draws without throwing.
    for (const section of LOOK_SECTIONS) await show(section)
  })

  it('shows each source: the built-in always on, an on pack with its parts and problems, an off pack off', async () => {
    await openLook('games/bubble/packs/bubble-pond')
    expect(look.section).toBe('sources')
    const sources = all('.lk-source')
    expect(sources.map(node => node.dataset.source)).toEqual([
      'built-in', 'games/bubble/packs/bubble-meadow', 'games/bubble/packs/bubble-pond', 'games/bubble/packs/bubble-tasks',
    ])
    expect(sources[0].querySelector('.lk-always')?.textContent).toBe('Always on')
    expect(sources[0].querySelector('[role="switch"]')).toBeNull()
    expect(sources[1].textContent).toContain('3 parts')
    expect(sources[1].textContent).toContain('1 problem')
    expect(sources[1].querySelector('[role="switch"]')?.getAttribute('aria-checked')).toBe('true')
    // The pond is off: its description and "Off on this hive", and no count of parts.
    const pond = sources[2]
    expect(pond.classList.contains('lk-off')).toBe(true)
    expect(pond.getAttribute('aria-current')).toBe('true')
    expect(pond.textContent).toContain('The pond world')
    expect(pond.querySelector('.lk-off-here')?.textContent).toBe('Off on this hive')
    expect(pond.textContent).not.toContain('parts')
    expect(pond.querySelector('[role="switch"]')?.getAttribute('aria-checked')).toBe('false')
    // The look's own package is never a source.
    expect(sources.some(node => node.dataset.source === 'games/bubble/look')).toBe(false)
    // What the plan left out, and how to keep the mix.
    expect(texts('.lk-plan-note')).toEqual(['pond-1 left out: its world is off'])
    expect(shadow().textContent).toContain('Keep this mix: Save as a package on the hosts desk')
  })

  it('switches a pack through PackageSwitch.toggle, and says when a restart applies it', async () => {
    await openLook('games/bubble/packs/bubble-pond')
    switchAnswer = { ok: true, live: false, reason: null }
    one('.lk-source[data-source="games/bubble/packs/bubble-pond"] [role="switch"]').click()
    await settled()
    expect(seen.toggled).toEqual(['games/bubble/packs/bubble-pond'])
    const pond = one('.lk-source[data-source="games/bubble/packs/bubble-pond"]')
    expect(pond.querySelector('.lk-note')?.textContent).toContain('Applies after a restart')
    expect(pond.querySelector('.lk-restart')?.textContent).toBe('Restart')
  })

  it('names a refusal and sends the player to the hosts desk, drilled to the path', async () => {
    const opened: unknown[] = []
    const off = EffectBus.on('packages:open', payload => { opened.push(payload) })
    await openLook('games/bubble/packs/bubble-pond')
    opened.length = 0
    switchRefusal = 'a parent package is off'
    one('.lk-source[data-source="games/bubble/packs/bubble-pond"] [role="switch"]').click()
    await settled()
    expect(seen.toggled).toEqual([])
    const pond = one('.lk-source[data-source="games/bubble/packs/bubble-pond"]')
    expect(pond.querySelector('.lk-note')?.textContent).toContain('a parent package is off')
    ;(pond.querySelector('.lk-desk') as HTMLElement).click()
    await settled()
    expect(opened).toEqual([{ at: 'games/bubble/packs/bubble-pond' }])
    expect(look.hasAttribute('open')).toBe(false)
    off()
  })

  it('with no switch service, offers the hosts desk instead', async () => {
    services(false)
    await openLook('games/bubble/packs/bubble-pond')
    one('.lk-source[data-source="games/bubble/packs/bubble-pond"] [role="switch"]').click()
    await settled()
    expect(one('.lk-source[data-source="games/bubble/packs/bubble-pond"] .lk-desk').textContent).toBe('Switch it on the hosts desk')
  })

  it('takes the full-screen contract while open and lets every piece go on close', async () => {
    const keymap: string[] = []
    const offSuppress = EffectBus.on<{ reason: string }>('keymap:suppress', ({ reason }) => keymap.push(`suppress ${reason}`))
    const offUnsuppress = EffectBus.on<{ reason: string }>('keymap:unsuppress', ({ reason }) => keymap.push(`unsuppress ${reason}`))
    await openLook()
    expect(shadow().querySelector('style')?.textContent).toMatch(/:host\(\[open\]\)\{[^}]*position:fixed;inset:0;z-index:60002;/)
    expect(seen.modes).toEqual([`enter view:active ${LOOK_WINDOW}`])
    expect(seen.gate).toEqual([`lock ${LOOK_WINDOW}`])
    expect(seen.back).toEqual([`register ${LOOK_WINDOW}`])
    expect(keymap).toContain(`suppress ${LOOK_WINDOW}`)
    one('.lk-leave').click()
    await settled()
    expect(look.hasAttribute('open')).toBe(false)
    expect(seen.modes.at(-1)).toBe(`exit view:active ${LOOK_WINDOW}`)
    expect(seen.gate.at(-1)).toBe(`unlock ${LOOK_WINDOW}`)
    expect(seen.back.at(-1)).toBe(`release ${LOOK_WINDOW}`)
    expect(keymap.at(-1)).toBe(`unsuppress ${LOOK_WINDOW}`)
    offSuppress()
    offUnsuppress()
  })

  it('with the desk open under it, one Escape closes only the look', async () => {
    // The desk as it stands down for a view above it: the top `view:active` owner answers Escape.
    const modes = fake.ioc.get('@diamondcoreprocessor.com/ModeRegistry') as { enter(m: string, o: string): void; ownersOf(m: string): string[] }
    modes.enter('view:active', 'host-directory')
    let deskClosed = 0
    const desk = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (modes.ownersOf('view:active').at(-1) !== 'host-directory') return
      event.preventDefault()
      deskClosed++
    }
    window.addEventListener('keydown', desk, { capture: true })
    await openLook()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await settled()
    expect(look.hasAttribute('open')).toBe(false)
    expect(deskClosed).toBe(0)
    // The next Escape is the desk's.
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    expect(deskClosed).toBe(1)
    window.removeEventListener('keydown', desk, { capture: true })
  })

  it('cards every item with its words: the hushbell, the compass, the reed, the stages and the stir', async () => {
    await openLook()
    await show('items')
    const card = (id: string): HTMLElement => one(`.lk-item[data-item="${id}"]`)
    // The hushbell: three stalks, 1, 3 and 5 bells, and the note.
    const hushbell = card('hushbell')
    expect([...hushbell.querySelectorAll<HTMLElement>('.lk-stalk')].map(node => node.dataset.rounds)).toEqual(['1', '3', '5'])
    expect([...hushbell.querySelectorAll('.lk-stalk figcaption')].map(node => node.textContent)).toEqual(['1 round', '3 rounds', '5 rounds'])
    expect(hushbell.textContent).toContain('Grows now and then in a round. Never sold.')
    expect(hushbell.querySelectorAll('canvas')).toHaveLength(3)
    // The compass and the reed: name, does, and where they come from.
    const compass = card('waggle-compass')
    expect(compass.querySelector('.lk-name')?.textContent).toBe('Waggle compass')
    expect(compass.textContent).toContain('Stinger bubbles you pop fire at pests up, down, left, right')
    expect(compass.textContent).toContain('Dealt once in each world, in a round with stinger bubbles. Never sold.')
    const reed = card('reed-pipe')
    expect(reed.querySelector('.lk-name')?.textContent).toBe('Reed pipe')
    expect(reed.textContent).toContain('Your shots reach further')
    expect(reed.textContent).toContain('Dealt twice in each world. Never sold. Kept until you lose a bee.')
    // Every perk climbs stages; only the thistle stirs the pests.
    for (const perk of ['thistle', 'clover', 'reed-pipe']) expect(card(perk).textContent, perk).toContain('Taken again in a round: II, then III')
    expect(card('thistle').textContent).toContain('Pests stir while a bee holds it.')
    expect(card('clover').textContent).not.toContain('Pests stir')
    expect(card('wax-shield').textContent).not.toContain('Taken again')
    expect(card('waggle-compass').textContent).not.toContain('Taken again')
    // Growth weight and price.
    expect(card('thistle').textContent).toContain('Grows 2')
    expect(card('thistle').querySelector('.lk-price')?.textContent).toBe('4 pots')
  })

  it('cards each keepsake with its name and the trigger that grows it, in the HUD\'s own words', async () => {
    await openLook()
    await show('keepsakes')
    expect(texts('.lk-keepsakes .lk-figure figcaption')).toEqual(['Buttercup locket', 'Grass whistle', 'Ladybird button'])
    expect(texts('.lk-keepsakes .lk-figure .lk-trigger')).toEqual(
      KEEPSAKE_TRIGGERS.map(trigger => keepsakeHintText(trigger, KEEPSAKE_TRAPS)))
    expect(texts('.lk-keepsakes .lk-figure .lk-trigger')[1]).toBe(`trap ${KEEPSAKE_TRAPS} pests`)
  })

  it('reads a pest task as the intro card does, many pests by their plural', async () => {
    await openLook()
    await show('tasks')
    expect(texts('.lk-task .lk-name')).toContain('Trap 3 ants in 20 s')
    expect(texts('.lk-task .lk-name')).toContain(taskCardText({ word: 'trap', count: 3, seconds: 20, pest: 'ant' }))
    expect(lookTaskText({ word: 'trap', count: 1, seconds: 20, pest: 'giant-hornet' })).toBe('Trap 1 giant hornet in 20 s')
    // Another locale takes the hive's words, its pest many by the count.
    fake.ioc.register(I18N_IOC_KEY, {
      locale: 'fr',
      t: (key: string, params: Record<string, string | number>) => (key === 'look.task.trap' ? `Piégez ${params.count} ${params.pest}` : key),
    })
    expect(lookTaskText({ word: 'trap', count: 3, seconds: 20, pest: 'ant' })).toBe('Piégez 3 ants')
    expect(lookTaskText({ word: 'trap', count: 1, seconds: 20, pest: 'ant' })).toBe('Piégez 1 ant')
  })

  it('shows what each item does and its effect as words on its card', async () => {
    await openLook()
    await show('items')
    const lines = [...one('.lk-item[data-item="clover"]').querySelectorAll('.lk-line')].map(node => node.textContent)
    expect(lines).toContain('Bubbles fly further')
    expect(lines).toContain('clover')
  })

  it('closes the sound it made when the look is taken away', async () => {
    const closed: number[] = []
    class FakeAudio { close(): Promise<void> { closed.push(1); return Promise.resolve() } }
    vi.stubGlobal('AudioContext', FakeAudio)
    try {
      await openLook()
      await show('sounds')
      one('.lk-listen').click()
      expect(closed).toEqual([])
      look.remove()
      expect(closed).toEqual([1])
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('cards each climb goal with its icon and where the run climbs to it', async () => {
    await openLook()
    await show('climbs')
    expect(all('.lk-climb').map(node => node.dataset.goal)).toEqual(['keys', 'levers', 'tide', 'carry'])
    expect(texts('.lk-climb .lk-name')).toEqual(['Pollen keys', 'Levers and gates', 'Honey tide', 'Royal jelly'])
    expect(one('.lk-climb[data-goal="keys"]').textContent).toContain('Meadow · Slot 10')
    expect(one('.lk-climb[data-goal="tide"]').textContent).not.toContain('Slot')
  })

  it('previews a seed through layOutCampaign, marking each bell in its colour, every long hold, the compass and the reeds', async () => {
    const at = (slot: number, over: Partial<LaidRound> = {}): LaidRound => ({
      definition: slot === 10 ? CLIMB : EASY, sig: sha(`laid-${slot}`), world: 0, slot, tier: slot === 1 || slot === 10 ? 'fixed' : 'easy',
      task: null, wander: null, bonus: null, keepsake: -1, shop: [], trapHold: 1, passive: null, compass: null, reed: null, ...over,
    })
    fake.laid = [
      at(1),
      at(2, { trapHold: 2.5, passive: { kind: 'hushbell', item: ITEMS[0], rounds: 3 } }),
      at(3, { reed: ITEMS[2], trapHold: 1.5 }),
      at(5, { compass: ITEMS[1] }),
      at(10, { reed: ITEMS[2] }),
    ]
    await openLook()
    await show('run')
    const field = one('.lk-seed-field') as HTMLInputElement
    field.value = 'nonsense'
    ;(one('.lk-seed') as HTMLFormElement).requestSubmit()
    await settled()
    expect(texts('.lk-bad')).toEqual(['A seed is seven letters and digits'])
    expect(fake.laidCalls).toEqual([])

    ;(one('.lk-seed-field') as HTMLInputElement).value = 'K7Q-3MZP'
    ;(one('.lk-seed') as HTMLFormElement).requestSubmit()
    await settled()
    expect(fake.laidCalls).toEqual([[PLAN, 42, 1]])
    expect(all('.lk-run-cell').map(node => node.dataset.slot)).toEqual(['1', '2', '3', '5', '10'])
    const cell = (slot: number): HTMLElement => one(`.lk-run-cell[data-slot="${slot}"]`)
    const bell = cell(2).querySelector<HTMLElement>('.lk-mark-bell')
    expect(bell?.dataset.rounds).toBe('3')
    const colour = PASSIVE_LOOKS.hushbell.colour(3)
    const probe = document.createElement('span')
    probe.style.background = colour
    expect(bell?.style.background).toBe(probe.style.background)
    expect(all('.lk-mark-bell')).toHaveLength(1)
    // A "z" on every slot whose hold is above 1, and only there.
    expect(all('.lk-run-cell').filter(node => node.querySelector('.lk-mark-z')).map(node => node.dataset.slot)).toEqual(['2', '3'])
    // The compass's slot, with its icon; the two reed slots.
    expect(all('.lk-run-cell').filter(node => node.querySelector('.lk-mark-compass')).map(node => node.dataset.slot)).toEqual(['5'])
    expect(cell(5).querySelector('.lk-mark-compass canvas')).not.toBeNull()
    expect(all('.lk-run-cell').filter(node => node.querySelector('.lk-mark-reed')).map(node => node.dataset.slot)).toEqual(['3', '10'])
    // The climb is tall.
    expect(cell(10).classList.contains('lk-tall')).toBe(true)
  })

  it('says the game plays its own campaign when no world is complete', async () => {
    fake.planned = { plan: null, items: [], notes: [] }
    await openLook()
    expect(texts('.lk-empty')).toEqual(['No parts are on: the game plays its own campaign'])
  })
})

describe('the look, embedded in the game', () => {
  let backs: number
  async function embed(): Promise<void> {
    backs = 0
    const player = createPlayer(0)
    player.powers.clover = true
    player.perkSources.clover = { how: 'power-up', row: 'clover' }
    const context: LookContext = {
      game: () => ({ players: [player], playerCount: 1, seed: 0, lap: 1, roundIndex: 0 }) as never,
      plan: () => fake.planned as never,
      honey: () => 12,
      back: () => { backs++ },
    }
    look = document.createElement(LOOK_TAG) as BubbleLookElement
    look.setAttribute('embedded', '')
    ;(look as unknown as { context: LookContext }).context = context
    document.body.append(look)
    await settled()
  }

  it('takes the game\'s palette, opens on what the bees hold, and its Back and Escape go back to the options', async () => {
    await embed()
    expect(shadow().querySelector('style')?.textContent).toContain('var(--bb-ink')
    expect(shadow().querySelector('style')?.textContent).toContain('var(--bb-accent')
    expect(texts('.lk-honey')).toEqual(['Honey: 12 pots'])
    expect(all('.lk-rail-item').map(node => node.dataset.section)).toEqual(['held', ...LOOK_SECTIONS])
    expect(look.section).toBe('held')
    const held = one('.lk-held')
    expect(held.textContent).toContain('Clover')
    expect(held.textContent).toContain('From Clover')
    // No full-screen contract embedded.
    expect(seen.modes).toEqual([])
    expect(seen.gate).toEqual([])
    one('.lk-leave').click()
    expect(backs).toBe(1)
    one('.lk-rail-item[data-section="items"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true, cancelable: true }))
    expect(backs).toBe(2)
    // An Escape elsewhere on the page is not the look's.
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    expect(backs).toBe(2)
  })

  it('never opens on the bus', async () => {
    await embed()
    EffectBus.emit('bubble-look:render', { open: true, path: 'games/bubble' })
    await settled()
    expect(look.hasAttribute('open')).toBe(false)
    expect(seen.modes).toEqual([])
  })
})
