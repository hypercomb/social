// revolucionstyle.com/journal/kin/kin-entries.spec.ts
//
// Each smoke's answers, read on this device: the card's own when it carries
// them; else its document from this device, then from the hosts that offered
// it, believed only when the bytes hash to the signature; a document read is
// kept so it is not read twice; and what cannot be read leaves the card's own
// flavours, never a guess; only the newest few documents are read. You are
// the wall's `you` node, and only where it names the writer.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makeJournalDocument } from '../entry/journal-document.js'
import { forgetKinDocuments, kinCardsToRead, kinSmokeOf, kinSmokesOf, writtenByYou, type KinCard } from './kin-entries.js'

const sig = (c: string): string => c.repeat(64)
const CIGAR = sig('c')

const document = async (aspects: Record<string, string[]>) => {
  const made = await makeJournalDocument({ when: 1_760_000_000, cigar: CIGAR, aspects, salt: 'a'.repeat(32) })
  if (!made.ok) throw new Error('refused')
  return made
}

const card = (over: Partial<KinCard> & { journal: string }): KinCard => ({
  sig: sig('1'), cigar: CIGAR, writer: { key: 'ana', host: 'a.example' }, hosts: ['a.example'], nodes: [], ...over,
})

beforeEach(() => forgetKinDocuments())

describe('kinSmokeOf', () => {
  it('reads the card: its writer, its cigar, its hosts, and you by the wall\'s own mark', () => {
    const mine = kinSmokeOf(card({ journal: sig('j'), nodes: [{ kind: 'domain', id: 'a.example', you: true }], when: 5 }), { flavour: ['cedar'] })
    expect(mine).toMatchObject({ sig: sig('1'), cigar: CIGAR, by: 'ana', hosts: ['a.example'], when: 5, you: true, aspects: { flavour: ['cedar'] } })
    expect(kinSmokeOf(card({ journal: sig('j'), cigar: 'no' }), {}).cigar).toBe('')
    expect(kinSmokeOf(card({ journal: sig('j') }), {}).you).toBeUndefined()
    // A post you signed: the participant node with your key.
    expect(kinSmokeOf(card({ journal: sig('j'), writer: { key: 'me', host: 'page.example' }, nodes: [{ kind: 'participant', id: 'me', you: true }] }), {}).you).toBe(true)
  })

  it('is not yours because your host carries it: another host offered it first and wrote it', () => {
    const carried = card({
      journal: sig('j'),
      writer: { key: 'cleo', host: 'c.example', domain: true },
      hosts: ['c.example', 'mine.example'],
      nodes: [{ kind: 'domain', id: 'c.example' }, { kind: 'domain', id: 'mine.example', you: true }],
    })
    expect(writtenByYou(carried)).toBe(false)
    expect(kinSmokeOf(carried, {}).you).toBeUndefined()
    // A you node for someone else's key is not you either.
    expect(writtenByYou(card({ journal: sig('j'), nodes: [{ kind: 'participant', id: 'me', you: true }] }))).toBe(false)
  })
})

describe('kinSmokesOf', () => {
  it('takes the answers a card carries and reads nothing', async () => {
    const local = vi.fn(async () => null)
    const atom = vi.fn(async () => null)
    const [smoke] = await kinSmokesOf([card({ journal: sig('j'), aspects: { Moment: ['evening'] } })], { local, atom })
    expect(smoke!.aspects).toEqual({ moment: ['evening'] })
    expect(local).not.toHaveBeenCalled()
    expect(atom).not.toHaveBeenCalled()
  })

  it('reads the document this device holds before any host, and keeps it', async () => {
    const made = await document({ moment: ['evening'], pairing: ['Rum'] })
    const local = vi.fn(async (asked: string) => (asked === made.sig ? made.bytes : null))
    const atom = vi.fn(async () => null)
    const [smoke] = await kinSmokesOf([card({ journal: made.sig })], { local, atom })
    expect(smoke!.aspects).toEqual({ moment: ['evening'], pairing: ['Rum'] })
    expect(atom).not.toHaveBeenCalled()
    await kinSmokesOf([card({ journal: made.sig })], { local, atom })
    expect(local).toHaveBeenCalledTimes(1)
  })

  it('reads from the hosts that offered it when this device has none, one host after another', async () => {
    const made = await document({ flavour: ['cocoa'] })
    const atom = vi.fn(async (host: string) => (host === 'b.example' ? made.bytes : null))
    const [smoke] = await kinSmokesOf([card({ journal: made.sig, hosts: ['a.example', 'b.example'] })], { local: async () => null, atom })
    expect(smoke!.aspects).toEqual({ flavour: ['cocoa'] })
    expect(atom.mock.calls.map(call => call[0])).toEqual(['a.example', 'b.example'])
  })

  it('never believes bytes that are not the signature asked for, and falls back to the card\'s flavours', async () => {
    const other = await document({ moment: ['dawn'] })
    const asked = sig('9')
    const [smoke] = await kinSmokesOf(
      [card({ journal: asked, flavours: ['hay'] })],
      { local: async () => other.bytes, atom: async () => other.bytes },
    )
    expect(smoke!.aspects).toEqual({ flavour: ['hay'] })
  })

  it('reads only the newest few documents; every older card stands on what it says', async () => {
    const local = vi.fn(async () => null)
    const cards = [
      card({ sig: sig('1'), journal: sig('a'), when: 10, flavours: ['hay'] }),
      card({ sig: sig('2'), journal: sig('b'), when: 30 }),
      card({ sig: sig('3'), journal: sig('d'), aspects: { moment: ['evening'] } }),
      card({ sig: sig('4'), journal: sig('e') }),
      card({ sig: sig('5'), journal: sig('f'), when: 20 }),
    ]
    expect([...kinCardsToRead(cards, 2)].map(one => one.sig)).toEqual([sig('2'), sig('5')])
    const smokes = await kinSmokesOf(cards, { local, atom: async () => null }, 2)
    expect(local.mock.calls.map(call => (call as unknown as [string])[0]).sort()).toEqual([sig('b'), sig('f')])
    expect(smokes.map(one => one.sig)).toEqual([sig('1'), sig('2'), sig('3'), sig('4'), sig('5')])
    expect(smokes[0]!.aspects).toEqual({ flavour: ['hay'] })
    expect(smokes[2]!.aspects).toEqual({ moment: ['evening'] })
    expect(kinCardsToRead(cards, 0).size).toBe(0)
  })

  it('never throws: a reader that fails is a document not read, and cards keep their order', async () => {
    const boom = async (): Promise<Uint8Array | null> => { throw new Error('down') }
    const smokes = await kinSmokesOf([
      card({ sig: sig('1'), journal: sig('a') }),
      card({ sig: sig('2'), journal: 'not a signature', flavours: ['cedar'] }),
    ], { local: boom, atom: boom })
    expect(smokes.map(one => one.sig)).toEqual([sig('1'), sig('2')])
    expect(smokes[0]!.aspects).toEqual({})
    expect(smokes[1]!.aspects).toEqual({ flavour: ['cedar'] })
    expect(await kinSmokesOf(null as never)).toEqual([])
  })
})
