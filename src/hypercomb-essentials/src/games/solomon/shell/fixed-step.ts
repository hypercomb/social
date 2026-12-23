// games/solomon/shell/fixed-step.ts
//
// The one clock every place's room runs on: frame time is gathered up and
// paid out in fixed steps of SIM_DT, so the same inputs always play the same
// game whatever the frame rate. A slow frame never runs more than
// MAX_STEPS_PER_FRAME steps; the time beyond that is dropped, not owed.

import { SIM_DT } from '../engine/constants.js'

/** The most fixed steps one frame may run. */
export const MAX_STEPS_PER_FRAME = 5

export class FixedStep {
  #owed = 0

  /** Gathers `dt` seconds and runs `step` once for each whole fixed step owed. */
  advance(dt: number, step: () => void): void {
    if (!Number.isFinite(dt) || dt <= 0) return
    this.#owed += dt
    let steps = 0
    while (this.#owed >= SIM_DT && steps < MAX_STEPS_PER_FRAME) {
      this.#owed -= SIM_DT
      steps++
      step()
    }
    if (steps === MAX_STEPS_PER_FRAME && this.#owed >= SIM_DT) this.#owed %= SIM_DT
  }

  /** Starts the clock over: nothing is owed (after a pause, a resume, a new room). */
  restart(): void { this.#owed = 0 }
}
