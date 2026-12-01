// commands/renamed-words.spec.ts
//
// THE NEWER VERSION CARRIES THE OLD WORD FORWARD (jwize, 2026-12-01: "the
// newer version would be responsible for migrating the pool"). What an older
// hive kept under `stage` — a participant's own alias for it, a machine grant
// for it — means `share` after the upgrade. A fresh hive is never touched.

import { beforeEach, describe, expect, it } from 'vitest'
import { MACHINE_ROSTER_KEY, currentMachineGrant } from '@hypercomb/core'
import { currentWord, isRenamedWord } from './renamed-words.js'
import { ParticipantAliases } from './aliases/participant-aliases.js'

const registrations = new Map<string, unknown>()
const installIoc = (held: Record<string, unknown>): void => {
  ;(window as unknown as { ioc: unknown }).ioc = {
    get: (k: string) => held[k] ?? registrations.get(k),
    list: () => Object.keys(held),
    register: (k: string, v: unknown) => { registrations.set(k, v) },
    whenReady: () => { /* never fires in the spec */ },
    onRegister: () => { /* never fires in the spec */ },
  }
}
installIoc({})
const { GrantQueenBee } = await import('./grant.queen.js')

describe('the renamed words', () => {
  it('stage is share now; any other word is itself', () => {
    expect(currentWord('stage')).toBe('share')
    expect(currentWord('share')).toBe('share')
    expect(currentWord('present')).toBe('present')
    expect(isRenamedWord('stage')).toBe(true)
    expect(isRenamedWord('share')).toBe(false)
  })
})

describe('a participant alias given to stage', () => {
  beforeEach(() => { localStorage.clear(); installIoc({}) })

  it('follows the verb out of the boot cache', () => {
    localStorage.setItem('hc:participant-aliases', JSON.stringify({ entries: { stage: { names: ['ship'], at: 1000 } } }))
    const held = new ParticipantAliases()
    expect(held.aliasesFor('share')).toEqual(['ship'])
    expect(held.aliasesFor('stage')).toEqual([])
  })

  it('follows the verb out of the pool, and the pool is written back in the new spelling', async () => {
    let written = ''
    const pooled = { entries: { stage: { names: ['ship'], at: 1000 }, tree: { names: ['mindmap'], at: 500 } } }
    installIoc({
      '@hypercomb.social/Store': {
        getPool: async () => ({}) as FileSystemDirectoryHandle,
        getPoolDoc: async () => new TextEncoder().encode(JSON.stringify(pooled)).buffer as ArrayBuffer,
        putPoolDoc: async (_pool: unknown, bytes: ArrayBuffer) => { written = new TextDecoder().decode(bytes); return 'sig' },
      },
    })
    const held = new ParticipantAliases()
    await held.hydrate()
    expect(held.aliasesFor('share')).toEqual(['ship'])
    expect(held.aliasesFor('tree')).toEqual(['mindmap'])
    const entries = (JSON.parse(written) as { entries: Record<string, unknown> }).entries
    expect(Object.keys(entries).sort()).toEqual(['share', 'tree'])
  })

  it('a newer choice made for share wins over the old stage entry', () => {
    localStorage.setItem('hc:participant-aliases', JSON.stringify({ entries: {
      stage: { names: ['old'], at: 1000 },
      share: { names: ['new'], at: 2000 },
    } }))
    expect(new ParticipantAliases().aliasesFor('share')).toEqual(['new'])
  })

  it('a name that is now the verb itself is dropped, never left to shadow it', () => {
    localStorage.setItem('hc:participant-aliases', JSON.stringify({ entries: { present: { names: ['share', 'deck'], at: 1000 } } }))
    expect(new ParticipantAliases().aliasesFor('present')).toEqual(['deck'])
  })
})

describe('a machine grant for stage', () => {
  beforeEach(() => { localStorage.clear() })

  const verb = (name: string) => ({ name, reach: 'destructive', scope: 'network', forms: 'history | history on | history off' })

  it('is carried to share once, and keeps its reach, scope and forms', () => {
    localStorage.setItem(MACHINE_ROSTER_KEY, JSON.stringify([verb('stage'), verb('note')]))
    new GrantQueenBee().healRenamedVerbs()
    expect(currentMachineGrant().granted).toEqual([verb('share'), verb('note')])
  })

  it('never doubles a verb already granted under its new word', () => {
    localStorage.setItem(MACHINE_ROSTER_KEY, JSON.stringify([verb('share'), verb('stage')]))
    new GrantQueenBee().healRenamedVerbs()
    expect(currentMachineGrant().granted).toEqual([verb('share')])
  })

  it('leaves a roster with no old word exactly as it is', () => {
    const raw = JSON.stringify([verb('note')])
    localStorage.setItem(MACHINE_ROSTER_KEY, raw)
    new GrantQueenBee().healRenamedVerbs()
    expect(localStorage.getItem(MACHINE_ROSTER_KEY)).toBe(raw)
  })
})
