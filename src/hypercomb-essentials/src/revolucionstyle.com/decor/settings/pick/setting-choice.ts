// revolucionstyle.com/decor/settings/pick/setting-choice.ts
//
// WHICH ROOM A JOURNAL STANDS IN, KEPT ON ITS OWN TILE.
//
// The choice is the `setting` trait's settings (kit/settings/decor-settings.ts,
// W1-29): read from the tile that fills the word on the journal, and kept
// there as a new document and a commit, so a journal's rooms are in its
// history and undo comes free. Nothing here writes anywhere else, keeps a
// second copy, or reads a store of its own: the one reader and writer of an
// artifact tile's settings does it all.
//
// MAKING THE TILE, ON THE PRESS. The reader never makes a tile ("no tile is
// ever made by keeping"). A journal that has no `setting` tile yet gets one
// when the participant chooses a room: their own press, by the shell's own
// create commit (commands/trait-read.ts `createTile`, the one `create
// setting` runs), in the journal they stand in. Then the room is kept on it.
// Where no tile can be made (no command line to take the create), nothing is
// kept and the reader's own words say why.
//
// WHAT IS REMEMBERED. The room last read or kept for each journal, by its
// route, so the scene can paint the frame in that room's look the moment it
// comes up, before the tile is read again. It is a hint, never the truth:
// the tile is read again each time the scene is made.

import {
  decorSettings, decorSettingsSaying, type DecorSettings, type DecorSettingsKept,
} from '../../kit/settings/decor-settings.js'
import { SETTING_DEFAULT_ROOM, SETTING_RECORD, SETTING_WORD, type SettingSchema } from './setting-word.js'

/** What a keep says, in its key and the values its `{tokens}` take. */
export type SettingSaying = { readonly key: string; readonly params: Record<string, string> } | null

/** What choosing a room came to. */
export interface SettingKept {
  /** Whether a new document was committed to the journal's `setting` tile. */
  readonly kept: boolean
  /** The room the journal stands in now. */
  readonly room: string
  /** Whether the `setting` tile was made on this press. */
  readonly made: boolean
  /** Why it was not kept, in the reader's words; null when there is nothing to say. */
  readonly saying: SettingSaying
}

/** What a choice is read and kept through. Each is the hive's own unless a
 *  spec or a harness hands another. */
export interface SettingChoiceDeps {
  readonly settings?: Pick<DecorSettings, 'read' | 'keep'>
  /** Make a child tile by that name where the participant stands. */
  readonly makeTile?: (name: string) => Promise<boolean>
}

const routeOf = (at: readonly string[]): string => at.join('/')

/** The shell's own create, brought only when a tile is to be made. */
const createInHive = async (name: string): Promise<boolean> =>
  (await import('../../../../commands/trait-read.js')).createTile(name)

/** The room a read or a keep answers: its word, or the daylight desk. */
const roomIn = (props: { readonly room?: unknown }): string =>
  typeof props.room === 'string' && props.room.trim() ? props.room.trim() : SETTING_DEFAULT_ROOM

/**
 * READS AND KEEPS A JOURNAL'S ROOM. One serves every scene. It never throws:
 * a journal whose tile cannot be read stands in the daylight desk.
 */
export class SettingChoice {
  readonly #settings: Pick<DecorSettings, 'read' | 'keep'>
  readonly #makeTile: (name: string) => Promise<boolean>
  readonly #known = new Map<string, string>()
  readonly #listeners = new Set<(at: readonly string[]) => void>()

  constructor(deps: SettingChoiceDeps = {}) {
    this.#settings = deps.settings ?? decorSettings
    this.#makeTile = deps.makeTile ?? createInHive
  }

  /** The room last read or kept for the journal at `at`, if any. */
  known(at: readonly string[]): string | undefined {
    return this.#known.get(routeOf(at))
  }

  /** The room the journal at `at` keeps: its `setting` tile's, or the
   *  daylight desk where it keeps none or cannot be read. */
  async read(at: readonly string[]): Promise<string> {
    let room = SETTING_DEFAULT_ROOM
    try {
      room = roomIn((await this.#settings.read(at, SETTING_RECORD)).props)
    } catch { /* the reader never throws; a stand-in might */ }
    this.#known.set(routeOf(at), room)
    return room
  }

  /** The arrangement the journal at `at` asks of its room: its `setting`
   *  tile's `arrangement` (the daylight desk keeps `composed`, jwize's
   *  composition, and `set-out`, the full desk), '' where it asks none or
   *  the tile cannot be read; the room then opens in its own default. */
  async arrangement(at: readonly string[]): Promise<string> {
    try {
      const asked = ((await this.#settings.read(at, SETTING_RECORD)).props as { readonly arrangement?: unknown }).arrangement
      return typeof asked === 'string' ? asked.trim() : ''
    } catch {
      return ''
    }
  }

  /** Keep `room` as the journal's own, on its `setting` tile, making the tile
   *  first where there is none. Watchers hear the journal when it changed. */
  async keep(at: readonly string[], room: string): Promise<SettingKept> {
    const route = [...at]
    let made = false
    let kept: DecorSettingsKept<SettingSchema> = await this.#keep(route, room)
    if (!kept.kept && kept.why === 'no-tile') {
      made = await this.#makeTile(SETTING_WORD).catch(() => false)
      if (made) kept = await this.#keep(route, room)
    }
    const standing = kept.kept || kept.why === 'unchanged'
    const now = standing ? room : this.known(route) ?? roomIn(kept.props)
    this.#known.set(routeOf(route), now)
    if (kept.kept) for (const listener of [...this.#listeners]) listener(route)
    return { kept: kept.kept, room: now, made, saying: decorSettingsSaying(SETTING_WORD, kept) }
  }

  /** Be told the journal whose room was chosen. Answers the way to stop. */
  watch(listener: (at: readonly string[]) => void): () => void {
    this.#listeners.add(listener)
    return () => { this.#listeners.delete(listener) }
  }

  async #keep(route: readonly string[], room: string): Promise<DecorSettingsKept<SettingSchema>> {
    try {
      return await this.#settings.keep(route, SETTING_RECORD, { room })
    } catch {
      return { kept: false, why: 'failed', refused: [], props: { room: this.known(route) ?? SETTING_DEFAULT_ROOM, arrangement: '', out: '' } }
    }
  }
}

/** The one the scene asks. */
export const settingChoice = new SettingChoice()
