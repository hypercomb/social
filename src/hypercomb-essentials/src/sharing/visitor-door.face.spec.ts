// visitor-door.face.spec.ts — the door on a published site whose face is a
// tile's view (the cigar journal build, W2-27).
//
// A view that is the door's face walks the reader itself (the journal into an
// entry and back up). The door follows the walk — the window's `navigate`
// event, which is how the hive says it walked — so "open in my hive" carries
// the reader to the tile the face stands on, never only to the one they
// arrived at. It stays a link: it emits nothing and keeps nothing.

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { EffectBus } from '@hypercomb/core'
import { hiveDoorFrom } from './hive-link.js'
import { VisitorDoorElement, VISITOR_DOOR_SURFACE } from './visitor-door.view.js'

const DOOR = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'visitor-door.view.ts'), 'utf8')
const K = 'e'.repeat(64)

if (!customElements.get(VISITOR_DOOR_SURFACE)) customElements.define(VISITOR_DOOR_SURFACE, VisitorDoorElement)

let door: VisitorDoorElement
let standing: string[] = []

beforeEach(() => {
  EffectBus.clear()
  standing = ['cigar-journal']
  door = document.createElement(VISITOR_DOOR_SURFACE) as VisitorDoorElement
  door.origin = () => 'https://hive.example.com'
  door.here = () => standing
  document.body.appendChild(door)
  EffectBus.emit('preview:mode', { active: true, label: 'Cigar journal', pubkey: K, hosts: ['jwize.example.com'], segments: ['cigar-journal'] })
})
afterEach(() => { door.remove() })

const anchor = (): HTMLAnchorElement | null => door.querySelector('a.hc-visitor-door')
const at = (): readonly string[] | undefined => hiveDoorFrom(new URL(anchor()!.href).search)?.at

describe('the door under a tile’s face', () => {
  it('points at the published creation where the face opened', () => {
    expect(anchor()).not.toBeNull()
    expect(at()).toEqual([])
  })

  it('follows the face’s own walk: into an entry, and back up', () => {
    // The journal steps into an entry: the hive walks, and says so on the window.
    standing = ['cigar-journal', 'robusto-2026-12-11-a1b2']
    window.dispatchEvent(new Event('navigate'))
    expect(at()).toEqual(['robusto-2026-12-11-a1b2'])
    // Back to the journal.
    standing = ['cigar-journal']
    window.dispatchEvent(new Event('navigate'))
    expect(at()).toEqual([])
  })

  it('stops following once it is gone', () => {
    const before = anchor()
    door.remove()
    standing = ['cigar-journal', 'later']
    window.dispatchEvent(new Event('navigate'))
    expect(door.querySelector('a')).toBeNull()
    expect(before?.isConnected).toBe(false)
  })

  it('listens where a walk is said — the window — and still emits nothing', () => {
    expect(DOOR).toMatch(/window\.addEventListener\('navigate', walked\)/)
    expect(DOOR).toMatch(/window\.removeEventListener\('navigate', walked\)/)
    expect(DOOR).not.toMatch(/EffectBus\.on\('navigate'/)
    expect(DOOR).not.toMatch(/EffectBus\.emit/)
  })
})
