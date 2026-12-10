// games/solomon/solomon.drone.ts
//
// SolomonDrone — owns the Solomon's Key game overlay's on/off lifecycle.
//
// The adventure mounts above the hive (labyrinth-overlay.ts). Its room squares
// are native Hypercomb child layers, with session-local simulation and durable
// discoveries. This drone is the bridge to the shell: it
// surfaces the header toggle, opens/closes the overlay, and broadcasts its
// availability + active state so the command-line's header icon can reflect on
// / off.
//
// Wiring contract (EffectBus, late-subscriber replay):
//   emits  `solomon:state`  { available: boolean, active: boolean }
//   listens `solomon:toggle`                  ← header icon click
//   listens `keymap:invoke` { cmd:'solomon.toggle' } ← optional shortcut
//   listens `behavior:enablement-changed`     ← the Beehaviors roster
//
// A game is a BEHAVIOUR in the roster, switched by the kind `game:solomon`
// (games/game-enablement.ts). Off means dormant: `available:false` takes the
// header icon away, `gameDormant` greys the launcher tile (hidden, never
// removed — unhiding it relights `behaviorKind`), and an overlay
// that happens to be open closes itself the moment the light goes out.
//
// Open state is session-only (NOT persisted): a game overlay re-opening on
// every reload would be hostile. The toggle drives it explicitly.

import { Drone, EffectBus } from '@hypercomb/core'
import { SolomonQueenBee } from './solomon.queen.js'
import { gameKind, isGameDormant, onEnablementChanged } from '../game-enablement.js'
import type { SolomonLabyrinthOverlay } from './shell/overlay.js'
import { LazyOverlay } from '../lazy-overlay.js'
import { HEXWRIGHT_PARTS_KEY, hexwrightParts } from './parts/parts-registry.js'
import { BUILT_IN_SUPPLIER } from './parts/built-in-supplier.js'

export class SolomonDrone extends Drone {
  readonly namespace = 'diamondcoreprocessor.com'
  override genotype = 'game'

  // Launch descriptor — read by the games launch-group aggregator (which
  // discovers games by enumerating `genotype:'game'` bees in IoC, no roster).
  // gameId is the `<id>:toggle` effect prefix; gameIcon is a Material glyph.
  readonly gameId = 'solomon'
  readonly gameLabel = "Solomon's Key"
  readonly gameIcon = 'castle'

  public override description =
    "Solomon's Key — explore an overworld, learn clues, assemble shrines, and enter interconnected Hypercomb tile labyrinths."

  protected override listens = ['solomon:toggle', 'keymap:invoke']
  protected override emits = ['solomon:state']

  // The game itself loads when it opens (lazy-overlay.ts): this bee stays
  // small, and nothing of the game arrives until somebody plays it.
  readonly #overlay = new LazyOverlay<SolomonLabyrinthOverlay>(
    () => import('./shell/overlay.js').then(m => (onClose: () => void) => new m.SolomonLabyrinthOverlay(onClose)),
    () => this.close(),
    () => this.#emitState(),
  )
  #wired = false
  #unsubs: (() => void)[] = []

  constructor() {
    super()
    // Wire at construction so the header icon announces itself the moment the
    // module loads — independent of the first processor pulse. Idempotent with
    // the heartbeat re-wire below.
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
      EffectBus.on('solomon:toggle', () => this.toggle()),
      EffectBus.on<{ cmd?: string }>('keymap:invoke', ({ cmd }) => {
        if (cmd === 'solomon.toggle') this.toggle()
      }),
      // The roster flipped a light. Re-announce (the header icon leaves
      // when this game goes dormant) and close if it is open — a game
      // left running above the hive after being switched off is the
      // contradiction "one switch, one meaning" exists to forbid.
      onEnablementChanged(() => {
        if (this.gameDormant) this.close()
        else this.#emitState()
      }),
    )
    // Announce availability so the header icon appears (replayed to late subs).
    this.#emitState()
    ;(window as unknown as { __solomon?: SolomonDrone }).__solomon = this
  }

  // ── public API ───────────────────────────────────────────

  /** Switched off in the Beehaviors roster (kind `game:solomon`). Read by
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

  public open(): void {
    // The roster's light is the outer gate: dormant means this game is not
    // here at all — no header icon, no launcher tile, nothing to open.
    if (this.gameDormant || this.isActive()) return
    this.#overlay.open()
    // Tell overlays/screensaver the hive is covered (suspends the idle saver).
    window.dispatchEvent(new CustomEvent('portal:open', { detail: { target: 'solomon' } }))
    this.#emitState()
  }

  /** Open the overlay straight into the level designer. */
  public openDesigner(): void {
    this.open()
    if (!this.gameDormant) this.#overlay.open(overlay => overlay.showDesigner())
  }

  public close(): void {
    if (!this.#overlay.close()) { this.#emitState(); return }
    window.dispatchEvent(new CustomEvent('portal:closed', { detail: { target: 'solomon' } }))
    this.#emitState()
  }

  #emitState(): void {
    EffectBus.emit('solomon:state', { available: !this.gameDormant, active: this.isActive() })
  }

  protected override dispose = (): void => {
    this.close()
    for (const u of this.#unsubs) { try { u() } catch { /* ignore */ } }
    this.#unsubs = []
  }
}

const _solomon = new SolomonDrone()
window.ioc.register('@diamondcoreprocessor.com/SolomonDrone', _solomon)

// The bee wires: the queen is a dependency and never registers itself.
window.ioc.register('@diamondcoreprocessor.com/SolomonQueenBee', new SolomonQueenBee())

// The Tower's parts: the game's own members are always supplied; each pack
// bee waits for the registry and adds its own.
hexwrightParts.add(BUILT_IN_SUPPLIER)
window.ioc.register(HEXWRIGHT_PARTS_KEY, hexwrightParts)
