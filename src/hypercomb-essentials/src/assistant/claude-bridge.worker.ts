// bridge/claude-bridge.worker.ts
import {
  Worker, EffectBus, normalizeCell, hypercomb, isSignature, SignatureService,
  isLocalClaudeBridgeConfigured, holdAwake,
  REMOTE_SUBMIT, formatRemoteSubmitOutcome, EXTERNAL_CALL,
  type ExternalCallOutcome, type ExternalCallRequest,
  BRIDGE_CODE_STORE_IOC_KEY, bridgeCodeStore,
  type RemoteSubmitRequest, type RemoteSubmitOutcome, type BridgeCodeStore,
} from '@hypercomb/core'
import { deliverTurnSig, newTileConvoId, readTurns, setConversationGoalReached } from './chat-thread.js'
import { appendStep, nextSeq as ledgerNextSeq, readSteps, runForAsk } from './chat-steps.js'
import { MUTATING_OPS, STEP_SILENT_OPS } from './bridge-ops.js'
import { ParkedLease, monotonicNow } from './bridge-parked.js'
import { lazyWindow } from './lazy-window.js'
import { readTilePropertiesAt, writeTilePropertiesAt, readOwnTilePropertiesAt, isParticipantImage, PARTICIPANT_MARK, SUBSTRATE_MARK } from '../editor/tile-properties.js'
import type { HistoryService } from '../history/history.service.js'
import type { LayerSlotRegistry } from '../history/layer-slot-registry.js'
import { inflate } from '../history/inflate.js'
import { LlmContextService, llmContextLens } from './llm-context.js'
import { mintSlice } from './context-slices.js'
import { extractPageRefSigs, collectSigsDeep } from '../sharing/decoration-closure.js'
import { markAuthored, markLayerAuthoredPageSigs } from '../sharing/authored-sigs.js'
import { mintBuildRecord } from '../history/builds-slot.js'
import { putSummary, listSummaryRuns, type FeedbackSummaryRecord } from './feedback-summaries.js'
import { compactBreaks, listBreaks, updateIssue } from './breaks.js'
import { readPublicBranches } from '../presentation/tiles/tile-public.js'
import { setHiveRoot } from '../sharing/hive-pointer.js'
import { bridgeMaySetRootKey, PUBLIC_CONTENT_HOSTS } from '../sharing/hive-link.js'
import { zoneDoor } from '../sharing/zone-door.js'
import { swarmDebugSnapshot } from './swarm-debug.js'

// Bridge protocol — matches @hypercomb/sdk/bridge
const BRIDGE_PORT = 2401
// Optional port override (`?claudeBridgePort=2411`) so a TEST stack — its own
// broker + its own renderer tab — can run the full ask loop in isolation
// without seizing the production broker's single renderer slot on 2401.
// Query-only (never persisted): an override is a per-tab, per-session choice.
const BRIDGE_PORT_QUERY_KEY = 'claudeBridgePort'

/** Per-cell context bag slot — value is a sig array. Each entry is a
 *  resource sig (a content file at the flat OPFS root; legacy
 *  `__resources__/` is a read-fallback) that the LLM should see when working
 *  on this cell (prior impls, chrome refs, examples, etc). Add/remove
 *  rewrites the array, the new bag sig replaces the old slot value, one
 *  cascade carries it up. Passive — no triggers; bridge `update` and
 *  `bag-add`/`bag-remove` are the writers. */
const CONTEXT_SLOT = 'context'

/** Whether the participant has opened the whole bridge again. Read only:
 *  the key is the participant's to set, by hand, and no op writes it. */
const BRIDGE_OPEN_KEY = 'hc:bridge:open'
const bridgeOpenToAll = (): boolean => {
  try { return window.localStorage.getItem(BRIDGE_OPEN_KEY) === 'all' } catch { return false }
}

type BridgeRequest = {
  id: string
  op: string
  /** `submit`, while the bridge carries lines only: who is asking, as the
   *  caller names itself. Shown on the command line before anything runs. */
  from?: string
  cells?: string[]
  all?: boolean
  cell?: string
  text?: string
  segments?: string[]
  /** Layer-as-primitive update payload. Caller passes `{ name, ...slots }`
   *  where each slot value is an array of strings. The receiver creates OPFS
   *  folders for any names in `children`, then calls `committer.update`. */
  layer?: { name?: string } & { [slot: string]: unknown }
  /** Resource bytes for `put-resource`. One of `text` / `base64` is required. */
  base64?: string
  /** `submit`: files that ride WITH the sentence, the remote twin of a drop.
   *  Each is stored by its own signature before the line runs, so the words
   *  name it by that signature (`website page <sig>`). `sig`, when given, must
   *  equal SHA-256 of the bytes or nothing runs. */
  files?: { name?: string; base64?: string; text?: string; sig?: string }[]
  /** `submit`: how long (ms) to keep listening for what the hive says after
   *  the line is dispatched. Default 1500, capped at ten minutes. */
  listen?: number
  /** `submit`: stop listening early. With it, `listen` is only the CEILING:
   *  the listen ends once the line has finished (or the hive has said
   *  something) and `quiet` ms pass with nothing more — a find that walks in
   *  0.3 s answers in about a second, not after the whole window — and the
   *  line may run for as long as `listen` rather than the default eight
   *  seconds. Absent, the window is held in full, as it always was. */
  quiet?: number
  /** Resource sig for `get-resource`. */
  sig?: string
  /** Bag manipulation. */
  slot?: string
  /** Explicit, deliberate replace. Without it `update` COMBINES (the owner's
   *  values stand, incoming only fills what is absent, children append) and
   *  `bag-set` refuses the `children` slot; `stamp` fills only absent keys. */
  replace?: boolean
  /** Optimization filter — `optimization-list` returns only entries
   *  whose top-level `kind` matches (e.g. `'qa'`). Layer slots are
   *  unrelated to this filter. Also used by `decoration-add` as the
   *  kind tag on the new decoration record. */
  kind?: string
  /** `optimization-list` kind:'ask' from a PARKED session: how often (ms) it
   *  will visit again. Each visit holds the claim for three intervals
   *  (bridge-parked.ts); a visit that says nothing claims nothing. */
  parked?: number
  /** `agents-announce`: the frontier bridges this machine can spawn, each an
   *  `llm-provider@1` spec with `shape: 'agent-bridge'`. */
  agents?: unknown[]
  /** Decoration record fields (decoration-add). */
  appliesTo?: string[]
  payload?: unknown
  mark?: string
  /** When true (decoration-add), drop existing decorations of the same
   *  kind from the cell's `decorations` slot before appending the new
   *  sig. Preserves the "one per kind" semantic for single-output bees
   *  like /website. */
  replaceKind?: boolean
  /** Build revision name (build-record). */
  label?: string
  /** build-record probe mode: seal + compare, never write (the
   *  atomicity audit's non-mutating check). */
  dryRun?: boolean
  /** How many entries to return (summary-list). Clamped receiver-side. */
  limit?: number
  /** `branch-public`: REFUSED. Marking a branch public is a participant act —
   *  it is the scope input of the signed vocabulary claim — so the op reads
   *  the marks and any attempt to set one is an error. */
  public?: boolean
  /** `hive-root-set`: colon-carrying index key (e.g. `install:essentials`). */
  key?: string
  /** `hive-root-set`: index host override (defaults to the standing public
   *  content endpoint). */
  host?: string
  /** THE AGENT LOOP THIS REQUEST IS A STEP OF. Present only when a responder
   *  has declared a run; absent means nothing is recorded and the op behaves
   *  exactly as it always did. Two fields on requests a responder already
   *  sends is the whole cost of a replayable loop — see chat-steps.ts.
   *
   *  Or ONE field: `{ ask }` names the ask being answered and this renderer
   *  resolves the run from the ask record (`runForAsk`) before the op routes
   *  — a chat ask's run lands in the chat's own bucket, anything else in
   *  `agent:<askSig>` as before. An explicit `{ convoId, id }` is honoured
   *  as it always was. */
  run?: { convoId?: string; id?: string; ask?: string }
  /** `thread-read`: also return the conversation's step ledger. */
  steps?: boolean
  /** `thread-read`: narrow the returned steps to one run. */
  runId?: string
  /** `inflate`: `'llm'` substitutes the token-compact projection cache
   *  (assistant/llm-context.ts) for any layer sig `inflate` would otherwise
   *  expand in full — a pool hit only; a miss falls through unchanged. */
  lens?: string
  /** `slice-create`: the slice's name and its chosen member signatures
   *  (assistant/context-slices.ts). */
  name?: string
  sigs?: string[]
}
type BridgeResponse = { id: string; ok: boolean; data?: unknown; error?: string }

const RECONNECT_MS = 3_000
/** How many of the bytes it put the bridge remembers as its own writes (#wrote). */
const WROTE_KEPT = 4096
// A tab that opted into the bridge but came up BEFORE the broker must keep
// dialling — that is the whole reason a renderer goes missing. Backing off to
// a ceiling is what keeps "keep dialling" from becoming a red console line
// every three seconds for the rest of the session.
const RECONNECT_CEILING_MS = 30_000
// A refused browser WebSocket is reported by Chromium before its `onerror`
// handler can run. The local dev server proxies these paths to the broker's
// HTTP health endpoint, so an opted-in tab can wait for a broker that is not
// running without issuing a refused localhost request from Chromium itself.
const BRIDGE_HEALTH_PATH = '/claude-bridge-health'
const TEST_BRIDGE_HEALTH_PATH = '/claude-bridge-health-2411'
const HEALTH_PROBE_DEADLINE_MS = 1_000

/** How long `submit` waits for the command line's receipt before answering
 *  `unknown`. The listener settles on every path, so this is a backstop
 *  against a wedge, never the normal exit.
 *
 *  IT ALSO KEEPS THE QUIET WINDOW FROM WEDGING. `submit` is in
 *  `#MUTATING_OPS` and `#quietDone` runs in a `finally`, so a promise that
 *  never settled would hold the participant's tile surface behind a quiet
 *  badge for the rest of the session — a far worse failure than the wrong
 *  answer this replaces. Every await here must have a ceiling.
 *
 *  ONLY A COMMON TONGUE SENTENCE ACTUALLY WAITS. Canonical slash, a refusal
 *  and any unmatched line all settle synchronously, so existing callers —
 *  which send slash grammar — keep their instant answer.
 *
 *  Set below the 10s deadline that carries `submit` in all three clients
 *  (scripts/bridge/bridge-cli.cjs, scripts/bridge-cli.cjs,
 *  hypercomb-cli/src/bridge/client.ts). It cannot satisfy every caller — the
 *  shortest socket timeout under scripts/bridge is 5s — so a genuinely slow
 *  sentence can still surface there as a client-side timeout. That belongs to
 *  the caller to raise; it is not a reason to go back to lying. */
const SUBMIT_DEADLINE_MS = 8_000
/** How long a sentence waits for the one before it before it speaks anyway. */
const SUBMIT_TURN_MS = 25_000

/** A hive route said in a line of text: `/people/betz`. */
const ROUTE_IN_TEXT = /\/[^\s,;:()"'“”]+/g

export class ClaudeBridgeWorker extends Worker {
  readonly namespace = 'diamondcoreprocessor.com'
  override genotype = 'assistant'

  public override description =
    'Claude CLI bridge — receives tile commands over WebSocket and executes against OPFS.'

  public override grammar = [
    { example: 'claude bridge' }
  ]

  public override effects = [] as const

  /** THE BYTES THIS BRIDGE PUT (`put-resource`), newest last. Only these are
   *  marked as this hive's own when a page writer names them (decoration-add,
   *  bag-set, bag-add, update). A request may name any signature the hive
   *  holds, a peer's page among them, and naming bytes never made them yours
   *  (inline-code-in-input-audit.md M1, 2026-11-28). Kept for this tab's life,
   *  the newest WROTE_KEPT: a build puts a page and dresses a tile with it
   *  moments later. */
  readonly #wrote = new Set<string>()

  #ws: WebSocket | null = null
  /** THE RENDERER STAYS AWAKE. This tab is the only thing that can answer
   *  the broker — read the hive, write a note, sign the install stamp — and
   *  the participant is usually looking at another tab while a session works.
   *  A hidden tab is slowed and frozen, so the socket flapped and every op
   *  timed out: a published revision sat with its stamp owed for hours
   *  (jwize's drive session, 2026-09-30). While the socket is open the tab
   *  holds the shared lock a browser does not freeze (core/stay-awake.ts). */
  #letSleep: (() => void) | null = null
  #timer: ReturnType<typeof setTimeout> | null = null
  #checkingHealth = false
  /** Consecutive attempts that did not reach an open socket. Reset by a
   *  successful handshake; the only input to the backoff. */
  #attempts = 0

  /** Warmup: subscribe to the explicit `claude-bridge:connect` event AND
   *  attempt an auto-connect. The auto-connect is gated by the shared local
   *  Claude capability
   *  (localhost + opt-in flag via URL query or localStorage), so users who
   *  haven't enabled the bridge see no WS attempt at all. Users who HAVE
   *  enabled it get a renderer registration on every page load — no manual
   *  `connect()` console paste needed for Node scripts (e.g.
   *  `_dolphin-revision.cjs`) to find a renderer. */
  protected override act = async (): Promise<void> => {
    this.onEffect('claude-bridge:connect', () => this.connect())
    this.#followBridgeCodes()
    // Auto-connect when the shared opt-in says this local tab is configured;
    // everyone else stays silent.
    this.connect()
  }

  /** Open the bridge WebSocket. Gated by the shared host + opt-in decision
   *  and idempotent — safe to call multiple times. */
  public connect(): void {
    if (this.#ws || this.#checkingHealth) return
    if (!isLocalClaudeBridgeConfigured()) return
    void this.#checkHealthThenConnect()
  }

  // ------- bridge codes -------
  //
  // WHO BESIDES THIS MACHINE MAY SEND OPS (documentation/claude-bridge-setup.md,
  // "Who may use the bridge — codes"). The broker admits this machine's own
  // tools and refuses everyone else who does not present a code; the codes
  // are given from the hive (`bridge give <name>`) and only their SHA-256
  // hashes ever leave this tab — at registration (onopen) and here, as the
  // WHOLE set, whenever the list changes. A withdrawn code stops working on
  // the broker's next op check. Counts are logged, never a hash.

  #followingCodes = false

  /** The store the shell holds, or core's own when no shell registry answers. */
  #bridgeCodes(): BridgeCodeStore | undefined {
    return (window.ioc?.get?.(BRIDGE_CODE_STORE_IOC_KEY) as BridgeCodeStore | undefined) ?? bridgeCodeStore
  }

  #followBridgeCodes(): void {
    const store = this.#bridgeCodes()
    if (this.#followingCodes || !store) return
    this.#followingCodes = true
    store.addEventListener('change', () => {
      if (this.#ws?.readyState !== WebSocket.OPEN) return
      const codes = store.hashes()
      this.#ws.send(JSON.stringify({ type: 'codes', codes }))
      console.log(`[claude-bridge] bridge codes changed (${codes.length})`)
    })
  }

  // ------- WebSocket lifecycle -------

  #connected = false

  /** Is a Claude Code actually listening right now?
   *
   *  Public because a chat surface has to be able to SAY so. Every reply in the
   *  chat window arrives over this socket, so with nothing on the other end a
   *  question is not slow — it is never going to be answered. A window that
   *  showed a thinking indicator forever in that case would be lying, and
   *  "I typed and nothing happened" is exactly the confusion the chat window
   *  exists to remove. */
  get connected(): boolean { return this.#connected }

  // ── IS ANYONE PARKED? (2026-10-18) ────────────────────────────────
  // `connected` is the renderer's socket to the broker, and the broker is up
  // whenever a manager is working — it says nothing about a session being
  // there to answer. A chat window that read it as "somebody will take this"
  // queued declined questions into a pool nothing drained. A parked session
  // (watch-asks.cjs) proves itself by visiting the ask pool and promising to
  // return; the claim lapses by itself when the visits stop.
  //
  // The claim belongs to the SESSION, not to the socket: a socket that drops
  // and comes back (a throttled background tab, a broker bounce) finds the
  // session still parked, so the claim is kept across it — `listening` simply
  // reads false while the socket is down. A tab that RELOADS starts with no
  // claim at all and learns of the session at its next visit.
  readonly #parked = new ParkedLease()
  #parkedTimer: ReturnType<typeof setTimeout> | null = null
  #connectedAt = 0

  /** Is a session parked on the bridge — one that keeps coming back for asks?
   *  What a chat surface must ask before it queues a question for a session:
   *  `connected` alone is the broker, not an answerer. Read at the moment of
   *  deciding, so a lapsed claim is never believed for want of a timer. */
  get listening(): boolean { return this.#connected && this.#parked.active(monotonicNow()) }

  /** When this socket opened (`Date.now()`); 0 before one has. A surface
   *  deciding a question right after a reload uses it to tell "no session"
   *  from "no session has visited yet": a parked watcher is seconds from its
   *  next visit. */
  get connectedAt(): number { return this.#connectedAt }

  /** A session visited the ask pool. The first visit, and the lapse of the
   *  last one, are announced; the visits in between are not. */
  #noteVisit(req: BridgeRequest): void {
    if (req.op !== 'optimization-list' || req.kind !== 'ask') return
    const was = this.listening
    if (!this.#parked.visit(req.parked, monotonicNow())) return
    if (!was) this.#announce()
    if (this.#parkedTimer) clearTimeout(this.#parkedTimer)
    this.#parkedTimer = setTimeout(() => { this.#parkedTimer = null; this.#announce() }, this.#parked.remaining(monotonicNow()) + 50)
  }

  /** Announce the socket's state. Emitted on every transition AND once on
   *  connect, so a surface that opens later still learns the state from
   *  EffectBus's last-value replay rather than having to poll. */
  #announce(): void {
    EffectBus.emit('bridge:status', { connected: this.#connected, listening: this.listening })
  }

  #port(): number {
    try {
      const raw = new URLSearchParams(window.location.search).get(BRIDGE_PORT_QUERY_KEY)
      const port = Number(raw)
      if (Number.isInteger(port) && port > 0 && port < 65_536) return port
    } catch { /* fall through to default */ }
    return BRIDGE_PORT
  }

  #healthPath(): string | null {
    const port = this.#port()
    if (port === BRIDGE_PORT) return BRIDGE_HEALTH_PATH
    // The isolated ask-loop test stack has a dedicated development proxy.
    if (port === 2411) return TEST_BRIDGE_HEALTH_PATH
    return null
  }

  /** Check that the local broker is listening before creating a browser
   *  WebSocket. This fetch is same-origin: Angular's development proxy probes
   *  localhost, so a refused broker is an ordinary response rather than
   *  Chromium's noisy refused-WebSocket diagnostic. */
  async #checkHealthThenConnect(): Promise<void> {
    this.#checkingHealth = true
    const controller = new AbortController()
    const deadline = setTimeout(() => controller.abort(), HEALTH_PROBE_DEADLINE_MS)
    try {
      const healthPath = this.#healthPath()
      if (healthPath) {
        const response = await fetch(healthPath, {
          cache: 'no-store',
          signal: controller.signal,
        })
        const body = await response.json() as { ok?: unknown }
        if (response.ok && body.ok === true) {
          this.#connect()
          return
        }
      }
    } catch {
      // The normal "broker is not running" path is deliberately quiet.
    } finally {
      clearTimeout(deadline)
      this.#checkingHealth = false
    }
    // Status is still useful to chat surfaces even though no socket was made.
    this.#announce()
    this.#scheduleReconnect()
  }

  #connect(): void {
    // A pending retry timer and an explicit `claude-bridge:connect` can now
    // both land on this method, so it has to be idempotent: never open a
    // second socket over a live one.
    if (this.#ws) return
    try {
      const ws = new WebSocket(`ws://localhost:${this.#port()}`)

      ws.onopen = () => {
        this.#connected = true
        this.#connectedAt = Date.now()
        this.#attempts = 0
        // The renderer brings the bridge codes' HASHES — who besides this
        // machine may send ops. The list belongs to this socket: the broker
        // forgets it when the socket closes, so every registration carries it.
        const codes = this.#bridgeCodes()?.hashes() ?? []
        ws.send(JSON.stringify({ type: 'renderer', codes }))
        this.#letSleep?.()
        this.#letSleep = holdAwake('hypercomb:bridge-renderer')
        console.log(`[claude-bridge] connected (${codes.length} bridge codes)`)
        this.#announce()
      }

      ws.onmessage = (event) => {
        void this.#handleMessage(String(event.data))
      }

      ws.onclose = () => {
        const wasConnected = this.#connected
        this.#ws = null
        this.#connected = false
        this.#letSleep?.()
        this.#letSleep = null
        // Announced even when we never connected: "no Claude is listening" is
        // the state a chat surface most needs to be told, and a failed FIRST
        // attempt is precisely when nobody is. Staying silent here is what
        // leaves a window with no way to tell "thinking" from "nothing there".
        this.#announce()
        // ALWAYS reconnect. Only reconnecting after a prior success is what
        // left a tab dead for the rest of its life when it happened to load
        // before the broker: the participant has already opted in
        // (`isLocalClaudeBridgeConfigured`), so a broker that starts later is
        // exactly what this socket is waiting for. The console cost is paid
        // by the backoff, not by giving up.
        if (wasConnected) console.log('[claude-bridge] disconnected, will reconnect')
        this.#scheduleReconnect()
      }

      ws.onerror = () => {
        // onclose fires after onerror — reconnect handled there
      }

      this.#ws = ws
    } catch {
      // Initial connection failed — bridge server not running. Silent on the
      // console, but still announced: a surface must not be left guessing.
      this.#announce()
      this.#scheduleReconnect()
    }
  }

  /** Exponential backoff, capped. The first few retries are quick so a broker
   *  started a moment after the tab is caught almost immediately; a broker
   *  that never arrives settles to one attempt every `RECONNECT_CEILING_MS`. */
  #backoffMs(): number {
    return Math.min(RECONNECT_MS * 2 ** this.#attempts, RECONNECT_CEILING_MS)
  }

  #scheduleReconnect(): void {
    if (this.#timer) return
    const wait = this.#backoffMs()
    this.#attempts++
    this.#timer = setTimeout(() => {
      this.#timer = null
      this.connect()
    }, wait)
  }

  // ------- message handling -------

  async #handleMessage(raw: string): Promise<void> {
    let req: BridgeRequest
    try {
      req = JSON.parse(raw)
    } catch {
      return
    }

    if (!req.id || !req.op) return

    let res: BridgeResponse
    try {
      res = await this.#dispatch(req)
    } catch (err: any) {
      res = { id: req.id, ok: false, error: err?.message ?? 'unknown error' }
    }

    if (this.#ws?.readyState === WebSocket.OPEN) {
      this.#ws.send(JSON.stringify(res))
    }
  }

  // ── QUIET LANDING ─────────────────────────────────────────────────
  // Everything this worker writes is somebody's ANSWER — an ask raised
  // from a tile, a drained batch of notes, a generated page. It lands as
  // truth the moment it arrives; nothing here is deferred. What it must
  // not do is repaint the surface the participant is still working in,
  // once per write, for a burst of twenty.
  //
  // So a MUTATING op opens a quiet window and the renderer holds its
  // repaint behind a badge (see show-cell.drone.ts #quietLanding).
  // Read-only ops never open one — a `list` arriving mid-burst must not
  // extend somebody else's window.
  //
  // Depth-counted, because a drain runs many ops at once. And closed on a
  // SETTLE delay rather than at the last op's return: the commit machine
  // flushes its markers just after the handler resolves, so closing on the
  // dot would let that trailing lineage change through as exactly the
  // flicker this exists to prevent. A burst is therefore ONE window.
  static readonly #QUIET_SETTLE_MS = 400

  // Both sets live in bridge-ops.ts — a leaf with no imports — because the
  // route (chat-route.ts) reads the same sets to decide which recorded steps
  // are drawn as work, and it cannot import a bee that dials a socket on
  // load. One spelling, pinned by bridge-ops.spec.ts.
  static readonly #MUTATING_OPS = MUTATING_OPS

  /** NOT steps of the loop. Reading the log is how a responder REJOINS the
   *  loop rather than a move within it, and `agent-progress` is the
   *  announcement half of the pair — recording it would fill the ledger with
   *  the chatter the record exists to replace. */
  static readonly #STEP_SILENT_OPS = STEP_SILENT_OPS

  /** The next `seq` each live run should claim, seeded from the LEDGER on a
   *  run's first op so a page reload continues the count instead of
   *  restarting it and overwriting the run's own history. Held as a promise
   *  chain: two ops racing on one run each claim a distinct seq, because the
   *  map is updated synchronously with the successor of the claim. */
  readonly #runSeq = new Map<string, Promise<number>>()

  #quietDepth = 0
  #quietClose: ReturnType<typeof setTimeout> | null = null

  /** The line a session is saying through an OPENED bridge right now, or
   *  null. The twin of ExternalCallDrone.saying, for the door that says a
   *  line without the participant's Enter: a word with a face of its own
   *  (`explore` is a view) asks it and answers aloud instead
   *  (sharing/explore-aloud.ts). */
  #saying: string | null = null
  get saying(): string | null { return this.#saying }

  /** Mutating ops in the CURRENT window. The badge shows this, not the
   *  renderer's held-paint count: paints coalesce, writes don't, and the
   *  number a person reads has to mean what it says. Reset when a window
   *  actually opens, never while one is running. */
  #quietWrites = 0

  #quietOpen = (): void => {
    if (this.#quietClose) { clearTimeout(this.#quietClose); this.#quietClose = null }
    if (this.#quietDepth++ === 0) this.#quietWrites = 0
    this.#quietWrites++
    EffectBus.emit('landing:quiet', {
      active: true, source: 'bridge', writes: this.#quietWrites,
    })
  }

  #quietDone = (): void => {
    if (this.#quietDepth > 0) this.#quietDepth--
    if (this.#quietDepth > 0) return
    if (this.#quietClose) clearTimeout(this.#quietClose)
    this.#quietClose = setTimeout(() => {
      this.#quietClose = null
      // A new op during the settle re-opened the window — leave it open.
      if (this.#quietDepth === 0) {
        EffectBus.emit('landing:quiet', { active: false, source: 'bridge', writes: 0 })
      }
    }, ClaudeBridgeWorker.#QUIET_SETTLE_MS)
  }

  async #dispatch(req: BridgeRequest): Promise<BridgeResponse> {
    // LINES ONLY (jwize, 2026-11-01: "shut off so we can prove our concept").
    // Whatever connects to the bridge (Claude Code, an OpenAI tool, any
    // subscription agent) speaks the hive's language and nothing else: a
    // `submit` is a call from outside, marked as external and answered by the
    // participant on the command line, its lines judged against their grants.
    // Every other op wrote, read or emitted around that gate (`effect-emit`
    // could even answer the gate itself), so it is refused. The participant
    // alone can open the whole bridge again, in this tab's console:
    // localStorage.setItem('hc:bridge:open', 'all'). No op writes that key.
    // A submit of several lines is a batch from outside however open the
    // bridge is, and always waits for the participant: said as one line it
    // would only have been nonsense.
    if (req.op === 'submit' && typeof req.text === 'string' && req.text.trim().includes('\n')) {
      return this.#submitExternal(req)
    }
    if (!bridgeOpenToAll()) {
      // THE INSTALL STAMP ASKS INSTEAD OF BEING REFUSED. `publish:revision`
      // ends by advancing `install:<channel>`, a signed write no word says.
      // Shut, it is shown on the command line like any call from outside and
      // performed only on the participant's Enter; every other key stays
      // refused (#hiveRootSet keeps its own rule, bridgeMaySetRootKey).
      if (req.op === 'hive-root-set') return this.#rootSetThroughGate(req)
      if (req.op !== 'submit') {
        return { id: req.id, ok: false, error: `the bridge carries command-line lines only; "${req.op}" is shut off. Say it as a line with op "submit": the participant answers it on the command line.` }
      }
      return this.#submitExternal(req)
    }
    this.#noteVisit(req)
    // The run is resolved BEFORE the op routes, so that the retire's own
    // step — `optimization-remove` of the ask — is addressed while the ask
    // record still exists to be read.
    await this.#resolveRun(req)
    const res = await this.#routeQuietly(req)
    // EVERY op a responder sends passes through here, which is the whole
    // reason the loop becomes replayable for free: a responder does not have
    // to remember to record anything, and the steps it FORGOT it took — and
    // the ones that failed — are recorded exactly like the rest.
    await this.#recordStep(req, res)
    return res
  }

  /** `run: { ask }` → `run: { convoId, id }`, from the ask record.
   *
   *  ONE input, the ask; the address follows from the record this renderer
   *  already reads before retiring it. A chat ask names its conversation, so
   *  the run lands in the chat's own bucket — the one the window reads and
   *  the route draws; anything else, or a record already gone, resolves to
   *  `agent:<askSig>` exactly as before. An explicit `{ convoId, id }` is
   *  honoured untouched. Best-effort on the read: an unreadable record must
   *  not fail the op, it only decides which bucket the step lands in. */
  async #resolveRun(req: BridgeRequest): Promise<void> {
    const ask = typeof req.run?.ask === 'string' ? req.run.ask.trim() : ''
    if (!ask) return
    if (String(req.run?.convoId ?? '').trim() && String(req.run?.id ?? '').trim()) return
    let record: unknown
    try {
      const store = get<{ getOptimization?: (sig: string) => Promise<Blob | null> }>('@hypercomb.social/Store')
      const blob = isSignature(ask) ? await store?.getOptimization?.(ask) : null
      if (blob) record = JSON.parse(await blob.text())
    } catch { /* unreadable — the note-mode address, as before */ }
    req.run = await runForAsk(ask, record)
  }

  async #routeQuietly(req: BridgeRequest): Promise<BridgeResponse> {
    if (!ClaudeBridgeWorker.#MUTATING_OPS.has(String(req.op))) return this.#route(req)
    this.#quietOpen()
    try {
      return await this.#route(req)
    } finally {
      this.#quietDone()
    }
  }

  /** How many runs the counter will hold before it forgets the oldest. A
   *  long-lived tab answers many conversations, and every one of them would
   *  otherwise keep an entry forever. Forgetting is SAFE here and nowhere
   *  else in this file: the count's authority is the ledger on disk, so a
   *  forgotten run re-seeds from it exactly as a reloaded one does. */
  static readonly #RUN_SEQ_CEILING = 256

  /** The seq this call claims, leaving its successor for the next. */
  #claimSeq(convoId: string, runId: string): Promise<number> {
    const key = `${convoId}\u0000${runId}`
    const claimed = this.#runSeq.get(key) ?? ledgerNextSeq(convoId, runId)

    // Evict the OLDEST run, never the whole map, and never the run being
    // claimed. Clearing looked cheap because re-seeding reads the ledger —
    // but a re-seed mid-run reads a ledger that does not yet hold the steps
    // still in flight, hands out a seq already taken, and `settle()` then
    // drops one of the two colliding records entirely. Map iteration is
    // insertion-ordered, so the first key that is not this one is the oldest.
    if (this.#runSeq.size >= ClaudeBridgeWorker.#RUN_SEQ_CEILING) {
      for (const old of this.#runSeq.keys()) {
        if (old !== key) { this.#runSeq.delete(old); break }
      }
    }

    // A REJECTED claim must not become the run's permanent state. Storing
    // `claimed.then(...)` unguarded meant one transient store fault poisoned
    // every later step of that run for the life of the tab — silently, since
    // #recordStep swallows what it catches. Forget the key instead: the next
    // step re-seeds from disk, which is the authority anyway.
    this.#runSeq.set(key, claimed.then(n => n + 1).catch(() => {
      this.#runSeq.delete(key)
      throw new Error('run seq unavailable')
    }))
    // Nothing awaits the stored promise unless another step arrives, so its
    // rejection must not surface as an unhandled one.
    void this.#runSeq.get(key)?.catch(() => { /* handled by the next claim */ })
    return claimed
  }

  /** Write the attempt, then let the op's own answer go back unchanged.
   *  The ledger must NEVER fail the work it records — a hive that cannot
   *  write a step is a hive with a gap in its trail, not a broken op. */
  async #recordStep(req: BridgeRequest, res: BridgeResponse): Promise<void> {
    const convoId = String(req.run?.convoId ?? '').trim()
    const runId = String(req.run?.id ?? '').trim()
    const verb = String(req.op ?? '').trim()
    if (!convoId || !runId || !verb) return
    if (ClaudeBridgeWorker.#STEP_SILENT_OPS.has(verb)) return
    try {
      await appendStep({
        convoId, runId, verb,
        seq: await this.#claimSeq(convoId, runId),
        // Stamped from the BROWSER, never the responder's machine: one clock
        // per hive means a run cannot be skewed by whoever is answering it.
        at: Date.now(),
        outcome: res.ok ? 'ok' : 'failed',
        request: stepPayload(req),
        sigs: harvestSigs(res.data),
        error: res.ok ? undefined : String(res.error ?? ''),
      })
    } catch { /* never surface the ledger's trouble as the op's */ }
  }

  async #route(req: BridgeRequest): Promise<BridgeResponse> {
    switch (req.op) {
      case 'update':       return this.#update(req)
      case 'note-add':     return this.#noteAdd(req)
      case 'note-list':    return this.#noteList(req)
      case 'note-delete':  return this.#noteDelete(req)
      case 'note-split':   return this.#noteSplit(req)
      case 'notes-digest': return this.#notesDigest(req)
      case 'list-at':      return this.#listAt(req)
      case 'inflate':      return this.#inflate(req)
      case 'layer-at':     return this.#layerAt(req)
      case 'layer-by-sig': return this.#layerBySig(req)
      case 'layers-at':    return this.#layersAt(req)
      case 'gather-own':   return this.#gatherOwn(req)
      case 'slice-create': return this.#sliceCreate(req)
      case 'put-resource': return this.#putResource(req)
      case 'pool-put':     return this.#poolPut(req)
      case 'get-resource': return this.#getResource(req)
      case 'optimization-add':    return this.#optimizationAdd(req)
      case 'chat-reply':   return this.#chatReply(req)
      case 'chat-goal-reached': return this.#chatGoalReached(req)
      case 'thread-read':  return this.#threadRead(req)
      case 'agent-progress': return this.#agentProgress(req)
      case 'agents-announce': return this.#agentsAnnounce(req)
      case 'optimization-list':   return this.#optimizationList(req)
      case 'optimization-remove': return this.#optimizationRemove(req)
      case 'feedback-channel-status': return this.#feedbackChannelStatus(req)
      case 'summary-add':  return this.#summaryAdd(req)
      case 'summary-list': return this.#summaryList(req)
      case 'breaks-compact':     return this.#breaksCompact(req)
      case 'breaks-list':        return this.#breaksList(req)
      case 'break-issue-update': return this.#breakIssueUpdate(req)
      case 'behaviors-list': return this.#behaviorsList(req)
      case 'ui-state': return this.#uiState(req)
      case 'diag-open': return this.#diagOpen(req)
      case 'effect-last': return this.#effectLast(req)
      case 'swarm-debug': return this.#swarmDebug(req)
      case 'hit-test': return this.#hitTest(req)
      case 'decoration-add':      return this.#decorationAdd(req)
      case 'bag-add':      return this.#bagMutate(req, 'add')
      case 'bag-remove':   return this.#bagMutate(req, 'remove')
      case 'bag-set':      return this.#bagSet(req)
      case 'build-record': return this.#buildRecord(req)
      case 'hive-root-set': return this.#hiveRootSet(req)
      case 'stamp':        return this.#stamp(req)
      case 'add':          return this.#add(req)        // legacy: delegates to update
      case 'remove':       return this.#remove(req)     // legacy: delegates to update
      case 'list':         return this.#list(req)
      case 'inspect':      return this.#inspect(req)
      case 'history':      return this.#history(req)
      case 'submit':       return this.#submit(req)
      case 'effect-emit':  return this.#effectEmit(req)
      case 'chat-ask':     return this.#chatAsk(req)
      case 'chat-asked':   return this.#chatAsked(req)
      case 'branch-public': return this.#branchPublic(req)
      case 'redrain':      return this.#redrain(req)
      case 'closure-gaps': return this.#closureGaps(req)
      default:             return { id: req.id, ok: false, error: `unknown op: ${req.op}` }
    }
  }

  // ─── resource I/O ──────────────────────────────────────────────────
  //
  // Content-addressed put: bytes in (text or base64), sig out. Mints a
  // resource in __resources__/ via Store.putResource — same path the rest
  // of the system uses, so dedup, OPFS write, and the content:wrote
  // sentinel mirror all happen.
  async #putResource(req: BridgeRequest): Promise<BridgeResponse> {
    const store = get<{ putResource?: (blob: Blob) => Promise<string> }>('@hypercomb.social/Store')
    if (!store?.putResource) return { id: req.id, ok: false, error: 'Store.putResource not available' }

    let bytes: Uint8Array | null = null
    if (typeof req.base64 === 'string' && req.base64.length > 0) {
      try { bytes = base64ToBytes(req.base64) } catch (e: any) {
        return { id: req.id, ok: false, error: `bad base64: ${e?.message ?? 'decode failed'}` }
      }
    } else if (typeof req.text === 'string') {
      bytes = new TextEncoder().encode(req.text)
    } else {
      return { id: req.id, ok: false, error: 'put-resource needs `text` or `base64`' }
    }

    const blob = new Blob([bytes as BlobPart])
    const sig = await store.putResource(blob)
    this.#wrote.delete(sig)
    this.#wrote.add(sig)
    if (this.#wrote.size > WROTE_KEPT) this.#wrote.delete(this.#wrote.values().next().value as string)
    return { id: req.id, ok: true, data: { sig, bytes: bytes.byteLength } }
  }

  // The agenda list's pool. A date is a resource in `agenda:list`, not a
  // page. This writes that one pool only: the same bytes land at the content
  // root and as the pool's document, both named by their signature. Versions
  // stay, so an earlier date remains a member beside the new one.
  async #poolPut(req: BridgeRequest): Promise<BridgeResponse> {
    const meaning = String(req.key ?? '').trim()
    if (meaning !== 'agenda:list') {
      return { id: req.id, ok: false, error: 'pool-put only writes the agenda:list pool' }
    }
    const text = typeof req.text === 'string' ? req.text : ''
    if (!text || text.length > 100_000) return { id: req.id, ok: false, error: 'pool-put requires `text`' }
    let parsed: { kind?: unknown }
    try { parsed = JSON.parse(text) as { kind?: unknown } } catch {
      return { id: req.id, ok: false, error: 'pool-put text must be JSON' }
    }
    if (parsed?.kind !== 'agenda' && parsed?.kind !== 'agenda:list') {
      return { id: req.id, ok: false, error: 'pool-put only stores an agenda or an agenda:list document' }
    }
    const store = get<{
      getPool?: (meaning: string) => Promise<FileSystemDirectoryHandle | null>
      putPoolDoc?: (pool: FileSystemDirectoryHandle, bytes: ArrayBuffer) => Promise<string | null>
      putResource?: (blob: Blob) => Promise<string>
    }>('@hypercomb.social/Store')
    if (!store?.getPool || !store.putPoolDoc || !store.putResource) {
      return { id: req.id, ok: false, error: 'Store pool writer is not available' }
    }
    const pool = await store.getPool(meaning)
    if (!pool) return { id: req.id, ok: false, error: 'agenda:list pool could not be opened' }
    const bytes = new TextEncoder().encode(text)
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
    const resourceSig = await store.putResource(new Blob([buffer.slice(0)]))
    const poolSig = await store.putPoolDoc(pool, buffer.slice(0))
    if (!poolSig || poolSig !== resourceSig) {
      return { id: req.id, ok: false, error: 'the agenda did not land in the list pool by its own signature' }
    }
    return { id: req.id, ok: true, data: { sig: poolSig, meaning, bytes: bytes.byteLength } }
  }

  // Content-addressed get: sig in, bytes out. Returns text when the
  // resource is valid UTF-8, otherwise base64. Caller can request a
  // specific encoding via req.text='base64' if it wants raw bytes.
  async #getResource(req: BridgeRequest): Promise<BridgeResponse> {
    const sig = typeof req.sig === 'string' ? req.sig.trim() : ''
    if (!isSignature(sig)) return { id: req.id, ok: false, error: 'get-resource requires `sig` (64-hex)' }

    const store = get<{ getResource?: (sig: string) => Promise<Blob | null> }>('@hypercomb.social/Store')
    if (!store?.getResource) return { id: req.id, ok: false, error: 'Store.getResource not available' }

    const blob = await store.getResource(sig)
    if (!blob) return { id: req.id, ok: false, error: `resource not found: ${sig.slice(0, 12)}…` }

    const buffer = await blob.arrayBuffer()
    const bytes = new Uint8Array(buffer)
    const force64 = req.text === 'base64'
    if (!force64) {
      try {
        const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
        return { id: req.id, ok: true, data: { sig, encoding: 'text' as const, text, bytes: bytes.byteLength } }
      } catch { /* fall through to base64 for non-UTF-8 */ }
    }
    return {
      id: req.id,
      ok: true,
      data: { sig, encoding: 'base64' as const, base64: bytesToBase64(bytes), bytes: bytes.byteLength },
    }
  }

  // ─── persistent decoration substrate (sign('optimization') pool) ───
  //
  // Mint, list, and remove optimization objects in the sign('optimization')
  // pool of meaning at the OPFS root (legacy `__optimization__/` is a
  // read-fallback the Store absorb drains). Physical access is the Store
  // pool API (putOptimization/listOptimizations/removeOptimization).
  // Each entry is a content-addressed JSON file (Q&A, comm, future kinds).
  // Layer-untouched: this directory is structurally separate from any
  // cell's layer slots. The loop's Q&A rows and state-machine wrappers
  // around base objects pull from here at access/render time.

  /**
   * A BRIDGE FOR EVERY FRONTIER MODEL — the moment this machine has one.
   *
   * A browser cannot read PATH, so it cannot know that `codex` or `gemini` is
   * installed here. `scripts/bridge/bridge-agents.cjs` probes locally and
   * sends the result through this op: one `llm-provider@1` spec per installed
   * CLI, `shape: 'agent-bridge'`. Each is validated by the SAME compiler that
   * accepts a spec published by a domain (provider-spec.ts), registered in the
   * provider registry, and persisted into the `llm:providers` pool — so the
   * bridge keeps its row in `/providers` across reloads, and its model words
   * (`/gemini`, `/codex`) become things the command line offers.
   *
   * Per-spec failure is per-spec: one bad entry is reported by id and the
   * rest still land, because a roster that half-arrives is more useful than
   * one that is refused wholesale.
   */
  async #agentsAnnounce(req: BridgeRequest): Promise<BridgeResponse> {
    const specs = Array.isArray(req.agents) ? req.agents : []
    if (!specs.length) return { id: req.id, ok: false, error: 'agents-announce needs `agents` (array of specs)' }

    const { importProviderSpec } = await import('./providers/provider-discovery.js')
    const registered: string[] = []
    const rejected: { id: string; reason: string }[] = []
    for (const spec of specs) {
      const named = String((spec as { id?: unknown })?.id ?? '(unnamed)')
      try {
        const accepted = await importProviderSpec(spec)
        registered.push(accepted.id)
      } catch (err) {
        rejected.push({ id: named, reason: err instanceof Error ? err.message : String(err) })
      }
    }
    if (registered.length) {
      EffectBus.emit('toast:show', {
        type: 'tip',
        message: registered.length === 1
          ? `${registered[0]} can answer from this machine — see /providers`
          : `${registered.length} model bridges can answer from this machine — see /providers`,
      })
    }
    return { id: req.id, ok: true, data: { registered: registered.length, ids: registered, rejected } }
  }

  async #optimizationAdd(req: BridgeRequest): Promise<BridgeResponse> {
    const store = get<{ putOptimization?: (blob: Blob) => Promise<string> }>('@hypercomb.social/Store')
    if (!store?.putOptimization) return { id: req.id, ok: false, error: 'Store.putOptimization not available' }
    if (typeof req.text !== 'string' || req.text.length === 0) {
      return { id: req.id, ok: false, error: 'optimization-add needs `text` (JSON payload)' }
    }
    try { JSON.parse(req.text) } catch {
      return { id: req.id, ok: false, error: 'optimization-add: `text` must be valid JSON' }
    }
    const bytes = new TextEncoder().encode(req.text)
    const blob = new Blob([bytes as BlobPart])
    const sig = await store.putOptimization(blob)
    // Announce it. A record written from OUTSIDE the hive is invisible to
    // everything inside it until something polls — this lets a drone act on
    // its OWN kind the moment it lands (OrganizeDrone applies an
    // `organize-plan` this way) instead of every listener running a timer.
    // Fire-and-forget: the write already succeeded, so a listener that throws
    // must not turn into a failed bridge response.
    try {
      const kind = (JSON.parse(req.text) as { kind?: unknown })?.kind
      EffectBus.emit('optimization:added', { sig, kind: typeof kind === 'string' ? kind : '' })
    } catch { /* parse already validated above; a listener threw — not ours to report */ }
    return { id: req.id, ok: true, data: { sig, bytes: bytes.byteLength } }
  }
  // ─── summary-add / summary-list ────────────────────────────────────
  //
  // The feedback inbox's memory (see feedback-summaries.ts). A live read only
  // ever answers "what is true right now", so nothing could say how long a
  // participant had been waiting or whether the backlog was growing. The
  // responder takes the three buckets at every bridge start and appends one
  // record here; `summary-list` reads them back, collapsed into runs.
  //
  // The record arrives from OUTSIDE the hive and is untrusted third-party
  // data — feedback text reaches the responder over a public channel. Every
  // field is re-derived or clamped here rather than trusted: the caller
  // cannot choose the digest (it is computed from the state it sent), cannot
  // choose the pool, and cannot land a record big enough to wedge a reader.
  async #summaryAdd(req: BridgeRequest): Promise<BridgeResponse> {
    if (typeof req.text !== 'string' || req.text.length === 0) {
      return { id: req.id, ok: false, error: 'summary-add needs `text` (JSON summary)' }
    }
    let raw: Record<string, unknown>
    try { raw = JSON.parse(req.text) as Record<string, unknown> } catch {
      return { id: req.id, ok: false, error: 'summary-add: `text` must be valid JSON' }
    }

    // Drop control and invisible/bidi codepoints — a summary is READ by a
    // human in a list view, and disguised text must not survive the write.
    const str = (v: unknown, cap = 4000): string => {
      const t = typeof v === 'string' ? v : ''
      const clean = t.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
      return clean.length > cap ? clean.slice(0, cap) : clean
    }
    const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
    const arr = (v: unknown, cap = 200): unknown[] => (Array.isArray(v) ? v.slice(0, cap) : [])
    const segs = (v: unknown): string[] => arr(v, 24).map(x => str(x, 200)).filter(Boolean)

    const totalsRaw = (raw['totals'] ?? {}) as Record<string, unknown>
    const record: Omit<FeedbackSummaryRecord, 'digest'> = {
      kind: 'feedback-summary',
      // The HIVE stamps the time, never the caller: a log whose timestamps
      // come from outside can be written out of order or backdated.
      at: Date.now(),
      totals: {
        feedback: num(totalsRaw['feedback']),
        unseen: num(totalsRaw['unseen']),
        openQuestions: num(totalsRaw['openQuestions']),
        answerRecords: num(totalsRaw['answerRecords']),
        answeredQuestions: num(totalsRaw['answeredQuestions']),
        contested: num(totalsRaw['contested']),
      },
      participants: arr(raw['participants']).map(p => {
        const o = (p ?? {}) as Record<string, unknown>
        return { route: str(o['route'], 300), category: str(o['category'], 60), text: str(o['text']), id: str(o['id'], 120), at: num(o['at']) }
      }),
      host: arr(raw['host']).map(h => {
        const o = (h ?? {}) as Record<string, unknown>
        return { appliesTo: segs(o['appliesTo']), question: str(o['question']), qId: str(o['qId'], 120) }
      }),
      routine: arr(raw['routine']).map(c => {
        const o = (c ?? {}) as Record<string, unknown>
        return { appliesTo: segs(o['appliesTo']), qId: str(o['qId'], 120), count: num(o['count']) }
      }),
      source: str(raw['source'], 60) || 'bridge-start',
    }

    const sig = await putSummary(record)
    if (!sig) return { id: req.id, ok: false, error: 'summary pool unavailable — summary NOT recorded' }
    return { id: req.id, ok: true, data: { sig, at: record.at } }
  }

  async #summaryList(req: BridgeRequest): Promise<BridgeResponse> {
    const runs = await listSummaryRuns()
    const limitRaw = typeof req.limit === 'number' ? req.limit : 20
    const limit = Math.max(1, Math.min(200, Math.floor(limitRaw) || 20))
    return {
      id: req.id, ok: true,
      data: {
        runs: runs.slice(0, limit).map(r => ({
          at: r.record.at,
          since: r.since,
          starts: r.starts,
          digest: r.record.digest,
          totals: r.record.totals,
          participants: r.record.participants,
          host: r.record.host,
          routine: r.record.routine,
          source: r.record.source,
        })),
        runCount: runs.length,
      },
    }
  }

  // ─── breaks-compact / breaks-list / break-issue-update ─────────────
  //
  // The break repair loop's verbs (documentation/break-repair-loop.md). The
  // fold runs HERE, inside the hive, rather than as list-then-remove over the
  // socket: a break that lands mid-fold is a queue member the fold never
  // listed, so it simply waits for the next one. Interpreting and choosing
  // belong to the agent and the participant; update carries them back.
  // Deliberately NOT in MUTATING_OPS: none of them touches the surface, so
  // none should hold it behind a quiet badge while a tick runs.

  async #breaksCompact(req: BridgeRequest): Promise<BridgeResponse> {
    try {
      const result = await compactBreaks()
      return result
        ? { id: req.id, ok: true, data: result }
        : { id: req.id, ok: false, error: 'breaks-compact: store not ready' }
    } catch (err) {
      return { id: req.id, ok: false, error: `breaks-compact: ${(err as Error)?.message ?? String(err)}` }
    }
  }

  async #breaksList(req: BridgeRequest): Promise<BridgeResponse> {
    const listed = await listBreaks()
    return listed
      ? { id: req.id, ok: true, data: listed }
      : { id: req.id, ok: false, error: 'breaks-list: store not ready' }
  }

  async #breakIssueUpdate(req: BridgeRequest): Promise<BridgeResponse> {
    if (typeof req.sig !== 'string' || !/^[0-9a-f]{64}$/.test(req.sig)) {
      return { id: req.id, ok: false, error: 'break-issue-update needs `sig` (the issue fingerprint)' }
    }
    const patch = req.payload && typeof req.payload === 'object' && !Array.isArray(req.payload)
      ? req.payload as Record<string, unknown>
      : {}
    try {
      const issue = await updateIssue(req.sig, patch)
      if (issue === 'no-pool') return { id: req.id, ok: false, error: 'break-issue-update: store not ready' }
      if (issue === 'no-issue') return { id: req.id, ok: false, error: `break-issue-update: no issue ${req.sig.slice(0, 8)}` }
      if (issue === 'refused') {
        return { id: req.id, ok: false, error: `break-issue-update: ${req.sig.slice(0, 8)} is no longer ${String(patch['onlyIfStatus'])}; nothing was changed` }
      }
      return { id: req.id, ok: true, data: { issue } }
    } catch (err) {
      return { id: req.id, ok: false, error: `break-issue-update: ${(err as Error)?.message ?? String(err)}` }
    }
  }

  // ─── chat-reply ────────────────────────────────────────────────────
  //
  // The responder's half of the ASK SCREEN's refinement conversation: a
  // chat-mode ask (payload.mode === 'chat') is answered by sending this op,
  // which surfaces the text INTO the open conversation via the
  // `ask:chat-reply` effect — never as a note. The screen matches on
  // `convoId`; text is capped defensively so a runaway reply can't wedge
  // the UI.
  async #chatReply(req: BridgeRequest): Promise<BridgeResponse> {
    const convoId = typeof req.cell === 'string' ? req.cell.trim() : ''
    const text = typeof req.text === 'string' ? req.text.slice(0, 20_000) : ''
    if (!convoId) return { id: req.id, ok: false, error: 'chat-reply requires `cell` (the convoId)' }
    if (!text) return { id: req.id, ok: false, error: 'chat-reply requires `text`' }
    // WRITE THE RECORD, THEN ANNOUNCE IT. This used to emit and return ok
    // without storing anything: with the conversation window closed the reply
    // went nowhere and the responder was told it had landed, so it retired the
    // ask believing the answer was delivered. `ok` now reflects the WRITE, so
    // an unstorable reply is a failed reply the responder can act on.
    const stored = await deliverTurnSig(convoId, 'assistant', text)
    if (!stored) return { id: req.id, ok: false, error: 'chat-reply could not be stored — reply NOT delivered' }
    // The turn's own sig comes back so the step recorded for this reply
    // POINTS at the turn it wrote (harvestSigs picks it up): that pointer is
    // how the route lays a run along the row of the reply that ended it.
    // The content sig rides along too, but it dedups across identical replies,
    // so a reader that wants THIS turn matches on `turnSig` alone.
    return { id: req.id, ok: true, data: { turnSig: stored.turnSig, ...(stored.contentSig ? { contentSig: stored.contentSig } : {}) } }
  }

  /** Durable "goals attained" receipt for one chat. `text` names the goals
   * that were achieved; the surface shows them and offers Archive. */
  async #chatGoalReached(req: BridgeRequest): Promise<BridgeResponse> {
    const convoId = typeof req.cell === 'string' ? req.cell.trim() : ''
    const details = typeof req.text === 'string' ? req.text.trim() : ''
    if (!convoId) return { id: req.id, ok: false, error: 'chat-goal-reached requires `cell` (the convoId)' }
    if (!details) return { id: req.id, ok: false, error: 'chat-goal-reached requires attained goals in `text`' }
    const stored = await setConversationGoalReached(convoId, details)
    return stored
      ? { id: req.id, ok: true, data: { convoId } }
      : { id: req.id, ok: false, error: 'chat-goal-reached could not be stored' }
  }

  // ─── thread-read ───────────────────────────────────────────────────
  //
  // The whole stored conversation, oldest first — the durable thread the ask
  // record's inline transcript window only approximates. A responder that
  // wants more history than the 12-turn window rides this instead of asking
  // for fatter ask records; it is also the op the mid-stage doctrine pass
  // (turns as contentSig manifests) will keep unchanged on the wire.
  async #threadRead(req: BridgeRequest): Promise<BridgeResponse> {
    const convoId = typeof req.cell === 'string' ? req.cell.trim() : ''
    if (!convoId) return { id: req.id, ok: false, error: 'thread-read requires `cell` (the convoId)' }
    const turns = await readTurns(convoId)
    const data: Record<string, unknown> = {
      convoId, turns: turns.map(t => ({ role: t.role, text: t.text, at: t.at })),
    }
    // THE LOG IS THE ONLY TRUTH THE RESPONDER CAN SEE. Turns say what was
    // said; steps say what was done and what failed. One call returns both
    // so a restarted responder reconstructs its whole loop from the record
    // instead of from memory it no longer has. Opt-in, so every existing
    // caller gets byte-identical output.
    if (req.steps) {
      const runId = typeof req.runId === 'string' ? req.runId.trim() : ''
      data['steps'] = await readSteps(convoId, runId || undefined)
    }
    return { id: req.id, ok: true, data }
  }

  // ─── agent-progress ────────────────────────────────────────────────
  //
  // What a bee is DOING. The hive draws one bee per agent in flight
  // (presentation/avatars/agent-bee.drone.ts); without this op the bee can
  // only ever say "pending", because the work happens in another process.
  // A responder sends `{ cell: <ask sig or agent id>, text: <activity>,
  // kind: <status> }` as it goes, and the panel behind the bee shows it live.
  //
  // Read-only as far as the hive is concerned: this writes no layer, no note
  // and no record — it moves a UI needle and nothing else, so a chatty
  // responder can report as often as it likes.
  async #agentProgress(req: BridgeRequest): Promise<BridgeResponse> {
    const id = typeof req.cell === 'string' ? req.cell.trim() : ''
    if (!id) return { id: req.id, ok: false, error: 'agent-progress requires `cell` (the agent id / ask sig)' }
    const activity = typeof req.text === 'string' ? req.text.slice(0, 400) : ''
    const status = typeof req.kind === 'string' ? req.kind.trim() : ''
    const allowed = new Set(['pending', 'working', 'done', 'failed'])
    EffectBus.emit('agent:progress', {
      id,
      activity,
      ...(allowed.has(status) ? { status } : {}),
    })
    return { id: req.id, ok: true, data: { id } }
  }

  async #optimizationList(req: BridgeRequest): Promise<BridgeResponse> {
    const store = get<{
      listOptimizations?: () => Promise<string[]>
      getOptimization?: (sig: string) => Promise<Blob | null>
    }>('@hypercomb.social/Store')
    if (!store?.listOptimizations || !store?.getOptimization) {
      return { id: req.id, ok: false, error: 'Store optimization API not available' }
    }
    const wantKind = typeof req.kind === 'string' && req.kind.trim() ? req.kind.trim() : null
    const sigs = await store.listOptimizations()
    const items: Array<{ sig: string; kind?: string; appliesTo?: unknown; payload?: unknown; mark?: string }> = []
    for (const sig of sigs) {
      const blob = await store.getOptimization(sig)
      if (!blob) continue
      let parsed: any
      try { parsed = JSON.parse(await blob.text()) } catch { continue }
      if (wantKind && parsed?.kind !== wantKind) continue
      items.push({ sig, kind: parsed?.kind, appliesTo: parsed?.appliesTo, payload: parsed?.payload, mark: parsed?.mark })
    }
    return { id: req.id, ok: true, data: { items, count: items.length } }
  }

  async #optimizationRemove(req: BridgeRequest): Promise<BridgeResponse> {
    const store = get<{
      removeOptimization?: (sig: string) => Promise<boolean>
      getOptimization?: (sig: string) => Promise<Blob | null>
    }>('@hypercomb.social/Store')
    if (!store?.removeOptimization) return { id: req.id, ok: false, error: 'Store.removeOptimization not available' }
    const sig = typeof req.sig === 'string' ? req.sig.trim() : ''
    if (!isSignature(sig)) return { id: req.id, ok: false, error: 'optimization-remove requires `sig` (64-hex)' }

    // Peek at the record before it goes: retiring an ASK is the "your answer
    // has landed" moment — the responder writes the note first, then retires
    // (the drain contract) — so this is where the UI learns the wait is over.
    // CHAT-mode asks are excluded: their replies route into the ask screen's
    // conversation (the `chat-reply` op), not to notes, so the "note added"
    // moment never happens for them. Best-effort: a read failure never blocks
    // the removal.
    let askAnswered: { appliesTo: unknown } | null = null
    try {
      const blob = await store.getOptimization?.(sig)
      if (blob) {
        const parsed = JSON.parse(await blob.text()) as { kind?: string; appliesTo?: unknown; payload?: { mode?: string } }
        if (parsed?.kind === 'ask' && parsed?.payload?.mode !== 'chat') askAnswered = { appliesTo: parsed.appliesTo }
      }
    } catch { /* unreadable record — still remove it */ }

    const removed = await store.removeOptimization(sig)
    if (removed && askAnswered) {
      EffectBus.emit('ask:answered', { sig, appliesTo: askAnswered.appliesTo })
    }
    return { id: req.id, ok: true, data: { sig, removed } }
  }

  // ─── feedback-channel-status ───────────────────────────────────────
  //
  // Liveness readout for the durable feedback channel. The loop routine calls
  // this in preflight to assert the transport is actually converged (enabled +
  // a channelId) before reading the inbox — so a misconfigured cycle fails
  // loudly instead of silently reporting an empty inbox forever.
  async #feedbackChannelStatus(req: BridgeRequest): Promise<BridgeResponse> {
    const drone = get<{ status?: () => Promise<{ enabled: boolean; channelId: string | null; pending: number; ingested: number }> }>('@diamondcoreprocessor.com/FeedbackChannelDrone')
    if (!drone?.status) return { id: req.id, ok: false, error: 'FeedbackChannelDrone not available' }
    try { return { id: req.id, ok: true, data: await drone.status() } }
    catch (e) { return { id: req.id, ok: false, error: `channel status failed: ${(e as Error)?.message ?? 'unknown'}` } }
  }

  // ─── behaviors-list ────────────────────────────────────────────────
  //
  // The hive's capability inventory: every registered visual bee
  // (behavior package) as {view, slashCommand, decorationKind, adoptable}.
  // Read-only. The meaning-loop sweep grounds its option suggestions in
  // this list — a capability that is PRESENT shapes "build X here"
  // options; one that is ABSENT shapes "look for / adopt X" options
  // (documentation/meaning-loop.md, "Capability-aware options").
  async #behaviorsList(req: BridgeRequest): Promise<BridgeResponse> {
    const registry = get<{ all?: () => readonly Record<string, unknown>[] }>('@diamondcoreprocessor.com/VisualBeeRegistry')
    if (!registry?.all) return { id: req.id, ok: false, error: 'VisualBeeRegistry not available' }
    const items = registry.all().map(b => ({
      view: String(b['view'] ?? ''),
      slashCommand: String(b['slashCommand'] ?? ''),
      decorationKind: String(b['decorationKind'] ?? ''),
      adoptable: b['adoptable'] === true,
    }))
    return { id: req.id, ok: true, data: items }
  }

  // ─── ui-state ──────────────────────────────────────────────────────
  //
  // Read-only snapshot of the renderer tab's TRANSIENT input state — the
  // things that can silently eat tile clicks (a stuck selection routes
  // clicks to `tile:click`; a locked input gate swallows the gesture; a
  // non-hexagon view mode isn't showing tiles at all). Diagnosis surface
  // for the driver; nothing here mutates.
  async #uiState(req: BridgeRequest): Promise<BridgeResponse> {
    const lineage = get<{ explorerSegments?: () => readonly string[] }>('@hypercomb.social/Lineage')
    const selection = get<{ count?: number }>('@diamondcoreprocessor.com/SelectionService')
    const gate = get<{ active?: boolean; locked?: boolean; owner?: string | null }>('@diamondcoreprocessor.com/InputGate')
    const viewMode = get<{ mode?: string }>('@hypercomb.social/ViewMode')
    return {
      id: req.id,
      ok: true,
      data: {
        segments: (lineage?.explorerSegments?.() ?? []).map(s => String(s)),
        selectionCount: selection?.count ?? null,
        gateActive: gate?.active ?? null,
        gateLocked: gate?.locked ?? null,
        gateOwner: gate?.owner ?? null,
        viewMode: viewMode?.mode ?? null,
      },
    }
  }

  // ─── effect-last ───────────────────────────────────────────────────
  //
  // Read the LAST STICKY VALUE of an EffectBus effect (the bus replays
  // the last emission synchronously to a new subscriber — that replay IS
  // the read; the momentary subscription is removed immediately).
  // Diagnosis surface: "did a tile:hover / tile:action / render:cell-count
  // ever fire in this tab, and with what payload?"
  async #effectLast(req: BridgeRequest): Promise<BridgeResponse> {
    const name = typeof req.cell === 'string' ? req.cell.trim() : ''
    if (!name) return { id: req.id, ok: false, error: 'effect-last requires `cell` (effect name)' }
    let captured: unknown = undefined
    const off = EffectBus.on(name, (payload: unknown) => { captured = payload })
    try { if (typeof off === 'function') off() } catch { /* unsubscribe best-effort */ }
    return { id: req.id, ok: true, data: { name, last: captured === undefined ? null : captured } }
  }

  // ─── swarm-debug ───────────────────────────────────────────────────
  //
  // THE SWARM IN ONE READ: the swarm drone's walks, first announce, in-flight
  // work and peer counts; the mesh's relays, sockets and counters; the share
  // line and each host's last `sync:state` word and trouble; and whether this
  // tab is joined, with its zone minus the secret and the code. Read-only —
  // no emit, no write, no dial — and never a secret, a key or a private tile
  // name (assistant/swarm-debug.ts). The read a live failure needs when a
  // second tab on the hive is not an option.
  async #swarmDebug(req: BridgeRequest): Promise<BridgeResponse> {
    try { return { id: req.id, ok: true, data: swarmDebugSnapshot() } }
    catch (e) { return { id: req.id, ok: false, error: `swarm-debug failed: ${(e as Error)?.message ?? 'unknown'}` } }
  }

  // ─── hit-test ──────────────────────────────────────────────────────
  //
  // What is the TOPMOST element at a viewport point? The tile overlay's
  // click handler silently drops any click whose target is not the Pixi
  // canvas (`e.target !== #canvas`), while hover is computed from raw
  // coordinates and pierces covers — so "hover works, clicks are dead"
  // means something invisible sits over the canvas. This op names it.
  // Defaults to the canvas center when x/y are not given.
  async #hitTest(req: BridgeRequest): Promise<BridgeResponse> {
    const canvas = document.querySelector('canvas')
    const rect = canvas?.getBoundingClientRect()
    const point = req as unknown as { x?: unknown; y?: unknown }
    const x = typeof point.x === 'number' ? point.x : rect ? rect.left + rect.width / 2 : 0
    const y = typeof point.y === 'number' ? point.y : rect ? rect.top + rect.height / 2 : 0
    const stack = document.elementsFromPoint(x, y).slice(0, 5).map(el => ({
      tag: el.tagName.toLowerCase(),
      id: el.id || null,
      className: String((el as HTMLElement).className ?? '').slice(0, 80) || null,
      isTheCanvas: el === canvas,
    }))
    return { id: req.id, ok: true, data: { x, y, top: stack[0] ?? null, stack } }
  }

  // ─── diag-open ─────────────────────────────────────────────────────
  //
  // Emit the default `open` tile action for `label` exactly as a body
  // click on a leaf tile would — driving any
  // other tile:action consumer) from the bridge. Diagnosis: when this
  // opens the QA card but a real click does not, the break is in the
  // click gesture/guards, not the open pipeline.
  async #diagOpen(req: BridgeRequest): Promise<BridgeResponse> {
    const label = typeof req.cell === 'string' ? req.cell.trim() : ''
    if (!label) return { id: req.id, ok: false, error: 'diag-open requires `cell` (tile label)' }
    EffectBus.emit('tile:action', { action: 'open', label, q: 0, r: 0, index: 0 })
    return { id: req.id, ok: true, data: { emitted: 'open', label } }
  }

  // ─── decoration-add ────────────────────────────────────────────────
  //
  // Composite write: mint a decoration record in `__resources__` AND
  // wire its sig into the cell's `decorations` slot in one bridge call.
  // Equivalent to `put-resource` + `bag-add slot=decorations` but
  // saves a round-trip and atomically applies the cascade.
  //
  // Decoration JSONs live in `__resources__` (not `__optimization__`)
  // so they ride the existing replication/sharing pipeline. Peer adopters
  // resolve decoration sigs through the same getResource path as HTML
  // pages, images, and other shared content. `__optimization__` stays
  // reserved for personal-only decorations (Q&A, comms) that should not
  // leak across peers.
  //
  // Request shape:
  //   {
  //     op: 'decoration-add',
  //     segments: ['dolphin', 'site'],
  //     kind: 'visual:website:page',
  //     appliesTo: ['dolphin', 'site'],   // typically same as segments
  //     payload: { htmlSig: '…', ... },   // bee-specific, any JSON
  //     mark?: 'persistent',
  //     replaceKind?: true,               // remove existing of same kind
  //   }
  //
  // When `replaceKind` is true the worker scans the cell's current
  // `decorations` slot, fetches each entry from `__resources__` to read
  // its kind, drops any whose kind matches `req.kind`, then appends the
  // new sig. This preserves the "one page per cell" semantic for visual
  // bees like /website while leaving decorations of other kinds intact.
  // The dropped decoration JSONs themselves stay in `__resources__`
  // (signature-addressed; deduped against other consumers). GC of
  // orphans is a separate concern.
  async #decorationAdd(req: BridgeRequest): Promise<BridgeResponse> {
    const segments = (req.segments ?? []).map(s => String(s ?? '').trim()).filter(Boolean)
    if (segments.length === 0) return { id: req.id, ok: false, error: 'decoration-add requires `segments`' }

    const kind = typeof req.kind === 'string' ? req.kind.trim() : ''
    if (!kind) return { id: req.id, ok: false, error: 'decoration-add requires `kind`' }

    const appliesTo = Array.isArray(req.appliesTo) ? req.appliesTo.map(s => String(s)) : [...segments]
    const payload = (req.payload && typeof req.payload === 'object') ? req.payload : null
    if (!payload) return { id: req.id, ok: false, error: 'decoration-add requires `payload` (object)' }
    const mark = req.mark === 'persistent' ? 'persistent' : undefined

    const store = get<{
      putResource?: (blob: Blob) => Promise<string>
      getResource?: (sig: string) => Promise<Blob | null>
    }>('@hypercomb.social/Store')
    if (!store?.putResource) return { id: req.id, ok: false, error: 'Store.putResource not available' }

    const history = get<HistoryService>('@diamondcoreprocessor.com/HistoryService')
    if (!history) return { id: req.id, ok: false, error: 'HistoryService not available' }

    const committer = get<{
      commitSlotSet?: (segments: readonly string[], slot: string, sigs: readonly string[]) => Promise<void>
      commitSlotAppend?: (segments: readonly string[], slot: string, sig: string) => Promise<void>
      commitSlotRemove?: (segments: readonly string[], slot: string, sig: string) => Promise<void>
    }>('@diamondcoreprocessor.com/LayerCommitter')
    if (!committer?.commitSlotSet) {
      return { id: req.id, ok: false, error: 'LayerCommitter.commitSlotSet not available' }
    }

    // 1. Mint the decoration record.
    const record: Record<string, unknown> = { kind, appliesTo, payload }
    if (mark) record['mark'] = mark

    // Record the decoration's resource CLOSURE explicitly. Lineage doctrine: an
    // artifact declares its signature dependencies so the merkle/closure walk
    // carries them — never discovers them late.
    const refs = new Set<string>()
    // (a) Every resource sig nested ANYWHERE in the payload — covers a lightbox
    // gallery's `payload.images[]`, an attachment's `payload.sig`, and any
    // future kind that points straight at resources. Without this the
    // decoration JSON travels but its referenced bytes (the diagram SVGs) 404
    // for a fresh adopter.
    // — except group decorations: payload.sig is a group signature (pure
    // identity, sha256('group:'+meaning)); no bytes exist for it anywhere,
    // so declaring it would send every closure walker on a permanent 404.
    // — and creation decorations for the same reason: payload.id is a pure
    // identity (sha256 of the act's descriptor — see creation.ts), never a
    // stored resource. Harvesting it into `refs` poisons the closure walk
    // with a permanent 404 that blocks publishing the whole branch.
    if (kind !== 'group' && kind !== 'creation') for (const s of collectSigsDeep(payload)) refs.add(s)
    // (b) When the payload names an HTML body, read it NOW (it is local — the
    // caller put-resourced it moments ago) and capture `htmlSig` plus every
    // resource the body embeds (chrome.css, images). This closes the
    // "incomplete-closure" hole where an embedded stylesheet was silently
    // dropped when the body wasn't readable at push time — the exact reason a
    // travelled page rendered unstyled (htmlSig carried, chromeSig lost).
    const htmlSig = String((payload as Record<string, unknown>)['htmlSig'] ?? '').toLowerCase()
    // A page (htmlSig) or a room's bundle (bundleSig, lounge-view.drone.ts) this
    // bridge put is this hive's own: recorded in the allow-set so the gate runs
    // it as the hive (feature-availability.isLocallyAuthored). Bytes it did not
    // put stay what they were (M1, 2026-11-28).
    for (const key of ['htmlSig', 'bundleSig']) {
      const sig = String((payload as Record<string, unknown>)[key] ?? '').toLowerCase()
      if (this.#wrote.has(sig)) markAuthored(sig)
    }
    if (/^[0-9a-f]{64}$/.test(htmlSig)) {
      if (store.getResource) {
        try {
          const body = await store.getResource(htmlSig)
          if (body) {
            refs.add(htmlSig)
            for (const s of extractPageRefSigs(await body.text())) refs.add(s)
          }
        } catch { /* body unreadable now → push-time body parse still applies */ }
      }
    }
    if (refs.size) record['refs'] = [...refs]

    const recordBytes = new TextEncoder().encode(JSON.stringify(record))
    const newSig = await store.putResource(new Blob([recordBytes as BlobPart]))

    // 2. Read the cell's current decorations slot.
    const locationSig = await history.sign({ explorerSegments: () => segments })
    const layer = await history.currentLayerAt(locationSig)
    const cellName = layer?.name ?? segments[segments.length - 1] ?? ''
    const priorRaw = (layer as Record<string, unknown> | null)?.['decorations']
    let prior: string[] = Array.isArray(priorRaw) ? priorRaw.map(s => String(s)).filter(s => /^[0-9a-f]{64}$/.test(s)) : []

    // 3. If replaceKind, filter out existing entries of the same kind.
    //    Track dropped sigs so we can notify downstream observers
    //    (decoration-kind-index, etc.) that those entries are gone.
    const dropped: string[] = []
    if (req.replaceKind === true && store.getResource) {
      const kept: string[] = []
      for (const existingSig of prior) {
        if (existingSig === newSig) continue // dedup with new write
        try {
          const blob = await store.getResource(existingSig)
          if (!blob) { kept.push(existingSig); continue }
          const parsed = JSON.parse(await blob.text()) as { kind?: string }
          if (parsed?.kind === kind) { dropped.push(existingSig); continue }
          kept.push(existingSig)
        } catch {
          kept.push(existingSig) // malformed → keep (don't lose data on parse error)
        }
      }
      prior = kept
    }

    // 4. Idempotency: skip the cascade if the sig is already in the slot
    //    and nothing else changed.
    if (prior.includes(newSig) && dropped.length === 0) {
      return { id: req.id, ok: true, data: { sig: newSig, slot: 'decorations', unchanged: true, count: prior.length } }
    }
    const next = prior.includes(newSig) ? prior : [...prior, newSig]

    // 5. Cascade — SLOT-SCOPED. `committer.update` would take this
    //    `{ name, decorations }` as the cell's FULL new layer state and wipe
    //    every slot not named, `children` included: adding one decoration
    //    would orphan the cell's whole subtree, silently and without error.
    //    See #bagSet for the long version.
    if (!committer.commitSlotSet) {
      return { id: req.id, ok: false, error: 'LayerCommitter.commitSlotSet not available' }
    }
    // Deltas, not a whole-slot set: append/remove apply to the LIVE head
    // inside the commit FIFO, so a concurrent decoration or note landing
    // between the read above and this write is kept, never replaced.
    if (committer.commitSlotAppend && committer.commitSlotRemove) {
      for (const removedSig of dropped) await committer.commitSlotRemove(segments, 'decorations', removedSig)
      if (!prior.includes(newSig)) await committer.commitSlotAppend(segments, 'decorations', newSig)
    } else {
      await committer.commitSlotSet(segments, 'decorations', next)
    }

    // 6. Notify downstream observers. The cascade is already complete;
    //    LayerCommitter's `onTrigger` handler dedups against the
    //    no-op layer state. The decoration-kind-index listens here so
    //    visibleWhen reflects the new state without an OPFS round-trip.
    for (const removedSig of dropped) {
      EffectBus.emit('decorations:changed', { segments, op: 'removeSig', sig: removedSig })
    }
    EffectBus.emit('decorations:changed', { segments, op: 'append', sig: newSig })

    return { id: req.id, ok: true, data: { sig: newSig, slot: 'decorations', count: next.length, dropped: dropped.length } }
  }

  // ─── context-bag helpers ───────────────────────────────────────────
  //
  // Mutate a sig-array slot at `segments`. The slot defaults to
  // `context` (the LLM's per-cell bag) but the same machinery handles
  // any slot whose value is an array of resource sigs — pass req.slot
  // to override.
  //
  // Flow: read current layer at segments → splice the slot's sig array
  // → committer.update commits the new layer (one cascade up to root).
  async #bagMutate(req: BridgeRequest, mode: 'add' | 'remove'): Promise<BridgeResponse> {
    const sig = typeof req.sig === 'string' ? req.sig.trim() : ''
    if (!isSignature(sig)) return { id: req.id, ok: false, error: `bag-${mode} requires \`sig\` (64-hex)` }

    const segments = (req.segments ?? []).map(s => String(s ?? '').trim()).filter(Boolean)
    if (segments.length === 0) return { id: req.id, ok: false, error: `bag-${mode} requires \`segments\`` }

    const slot = (typeof req.slot === 'string' && req.slot.trim()) || CONTEXT_SLOT

    const history = get<HistoryService>('@diamondcoreprocessor.com/HistoryService')
    if (!history) return { id: req.id, ok: false, error: 'HistoryService not available' }

    const locationSig = await history.sign({ explorerSegments: () => segments })
    const layer = await history.currentLayerAt(locationSig)
    const cellName = layer?.name ?? segments[segments.length - 1] ?? ''
    const priorRaw = (layer as Record<string, unknown> | null)?.[slot]
    const prior: string[] = Array.isArray(priorRaw) ? priorRaw.map(s => String(s)) : []

    let next: string[]
    if (mode === 'add') {
      if (prior.includes(sig)) return { id: req.id, ok: true, data: { unchanged: true, slot, count: prior.length } }
      next = [...prior, sig]
    } else {
      if (!prior.includes(sig)) return { id: req.id, ok: true, data: { unchanged: true, slot, count: prior.length } }
      next = prior.filter(s => s !== sig)
    }

    const committer = get<{
      update?: (segments: readonly string[], layer: object) => Promise<string>
      commitSlotSet?: (segments: readonly string[], slot: string, sigs: readonly string[]) => Promise<void>
      commitSlotAppend?: (segments: readonly string[], slot: string, sig: string) => Promise<void>
      commitSlotRemove?: (segments: readonly string[], slot: string, sig: string) => Promise<void>
    }>('@diamondcoreprocessor.com/LayerCommitter')
    if (!committer?.update) return { id: req.id, ok: false, error: 'LayerCommitter.update not available' }

    // Record the page sigs this bridge put, written to a page slot (parity with
    // #bagSet / #update / #decorationAdd), so the gate runs them as the hive.
    // A sig the request only names stays what it was (M1).
    markLayerAuthoredPageSigs({ [slot]: next }, this.#wrote)
    // SET ONE SLOT, TOUCH NO OTHER — see #bagSet. `committer.update` reads a
    // `{ name, [slot] }` object as the cell's FULL new layer state ("absent ≡
    // empty"), so mutating one bag wiped `children` and every other slot the
    // cell was wearing. `children` already took the slot-scoped path for its
    // own reason (it is a NAME slot there, and a 64-hex "name" reads a cold
    // bag that auto-mints a husk tile); every other slot needs it too.
    if (!committer.commitSlotSet) {
      return { id: req.id, ok: false, error: 'LayerCommitter.commitSlotSet not available' }
    }
    // add/remove are deltas applied to the live head inside the FIFO, so a
    // concurrent writer's entry between the read above and this write survives.
    if (mode === 'add' && committer.commitSlotAppend) await committer.commitSlotAppend(segments, slot, sig)
    else if (mode === 'remove' && committer.commitSlotRemove) await committer.commitSlotRemove(segments, slot, sig)
    else await committer.commitSlotSet(segments, slot, next)
    return { id: req.id, ok: true, data: { slot, count: next.length, mode } }
  }

  /** Replace a slot's sig array atomically. Caller passes
   *  `segments`, optional `slot` (default `context`), and `cells` —
   *  the array of sigs the slot should hold AFTER the call. Other
   *  slots on the cell layer are untouched. Use this when a single
   *  resource per cell is the intent (e.g. one rendered page per
   *  cell): `{ op: 'bag-set', segments, cells: [pageSig] }`. */
  async #bagSet(req: BridgeRequest): Promise<BridgeResponse> {
    const segments = (req.segments ?? []).map(s => String(s ?? '').trim()).filter(Boolean)
    if (segments.length === 0) return { id: req.id, ok: false, error: 'bag-set requires `segments`' }

    const cells = req.cells
    if (!Array.isArray(cells)) return { id: req.id, ok: false, error: 'bag-set requires `cells` (array of sigs)' }
    const next = cells.map(s => String(s ?? '').trim()).filter(s => /^[0-9a-f]{64}$/.test(s))
    if (next.length !== cells.length) {
      return { id: req.id, ok: false, error: 'bag-set: every cell must be a 64-hex sig' }
    }

    const slot = (typeof req.slot === 'string' && req.slot.trim()) || CONTEXT_SLOT

    // A SET OF `children` IS A MEMBERSHIP REPLACE: every sibling the caller did
    // not list becomes unreferenced. Only a deliberate `replace: true` may do it.
    if (slot === 'children' && req.replace !== true) {
      return { id: req.id, ok: false, error: 'bag-set on `children` replaces membership and orphans every sibling not listed; use bag-add to append, or pass replace:true to replace deliberately' }
    }

    const history = get<HistoryService>('@diamondcoreprocessor.com/HistoryService')
    if (!history) return { id: req.id, ok: false, error: 'HistoryService not available' }

    const locationSig = await history.sign({ explorerSegments: () => segments })
    const layer = await history.currentLayerAt(locationSig)
    const cellName = layer?.name ?? segments[segments.length - 1] ?? ''

    const committer = get<{
      update?: (segments: readonly string[], layer: object) => Promise<string>
      commitSlotSet?: (segments: readonly string[], slot: string, sigs: readonly string[]) => Promise<void>
    }>('@diamondcoreprocessor.com/LayerCommitter')
    if (!committer?.update) return { id: req.id, ok: false, error: 'LayerCommitter.update not available' }

    // A page this bridge put, written to a page-bearing slot (`website`/
    // `context`), is this hive's own — record its sigs so the gate treats it as
    // own. A sig the request only names stays what it was (M1). One helper
    // across every slot-writer keeps coverage from drifting.
    markLayerAuthoredPageSigs({ [slot]: next }, this.#wrote)
    // SET ONE SLOT, TOUCH NO OTHER — via `commitSlotSet`, never `update`.
    //
    // `LayerCommitter.update` is the layer-as-primitive write: the caller
    // passes the FULL new layer state and "absent ≡ empty", so every slot the
    // caller did not name is WIPED. Naming one slot in a `{ name, [slot] }`
    // object therefore silently erased the cell's `children` — and its notes,
    // and everything else it was wearing. A `bag-set properties` on a tile
    // with seven children left seven orphans: still resolvable by their own
    // path, simply gone from their parent's membership, so nothing draws them
    // and nothing errors. You only notice by eye. (Same shape as the
    // inflate-on-the-write-side orphaning, arriving through a different door.)
    //
    // `children` already took this path, for its own reason: it is a NAME slot
    // in `update`, so a 64-hex sig would be resolved as a tile NAME, reading a
    // cold bag that auto-mints a `{name:<sig>}` husk tile. Children carry sigs
    // already. That special case was right and was hiding how wrong the
    // general case was — every OTHER slot needs the same commit, for the
    // opposite reason.
    if (!committer.commitSlotSet) {
      return { id: req.id, ok: false, error: 'LayerCommitter.commitSlotSet not available' }
    }
    await committer.commitSlotSet(segments, slot, next)
    return { id: req.id, ok: true, data: { slot, count: next.length } }
  }

  /** Mint a build revision for the subtree at `segments` — the LAST call
   *  of every multi-file build pass (documentation/build-revisions.md).
   *  Seals the subtree, no-ops when the head record already names that
   *  seal (idempotent rebuild), else writes the record and appends its
   *  sig to the `builds` slot. `{ op: 'build-record', segments, label? }`. */
  async #buildRecord(req: BridgeRequest): Promise<BridgeResponse> {
    const segments = (req.segments ?? []).map(s => String(s ?? '').trim()).filter(Boolean)
    if (segments.length === 0) {
      return { id: req.id, ok: false, error: 'build-record requires `segments` (for the whole hive, use /snapshot)' }
    }
    const result = await mintBuildRecord(
      segments,
      typeof req.label === 'string' ? req.label : undefined,
      req.dryRun === true ? { dryRun: true } : undefined,
    )
    if ('error' in result) return { id: req.id, ok: false, error: result.error }
    return { id: req.id, ok: true, data: result }
  }

  /** Merge ONE colon-keyed root into the publisher's OWN signed hive
   *  index — the install-channel producer (install-by-replication.md,
   *  steps 2+6): `{ op: 'hive-root-set', key, sig, host? }`. The deploy
   *  drives this over the bridge after upload, so signing stays in the
   *  browser's NostrSigner (custody: browser-over-bridge, decided
   *  2026-08-30). Colon-less keys are REFUSED at this surface: a folded
   *  site lineage can never carry a colon, so the bridge can stamp
   *  install channels but never clobber a published site. All index
   *  safety (404-only empty baseline, refuse-on-unreadable, one-key
   *  merge, unchanged no-op) lives in setHiveRoot. */
  async #hiveRootSet(req: BridgeRequest): Promise<BridgeResponse> {
    const key = String(req.key ?? '').trim()
    const sig = String(req.sig ?? '').trim().toLowerCase()
    if (!key.includes(':')) {
      return { id: req.id, ok: false, error: 'hive-root-set requires a colon-carrying key (e.g. install:essentials) — site lineage roots are not settable over the bridge' }
    }
    // A COLON IS NOT A LICENCE. The colon rule only proves the key is not a
    // site lineage; it says nothing about whether advancing it is a DEPLOY
    // STAMP (install:<channel>, which is what this op exists for) or a
    // PARTICIPANT ACT. `vocabulary:hive` is the second kind — publishing what
    // words you hold is something the participant does, at their own gesture,
    // or the scope model is decoration. Refused as DATA, in hive-link.ts, so
    // the list extends without touching this worker again.
    if (!bridgeMaySetRootKey(key)) {
      return { id: req.id, ok: false, error: `hive-root-set refuses '${key}' — only an install:<channel> stamp is settable over the bridge; everything else is a participant act` }
    }
    // A write: the zone root, never its retired `content.` face.
    const host = zoneDoor(String(req.host ?? '').trim().toLowerCase() || PUBLIC_CONTENT_HOSTS[0] || '')
    if (!host) return { id: req.id, ok: false, error: 'no index host configured' }
    const result = await setHiveRoot(host, key, sig)
    if (!result.ok) return { id: req.id, ok: false, error: result.reason ?? 'hive-root-set failed' }
    return {
      id: req.id, ok: true,
      data: {
        key: result.key, sig: result.sig, host: result.host,
        pubkey: result.pubkey, createdAt: result.createdAt,
        ...(result.reason === 'unchanged' ? { unchanged: true } : {}),
        ...(result.followers?.length ? { followers: result.followers } : {}),
      },
    }
  }

  // ─── property stamp ────────────────────────────────────────────────
  //
  // Write a key=value into the cell's properties slot on its layer.
  // Used for legacy paths still keyed by cell-property name (websiteSig,
  // custom renderer overrides). Slot-based authors should prefer
  // `update` / `bag-add` for new fields; `stamp` is for the pre-slot
  // property surface that lives in the layer's `properties` slot.
  // Layer-slot writes emit `cell:0000-changed` so nurse cache
  // invalidation fires correctly across both legacy and new paths.
  async #stamp(req: BridgeRequest): Promise<BridgeResponse> {
    const segments = (req.segments ?? [])
      .map(s => normalizeCell(String(s ?? '').trim()))
      .filter(Boolean) as string[]
    if (segments.length === 0) return { id: req.id, ok: false, error: 'stamp requires `segments`' }

    const layer = req.layer
    if (!layer || typeof layer !== 'object') {
      return { id: req.id, ok: false, error: 'stamp requires `layer` with property key→value pairs' }
    }

    const parentSegments = segments.slice(0, -1)
    const cellName = segments[segments.length - 1]

    // Strip non-scalar values so callers can't accidentally smuggle a
    // nested object that would round-trip through JSON.stringify but
    // confuse downstream readers expecting flat property scalars.
    const updates: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(layer)) {
      if (v === null || ['string', 'number', 'boolean'].includes(typeof v)) updates[k] = v
    }
    // The props index follows via writeTilePropertiesAt's central
    // layer-keyed seed, and the render derives from canonical on a miss —
    // no location write needed (Phase C sweep, visuals-across-lineages.md).
    // YOUR PROPERTIES WIN. The tile's own values stand; the stamp only fills
    // what is absent. The picture keys travel as one unit: if the tile already
    // wears any picture (or a participant image), none of the stamp's are taken.
    // `replace:true` is the explicit, deliberate edit.
    const skipped: string[] = []
    if (req.replace !== true) {
      const own = await readOwnTilePropertiesAt(parentSegments, cellName)
      const pictureKeys = ['small', 'flat', 'large', 'imageSig', PARTICIPANT_MARK, SUBSTRATE_MARK]
      const ownsPicture = isParticipantImage(own) || pictureKeys.some(k => k in own)
      for (const k of Object.keys(updates)) {
        const owned = k in own && own[k] !== undefined && own[k] !== null && own[k] !== ''
        if (owned || (ownsPicture && pictureKeys.includes(k))) { skipped.push(k); delete updates[k] }
      }
    }
    if (Object.keys(updates).length > 0) {
      await writeTilePropertiesAt(parentSegments, cellName, updates)
      EffectBus.emit<{ cell: string; segments: readonly string[] }>('tile:saved', { cell: cellName, segments: parentSegments })
    }

    return { id: req.id, ok: true, data: { keys: Object.keys(updates), skipped } }
  }

  // Recursive sig → JSON inflater. Caller hands a 64-hex sig (or a
  // segments path that resolves to the current layer sig at that
  // location) and receives the fully-inflated merkle subtree as a
  // self-contained JSON value. Mechanical primitive — the LLM
  // composes by passing sigs around, this returns the content.
  // Raw layer read — returns slot values with their underlying sig
  // arrays preserved, NOT recursively resolved into their content.
  // Use when the caller needs the canonical sig of a slot entry
  // (e.g. a Q&A pass needs the qa-slot resource sig so the
  // in-page answer composer can `bag-remove` the right entry on
  // submit). `inflate` resolves sigs into their JSON which drops
  // the addressing — this op keeps the addressing intact.
  async #layerAt(req: BridgeRequest): Promise<BridgeResponse> {
    const segments = (req.segments ?? []).map(s => String(s ?? '').trim()).filter(Boolean)
    const history = get<HistoryService>('@diamondcoreprocessor.com/HistoryService')
    if (!history) return { id: req.id, ok: false, error: 'HistoryService not available' }
    const locationSig = await history.sign({ explorerSegments: () => segments })
    const layer = await history.currentLayerAt(locationSig)
    if (!layer) return { id: req.id, ok: false, error: `no layer at /${segments.join('/')}` }
    return { id: req.id, ok: true, data: layer }
  }

  // GATHER a page's own tiles into the group it is linked to — the same act as
  // the references window's Review (GatherLinkService.gatherOwn), for the named
  // tiles only. `segments` = the page, `cells` = the tile names. Answers the
  // names actually gathered.
  async #gatherOwn(req: BridgeRequest): Promise<BridgeResponse> {
    const segments = (req.segments ?? []).map(s => String(s ?? '').trim()).filter(Boolean)
    const names = (req.cells ?? []).map(s => String(s ?? '').trim()).filter(Boolean)
    if (segments.length === 0 || names.length === 0) return { id: req.id, ok: false, error: 'gather-own requires `segments` and `cells`' }
    const link = get<{ gatherOwn?(page: readonly string[], names: readonly string[]): Promise<string[]> }>('@diamondcoreprocessor.com/GatherLinkService')
    if (!link?.gatherOwn) return { id: req.id, ok: false, error: 'GatherLinkService not available' }
    const gathered = await link.gatherOwn(segments, names)
    return { id: req.id, ok: true, data: { gathered } }
  }

  // EVERY revision a location has held, oldest first — `layer-at` answers only
  // the head. A repair needs the earlier ones: a tile whose head went wrong is
  // put right by committing an earlier layer again (read it with
  // `layer-by-sig`), never by deleting the marker that went wrong.
  async #layersAt(req: BridgeRequest): Promise<BridgeResponse> {
    const segments = (req.segments ?? []).map(s => String(s ?? '').trim()).filter(Boolean)
    const history = get<HistoryService>('@diamondcoreprocessor.com/HistoryService')
    if (!history) return { id: req.id, ok: false, error: 'HistoryService not available' }
    const locationSig = await history.sign({ explorerSegments: () => segments })
    const layers = await history.listLayers(locationSig)
    // A REVISION'S TIME IS ITS FILE'S, AND SOME STORES DO NOT KEEP ONE. On
    // the packed store every marker reports 0, which read as 1970 and made
    // a restore impossible to choose by date (the housekeeping manager,
    // 2026-10-01). Unknown is said as null, never as a date.
    return { id: req.id, ok: true, data: layers.map(entry => ({ index: entry.index, layerSig: entry.layerSig, at: entry.at > 0 ? entry.at : null })) }
  }

  // Raw layer read BY SIGNATURE — the sig-addressed twin of `layer-at`.
  //
  // A parent's `children` slot holds LAYER sigs, and a layer sig is NOT a
  // resource: `get-resource` on one answers "resource not found: <sig>".
  // Bridge callers that wanted a child's NAME therefore had only `inflate`,
  // which resolves the ENTIRE subtree to read one string — and several
  // scripts instead reached for `get-resource`, silently got nothing back,
  // and concluded the parent had no children. This is the one-hop read:
  // slots stay as sigs, exactly as `layer-at` leaves them.
  async #layerBySig(req: BridgeRequest): Promise<BridgeResponse> {
    const sig = typeof req.cell === 'string' ? req.cell.trim() : ''
    if (!isSignature(sig)) {
      return { id: req.id, ok: false, error: 'layer-by-sig requires a 64-hex layer sig in `cell`' }
    }
    const history = get<HistoryService>('@diamondcoreprocessor.com/HistoryService')
    if (!history) return { id: req.id, ok: false, error: 'HistoryService not available' }
    const layer = await history.getLayerBySig(sig)
    if (!layer) return { id: req.id, ok: false, error: `no layer for sig ${sig}` }
    return { id: req.id, ok: true, data: layer }
  }

  /** `slice-create`: mint a merkle slice from `{ name, sigs }` — the bridge
   *  door onto `context-slices.ts`'s `mintSlice`, mirroring `#layerBySig`'s
   *  style. Same act `commands/slice.queen.ts` performs from the command
   *  line; a responder reaches it here instead of typing `/slice`. */
  async #sliceCreate(req: BridgeRequest): Promise<BridgeResponse> {
    const name = typeof req.name === 'string' ? req.name : ''
    const sigs = Array.isArray(req.sigs) ? req.sigs.filter((s): s is string => typeof s === 'string') : []
    const result = await mintSlice(name, sigs)
    return result.ok
      ? { id: req.id, ok: true, data: { sig: result.sig } }
      : { id: req.id, ok: false, error: result.reason }
  }

  async #inflate(req: BridgeRequest): Promise<BridgeResponse> {
    let sig = typeof req.cell === 'string' ? req.cell.trim() : ''
    // Optional, and cheap: a pool-hit-only accelerator, never a change to
    // what `inflate` resolves when it misses.
    const options = req.lens === 'llm' ? { lens: llmContextLens(new LlmContextService()) } : undefined

    // No sig → resolve segments to the current layer at that location.
    if (!sig && req.segments) {
      const segments = req.segments.map(s => String(s ?? '').trim()).filter(Boolean)
      const history = get<HistoryService>('@diamondcoreprocessor.com/HistoryService')
      if (!history) return { id: req.id, ok: false, error: 'HistoryService not available' }
      const locationSig = await history.sign({ explorerSegments: () => segments })
      const layer = await history.currentLayerAt(locationSig)
      if (!layer) return { id: req.id, ok: false, error: `no layer at /${segments.join('/')}` }
      const inflated = await inflate(layer, new Set(), options)
      return { id: req.id, ok: true, data: inflated }
    }

    if (!isSignature(sig)) {
      return { id: req.id, ok: false, error: 'inflate requires a 64-hex sig (in `cell`) or `segments`' }
    }

    const inflated = await inflate(sig, new Set(), options)
    return { id: req.id, ok: true, data: inflated }
  }

  // Read notes at an EXPLICIT cell location (parentSegments + cellLabel).
  // Headless mirror of `note-add` — uses NotesService.getNotesAtSegments
  // so the bridge can read any cell's notes without temporarily navigating.
  async #noteList(req: BridgeRequest): Promise<BridgeResponse> {
    const segments = (req.segments ?? []).map(s => String(s ?? '').trim()).filter(Boolean)
    if (segments.length === 0) {
      return { id: req.id, ok: false, error: 'no segments provided' }
    }
    const notes = get<{
      getNotesAtSegments?: (s: readonly string[]) => Promise<unknown[]>
    }>('@diamondcoreprocessor.com/NotesService')
    if (!notes?.getNotesAtSegments) {
      return { id: req.id, ok: false, error: 'NotesService.getNotesAtSegments not available' }
    }
    const items = await notes.getNotesAtSegments(segments)
    return { id: req.id, ok: true, data: items }
  }

  // List child cell folders at EXPLICIT segments — bypasses the user's
  // current navigation. Walks from the absolute hypercombRoot (NOT the
  // lineage's current explorerDir) so segments are interpreted as a
  // path from root, identical regardless of where the user is.
  async #listAt(req: BridgeRequest): Promise<BridgeResponse> {
    const segments = (req.segments ?? []).map(s => String(s ?? '').trim()).filter(Boolean)
    // A CALLER THAT SPEAKS FOR AN OUTSIDE MODEL (`withhold: true` — the hive
    // managers' tree) never hears a withheld tile's name: `tree /` listed
    // /susan and /howard to them (the housekeeping manager, 2026-10-11).
    const withheld = (req as { withhold?: unknown }).withhold === true
      ? get<{ covers?: (s: readonly string[]) => boolean }>('@hypercomb.social/AiWithheld')
      : undefined
    const shown = (names: readonly string[]): string[] =>
      withheld?.covers ? names.filter(name => !withheld.covers!([...segments, name])) : [...names]

    // A tile is not a named directory in the flat-root model: its children are
    // the sigs in its LAYER's `children` slot, and each child's NAME is in that
    // child's own layer. So resolve the location through its layer — the same
    // door `layer-at`, `inspect` and `note-list` already use — and answer the
    // child names. Only when no layer exists at the location does the old
    // named-directory walk below run.
    const history = get<HistoryService>('@diamondcoreprocessor.com/HistoryService')
    if (history) {
      const locationSig = await history.sign({ explorerSegments: () => segments })
      const layer = await history.currentLayerAt(locationSig)
      if (layer) {
        const childSigs = Array.isArray(layer.children) ? layer.children.filter(isSignature) : []
        const childLayers = await Promise.all(childSigs.map(sig => history.getLayerBySig(sig).catch(() => null)))
        const names = new Set<string>()
        for (const child of childLayers) {
          if (typeof child?.name === 'string' && child.name) names.add(child.name)
        }
        return { id: req.id, ok: true, data: shown([...names]).sort((a, b) => a.localeCompare(b)) }
      }
    }

    const store = get<{
      hypercombRoot?: FileSystemDirectoryHandle | null
      legacyHive?: FileSystemDirectoryHandle | null
      legacyHypercombIo?: FileSystemDirectoryHandle | null
    }>('@hypercomb.social/Store')
    if (!store?.hypercombRoot) return { id: req.id, ok: false, error: 'no hypercombRoot' }

    // Named tile dirs live in the (still-undrained) legacy content roots as
    // well as the flat root — resolve the path root-first, then through the
    // legacy roots (union rule), so a partially-drained boot still lists cells.
    const resolveUnder = async (root: FileSystemDirectoryHandle): Promise<FileSystemDirectoryHandle | null> => {
      let dir: FileSystemDirectoryHandle = root
      for (const seg of segments) {
        const clean = normalizeCell(seg)
        if (!clean) continue
        try { dir = await dir.getDirectoryHandle(clean, { create: false }) }
        catch { return null }
      }
      return dir
    }
    let dir: FileSystemDirectoryHandle | null = null
    for (const root of [store.hypercombRoot, store.legacyHive ?? null, store.legacyHypercombIo ?? null]) {
      if (!root) continue
      dir = await resolveUnder(root)
      if (dir) break
    }
    if (!dir) return { id: req.id, ok: false, error: `path not found: ${segments.join('/')}` }
    const cells = await this.#listCellFolders(dir)
    return { id: req.id, ok: true, data: shown(cells) }
  }

  // Compute ONE deterministic signature over every note id in the whole
  // tree — a "notes digest". Walks every cell folder from the content root
  // (reusing #listCellFolders), reads each cell's notes via
  // NotesService.getNotesAtSegments, collects every note id (recursing
  // through note children), sorts them, and signs the canonical JSON.
  // Because note ids ARE content sigs, any note add / edit / delete changes
  // the set → changes the digest. The feedback-loop routine stores the
  // prior digest and re-fires the loop when it differs. Read-only.
  async #notesDigest(req: BridgeRequest): Promise<BridgeResponse> {
    const history = get<HistoryService>('@diamondcoreprocessor.com/HistoryService')
    if (!history) return { id: req.id, ok: false, error: 'HistoryService not available' }

    // Walk the LAYER tree PATH-ADDRESSED — start at root segments [] and
    // recurse by child NAME, reading each location's OWN current head via
    // currentLayerAt. Per-page history retired the leaf→root cascade, so a
    // parent's stored child sig is a STALE hint: descending by re-resolving
    // those sigs (getLayerBySig) would read each child's OLD version and miss
    // deep note edits. Names are immutable, so we resolve the name from the
    // (possibly stale) sig, then re-sign the child's path for a fresh read.
    // At every layer collect its `notes` slot entries: each is a note-layer
    // sig, i.e. the note's stable content-addressed id. Because ids ARE
    // content sigs, any add / edit / delete changes the set, hence the digest.
    const noteIds = new Set<string>()
    const visited = new Set<string>()

    const collectNotes = (layer: { notes?: unknown } | null): void => {
      const notes = layer?.notes
      if (Array.isArray(notes)) {
        for (const s of notes) if (typeof s === 'string' && isSignature(s)) noteIds.add(s)
      }
    }

    const walk = async (segments: readonly string[]): Promise<void> => {
      const locSig = await history.sign({ explorerSegments: () => [...segments] })
      const layer = await history.currentLayerAt(locSig) as
        { notes?: unknown; children?: unknown } | null
      if (!layer) return
      collectNotes(layer)
      const children = Array.isArray(layer.children) ? layer.children : []
      for (const childSig of children) {
        if (typeof childSig !== 'string' || !isSignature(childSig)) continue
        // Name from the (maybe stale) sig is still correct — names never change.
        const childLayer = await history.getLayerBySig(childSig)
        const childName = typeof childLayer?.name === 'string' ? childLayer.name.trim() : ''
        if (!childName) continue
        const childPath = [...segments, childName]
        const key = childPath.join(' ')
        if (visited.has(key)) continue
        visited.add(key)
        await walk(childPath)
      }
    }

    await walk([])

    const sorted = [...noteIds].sort()
    const canonical = JSON.stringify(sorted)
    const digest = await SignatureService.sign(new TextEncoder().encode(canonical).buffer as ArrayBuffer)
    return { id: req.id, ok: true, data: { digest, noteCount: sorted.length, noteIds: sorted } }
  }

  // Append a note to a cell at explicit segments. Calls
  // NotesService.addAtSegments — same upsert path as user-typed notes.
  // Headless: no dependency on the current navigation lineage.
  //
  // `mark` is the icon from the participant's own palette, and it is what
  // decides whether the row reads as a POINT (a constrained line carrying
  // structure) or a NOTE (prose) — the role lives on the palette entry, not
  // here, so this passes the icon through and classifies nothing itself.
  // Optional: without it the row is unmarked, exactly as before.
  async #noteAdd(req: BridgeRequest): Promise<BridgeResponse> {
    const cell = req.cell
    const text = req.text
    const segments = req.segments ?? []
    if (typeof cell !== 'string' || !cell) {
      return { id: req.id, ok: false, error: 'missing cell label' }
    }
    if (typeof text !== 'string' || !text) {
      return { id: req.id, ok: false, error: 'missing note text' }
    }
    const mark = typeof (req as { mark?: unknown }).mark === 'string'
      ? (req as { mark: string }).mark
      : null
    const notes = get<{
      addAtSegments?: (
        s: readonly string[], c: string, t: string,
        shape?: unknown, mark?: string | null,
      ) => Promise<void>
    }>('@diamondcoreprocessor.com/NotesService')
    if (!notes?.addAtSegments) {
      return { id: req.id, ok: false, error: 'NotesService.addAtSegments not available' }
    }
    // NotesService normalizes the icon name and drops anything malformed, so
    // a bad mark degrades to an unmarked note rather than failing the write.
    await notes.addAtSegments(segments, cell, text, null, mark)
    return { id: req.id, ok: true }
  }

  // Break one note into a one-line head plus a sub-note per part, IN PLACE —
  // the note keeps its slot position, its mark and any children it already
  // had, and the whole split is ONE layer no matter how many parts it makes.
  // This is how a LIST gets authored over the bridge: the head is the point,
  // the parts are the points and prose notes hanging under it.
  //
  //   { op: 'note-split', cell, segments, sig: <noteId>, head: '…',
  //     parts: [ 'plain text', { text: '…', mark: 'notes' } ] }
  //
  // Purely additive: it never deletes a note. A note that shouldn't be split
  // is simply never passed here, and a split that can't be honoured (blank
  // head, no usable parts, unknown note) leaves the tree untouched and mints
  // no layer — see NotesService.splitAtSegments.
  async #noteSplit(req: BridgeRequest): Promise<BridgeResponse> {
    const cell = req.cell
    const segments = req.segments ?? []
    const noteId = typeof req.sig === 'string' ? req.sig.trim() : ''
    const rawHead = (req as unknown as { head?: unknown }).head
    const head = typeof rawHead === 'string' ? rawHead : ''
    const parts = (req as { parts?: unknown }).parts
    if (typeof cell !== 'string' || !cell) {
      return { id: req.id, ok: false, error: 'missing cell label' }
    }
    if (!noteId) {
      return { id: req.id, ok: false, error: 'missing noteId (pass via `sig` field)' }
    }
    if (!Array.isArray(parts)) {
      return { id: req.id, ok: false, error: 'missing parts (array of strings or {text, mark})' }
    }
    const notes = get<{
      splitAtSegments?: (
        s: readonly string[], c: string, id: string, head: string,
        parts: readonly (string | { text: string; mark?: string | null })[],
      ) => Promise<void>
      getNotesAtSegments?: (s: readonly string[]) => Promise<unknown[]>
    }>('@diamondcoreprocessor.com/NotesService')
    if (!notes?.splitAtSegments) {
      return { id: req.id, ok: false, error: 'NotesService.splitAtSegments not available' }
    }
    await notes.splitAtSegments(
      segments, cell, noteId, head,
      parts as readonly (string | { text: string; mark?: string | null })[],
    )
    // Report the note's NEW sig — the split rewrote its bytes, so the caller's
    // noteId is stale the moment this resolves. Without this a caller walking
    // a list would have to re-read the whole cell to keep going.
    let sig: string | null = null
    try {
      const after = await notes.getNotesAtSegments?.([...segments, cell]) ?? []
      const hit = (after as { id?: string; text?: string }[])
        .find(n => n.text === head.trim())
      sig = hit?.id ?? null
    } catch { /* the split landed; reporting the new sig is best-effort */ }
    return { id: req.id, ok: true, data: { cell, sig } }
  }

  // Remove a note by id from a cell at explicit segments. Calls
  // NotesService.deleteAtSegments — same merkle cascade as user-driven
  // delete. Used for migration scripts that retract [Q]-prefixed legacy
  // notes once they've been copied into __optimization__/.
  async #noteDelete(req: BridgeRequest): Promise<BridgeResponse> {
    const cell = req.cell
    const noteId = typeof req.sig === 'string' ? req.sig.trim() : ''
    const segments = req.segments ?? []
    if (typeof cell !== 'string' || !cell) {
      return { id: req.id, ok: false, error: 'missing cell label' }
    }
    if (!noteId) {
      return { id: req.id, ok: false, error: 'missing noteId (pass via `sig` field)' }
    }
    const notes = get<{
      deleteAtSegments?: (s: readonly string[], c: string, n: string) => Promise<void>
    }>('@diamondcoreprocessor.com/NotesService')
    if (!notes?.deleteAtSegments) {
      return { id: req.id, ok: false, error: 'NotesService.deleteAtSegments not available' }
    }
    await notes.deleteAtSegments(segments, cell, noteId)
    return { id: req.id, ok: true, data: { cell, noteId } }
  }

  // Layer-as-primitive update. Caller passes `{ segments, layer }` where
  // layer is `{ name, ...slots }`. Slot names are conventional (children,
  // tags, notes, etc.). Empty arrays wipe the slot. One awaited commit at
  // the location; `children` is a list of tile NAMES, resolved there.
  async #update(req: BridgeRequest): Promise<BridgeResponse> {
    const layer = req.layer
    if (!layer || typeof layer !== 'object') {
      return { id: req.id, ok: false, error: 'no layer provided' }
    }
    // A SIG IS NOT A NAME. `children` here resolves each entry as a tile name
    // at this location, so a layer read back from `layer-at` (whose children
    // are sigs) and written straight back replaced every child with an empty
    // tile named after its own hex. Refused, and the move that was meant is
    // named: a tile changes parent by `submit` with `into`, its sig unchanged.
    const sentChildren = (layer as { children?: unknown }).children
    if (Array.isArray(sentChildren) && sentChildren.some(c => /^[0-9a-f]{64}$/.test(String(c ?? '').trim()))) {
      return {
        id: req.id, ok: false,
        error: 'update children are tile NAMES, not signatures; to move tiles to a new parent, submit "into <destination> = [<tile>, ...]"',
      }
    }

    // Build parentSegments from the request — no folder walk, no
    // dir minting. Layer is the only source of truth for hierarchy;
    // committer.update is the only write API. The previous folder-mirror
    // step (mint parent dirs + mint each child name) was a parallel-store
    // write that nothing in the render path reads.
    const parentSegments: string[] = []
    if (req.segments?.length) {
      for (const raw of req.segments) {
        const seg = normalizeCell(raw)
        if (seg) parentSegments.push(seg)
      }
    }

    const childrenRaw = (layer as { children?: unknown }).children
    const children = Array.isArray(childrenRaw) ? childrenRaw.map(c => normalizeCell(String(c))).filter(Boolean) : []

    const committer = get<{
      update?: (segments: readonly string[], layer: object) => Promise<void>
    }>('@diamondcoreprocessor.com/LayerCommitter')

    if (!committer?.update) {
      return { id: req.id, ok: false, error: 'committer.update not available' }
    }

    // Raw layer writes can author a page directly into the `website`/`context`
    // slots (e.g. a page refresh writing context:[htmlSig,...] alongside
    // children, which bag-set can't do). Record those this bridge put so the
    // gate treats them as the participant's own — the generic-update coverage
    // the decoration / bag-set paths would otherwise miss. A sig the request
    // only names stays what it was (M1).
    markLayerAuthoredPageSigs(layer, this.#wrote)
    if (req.replace === true) {
      await committer.update(parentSegments, layer)
      return { id: req.id, ok: true, data: { count: children.length, segments: parentSegments } }
    }

    // COMBINE, NEVER REPLACE. Without an explicit `replace:true` the owner's
    // layer stands and the incoming one only adds: children APPEND by name
    // (existing siblings stay listed), list slots append their absent entries
    // in the commit queue, scalars fill only where the owner has none. Empty
    // arrays wipe nothing. (Same rules as combineLayers in core; the committer
    // has no combine delta yet, so the union is expressed as in-queue appends.)
    const history = get<HistoryService>('@diamondcoreprocessor.com/HistoryService')
    const head = history
      ? await history.currentLayerAt(await history.sign({ explorerSegments: () => parentSegments }))
      : null
    const own = (head ?? {}) as Record<string, unknown>
    const slotCommitter = committer as {
      commitSlotAppend?: (segments: readonly string[], slot: string, sig: string) => Promise<void>
    }
    const scalars: Record<string, unknown> = {}
    let appended = 0
    for (const [slot, value] of Object.entries(layer)) {
      if (slot === 'name' || slot === 'children') continue
      if (Array.isArray(value)) {
        const have = new Set(Array.isArray(own[slot]) ? (own[slot] as unknown[]).map(v => String(v)) : [])
        for (const v of value) {
          const entry = String(v ?? '').trim()
          if (!entry || have.has(entry)) continue
          if (!slotCommitter.commitSlotAppend) return { id: req.id, ok: false, error: 'LayerCommitter.commitSlotAppend not available' }
          have.add(entry)
          await slotCommitter.commitSlotAppend(parentSegments, slot, entry)
          appended++
        }
      } else if (value !== undefined && value !== null && value !== '') {
        const mine = own[slot]
        if (mine === undefined || mine === null || mine === '') scalars[slot] = value
      }
    }
    if (Object.keys(scalars).length > 0) await committer.update(parentSegments, { ...(layer.name ? { name: layer.name } : {}), ...scalars })
    if (children.length > 0) {
      for (const name of children) EffectBus.emit('cell:added', { cell: name, segments: parentSegments.slice() })
      await new hypercomb().act()
    }
    return { id: req.id, ok: true, data: { count: children.length, appended, segments: parentSegments } }
  }

  // Mirrors a human keystroke into the in-app command line. Emits the same
  // EffectBus channel a future remote caller would use; the command-line
  // component subscribes and runs the existing submit pipeline. Text is
  // forwarded verbatim so anything the keyboard accepts (slash behaviours,
  // bracket selects, multi-token grammar, plain cell names) just works.
  //
  // AND IT WAITS FOR AN ANSWER. This used to emit and return `{ok:true}` on the
  // next line, which meant "the effect was delivered" and was read by every
  // caller as "the command ran". Measured over the live bridge 2026-09-04, it
  // was wrong twice in six calls — bare prose did nothing, `/remove` did
  // nothing, both answered ok. An agent that cannot tell success from silence
  // cannot correct itself, and will report a success to a participant for a
  // sentence that did nothing.
  //
  // The receipt says only what the command line can honestly know
  // (`RemoteSubmitOutcome` in core): `ran` with a per-action list where ok is
  // DID-NOT-THROW, `ambiguous` with the claimants so a caller can choose and
  // say it again, `refused` for a destructive verb that needs a person, or
  // `unknown` when the line went to the legacy pipeline, whose completion is
  // not observable. `ok` on the wire stays true for all of them: the call
  // itself succeeded, and `outcome.kind` is what the caller must read.
  //
  // TRANSIENT, NOT `emit`. A stored last value replays to late subscribers, so
  // a re-created command line would RE-EXECUTE the previous bridge line with
  // no caller and no receipt. EffectBus dispatches synchronously, so
  // `accepted` is already true here if a command line was listening at all.
  // ONE COMMAND LINE, ONE SENTENCE AT A TIME. What a sentence says comes back
  // on the activity log, which is one shared stream: three managers reading at
  // once each heard the others' answers (7 of 12 reads, the games manager, and
  // 9 of 28, housekeeping, 2026-10-22). A sentence that asks to stop early
  // (`quiet`) is bounded, so it takes its turn; a sentence that waits out a
  // long window (no `quiet`: a publish) is not queued behind or in front of
  // anything. And a turn is never waited for past SUBMIT_TURN_MS: a cold find
  // must not starve a read whose caller gives up in half a minute.
  #sentences: Promise<unknown> = Promise.resolve()

  async #submit(req: BridgeRequest): Promise<BridgeResponse> {
    if (!(Number.isFinite(req.quiet) && Number(req.quiet) > 0)) return this.#submitNow(req)
    const before = this.#sentences
    const mine = (async (): Promise<BridgeResponse> => {
      let timer: ReturnType<typeof setTimeout> | undefined
      try {
        await Promise.race([
          before.catch(() => undefined),
          new Promise<void>(resolve => { timer = setTimeout(resolve, SUBMIT_TURN_MS) }),
        ])
      } finally {
        if (timer) clearTimeout(timer)
      }
      return this.#submitNow(req)
    })()
    this.#sentences = mine.catch(() => undefined)
    return mine
  }

  async #submitNow(req: BridgeRequest): Promise<BridgeResponse> {
    const text = req.text
    if (typeof text !== 'string') return { id: req.id, ok: false, error: 'no text provided' }

    // A SESSION NEVER SPEAKS OF A WITHHELD TILE (2026-10-15). It is an outside
    // model: a line naming a route the participant withheld from those —
    // `read /susan`, `file on /susan: …` — is refused before anything runs,
    // and what it hears masks such routes wherever a word says them.
    const withheld = get<{ covers?: (s: readonly string[]) => boolean }>('@hypercomb.social/AiWithheld')
    const covered = (route: string): boolean => !!withheld?.covers?.(route.split('/').filter(Boolean))
    const named = (text.match(ROUTE_IN_TEXT) ?? []).find(covered)
    if (named) return { id: req.id, ok: false, error: 'the line names a tile withheld from outside models; nothing ran' }

    // FILES RIDE WITH THE SENTENCE. A participant drops a file and the hive
    // holds it by signature; a session sends it with its line. Stored first,
    // verified against the signature the sender computed, and inert until a
    // word names it — bytes by signature, never a second way to change a tile.
    const stored: { name: string; sig: string; size: number }[] = []
    if (Array.isArray(req.files) && req.files.length > 0) {
      const store = get<{ putResource?: (blob: Blob) => Promise<string> }>('@hypercomb.social/Store')
      if (!store?.putResource) return { id: req.id, ok: false, error: 'Store.putResource not available; nothing ran' }
      for (const file of req.files.slice(0, 64)) {
        const name = String(file?.name ?? '').slice(0, 200)
        let bytes: Uint8Array
        if (typeof file?.base64 === 'string') bytes = Uint8Array.from(atob(file.base64), c => c.charCodeAt(0))
        else if (typeof file?.text === 'string') bytes = new TextEncoder().encode(file.text)
        else return { id: req.id, ok: false, error: `file "${name}" carries no bytes; nothing ran` }
        const sig = await store.putResource(new Blob([bytes as BlobPart]))
        const said = String(file?.sig ?? '').toLowerCase()
        if (said && said !== sig) {
          return { id: req.id, ok: false, error: `file "${name}" arrived as ${sig}, not the ${said} it was sent as; nothing ran` }
        }
        stored.push({ name, sig, size: bytes.byteLength })
      }
    }

    // WHAT THE HIVE SAYS while the line runs — the same activity lines and
    // toasts a participant reads. This is how a session READS by speaking:
    // a word that answers (`opens meetups`, `website list`) answers here.
    // `on` replays the last value synchronously; `live` skips that replay.
    //
    // WHAT A SESSION HEARS NEVER NAMES A WITHHELD TILE (2026-10-15). The
    // participant's own screen shows their own tiles, `find` included; a
    // session is an outside model, and the routes the participant withheld
    // from those are masked in what it hears, whichever word said them.
    const heard: { kind: 'activity' | 'toast'; text: string; type?: string }[] = []
    const masked = (said: string): string => said.replace(ROUTE_IN_TEXT, route => covered(route) ? '/(withheld)' : route)
    let live = false
    // Whoever waits for the hive's next word is woken by the word itself.
    let lastHeardAt = 0
    let wake: (() => void) | null = null
    const hear = (entry: { kind: 'activity' | 'toast'; text: string; type?: string }): void => {
      heard.push(entry)
      lastHeardAt = Date.now()
      wake?.()
    }
    const unhearActivity = EffectBus.on<{ message?: unknown }>('activity:log', (p) => {
      if (live && typeof p?.message === 'string') hear({ kind: 'activity', text: masked(p.message) })
    })
    const unhearToast = EffectBus.on<{ message?: unknown; title?: unknown; type?: unknown }>('toast:show', (p) => {
      if (!live) return
      const said = [p?.title, p?.message].filter(x => typeof x === 'string' && x).join(': ')
      if (said) hear({ kind: 'toast', text: masked(said), type: typeof p?.type === 'string' ? p.type : undefined })
    })
    live = true
    const startedAt = Date.now()
    const listenMs = Math.max(0, Math.min(Number.isFinite(req.listen) ? Number(req.listen) : 1500, 600_000))
    const quietMs = Number.isFinite(req.quiet) && Number(req.quiet) > 0 ? Math.min(Number(req.quiet), 10_000) : 0
    try {
      // A caller that asked to stop early has said how long it will wait, and
      // the line may take that long: a word that takes thirty seconds (a cold
      // walk, a slow tidy) used to be answered "did not answer in time" at
      // eight, and its lines then leaked into the next submit's window.
      this.#saying = text
      let answer: BridgeResponse
      try {
        answer = await this.#submitLine(req, text, quietMs ? Math.max(SUBMIT_DEADLINE_MS, listenMs) : SUBMIT_DEADLINE_MS)
      } finally { this.#saying = null }
      if (!answer.ok) return answer
      const kind = (answer.data as { outcome?: { kind?: string } } | undefined)?.outcome?.kind
      // NOTHING RAN, SO THERE IS NOTHING TO LISTEN FOR. A refusal and an
      // ambiguity are decided before any behaviour is handed the line, and
      // what the command line says about them it says while deciding. Held
      // for the window, the caller learned "say which" a window late: the one
      // answer it has to act on at once.
      const nothingRan = kind === 'refused' || kind === 'ambiguous'
      if (nothingRan) return { ...answer, data: { ...(answer.data as Record<string, unknown>), files: stored, heard } }
      if (quietMs && listenMs > 0) {
        // Done once the line finished (a Tongue line reports it) or the hive
        // has spoken, and has then been quiet for `quiet` ms. A legacy-pipeline
        // line cannot report an end, so silence alone is not an end: until it
        // has said something it is held for the whole window.
        //
        // WOKEN, NOT POLLED. The wait ends on the exact millisecond the quiet
        // is over, or on the hive's next word, whichever comes first.
        const ran = kind === 'ran'
        const ceiling = startedAt + listenMs
        let lastAt = Math.max(Date.now(), lastHeardAt)
        for (;;) {
          const now = Date.now()
          if (now >= ceiling) break
          const ended = ran || heard.length > 0
          if (ended && now - lastAt >= quietMs) break
          const until = ended ? Math.min(ceiling, lastAt + quietMs) : ceiling
          let timer: ReturnType<typeof setTimeout> | undefined
          await new Promise<void>(resolve => { wake = resolve; timer = setTimeout(resolve, Math.max(0, until - now)) })
          wake = null
          if (timer) clearTimeout(timer)
          if (lastHeardAt > lastAt) lastAt = lastHeardAt
        }
      } else if (listenMs > 0) await new Promise(resolve => setTimeout(resolve, listenMs))
      return { ...answer, data: { ...(answer.data as Record<string, unknown>), files: stored, heard } }
    } finally {
      unhearActivity()
      unhearToast()
    }
  }

  /** A `submit` while the bridge carries lines only: one call from outside,
   *  one line per line of `text`, waiting for the participant's Enter or Esc
   *  on the command line (external-call.drone.ts). Answered when they have
   *  answered and, on Enter, every line has been said. */
  async #submitExternal(req: BridgeRequest): Promise<BridgeResponse> {
    const text = typeof req.text === 'string' ? req.text : ''
    const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
    if (!lines.length) return { id: req.id, ok: false, error: 'no text provided' }
    // Files would be written before anyone answered: not while it is shut.
    if (Array.isArray(req.files) && req.files.length > 0) {
      return { id: req.id, ok: false, error: 'files are shut off while the bridge carries lines only; nothing ran' }
    }
    // The withheld rule holds here too: a line naming a tile withheld from
    // outside models is refused before it is even shown.
    const withheld = get<{ covers?: (s: readonly string[]) => boolean }>('@hypercomb.social/AiWithheld')
    const covered = (route: string): boolean => !!withheld?.covers?.(route.split('/').filter(Boolean))
    if (lines.some(line => (line.match(ROUTE_IN_TEXT) ?? []).some(covered))) {
      return { id: req.id, ok: false, error: 'the line names a tile withheld from outside models; nothing ran' }
    }
    const from = typeof req.from === 'string' && req.from.trim() ? req.from.trim() : 'the bridge'
    // Taken into the queue, or refused, synchronously; neither means nothing
    // in this hive takes calls (its modules are older than the gate).
    let heard = false
    let settle!: (outcome: ExternalCallOutcome) => void
    const answered = new Promise<ExternalCallOutcome>(resolve => { settle = resolve })
    const call: ExternalCallRequest = {
      from, lines,
      accept: () => { heard = true },
      complete: outcome => { heard = true; settle(outcome) },
    }
    EffectBus.emitTransient(EXTERNAL_CALL, call)
    if (!heard) return { id: req.id, ok: false, error: 'this hive does not take calls from outside' }
    const outcome = await answered
    const summary = outcome.kind === 'ran'
      ? outcome.results.map(r => [`${r.text} → ${r.verdict}`, ...(r.heard ?? []).map(said => `  ${said}`)].join('\n')).join('\n')
      : outcome.kind === 'declined' ? 'declined by the participant; nothing ran'
      : `refused: ${outcome.reason}`
    return { id: req.id, ok: outcome.kind !== 'refused', data: { outcome, summary }, ...(outcome.kind === 'refused' ? { error: summary } : {}) }
  }

  /** An install stamp while the bridge carries lines only: one call from
   *  outside that, on Enter, performs the stamp. Answered with the stamp's
   *  own response, so publish:revision reads it exactly as before. */
  async #rootSetThroughGate(req: BridgeRequest): Promise<BridgeResponse> {
    const key = String(req.key ?? '').trim()
    const sig = String(req.sig ?? '').trim().toLowerCase()
    if (!bridgeMaySetRootKey(key)) {
      return { id: req.id, ok: false, error: `hive-root-set refuses '${key}' — only an install:<channel> stamp is settable over the bridge; everything else is a participant act` }
    }
    const host = String(req.host ?? '').trim().toLowerCase()
    const from = typeof req.from === 'string' && req.from.trim() ? req.from.trim() : 'publish:revision'
    let stamped: BridgeResponse | null = null
    let heard = false
    let settle!: (outcome: ExternalCallOutcome) => void
    const answered = new Promise<ExternalCallOutcome>(resolve => { settle = resolve })
    const call: ExternalCallRequest = {
      from,
      lines: [`stamp ${key} → ${sig.slice(0, 12)}…${host ? ` on ${host}` : ''}`],
      accept: () => { heard = true },
      complete: outcome => { heard = true; settle(outcome) },
      perform: async () => {
        stamped = await this.#hiveRootSet(req)
        if (!stamped.ok) throw new Error(stamped.error ?? 'hive-root-set failed')
        const data = (stamped.data ?? {}) as { unchanged?: boolean; host?: string }
        return data.unchanged ? `already ${key} → ${sig.slice(0, 12)}…` : `stamped ${key} → ${sig.slice(0, 12)}… on ${data.host ?? host}`
      },
    }
    EffectBus.emitTransient(EXTERNAL_CALL, call)
    if (!heard) return { id: req.id, ok: false, error: 'this hive does not take calls from outside' }
    const outcome = await answered
    if (outcome.kind === 'declined') return { id: req.id, ok: false, error: 'the participant declined the stamp on the command line' }
    if (outcome.kind === 'refused') return { id: req.id, ok: false, error: `refused: ${outcome.reason}` }
    const done = stamped as BridgeResponse | null
    return done ? { ...done, id: req.id } : { id: req.id, ok: false, error: outcome.results[0]?.verdict ?? 'the stamp did not run' }
  }

  async #submitLine(req: BridgeRequest, text: string, deadlineMs = SUBMIT_DEADLINE_MS): Promise<BridgeResponse> {

    let accepted = false
    let settle!: (outcome: RemoteSubmitOutcome) => void
    const answered = new Promise<RemoteSubmitOutcome>(resolve => { settle = resolve })

    const request: RemoteSubmitRequest = {
      text,
      accept: () => { accepted = true },
      complete: outcome => settle(outcome),
    }
    EffectBus.emitTransient(REMOTE_SUBMIT, request)

    if (!accepted) return { id: req.id, ok: false, error: 'the command line is unavailable' }

    const timer = setTimeout(
      () => settle({ kind: 'unknown', reason: 'the command line did not answer in time' }),
      deadlineMs,
    )
    try {
      const outcome = await answered
      return { id: req.id, ok: true, data: { outcome, summary: formatRemoteSubmitOutcome(outcome) } }
    } finally {
      clearTimeout(timer)
    }
  }

  // Emits one allowlisted UI intent — the same effects the matching panel
  // buttons emit — so a remote session can drive an action that today has
  // only a pointer path (e.g. the publish panel's per-row Publish). The
  // allowlist is the whole contract: intents only, never truth-minting
  // effects, and `synchronize` stays processor-only by doctrine.
  static readonly #REMOTE_INTENTS = new Set([
    'publish:run', 'publish:unpublish', 'publish:refresh', 'publish:inspect',
    'publish:view-toggle', 'publish:close', 'publish:opens-as', 'publish:door',
    // A responder that just created parts over the bridge owes them each an
    // appearance (website-artifact paradigm, rules 10 and 11) and cannot cut
    // an image from out there. It hands the act back to the hive, which holds
    // the pixels. See assistant/visual-distribution.drone.ts.
    'parts:distribute-visual',
    // Jev's golden set (assistant/jev-replay.ts): decides stored decisions
    // again under candidate thresholds and reports. Reads receipts, writes
    // nothing, decides nothing live. scripts/jev-golden.cjs asks for it.
    'jev:replay',
    // One conversation trusted to run what it asks without a press (jwize,
    // 2026-10-01: "it can be auto for anything the bubble bobble
    // conversations"). The operator names the conversation; the chat window
    // still holds ungranted reads and reviews. See chat-window, #autoConvos.
    'chat:exec-trust',
  ])

  // ─── a manager's ask (documentation/hive-management-org.md) ────────
  //
  // `chat-ask` hands a request to ONE named conversation, to be answered
  // by the hive's own models through the same loop a typed question takes,
  // and answers at once with the ask's id. `chat-asked` reads that ask's
  // result back by the id. Two steps, because a turn runs for minutes and
  // a bridge request must not: the caller looks again until it is done.
  // Nothing here opens or shows the chat window, and the result is this
  // ask's own — never "the last receipt" — so any number of managers can
  // ask at the same time.
  //
  // `payload.trust` lets that conversation run what it asks for without a
  // press (the chat window's per-conversation switch). It is the operator
  // who says so, and an ungranted model's reads still wait.
  static readonly #ASK_RESULTS_MAX = 64
  readonly #askResults = new Map<string, unknown>()
  #askWatch: (() => void) | null = null

  async #chatAsk(req: BridgeRequest): Promise<BridgeResponse> {
    const cell = typeof req.cell === 'string' ? req.cell.trim() : ''
    const text = typeof req.text === 'string' ? req.text.trim().slice(0, 20_000) : ''
    const options = (req.payload ?? {}) as { trust?: unknown; open?: unknown; name?: unknown }
    // A TILE IS ADDRESSED BY ITS ROUTE. `cell` that begins with `/` is a tile,
    // and the ask starts — or, with a `name`, RECONNECTS to — a conversation
    // about it: the id is `chat:tile:/route::<name>`, so the same route and name
    // always reach the same conversation and a harness needs to remember
    // neither an id nor a session. No name, and each ask is a new conversation.
    // It is a tile's own conversation, in its list — not a job one, which every
    // list walk hides — so the participant can open it and read it.
    let convoId = cell
    if (cell.startsWith('/')) {
      const route = cell.split('/').map(part => part.trim()).filter(Boolean)
      const seed = typeof options.name === 'string'
        ? options.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48)
        : ''
      convoId = newTileConvoId(route, seed || undefined)
    }
    if (!convoId) return { id: req.id, ok: false, error: 'chat-ask requires `cell` (a convoId, or a tile route that begins with /)' }
    if (!text) return { id: req.id, ok: false, error: 'chat-ask requires `text`' }
    this.#askWatch ??= EffectBus.on<{ askId?: string }>('chat:asked', result => {
      const askId = String(result?.askId ?? '')
      if (!askId) return
      this.#askResults.set(askId, result)
      while (this.#askResults.size > ClaudeBridgeWorker.#ASK_RESULTS_MAX) {
        this.#askResults.delete(this.#askResults.keys().next().value as string)
      }
    })
    const askId = `ask-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
    const trust = options.trust === true
    // SHOWN, WHEN ASKED: `open` brings the participant's chat to the
    // conversation, so they watch the sentence arrive and the model answer.
    if (options.open === true) EffectBus.emit('chat:open', { convoId })
    EffectBus.emit('chat:ask', { askId, convoId, text, trust })
    return { id: req.id, ok: true, data: { askId, convoId } }
  }

  async #chatAsked(req: BridgeRequest): Promise<BridgeResponse> {
    const askId = typeof req.cell === 'string' ? req.cell.trim() : ''
    if (!askId) return { id: req.id, ok: false, error: 'chat-asked requires `cell` (the askId)' }
    const result = this.#askResults.get(askId)
    if (result) return { id: req.id, ok: true, data: { done: true, ...(result as object) } }
    // AN ASK THIS PAGE NEVER RAN IS OVER. Results live in the page that ran
    // the ask; a reload mid-turn took that page and its turn with it, and the
    // asker read `done: false` until it gave up fifteen minutes later (the
    // harness manager, 2026-10-11). The id carries when it was minted: one
    // minted before this page loaded was run by a page that is gone.
    const minted = Number.parseInt(/^ask-([0-9a-z]+)-/.exec(askId)?.[1] ?? '', 36)
    if (Number.isFinite(minted) && minted < ClaudeBridgeWorker.#BOOTED_AT) {
      return {
        id: req.id, ok: true,
        data: {
          done: true, askId, ok: false, outcome: 'failed',
          error: 'the hive tab reloaded while this ask was running, so the turn stopped; ask again — the conversation keeps what was said',
          rounds: 0, reads: 0, tokens: 0, answer: '',
        },
      }
    }
    return { id: req.id, ok: true, data: { done: false, askId } }
  }

  /** When this page loaded: an ask minted before it was run by a page that is gone. */
  static readonly #BOOTED_AT = Date.now()

  async #effectEmit(req: BridgeRequest): Promise<BridgeResponse> {
    const name = typeof req.cell === 'string' ? req.cell : ''
    if (!ClaudeBridgeWorker.#REMOTE_INTENTS.has(name)) {
      return { id: req.id, ok: false, error: `effect not allowlisted: ${name}` }
    }
    EffectBus.emit(name, req.payload ?? {})
    return { id: req.id, ok: true, data: { name } }
  }

  // READS the public-branch marks. WRITING THEM IS A PARTICIPANT ACT AND IS
  // REFUSED HERE.
  //
  // This op used to WRITE the mark with no gesture at all — the same
  // class of hole `hive-root-set` had, and one step worse in consequence.
  // `hc:public-branches` is not merely a panel row: it is the SCOPE INPUT of
  // the signed vocabulary claim (`molecule/vocabulary-publish.ts` derives the
  // declared words from exactly these marks), and `swarm.drone.ts` fires
  // `markPublic` off the same list during a publish walk. An agent driving the
  // bridge could therefore choose which subtrees a later — properly confirmed
  // — publish declares, so "the participant chose the scope" would be false
  // while the confirmation still said it was true.
  //
  // A caller that genuinely needs a first publish asks the participant to mark
  // the branch; the toggle is one click and it is the whole consent gesture.
  async #branchPublic(req: BridgeRequest): Promise<BridgeResponse> {
    if (req.public !== undefined) {
      return {
        id: req.id,
        ok: false,
        error: 'branch-public is read-only over the bridge: marking a branch public is a participant act (it is the scope input of the signed vocabulary claim). Ask the participant to use the tile toggle.',
      }
    }
    return { id: req.id, ok: true, data: { branches: readPublicBranches() } }
  }

  // Runs HostSyncService.reDrain() and returns its summary verbatim. The
  // summary's `skippedMissingLocal` is the ONLY surface that names the
  // genuine closure holes (refs no local store holds and no receipt
  // covers) — the exact sigs a stuck availability gate is tripping on.
  async #redrain(req: BridgeRequest): Promise<BridgeResponse> {
    const hostSync = window.ioc.get<{
      reDrain?: () => Promise<{ queued: number; pushed: number; failed: number; skippedMissingLocal: string[] }>
    }>('@diamondcoreprocessor.com/HostSyncService')
    if (!hostSync?.reDrain) return { id: req.id, ok: false, error: 'HostSyncService.reDrain unavailable' }
    const summary = await hostSync.reDrain()
    return { id: req.id, ok: true, data: summary }
  }

  // Names the exact holes a stuck availability gate is tripping on:
  // HostSyncService.closureGaps turns "the closure isn't fully served" into
  // "these objects are missing" — the only actionable form.
  async #closureGaps(req: BridgeRequest): Promise<BridgeResponse> {
    const sig = typeof req.sig === 'string' ? req.sig : ''
    const hostSync = window.ioc.get<{
      closureGaps?: (sig: string, kind?: string, closure?: boolean, limit?: number) => Promise<string[]>
    }>('@diamondcoreprocessor.com/HostSyncService')
    if (!hostSync?.closureGaps) return { id: req.id, ok: false, error: 'HostSyncService.closureGaps unavailable' }
    const gaps = await hostSync.closureGaps(sig, 'layer', true, 100)
    return { id: req.id, ok: true, data: { sig, gaps } }
  }

  // ------- operations -------

  async #add(req: BridgeRequest): Promise<BridgeResponse> {
    const cells = req.cells
    if (!cells?.length) return { id: req.id, ok: false, error: 'no cells provided' }

    // Build parentSegments from the request — no folder walk, no
    // dir minting. Layer is the only source of truth for hierarchy.
    const parentSegments: string[] = []
    if (req.segments?.length) {
      for (const raw of req.segments) {
        const seg = normalizeCell(raw)
        if (seg) parentSegments.push(seg)
      }
    }

    // Per-cell `cell:added` events drive LayerCommitter's by-name
    // delta path: each event queues a single APPEND op for the
    // parent's `children` slot (committer resolves name → sig at
    // commit time via `latestMarkerSigFor`). The commit machine
    // batches all queued additions and emits ONE marker per ancestor
    // — preserving every prior child verbatim. Do NOT call
    // `committer.update(parent, { children: [new] })` here: that's a
    // SET op which would replace the slot, wiping prior tiles.
    let count = 0
    for (const name of cells) {
      const normalized = normalizeCell(name)
      if (!normalized) continue
      EffectBus.emit('cell:added', { cell: normalized, segments: parentSegments.slice() })
      count++
    }

    await new hypercomb().act()
    return { id: req.id, ok: true, data: { count } }
  }

  async #remove(req: BridgeRequest): Promise<BridgeResponse> {
    if (req.all) {
      const visible = await this.#visibleCells()
      for (const cell of visible) {
        EffectBus.emit('cell:removed', { cell })
      }
      await new hypercomb().act()
      return { id: req.id, ok: true, data: { count: visible.length } }
    }

    const cells = req.cells
    if (!cells?.length) return { id: req.id, ok: false, error: 'no cells provided' }

    let count = 0
    for (const raw of cells) {
      const cell = normalizeCell(raw)
      if (!cell) continue
      EffectBus.emit('cell:removed', { cell })
      count++
    }

    await new hypercomb().act()
    return { id: req.id, ok: true, data: { count } }
  }

  async #list(req: BridgeRequest): Promise<BridgeResponse> {
    const cells = await this.#visibleCells()
    return { id: req.id, ok: true, data: cells }
  }

  async #inspect(req: BridgeRequest): Promise<BridgeResponse> {
    // Two addressing modes:
    //   - segments: explicit absolute path from hypercombRoot (headless,
    //     same shape #stamp / #update use). Use this from CLI tooling
    //     that wants to verify what stamp wrote without depending on
    //     the user's current navigation.
    //   - cell: legacy single-name lookup relative to explorer segments.
    // Both modes resolve through readTilePropertiesAt, which reads from
    // the layer-slot store (not OPFS folders). Layer is the only source
    // of truth — folder walks are retired.
    const segmentsRaw = (req.segments ?? []).map(s => String(s ?? '').trim()).filter(Boolean)
    if (segmentsRaw.length > 0) {
      const normalized = segmentsRaw.map(s => normalizeCell(s)).filter(Boolean)
      if (normalized.length === 0) return { id: req.id, ok: false, error: 'no segments' }
      const cellName = normalized[normalized.length - 1]
      const parentSegments = normalized.slice(0, -1)
      const props = await readTilePropertiesAt(parentSegments, cellName)
      return { id: req.id, ok: true, data: props }
    }

    const name = req.cell ? normalizeCell(req.cell) : ''
    if (!name) return { id: req.id, ok: false, error: 'no cell name' }

    const lineage = get<{ explorerSegments?: () => readonly string[] }>('@hypercomb.social/Lineage')
    const parentSegments = (lineage?.explorerSegments?.() ?? []).map(s => String(s ?? ''))
    const props = await readTilePropertiesAt(parentSegments, name)
    return { id: req.id, ok: true, data: props }
  }

  async #history(req: BridgeRequest): Promise<BridgeResponse> {
    const historyService = get<HistoryService>('@diamondcoreprocessor.com/HistoryService')
    const lineage = get<any>('@hypercomb.social/Lineage')
    if (!historyService || !lineage) {
      return { id: req.id, ok: false, error: 'history service not available' }
    }

    const sig = await historyService.sign(lineage)
    const ops = await historyService.replay(sig)
    return { id: req.id, ok: true, data: ops }
  }

  // ------- helpers -------

  async #explorerDir(): Promise<FileSystemDirectoryHandle | null> {
    const lineage = get<any>('@hypercomb.social/Lineage')
    return lineage?.explorerDir?.() ?? null
  }

  async #listCellFolders(dir: FileSystemDirectoryHandle): Promise<string[]> {
    const out: string[] = []
    for await (const [name, handle] of (dir as any).entries()) {
      if (handle.kind !== 'directory') continue
      if (!name) continue
      // Cells are NAMED dirs. Skip legacy underscore drain sources, the
      // legacy content root, and any sig-named dir (64-hex: a sign(meaning)
      // pool or a lineage sigbag) — under the flat-root model those all sit
      // at the OPFS root and must never be reported as tiles.
      if (name.startsWith('__') && name.endsWith('__')) continue
      if (name === 'hypercomb.io') continue
      if (/^[0-9a-f]{64}$/.test(name)) continue
      out.push(name)
    }
    out.sort((a, b) => a.localeCompare(b))
    return out
  }

  async #visibleCells(): Promise<string[]> {
    const dir = await this.#explorerDir()
    if (!dir) return []

    const all = await this.#listCellFolders(dir)

    const historyService = get<HistoryService>('@diamondcoreprocessor.com/HistoryService')
    const lineage = get<any>('@hypercomb.social/Lineage')
    if (!historyService || !lineage) return all

    const sig = await historyService.sign(lineage)
    const ops = await historyService.replay(sig)
    const cellState = new Map<string, string>()
    for (const op of ops) cellState.set(op.cell, op.op)

    // Only honor 'remove' for cells whose OPFS directory no longer exists.
    // Every cell in `all` physically exists — if its last op is 'remove' the
    // cell was just recreated and the async HistoryRecorder hasn't caught up.
    const allSet = new Set(all)
    return all.filter(cell => {
      const lastOp = cellState.get(cell)
      return lastOp !== 'remove' || allSet.has(cell)
    })
  }
}

// ─── step-ledger helpers ───────────────────────────────────────────
//
// Routing, not content: `id` is a per-message nonce and `run` is the
// addressing that put the step in this ledger in the first place, so neither
// belongs in the recorded payload — and both would stop two identical
// requests deduping to one resource. `base64` is dropped because the
// response's own signature already points at those bytes; copying a resource
// into the record of the step that made it is the one thing this file is
// careful never to do.
const STEP_UNRECORDED_FIELDS = new Set(['id', 'run', 'base64', 'layer'])

/** A layer body is CONTENT, and the ledger's one promise is that it points at
 *  history rather than copying it. Recording `req.layer` verbatim broke that
 *  for the commonest structural verb: a full snapshot of a proposed layer sat
 *  at the content root, referenced by nothing, free to disagree with what
 *  `commitLayer` actually stored once it deduped or healed a reference. What
 *  a resume needs is the SHAPE of the attempt — which tile, which slots, how
 *  many children — so that is what is kept. */
const layerShape = (layer: unknown): Record<string, unknown> | undefined => {
  if (!layer || typeof layer !== 'object') return undefined
  const src = layer as Record<string, unknown>
  const slots: string[] = []
  let children: number | undefined
  for (const [slot, value] of Object.entries(src)) {
    if (slot === 'name') continue
    slots.push(slot)
    if (slot === 'children' && Array.isArray(value)) children = value.length
  }
  return {
    ...(typeof src['name'] === 'string' ? { name: src['name'] } : {}),
    ...(slots.length ? { slots: slots.sort() } : {}),
    ...(children === undefined ? {} : { children }),
  }
}

/** The request as the ledger stores it — keys SORTED, so the same request
 *  sent twice mints one resource rather than two. */
const stepPayload = (req: BridgeRequest): Record<string, unknown> => {
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(req).sort()) {
    if (STEP_UNRECORDED_FIELDS.has(key)) continue
    out[key] = (req as unknown as Record<string, unknown>)[key]
  }
  const shape = layerShape(req.layer)
  if (shape) out['layerShape'] = shape
  return out
}

/** Signatures the op RETURNED — the edge from an attempt to the history it
 *  produced. Pointers only: this never copies what they point at, which is
 *  what keeps the ledger a view over history rather than a rival to it.
 *  Bounded in depth and count so a large answer cannot turn one step into a
 *  large record. */
const harvestSigs = (data: unknown, limit = 32, maxDepth = 4): string[] => {
  const out: string[] = []
  const walk = (value: unknown, depth: number): void => {
    if (out.length >= limit || depth > maxDepth) return
    if (typeof value === 'string') {
      if (isSignature(value) && !out.includes(value)) out.push(value)
      return
    }
    if (Array.isArray(value)) { for (const item of value) walk(item, depth + 1); return }
    if (value && typeof value === 'object') {
      for (const item of Object.values(value as Record<string, unknown>)) walk(item, depth + 1)
    }
  }
  walk(data, 0)
  return out
}

// ─── base64 helpers ────────────────────────────────────────────────
//
// Browser-native base64 round-trip. `btoa`/`atob` only handle binary
// strings (each char 0-255), so we map Uint8Array bytes to such a
// string before encoding and back after decoding.

const base64ToBytes = (b64: string): Uint8Array => {
  // strip whitespace + url-safe variants so callers can paste loosely
  const clean = b64.replace(/[\s]/g, '').replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(clean)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i)
  return out
}

const bytesToBase64 = (bytes: Uint8Array): string => {
  // Chunk to keep String.fromCharCode happy with large buffers.
  const CHUNK = 0x8000
  let binary = ''
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const slice = bytes.subarray(i, Math.min(i + CHUNK, bytes.length))
    binary += String.fromCharCode.apply(null, slice as unknown as number[])
  }
  return btoa(binary)
}

// THE BEE WIRES (atomic-modules-plan.md): the skills window is the bridge's —
// its "use" lands a request on the bridge, which imports that one skill.
type SlashRegistrar = { addProvider?: (provider: unknown) => void }

// The skills window arrives with its first open (lazy-window.ts): nothing
// needs its code until `/skills` asks.
lazyWindow({
  effect: 'skills:open',
  place: view => window.ioc.register('@diamondcoreprocessor.com/SkillsWindowView', view),
  load: () => import('./skills-window.view.js').then(m => m.SkillsWindowView),
  what: 'skills window',
  tag: 'claude-bridge',
})

window.ioc.whenReady?.('@diamondcoreprocessor.com/SlashBehaviourDrone', (drone: SlashRegistrar) => {
  drone.addProvider?.({
    name: 'skills-provider',
    priority: 100,
    behaviours: [
      { name: 'skills', description: 'Browse the skill library', descriptionKey: 'slash.skills',
        examples: [{ input: '/skills', result: 'Opens the skills window' }] },
    ],
    execute: () => { EffectBus.emit('skills:open', {}) },
  })
})

const _claudeBridgeWorker = new ClaudeBridgeWorker()
window.ioc.register('@diamondcoreprocessor.com/ClaudeBridgeWorker', _claudeBridgeWorker)

// Register the per-cell `context` slot (LLM context bag). Passive —
// no triggers; the bridge `update`, `bag-add`, and `bag-remove` ops
// are the writers. Subscribed via whenReady so this module loads
// independently of LayerSlotRegistry's own load order.
;(window as { ioc?: { whenReady?: <T>(k: string, cb: (v: T) => void) => void } }).ioc?.whenReady?.<LayerSlotRegistry>(
  '@diamondcoreprocessor.com/LayerSlotRegistry',
  (slotRegistry) => {
    slotRegistry.register({ slot: CONTEXT_SLOT, triggers: [] })
  },
)
