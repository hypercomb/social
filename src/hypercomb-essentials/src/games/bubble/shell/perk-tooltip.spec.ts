// games/bubble/shell/perk-tooltip.spec.ts
//
// The tooltip's words, read from the item rows and the stage tables, and the
// element: the mouse, a touch hold that swallows its click, and the role and
// aria wiring. The HUD's boxes are handed in by a mock, so the cases do not
// wait on the HUD's own layout.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const hud = vi.hoisted(() => ({ perks: [] as unknown[], passives: [] as unknown[] }))
vi.mock('../art/hud.js', () => ({
  perkIconBoxes: () => hud.perks,
  passiveIconBoxes: () => hud.passives,
}))

import { CLOVER_RANGE_OF, STIR_NAP_OF, STIR_PACE_OF, THISTLE_FAN_OF, WING_TIME_OF } from '../engine/constants.js'
import type { GameReadout, PassiveState, PlannedItem, PlayerState } from '../engine/types.js'
import { BEE_SWITCHES, plainPerkStages } from '../engine/types.js'
import {
  HOLD_LINGER_MS, PerkTooltip, perkTooltipWords, PRESS_HOLD_MS, stageLineText, thistleStirLineText, type TooltipBox, wingLineText,
} from './perk-tooltip.js'

const row = (id: string, name: string, does: string, effect: string): PlannedItem =>
  ({ id, name, does, effect, look: effect, weight: 0 }) as PlannedItem

const ROWS: readonly PlannedItem[] = [
  row('clover', 'Clover', 'bubbles go farther', 'clover'),
  row('wings', 'Wings', 'hold jump in the air to spend one tank of flight', 'wings'),
  row('mint', 'Mint', 'blow quicker', 'mint'),
  row('thistle', 'Thistle', 'three bubbles in a fan', 'thistle'),
  row('reed', 'Reed pipe', 'unlocks Medium and Long range', 'reed-pipe'),
  row('compass', 'Waggle compass', 'stinger bubbles aim at pests', 'waggle-compass'),
  row('bell', 'Hushbell', 'Trapped pests sleep far longer', 'hushbell'),
  row('shield', 'Wax shield', 'pests bounce off you for a while', 'wax-shield'),
]

function bee(fields: Partial<PlayerState> = {}): PlayerState {
  const switches = Object.fromEntries(BEE_SWITCHES.map(key => [key, true]))
  const powers = Object.fromEntries(BEE_SWITCHES.map(key => [key, false]))
  return {
    slot: 0, phase: 'playing', grounded: true, wing: 1, wingCapacity: WING_TIME_OF[1], shield: 0, shieldFrom: null, compass: null,
    rangeStop: 0, perkSources: {}, perkStages: plainPerkStages(), powers, settings: { switches, shotDistance: 1 },
    ...fields,
  } as unknown as PlayerState
}

function holding(perks: Record<string, number>, fields: Partial<PlayerState> = {}): PlayerState {
  const player = bee(fields)
  for (const [perk, stage] of Object.entries(perks)) {
    ;(player.powers as unknown as Record<string, boolean>)[perk] = true
    ;(player.perkStages as Record<string, number>)[perk] = stage
  }
  return player
}

function readout(players: PlayerState[], fields: Partial<GameReadout> = {}): GameReadout {
  return { state: 'playing', players, playerCount: players.length, detour: null, ...fields } as unknown as GameReadout
}

const perkBox = (power: string, slot = 0): TooltipBox => ({ slot, power, x: 100, y: 20, w: 10, h: 10 }) as TooltipBox
const passiveBox = (passive: Partial<PassiveState>): TooltipBox =>
  ({ passive: { kind: 'hushbell', row: 'bell', rounds: 3, roundsLeft: 3, fresh: false, ...passive }, x: 10, y: 60, w: 12, h: 12 }) as TooltipBox

describe('the words over a perk', () => {
  it('names the row, says what it does, its switch and where it came from', () => {
    const player = holding({ clover: 1 }, { perkSources: { clover: { how: 'shop', row: 'clover' } } })
    expect(perkTooltipWords(readout([player]), perkBox('clover'), ROWS)).toEqual(['Clover', 'bubbles go farther', 'On', 'Bought in the shop'])
    player.settings.switches.clover = false
    expect(perkTooltipWords(readout([player]), perkBox('clover'), ROWS)).toContain('Off in the options')
  })

  it('names each source', () => {
    const sources = [
      [{ how: 'power-up', row: null }, 'From a power-up'],
      [{ how: 'lucky', row: null }, 'A lucky secret'],
      [{ how: 'task', row: null }, 'A task\'s reward'],
      [{ how: 'skill', row: null, skill: 'chains' }, 'Earned by skill: chain pops'],
    ] as const
    for (const [source, words] of sources) {
      const player = holding({ mint: 1 }, { perkSources: { mint: source } })
      expect(perkTooltipWords(readout([player]), perkBox('mint'), ROWS).at(-1)).toBe(words)
    }
  })

  it('at clover II says the numeral and how much farther, and when it goes back', () => {
    const player = holding({ clover: 2 })
    const words = perkTooltipWords(readout([player]), perkBox('clover'), ROWS)
    expect(words[0]).toBe('Clover II')
    expect(words[2]).toBe('Clover II this round: 33% farther than Clover I. Back to Clover I when the round ends.')
    const n = Math.round((CLOVER_RANGE_OF[3] / CLOVER_RANGE_OF[1] - 1) * 100)
    expect(stageLineText('clover', 3)).toBe(`Clover III this round: ${n}% farther than Clover I. Back to Clover I when the round ends.`)
    expect(n).toBe(67)
  })

  it('says stage I as it always has, with no stage line', () => {
    const player = holding({ clover: 1 })
    expect(perkTooltipWords(readout([player]), perkBox('clover'), ROWS)[0]).toBe('Clover')
    expect(stageLineText('clover', 1)).toBeNull()
  })

  it('reads the mint, thistle and wings lines from the tables', () => {
    expect(stageLineText('mint', 2)).toBe('Mint II this round: hold to keep blowing; bubbles fly out 20% faster. Back to Mint I when the round ends.')
    expect(stageLineText('mint', 3)).toBe('Mint III this round: hold to keep blowing, faster; bubbles fly out 40% faster. Back to Mint I when the round ends.')
    expect(stageLineText('thistle', 2)).toBe(`Thistle II this round: up to ${1 + THISTLE_FAN_OF[2]} bubbles a blow. Back to Thistle I when the round ends.`)
    expect(stageLineText('wings', 2)).toBe(`Wings II this round: a 13.3 s tank, flying across 15% faster. Back to Wings I when the round ends.`)
    expect(stageLineText('wings', 3)).toBe('Wings III this round: a 13.3 s tank, flying across 25% faster. Back to Wings I when the round ends.')
  })

  it('reads the five newer stacks from the tables', () => {
    expect(stageLineText('nectar', 2)).toBe('Nectar II this round: 7% faster than Nectar I. Back to Nectar I when the round ends.')
    expect(stageLineText('nectar', 3)).toContain('15% faster')
    expect(stageLineText('shoe', 2)).toBe('Shoe II this round: runs 9% faster than Shoe I. Back to Shoe I when the round ends.')
    expect(stageLineText('shoe', 3)).toContain('runs 19% faster')
    expect(stageLineText('umbrella', 2)).toBe('Umbrella II this round: falls 20% slower than Umbrella I. Back to Umbrella I when the round ends.')
    expect(stageLineText('umbrella', 3)).toContain('falls 33% slower')
    expect(stageLineText('rose', 2)).toBe('Rose II this round: pulls treats from 7.5 tiles. Back to Rose I when the round ends.')
    expect(stageLineText('rose', 3)).toContain('from 9 tiles')
    expect(stageLineText('reed-pipe', 2)).toBe('Reed pipe II this round: Long flies 2.5 shots. Back to Reed pipe I when the round ends.')
    expect(stageLineText('reed-pipe', 3)).toContain('Long flies 3 shots')
  })

  it('gives the thistle its stir line while it is held on', () => {
    const player = holding({ thistle: 1 })
    expect(perkTooltipWords(readout([player]), perkBox('thistle'), ROWS)).toContain('While you hold it, pests move 10% faster and wake 15% sooner')
    player.settings.switches.thistle = false
    expect(perkTooltipWords(readout([player]), perkBox('thistle'), ROWS).some(line => line.startsWith('While you hold it'))).toBe(false)
  })

  it('adds the wing line after the switch line: full, a share, refilling, empty in the air', () => {
    const player = holding({ wings: 1 })
    const words = perkTooltipWords(readout([player]), perkBox('wings'), ROWS)
    expect(words.slice(-2)).toEqual(['On', 'Flight tank: full'])
    expect(wingLineText({ wing: 0.4 })).toBe('Flight tank: 40%')
    expect(wingLineText({ wing: 0 })).toBe('Flight tank: 0%')
  })

  it('over the reed: its name, does, the range now and how to change it, the switch, and no source', () => {
    const player = holding({ 'reed-pipe': 1 }, { rangeStop: 2, perkSources: { 'reed-pipe': { how: 'dealt', row: 'reed' } } })
    expect(perkTooltipWords(readout([player]), perkBox('reed-pipe'), ROWS)).toEqual([
      'Reed pipe', 'unlocks Medium and Long range', 'Range now: Long. Change it as you play: L, pad Y.', 'On',
    ])
    expect(perkTooltipWords(readout([player]), perkBox('reed-pipe'), ROWS, true)[2])
      .toBe('Range now: Long. Change it as you play: L, pad Y or the range button.')
    const two = readout([player, holding({}, { slot: 1 })])
    expect(perkTooltipWords(two, perkBox('reed-pipe'), ROWS)[2]).toBe('Range now: Long. Change it as you play: /, pad Y.')
  })

  it('over the compass: its row, then this round only, with no switch and no source', () => {
    const player = bee({ compass: 'compass' })
    expect(perkTooltipWords(readout([player]), perkBox('waggle-compass'), ROWS)).toEqual([
      'Waggle compass', 'stinger bubbles aim at pests', 'This round only: gone when the round ends or you lose a bee',
    ])
    const other = [row('aimer', 'Aimer', 'aims', 'waggle-compass')]
    expect(perkTooltipWords(readout([bee({ compass: 'gone' })]), perkBox('waggle-compass'), other).slice(0, 2)).toEqual(['Aimer', 'aims'])
    expect(perkTooltipWords(readout([bee({ compass: 'gone' })]), perkBox('waggle-compass'), [])).toEqual([
      'Waggle compass', 'This round only: gone when the round ends or you lose a bee',
    ])
  })

  it('over the wax shield: the seconds left in place of a switch', () => {
    const player = bee({ shield: 4.2, shieldFrom: { how: 'shop', row: 'shield' } })
    expect(perkTooltipWords(readout([player]), perkBox('wax-shield'), ROWS)).toEqual([
      'Wax shield', 'pests bounce off you for a while', '5 s left', 'Bought in the shop',
    ])
  })

  it('falls back to the row whose effect is the perk, then to the perk\'s own name', () => {
    const player = holding({ mint: 1 }, { perkSources: { mint: { how: 'power-up', row: 'gone-row' } } })
    expect(perkTooltipWords(readout([player]), perkBox('mint'), ROWS).slice(0, 2)).toEqual(['Mint', 'blow quicker'])
    expect(perkTooltipWords(readout([player]), perkBox('mint'), [])[0]).toBe('Mint')
  })
})

describe('the words over a passive', () => {
  it('names the row, says what it does and how long it lasts, kept through a lost life', () => {
    const game = readout([bee()])
    expect(perkTooltipWords(game, passiveBox({ rounds: 3, roundsLeft: 3 }), ROWS)).toEqual([
      'Hushbell', 'Trapped pests sleep far longer', 'This round and 2 more', 'Kept through a lost life',
    ])
  })

  it('counts from the next round when it is fresh or the bees are in a detour', () => {
    expect(perkTooltipWords(readout([bee()]), passiveBox({ roundsLeft: 3, fresh: true }), ROWS)[2]).toBe('The next 3 rounds')
    expect(perkTooltipWords(readout([bee()], { detour: 'maze' }), passiveBox({ roundsLeft: 3 }), ROWS)[2]).toBe('The next 3 rounds')
  })

  it('says both bees share it in a two-bee game', () => {
    const game = readout([bee(), bee({ slot: 1 } as Partial<PlayerState>)])
    expect(perkTooltipWords(game, passiveBox({}), ROWS).at(-1)).toBe('Shared by both bees')
  })

  it('with its row off, names the row whose effect is the hushbell, then the passive\'s own name', () => {
    const game = readout([bee()])
    const other = [row('quiet-bell', 'Quiet bell', 'naps', 'hushbell')]
    expect(perkTooltipWords(game, passiveBox({ row: 'bell' }), other).slice(0, 2)).toEqual(['Quiet bell', 'naps'])
    expect(perkTooltipWords(game, passiveBox({ row: 'bell' }), [])[0]).toBe('Hushbell')
    expect(perkTooltipWords(game, passiveBox({ row: 'bell' }), [])[1]).toBe('This round and 2 more')
  })
})

describe('the thistle stir line', () => {
  it('says 10% faster and 15% sooner for a thistle held at I', () => {
    expect(thistleStirLineText(1)).toBe('While you hold it, pests move 10% faster and wake 15% sooner')
  })

  it('reads the stir tables at each stage, in whole percents', () => {
    for (let stage = 1; stage < STIR_PACE_OF.length; stage++) {
      const faster = Math.round((STIR_PACE_OF[stage] - 1) * 100)
      const sooner = Math.round((1 - STIR_NAP_OF[stage]) * 100)
      expect(thistleStirLineText(stage)).toBe(`While you hold it, pests move ${faster}% faster and wake ${sooner}% sooner`)
    }
    expect(thistleStirLineText(3)).toBe('While you hold it, pests move 20% faster and wake 35% sooner')
  })

  it('has no line for a stage that does not stir', () => {
    expect(thistleStirLineText(0)).toBeNull()
    expect(thistleStirLineText(STIR_PACE_OF.length)).toBeNull()
    expect(thistleStirLineText(1.5)).toBeNull()
  })
})

describe('the tooltip on the page', () => {
  let root: HTMLDivElement
  let canvas: HTMLCanvasElement
  let game: GameReadout
  let tooltip: PerkTooltip
  let clicks: number
  // One frame unit is two CSS pixels, with no shift.
  const renderer = { framePointAt: (x: number, y: number) => ({ x: x / 2, y: y / 2 }) }

  const pointer = (type: string, pointerType: string, frameX: number, frameY: number, id = 1): void => {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: frameX * 2, clientY: frameY * 2 })
    Object.assign(event, { pointerType, pointerId: id })
    canvas.dispatchEvent(event)
  }

  beforeEach(() => {
    vi.useFakeTimers()
    root = document.createElement('div')
    canvas = document.createElement('canvas')
    root.appendChild(canvas)
    document.body.appendChild(root)
    clicks = 0
    canvas.addEventListener('click', () => { clicks++ })
    const player = holding({ clover: 2 }, { perkSources: { clover: { how: 'power-up', row: 'clover' } } })
    game = readout([player])
    hud.perks = [{ slot: 0, power: 'clover', x: 100, y: 20, w: 10, h: 10 }]
    hud.passives = [{ passive: { kind: 'hushbell', row: 'bell', rounds: 3, roundsLeft: 3, fresh: false }, x: 10, y: 60, w: 12, h: 12 }]
    tooltip = new PerkTooltip({ root, canvas }, renderer, (now, box) => perkTooltipWords(now, box, ROWS), () => game)
  })

  afterEach(() => {
    tooltip.dispose()
    root.remove()
    vi.useRealTimers()
  })

  const shown = (): HTMLElement => root.querySelector<HTMLElement>('.bb-tooltip')!

  it('is one role="tooltip" element, hidden until wanted', () => {
    expect(root.querySelectorAll('[role="tooltip"]')).toHaveLength(1)
    expect(shown().hidden).toBe(true)
    expect(canvas.hasAttribute('aria-describedby')).toBe(false)
  })

  it('shows the right words when the mouse is over an icon, and describes the canvas while it shows', () => {
    pointer('pointermove', 'mouse', 102, 22)
    expect(shown().hidden).toBe(false)
    expect(shown().textContent).toContain('Clover II')
    expect(shown().textContent).toContain('33% farther than Clover I')
    expect(canvas.getAttribute('aria-describedby')).toBe(shown().id)
    pointer('pointermove', 'mouse', 200, 200)
    expect(shown().hidden).toBe(true)
    expect(canvas.hasAttribute('aria-describedby')).toBe(false)
  })

  it('answers for the passive shelf after the perk row', () => {
    pointer('pointermove', 'pen', 12, 62)
    expect(shown().textContent).toContain('Hushbell')
    expect(shown().textContent).toContain('This round and 2 more')
  })

  it('hides when the pointer leaves the canvas', () => {
    pointer('pointermove', 'mouse', 100, 20)
    pointer('pointerleave', 'mouse', 100, 20)
    expect(shown().hidden).toBe(true)
  })

  it('opens no tooltip on the title, after a run', () => {
    game = readout([], { state: 'ready' })
    pointer('pointermove', 'mouse', 12, 62)
    expect(shown().hidden).toBe(true)
  })

  it('shows on a touch held PRESS_HOLD_MS on an icon, swallows the click that follows, and lingers after the lift', () => {
    pointer('pointerdown', 'touch', 100, 20)
    vi.advanceTimersByTime(PRESS_HOLD_MS - 1)
    expect(shown().hidden).toBe(true)
    vi.advanceTimersByTime(1)
    expect(shown().hidden).toBe(false)
    pointer('pointerup', 'touch', 100, 20)
    canvas.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(clicks).toBe(0)
    canvas.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(clicks).toBe(1)
    vi.advanceTimersByTime(HOLD_LINGER_MS - 1)
    expect(shown().hidden).toBe(false)
    vi.advanceTimersByTime(1)
    expect(shown().hidden).toBe(true)
  })

  it('shows a passive on a touch hold too', () => {
    pointer('pointerdown', 'touch', 10, 60)
    vi.advanceTimersByTime(PRESS_HOLD_MS)
    expect(shown().textContent).toContain('Kept through a lost life')
  })

  it('is no hold when the finger lifts, is cancelled or moves too far first; a short touch is a tap', () => {
    pointer('pointerdown', 'touch', 100, 20)
    pointer('pointerup', 'touch', 100, 20)
    vi.advanceTimersByTime(PRESS_HOLD_MS)
    expect(shown().hidden).toBe(true)
    canvas.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(clicks).toBe(1)
    pointer('pointerdown', 'touch', 100, 20)
    pointer('pointermove', 'touch', 106, 20)
    vi.advanceTimersByTime(PRESS_HOLD_MS)
    expect(shown().hidden).toBe(true)
    pointer('pointerdown', 'touch', 100, 20)
    pointer('pointercancel', 'touch', 100, 20)
    vi.advanceTimersByTime(PRESS_HOLD_MS)
    expect(shown().hidden).toBe(true)
  })

  it('follows the game while it shows: a shield counts down, and a perk lost hides it', () => {
    hud.perks = [{ slot: 0, power: 'wax-shield', x: 100, y: 20, w: 10, h: 10 }]
    const player = bee({ shield: 6 })
    game = readout([player])
    pointer('pointermove', 'mouse', 100, 20)
    expect(shown().textContent).toContain('6 s left')
    player.shield = 2.5
    tooltip.update(game)
    expect(shown().textContent).toContain('3 s left')
    hud.perks = []
    tooltip.update(game)
    expect(shown().hidden).toBe(true)
  })

  it('takes itself and its listeners off on dispose', () => {
    tooltip.dispose()
    expect(root.querySelector('.bb-tooltip')).toBeNull()
    pointer('pointermove', 'mouse', 100, 20)
    expect(root.querySelector('.bb-tooltip')).toBeNull()
  })
})
