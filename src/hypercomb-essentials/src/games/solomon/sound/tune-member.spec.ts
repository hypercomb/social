// games/solomon/sound/tune-member.spec.ts
//
// Tune members: the game's own tunes read and are canonical, every broken
// rule refuses the member whole with one code and its line, no mutation of a
// good text ever throws, and the strip draws what the tune holds.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { compileTune, tuneSeconds, type TuneSpec } from '../../kit/music.js'
import { readMember, writeTuneMember, type TuneMember } from '../parts/content-members.js'
import { MEMBER_LIMITS, REFUSALS, TUNE_MEANING } from '../parts/content-words.js'
import { BUILT_IN_TUNES, TUNE_CUES } from './tunes.js'
import { BUILT_IN_TUNE_ROWS } from '../parts/built-ins.js'
import {
  canonicalTuneMember, canonicalTuneScore, drawTuneStrip, readTune, readTuneMember, readTuneScore, TUNE_FIRST_LINE, tuneFor,
} from './tune-member.js'
import { TunePlayer, type TuneTimer } from '../../kit/music.js'

const FRAME = ['solomon:tune 1', 'id test-tune', 'name A Test Tune', 'for island']
const SCORE = [
  'tempo 120',
  'metre 4 2',
  'loop yes',
  'swing 0.2',
  'echo 0.3 0.4 0.2',
  'melody whistle level 0.8 gate 0.5 echo',
  'bar C5:2 -:2 E5:4',
  'bar G5:8',
  'harmony glass level 0.5',
  'bar E5:8',
  'bass round',
  'bar C3:4 G2:4',
  'drums level 0.6',
  'bar k:2 h:2 s:2 h:2',
]
/** A whole member: the frame, the score lines led by `| `, then `end`. */
const member = (frame: readonly string[], score: readonly string[]): string =>
  [...frame, ...score.map(line => (line === '' ? '|' : `| ${line}`)), 'end'].join('\n') + '\n'
const GOOD = member(FRAME, SCORE)
const GOOD_SCORE = SCORE.join('\n')

/** GOOD with one line replaced (by its first word), removed (null) or added
 *  after it. A score line stays a score line. */
const edit = (key: string, line: string | null, mode: 'replace' | 'after' = 'replace'): string => {
  const frame = [...FRAME]
  const score = [...SCORE]
  const matches = (text: string): boolean => text === key || text.startsWith(`${key} `)
  const lines = frame.some(matches) ? frame : score
  const index = lines.findIndex(matches)
  if (index < 0) throw new Error(`no line ${key}`)
  if (mode === 'after') lines.splice(index + 1, 0, line!)
  else if (line === null) lines.splice(index, 1)
  else lines[index] = line
  return member(frame, score)
}

const refusal = (text: string): { code: string; line: number } => {
  const reading = readTuneMember(text)
  if (reading.ok) throw new Error('it read')
  return { code: reading.code, line: reading.line }
}

describe('a good tune member', () => {
  it('reads into the shared sequencer shape', () => {
    const reading = readTuneMember(GOOD)
    expect(reading.ok).toBe(true)
    if (!reading.ok) return
    expect(reading.member).toEqual({ id: 'test-tune', name: 'A Test Tune', for: 'island', text: GOOD_SCORE })
    expect(reading.spec).toEqual({
      tempo: 120, beatsPerBar: 4, stepsPerBeat: 2, loop: true, swing: 0.2,
      echo: { delay: 0.3, feedback: 0.4, mix: 0.2 },
      melody: { instrument: 'whistle', level: 0.8, gate: 0.5, echo: true, bars: ['C5:2 -:2 E5:4', 'G5:8'] },
      harmony: { instrument: 'glass', level: 0.5, bars: ['E5:8'] },
      bass: { instrument: 'round', bars: ['C3:4 G2:4'] },
      drums: { level: 0.6, bars: ['k:2 h:2 s:2 h:2'] },
    })
    expect(readTune(GOOD_SCORE)).toEqual(reading.spec)
    expect(readTuneScore(GOOD_SCORE)).toEqual({ ok: true, spec: reading.spec })
  })

  it('writes back byte for byte', () => {
    const reading = readTuneMember(GOOD)
    if (!reading.ok) throw new Error('it did not read')
    expect(canonicalTuneMember(reading.member, reading.spec)).toBe(GOOD)
    expect(canonicalTuneScore(reading.spec)).toBe(GOOD_SCORE)
  })

  it('may leave out the optional fields and the harmony', () => {
    const plain = member(['solomon:tune 1', 'id plain', 'name Plain', 'for shop'], ['tempo 90', 'metre 3 2', 'loop no',
      'melody pluck', 'bar C5:6', 'bass thump', 'bar C2:6', 'drums', 'bar k:6'])
    const reading = readTuneMember(plain)
    const spec = reading.ok ? reading.spec : null
    expect(spec).toEqual({
      tempo: 90, beatsPerBar: 3, stepsPerBeat: 2, loop: false,
      melody: { instrument: 'pluck', bars: ['C5:6'] }, bass: { instrument: 'thump', bars: ['C2:6'] }, drums: { bars: ['k:6'] },
    })
    expect(canonicalTuneMember({ id: 'plain', name: 'Plain', for: 'shop' }, spec!)).toBe(plain)
  })

  it('the writer leaves out a level of 1 and a swing of 0', () => {
    const spec: TuneSpec = {
      tempo: 90, beatsPerBar: 1, stepsPerBeat: 1, loop: true, swing: 0,
      melody: { instrument: 'reed', level: 1, bars: ['C5:1'] }, bass: { instrument: 'round', bars: ['C3:1'] }, drums: { level: 1, bars: ['-:1'] },
    }
    const text = canonicalTuneMember({ id: 'ones', name: 'Ones', for: 'kiln' }, spec)
    expect(text).not.toMatch(/level|swing/)
    expect(readTuneMember(text).ok).toBe(true)
  })
})

describe('the refusals', () => {
  const cases: [string, string, string, number][] = [
    ['a different first line', GOOD.replace(TUNE_FIRST_LINE, 'solomon:tune 2'), 'wrong-key', 1],
    ['another meaning', GOOD.replace(TUNE_FIRST_LINE, 'solomon:foe 1'), 'wrong-key', 1],
    ['carriage returns', GOOD.replace(/\n/g, '\r\n'), 'bad-text', 1],
    ['no final line end', GOOD.slice(0, -1), 'bad-text', 19],
    ['a tab', edit('tempo', 'tempo\t120'), 'bad-text', 5],
    ['a trailing space', edit('tempo', 'tempo 120 '), 'bad-text', 5],
    ['two spaces', edit('metre', 'metre 4  2'), 'bad-text', 6],
    ['a blank score line', edit('loop', '', 'after'), 'bad-text', 8],
    ['a blank member line', GOOD.replace('| loop yes\n', '| loop yes\n\n'), 'bad-text', 8],
    ['a score line with no lead', GOOD.replace('| loop yes\n', 'loop yes\n'), 'unknown-field', 7],
    ['a field nobody knows', edit('loop', 'key Ab', 'after'), 'unknown-field', 8],
    ['a frame field out of order', GOOD.replace('name A Test Tune\nfor island\n', 'for island\nname A Test Tune\n'), 'bad-text', 3],
    ['a score field out of order', GOOD.replace('| tempo 120\n| metre 4 2\n', '| metre 4 2\n| tempo 120\n'), 'bad-text', 5],
    ['a field twice', edit('tempo', 'tempo 120', 'after'), 'bad-text', 6],
    ['a required field missing', edit('loop', null), 'bad-text', 7],
    ['a bad id', edit('id', 'id Test_Tune'), 'bad-id', 2],
    ['a bad cue', edit('for', 'for -island'), 'bad-id', 4],
    ['a name too long', edit('name', `name ${'n'.repeat(41)}`), 'bad-text', 3],
    ['a control in the name', edit('name', 'name A\u0007Tune'), 'bad-text', 3],
    ['a tempo too fast', edit('tempo', 'tempo 300'), 'bad-number', 5],
    ['a tempo with a fraction', edit('tempo', 'tempo 120.5'), 'bad-number', 5],
    ['a tempo with a leading zero', edit('tempo', 'tempo 0120'), 'bad-number', 5],
    ['a metre with one number', edit('metre', 'metre 4'), 'bad-text', 6],
    ['a loop word nobody knows', edit('loop', 'loop maybe'), 'bad-word', 7],
    ['a swing of 0', edit('swing', 'swing 0'), 'bad-number', 8],
    ['a swing written long', edit('swing', 'swing 0.20'), 'bad-number', 8],
    ['a swing too wide', edit('swing', 'swing 0.6'), 'bad-number', 8],
    ['an echo of two numbers', edit('echo', 'echo 0.3 0.4'), 'bad-text', 9],
    ['an echo fed back too far', edit('echo', 'echo 0.3 0.95 0.2'), 'bad-number', 9],
    ['an echo nobody sends to', edit('melody', 'melody whistle level 0.8 gate 0.5'), 'bad-text', 9],
    ['a send with no echo', edit('echo', null), 'bad-text', 9],
    ['an instrument nobody knows', edit('melody', 'melody kazoo level 0.8 gate 0.5 echo'), 'bad-word', 10],
    ['a level of 1', edit('bass', 'bass round level 1'), 'bad-number', 15],
    ['a level written long', edit('bass', 'bass round level 0.50'), 'bad-number', 15],
    ['options out of order', edit('melody', 'melody whistle gate 0.5 level 0.8 echo'), 'bad-text', 10],
    ['an option nobody knows', edit('bass', 'bass round loud'), 'unknown-field', 15],
    ['a bar too short', edit('bar C5:2', 'bar C5:2 -:2 E5:3'), 'bad-number', 11],
    ['a pitch nobody knows', edit('bar C5:2', 'bar C5:2 -:2 H5:4'), 'bad-word', 11],
    ['a drum in a voice', edit('bar C5:2', 'bar C5:2 -:2 k:4'), 'bad-word', 11],
    ['a pitch in the drums', edit('bar k:2', 'bar k:2 h:2 C5:2 h:2'), 'bad-word', 18],
    ['steps of 0', edit('bar k:2', 'bar k:0 h:4 s:2 h:2'), 'bad-number', 18],
    ['a part with no bars', edit('bar E5:8', null), 'bad-text', 13],
    ['drums with no bars', edit('bar k:2', null), 'bad-text', 17],
    ['a second melody', edit('bar G5:8', 'melody reed', 'after'), 'bad-text', 13],
    ['bars that do not divide the melody', edit('bar C3:4', 'bar C3:8', 'after').replace('| bar G5:8\n', '| bar G5:8\n| bar G5:8\n'), 'bad-number', 16],
    ['no melody', GOOD.replace(/melody[^]*?harmony/, 'harmony'), 'bad-text', 10],
    ['no drums', GOOD.replace(/\| drums level 0\.6\n\| bar k:2 h:2 s:2 h:2\n/, ''), 'bad-text', 17],
    ['no end', GOOD.replace('end\n', ''), 'bad-text', 18],
    ['a line after the end', `${GOOD}| bar C5:8\n`, 'bad-text', 20],
    ['too many bytes', GOOD.replace('end\n', `${'| bar k:8\n'.repeat(300)}end\n`), 'too-large', 1],
  ]

  for (const [what, text, code, line] of cases) {
    it(`refuses ${what}: ${code} at line ${line}`, () => {
      expect(refusal(text)).toEqual({ code, line })
      // Where the frame reads, the score check the admission runs refuses too.
      const frame = readMember(text)
      if (frame.ok) expect(readTune((frame.value as TuneMember).text)).toBeNull()
    })
  }

  it('only ever answers with a known refusal code', () => {
    for (const [, text] of cases) expect(REFUSALS).toContain(refusal(text).code)
  })
})

describe('mutations of a good member', () => {
  it('never throw, and whatever still reads is canonical', () => {
    let state = 7
    const random = (below: number): number => {
      state = (Math.imul(state, 1103515245) + 12345) >>> 0
      return state % below
    }
    const alphabet = ' \n:-.0123456789abcdefghijklmnopqrstuvwxyzABCDEFG#\t\r'
    let read = 0
    for (let round = 0; round < 2000; round++) {
      const chars = [...GOOD]
      const at = random(chars.length)
      const choice = random(3)
      if (choice === 0) chars.splice(at, 1)
      else if (choice === 1) chars.splice(at, 0, alphabet[random(alphabet.length)])
      else chars[at] = alphabet[random(alphabet.length)]
      const text = chars.join('')
      const reading = readTuneMember(text)
      if (reading.ok) {
        read++
        expect(canonicalTuneMember(reading.member, reading.spec)).toBe(text)
        expect(compileTune(reading.spec)).not.toBeNull()
      } else {
        expect(REFUSALS).toContain(reading.code)
        expect(reading.line).toBeGreaterThanOrEqual(1)
      }
    }
    expect(read).toBeGreaterThan(0)
  })
})

describe('the game\'s own tunes', () => {
  const readings = BUILT_IN_TUNES.map(text => readTuneMember(text))

  it('all read, and each is its own canonical text', () => {
    readings.forEach((reading, index) => {
      expect(reading.ok).toBe(true)
      if (reading.ok) expect(canonicalTuneMember(reading.member, reading.spec)).toBe(BUILT_IN_TUNES[index])
    })
  })

  it('answer every cue once, with ids of their own', () => {
    const ok = readings.flatMap(reading => (reading.ok ? [reading] : []))
    expect(ok.map(reading => reading.member.for).sort()).toEqual([...TUNE_CUES].sort())
    expect(new Set(ok.map(reading => reading.member.id)).size).toBe(ok.length)
  })

  it('stay inside the member limit', () => {
    for (const text of BUILT_IN_TUNES) expect(new TextEncoder().encode(text).length).toBeLessThanOrEqual(MEMBER_LIMITS[TUNE_MEANING])
  })

  it('loop, except the two endings, which play once and briefly', () => {
    for (const reading of readings) {
      if (!reading.ok) continue
      const once = reading.member.for === 'victory' || reading.member.for === 'defeat'
      expect(reading.spec.loop, reading.member.id).toBe(!once)
      const seconds = tuneSeconds(compileTune(reading.spec)!)
      if (once) expect(seconds, reading.member.id).toBeLessThan(8)
      else expect(seconds, reading.member.id).toBeGreaterThan(4)
    }
  })

  it('are found by what they play for', () => {
    const shop = readTuneMember(BUILT_IN_TUNES.find(text => text.includes('\nfor shop\n'))!)
    if (!shop.ok) throw new Error('the shop tune did not read')
    expect(tuneFor(BUILT_IN_TUNES, 'shop')).toBe(readTune(shop.member.text))
    expect(tuneFor(BUILT_IN_TUNES, 'victory')?.loop).toBe(false)
    expect(tuneFor(BUILT_IN_TUNES, 'nowhere')).toBeNull()
    // A text that does not read is passed over, never played.
    expect(tuneFor([GOOD.replace('tempo 120', 'tempo 999'), GOOD], 'island')).toBe(readTune(GOOD_SCORE))
  })

  it('keep their pace and key apart from one another', () => {
    const shapes = readings.flatMap(reading => (reading.ok ? [`${reading.spec.tempo}/${reading.spec.beatsPerBar}/${reading.spec.melody.bars[0]}`] : []))
    expect(new Set(shapes).size).toBe(shapes.length)
  })
})

describe('the member family reader and the tune reader read the same text', () => {
  it('every built-in tune reads by the family reader, and its score by the tune reader the admission runs', () => {
    for (const text of BUILT_IN_TUNES) {
      const frame = readMember(text)
      expect(frame.ok, text.split('\n')[1]).toBe(true)
      if (!frame.ok) continue
      expect(frame.meaning).toBe(TUNE_MEANING)
      const tune = frame.value as TuneMember
      // The admission's own question, as hive/content-pools.ts asks it.
      expect(readTune(tune.text), tune.id).not.toBeNull()
      expect(writeTuneMember(tune)).toBe(text)
      const reading = readTuneMember(text)
      expect(reading.ok && reading.member).toEqual(tune)
    }
  })

  it('a score written here is a member the family writer and reader agree on', () => {
    const reading = readTuneMember(GOOD)
    if (!reading.ok) throw new Error('it did not read')
    const written = writeTuneMember({ id: 'test-tune', name: 'A Test Tune', for: 'island', text: canonicalTuneScore(reading.spec) })
    expect(written).toBe(GOOD)
    const frame = readMember(written)
    expect(frame.ok && (frame.value as TuneMember).text).toBe(GOOD_SCORE)
  })
})

describe('one score, one spec', () => {
  it('the same text reads to the same object, and a different text to another', () => {
    expect(readTune(GOOD_SCORE)).toBe(readTune(`${GOOD_SCORE}`))
    expect(readTune(GOOD_SCORE.replace('tempo 120', 'tempo 121'))).not.toBe(readTune(GOOD_SCORE))
    expect(readTune('tempo 999')).toBeNull()
  })

  it('so a player asked again for the tune it plays carries on', () => {
    let started = 0
    const timer: TuneTimer = {
      every: () => { started++; return () => {} },
      after: () => () => {},
    }
    // No sound yet: the player keeps its tune and waits, which is all this needs.
    const player = new TunePlayer(() => null, timer)
    player.play(readTune(GOOD_SCORE)!)
    const first = player.tune
    player.play(readTune(SCORE.join('\n'))!)
    expect(started).toBe(1)
    expect(player.tune).toBe(first)
  })
})

describe('the strip', () => {
  /** A canvas that writes down each filled rectangle and its colour. */
  const canvas = (): { ctx: CanvasRenderingContext2D; fills: [string, number, number, number, number][] } => {
    const fills: [string, number, number, number, number][] = []
    let fillStyle = ''
    const ctx = {
      get fillStyle() { return fillStyle },
      set fillStyle(value: string) { fillStyle = value },
      fillRect: (x: number, y: number, w: number, h: number) => { fills.push([fillStyle, x, y, w, h]) },
    }
    return { ctx: ctx as unknown as CanvasRenderingContext2D, fills }
  }
  const spec = readTune(GOOD_SCORE)!

  it('draws a ground and a rule, and nothing more for a tune that does not read', () => {
    const { ctx, fills } = canvas()
    drawTuneStrip(ctx, null, 64, 0)
    expect(fills.length).toBe(2)
    expect(fills[0].slice(1)).toEqual([0, 0, 64, 64])
  })

  it('draws one mark for every note and hit, inside the square', () => {
    const { ctx, fills } = canvas()
    drawTuneStrip(ctx, spec, 64, 0)
    const score = compileTune(spec)!
    // ground, rule, the notes, the hits, the playhead
    expect(fills.length).toBe(2 + score.notes.length + score.hits.length + 1)
    for (const [, x, y, w, h] of fills) {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(x + w).toBeLessThanOrEqual(64)
      expect(y + h).toBeLessThanOrEqual(64)
    }
  })

  it('walks its playhead across one pass with the time', () => {
    const head = (time: number): number => {
      const { ctx, fills } = canvas()
      drawTuneStrip(ctx, spec, 100, time)
      return fills.at(-1)![1]
    }
    const pass = tuneSeconds(compileTune(spec)!)
    expect(head(0)).toBe(0)
    expect(head(pass / 2)).toBeCloseTo(50, 9)
    expect(head(pass * 1.25)).toBeCloseTo(25, 9)
  })
})

describe('purity', () => {
  it('the member reader reaches for no network, clock, randomness or page', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    for (const file of ['tune-member.ts', 'tunes.ts']) {
      const code = readFileSync(join(here, file), 'utf8').replace(/\/\/.*$/gm, '')
      expect(code, file).not.toMatch(/\b(fetch|crypto|document|window|globalThis|localStorage|navigator|performance|setTimeout|requestAnimationFrame)\b|Math\.random|\bDate\b/)
    }
  })

  it('the tune texts live once: the tunes are the built-in supplier\'s rows, not a second copy', () => {
    expect(BUILT_IN_TUNES).toBe(BUILT_IN_TUNE_ROWS)
    const here = dirname(fileURLToPath(import.meta.url))
    expect(readFileSync(join(here, 'tunes.ts'), 'utf8')).not.toMatch(/'end'/)
  })
})
