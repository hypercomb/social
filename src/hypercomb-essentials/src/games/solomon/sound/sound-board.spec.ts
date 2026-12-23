// games/solomon/sound/sound-board.spec.ts
//
// The sound board: the older words keep their exact recipes, every Tower
// event has a sound, a boss hit grows with its damage, and the options'
// sliders reach the two channels.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { AudioChannel, GameAudio, NoiseOpts, ToneOpts } from '../../audio.js'
import type { RoomEvent } from '../engine/events.js'
import { BOSS_WORDS, DANGER_WORDS } from '../rooms/room-format.js'
import { musicPlayer, playSound, setVolumes, soundOfEvent, SOUND_RECIPES, VOLUME_MAX, type SoundStep } from './sound-board.js'

/** Every word the board had before the Tower's sounds, in order. */
const OLDER_WORDS = [
  'door-in', 'door-out', 'door-locked', 'push', 'latch', 'read', 'lit', 'complete', 'unlock', 'pull', 'wand', 'seal',
  'settle', 'open', 'claim', 'finale', 'caught', 'crush', 'hush', 'duel', 'strike', 'stagger', 'parry', 'ward', 'ember',
  'bat', 'clang', 'catch', 'conjure', 'dispel', 'deny', 'secret', 'reveal', 'resonate', 'resonateHot', 'crack', 'shatter',
  'jump', 'land', 'fireball', 'pickup', 'key', 'hourglass', 'doorOpen', 'clear', 'kill', 'poof', 'spit', 'spawn', 'death',
  'gameover', 'bell', 'fairy', 'lowLife', 'tick', 'ding', 'descend', 'surface',
]
/** FNV-1a over the older words' recipes as JSON: any change to one of their numbers moves it. */
const OLDER_RECIPES_FNV = 2660597025

const fnv = (text: string): number => {
  let hash = 2166136261
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 16777619) >>> 0
  }
  return hash
}

/** A GameAudio that writes down what it was asked to play. */
class ListeningAudio {
  readonly tones: ToneOpts[] = []
  readonly noises: NoiseOpts[] = []
  readonly ducks: [number, number][] = []
  readonly levels: [AudioChannel, number][] = []
  tone(options: ToneOpts): void { this.tones.push(options) }
  noise(options: NoiseOpts): void { this.noises.push(options) }
  duck(amount: number, seconds: number): void { this.ducks.push([amount, seconds]) }
  level(channel: AudioChannel, value: number): void { this.levels.push([channel, value]) }
  get asAudio(): GameAudio { return this as unknown as GameAudio }
}

const here = dirname(fileURLToPath(import.meta.url))

const TOWER_EVENTS: readonly RoomEvent[] = [
  ...DANGER_WORDS.flatMap(danger => (['warn', 'start', 'end'] as const).map((phase): RoomEvent => ({ type: 'danger', danger, phase, cell: null }))),
  ...BOSS_WORDS.flatMap(boss => (['ember', 'crush', 'drop'] as const).map((verb): RoomEvent => ({ type: 'boss-hit', boss, verb, left: 3 }))),
  ...BOSS_WORDS.map((boss): RoomEvent => ({ type: 'boss-down', boss })),
  { type: 'vault-door', cell: { col: 1, row: 1 } },
  { type: 'sconce', cell: { col: 2, row: 2 } },
  { type: 'ward-used' },
]

const OLDER_EVENTS: readonly RoomEvent[] = [
  { type: 'cast', cell: { col: 1, row: 1 }, made: true }, { type: 'fire', super: false },
  { type: 'pickup', cell: { col: 1, row: 1 }, kind: 'key' }, { type: 'jump' }, { type: 'land', vy: 3 },
  { type: 'kill', cell: { col: 1, row: 1 }, cause: 'fire' as never, kind: 'goblin' }, { type: 'hurt' },
  { type: 'room-won' }, { type: 'game-over' }, { type: 'ward' }, { type: 'parry' }, { type: 'strike' },
]

describe('the older words', () => {
  it('are all still there, first, in their order', () => {
    expect(Object.keys(SOUND_RECIPES).slice(0, OLDER_WORDS.length)).toEqual(OLDER_WORDS)
  })

  it('keep every number they had', () => {
    const recipes = OLDER_WORDS.map(word => [word, SOUND_RECIPES[word as keyof typeof SOUND_RECIPES]])
    expect(fnv(JSON.stringify(recipes))).toBe(OLDER_RECIPES_FNV)
  })

  it('a word with no recipe stays silent', () => {
    const audio = new ListeningAudio()
    playSound(audio.asAudio, 'no-such-sound')
    playSound(audio.asAudio, 'toString')
    expect(audio.tones.length + audio.noises.length + audio.ducks.length).toBe(0)
  })
})

describe('the Tower sounds', () => {
  it('give every Tower event a word with a recipe', () => {
    for (const event of TOWER_EVENTS) {
      const sound = soundOfEvent(event)
      expect(sound, event.type).not.toBeNull()
      expect(Object.hasOwn(SOUND_RECIPES, sound!.word), sound!.word).toBe(true)
    }
  })

  it('name each danger word and phase apart', () => {
    const words = TOWER_EVENTS.filter(event => event.type === 'danger').map(event => soundOfEvent(event)!.word)
    expect(new Set(words).size).toBe(DANGER_WORDS.length * 3)
  })

  it('leave the events the shells already voice to the shells', () => {
    for (const event of OLDER_EVENTS) expect(soundOfEvent(event), event.type).toBeNull()
  })

  it('make a boss hit louder as its damage grows', () => {
    const strength = (verb: 'ember' | 'crush' | 'drop'): number => soundOfEvent({ type: 'boss-hit', boss: 'taproot', verb, left: 1 })!.strength
    expect(strength('ember')).toBeLessThan(strength('crush'))
    expect(strength('crush')).toBeLessThan(strength('drop'))
    const quiet = new ListeningAudio()
    const loud = new ListeningAudio()
    playSound(quiet.asAudio, 'boss-hit', strength('ember'))
    playSound(loud.asAudio, 'boss-hit', strength('drop'))
    expect(loud.tones[0].vol!).toBeGreaterThan(quiet.tones[0].vol!)
  })

  it('play every new word, each kept short and soft', () => {
    for (const word of Object.keys(SOUND_RECIPES).slice(OLDER_WORDS.length)) {
      const audio = new ListeningAudio()
      playSound(audio.asAudio, word, 3)
      expect(audio.tones.length + audio.noises.length, word).toBeGreaterThan(0)
      for (const step of SOUND_RECIPES[word as keyof typeof SOUND_RECIPES] as readonly SoundStep[]) {
        if (step.sound === 'duck') continue
        expect(step.vol ?? 0, word).toBeLessThanOrEqual(0.1)
        expect(step.dur, word).toBeLessThanOrEqual(2)
        expect((step.delay ?? 0) + step.dur, word).toBeLessThanOrEqual(2)
      }
    }
  })

  it('cover the shop, glints, keepsakes, charms, the Vault, a won storey and a landing by name', () => {
    for (const word of ['glint', 'shop-buy', 'shop-short', 'vault-enter', 'vault-leave', 'keepsake', 'set-whole', 'charm', 'room-won', 'landing']) {
      expect(Object.hasOwn(SOUND_RECIPES, word), word).toBe(true)
    }
  })
})

describe('setVolumes', () => {
  it('turns the sliders into the music and effects levels', () => {
    const audio = new ListeningAudio()
    setVolumes(audio.asAudio, { music: 70, effects: 80 })
    expect(audio.levels).toEqual([['music', 70 / VOLUME_MAX], ['effects', 80 / VOLUME_MAX]])
  })

  it("runs on the options' own scale", () => {
    // sound/ may not import hive/, so the two maxima are compared as written.
    const optionsText = readFileSync(join(here, '..', 'hive', 'options-doc.ts'), 'utf8')
    expect(Number(/export const LEVEL_MAX = (\d+)/.exec(optionsText)?.[1])).toBe(VOLUME_MAX)
  })
})

describe('the Tower runtime', () => {
  const runtime = (): string => readFileSync(join(here, '..', 'shell', 'tower-runtime.ts'), 'utf8').replace(/\/\/.*$/gm, '')
  // Only the quoted words handed to .sound(...) count, never a word the file names for another reason.
  const played = (): Set<string> =>
    new Set([...runtime().matchAll(/\.sound\(([^)]*)\)/g)].flatMap(call => [...call[1].matchAll(/'([^']+)'/g)].map(word => word[1])))

  it('plays only words that have a recipe', () => {
    const words = [...played()]
    expect(words.length).toBeGreaterThan(0)
    expect(words.filter(word => !Object.hasOwn(SOUND_RECIPES, word))).toEqual([])
  })

  it('voices its room events through soundOfEvent', () => {
    expect(runtime()).toMatch(/\bsoundOfEvent\(/)
  })

  it('plays every word made for its finds, doors and shop', () => {
    const heard = played()
    const unheard = ['glint', 'shop-buy', 'shop-short', 'vault-enter', 'vault-leave', 'keepsake', 'set-whole', 'charm', 'room-won', 'landing']
      .filter(word => !heard.has(word))
    expect(unheard).toEqual([])
  })
})

describe('musicPlayer', () => {
  it('plays into the music channel, and waits while there is none', () => {
    const asked: AudioChannel[] = []
    const player = musicPlayer({ output: (channel: AudioChannel) => { asked.push(channel); return null } })
    player.play({
      tempo: 100, beatsPerBar: 1, stepsPerBeat: 1, loop: true,
      melody: { instrument: 'reed', bars: ['C5:1'] }, bass: { instrument: 'round', bars: ['C3:1'] }, drums: { bars: ['k:1'] },
    })
    expect(player.playing).toBe(true)
    expect(asked).toEqual(['music'])
    player.stop()
  })
})
