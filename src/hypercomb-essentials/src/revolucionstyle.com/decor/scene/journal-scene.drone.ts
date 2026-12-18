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
import { sceneChrome, type SceneEmpty } from './seams/chrome.js'
import { sceneDraft } from './seams/draft.js'
import { sceneEntry } from './seams/entry.js'
import { sceneLayout, type SceneRoom, type SceneSpot } from './seams/layout.js'
import { sceneLifecycle } from './seams/lifecycle.js'
import { sceneNarrow } from './seams/narrow.js'
import { scenePostPress } from './seams/post-press.js'
import { sceneReach } from './seams/reach.js'
import { sceneResolve, type SceneRegistry } from './seams/resolve.js'
import { sceneSetting, type SceneStage, type SceneStageMade } from './seams/setting.js'
import { sceneTraits } from './seams/traits.js'
import { sceneWriting, type SceneWritingDesk } from './seams/writing.js'

/** The journal's mark, beside what the scene says in the activity log. */
const ICON = 'local_fire_department'
/** What is shown while the registry offers nothing yet. A shown scene's key
 *  always holds a line break, so this one is never mistaken for one. */
const WAITING = 'waiting'
/** How long the scene waits for the registry before it says why it waits:
 *  a bee that is only a moment late is never reported. */
const WAIT_SAID_MS = 2_000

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
  #resizer: ResizeObserver | null = null
  /** Where each artifact was put, so a writing box can be laid over one. */
  readonly #spots = new Map<string, SceneSpot>()
  /** The words on every page, and where each is kept. */
  readonly #draft = sceneDraft.make()
  /** The box a page is written in, while a scene is up. */
  #desk: SceneWritingDesk | null = null
  /** The decisions an aspect is offering, while they are up. */
  #deciding: SceneChoicesPanel | null = null
  /** The scene's first read of its words; nothing is written before it. */
  #reading: Promise<void> = Promise.resolve()
  /** Closes the routes the reach seam opened for the scene. */
  #release: (() => void) | null = null
  /** Takes the row of the wall the post press laid in the room away. */
  #unrow: (() => void) | null = null
  /** Says why the scene is waiting, if it still is after a moment. */
  #waitSaid: ReturnType<typeof setTimeout> | null = null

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
      this.#unbind = sceneLifecycle.bind({ change: this.#change, escape: this.#escape })
      this.#unwatch = sceneEntry.watch(this.#change)
      // A trait given or a child made while the scene is up changes the scene.
      this.onEffect('decorations:changed', this.#change)
      if (this.#registry) this.#listen(this.#registry)
      this.#bound = true
    }
    await this.#reconcile()
  }

  protected override dispose(): void {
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
   *  writing it puts the pen down; the next one leaves. */
  readonly #escape = (): void => {
    if (this.#deciding) this.#undecide()
    else if (this.#desk?.open) this.#desk.blur()
    else sceneLifecycle.leave()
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
    const words = await sceneResolve.words(this.#registry, segments)
    if (gen !== this.#gen || !sceneLifecycle.open()) return
    // WHERE is part of what is shown: every ordinary tile asks for the same
    // decorations, so the words alone would keep one tile's page up over
    // another tile.
    const shown = `${segments.join('/')}\n${words.join(' ')}`
    if (this.#host && this.#shown === shown) return
    // One surface gives way to the next: the view stays up across it.
    this.#teardown(false)
    // How the entry stands is said before a stage is made for it, so a stamp
    // made on it never reads the standing kept for another entry: the stage
    // waits below until it has been told.
    const standing = scenePostPress.stand(segments)

    // The frame is up at once, in the room's look, saying it is loading
    // (after a moment), with the way out already on it. From now the view is
    // up, so the hive is put away behind the frame and Back leaves it.
    const host = sceneChrome.frame(sceneSetting.look(), this.#wayOut())
    this.#setActive(true)
    if (!words.length) { this.#cannot(host, shown, 'nothing'); return }

    let made: SceneStageMade
    try {
      // What is on offer is brought first; one that cannot be brought is
      // left out. Superseded meanwhile, the newer reconcile makes the stage.
      // The entry's standing is told meanwhile, and before the stage is made.
      const [artifacts] = await Promise.all([sceneResolve.bring(this.#registry, words), standing])
      made = gen === this.#gen && sceneLifecycle.open()
        ? await sceneSetting.stage(host, artifacts)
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
    if (!made.ok || !made.stage.count) {
      if (made.ok) made.stage.dispose()
      this.#cannot(host, shown, made.ok || made.reason === 'renderer' ? 'renderer' : 'webgl')
      return
    }

    const stage = made.stage
    this.#host = host
    this.#stage = stage
    this.#shown = shown
    // A context lost for good: the stage has let go of itself and everything
    // it made; the scene goes back to the hexagons and says so.
    stage.onLost = () => {
      if (this.#stage !== stage) return
      this.#stage = null
      this.#teardown()
      sceneLifecycle.giveUp(sceneChrome.empty('renderer'))
    }
    this.#draft.stand(segments)
    sceneChrome.dress(host, segments, this.#wayOut())
    this.#desk = sceneWriting.desk({
      host,
      stage,
      spot: name => this.#spots.get(name),
      written: name => this.#draft.written(name),
      keep: (name, text) => this.#draft.keep(name, text),
    })
    this.#layout()
    stage.onAsk = (name, ask) => {
      if (scenePostPress.pressed(name, ask)) return
      if (ask === 'write') void this.#reading.then(() => { if (this.#stage === stage) this.#desk?.write(name) })
      // A pressed aspect goes to the page as if it had been carried there.
      else if (ask === 'use') void this.#setDown(name, this.#pageName(), this.#spots.get(name) ?? null)
    }
    stage.onDrop = (carried, onto, at) => { void this.#setDown(carried, onto, at) }
    this.#reading = this.#draft.read({
      names: () => stage.names,
      page: name => !!stage.page(name),
      current: () => gen === this.#gen && this.#stage === stage,
      hand: (name, text) => { if (this.#desk?.holding !== name) stage.write(name, text, sceneWriting.invitation()) },
    }).catch(() => undefined)
    this.#resizer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => this.#layout()) : null
    this.#resizer?.observe(host)
    this.#release = sceneReach.offer({ host, stage })
    // Once the entry is posted, its cigar's pile from the wall lies in the room.
    this.#unrow = scenePostPress.offer(host, sceneSetting.look())
    this.#setActive(true)
  }

  /** The way out the frame offers: none at the root of a published door
   *  whose root opens as the journal (there is nothing behind it). */
  #wayOut(): (() => void) | undefined {
    return sceneLifecycle.closable() ? () => sceneLifecycle.leave() : undefined
  }

  /** Nothing on offer in the registry yet: the frame stands, saying it is
   *  loading, and after a moment the scene says quietly why it waits. The
   *  registry's next word reconciles again. */
  #wait(): void {
    if (this.#host && this.#shown === WAITING) return
    this.#teardown(false)
    const host = sceneChrome.frame(sceneSetting.look(), this.#wayOut())
    this.#host = host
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
  #cannot(host: HTMLElement, shown: string, why: SceneEmpty): void {
    this.#host = host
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
    sceneChrome.state(host, why === 'nothing'
      ? { kind: 'empty', leave, retry }
      // No WebGL is not mended by trying again: only the way back is offered.
      : why === 'webgl' ? { kind: 'error', why, leave } : { kind: 'error', why, leave, retry })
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
    const arrangement = sceneLayout.arrange(room)
    if (!arrangement) return
    sceneLayout.show(room, sceneNarrow.arrange(arrangement, room), this.#spots)
    this.#desk?.seat()
  }

  /** The artifact that is written on: where a pressed aspect goes. */
  #pageName(): string | null {
    const stage = this.#stage
    return stage?.names.find(name => !!stage.page(name)) ?? null
  }

  /** An aspect set down on a page offers its decisions; with none, the line
   *  is opened and the pen handed over. */
  async #setDown(carried: string, onto: string | null, at: { x: number; y: number } | null): Promise<void> {
    const stage = this.#stage
    const aspect = this.#registry?.named(carried)?.aspect
    if (!stage || !aspect || !onto || !stage.page(onto)) return
    await this.#reading
    if (this.#stage !== stage) return
    // Put the pen down first, so the decision joins what was just written.
    this.#desk?.blur()
    const choices = await sceneChoices.answers(carried, aspect, () => this.#draft.tileOf(carried))
    if (this.#stage !== stage) return
    if (!choices.length) {
      // Nothing to choose among: open the line and hand over the pen.
      this.#desk?.write(onto, this.#draft.withDecision(onto, aspect.part, '', !!aspect.names))
      return
    }
    this.#decide(carried, onto, choices, at)
  }

  /** Offer an aspect's decisions, near where it was set down. What the page
   *  already says for the aspect's part comes up chosen. */
  #decide(carried: string, onto: string, choices: readonly SceneChoice[], at: { x: number; y: number } | null): void {
    const host = this.#host
    const artifact = this.#registry?.named(carried)
    const aspect = artifact?.aspect
    if (!host || !aspect) return
    this.#undecide()
    /** The page's words as they are now, handed to the stage and kept. */
    const write = (words: string): void => {
      this.#stage?.write(onto, words, sceneWriting.invitation())
      void this.#draft.keep(onto, words).catch(() => undefined)
    }
    let offered: SceneChoicesPanel | null = null
    offered = sceneChoices.offer({
      host,
      artifact,
      choices,
      chosen: sceneChoices.said(this.#draft.written(onto), aspect.part),
      beside: this.#spots.get(onto),
      at,
      chose: choice => {
        write(this.#draft.withDecision(onto, aspect.part, choice.label, !!aspect.names))
        // A naming aspect is one decision; the others can take several.
        if (aspect.names) this.#undecide()
      },
      // An answer let go of (a flavour the wheel let go) leaves the page.
      unchose: choice => {
        const words = this.#draft.written(onto) ?? ''
        const left = sceneChoices.unsaid(words, aspect.part, choice)
        if (left !== words) write(left)
      },
      away: () => { if (this.#deciding === offered) this.#undecide() },
    })
    this.#deciding = offered
  }

  #undecide(): void {
    this.#deciding?.close()
    this.#deciding = null
  }

  /** Take down what is shown. `leaving` false: another surface is about to
   *  take its place, so the view stays up across the change (never down and
   *  up again, which would drop and re-push the phone's Back entry). */
  #teardown(leaving = true): void {
    if (this.#waitSaid) clearTimeout(this.#waitSaid)
    this.#waitSaid = null
    // The pen is put down first: whatever way the scene is left, what was
    // being written is kept.
    this.#desk?.drop()
    this.#desk = null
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
