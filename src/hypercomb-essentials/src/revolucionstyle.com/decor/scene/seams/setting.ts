// revolucionstyle.com/decor/scene/seams/setting.ts
//
// SEAM (CT11): which setting the scene uses. Owner once its stage starts:
// W1-27, then W2-29.
//
// THE ROOM IS THE JOURNAL'S OWN CHOICE (W2-29). A journal stands in one of
// the rooms the decoration registry holds (kit/decor.ts `addSetting`): the
// daylight desk, and any room a module adds. Which one is the journal's
// `setting` trait, kept on the tile that fills it as that tile's settings
// (settings/pick/setting-choice.ts, through the one reader and writer of an
// artifact tile's settings, kit/settings/decor-settings.ts). A journal that
// keeps none, or keeps a word the registry holds no room for, stands in the
// daylight desk, in jwize's composition (D-1, D-27): the header centred, the
// small cigar to its left with its smoke crossing the header, the sheet
// below, the pen in its tray, and every other object waiting in the box at
// the foot of the page until it is reached for.
//
// WHAT THE ROOM CHANGES. Its light, ground and exposure, where each role
// stands (its anchors, and what it sets out), and its LOOK: the frame around
// the stage is painted in the room's look (the base look with its overrides
// laid over it, journal-look `lookWith`), so a dark room stands on its own
// dark ground and not on the daylight one. A room is found only in the
// registry, and staged by settings/pick/setting-rooms.ts; this seam keeps no
// list of rooms or roles.
//
//   look     the look of the room the journal stood in when last read or
//            chosen: the frame is painted in it the moment the scene comes
//            up. Before a journal is read, the daylight look.
//   chosen   the room the journal at a place keeps, read from its tile: what
//            the scene must stand in, so a scene standing in another room is
//            made again.
//   watch    told when a journal's room is chosen, so the scene is made again
//            in the new room. The entry is kept on its tiles (the page, the
//            draft), never in the stage, so nothing written is lost.
//   stage    reads the journal's room, paints the frame in its look, and
//            makes the stage in it.
//
// THE CHOOSER. The room card (settings/pick/setting-pick-decor.ts), pressed,
// says "let me choose the room" on the effect bus; this seam answers it while
// a stage it made is up, with the chooser beside the card
// (settings/pick/setting-chooser.ts). Escape closes the chooser before it
// steps out of the scene. A room chosen is kept on the journal's tile, and
// the scene is told (`watch`).
//
// ONLY A ROOM THE SCENE CAN SHOW AT ONCE IS DEALT (`showable`). Choosing a
// room must change the room the moment it is chosen, and stand every
// artifact in it in that room's look. So beside the room the journal stands
// in, the chooser deals a room only while the scene is made again on a
// choice (something watches), and, for a room whose look is not the base
// look, only while the scene lends each artifact its room's look
// (`DecorScene.look`; seen on the room card as it is made). Otherwise the
// room would be kept and not seen, or seen in another room's ink.

import { EffectBus } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, type DecorArtifact, type DecorRegistry } from '../../kit/decor.js'
import { en as SETTINGS_ENGLISH } from '../../kit/settings/words/words.json'
import { LOOK, type Look } from '../../look/journal-look.js'
import { settingChoice } from '../../settings/pick/setting-choice.js'
import { settingRoom, type SettingRoom } from '../../settings/pick/setting-rooms.js'
import { SETTING_CHOOSE, SETTING_DEFAULT_ROOM, SETTING_KEYS, SETTING_WORD, settingWord } from '../../settings/pick/setting-word.js'
import { DecorStage, type DecorStageResult } from '../../stage/decor-stage.js'
import { journalWord } from '../../../journal/words/journal-words.js'
import { chromeSheet, paintFrame } from '../chrome/chrome-sheet.js'
import { takeEscape } from '../reach/reach-escape.js'
import { sceneService } from '../scene-host.js'

export type SceneStage = DecorStage
export type SceneStageMade = DecorStageResult
export type SceneLook = Look

export interface SceneSetting {
  /** The word of the room the scene last stood in. */
  readonly name: string
  /** The look of that room: what the frame around the stage is painted in,
   *  so the frame and the room are one picture. */
  look(): SceneLook
  /** The room the journal at `at` keeps, by its word: the daylight desk
   *  where it keeps none, or one no registered room answers to. Never rejects. */
  chosen(at: readonly string[]): Promise<string>
  /** Be told when a journal's room is chosen. Answers the way to stop. */
  watch(change: () => void): () => void
  /** Make the stage the artifacts stand on, drawing into the surface. */
  stage(host: HTMLElement, artifacts: readonly DecorArtifact[]): Promise<SceneStageMade>
}

type LineageShape = { explorerSegments?: () => readonly string[] }

/** The journal's mark, beside what is said in the activity log. */
const ICON = 'local_fire_department'

/** Where the scene stands: the journal it is made for. */
const here = (): string[] => [...(sceneService<LineageShape>('@hypercomb.social/Lineage')?.explorerSegments?.() ?? [])]
const registry = (): DecorRegistry | undefined => sceneService<DecorRegistry>(DECOR_REGISTRY_KEY)

/** The room a word names, ready to stage: the registry's, or the daylight desk. */
const roomOf = (word: string): SettingRoom => settingRoom(registry()?.setting(word))

/** Paint the frame in a room's look: its ground and its sheet. The frame was
 *  painted in the look last known; a journal read since may stand elsewhere. */
function paintRoom(host: HTMLElement, look: Look): void {
  paintFrame(host, look)
  const sheet = host.querySelector<HTMLStyleElement>('style[data-journal-sheet="chrome"]')
  if (sheet) sheet.textContent = chromeSheet(look)
}

/** Whether two looks are one: every colour the same. */
const sameLook = (a: Look, b: Look): boolean => (Object.keys(LOOK) as (keyof Look)[]).every(token => a[token] === b[token])

// ── what is up ────────────────────────────────────────────────────────

/** A stage this seam made: where, for which journal, in which room, and
 *  whether the scene lent the room card the room's look as it was made. */
interface Standing {
  readonly host: HTMLElement
  readonly stage: DecorStage
  readonly at: readonly string[]
  readonly room: string
  readonly seen: { lent: boolean }
}

/** The stage this seam made last. */
let standing: Standing | null = null
/** The room the scene last stood in. */
let staged = SETTING_DEFAULT_ROOM
/** The chooser, while it is up, or coming up. */
let chooser: { readonly open: boolean; close(): void } | null = null
let opening = false
let hearing = false
/** How many are told when a room is chosen: the scene, once it is made
 *  again on a choice. */
let watching = 0

/** The room card stands showing the room it is staged in (its one prop), and
 *  is seen being made: whether the scene lends it a look. */
function showing(artifact: DecorArtifact, room: string, seen: { lent: boolean }): DecorArtifact {
  if (artifact.name !== SETTING_WORD) return artifact
  return {
    ...artifact,
    make: (context, props) => {
      seen.lent = !!context.scene?.look
      return artifact.make(context, { ...props, room })
    },
  }
}

/** Whether the scene can stand the journal in a room the moment it is
 *  chosen: it is made again on a choice, and every artifact is painted in
 *  the room's look (the base look needs nobody to lend it). */
const showable = (up: Standing, room: SettingRoom): boolean =>
  room.name === up.room || (watching > 0 && (up.seen.lent || sameLook(room.look, LOOK)))

/** A word of the settings reader's, in the participant's language. */
const settingsWord = (key: string, params: Record<string, string>): string => {
  const said = journalWord(key, params)
  if (said && said !== key) return said
  const english = (SETTINGS_ENGLISH as Record<string, string>)[key] ?? key
  return english.replace(/\{([A-Za-z0-9_]+)\}/g, (all, token: string) => params[token] ?? all)
}

/** What a room is called, in the participant's language. */
function roomLabel(word: string): string {
  const setting = registry()?.setting(word)
  const key = setting?.labelKey
  const said = key ? journalWord(key) : ''
  return said && said !== key ? said : setting?.label ?? word
}

function closeChooser(): void {
  const up = chooser
  chooser = null
  up?.close()
}

/** Keep the room chosen on the journal's tile, and say what came of it. */
async function keepRoom(at: readonly string[], room: string): Promise<void> {
  const kept = await settingChoice.keep(at, room)
  const message = kept.saying
    ? settingsWord(kept.saying.key, kept.saying.params)
    : kept.kept ? settingWord(SETTING_KEYS.chosen, { room: roomLabel(room) }) : ''
  if (message) EffectBus.emit('activity:log', { message, icon: ICON })
}

/** The room card was pressed: bring the rooms out beside it. A second press
 *  while they are coming, or up, brings nothing more. */
async function choose(): Promise<void> {
  const up = standing
  if (!up || !up.host.isConnected || opening || chooser?.open) return
  opening = true
  try {
    const words = registry()?.settings() ?? []
    const rooms = (words.length ? words : [SETTING_DEFAULT_ROOM])
      .map(word => ({ word, room: roomOf(word) }))
      .filter(({ room }) => showable(up, room))
      .map(({ word, room }) => ({ name: word, label: roomLabel(word), look: room.look }))
    const { openSettingChooser } = await import('../../settings/pick/setting-chooser.js')
    if (standing !== up || !up.host.isConnected) return
    const spot = up.stage.spotOf(SETTING_WORD)
    const panel = openSettingChooser({
      host: up.host,
      rooms,
      current: up.room,
      at: spot ? { x: spot.x, y: spot.y, width: spot.width } : null,
      chose: room => {
        closeChooser()
        if (room !== up.room) void keepRoom(up.at, room)
      },
      away: () => closeChooser(),
    })
    const letGo = takeEscape(() => {
      if (!chooser?.open) return false
      closeChooser()
      return true
    })
    chooser = {
      get open() { return panel.open && up.host.isConnected },
      close() { letGo(); panel.close() },
    }
  } finally {
    opening = false
  }
}

/** Answer the room card's press while a stage this seam made is up. Once. */
function hear(): void {
  if (hearing) return
  hearing = true
  void EffectBus.on(SETTING_CHOOSE, () => { void choose() })
}

export const sceneSetting: SceneSetting = {
  get name() { return staged },

  look: () => {
    const known = settingChoice.known(here())
    return known ? roomOf(known).look : LOOK
  },

  chosen: async at => roomOf(await settingChoice.read(at)).name,

  watch: change => {
    watching++
    const stop = settingChoice.watch(() => change())
    let on = true
    return () => {
      if (!on) return
      on = false
      watching--
      stop()
    }
  },

  stage: async (host, artifacts) => {
    closeChooser()
    const at = here()
    const room = roomOf(await settingChoice.read(at))
    paintRoom(host, room.look)
    const setup = await room.setup(await import('@pixi/3d'), artifacts)
    const seen = { lent: false }
    const made = await DecorStage.create(setup, host, artifacts.map(artifact => showing(artifact, room.name, seen)))
    staged = room.name
    if (made.ok) {
      standing = { host, stage: made.stage, at, room: room.name, seen }
      hear()
    }
    return made
  },
}
