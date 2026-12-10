// games/solomon/shell/tower-runtime.ts
//
// The Tower as a place on the path: five worlds of ten rooms each, climbed
// from its foot. A stub until the Tower is built: it refuses to open, so the
// door says so and the traveller stays where they are.

import type { MoveInput } from '../places/chamber.js'
import type { PlaceSeed, StorySeat } from '../places/place.js'
import type { HexwrightOptions } from '../hive/options-doc.js'
import type { bestDoc, keepsakesDoc, runDoc } from '../hive/tower-docs.js'
import type { HexwrightContent } from '../hive/content-pools.js'
import type { PartsSwitch } from '../parts/parts-switch.js'
import type { VeilDirection, VeilLeg } from './place-veil.js'
import type { PlaceRuntime, RuntimeArrival, RuntimeShell } from './place-runtimes.js'

/** The Tower's records. */
export interface TowerDocs {
  /** The climb kept in one save slot. */
  run(slot: number): ReturnType<typeof runDoc>
  best(): ReturnType<typeof bestDoc>
  keepsakes(): ReturnType<typeof keepsakesDoc>
}

/** What the shell hands the Tower. */
export interface TowerServices {
  readonly docs: TowerDocs
  /** The content a climb is composed from. */
  readonly content: HexwrightContent
  /** Which members are switched off. */
  readonly parts: PartsSwitch
  /** The participant's game options as they stand now. */
  readonly options: () => HexwrightOptions
  /** Plays one sound word at a strength (1 is as made). */
  readonly sound: (word: string, strength?: number) => void
  /** A member's signature: SHA-256 of its bytes. */
  readonly sign: (bytes: ArrayBuffer) => Promise<string>
}

/** Said at the door until the Tower is built. */
export const TOWER_NOT_BUILT = 'The tower is not built yet.'

export class TowerRuntime implements PlaceRuntime {
  readonly place = 'hexwright-tower'
  readonly host: HTMLElement
  readonly #shell: RuntimeShell
  readonly #services: TowerServices

  constructor(host: HTMLElement, shell: RuntimeShell, services: TowerServices) {
    this.host = host
    this.#shell = shell
    this.#services = services
  }

  get shell(): RuntimeShell { return this.#shell }
  get services(): TowerServices { return this.#services }

  prepare(_seat: StorySeat, _cancelled: () => boolean): true | string { return TOWER_NOT_BUILT }
  canResume(): boolean { return false }
  show(_arrival: RuntimeArrival): void { this.host.hidden = false }
  hide(): void { this.host.hidden = true }
  update(_dt: number, _input: MoveInput): void {}
  interact(): void {}
  cast(): void {}
  key(_key: string, _down: boolean, _repeat: boolean): boolean { return false }
  get isDialogOpen(): boolean { return false }
  closeDialog(): void {}
  /** A room or a landing steps back to the foot; at the foot there is nowhere to step. */
  stepBack(): boolean { return false }
  exportFacts(): unknown { return { version: 1 } }
  restoreFacts(_raw: unknown): void {}
  leaveLeg(_direction: VeilDirection, _at?: { readonly x: number; readonly y: number }): VeilLeg | null { return null }
  arriveLeg(_direction: VeilDirection): VeilLeg | null { return null }
  seed(): PlaceSeed { return { cols: 1, rows: 1, rgb: new Uint8ClampedArray(3) } }
  anchor(_feature: string): { readonly x: number; readonly y: number } | null { return null }
  dispose(): void { this.host.remove() }
}
