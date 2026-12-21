// games/bubble/sound/tunes.ts
//
// THE MUSIC, AS NOTES. Every tune here was composed for this game: one for
// each world, the title, the bonus rooms, the hive maze, the bosses, the shop, the
// round-clear jingle, the game-over phrase and the ending waltz. None quotes another game
// or song; keep it that way when you change one.
//
// How a tune is written (sound/music.ts reads it):
// - A part is one string per bar of `pitch:steps` tokens. A pitch is a note
//   name and its octave (C4 is middle C; F#5, Bb3), and `-` is a rest.
// - Steps count the tune's grid. With `stepsPerBeat: 4` a quarter note is 4
//   steps, an eighth 2 and a sixteenth 1. Every bar adds up to
//   beatsPerBar × stepsPerBeat.
// - Drums: k kick, s snare, h hat, t tick, x shaker, o tom.
// - A part with fewer bars than the melody repeats under it.
// The chords each tune is built on are written above it, one per bar.

import type { WorldId } from '../rounds/round-format.js'
import { compileTune, MusicSequencer } from './music.js'
import type { TuneSpec } from './music.js'

export type TuneId = WorldId | 'title' | 'bonus' | 'maze' | 'boss' | 'shop' | 'clear' | 'gameover' | 'ending'

// ── title ────────────────────────────────────────────────────────────────
// F major, 132. A hook that skips, catches its breath and lands on a high C,
// then answers itself; a lyrical middle; the hook comes home.
//   F Dm Bb C7 | F Dm Bb-C F | Bb F Gm7 C7 | F Dm Bb-C F

const TITLE_HOOK = 'C5:2 F5:2 -:1 A5:3 G5:2 F5:2 C6:4'
const TITLE_ANSWER = 'D6:2 C6:2 A5:2 F5:2 A5:3 G5:1 F5:4'
const TITLE_TURN = 'D5:2 F5:2 -:1 Bb5:3 C6:2 Bb5:2 A5:2 G5:2'
const TITLE_HOME = 'A5:4 C6:2 A5:2 F5:6 -:2'
const TITLE_F = 'F2:3 F2:1 C3:2 F3:2 F2:2 C3:2 F3:2 C3:2'
const TITLE_DM = 'D2:3 D2:1 A2:2 D3:2 D2:2 A2:2 D3:2 A2:2'
const TITLE_BB_C = 'Bb1:3 Bb1:1 F2:2 Bb2:2 C2:3 C2:1 G2:2 C3:2'
const TITLE_CADENCE = 'F2:4 C3:2 A2:2 F2:4 C2:4'

const TITLE: TuneSpec = {
  tempo: 132, beatsPerBar: 4, stepsPerBeat: 4, loop: true,
  melody: {
    instrument: 'reed',
    bars: [
      TITLE_HOOK, TITLE_ANSWER, 'D5:2 F5:2 -:1 Bb5:3 C6:2 Bb5:2 F5:4', 'E5:2 G5:2 C6:2 Bb5:2 G5:2 E5:2 D5:2 E5:2',
      TITLE_HOOK, TITLE_ANSWER, TITLE_TURN, TITLE_HOME,
      'F5:6 D6:2 C6:4 Bb5:4', 'A5:6 C6:2 A5:4 F5:4', 'G5:4 Bb5:2 D6:2 F6:4 E6:2 D6:2', 'E6:2 D6:2 C6:2 Bb5:2 G5:4 E5:4',
      TITLE_HOOK, TITLE_ANSWER, TITLE_TURN, TITLE_HOME,
    ],
  },
  bass: {
    instrument: 'round',
    bars: [
      TITLE_F, TITLE_DM, 'Bb1:3 Bb1:1 F2:2 Bb2:2 Bb1:2 F2:2 Bb2:2 F2:2', 'C2:3 C2:1 G2:2 C3:2 C2:2 G2:2 Bb2:2 G2:2',
      TITLE_F, TITLE_DM, TITLE_BB_C, TITLE_CADENCE,
      'Bb1:4 D2:4 F2:4 D2:4', 'F2:4 A2:4 C3:4 A2:4', 'G2:4 Bb2:4 D3:4 F3:4', 'C2:4 E2:4 G2:4 Bb2:4',
      TITLE_F, TITLE_DM, TITLE_BB_C, TITLE_CADENCE,
    ],
  },
  drums: { bars: ['k:2 h:2 s:2 h:2 k:2 h:2 s:2 h:2', 'k:2 h:2 s:2 h:2 k:2 k:2 s:2 x:2'] },
}

// ── the meadow ───────────────────────────────────────────────────────────
// G major, 144. Dotted skips over an oom-pah bass: a walk in the sun.
//   G C G D7 | G C D7 G | Em C G D7 | C Am D7 G

const MEADOW_SKIP = 'D5:3 B4:1 D5:3 G5:1 B5:4 A5:2 G5:2'
const MEADOW_G = 'G2:3 D3:1 G3:4 G2:3 D3:1 B2:4'
const MEADOW_C = 'C3:3 G2:1 C3:4 C3:3 G2:1 E3:4'
const MEADOW_D = 'D3:3 A2:1 D3:4 A2:3 A2:1 C3:4'

const MEADOW: TuneSpec = {
  tempo: 144, beatsPerBar: 4, stepsPerBeat: 4, loop: true,
  melody: {
    instrument: 'reed',
    gate: 0.7,
    bars: [
      MEADOW_SKIP, 'E5:3 C5:1 E5:3 G5:1 C6:4 B5:2 A5:2', 'B5:2 A5:2 G5:2 D5:2 E5:2 D5:2 B4:4', 'A4:3 B4:1 C5:3 D5:1 E5:2 F#5:2 A5:4',
      MEADOW_SKIP, 'E5:3 C5:1 E5:3 G5:1 C6:4 E6:4', 'D6:3 C6:1 B5:2 A5:2 F#5:3 E5:1 D5:4', 'G5:4 D5:2 B4:2 G4:4 -:4',
      'B4:2 E5:2 G5:2 B5:2 A5:3 G5:1 F#5:2 G5:2', 'E5:2 G5:2 C6:2 E6:2 D6:3 C6:1 B5:2 C6:2', 'D6:3 B5:1 G5:2 B5:2 D6:2 G6:2 D6:4', 'C6:3 A5:1 F#5:2 A5:2 D6:4 -:4',
      'E6:3 D6:1 C6:2 G5:2 E5:2 G5:2 C6:4', 'C6:3 B5:1 A5:2 E5:2 C5:2 E5:2 A5:4', 'F#5:3 G5:1 A5:2 C6:2 B5:2 A5:2 F#5:4', 'G5:4 B5:2 D6:2 G6:4 -:4',
    ],
  },
  bass: {
    instrument: 'round',
    bars: [
      MEADOW_G, MEADOW_C, MEADOW_G, MEADOW_D,
      MEADOW_G, MEADOW_C, MEADOW_D, 'G2:4 D3:4 G2:8',
      'E2:3 B2:1 E3:4 E2:3 B2:1 G2:4', MEADOW_C, MEADOW_G, MEADOW_D,
      MEADOW_C, 'A2:3 E2:1 A2:4 A2:3 E2:1 C3:4', MEADOW_D, MEADOW_G,
    ],
  },
  drums: { bars: ['k:2 x:2 s:2 x:2 k:2 x:1 x:1 s:2 x:2'] },
}

// ── the orchard ──────────────────────────────────────────────────────────
// D major in a swaying six-eight, 64 dotted-quarter beats: long-short steps
// under the branches.
//   D G D A | Bm G A7 D | G D Em A7 | D/F# G A7 D

const ORCHARD_D = 'D2:4 A2:2 D3:4 A2:2'
const ORCHARD_G = 'G2:4 D3:2 G3:4 D3:2'
const ORCHARD_A = 'A2:4 E3:2 A3:4 E3:2'
const ORCHARD_HOME = 'D2:6 A1:6'

const ORCHARD: TuneSpec = {
  tempo: 64, beatsPerBar: 2, stepsPerBeat: 6, loop: true,
  melody: {
    instrument: 'flute',
    bars: [
      'A4:4 D5:2 F#5:4 E5:2', 'D5:4 B4:2 G5:6', 'F#5:3 G5:1 F#5:2 E5:2 D5:2 E5:2', 'C#5:4 A4:2 E5:6',
      'D5:4 F#5:2 B5:4 A5:2', 'G5:4 F#5:2 E5:4 D5:2', 'C#5:3 D5:1 E5:2 G5:4 E5:2', 'D5:6 -:4 A4:2',
      'B4:4 D5:2 G5:4 B5:2', 'A5:4 F#5:2 D5:6', 'E5:4 G5:2 B5:4 A5:2', 'G5:3 F#5:1 E5:2 C#5:4 A4:2',
      'D5:4 F#5:2 A5:4 D6:2', 'D6:3 C#6:1 B5:2 G5:4 B5:2', 'A5:4 G5:2 E5:4 C#5:2', 'D5:6 -:6',
    ],
  },
  bass: {
    instrument: 'round',
    bars: [
      ORCHARD_D, ORCHARD_G, ORCHARD_D, ORCHARD_A,
      'B1:4 F#2:2 B2:4 F#2:2', ORCHARD_G, ORCHARD_A, ORCHARD_HOME,
      ORCHARD_G, ORCHARD_D, 'E2:4 B2:2 E3:4 B2:2', ORCHARD_A,
      'F#2:4 A2:2 D3:4 A2:2', ORCHARD_G, ORCHARD_A, ORCHARD_HOME,
    ],
  },
  drums: { bars: ['k:4 x:2 t:4 x:2'] },
}

// ── the honeycomb ────────────────────────────────────────────────────────
// A minor, 126. Busy staccato sixteenths in broken chords, like a hive at
// work, over a bouncing octave bass.
//   Am F G E | Am F Dm-E Am | C G Am Em | F C Dm E

const HONEYCOMB_WORK = 'A4:1 C5:1 E5:1 C5:1 A4:1 C5:1 E5:1 A5:1 G5:1 E5:1 C5:1 E5:1 A5:2 E5:2'
const HONEYCOMB_AM = 'A2:2 A3:2 A2:2 A3:2 A2:2 A3:2 E2:2 E3:2'
const HONEYCOMB_F = 'F2:2 F3:2 F2:2 F3:2 F2:2 F3:2 C2:2 C3:2'
const HONEYCOMB_E = 'E2:2 E3:2 E2:2 E3:2 E2:2 E3:2 B1:2 B2:2'

const HONEYCOMB: TuneSpec = {
  tempo: 126, beatsPerBar: 4, stepsPerBeat: 4, loop: true,
  melody: {
    instrument: 'pluck',
    bars: [
      HONEYCOMB_WORK,
      'F5:1 A5:1 C6:1 A5:1 F5:1 A5:1 C6:1 F6:1 E6:1 C6:1 A5:1 C6:1 F6:2 C6:2',
      'G5:1 D5:1 B4:1 D5:1 G5:1 B5:1 D6:1 B5:1 A5:2 G5:2 E5:2 D5:2',
      'E5:1 G#5:1 B5:1 G#5:1 E5:1 G#5:1 B5:1 E6:1 D6:1 B5:1 G#5:1 B5:1 E6:2 -:2',
      HONEYCOMB_WORK,
      'C6:1 A5:1 F5:1 A5:1 C6:1 A5:1 F5:1 A5:1 D6:1 C6:1 A5:1 C6:1 F6:2 E6:2',
      'D5:1 F5:1 A5:1 F5:1 D5:1 F5:1 A5:1 D6:1 E5:1 G#5:1 B5:1 G#5:1 E5:1 G#5:1 B5:1 E6:1',
      'A5:2 E5:2 C5:2 E5:2 A4:4 -:4',
      'C5:1 E5:1 G5:1 E5:1 C5:1 E5:1 G5:1 C6:1 E6:2 D6:2 C6:2 G5:2',
      'B4:1 D5:1 G5:1 D5:1 B4:1 D5:1 G5:1 B5:1 D6:2 C6:2 B5:2 G5:2',
      'A4:1 C5:1 E5:1 C5:1 A4:1 C5:1 E5:1 A5:1 C6:2 B5:2 A5:2 E5:2',
      'G4:1 B4:1 E5:1 B4:1 G4:1 B4:1 E5:1 G5:1 B5:2 A5:2 G5:2 E5:2',
      'A4:1 C5:1 F5:1 C5:1 A4:1 C5:1 F5:1 A5:1 C6:2 B5:2 A5:2 F5:2',
      'G4:1 C5:1 E5:1 C5:1 G4:1 C5:1 E5:1 G5:1 C6:2 G5:2 E5:2 C5:2',
      'F4:1 A4:1 D5:1 A4:1 F4:1 A4:1 D5:1 F5:1 A5:2 G5:2 F5:2 D5:2',
      'E5:2 B4:2 G#4:2 B4:2 E5:2 G#5:2 B5:4',
    ],
  },
  bass: {
    instrument: 'thump',
    bars: [
      HONEYCOMB_AM, HONEYCOMB_F, 'G2:2 G3:2 G2:2 G3:2 G2:2 G3:2 D2:2 D3:2', HONEYCOMB_E,
      HONEYCOMB_AM, HONEYCOMB_F, 'D2:2 D3:2 D2:2 D3:2 E2:2 E3:2 E2:2 E3:2', 'A2:2 A3:2 E2:2 E3:2 A2:4 -:4',
      'C2:2 C3:2 C2:2 C3:2 C2:2 C3:2 G1:2 G2:2', 'G2:2 G3:2 G2:2 G3:2 G2:2 G3:2 D2:2 D3:2', HONEYCOMB_AM, HONEYCOMB_E,
      HONEYCOMB_F, 'C2:2 C3:2 C2:2 C3:2 C2:2 C3:2 G1:2 G2:2', 'D2:2 D3:2 D2:2 D3:2 D2:2 D3:2 A1:2 A2:2', HONEYCOMB_E,
    ],
  },
  drums: { bars: ['k:2 t:1 t:1 s:2 t:2 k:2 t:1 t:1 s:2 t:2'] },
}

// ── the pond ─────────────────────────────────────────────────────────────
// E-flat major, 92. Ripples of struck glass rise and fall under a slow, airy
// tune, and the water gives every note back once more.
//   Eb Cm Ab Bb | Eb Gm Ab-Bb Eb | Ab Eb Fm Bb | Cm Ab Bb Eb

const POND_EB = 'Eb4:1 G4:1 Bb4:1 Eb5:1 G5:2 Eb5:2 Bb4:2 G4:2 Eb4:4'
const POND_CM = 'C4:1 Eb4:1 G4:1 C5:1 Eb5:2 C5:2 G4:2 Eb4:2 C4:4'
const POND_AB = 'Ab3:1 C4:1 Eb4:1 Ab4:1 C5:2 Ab4:2 Eb4:2 C4:2 Ab3:4'
const POND_BB = 'Bb3:1 D4:1 F4:1 Bb4:1 D5:2 Bb4:2 F4:2 D4:2 Bb3:4'

const POND: TuneSpec = {
  tempo: 92, beatsPerBar: 4, stepsPerBeat: 4, loop: true,
  echo: { delay: 0.326, feedback: 0.35, mix: 0.35 },
  melody: {
    instrument: 'whistle',
    echo: true,
    bars: [
      'G5:8 Bb5:4 Ab5:4', 'G5:6 F5:2 Eb5:8', 'C6:8 Bb5:4 Ab5:4', 'F5:12 -:4',
      'G5:8 Bb5:4 Eb6:4', 'D6:6 C6:2 Bb5:8', 'C6:4 Ab5:4 D6:4 F5:4', 'Eb6:12 -:4',
      'Eb6:6 C6:2 Ab5:8', 'G5:6 Bb5:2 Eb6:8', 'F5:6 Ab5:2 C6:8', 'D6:4 C6:4 Bb5:8',
      'Eb6:6 D6:2 C6:8', 'C6:6 Bb5:2 Ab5:8', 'Bb5:6 C6:2 D6:8', 'Eb6:8 -:8',
    ],
  },
  harmony: {
    instrument: 'glass',
    echo: true,
    level: 0.8,
    bars: [
      POND_EB, POND_CM, POND_AB, POND_BB,
      POND_EB, 'G3:1 Bb3:1 D4:1 G4:1 Bb4:2 G4:2 D4:2 Bb3:2 G3:4', 'Ab3:1 C4:1 Eb4:1 Ab4:1 C5:2 Ab4:2 Bb3:1 D4:1 F4:1 Bb4:1 D5:2 Bb4:2', POND_EB,
      POND_AB, POND_EB, 'F3:1 Ab3:1 C4:1 F4:1 Ab4:2 F4:2 C4:2 Ab3:2 F3:4', POND_BB,
      POND_CM, POND_AB, POND_BB, POND_EB,
    ],
  },
  bass: {
    instrument: 'round',
    level: 0.8,
    bars: [
      'Eb2:8 Bb2:8', 'C3:8 G2:8', 'Ab2:8 Eb2:8', 'Bb2:8 F2:8',
      'Eb2:8 Bb2:8', 'G2:8 D2:8', 'Ab2:8 Bb2:8', 'Eb2:16',
      'Ab2:8 Eb2:8', 'Eb2:8 Bb2:8', 'F2:8 C3:8', 'Bb2:8 F2:8',
      'C3:8 G2:8', 'Ab2:8 Eb2:8', 'Bb2:8 F2:8', 'Eb2:16',
    ],
  },
  drums: { level: 0.7, bars: ['k:8 x:4 t:4'] },
}

// ── the greenhouse ───────────────────────────────────────────────────────
// F major with a raised fourth (the B natural that makes it sound curious),
// 104 with a lilt: tiptoe notes and pauses, a warm walking bass.
//   F G/F F G/F | Dm Bb C C7 | Am Bb F G | Dm G Bb C

const GREENHOUSE_F = 'F2:4 C3:4 A2:4 C3:4'
const GREENHOUSE_G_OVER_F = 'F2:4 B2:4 D3:4 B2:4'

const GREENHOUSE: TuneSpec = {
  tempo: 104, beatsPerBar: 4, stepsPerBeat: 4, loop: true, swing: 0.2,
  melody: {
    instrument: 'flute',
    bars: [
      'C5:2 -:2 F5:2 -:2 A5:2 B5:2 C6:4', 'B5:4 A5:2 G5:2 D5:4 -:4', 'C5:2 -:2 F5:2 -:2 A5:2 C6:2 E6:4', 'D6:2 C6:2 B5:2 A5:2 G5:8',
      'A5:3 F5:1 D5:4 F5:3 A5:1 D6:4', 'C6:3 Bb5:1 F5:4 D5:4 -:4', 'E5:2 G5:2 C6:2 E6:2 D6:4 C6:4', 'Bb5:4 -:2 A5:2 G5:8',
      'E5:2 A5:2 C6:2 B5:2 A5:4 E5:4', 'D5:2 F5:2 Bb5:2 A5:2 F5:4 D5:4', 'C5:2 F5:2 A5:2 B5:2 C6:4 A5:4', 'B5:2 D6:2 G6:2 F#6:2 D6:4 B5:4',
      'A5:4 F5:2 A5:2 D6:4 C6:4', 'B5:4 G5:2 B5:2 D6:4 -:4', 'D6:3 C6:1 Bb5:2 F5:2 D5:4 F5:4', 'E5:4 G5:4 C6:4 -:4',
    ],
  },
  bass: {
    instrument: 'round',
    bars: [
      GREENHOUSE_F, GREENHOUSE_G_OVER_F, GREENHOUSE_F, GREENHOUSE_G_OVER_F,
      'D2:4 A2:4 F2:4 A2:4', 'Bb1:4 F2:4 D2:4 F2:4', 'C2:4 G2:4 E2:4 G2:4', 'C2:4 G2:4 Bb2:4 G2:4',
      'A1:4 E2:4 C2:4 E2:4', 'Bb1:4 F2:4 D2:4 F2:4', GREENHOUSE_F, 'G1:4 D2:4 B1:4 D2:4',
      'D2:4 A2:4 F2:4 A2:4', 'G1:4 D2:4 B1:4 D2:4', 'Bb1:4 F2:4 D2:4 F2:4', 'C2:4 G2:4 E2:4 G2:4',
    ],
  },
  drums: { bars: ['k:4 x:2 x:2 t:4 x:2 x:2'] },
}

// ── the night garden ─────────────────────────────────────────────────────
// D minor, a slow three, 72. A hushed tune, glass twinkles high above it,
// echoing like fireflies, and crickets for drums.
//   Dm Bb Gm A | Dm F Gm A | Bb C Dm A

const NIGHT_DM = '-:2 A6:1 -:3 F6:1 -:1 D6:1 -:3'
const NIGHT_GM = '-:2 G6:1 -:3 D6:1 -:1 Bb5:1 -:3'
const NIGHT_A = '-:2 E6:1 -:3 C#6:1 -:1 A5:1 -:3'

const NIGHT_GARDEN: TuneSpec = {
  tempo: 72, beatsPerBar: 3, stepsPerBeat: 4, loop: true,
  echo: { delay: 0.417, feedback: 0.4, mix: 0.35 },
  melody: {
    instrument: 'whistle',
    level: 0.9,
    bars: [
      'A5:6 F5:2 E5:2 D5:2', 'F5:8 D5:4', 'G5:4 Bb5:4 A5:2 G5:2', 'E5:8 C#5:4',
      'D6:6 C6:2 A5:4', 'C6:4 A5:4 F5:4', 'Bb5:6 A5:2 G5:2 Bb5:2', 'A5:8 -:4',
      'D6:4 F6:4 D6:4', 'E6:4 G6:4 E6:2 C6:2', 'F6:6 E6:2 D6:4', 'C#6:4 E6:4 A5:4',
    ],
  },
  harmony: {
    instrument: 'glass',
    echo: true,
    level: 0.7,
    bars: [
      NIGHT_DM, '-:2 F6:1 -:3 D6:1 -:1 Bb5:1 -:3', NIGHT_GM, NIGHT_A,
      NIGHT_DM, '-:2 A6:1 -:3 F6:1 -:1 C6:1 -:3', NIGHT_GM, NIGHT_A,
      '-:2 F6:1 -:3 D6:1 -:1 Bb5:1 -:3', '-:2 G6:1 -:3 E6:1 -:1 C6:1 -:3', NIGHT_DM, NIGHT_A,
    ],
  },
  bass: {
    instrument: 'round',
    level: 0.7,
    bars: [
      'D2:8 A2:4', 'Bb1:8 F2:4', 'G1:8 D2:4', 'A1:8 E2:4',
      'D2:8 A2:4', 'F2:8 C2:4', 'G1:8 D2:4', 'A1:8 E2:4',
      'Bb1:8 F2:4', 'C2:8 G1:4', 'D2:8 A2:4', 'A1:8 E2:4',
    ],
  },
  drums: { level: 0.6, bars: ['k:2 -:2 t:1 t:1 -:2 t:1 t:1 -:2'] },
}

// ── the storm ────────────────────────────────────────────────────────────
// C minor, 156. A driving pedal bass, a backbeat, and a tune that pushes
// into the wind.
//   Cm Cm Ab Bb | Cm Cm Fm G | Ab Bb Cm Ab | Fm G Cm G

const STORM_PUSH = 'C5:2 C5:2 Eb5:2 G5:4 F5:2 Eb5:2 D5:2'
const STORM_LIFT = 'Eb5:2 Eb5:2 G5:2 C6:4 Bb5:2 G5:4'
const STORM_CM = 'C2:2 C2:2 C3:2 C2:2 C2:2 C3:2 G2:2 Bb2:2'
const STORM_AB = 'Ab1:2 Ab1:2 Ab2:2 Ab1:2 Ab1:2 Ab2:2 Eb2:2 Ab2:2'
const STORM_BB = 'Bb1:2 Bb1:2 Bb2:2 Bb1:2 Bb1:2 Bb2:2 F2:2 Bb2:2'
const STORM_FM = 'F2:2 F2:2 F3:2 F2:2 F2:2 F3:2 C3:2 F3:2'
const STORM_G = 'G1:2 G1:2 G2:2 G1:2 G1:2 G2:2 D2:2 B1:2'
const STORM_BEAT = 'k:2 h:2 s:2 h:2 k:2 k:2 s:2 h:2'

const STORM: TuneSpec = {
  tempo: 156, beatsPerBar: 4, stepsPerBeat: 4, loop: true,
  melody: {
    instrument: 'buzz',
    bars: [
      STORM_PUSH, STORM_LIFT, 'Ab5:4 G5:2 F5:2 Eb5:4 C5:4', 'D5:2 F5:2 Bb5:4 Ab5:2 G5:2 F5:4',
      STORM_PUSH, STORM_LIFT, 'F5:2 Ab5:2 C6:4 Bb5:2 Ab5:2 G5:2 F5:2', 'G5:4 B4:2 D5:2 F5:4 D5:4',
      'Eb6:4 C6:2 Ab5:2 Eb6:4 C6:4', 'D6:4 Bb5:2 F5:2 D6:4 Bb5:4', 'C6:2 D6:2 Eb6:4 D6:2 C6:2 G5:4', 'Ab5:2 Bb5:2 C6:4 Bb5:2 Ab5:2 Eb5:4',
      'F5:2 G5:2 Ab5:4 G5:2 F5:2 C5:4', 'B4:2 D5:2 G5:4 F5:2 D5:2 B4:4', 'C5:4 G5:4 Eb6:4 D6:4', 'D6:2 B5:2 G5:2 F5:2 D5:2 B4:2 G4:4',
    ],
  },
  bass: {
    instrument: 'thump',
    bars: [
      STORM_CM, STORM_CM, STORM_AB, STORM_BB,
      STORM_CM, STORM_CM, STORM_FM, STORM_G,
      STORM_AB, STORM_BB, STORM_CM, STORM_AB,
      STORM_FM, STORM_G, STORM_CM, STORM_G,
    ],
  },
  drums: { bars: [STORM_BEAT, STORM_BEAT, STORM_BEAT, 'k:2 h:2 s:2 h:2 k:2 s:1 s:1 o:2 o:2'] },
}

// ── the royal chamber ────────────────────────────────────────────────────
// B-flat major, 88. A procession: dotted steps, a walking bass, a tom and a
// snare keeping the pace.
//   Bb Eb F Bb | Gm Cm F7 Bb | Eb Bb Cm F | Gm Eb F7 Bb

const ROYAL_BB = 'Bb1:4 D2:4 F2:4 D2:4'
const ROYAL_EB = 'Eb2:4 G2:4 Bb2:4 G2:4'
const ROYAL_F7 = 'F2:4 A2:4 C3:4 Eb3:4'
const ROYAL_HOME = 'Bb1:4 F2:4 Bb1:8'

const ROYAL_CHAMBER: TuneSpec = {
  tempo: 88, beatsPerBar: 4, stepsPerBeat: 4, loop: true,
  melody: {
    instrument: 'brass',
    bars: [
      'Bb4:3 C5:1 D5:4 F5:6 D5:2', 'Eb5:3 F5:1 G5:4 Bb5:6 G5:2', 'A5:3 G5:1 F5:4 C6:4 A5:4', 'Bb5:8 F5:4 D5:4',
      'D5:3 Eb5:1 D5:4 G5:6 F5:2', 'Eb5:3 D5:1 C5:4 G5:6 Eb5:2', 'F5:3 G5:1 A5:4 C6:4 Eb5:4', 'D5:8 Bb4:8',
      'G5:6 Bb5:2 Eb6:4 D6:4', 'D6:3 C6:1 Bb5:4 F5:8', 'Eb6:3 D6:1 C6:4 G5:6 Eb5:2', 'F5:3 G5:1 A5:4 C6:8',
      'Bb5:3 A5:1 G5:4 D6:6 Bb5:2', 'G5:3 F5:1 Eb5:4 Bb5:6 G5:2', 'A5:3 Bb5:1 C6:4 F5:4 A5:4', 'Bb5:12 -:4',
    ],
  },
  bass: {
    instrument: 'round',
    bars: [
      ROYAL_BB, ROYAL_EB, 'F2:4 A2:4 C3:4 A2:4', ROYAL_BB,
      'G1:4 Bb1:4 D2:4 Bb1:4', 'C2:4 Eb2:4 G2:4 Eb2:4', ROYAL_F7, ROYAL_HOME,
      ROYAL_EB, ROYAL_BB, 'C2:4 Eb2:4 G2:4 Eb2:4', 'F2:4 A2:4 C3:4 A2:4',
      'G1:4 Bb1:4 D2:4 Bb1:4', ROYAL_EB, ROYAL_F7, ROYAL_HOME,
    ],
  },
  drums: { bars: ['o:4 -:4 s:3 s:1 s:4'] },
}

// ── a bonus room ─────────────────────────────────────────────────────────
// A major, 168. Octave hops and quick runs: grab what you can.
//   A D A E7 | A D E7 A

const BONUS_HOP = 'A4:2 A5:2 E5:2 C#5:2 A4:2 A5:2 E5:2 C#5:2'
const BONUS_A = 'A2:4 E3:4 C#3:4 E3:4'
const BONUS_D = 'D2:4 A2:4 F#2:4 A2:4'
const BONUS_E = 'E2:4 B2:4 G#2:4 B2:4'

const BONUS: TuneSpec = {
  tempo: 168, beatsPerBar: 4, stepsPerBeat: 4, loop: true,
  melody: {
    instrument: 'pluck',
    bars: [
      BONUS_HOP, 'D5:2 D6:2 A5:2 F#5:2 D5:2 F#5:2 A5:4', 'C#6:2 B5:2 A5:2 E5:2 C#5:2 E5:2 A5:2 C#6:2', 'B5:2 G#5:2 E5:2 B4:2 D5:2 E5:2 G#5:4',
      BONUS_HOP, 'F#5:2 A5:2 D6:2 F#6:2 E6:2 D6:2 A5:4', 'G#5:2 B5:2 E6:2 G#6:2 F#6:2 E6:2 D6:2 B5:2', 'A5:4 E5:2 C#5:2 A4:4 -:4',
    ],
  },
  bass: {
    instrument: 'round',
    bars: [BONUS_A, BONUS_D, BONUS_A, BONUS_E, BONUS_A, BONUS_D, BONUS_E, 'A2:4 E2:4 A2:8'],
  },
  drums: { bars: ['k:2 h:2 s:2 h:2 k:2 h:2 s:2 h:1 h:1'] },
}

// ── the hive maze ────────────────────────────────────────────────────────
// G minor, 6/8 at 150 eighths. A light, ticking tune for finding the way:
// a plucked lead turning on itself over a soft rocking bass, ticks on every
// eighth like a clock.
//   Gm Gm Cm D7 | Gm Eb Cm-D Gm | Bb F Gm Cm | Eb Cm D7 Gm

const MAZE_GM = 'G2:6 D3:6'
const MAZE_CM = 'C3:6 G2:6'
const MAZE_D7 = 'D3:6 A2:6'
const MAZE_EB = 'Eb2:6 Bb2:6'

const MAZE: TuneSpec = {
  tempo: 150, beatsPerBar: 6, stepsPerBeat: 2, loop: true,
  melody: {
    instrument: 'pluck',
    bars: [
      'G5:2 D5:2 G5:2 Bb5:2 A5:2 G5:2', 'D6:4 C6:2 Bb5:2 A5:2 G5:2', 'Eb5:2 G5:2 C6:2 Eb6:4 D6:2', 'C6:2 A5:2 F#5:2 D5:6',
      'G5:2 Bb5:2 D6:2 G6:4 F6:2', 'Eb6:2 D6:2 C6:2 Bb5:4 G5:2', 'C6:2 Eb6:2 C6:2 A5:2 F#5:2 A5:2', 'G5:6 -:6',
      'D6:2 F6:2 D6:2 Bb5:2 D6:2 F6:2', 'F6:4 Eb6:2 C6:2 A5:2 F5:2', 'G5:2 Bb5:2 D6:2 Bb5:2 G5:2 D5:2', 'Eb5:2 G5:2 C6:2 Eb6:2 D6:2 C6:2',
      'Bb5:2 G5:2 Eb5:2 G5:2 Bb5:2 Eb6:2', 'C6:4 Bb5:2 G5:4 Eb5:2', 'F#5:2 A5:2 C6:2 D6:2 C6:2 A5:2', 'G5:6 D5:2 G5:4',
    ],
  },
  bass: {
    instrument: 'round',
    level: 0.7,
    bars: [
      MAZE_GM, MAZE_GM, MAZE_CM, MAZE_D7,
      MAZE_GM, MAZE_EB, 'C3:6 D3:6', MAZE_GM,
      'Bb2:6 F2:6', 'F2:6 C3:6', MAZE_GM, MAZE_CM,
      MAZE_EB, MAZE_CM, MAZE_D7, MAZE_GM,
    ],
  },
  drums: { level: 0.6, bars: ['k:2 t:2 t:2 x:2 t:2 t:2'] },
}

// ── the wax moth ─────────────────────────────────────────────────────────
// E minor, 140. A restless bass figure that walks down at the end of every
// bar, a lead that keeps leaning on the leading tone and slipping by half
// steps, toms at the turns.
//   Em Em C B7 | Em Em F B7 | Am Am Em Em | C Am B7 B7

const BOSS_RISE = 'B4:2 E5:2 -:2 F#5:2 G5:2 -:2 F#5:2 D#5:2'
const BOSS_EM = 'E2:2 E2:2 G2:2 E2:2 B2:2 A2:2 G2:2 F#2:2'
const BOSS_C = 'C2:2 C2:2 E2:2 C2:2 G2:2 F#2:2 E2:2 D2:2'
const BOSS_B7 = 'B1:2 B1:2 D#2:2 B1:2 F2:2 F#2:2 A2:2 F#2:2'
const BOSS_AM = 'A1:2 A1:2 C2:2 A1:2 Eb2:2 D2:2 C2:2 B1:2'

const BOSS: TuneSpec = {
  tempo: 140, beatsPerBar: 4, stepsPerBeat: 4, loop: true,
  melody: {
    instrument: 'buzz',
    bars: [
      BOSS_RISE, 'B5:4 Bb5:2 A5:2 G5:4 F#5:4', 'C5:2 E5:2 -:2 F#5:2 G5:2 -:2 B5:2 A5:2', 'D#5:4 F#5:2 A5:2 C6:4 B5:4',
      BOSS_RISE, 'G5:4 F#5:2 G5:2 B5:4 E6:4', 'F5:2 -:2 F5:2 A5:2 C6:4 B5:4', 'A5:4 F#5:4 D#5:4 B4:4',
      'E5:2 A5:2 -:2 B5:2 C6:2 -:2 B5:2 G#5:2', 'E6:4 D#6:2 D6:2 C6:4 B5:4', 'B5:2 E6:2 -:2 F#6:2 G6:2 -:2 F#6:2 D#6:2', 'E6:8 B5:8',
      'C6:2 B5:2 C6:2 E6:2 G6:4 F#6:4', 'E6:2 C6:2 A5:2 E5:2 F5:4 E5:4', 'D#6:2 B5:2 F#5:2 D#5:2 C6:4 B5:4', 'F#5:4 A5:4 B5:8',
    ],
  },
  bass: {
    instrument: 'thump',
    bars: [
      BOSS_EM, BOSS_EM, BOSS_C, BOSS_B7,
      BOSS_EM, BOSS_EM, 'F2:2 F2:2 A2:2 F2:2 C3:2 A2:2 F2:2 E2:2', BOSS_B7,
      BOSS_AM, BOSS_AM, BOSS_EM, BOSS_EM,
      BOSS_C, BOSS_AM, BOSS_B7, BOSS_B7,
    ],
  },
  drums: { bars: ['k:2 h:2 h:2 k:2 s:2 h:2 k:2 h:2', 'k:2 h:2 h:2 k:2 s:2 o:2 o:2 o:2'] },
}

// ── the shop ─────────────────────────────────────────────────────────────
// D major, 96. A slow, easy stroll past the shelves: a phrase that settles
// down, one that leans up, and a turn that comes home.
//   D Bm G A7 | D Bm Em7-A7 D | G D Em A | D Bm G-A7 D

const SHOP_D = 'D3:4 A2:4 F#2:4 A2:4'
const SHOP_BM = 'B2:4 F#2:4 D3:4 F#2:4'
const SHOP_G = 'G2:4 D3:4 B2:4 D3:4'
const SHOP_HOME = 'D3:4 A2:4 D2:8'

const SHOP: TuneSpec = {
  tempo: 96, beatsPerBar: 4, stepsPerBeat: 4, loop: true, swing: 0.15,
  melody: {
    instrument: 'flute',
    bars: [
      'F#5:4 A5:2 F#5:2 E5:4 D5:4', 'B4:4 D5:2 F#5:2 B5:6 -:2', 'G5:4 B5:2 G5:2 D5:4 B4:4', 'C#5:4 E5:2 G5:2 A5:6 -:2',
      'F#5:4 A5:2 D6:2 C#6:4 A5:4', 'B5:4 A5:2 F#5:2 D5:6 -:2', 'E5:2 G5:2 B5:4 A5:2 G5:2 E5:4', 'D5:8 -:8',
      'B5:3 A5:1 G5:4 D5:4 G5:4', 'A5:3 G5:1 F#5:4 D5:4 A4:4', 'G5:3 F#5:1 E5:4 B4:4 E5:4', 'C#5:4 E5:4 A5:6 -:2',
      'D6:4 C#6:2 B5:2 A5:4 F#5:4', 'B5:4 A5:2 F#5:2 D5:4 B4:4', 'G5:4 B5:4 A5:4 C#6:4', 'D6:8 -:8',
    ],
  },
  bass: {
    instrument: 'round',
    bars: [
      SHOP_D, SHOP_BM, SHOP_G, 'A2:4 E3:4 G3:4 E3:4',
      SHOP_D, SHOP_BM, 'E2:4 B2:4 A2:4 C#3:4', SHOP_HOME,
      SHOP_G, SHOP_D, 'E2:4 B2:4 G2:4 B2:4', 'A2:4 E3:4 C#3:4 E3:4',
      SHOP_D, SHOP_BM, 'G2:4 D3:4 A2:4 E3:4', SHOP_HOME,
    ],
  },
  drums: { level: 0.5, bars: ['k:4 x:4 t:4 x:4'] },
}

// ── round clear ──────────────────────────────────────────────────────────
// C major, 168, once. A quick climb, a turn and home: about two seconds.
//   C | F-G | C

const CLEAR: TuneSpec = {
  tempo: 168, beatsPerBar: 2, stepsPerBeat: 4, loop: false,
  melody: { instrument: 'reed', bars: ['C6:1 D6:1 E6:2 C6:1 E6:1 G6:2', 'A6:2 G6:1 F6:1 D6:2 B5:2', 'C6:4 -:4'] },
  bass: { instrument: 'round', bars: ['C3:4 G2:4', 'F2:4 G2:4', 'C2:4 -:4'] },
  drums: { bars: ['k:2 h:2 s:2 h:2', 'k:2 h:2 s:2 s:2', 'k:4 -:4'] },
}

// ── game over ────────────────────────────────────────────────────────────
// A minor, 88, once. A sigh and a slow fall home.
//   Am-F | Dm-E-Am

const GAMEOVER: TuneSpec = {
  tempo: 88, beatsPerBar: 4, stepsPerBeat: 2, loop: false,
  melody: { instrument: 'flute', bars: ['E5:2 F5:1 E5:1 C5:2 A4:2', 'D5:2 B4:1 G#4:1 A4:4'] },
  bass: { instrument: 'round', bars: ['A2:4 F2:4', 'D2:2 E2:2 A1:4'] },
  drums: { bars: ['-:8', '-:4 o:4'] },
}

// ── the ending ───────────────────────────────────────────────────────────
// C major waltz, 152. The tune climbs in leaps of a fourth, each one
// stepping back, then soars; the bass and a light voice play the oom-pah-pah.
// The ending screen lasts nine seconds, so the first eight bars already come
// home to C: the screen closes on a finished phrase, not a question.
//   C G7 C C | F G7 G7 C | C Am F D7 | C G7 G7 C

const ENDING_C = 'C2:2 G2:2 G2:2'
const ENDING_G7 = 'G1:2 D2:2 D2:2'
const ENDING_PAH_C = '-:2 E4:2 G4:2'
const ENDING_PAH_G7 = '-:2 B3:2 F4:2'

const ENDING: TuneSpec = {
  tempo: 152, beatsPerBar: 3, stepsPerBeat: 2, loop: true,
  melody: {
    instrument: 'brass',
    bars: [
      'C5:2 F5:2 E5:2', 'D5:2 G5:2 F5:2', 'E5:2 A5:2 G5:2', 'C6:4 G5:2',
      'A5:2 D6:2 C6:2', 'B5:2 E6:2 D6:2', 'F6:3 E6:1 D6:2', 'C6:4 -:2',
      'E6:4 C6:2', 'A5:3 B5:1 C6:2', 'F6:4 C6:2', 'D6:3 E6:1 F#6:2',
      'G6:4 E6:2', 'D6:3 E6:1 F6:2', 'F6:2 D6:2 B5:2', 'C6:4 -:2',
    ],
  },
  bass: {
    instrument: 'round',
    bars: [
      ENDING_C, ENDING_G7, ENDING_C, ENDING_C,
      'F2:2 C3:2 C3:2', ENDING_G7, ENDING_G7, ENDING_C,
      ENDING_C, 'A1:2 E2:2 E2:2', 'F2:2 C3:2 C3:2', 'D2:2 A2:2 A2:2',
      ENDING_C, ENDING_G7, ENDING_G7, ENDING_C,
    ],
  },
  harmony: {
    instrument: 'pluck',
    level: 0.6,
    bars: [
      ENDING_PAH_C, ENDING_PAH_G7, ENDING_PAH_C, ENDING_PAH_C,
      '-:2 A3:2 C4:2', ENDING_PAH_G7, ENDING_PAH_G7, ENDING_PAH_C,
      ENDING_PAH_C, '-:2 C4:2 E4:2', '-:2 A3:2 C4:2', '-:2 C4:2 F#4:2',
      ENDING_PAH_C, ENDING_PAH_G7, ENDING_PAH_G7, ENDING_PAH_C,
    ],
  },
  drums: { bars: ['k:2 x:2 x:2'] },
}

/** Every tune the game plays, by what it is for. Hurry has none of its own:
 *  it plays the world's tune faster. */
export const TUNE_BOOK: Readonly<Record<TuneId, TuneSpec>> = Object.freeze({
  title: TITLE,
  meadow: MEADOW,
  orchard: ORCHARD,
  honeycomb: HONEYCOMB,
  pond: POND,
  greenhouse: GREENHOUSE,
  'night-garden': NIGHT_GARDEN,
  storm: STORM,
  'royal-chamber': ROYAL_CHAMBER,
  bonus: BONUS,
  maze: MAZE,
  boss: BOSS,
  shop: SHOP,
  clear: CLEAR,
  gameover: GAMEOVER,
  ending: ENDING,
})

/** How often a preview books its next notes: well inside the sequencer's
 *  look-ahead, so no note is late. */
const PREVIEW_TICK_MS = 50
/** A preview plays this long at most, then fades by itself. */
const PREVIEW_SECONDS = 12
/** After the fade begins, how long before the preview lets go of its nodes. */
const PREVIEW_FADE_SECONDS = 0.5

/** Play one tune on `ctx` for a listener choosing a look: it starts at
 *  once, fades by itself after a while, and the returned call fades it
 *  sooner. The caller owns `ctx` and closes it. Its lifetime runs on the
 *  wall clock, never on `ctx.currentTime`: a closed or suspended context's
 *  clock stands still, and the preview must still let go of its timers. */
export function playTunePreview(tune: TuneId, ctx: AudioContext): () => void {
  const music = new MusicSequencer(ctx)
  music.play(compileTune(TUNE_BOOK[tune]))
  music.update()
  let fading: ReturnType<typeof setTimeout> | null = null
  let ended = false
  const finish = (): void => {
    if (ended) return
    ended = true
    clearInterval(timer)
    clearTimeout(cap)
    if (fading !== null) clearTimeout(fading)
    music.dispose()
  }
  const stop = (): void => {
    if (fading !== null || ended) return
    clearTimeout(cap)
    music.stop()
    fading = setTimeout(finish, PREVIEW_FADE_SECONDS * 1000)
  }
  const timer = setInterval(() => {
    if (ctx.state === 'closed') finish()
    else music.update()
  }, PREVIEW_TICK_MS)
  const cap = setTimeout(stop, PREVIEW_SECONDS * 1000)
  return stop
}
