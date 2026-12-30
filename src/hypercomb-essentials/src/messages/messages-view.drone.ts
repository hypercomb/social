// messages/messages-view.drone.ts
//
// THE PRIVATE MESSAGES VIEW (documentation/messages.md): the app
// (message-app.ts) over the place stood in, and the asking of the hosts
// followed for as long as somebody is looking.
//
// NOTHING IS ASKED WHILE IT IS CLOSED, or while the page is hidden: which host
// is asked, and when, is a thing a host can see. So nothing tells of a new
// message until the app is opened.
//
// It opens over a place and never moves anyone, so leaving has one
// destination: the surface that was up when it opened. The drone sleeps until
// its view is asked for (`renders`).

import { Drone, EffectBus, get, packageDoorOf } from '@hypercomb/core'
import { interviewReader, type InterviewRouter } from '../interview/interview-read.js'
import type { BackGesture } from '../navigation/back-gesture.service.js'
import { HEXAGONS, VIEW_SPAWN_EFFECT, spawnForView, viewExitTarget, type ViewSpawn } from '../presentation/tiles/view-spawn.js'
import { ANCHOR_BINDING_IOC_KEY } from '../sharing/anchor-binding.js'
import { addCommunityHost } from '../sharing/community-hosts.js'
import { MessageApp } from './message-app.js'
import { livePostIo, messagesClosed } from './message-live.js'
import { MessagePost } from './message-post.js'
import { layMessageStyle } from './message-style.js'
import { say } from './message-words.js'

const MESSAGES_VIEW = 'messages'
const OWNER = 'messages-view'
const HOST_ID = 'hc-messages-view-host'
/** Under whatever band is reserved off the top, beside the rail, and down to the bottom: the controls are hidden while a
 *  view is up, so the row that finishes something is the last thing on the page. Opaque. */
const HOST_STYLE =
  'position:fixed;' +
  'top:max(var(--hc-inset-top,0px),var(--hc-safe-top,0px));' +
  'left:var(--hc-controls-left,var(--hc-inset-left,0px));' +
  'right:max(var(--hc-inset-right,0px),var(--hc-controls-right,0px));' +
  'bottom:var(--hc-safe-bottom,0px);' +
  'z-index:60001;overflow:hidden;'
/** How often the hosts are asked while somebody looks, and how often who takes messages there is asked again. */
const ASK_MS = 10_000
const PEOPLE_EVERY = 6
/** How long after it a word's own record is still the press that opened this. */
const FRESH_MS = 5_000

type ViewModeShape = EventTarget & { mode: string; setMode(next: string): void }
type Mount = { readonly host: HTMLDivElement; readonly app: MessageApp; readonly post: MessagePost; readonly stop: () => void }

const live = <T>(key: string): T | undefined => {
  try { return get<T>(key) } catch { return undefined }
}

export class MessagesViewDrone extends Drone {
  readonly renders: readonly string[] = [MESSAGES_VIEW]
  readonly namespace = 'diamondcoreprocessor.com'
  override genotype = 'presentation'
  override description =
    'The private messages view. When the view mode is "messages", opens what people wrote to each other from their own hosts, and asks the hosts this participant follows for more while it is open.'

  protected override deps = { lineage: '@hypercomb.social/Lineage', viewMode: '@hypercomb.social/ViewMode' }
  protected override listens: string[] = [VIEW_SPAWN_EFFECT, 'locale:changed']
  protected override emits: string[] = ['view:active', 'keymap:hold', 'keymap:release', 'activity:log']

  #bound = false
  #mount: Mount | null = null
  #spawn: ViewSpawn | null = null
  #session = false
  #restoring = false

  protected override heartbeat = async (): Promise<void> => {
    if (!this.#bound) this.#bind()
    this.#reconcile()
  }

  protected override dispose(): void { this.#teardown() }

  #vm(): ViewModeShape | undefined { return this.resolve<ViewModeShape>('viewMode') }

  #bind(): void {
    this.#bound = true
    const vm = this.#vm()
    if (vm?.addEventListener) {
      this.listen(vm, 'change', this.#onModeChange)
      if (vm.mode === MESSAGES_VIEW) this.#session = true
    }
    this.listen(window, 'keydown', this.#onKeyDown as EventListener, true)
    // Where the word was said FROM. The replay is honoured only while it is the press that just woke this bee.
    let replay = true
    this.onEffect<{ at?: unknown }>(VIEW_SPAWN_EFFECT, payload => {
      if (replay && !(typeof payload?.at === 'number' && Math.abs(Date.now() - payload.at) <= FRESH_MS)) return
      const spawn = spawnForView(payload, MESSAGES_VIEW)
      if (spawn) this.#spawn = spawn
    })
    replay = false
    this.onEffect('locale:changed', () => { if (this.#mount) { this.#teardown(true); this.#reconcile() } })
    const drop = live<BackGesture>('@diamondcoreprocessor.com/BackGesture')?.register({ owner: OWNER, back: () => this.#back() })
    if (drop) this.own(drop)
  }

  readonly #onModeChange = (): void => {
    if (!this.#restoring) {
      const mode = this.#vm()?.mode
      if (mode === MESSAGES_VIEW) this.#session = true
      else if (this.#session) {
        const spawn = this.#spawn
        this.#session = false
        this.#spawn = null
        if (spawn && mode === HEXAGONS) this.#returnTo(spawn)
      }
    }
    this.#reconcile()
  }

  /** It opened in place: only the surface comes back, and only when nobody walked since. */
  #returnTo(spawn: ViewSpawn): void {
    const here = [...(this.resolve<{ explorerSegments?(): readonly string[] }>('lineage')?.explorerSegments?.() ?? [])]
    const target = viewExitTarget(spawn, spawn.segments, here, HEXAGONS)
    if (!target || target.mode === MESSAGES_VIEW) return
    this.#restoring = true
    try { this.#vm()?.setMode(target.mode) } finally { this.#restoring = false }
  }

  /** Escape goes one step back. A field elsewhere on the page keeps its own. */
  readonly #onKeyDown = (event: KeyboardEvent): void => {
    const mount = this.#mount
    if (event.key !== 'Escape' || event.isComposing || !mount) return
    const from = event.composedPath?.()[0] ?? event.target
    if (from instanceof Element && !mount.host.contains(from) && from.closest('input, textarea, select, [contenteditable]')) return
    event.preventDefault()
    event.stopImmediatePropagation()
    this.#back()
  }

  #reconcile(): void {
    if (this.#vm()?.mode !== MESSAGES_VIEW) { this.#teardown(); return }
    if (this.#mount) return
    if (messagesClosed()) {
      EffectBus.emit('activity:log', { message: say('messages.closed'), icon: 'forum' })
      this.#vm()?.setMode(HEXAGONS)
      return
    }
    this.#build()
  }

  #build(): void {
    layMessageStyle()
    const post = new MessagePost(livePostIo())
    const app = new MessageApp({
      post, locale: document.documentElement.lang || 'en',
      follow: async typed => {
        try { return await addCommunityHost(typed.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/[/?#].*$/, '')) } catch { return '' }
      },
      reader: () => interviewReader(live<InterviewRouter>('@diamondcoreprocessor.com/LlmRouter')),
      close: () => this.#out(),
      address: (packageDoorOf(location.hostname)?.kind as string | undefined) === MESSAGES_VIEW ? location.host : '',
    })
    const host = document.createElement('div')
    host.id = HOST_ID
    host.setAttribute('style', HOST_STYLE)
    // The view owns its surface: without this the hex wheel-zoom handler takes the wheel and nothing scrolls.
    host.setAttribute('data-consumes-wheel', '')
    host.append(app.element)
    document.body.append(host)

    let stopped = false, turn = 0
    const ask = async (): Promise<void> => {
      if (stopped || document.hidden) return
      if (await post.gather(turn++ % PEOPLE_EVERY === 0) && !stopped) app.draw()
    }
    // What this device holds is shown first; then the hosts are asked.
    void post.open().then(async () => { if (stopped) return; app.draw(); await ask(); if (!stopped) app.draw() }).catch(() => undefined)
    const clock = setInterval(() => { void ask() }, ASK_MS)
    const shown = (): void => { void ask() }
    document.addEventListener('visibilitychange', shown)
    // Let in just now, by the question over this page: go on without being asked to look again.
    const binding = live<EventTarget>(ANCHOR_BINDING_IOC_KEY)
    binding?.addEventListener('change', shown)
    // A phone's keyboard lies over the page: the line being written stays above it.
    const seen = window.visualViewport
    const fit = (): void => {
      const under = seen ? Math.max(0, host.getBoundingClientRect().bottom - (seen.offsetTop + seen.height)) : 0
      app.element.style.setProperty('--ms-keyboard', `${Math.round(under)}px`)
    }
    seen?.addEventListener('resize', fit)
    seen?.addEventListener('scroll', fit)
    this.#mount = {
      host, app, post,
      stop: () => {
        stopped = true
        clearInterval(clock)
        document.removeEventListener('visibilitychange', shown)
        binding?.removeEventListener('change', shown)
        seen?.removeEventListener('resize', fit)
        seen?.removeEventListener('scroll', fit)
      },
    }
    // Owner-counted, never a raw boolean: something closing on top must not unhide the chrome while this is open.
    live<{ enter(mode: string, owner: string): void }>('@diamondcoreprocessor.com/ModeRegistry')?.enter('view:active', OWNER)
    EffectBus.emitTransient('keymap:hold', { reason: OWNER })
  }

  #back(): void {
    if (this.#mount?.app.back()) return
    this.#out()
  }

  #out(): void {
    this.#teardown()
    this.#vm()?.setMode(HEXAGONS)
  }

  #teardown(keepChrome = false): void {
    const mount = this.#mount
    if (!mount) return
    this.#mount = null
    mount.stop()
    mount.host.remove()
    EffectBus.emitTransient('keymap:release', { reason: OWNER })
    if (!keepChrome || this.#vm()?.mode !== MESSAGES_VIEW) live<{ exit(mode: string, owner: string): void }>('@diamondcoreprocessor.com/ModeRegistry')?.exit('view:active', OWNER)
  }
}

window.ioc.register('@diamondcoreprocessor.com/MessagesViewDrone', new MessagesViewDrone())
