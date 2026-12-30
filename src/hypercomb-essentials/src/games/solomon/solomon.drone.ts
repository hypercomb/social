// games/solomon/solomon.drone.ts
//
// SolomonDrone — owns the Solomon's Kingdom game overlay's on/off lifecycle. The
// class, its IoC key and the game id `solomon` are persisted words and keep
// their spelling; the player-facing title is Solomon's Kingdom.
//
// The adventure mounts above the hive (shell/overlay.ts). Its room squares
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
//
// It also registers what the game shows outside its own code: both command
// words' queens, the parts registry, the parts catalog the look view reads,
// and the look view's shell surface. And what the overworld takes from the
// pools: the people, secrets, place stages and chest finds written as notes
// on lit tiles, offered on Publish (solomon-world.ts).

import { Drone, EffectBus } from '@hypercomb/core'
import { COMMAND_WORDS, GAME_ID, SOLOMONS_KINGDOM_CATALOG_KEY } from './identity.js'
import { SolomonsKingdomQueenBee, SolomonQueenBee } from './solomon.queen.js'
import { gameKind, isGameDormant, onEnablementChanged } from '../game-enablement.js'
import type { SolomonLabyrinthOverlay } from './shell/overlay.js'
import { LazyOverlay } from '../lazy-overlay.js'
import { SOLOMONS_KINGDOM_PARTS_KEY, solomonsKingdomParts } from './parts/parts-registry.js'
import { BUILT_IN_SUPPLIER } from './parts/built-in-supplier.js'
import type { CatalogFamily, GameCatalog } from './hive/catalog.js'
import { registerPoolContribution } from '../../pools/pool-contributions.js'
import { livingWorldContributions } from './solomon-world.js'

/** Where `/solomons-kingdom tower` goes: the Tower's place id (places/places.ts). */
const TOWER_PLACE_ID = 'solomons-kingdom-tower'
/** The look view's tag, also its shell surface's name. */
const LOOK_SURFACE = 'hc-game-look'
/** The look view's place among the shell's surfaces. */
const LOOK_SURFACE_ORDER = 520

export class SolomonDrone extends Drone {
  readonly namespace = 'diamondcoreprocessor.com'
  override genotype = 'game'

  // Launch descriptor — read by the games launch-group aggregator (which
  // discovers games by enumerating `genotype:'game'` bees in IoC, no roster).
  // gameId is the `<id>:toggle` effect prefix; gameIcon is a Material glyph.
  // gameLabel is the /games launcher cell's name. Its stable gameId lets the
  // launcher reconcile a renamed title to one live tile after modules load.
  readonly gameId = GAME_ID
  readonly gameLabel = "Solomon's Kingdom"
  readonly gameIcon = 'castle'
  // The game's other command words. They share the game's one light in the
  // roster (word-enablement.ts), so `/solomons-kingdom` goes dark with the game.
  readonly gameWords: readonly string[] = COMMAND_WORDS.filter(word => word !== GAME_ID)

  public override description =
    "Solomon's Kingdom — walk Hexmere, learn its clues, set the hexagon's wedges, and climb the Tower room by room."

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

  /** Open the overlay and go straight to the Tower's foot. */
  public openTower(): void {
    this.open()
    if (!this.gameDormant) this.#overlay.open(overlay => overlay.goTo(TOWER_PLACE_ID))
  }

  /** Opens the shell's look view on the game's parts, without opening the
   *  game; the view's code arrives with the game's, only now. */
  public async openLook(): Promise<void> {
    if (this.gameDormant) return
    const shell = await import('./shell/overlay.js')
    shell.openShellLook()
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

/** The look view's catalog, under one key for the page's life (IoC keeps the
 *  first instance a key is given). The game hands in its own catalog when it
 *  has one; until then the view lists nothing. It says 'change' when the held
 *  catalog does, and when another is handed in. */
class SolomonsKingdomCatalogHolder extends EventTarget implements GameCatalog {
  #held: GameCatalog | null = null
  readonly #relay = (): void => { this.dispatchEvent(new CustomEvent('change')) }

  families(): readonly CatalogFamily[] { return this.#held?.families() ?? [] }

  /** Present only while the held catalog may switch a part. */
  get toggle(): ((id: string, on: boolean) => void) | undefined {
    const held = this.#held
    return held?.toggle ? (id, on) => held.toggle?.(id, on) : undefined
  }

  /** Hand in the game's catalog, or null to let it go. */
  hold(catalog: GameCatalog | null): void {
    if (catalog === this.#held) return
    this.#held?.removeEventListener('change', this.#relay)
    this.#held = catalog
    catalog?.addEventListener('change', this.#relay)
    this.#relay()
  }
}

const _solomon = new SolomonDrone()
window.ioc.register('@diamondcoreprocessor.com/SolomonDrone', _solomon)

// The bee wires: the queens are dependencies and never register themselves.
window.ioc.register('@diamondcoreprocessor.com/SolomonQueenBee', new SolomonQueenBee())
window.ioc.register('@diamondcoreprocessor.com/SolomonsKingdomQueenBee', new SolomonsKingdomQueenBee())

// The Tower's parts: the game's own members are always supplied; each pack
// bee waits for the registry and adds its own.
solomonsKingdomParts.add(BUILT_IN_SUPPLIER)
window.ioc.register(SOLOMONS_KINGDOM_PARTS_KEY, solomonsKingdomParts)

// The overworld's pools: a lit tile whose note is a person, a secret, a stage
// or a find leaves it in that family's pool when the participant publishes.
for (const contribution of livingWorldContributions()) registerPoolContribution(contribution)

// The look view: its catalog holder, and its home among the shell's surfaces.
// The element is defined by the code that first shows it, never at boot:
// `/solomons-kingdom look` (solomon.queen.ts) asks the drone, whose lazy shell
// defines it and opens it here.
window.ioc.register(SOLOMONS_KINGDOM_CATALOG_KEY, new SolomonsKingdomCatalogHolder())
window.ioc.whenReady('@hypercomb.social/ShellSurfaceRegistry', (registry: { add(surface: unknown): void }) => {
  try {
    registry.add({ name: LOOK_SURFACE, owner: '@diamondcoreprocessor.com/SolomonDrone', element: LOOK_SURFACE, order: LOOK_SURFACE_ORDER })
  } catch {
    // duplicate add (hot reload): the mounted surface is already live
  }
})
