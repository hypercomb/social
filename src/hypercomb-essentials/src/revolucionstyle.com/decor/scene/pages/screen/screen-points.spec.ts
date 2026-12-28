// An entry's timeline made for the journal screen from its own words, by the
// timeline's own reading of them: the ticks are the points told, the lines a
// place marks are exactly what `toldAt` says the point in view changed, each
// answer is as the page writes it, and the lines are the same lines at every
// place. An entry with no heading has no point and is told as it always was.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { I18N_IOC_KEY } from '@hypercomb/core'
import { POINTS_MOST, pointText, pointsTold } from '../../../../journal/timeline/smoke-points.js'
import { JOURNAL_WORDS_KEY } from '../../../../journal/words/journal-words.js'
import GATHERED from '../../../../journal/words/journal-words.gathered.json'
import { journeyOf } from '../pages-journey.js'
import { pageLines, type PagePart } from '../pages-model.js'
import { toldAt } from '../pages-told-at.js'
import { UNTOLD } from '../pages-told.js'
import { cigarOf } from './cigar-box.js'
import { pointOnlyLines, screenPointBlocks, screenTimeline } from './screen-points.js'
import { blockIsPoint } from './screen-thirds.js'
import { railTicks } from './screen-timeline.js'
import { rowsAt, screenTold, type ScreenEntry, type ScreenStep } from './screen-told.js'

const WORDS = GATHERED as unknown as Record<string, Record<string, string>>
const g = globalThis as { ioc?: unknown }
let was: unknown
beforeEach(() => {
  was = g.ioc
  const held: Record<string, unknown> = {
    [I18N_IOC_KEY]: { locale: 'en', t: (key: string) => WORDS['en']![key] ?? key },
    [JOURNAL_WORDS_KEY]: {
      everyWay: (key: string) => Object.values(WORDS).map(words => words[key]).filter(Boolean),
      keysUnder: (prefix: string) => Object.keys(WORDS['en']!).filter(key => key.startsWith(prefix)),
    },
  }
  g.ioc = { get: (key: string) => held[key] }
})
afterEach(() => { g.ioc = was })

const part = (name: string, ways: string[], more: Partial<PagePart> = {}): PagePart => ({ name, ways, ...more })
const ROOM = [
  part('humidor', ['Cigar'], { names: true }), part('strength', ['Strength']), part('wrapper', ['Wrapper']),
  part('burn', ['Burn']), part('timepiece', ['Burn time']), part('pairing', ['Pairing']), part('flavour', ['Flavour']), part('draw', ['Draw']),
]
// The page the design is written to (spec section 2.1).
const SMOKE = [
  'Padr\u00f3n 1964', '', 'Wrapper: Maduro', 'Burn: Even', 'Strength: Medium', '',
  'First third:', 'Flavour: Cedar, Black pepper', '',
  '25 min:', 'Burn: Canoed', 'It ran down one side while I was talking.', '',
  'The band came off, 60%:', 'Strength: Full', '',
  'Final third:', 'Flavour: Leather', 'It got hot near the end.',
].join('\n')
const PLAIN = ['Padr\u00f3n 1964', '', 'Wrapper: Maduro', 'Burn: Even', 'Strength: Medium', 'Flavour: Cedar'].join('\n')
const GRID = Array.from({ length: 101 }, (_, at) => at / 100)
const from = (words: string) => ({ words, parts: ROOM })
/** The entry as whoever holds the screen makes it. */
const entryOf = (words: string): ScreenEntry => ({
  steps: journeyOf([...pageLines(pointText(words, null), ROOM), ...pointOnlyLines(from(words))] as never) as ScreenStep[],
  shape: cigarOf(5, 50, 0.16), date: 'Saturday', count: { at: 1, of: 1 },
  thirds: screenPointBlocks(from(words)), timeline: screenTimeline(from(words)),
})

describe('an entry\'s timeline for the screen', () => {
  it('has a tick for each point told, the timeline\'s own, never more than it allows', () => {
    const timeline = screenTimeline(from(SMOKE))
    expect(timeline.points).toEqual(pointsTold(SMOKE, null))
    expect(timeline.points.map(one => one.id)).toEqual(['first', 'min-25', 'pct-60', 'final'])
    expect(railTicks(timeline.points).map(one => one.ids[0])).toEqual(['first', 'min-25', 'pct-60', 'final'])
    const many = ['Name', '', ...Array.from({ length: 40 }, (_, at) => [`${at + 1}%:`, 'Burn: Even', '']).flat()].join('\n')
    expect(screenTimeline(from(many)).points).toHaveLength(POINTS_MOST)
  })

  it('marks at every place exactly the lines the timeline says the point in view changed, and names each line\'s source as it does', () => {
    const timeline = screenTimeline(from(SMOKE))
    for (const t of GRID) {
      const own = toldAt(SMOKE, ROOM, UNTOLD, false, t, null), at = timeline.told!(t)
      expect([...at.changed].sort()).toEqual([...own.changed].sort())
      expect(Object.fromEntries(at.since)).toEqual(Object.fromEntries(own.since))
      expect(at.inView).toBe(own.inView)
    }
  })

  it('gives each answer as the page writes it, from the point whose answer stands', () => {
    const at = (t: number) => Object.fromEntries(screenTimeline(from(SMOKE)).told!(t).answers)
    expect(at(0.1)).toEqual({ flavour: ['Cedar', 'Black pepper'] })
    expect(at(0.5)).toEqual({ flavour: ['Cedar', 'Black pepper'], burn: ['Canoed'] })
    expect(at(0.6)).toEqual({ flavour: ['Cedar', 'Black pepper'], burn: ['Canoed'], strength: ['Full'] })
    expect(at(0.9)).toEqual({ flavour: ['Leather'], burn: ['Canoed'], strength: ['Full'] })
  })

  it('says a thing only points tell is not yet told before the first of them', () => {
    const late = ['Name', '', 'Wrapper: Maduro', '', '50%:', 'Draw: Tight'].join('\n')
    const timeline = screenTimeline(from(late))
    expect(Object.fromEntries(timeline.told!(0.2).answers)).toEqual({ draw: [] })
    expect(Object.fromEntries(timeline.told!(0.5).answers)).toEqual({ draw: ['Tight'] })
    expect(pointOnlyLines(from(late))).toEqual([{ kind: 'part', part: 'Draw', name: 'draw', answers: ['Tight'] }])
  })

  it('knows the burn time the entry tells, and takes a better one from whoever holds it', () => {
    const timed = `${SMOKE}\n`.replace('Strength: Medium', 'Strength: Medium\nBurn time: 70')
    expect(screenTimeline(from(SMOKE)).minutes).toBeNull()
    expect([screenTimeline(from(timed)).minutes, screenTimeline(from(timed)).total]).toEqual([70, 70])
    expect(screenTimeline(from(timed)).points.find(one => one.id === 'min-25')!.at).toBeCloseTo(25 / 70, 9)
    expect(screenTimeline({ ...from(SMOKE), minutes: 50 }).points.find(one => one.id === 'min-25')!.at).toBeCloseTo(0.5, 9)
  })

  it('makes a block for each point, with where it lies and its heading as written', () => {
    const blocks = screenPointBlocks(from(SMOKE))
    expect(blocks.map(one => [one.third, one.said])).toEqual([['first', 'First third'], ['min-25', '25 min'], ['pct-60', 'The band came off, 60%'], ['final', 'Final third']])
    expect(blocks.map(one => one.at)).toEqual(pointsTold(SMOKE, null).map(one => one.at))
    const told = screenTold(entryOf(SMOKE))
    expect(told.thirds.map(one => [one.third, blockIsPoint(one)])).toEqual([['first', false], ['min-25', true], ['pct-60', true], ['final', false]])
    expect(told.thirds[1]!.words).toEqual(['It ran down one side while I was talking.'])
    expect(screenPointBlocks(from(SMOKE), place => (place === 'min-25' ? ['clip-1'] : undefined))[1]!.clips).toEqual(['clip-1'])
  })
})

describe('the whole smoke\'s lines along the timeline', () => {
  it('are the same lines in the same order at every place', () => {
    const entry = entryOf(SMOKE), told = screenTold(entry)
    expect(told.rows.map(row => row.name)).toEqual(['wrapper', 'burn', 'strength', 'flavour'])
    for (const t of GRID) {
      const rows = rowsAt(told.rows, entry.timeline!.told!(t))
      expect(rows.map(row => row.key)).toEqual(told.rows.map(row => row.key))
    }
  })

  it('show at each place what stood then, and mark what the point in view changed', () => {
    const entry = entryOf(SMOKE), told = screenTold(entry)
    const at = (t: number) => Object.fromEntries(rowsAt(told.rows, entry.timeline!.told!(t)).map(row => [row.key, [row.answers.join(', '), row.changed, row.from]]))
    expect(at(0.1)).toEqual({ wrapper: ['Maduro', false, null], burn: ['Even', false, null], strength: ['Medium', false, null], flavour: ['Cedar, Black pepper', true, 'first'] })
    expect(at(0.5)).toEqual({ wrapper: ['Maduro', false, null], burn: ['Canoed', true, 'min-25'], strength: ['Medium', false, null], flavour: ['Cedar, Black pepper', false, 'first'] })
    expect(at(0.6)).toEqual({ wrapper: ['Maduro', false, null], burn: ['Canoed', false, 'min-25'], strength: ['Full', true, 'pct-60'], flavour: ['Cedar, Black pepper', false, 'first'] })
    expect(at(0.9)).toEqual({ wrapper: ['Maduro', false, null], burn: ['Canoed', false, 'min-25'], strength: ['Full', false, 'pct-60'], flavour: ['Leather', true, 'final'] })
    // At rest every line is the whole smoke's own.
    expect(rowsAt(told.rows, null).map(row => [row.answers.join(', '), row.changed, row.from])).toEqual(told.rows.map(row => [row.answers.join(', '), false, null]))
    expect(told.rows.find(row => row.name === 'flavour')!.answers).toEqual(['Cedar', 'Black pepper', 'Leather'])
  })
})

describe('an entry with no heading', () => {
  it('has no point, no block and no line of a point\'s, and is told as it always was', () => {
    const timeline = screenTimeline(from(PLAIN))
    expect(timeline.points).toEqual([])
    expect(screenPointBlocks(from(PLAIN))).toEqual([])
    expect(pointOnlyLines(from(PLAIN))).toEqual([])
    const steps = journeyOf(pageLines(PLAIN, ROOM) as never) as ScreenStep[]
    const base = { steps, shape: cigarOf(5, 50, 0.16), date: 'Saturday', count: { at: 1, of: 1 } }
    expect(entryOf(PLAIN).steps).toEqual(steps)
    expect(JSON.stringify(screenTold({ ...base, thirds: [], timeline }))).toBe(JSON.stringify(screenTold({ ...base, thirds: [] })))
    // Whatever the place, every line is its own.
    const told = screenTold(base)
    for (const t of [0, 0.5, 1]) expect(rowsAt(told.rows, timeline.told!(t)).map(row => [row.answers, row.changed, row.from])).toEqual(told.rows.map(row => [row.answers, false, null]))
  })
})
