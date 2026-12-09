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
// NEVER TRAPS: nothing to show, or no 3D to show it with, goes straight back
// to the hexagons.

import { Drone } from '@hypercomb/core'
import { sceneChoices, type SceneChoice, type SceneChoicesPanel } from './seams/choices.js'
import { sceneChrome } from './seams/chrome.js'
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
    if (!sceneTraits.of(this.#registry).length) return

    const segments = sceneEntry.at()
    const words = await sceneResolve.words(this.#registry, segments)
    if (gen !== this.#gen || !sceneLifecycle.open()) return
    // WHERE is part of what is shown: every ordinary tile asks for the same
    // decorations, so the words alone would keep one tile's page up over
    // another tile.
    const shown = `${segments.join('/')}\n${words.join(' ')}`
    if (this.#host && this.#shown === shown) return
    this.#teardown()

    if (!words.length) { sceneLifecycle.giveUp(sceneChrome.empty('nothing')); return }

    const host = sceneChrome.frame()
    let made: SceneStageMade
    try {
      // What is on offer is brought first; one that cannot be brought is
      // left out. Superseded meanwhile, the newer reconcile makes the stage.
      const artifacts = await sceneResolve.bring(this.#registry, words)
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
      return
    }
    if (!made.ok || !made.stage.count) {
      if (made.ok) made.stage.dispose()
      host.remove()
      sceneLifecycle.giveUp(sceneChrome.empty(made.ok || made.reason === 'renderer' ? 'renderer' : 'webgl'))
      return
    }

    const stage = made.stage
    this.#host = host
    this.#stage = stage
    this.#shown = shown
    this.#draft.stand(segments)
    sceneChrome.dress(host, segments, () => sceneLifecycle.leave())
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
    this.#setActive(true)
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

  /** Offer an aspect's decisions, near where it was set down. */
  #decide(carried: string, onto: string, choices: readonly SceneChoice[], at: { x: number; y: number } | null): void {
    const host = this.#host
    const artifact = this.#registry?.named(carried)
    const aspect = artifact?.aspect
    if (!host || !aspect) return
    this.#undecide()
    let offered: SceneChoicesPanel | null = null
    offered = sceneChoices.offer({
      host,
      artifact,
      choices,
      beside: this.#spots.get(onto),
      at,
      chose: choice => {
        const words = this.#draft.withDecision(onto, aspect.part, choice.label, !!aspect.names)
        this.#stage?.write(onto, words, sceneWriting.invitation())
        void this.#draft.keep(onto, words).catch(() => undefined)
        // A naming aspect is one decision; the others can take several.
        if (aspect.names) this.#undecide()
      },
      away: () => { if (this.#deciding === offered) this.#undecide() },
    })
    this.#deciding = offered
  }

  #undecide(): void {
    this.#deciding?.close()
    this.#deciding = null
  }

  #teardown(): void {
    // The pen is put down first: whatever way the scene is left, what was
    // being written is kept.
    this.#desk?.drop()
    this.#desk = null
    this.#resizer?.disconnect()
    this.#resizer = null
    this.#release?.()
    this.#release = null
    this.#deciding = null
    this.#spots.clear()
    this.#draft.clear()
    this.#stage?.dispose()
    this.#stage = null
    this.#host?.remove()
    this.#host = null
    this.#shown = ''
    this.#setActive(false)
  }

  #setActive(active: boolean): void {
    if (this.#active === active) return
    this.#active = active
    sceneLifecycle.active(active)
  }
}

const _journalScene = new JournalSceneDrone()
window.ioc.register('@revolucionstyle.com/JournalSceneDrone', _journalScene)
