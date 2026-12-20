// games/bubble/art/hud.spec.ts

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CLEAR_TIME, HUD_HEIGHT, ITEM_BLINK, LETTER_WORD, MAZE_GATE_TIME, SCREEN_WIDTH, TIDE_WARN_ROWS } from '../engine/constants.js'
import type { ClimbReadout, GameReadout, PassiveState, PerkKind, PlayerSlot, PlayerState, TaskState, World } from '../engine/types.js'
import { defaultBeeSettings, DIFFICULTIES, noPowers, PERK_KINDS, plainPerkStages } from '../engine/types.js'
import { RANGE_STOP_LETTERS, taskCardText } from '../engine/task-fit.js'
import { roundLabel } from '../rounds/campaign.js'
import { BOSS_KINDS } from '../rounds/round-format.js'
import type { RoundDefinition } from '../rounds/round-format.js'
import type { HeldPower } from './hud.js'
import {
  BEST_PREFIXES, BOSS_NAMES, DETOUR_LABELS, drawBossMeter, drawHoneyPot, drawScoreBar, familyWordOf, FINAL_BOSS_LABEL, formatScore,
  passiveIconBoxes, perkIconBoxes, roundInPlayLabel, taskLineText,
} from './hud.js'
import { lookOfWorld } from './palette.js'
import { BEE_TEXT_COLORS, EXTREME_TEXT_COLOR, POWER_GOLD, SCENE_INK, sceneFont, STIR_VIOLET } from './palette.js'
import { kitBee, kitMoth, kitReadout, kitRound, kitTreat, kitWorld, recordingCanvas } from './scene-kit.test.js'
import type { KitReadout, RecordingContext } from './scene-kit.test.js'

const icons = vi.hoisted(() => [] as { slot: number; x: number }[])
/** Where each life icon went and how big, for the overlap proof. */
const lifeIcons = vi.hoisted(() => [] as { x: number; y: number; size: number }[])
/** Each perk icon drawn: which, where, how big, and how faint. */
const perkIcons = vi.hoisted(() => [] as { perk: string; x: number; y: number; size: number; alpha: number }[])
/** Who is painting right now: the bounds context tags what it sees with it,
 *  and with the perk being drawn. */
const painter = vi.hoisted(() => ({ current: 'bar', perk: '' }))
/** The passive stalks, treat icons and climb icons drawn. */
const passiveIcons = vi.hoisted(() => [] as { kind: string; rounds: number; roundsLeft: number; x: number; y: number; size: number }[])
const treatIcons = vi.hoisted(() => [] as { treat: string; x: number; y: number; alpha: number }[])
const climbIcons = vi.hoisted(() => [] as { kind: string; x: number; y: number; lit: boolean }[])

vi.mock('./bee-sprite.js', () => ({
  drawBee: () => undefined,
  drawBeeIcon: (_ctx: unknown, slot: number, x: number, y: number, size: number) => {
    icons.push({ slot, x })
    lifeIcons.push({ x, y, size })
  },
}))

vi.mock('./item-sprites.js', async importOriginal => {
  const real = await importOriginal<typeof import('./item-sprites.js')>()
  return {
    ...real,
    drawPowerIcon: (ctx: CanvasRenderingContext2D, perk: PerkKind, x: number, y: number, size: number) => {
      perkIcons.push({ perk, x, y, size, alpha: ctx.globalAlpha })
      painter.current = 'perk'
      painter.perk = perk
      real.drawPowerIcon(ctx, perk, x, y, size)
      painter.current = 'bar'
      painter.perk = ''
    },
    drawPassiveIcon: (ctx: CanvasRenderingContext2D, kind: string, rounds: number, roundsLeft: number, x: number, y: number, size: number) => {
      passiveIcons.push({ kind, rounds, roundsLeft, x, y, size })
      ctx.beginPath()
      ctx.arc(x, y, size / 2, 0, Math.PI * 2)
      ctx.fill()
    },
    drawTreatIcon: (ctx: CanvasRenderingContext2D, treat: string, x: number, y: number) => {
      treatIcons.push({ treat, x, y, alpha: ctx.globalAlpha })
    },
  }
})

vi.mock('./climb-sprites.js', () => ({
  drawClimbIcon: (ctx: CanvasRenderingContext2D, kind: string, x: number, y: number, size: number, lit: boolean) => {
    climbIcons.push({ kind, x, y, lit })
    ctx.fillRect(x - size / 2, y - size / 2, size, size)
  },
}))

beforeEach(() => {
  icons.length = 0
  lifeIcons.length = 0
  perkIcons.length = 0
  passiveIcons.length = 0
  treatIcons.length = 0
  climbIcons.length = 0
})

/** A readout with any field set, beyond what the scene kit's readout takes. */
function readout(world: World, over: Partial<GameReadout> = {}): GameReadout {
  return { ...kitReadout(world, over as KitReadout), ...over }
}

function bar(bees: Parameters<typeof kitBee>[3][], best: number, over: KitReadout = {}, glow: ((slot: PlayerSlot, letter: number) => number) | null = null): RecordingContext {
  const world = kitWorld(kitRound('meadow'))
  bees.forEach((bee, slot) => world.players.push(kitBee(slot as PlayerSlot, 100 + slot * 300, 400, bee)))
  const { recording } = recordingCanvas()
  drawScoreBar(recording.ctx, kitReadout(world, over), best, 1.5, glow)
  expect(recording.depth).toBe(0)
  expect(recording.underflow).toBe(false)
  expect(recording.invalidColors).toEqual([])
  return recording
}

describe('formatScore', () => {
  it('groups whole points by threes', () => {
    expect(formatScore(0)).toBe('0')
    expect(formatScore(999)).toBe('999')
    expect(formatScore(1000)).toBe('1,000')
    expect(formatScore(1234560)).toBe('1,234,560')
    expect(formatScore(12.9)).toBe('12')
  })

  it('shows nothing below zero and nothing that is not a number', () => {
    expect(formatScore(-50)).toBe('0')
    expect(formatScore(Number.NaN)).toBe('0')
    expect(formatScore(Number.POSITIVE_INFINITY)).toBe('0')
  })
})

describe('the score bar', () => {
  it('shows one bee\'s score, lives and letters, and leaves the blue side quiet', () => {
    const recording = bar([{ score: 4200, lives: 3 }], 123450, { playerCount: 1 })
    const texts = recording.texts()
    expect(texts).toContain('4,200')
    expect(texts).toContain('BEST 123,450')
    expect(texts).toContain(roundLabel([kitRound('meadow')], 0))
    expect(icons.map(icon => icon.slot)).toEqual([0, 0, 0])
    for (const letter of LETTER_WORD) expect(texts.filter(text => text === letter)).toHaveLength(1)
  })

  it('shows both bees in a two-bee game, the blue one mirrored on the right', () => {
    const recording = bar([{ score: 1200, lives: 2 }, { score: 870, lives: 4 }], 0, { playerCount: 2 })
    const texts = recording.texts()
    expect(texts).toContain('1,200')
    expect(texts).toContain('870')
    expect(icons.filter(icon => icon.slot === 0)).toHaveLength(2)
    const blue = icons.filter(icon => icon.slot === 1)
    expect(blue).toHaveLength(4)
    for (const icon of blue) expect(icon.x).toBeGreaterThan(256)
    for (const letter of LETTER_WORD) expect(texts.filter(text => text === letter)).toHaveLength(2)
  })

  it('counts many lives with one icon and a number', () => {
    const recording = bar([{ score: 10, lives: 9 }], 0)
    expect(icons).toHaveLength(1)
    expect(recording.texts()).toContain('×9')
  })

  it('shows the best kept, or a bee beating it as it plays', () => {
    expect(bar([{ score: 500 }], 9000).texts()).toContain('BEST 9,000')
    expect(bar([{ score: 15000 }, { score: 22000 }], 9000, { playerCount: 2 }).texts()).toContain('BEST 22,000')
    expect(bar([{ score: 0 }], -5).texts()).toContain('BEST 0')
  })

  it('shows only the best on the title', () => {
    const recording = bar([], 77000, { state: 'ready', players: [], playerCount: 0 })
    expect(recording.texts()).toEqual(['BEST 77,000'])
    expect(icons).toEqual([])
  })

  it('dims a bee that is out and shows no lives for it', () => {
    const recording = bar([{ score: 52000, lives: 0, phase: 'out' }, { score: 7700, lives: 1 }], 0, { playerCount: 2 })
    expect(recording.texts()).toContain('52,000')
    expect(recording.named('=globalAlpha').some(call => call.args[0] === 0.45)).toBe(true)
    expect(icons.map(icon => icon.slot)).toEqual([1])
  })

  it('lights the letters held, and makes a fresh one glow', () => {
    const asked: string[] = []
    const glow = (slot: PlayerSlot, letter: number): number => {
      asked.push(`${slot}:${letter}`)
      return slot === 0 && letter === 1 ? 1 : 0
    }
    const recording = bar([{ letters: [true, true, false, false, false] }], 0, {}, glow)
    expect(asked).toEqual(['0:0', '0:1', '0:2', '0:3', '0:4'])
    const fills = recording.named('=fillStyle').map(call => call.args[0])
    expect(fills).toContain('#ffc92e') // held
    expect(fills).toContain('#fff3b0') // held and fresh
  })
})

describe('the round named on the bar', () => {
  function named(definition: RoundDefinition, rounds: readonly RoundDefinition[], roundIndex: number): string[] {
    const world = kitWorld(definition)
    world.players.push(kitBee(0, 100, 400, { score: 10, lives: 2 }))
    const { recording } = recordingCanvas()
    drawScoreBar(recording.ctx, kitReadout(world, { rounds, roundIndex, playerCount: 1 }), 0, 1.5, null)
    return recording.texts()
  }

  it('names a gem room, a detour not in the campaign, not the round the bees came from', () => {
    // In play the game keeps its place in the campaign: roundIndex is the round the bees left.
    const gem: RoundDefinition = { ...kitRound('meadow', 'bonus', 'meadow-gem'), kind: 'gem' }
    const from = kitRound('meadow')
    for (const [rounds, roundIndex] of [[[from], 0], [[from, kitRound('meadow', 'bonus')], 1]] as const) {
      const texts = named(gem, rounds, roundIndex)
      expect(texts).toContain('Gem room')
      expect(texts).not.toContain('Round 1')
      expect(texts).not.toContain('Bonus room')
    }
  })

  it('names a campaign round by its place, even after the hive sends its rounds again', () => {
    const first = kitRound('meadow', 'normal', 'first')
    const second = kitRound('meadow', 'normal', 'second')
    // The hive's copy of the round in play is a new object with the same id.
    expect(named(second, [first, { ...second }], 1)).toContain('Round 2')
    expect(named(kitRound('meadow', 'bonus'), [first, kitRound('meadow', 'bonus')], 1)).toContain('Bonus room')
  })
})

describe('the wax moth\'s meter', () => {
  function meter(over: Parameters<typeof kitMoth>[2]): RecordingContext {
    const { recording } = recordingCanvas()
    drawBossMeter(recording.ctx, kitMoth(256, 120, over), 2)
    expect(recording.depth).toBe(0)
    return recording
  }

  function fillWidth(recording: RecordingContext): number {
    const bars = recording.named('fillRect').filter(call => call.args[1] === HUD_HEIGHT + 7 && call.args[3] === 7)
    return Number(bars[1].args[2])
  }

  it('shows how much health is left', () => {
    const full = meter({ hp: 40 })
    expect(full.texts()).toContain('Wax moth')
    expect(fillWidth(full)).toBeCloseTo(176)
    expect(fillWidth(meter({ hp: 10 }))).toBeCloseTo(44)
    expect(fillWidth(meter({ hp: 0, phase: 'dying' }))).toBe(0)
  })

  it('fills up as the moth arrives', () => {
    expect(fillWidth(meter({ hp: 40, phase: 'entering', phaseTime: 0.6 }))).toBeCloseTo(88)
  })

  it('is gone once the moth is beaten', () => {
    expect(meter({ defeated: true, hp: 0 }).calls).toEqual([])
  })
})

// ── the bar as it was before the perk icons ──────────────────────────────

/** Folds text into a running checksum (FNV-1a, 32 bits): pins a look without keeping it. */
function fold(hash: number, text: string): number {
  let h = hash
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h
}

describe('the score bar of bees holding no perk', () => {
  it('draws exactly as before', () => {
    let hash = 2166136261
    const bars: [Parameters<typeof kitBee>[3][], number, KitReadout][] = [
      [[{ score: 4200, lives: 3 }], 123450, { playerCount: 1 }],
      [[{ score: 1200, lives: 2 }, { score: 870, lives: 4 }], 0, { playerCount: 2 }],
      [[{ score: 10, lives: 9 }, { score: 99999990, lives: 6 }], 5, { playerCount: 2 }],
      [[{ score: 52000, lives: 0, phase: 'out' }, { score: 7700, lives: 1 }], 0, { playerCount: 2 }],
      [[], 77000, { state: 'ready', players: [], playerCount: 0 }],
    ]
    for (const [bees, best, over] of bars) {
      icons.length = 0
      const recording = bar(bees, best, over)
      hash = fold(hash, JSON.stringify(recording.calls))
      hash = fold(hash, JSON.stringify(icons))
    }
    expect(hash.toString(16).padStart(8, '0')).toBe('60dcb241')
  })
})

// ── the perk icons ───────────────────────────────────────────────────────

/** A bee holding `perks`, with the ones in `off` switched off in its options. */
function holding(perks: readonly PerkKind[], off: readonly PerkKind[] = []): Partial<PlayerState> {
  const powers = noPowers()
  for (const perk of perks) powers[perk] = true
  const settings = defaultBeeSettings()
  const switches = { ...settings.switches }
  for (const perk of off) switches[perk] = false
  return { powers, settings: { ...settings, switches }, wing: powers.wings ? 1 : 0 }
}

interface Box { x0: number; y0: number; x1: number; y1: number; by: string; what: string; perk: string }

/** Glyphs a bold sans draws narrow or wide, against the usual 0.56 of the size. */
const NARROW_GLYPHS = new Set(['I', 'i', 'l', '1', ',', '.', ':', '|', "'"])
const WIDE_GLYPHS = new Set(['M', 'W', 'm', 'w'])

/** A 2D context that keeps no pixels, only the box round everything it paints
 *  (curves by their control points, so a little generous), each box tagged
 *  with who painted it. Text is measured as the scene kit measures it. */
function boundsContext(): { ctx: CanvasRenderingContext2D; boxes: Box[] } {
  type Matrix = [number, number, number, number, number, number]
  const boxes: Box[] = []
  let matrix: Matrix = [1, 0, 0, 1, 0, 0]
  let lineWidth = 1
  let font = '10px sans-serif'
  let textAlign = 'start'
  let textBaseline = 'alphabetic'
  let globalAlpha = 1
  let fillStyle = ''
  const stack: { matrix: Matrix; lineWidth: number; font: string; textAlign: string; textBaseline: string; globalAlpha: number }[] = []
  let path: [number, number][] = []
  const apply = (x: number, y: number): [number, number] => [matrix[0] * x + matrix[2] * y + matrix[4], matrix[1] * x + matrix[3] * y + matrix[5]]
  const times = (next: Matrix): void => {
    matrix = [
      matrix[0] * next[0] + matrix[2] * next[1], matrix[1] * next[0] + matrix[3] * next[1],
      matrix[0] * next[2] + matrix[2] * next[3], matrix[1] * next[2] + matrix[3] * next[3],
      matrix[0] * next[4] + matrix[2] * next[5] + matrix[4], matrix[1] * next[4] + matrix[3] * next[5] + matrix[5],
    ]
  }
  const scaleOf = (): number => Math.sqrt(Math.abs(matrix[0] * matrix[3] - matrix[1] * matrix[2]))
  const add = (x: number, y: number): void => {
    path.push(apply(x, y))
  }
  const square = (x: number, y: number, r: number): void => {
    add(x - r, y - r)
    add(x + r, y - r)
    add(x - r, y + r)
    add(x + r, y + r)
  }
  const push = (points: [number, number][], grow: number, what: string): void => {
    if (points.length === 0 || globalAlpha <= 0) return
    const xs = points.map(point => point[0])
    const ys = points.map(point => point[1])
    boxes.push({
      x0: Math.min(...xs) - grow, y0: Math.min(...ys) - grow, x1: Math.max(...xs) + grow, y1: Math.max(...ys) + grow,
      by: painter.current, what, perk: painter.perk,
    })
  }
  const fontSize = (): number => Number(/([\d.]+)px/.exec(font)?.[1] ?? 10)
  const measure = (value: string, size: number): number => {
    let width = 0
    for (const glyph of String(value)) width += (NARROW_GLYPHS.has(glyph) ? 0.3 : WIDE_GLYPHS.has(glyph) ? 0.84 : 0.56) * size
    return width
  }
  const text = (value: string, x: number, y: number, grow: number, what: string): void => {
    const size = fontSize()
    const width = measure(value, size)
    const left = textAlign === 'right' || textAlign === 'end' ? x - width : textAlign === 'center' ? x - width / 2 : x
    const ascent = size * 0.75
    // Figures and capitals sit on the baseline; only lower case hangs below it.
    const descent = /^[\d,×A-Z ]+$/.test(String(value)) ? 0 : size * 0.2
    const top = textBaseline === 'middle' ? y - (ascent + descent) / 2 : textBaseline === 'top' ? y : y - ascent
    const points: [number, number][] = [apply(left, top), apply(left + width, top), apply(left, top + ascent + descent), apply(left + width, top + ascent + descent)]
    push(points, grow, `${what} "${value}"`)
    // A tab's text (the smallest on the bar) is tagged as the tab.
    if (size <= 6.01) {
      const last = boxes[boxes.length - 1]
      if (last) boxes[boxes.length - 1] = { ...last, by: 'tab' }
    }
  }
  const target: Record<string, unknown> = {
    save: () => stack.push({ matrix, lineWidth, font, textAlign, textBaseline, globalAlpha }),
    restore: () => {
      const state = stack.pop()
      if (state) ({ matrix, lineWidth, font, textAlign, textBaseline, globalAlpha } = state)
    },
    translate: (x: number, y: number) => times([1, 0, 0, 1, x, y]),
    scale: (x: number, y: number) => times([x, 0, 0, y, 0, 0]),
    rotate: (a: number) => times([Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]),
    transform: (a: number, b: number, c: number, d: number, e: number, f: number) => times([a, b, c, d, e, f]),
    setTransform: (a: number, b: number, c: number, d: number, e: number, f: number) => {
      matrix = [a, b, c, d, e, f]
    },
    resetTransform: () => {
      matrix = [1, 0, 0, 1, 0, 0]
    },
    beginPath: () => {
      path = []
    },
    closePath: () => undefined,
    moveTo: (x: number, y: number) => add(x, y),
    lineTo: (x: number, y: number) => add(x, y),
    quadraticCurveTo: (cx: number, cy: number, x: number, y: number) => {
      add(cx, cy)
      add(x, y)
    },
    bezierCurveTo: (ax: number, ay: number, bx: number, by: number, x: number, y: number) => {
      add(ax, ay)
      add(bx, by)
      add(x, y)
    },
    arc: (x: number, y: number, r: number) => square(x, y, r),
    ellipse: (x: number, y: number, rx: number, ry: number) => square(x, y, Math.max(rx, ry)),
    rect: (x: number, y: number, w: number, h: number) => {
      add(x, y)
      add(x + w, y)
      add(x, y + h)
      add(x + w, y + h)
    },
    fill: () => push(path, 0, fillStyle === STIR_VIOLET ? 'stir spike' : 'fill'),
    stroke: () => push(path, (lineWidth * scaleOf()) / 2, 'stroke'),
    fillRect: (x: number, y: number, w: number, h: number) => push([apply(x, y), apply(x + w, y), apply(x, y + h), apply(x + w, y + h)], 0, 'fillRect'),
    strokeRect: (x: number, y: number, w: number, h: number) =>
      push([apply(x, y), apply(x + w, y), apply(x, y + h), apply(x + w, y + h)], (lineWidth * scaleOf()) / 2, 'strokeRect'),
    fillText: (value: string, x: number, y: number) => text(value, x, y, 0, 'fillText'),
    strokeText: (value: string, x: number, y: number) => text(value, x, y, (lineWidth * scaleOf()) / 2, 'strokeText'),
    measureText: (value: string) => ({ width: measure(value, fontSize()) }),
    createLinearGradient: () => ({ addColorStop: () => undefined }),
    createRadialGradient: () => ({ addColorStop: () => undefined }),
    clip: () => undefined,
    setLineDash: () => undefined,
  }
  const ctx = new Proxy(target, {
    get: (object, key: string) => {
      if (key in object) return object[key]
      if (key === 'lineWidth') return lineWidth
      if (key === 'font') return font
      if (key === 'globalAlpha') return globalAlpha
      return undefined
    },
    set: (_object, key: string, value) => {
      if (key === 'lineWidth') lineWidth = Number(value)
      else if (key === 'font') font = String(value)
      else if (key === 'textAlign') textAlign = String(value)
      else if (key === 'textBaseline') textBaseline = String(value)
      else if (key === 'globalAlpha') globalAlpha = Number(value)
      else if (key === 'fillStyle') fillStyle = String(value)
      return true
    },
  }) as unknown as CanvasRenderingContext2D
  return { ctx, boxes }
}

const overlaps = (a: Box, b: Box): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1

/** How far a bee icon reaches from its centre, as a share of its size, found by drawing the real one. */
async function lifeIconReach(): Promise<number> {
  const real = await vi.importActual<typeof import('./bee-sprite.js')>('./bee-sprite.js')
  let reach = 0
  for (const slot of [0, 1] as const) {
    const { ctx, boxes } = boundsContext()
    real.drawBeeIcon(ctx, slot, 0, 0, 100)
    for (const box of boxes) reach = Math.max(reach, -box.x0, box.x1, -box.y0, box.y1)
  }
  return reach / 100
}

describe('the perks a bee holds', () => {
  it('shows each held perk in the options order, packed against its letters', () => {
    bar([{ score: 4200, lives: 3, ...holding(['rose', 'shoe', 'umbrella']) }], 0, { playerCount: 1 })
    expect(perkIcons.map(icon => icon.perk)).toEqual(['shoe', 'umbrella', 'rose'])
    const xs = perkIcons.map(icon => icon.x)
    expect(xs).toEqual([...xs].sort((a, b) => a - b))
    for (const icon of perkIcons) expect(icon.x).toBeLessThan(126)
  })

  it('mirrors the blue bee\'s perks on the right', () => {
    bar([{ score: 10, lives: 1 }, { score: 20, lives: 2, ...holding(['thistle', 'wings', 'clover']) }], 0, { playerCount: 2 })
    expect(perkIcons.map(icon => icon.perk)).toEqual(['wings', 'clover', 'thistle'])
    for (const icon of perkIcons) expect(icon.x).toBeGreaterThan(SCREEN_WIDTH - 126)
    // Read left to right in the options order, as on the yellow side, the first packed against the letters.
    const xs = perkIcons.map(icon => icon.x)
    expect(xs).toEqual([...xs].sort((a, b) => a - b))
    expect(xs[0]).toBeLessThan(SCREEN_WIDTH - 126 + 15)
  })

  it('dims a perk switched off in the options, and shows it all the same', () => {
    bar([{ score: 10, lives: 2, ...holding(['shoe', 'wings'], ['wings']) }], 0, { playerCount: 1 })
    expect(perkIcons.map(icon => [icon.perk, icon.alpha])).toEqual([['shoe', 1], ['wings', 0.35]])
  })

  it('shows none for a bee holding none, nor for a bee that is out', () => {
    bar([{ score: 10, lives: 2 }], 0, { playerCount: 1 })
    expect(perkIcons).toEqual([])
    bar([{ score: 10, lives: 0, phase: 'out', ...holding(PERK_KINDS) }, { score: 5, lives: 1 }], 0, { playerCount: 2 })
    expect(perkIcons).toEqual([])
  })

  it('counts the lives with one icon and a number when the row is too full to show them all', () => {
    bar([{ score: 10, lives: 5, ...holding(PERK_KINDS) }], 0, { playerCount: 1 })
    expect(icons).toHaveLength(1)
    expect(perkIcons).toHaveLength(PERK_KINDS.length)
    // A few lives still fit beside every perk the draw deals (the reed pipe,
    // §1.148, is lane F's to fit in the row), and five beside one.
    icons.length = 0
    bar([{ score: 10, lives: 3, ...holding(PERK_KINDS.filter(perk => perk !== 'reed-pipe')) }], 0, { playerCount: 1 })
    expect(icons).toHaveLength(3)
    icons.length = 0
    bar([{ score: 10, lives: 6, ...holding(['rose']) }], 0, { playerCount: 1 })
    expect(icons).toHaveLength(6)
  })

  it('overlaps nothing else on the bar, with one bee or two, whatever is held', async () => {
    const reach = await lifeIconReach()
    expect(reach).toBeGreaterThan(0.3)
    const lettersGlowing = (): number => 1
    const failures: string[] = []
    let checked = 0
    for (const players of [1, 2] as const) {
      for (let lives = 1; lives <= 9; lives++) {
        for (let held = 0; held <= PERK_KINDS.length; held++) {
          for (const score of [0, 99999990]) {
            const perks = PERK_KINDS.slice(PERK_KINDS.length - held)
            const world = kitWorld(kitRound('meadow'))
            for (let slot = 0; slot < players; slot++) {
              world.players.push(kitBee(slot as PlayerSlot, 100 + slot * 300, 400, { score, lives, ...holding(perks) }))
            }
            lifeIcons.length = 0
            perkIcons.length = 0
            const { ctx, boxes } = boundsContext()
            // At the instant a fresh letter's hexagon is at its biggest.
            drawScoreBar(ctx, kitReadout(world, { playerCount: players }), 99999990, Math.PI / 28, lettersGlowing)
            expect(perkIcons).toHaveLength(held * players)
            // The bar's own background and edge lines run the whole width; the perks keep above the edge.
            const others = boxes.filter(box => box.by === 'bar' && box.x1 - box.x0 < SCREEN_WIDTH / 2)
            for (const icon of lifeIcons) {
              const extent = icon.size * reach
              others.push({ x0: icon.x - extent, y0: icon.y - extent, x1: icon.x + extent, y1: icon.y + extent, by: 'bar', what: 'a life', perk: '' })
            }
            const perkBoxes = boxes.filter(box => box.by === 'perk')
            const label = `${players} bee(s), ${lives} lives, ${held} perks, score ${score}`
            for (const perk of perkBoxes) {
              checked++
              if (perk.y0 < 0 || perk.y1 > HUD_HEIGHT - 2.6) failures.push(`${label}: a perk leaves the bar (${perk.y0.toFixed(2)}..${perk.y1.toFixed(2)})`)
              const hit = others.find(other => overlaps(perk, other))
              if (hit) failures.push(`${label}: a perk ${perk.what} at ${perk.x0.toFixed(1)}..${perk.x1.toFixed(1)}, ${perk.y0.toFixed(1)}..${perk.y1.toFixed(1)} overlaps ${hit.what} at ${hit.x0.toFixed(1)}..${hit.x1.toFixed(1)}, ${hit.y0.toFixed(1)}..${hit.y1.toFixed(1)}`)
            }
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(1000)
    expect(failures.slice(0, 8)).toEqual([])
  })
})

// ── the stir's spikes ────────────────────────────────────────────────────

/** The violet spikes painted on a bar, each with its box. */
function spikesOf(boxes: readonly Box[]): Box[] {
  return boxes.filter(box => box.what === 'stir spike')
}

/** A bar drawn into the bounds context, with the readout's stir. */
function stirBar(bees: Parameters<typeof kitBee>[3][], stir: number, time = 1.5): Box[] {
  const world = kitWorld(kitRound('meadow'))
  bees.forEach((bee, slot) => world.players.push(kitBee(slot as PlayerSlot, 100 + slot * 300, 400, bee)))
  perkIcons.length = 0
  const { ctx, boxes } = boundsContext()
  drawScoreBar(ctx, kitReadout(world, { playerCount: bees.length, stir }), 0, time, null)
  return boxes
}

describe('the stir on the bar', () => {
  it('rings the stirring bee\'s thistle icon with six violet spikes while the round is stirred', () => {
    const boxes = stirBar([{ score: 10, lives: 2, ...holding(['shoe', 'thistle', 'rose']) }], 1)
    const thistle = perkIcons.find(icon => icon.perk === 'thistle')
    expect(thistle).toBeDefined()
    const spikes = spikesOf(boxes)
    // One fill of six spikes, centred on the thistle and inside its spacing.
    expect(spikes).toHaveLength(1)
    const spike = spikes[0]
    expect((spike.x0 + spike.x1) / 2).toBeCloseTo(thistle?.x ?? 0, 5)
    expect(spike.x1 - spike.x0).toBeLessThan(9)
    // Painted before (behind) the thistle icon.
    expect(boxes.indexOf(spike)).toBeLessThan(boxes.findIndex(box => box.perk === 'thistle'))
  })

  it('draws none while the round is calm, nor for a bee whose thistle is off or missing', () => {
    expect(spikesOf(stirBar([{ score: 10, lives: 2, ...holding(['thistle']) }], 0))).toEqual([])
    expect(spikesOf(stirBar([{ score: 10, lives: 2, ...holding(['thistle'], ['thistle']) }], 1))).toEqual([])
    // Two bees, one holding the thistle: only its side wears the spikes.
    const boxes = stirBar([{ score: 10, lives: 2, ...holding(['rose']) }, { score: 20, lives: 2, ...holding(['thistle']) }], 1)
    const spikes = spikesOf(boxes)
    expect(spikes).toHaveLength(1)
    expect(spikes[0].x0).toBeGreaterThan(SCREEN_WIDTH / 2)
  })

  it('rings both bees\' thistles when both stir it', () => {
    const boxes = stirBar([{ score: 10, lives: 2, ...holding(['thistle']) }, { score: 20, lives: 2, ...holding(['thistle', 'mint']) }], 1)
    const spikes = spikesOf(boxes)
    expect(spikes).toHaveLength(2)
    expect(spikes[0].x1).toBeLessThan(SCREEN_WIDTH / 2)
    expect(spikes[1].x0).toBeGreaterThan(SCREEN_WIDTH / 2)
  })

  it('pulses with the stirred pests', () => {
    const bee = [{ score: 10, lives: 2, ...holding(['thistle']) }]
    const width = (time: number): number => {
      const spike = spikesOf(stirBar(bee, 1, time))[0]
      return spike.x1 - spike.x0
    }
    // At stage I the pests' rims pulse twice a second: a quarter beat apart is the peak and the trough.
    expect(width(0.125)).toBeGreaterThan(width(0.375) + 0.5)
  })

  it('keeps inside the bar and overlaps nothing but its own thistle, with one bee or two, whatever is held', async () => {
    const reach = await lifeIconReach()
    const lettersGlowing = (): number => 1
    const failures: string[] = []
    let checked = 0
    const withThistle = (held: number): PerkKind[] => {
      const rest = PERK_KINDS.filter(perk => perk !== 'thistle')
      // Every run of neighbours around the thistle: its first `held` others in the options order, then from the far end.
      return [...rest.slice(0, held), 'thistle']
    }
    const sets: PerkKind[][] = []
    for (let held = 0; held < PERK_KINDS.length; held++) {
      sets.push(withThistle(held))
      sets.push([...PERK_KINDS.filter(perk => perk !== 'thistle').slice(PERK_KINDS.length - 1 - held), 'thistle'])
    }
    // The widest neighbour, the wings, on either side.
    sets.push(['wings', 'thistle'], ['wings', 'thistle', 'rose'])
    for (const players of [1, 2] as const) {
      for (let lives = 1; lives <= 9; lives++) {
        for (const perks of sets) {
          for (const time of [0.125, 0.375]) {
            const world = kitWorld(kitRound('meadow'))
            for (let slot = 0; slot < players; slot++) {
              world.players.push(kitBee(slot as PlayerSlot, 100 + slot * 300, 400, { score: 99999990, lives, ...holding(perks) }))
            }
            lifeIcons.length = 0
            perkIcons.length = 0
            const { ctx, boxes } = boundsContext()
            drawScoreBar(ctx, kitReadout(world, { playerCount: players, stir: 1 }), 99999990, time, lettersGlowing)
            const spikes = spikesOf(boxes)
            expect(spikes).toHaveLength(players)
            const others = boxes.filter(box => box.by === 'bar' && box.what !== 'stir spike' && box.x1 - box.x0 < SCREEN_WIDTH / 2)
            for (const icon of lifeIcons) {
              const extent = icon.size * reach
              others.push({ x0: icon.x - extent, y0: icon.y - extent, x1: icon.x + extent, y1: icon.y + extent, by: 'bar', what: 'a life', perk: '' })
            }
            for (const box of boxes) if (box.by === 'perk' && box.perk !== 'thistle') others.push(box)
            const label = `${players} bee(s), ${lives} lives, ${perks.join('+')}, t ${time}`
            for (const spike of spikes) {
              checked++
              if (spike.y0 < 0 || spike.y1 > HUD_HEIGHT - 2.6) failures.push(`${label}: a spike leaves the bar (${spike.y0.toFixed(2)}..${spike.y1.toFixed(2)})`)
              const hit = others.find(other => overlaps(spike, other))
              if (hit) failures.push(`${label}: spikes at ${spike.x0.toFixed(1)}..${spike.x1.toFixed(1)} overlap ${hit.what} at ${hit.x0.toFixed(1)}..${hit.x1.toFixed(1)}`)
            }
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(500)
    expect(failures.slice(0, 8)).toEqual([])
  })
})

// ── lane F: what the bar reads, the row, the shelf, the line under the bar ──

/** One thing the bar painted, with the state it was painted in. */
interface Painted {
  readonly name: string
  readonly args: readonly unknown[]
  readonly font: string
  readonly fill: string
  readonly stroke: string
  readonly alpha: number
  /** Whether a clip was in force. */
  readonly clipped: boolean
}

/** Every text, rect, arc, fill and stroke painted, with the font, colours and alpha in force. */
function painted(recording: RecordingContext): Painted[] {
  let state = { font: '10px sans-serif', fill: '#000000', stroke: '#000000', alpha: 1, clipped: false }
  const stack: (typeof state)[] = []
  const out: Painted[] = []
  for (const call of recording.calls) {
    switch (call.name) {
      case 'save': stack.push({ ...state }); break
      case 'restore': state = stack.pop() ?? state; break
      case 'clip': state.clipped = true; break
      case '=font': state.font = String(call.args[0]); break
      case '=fillStyle': state.fill = String(call.args[0]); break
      case '=strokeStyle': state.stroke = String(call.args[0]); break
      case '=globalAlpha': state.alpha = Number(call.args[0]); break
      case 'fillText': case 'strokeText': case 'fillRect': case 'arc': case 'stroke': case 'fill':
        out.push({ name: call.name, args: call.args, ...state })
        break
      default:
    }
  }
  return out
}

const textsOf = (list: readonly Painted[]): Painted[] => list.filter(item => item.name === 'fillText')
const textNamed = (list: readonly Painted[], text: string): Painted[] => textsOf(list).filter(item => item.args[0] === text)
/** A tab's text: the bar's smallest (the HONEY letters share the reed's letters). */
const tabNamed = (list: readonly Painted[], text: string): Painted[] => textNamed(list, text).filter(item => item.font === sceneFont(6, 900))

/** A bar of a meadow round with these bees, `setup` dressing the world first. */
function scene(
  bees: Partial<PlayerState>[], over: Partial<GameReadout> = {}, setup: (world: World) => void = () => undefined, time = 1.5, best = 0,
): { recording: RecordingContext; game: GameReadout; list: Painted[] } {
  const world = kitWorld(kitRound('meadow'))
  bees.forEach((bee, slot) => world.players.push(kitBee(slot as PlayerSlot, 100 + slot * 300, 400, { score: 10, lives: 2, ...bee })))
  setup(world)
  const game = readout(world, { playerCount: bees.length, ...over })
  const { recording } = recordingCanvas()
  drawScoreBar(recording.ctx, game, best, time, null)
  expect(recording.depth).toBe(0)
  expect(recording.underflow).toBe(false)
  expect(recording.invalidColors).toEqual([])
  return { recording, game, list: painted(recording) }
}

function staged(stages: Partial<Record<PerkKind, number>>): Partial<PlayerState> {
  return { perkStages: { ...plainPerkStages(), ...stages } }
}

/** Where the HONEY letters reach at their biggest, nearest the middle. */
const LETTERS_INNER = 126 + 13.5 * (LETTER_WORD.length - 1) + 6.6 * 1.35

describe('the best line names the level', () => {
  it('puts each level\'s word before the best, Normal\'s as before, in play and on the title', () => {
    expect(BEST_PREFIXES.normal).toBe('BEST ')
    for (const state of ['playing', 'ready'] as const) {
      // The same best each time: a level's word is drawn anew though the figure is not.
      for (const difficulty of [...DIFFICULTIES, 'normal' as const]) {
        const { recording } = scene([{}], { difficulty, state }, undefined, 1.5, 500)
        expect(recording.texts()).toContain(`${BEST_PREFIXES[difficulty]}500`)
      }
    }
    expect(new Set(Object.values(BEST_PREFIXES)).size).toBe(DIFFICULTIES.length)
  })

  it('draws Extreme\'s line smaller and in its colour, the rest as before', () => {
    const extreme = textNamed(scene([{}], { difficulty: 'extreme' }, undefined, 1.5, 500).list, 'EXTREME BEST 500')[0]
    expect([extreme.font, extreme.fill]).toEqual([sceneFont(9), EXTREME_TEXT_COLOR])
    const title = textNamed(scene([{}], { difficulty: 'extreme', state: 'ready' }, undefined, 1.5, 500).list, 'EXTREME BEST 500')[0]
    expect([title.font, title.fill]).toEqual([sceneFont(12), EXTREME_TEXT_COLOR])
    for (const difficulty of ['easy', 'normal', 'hard'] as const) {
      const line = textNamed(scene([{}], { difficulty }, undefined, 1.5, 500).list, `${BEST_PREFIXES[difficulty]}500`)[0]
      expect([line.font, line.fill]).toEqual([sceneFont(10), '#ffeab0'])
    }
  })

  it('fits the longest line between the two bees\' letters', () => {
    // The title draws no letters: only play is tight.
    for (const difficulty of DIFFICULTIES) {
      for (const state of ['playing'] as const) {
        const world = kitWorld(kitRound('meadow'))
        world.players.push(kitBee(0, 100, 400, { score: 99999990 }), kitBee(1, 400, 400, { score: 99999990 }))
        const { ctx, boxes } = boundsContext()
        drawScoreBar(ctx, kitReadout(world, { playerCount: 2, difficulty, state }), 99999990, 1.5, () => 1)
        const line = boxes.filter(box => box.what.includes(`${BEST_PREFIXES[difficulty]}99,999,990`))
        expect(line.length).toBeGreaterThan(0)
        for (const box of line) {
          expect(box.x0).toBeGreaterThanOrEqual(LETTERS_INNER)
          expect(box.x1).toBeLessThanOrEqual(SCREEN_WIDTH - LETTERS_INNER)
        }
      }
    }
  })
})

describe('the round named in a detour', () => {
  const first = kitRound('meadow', 'normal', 'first')
  const last = kitRound('meadow', 'normal', 'last')

  it('names every detour by its kind, never a round number', () => {
    for (const detour of Object.keys(DETOUR_LABELS) as (keyof typeof DETOUR_LABELS)[]) {
      const world = kitWorld(first)
      const game = readout(world, { detour, rounds: [first, last], roundIndex: 0 })
      expect(roundInPlayLabel(game)).toBe(DETOUR_LABELS[detour])
      const { recording } = recordingCanvas()
      drawScoreBar(recording.ctx, game, 0, 1, null)
      expect(recording.texts()).toContain(DETOUR_LABELS[detour])
      expect(recording.texts()).not.toContain('Round 1')
    }
  })

  it('names the boss after the run\'s last round the final boss', () => {
    const world = kitWorld(last)
    expect(roundInPlayLabel(readout(world, { detour: 'boss', rounds: [first, last], roundIndex: 1 }))).toBe(FINAL_BOSS_LABEL)
    expect(roundInPlayLabel(readout(world, { detour: 'boss', rounds: [first, last], roundIndex: 0 }))).toBe(DETOUR_LABELS.boss)
    expect(roundInPlayLabel(readout(world, { detour: 'maze', rounds: [first, last], roundIndex: 1 }))).toBe(DETOUR_LABELS.maze)
    expect(roundInPlayLabel(readout(world, { detour: null, rounds: [first, last], roundIndex: 1 }))).toBe('Round 2')
  })
})

describe('every boss\'s meter', () => {
  it('names the boss it measures', () => {
    expect(new Set(BOSS_KINDS.map(kind => BOSS_NAMES[kind])).size).toBe(BOSS_KINDS.length)
    for (const kind of BOSS_KINDS) {
      const { recording } = recordingCanvas()
      drawBossMeter(recording.ctx, kitMoth(256, 120, { kind }), 2)
      expect(recording.texts()).toContain(BOSS_NAMES[kind])
    }
  })
})

describe('the item families', () => {
  it('names each row icon\'s family, and none for what is dealt', () => {
    expect(familyWordOf('thistle')).toBe('Weapon')
    expect(familyWordOf('nectar')).toBe('Speed')
    expect(familyWordOf('wings')).toBe('Mobility')
    expect(familyWordOf('wax-shield')).toBe('Strike')
    expect(familyWordOf('waggle-compass')).toBeNull()
    expect(familyWordOf('reed-pipe')).toBeNull()
  })
})

describe('the compass and the shield in the row', () => {
  it('shows the compass after the perks and the shield last, on both sides', () => {
    const bee: Partial<PlayerState> = { ...holding(['rose', 'shoe']), compass: 'east', shield: 5 }
    scene([bee, bee])
    expect(perkIcons.map(icon => icon.perk)).toEqual(['shoe', 'rose', 'waggle-compass', 'wax-shield', 'shoe', 'rose', 'waggle-compass', 'wax-shield'])
    const xs = perkIcons.map(icon => icon.x)
    expect(xs.slice(0, 4)).toEqual([...xs.slice(0, 4)].sort((a, b) => a - b))
    expect(xs.slice(4)).toEqual([...xs.slice(4)].sort((a, b) => a - b))
  })

  it('blinks the shield in its last seconds, faster in the last one, as items do', () => {
    const shown = (shield: number): boolean => {
      perkIcons.length = 0
      scene([{ shield }])
      return perkIcons.some(icon => icon.perk === 'wax-shield')
    }
    expect(shown(5)).toBe(true)
    expect(shown(ITEM_BLINK + 0.01)).toBe(true)
    expect(shown(2)).toBe(true)
    expect(shown(1.9)).toBe(false)
    expect(shown(0.9)).toBe(true)
    expect(shown(0.95)).toBe(false)
    expect(shown(0)).toBe(false)
  })

  it('wipes the compass from the top through the clear, gone at its end, a maze gate\'s too', () => {
    const compassAt = (stateTime: number, clearLength: number): { shown: boolean; clipped: boolean } => {
      perkIcons.length = 0
      const { recording } = scene([{ compass: 'east' }], { state: 'clear', stateTime, clearLength })
      return { shown: perkIcons.some(item => item.perk === 'waggle-compass'), clipped: recording.named('clip').length > 0 }
    }
    expect(compassAt(0, CLEAR_TIME)).toEqual({ shown: true, clipped: false })
    expect(compassAt(CLEAR_TIME / 2, CLEAR_TIME)).toEqual({ shown: true, clipped: true })
    expect(compassAt(CLEAR_TIME, CLEAR_TIME).shown).toBe(false)
    // A maze gate's clear is longer: at the plain clear's end it is still going.
    expect(compassAt(CLEAR_TIME, MAZE_GATE_TIME)).toEqual({ shown: true, clipped: true })
    expect(compassAt(MAZE_GATE_TIME, MAZE_GATE_TIME).shown).toBe(false)
  })
})

describe('the row\'s boxes', () => {
  it('hold each icon the bar drew, a box each, side by side', () => {
    const bee: Partial<PlayerState> = { ...holding(['shoe', 'wings', 'reed-pipe']), compass: 'east', shield: 5 }
    const { game } = scene([bee, { ...bee, lives: 7 }])
    const boxes = perkIconBoxes(game)
    expect(boxes.map(box => box.power)).toEqual(perkIcons.map(icon => icon.perk as HeldPower))
    expect(boxes.map(box => box.slot)).toEqual([0, 0, 0, 0, 0, 1, 1, 1, 1, 1])
    boxes.forEach((box, index) => {
      const icon = perkIcons[index]
      expect(icon.x).toBeCloseTo(box.x + box.w / 2)
      expect(icon.y).toBeCloseTo(box.y + box.h / 2)
      expect(box.w).toBeGreaterThan(0)
      for (const other of boxes.slice(index + 1)) {
        expect(box.x < other.x + other.w - 1e-9 && other.x < box.x + box.w - 1e-9).toBe(false)
      }
    })
  })

  it('keeps the shield\'s box while it blinks, and none for a bee out or on the title', () => {
    const { game } = scene([{ shield: 1.9 }])
    expect(perkIcons).toEqual([])
    expect(perkIconBoxes(game).map(box => box.power)).toEqual(['wax-shield'])
    expect(perkIconBoxes(scene([{ ...holding(['shoe']), phase: 'out', lives: 0 }]).game)).toEqual([])
    expect(perkIconBoxes(scene([holding(['shoe'])], { state: 'ready' }).game)).toEqual([])
  })
})

describe('the stage tabs', () => {
  it('wears II at stage II and III at stage III, in the bee\'s colour, centred over the icon; none at I', () => {
    const plain = scene([holding(['shoe', 'rose'])]).list
    expect(textsOf(plain).filter(item => item.font === sceneFont(6, 900))).toEqual([])
    for (const slot of [0, 1] as const) {
      perkIcons.length = 0
      const bee = { ...holding(['shoe', 'rose']), ...staged({ shoe: 2, rose: 3 }) }
      const { list } = scene(slot === 0 ? [bee] : [{}, bee])
      const two = textNamed(list, 'II')
      const three = textNamed(list, 'III')
      expect(two).toHaveLength(1)
      expect(three).toHaveLength(1)
      for (const [tab, perk] of [[two[0], 'shoe'], [three[0], 'rose']] as const) {
        expect([tab.font, tab.fill, tab.alpha]).toEqual([sceneFont(6, 900), BEE_TEXT_COLORS[slot], 1])
        const icon = perkIcons.find(item => item.perk === perk)
        expect(Number(tab.args[1])).toBeCloseTo(icon?.x ?? Number.NaN)
        expect(Number(tab.args[2])).toBeLessThan(icon?.y ?? Number.NaN)
      }
    }
  })

  it('is as faint as its perk when the perk is switched off', () => {
    const { list } = scene([{ ...holding(['shoe'], ['shoe']), ...staged({ shoe: 2 }) }])
    expect(textNamed(list, 'II')[0].alpha).toBeCloseTo(0.35)
  })

  it('wipes away from the right through the clear, gone at its end', () => {
    const bee = { ...holding(['shoe']), ...staged({ shoe: 2 }) }
    expect(textNamed(scene([bee], { state: 'clear', stateTime: 0 }).list, 'II')[0].clipped).toBe(false)
    const half = scene([bee], { state: 'clear', stateTime: CLEAR_TIME / 2, clearLength: CLEAR_TIME })
    expect(textNamed(half.list, 'II')[0].clipped).toBe(true)
    const rect = half.recording.named('rect').at(-1)
    expect(Number(rect?.args[2])).toBeCloseTo(9 / 2)
    expect(textNamed(scene([bee], { state: 'clear', stateTime: CLEAR_TIME, clearLength: CLEAR_TIME }).list, 'II')).toEqual([])
    expect(textNamed(scene([bee], { state: 'clear', stateTime: CLEAR_TIME, clearLength: MAZE_GATE_TIME }).list, 'II')).toHaveLength(1)
  })

  it('shows the reed pipe\'s range letter: the bee\'s colour at I, gold at II and III, glinting at III', () => {
    for (const stop of [0, 1, 2]) {
      const { list } = scene([{ ...holding(['reed-pipe']), rangeStop: stop }])
      const letter = tabNamed(list, RANGE_STOP_LETTERS[stop])
      expect(letter).toHaveLength(1)
      expect(letter[0].fill).toBe(BEE_TEXT_COLORS[0])
    }
    const gold = tabNamed(scene([{ ...holding(['reed-pipe']), rangeStop: 2, ...staged({ 'reed-pipe': 2 }) }]).list, 'L')
    expect(gold[0].fill).toBe(POWER_GOLD)
    const top = scene([{ ...holding(['reed-pipe']), rangeStop: 2, ...staged({ 'reed-pipe': 3 }) }]).list
    expect(tabNamed(top, 'L')[0].fill).toBe(POWER_GOLD)
    const glints = (list: readonly Painted[]): number => list.filter(item => item.name === 'fill' && item.fill === '#ffffff').length
    expect(glints(top)).toBe(1)
    expect(glints(scene([{ ...holding(['reed-pipe']), rangeStop: 2, ...staged({ 'reed-pipe': 2 }) }]).list)).toBe(0)
    // No numeral on the reed: its letter is its tab.
    expect(textNamed(top, 'III')).toEqual([])
  })

  it('keeps the reed\'s letter, faint and short when the reed is off, plain through the clear', () => {
    const off = tabNamed(scene([{ ...holding(['reed-pipe'], ['reed-pipe']), rangeStop: 2 }]).list, RANGE_STOP_LETTERS[0])
    expect(off[0].alpha).toBeCloseTo(0.35)
    const cleared = scene([{ ...holding(['reed-pipe']), rangeStop: 1, ...staged({ 'reed-pipe': 3 }) }], { state: 'clear', stateTime: CLEAR_TIME })
    expect(tabNamed(cleared.list, 'M')[0].fill).toBe(BEE_TEXT_COLORS[0])
  })
})

describe('the wings gauge', () => {
  const shades = (list: readonly Painted[]): Painted[] =>
    list.filter(item => item.name === 'fillRect' && item.fill === SCENE_INK && Math.abs(item.alpha - 0.6) < 1e-9)

  it('shades nothing on full wings, nor on wings switched off', () => {
    expect(shades(scene([{ ...holding(['wings']), wing: 1 }]).list)).toEqual([])
    expect(shades(scene([{ ...holding(['wings'], ['wings']), wing: 0.2 }]).list)).toEqual([])
  })

  it('shades the drained share of the icon from its top', () => {
    const shade = shades(scene([{ ...holding(['wings']), wing: 0.25 }]).list)
    expect(shade).toHaveLength(1)
    const icon = perkIcons[0]
    expect(Number(shade[0].args[1])).toBeCloseTo(icon.y - 7.5 * 0.64)
    expect(Number(shade[0].args[3])).toBeCloseTo(2 * 7.5 * 0.64 * 0.75)
  })

  it('has no shade or Wings icon when the tank is gone', () => {
    const removed = scene([{ ...holding([]), wing: 0 }]).list
    expect(shades(removed)).toEqual([])
  })
})

describe('a full row', () => {
  it('fits up to eleven with their tabs, the lives counted when they must be, and overlaps nothing else', async () => {
    const reach = await lifeIconReach()
    const failures: string[] = []
    let checked = 0
    for (const players of [1, 2] as const) {
      for (let lives = 1; lives <= 9; lives++) {
        for (const score of [0, 99999990]) {
          for (const [stage, held] of [[1, 11], [3, 11], [3, 6], [3, 3]] as const) {
            const world = kitWorld(kitRound('meadow'))
            const stages = Object.fromEntries(PERK_KINDS.map(perk => [perk, stage])) as Partial<Record<PerkKind, number>>
            for (let slot = 0; slot < players; slot++) {
              world.players.push(kitBee(slot as PlayerSlot, 100 + slot * 300, 400, {
                score, lives, ...holding(PERK_KINDS.slice(PERK_KINDS.length - (held - 2))), ...staged(stages), compass: 'east', shield: 5, rangeStop: 2,
              }))
            }
            lifeIcons.length = 0
            perkIcons.length = 0
            const { ctx, boxes } = boundsContext()
            drawScoreBar(ctx, kitReadout(world, { playerCount: players }), 99999990, Math.PI / 28, () => 1)
            expect(perkIcons).toHaveLength(held * players)
            const label = `${players} bee(s), ${lives} lives, ${held} held at stage ${stage}, score ${score}`
            const others = boxes.filter(box => box.by === 'bar' && box.x1 - box.x0 < SCREEN_WIDTH / 2 && box.y1 <= HUD_HEIGHT)
            for (const icon of lifeIcons) {
              const extent = icon.size * reach
              others.push({ x0: icon.x - extent, y0: icon.y - extent, x1: icon.x + extent, y1: icon.y + extent, by: 'bar', what: 'a life', perk: '' })
            }
            const perkBoxes = boxes.filter(box => box.by === 'perk')
            for (const perk of perkBoxes) {
              checked++
              if (perk.y0 < 0 || perk.y1 > HUD_HEIGHT - 2.6) failures.push(`${label}: a perk leaves the bar`)
              const hit = others.find(other => overlaps(perk, other))
              if (hit) failures.push(`${label}: a perk ${perk.what} at ${perk.x0.toFixed(1)}..${perk.x1.toFixed(1)} overlaps ${hit.what}`)
            }
            // A tab may sit on its own icon and touch the score's ink outline, nothing else.
            const tabs = boxes.filter(box => box.by === 'tab')
            expect(tabs.length).toBeGreaterThan(0)
            for (const tab of tabs) {
              checked++
              const middle = (tab.x0 + tab.x1) / 2
              const neighbours = perkBoxes.filter(perk => Math.abs((perk.x0 + perk.x1) / 2 - middle) > 4)
              // A stage-III reed letter's glint (a dot under 2 units) is part of its tab.
              const glint = (other: Box): boolean => other.what === 'fill' && other.x1 - other.x0 < 2 && other.y1 - other.y0 < 2
              const near = others.filter(other => !other.what.startsWith('strokeText') && !glint(other))
              const hit = [...near, ...neighbours].find(other => overlaps(tab, other))
              if (hit) {
                failures.push(`${label}: a tab ${tab.what} at ${tab.x0.toFixed(1)}..${tab.x1.toFixed(1)}, ${tab.y0.toFixed(1)}..${tab.y1.toFixed(1)} overlaps ${hit.what} at ${hit.x0.toFixed(1)}..${hit.x1.toFixed(1)}, ${hit.y0.toFixed(1)}..${hit.y1.toFixed(1)}`)
              }
              if (tab.y0 < 0) failures.push(`${label}: a tab leaves the bar`)
            }
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(1000)
    expect(failures.slice(0, 8)).toEqual([])
  })
})

// ── the passive shelf ────────────────────────────────────────────────────

function hushbell(roundsLeft: number, over: Partial<PassiveState> = {}): PassiveState {
  return { kind: 'hushbell', row: null, rounds: 3, roundsLeft, fresh: false, ...over }
}

describe('the passive shelf', () => {
  it('hangs a plate per passive from the bar down the left wall, its stalk and rounds left', () => {
    const passives = [hushbell(2), hushbell(1, { rounds: 5 })]
    const { list, game } = scene([{}], { passives })
    expect(passiveIcons).toEqual([
      { kind: 'hushbell', rounds: 3, roundsLeft: 2, x: 8, y: HUD_HEIGHT + 10, size: 12 },
      { kind: 'hushbell', rounds: 5, roundsLeft: 1, x: 8, y: HUD_HEIGHT + 38 + 10, size: 12 },
    ])
    const figures = textsOf(list).filter(item => item.args[1] === 8)
    expect(figures.map(item => [item.args[0], item.args[2], item.fill])).toEqual([
      ['2', HUD_HEIGHT + 23, '#f2fbff'], ['1', HUD_HEIGHT + 38 + 23, '#f2fbff'],
    ])
    expect(passiveIconBoxes(game)).toEqual([
      { passive: passives[0], x: 0, y: HUD_HEIGHT, w: 18, h: 40 },
      { passive: passives[1], x: 0, y: HUD_HEIGHT + 38, w: 18, h: 40 },
    ])
  })

  it('keeps inside the wall column', () => {
    const world = kitWorld(kitRound('meadow'))
    world.players.push(kitBee(0, 100, 400))
    const { ctx, boxes } = boundsContext()
    drawScoreBar(ctx, readout(world, { playerCount: 1, passives: [hushbell(2), hushbell(3)] }), 0, 1, null)
    const below = boxes.filter(box => box.y0 >= HUD_HEIGHT - 0.01)
    expect(below.length).toBeGreaterThan(0)
    for (const box of below) expect(box.x1).toBeLessThanOrEqual(16)
  })

  it('shows in play, the intro, the clear and between rounds; dimmed on the continue screen; nowhere else', () => {
    const passives = [hushbell(2)]
    const plates = (over: Partial<GameReadout>): { count: number; alpha: number; boxes: number } => {
      passiveIcons.length = 0
      const { list, game } = scene([{}], { passives, ...over })
      const figure = textsOf(list).filter(item => item.args[1] === 8)
      return { count: passiveIcons.length, alpha: figure[0]?.alpha ?? 0, boxes: passiveIconBoxes(game).length }
    }
    for (const state of ['playing', 'intro', 'clear', 'transition'] as const) expect(plates({ state })).toEqual({ count: 1, alpha: 1, boxes: 1 })
    expect(plates({ state: 'gameover', continueTime: 5, continuesLeft: 2 })).toEqual({ count: 1, alpha: 0.5, boxes: 1 })
    const hidden: Partial<GameReadout>[] = [
      { state: 'gameover', continueTime: 0, continuesLeft: 2 }, { state: 'gameover', continueTime: 5, continuesLeft: 0 }, { state: 'ready' }, { state: 'ending' },
    ]
    for (const over of hidden) expect(plates(over)).toEqual({ count: 0, alpha: 0, boxes: 0 })
    expect(passiveIconBoxes(scene([{}], { passives: [] }).game)).toEqual([])
  })

  it('marks both bees in a two-bee game', () => {
    const dots = (bees: number): Painted[] => scene(Array.from({ length: bees }, () => ({})), { passives: [hushbell(2)] }).list
      .filter(item => item.name === 'arc' && item.args[1] === HUD_HEIGHT + 31)
    expect(dots(1)).toEqual([])
    expect(dots(2).map(item => [item.args[0], item.fill])).toEqual([[5, BEE_TEXT_COLORS[0]], [11, BEE_TEXT_COLORS[1]]])
  })

  it('rims the last round\'s plate white in its intro, and glints while a bee is dying', () => {
    const edge = lookOfWorld('meadow').hudEdge
    const rims = (bees: Partial<PlayerState>[], over: Partial<GameReadout>, time = 1): Painted[] => scene(bees, over, undefined, time).list
      .filter(item => item.name === 'stroke' && (item.stroke === '#ffffff' || item.stroke === edge))
    expect(rims([{}], { state: 'intro', passives: [hushbell(1)] }).map(item => item.stroke)).toEqual(['#ffffff'])
    expect(rims([{}], { state: 'intro', passives: [hushbell(1, { fresh: true })] }).map(item => item.stroke)).toEqual([edge])
    expect(rims([{}], { state: 'intro', passives: [hushbell(2)] }).map(item => item.stroke)).toEqual([edge])
    expect(rims([{}], { state: 'playing', passives: [hushbell(1)] }).map(item => item.stroke)).toEqual([edge])
    const glint = [0, 1 / 16, 1 / 8].map(time => rims([{ phase: 'dying' }], { passives: [hushbell(2)] }, time)[0])
    expect(glint.every(item => item.stroke === '#ffffff')).toBe(true)
    expect(new Set(glint.map(item => item.alpha.toFixed(3))).size).toBeGreaterThan(1)
  })
})

// ── the line under the bar ───────────────────────────────────────────────

function task(over: Partial<TaskState> = {}): TaskState {
  return {
    row: 'kit', word: 'chain', count: 3, seconds: 10, pest: null, reward: { kind: 'points', look: 'berry', value: 100 },
    progress: 0, clock: Infinity, state: 'open', floorArmed: [false, false], missedAt: null, ...over,
  }
}

describe('the task line', () => {
  it('reads the task\'s card, with the whole seconds left on a timed one', () => {
    const card = taskCardText(task())
    expect(taskLineText(task())).toBe(card)
    expect(taskLineText(task({ clock: 11.2 }))).toBe(`${card}  12 s`)
    expect(taskLineText(task({ clock: -1 }))).toBe(`${card}  0 s`)
    expect(taskLineText(task({ clock: 4, state: 'missed' }))).toBe(card)
    expect(taskLineText(task({ state: 'done' }))).toBe(`Done: ${card}`)
  })

  it('is drawn centred under the bar in play and in the clear, faint once missed', () => {
    const card = taskCardText(task())
    const line = (over: Partial<GameReadout>, state: TaskState['state'] = 'open'): Painted[] =>
      textNamed(scene([{}], over, world => { world.task = task({ state }) }).list, state === 'done' ? `Done: ${card}` : card)
    expect(line({}).map(item => [item.args[1], item.args[2], item.alpha])).toEqual([[SCREEN_WIDTH / 2, HUD_HEIGHT + 9, 1]])
    expect(line({}, 'missed')[0].alpha).toBeCloseTo(0.4)
    expect(line({}, 'done')[0].fill).toBe(POWER_GOLD)
    expect(line({ state: 'clear' })).toHaveLength(1)
    expect(line({ state: 'intro' })).toEqual([])
    expect(textsOf(scene([{}]).list).filter(item => item.args[2] === HUD_HEIGHT + 9)).toEqual([])
  })
})

function climbOf(over: Partial<ClimbReadout>): ClimbReadout {
  return { goal: 'keys', keys: [0, 0], levers: [0, 0], jar: null, tideRows: null, doorOpen: false, doorRows: 5, ...over } as ClimbReadout
}

describe('the goal strip', () => {
  it('shows the keys filled as taken, the levers as pulled, and the door, centred', () => {
    scene([{}], { climb: climbOf({ keys: [1, 3], levers: [2, 2] }) })
    expect(climbIcons.map(icon => [icon.kind, icon.lit])).toEqual([
      ['key', true], ['key', false], ['key', false], ['lever', true], ['lever', true], ['door', false],
    ])
    const xs = climbIcons.map(icon => icon.x)
    expect((xs[0] + xs[xs.length - 1]) / 2).toBeCloseTo(SCREEN_WIDTH / 2)
    expect(climbIcons.every(icon => icon.y === HUD_HEIGHT + 9)).toBe(true)
    climbIcons.length = 0
    scene([{}], { climb: climbOf({ keys: [3, 3], doorOpen: true }) })
    expect(climbIcons.at(-1)).toMatchObject({ kind: 'door', lit: true })
  })

  it('counts the tide\'s rows, red once it is near', () => {
    const rows = (tideRows: number, text: string): Painted => textNamed(scene([{}], { climb: climbOf({ tideRows }) }).list, text)[0]
    expect(rows(10, '10 rows').fill).toBe('#fff4d0')
    expect(rows(TIDE_WARN_ROWS, `${TIDE_WARN_ROWS} rows`).fill).toBe('#ff6a4a')
    expect(rows(1, '1 row').fill).toBe('#ff6a4a')
  })

  it('rings the jar in its carrier\'s colour, and says when it is dropped', () => {
    const held = scene([{}, {}], { climb: climbOf({ jar: 'held' }) }, world => {
      world.climb = { jar: { body: { x: 0, y: 0, w: 8, h: 8 }, vy: 0, holder: 1, home: false } } as unknown as World['climb']
    }).list
    expect(held.some(item => item.name === 'stroke' && item.stroke === BEE_TEXT_COLORS[1])).toBe(true)
    const dropped = scene([{}], { climb: climbOf({ jar: 'dropped' }) }).list
    expect(textNamed(dropped, 'dropped')).toHaveLength(1)
  })

  it('shows nothing outside a climb, nor in the intro', () => {
    scene([{}])
    scene([{}], { state: 'intro', climb: climbOf({ keys: [0, 2] }) })
    expect(climbIcons).toEqual([])
  })
})

// ── the jar and the charm mark ───────────────────────────────────────────

const PLAN_SLOT = { world: 'meadow', worldName: 'Meadow', slot: 1, slots: 4, tier: 'fixed' } as NonNullable<GameReadout['slot']>

describe('the honey jar and the charm mark', () => {
  it('shows the jar\'s honey in a planned run, never in a flat one', () => {
    expect(scene([{}], { slot: PLAN_SLOT, honey: 1234 }).recording.texts()).toContain('1,234')
    expect(scene([{}], { slot: null, honey: 1234 }).recording.texts()).not.toContain('1,234')
  })

  it('draws the jar\'s pot inside its box, and nothing when it has no size', () => {
    const { ctx, boxes } = boundsContext()
    drawHoneyPot(ctx, 100, 50, 16, 1)
    expect(boxes.length).toBeGreaterThan(0)
    for (const box of boxes) {
      expect(box.x0).toBeGreaterThanOrEqual(100 - 16 * 0.6)
      expect(box.x1).toBeLessThanOrEqual(100 + 16 * 0.6)
      expect(box.y0).toBeGreaterThanOrEqual(50 - 16 * 0.65)
      expect(box.y1).toBeLessThanOrEqual(50 + 16 * 0.6)
    }
    const { recording } = recordingCanvas()
    drawHoneyPot(recording.ctx, 0, 0, 0, 1)
    drawHoneyPot(recording.ctx, 0, 0, Number.NaN, Number.NaN)
    expect(recording.calls).toEqual([])
  })

  it('keeps the jar and the mark at the play area\'s top right, inside the wall', () => {
    const world = kitWorld(kitRound('meadow'))
    world.players.push(kitBee(0, 100, 400))
    const { ctx, boxes } = boundsContext()
    drawScoreBar(ctx, readout(world, { playerCount: 1, slot: PLAN_SLOT, honey: 99999 }), 0, 1, null)
    const under = boxes.filter(box => box.y0 >= HUD_HEIGHT)
    expect(under.length).toBeGreaterThan(0)
    for (const box of under) {
      expect(box.x1).toBeLessThanOrEqual(SCREEN_WIDTH - 16)
      expect(box.x0).toBeGreaterThan(SCREEN_WIDTH / 2 + 60)
    }
  })

  it('shows the round\'s charm faint while it lies in the round, a gold tick once it is gone', () => {
    const lying = scene([{}], { slot: PLAN_SLOT }, world => { world.items.push(kitTreat('berry', 200, 300, { source: 'charm' })) })
    expect(treatIcons.map(icon => [icon.treat, icon.alpha])).toEqual([['berry', 0.45]])
    expect(lying.list.some(item => item.name === 'stroke' && item.stroke === POWER_GOLD)).toBe(false)
    treatIcons.length = 0
    const taken = scene([{}], { slot: PLAN_SLOT }, world => { world.items.push(kitTreat('berry', 200, 300)) })
    expect(treatIcons).toEqual([])
    expect(taken.list.some(item => item.name === 'stroke' && item.stroke === POWER_GOLD)).toBe(true)
  })

  it('shows no charm mark in a flat run, a detour or a bonus room', () => {
    const marks = (over: Partial<GameReadout>, kind: RoundDefinition['kind'] = 'normal'): number => {
      treatIcons.length = 0
      const world = kitWorld(kitRound('meadow', kind))
      world.players.push(kitBee(0, 100, 400))
      world.items.push(kitTreat('berry', 200, 300, { source: 'charm' }))
      const { recording } = recordingCanvas()
      drawScoreBar(recording.ctx, readout(world, { playerCount: 1, ...over }), 0, 1, null)
      return treatIcons.length + painted(recording).filter(item => item.name === 'stroke' && item.stroke === POWER_GOLD).length
    }
    expect(marks({ slot: PLAN_SLOT })).toBe(1)
    expect(marks({ slot: null })).toBe(0)
    expect(marks({ slot: PLAN_SLOT, detour: 'maze' })).toBe(0)
    expect(marks({ slot: PLAN_SLOT }, 'bonus')).toBe(0)
  })
})
