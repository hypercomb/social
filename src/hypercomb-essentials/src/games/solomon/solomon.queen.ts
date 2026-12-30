// games/solomon/solomon.queen.ts
//
// The two words that open Solomon's Kingdom. Both are doors to the one SolomonDrone,
// as the header icon is:
//
//   /solomons-kingdom            — toggle the game overlay
//   /solomons-kingdom on | off   — open / close explicitly
//   /solomons-kingdom design     — open straight into the level designer
//   /solomons-kingdom tower      — open straight to the Tower's foot
//   /solomons-kingdom look       — open the look view: the game's parts, each drawn live
//
//   /solomon …            — the game's first word, kept as it was: on | off | design
//
// Neither word has a light of its own: the game's row in Beehaviors switches
// both (word-enablement.ts reads the drone's `gameWords`), and while the game
// is out each word says so instead of opening.

import { QueenBee, EffectBus } from '@hypercomb/core'
import { GAME_TITLE } from './identity.js'
import type { SolomonDrone } from './solomon.drone.js'

const DRONE_KEY = '@diamondcoreprocessor.com/SolomonDrone'
const SOLOMON_OPTIONS = ['on', 'off', 'design'] as const
const SOLOMONS_KINGDOM_OPTIONS = [...SOLOMON_OPTIONS, 'tower', 'look'] as const

const get = (key: string) => (window as any).ioc?.get?.(key)

const log = (message: string, icon = '✦'): void => {
  EffectBus.emit('activity:log', { message, icon })
}

const complete = (options: readonly string[], args: string): readonly string[] => {
  const typed = args.trim().toLowerCase()
  return options.filter(option => option.startsWith(typed))
}

/** One word's work: open, close, design, climb or look (only where `tower` or
 *  `look` is one of its options), or toggle for anything else. */
async function runGameWord(args: string, options: readonly string[]): Promise<void> {
  const drone = get(DRONE_KEY) as SolomonDrone | undefined
  if (!drone) { log(`${GAME_TITLE} is unavailable`); return }
  // SWITCHED OFF in the Beehaviors roster. This is the one place a
  // dormant behaviour ANSWERS instead of simply not being there: a
  // typed command is a gesture, and swallowing it reads as a broken
  // game. Say where the light lives, once, and stop.
  if (drone.gameDormant) {
    log(`${GAME_TITLE} is switched off — light it in Beehaviors`, '○')
    return
  }
  const typed = args.trim().toLowerCase()

  if (typed === 'on' || typed === 'open') { drone.open(); log(`${GAME_TITLE} — opened`); return }
  if (typed === 'off' || typed === 'close') { drone.close(); log(`${GAME_TITLE} — closed`, '○'); return }
  if (typed === 'design' || typed === 'designer' || typed === 'edit') {
    drone.openDesigner()
    log(`${GAME_TITLE} — designer`); return
  }
  if (typed === 'tower' && options.includes('tower')) {
    drone.openTower()
    log(`${GAME_TITLE} — the Tower`); return
  }
  if (typed === 'look' && options.includes('look')) {
    await drone.openLook()
    log(`${GAME_TITLE} — the look`); return
  }
  const on = drone.toggle()
  log(on ? `${GAME_TITLE} — opened` : `${GAME_TITLE} — closed`, on ? '✦' : '○')
}

export class SolomonsKingdomQueenBee extends QueenBee {
  readonly namespace = 'diamondcoreprocessor.com'
  readonly command = 'solomons-kingdom'
  override description = "Solomon's Kingdom — lay and lift stone to climb the Tower, plus a level designer"
  override descriptionKey = 'slash.solomons-kingdom'
  override options = [...SOLOMONS_KINGDOM_OPTIONS]
  override examples = [{ input: '/solomons-kingdom tower', result: 'Opens the Tower run' }]

  override slashComplete(args: string): readonly string[] {
    return complete(SOLOMONS_KINGDOM_OPTIONS, args)
  }

  protected async execute(args: string): Promise<void> {
    await runGameWord(args, SOLOMONS_KINGDOM_OPTIONS)
  }
}

export class SolomonQueenBee extends QueenBee {
  readonly namespace = 'diamondcoreprocessor.com'
  readonly command = 'solomon'
  override description = "Solomon's Kingdom — clues, shrines, caverns, tile labyrinths and the Tower"
  override descriptionKey = 'slash.solomon'
  override options = [...SOLOMON_OPTIONS]
  override examples = [{ input: '/solomon design', result: 'Opens the level designer' }]

  override slashComplete(args: string): readonly string[] {
    return complete(SOLOMON_OPTIONS, args)
  }

  protected async execute(args: string): Promise<void> {
    await runGameWord(args, SOLOMON_OPTIONS)
  }
}
