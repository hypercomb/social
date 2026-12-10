// games/solomon/shell/scene-runtime.ts
//
// A picture scene as a place on the path: one painted picture filling the
// view, each spot on it an entrance. A stub until the scenes are painted: it
// refuses to open, so the way in says so and the traveller stays put.

import type { MoveInput } from '../places/chamber.js'
import type { PlaceSeed, StorySeat } from '../places/place.js'
import type { VeilDirection, VeilLeg } from './place-veil.js'
import type { PlaceRuntime, RuntimeArrival, RuntimeShell } from './place-runtimes.js'

/** Said at the way in until the scene is painted. */
export const SCENE_NOT_PAINTED = 'This picture is not painted yet.'

export class SceneRuntime implements PlaceRuntime {
  readonly place: string
  readonly host: HTMLElement
  readonly #shell: RuntimeShell

  constructor(host: HTMLElement, shell: RuntimeShell, place: string) {
    this.host = host
    this.#shell = shell
    this.place = place
  }

  get shell(): RuntimeShell { return this.#shell }

  prepare(_seat: StorySeat, _cancelled: () => boolean): true | string { return SCENE_NOT_PAINTED }
  canResume(): boolean { return false }
  show(_arrival: RuntimeArrival): void { this.host.hidden = false }
  hide(): void { this.host.hidden = true }
  update(_dt: number, _input: MoveInput): void {}
  interact(): void {}
  cast(): void {}
  key(_key: string, _down: boolean, _repeat: boolean): boolean { return false }
  get isDialogOpen(): boolean { return false }
  closeDialog(): void {}
  exportFacts(): unknown { return { version: 1, focus: null } }
  restoreFacts(_raw: unknown): void {}
  leaveLeg(_direction: VeilDirection, _at?: { readonly x: number; readonly y: number }): VeilLeg | null { return null }
  arriveLeg(_direction: VeilDirection): VeilLeg | null { return null }
  seed(): PlaceSeed { return { cols: 1, rows: 1, rgb: new Uint8ClampedArray(3) } }
  anchor(_feature: string): { readonly x: number; readonly y: number } | null { return null }
  dispose(): void { this.host.remove() }
}
