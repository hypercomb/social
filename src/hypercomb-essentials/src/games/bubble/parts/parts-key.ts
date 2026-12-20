// games/bubble/parts/parts-key.ts
//
// THE PARTS KEY: the one atom a pack bee imports. It holds the registry's IoC
// key and the shapes a supplier and the kit share, and nothing else, so a
// pack bee costs this small file at boot and its rows load only when a
// composition asks for them. Every import here is a type.

import type { BossRoomSource, MazeSource, PartValue, WorldPackSource } from './parts-format.js'
import type { KeepsakeSetRow } from '../engine/types.js'

/** Where the bubble bee registers the one parts registry. */
export const BUBBLE_PARTS_IOC_KEY = '@diamondcoreprocessor.com/BubbleParts'

/** What turns a pack's TypeScript sources into row texts. The caller of a
 *  composition hands it over, so a pack never imports it. */
export interface PackKit {
  /** A world pack: its fixed rounds, pools, rooms, ladder and offer, with their place marks. */
  worldPackTexts(world: string, pack: WorldPackSource, context: SupplierContext): Promise<string[]>
  /** Boss rooms, each with its boss mark. */
  bossPackTexts(rooms: readonly BossRoomSource[], context: SupplierContext): Promise<string[]>
  /** Hive mazes, each with its maze mark. */
  mazePackTexts(mazes: readonly MazeSource[], context: SupplierContext): Promise<string[]>
  /** Keepsake sets, each with its keepsakes mark for its world. */
  keepsakePackTexts(sets: readonly { world: string; set: KeepsakeSetRow }[], context: SupplierContext): Promise<string[]>
  /** Rows that need no signature to be written: one canonical text each. */
  rowTexts<K extends 'section' | 'world' | 'item' | 'keepsakes' | 'offer' | 'task' | 'ladder'>(kind: K, rows: readonly PartValue[K][]): string[]
}

/** What a supplier is handed to build its rows. Signing is the host's: a
 *  supplier never hashes by hand. */
export interface SupplierContext {
  sign(text: string): Promise<string>
  readonly kit: PackKit
}

/** One source of rows: a pack bee, the hive's tiles, or the game's built-in rows. */
export interface PartSupplier {
  /** Unique: a pack's package path, 'hive:bubblebee-v1' or 'built-in'. */
  readonly name: string
  /** English, for the look ('Meadow rounds'). */
  readonly label: string
  /** The package path the hosts desk switches, or null (the hive's and the built-in rows have no switch). */
  readonly path: string | null
  /** 'pack' outranks 'hive' outranks 'built-in' where ids collide. */
  readonly standing: 'pack' | 'hive' | 'built-in'
  /** Its rows as text. Called at each composition; may import lazily. */
  load(context: SupplierContext): Promise<readonly string[]>
}

/** The part of the registry a pack bee uses. */
export interface PartsRegistrySlice {
  add(supplier: PartSupplier): void
  remove(name: string): void
}
