// games/bubble/bubble.queen.ts
//
// /bubble — the Bubblebee game, the same game as its launcher tile.
//
//   /bubble             open the game, or close it when it is open
//   /bubble on | off    open / close explicitly
//   /bubble round <n>   start a one-bee game at round n, from 1 to the run's length (bonus
//                       rooms are not counted). It is the hive's round n when the hive has its
//                       own rounds; past the last round the game opens the last one and says so.
//   /bubble rounds      write the campaign into the hive, one tile per round,
//                       so people can read and edit the rounds; the game plays the hive's rounds.
//                       Again later, it adds only the rounds that are missing: edits are kept.
//
// The launcher tile and this command are two doors to the same BubbleDrone.
// The rounds and the hive code load only when a word asks for them.

import { EffectBus, QueenBee } from '@hypercomb/core'
import type { BubbleDrone } from './bubble.drone.js'
import { BUBBLE_TITLE } from './identity.js'

const get = (key: string) => (window as any).ioc?.get?.(key)

const SUB_WORDS = ['on', 'off', 'round', 'rounds'] as const

export class BubbleQueenBee extends QueenBee {
  readonly namespace = 'diamondcoreprocessor.com'
  readonly command = 'bubble'
  override description = 'Bubblebee — trap garden pests in bubbles and pop them for honey'
  override descriptionKey = 'slash.bubble'
  override options = ['on', 'off', 'round <n>', 'rounds']
  override examples = [
    { input: '/bubble', result: 'Opens Bubblebee, or closes it when it is open' },
    { input: '/bubble round 11', result: 'Starts a one-bee game at round 11' },
    { input: '/bubble rounds', result: 'Writes every round into the hive as tiles people can read and edit' },
  ]

  override slashComplete(args: string): readonly string[] {
    const typed = args.trim().toLowerCase()
    return SUB_WORDS.filter(word => word.startsWith(typed))
  }

  protected async execute(args: string): Promise<void> {
    const drone = get('@diamondcoreprocessor.com/BubbleDrone') as BubbleDrone | undefined
    if (!drone) { this.#log(`${BUBBLE_TITLE} is not loaded here`, '○'); return }
    // SWITCHED OFF in the Beehaviors roster. This is the one place a
    // dormant behaviour ANSWERS instead of simply not being there: a
    // typed command is a gesture, and swallowing it reads as a broken
    // game. Say where the light lives, once, and stop.
    if (drone.gameDormant) {
      this.#log(`${BUBBLE_TITLE} is switched off — light it in Beehaviors`, '○')
      return
    }
    const words = args.trim().toLowerCase()

    if (words === '') {
      const open = drone.toggle()
      this.#log(open ? `${BUBBLE_TITLE} — opened` : `${BUBBLE_TITLE} — closed`, open ? '🫧' : '○')
      return
    }
    if (words === 'on' || words === 'open') {
      drone.open()
      this.#log(`${BUBBLE_TITLE} — opened`)
      return
    }
    if (words === 'off' || words === 'close') {
      drone.close()
      this.#log(`${BUBBLE_TITLE} — closed`, '○')
      return
    }
    if (words === 'rounds') { await this.#writeRounds(); return }
    const round = /^round\s+(\S+)$/.exec(words)
    if (round) { this.#startAt(drone, round[1]); return }
    this.#log(`${BUBBLE_TITLE}: type /bubble, /bubble on, /bubble off, /bubble round 1 or /bubble rounds`, '○')
  }

  /** Open the game straight into round `typed`, as the game numbers them. How
   *  many rounds there are is the game's to say: the hive may hold more or
   *  fewer than the shipped campaign. */
  #startAt(drone: BubbleDrone, typed: string): void {
    const number = Number(typed)
    if (!Number.isSafeInteger(number) || number < 1) {
      this.#log(`${BUBBLE_TITLE}: a round is a whole number from 1 to the run's length — type /bubble round 1`, '○')
      return
    }
    drone.open({ startNumber: number })
    this.#log(`${BUBBLE_TITLE} — starting at round ${number}`)
  }

  /** The campaign into the hive as tiles. Run again, it adds only what is
   *  missing and never writes over a round already there. */
  async #writeRounds(): Promise<void> {
    try {
      const [{ writeRoundTiles }, { ROUND_BRANCH }, { CAMPAIGN }] = await Promise.all([
        import('./hive/round-surface.js'),
        import('./hive/round-tiles.js'),
        import('./rounds/campaign.js'),
      ])
      const written = await writeRoundTiles(CAMPAIGN)
      this.#log(written > 0
        ? `${BUBBLE_TITLE} — ${written} rounds written to /${ROUND_BRANCH}; edit one and the game plays your version`
        : `${BUBBLE_TITLE} — every round is already in /${ROUND_BRANCH}; your edits there are kept`)
    } catch (error) {
      this.#log(`${BUBBLE_TITLE} — the rounds were not written: ${(error as Error)?.message ?? error}`, '○')
    }
  }

  #log(message: string, icon = '🫧'): void {
    EffectBus.emit('activity:log', { message, icon })
  }
}
