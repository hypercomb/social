// host-packages.named.spec.ts — the named packages a domain offers (jwize, 2026-12-02: "create a
// named Package and that package can be switched between" · "mobile is the default for mobile and
// desktop for desktop"): the newest member of its pool under each name, so a domain that holds
// `desktop` and `mobile` at once offers both, not only whichever was shipped last.

import { describe, expect, it } from 'vitest'
import { newestByName, type HostPackage } from './host-packages'

const row = (packageSig: string, label: string, poolIndex: number): HostPackage =>
  ({ zone: 'host.example', base: 'https://host.example', packageSig, label, poolIndex, at: '', generation: null, layers: [], bees: [], dependencies: [] })
const A = 'a'.repeat(64)
const B = 'b'.repeat(64)
const C = 'c'.repeat(64)
const D = 'd'.repeat(64)

describe('newestByName', () => {
  it('keeps the newest row under each name, in the order given', () => {
    const rows = [row(A, 'mobile', 4), row(B, 'desktop', 3), row(C, 'mobile', 2), row(D, 'essentials', 1)]
    expect(newestByName(rows).map(found => [found.label, found.packageSig])).toEqual([['mobile', A], ['desktop', B], ['essentials', D]])
  })

  it('folds a name the way it is typed, and leaves out a row that wears none and the debugger\'s', () => {
    const rows = [row(A, 'Desktop', 3), row(B, '', 2), row(C, 'debugger', 1), row(D, 'desktop', 0)]
    expect(newestByName(rows).map(found => found.packageSig)).toEqual([A])
    expect(newestByName([])).toEqual([])
  })
})
