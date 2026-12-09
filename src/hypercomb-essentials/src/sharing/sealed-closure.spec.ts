// sealed-closure.spec.ts — a closure sealed many atoms at a time answers as sealing it one atom at a time did: the
// first atom in the closure's order that fails decides, the count it reports is what is really sealed, and nothing is
// sealed or said once the answer is known. The hashing and the cipher are the platform's own; the spec only holds an
// atom's check back, so that atom stays in flight while the others go on. (sealed-publish.spec.ts holds what a seal makes.)

import { afterEach, describe, expect, it, vi } from 'vitest'
import { sealClosure, signBytes } from './sealed-closure.js'

const enc = (text: string): Uint8Array => new TextEncoder().encode(text)
const textOf = (data: BufferSource): string =>
  new TextDecoder().decode(ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : new Uint8Array(data))
const tick = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 0))
const settle = <T,>(promise: Promise<T>): Promise<{ value: T } | { error: unknown }> =>
  promise.then(value => ({ value }), error => ({ error }))

/** `count` atoms, `atom 0` to `atom N`, each named by its own signature, in that order; the first is the head. A swapped
 *  atom keeps its name and carries other bytes (`atom N, swapped`), so a seal refuses it. */
const closureOf = async (count: number, swapped: readonly number[] = []) => {
  const atoms = new Map<string, Uint8Array>()
  for (let at = 0; at < count; at++) {
    const sig = await signBytes(enc(`atom ${at}`))
    atoms.set(sig, enc(swapped.includes(at) ? `atom ${at}, swapped` : `atom ${at}`))
  }
  return { atoms, head: [...atoms.keys()][0]! }
}

/** The platform's hashing and cipher, watched. `hold` keeps an atom's CHECK (the first hash of its bytes) waiting until
 *  it is let go, so that atom stays in flight; with an error the check throws once let go, as a crypto that gave out.
 *  Sealing hashes the same bytes again, and that hash, like every other, passes straight through. */
const watchCrypto = () => {
  const digest = crypto.subtle.digest.bind(crypto.subtle)
  const encrypt = crypto.subtle.encrypt.bind(crypto.subtle)
  const waiting = new Map<string, { go: Promise<void>; error?: Error }>()
  const held = new Set<string>()
  const hashed = new Set<string>()
  let hashes = 0
  let hashing = 0
  let enciphered = 0
  vi.spyOn(crypto.subtle, 'digest').mockImplementation(async (algorithm, data) => {
    const said = textOf(data)
    hashes++
    const rule = waiting.get(said)
    if (rule) {
      waiting.delete(said)
      held.add(said)
      await rule.go
      if (rule.error) throw rule.error
    }
    hashing++
    try { return await digest(algorithm, data) } finally { hashing--; hashed.add(said) }
  })
  vi.spyOn(crypto.subtle, 'encrypt').mockImplementation(async (...args: Parameters<SubtleCrypto['encrypt']>) => {
    const out = await encrypt(...args)
    enciphered++
    return out
  })
  /** Nothing is being hashed but what is held, and what follows the last hash has run. */
  const quiet = async (): Promise<void> => {
    await tick()
    await vi.waitFor(() => expect(hashing).toBe(0), { timeout: 10_000, interval: 5 })
    await tick()
  }
  return {
    hold(said: string, error?: Error): () => void {
      let go!: () => void
      waiting.set(said, { go: new Promise<void>(resolve => { go = resolve }), ...(error ? { error } : {}) })
      return go
    },
    /** Every check that was asked for and held so far: an atom some lane took. */
    held: (): number => held.size,
    hashes: (): number => hashes,
    hashed: (said: string): boolean => hashed.has(said),
    /** `count` atoms have been enciphered, and the hash of each one's ciphertext has come back. */
    async enciphered(count: number): Promise<void> {
      await tick()
      await vi.waitFor(() => { expect(enciphered).toBe(count); expect(hashing).toBe(0) }, { timeout: 10_000, interval: 5 })
      await tick()
    },
    quiet,
  }
}

describe('a closure sealed many atoms at a time', () => {
  afterEach(() => { vi.restoreAllMocks() })

  it('stops at a refused atom: the whole closure is refused, the count never passes it, and nothing is said once it is known', async () => {
    // Atom 2 is refused while atom 1 and the atoms from 10 on are still being sealed; atom 0 and atoms 3 to 9 seal freely.
    // Sixty atoms, so some are never taken at all.
    const { atoms, head } = await closureOf(60, [2])
    const watch = watchCrypto()
    const refuse = watch.hold('atom 2, swapped')
    const later = [1, ...Array.from({ length: 50 }, (_, i) => 10 + i)].map(at => watch.hold(`atom ${at}`))
    const said: number[] = []
    const sealing = settle(sealClosure(atoms, head, { onSealed: done => { said.push(done) } }))

    await watch.enciphered(8)
    // Others are in flight: atom 1, and every lane that went on past atom 9.
    expect(watch.held()).toBeGreaterThan(2)
    refuse()
    await watch.quiet()
    const saidAtRefusal = said.length
    const takenAtRefusal = watch.held()

    // Only now do atom 1 and the others in flight finish sealing.
    for (const go of later) go()
    expect(await sealing).toEqual({ value: null })
    // None of what finished after the refusal was said, and no lane took another atom.
    expect(said.length).toBe(saidAtRefusal)
    expect(watch.held()).toBe(takenAtRefusal)
    // As one atom at a time said it: none sealed, then atom 0 — and never past atom 1, still in flight, nor the refused 2.
    expect(said).toEqual([0, 1])
  })

  it('answers for the first atom in the closure that fails, whichever lane finds out first, and only once every lane has stopped', async () => {
    const gaveOut = new Error('the platform crypto gave out')

    // Atom 1 is refused, but its check comes back late; atom 2's crypto gives out at once. One at a time, atom 1 came
    // first: the closure is refused, not an error.
    {
      const { atoms, head } = await closureOf(60, [1])
      const watch = watchCrypto()
      const refuse = watch.hold('atom 1, swapped')
      watch.hold('atom 2', gaveOut)()
      const said: number[] = []
      const sealing = settle(sealClosure(atoms, head, { onSealed: done => { said.push(done) } }))
      await tick()
      refuse()
      expect(await sealing).toEqual({ value: null })
      // Nothing is sealed or said after the answer: every lane had stopped before it was given.
      const [hashesAtAnswer, saidAtAnswer] = [watch.hashes(), said.length]
      await watch.quiet()
      expect([watch.hashes(), said.length]).toEqual([hashesAtAnswer, saidAtAnswer])
      vi.restoreAllMocks()
    }

    // Atom 1's crypto gives out, but late; atom 2 is refused at once. One at a time, atom 1 came first: its error.
    {
      const { atoms, head } = await closureOf(60, [2])
      const watch = watchCrypto()
      const giveOut = watch.hold('atom 1', gaveOut)
      const said: number[] = []
      const sealing = settle(sealClosure(atoms, head, { onSealed: done => { said.push(done) } }))
      await vi.waitFor(() => expect(watch.hashed('atom 2, swapped')).toBe(true), { timeout: 10_000, interval: 5 })
      await tick()
      giveOut()
      expect(await sealing).toEqual({ error: gaveOut })
      const [hashesAtAnswer, saidAtAnswer] = [watch.hashes(), said.length]
      await watch.quiet()
      expect([watch.hashes(), said.length]).toEqual([hashesAtAnswer, saidAtAnswer])
    }
  })

  it('counts the sealed run from the start: none first, then up to every atom, and never back', async () => {
    const { atoms, head } = await closureOf(50)
    const said: [number, number][] = []
    const sealed = await sealClosure(atoms, head, { onSealed: (done, total) => { said.push([done, total]) } })
    expect(sealed?.sealed.size).toBe(50)
    expect(said[0]).toEqual([0, 50])
    expect(said.at(-1)).toEqual([50, 50])
    for (let at = 1; at < said.length; at++) expect(said[at]![0]).toBeGreaterThan(said[at - 1]![0])
    // However the lanes finish, the key index keeps the closure's own order.
    expect(Object.keys(sealed!.keyIndex.atoms)).toEqual([...atoms.keys()])
  })
})
