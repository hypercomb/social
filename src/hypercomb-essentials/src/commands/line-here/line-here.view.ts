// commands/line-here/line-here.view.ts
//
// THE LINE ON A MINIMAL HOST (jwize, 2026-12-04: "Yes, add one"). A package the
// minimal host boots — jwize.com, hypercomb.com — had no command line: the one
// the participant knows is the Angular component in hypercomb-web's header, and
// the minimal host carries no Angular. So `root`, which the ?root screen tells
// you to type, could not be typed there.
//
// This is that line, as small as it can be: one input, Enter runs, Escape
// clears, and one quiet sentence under it when a line did not run. No buttons.
// It sits at the top of the screen, where hypercomb.com keeps its line.
//
// IT READS AND RUNS EXACTLY AS THE COMMAND LINE DOES, because it reads and runs
// with the same code: `runOwnLineHere` (utterance/say-here.ts) plans the line
// with `planOwnLine` — the keyboard's own reading, the one F2 previews — and
// hands each word to the SlashBehaviourDrone, the registry every word runs
// through. Nothing is parsed here, so nothing here can drift.
//
// TYPED WORDS ONLY. A line is words for behaviours; it is never evaluated, and
// the structural grammar (a selection, a path, a sigil, a mark, a view) is the
// Angular line's own pipeline, refused here with the reason.
//
// It is step 12 of the port (documentation/debugger-chat.md) cut to its first
// slice: say any word. Completion, the stances and making a tile by typing a
// name are the full port's.

import { I18N_IOC_KEY, requestConfirm, type I18nProvider } from '@hypercomb/core'
import { runOwnLineHere, type AskFirst, type OwnLineOutcome } from '../utterance/say-here.js'

export const LINE_HERE_SURFACE = 'hc-line-here'
const STYLE_ID = 'hc-line-here-styles'

const said = (key: string, fallback: string, params: Record<string, string> = {}): string => {
  const fill = (text: string): string => text.replace(/\{(\w+)\}/g, (whole, name) => params[name] ?? whole)
  const i18n = (window as { ioc?: { get?: (k: string) => unknown } }).ioc?.get?.(I18N_IOC_KEY) as I18nProvider | undefined
  const value = i18n?.t?.(key, params)
  return value && value !== key ? value : fill(fallback)
}

/** A destructive word asks first, in the host's own dialog. */
const askFirst: AskFirst = step => requestConfirm({
  title: 'line-here.confirm-title',
  message: 'line-here.confirm-message',
  messageParams: { command: step.command },
  confirmLabel: 'line-here.run',
  danger: true,
})

/** The one sentence a line leaves behind; empty when it simply ran. */
export const sentenceFor = (outcome: OwnLineOutcome): string => {
  switch (outcome.kind) {
    case 'ran': {
      const failed = outcome.actions.find(action => !action.ok)
      return failed
        ? said('line-here.failed', '{command} did not finish: {reason}', { command: failed.command, reason: failed.error ?? '' })
        : ''
    }
    case 'ambiguous':
      return said('line-here.ambiguous', 'More than one behaviour answers to "{word}": {candidates}. Say the one you mean.', {
        word: outcome.word, candidates: outcome.candidates.join(', '),
      })
    case 'declined':
      return said('line-here.declined', '{command} did not run.', { command: outcome.command })
    case 'refused':
    case 'unknown':
      return outcome.reason
  }
}

const STYLES = `
hc-line-here {
  position: fixed;
  left: 50%;
  /* At the top, where hypercomb.com keeps its line: the foot of the screen is
     where a package puts its own cards (the empty hive's, the phone bands). */
  top: calc(0.75rem + env(safe-area-inset-top, 0px));
  transform: translateX(-50%);
  width: min(32rem, calc(100vw - 2rem));
  /* Over the hive (its canvas host is 59989) with the rest of the chrome on
     it (the tile rail, the quick tray), and under every window and sheet. */
  z-index: 59996;
  pointer-events: none;
  font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
}
hc-line-here .hc-line-here-input {
  pointer-events: auto;
  box-sizing: border-box;
  width: 100%;
  height: 2.5rem;
  padding: 0 0.875rem;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 4px;
  background: rgba(16, 18, 24, 0.72);
  color: #f2f2f2;
  font: inherit;
  font-size: 1rem;
  outline: none;
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  transition: border-color 120ms ease, background 120ms ease;
}
hc-line-here .hc-line-here-input::placeholder { color: rgba(242, 242, 242, 0.45); }
hc-line-here .hc-line-here-input:focus {
  border-color: rgba(236, 188, 87, 0.7);
  background: rgba(16, 18, 24, 0.88);
}
hc-line-here .hc-line-here-input:disabled { opacity: 0.6; }
hc-line-here .hc-line-here-said {
  margin: 0.375rem 0.875rem 0;
  color: rgba(242, 242, 242, 0.85);
  font-size: 0.8125rem;
  line-height: 1.35;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
}
hc-line-here .hc-line-here-said:empty { display: none; }
`

const ensureStyles = (): void => {
  if (document.getElementById(STYLE_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = STYLES
  document.head.appendChild(style)
}

export class LineHereElement extends HTMLElement {
  #input: HTMLInputElement | null = null
  #said: HTMLElement | null = null
  #running = false

  /** SEAM: what runs a line. A spec hands in its own. */
  run: (text: string) => Promise<OwnLineOutcome> = text => runOwnLineHere(text, undefined, askFirst)

  connectedCallback(): void {
    ensureStyles()
    if (this.#input) return
    const input = document.createElement('input')
    input.type = 'text'
    input.className = 'hc-line-here-input'
    input.autocomplete = 'off'
    input.spellcheck = false
    input.setAttribute('autocapitalize', 'off')
    input.setAttribute('enterkeyhint', 'go')
    input.placeholder = said('line-here.placeholder', 'Type a word, like root')
    input.setAttribute('aria-label', said('line-here.label', 'Command line'))
    input.addEventListener('keydown', this.#onKey)
    input.addEventListener('input', () => { if (this.#said) this.#said.textContent = '' })

    const sentence = document.createElement('p')
    sentence.className = 'hc-line-here-said'
    sentence.setAttribute('role', 'status')
    sentence.setAttribute('aria-live', 'polite')

    this.append(input, sentence)
    this.#input = input
    this.#said = sentence
  }

  #onKey = (event: KeyboardEvent): void => {
    // The hive's own keys never hear what is typed into the line.
    event.stopPropagation()
    if (event.isComposing) return
    if (event.key === 'Enter') {
      event.preventDefault()
      void this.submit()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      if (this.#input) this.#input.value = ''
      if (this.#said) this.#said.textContent = ''
      this.#input?.blur()
    }
  }

  /** Run what is on the line. The line clears when a word ran, and stays, with
   *  the reason under it, when nothing did. */
  async submit(): Promise<OwnLineOutcome | null> {
    const input = this.#input
    const text = input?.value.trim() ?? ''
    if (!input || !text || this.#running) return null
    this.#running = true
    input.disabled = true
    let outcome: OwnLineOutcome
    try { outcome = await this.run(text) }
    catch (error) { outcome = { kind: 'unknown', reason: error instanceof Error ? error.message : String(error) } }
    finally {
      this.#running = false
      input.disabled = false
    }
    if (outcome.kind === 'ran' && outcome.actions.some(action => action.ok)) input.value = ''
    if (this.#said) this.#said.textContent = sentenceFor(outcome)
    if (this.isConnected) input.focus({ preventScroll: true })
    return outcome
  }
}
