// /journal — the journal as a scene.
//
//   /journal         open or close the scene on the tile you stand on
//   /journal new     start a new smoke in the journal you stand in, and open it
//   /journal posts   open the journal for posts: "Collect from phones"
//   /journal wall    the wall: everyone's smokes (answered by the wall's bee)
//   /journal here    make this tile open as a journal scene
//   /journal unmark  take that off this tile
//   /journal off     back to the hexagons
//   /journal spread  lay the desk out in full; again, back in jwize's composition
//   /journal page    the entry as a page, read and written without the room
//                    (answered by the flat journal's own bee)
//
// Each sub-word is a thin emitter (CT9, sub-words.ts): the queen emits
// `journal:<word>` and whatever owns it answers. `new`, `posts`, `here`,
// `unmark` and `off` are answered here; `wall` by the wall's own bee
// (journal/wall/journal-wall.drone.ts); `spread` by the scene's setting seam
// (seams/setting.ts), which keeps the arrangement on the journal's `setting`
// tile, and here the scene is brought up so the desk is seen laid out; at
// the hive's root, where there is no journal and the seam sleeps with the
// scene, the queen says so herself. The line offers every form that is
// answered (`options`).
//
// OPEN FOR POSTS (`journal posts`, W2-17) asks for the pools' "Collect from
// phones" card (`ENTRY_POSTS_WANTED`), as `recipe posts` does: the journal's
// own entry form is handed in there (journal/offer/journal-offer.drone.ts), so
// the card opens a pool a phone posts a smoke to by its code, and brings the
// posts home as entry tiles. It is the wall's own invitation ("journal posts"
// to open your journal for posts). It neither opens nor closes the scene.
// Posts land in the journal stood in, so at the hive's root, where there is
// none, the card is not opened: the participant is told to step into their
// journal first (`journal.scene.posts.first`).
//
// THE MARK OPENS THE TILE (`journal here`, W1-MS1.4). The mark alone made a
// tile able to show the journal, and only the word opened it. `here` also
// makes the journal the tile's default view (commands/view-default.ts), so
// the hive's own opener (view.bee) opens it when the participant walks in or
// loads on it, and on every tile under it that carries the mark (each entry
// is marked as it is made). `unmark` takes that default back where it is the
// journal's, and leaves any other view's default alone. A tile marked before
// this opens by the word until `here` is said on it again: nothing is
// rewritten behind the participant's back. An entry started with
// `journal new` opens on walk-in too: where nothing above it already opens as
// the journal, its own default is written as it is made.
//
// A NEW SMOKE (`journal new`) is answered by listening for `journal:new`, not
// inside `execute`, because the line is not the only way it is asked: the
// wall's empty invitation asks it too, on the bus. The making is the entry
// tile's own (journal/entry/entry-create.ts, through the entry seam,
// seams/entry.ts): one press, one tile, made in the journal stood in, marked,
// titled and opened. The press is answered once and only while it is fresh,
// so the bus replaying an old ask to this listener makes nothing. What could
// not be done is said in words, with the words to type next. The making's
// code is brought when it is first asked for, never at startup: this file is
// loaded with the word (word/journal-word.drone.ts).
//
// THE JOURNAL'S KINDS. A decoration kind nobody has seen arrives OFF on a hive
// that keeps an on-list, and a view whose kind is off hands the surface
// straight back to the hexagons: the only symptom is that the journal never
// opens. So the queen lights the journal's kinds once, as a cohort
// (`seedCohortOn`), on a hive that has an on-list and did not open dark.
//
// The scene shows the decorations the tile asks for (journal-scene.drone.ts).
// What it asks for are traits: the view's own, which are every word the
// decoration registry answers to (seams/traits.ts), and any the tile has been
// given with the `trait` word. A child tile named for a trait fills it.

import { QueenBee, EffectBus, type QueenUsageExample } from '@hypercomb/core'
import type { VisualBeeRegistry } from '../../../commands/visual-bee-registry.js'
import { listDecorations, removeDecorationAndWait, replaceDecoration } from '../../../commands/decoration-manifest.js'
import { clearDefaultView, defaultViewAt, defaultViewWithinAt, writeDefaultView } from '../../../commands/view-default.js'
import { ENTRY_POSTS_WANTED } from '../../../pools/open-entries-forms.js'
import { journalWord } from '../../journal/words/journal-words.js'
import { ENABLEMENT_CHANGED, readGlobalOnKinds, seedCohortOn } from '../../../sharing/behavior-enablement.js'
import { DECOR_REGISTRY_KEY, JOURNAL_COHORT, JOURNAL_KIND, JOURNAL_VIEW, type DecorRegistry } from '../kit/decor.js'
import { sceneService } from './scene-host.js'
import { sceneTraits } from './seams/traits.js'
import { journalSubWordAt, journalSubWord, journalSubWordEffect, sceneEnglish, type JournalSubWordAsked } from './sub-words.js'
import { en as ENGLISH } from './words/words.json'

const HEXAGONS = 'hexagons'
const ICON = 'local_fire_department'
/** The words a participant types to start a new smoke. */
const NEW_SMOKE_COMMAND = `${JOURNAL_VIEW} new`
/** The words a participant types to open their journal for posts. */
const POSTS_COMMAND = `${JOURNAL_VIEW} posts`
/** The words a participant types to lay the desk out, or back. */
const SPREAD_COMMAND = `${JOURNAL_VIEW} spread`

type ViewModeShape = { mode: string; setMode(next: string): void }
type LineageShape = { explorerSegments?: () => readonly string[] }
type SceneWordKey = keyof typeof ENGLISH

/** A text's `{token}`s filled from the params given. */
const fill = (text: string, params?: Record<string, string | number>): string =>
  text.replace(/\{([A-Za-z0-9_]+)\}/g, (token, name: string) => (params && name in params ? String(params[name]) : token))

/** The scene's word for a key, in the language the hive is speaking; its
 *  English where no language service answers (a spec, a page with no hive),
 *  so a participant never reads the key. */
const sceneWord = (key: SceneWordKey, params?: Record<string, string | number>): string => {
  const said = journalWord(key, params)
  return said !== key ? said : fill(sceneEnglish(ENGLISH, key), params)
}

/** Say something in the activity log, under the journal's mark. */
const say = (message: string): void => { EffectBus.emit('activity:log', { message, icon: ICON }) }

/** The worked examples the reference surfaces show, each said in the hive's
 *  language when it is read. */
const EXAMPLES: readonly (readonly [string, SceneWordKey])[] = [
  ['/journal', 'journal.scene.example.toggle'],
  ['/journal new', 'journal.scene.example.new'],
  ['/journal posts', 'journal.scene.example.posts'],
  ['/journal here', 'journal.scene.example.here'],
  ['/journal unmark', 'journal.scene.example.unmark'],
  ['/journal spread', 'journal.scene.example.spread'],
  ['/journal page', 'journal.scene.example.page'],
]

export class JournalQueenBee extends QueenBee {
  readonly namespace = 'revolucionstyle.com'
  readonly command = 'journal'
  // PROTOTYPE STAGE — still being played into shape; concealed until
  // /prototypes opens the workshop shelf.
  override slashPrototype = true
  override descriptionKey = 'slash.journal'
  override description = 'The journal as a scene — its decorations in three dimensions, to turn, draw on and knock the ash from'
  // The forms the line offers: every sub-word something answers.
  override options = ['new', 'posts', 'wall', 'here', 'unmark', 'off', 'spread', 'page']

  constructor() {
    super()
    // Read each time it is asked, so the examples follow the hive's language.
    Object.defineProperty(this, 'examples', {
      configurable: true,
      enumerable: true,
      get: (): readonly QueenUsageExample[] => EXAMPLES.map(([input, key]) => ({ input, result: sceneWord(key) })),
    })
  }

  protected async execute(args: string): Promise<void> {
    const [verb = ''] = args.trim().toLowerCase().split(/\s+/, 1)
    const segments = [...(sceneService<LineageShape>('@hypercomb.social/Lineage')?.explorerSegments?.() ?? [])]

    const word = journalSubWord(verb)
    // At the hive's root there is no journal to lay out, and the seam that
    // keeps the arrangement sleeps with the scene: the queen says so herself,
    // with the words to type, and asks nobody.
    if (word === 'spread' && !segments.length) {
      say(sceneWord('journal.scene.spread.root', { command: SPREAD_COMMAND }))
      return
    }
    // Say which sub-word was asked for, for whatever answers it.
    if (word) {
      const asked: JournalSubWordAsked = { word, segments, rest: args.trim().replace(/^\S+\s*/, ''), at: journalSubWordAt() }
      EffectBus.emit(journalSubWordEffect(word), asked)
    }

    if (word === 'here') {
      await replaceDecoration({
        kind: JOURNAL_KIND,
        appliesTo: segments,
        segments,
        payload: { version: 1 },
        mark: 'persistent',
      })
      // Walked into or loaded on, the tile opens as the journal.
      if (await defaultViewAt(segments) !== JOURNAL_VIEW) await writeDefaultView(segments, JOURNAL_VIEW)
      say(sceneWord('journal.scene.here'))
      return
    }
    if (word === 'unmark') {
      const existing = await listDecorations({ kind: JOURNAL_KIND, segments })
      await Promise.all(existing.map(record => removeDecorationAndWait({ sig: record.sig, segments })))
      // The default the mark brought goes with it; another view's stays.
      const opened = await defaultViewAt(segments) === JOURNAL_VIEW
      if (opened) await clearDefaultView(segments)
      if (existing.length || opened) say(sceneWord('journal.scene.unmark'))
      return
    }
    // Open for posts: the card is its own full-screen dialog, over whatever is up.
    // Posts land in the journal stood in: at the root there is none.
    if (word === 'posts') {
      if (!segments.length) { say(sceneWord('journal.scene.posts.first', { command: POSTS_COMMAND })); return }
      EffectBus.emitTransient(ENTRY_POSTS_WANTED, {})
      return
    }
    // Answered by what listens for them: a new smoke below, the wall and the
    // page by their own bees. None opens or closes the scene as well.
    if (word === 'new' || word === 'wall' || word === 'page') return

    const vm = sceneService<ViewModeShape>('@hypercomb.social/ViewMode')
    if (!vm) return
    if (word === 'off') { vm.setMode(HEXAGONS); return }
    // The arrangement is the setting seam's to keep; the desk is seen laid
    // out only with the scene up, so it is brought up, never put away (the
    // root was answered above). Bringing it up wakes the scene, and with it
    // the seam, which hears the ask that woke it (seams/setting.ts).
    if (word === 'spread') { if (vm.mode !== JOURNAL_VIEW) vm.setMode(JOURNAL_VIEW); return }
    vm.setMode(vm.mode === JOURNAL_VIEW ? HEXAGONS : JOURNAL_VIEW)
  }
}

// ── a new smoke ─────────────────────────────────────────────────────────

/** What each refusal of the making is said as; a press not answered (none,
 *  stale, or answered already) is said as nothing. */
const REFUSED: Readonly<Record<string, SceneWordKey>> = {
  visitor: 'journal.scene.new.refusal.visitor',
  place: 'journal.scene.new.refusal.place',
  hive: 'journal.scene.new.refusal.hive',
  cigar: 'journal.scene.new.refusal.cigar',
  entry: 'journal.scene.new.refusal.entry',
  name: 'journal.scene.new.refusal.name',
  taken: 'journal.scene.new.refusal.taken',
  unread: 'journal.scene.new.refusal.unread',
  store: 'journal.scene.new.refusal.store',
  commit: 'journal.scene.new.refusal.commit',
  unlanded: 'journal.scene.new.refusal.unlanded',
}

/**
 * Answer `journal new`, however it was asked: make the entry tile in the
 * journal stood in and open the scene on it (seams/entry.ts `begin`). At the
 * hive's root there is no journal to start one in, and nothing is made.
 * Never throws.
 */
async function startSmoke(asked: JournalSubWordAsked | undefined): Promise<void> {
  try {
    const [{ sceneEntry }, { readPress }] = await Promise.all([
      import('./seams/entry.js'),
      import('../../journal/entry/entry-create.js'),
    ])
    // A replay of an ask already answered, or one gone stale, says nothing.
    if (readPress(asked) !== 'fresh') return
    const segments = Array.isArray(asked?.segments) ? asked.segments : []
    if (!segments.length) { say(sceneWord('journal.scene.new.root', { command: NEW_SMOKE_COMMAND })); return }
    const made = await sceneEntry.begin({ at: asked!.at, segments })
    if (made.ok) { await opensAsJournal(made.segments); return }
    if (made.refusal === 'press') return
    const key = REFUSED[made.refusal]
    say(key ? sceneWord(key, { command: NEW_SMOKE_COMMAND }) : sceneWord('journal.scene.new.failed', { command: NEW_SMOKE_COMMAND }))
  } catch (error) {
    console.warn('[journal] a new smoke could not be started:', error)
    say(sceneWord('journal.scene.new.failed', { command: NEW_SMOKE_COMMAND }))
  }
}
EffectBus.on<JournalSubWordAsked>(journalSubWordEffect('new'), asked => { void startSmoke(asked) })

/** A new entry opens as the journal when it is walked into or loaded on:
 *  where nothing above it opens so already (the cascade), its own default
 *  is written. A default above it that is another view is left to rule,
 *  and nothing is said when the write fails: the entry is made. */
async function opensAsJournal(segments: readonly string[]): Promise<void> {
  try {
    const within = await defaultViewWithinAt(segments)
    if (within) return
    await writeDefaultView(segments, JOURNAL_VIEW)
  } catch (error) {
    console.warn('[journal] the new entry was not made to open as the journal:', error)
  }
}

// ── the journal's kinds ─────────────────────────────────────────────────

/** A kind nobody has seen is globally off, and a view that is off hands the
 *  surface straight back to the hexagons. Light it once, after the on-list
 *  exists, and never on a hive that opened dark. */
const lightJournalOnce = (): void => {
  if (!readGlobalOnKinds()) return
  seedCohortOn(JOURNAL_COHORT, [JOURNAL_KIND])
}
lightJournalOnce()
EffectBus.on(ENABLEMENT_CHANGED, lightJournalOnce)

/** How the hive knows the view: its word, its mark, and what it asks for.
 *  The word's own bee registers this and the queen (word/journal-word.drone.ts):
 *  a word is wired by the behaviour it belongs to, never by itself. */
export const JOURNAL_QUEEN_KEY = '@revolucionstyle.com/JournalQueenBee'

export const journalView: Parameters<VisualBeeRegistry['register']>[0] = {
  view: JOURNAL_VIEW,
  slashCommand: '/journal',
  iconName: ICON,
  toggleIcon: ICON,
  behavior: 'render',
  decorationKind: JOURNAL_KIND,
  labelKey: 'view.journal',
  descriptionKey: 'view.journal.description',
  queenKey: JOURNAL_QUEEN_KEY,
  // What the scene asks for: every word the decoration registry answers to,
  // read each time it is asked, so an artifact registered later is asked for
  // too. Each has the view's own version, so a tile with no children still
  // shows them; a child of that name replaces it.
  get traits() {
    return sceneTraits.of(sceneService<DecorRegistry>(DECOR_REGISTRY_KEY))
  },
  // Nothing to author first: the scene is drawn from the tile's traits.
  attachable: true,
  scope: 'node',
  pheromones: ['platform:desktop', 'platform:mobile'],
  // What a published door whose root opens as the journal must bring for its
  // first view, besides the view arbiter and this queen (sharing/
  // arrival-derive.ts): the journal's word, the registry, every artifact's
  // bee and the trait provider the scene reads through. The same keys as the
  // lifecycle seam's `arrival` (seams/lifecycle.ts): the word's bee may not
  // import that seam, so they are stated here. Never the scene's own key, nor
  // any sleeping bee's: a key named anywhere keeps that bee awake. Every
  // artifact of Wave 2 is named (W2-17), the box, the drawer and the tray of
  // Wave 3 (W3-R20), and the rooms' bees: the room the journal opens in is
  // part of its first view.
  arrival: [
    '@revolucionstyle.com/JournalWordDrone',
    '@revolucionstyle.com/DecorRegistryDrone',
    '@revolucionstyle.com/CigarDecorDrone',
    '@revolucionstyle.com/ScrollDecorDrone',
    '@revolucionstyle.com/SealDecorDrone',
    '@revolucionstyle.com/HeaderDecorDrone',
    '@revolucionstyle.com/PenDecorDrone',
    '@revolucionstyle.com/AshtrayDecorDrone',
    '@revolucionstyle.com/BoxDecorDrone',
    '@revolucionstyle.com/BrandDecorDrone',
    '@revolucionstyle.com/CutterDecorDrone',
    '@revolucionstyle.com/DrawerDecorDrone',
    '@revolucionstyle.com/FlavourWheelDecorDrone',
    '@revolucionstyle.com/GlassDecorDrone',
    '@revolucionstyle.com/HumidorDecorDrone',
    '@revolucionstyle.com/LighterDecorDrone',
    '@revolucionstyle.com/MomentDecorDrone',
    '@revolucionstyle.com/PhotoDecorDrone',
    '@revolucionstyle.com/RatingsDecorDrone',
    '@revolucionstyle.com/SheafDecorDrone',
    '@revolucionstyle.com/StampDecorDrone',
    '@revolucionstyle.com/TimepieceDecorDrone',
    '@revolucionstyle.com/TrayDecorDrone',
    '@revolucionstyle.com/DaylightDeskSettingDrone',
    '@revolucionstyle.com/HumidorRoomSettingDrone',
    '@revolucionstyle.com/TerraceSettingDrone',
    '@revolucionstyle.com/SettingPickDrone',
    '@diamondcoreprocessor.com/TraitQueenBee',
  ],
}
