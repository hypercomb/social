// revolucionstyle.com/decor/scene/writing/writing-desk.ts
//
// THE WRITING BOX: how the participant writes on an artifact. A clear box is
// laid over its page, in its hand; the painted words step aside while the pen
// is down, and come back, kept, when it is put down. Apart from the frame and
// the chrome (seams/chrome.ts): the box brings its own sheet.
//
// One desk per scene: it writes on that scene's stage and goes with it.

import { I18N_IOC_KEY, type I18nProvider } from '@hypercomb/core'
import type { DecorSpot, DecorStage } from '../../stage/decor-stage.js'
import { sceneService, sceneSheet } from '../scene-host.js'

/** The scene a desk writes in. */
export interface WritingScene {
  readonly host: HTMLElement
  readonly stage: Pick<DecorStage, 'page' | 'shape' | 'still' | 'write'>
  /** Where an artifact stands on the surface. */
  spot(name: string): DecorSpot | undefined
  /** What is written on an artifact now. */
  written(name: string): string | undefined
  /** Keep an artifact's words on its tile. */
  keep(name: string, text: string): Promise<void>
}

/** What an empty page says to whoever is looking at it. */
export function writingInvitation(): string {
  const key = 'view.journal.scroll.invite'
  const said = sceneService<I18nProvider>(I18N_IOC_KEY)?.t(key)
  return said && said !== key
    ? said
    : 'Press here and tell this cigar’s story. Begin with its name, then give each part its own line, like Flavour: cocoa and cedar.'
}

export class WritingDesk {
  readonly #scene: WritingScene
  #box: HTMLTextAreaElement | null = null

  constructor(scene: WritingScene) {
    this.#scene = scene
  }

  /** The artifact under the pen, if the pen is down. */
  get holding(): string | undefined {
    return this.#box?.dataset['name']
  }

  /** Whether the pen is down. */
  get open(): boolean {
    return !!this.#box
  }

  /** Let the participant write on an artifact, starting from `opening` or
   *  from what is written on it. */
  write(name: string, opening?: string): void {
    const { host, stage } = this.#scene
    if (this.#box || !stage.page(name)) return
    sceneSheet(host, 'writing', WRITING_CSS)
    const box = document.createElement('textarea')
    box.className = 'hc-journal-scene-writing'
    box.dataset['name'] = name
    box.spellcheck = false
    box.value = opening ?? this.#scene.written(name) ?? ''
    box.placeholder = writingInvitation()
    const called = sceneService<I18nProvider>(I18N_IOC_KEY)?.t('view.journal')
    box.setAttribute('aria-label', called && called !== 'view.journal' ? called : 'Journal')
    box.addEventListener('blur', () => { void this.#put(name, box) })
    // Keys typed here are words, not the hive's shortcuts.
    box.addEventListener('keydown', event => { if (event.key !== 'Escape') event.stopPropagation() })
    this.#box = box
    host.appendChild(box)
    stage.still(name, true)
    // No words and no invitation under the box: the box says both itself.
    stage.write(name, '', '')
    this.seat()
    box.focus()
    box.setSelectionRange(box.value.length, box.value.length)
  }

  /** Keep the box over the page it writes on. */
  seat(): void {
    const box = this.#box, stage = this.#scene.stage
    const name = box?.dataset['name'] ?? ''
    const spot = this.#scene.spot(name), shape = stage.shape(name), page = stage.page(name)
    if (!box || !spot || !shape || !page) return
    const tall = spot.width * (shape.y / shape.x)
    const left = spot.x - spot.width / 2, top = spot.y - tall / 2
    const line = ((page.bottom - page.top) * tall) / page.lines
    box.style.left = `${left + page.left * spot.width}px`
    box.style.top = `${top + page.top * tall}px`
    box.style.width = `${(page.right - page.left) * spot.width}px`
    box.style.height = `${(page.bottom - page.top) * tall}px`
    box.style.lineHeight = `${line}px`
    const size = line * (38 / 74)
    box.style.fontSize = `${size}px`
    box.style.letterSpacing = `${size * page.spacing}px`
  }

  /** Put the pen down: what is written is painted and kept. */
  blur(): void {
    this.#box?.blur()
  }

  /** The scene is going: whatever way it is left, what was being written is
   *  kept, and the desk lets go of the box. */
  drop(): void {
    const box = this.#box
    if (box) void this.#scene.keep(box.dataset['name'] ?? '', box.value.replace(/\s+$/, '')).catch(() => undefined)
    this.#box = null
  }

  /** The pen is down: paint the words on the artifact and keep them on its
   *  tile. */
  async #put(name: string, box: HTMLTextAreaElement): Promise<void> {
    if (this.#box !== box) return
    this.#box = null
    const text = box.value.replace(/\s+$/, '')
    box.remove()
    this.#scene.stage.still(name, false)
    this.#scene.stage.write(name, text, writingInvitation())
    await this.#scene.keep(name, text)
  }
}

/** The box is clear, and the words are in the hand: ink on the page. */
const WRITING_CSS = `
#hc-journal-scene-host .hc-journal-scene-writing{position:absolute;z-index:3;margin:0;padding:0;border:0;outline:0;resize:none;overflow:hidden;background:transparent;color:#3b2410;caret-color:#7a1616;font-style:italic;font-family:"Segoe Script","Bradley Hand","Snell Roundhand","Apple Chancery","Brush Script MT",cursive;box-sizing:border-box}
#hc-journal-scene-host .hc-journal-scene-writing::placeholder{color:rgba(92,58,24,.5)}
`
