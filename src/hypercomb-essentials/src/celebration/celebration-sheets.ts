// celebration/celebration-sheets.ts
//
// WHAT THE JOURNAL'S PAGES HAVE NO PLACE FOR. A celebration is read and
// written on the journal's strip of pages (celebration-room.ts); this is the
// little that is the celebration's alone, laid around that strip:
//
//   THE HEAD    whose life it is: their name, and a line about them. The way
//               out, and the way into the two sheets below.
//   ABOUT       the name, the words, the picture and the look: changed by a
//               keeper, read by anyone.
//   FAMILY      who keeps a copy, sharing this one, following another
//               keeper, the link people are invited with, and backing up
//               what the others approved.
//   BEGINNING   on a tile that holds no celebration yet: begin one, or keep a
//               copy of one somebody followed already shares.
//
// It draws and tells; it never reads a hive or a host. Every press is handed
// to whoever made it (celebration-view.drone.ts).

import { CELEBRATION_LIMITS } from './celebration-document.js'
import { ensureCelebrationStyles } from './celebration-style.js'
import { readInvite } from '../pools/waiting-host.js'
import { linkPress } from '../revolucionstyle.com/decor/scene/pages/pages-finish.js'
import { say, sayCount } from './celebration-words.js'

const C = 'hc-cel'
/** The network offered first. Any other can be typed. */
const NETWORK_FIRST = 'memorial.hypercomb.com'

export interface Said { readonly ok: boolean; readonly words: string }
export interface BeginValues { readonly title: string; readonly words: string; readonly picture: File | null }
export interface FoundCelebration { readonly sig: string; readonly title: string; readonly words: string; readonly hosts: readonly string[] }

export interface FamilyState {
  /** The link people are invited with, while this keeper's page takes pages; '' while it does not. */
  readonly invite: { readonly link: string; readonly until: number }
  readonly keepers: {
    /** This keeper's own host; '' where none is named. */
    readonly own: string
    /** Whether the celebration itself is offered from it. */
    readonly shared: boolean
    readonly others: readonly string[]
    readonly behind: readonly { readonly host: string; readonly lacks: number }[]
  }
  /** The address this celebration is published at; '' while it is at none. */
  readonly address: string
  /** Pages kept here that are not shared yet. */
  readonly unshared: number
  /** Pages another keeper approved that are not kept here yet. */
  readonly backup: number
}

export interface CelebrationFrameOptions {
  readonly title: string
  readonly words: string
  /** The picture's signature; '' where there is none. */
  readonly picture: string
  /** A keeper's hive: the sheets change things. A visitor's only tell. */
  readonly keeper: boolean
  /** A network of celebrations: no family keeps it together, so there is no such sheet. */
  readonly network?: boolean
  /** The tile holds no celebration yet: only the sheet one is begun on is shown. */
  readonly begin?: boolean
  /** Said in place of everything: the celebration could not be read. */
  readonly unread?: string
  readonly looks: readonly { readonly sig: string; readonly name: string }[]
  readonly lookSig: string
  /** A visitor's door: the host to follow to keep a copy. */
  readonly door?: string
  /** A visitor's: the address of the page they are on, to hand to somebody else. */
  readonly link?: string
  /** What the tab that lists what waits is called on the pages. */
  readonly waitingWord: string
  pictureSrc(sig: string): Promise<string>
  /** The head's way out was pressed. */
  onClose(): void
  /** Escape, anywhere on the frame: one step back, whatever that is now. */
  onEscape(): void
  onBegin(values: BeginValues): Promise<Said>
  onLook?(sig: string): Promise<Said>
  onFamilyOpen?(): void
  /** Show the welcome again; absent, there is none. */
  onWelcome?(): void
  onFollowHost?(typed: string): Promise<Said>
  onFollow?(found: FoundCelebration): Promise<Said>
  /** Ask the network typed to list this celebration. */
  onJoin?(network: string): Promise<Said>
  onShare?(): Promise<Said>
  onSharePages?(): Promise<Said>
  onBackUp?(): Promise<Said>
}

export interface CelebrationFrame {
  readonly element: HTMLElement
  /** Where the journal's strip of pages is laid. */
  readonly pages: HTMLElement
  setFamily(state: FamilyState): void
  setFound(found: readonly FoundCelebration[] | null): void
  /** Lay something over the whole frame, or take it off: what is under it waits, out of reach. */
  cover(element: HTMLElement | null): void
  /** One step back: a sheet closed. False where none was up. */
  back(): boolean
  dispose(): void
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, name: string, text?: string): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag)
  if (name) made.className = name.split(' ').map(part => `${C}-${part}`).join(' ')
  if (text !== undefined) made.textContent = text
  return made
}

const press = (name: string, text: string, act: () => void): HTMLButtonElement => {
  const button = el('button', name, text)
  button.type = 'button'
  button.addEventListener('click', event => { event.stopPropagation(); act() })
  return button
}

const dayOf = (seconds: number): string => {
  const at = new Date(seconds * 1000)
  try { return at.toLocaleDateString(document.documentElement.lang || undefined, { dateStyle: 'long' }) } catch { return at.toLocaleDateString() }
}

export function celebrationFrame(options: CelebrationFrameOptions): CelebrationFrame {
  ensureCelebrationStyles(document)
  const cover = { title: options.title, words: options.words, picture: options.picture }
  let lookSig = options.lookSig
  let family: FamilyState | null = null
  let found: readonly FoundCelebration[] | null = null
  let top: { readonly element: HTMLElement; readonly kind: 'begin' | 'about' | 'family' } | null = null
  let beginFound: HTMLElement | null = null
  let disposed = false

  const root = el('div', 'frame')
  root.tabIndex = -1
  const head = el('header', 'head')
  const pages = el('div', 'pages')
  const over = el('div', 'over')
  root.append(head, pages, over)

  // ── the head ────────────────────────────────────────────────────────────
  function paintHead(): void {
    const close = press('close', '', () => options.onClose())
    close.setAttribute('aria-label', say('celebration.close'))
    const who = press('who', '', () => openAbout())
    who.setAttribute('aria-label', options.keeper ? say('celebration.edit') : cover.title)
    if (cover.picture) {
      const portrait = el('img', 'portrait')
      portrait.alt = ''
      void options.pictureSrc(cover.picture).then(src => { if (src && !disposed) portrait.src = src; else portrait.remove() })
      who.append(portrait)
    }
    const told = el('span', 'told')
    told.append(el('span', 'name', cover.title || say('view.celebration')))
    const line = cover.words.split('\n').find(one => one.trim())?.trim()
    if (line) told.append(el('span', 'line', line))
    who.append(told)
    head.replaceChildren(close, who)
    const welcome = options.onWelcome
    if (welcome && !options.begin && !options.unread) head.append(press('tool', say('celebration.story.again'), () => welcome()))
    if (options.keeper && !options.begin && !options.network) head.append(press('tool', say('celebration.family'), () => openFamily()))
  }

  // ── the sheets ──────────────────────────────────────────────────────────
  const closeOver = (): boolean => {
    if (!top) return false
    top.element.remove()
    top = null
    beginFound = null
    delete over.dataset['up']
    root.focus({ preventScroll: true })
    return true
  }
  const openOver = (element: HTMLElement, kind: 'begin' | 'about' | 'family'): void => {
    closeOver()
    over.append(element)
    over.dataset['up'] = ''
    top = { element, kind }
    queueMicrotask(() => element.querySelector<HTMLElement>('textarea, input:not([type="file"]), button')?.focus())
  }
  // The sheet a celebration is begun on is the whole page: there is nothing under it to go back to.
  const stays = (): boolean => !!options.begin && top?.kind === 'begin'
  over.addEventListener('pointerdown', event => { if (event.target === over && !stays()) closeOver() })

  const status = (): { readonly node: HTMLElement; told(done: Said): void } => {
    const node = el('p', 'said')
    node.setAttribute('role', 'status')
    return { node, told: done => { node.dataset['tone'] = done.ok ? 'good' : 'bad'; node.textContent = done.words } }
  }
  const doing = (button: HTMLButtonElement, work: Promise<Said> | undefined, told: (done: Said) => void): void => {
    if (!work) return
    button.disabled = true
    void work.then(done => { button.disabled = false; told(done) })
  }

  // Following a host is typed once, here or on the sheet a celebration is begun on: it is the hive's own follow, not a list the celebration keeps.
  const followForm = (told: (done: Said) => void): HTMLElement => {
    const form = el('form', 'row')
    const typed = el('input', 'input')
    typed.type = 'text'; typed.placeholder = say('celebration.follow.placeholder'); typed.autocapitalize = 'none'; typed.spellcheck = false
    typed.setAttribute('aria-label', say('celebration.follow.host'))
    const go = el('button', 'act', say('celebration.follow.go'))
    go.type = 'submit'
    // An invite link does one thing more than a domain, and the press says so first.
    typed.addEventListener('input', () => { go.textContent = say(readInvite(typed.value) ? 'celebration.reply.go' : 'celebration.follow.go') })
    form.append(typed, go)
    form.addEventListener('submit', event => {
      event.preventDefault()
      event.stopPropagation()
      const work = typed.value.trim() ? options.onFollowHost?.(typed.value) : undefined
      if (!work) return
      go.disabled = true
      void work.then(done => { go.disabled = false; if (done.ok) typed.value = ''; told(done) })
    })
    return form
  }

  function paintFound(told?: (done: Said) => void): void {
    const into = beginFound
    if (!into) return
    const tell = told ?? ((done: Said): void => {
      const said = into.parentElement?.querySelector<HTMLElement>(`.${C}-said`)
      if (said) { said.dataset['tone'] = done.ok ? 'good' : 'bad'; said.textContent = done.words }
    })
    into.replaceChildren(el('h3', 'part', say('celebration.follow.title')))
    if (found && !found.length) into.append(el('p', 'about', say('celebration.follow.none')))
    for (const one of found ?? []) {
      const row = el('div', 'found-one')
      row.append(el('p', 'found-name', one.title))
      const line = one.words.split('\n').find(each => each.trim())
      if (line) row.append(el('p', 'about', line.trim()))
      row.append(el('p', 'about', say('celebration.follow.from', { hosts: one.hosts.join(', ') })))
      const keep = press('act', say('celebration.follow.keep'), () => doing(keep, options.onFollow?.(one), tell))
      row.append(keep)
      into.append(row)
    }
    into.append(el('p', 'about', say('celebration.follow.hostWords')), followForm(tell))
  }

  /** The fields a celebration is told with: begun on, and changed on. */
  function coverForm(first: boolean): HTMLFormElement {
    const sheet = el('form', 'sheet')
    sheet.noValidate = true
    sheet.append(el('h2', 'heading', first ? say('celebration.begin.title') : say('celebration.edit')))
    const field = (words: string, input: HTMLInputElement | HTMLTextAreaElement, value: string): void => {
      const label = el('label', 'field')
      input.value = value
      label.append(el('span', 'prompt', words), input)
      sheet.append(label)
    }
    const title = el('input', 'input')
    title.type = 'text'; title.maxLength = CELEBRATION_LIMITS.title
    const words = el('textarea', 'input')
    words.rows = 3; words.maxLength = CELEBRATION_LIMITS.words
    field(say('celebration.begin.name'), title, cover.title)
    field(say('celebration.begin.words'), words, cover.words)
    const label = el('label', 'pick')
    const picture = el('input', '')
    picture.type = 'file'; picture.accept = 'image/*'
    const pickWords = el('span', 'pick-words', cover.picture ? say('celebration.begin.picture.change') : say('celebration.begin.picture'))
    picture.addEventListener('change', () => { pickWords.textContent = picture.files?.[0]?.name ?? pickWords.textContent })
    label.append(picture, pickWords)
    sheet.append(label)
    const said = status()
    if (!first && options.looks.length > 1 && options.onLook) {
      const looks = el('div', 'row')
      looks.setAttribute('role', 'group')
      looks.setAttribute('aria-label', say('celebration.look'))
      looks.append(el('span', 'prompt', say('celebration.look')))
      for (const look of options.looks) {
        const one = press('act', look.name, () => doing(one, options.onLook?.(look.sig).then(done => {
          if (done.ok) { lookSig = look.sig; for (const each of looks.querySelectorAll('button')) each.setAttribute('aria-pressed', String(each === one)) }
          return done
        }), said.told))
        one.setAttribute('aria-pressed', String(look.sig === lookSig))
        looks.append(one)
      }
      sheet.append(looks)
    }
    const go = el('button', 'go', first ? say('celebration.begin.go') : say('celebration.begin.save'))
    go.type = 'submit'
    const row = el('div', 'row')
    row.append(go)
    if (!first) row.append(press('quiet', say('celebration.write.cancel'), () => closeOver()))
    sheet.append(said.node, row)
    if (first && options.onFollow) {
      beginFound = el('div', 'found')
      sheet.append(beginFound)
      paintFound(said.told)
    }
    sheet.addEventListener('submit', event => {
      event.preventDefault()
      const named = title.value.replace(/\s+/g, ' ').trim()
      if (!named) { said.told({ ok: false, words: say('celebration.begin.needsName') }); title.focus(); return }
      go.disabled = true
      void options.onBegin({ title: named, words: words.value.replace(/\r\n?/g, '\n').trim(), picture: picture.files?.[0] ?? null }).then(done => {
        go.disabled = false
        if (!done.ok) said.told(done)
      })
    })
    return sheet
  }

  function openAbout(): void {
    if (options.begin) return
    if (options.keeper) { openOver(coverForm(false), 'about'); return }
    const sheet = el('div', 'sheet')
    if (cover.picture) {
      const picture = el('img', 'picture')
      picture.alt = cover.title
      void options.pictureSrc(cover.picture).then(src => { if (src && !disposed) picture.src = src; else picture.remove() })
      sheet.append(picture)
    }
    sheet.append(el('h2', 'heading', cover.title))
    for (const line of cover.words.split('\n').filter(one => one.trim())) sheet.append(el('p', 'about', line.trim()))
    if (options.door) sheet.append(el('p', 'about quieter', say('celebration.cover.follow', { host: options.door })))
    if (options.link) sheet.append(giving(options.link))
    sheet.append(press('quiet', say('celebration.family.close'), () => closeOver()))
    openOver(sheet, 'about')
  }

  /** The celebration's address, handed over by the device's own way of sharing, else copied. */
  const giving = (link: string): HTMLButtonElement => {
    const button = linkPress(say('celebration.link.share'), say('celebration.invite.copied'), link, cover.title)
    button.className = `${C}-go`
    return button
  }

  const drawer = el('div', 'sheet')
  // What a press came to outlives the sheet being drawn again with what it changed.
  const said = status()
  // One form for as long as the frame is up: what is typed in it is not lost when the sheet is drawn again.
  const joinForm = el('form', 'row')
  {
    const typed = el('input', 'input'), go = el('button', 'act', say('celebration.join.go'))
    typed.type = 'text'; typed.value = NETWORK_FIRST; typed.autocapitalize = 'none'; typed.spellcheck = false
    typed.setAttribute('aria-label', say('celebration.join.host'))
    go.type = 'submit'
    joinForm.append(typed, go)
    joinForm.addEventListener('submit', event => {
      event.preventDefault()
      event.stopPropagation()
      if (typed.value.trim()) doing(go, options.onJoin?.(typed.value), said.told)
    })
  }
  function paintFamily(): void {
    drawer.replaceChildren(el('h2', 'heading', say('celebration.family.title')))
    if (!family) return
    const { invite, keepers, unshared, backup, address } = family

    drawer.append(el('h3', 'part', say('celebration.invite.title')))
    if (invite.link) {
      drawer.append(el('p', 'about', say('celebration.invite.open')))
      const link = el('input', 'input')
      link.type = 'text'; link.readOnly = true; link.value = invite.link
      link.addEventListener('focus', () => link.select())
      drawer.append(link, giving(invite.link))
      if (invite.until) drawer.append(el('p', 'about', say('celebration.invite.until', { date: dayOf(invite.until) })))
    } else drawer.append(el('p', 'about', say('celebration.invite.where', { waiting: options.waitingWord })))

    drawer.append(el('h3', 'part', say('celebration.keepers.title')), el('p', 'about', say('celebration.keepers.words')))
    if (keepers.shared) drawer.append(el('p', 'about', say('celebration.keepers.shared', { host: keepers.own })))
    else {
      drawer.append(el('p', 'about strong', say('celebration.keepers.unshared')))
      const share = press('go', say('celebration.keepers.share'), () => doing(share, options.onShare?.(), said.told))
      drawer.append(share)
    }
    if (unshared) {
      drawer.append(el('p', 'about', sayCount('celebration.unshared', unshared)))
      const share = press('go', sayCount('celebration.share.pages', unshared), () => doing(share, options.onSharePages?.(), said.told))
      drawer.append(share)
    }
    const list = el('ul', 'hosts')
    if (keepers.shared) {
      const own = el('li', 'host')
      own.append(el('span', 'host-name', keepers.own), el('span', 'standing', say('celebration.keepers.own')))
      list.append(own)
    }
    for (const host of keepers.others) {
      const row = el('li', 'host')
      const behind = keepers.behind.find(one => one.host === host)
      row.append(el('span', 'host-name', host))
      if (behind) row.append(el('span', 'standing', sayCount('celebration.keepers.lacks', behind.lacks, { host })))
      list.append(row)
    }
    drawer.append(list)
    if (!keepers.others.length) drawer.append(el('p', 'about', say('celebration.keepers.none')))
    drawer.append(el('h3', 'part', say('celebration.follow.host')), el('p', 'about', say('celebration.follow.hostWords')), followForm(said.told))

    drawer.append(el('h3', 'part', say('celebration.join.title')))
    drawer.append(el('p', 'about', address ? say('celebration.join.words', { host: address }) : say('celebration.join.first')))
    if (address) drawer.append(joinForm)

    drawer.append(el('h3', 'part', say('celebration.backup.title')))
    drawer.append(el('p', 'about', backup ? sayCount('celebration.backup.some', backup) : say('celebration.backup.none')))
    if (backup) {
      const go = press('go', say('celebration.backup.go'), () => doing(go, options.onBackUp?.(), said.told))
      drawer.append(go)
    }
    drawer.append(said.node, press('quiet', say('celebration.family.close'), () => closeOver()))
  }
  function openFamily(): void {
    said.node.textContent = ''
    paintFamily()
    openOver(drawer, 'family')
    options.onFamilyOpen?.()
  }

  // ── keys ────────────────────────────────────────────────────────────────
  const back = (): boolean => stays() ? false : closeOver()
  const onKey = (event: KeyboardEvent): void => {
    // The strip's own keys are its own; only what is typed on a sheet is kept from the hive under it.
    if (event.key !== 'Escape') { if (top) event.stopPropagation(); return }
    event.preventDefault()
    event.stopPropagation()
    options.onEscape()
  }
  root.addEventListener('keydown', onKey)

  paintHead()
  if (options.unread) pages.append(el('p', 'unread', options.unread))
  if (options.begin) openOver(coverForm(true), 'begin')
  queueMicrotask(() => { if (!disposed && !top) root.focus({ preventScroll: true }) })

  return {
    element: root,
    pages,
    setFamily(state) { family = state; if (top?.kind === 'family') paintFamily() },
    setFound(next) { found = next; paintFound() },
    cover(element) {
      for (const under of [head, pages]) under.toggleAttribute('inert', !!element)
      if (element) { closeOver(); root.append(element) }
      root.focus({ preventScroll: true })
    },
    back,
    dispose() {
      disposed = true
      root.removeEventListener('keydown', onKey)
      root.remove()
    },
  }
}
