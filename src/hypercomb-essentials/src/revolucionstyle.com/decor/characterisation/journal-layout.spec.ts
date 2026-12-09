// revolucionstyle.com/decor/characterisation/journal-layout.spec.ts
//
// CHARACTERISATION (W0-10a): where the journal scene puts things TODAY, as far
// as it can be held without a GPU (journal-scene.drone.ts #layout,
// #seatWriting, #decide). The surface and the header are measured by the
// world's stand-in (a browser would measure them from the font); what is
// pinned is what the scene does with those measures: the spot it gives each
// artifact, where the header's words go, where the writing box and the
// choices panel are laid.
//
// The header sizes stand for "CIGAR JOURNAL" in the header's own type at each
// width. The four viewports are the harness's (plan CT10).
//
// Every later step of the carve must keep this file green; a step may change
// only the import paths in today.test.ts, and says so.

import { afterEach, describe, expect, it } from 'vitest'
import { bootToday, type Journal } from './today.test.js'
import { World, settle, type FakeStage, type Size } from './world.test.js'

const JOURNAL = ['cigar-journal']
const SEALS = ['humidor', 'flavour', 'strength', 'wrapper', 'vitola', 'burn', 'draw', 'pairing']

let journal: Journal | null = null
afterEach(() => { journal?.close(); journal = null })

async function sceneAt(viewport: Size, header: Size, segments: readonly string[] = JOURNAL, ready?: (world: World) => void): Promise<{ world: World; stage: FakeStage }> {
  const world = new World()
  world.screen.viewport = viewport
  world.screen.header = header
  world.hive.tile([...JOURNAL, 'scroll'])
  ready?.(world)
  journal = await bootToday(world)
  const stage = await journal.open(segments)
  return { world, stage }
}

const px = (value: string | undefined): number => parseFloat(value ?? '')

/** A number to within a thousandth, as pinned below. */
function near(actual: number, expected: number, what: string): void {
  expect(Math.abs(actual - expected), `${what}: ${actual} against ${expected}`).toBeLessThan(0.002)
}

function spotNear(stage: FakeStage, name: string, [x, y, width]: readonly number[]): void {
  const spot = stage.spots.get(name)
  expect(spot, `${name} was given no spot`).toBeDefined()
  near(spot!.x, x!, `${name} x`)
  near(spot!.y, y!, `${name} y`)
  near(spot!.width, width!, `${name} width`)
}

/** Today's page, measured at the harness's four sizes. */
const TODAY: {
  viewport: Size; header: Size; words: number
  cigar: readonly number[]; scroll: readonly number[]
  shelf: { x: number; ys: readonly number[] }; label: number | null
  box: readonly number[]; panel: readonly number[]
}[] = [
  {
    viewport: { width: 375, height: 812 }, header: { width: 324, height: 44 }, words: 119.36,
    cigar: [56, 106.6, 96], scroll: [141.1, 472.5, 259.624],
    shelf: { x: 328.6, ys: [200.305, 278.075, 355.845, 433.615, 511.385, 589.155, 666.925, 744.695] }, label: null,
    box: [64.711, 387.317, 152.779, 171.86, 13.824, 7.099, 0.467], panel: [15, 128.075],
  },
  {
    viewport: { width: 768, height: 1024 }, header: { width: 408, height: 55 }, words: 180,
    cigar: [103.968, 135, 115.2], scroll: [262.2, 596, 482.448],
    shelf: { x: 567.224, ys: [291.5, 378.5, 465.5, 552.5, 639.5, 726.5, 813.5, 900.5] }, label: 610.724,
    box: [120.249, 437.709, 283.902, 319.36, 25.688, 13.191, 0.868], panel: [408, 228.5],
  },
  {
    viewport: { width: 1440, height: 900 }, header: { width: 648, height: 87 }, words: 396,
    cigar: [253.44, 133.8, 216], scroll: [598.2, 543, 622.279],
    shelf: { x: 973.14, ys: [258.188, 339.563, 420.938, 502.313, 583.688, 665.063, 746.438, 827.813] }, label: 1016.64,
    box: [415.106, 338.83, 366.187, 411.922, 33.133, 17.014, 1.119], panel: [921.34, 189.563],
  },
  {
    viewport: { width: 1920, height: 1080 }, header: { width: 648, height: 87 }, words: 636,
    cigar: [484.2, 153.8, 230], scroll: [838.2, 643, 763.176],
    shelf: { x: 1283.588, ys: [338.5, 425.5, 512.5, 599.5, 686.5, 773.5, 860.5, 947.5] }, label: 1327.088,
    box: [613.65, 392.601, 449.1, 505.19, 40.635, 20.867, 1.373], panel: [1231.788, 275.5],
  },
]

describe('today\'s page at the four sizes', () => {
  for (const today of TODAY) {
    it(`lays the page out as it does today at ${today.viewport.width} by ${today.viewport.height}`, async () => {
      const { world, stage } = await sceneAt(today.viewport, today.header)

      near(px(world.header?.style.left), today.words, 'the header\'s left')
      spotNear(stage, 'cigar', today.cigar)
      spotNear(stage, 'scroll', today.scroll)
      SEALS.forEach((seal, index) => spotNear(stage, seal, [today.shelf.x, today.shelf.ys[index]!, 58]))

      const labels = [...world.host!.querySelectorAll<HTMLElement>('.hc-journal-scene-aspect')]
      if (today.label === null) expect(labels).toEqual([])
      else {
        expect(labels.map(label => label.dataset['name'])).toEqual(SEALS)
        labels.forEach((label, index) => {
          near(px(label.style.left), today.label!, `${label.dataset['name']} label left`)
          near(px(label.style.top), today.shelf.ys[index]!, `${label.dataset['name']} label top`)
          expect(label.style.fontSize).toBe('17.4px')
        })
      }

      stage.press('scroll', 'write')
      await settle()
      const box = world.box!.style
      const [left, top, width, height, lineHeight, fontSize, letterSpacing] = today.box
      near(px(box.left), left!, 'box left')
      near(px(box.top), top!, 'box top')
      near(px(box.width), width!, 'box width')
      near(px(box.height), height!, 'box height')
      near(px(box.lineHeight), lineHeight!, 'box line height')
      near(px(box.fontSize), fontSize!, 'box font size')
      near(px(box.letterSpacing), letterSpacing!, 'box letter spacing')

      world.box!.blur()
      await settle()
      stage.press('flavour', 'use')
      await settle()
      near(px(world.panel?.style.left), today.panel[0]!, 'panel left')
      near(px(world.panel?.style.top), today.panel[1]!, 'panel top')
    })
  }
})

describe('the header line', () => {
  it('centres the words on the page and stands the cigar just left of them, level with the words', async () => {
    const { world, stage } = await sceneAt({ width: 1440, height: 900 }, { width: 648, height: 87 })
    const words = px(world.header?.style.left)
    const cigar = stage.spots.get('cigar')!

    // The words in the middle of the page.
    near(words, (1440 - 648) / 2, 'the words centred')
    // A sixth of the cigar's width between its right end and the words.
    near(cigar.x + cigar.width / 2 + cigar.width * 0.16, words, 'the cigar\'s right end')
    // Its width is 15% of the page, between 96 and 230.
    near(cigar.width, 1440 * 0.15, 'the cigar\'s width')
    // Level with the words (two fifths down the header), not with the rule under them.
    near(cigar.y, Math.round(900 * 0.11) + 87 * 0.4, 'the cigar\'s height')
  })

  it('moves the words over on a page too narrow for both, and keeps the cigar on the page', async () => {
    const { world, stage } = await sceneAt({ width: 375, height: 812 }, { width: 324, height: 44 })
    const cigar = stage.spots.get('cigar')!

    near(cigar.width, 96, 'the cigar at its least')
    near(cigar.x - cigar.width / 2, 8, 'the cigar\'s left end')
    near(px(world.header?.style.left), 8 + 96 * 1.16, 'the words moved over')
  })

  it('caps the cigar at 230 wide on a wide page', async () => {
    const { stage } = await sceneAt({ width: 2560, height: 1440 }, { width: 648, height: 87 })
    near(stage.spots.get('cigar')!.width, 230, 'the cigar at its most')
  })

  it('centres the words when the cigar did not come up', async () => {
    const { world, stage } = await sceneAt({ width: 1440, height: 900 }, { width: 648, height: 87 }, JOURNAL, w => w.refuse.add('cigar'))
    expect(stage.names).not.toContain('cigar')
    near(px(world.header?.style.left), (1440 - 648) / 2, 'the words centred')
  })
})

describe('a lone artifact', () => {
  it('fills the room when the tile is the scroll, the header centred over it', async () => {
    const { world, stage } = await sceneAt({ width: 1440, height: 900 }, { width: 300, height: 87 }, [...JOURNAL, 'scroll'])
    expect(stage.names).toEqual(['scroll'])
    near(px(world.header?.style.left), (1440 - 300) / 2, 'the header centred')
    spotNear(stage, 'scroll', [720, 450, Math.min(1440 * 0.8, 900 * 0.8 * (13 / 13.6))])
  })

  it('fills the room when the tile is the cigar, no wider than four fifths of the page', async () => {
    const { stage } = await sceneAt({ width: 1440, height: 900 }, { width: 240, height: 87 }, [...JOURNAL, 'cigar'])
    expect(stage.names).toEqual(['cigar'])
    spotNear(stage, 'cigar', [720, 450, 1440 * 0.8])
  })

  it('lays the writing box over a lone scroll\'s page', async () => {
    const { world, stage } = await sceneAt({ width: 1440, height: 900 }, { width: 300, height: 87 }, [...JOURNAL, 'scroll'])
    stage.press('scroll', 'write')
    await settle()
    const spot = stage.spots.get('scroll')!
    const tall = spot.width * (13.6 / 13)
    near(px(world.box?.style.left), spot.x - spot.width / 2 + spot.width * 0.20576923, 'box left')
    near(px(world.box?.style.top), spot.y - tall / 2 + tall * 0.18637455, 'box top')
  })
})

describe('the shelf', () => {
  it('stands the seals down the right of the page in the order asked for, evenly, beside the scroll', async () => {
    const { stage } = await sceneAt({ width: 1440, height: 900 }, { width: 648, height: 87 })
    const seals = SEALS.map(seal => stage.spots.get(seal)!)
    const scroll = stage.spots.get('scroll')!

    expect(new Set(seals.map(seal => seal.x)).size).toBe(1)
    expect(seals[0]!.x).toBeGreaterThan(scroll.x + scroll.width / 2)
    const steps = seals.slice(1).map((seal, index) => seal.y - seals[index]!.y)
    for (const step of steps) near(step, steps[0]!, 'an even step')
    // Centred between the rule under the header and the foot of the page.
    const top = Math.round(900 * 0.11) + 87 + 900 * 0.035, bottom = 900 - 900 * 0.035
    near((seals[0]!.y + seals.at(-1)!.y) / 2, (top + bottom) / 2, 'the shelf centred')
  })

  it('names each seal beside it on a wide page, with its hint', async () => {
    const { world } = await sceneAt({ width: 1440, height: 900 }, { width: 648, height: 87 })
    const labels = [...world.host!.querySelectorAll<HTMLElement>('.hc-journal-scene-aspect')]

    expect(labels.map(label => [label.dataset['name'], label.textContent, label.title])).toEqual([
      ['humidor', 'Cigar', 'Which cigar this was, from the ones you have kept.'],
      ['flavour', 'Flavour', 'What it tasted of.'],
      ['strength', 'Strength', 'How strong it was.'],
      ['wrapper', 'Wrapper', 'The leaf it was wrapped in.'],
      ['vitola', 'Vitola', 'Its shape and size.'],
      ['burn', 'Burn', 'How it burned.'],
      ['draw', 'Draw', 'How it drew.'],
      ['pairing', 'Pairing', 'What you had with it, in your own words.'],
    ])
  })

  it('names no seal on a page 620 wide or narrower', async () => {
    const { world } = await sceneAt({ width: 620, height: 900 }, { width: 400, height: 60 })
    expect(world.host!.querySelectorAll('.hc-journal-scene-aspect')).toHaveLength(0)
  })
})

describe('the layout follows the surface', () => {
  it('lays the page out again when the surface is resized, the names and the writing box with it', async () => {
    const { world, stage } = await sceneAt({ width: 1440, height: 900 }, { width: 648, height: 87 })
    stage.press('scroll', 'write')
    await settle()
    expect(world.host!.querySelectorAll('.hc-journal-scene-aspect')).toHaveLength(8)

    world.screen.header = { width: 324, height: 44 }
    world.resize(375, 812)
    await settle()
    expect(world.host!.querySelectorAll('.hc-journal-scene-aspect')).toHaveLength(0)
    const today = TODAY[0]!
    spotNear(stage, 'scroll', today.scroll)
    near(px(world.box?.style.left), today.box[0]!, 'box left')
    near(px(world.box?.style.top), today.box[1]!, 'box top')

    world.screen.header = { width: 648, height: 87 }
    world.resize(1440, 900)
    await settle()
    expect(world.host!.querySelectorAll('.hc-journal-scene-aspect')).toHaveLength(8)
  })
})

describe('the writing box', () => {
  it('lies inside the scroll\'s spot, in a hand whose size follows its lines', async () => {
    const { world, stage } = await sceneAt({ width: 1440, height: 900 }, { width: 648, height: 87 })
    stage.press('scroll', 'write')
    await settle()
    const box = world.box!.style
    const spot = stage.spots.get('scroll')!
    const tall = spot.width * (13.6 / 13)

    expect(px(box.left)).toBeGreaterThan(spot.x - spot.width / 2)
    expect(px(box.left) + px(box.width)).toBeLessThan(spot.x + spot.width / 2)
    expect(px(box.top)).toBeGreaterThan(spot.y - tall / 2)
    expect(px(box.top) + px(box.height)).toBeLessThan(spot.y + tall / 2)
    near(px(box.lineHeight) * (920 / 74), px(box.height), 'the lines fill the page')
    near(px(box.fontSize), px(box.lineHeight) * (38 / 74), 'the hand to the line')
    near(px(box.letterSpacing), px(box.fontSize) * (2.5 / 38), 'the room between the letters')
  })
})

describe('the choices panel', () => {
  it('comes up beside the page, level with the seal set down', async () => {
    const { world, stage } = await sceneAt({ width: 1440, height: 900 }, { width: 648, height: 87 })
    stage.press('strength', 'use')
    await settle()
    const scroll = stage.spots.get('scroll')!
    const seal = stage.spots.get('strength')!

    near(px(world.panel?.style.left), scroll.x + scroll.width / 2 + 12, 'beside the page')
    near(px(world.panel?.style.top), seal.y - 300 / 2, 'level with the seal')
  })

  it('comes up where a seal was let go, kept inside the surface', async () => {
    const { world, stage } = await sceneAt({ width: 1440, height: 900 }, { width: 648, height: 87 })
    stage.drop('burn', 'scroll', { x: 600, y: 880 })
    await settle()

    near(px(world.panel?.style.top), 900 - 300 - 8, 'kept off the foot of the surface')
    stage.drop('draw', 'scroll', { x: 600, y: 20 })
    await settle()
    near(px(world.panel?.style.top), 8, 'kept off the top of the surface')
  })
})
