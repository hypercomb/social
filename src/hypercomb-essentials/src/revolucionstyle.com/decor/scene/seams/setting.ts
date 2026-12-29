// revolucionstyle.com/decor/scene/seams/setting.ts
//
// SEAM (CT11): which setting the scene uses, and what the scene lends the
// stage it makes there. Owner once its stage starts: W1-27, then W2-29,
// then W3-R20.
//
// THE ROOM IS THE JOURNAL'S OWN CHOICE (W2-29). A journal stands in one of
// the rooms the decoration registry holds (kit/decor.ts `addSetting`): the
// daylight desk, and any room a module adds. Which one is the journal's
// `setting` trait, kept on the tile that fills it as that tile's settings
// (settings/pick/setting-choice.ts, through the one reader and writer of an
// artifact tile's settings, kit/settings/decor-settings.ts). A journal that
// keeps none, or keeps a word the registry holds no room for, stands in the
// daylight desk, in jwize's composition (D-1, D-27 as amended by D-41): the
// header centred, the small cigar to its left with its smoke crossing the
// header, the sheet below, and everything else in its holder or set out.
//
// WHAT THE ROOM CHANGES. Its light, ground and exposure, where each role
// stands (its anchors, and what it sets out), and its LOOK: the frame around
// the stage is painted in the room's look (the base look with its overrides
// laid over it, journal-look `lookWith`), so a dark room stands on its own
// dark ground and not on the daylight one. A room is found only in the
// registry, and staged by settings/pick/setting-rooms.ts; this seam keeps no
// list of rooms or roles.
//
// WHICH ARRANGEMENT (W3-R20). The same `setting` tile may keep which of the
// room's arrangements it is laid in (`arrangement`: the daylight desk keeps
// `composed`, jwize's composition, and `set-out`, the full desk). It is read
// with the room, and `journal spread` (sub-words.ts) asks for it: the full
// desk, or the composition again, kept on the tile like the room. A tile
// whose schema does not take the field yet keeps nothing, and says so.
//
//   look     the look of the room the journal stood in when last read or
//            chosen: the frame is painted in it the moment the scene comes
//            up. Before a journal is read, the daylight look.
//   chosen   the room the journal at a place keeps, read from its tile: what
//            the scene must stand in, so a scene standing in another room is
//            made again.
//   watch    told when a journal's room or arrangement is chosen, so the
//            scene is made again in the new room. The entry is kept on its
//            tiles (the page, the draft), never in the stage, so nothing
//            written is lost.
//   depth    where the scene stands among depths, and what it shows there.
//   decided  a decision set down on the page, told to the entry in progress.
//   stage    reads the journal's room, paints the frame in its look, and
//            makes the stage in it, lending every artifact what only the
//            scene can (below).
//   apart    a small stage of its own in that room's light, for the cigar
//            over the pages (D-54).
//
// DEPTH IS THE TILES (plan 7.6, V9). One press goes one level in: an
// artifact that states a depth (kit/decor.ts `depth`) and asks for it
// (`DecorScene.enter`) is walked into, its own tile, as the hive walks into
// any tile, and the scene stands there showing its depth: its own word shows
// it alone and whole, another's shows that one (the cigar's is its picker,
// the humidor). How deep the scene stands is how many words of the
// registry's end the route (never more than `DECOR_DEPTH_LIMIT`), and the
// room is the tile above them: the entry. Back is the lifecycle's own step
// up (seams/lifecycle.ts `leave`), so one press back is the same view, and
// Escape and the back gesture do the same.
//
// WHAT THE SCENE LENDS (`DecorStageSetup.lend`, kit/scene.ts). Each artifact
// of a stage made here is lent:
//
//   level     how deep the scene stands
//   enter     one press in, as above; false where it states no depth or the
//             scene stands as deep as it goes
//   back      one level back, out of the scene from the level it was
//             entered at
//   draft     THE ENTRY IN PROGRESS: one for the entry (the room's tile),
//             shared by every stage made for it, so what the humidor sets at
//             the cigar's depth is what the cigar in the room shows when it
//             is stepped back to (the cigar follows the chosen vitola and
//             wrapper live). It is read from the entry as it is kept, a
//             decision set down on the page is told to it (`decided`), and
//             the entry's own fields an artifact sets (the cigar, the
//             minutes, the photos, the marks) are kept on the entry.
//   keep      its own props, on its own tile (kit/settings/decor-settings.ts)
//   resource  the content a signature names, from the store
//
// and a seat that asks for its guest (`DecorStageSetup.bring`) is brought
// through the scene's own door, the one every artifact comes through.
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
//
// THE CLIPS AN ENTRY NAMES (D-55; the journal screen's bar, jwize 2026-12-27).
// A video or a voice note is kept by the signature of its record, under the
// place in the smoke it belongs to: a point of the timeline by its id, a
// third, or the whole smoke (journal/entry/journal-document.ts `clips`). The
// entry in progress holds each place's clips under its own word
// (`clipsWord(place)`), read from the entry like every other field, so
// `holds` shows them and a keep of any other word carries them as they are.
//
//   keepsClips  asks the entry to name exactly these clips at a place, and
//               ANSWERS FOR IT: true only once the document that names them
//               is written. Whoever says "Kept." says it on that answer and
//               on nothing else (a keep that fails without a word left a
//               clip shown from memory and gone after a reload). It is a
//               keep of its own, in turn with every other keep of the entry.
//               Where it does not land the word goes back to what the entry
//               says, so nothing is shown that the entry does not name.
//               Nothing is cut to fit: more clips than an entry takes, or
//               one named twice, is refused whole by the entry's own format.
//
//   ON A VISITOR'S DESK the store is the page's memory, and what lasts is
//   the entry's row in the browser's own database (journal/entry/
//   visitor-entries.ts). There the answer waits for that row to be written
//   as well, and is false where it was not.

import { EffectBus } from '@hypercomb/core'
import {
  DECOR_DEPTH_LIMIT, DECOR_POSTED_WORD, DECOR_REGISTRY_KEY, JOURNAL_VIEW,
  type DecorArtifact, type DecorRegistry, type DecorSetting, type DecorValue,
} from '../../kit/decor.js'
import type { DecorDraft } from '../../kit/scene.js'
import { decorSettings, decorSettingsSaying } from '../../kit/settings/decor-settings.js'
import { en as SETTINGS_ENGLISH } from '../../kit/settings/words/words.json'
import { LOOK, type Look } from '../../look/journal-look.js'
import { settingChoice } from '../../settings/pick/setting-choice.js'
import { settingRoom, type SettingRoom } from '../../settings/pick/setting-rooms.js'
import { SETTING_CHOOSE, SETTING_DEFAULT_ROOM, SETTING_KEYS, SETTING_RECORD, SETTING_WORD, settingWord } from '../../settings/pick/setting-word.js'
import {
  DecorStage, type DecorStageBringing, type DecorStageLent, type DecorStageResult,
} from '../../stage/decor-stage.js'
import { JOURNAL_BAND_WORD, JOURNAL_ENTRY_FIELDS, JOURNAL_LIMITS, clipsWord, placeOfClipsWord, type Journal } from '../../../journal/entry/journal-document.js'
import { JOURNAL_STORE_KEY, type JournalStore } from '../../../journal/entry/journal-store.js'
import { RATINGS_DRAFT_PREFIX, markOf, ratingOfDraftWord } from '../../../journal/marks/rating-marks.js'
import { journalWord } from '../../../journal/words/journal-words.js'
import { chromeSheet, paintFrame } from '../chrome/chrome-sheet.js'
import { takeEscape } from '../reach/reach-escape.js'
import { sceneService } from '../scene-host.js'
import { journalDoorRefuses, journalVisitorsDesk } from '../../../journal/door/door-reads.js'
import { openEntries, type OpenEntry } from '../../../journal/entry/entry-open.js'
import { visitorEntries } from '../../../journal/entry/visitor-entries.js'
import { journalSubWordEffect, sceneEnglish, type JournalSubWordAsked } from '../sub-words.js'
import { en as SCENE_ENGLISH } from '../words/words.json'

export type SceneStage = DecorStage
export type SceneStageMade = DecorStageResult
export type SceneLook = Look

/** Where the scene stands among depths, and what it shows there. */
export interface SceneDepth {
  /** Where the scene stands. */
  readonly at: readonly string[]
  /** How many presses in from the room it stands: 0 is the room itself. */
  readonly level: number
  /** The tile that is the room: where it stands, less the depth. The entry. */
  readonly room: readonly string[]
  /** The words shown there: what the tile asks for in the room; at a depth,
   *  the artifact itself alone, or the one its depth names. */
  readonly words: readonly string[]
}

/** What the scene lends a stage made here beside the room. */
export interface SceneStageLent {
  /** Where the stage is made among depths (`depth`). */
  readonly depth: SceneDepth
  /** One level back: out of the scene from the level it was entered at. */
  back(): void
  /** Bring the artifact a seat asks for by its word, through the scene's own
   *  door. Left out, such a seat stays empty. */
  readonly bring?: DecorStageBringing
}

/** A decision set down on the page, as the entry in progress is told it. */
export interface SceneDecision {
  /** The aspect's word: what it is held under. */
  readonly word: string
  /** The answer: a starter value's id where it has one, else its words. */
  readonly value: string
  /** Whether it is the one answer (a naming aspect), else one of several. */
  readonly names: boolean
  /** Chosen, or let go of. */
  readonly chosen: boolean
}

export interface SceneSetting {
  /** The word of the room the scene last stood in. */
  readonly name: string
  /** The look of that room: what the frame around the stage is painted in,
   *  so the frame and the room are one picture. */
  look(): SceneLook
  /** The room the journal at `at` keeps, by its word: the daylight desk
   *  where it keeps none, or one no registered room answers to. Never rejects. */
  chosen(at: readonly string[]): Promise<string>
  /** Be told when a journal's room or arrangement is chosen. Answers the way to stop. */
  watch(change: () => void): () => void
  /** Where the scene stands at `at` among depths, and the words it shows
   *  there, from the words the tile asks for (`words`). Never rejects. */
  depth(registry: DecorRegistry | null, at: readonly string[], words: readonly string[]): Promise<SceneDepth>
  /** The tile a word stands on at `depth`: where its trait tile is a direct
   *  child, so the code and the settings that tile names are the ones shown
   *  (D-38). The depth's own word stands on the depth's tile; any other (the
   *  humidor the cigar's depth shows, a seat's guest) stands in the room. */
  standsAt(depth: SceneDepth, word: string): readonly string[]
  /** Tell the entry in progress at `room` a decision set down on its page. */
  decided(room: readonly string[], decision: SceneDecision): void
  /** Tell the entry in progress at `room` the reach it stands posted at
   *  (null: nowhere), under the draft's `DECOR_POSTED_WORD`. Never kept on
   *  the entry: the host holds whether it is posted. Only the draft of the
   *  entry the scene stands at is told; another's is not made for it. */
  posted(room: readonly string[], posted: string | null): void
  /** Make the stage the artifacts stand on, drawing into the surface. With
   *  `lent`, every artifact is lent the depth, the way in and out, the entry
   *  in progress, keeping, and content by signature; a seat is brought its
   *  guest. */
  stage(host: HTMLElement, artifacts: readonly DecorArtifact[], lent?: SceneStageLent): Promise<SceneStageMade>
  /** A small stage of its own on `host` for a few of the room's artifacts, in
   *  the room's light, with nothing of the room in it: no furniture, no
   *  chooser, no way in or out. What stands on it reads the entry through
   *  `draft` and keeps nothing. Null where it cannot be drawn. */
  apart(host: HTMLElement, depth: SceneDepth, artifacts: readonly DecorArtifact[], draft: DecorDraft): Promise<SceneStage | null>
  /** The scene stands again in a stage it kept while a deeper level was up. */
  again(stage: SceneStage): void
  /** Walk into the level a thing opens, as its own press would. False where
   *  it opens none from here. */
  enters(depth: SceneDepth, word: string): boolean
  /** What the entry in progress at `room` holds beside its words: its marks,
   *  its pictures, the reach it is posted at. */
  holds(room: readonly string[]): ReadonlyMap<string, readonly DecorValue[]>
  /** Take one value out of what the entry holds under a word, and keep that. */
  takesOff(room: readonly string[], word: string, value: DecorValue): void
  /** Hold exactly these under a word of the entry in progress at `room`, and keep that: the one band it wears, or none. */
  sets(room: readonly string[], word: string, values: readonly DecorValue[]): void
  /**
   * The entry is asked to name exactly these clips at a place (a point's id,
   * or the whole smoke's place), by their records' signatures, in this order;
   * none takes the place out of the entry. Answers true only once the
   * document that names them is written (on a visitor's desk: landed in the
   * browser's database); false when it is not, whatever the reason. Never
   * rejects. Meanwhile and after, `holds` shows them under `clipsWord(place)`;
   * where they did not land, it shows what the entry says.
   */
  keepsClips(room: readonly string[], place: string, sigs: readonly string[]): Promise<boolean>
  /** Be told when any of it changes. Answers the way to stop. */
  hears(room: readonly string[], change: () => void): () => void
}

type LineageShape = { explorerSegments?: () => readonly string[]; explorerReplace?: (segments: readonly string[]) => void }
type NavigationShape = { goRaw?: (segments: readonly string[]) => void }
type ViewBeeShape = { holdSurfaceOnce?: (to?: readonly string[]) => void }
type StoreShape = { getResource?: (signature: string) => Promise<Blob | null> }
type EntryStoreShape = Pick<JournalStore, 'read' | 'keep'>
/** An entry as a keep left it: its tile, and the document that tile names now. */
interface EntryStood { readonly room: readonly string[]; readonly sig: string; readonly journal: Journal }

/** The journal's mark, beside what is said in the activity log. */
const ICON = 'local_fire_department'
const LINEAGE = '@hypercomb.social/Lineage'
const STORE = '@hypercomb.social/Store'
/** A content signature. */
const SIGNATURE = /^[0-9a-f]{64}$/
/** The entry's own fields a draft word keeps (journal-document.ts), beside
 *  the marks (`rating:<word>`). Each is the document's field of that name. */
const ENTRY_CIGAR = JOURNAL_ENTRY_FIELDS.cigar
const ENTRY_MINUTES = JOURNAL_ENTRY_FIELDS.minutes
const ENTRY_PHOTOS = JOURNAL_ENTRY_FIELDS.photos
const ENTRY_BAND = JOURNAL_ENTRY_FIELDS.band
/** Its videos and voice notes, by place: each place is a draft word of its own (`clipsWord`). */
const ENTRY_CLIPS = JOURNAL_ENTRY_FIELDS.clips
/** The draft's word for it: never a tile's word. */
const BAND_WORD = JOURNAL_BAND_WORD
/** The entry's own second: what is its alone and no other's (how its burn ran) is drawn from it. */
const ENTRY_WHEN = 'when'
/** How long the entry must stand unchanged before a field is kept on it, so
 *  a keep of the page's words right before it is never written back over. */
const ENTRY_QUIET_MS = 250
/** How many times a field is tried before it is let go. */
const ENTRY_LOOKS = 4
/** How long after a field is set it is kept: a run of sets is one keep. */
const ENTRY_SOON_MS = 120
/** A sub-word's ask older than this is the bus replaying it, not a press. */
const FRESH_MS = 5_000
/** How old the ask that woke the scene may be when this seam first hears it.
 *  The queen brings the journal up for `journal spread`, and the bus hands
 *  the ask to this seam only once the sleeping scene has loaded it: a cold
 *  wake on a dev shell took 6 to 9 seconds at Milestone 2. Only the replay
 *  this seam hears as it first listens, with the journal up, is given it. */
const WOKEN_MS = 30_000
/** The word that asks for the arrangement (sub-words.ts), and what is typed. */
const SPREAD = 'spread'
const SPREAD_COMMAND = `journal ${SPREAD}`
/** The daylight desk's two arrangements (settings/daylight-desk/daylight-desk.ts
 *  `DESK_ARRANGEMENT_NAMES`): the full desk, and jwize's composition. */
const SET_OUT = 'set-out'
const COMPOSED = 'composed'

/** Where the scene stands: the journal it is made for. */
const here = (): string[] => [...(sceneService<LineageShape>(LINEAGE)?.explorerSegments?.() ?? [])]
const registry = (): DecorRegistry | undefined => sceneService<DecorRegistry>(DECOR_REGISTRY_KEY)
const fold = (word: string): string => String(word ?? '').trim().toLowerCase()
const names = (at: readonly string[]): string[] => at.map(segment => String(segment ?? '').trim()).filter(Boolean)
const pause = (ms: number): Promise<void> => new Promise(done => setTimeout(done, ms))

/** The room a word names, ready to stage, in an arrangement: the registry's,
 *  or the daylight desk. */
const roomOf = (word: string, arrangement = ''): SettingRoom => settingRoom(registry()?.setting(word), arrangement)

/** The arrangement the journal at `at` keeps on its `setting` tile, '' for
 *  none. Never rejects. */
async function arrangementAt(at: readonly string[]): Promise<string> {
  try {
    const kept = ((await decorSettings.read(at, SETTING_RECORD)).props as { readonly arrangement?: unknown }).arrangement
    return typeof kept === 'string' ? kept.trim() : ''
  } catch {
    return ''
  }
}

/** Paint the frame in a room's look: its ground and its sheet. The frame was
 *  painted in the look last known; a journal read since may stand elsewhere. */
function paintRoom(host: HTMLElement, look: Look): void {
  paintFrame(host, look)
  const sheet = host.querySelector<HTMLStyleElement>('style[data-journal-sheet="chrome"]')
  if (sheet) sheet.textContent = chromeSheet(look)
}

/** Whether two looks are one: every colour the same. */
const sameLook = (a: Look, b: Look): boolean => (Object.keys(LOOK) as (keyof Look)[]).every(token => a[token] === b[token])

/** A word of the scene's own, in the participant's language; its English
 *  where nobody has the word. */
const sceneWord = (key: keyof typeof SCENE_ENGLISH, params: Record<string, string> = {}): string => {
  const said = journalWord(key, params)
  if (said && said !== key) return said
  return sceneEnglish(SCENE_ENGLISH, key).replace(/\{([A-Za-z0-9_]+)\}/g, (all, token: string) => params[token] ?? all)
}

/** A word of the settings reader's, in the participant's language. */
const settingsWord = (key: string, params: Record<string, string>): string => {
  const said = journalWord(key, params)
  if (said && said !== key) return said
  const english = (SETTINGS_ENGLISH as Record<string, string>)[key] ?? key
  return english.replace(/\{([A-Za-z0-9_]+)\}/g, (all, token: string) => params[token] ?? all)
}

const say = (message: string): void => { if (message) EffectBus.emit('activity:log', { message, icon: ICON }) }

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

/** The stage this seam made last, or the one stood in again. */
let standing: Standing | null = null
/** Every stage this seam made, for as long as its scene keeps it. */
const made = new WeakMap<DecorStage, Standing>()
/** The room the scene last stood in. */
let staged = SETTING_DEFAULT_ROOM
/** The chooser, while it is up, or coming up. */
let chooser: { readonly open: boolean; close(): void } | null = null
let opening = false
let hearing = false
/** How many are told when a room is chosen: the scene, once it is made
 *  again on a choice. */
let watching = 0
/** Who is told when an arrangement is kept here (`journal spread`). */
const arranged = new Set<() => void>()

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
  // A door reads only: a room tried there is not kept.
  if (journalDoorRefuses('setting')) return
  const kept = await settingChoice.keep(at, room)
  const message = kept.saying
    ? settingsWord(kept.saying.key, kept.saying.params)
    : kept.kept ? settingWord(SETTING_KEYS.chosen, { room: roomLabel(room) }) : ''
  say(message)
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

// ── the arrangement asked for (`journal spread`) ──────────────────────

/** The asks of `journal spread` answered, by their `at`: each once. */
const spreadAnswered = new Set<number>()

/** How many words of the registry's end a route: how deep it stands. */
function levelOf(at: readonly string[], known: (word: string) => boolean): number {
  let level = 0
  for (let index = at.length - 1; index >= 0 && level < DECOR_DEPTH_LIMIT; index--) {
    if (!known(fold(at[index]!))) break
    level++
  }
  return level
}

/** Keep `arrangement` on the `setting` tile of the journal at `room`,
 *  making the tile on this ask where there is none and the participant
 *  stands on the journal (the shell's create makes it where they stand). */
async function keepArrangement(room: readonly string[], arrangement: string, standsThere: boolean): Promise<{ kept: boolean; saying: string }> {
  if (journalDoorRefuses('setting')) return { kept: false, saying: '' }
  const keep = () => decorSettings.keep(room, SETTING_RECORD, { arrangement })
  let kept = await keep()
  if (!kept.kept && kept.why === 'no-tile' && standsThere) {
    const made = await import('../../../../commands/trait-read.js').then(({ createTile }) => createTile(SETTING_WORD)).catch(() => false)
    if (made) kept = await keep()
  }
  const saying = decorSettingsSaying(SETTING_WORD, kept)
  return { kept: kept.kept || kept.why === 'unchanged', saying: saying ? settingsWord(saying.key, saying.params) : '' }
}

/** Answer `journal spread`: the full desk where the journal keeps jwize's
 *  composition, the composition where it keeps the full desk; an
 *  arrangement named after the word is that one. Each ask once, and only
 *  while it is fresh: the bus replays the last ask to a late listener.
 *  `woke`: the replay this seam hears as it first listens, which is the ask
 *  that woke the scene when the journal is up. */
async function spread(asked: JournalSubWordAsked | undefined, woke = false): Promise<void> {
  if (!asked || typeof asked.at !== 'number' || spreadAnswered.has(asked.at)) return
  spreadAnswered.add(asked.at)
  const up = woke && sceneService<{ mode?: string }>('@hypercomb.social/ViewMode')?.mode === JOURNAL_VIEW
  if (Math.abs(Date.now() - asked.at) > (up ? WOKEN_MS : FRESH_MS)) return
  try {
    const at = names(Array.isArray(asked.segments) ? asked.segments : here())
    const known = registry()
    const level = levelOf(at, word => !!known?.has(word))
    const room = at.slice(0, at.length - level)
    if (!room.length) { say(sceneWord('journal.scene.spread.root', { command: SPREAD_COMMAND })); return }
    const named = fold(String(asked.rest ?? '').split(/\s+/, 1)[0] ?? '')
    const now = await arrangementAt(room)
    const next = named === SET_OUT || named === COMPOSED ? named : now === SET_OUT ? COMPOSED : SET_OUT
    const kept = await keepArrangement(room, next, level === 0)
    if (!kept.kept) { say(kept.saying || sceneWord('journal.scene.spread.unkept', { command: SPREAD_COMMAND })); return }
    say(sceneWord(next === SET_OUT ? 'journal.scene.spread.out' : 'journal.scene.spread.composed', { command: SPREAD_COMMAND }))
    for (const tell of [...arranged]) tell()
  } catch (error) {
    console.warn('[journal-scene] the arrangement could not be kept:', error)
    say(sceneWord('journal.scene.spread.unkept', { command: SPREAD_COMMAND }))
  }
}
// The bus hands the last ask over before `on` returns: that one is the replay.
// Heard once the scene has woken (this seam is the scene's, never a startup
// bee: the generator lists a module that subscribes bare at its top level).
let spreadReplaying = true
void EffectBus.on<JournalSubWordAsked>(journalSubWordEffect(SPREAD), asked => { void spread(asked, spreadReplaying) })
spreadReplaying = false

// ── depth ─────────────────────────────────────────────────────────────

/** Walk into a tile as the hive's own navigation does, keeping the journal
 *  up through the arrival. False where the hive has no way to walk. */
function walk(to: readonly string[]): boolean {
  const navigation = sceneService<NavigationShape>('@hypercomb.social/Navigation')
  const lineage = sceneService<LineageShape>(LINEAGE)
  if (!navigation?.goRaw && !lineage?.explorerReplace) return false
  // After the press that asked has been answered: the walk takes the stage
  // it was pressed on down.
  queueMicrotask(() => {
    sceneService<ViewBeeShape>('@diamondcoreprocessor.com/ViewBee')?.holdSurfaceOnce?.(to)
    if (navigation?.goRaw) navigation.goRaw([...to])
    else lineage!.explorerReplace!([...to])
  })
  return true
}

/** Where a word stands at a depth (`SceneSetting.standsAt`). */
const standsAt = (depth: SceneDepth, word: string): readonly string[] =>
  depth.level > 0 && fold(word) !== fold(depth.at.at(-1) ?? '') ? depth.room : depth.at

/** One press in for the artifact a word names, from where the stage was
 *  made: into its own tile, where its depth is shown. False where it states
 *  no depth the registry can show, where the scene already stands in its
 *  tile (it is shown at its depth), or the scene stands as deep as it goes. */
function enter(depth: SceneDepth, artifact: DecorArtifact | undefined, word: string): boolean {
  if (depth.level >= DECOR_DEPTH_LIMIT) return false
  if (depth.level > 0 && fold(depth.at.at(-1) ?? '') === fold(word)) return false
  const into = fold(artifact?.depth ?? registry()?.named(word)?.depth ?? '')
  if (!into || !registry()?.has(into)) return false
  return walk([...depth.at, word])
}

// ── the entry in progress ─────────────────────────────────────────────

/** Whether a draft word is one of the entry's own fields the draft keeps. */
const keptWord = (word: string): boolean =>
  word === ENTRY_CIGAR || word === ENTRY_MINUTES || word === ENTRY_PHOTOS || word === BAND_WORD || ratingOfDraftWord(word) !== null
  || placeOfClipsWord(word) !== null

/** The entry's document with the draft's words laid over its own fields;
 *  null where nothing changes. Values a field cannot take leave it out.
 *  A place's clips are laid as they are told, all of them and in their order,
 *  and every other place's are carried as the entry has them: more than an
 *  entry takes is the entry's own format to refuse whole (journal-document.ts
 *  `readClips`), never something cut to fit here. */
function fieldsWith(journal: Readonly<Record<string, unknown>>, values: ReadonlyMap<string, readonly DecorValue[]>): Record<string, unknown> | null {
  const next: Record<string, unknown> = { ...journal }
  const ratings: Record<string, number> = { ...((journal['ratings'] as Record<string, number> | undefined) ?? {}) }
  const clips: Record<string, readonly string[]> = { ...((journal[ENTRY_CLIPS] as Record<string, readonly string[]> | undefined) ?? {}) }
  const set = (field: string, value: unknown): void => {
    if (value === undefined) delete next[field]
    else next[field] = value
  }
  for (const [word, held] of values) {
    const rating = ratingOfDraftWord(word)
    if (rating !== null) {
      const mark = markOf(held)
      if (mark) ratings[rating] = mark
      else delete ratings[rating]
      continue
    }
    const place = placeOfClipsWord(word)
    if (place !== null) {
      const named = held.filter((value): value is string => typeof value === 'string')
      // A place with no clip is not content: it is not spelled.
      if (named.length) clips[place] = named
      else delete clips[place]
      continue
    }
    if (word === ENTRY_CIGAR) {
      const sig = [...held].reverse().find(value => typeof value === 'string' && SIGNATURE.test(value))
      set(ENTRY_CIGAR, sig)
    } else if (word === ENTRY_MINUTES) {
      const minutes = [...held].reverse().find(value => typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= JOURNAL_LIMITS.minutes)
      set(ENTRY_MINUTES, minutes)
    } else if (word === ENTRY_PHOTOS) {
      const photos = held.filter((value): value is string => typeof value === 'string' && SIGNATURE.test(value)).slice(0, JOURNAL_LIMITS.photos)
      set(ENTRY_PHOTOS, photos.length ? photos : undefined)
    } else if (word === BAND_WORD) {
      // The band it wore: the one picture last named, by signature.
      set(ENTRY_BAND, [...held].reverse().find(value => typeof value === 'string' && SIGNATURE.test(value)))
    }
  }
  set('ratings', Object.keys(ratings).length ? ratings : undefined)
  set(ENTRY_CLIPS, Object.keys(clips).length ? clips : undefined)
  const changed = [ENTRY_CIGAR, ENTRY_MINUTES, ENTRY_PHOTOS, ENTRY_CLIPS, ENTRY_BAND, 'ratings'].some(field => JSON.stringify(next[field]) !== JSON.stringify(journal[field]))
  return changed ? next : null
}

/** What an entry's document holds, by draft word: its answers under each
 *  aspect word, each mark under `rating:<word>`, its cigar, minutes, photos
 *  and second under their own names, and each place's clips under
 *  `clips:<place>`, in the order the entry names them. */
function heldOf(journal: Journal): Map<string, DecorValue[]> {
  const held = new Map<string, DecorValue[]>()
  if (journal.when) held.set(ENTRY_WHEN, [journal.when])
  for (const [word, answers] of Object.entries(journal.aspects ?? {})) held.set(word, [...answers])
  for (const [word, mark] of Object.entries(journal.ratings ?? {})) held.set(`${RATINGS_DRAFT_PREFIX}${word}`, [mark])
  if (journal.cigar) held.set(ENTRY_CIGAR, [journal.cigar])
  if (journal.minutes !== undefined) held.set(ENTRY_MINUTES, [journal.minutes])
  if (journal.photos?.length) held.set(ENTRY_PHOTOS, [...journal.photos])
  if (journal.band) held.set(BAND_WORD, [journal.band])
  for (const [place, named] of Object.entries(journal.clips ?? {})) if (named.length) held.set(clipsWord(place), [...named])
  return held
}

/** What the entry at `room` holds, by draft word (`heldOf`). Nothing for a tile that is not an entry. */
async function heldIn(room: readonly string[] | null): Promise<{ held: Map<string, DecorValue[]>; sig: string | null }> {
  const store = sceneService<EntryStoreShape>(JOURNAL_STORE_KEY)
  if (!store || !room?.length) return { held: new Map(), sig: null }
  let read: Awaited<ReturnType<EntryStoreShape['read']>>
  try { read = await store.read(room) } catch { return { held: new Map(), sig: null } }
  if (read.from !== 'journal') return { held: new Map(), sig: null }
  return { held: heldOf(read.journal), sig: typeof read.sig === 'string' ? read.sig : null }
}

/** Keep the draft's own fields on the entry at `room`, once it has stood
 *  unchanged for a moment: never onto an entry read before a keep of its
 *  words landed, which would put the older words back. Answers the entry as
 *  the keep left it: its document written and named by its tile (or saying
 *  all of it already, so nothing was written). Null wherever it was not kept:
 *  a door, no store, an entry that cannot be read, one that could not be
 *  made, one that never stood still, a keep the store did not make. */
async function keepIn(opened: OpenEntry, values: ReadonlyMap<string, readonly DecorValue[]>): Promise<EntryStood | null> {
  if (journalDoorRefuses('keep')) return null
  const store = sceneService<EntryStoreShape>(JOURNAL_STORE_KEY)
  if (!store || !opened.home.length) return null
  let room = opened.entry
  let read: Awaited<ReturnType<EntryStoreShape['read']>> = room ? await store.read(room) : { from: 'none' }
  if (read.from === 'unread') return null
  if (read.from !== 'journal') {
    // The first thing kept makes the entry (D-51); letting go of what was never kept makes none.
    if (![...values.values()].some(held => held.length)) return null
    room = await openEntries.make(opened)
    if (!room) return null
    read = await store.read(room)
  }
  if (!room) return null
  for (let look = 0; look < ENTRY_LOOKS; look++) {
    if (read.from !== 'journal') return null
    await pause(ENTRY_QUIET_MS)
    const now = await store.read(room)
    if (now.from === 'journal' && now.sig === read.sig) {
      const fields = fieldsWith(now.journal as unknown as Record<string, unknown>, values)
      // It says all of it already: nothing is written, and it stands as it was read.
      if (!fields) return { room, sig: now.sig, journal: now.journal }
      const kept = await store.keep(room, { fields: fields as never })
      if (!kept.ok) return null
      openEntries.kept(room)
      return { room, sig: kept.sig, journal: kept.journal }
    }
    read = now
  }
  return null
}

/** Whether two lists hold the same values in the same order. */
const sameValues = (a: readonly unknown[], b: readonly unknown[]): boolean => a.length === b.length && a.every((value, at) => value === b[at])

/**
 * ON A VISITOR'S DESK: whether the entry's row in the browser's own database
 * is written, once every hold that waited or was under way has ended. The
 * store there is the page's memory, so the keep that landed in it is gone
 * with a refresh unless its row is written too.
 *
 * The desk is asked for exactly that (`visitorEntries.landed`: the hold that
 * waits is written now, and every one under way has ended), and then whether
 * the last of them could be written. Nothing is let go to find out. Never
 * rejects.
 */
async function deskLanded(): Promise<boolean> {
  try {
    await visitorEntries.landed()
    return !visitorEntries.failed
  } catch {
    return false
  }
}

/** Whether an entry, as a keep left it, names exactly these clips at a place, in this order; on a visitor's desk, and is written on the device. */
async function namesClips(stood: EntryStood, place: string, sigs: readonly string[]): Promise<boolean> {
  if (!sameValues(stood.journal?.clips?.[place] ?? [], sigs)) return false
  return journalVisitorsDesk() ? deskLanded() : true
}

/** The entry in progress for one room: values under words, read from the
 *  entry and kept on it. One serves every stage made for the room. */
interface EntryDraft extends DecorDraft {
  readonly route: string
  /** Everything it holds, by word. */
  all(): ReadonlyMap<string, readonly DecorValue[]>
  /** Read the entry again: what it holds now, for every word not set here. */
  refresh(): void
  /**
   * Hold exactly these under a word, keep that on the entry now, in turn with
   * every keep asked before it, and answer for it: whether the entry, as the
   * keep left it, is what `lands` asks of it. Where it is not, and nothing
   * asked after it is still on its way, the word goes back to what the entry
   * says. Never rejects.
   */
  keeps(word: string, values: readonly DecorValue[], lands: (stood: EntryStood) => boolean | Promise<boolean>): Promise<boolean>
  stop(): void
}

/** Who is told when what an entry in progress holds changes, by its route. */
const entryHeard = new Set<{ readonly route: string; readonly change: () => void }>()

function entryDraft(room: readonly string[]): EntryDraft {
  const route = [...room]
  const held = new Map<string, DecorValue[]>()
  const listeners = new Set<(word: string) => void>()
  /** The entry's signature as it was last read: null before it is read. */
  let entrySig: string | null = null
  /** Words set here, each with the entry's signature it was set against. A
   *  read of THAT entry never overwrites them (it is older than the set);
   *  once the entry has moved on (the page's keep landed, or anything else
   *  changed it), the entry is what the word is again. Null: set before the
   *  entry was first read, so the first read counts as the one it was set on. */
  const touched = new Map<string, string | null>()
  /** Fields set and not yet kept on the entry. */
  const owed = new Set<string>()
  /** Fields being kept on the entry now: no read overwrites them until it lands. */
  const keepingWords = new Set<string>()
  /** The words the entry held when last read: one it no longer holds is let go. */
  let fromEntry = new Set<string>()
  /** Words a keep is being answered for (`keeps`): what the entry said under each before the first one still on its way, and how many are. */
  const asking = new Map<string, { stood: DecorValue[]; waits: number }>()
  let timer: ReturnType<typeof setTimeout> | null = null
  let keeping: Promise<void> = Promise.resolve()
  let stopped = false

  const told = (word: string): void => {
    for (const one of [...entryHeard]) if (one.route === route.join('/')) one.change()
    for (const listener of [...listeners]) {
      try { listener(word) } catch (error) { console.warn('[journal-scene] a listener to the entry failed:', error) }
    }
  }
  const flush = (): void => {
    timer = null
    if (!owed.size) return
    const opened = openEntries.at(route)
    const words = [...owed]
    const values = new Map(words.map(word => [word, [...(held.get(word) ?? [])]] as const))
    owed.clear()
    for (const word of words) keepingWords.add(word)
    keeping = keeping
      .then(() => keepIn(opened, values))
      .then(() => undefined, error => { console.warn('[journal-scene] the entry could not be kept:', error) })
      // A word a keep is still being answered for (`keeps`) stays as it was set until that is.
      .finally(() => { for (const word of words) if (!asking.has(word)) keepingWords.delete(word) })
  }
  const keeps: EntryDraft['keeps'] = (word, values, lands) => {
    const asked = [...values]
    // What was set before it is kept before it.
    if (timer) { clearTimeout(timer); flush() }
    const one = asking.get(word) ?? { stood: [...(held.get(word) ?? [])], waits: 0 }
    one.waits++
    asking.set(word, one)
    put(word, asked, true)
    // Kept here, and answered for: not by the run of sets (and kept again where the draft already held exactly these, after a keep that did not land).
    owed.delete(word)
    keepingWords.add(word)
    const opened = openEntries.at(route)
    const settled = keeping
      .then(() => keepIn(opened, new Map([[word, asked]])))
      .then(async stood => ({ stood, landed: !!stood && !!(await lands(stood)) }))
      .catch((error): { stood: EntryStood | null; landed: boolean } => {
        console.warn('[journal-scene] the entry could not be kept:', error)
        return { stood: null, landed: false }
      })
      .then(({ stood, landed }) => {
        // Another entry was opened meanwhile (`turned`): the draft is that one's now, and nothing of this is its.
        if (asking.get(word) !== one) return landed
        // What the entry says under the word, as far as this keep found out.
        if (landed) one.stood = asked
        else if (stood?.journal) one.stood = heldOf(stood.journal).get(word) ?? []
        if (--one.waits > 0) return landed
        asking.delete(word)
        keepingWords.delete(word)
        // It did not land, and the word is still as this keep set it: it goes back to what the entry was last known to say, so nothing is shown that the entry does not name.
        if (!landed && !stopped && sameValues(held.get(word) ?? [], asked)) {
          touched.delete(word)
          put(word, one.stood, false)
          // Where the keep never came to see the entry, the word may have been asked before the entry was first read here, and every read since left it as it was set: the entry is read for this one word. Only an entry that IS read says anything: a store that cannot be read just now is not an entry that holds nothing.
          if (!stood) {
            void heldIn(opened.entry).then(({ held: read, sig }) => {
              if (sig === null || stopped || openEntries.at(route) !== opened || guarded(word, sig)) return
              put(word, read.get(word) ?? [], false)
            }).catch(() => undefined)
          }
        }
        return landed
      })
    // Whatever came of it, the keeps asked after it still run.
    keeping = settled.then(() => undefined, () => undefined)
    return settled
  }
  const put = (word: string, values: readonly DecorValue[], byHand: boolean): void => {
    const unique = values.filter((value, at) => values.indexOf(value) === at)
    const before = held.get(word) ?? []
    if (byHand) touched.set(word, entrySig)
    if (before.length === unique.length && before.every((value, at) => value === unique[at])) return
    held.set(word, unique)
    if (byHand && keptWord(word)) {
      owed.add(word)
      if (!timer) timer = setTimeout(flush, ENTRY_SOON_MS)
    }
    told(word)
  }
  /** Whether a read of the entry at `sig` must leave a word as it was set. */
  const guarded = (word: string, sig: string | null): boolean => {
    if (owed.has(word) || keepingWords.has(word)) return true
    if (!touched.has(word)) return false
    const setOn = touched.get(word)
    if (setOn === null) { touched.set(word, sig); return true }
    if (setOn === sig) return true
    touched.delete(word)
    return false
  }
  const refresh = (): void => {
    let opened: OpenEntry
    void openEntries.settle(route).then(() => heldIn((opened = openEntries.at(route)).entry)).then(({ held: read, sig }) => {
      if (stopped || openEntries.at(route) !== opened) return
      for (const [word, values] of read) if (!guarded(word, sig)) put(word, values, false)
      // What the entry held and holds no more (a line taken off the page)
      // is let go, unless it was set here since.
      for (const word of fromEntry) if (!read.has(word) && !guarded(word, sig)) put(word, [], false)
      fromEntry = new Set(read.keys())
      entrySig = sig
    }).catch(() => undefined)
  }
  refresh()
  /** Its second: as it is kept, else the one it was begun, once anything is told of it. */
  const second = (): readonly DecorValue[] => {
    if (held.get(ENTRY_WHEN)?.length || ![...held.values()].some(values => values.length)) return held.get(ENTRY_WHEN) ?? []
    const begun = openEntries.begun(openEntries.at(route))
    return begun ? [begun] : []
  }
  const unhear = openEntries.hears(route, {
    // What was set is kept on the entry it was set on.
    leaving: () => { if (timer) { clearTimeout(timer); flush() } },
    turned: () => {
      const had = [...held.keys()]
      held.clear()
      touched.clear()
      keepingWords.clear()
      asking.clear()
      fromEntry = new Set()
      entrySig = null
      for (const word of had) told(word)
      refresh()
    },
  })

  return {
    route: route.join('/'),
    all: () => new Map([...held, ...(second().length ? [[ENTRY_WHEN, second()] as const] : [])]),
    read: word => [...(word === ENTRY_WHEN ? second() : held.get(word) ?? [])],
    add(word, value) {
      const values = held.get(word) ?? []
      if (!values.includes(value)) put(word, [...values, value], true)
    },
    remove(word, value) {
      const values = held.get(word) ?? []
      if (values.includes(value)) put(word, values.filter(one => one !== value), true)
    },
    set(word, values) { put(word, [...values], true) },
    watch(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    refresh,
    keeps,
    stop() {
      stopped = true
      // What was set is still kept: the participant set it.
      if (timer) { clearTimeout(timer); flush() }
      unhear()
      listeners.clear()
    },
  }
}

/** The entry in progress of the room last stood in. */
let drafting: EntryDraft | null = null

/** The one entry in progress for a room, made the first time it is asked
 *  for; with `fresh`, read from the entry again (a stage made for it). */
function draftOf(room: readonly string[], fresh = false): EntryDraft {
  const route = names(room).join('/')
  if (drafting?.route === route) {
    if (fresh) drafting.refresh()
    return drafting
  }
  drafting?.stop()
  drafting = entryDraft(names(room))
  return drafting
}

/** The content a signature names, from the store. */
const resource = async (signature: string): Promise<Blob | null> => {
  if (typeof signature !== 'string' || !SIGNATURE.test(signature)) return null
  try { return (await sceneService<StoreShape>(STORE)?.getResource?.(signature)) ?? null } catch { return null }
}

/** What the scene lends each artifact of a stage made at `depth`. */
function lending(lent: SceneStageLent, artifacts: readonly DecorArtifact[]): (word: string) => DecorStageLent {
  const { depth } = lent
  const draft = draftOf(depth.room, true)
  return word => {
    const artifact = artifacts.find(one => one.name === word)
    return {
      level: depth.level,
      enter: () => enter(depth, artifact, word),
      back: () => lent.back(),
      draft,
      keep: props => {
        if (!artifact || journalDoorRefuses('keep')) return
        void decorSettings.keep(standsAt(depth, word), artifact, props).then(kept => {
          const saying = decorSettingsSaying(word, kept)
          if (saying) say(settingsWord(saying.key, saying.params))
        }).catch(() => undefined)
      },
      resource,
    }
  }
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
    const told = (): void => change()
    arranged.add(told)
    let on = true
    return () => {
      if (!on) return
      on = false
      watching--
      arranged.delete(told)
      stop()
    }
  },

  depth: async (known, at, words) => {
    const route = names(at)
    const level = levelOf(route, word => !!known?.has(word))
    let shown = [...words]
    const own = fold(route.at(-1) ?? '')
    // A tile that IS a decoration shows itself alone (seams/resolve.ts); one
    // whose depth is another word shows that one.
    if (known && level > 0 && shown.length === 1 && shown[0] === own) {
      try { await known.load([own]) } catch { /* shown as itself */ }
      const into = fold(known.named(own)?.depth ?? '')
      if (into && into !== own && known.has(into)) shown = [into]
    }
    return { at: route, level, room: route.slice(0, route.length - level), words: shown }
  },

  standsAt,

  decided: (room, decision) => {
    const word = fold(decision.word)
    const value = String(decision.value ?? '').trim()
    if (!word || !value) return
    const draft = draftOf(room)
    if (decision.names) {
      draft.set(word, decision.chosen ? [value] : [])
      // A naming aspect's answer names the entry's cigar where it is a
      // cigar's record (the document's `cigar` field, CT5).
      if (!decision.chosen || SIGNATURE.test(value)) draft.set(ENTRY_CIGAR, decision.chosen ? [value] : [])
    } else if (decision.chosen) draft.add(word, value)
    else draft.remove(word, value)
  },

  posted: (room, posted) => {
    const route = names(openEntries.homeOf(room)).join('/')
    if (!route) return
    const draft = drafting?.route === route ? drafting : here().join('/') === route ? draftOf(names(openEntries.homeOf(room))) : null
    draft?.set(DECOR_POSTED_WORD, posted ? [posted] : [])
  },

  stage: async (host, artifacts, lent) => {
    closeChooser()
    // At a depth the room is read where the room is: the entry.
    const at = lent ? [...lent.depth.room] : here()
    const room = roomOf(await settingChoice.read(at), await arrangementAt(at))
    paintRoom(host, room.look)
    const setup = await room.setup(await import('@pixi/3d'), artifacts)
    const seen = { lent: false }
    const result = await DecorStage.create(
      lent ? { ...setup, lend: lending(lent, artifacts), ...(lent.bring ? { bring: lent.bring } : {}) } : setup,
      host,
      artifacts.map(artifact => showing(artifact, room.name, seen)),
    )
    staged = room.name
    if (result.ok) {
      standing = { host, stage: result.stage, at, room: room.name, seen }
      made.set(result.stage, standing)
      hear()
    }
    return result
  },

  apart: async (host, depth, artifacts, draft) => {
    const room = roomOf(await settingChoice.read(depth.room), await arrangementAt(depth.room))
    const setup = await room.setup(await import('@pixi/3d'), artifacts)
    const lent: DecorStageLent = { level: 0, enter: () => false, back: () => {}, draft, keep: () => {}, resource }
    const made = await DecorStage.create({
      ...setup, setting: { ...setup.setting, make: undefined }, framing: 'band', tier: 'mid', lend: () => lent,
    }, host, artifacts)
    return made.ok ? made.stage : null
  },

  again: stage => {
    const known = made.get(stage)
    if (!known) return
    closeChooser()
    standing = known
    staged = known.room
  },

  enters: (depth, word) => enter(depth, undefined, word),

  holds: room => draftOf(room).all(),

  takesOff: (room, word, value) => { if (!journalDoorRefuses('keep')) draftOf(room).remove(word, value) },

  sets: (room, word, values) => { if (!journalDoorRefuses('keep')) draftOf(room).set(word, values) },

  keepsClips: async (room, place, sigs) => {
    try {
      const word = clipsWord(place)
      // A door keeps nothing. A place the entry cannot name, a name that is no clip's, the same clip twice: nothing is asked of the entry, and nothing is dropped to make it fit.
      if (journalDoorRefuses('keep') || placeOfClipsWord(word) !== place) return false
      if (!sigs.every(sig => typeof sig === 'string' && SIGNATURE.test(sig)) || new Set(sigs).size !== sigs.length) return false
      const draft = draftOf(room)
      // And as far as the entry in progress knows it: more clips than an entry takes, or one it names at another place, is not shown for a moment and then taken back. The entry's own format is still what refuses (the store's keep).
      const elsewhere = [...draft.all()].flatMap(([held, values]) => (held !== word && placeOfClipsWord(held) !== null ? values : []))
      if (elsewhere.length + sigs.length > JOURNAL_LIMITS.clips || sigs.some(sig => elsewhere.includes(sig))) return false
      return await draft.keeps(word, sigs, stood => namesClips(stood, place, sigs))
    } catch (error) {
      console.warn('[journal-scene] the entry could not be asked to name its clips:', error)
      return false
    }
  },

  hears: (room, change) => {
    const one = { route: names(room).join('/'), change }
    entryHeard.add(one)
    return () => { entryHeard.delete(one) }
  },
}
