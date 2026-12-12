// games/solomon/shell/scene-runtime.ts
//
// A picture scene as a place on the path: one painted picture filling the
// view, each spot on it an entrance. Choosing a spot with something seated
// behind it goes in through the shell's one gateway, zooming into the spot;
// a spot with nothing behind it says its words and is recorded as found.
// Coming back out, focus returns to the spot you took.

import type { MoveInput } from '../places/chamber.js'
import { splitEntranceKey, type PlaceSeed, type StorySeat } from '../places/place.js'
import type { SceneDefinition } from '../places/scene-format.js'
import { sceneById } from '../places/scenes.js'
import type { VeilDirection, VeilLeg } from './place-veil.js'
import type { PlaceRuntime, RuntimeArrival, RuntimeShell } from './place-runtimes.js'
import { SceneView, type SceneViewOptions } from './scene-view.js'

/** Said at the way in when the game holds no scene by that name. */
export const SCENE_NOT_PAINTED = 'This picture is not painted yet.'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)

export class SceneRuntime implements PlaceRuntime {
  readonly place: string
  readonly host: HTMLElement
  readonly scene: SceneDefinition | null
  readonly view: SceneView | null
  readonly #shell: RuntimeShell

  constructor(host: HTMLElement, shell: RuntimeShell, place: string, options: SceneViewOptions = {}) {
    this.host = host
    this.#shell = shell
    this.place = place
    this.scene = sceneById(place)
    this.view = this.scene
      ? new SceneView(this.scene, {
        seated: spot => shell.seat(place, spot)?.name ?? null,
        enter: spot => shell.enter(place, spot),
        found: spot => shell.found(place, spot),
      }, options)
      : null
    this.view?.mount(host)
  }

  get shell(): RuntimeShell { return this.#shell }

  /** A painted scene is ready at once; a missing one says so and stays shut. */
  prepare(_seat: StorySeat, _cancelled: () => boolean): true | string { return this.view ? true : SCENE_NOT_PAINTED }
  canResume(): boolean { return this.view !== null }

  /** From above, nothing is in reach and the scene holds focus; from below,
   *  the spot you came back out of is in reach and focused. */
  show(arrival: RuntimeArrival): void {
    this.host.hidden = false
    const view = this.view
    if (!view) return
    view.settle()
    if (arrival.from === 'above') { view.rememberEntered(null); view.focusScene(); return }
    if (arrival.from === 'below') {
      const split = splitEntranceKey(arrival.via)
      const spot = split && split.place === this.place ? split.entrance : null
      if (spot && this.scene!.spots.some(candidate => candidate.id === spot)) {
        view.rememberEntered(spot)
        view.highlightSpot(spot, true)
      } else view.focusScene()
      return
    }
    const focus = view.highlighted
    if (focus) view.highlightSpot(focus, true)
    else view.focusScene()
  }

  hide(): void {
    this.host.hidden = true
    this.view?.settle()
  }

  update(dt: number, input: MoveInput): void { this.view?.update(dt, input) }
  interact(): void { this.view?.interact() }
  cast(): void {}
  key(key: string, down: boolean, repeat: boolean): boolean { return this.view?.key(key, down, repeat) ?? false }
  get isDialogOpen(): boolean { return false }
  closeDialog(): void {}

  exportFacts(): unknown { return { version: 1, focus: this.view?.highlighted ?? null } }

  /** Strict: anything but `{ version: 1, focus }` with a known spot (or null) is refused and changes nothing. */
  restoreFacts(raw: unknown): void {
    if (!isRecord(raw) || !this.view) return
    const keys = Object.keys(raw)
    if (raw['version'] !== 1 || keys.length !== 2 || !keys.includes('focus')) return
    const focus = raw['focus']
    if (focus === null) { this.view.highlightSpot(null, false); this.view.rememberEntered(null); return }
    if (typeof focus !== 'string' || !this.scene!.spots.some(spot => spot.id === focus)) return
    this.view.highlightSpot(focus, false)
    // The spot in reach at a save is the one taken last: coming back out
    // after a resume, the veil zooms from it, not from the middle.
    this.view.rememberEntered(focus)
  }

  leaveLeg(direction: VeilDirection, at?: { readonly x: number; readonly y: number }): VeilLeg | null {
    return this.view?.leaveLeg(direction, at) ?? null
  }
  arriveLeg(direction: VeilDirection): VeilLeg | null { return this.view?.arriveLeg(direction) ?? null }

  seed(): PlaceSeed { return this.view?.seed() ?? { cols: 1, rows: 1, rgb: new Uint8ClampedArray(3) } }
  anchor(feature: string): { readonly x: number; readonly y: number } | null { return this.view?.anchor(feature) ?? null }

  dispose(): void {
    this.view?.dispose()
    this.host.remove()
  }
}
