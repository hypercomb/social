// games/bubble/bubble.drone.ts
//
// BubbleDrone — the Bubblebee game's on/off switch.
//
// The game is a self-contained overlay (shell/overlay.ts): a full-screen
// canvas that mounts above the hive and tears itself fully down on close. It
// never touches the hex grid or Pixi. This drone is the bridge to the shell:
// it opens and closes the overlay and announces whether the game is here and
// open, so the games launch group can show it. Sibling in shape to the
// SolomonDrone.
//
// Wiring contract (EffectBus, late-subscriber replay):
//   emits   `bubble:state`  { available: boolean, active: boolean }
//   emits   `keymap:hold`, `keymap:release`          ← the overlay, while it is up
//                                                      (transient, no replay)
//   emits   `activity:log`                           ← the overlay and the queen
//   listens `bubble:toggle`                          ← the launcher tile
//   listens `keymap:invoke` { cmd: 'bubble.toggle' } ← an optional shortcut
//   listens `behavior:enablement-changed`            ← the Beehaviors roster
//
// A game is a BEHAVIOUR in the roster, switched by the kind `game:bubble`
// (games/game-enablement.ts). Off means dormant: `available: false` takes it
// out of the launch group, `gameDormant` greys the launcher tile (hidden,
// never removed — unhiding it relights `behaviorKind`), and an overlay that
// happens to be open closes itself the moment the light goes out.
//
// Open state is session-only (NOT persisted): a game re-opening on every
// reload would be hostile. The toggle drives it explicitly.
//
// The parts registry: this bee registers the one BubblePartsRegistry under
// BUBBLE_PARTS_IOC_KEY, where the pack bees find it, and adds the game's
// built-in rows and the hive's rounds as two small suppliers whose rows load
// only when a composition asks for them.

import { Drone, EffectBus } from '@hypercomb/core'
import { gameKind, isGameDormant, onEnablementChanged } from '../game-enablement.js'
import { LazyOverlay } from '../lazy-overlay.js'
import { BubbleQueenBee } from './bubble.queen.js'
import { BUBBLE_GAME_ID, BUBBLE_ICON, BUBBLE_TAGLINE, BUBBLE_TITLE } from './identity.js'
import { BUBBLE_PARTS_IOC_KEY, type PartSupplier } from './parts/parts-key.js'
import { bubbleParts } from './parts/parts-registry.js'
import type { BubbleOverlay, BubbleOverlayOptions } from './shell/overlay.js'

/** The game's own rows: the section, the worlds and the items. No switch: it goes when the game goes. */
const BUILT_IN_SUPPLIER: PartSupplier = {
  name: 'built-in',
  label: 'Built into the game',
  path: null,
  standing: 'built-in',
  load: async context => (await import('./parts/built-in.js')).builtInTexts(context),
}

/** The rounds laid out in the hive's own tiles. */
const HIVE_SUPPLIER: PartSupplier = {
  name: 'hive:bubblebee-v1',
  label: "Your hive's rounds",
  path: null,
  standing: 'hive',
  load: async context => (await import('./parts/hive-supplier.js')).hiveRoundTexts(context),
}

export class BubbleDrone extends Drone {
  readonly namespace = 'diamondcoreprocessor.com'
  override genotype = 'game'

  // Launch descriptor — read by the games launch-group aggregator (which
  // discovers games by enumerating `genotype: 'game'` bees in IoC, no roster).
  // gameId is the `<id>:toggle` effect prefix; gameIcon is a Material glyph.
  readonly gameId = BUBBLE_GAME_ID
  readonly gameLabel = BUBBLE_TITLE
  readonly gameIcon = BUBBLE_ICON

  public override description = `${BUBBLE_TITLE}: ${BUBBLE_TAGLINE} Open it from the games group or with /bubble.`

  protected override listens = ['bubble:toggle', 'keymap:invoke']
  protected override emits = ['bubble:state', 'keymap:hold', 'keymap:release', 'activity:log']

  // The game itself loads when it opens (lazy-overlay.ts): this bee stays
  // small, and nothing of the game arrives until somebody plays it. The
  // options of the open that asked for it are read when the overlay is made.
  readonly #overlay = new LazyOverlay<BubbleOverlay>(
    () => import('./shell/overlay.js').then(m => (onClose: () => void) => new m.BubbleOverlay(onClose, this.#takeOptions())),
    () => this.close(),
    () => this.#emitState(),
  )
  #options: BubbleOverlayOptions = {}
  #wired = false
  #unsubs: (() => void)[] = []

  constructor() {
    super()
    for (const supplier of [BUILT_IN_SUPPLIER, HIVE_SUPPLIER]) {
      bubbleParts.add(supplier)
      this.own(() => bubbleParts.remove(supplier.name))
    }
    // Wire at construction so the game announces itself the moment the
    // module loads — independent of the first processor pulse. Idempotent
    // with the heartbeat re-wire below.
    this.#wire()
  }

  protected override sense = (): boolean => true

  protected override heartbeat = async (): Promise<void> => {
    this.#wire()
  }

  #wire(): void {
    if (this.#wired) return
    this.#wired = true

    this.#unsubs.push(
      EffectBus.on('bubble:toggle', () => this.toggle()),
      EffectBus.on<{ cmd?: string }>('keymap:invoke', ({ cmd }) => {
        if (cmd === 'bubble.toggle') this.toggle()
      }),
      // The roster flipped a light. Re-announce (the game leaves the launch
      // group when it goes dormant) and close if it is open — a game left
      // running above the hive after being switched off is the contradiction
      // "one switch, one meaning" exists to forbid.
      onEnablementChanged(() => {
        if (this.gameDormant) this.close()
        else this.#emitState()
      }),
    )
    // Announce availability (replayed to late subscribers).
    this.#emitState()
    ;(window as unknown as { __bubble?: BubbleDrone }).__bubble = this
  }

  // ── public API ───────────────────────────────────────────

  /** Switched off in the Beehaviors roster (kind `game:bubble`). Read by
   *  the shell's launch group off this bee, which keeps the launcher tile
   *  on the page as a HIDDEN tile — the shell never has to know the kind. */
  public get gameDormant(): boolean { return isGameDormant(this.gameId) }

  /** The roster kind this game's light is. The launch group relights it
   *  when the participant unhides the dormant tile, without spelling it. */
  public get behaviorKind(): string { return gameKind(this.gameId) }

  /** Open, or still loading after an open — either way it is on its way. */
  public isActive(): boolean { return this.#overlay.isActive() }

  /** Load the game's code without opening it: the seam for a preloader that
   *  knows where the participant is and which games are near. */
  public prefetch(): Promise<void> { return this.#overlay.prefetch().then(() => undefined) }

  public toggle(): boolean {
    if (this.isActive()) { this.close(); return false }
    this.open()
    // NOT an unconditional true: open() refuses while the light is out,
    // and every caller words its message from this answer.
    return this.isActive()
  }

  /** Open the game: at its title screen, or straight into a one-bee game at
   *  round `options.startNumber` (from 1, bonus rooms not counted). Asked for
   *  a round while it is open, it starts over there. */
  public open(options: BubbleOverlayOptions = {}): void {
    // The roster's light is the outer gate: dormant means this game is not
    // here at all — no launcher tile, nothing to open.
    if (this.gameDormant) return
    if (this.isActive()) {
      if (options.startNumber === undefined) return
      this.close()
    }
    this.#options = options
    this.#overlay.open()
    // Tell overlays/screensaver the hive is covered (suspends the idle saver).
    window.dispatchEvent(new CustomEvent('portal:open', { detail: { target: 'bubble' } }))
    this.#emitState()
  }

  public close(): void {
    if (!this.#overlay.close()) { this.#emitState(); return }
    window.dispatchEvent(new CustomEvent('portal:closed', { detail: { target: 'bubble' } }))
    this.#emitState()
  }

  #takeOptions(): BubbleOverlayOptions {
    const options = this.#options
    this.#options = {}
    return options
  }

  #emitState(): void {
    EffectBus.emit('bubble:state', { available: !this.gameDormant, active: this.isActive() })
  }

  protected override dispose = (): void => {
    this.close()
    for (const u of this.#unsubs) { try { u() } catch { /* ignore */ } }
    this.#unsubs = []
  }
}

const _bubble = new BubbleDrone()
window.ioc.register('@diamondcoreprocessor.com/BubbleDrone', _bubble)

// The one parts registry, where every pack bee adds its supplier.
window.ioc.register(BUBBLE_PARTS_IOC_KEY, bubbleParts)

// The bee wires: the queen is a dependency and never registers itself.
window.ioc.register('@diamondcoreprocessor.com/BubbleQueenBee', new BubbleQueenBee())
