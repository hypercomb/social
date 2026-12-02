// sharing/share-names.spec.ts — THE SHARE NAMES (hive-link.ts): read both, write the new, carry forward once, delete nothing.
import { describe, expect, it } from 'vitest'
import { carryRenamedRootsForward, currentRootKey, legacyRootKey, rootUnderEitherName } from './hive-link.js'

const A = 'a'.repeat(64)
const B = 'b'.repeat(64)

describe('the share names', () => {
  it('maps each old name to its new one and back, and nothing else', () => {
    expect(currentRootKey('stage:live')).toBe('listed:live')
    expect(currentRootKey('staged:jwize.com')).toBe('shared:jwize.com')
    expect(legacyRootKey('listed:published')).toBe('stage:published')
    expect(legacyRootKey('shared:jwize.com')).toBe('staged:jwize.com')
    for (const key of ['showcase:jwize.com', 'install:essentials', 'stage:', 'site/blog', 'listed:', 'staging:x']) {
      expect(currentRootKey(key)).toBeNull()
    }
    expect(legacyRootKey('showcase:jwize.com')).toBeNull()
  })

  it('reads the new name, the old where the new is absent, and the old where the two differ (an older device moved it)', () => {
    expect(rootUnderEitherName({ 'shared:jwize.com': A, 'staged:jwize.com': A }, 'shared:jwize.com')).toBe(A)
    expect(rootUnderEitherName({ 'shared:jwize.com': A }, 'shared:jwize.com')).toBe(A)
    expect(rootUnderEitherName({ 'shared:jwize.com': A, 'staged:jwize.com': B }, 'shared:jwize.com')).toBe(B)
    expect(rootUnderEitherName({ 'staged:jwize.com': B }, 'shared:jwize.com')).toBe(B)
    expect(rootUnderEitherName({ 'staged:jwize.com': B }, 'showcase:jwize.com')).toBeUndefined()
    expect(rootUnderEitherName(undefined, 'shared:jwize.com')).toBeUndefined()
  })

  it('copies an old root forward beside itself, and leaves a fresh index exactly as given', () => {
    const old = { 'stage:live': A, 'staged:jwize.com': B, arkanoid: A }
    expect(carryRenamedRootsForward(old, old)).toEqual({ ...old, 'listed:live': A, 'shared:jwize.com': B })
    const fresh = { 'listed:live': A, 'shared:jwize.com': B }
    expect(carryRenamedRootsForward(fresh, {})).toBe(fresh)
    // Once is enough: carrying again changes nothing.
    const once = carryRenamedRootsForward(old, old)
    expect(carryRenamedRootsForward(once, once)).toBe(once)
  })

  it('the dual pointer: the name this write moved wins, so a reader of either name reads what is current', () => {
    const before = { 'listed:live': A, 'stage:live': A }
    // This write moved the new name: the old name follows it.
    expect(carryRenamedRootsForward({ 'listed:live': B, 'stage:live': A }, before)).toEqual({ 'listed:live': B, 'stage:live': B })
    // An older client moved the old name since; this write did not touch the new one: the new name follows.
    expect(carryRenamedRootsForward({ 'listed:live': A, 'stage:live': B }, before)).toEqual({ 'listed:live': B, 'stage:live': B })
    // Nothing read to compare against: the new name is the writer's word.
    expect(carryRenamedRootsForward({ 'listed:live': B, 'stage:live': A })).toEqual({ 'listed:live': B, 'stage:live': B })
  })
})
