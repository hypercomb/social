// revolucionstyle.com/wheel/flavor-wheel.service.ts
//
// WHAT THE WHEEL HAS SELECTED, READ THROUGH THE CHOICES CONVENTION (CT6).
//
// The wheel's answers are the starter list of the word `flavour`
// (flavor-data.ts `FLAVOUR_STARTER`). A selection holds STORED VALUES, as an
// entry keeps them (journal/choices/choice-list.ts `storedValue`): the id when
// the answer is a starter flavour, otherwise the text as typed, so a flavour
// the community added is kept as it was written. Two spellings of one value
// are one selection ("Black Pepper", "black-pepper"): everything compares by
// `valueKey`. A profile written before this build, holding English names,
// opens as the ids those names read as, and the service never writes back to
// where the profile came from.

import { EffectBus } from '@hypercomb/core'
import type { FlavorProfile } from '../journal/journal-entry.js'
import {
  joinValues, readValue, storedValue, valueKey,
  type JoinedValue, type SaidValue, type StarterList,
} from '../journal/choices/choice-list.js'
import { FLAVOUR_STARTER, FLAVOUR_WORD, flavourFamilyLabel, flavourLabel } from './flavor-data.js'

export class FlavorWheelService extends EventTarget {

  /** valueKey → the stored value, in the order selected. */
  #selected = new Map<string, string>()
  #visible = false

  // ── the list ───────────────────────────────────────────────────

  /** The aspect word the wheel answers. */
  get word(): string { return FLAVOUR_WORD }

  /** The starter list the wheel offers. */
  get list(): StarterList { return FLAVOUR_STARTER }

  // ── getters ────────────────────────────────────────────────────

  /** The stored values selected, in the order selected. */
  get selected(): ReadonlySet<string> { return new Set(this.#selected.values()) }
  get visible(): boolean { return this.#visible }
  get count(): number { return this.#selected.size }

  get profile(): FlavorProfile {
    return { selected: Array.from(this.#selected.values()) }
  }

  // ── open / close ───────────────────────────────────────────────

  readonly open = (profile?: FlavorProfile): void => {
    this.#selected.clear()
    for (const value of profile?.selected ?? []) this.#add(value)
    this.#visible = true
    this.#emit()
  }

  readonly close = (): void => {
    this.#visible = false
    this.#emit()
  }

  // ── selection ──────────────────────────────────────────────────

  readonly toggle = (flavor: string): void => {
    const key = this.#key(flavor)
    if (!key) return
    if (this.#selected.has(key)) this.#selected.delete(key)
    else this.#add(flavor)
    this.#changed()
  }

  readonly selectCategory = (flavors: readonly string[]): void => {
    const allSelected = this.isCategoryFullySelected(flavors)
    for (const flavor of flavors) {
      if (allSelected) this.#selected.delete(this.#key(flavor))
      else this.#add(flavor)
    }
    this.#changed()
  }

  readonly isSelected = (flavor: string): boolean => {
    const key = this.#key(flavor)
    return !!key && this.#selected.has(key)
  }

  readonly isCategoryFullySelected = (flavors: readonly string[]): boolean =>
    flavors.every(flavor => this.isSelected(flavor))

  readonly isCategoryPartiallySelected = (flavors: readonly string[]): boolean =>
    flavors.some(flavor => this.isSelected(flavor)) && !this.isCategoryFullySelected(flavors)

  // ── reading ────────────────────────────────────────────────────

  /** What a stored value is called: a starter flavour by its catalog name,
   *  anything else as it was typed. Empty for nothing. */
  readonly labelOf = (stored: unknown): string => {
    const value = readValue(FLAVOUR_STARTER, stored)
    if (!value) return ''
    return 'id' in value ? flavourLabel(value.id) : value.text
  }

  /** What a family is called. */
  readonly familyLabelOf = (family: string): string => flavourFamilyLabel(family)

  /** The wheel's answers joined with what people said (a shared list's
   *  values and their publishers): every starter flavour first, then each
   *  community flavour once. */
  readonly choices = (said: readonly SaidValue[] = []): JoinedValue[] =>
    joinValues(FLAVOUR_STARTER, said)

  // ── internal ───────────────────────────────────────────────────

  #key(flavor: unknown): string {
    return valueKey(FLAVOUR_STARTER, flavor)
  }

  #add(flavor: unknown): void {
    const key = this.#key(flavor)
    if (key && !this.#selected.has(key)) this.#selected.set(key, storedValue(FLAVOUR_STARTER, flavor))
  }

  #changed(): void {
    this.#emit()
    EffectBus.emit<FlavorProfile>('wheel:selection-changed', this.profile)
  }

  #emit(): void {
    this.dispatchEvent(new CustomEvent('change'))
  }
}

// A dependency registers nothing (documentation/atomic-modules-plan.md): the
// one instance the hive shares is made and registered by this directory's
// bee, flavor-wheel.drone.ts.
