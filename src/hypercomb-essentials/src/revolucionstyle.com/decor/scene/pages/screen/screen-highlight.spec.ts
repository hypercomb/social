// WHAT IS HIGHLIGHTED (journal-screen.md, the ruling of 2026-12-24, points 40
// to 46): one small state with one way in and one way out, proven with no
// page in sight, after any sequence of hover, focus, tap, step, scroll, open,
// leave, a resize across a column threshold, and a picker opening and
// closing.
import { describe, expect, it } from 'vitest'
import { HIGHLIGHT_REST, NO_HIGHLIGHT, highlightNext, highlightSound, highlighted, highlightedBy, type Highlight, type HighlightEvent, type HighlightOrder } from './screen-highlight.js'

const LINES = ['wrapper', 'brand', 'burn', 'flavour', 'third/first'] as const
const ORDER: HighlightOrder = { lines: LINES, all: ['whole', ...LINES, 'words'] }
/** An entry whose third tells two things, each a line of its own. */
const PARTS: HighlightOrder = { lines: [...LINES, 'third/first/flavour', 'third/first/burn'], all: ORDER.all, part: { 'third/first/flavour': 'third/first', 'third/first/burn': 'third/first' } }

const run = (events: readonly HighlightEvent[], from: Highlight = NO_HIGHLIGHT, order: HighlightOrder = ORDER): Highlight =>
  events.reduce((state, event) => highlightNext(state, event, order), from)

/** A pointer comes to a line and stays there. */
const hover = (key: string | null, time = 0): HighlightEvent[] => [{ type: 'point', key, time }, { type: 'rest', time: time + HIGHLIGHT_REST }]

describe('a pointer', () => {
  it('rests 120 ms on a line before that line is highlighted', () => {
    expect(HIGHLIGHT_REST).toBe(120)
    const came = run([{ type: 'point', key: 'burn', time: 1000 }])
    expect(highlighted(came)).toBeNull()
    expect(highlighted(run([{ type: 'rest', time: 1119 }], came))).toBeNull()
    const rested = run([{ type: 'rest', time: 1120 }], came)
    expect(highlighted(rested)).toBe('burn')
    expect(highlightedBy(rested)).toBe('pointer')
  })

  it('crossing the list quickly changes nothing (point 40)', () => {
    const crossed = run([
      { type: 'point', key: 'wrapper', time: 0 }, { type: 'point', key: 'brand', time: 40 }, { type: 'point', key: 'burn', time: 80 },
      { type: 'point', key: 'flavour', time: 110 }, { type: 'point', key: null, time: 150 }, { type: 'rest', time: 400 },
    ])
    expect(highlighted(crossed)).toBeNull()
    expect(crossed).toEqual(NO_HIGHLIGHT)
  })

  it('moving along the same line goes on resting from when it came', () => {
    const state = run([{ type: 'point', key: 'burn', time: 0 }, { type: 'point', key: 'burn', time: 60 }, { type: 'point', key: 'burn', time: 110 }, { type: 'rest', time: 120 }])
    expect(highlighted(state)).toBe('burn')
  })

  it('leaving the list returns to the whole cigar, once it has stayed away', () => {
    const on = run(hover('burn'))
    const leaving = run([{ type: 'point', key: null, time: 500 }], on)
    expect(highlighted(leaving)).toBe('burn')
    expect(highlighted(run([{ type: 'rest', time: 620 }], leaving))).toBeNull()
    // Back on the same line before that: nothing changed at all.
    expect(run([{ type: 'point', key: 'burn', time: 560 }, { type: 'rest', time: 900 }], leaving)).toEqual(on)
  })

  it('lies over what the keyboard holds, and gives it back when it leaves', () => {
    const state = run([{ type: 'focus', key: 'wrapper' }, ...hover('flavour', 100)])
    expect(highlighted(state)).toBe('flavour')
    expect(highlighted(run(hover(null, 500), state))).toBe('wrapper')
  })

  it('points at nothing that is not a line', () => {
    expect(run(hover('words'))).toEqual(NO_HIGHLIGHT)
    expect(run(hover('nobody'))).toEqual(NO_HIGHLIGHT)
  })
})

describe('the keyboard, a tap and a step', () => {
  it('focus on a line highlights it at once', () => {
    const state = run([{ type: 'focus', key: 'brand' }])
    expect(highlighted(state)).toBe('brand')
    expect(highlightedBy(state)).toBe('held')
  })

  it('a tap highlights a line, and a tap on the highlighted line gives it up', () => {
    const on = run([{ type: 'tap', key: 'burn' }])
    expect(highlighted(on)).toBe('burn')
    expect(highlighted(run([{ type: 'tap', key: 'flavour' }], on))).toBe('flavour')
    expect(highlighted(run([{ type: 'tap', key: 'burn' }], on))).toBeNull()
  })

  it('a click on a line the pointer only rests on keeps it, in the hand\'s name now', () => {
    const state = run([...hover('burn'), { type: 'tap', key: 'burn' }])
    expect(highlighted(state)).toBe('burn')
    expect(highlightedBy(state)).toBe('held')
    expect(highlighted(run([{ type: 'tap', key: 'burn' }], state))).toBeNull()
  })

  it('on the entry being written a tap on the highlighted line keeps it: its picker opens', () => {
    const on = run([{ type: 'tap', key: 'burn', stays: true }])
    expect(highlighted(run([{ type: 'tap', key: 'burn', stays: true }], on))).toBe('burn')
  })

  it('the newest hand wins: what a pointer rested on is forgotten when another hand names a thing', () => {
    const state = run([...hover('flavour'), { type: 'focus', key: 'wrapper' }])
    expect(state).toMatchObject({ held: 'wrapper', hover: null })
    expect(highlighted(state)).toBe('wrapper')
  })

  it('steps through every told thing in order, none skipped and none twice (point 42)', () => {
    const seen: (string | null)[] = []
    let state = NO_HIGHLIGHT
    for (let at = 0; at < LINES.length + 3; at++) { state = highlightNext(state, { type: 'step', by: 1 }, ORDER); seen.push(highlighted(state)) }
    expect(seen).toEqual([...LINES, 'third/first', 'third/first', 'third/first'])
    const back: (string | null)[] = []
    for (let at = 0; at < LINES.length + 2; at++) { state = highlightNext(state, { type: 'step', by: -1 }, ORDER); back.push(highlighted(state)) }
    // A step back from the first is the whole cigar, and stays there.
    expect(back).toEqual(['flavour', 'burn', 'brand', 'wrapper', null, null, null])
  })

  it('steps on from what a pointer rests on', () => {
    expect(highlighted(run([...hover('brand'), { type: 'step', by: 1 }]))).toBe('burn')
  })

  it('Escape gives up what a hand named, and answers the same state where there is nothing to give up', () => {
    const on = run([{ type: 'focus', key: 'burn' }])
    expect(highlighted(run([{ type: 'escape' }], on))).toBeNull()
    expect(highlightNext(NO_HIGHLIGHT, { type: 'escape' }, ORDER)).toBe(NO_HIGHLIGHT)
    // A pointer only resting somewhere is not what Escape is for: the screen is left.
    const rested = run(hover('burn'))
    expect(highlightNext(rested, { type: 'escape' }, ORDER)).toBe(rested)
  })

  it('whoever holds the screen can name a step, or none', () => {
    expect(highlighted(run([{ type: 'go', key: 'flavour' }]))).toBe('flavour')
    expect(highlighted(run([{ type: 'go', key: 'flavour' }, { type: 'go', key: null }]))).toBeNull()
    expect(run([{ type: 'go', key: 'nobody' }])).toBe(NO_HIGHLIGHT)
    // The person's words have no line on the page.
    expect(run([{ type: 'go', key: 'words' }])).toBe(NO_HIGHLIGHT)
  })
})

describe('scrolling', () => {
  it('never changes what is highlighted (point 41)', () => {
    for (const from of [NO_HIGHLIGHT, run([{ type: 'focus', key: 'burn' }]), run(hover('flavour')), run([{ type: 'tap', key: 'brand' }, ...hover('burn')])]) {
      const after = run([{ type: 'moved' }, { type: 'moved' }, { type: 'rest', time: 9999 }], from)
      expect(highlighted(after)).toBe(highlighted(from))
    }
  })

  it('takes away a line that only came under a pointer because the page moved', () => {
    const state = run([{ type: 'point', key: 'burn', time: 0 }, { type: 'moved' }, { type: 'rest', time: 500 }])
    expect(highlighted(state)).toBeNull()
  })
})

describe('opened to the whole surface', () => {
  it('opens on whatever is highlighted, or on the whole cigar', () => {
    expect(run([{ type: 'open' }])).toEqual({ ...NO_HIGHLIGHT, opened: true })
    expect(run([{ type: 'focus', key: 'burn' }, { type: 'open' }])).toMatchObject({ held: 'burn', opened: true })
    // What a pointer rested on is what it opens on, and is held from then.
    expect(run([...hover('flavour'), { type: 'open' }])).toEqual({ held: 'flavour', hover: null, coming: null, picker: null, opened: true, lent: 'flavour' })
  })

  it('opens on a step that is named, any of them: one with no line, and the whole of it whatever was highlighted', () => {
    expect(run([{ type: 'open', key: 'words' }])).toMatchObject({ held: 'words', opened: true })
    expect(highlighted(run([{ type: 'focus', key: 'burn' }, { type: 'open', key: 'words' }]))).toBe('words')
    // The whole of it is nothing held, even with a line highlighted before.
    expect(run([{ type: 'focus', key: 'burn' }, { type: 'open', key: 'whole' }])).toMatchObject({ held: null, opened: true })
    expect(highlighted(run([...hover('flavour'), { type: 'open', key: 'whole' }]))).toBeNull()
    // A step nobody told opens nothing.
    expect(run([{ type: 'open', key: 'nothing' }])).toBe(NO_HIGHLIGHT)
  })

  it('opens a line that is part of a larger step on that step: one thing a third tells opens its third', () => {
    expect(run([{ type: 'focus', key: 'third/first/burn' }], NO_HIGHLIGHT, PARTS)).toMatchObject({ held: 'third/first/burn', opened: false })
    expect(run([{ type: 'focus', key: 'third/first/burn' }, { type: 'open' }], NO_HIGHLIGHT, PARTS)).toMatchObject({ held: 'third/first', opened: true })
    expect(run([{ type: 'open', key: 'third/first/flavour' }], NO_HIGHLIGHT, PARTS)).toMatchObject({ held: 'third/first', opened: true })
    expect(run([{ type: 'open' }, { type: 'go', key: 'third/first/flavour' }], NO_HIGHLIGHT, PARTS)).toMatchObject({ held: 'third/first', opened: true })
    // On the page it is stepped to like any line, after its third's heading.
    expect(highlighted(run([{ type: 'focus', key: 'third/first' }, { type: 'step', by: 1 }], NO_HIGHLIGHT, PARTS))).toBe('third/first/flavour')
    expect(highlightSound(run([{ type: 'focus', key: 'third/first/burn' }, { type: 'open' }, { type: 'leave' }], NO_HIGHLIGHT, PARTS), PARTS)).toBe(true)
  })

  it('gives back what was only a resting pointer\'s when it is left: nothing is held for it afterwards', () => {
    const left = run([...hover('flavour'), { type: 'open' }, { type: 'leave' }])
    expect(left).toEqual(NO_HIGHLIGHT)
    // What a hand named before it opened stays; and so does what was stepped to while it was open.
    expect(run([{ type: 'focus', key: 'burn' }, { type: 'open' }, { type: 'leave' }])).toMatchObject({ held: 'burn', opened: false, lent: null })
    expect(run([...hover('burn'), { type: 'open' }, { type: 'step', by: 1 }, { type: 'leave' }])).toMatchObject({ held: 'flavour', opened: false, lent: null })
  })

  it('steps through all of the entry there: the whole of it first, the person\'s words last', () => {
    const seen: (string | null)[] = []
    let state = run([{ type: 'open' }])
    for (let at = 0; at < ORDER.all.length + 1; at++) { state = highlightNext(state, { type: 'step', by: 1 }, ORDER); seen.push(highlighted(state)) }
    expect(seen).toEqual([...LINES, 'words', 'words', 'words'])
    const back: (string | null)[] = []
    for (let at = 0; at < ORDER.all.length + 1; at++) { state = highlightNext(state, { type: 'step', by: -1 }, ORDER); back.push(highlighted(state)) }
    expect(back).toEqual(['third/first', 'flavour', 'burn', 'brand', 'wrapper', null, null, null])
  })

  it('goes to either end', () => {
    const open = run([{ type: 'focus', key: 'burn' }, { type: 'open' }])
    expect(highlighted(run([{ type: 'end', which: 'last' }], open))).toBe('words')
    expect(highlighted(run([{ type: 'end', which: 'first' }], open))).toBeNull()
    // On the page the ends are the first line and the last.
    expect(highlighted(run([{ type: 'end', which: 'first' }]))).toBe('wrapper')
    expect(highlighted(run([{ type: 'end', which: 'last' }]))).toBe('third/first')
  })

  it('leaves the page out of reach: no pointer, focus or tap there changes it', () => {
    const open = run([{ type: 'focus', key: 'burn' }, { type: 'open' }])
    for (const event of [{ type: 'point', key: 'wrapper', time: 0 }, { type: 'focus', key: 'wrapper' }, { type: 'tap', key: 'wrapper' }, { type: 'moved' }, { type: 'rest', time: 9999 }] as const) {
      expect(highlightNext(open, event, ORDER)).toBe(open)
    }
  })

  it('leaves to the page with what it showed, where that has a line', () => {
    expect(run([{ type: 'focus', key: 'burn' }, { type: 'open' }, { type: 'step', by: 1 }, { type: 'leave' }])).toEqual({ ...NO_HIGHLIGHT, held: 'flavour' })
    expect(run([{ type: 'open' }, { type: 'end', which: 'last' }, { type: 'leave' }])).toEqual(NO_HIGHLIGHT)
    expect(run([{ type: 'open' }, { type: 'leave' }])).toEqual(NO_HIGHLIGHT)
    expect(highlightNext(NO_HIGHLIGHT, { type: 'leave' }, ORDER)).toBe(NO_HIGHLIGHT)
  })

  it('can be told to show a step, the whole of it being nothing held', () => {
    const open = run([{ type: 'open' }])
    expect(highlighted(run([{ type: 'go', key: 'words' }], open))).toBe('words')
    expect(highlighted(run([{ type: 'go', key: 'words' }, { type: 'go', key: 'whole' }], open))).toBeNull()
  })
})

describe('a pointer that travels, and a tap off the lines', () => {
  it('rests only when it lies still: while it is still travelling along a line its rest starts again', () => {
    // Coming slowly up a line on the way to the viewport: 60 ms apart, each a fresh move. It never rests.
    const travelling = run([
      { type: 'point', key: 'flavour', time: 0, fresh: true }, { type: 'point', key: 'flavour', time: 60, fresh: true }, { type: 'point', key: 'flavour', time: 120, fresh: true },
      { type: 'rest', time: 125 }, { type: 'point', key: 'flavour', time: 180, fresh: true }, { type: 'rest', time: 239 },
    ])
    expect(highlighted(travelling)).toBeNull()
    // Once it lies still for 120 ms it has rested, a tremble inside the still or not.
    expect(highlighted(run([{ type: 'point', key: 'flavour', time: 200 }, { type: 'rest', time: 300 }], travelling))).toBe('flavour')
    expect(highlighted(run([{ type: 'rest', time: 299 }], travelling))).toBeNull()
  })

  it('a tap off every line gives up what a hand named, and leaves a resting pointer its own', () => {
    expect(run([{ type: 'focus', key: 'burn' }, { type: 'tap', key: null }])).toEqual(NO_HIGHLIGHT)
    expect(run([{ type: 'tap', key: 'burn', stays: true }, { type: 'tap', key: 'burn', stays: true }, { type: 'tap', key: null }])).toEqual(NO_HIGHLIGHT)
    const rested = run(hover('burn'))
    expect(run([{ type: 'tap', key: null }], rested)).toBe(rested)
    expect(run([{ type: 'tap', key: null }])).toBe(NO_HIGHLIGHT)
    // Under an opened viewport or a picker the page is out of reach.
    const opened = run([{ type: 'focus', key: 'burn' }, { type: 'open' }])
    expect(run([{ type: 'tap', key: null }], opened)).toBe(opened)
  })
})

describe('a picker over it, a resize, and the entry told again', () => {
  it('nothing opens while a picker is open: the first press there is the picker\'s', () => {
    const picking = run([{ type: 'focus', key: 'burn' }, { type: 'picker', key: 'brand' }])
    expect(run([{ type: 'open' }], picking)).toBe(picking)
    expect(run([{ type: 'open', key: 'words' }], picking)).toBe(picking)
    expect(run([{ type: 'picker', key: null }, { type: 'open' }], picking)).toMatchObject({ held: 'burn', opened: true })
  })

  it('while a picker is open its line is the one highlighted, and what was comes back when it closes', () => {
    const before = run([{ type: 'focus', key: 'wrapper' }])
    const open = run([{ type: 'picker', key: 'burn' }], before)
    expect(highlighted(open)).toBe('burn')
    expect(highlightedBy(open)).toBe('picker')
    // Whatever else happens under it.
    expect(highlighted(run([...hover('flavour'), { type: 'moved' }, { type: 'step', by: 1 }], open))).toBe('burn')
    expect(highlighted(run([{ type: 'picker', key: null }], open))).toBe('wrapper')
  })

  it('a resize across a column threshold lets go of where the pointer was, and of nothing else', () => {
    const state = run([{ type: 'focus', key: 'wrapper' }, ...hover('flavour'), { type: 'resize' }])
    expect(state).toEqual({ ...NO_HIGHLIGHT, held: 'wrapper' })
    const held = run([{ type: 'focus', key: 'burn' }])
    expect(highlightNext(held, { type: 'resize' }, ORDER)).toBe(held)
    const open = run([{ type: 'focus', key: 'burn' }, { type: 'open' }])
    expect(highlightNext(open, { type: 'resize' }, ORDER)).toBe(open)
  })

  it('told again without a thing, that thing is let go', () => {
    const fewer: HighlightOrder = { lines: ['wrapper', 'brand'], all: ['whole', 'wrapper', 'brand'] }
    expect(highlighted(highlightNext(run([{ type: 'focus', key: 'burn' }]), { type: 'drawn' }, fewer))).toBeNull()
    expect(highlighted(highlightNext(run(hover('flavour')), { type: 'drawn' }, fewer))).toBeNull()
    expect(highlighted(highlightNext(run([{ type: 'focus', key: 'brand' }]), { type: 'drawn' }, fewer))).toBe('brand')
    expect(highlightNext(run([{ type: 'open' }, { type: 'end', which: 'last' }]), { type: 'drawn' }, fewer)).toEqual({ ...NO_HIGHLIGHT, opened: true })
  })

  it('with nothing told there is nothing to step to', () => {
    const none: HighlightOrder = { lines: [], all: ['whole'] }
    expect(highlightNext(NO_HIGHLIGHT, { type: 'step', by: 1 }, none)).toBe(NO_HIGHLIGHT)
    expect(highlightNext(NO_HIGHLIGHT, { type: 'end', which: 'last' }, none)).toBe(NO_HIGHLIGHT)
    expect(highlighted(run([{ type: 'open' }, { type: 'step', by: 1 }], NO_HIGHLIGHT, none))).toBeNull()
  })
})

describe('after any sequence', () => {
  /** A small generator with a seed, so a failure can be run again. */
  const seeded = (seed: number) => (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  const KEYS = [...ORDER.all, 'nobody']

  it('the state is sound, an event that changes nothing answers the same state, and scrolling changes nothing shown', () => {
    for (let seed = 1; seed <= 400; seed++) {
      const random = seeded(seed)
      const pick = <T>(from: readonly T[]): T => from[Math.floor(random() * from.length)]!
      let state = NO_HIGHLIGHT, time = 0
      for (let at = 0; at < 80; at++) {
        time += Math.floor(random() * 200)
        const event: HighlightEvent = pick<() => HighlightEvent>([
          () => ({ type: 'point', key: pick([...KEYS, null]), time, fresh: random() < 0.5 }), () => ({ type: 'rest', time }), () => ({ type: 'focus', key: pick(KEYS) }),
          () => ({ type: 'tap', key: pick([...KEYS, null]), stays: random() < 0.3 }), () => ({ type: 'step', by: pick([-1, 1] as const) }), () => ({ type: 'end', which: pick(['first', 'last'] as const) }),
          () => ({ type: 'go', key: pick([...KEYS, null]) }), () => ({ type: 'moved' }), () => ({ type: 'open' }), () => ({ type: 'open', key: pick(KEYS) }), () => ({ type: 'leave' }), () => ({ type: 'resize' }),
          () => ({ type: 'picker', key: pick([...KEYS, null]) }), () => ({ type: 'escape' }), () => ({ type: 'drawn' }),
        ])()
        const next = highlightNext(state, event, ORDER)
        const said = `seed ${seed}, event ${at}: ${JSON.stringify(event)} on ${JSON.stringify(state)}`
        expect(highlightSound(next, ORDER), said).toBe(true)
        const shown = highlighted(next)
        expect(shown === null || ORDER.all.includes(shown), said).toBe(true)
        // On the page only a thing with a line is highlighted, but for what a picker is open for.
        if (!next.opened && next.picker === null) expect(shown === null || ORDER.lines.includes(shown), said).toBe(true)
        if (event.type === 'moved' || event.type === 'rest' && !state.coming) expect(shown, said).toBe(highlighted(state))
        if (event.type === 'moved') expect(next.coming, said).toBeNull()
        if (event.type === 'leave') expect(next.opened, said).toBe(false)
        // It opens, but under a picker, and but on a step nobody told.
        if (event.type === 'open' && state.picker === null && (event.key === undefined || ORDER.all.includes(event.key))) expect(next.opened, said).toBe(true)
        if (event.type === 'open' && state.picker !== null) expect(next, said).toBe(state)
        // What a pointer lent is only ever remembered while it is opened.
        if (!next.opened) expect(next.lent ?? null, said).toBeNull()
        if (next.picker !== null) expect(shown, said).toBe(next.picker)
        if (event.type === 'escape' && next.picker === null) expect(next.held, said).toBeNull()
        if (JSON.stringify(next) === JSON.stringify(state)) expect(next, said).toBe(state)
        // The same event again, where it is not a step or a tap, changes nothing more.
        if (!['step', 'tap', 'rest', 'point'].includes(event.type)) expect(highlightNext(next, event, ORDER), said).toBe(next)
        state = next
      }
    }
  })

  it('there is one way out: from any state, leaving, closing the picker, going to nothing and the pointer staying away show the whole cigar', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const random = seeded(seed * 7919)
      const pick = <T>(from: readonly T[]): T => from[Math.floor(random() * from.length)]!
      let state = NO_HIGHLIGHT
      for (let at = 0; at < 30; at++) {
        state = highlightNext(state, pick<HighlightEvent>([
          { type: 'point', key: pick(LINES), time: at * 300 }, { type: 'rest', time: at * 300 + 150 }, { type: 'focus', key: pick(LINES) }, { type: 'tap', key: pick(LINES) },
          { type: 'step', by: 1 }, { type: 'open' }, { type: 'leave' }, { type: 'picker', key: pick(LINES) }, { type: 'resize' }, { type: 'moved' },
        ]), ORDER)
      }
      const out = run([{ type: 'picker', key: null }, { type: 'leave' }, { type: 'go', key: null }, { type: 'point', key: null, time: 1e6 }, { type: 'rest', time: 1e6 + 120 }], state)
      expect(out, `seed ${seed}`).toEqual(NO_HIGHLIGHT)
    }
  })
})
