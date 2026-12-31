import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { AwaitedFace } from './awaited-face.js'

describe('a place that names a view which has not loaded yet', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('stays undecided until the view loads', () => {
    const again = vi.fn()
    const face = new AwaitedFace(again, 1000)
    expect(face.holds('memorial', 'celebration')).toBe(true)
    expect(face.holds('memorial', 'celebration')).toBe(true)
    expect(face.settles('memorial', 'celebration')).toBe(false)
    vi.advanceTimersByTime(5000)
    expect(again).not.toHaveBeenCalled()
  })

  it('is decided anyway when the view never comes, and asks once', () => {
    const again = vi.fn()
    const face = new AwaitedFace(again, 1000)
    face.holds('memorial', 'celebration')
    vi.advanceTimersByTime(999)
    face.holds('memorial', 'celebration')
    vi.advanceTimersByTime(1)
    expect(again).toHaveBeenCalledTimes(1)
    expect(face.holds('memorial', 'celebration')).toBe(false)
    // The next tile naming the same missing view does not wait again.
    expect(face.holds('other', 'celebration')).toBe(false)
  })

  it('opens a late view only where somebody still stands', () => {
    const face = new AwaitedFace(() => undefined, 1000)
    face.holds('memorial', 'celebration')
    vi.advanceTimersByTime(1000)
    expect(face.settles('memorial', 'celebration')).toBe(true)
    expect(face.settles('memorial', 'celebration')).toBe(false)

    face.holds('memorial', 'celebration')
    vi.advanceTimersByTime(1000)
    expect(face.settles('elsewhere', '')).toBe(false)
    expect(face.settles('memorial', 'celebration')).toBe(false)
  })

  it('is asked before the arrival is decided, and again when a view registers', () => {
    const bee = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'view.bee.ts'), 'utf8')
    const asked = bee.indexOf('this.#awaited.holds(')
    expect(asked).toBeGreaterThan(0)
    expect(asked).toBeLessThan(bee.indexOf('this.#openDefaultView(segments, toggles'))
    expect(bee).toMatch(/registry\.addEventListener\('change'/)
  })
})
