// /cubes — the CUBES VIEW. The place you stand on shifted from hexagons into
// 3D: every tile a cube with an input face and an output face, the tiles it
// holds hung off its output — and the same cubes moved into a tree seen from
// the side, where each is a square (cubes-view.drone.ts).
//
//   /cubes        — open or close it
//   /cubes page   — the cubes at the page's own seats
//   /cubes side   — the same cubes as a tree, seen from the side
//   /cubes off    — back to the hexagons
//
// The side arrangement is the tree, but its word here is `side`: `tree` is a
// behaviour word of its own, and the command line runs every behaviour word
// on a line.
//
// The queen only turns the mode and says which arrangement. She never asks
// IoC for the view's bee by key — that would wake the sleeper on every load
// (scripts/passive-queen.ts).

import { QueenBee, EffectBus, I18N_IOC_KEY, type I18nProvider } from '@hypercomb/core'
import type { VisualBeeRegistry } from './visual-bee-registry.js'
import { ENABLEMENT_CHANGED, readGlobalOnKinds, seedCohortOn } from '../sharing/behavior-enablement.js'
import { CUBES_COHORT, CUBES_KIND, CUBES_VIEW } from '../presentation/tiles/cube-structure.js'

type ViewModeShape = { mode: string; setMode(next: string): void }

const get = <T,>(key: string): T | undefined =>
  (window as { ioc?: { get?: (k: string) => T } }).ioc?.get?.(key)

export class CubesQueenBee extends QueenBee {
  readonly namespace = 'diamondcoreprocessor.com'
  readonly command = 'cubes'
  override descriptionKey = 'slash.cubes'
  override description = 'Shift the page from hexagons into 3D cubes — each with an input and an output — or stand the same cubes as a tree seen from the side'
  override options = ['page', 'side', 'off']
  override examples = [
    { input: '/cubes', result: 'Opens or closes the cubes view' },
    { input: '/cubes side', result: 'The same cubes as squares, in a tree seen from the side' },
    { input: '/cubes page', result: 'The cubes back at the page’s own seats' },
  ]

  protected async execute(args: string): Promise<void> {
    const vm = get<ViewModeShape>('@hypercomb.social/ViewMode')
    if (!vm) return
    const [verb = ''] = args.trim().toLowerCase().split(/\s+/, 1)
    if (verb === 'off' || verb === 'close') {
      vm.setMode('hexagons')
      EffectBus.emit('activity:log', { message: this.#t('cubes.activity.back', 'Back to the hexagons'), icon: 'view_in_ar' })
      return
    }
    if (verb === 'page' || verb === 'side') {
      // Replayed to the bee when it wakes, so the word works on a closed view.
      EffectBus.emit('cubes:arrange', { arrangement: verb === 'side' ? 'tree' : 'page' })
      vm.setMode(CUBES_VIEW)
      EffectBus.emit('activity:log', {
        message: verb === 'side'
          ? this.#t('cubes.activity.side', 'The cubes as a tree, from the side')
          : this.#t('cubes.activity.page', 'The cubes at the page’s seats'),
        icon: 'view_in_ar',
      })
      return
    }
    const next = vm.mode === CUBES_VIEW ? 'hexagons' : CUBES_VIEW
    vm.setMode(next)
    EffectBus.emit('activity:log', {
      message: next === CUBES_VIEW
        ? this.#t('cubes.activity.shifted', 'Shifted the page into cubes')
        : this.#t('cubes.activity.back', 'Back to the hexagons'),
      icon: 'view_in_ar',
    })
  }

  /** A line for the activity log in the participant's language. The shell's
   *  `t()` answers the raw key on a miss, so that is what the fallback is
   *  chosen on. */
  #t(key: string, fallback: string): string {
    const value = get<I18nProvider>(I18N_IOC_KEY)?.t(key)
    return value && value !== key ? value : fallback
  }
}

const _cubes = new CubesQueenBee()
window.ioc.register('@diamondcoreprocessor.com/CubesQueenBee', _cubes)

/** A kind nobody has seen is globally off, and the view bee would hand the
 *  surface straight back to the hexagons. Light it once, after the on-list
 *  exists, and never on a hive that opened dark. */
const lightCubesOnce = (): void => {
  if (!readGlobalOnKinds()) return
  seedCohortOn(CUBES_COHORT, [CUBES_KIND])
}
lightCubesOnce()
EffectBus.on(ENABLEMENT_CHANGED, lightCubesOnce)

;(window as { ioc?: { whenReady?: <T>(k: string, cb: (v: T) => void) => void } }).ioc?.whenReady?.<VisualBeeRegistry>(
  '@diamondcoreprocessor.com/VisualBeeRegistry',
  registry => registry.register({
    view: CUBES_VIEW,
    slashCommand: '/cubes',
    iconName: 'view_in_ar',
    toggleIcon: 'view_in_ar',
    behavior: 'render',
    decorationKind: CUBES_KIND,
    labelKey: 'view.cubes',
    descriptionKey: 'view.cubes.description',
    queenKey: '@diamondcoreprocessor.com/CubesQueenBee',
    // The structure IS the place's own tiles — nothing to author first.
    attachable: true,
    // It reads the place you stand on and the rings under it; the mark does
    // not travel down the branch.
    scope: 'node',
    pheromones: ['platform:desktop', 'platform:mobile'],
  }),
)
