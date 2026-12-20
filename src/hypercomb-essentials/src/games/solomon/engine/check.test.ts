// games/solomon/engine/check.test.ts
//
// One named check, kept from the engine's old script form: a soft expectation,
// so a run reports every failed check rather than stopping at the first.

import { expect } from 'vitest'

export function check(name: string, cond: boolean, detail = ''): void {
  expect.soft(cond, `${name}${detail ? ` (${detail})` : ''}`).toBe(true)
}
