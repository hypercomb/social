// games/solomon/sound/sound-board.ts
//
// Every sound the game makes, as data: a word names a short recipe of tones,
// filtered noise bursts and, for a death, a duck of the master level. Both
// shells play a word through playSound, so a sound changes in one place.
// Steps spaced by index keep their spacing written as index × gap, so each
// number is exactly the one the shells used to compute.

import type { GameAudio, NoiseOpts, ToneOpts } from '../../audio.js'

/** One step of a recipe. `strengthVolume` adds `strength × strengthVolume` to
 *  the step's volume, for the sounds that grow with an impact. */
export type SoundStep =
  | ({ readonly sound: 'tone'; readonly strengthVolume?: number } & Readonly<ToneOpts>)
  | ({ readonly sound: 'noise'; readonly strengthVolume?: number } & Readonly<NoiseOpts>)
  | { readonly sound: 'duck'; readonly amount: number; readonly seconds: number }

const tone = (options: ToneOpts, strengthVolume?: number): SoundStep =>
  strengthVolume === undefined ? { sound: 'tone', ...options } : { sound: 'tone', ...options, strengthVolume }
const noise = (options: NoiseOpts, strengthVolume?: number): SoundStep =>
  strengthVolume === undefined ? { sound: 'noise', ...options } : { sound: 'noise', ...options, strengthVolume }

export const SOUND_RECIPES = {
  // The island, chambers and labyrinth rooms: short blips.
  'door-in': [tone({ freq: 440, endFreq: 880, dur: 0.22, vol: 0.07 })],
  'door-out': [tone({ freq: 660, endFreq: 880, dur: 0.22, vol: 0.07 })],
  'door-locked': [tone({ freq: 220, endFreq: 180, dur: 0.14, vol: 0.05 })],
  push: [tone({ freq: 300, endFreq: 260, dur: 0.08, vol: 0.05 })],
  latch: [tone({ freq: 520, endFreq: 640, dur: 0.12, vol: 0.05 })],
  read: [tone({ freq: 700, endFreq: 700, dur: 0.08, vol: 0.04 })],
  lit: [tone({ freq: 880, endFreq: 1040, dur: 0.14, vol: 0.05 })],
  complete: [tone({ freq: 660, endFreq: 990, dur: 0.3, vol: 0.07 })],
  unlock: [tone({ freq: 500, endFreq: 760, dur: 0.18, vol: 0.06 })],
  pull: [tone({ freq: 340, endFreq: 300, dur: 0.1, vol: 0.05 })],
  wand: [tone({ freq: 600, endFreq: 500, dur: 0.1, vol: 0.05 })],
  seal: [tone({ freq: 400, endFreq: 400, dur: 0.3, vol: 0.06 })],
  settle: [tone({ freq: 460, endFreq: 460, dur: 0.12, vol: 0.05 })],
  open: [tone({ freq: 620, endFreq: 780, dur: 0.16, vol: 0.06 })],
  claim: [tone({ freq: 660, endFreq: 990, dur: 0.24, vol: 0.06 })],
  finale: [tone({ freq: 500, endFreq: 1000, dur: 0.6, vol: 0.08 })],
  caught: [tone({ freq: 180, endFreq: 90, dur: 0.35, vol: 0.08 })],
  crush: [tone({ freq: 240, endFreq: 120, dur: 0.2, vol: 0.07 })],
  hush: [tone({ freq: 220, endFreq: 160, dur: 0.3, vol: 0.05 })],
  duel: [tone({ freq: 500, endFreq: 700, dur: 0.2, vol: 0.06 })],
  strike: [tone({ freq: 700, endFreq: 500, dur: 0.06, vol: 0.05 })],
  stagger: [tone({ freq: 300, endFreq: 200, dur: 0.14, vol: 0.05 })],
  parry: [tone({ freq: 900, endFreq: 700, dur: 0.06, vol: 0.05 })],
  ward: [tone({ freq: 800, endFreq: 1000, dur: 0.1, vol: 0.05 })],
  ember: [tone({ freq: 600, endFreq: 300, dur: 0.2, vol: 0.06 })],
  bat: [tone({ freq: 500, endFreq: 400, dur: 0.06, vol: 0.04 })],
  clang: [tone({ freq: 250, endFreq: 200, dur: 0.08, vol: 0.05 })],
  catch: [tone({ freq: 800, endFreq: 800, dur: 0.05, vol: 0.04 })],

  // The designer's play room: a couple of tones or noise bursts each.
  conjure: [tone({ freq: 220, endFreq: 110, type: 'triangle', dur: 0.09, vol: 0.14 }), noise({ dur: 0.12, vol: 0.06, filter: 'lowpass', freq: 420 })],
  dispel: [tone({ freq: 160, endFreq: 320, type: 'triangle', dur: 0.08, vol: 0.12 }), tone({ freq: 1320, dur: 0.05, vol: 0.05, delay: 0.02 }), tone({ freq: 1760, dur: 0.05, vol: 0.04, delay: 0.05 })],
  deny: [tone({ freq: 110, endFreq: 95, type: 'square', dur: 0.05, vol: 0.05 }), noise({ dur: 0.04, vol: 0.03, filter: 'lowpass', freq: 300 })],
  secret: [
    tone({ freq: 880, dur: 0.09, vol: 0.09, delay: 0 * 0.07 }), tone({ freq: 1174, dur: 0.09, vol: 0.09, delay: 1 * 0.07 }),
    tone({ freq: 1568, dur: 0.09, vol: 0.09, delay: 2 * 0.07 }), tone({ freq: 2093, dur: 0.22, vol: 0.09, delay: 3 * 0.07 }),
    noise({ dur: 0.35, vol: 0.03, filter: 'highpass', freq: 5200 }),
  ],
  reveal: [tone({ freq: 660, dur: 0.06, vol: 0.08 }), tone({ freq: 990, dur: 0.1, vol: 0.08, delay: 0.05 })],
  // The dowsing hum: soft detuned partials, no attack transient, felt more than heard.
  resonate: [tone({ freq: 392, endFreq: 415, type: 'sine', dur: 0.28, vol: 0.045, attack: 0.06 }), tone({ freq: 588, dur: 0.22, vol: 0.03, delay: 0.04, attack: 0.05 })],
  resonateHot: [tone({ freq: 523, endFreq: 554, type: 'sine', dur: 0.3, vol: 0.06, attack: 0.04 }), tone({ freq: 784, dur: 0.26, vol: 0.045, delay: 0.03, attack: 0.04 }), tone({ freq: 1046, dur: 0.18, vol: 0.03, delay: 0.1 })],
  crack: [noise({ dur: 0.06, vol: 0.1, filter: 'highpass', freq: 1200 }), tone({ freq: 130, endFreq: 70, dur: 0.06, vol: 0.06 })],
  shatter: [noise({ dur: 0.2, vol: 0.14, filter: 'bandpass', freq: 500, endFreq: 200, q: 0.8 }), tone({ freq: 120, endFreq: 60, type: 'square', dur: 0.09, vol: 0.05 })],
  jump: [tone({ freq: 300, endFreq: 430, dur: 0.06, vol: 0.1 })],
  land: [tone({ freq: 90, endFreq: 60, dur: 0.08, vol: 0.06 }, 0.08), noise({ dur: 0.07, vol: 0.04, filter: 'lowpass', freq: 260 }, 0.06)],
  fireball: [noise({ dur: 0.15, vol: 0.1, filter: 'highpass', freq: 2000, endFreq: 600 }), tone({ freq: 200, endFreq: 90, dur: 0.14, vol: 0.09 })],
  pickup: [tone({ freq: 880, dur: 0.07, vol: 0.09 }), tone({ freq: 1320, dur: 0.09, vol: 0.08, delay: 0.05 })],
  key: [tone({ freq: 660, dur: 0.08, vol: 0.1 }), tone({ freq: 880, dur: 0.08, vol: 0.1, delay: 0.08 }), tone({ freq: 1100, dur: 0.14, vol: 0.1, delay: 0.16 })],
  hourglass: [
    tone({ freq: 700 + 0 * 160, dur: 0.05, vol: 0.07, delay: 0 * 0.05 }), tone({ freq: 700 + 1 * 160, dur: 0.05, vol: 0.07, delay: 1 * 0.05 }),
    tone({ freq: 700 + 2 * 160, dur: 0.05, vol: 0.07, delay: 2 * 0.05 }), tone({ freq: 700 + 3 * 160, dur: 0.05, vol: 0.07, delay: 3 * 0.05 }),
  ],
  doorOpen: [tone({ freq: 98, dur: 0.8, vol: 0.12, attack: 0.02 }), tone({ freq: 784, dur: 0.3, vol: 0.05, delay: 0.15 }), tone({ freq: 988, dur: 0.35, vol: 0.05, delay: 0.28 }), tone({ freq: 1175, dur: 0.4, vol: 0.05, delay: 0.42 })],
  clear: [
    tone({ freq: 523, dur: 0.16, vol: 0.11, delay: 0 * 0.09 }), tone({ freq: 659, dur: 0.16, vol: 0.11, delay: 1 * 0.09 }),
    tone({ freq: 784, dur: 0.16, vol: 0.11, delay: 2 * 0.09 }), tone({ freq: 1047, dur: 0.16, vol: 0.11, delay: 3 * 0.09 }),
  ],
  kill: [tone({ freq: 260, endFreq: 90, type: 'square', dur: 0.12, vol: 0.09 }), noise({ dur: 0.1, vol: 0.07, filter: 'lowpass', freq: 700 })],
  poof: [noise({ dur: 0.14, vol: 0.05, filter: 'lowpass', freq: 500 })],
  spit: [tone({ freq: 320, endFreq: 180, type: 'sawtooth', dur: 0.09, vol: 0.06 }), noise({ dur: 0.05, vol: 0.04, filter: 'highpass', freq: 1600 })],
  spawn: [tone({ freq: 110, type: 'sawtooth', dur: 0.14, vol: 0.07 }), tone({ freq: 113, type: 'sawtooth', dur: 0.14, vol: 0.06 })],
  death: [tone({ freq: 400, endFreq: 60, type: 'sawtooth', dur: 0.35, vol: 0.13 }), noise({ dur: 0.18, vol: 0.1, filter: 'lowpass', freq: 300, delay: 0.05 }), { sound: 'duck', amount: 0.5, seconds: 1.2 }],
  gameover: [tone({ freq: 196, dur: 0.4, vol: 0.12 }), tone({ freq: 147, dur: 0.7, vol: 0.12, delay: 0.35 })],
  bell: [tone({ freq: 1568, dur: 0.2, vol: 0.08 }), tone({ freq: 2093, dur: 0.24, vol: 0.06, delay: 0.03 })],
  fairy: [
    tone({ freq: 1047 + 0 * 262, dur: 0.07, vol: 0.06, delay: 0 * 0.05 }), tone({ freq: 1047 + 1 * 262, dur: 0.07, vol: 0.06, delay: 1 * 0.05 }),
    tone({ freq: 1047 + 2 * 262, dur: 0.07, vol: 0.06, delay: 2 * 0.05 }),
  ],
  lowLife: [tone({ freq: 440, endFreq: 436, dur: 0.3, vol: 0.1 })],
  tick: [tone({ freq: 1200, type: 'square', dur: 0.018, vol: 0.04 })],
  ding: [tone({ freq: 1047, dur: 0.14, vol: 0.09 })],
  descend: [noise({ dur: 0.35, vol: 0.08, filter: 'lowpass', freq: 900, endFreq: 200 })],
  surface: [noise({ dur: 0.35, vol: 0.07, filter: 'lowpass', freq: 200, endFreq: 900 })],
} satisfies Readonly<Record<string, readonly SoundStep[]>>

export type SoundWord = keyof typeof SOUND_RECIPES

/** Plays the recipe a word names; a word with no recipe is silent. `strength`
 *  scales the steps that grow with an impact (1 = a full landing). */
export function playSound(audio: GameAudio, word: string, strength = 1): void {
  if (!Object.hasOwn(SOUND_RECIPES, word)) return
  for (const step of SOUND_RECIPES[word as SoundWord] as readonly SoundStep[]) {
    if (step.sound === 'duck') { audio.duck(step.amount, step.seconds); continue }
    if (step.sound === 'tone') {
      const { sound: _sound, strengthVolume, ...options } = step
      audio.tone(strengthVolume === undefined ? options : { ...options, vol: (options.vol ?? 0) + strengthVolume * strength })
    } else {
      const { sound: _sound, strengthVolume, ...options } = step
      audio.noise(strengthVolume === undefined ? options : { ...options, vol: (options.vol ?? 0) + strengthVolume * strength })
    }
  }
}
