// games/bubble/look/look.drone.ts
//
// THE LOOK: Bubblebee's own view of its parts (worlds, rounds, items, bosses,
// mazes, keepsakes, tasks, ladders, the shop and a run's preview), opened
// from the hosts desk's "Open its view" or from the game's options. The bee
// registers its surface by tag at boot and loads nothing else: the element,
// its painters and its words arrive on the first open.
//
//   lookPaths / openLook(path)   the desk's census: which package paths this
//                                view draws, and how to open it on one
//   openEmbedded(host, context)  the in-game home, inside the options slot
//
// Wiring contract (EffectBus):
//   emits `bubble-look:render` { open, path }   state, replayed: the element
//                                                upgrades and catches up

import { BeeState, Drone, I18N_IOC_KEY, type I18nProvider } from '@hypercomb/core'
import type { GameReadout } from '../engine/types.js'
import type { PlannedCampaign } from '../parts/plan.js'

/** The element's tag, spelled here so the view stays off the boot path. */
const LOOK_SURFACE = 'hc-bubble-look'
const LOOK_OWNER = '@diamondcoreprocessor.com/BubbleLookDrone'
const SHELL_SURFACE_REGISTRY_KEY = '@hypercomb.social/ShellSurfaceRegistry'
/** The look's words live under this namespace in the host's catalogs. */
const LOOK_NAMESPACE = 'bubblebee'
/** After the caption (520) and the adopt queue (530). */
const LOOK_ORDER = 540

/** The part of the shell's surface registry this bee uses. */
interface LookSurfaceRegistry {
  add(surface: { name: string; owner: string; element: string; order: number }): void
  remove(name: string): void
}

/** What the game hands the look when it opens inside the options. */
export interface LookContext {
  readonly game: () => GameReadout | null
  readonly plan: () => PlannedCampaign | null
  readonly honey: () => number
  /** Back to the options. */
  readonly back: () => void
  /** Saves the honey jar: before a restart, and before the hosts desk takes over (§1.48). */
  readonly saveJar?: () => Promise<void>
  /** Closes the game, for the hosts desk to open in its place (§1.48). */
  readonly closeGame?: () => void
}

type LookView = typeof import('./look.view.js')
let view: Promise<LookView> | null = null
/** The element and its words, once: defined on the first open, never at boot. */
const loadLook = (): Promise<LookView> => view ??= Promise.all([import('./look.view.js'), import('./look.words.js')]).then(([module, words]) => {
  if (!customElements.get(LOOK_SURFACE)) customElements.define(LOOK_SURFACE, module.BubbleLookElement)
  window.ioc.whenReady<I18nProvider>(I18N_IOC_KEY, i18n => {
    for (const [locale, catalog] of Object.entries(words.LOOK_WORDS)) i18n.registerTranslations(LOOK_NAMESPACE, locale, { ...catalog })
  })
  return module
}).catch(error => { view = null; throw error })

export class BubbleLookDrone extends Drone {
  readonly namespace = 'diamondcoreprocessor.com'
  public override description = 'Bubblebee parts: the worlds, rounds and items the game plays, and their switches'
  protected override emits = ['bubble-look:render']

  /** The package paths this view draws (the desk's census reads it). */
  readonly lookPaths: readonly string[] = ['games/bubble']

  constructor() {
    super()
    window.ioc.whenReady<LookSurfaceRegistry>(SHELL_SURFACE_REGISTRY_KEY, registry => {
      if (this.state === BeeState.Disposed) return
      try {
        registry.add({ name: LOOK_SURFACE, owner: LOOK_OWNER, element: LOOK_SURFACE, order: LOOK_ORDER })
      } catch {
        // A second add (a reload of this bee): the surface is already up.
      }
      this.own(() => registry.remove(LOOK_SURFACE))
    })
  }

  /** Open the full-screen view on a package path. */
  openLook(path: string): void {
    void loadLook().then(() => {
      if (this.state === BeeState.Disposed) return
      this.emitEffect('bubble-look:render', { open: true, path })
    }, error => console.warn('[bubblebee] the parts view could not load', error))
  }

  /** The in-game home: the view inside `host`, reading the game through
   *  `context`. It takes none of the full-screen contract and never hears
   *  `bubble-look:render`. Answers its closer. */
  async openEmbedded(host: HTMLElement, context: LookContext): Promise<() => void> {
    await loadLook()
    const element = document.createElement(LOOK_SURFACE) as HTMLElement & { context: LookContext | null }
    element.setAttribute('embedded', '')
    element.context = context
    host.append(element)
    return () => element.remove()
  }

  // The own() release above does the work; a bee with no dispose would make
  // switching it off reload the page.
  protected override dispose(): void {}
}

window.ioc.register(LOOK_OWNER, new BubbleLookDrone())
