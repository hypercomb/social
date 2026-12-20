// games/bubble/sound/tunes.spec.ts
//
// The music as data: a tune for every scene, every bar adding up, every note
// in range, each tune with its melody, bass and a light percussion voice, and
// the shapes the scenes need (jingles short and once, scenes looping and long
// enough not to wear thin). Read here with a parser of its own, so a mistake
// in music.ts's reader cannot hide a mistake in the notes.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { WORLD_IDS } from '../rounds/round-format.js'
import { FakeAudioContext } from './fake-audio.test.js'
import { noteNumber, tuneProblems, tuneSeconds } from './music.js'
import type { TuneSpec } from './music.js'
import { playTunePreview, TUNE_BOOK } from './tunes.js'
import type { TuneId } from './tunes.js'

const SCENES: readonly TuneId[] = ['title', ...WORLD_IDS, 'bonus', 'maze', 'boss', 'shop', 'clear', 'gameover', 'ending']
const JINGLES: readonly TuneId[] = ['clear', 'gameover']
const ENTRIES = Object.entries(TUNE_BOOK) as [TuneId, TuneSpec][]

/** Every token of a bar as [symbol, steps]. */
function tokens(bar: string): [string, number][] {
  return bar.trim().split(/\s+/).map(word => {
    const [symbol, steps] = word.split(':')
    return [symbol, Number(steps)]
  })
}

function parts(spec: TuneSpec): [string, readonly string[]][] {
  const found: [string, readonly string[]][] = [['melody', spec.melody.bars], ['bass', spec.bass.bars], ['drums', spec.drums.bars]]
  if (spec.harmony) found.push(['harmony', spec.harmony.bars])
  return found
}

describe('the tune book', () => {
  it('has a tune for the title, every world, the bonus rooms, the maze, the boss, the shop, the clear, the game over and the ending', () => {
    expect(Object.keys(TUNE_BOOK).sort()).toEqual([...SCENES].sort())
    expect(SCENES).toHaveLength(16)
  })

  it('leaves hurry to the world\'s own tune, played faster', () => {
    expect(Object.keys(TUNE_BOOK)).not.toContain('hurry')
  })

  it.each(ENTRIES)('%s reads without a single problem', (_id, spec) => {
    expect(tuneProblems(spec)).toEqual([])
  })

  it.each(ENTRIES)('every bar of %s adds up to a whole bar', (_id, spec) => {
    const bar = spec.beatsPerBar * spec.stepsPerBeat
    for (const [part, bars] of parts(spec)) {
      bars.forEach((text, index) => {
        const total = tokens(text).reduce((sum, [, steps]) => sum + steps, 0)
        expect(total, `${part}, bar ${index + 1}`).toBe(bar)
      })
    }
  })

  it.each(ENTRIES)('every note of %s is a real note in its part\'s range', (_id, spec) => {
    const ranges: Record<string, [number, number]> = { melody: [48, 96], harmony: [48, 96], bass: [28, 64] }
    for (const [part, bars] of parts(spec)) {
      if (part === 'drums') continue
      for (const [symbol] of bars.flatMap(tokens)) {
        if (symbol === '-') continue
        const pitch = noteNumber(symbol)
        expect(pitch, `${part}: ${symbol}`).not.toBeNull()
        expect(pitch ?? 0, `${part}: ${symbol}`).toBeGreaterThanOrEqual(ranges[part][0])
        expect(pitch ?? 0, `${part}: ${symbol}`).toBeLessThanOrEqual(ranges[part][1])
      }
    }
  })

  it.each(ENTRIES)('%s has a melody, a bass and a light percussion voice', (_id, spec) => {
    const sounding = (bars: readonly string[]): number => bars.flatMap(tokens).filter(([symbol]) => symbol !== '-').length
    expect(sounding(spec.melody.bars)).toBeGreaterThan(0)
    expect(sounding(spec.bass.bars)).toBeGreaterThan(0)
    expect(sounding(spec.drums.bars)).toBeGreaterThan(0)
    expect(spec.drums.level ?? 1).toBeLessThanOrEqual(1)
  })

  it.each(ENTRIES)('every part of %s repeats evenly under its melody', (_id, spec) => {
    for (const [part, bars] of parts(spec)) {
      expect(spec.melody.bars.length % bars.length, part).toBe(0)
    }
  })

  it('plays the jingles once and briefly, and loops every scene', () => {
    for (const [id, spec] of ENTRIES) expect(spec.loop, id).toBe(!JINGLES.includes(id))
    expect(tuneSeconds(TUNE_BOOK.clear)).toBeLessThan(3)
    expect(tuneSeconds(TUNE_BOOK.gameover)).toBeLessThan(6)
  })

  it('gives every world a tune that lasts at least twenty seconds before it repeats', () => {
    for (const world of WORLD_IDS) expect(tuneSeconds(TUNE_BOOK[world]), world).toBeGreaterThanOrEqual(20)
  })

  it('opens every tune with a different bar', () => {
    const openings = ENTRIES.map(([, spec]) => spec.melody.bars[0])
    expect(new Set(openings).size).toBe(openings.length)
  })

  it('ends in a waltz, and lets its first phrase come home inside the nine-second ending screen', () => {
    const ending = TUNE_BOOK.ending
    expect(ending.beatsPerBar).toBe(3)
    const barSeconds = tuneSeconds(ending) / ending.melody.bars.length
    // the eighth bar (the home chord) begins before nine seconds are up
    expect(barSeconds * 7).toBeLessThan(9)
    expect(tokens(ending.melody.bars[7])[0][0]).toBe('C6')
  })

  it('keeps the storm faster than the night garden, and the bonus rooms the quickest of all', () => {
    expect(TUNE_BOOK.storm.tempo).toBeGreaterThan(TUNE_BOOK['night-garden'].tempo)
    const tempos = ENTRIES.filter(([id]) => !JINGLES.includes(id)).map(([, spec]) => spec.tempo)
    expect(TUNE_BOOK.bonus.tempo).toBe(Math.max(...tempos))
  })
})

describe('the shop tune', () => {
  it('is gentle: sixteen bars, looping, slower than the title, the meadow and the bonus rooms, its drums soft', () => {
    const shop = TUNE_BOOK.shop
    expect(shop.melody.bars).toHaveLength(16)
    expect(shop.loop).toBe(true)
    expect(shop.tempo).toBeLessThan(TUNE_BOOK.meadow.tempo)
    expect(shop.tempo).toBeLessThan(TUNE_BOOK.bonus.tempo)
    expect(shop.tempo).toBeLessThan(TUNE_BOOK.title.tempo)
    expect(shop.drums.level ?? 1).toBeLessThan(1)
  })
})

describe('the maze tune', () => {
  it('is light and ticking: six-eight, sixteen bars, looping, a plucked lead over a soft bass, ticks on the eighths, slower than the bonus rooms', () => {
    const maze = TUNE_BOOK.maze
    expect(maze.beatsPerBar).toBe(6)
    expect(maze.stepsPerBeat).toBe(2)
    expect(maze.melody.bars).toHaveLength(16)
    expect(maze.loop).toBe(true)
    expect(maze.melody.instrument).toBe('pluck')
    expect(maze.bass.level ?? 1).toBeLessThan(1)
    expect(maze.tempo).toBeLessThan(TUNE_BOOK.bonus.tempo)
    expect(maze.drums.bars.flatMap(tokens).filter(([drum]) => drum === 't').length).toBeGreaterThan(2)
  })

  it('is in a minor key: it starts and ends on G, and its third is B flat, never B', () => {
    const maze = TUNE_BOOK.maze
    const notes = maze.melody.bars.flatMap(tokens).map(([symbol]) => symbol).filter(symbol => symbol !== '-')
    expect(notes[0].replace(/\d/g, '')).toBe('G')
    const last = tokens(maze.melody.bars[maze.melody.bars.length - 1]).filter(([symbol]) => symbol !== '-')
    expect(last[last.length - 1][0].replace(/\d/g, '')).toBe('G')
    expect(notes.some(symbol => symbol.startsWith('Bb'))).toBe(true)
    expect(notes.some(symbol => /^B\d/.test(symbol))).toBe(false)
  })
})

describe('a tune previewed', () => {
  afterEach(() => {
    vi.useRealTimers()
    FakeAudioContext.reset()
  })

  /** Run the preview's clock and the audio clock together. */
  function run(ctx: FakeAudioContext, seconds: number): void {
    for (let i = 0, n = Math.round(seconds * 20); i < n; i++) {
      ctx.advance(0.05)
      vi.advanceTimersByTime(50)
    }
  }
  const booked = (ctx: FakeAudioContext): number => ctx.sources.length

  it('starts at once on the context it is given, and keeps booking notes as time runs', () => {
    vi.useFakeTimers()
    const ctx = new FakeAudioContext()
    playTunePreview('shop', ctx as unknown as AudioContext)
    expect(booked(ctx)).toBeGreaterThan(0)
    const first = booked(ctx)
    run(ctx, 2)
    expect(booked(ctx)).toBeGreaterThan(first)
  })

  it('fades when stopped, then books nothing more', () => {
    vi.useFakeTimers()
    const ctx = new FakeAudioContext()
    const stop = playTunePreview('meadow', ctx as unknown as AudioContext)
    run(ctx, 1)
    stop()
    stop()
    run(ctx, 1)
    const after = booked(ctx)
    run(ctx, 3)
    expect(booked(ctx)).toBe(after)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('fades by itself after a while, so a forgotten preview does not play on', () => {
    vi.useFakeTimers()
    const ctx = new FakeAudioContext()
    playTunePreview('title', ctx as unknown as AudioContext)
    run(ctx, 13)
    const after = booked(ctx)
    run(ctx, 3)
    expect(booked(ctx)).toBe(after)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('lets go of its timer when stopped and the context closed, though the audio clock stands still', () => {
    vi.useFakeTimers()
    const ctx = new FakeAudioContext()
    const stop = playTunePreview('shop', ctx as unknown as AudioContext)
    stop()
    void ctx.close()
    vi.advanceTimersByTime(60_000)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('lets go of its timer when the context is closed under it without a stop', () => {
    vi.useFakeTimers()
    const ctx = new FakeAudioContext()
    playTunePreview('shop', ctx as unknown as AudioContext)
    void ctx.close()
    vi.advanceTimersByTime(1_000)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('fades by the wall clock on a context that never resumes', () => {
    vi.useFakeTimers()
    FakeAudioContext.startSuspended = true
    const ctx = new FakeAudioContext()
    playTunePreview('shop', ctx as unknown as AudioContext)
    vi.advanceTimersByTime(11_000)
    expect(vi.getTimerCount()).toBeGreaterThan(0)
    vi.advanceTimersByTime(2_000)
    expect(vi.getTimerCount()).toBe(0)
  })
})
