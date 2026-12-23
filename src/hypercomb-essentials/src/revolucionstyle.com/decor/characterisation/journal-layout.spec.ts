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
//
// RE-CUT after Wave 1 Stage 1B, which changed two things here on purpose.
// The writing box is set in the look's hand (journal-look TYPE.hand: a line
// 1.95 of the hand, letters 0.065 of it apart, where the scroll's own was 74
// to 38 and 2.5 to 38), and where that hand would be drawn smaller than a
// rem the page is LIFTED off the sheet toward the reader: the same lines on a
// leaf centred across the surface, its hand a rem (writing-desk.ts seat,
// W1-22). And a pressed seal's decisions stand beside the pressed seal, which
// stays in sight at the drawer's leading edge, on whichever side has room
// (picker-panel.ts placePickerPanel), where they stood beside the page. The
// guards are as before: where the page and the box lie at the four sizes,
// that they follow the surface, that the box is inside the scroll's spot in
// a hand that follows its lines, that the decisions come up level with the
// seal; and, newly, that a lifted page lies on the surface.
//
// RE-CUT after Wave 2's contract and scene package (W2-CT), which changed the
// writing box on purpose where the page's hand would be drawn too small to
// read. The page is no longer lifted off the sheet onto a leaf of its own:
// the stage brings the SHEET itself nearer (DecorStage.bring, so the stand-in
// stage keeps where it was asked to bring it), until its hand reads at the
// look's smallest text (journal-look SMALLEST_TEXT_REM, 13 px) or its page is
// as wide as the surface leaves room for, kept a quarter rem inside the
// surface (writing-desk.ts nearerSheet). At 375 the box and the lines lie on
// the page of the sheet brought near, in that hand (a line of 25.35 px, where
// the lifted leaf's was 31.2); at 768 the hand where the page lies (13.17 px)
// is the smallest text or more, so nothing is brought and they lie on the
// sheet where it stands, where the leaf was lifted before (the threshold was
// a rem). The clear box under the lines keeps its letters a rem as before.
// The spot the layout gave the sheet is unchanged, and the sheet goes back
// to it when the writing is put down. The guards are as
// before: where the page and the box lie at the four sizes, that they follow
// the surface (brought there, and sent back at once when the surface grows),
// that the box is inside the scroll's spot in a hand that follows its lines
// where it is not brought, and that a page brought near lies on the surface.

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

/** The lines the writing box shows its words in (writing-desk.ts). */
function linesOf(world: World): HTMLElement {
  const lines = world.host?.querySelector<HTMLElement>('.hc-journal-scene-writing-lines')
  expect(lines, 'the writing box shows no lines').toBeTruthy()
  return lines!
}

/** The writing box lies wholly on the surface. */
function onSurface(world: World, { width, height }: Size): void {
  const box = world.box!.style
  expect(px(box.left), 'box left on the surface').toBeGreaterThanOrEqual(0)
  expect(px(box.top), 'box top on the surface').toBeGreaterThanOrEqual(0)
  expect(px(box.left) + px(box.width), 'box right on the surface').toBeLessThanOrEqual(width)
  expect(px(box.top) + px(box.height), 'box foot on the surface').toBeLessThanOrEqual(height)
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
  box: readonly number[]; brought: boolean; panel: readonly number[]
}[] = [
  {
    viewport: { width: 375, height: 812 }, header: { width: 324, height: 44 }, words: 119.36,
    cigar: [56, 106.6, 96], scroll: [141.1, 472.5, 259.624],
    shelf: { x: 328.6, ys: [200.305, 278.075, 355.845, 433.615, 511.385, 589.155, 666.925, 744.695] }, label: null,
    box: [80, 248.419, 280.17, 315.162, 25.35, 16, 1.04], brought: true, panel: [8, 128.075],
  },
  {
    viewport: { width: 768, height: 1024 }, header: { width: 408, height: 55 }, words: 180,
    cigar: [103.968, 135, 115.2], scroll: [262.2, 596, 482.448],
    shelf: { x: 567.224, ys: [291.5, 378.5, 465.5, 552.5, 639.5, 726.5, 813.5, 900.5] }, label: 610.724,
    box: [92, 140.785, 660, 742.43, 59.717, 30.624, 1.991], brought: true, panel: [174, 228.5],
  },
  {
    viewport: { width: 1440, height: 900 }, header: { width: 648, height: 87 }, words: 396,
    cigar: [253.44, 133.8, 216], scroll: [598.2, 543, 622.279],
    shelf: { x: 973.14, ys: [258.188, 339.563, 420.938, 502.313, 583.688, 665.063, 746.438, 827.813] }, label: 1016.64,
    box: [372.186, 16, 771.628, 868, 69.817, 35.804, 2.327], brought: true, panel: [1014, 189.563],
  },
  {
    viewport: { width: 1920, height: 1080 }, header: { width: 648, height: 87 }, words: 636,
    cigar: [484.2, 153.8, 230], scroll: [838.2, 643, 763.176],
    shelf: { x: 1283.588, ys: [338.5, 425.5, 512.5, 599.5, 686.5, 773.5, 860.5, 947.5] }, label: 1327.088,
    box: [532.178, 16, 931.643, 1048, 84.296, 43.229, 2.81], brought: true, panel: [1325, 275.5],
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
      // The lines the box shows lie where the box does: on the page of the
      // sheet brought to fill the surface beside the rail (D-45: the editor
      // is full screen); a page brought near is on the surface.
      const lines = linesOf(world)
      expect(!!stage.brought.get('scroll')?.to, 'brought').toBe(today.brought)
      expect(lines.classList.contains('lifted'), 'never lifted').toBe(false)
      for (const side of ['left', 'top', 'width', 'height'] as const) near(px(lines.style[side]), px(box[side]), `lines ${side}`)
      onSurface(world, today.viewport)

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

  // The cigar's tile shows its depth since W3-R20: its picker, the humidor,
  // alone (kit/decor.ts `depth`: another's word shows that one).
  it('fills the room when the tile is the cigar, with its picker, no wider than four fifths of the page', async () => {
    const { stage } = await sceneAt({ width: 1440, height: 900 }, { width: 240, height: 87 }, [...JOURNAL, 'cigar'])
    expect(stage.names).toEqual(['humidor'])
    // Deeper than it is wide, the room's height bounds it before four fifths of its width do.
    spotNear(stage, 'humidor', [720, 450, 720])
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
    // Brought near there, as when it opens there, and the box with it.
    expect(stage.brought.get('scroll')?.to, 'brought near at 375').toBeTruthy()
    near(px(world.box?.style.left), today.box[0]!, 'box left')
    near(px(world.box?.style.top), today.box[1]!, 'box top')

    world.screen.header = { width: 648, height: 87 }
    world.resize(1440, 900)
    await settle()
    expect(world.host!.querySelectorAll('.hc-journal-scene-aspect')).toHaveLength(8)
    // Still written on: the sheet fills the surface as it is now, there at
    // once, the box on its page.
    expect(stage.brought.get('scroll')?.to, 'filling the surface at 1440').toBeTruthy()
    expect(stage.brought.get('scroll')?.now).toBe(true)
    near(px(world.box?.style.left), TODAY[2]!.box[0]!, 'box left on the page filling the surface')
    near(px(world.box?.style.top), TODAY[2]!.box[1]!, 'box top on the page filling the surface')
  })
})

describe('the writing box', () => {
  it('fills the surface beside the rail while it is written on, in a hand whose size follows its lines (D-45)', async () => {
    const { world, stage } = await sceneAt({ width: 1440, height: 900 }, { width: 648, height: 87 })
    stage.press('scroll', 'write')
    await settle()
    const box = world.box!.style
    const spot = stage.spots.get('scroll')!

    // The rail stands at the leading edge, 4.75 rem across; the page takes
    // the rest of the surface, a rem clear of the rail and of every edge, as
    // tall as the surface allows.
    const rail = world.host!.querySelector<HTMLElement>('.hc-journal-writing-rail')!
    expect(rail, 'the rail').toBeTruthy()
    expect(rail.style.getPropertyValue('--hc-writing-rail')).toBe('76px')
    expect(px(box.left)).toBeGreaterThanOrEqual(76 + 16 - 0.002)
    expect(px(box.left) + px(box.width)).toBeLessThanOrEqual(1440 - 16 + 0.002)
    near(px(box.top), 16, 'a rem under the top')
    near(px(box.top) + px(box.height), 900 - 16, 'a rem over the foot')
    // In the middle of the room beside the rail.
    near(px(box.left) + px(box.width) / 2, 76 + (1440 - 76) / 2, 'in the middle of its room')
    near(px(box.lineHeight) * (920 / 74), px(box.height), 'the lines fill the page')
    // The look's hand (journal-look TYPE.hand): a line is 1.95 of the hand,
    // the letters 0.065 of it apart.
    near(px(box.fontSize), px(box.lineHeight) / 1.95, 'the hand to the line')
    near(px(box.letterSpacing), px(box.fontSize) * 0.065, 'the room between the letters')
    // The sheet itself is brought there, the same page larger: the box lies
    // on the page of the sheet where it is brought, and the spot the layout
    // gave it stands.
    const brought = stage.brought.get('scroll')!
    const to = brought.to!
    expect(to.width / spot.width).toBeGreaterThan(1)
    const toTall = to.width * (13.6 / 13)
    near(px(box.left), to.x - to.width / 2 + to.width * 0.20576923, 'on the brought page, across')
    near(px(box.top), to.y - toTall / 2 + toTall * 0.18637455, 'on the brought page, down')
    spotNear(stage, 'scroll', TODAY[2]!.scroll)
    const lines = linesOf(world)
    expect(lines.classList.contains('lifted')).toBe(false)
    for (const side of ['left', 'top', 'width', 'height'] as const) near(px(lines.style[side]), px(box[side]), `lines ${side}`)
    onSurface(world, { width: 1440, height: 900 })
  })

  it('on a phone the rail is narrower and the page beside it never falls under the smallest text; put down, the sheet goes back', async () => {
    const { world, stage } = await sceneAt({ width: 375, height: 812 }, { width: 324, height: 44 })
    stage.press('scroll', 'write')
    await settle()
    const box = world.box!.style
    const spot = stage.spots.get('scroll')!
    const tall = spot.width * (13.6 / 13)
    // As it lies on the sheet (the scroll's page: 9.6 of its 13 across less
    // the margins, 11 of its 13.6 down less the margins, 920 / 74 lines), its
    // hand would be under the smallest text (13 px).
    const lies = {
      width: (spot.width * 9.6 * (1 - 208 / 1024)) / 13,
      line: ((tall * 11 * (920 / 1176)) / 13.6) / (920 / 74),
    }
    expect(lies.line / 1.95).toBeLessThan(13)

    // The rail: 17% of the surface, never under 4 rem.
    const rail = world.host!.querySelector<HTMLElement>('.hc-journal-writing-rail')!
    expect(rail.style.getPropertyValue('--hc-writing-rail')).toBe('64px')
    // The stage is asked to bring the sheet nearer, in its own time; the spot
    // the layout gave it stands.
    const brought = stage.brought.get('scroll')!
    expect(brought.now).toBe(false)
    const to = brought.to!
    spotNear(stage, 'scroll', TODAY[0]!.scroll)
    const by = to.width / spot.width
    expect(by).toBeGreaterThan(1)
    // The same page, larger by as much as the sheet is brought: a rem clear
    // of the rail, inside the surface, its hand the smallest text (the room
    // beside the rail would fit it a hair smaller, and it is never drawn
    // smaller than that), its own lines and its own breaks.
    near(px(box.left), 64 + 16, 'a rem clear of the rail')
    expect(px(box.left) + px(box.width)).toBeLessThanOrEqual(375 - 4 + 0.002)
    near(px(box.lineHeight), 13 * 1.95, 'the hand the smallest text, its line 1.95 of it')
    // The clear box under the lines keeps its letters a rem, so a phone does
    // not zoom in on it.
    near(px(box.fontSize), 16, 'the clear box at a rem')
    near(px(box.lineHeight) * (920 / 74), px(box.height), 'the lines fill the page')
    near(px(box.width), lies.width * by, 'the page as much larger as the sheet')
    near(px(box.width) / px(box.lineHeight), lies.width / lies.line, 'the measure to the line')
    // The box lies on the page of the sheet where it is brought.
    const toTall = to.width * (13.6 / 13)
    near(px(box.left), to.x - to.width / 2 + to.width * 0.20576923, 'on the brought page, across')
    near(px(box.top), to.y - toTall / 2 + toTall * 0.18637455, 'on the brought page, down')
    const lines = linesOf(world)
    expect(lines.classList.contains('lifted')).toBe(false)
    for (const side of ['left', 'top', 'width', 'height'] as const) near(px(lines.style[side]), px(box[side]), `lines ${side}`)
    onSurface(world, { width: 375, height: 812 })

    // Put down: the rail goes, and the sheet goes back to where it stands, in the stage's time.
    world.box!.blur()
    await settle()
    expect(world.host!.querySelector('.hc-journal-writing-rail')).toBeNull()
    expect(stage.brought.get('scroll')).toEqual({ to: null, now: false })
  })
})

describe('the choices panel', () => {
  it('comes up beside the seal pressed, past the page, level with the seal', async () => {
    const { world, stage } = await sceneAt({ width: 1440, height: 900 }, { width: 648, height: 87 })
    stage.press('strength', 'use')
    await settle()
    const scroll = stage.spots.get('scroll')!
    const seal = stage.spots.get('strength')!

    // Beside the seal, which stays in sight at its leading edge (whole px).
    near(px(world.panel?.style.left), Math.round(seal.x + seal.width / 2 + 12), 'beside the seal')
    expect(px(world.panel?.style.left)).toBeGreaterThan(scroll.x + scroll.width / 2 + 12)
    near(px(world.panel?.style.top), seal.y - 300 / 2, 'level with the seal')
  })

  it('comes up on the other side of the seal pressed where there is no room past it, the seal kept in sight', async () => {
    const { world, stage } = await sceneAt({ width: 768, height: 1024 }, { width: 408, height: 55 })
    stage.press('strength', 'use')
    await settle()
    const seal = stage.spots.get('strength')!

    near(px(world.panel?.style.left), Math.round(seal.x - seal.width / 2 - 12 - 352), 'before the seal')
    near(px(world.panel?.style.top), seal.y - 300 / 2, 'level with the seal')
    expect(px(world.panel?.style.left)).toBeGreaterThanOrEqual(8)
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
