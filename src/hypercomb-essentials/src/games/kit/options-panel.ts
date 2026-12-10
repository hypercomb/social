// games/kit/options-panel.ts
//
// One options panel for every game: a dialog of switches, sliders and
// buttons, built from a list each game supplies. A game keeps only its list
// and its own record. A stub until the panel is written: it never opens.

export type OptionSpec =
  | { readonly kind: 'switch'; readonly id: string; readonly name: string; readonly does: string; get(): boolean; set(on: boolean): void }
  | {
    readonly kind: 'slider'; readonly id: string; readonly name: string; readonly min: number; readonly max: number; readonly step: number
    get(): number; set(value: number): void; text(value: number): string
  }
  | { readonly kind: 'button'; readonly id: string; readonly name: string; run(): void }

export class OptionsPanel {
  readonly #host: HTMLElement
  readonly #specs: () => readonly OptionSpec[]

  /** `specs` is asked each time the panel opens, so a list may change between openings. */
  constructor(host: HTMLElement, specs: () => readonly OptionSpec[]) {
    this.#host = host
    this.#specs = specs
  }

  get host(): HTMLElement { return this.#host }
  get specs(): readonly OptionSpec[] { return this.#specs() }
  get isOpen(): boolean { return false }
  open(): void {}
  close(): void {}
  /** A key while the panel is open; true when the panel took it. */
  keyDown(_event: KeyboardEvent): boolean { return false }
  dispose(): void {}
}
