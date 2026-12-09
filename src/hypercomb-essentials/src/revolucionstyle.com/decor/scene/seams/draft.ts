// revolucionstyle.com/decor/scene/seams/draft.ts
//
// SEAM (CT11): read and write the entry in progress. Owner once its stage
// starts: W1-04.
//
// Today's words on a page and the page slot. What is written on an artifact
// belongs to its own tile: the child of the journal named for it (or the tile
// itself, when the tile is it). The tile's layer holds, in its `page` slot,
// the SIGNATURE of the words; the words are a resource. Every save is a
// commit, so every version of the page is in the tile's history.
//
// Not the tile's notes: a tile's notes belong to its WORD (every tile named
// for the same artifact would read the same page) and are a list that is
// added to, where a page is one thing that is rewritten.
//
// One draft outlives the scenes it serves: a save still on its way when a
// scene is taken down lands before the next scene reads.

import { EffectBus } from '@hypercomb/core'
import { childNamesAt } from '../../../../commands/trait-read.js'
import { writeAspect } from '../../kit/decor.js'
import { sceneService } from '../scene-host.js'

type NoteShape = { id: string; text: string }
type NotesShape = { getNotesAtSegments(segments: readonly string[]): Promise<NoteShape[]> }
type HistoryShape = {
  sign(lineage: { explorerSegments: () => readonly string[] }): Promise<string>
  currentLayerAt(locSig: string): Promise<Record<string, unknown> | null>
}
type CommitterShape = {
  update(segments: readonly string[], layer: { name?: string; [slot: string]: unknown }, nameSlots?: ReadonlySet<string>): Promise<string>
}
type StoreShape = { putResource(blob: Blob): Promise<string>; getResource(sig: string): Promise<Blob | null> }

/** The layer slot a written artifact's tile keeps its words in: the
 *  signature of the words, never the words. */
const PAGE_SLOT = 'page'

/** What a read asks of the scene it reads for. */
export interface SceneDraftReading {
  /** The artifacts on the stage. */
  names(): readonly string[]
  /** Whether an artifact is written on. */
  page(name: string): boolean
  /** Whether the scene that asked is still the scene. */
  current(): boolean
  /** Hand an artifact the words its tile holds. */
  hand(name: string, text: string): void
}

export interface SceneDraft {
  /** Stand on the tile a scene was made for. Everything read and kept goes
   *  by it, never by where the participant has walked to since. */
  stand(at: readonly string[]): void
  /** The tile named for an artifact: the tile stood on when that is the
   *  artifact itself, else its child of that name. */
  tileOf(name: string): string[]
  /** What is written on an artifact now. */
  written(name: string): string | undefined
  /** The words an artifact holds with an aspect's decision written in. */
  withDecision(name: string, part: string, decision: string, names: boolean): string
  /** Hand every written artifact the words its tile holds. */
  read(reading: SceneDraftReading): Promise<void>
  /** Keep an artifact's words on its tile. One save at a time, in order. */
  keep(name: string, text: string): Promise<void>
  /** Forget the scene that was: its tile and what it held. A save on its way
   *  still lands. */
  clear(): void
}

class PageDraft implements SceneDraft {
  /** What is written on each artifact that carries words. */
  readonly #written = new Map<string, string>()
  /** The tile each written artifact keeps its words on. */
  readonly #homes = new Map<string, string[]>()
  #keeping: Promise<void> = Promise.resolve()
  #at: string[] = []

  stand(at: readonly string[]): void {
    this.#at = [...at]
  }

  tileOf(name: string): string[] {
    return this.#at.at(-1)?.trim().toLowerCase() === name ? [...this.#at] : [...this.#at, name]
  }

  written(name: string): string | undefined {
    return this.#written.get(name)
  }

  withDecision(name: string, part: string, decision: string, names: boolean): string {
    return writeAspect(this.#written.get(name) ?? '', part, decision, names)
  }

  async read(reading: SceneDraftReading): Promise<void> {
    // A save still on its way (the scene before this one) lands first.
    await this.#keeping
    for (const name of reading.names()) {
      if (!reading.page(name)) continue
      const home = await this.#homeOf(name)
      let page = await this.#pageAt(home).catch(() => ({ has: false, text: '' }))
      // Words kept on the journal before the artifact had a tile of its own.
      if (!page.has && home.length > this.#at.length) {
        page = await this.#pageAt(this.#at).catch(() => ({ has: false, text: '' }))
      }
      // A page written before it had its own slot was the tile's first note.
      if (!page.has) {
        const first = (await sceneService<NotesShape>('@diamondcoreprocessor.com/NotesService')
          ?.getNotesAtSegments(this.tileOf(name)).catch(() => []))?.[0]
        page = { has: false, text: first?.text ?? '' }
      }
      if (!reading.current()) return
      this.#homes.set(name, home)
      this.#written.set(name, page.text)
      reading.hand(name, page.text)
    }
  }

  /** Where they go is settled HERE, while the scene that wrote them is still
   *  up, so a save that runs after the scene has gone still lands on the
   *  tile the words were written for. */
  keep(name: string, text: string): Promise<void> {
    // What the page says now is known at once; what is kept follows.
    if (this.#written.get(name) === text) return Promise.resolve()
    this.#written.set(name, text)
    const home = this.#homes.get(name) ?? this.tileOf(name)
    const next = this.#keeping.then(() => this.#keepNow(home, text))
    this.#keeping = next.catch(() => undefined)
    return next
  }

  clear(): void {
    this.#written.clear()
    this.#homes.clear()
    this.#at = []
  }

  /**
   * Where an artifact's words are kept. Its own tile when there is one. When
   * the journal has no child of that name (the view's own version is standing
   * in), the words go on the JOURNAL's tile: a layer at a place no tile's
   * children name is reached by nothing, so it would not travel when the
   * journal is shared. Nothing is made among the hexagons either way.
   */
  async #homeOf(name: string): Promise<string[]> {
    const own = this.tileOf(name)
    if (own.length === this.#at.length || !this.#at.length) return own
    const children = await childNamesAt(this.#at).catch(() => [] as string[])
    return children.some(child => child.trim().toLowerCase() === name) ? own : [...this.#at]
  }

  /** The words a tile's page holds, and whether it has a page at all. */
  async #pageAt(segments: readonly string[]): Promise<{ has: boolean; text: string }> {
    const history = sceneService<HistoryShape>('@diamondcoreprocessor.com/HistoryService')
    const store = sceneService<StoreShape>('@hypercomb.social/Store')
    if (!history || !store) return { has: false, text: '' }
    const layer = await history.currentLayerAt(await history.sign({ explorerSegments: () => segments }))
    const held = layer?.[PAGE_SLOT]
    const sig = Array.isArray(held) ? held[0] : held
    if (typeof sig !== 'string' || !sig) return { has: false, text: '' }
    const words = await store.getResource(sig)
    // A page that was emptied still has its slot: it is empty, not missing.
    return { has: true, text: words ? (await words.text()).replace(/\s+$/, '') : '' }
  }

  async #keepNow(home: readonly string[], text: string): Promise<void> {
    const committer = sceneService<CommitterShape>('@diamondcoreprocessor.com/LayerCommitter')
    const store = sceneService<StoreShape>('@hypercomb.social/Store')
    const label = home.at(-1)
    if (!committer || !store || !label) return
    try {
      // An emptied page is kept as empty words, not as no slot: a slot with
      // nothing in it is dropped from the layer, and the page would read as
      // never written.
      const sig = await store.putResource(new Blob([text], { type: 'text/plain' }))
      // Only the page slot is named, so nothing else on the tile is touched;
      // the value is a signature, never a name to resolve.
      await committer.update([...home], { name: label, [PAGE_SLOT]: [sig] }, new Set())
    } catch (error) {
      console.warn('[journal-scene] the words could not be kept:', error)
      EffectBus.emit('activity:log', { message: 'The words on the scroll could not be kept', icon: 'error' })
    }
  }
}

export interface SceneDrafts {
  /** The draft the scene writes through. One serves every scene it makes. */
  make(): SceneDraft
}

export const sceneDraft: SceneDrafts = {
  make: () => new PageDraft(),
}
