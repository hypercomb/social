// scripts/journal-harness/stand-ins.ts
//
// A HIVE THAT IS NOT THERE. The journal scene is a bee: it asks IoC for the
// view mode, where the participant stands, the tile's traits, its layers and
// its words. In the harness there is no hive behind it, so each of those is a
// small thing in memory that answers from a fixture (fixtures.ts) and keeps
// nothing. The scene itself is the real one, unchanged.
//
// What is stood in for, by the key the scene asks for:
//
//   @hypercomb.social/ViewMode                    the mode, and a `change` when it moves
//   @hypercomb.social/Lineage                     where the participant stands
//   @hypercomb/Traits (core TRAITS_IOC_KEY)       the view's traits, and the tile's own
//   @diamondcoreprocessor.com/VisualBeeRegistry   where the scene's bee lists its view
//   @diamondcoreprocessor.com/LayerSlotRegistry   where it names its `page` slot
//   @diamondcoreprocessor.com/HistoryService      the layer at a route, a layer by signature
//   @hypercomb.social/Store                       words by signature
//   @diamondcoreprocessor.com/LayerCommitter      a save (kept for the page's life only)
//   @diamondcoreprocessor.com/NotesService        no notes
//   @diamondcoreprocessor.com/ModeRegistry        where the scene says its view is up (heard, not kept)
//
// Left out on purpose, because the scene runs without them: the back gesture,
// the words provider (the scene falls back to its own English) and the cigar
// catalogue.
//
// Signatures are real ones (SHA-256 of the content), so the scene's own rule
// (a slot holds a signature, never the words) is exercised as it stands.

import { TRAITS_IOC_KEY } from '@hypercomb/core'
import type { Fixture, FixtureTile } from './fixtures.js'

type Layer = { name: string; [slot: string]: unknown }
type Declared = string | { readonly word: string }

const PAGE_SLOT = 'page'
export const HEXAGONS = 'hexagons'

async function sign(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('')
}

class ViewModeStandIn extends EventTarget {
  #mode = HEXAGONS

  get mode(): string { return this.#mode }

  setMode(next: string): void {
    if (next === this.#mode) return
    this.#mode = next
    this.dispatchEvent(new CustomEvent('change'))
  }
}

class LineageStandIn extends EventTarget {
  #segments: string[] = []

  explorerSegments = (): readonly string[] => [...this.#segments]

  go(segments: readonly string[]): void {
    this.#segments = [...segments]
    this.dispatchEvent(new CustomEvent('change'))
  }
}

export class StandInHive {
  readonly viewMode = new ViewModeStandIn()
  readonly lineage = new LineageStandIn()

  /** Every question the scene has put to the hive. A count that has stopped
   *  moving says the scene has finished reading. */
  #asks = 0
  readonly #layersAt = new Map<string, Layer>()
  readonly #layersBySig = new Map<string, Layer>()
  readonly #words = new Map<string, string>()
  readonly #views = new Map<string, { traits?: readonly Declared[] }>()
  readonly #slots: string[] = []
  #given: { route: string; words: readonly string[] } = { route: '', words: [] }

  get asks(): number { return this.#asks }
  get slots(): readonly string[] { return [...this.#slots] }

  /** The traits a view declared when its bee listed it. */
  traitsOf(view: string): string[] {
    return (this.#views.get(view)?.traits ?? []).map(item => (typeof item === 'string' ? item : item.word))
  }

  /** Put every stand-in where the scene will look for it. */
  install(): void {
    const ioc = window.ioc
    ioc.register('@hypercomb.social/ViewMode', this.viewMode)
    ioc.register('@hypercomb.social/Lineage', this.lineage)
    ioc.register(TRAITS_IOC_KEY, {
      declaredByView: (view: string) => { this.#asks++; return this.traitsOf(view).map(word => ({ word, own: true })) },
      traitsAt: async (segments: readonly string[]) => {
        this.#asks++
        return segments.join('/') === this.#given.route ? this.#given.words.map(word => ({ word, own: false })) : []
      },
      resolveAt: async () => [],
      fillerAt: async () => null,
    })
    ioc.register('@diamondcoreprocessor.com/VisualBeeRegistry', {
      register: (bee: { view: string; traits?: readonly Declared[] }) => { this.#views.set(bee.view, bee) },
      unregister: (view: string) => { this.#views.delete(view) },
      get: (view: string) => this.#views.get(view),
    })
    ioc.register('@diamondcoreprocessor.com/LayerSlotRegistry', {
      register: (entry: { slot: string }) => { if (!this.#slots.includes(entry.slot)) this.#slots.push(entry.slot) },
    })
    ioc.register('@diamondcoreprocessor.com/HistoryService', {
      sign: (lineage: { explorerSegments: () => readonly string[] }) => { this.#asks++; return this.#location(lineage.explorerSegments()) },
      currentLayerAt: async (location: string) => { this.#asks++; return this.#layersAt.get(location) ?? null },
      getLayerBySig: async (sig: string) => { this.#asks++; return this.#layersBySig.get(sig) ?? null },
    })
    ioc.register('@hypercomb.social/Store', {
      getResource: async (sig: string) => {
        this.#asks++
        const words = this.#words.get(sig)
        return words === undefined ? null : new Blob([words], { type: 'text/plain' })
      },
      putResource: async (blob: Blob) => { this.#asks++; return this.#keep(await blob.text()) },
    })
    ioc.register('@diamondcoreprocessor.com/LayerCommitter', {
      update: async (segments: readonly string[], layer: Layer) => {
        this.#asks++
        const location = await this.#location(segments)
        return this.#stand(location, { ...(this.#layersAt.get(location) ?? {}), ...layer })
      },
    })
    ioc.register('@diamondcoreprocessor.com/NotesService', {
      getNotesAtSegments: async () => { this.#asks++; return [] },
    })
    ioc.register('@diamondcoreprocessor.com/ModeRegistry', { enter: () => {}, exit: () => {} })
  }

  /** Make the hive a fixture's: its tiles, their words, and the traits its
   *  tile was given. Whatever was planted before is gone. */
  async plant(fixture: Fixture): Promise<void> {
    this.#layersAt.clear()
    this.#layersBySig.clear()
    this.#words.clear()
    this.#given = { route: fixture.at.join('/'), words: fixture.given ?? [] }
    const children: string[] = []
    for (const tile of fixture.tiles) children.push(await this.#plantTile(tile, [tile.name]))
    await this.#stand(await this.#location([]), children.length ? { name: '', children } : { name: '' })
  }

  async #plantTile(tile: FixtureTile, route: readonly string[]): Promise<string> {
    const layer: Layer = { name: tile.name }
    if (tile.page !== undefined) layer[PAGE_SLOT] = [await this.#keep(tile.page)]
    const children: string[] = []
    for (const child of tile.children ?? []) children.push(await this.#plantTile(child, [...route, child.name]))
    if (children.length) layer['children'] = children
    return this.#stand(await this.#location(route), layer)
  }

  /** A layer stands at a place, and is found by its own signature. */
  async #stand(location: string, layer: Layer): Promise<string> {
    const sig = await sign(JSON.stringify(layer))
    this.#layersAt.set(location, layer)
    this.#layersBySig.set(sig, layer)
    return sig
  }

  async #keep(words: string): Promise<string> {
    const sig = await sign(words)
    this.#words.set(sig, words)
    return sig
  }

  #location(segments: readonly string[]): Promise<string> {
    return sign(`route:${segments.join('/')}`)
  }
}
