// games/solomon/hive/catalog.ts
//
// The game's parts as the look view lists them: by family, each row with its
// name, note, where it came from, whether it is on, and a live painter. The
// one text source for a part: tooltips, the items table and the look view all
// read `partText`. A stub until the catalog is written: it lists nothing.

import type { HexwrightContent } from './content-pools.js'

export type PartFamily = 'hero' | 'foes' | 'bosses' | 'items' | 'charms' | 'keepsakes' | 'offers' | 'rooms' | 'worlds' | 'places' | 'tunes'
export type PartSource = 'built-in' | 'pack' | 'own' | 'offered'

export interface CatalogRow {
  readonly id: string
  readonly family: PartFamily
  readonly name: string
  readonly note: string
  readonly source: PartSource
  readonly on: boolean
  draw(ctx: CanvasRenderingContext2D, size: number, time: number): void
  /** Tunes only: a play button. */
  play?(): void
}

export interface CatalogFamily {
  readonly id: PartFamily
  readonly name: string
  readonly rows: readonly CatalogRow[]
}

/** Dispatches 'change' when a part comes, goes, or is switched. */
export interface GameCatalog extends EventTarget {
  families(): readonly CatalogFamily[]
  /** Present only where this side may switch a part. */
  toggle?(id: string, on: boolean): void
}

/** The painters the catalog draws its rows with, each by look word. */
export interface CatalogPainters {
  hero(ctx: CanvasRenderingContext2D, look: string, size: number, time: number): void
  foe(ctx: CanvasRenderingContext2D, look: string, size: number, time: number): void
  boss(ctx: CanvasRenderingContext2D, look: string, size: number, time: number): void
  item(ctx: CanvasRenderingContext2D, look: string, size: number, time: number): void
}

class EmptyCatalog extends EventTarget implements GameCatalog {
  families(): readonly CatalogFamily[] { return [] }
}

export function hexwrightCatalog(_content: HexwrightContent, _painters: CatalogPainters): GameCatalog {
  return new EmptyCatalog()
}

/** A part's name and note, the one description it has. */
export function partText(_id: string): { readonly name: string; readonly note: string } | null {
  return null
}
