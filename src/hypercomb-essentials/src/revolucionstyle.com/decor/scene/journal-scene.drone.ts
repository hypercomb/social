// revolucionstyle.com/decor/scene/journal-scene.drone.ts
//
// THE JOURNAL, AS A SCENE — the `journal` view.
//
// A journal tile opens as a three-dimensional scene of its decorations. This
// bee is only the order things happen in: every part of the scene is a seam
// beside it (seams/, CT11 in documentation/cigar-journal-master-plan.md),
// and a later package changes a part by rewriting its seam, never this file.
//
//   resolve    which decorations the tile asks for, and bringing them
//   traits     the words the view asks for: whatever the registry answers to
//   setting    the stage they stand on, in the room it is lit as
//   chrome     the frame around the stage, the header and the way out
//   layout     where each artifact stands; narrow, the same at phone width
//   writing    the box a page is written in
//   choices    the decisions an aspect offers when set down on a page
//   draft      the words each artifact holds, kept on its own tile
//   entry      the tile the scene is made for
//   pages      the journal at phone width: page, icons, list, community
//   lifecycle  entering, the ways out, and going back
//   reach      other routes to what a press does
//   post-press the stamp's press
//
// IT SLEEPS until the view is entered (`renders`): the hive loads it when the
// view mode becomes the journal or a tile opens as one, then pulses it once.
// The journal's word and the view the hive lists are wired at startup by
// their own bee (journal-word.drone.ts), the registry by its own
// (kit/registry.drone.ts), and each artifact offers itself from its own.
//
// THE ROOM is the setting's (seams/setting.ts): the daylight desk, in
// jwize's composition, and the frame is painted in that room's look. Every
// artifact is found by its word and the role it states, through the
// registry; nothing here switches on a word.
//
// DEPTH IS THE TILES (plan 7.6, W3-R20). A press that steps in walks into
// the artifact's own tile, and the scene stands there showing its depth
// alone (seams/setting.ts `depth`); back is the lifecycle's own step up.
// The stage is lent what only the scene can lend (the level, the way in and
// out, the entry in progress, keeping, content by signature) and is brought
// a seat's guest through the scene's own door (seams/setting.ts `stage`).
// The entry stands where the room is: the stamp's press posts the entry
// however deep it was pressed.
//
// THE PEN IS SET DOWN BY ITS SECOND PRESS. The tool that opened the box,
// asking to write while the box is open, or by the press that put it down,
// is set down and the box stays shut. A box the sheet opened has no tool: a
// pen pressed over it is taken up, as a first press is.
//
// NEVER TRAPS, AND NEVER A DEAD END. Until the registry's bee has offered
// anything the scene waits, framed, and says quietly why. When the tile asks
// for nothing the registry knows, or the scene cannot be drawn, the frame
// shows its designed card (seams/chrome.ts `state`): what is missing or what
// failed, a way to try again where that can help, and the way back to the
// hexagons. A context the stage loses for good (it has let go of itself by
// then) goes straight back to the hexagons and says so.
//
// THE VIEW IS UP WHENEVER THE FRAME IS: loading, waiting, showing a card or
// the scene, the hive is told the view is active (`view:active`), so its own
// stage and chrome are put away behind the frame and Back (the phone's
// button, the right-click) leaves the journal rather than walking the hive
// under it. One surface giving way to the next keeps it up; only leaving
// lets it go.

import { Drone } from '@hypercomb/core'
import { sceneChoices, type SceneChoice, type SceneChoicesPanel } from './seams/choices.js'
import { sceneChrome, type SceneEmpty, type SceneWayOut } from './seams/chrome.js'
import { sceneDraft, type SceneDraft } from './seams/draft.js'
import { sceneEntry } from './seams/entry.js'
import { sceneLayout, type SceneArrangement, type SceneRoom, type SceneSpot } from './seams/layout.js'
import { sceneLifecycle } from './seams/lifecycle.js'
import { sceneNarrow } from './seams/narrow.js'
import { scenePages, type ScenePagesChoice, type ScenePagesThing, type ScenePagesView } from './seams/pages.js'
import { scenePostPress } from './seams/post-press.js'
import { sceneReach } from './seams/reach.js'
import { sceneResolve, type SceneRegistry } from './seams/resolve.js'
import { sceneSetting, type SceneDepth, type SceneStage, type SceneStageMade } from './seams/setting.js'
import { sceneTraits } from './seams/traits.js'
import { sceneWriting, type SceneWritingAid, type SceneWritingDesk } from './seams/writing.js'

/** The journal's mark, beside what the scene says in the activity log. */
const ICON = 'local_fire_department'
/** What is shown while the registry offers nothing yet. A shown scene's key
 *  always holds a line break, so this one is never mistaken for one. */
const WAITING = 'waiting'

/** How long the scene waits for the registry before it says why it waits:
 *  a bee that is only a moment late is never reported. */
const WAIT_SAID_MS = 2_000

/** An aspect, as the scene writes its answers. */
type SceneAspect = NonNullable<NonNullable<ReturnType<SceneRegistry['named']>>['aspect']>

/** How many levels wait under the one that is up: each keeps a renderer. */
const KEPT_LEVELS = 2

/** A level kept whole while a deeper one is up, so going back to it is only
 *  uncovering it (jwize 2026-12-23: "when you click back it should never
 *  reload just show the previous screen instantly"). */
interface KeptLevel {
  readonly route: string
  readonly shown: string
  readonly host: HTMLElement
  readonly stage: SceneStage
  readonly depth: SceneDepth
  readonly draft: SceneDraft
  readonly desk: SceneWritingDesk | null
  readonly pages: ScenePagesView
  readonly spots: ReadonlyMap<string, SceneSpot>
  readonly unpress: (() => void) | null
  /** What held the keys as it was covered. */
  readonly focused: Element | null
}

export class JournalSceneDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'
  override genotype = 'presentation'
  override description =
    'Journal scene — shows the decorations a journal tile asks for, in three dimensions; Escape returns to the hexagons.'
  /** The views it draws: loaded when one is entered, never before. */
  readonly renders: readonly string[] = ['journal']

  /** The decoration registry, once its bee has registered it. */
  #registry: SceneRegistry | null = null
  /** The words the view asked for when the registry was last listened to. */
  #heard = ''
  #host: HTMLElement | null = null
  /** The frame of a level still being made: taken away at once if it is
   *  walked back from before it is. */
  #coming: HTMLElement | null = null
  #stage: SceneStage | null = null
  /** What is on the stage now, so a reconcile that changes nothing leaves a
   *  live scene alone. */
  #shown = ''
  #bound = false
  #active = false
  /** A reconcile bails after any wait once a newer one has started. */
  #gen = 0
  #unbind: (() => void) | null = null
  #unwatch: (() => void) | null = null
  #unopened: (() => void) | null = null
  #resizer: ResizeObserver | null = null
  /** Where each artifact was put, so a writing box can be laid over one. */
  readonly #spots = new Map<string, SceneSpot>()
  /** The words on every page, and where each is kept. */
  #draft = sceneDraft.make()
  /** The levels waiting under the one that is up, the outermost first. */
  #kept: KeptLevel[] = []
  /** The page a naming picker last set its name down on, as its first line. */
  #named: string | null = null
  /** The box a page is written in, while a scene is up. */
  #desk: SceneWritingDesk | null = null
  /** The journal at phone width, while it is laid over the room (D-47). */
  #pages: ScenePagesView | null = null
  /** The decisions an aspect is offering, while they are up. */
  #deciding: SceneChoicesPanel | null = null
  /** The point of the smoke's timeline the picker that is up writes under, by its id; null: the whole smoke (journal/timeline). */
  #point: string | null = null
  /** The scene's first read of its words; nothing is written before it. */
  #reading: Promise<void> = Promise.resolve()
  /** Closes the routes the reach seam opened for the scene. */
  #release: (() => void) | null = null
  /** Takes the row of the wall the post press laid in the room away. */
  #unrow: (() => void) | null = null
  /** Says why the scene is waiting, if it still is after a moment. */
  #waitSaid: ReturnType<typeof setTimeout> | null = null
  /** Where the scene stands among depths, while a scene is up. */
  #depth: SceneDepth | null = null
  /** The tool (the pen) that opened the box now open, if a tool did: only
   *  its own second press sets it down. A box the sheet opened has none. */
  #writer: string | null = null
  /** The tool that had the box open as a press on the surface began: the
   *  box the press put down as it began is not opened again by that tool. */
  #pressedWriter: string | null = null
  /** Stops listening to the surface's presses. */
  #unpress: (() => void) | null = null
  /** Stops hearing how the entry stands. */
  #unposted: (() => void) | null = null
  /** Whether the journal's wall is up over the room (journal/wall,
   *  `journal-wall:covers`): the room's frame then stands hidden and inert
   *  under it, so no sliver of it shows past the wall's edge and nothing in
   *  it takes the keys (W3-12 F2, owed 3). */
  #covered = false

  constructor() {
    super()
    // The registry's own bee (kit/registry.drone.ts) may load after this one.
    sceneResolve.registry(registry => {
      if (this.#registry) return
      this.#registry = registry
      if (this.#bound) { this.#listen(registry); this.#change() }
    })
  }

  protected override heartbeat = async (): Promise<void> => {
    if (!this.#bound) {
      // The wall's word (`covered`, journal/wall/wall-mount.ts) covers the
      // frame up now, and every frame is covered again as it is adopted
      // (`#host = host`): one still being made when the word came is never
      // left as it was.
      this.#unbind = sceneLifecycle.bind({
        change: this.#change,
        escape: this.#escape,
        covered: covered => { this.#covered = covered; this.#cover(this.#host) },
        lies: () => !!this.#deciding || !!this.#pages?.near,
      })
      this.#unwatch = sceneEntry.watch(this.#change)
      // A trait given or a child made while the scene is up changes the scene.
      this.onEffect('decorations:changed', this.#change)
      // How the entry stands, each time it is told, is told to the entry in
      // progress: the page wears the stamp's wax while it is posted.
      this.#unposted = scenePostPress.told((entry, posted) => sceneSetting.posted(entry, posted))
      if (this.#registry) this.#listen(this.#registry)
      this.#bound = true
    }
    await this.#reconcile()
  }

  protected override dispose(): void {
    this.#unposted?.()
    this.#unposted = null
    this.#unbind?.()
    this.#unbind = null
    this.#unwatch?.()
    this.#unwatch = null
    this.#registry?.removeEventListener('change', this.#registryChange)
    this.#teardown()
  }

  readonly #change = (): void => { void this.#reconcile() }

  #listen(registry: SceneRegistry): void {
    this.#heard = sceneTraits.of(registry).join('\n')
    registry.addEventListener('change', this.#registryChange)
  }

  /** The registry says `change` when a word comes to it, and again when an
   *  artifact on offer is brought. Only a new word can change what the scene
   *  shows; an artifact brought for a word already heard is the scene's own
   *  asking (`bring`, in `#reconcile`) coming back. */
  readonly #registryChange = (): void => {
    const heard = sceneTraits.of(this.#registry).join('\n')
    if (heard === this.#heard) return
    this.#heard = heard
    this.#change()
  }

  /** Escape in the journal: while deciding it closes the decisions, while
   *  writing it puts the pen down; the next one goes back a level, and never
   *  out to the hive's own tiles (the frame's way out is that act). */
  readonly #escape = (): void => {
    if (this.#deciding) this.#undecide()
    else if (this.#desk?.open) this.#desk.blur()
    // Walked on already, and the next level not up yet: the step back is that
    // level's, never a change of view on the one being left.
    else if (this.#depth?.at.join('/') === sceneEntry.at().join('/') && this.#pages?.back()) return
    else sceneLifecycle.back()
  }

  async #reconcile(): Promise<void> {
    const gen = ++this.#gen
    if (!sceneLifecycle.open()) { this.#teardown(); return }
    // Until the registry's bee is here and something is on offer in it, what
    // there is to show is not known yet: the scene waits rather than give up
    // for a bee that is only late. The registry's arrival, and each word
    // offered to it, reconcile again.
    if (!sceneTraits.of(this.#registry).length) { this.#wait(); return }

    const segments = sceneEntry.at()
    // Back at a level kept under this one: it is uncovered now, before
    // anything is read. What the tile asks for is read all the same, below.
    this.#uncover(segments)
    const registry = this.#registry
    // What the tile asks for, and at a depth (one of its artifacts' own
    // tiles, walked into by a press) what that depth shows.
    const depth = await sceneSetting.depth(registry, segments, await sceneResolve.words(registry, segments))
    const words = [...depth.words]
    if (gen !== this.#gen || !sceneLifecycle.open()) return
    // WHERE is part of what is shown: every ordinary tile asks for the same
    // decorations, so the words alone would keep one tile's page up over
    // another tile.
    const shown = `${segments.join('/')}\n${words.join(' ')}`
    if (this.#host && this.#shown === shown) return
    // One surface gives way to the next: the view stays up across it. A level
    // deeper lies over this one, which waits for the way back.
    if (!this.#keepUnder(segments)) this.#teardown(false)
    // How the entry stands is said before a stage is made for it, so a stamp
    // made on it never reads the standing kept for another entry: the stage
    // waits below until it has been told. At a depth the entry is the room.
    await sceneEntry.settled(depth.room)
    if (gen !== this.#gen) return
    const standing = scenePostPress.stand(sceneEntry.opened(depth.room))

    // The frame is up at once, in the room's look, saying it is loading
    // (after a moment), with the way out already on it. From now the view is
    // up, so the hive is put away behind the frame and Back leaves it.
    const host = sceneChrome.frame(sceneSetting.look(), this.#wayOut())
    this.#coming?.remove()
    this.#coming = host
    this.#cover(host)
    this.#setActive(true)
    if (!words.length) { this.#coming = null; this.#cannot(host, shown, 'nothing', depth.room); return }

    let made: SceneStageMade
    try {
      // What is on offer is brought first; one that cannot be brought is
      // left out. Superseded meanwhile, the newer reconcile makes the stage.
      // The entry's standing is told meanwhile, and before the stage is made.
      // Each word is brought where it stands (seams/setting.ts `standsAt`):
      // at a depth that shows another artifact (the humidor at the cigar's
      // tile), that one stands in the room, where its own tile and the code
      // it names are, never under the depth's tile.
      const hostAt = words.length ? sceneSetting.standsAt(depth, words[0]!) : segments
      const [artifacts] = await Promise.all([sceneResolve.bring(registry, words, hostAt), standing])
      made = gen === this.#gen && sceneLifecycle.open()
        ? await sceneSetting.stage(host, artifacts, {
          depth,
          // Back one level is the lifecycle's own step: out of the scene
          // from the level it was entered at.
          back: () => sceneLifecycle.back(),
          // A seat that asks for its guest is brought it through the same
          // door as every artifact: the tile's own code, else the package's.
          bring: async word => (await sceneResolve.bring(registry, [word], sceneSetting.standsAt(depth, word)))[0] ?? null,
        })
        : { ok: false, reason: 'renderer' }
    } catch (error) {
      console.warn('[journal-scene] the scene could not be made:', error)
      made = { ok: false, reason: 'renderer' }
    }
    if (gen !== this.#gen || !sceneLifecycle.open()) {
      if (made.ok) made.stage.dispose()
      host.remove()
      // Superseded, the newer reconcile owns the view; otherwise nothing
      // stands any more, so the view is not up either.
      if (gen === this.#gen && !this.#host) this.#setActive(false)
      return
    }
    this.#coming = null
    if (!made.ok || !made.stage.count) {
      if (made.ok) made.stage.dispose()
      this.#cannot(host, shown, made.ok || made.reason === 'renderer' ? 'renderer' : 'webgl', depth.room)
      return
    }

    const stage = made.stage
    this.#host = host
    // The wall may have gone up or down while the stage was being made.
    this.#cover(host)
    this.#stage = stage
    this.#shown = shown
    this.#depth = depth
    // A context lost for good: the stage has let go of itself and everything
    // it made; the scene goes back to the hexagons and says so.
    stage.onLost = () => {
      if (this.#stage !== stage) {
        // Lost while it waited: it is made afresh if it is gone back to.
        const waiting = this.#kept.find(level => level.stage === stage)
        this.#kept = this.#kept.filter(level => level !== waiting)
        if (waiting) this.#letGo(waiting)
        return
      }
      this.#stage = null
      this.#teardown()
      sceneLifecycle.giveUp(sceneChrome.empty('renderer'))
    }
    this.#draft.stand(segments)
    this.#hearOpened(depth.room)
    sceneChrome.dress(host, segments, this.#wayOut())
    this.#head(host, depth)
    this.#desk = sceneWriting.desk({
      host,
      stage,
      spot: name => this.#spots.get(name),
      written: name => this.#draft.written(name),
      keep: (name, text) => this.#draft.keep(name, text),
      aids: onto => this.#aids(stage, onto),
    })
    this.#layout()
    this.#unpress = this.#hearPresses(host)
    stage.onAsk = (name, ask) => {
      if (scenePostPress.pressed(name, ask)) return
      // The tool that opened the box (the pen), pressed again while the box
      // is open, or by the press that put it down: it is set down, and the
      // box stays shut. Any other press to write (the pen taken up over a
      // box the sheet opened) is a first press.
      if (ask === 'write' && !stage.page(name) && name === (this.#desk?.open ? this.#writer : this.#pressedWriter)) {
        this.#pressedWriter = null
        this.#writer = null
        this.#desk?.blur()
        stage.carried?.(name, false)
        return
      }
      if (ask === 'write') void this.#reading.then(() => { if (this.#stage === stage) this.#write(name) })
      // A pressed aspect goes to the page as if it had been carried there;
      // a thing whose depth is one (the cigar's is its picker) offers it.
      else if (ask === 'use') void this.#use(name)
    }
    stage.onDrop = (carried, onto, at) => { void this.#setDown(carried, onto, at) }
    this.#read(stage)
    this.#follow(host)
    this.#routes()
    this.#setActive(true)
  }

  /** Another entry opened here, or the new one made: the stamp stands on it,
   *  and the page reads it. */
  #hearOpened(room: readonly string[]): void {
    this.#unopened?.()
    const stamp = (): void => { void scenePostPress.stand(sceneEntry.opened(room)) }
    this.#unopened = sceneEntry.hears(room, {
      made: stamp,
      turned: () => {
        stamp()
        const stage = this.#stage
        if (stage && this.#depth?.level === 0) this.#read(stage)
      },
    })
  }

  /** Read the words the entry holds, and hand each page what is new to it. */
  #read(stage: SceneStage): void {
    const draft = this.#draft
    const before = new Map(stage.names.map(name => [name, draft.written(name)] as const))
    this.#reading = draft.read({
      names: () => stage.names,
      page: name => !!stage.page(name),
      // The read is for as long as THIS stage stands. Never the generation:
      // a reconcile that finds this very scene already shown returns having
      // bumped it, and the read would hand the page nothing (W3-16 round 1:
      // the blank scroll). A scene that gives way tears this stage down.
      current: () => this.#stage === stage,
      hand: (name, text) => {
        if (before.get(name) === text) return
        if (this.#desk?.holding !== name) stage.write(name, text, sceneWriting.invitation())
        this.#pages?.changed()
      },
    }).catch(() => undefined)
  }

  /** Lay the level out again whenever its surface changes size. */
  #follow(host: HTMLElement): void {
    this.#resizer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { this.#layout(); this.#routes() }) : null
    this.#resizer?.observe(host)
  }

  /** The room's own routes: the keys and touch over its things, and the pile
   *  of a posted entry's cigar. Under the pages none of it is seen, so none
   *  of it is offered, to a hand or to a screen reader. */
  #routes(): void {
    const host = this.#host, stage = this.#stage
    if (!host || !stage) return
    if (this.#pages) {
      this.#release?.()
      this.#release = null
      this.#unrow?.()
      this.#unrow = null
      return
    }
    this.#release ??= sceneReach.offer({ host, stage })
    // Once the entry is posted, its cigar's pile from the wall lies in the
    // room: the room itself, never a depth shown alone.
    if (this.#depth?.level === 0) this.#unrow ??= scenePostPress.offer(host, sceneSetting.look())
  }

  // ── the levels kept under the one that is up ────────────────────────

  /** A level deeper than the one up is about to be shown: the one up waits
   *  under it, whole. False where there is nothing to keep, or the way leads
   *  elsewhere. Only a level seen as pages is kept: the desk is remade, since
   *  what was done deeper may change what stands on it. */
  #keepUnder(segments: readonly string[]): boolean {
    const host = this.#host, stage = this.#stage, pages = this.#pages, depth = this.#depth
    if (!host || !stage || !pages || !depth) return false
    const at = depth.at
    if (segments.length <= at.length || !at.every((segment, index) => segments[index] === segment)) return false
    // The pen is put down and a picker closed; what was being written is kept.
    pages.rest()
    this.#desk?.blur()
    this.#undecide()
    this.#resizer?.disconnect()
    this.#resizer = null
    const focused = host.contains(document.activeElement) ? document.activeElement : null
    this.#kept.push({
      route: at.join('/'), shown: this.#shown, host, stage, depth, draft: this.#draft,
      desk: this.#desk, pages, spots: new Map(this.#spots), unpress: this.#unpress, focused,
    })
    while (this.#kept.length > KEPT_LEVELS) this.#letGo(this.#kept.shift()!)
    stage.rest?.(true)
    // It stays in the page, under the next: its scroll and its drawing hold.
    this.#hide(host, true)
    this.#host = null
    this.#stage = null
    this.#pages = null
    this.#desk = null
    this.#depth = null
    this.#unpress = null
    this.#writer = null
    this.#named = null
    this.#spots.clear()
    this.#shown = ''
    this.#draft = sceneDraft.make()
    return true
  }

  /** Standing at a kept level again: it is uncovered at once, whole, and the
   *  one over it taken down. Kept levels the way no longer leads back to are
   *  let go of. */
  #uncover(segments: readonly string[]): void {
    if (!this.#kept.length) return
    const at = segments.join('/')
    const level = this.#kept.find(one => one.route === at)
    const waiting = this.#kept.filter(one => one !== level && at.startsWith(`${one.route}/`) )
    for (const one of this.#kept) if (one !== level && !waiting.includes(one)) this.#letGo(one)
    this.#kept = waiting
    if (!level) return
    this.#teardown(false)
    this.#host = level.host
    this.#stage = level.stage
    this.#depth = level.depth
    this.#pages = level.pages
    this.#desk = level.desk
    this.#draft = level.draft
    this.#unpress = level.unpress
    this.#shown = level.shown
    for (const [name, spot] of level.spots) this.#spots.set(name, spot)
    sceneSetting.again(level.stage)
    this.#cover(level.host)
    if (level.focused instanceof HTMLElement && !this.#covered) level.focused.focus({ preventScroll: true })
    // What was done deeper is told to the entry: the page follows it now, and
    // again if its words are found to have changed.
    level.pages.changed()
    void scenePostPress.stand(sceneEntry.opened(level.depth.room))
    this.#hearOpened(level.depth.room)
    this.#read(level.stage)
    this.#follow(level.host)
    this.#setActive(true)
  }

  /** Take a kept level down for good. */
  #letGo(level: KeptLevel): void {
    level.desk?.drop()
    level.pages.drop()
    level.unpress?.()
    level.draft.clear()
    level.stage.dispose()
    level.host.remove()
  }

  /** Head a thing's own level with the word its icon wears, not its tile's name. */
  #head(host: HTMLElement, depth: SceneDepth): void {
    const word = depth.level > 0 && scenePages.wanted(host) ? depth.at.at(-1)?.trim().toLowerCase() : undefined
    const artifact = word ? this.#registry?.named(word) : undefined
    const header = sceneChrome.header(host)
    if (artifact && header) header.textContent = scenePages.said(artifact.shortKey ?? artifact.labelKey, artifact.label)
  }

  /** Open the box on `name`, remembering the tool that opened it, if a tool
   *  did. A box already open stays as it is, and so does who opened it. */
  #write(name: string, opening?: string): void {
    // At phone width the page is written on in the pages' own box, in large type.
    if (this.#pages) { this.#named = null; this.#pages.edit(opening); return }
    const desk = this.#desk
    if (!desk || desk.open) return
    // A sheet whose words are the name a picker just set down as its first
    // line, and nothing else, is carried on, not run into: the pen comes in
    // on a fresh line under the name. Once only: what is written after is the
    // participant's, as it is.
    const named = this.#named === name
    this.#named = null
    const words = named && opening === undefined ? this.#draft.written(name) ?? '' : ''
    if (words.trim() && !words.includes('\n')) opening = `${words}\n`
    desk.write(name, opening)
    if (desk.open) this.#writer = this.#stage?.page(name) ? null : name
  }

  /** Which tool had the box open as each press on the surface began. Read
   *  as the press begins (before the box loses its focus to it), and let go
   *  once the stage has answered it. */
  #hearPresses(host: HTMLElement): () => void {
    const began = (): void => { this.#pressedWriter = this.#desk?.open ? this.#writer : null }
    const ended = (): void => { this.#pressedWriter = null }
    host.addEventListener('pointerdown', began, true)
    host.addEventListener('pointerup', ended)
    host.addEventListener('pointercancel', ended)
    return () => {
      host.removeEventListener('pointerdown', began, true)
      host.removeEventListener('pointerup', ended)
      host.removeEventListener('pointercancel', ended)
      this.#pressedWriter = null
      this.#writer = null
    }
  }

  /** The room's frame under the wall, or out from under it. */
  #cover(host: HTMLElement | null): void {
    if (host) this.#hide(host, this.#covered)
  }

  #hide(host: HTMLElement, hidden: boolean): void {
    host.inert = hidden
    host.style.visibility = hidden ? 'hidden' : ''
  }

  /** The way out the frame offers: none at the root of a published door
   *  whose root opens as the journal (there is nothing behind it). Deeper
   *  than the level the scene was entered at it steps one level up, and says
   *  where to (W3-12 owed 1: the stamp's level, on touch). */
  #wayOut(): SceneWayOut | undefined {
    if (!sceneLifecycle.closable()) return undefined
    return Object.assign(() => sceneLifecycle.leave(), { to: sceneLifecycle.stepsTo() })
  }

  /** Nothing on offer in the registry yet: the frame stands, saying it is
   *  loading, and after a moment the scene says quietly why it waits. The
   *  registry's next word reconciles again. */
  #wait(): void {
    if (this.#host && this.#shown === WAITING) return
    this.#teardown(false)
    const host = sceneChrome.frame(sceneSetting.look(), this.#wayOut())
    this.#host = host
    this.#cover(host)
    this.#shown = WAITING
    // The waiting frame is the view, up: the hive is put away behind it, and
    // Back (the phone's button, the right-click) leaves it.
    this.#setActive(true)
    this.#waitSaid = setTimeout(() => {
      this.#waitSaid = null
      if (this.#host === host) this.emitEffect('activity:log', { message: sceneTraits.waiting(), icon: ICON })
    }, WAIT_SAID_MS)
  }

  /** The scene cannot be shown on this surface: the frame's designed card
   *  says why, offers to try again where that can help, and the way back to
   *  the hexagons. The surface stays until the scene is left or tried again. */
  #cannot(host: HTMLElement, shown: string, why: SceneEmpty, entry: readonly string[]): void {
    this.#host = host
    // The wall may have gone up or down while the stage was being tried.
    this.#cover(host)
    this.#shown = shown
    // The card is the view, up, for as long as it stands: the hive stays put
    // away behind it, and Back leaves it as the card's own way back does.
    this.#setActive(true)
    // Out to where the scene was asked from; at a door's root, where there is
    // nothing behind the journal, back to the hexagons as it always went.
    const leave = (): void => {
      if (sceneLifecycle.closable()) sceneLifecycle.close()
      else sceneLifecycle.giveUp(sceneChrome.empty(why))
    }
    // Tried again, the scene is made afresh.
    const retry = (): void => { if (this.#host === host) { this.#shown = ''; this.#change() } }
    // Where it cannot be drawn, the entry can still be read as a page.
    const page = (): void => { sceneLifecycle.page(entry) }
    sceneChrome.state(host, why === 'nothing'
      ? { kind: 'empty', leave, retry }
      // No WebGL is not mended by trying again: the page and the way back are offered.
      : why === 'webgl' ? { kind: 'error', why, leave, page } : { kind: 'error', why, leave, retry, page })
  }

  /** Where everything stands, measured again; the writing box follows. */
  #layout(): void {
    const host = this.#host, stage = this.#stage
    const header = host ? sceneChrome.header(host) : null
    if (!host || !stage || !header) return
    const room: SceneRoom = {
      host,
      header,
      stage,
      roleOf: name => this.#registry?.roleOf(name),
      named: name => this.#registry?.named(name),
    }
    this.#standPages(host, stage)
    const arrangement = sceneLayout.arrange(room)
    if (!arrangement) return
    sceneLayout.show(room, this.#underHeader(sceneNarrow.arrange(arrangement, room), room), this.#spots)
    this.#desk?.seat()
  }

  /** A thing shown alone at its own level stands under its title, never over
   *  it, as large as the surface below it lets it be. */
  #underHeader(arrangement: SceneArrangement, { host, header, stage }: SceneRoom): SceneArrangement {
    const [only] = arrangement.placements
    if (!only || arrangement.placements.length > 1 || !this.#depth?.level || !scenePages.wanted(host)) return arrangement
    const shape = stage.shape(only.name)
    if (!shape) return arrangement
    const width = host.clientWidth, top = header.offsetTop + header.offsetHeight, tall = host.clientHeight - top
    if (tall < 80) return arrangement
    // Seen a little from above, a thing is drawn taller than it measures.
    const wide = Math.min(width * 0.9, tall * 0.74 * (shape.x / shape.y))
    // On a spot, never at the setting's own anchor for it.
    return { ...arrangement, placements: [{ name: only.name, spot: { x: width / 2, y: top + tall / 2, width: wide } }] }
  }

  /**
   * The journal as pages (D-47, D-49): laid over the room wherever the seam
   * wants them. A depth (the photo's, the
   * stamp's) is one thing alone, and is shown as it is.
   */
  #standPages(host: HTMLElement, stage: SceneStage): void {
    const page = this.#pageName()
    const wanted = !!page && this.#depth?.level === 0 && scenePages.wanted(host)
    if (!wanted) {
      this.#pages?.drop()
      this.#pages = null
      stage.rest?.(false)
      return
    }
    if (this.#pages) return
    this.#desk?.blur()
    this.#pages = scenePages.open({
      host,
      at: [...this.#depth!.room],
      room: { depth: this.#depth!, registry: this.#registry, names: stage.names },
      leaves: sceneLifecycle.closable(),
      things: () => this.#things(stage, page),
      aids: () => this.#aids(stage, page),
      // The read of this very stage begins just after the pages are laid.
      ready: Promise.resolve().then(() => this.#reading),
      words: () => this.#draft.written(page) ?? '',
      // At once, never later: the pages write only once `ready`, and their last
      // write is made as the scene is taken down.
      write: words => { if (this.#stage === stage) this.#writes(page, words) },
      reading: () => this.#reading,
      open: (name, point) => { this.#openThing(stage, name, point ?? null) },
      stops: (name, answer, held) => sceneChoices.stops(name, { label: answer }, held),
      tune: (name, answer, stop) => {
        const aspect = this.#registry?.named(name)?.aspect
        if (aspect && this.#stage === stage) this.#tunes(name, page, aspect, { label: answer }, stop)
      },
      choose: (name, choice, on) => { if (this.#stage === stage) this.#chooses(page, name, choice, on) },
    })
    // Nothing of the room is seen under them: it draws no frames.
    stage.rest?.(true)
  }

  /** The aspect a thing stands for: its own, else the one its depth is when that names the entry (the cigar's, the humidor). */
  async #aspectFor(name: string): Promise<string | null> {
    const registry = this.#registry
    if (registry?.named(name)?.aspect) return name
    const depth = registry?.named(name)?.depth
    if (!registry || !depth || depth === name || !registry.has(depth)) return null
    try { await registry.load([depth]) } catch { return null }
    return registry.named(depth)?.aspect?.names ? depth : null
  }

  /** The things in the room as the pages offer them, once each, the cigar first. */
  #things(stage: SceneStage, onto: string): ScenePagesThing[] {
    const out: ScenePagesThing[] = []
    const seen = new Set<string>()
    const answers = async (name: string): Promise<readonly ScenePagesChoice[]> => {
      const word = await this.#aspectFor(name)
      const aspect = word ? this.#registry?.named(word)?.aspect : undefined
      return word && aspect ? sceneChoices.answers(word, aspect, () => this.#draft.tileOf(word)) : []
    }
    for (const name of stage.names) {
      const artifact = this.#registry?.named(name)
      const role = this.#registry?.roleOf(name)
      // The page itself, its header and the pen are the page view: no icon stands for them.
      if (!artifact || role === 'header' || role === 'surface' || role === 'tool') continue
      const aspect = artifact.aspect
      const names = aspect ? !!aspect.names : !!artifact.depth && artifact.depth !== name
      // One that tells the page nothing is offered by its picture; with none (what only holds others), it is not.
      if (!aspect && !names && (!artifact.depth || !artifact.glyph)) continue
      const ways = aspect && !names ? this.#draft.partsOf(onto, aspect) : []
      const key = names ? '\u0000names' : aspect ? this.#opener(onto, aspect).trim().toLowerCase() : name
      if (seen.has(key)) continue
      seen.add(key)
      const thing: ScenePagesThing = {
        name,
        ...(role === 'stack' ? { earlier: true } : {}),
        ways: ways.length ? ways : [artifact.label],
        called: aspect ? scenePages.said(aspect.partKey, aspect.part) : scenePages.said(artifact.shortKey ?? artifact.labelKey, artifact.label),
        tells: !!aspect || names,
        ...(names ? { names: true } : {}),
        ...(sceneChoices.wheels(name) ? { own: true } : {}),
        ...(artifact.glyph ? { glyph: artifact.glyph } : {}),
        choices: () => answers(name),
      }
      if (names) out.unshift(thing)
      else out.push(thing)
    }
    return out
  }

  /** An icon pressed: a thing that tells the page something offers its answers;
   *  one with a level of its own opens it; anything else is pressed as in the room. */
  #openThing(stage: SceneStage, name: string, point: string | null = null): void {
    void this.#aspectFor(name).then(word => {
      if (this.#stage !== stage) return
      if (word) void this.#setDown(word, this.#pageName(), null, point)
      else if (!this.#depth || !sceneSetting.enters(this.#depth, name)) stage.press(name)
    })
  }

  /** One answer ticked or let go of on the pages, written as its picker would write it. */
  #chooses(onto: string, name: string, choice: SceneChoice, on: boolean): void {
    const stage = this.#stage
    void Promise.all([this.#aspectFor(name), this.#reading]).then(([word]) => {
      const aspect = word ? this.#registry?.named(word)?.aspect : undefined
      if (!word || !aspect || this.#stage !== stage) return
      if (on) this.#answer(word, onto, aspect, choice)
      else this.#unanswer(word, onto, aspect, choice)
    })
  }

  /** The page's words as they are now, handed to the stage and kept. */
  #writes(onto: string, words: string): void {
    this.#stage?.write(onto, words, sceneWriting.invitation())
    void this.#draft.keep(onto, words).catch(() => undefined)
    this.#pages?.changed()
  }

  /** The artifact that is written on: where a pressed aspect goes. */
  #pageName(): string | null {
    const stage = this.#stage
    return stage?.names.find(name => !!stage.page(name)) ?? null
  }

  /**
   * A press that asks `use`. An aspect goes to the page as if it had been
   * carried there. A thing that is no aspect but whose depth is one that
   * names the entry (the cigar: its depth is its picker, the humidor) offers
   * that one's drawer IN PLACE, beside the thing pressed, over the room: one
   * gesture, no step down a level, and the choice lands on the sheet that is
   * in sight. The two are found by the registry's words, never imported
   * (D-38): the scene is the seam that connects them.
   */
  async #use(name: string): Promise<void> {
    const registry = this.#registry
    let word = name
    if (registry && !registry.named(name)?.aspect) {
      const depth = registry.named(name)?.depth
      if (!depth || depth === name || !registry.has(depth)) return
      try { await registry.load([depth]) } catch { return }
      if (!registry.named(depth)?.aspect?.names) return
      word = depth
    }
    await this.#setDown(word, this.#pageName(), this.#spots.get(name) ?? null)
  }

  /** An aspect set down on a page offers its decisions; with none, the line
   *  is opened and the pen handed over. */
  async #setDown(carried: string, onto: string | null, at: { x: number; y: number } | null, point: string | null = null): Promise<void> {
    const stage = this.#stage
    const aspect = this.#registry?.named(carried)?.aspect
    if (!stage || !aspect || !onto || !stage.page(onto)) return
    await this.#reading
    if (this.#stage !== stage) return
    // Put the pen down first, so the decision joins what was just written.
    this.#desk?.blur()
    const choices = await sceneChoices.answers(carried, aspect, () => this.#draft.tileOf(carried))
    if (this.#stage !== stage) return
    if (!choices.length && !this.#wears(aspect)) {
      // Nothing to choose among: open the line and hand over the pen.
      this.#write(onto, this.#draft.withDecision(onto, this.#opener(onto, aspect), '', !!aspect.names))
      return
    }
    this.#decide(carried, onto, choices, at, point)
  }

  /** Offer an aspect's decisions, near where it was set down. What the page
   *  already says for the aspect's part comes up chosen. */
  #decide(carried: string, onto: string, choices: readonly SceneChoice[], at: { x: number; y: number } | null, point: string | null = null): void {
    const host = this.#host
    const artifact = this.#registry?.named(carried)
    const aspect = artifact?.aspect
    if (!host || !aspect) return
    this.#undecide()
    // A point of the smoke's timeline in view on the pages: what is decided is written under its heading, and is a change there (D-60). A decision that names the cigar is no point's.
    this.#point = aspect.names ? null : point
    let offered: SceneChoicesPanel | null = null
    offered = sceneChoices.offer({
      host,
      artifact,
      // Over the pages the thing itself is out of sight: the picker asks its question.
      ...(this.#pages ? { asks: scenePages.asks((aspect.names && this.#stage && this.#things(this.#stage, onto).find(one => one.names)?.name) || carried, scenePages.said(aspect.partKey, aspect.part)) } : {}),
      choices,
      chosen: this.#said(onto, aspect),
      beside: this.#pages ? undefined : this.#spots.get(onto),
      at,
      ...(this.#wearing(aspect)),
      chose: choice => {
        this.#answer(carried, onto, aspect, choice)
        // A naming aspect is one decision; the others can take several.
        if (aspect.names) this.#undecide()
      },
      // An answer let go of (a flavour the wheel let go) leaves the page.
      unchose: choice => { this.#unanswer(carried, onto, aspect, choice) },
      // Its ruler is moved: what stands over the pages follows the hand, and the page is told where it is let go.
      tuned: (choice, stop, settled) => {
        if (settled) this.#tunes(carried, onto, aspect, choice, stop)
        this.#pages?.tries(carried, choice.id ?? choice.label, settled ? null : stop.id ?? stop.label)
      },
      away: () => { if (this.#deciding === offered) this.#undecide() },
    })
    this.#deciding = offered
    host.toggleAttribute('data-journal-choosing', !!this.#pages)
    this.#pages?.about(carried)
  }

  /** The word of the entry an aspect holds a picture of the thing itself under (the band of the cigar that was smoked), where it says one: read off the aspect, never known by its word. */
  #wears(aspect: SceneAspect): string | null {
    const word = (aspect as { readonly wears?: unknown }).wears
    return typeof word === 'string' && word ? word : null
  }

  /** What the drawer is handed for such an aspect: the picture the entry in progress wears now, and the way to wear another or none. */
  #wearing(aspect: SceneAspect): { wears?: { worn(): string | null; wear(sig: string | null): void } } {
    const word = this.#wears(aspect), room = this.#depth?.room
    if (!word || !room) return {}
    return {
      wears: {
        worn: () => [...(sceneSetting.holds(room).get(word) ?? [])].reverse().find((one): one is string => typeof one === 'string' && !!one) ?? null,
        wear: sig => sceneSetting.sets(room, word, sig ? [sig] : []),
      },
    }
  }

  /** Write a decision on a page, and tell the entry in progress. */
  #answer(carried: string, onto: string, aspect: SceneAspect, choice: SceneChoice): void {
    // A stop named by itself (typed, or heard) is its answer, standing there.
    const stopped = sceneChoices.stopOf(carried, choice)
    if (stopped) {
      this.#answer(carried, onto, aspect, stopped.answer)
      this.#tunes(carried, onto, aspect, stopped.answer, stopped.stop)
      return
    }
    this.#writes(onto, this.#draft.withDecision(onto, this.#opener(onto, aspect, this.#point), choice.label, !!aspect.names, this.#point))
    this.#named = aspect.names ? onto : null
    // An aspect that names the entry by a record (the humidor) keeps the
    // cigar chosen as its record first (its bytes held, so the entry
    // naming it can be read back, a house example the participant's
    // from now on), and the entry is told the record it kept: a cigar
    // written on the blank card is a record too, never words alone.
    const keeps = (aspect as { chose?: (choice: Pick<SceneChoice, 'label' | 'id'>, draft?: null) => Promise<string | null> }).chose
    if (aspect.names && typeof keeps === 'function') {
      const stage = this.#stage
      void keeps.call(aspect, choice, null).catch(() => null).then(sig => {
        if (this.#stage !== stage) return
        this.#decided(carried, sig ? { ...choice, id: sig } : choice, true, true)
      })
      return
    }
    // The entry in progress hears it too: what reads it (the cigar, by
    // its vitola and wrapper) follows at once.
    this.#decided(carried, choice, !!aspect.names, true)
  }

  /** The answers a page gives for an aspect; for one that names the entry, its first line. */
  #said(onto: string, aspect: SceneAspect): string[] {
    const words = this.#draft.written(onto) ?? ''
    if (aspect.names) return [words.split('\n', 1)[0]!.trim()].filter(Boolean)
    const here = this.#draft.wordsAt(onto, this.#point)
    return [...new Set(this.#draft.partsOf(onto, aspect, this.#point).flatMap(way => sceneChoices.said(here, way)))]
  }

  /** Take a decision off a page, by every way its part is said. */
  #unanswer(carried: string, onto: string, aspect: SceneAspect, choice: SceneChoice): void {
    const words = this.#draft.written(onto) ?? ''
    const left = aspect.names ? this.#draft.withoutName(onto, choice)
      : this.#edited(onto, text => this.#draft.partsOf(onto, aspect, this.#point).reduce((now, way) => sceneChoices.unsaid(now, way, choice, carried), text))
    if (left !== words) this.#writes(onto, left)
    this.#decided(carried, choice, !!aspect.names, false)
    // The stop it stood at goes with it.
    for (const stop of sceneChoices.stops(carried, choice, [])?.stops ?? []) this.#decided(carried, stop, false, false)
  }

  /** A page's words changed by `edit`: all of them, as written, or with a point in view only what stands under that point's heading. */
  #edited(onto: string, edit: (text: string) => string): string {
    return this.#point === null ? edit(this.#draft.written(onto) ?? '') : this.#draft.within(onto, this.#point, edit)
  }

  /** Stand an answer a page gives at one of its stops, and tell the entry in progress. */
  #tunes(carried: string, onto: string, aspect: SceneAspect, choice: SceneChoice, stop: SceneChoice): void {
    const words = this.#draft.written(onto) ?? ''
    const now = this.#edited(onto, text => this.#draft.partsOf(onto, aspect, this.#point).reduce((said, way) => sceneChoices.tuned(said, way, carried, choice, stop), text))
    if (now !== words) this.#writes(onto, now)
    const stops = sceneChoices.stops(carried, choice, [])
    if (!stops) return
    const plain = stops.stops[stops.at]!.id
    for (const one of stops.stops) if (one.id !== plain) this.#decided(carried, one, false, one.id === stop.id)
  }

  /** What an aspect's line opens with on a page: the way the page already
   *  says its part, else the hive's language's word (seams/draft.ts
   *  `partsOf`), never the artifact's English alone. */
  /**
   * The things in the room that tell `onto` something, for the writing box's
   * rail (writing/writing-aids.ts): each aspect standing on the stage, once
   * for each part (two things that name the cigar are one), with its line's
   * word as the page says it and its answers as its drawer deals them.
   */
  #aids(stage: SceneStage, onto: string): SceneWritingAid[] {
    const out: SceneWritingAid[] = []
    const seen = new Set<string>()
    for (const name of stage.names) {
      const artifact = this.#registry?.named(name)
      const aspect = artifact?.aspect
      if (!artifact || !aspect) continue
      const part = this.#opener(onto, aspect)
      const key = aspect.names ? '\u0000names' : part.trim().toLowerCase()
      if (!part || seen.has(key)) continue
      seen.add(key)
      out.push({
        name,
        part,
        label: artifact.label,
        ...(aspect.names ? { names: true } : {}),
        ...(artifact.glyph ? { glyph: artifact.glyph } : {}),
        choices: async () => (await sceneChoices.answers(name, aspect, () => this.#draft.tileOf(name))).map(choice => choice.label),
      })
    }
    return out
  }

  #opener(onto: string, aspect: { readonly part: string; readonly partKey?: string }, point: string | null = null): string {
    return this.#draft.partsOf(onto, aspect, point)[0] ?? aspect.part
  }

  #undecide(): void {
    this.#deciding?.close()
    this.#deciding = null
    this.#point = null
    this.#host?.removeAttribute('data-journal-choosing')
    this.#pages?.about(null)
  }

  /** Tell the entry in progress a decision set down on its page: the
   *  answer's id where it has one, else its words. */
  #decided(word: string, choice: SceneChoice, names: boolean, chosen: boolean): void {
    const depth = this.#depth
    if (!depth) return
    sceneSetting.decided(depth.room, { word, value: choice.id ?? choice.label, names, chosen })
  }

  /** Take down what is shown. `leaving` false: another surface is about to
   *  take its place, so the view stays up across the change (never down and
   *  up again, which would drop and re-push the phone's Back entry).
   *  A level kept under this one waits on, unless the scene is left. */
  #teardown(leaving = true): void {
    if (leaving) for (const level of this.#kept.splice(0)) this.#letGo(level)
    this.#coming?.remove()
    this.#coming = null
    if (this.#waitSaid) clearTimeout(this.#waitSaid)
    this.#waitSaid = null
    // The pen is put down first: whatever way the scene is left, what was
    // being written is kept.
    this.#desk?.drop()
    this.#desk = null
    this.#pages?.drop()
    this.#pages = null
    this.#unpress?.()
    this.#unpress = null
    this.#unopened?.()
    this.#unopened = null
    this.#depth = null
    this.#resizer?.disconnect()
    this.#resizer = null
    this.#release?.()
    this.#release = null
    this.#unrow?.()
    this.#unrow = null
    this.#deciding = null
    this.#spots.clear()
    this.#draft.clear()
    this.#stage?.dispose()
    this.#stage = null
    this.#host?.remove()
    this.#host = null
    this.#shown = ''
    if (leaving) this.#setActive(false)
  }

  #setActive(active: boolean): void {
    if (this.#active === active) return
    this.#active = active
    sceneLifecycle.active(active)
  }
}

const _journalScene = new JournalSceneDrone()
window.ioc.register('@revolucionstyle.com/JournalSceneDrone', _journalScene)
