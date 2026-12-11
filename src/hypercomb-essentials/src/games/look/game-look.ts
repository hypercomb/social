// games/look/game-look.ts
//
// The look view, framework-free: a game's parts by family, each drawn live,
// read from the catalog the game registers. Any game can feed it: it knows
// no game's words, only the catalog shape below. Defined on first use.
//
//   <hc-game-look catalog="<ioc key>" open>      the shell's own surface
//   <hc-game-look embedded open>                inside a game overlay
//
// `catalog` names an IoC key; a catalog object may also be set straight on
// the element's `catalog` property. The shell's instance opens on the effect
// `game-look:open` { catalog }. Closing dispatches 'close'.
//
// Keys: the element listens on itself, and a game overlay that holds every
// key at window capture hands each one to `keyDown(event)` instead.

import { EffectBus } from '@hypercomb/core'

export const GAME_LOOK_TAG = 'hc-game-look'
/** The effect that opens the shell's look view on a catalog's IoC key. */
export const GAME_LOOK_OPEN = 'game-look:open'
/** The side of a row's live picture, in CSS px. */
export const LOOK_PICTURE = 48

/** One part as the view shows it. */
export interface LookRow {
  readonly id: string
  readonly name: string
  readonly note: string
  /** Where it came from, as a word: 'built-in', 'pack', 'own', 'offered', or the game's own. */
  readonly source: string
  /** The hosts that offered it, named after its source. */
  readonly hosts?: readonly string[]
  readonly on: boolean
  /** False for a row that has no switch of its own, even where the catalog switches. */
  readonly switchable?: boolean
  draw(ctx: CanvasRenderingContext2D, size: number, time: number): void
  play?(): void
}

export interface LookFamily {
  readonly id: string
  readonly name: string
  readonly rows: readonly LookRow[]
}

/** What the view reads. Dispatches 'change' when its rows change. */
export interface LookCatalog extends EventTarget {
  families(): readonly LookFamily[]
  /** Present only where the view may switch a part. */
  toggle?(id: string, on: boolean): void
}

const SOURCE_WORDS: Readonly<Record<string, string>> = {
  'built-in': 'Built in', pack: 'From a pack', own: 'Your own', offered: 'Offered by a host',
}

const isCatalog = (value: unknown): value is LookCatalog =>
  !!value && typeof (value as LookCatalog).families === 'function' && typeof (value as LookCatalog).addEventListener === 'function'

const LOOK_CSS = `
hc-game-look{display:none}
hc-game-look[open]{display:block;position:fixed;inset:0;z-index:60;background:rgba(6,10,18,.72);font:13px/1.4 system-ui,sans-serif}
hc-game-look[open][embedded]{position:absolute;background:none}
.hc-look-panel{position:absolute;inset:max(12px,5vh) max(12px,calc(50% - 360px));display:flex;flex-direction:column;background:#17141f;color:#ece6d8;border:1px solid rgba(236,230,216,.22);border-radius:4px;box-shadow:0 18px 50px rgba(0,0,0,.5);overflow:hidden}
.hc-look-head{display:flex;align-items:center;gap:10px;padding:10px 14px;border-bottom:1px solid rgba(236,230,216,.14)}
.hc-look-head h2{margin:0;font-size:16px;font-weight:600;flex:1}
.hc-look-close{width:28px;height:28px;border:0;border-radius:4px;background:rgba(236,230,216,.12);color:inherit;font-size:16px;cursor:pointer}
.hc-look-tabs{display:flex;flex-wrap:wrap;gap:4px;padding:8px 14px;border-bottom:1px solid rgba(236,230,216,.1)}
.hc-look-tab{min-height:28px;padding:4px 10px;border:1px solid rgba(236,230,216,.2);border-radius:4px;background:none;color:inherit;font:inherit;cursor:pointer}
.hc-look-tab[aria-selected=true]{background:#ece6d8;color:#17141f}
.hc-look-rows{list-style:none;margin:0;padding:8px 14px;overflow:auto;flex:1;display:flex;flex-direction:column;gap:6px}
.hc-look-row{display:flex;align-items:center;gap:12px;padding:6px;border-radius:4px}
.hc-look-row:focus-visible,.hc-look-row:focus{outline:2px solid #ffd36b;outline-offset:1px}
.hc-look-row canvas{width:${LOOK_PICTURE}px;height:${LOOK_PICTURE}px;flex:none;border-radius:4px;background:rgba(0,0,0,.25)}
.hc-look-text{flex:1;min-width:0}
.hc-look-text strong{display:block;font-size:13px}
.hc-look-text span{display:block;font-size:12px;opacity:.8}
.hc-look-text small{display:block;font-size:11px;opacity:.6}
.hc-look-row.is-off{opacity:.55}
.hc-look-switch,.hc-look-play{flex:none;min-width:44px;min-height:28px;padding:4px 8px;border:1px solid rgba(236,230,216,.3);border-radius:4px;background:none;color:inherit;font:inherit;cursor:pointer}
.hc-look-switch[aria-checked=true]{background:#3f6b4a}
.hc-look-empty{padding:18px 14px;opacity:.7}
@media(forced-colors:active){.hc-look-panel{border-color:CanvasText}.hc-look-tab[aria-selected=true]{outline:2px solid Highlight}}
`

/** Defines `<hc-game-look>` once. */
export function defineGameLook(): void {
  if (typeof customElements === 'undefined' || customElements.get(GAME_LOOK_TAG)) return
  customElements.define(GAME_LOOK_TAG, class GameLookElement extends HTMLElement {
    static get observedAttributes(): string[] { return ['catalog', 'open', 'heading'] }

    #catalog: LookCatalog | null = null
    #given: LookCatalog | null = null
    #family = ''
    #frame = 0
    #canvases: { canvas: HTMLCanvasElement; row: LookRow }[] = []
    #stopOpen: (() => void) | null = null
    readonly #changed = (): void => this.#render()

    /** The catalog shown: set directly, or read from the `catalog` key. */
    get catalog(): LookCatalog | null { return this.#catalog }
    set catalog(value: LookCatalog | null) {
      this.#given = value
      if (value) this.#use(value)
      else if (this.isConnected) this.#resolve()
    }

    get isOpen(): boolean { return this.hasAttribute('open') }
    open(): void { this.setAttribute('open', '') }

    /** Handles one key as the view's own listener would; true when it used
     *  it. For an overlay that holds keys before they reach the element. */
    keyDown(event: KeyboardEvent): boolean {
      return this.isOpen && this.#useKey(event)
    }

    /** Closes the view and says so. */
    close(): void {
      if (!this.isOpen) return
      this.removeAttribute('open')
      this.dispatchEvent(new CustomEvent('close', { bubbles: true }))
    }

    connectedCallback(): void {
      if (!this.querySelector(':scope > style')) {
        const style = document.createElement('style')
        style.textContent = LOOK_CSS
        this.prepend(style)
      }
      this.addEventListener('keydown', this.#key)
      if (!this.hasAttribute('embedded') && !this.#stopOpen) {
        // The bus replays its last value to a new listener: only a fresh call opens the view.
        let replaying = true
        this.#stopOpen = EffectBus.on<{ catalog?: string }>(GAME_LOOK_OPEN, payload => {
          if (replaying || typeof payload?.catalog !== 'string') return
          this.setAttribute('catalog', payload.catalog)
          this.open()
        })
        replaying = false
      }
      this.#resolve()
      this.#render()
    }

    disconnectedCallback(): void {
      this.removeEventListener('keydown', this.#key)
      this.#stopOpen?.()
      this.#stopOpen = null
      this.#stopFrames()
    }

    attributeChangedCallback(name: string): void {
      if (!this.isConnected) return
      if (name === 'catalog') this.#resolve()
      this.#render()
      if (name === 'open' && this.isOpen) (this.querySelector<HTMLElement>('.hc-look-tab[aria-selected=true]') ?? this.querySelector<HTMLElement>('.hc-look-close'))?.focus({ preventScroll: true })
    }

    #resolve(): void {
      if (this.#given) { this.#use(this.#given); return }
      const key = this.getAttribute('catalog')
      if (!key) { this.#use(null); return }
      const ioc = (window as Partial<Window>).ioc
      const found = ioc?.get?.(key)
      if (isCatalog(found)) { this.#use(found); return }
      this.#use(null)
      ioc?.whenReady?.(key, value => { if (this.getAttribute('catalog') === key && !this.#given && isCatalog(value)) this.#use(value) })
    }

    #use(catalog: LookCatalog | null): void {
      if (catalog === this.#catalog) return
      this.#catalog?.removeEventListener('change', this.#changed)
      this.#catalog = catalog
      catalog?.addEventListener('change', this.#changed)
      this.#render()
    }

    #render(): void {
      if (!this.isConnected) return
      const focus = this.#focusPlace()
      this.#stopFrames()
      for (const old of [...this.children]) if (old.tagName !== 'STYLE') old.remove()
      if (!this.isOpen) return
      this.#build()
      if (focus) this.#refocus(focus)
    }

    /** Where focus sits inside the view, by what it names, so a rebuild can put it back. */
    #focusPlace(): { kind: 'tab' | 'row' | 'switch' | 'play' | 'close'; id: string } | null {
      const active = document.activeElement as HTMLElement | null
      if (!active || !this.contains(active)) return null
      if (active.classList.contains('hc-look-tab')) return { kind: 'tab', id: active.dataset['family'] ?? '' }
      if (active.classList.contains('hc-look-close')) return { kind: 'close', id: '' }
      const row = active.closest<HTMLElement>('.hc-look-row')
      if (!row) return null
      const id = row.dataset['part'] ?? ''
      if (active.classList.contains('hc-look-switch')) return { kind: 'switch', id }
      if (active.classList.contains('hc-look-play')) return { kind: 'play', id }
      return { kind: 'row', id }
    }

    #refocus(place: { kind: 'tab' | 'row' | 'switch' | 'play' | 'close'; id: string }): void {
      // What held focus is gone: the selected family's tab takes it, so focus never drops out of the view.
      const fallback = (): void =>
        (this.querySelector<HTMLElement>('.hc-look-tab[aria-selected=true]') ?? this.querySelector<HTMLElement>('.hc-look-close'))?.focus({ preventScroll: true })
      if (place.kind === 'close') { this.querySelector<HTMLElement>('.hc-look-close')?.focus({ preventScroll: true }); return }
      if (place.kind === 'tab') {
        const tab = [...this.querySelectorAll<HTMLElement>('.hc-look-tab')].find(each => each.dataset['family'] === place.id)
        if (tab) tab.focus({ preventScroll: true })
        else fallback()
        return
      }
      const rows = [...this.querySelectorAll<HTMLElement>('.hc-look-row')]
      const row = rows.find(each => each.dataset['part'] === place.id)
      if (!row) { fallback(); return }
      for (const each of rows) each.tabIndex = each === row ? 0 : -1
      const control = place.kind === 'switch' ? row.querySelector<HTMLElement>('.hc-look-switch')
        : place.kind === 'play' ? row.querySelector<HTMLElement>('.hc-look-play')
        : null
      ;(control ?? row).focus({ preventScroll: true })
    }

    #build(): void {
      const catalog = this.#catalog
      const families = (catalog?.families() ?? []).filter(family => family.rows.length > 0)
      if (!families.some(family => family.id === this.#family)) this.#family = families[0]?.id ?? ''
      const panel = document.createElement('section')
      panel.className = 'hc-look-panel'
      panel.setAttribute('role', 'dialog')
      const heading = this.getAttribute('heading') || 'Parts'
      panel.setAttribute('aria-label', heading)
      const head = document.createElement('div')
      head.className = 'hc-look-head'
      const title = document.createElement('h2')
      title.textContent = heading
      const close = document.createElement('button')
      close.type = 'button'
      close.className = 'hc-look-close'
      close.setAttribute('aria-label', 'Close')
      close.textContent = '×'
      close.addEventListener('click', () => this.close())
      head.append(title, close)
      panel.append(head)
      if (!families.length) {
        const empty = document.createElement('p')
        empty.className = 'hc-look-empty'
        empty.textContent = 'Nothing to show yet.'
        panel.append(empty)
        this.append(panel)
        return
      }
      const tabs = document.createElement('div')
      tabs.className = 'hc-look-tabs'
      tabs.setAttribute('role', 'tablist')
      for (const family of families) {
        const tab = document.createElement('button')
        tab.type = 'button'
        tab.className = 'hc-look-tab'
        tab.setAttribute('role', 'tab')
        tab.dataset['family'] = family.id
        const selected = family.id === this.#family
        tab.setAttribute('aria-selected', String(selected))
        tab.tabIndex = selected ? 0 : -1
        tab.textContent = `${family.name} (${family.rows.length})`
        tab.addEventListener('click', () => this.#select(family.id))
        tabs.append(tab)
      }
      const family = families.find(each => each.id === this.#family)!
      const list = document.createElement('ul')
      list.className = 'hc-look-rows'
      list.setAttribute('role', 'tabpanel')
      list.setAttribute('aria-label', family.name)
      const toggle = catalog?.toggle ? catalog.toggle.bind(catalog) : null
      family.rows.forEach((row, index) => list.append(this.#row(row, index, toggle)))
      panel.append(tabs, list)
      this.append(panel)
      this.#paint(0)
      if (!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) this.#startFrames()
    }

    #row(row: LookRow, index: number, toggle: ((id: string, on: boolean) => void) | null): HTMLLIElement {
      const item = document.createElement('li')
      item.className = row.on ? 'hc-look-row' : 'hc-look-row is-off'
      item.dataset['part'] = row.id
      item.tabIndex = index === 0 ? 0 : -1
      const canvas = document.createElement('canvas')
      canvas.width = LOOK_PICTURE * 2
      canvas.height = LOOK_PICTURE * 2
      canvas.setAttribute('aria-hidden', 'true')
      this.#canvases.push({ canvas, row })
      const text = document.createElement('div')
      text.className = 'hc-look-text'
      const name = document.createElement('strong')
      name.textContent = row.name
      const note = document.createElement('span')
      note.textContent = row.note
      const source = document.createElement('small')
      const hosts = row.hosts?.length ? ` · ${row.hosts.join(', ')}` : ''
      source.textContent = `${SOURCE_WORDS[row.source] ?? row.source}${hosts}`
      text.append(name, note, source)
      item.append(canvas, text)
      if (row.play) {
        const play = document.createElement('button')
        play.type = 'button'
        play.className = 'hc-look-play'
        play.textContent = 'Play'
        play.setAttribute('aria-label', `Play ${row.name}`)
        play.addEventListener('click', () => row.play?.())
        item.append(play)
      }
      if (toggle && row.switchable !== false) {
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'hc-look-switch'
        button.setAttribute('role', 'switch')
        button.setAttribute('aria-checked', String(row.on))
        button.setAttribute('aria-label', `${row.name} on`)
        button.textContent = row.on ? 'On' : 'Off'
        button.addEventListener('click', () => toggle(row.id, !row.on))
        item.append(button)
      }
      return item
    }

    #select(id: string): void {
      this.#family = id
      this.#render()
      const tab = [...this.querySelectorAll<HTMLElement>('.hc-look-tab')].find(each => each.dataset['family'] === id)
      tab?.focus({ preventScroll: true })
    }

    readonly #key = (event: KeyboardEvent): void => {
      if (!this.keyDown(event)) return
      event.preventDefault()
      event.stopPropagation()
    }

    /** The keys: Escape closes; arrows, Home and End move along the tabs and
     *  the rows; Space or Enter on a row presses its switch, else its Play. */
    #useKey(event: KeyboardEvent): boolean {
      if (event.key === 'Escape') {
        this.close()
        return true
      }
      const target = event.target instanceof HTMLElement && this.contains(event.target) ? event.target : null
      if (!target) {
        // A key that reached the view from outside it: the arrows bring focus in.
        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return false
        const start = this.querySelector<HTMLElement>('.hc-look-tab[aria-selected=true]') ?? this.querySelector<HTMLElement>('.hc-look-close')
        if (!start) return false
        start.focus({ preventScroll: true })
        return true
      }
      if (target.classList.contains('hc-look-tab')) {
        const tabs = [...this.querySelectorAll<HTMLElement>('.hc-look-tab')]
        const at = tabs.indexOf(target)
        const next = event.key === 'ArrowRight' ? tabs[(at + 1) % tabs.length]
          : event.key === 'ArrowLeft' ? tabs[(at - 1 + tabs.length) % tabs.length]
          : event.key === 'Home' ? tabs[0]
          : event.key === 'End' ? tabs[tabs.length - 1]
          : event.key === 'ArrowDown' ? this.querySelector<HTMLElement>('.hc-look-row[tabindex="0"]') ?? this.querySelector<HTMLElement>('.hc-look-row')
          : null
        if (!next) return false
        if (next.classList.contains('hc-look-tab')) this.#select(next.dataset['family'] ?? '')
        else next.focus()
        return true
      }
      const row = target.closest<HTMLElement>('.hc-look-row')
      if (!row) return false
      const rows = [...this.querySelectorAll<HTMLElement>('.hc-look-row')]
      const at = rows.indexOf(row)
      const next = event.key === 'ArrowDown' ? rows[Math.min(rows.length - 1, at + 1)]
        : event.key === 'ArrowUp' ? (at === 0 ? this.querySelector<HTMLElement>('.hc-look-tab[aria-selected=true]') : rows[at - 1])
        : event.key === 'Home' ? rows[0]
        : event.key === 'End' ? rows[rows.length - 1]
        : null
      if (next) {
        if (next.classList.contains('hc-look-row')) for (const each of rows) each.tabIndex = each === next ? 0 : -1
        next.focus()
        return true
      }
      if ((event.key === ' ' || event.key === 'Enter') && target === row) {
        const control = row.querySelector<HTMLElement>('.hc-look-switch') ?? row.querySelector<HTMLElement>('.hc-look-play')
        if (!control) return false
        control.click()
        return true
      }
      return false
    }

    #paint(time: number): void {
      for (const { canvas, row } of this.#canvases) {
        let ctx: CanvasRenderingContext2D | null = null
        try { ctx = canvas.getContext('2d') } catch { ctx = null }
        if (!ctx) continue
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        ctx.setTransform(canvas.width / LOOK_PICTURE, 0, 0, canvas.height / LOOK_PICTURE, 0, 0)
        try { row.draw(ctx, LOOK_PICTURE, time) } catch { /* one painter failing leaves the others drawn */ }
      }
    }

    #startFrames(): void {
      if (typeof requestAnimationFrame !== 'function') return
      const tick = (now: number): void => {
        this.#paint(now / 1000)
        this.#frame = requestAnimationFrame(tick)
      }
      this.#frame = requestAnimationFrame(tick)
    }

    #stopFrames(): void {
      if (this.#frame && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(this.#frame)
      this.#frame = 0
      this.#canvases = []
    }
  })
}
