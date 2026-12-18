// revolucionstyle.com/journal/choices/offer-choice.spec.ts
//
// THE OFFERER (W1-11): one answer joins the list this person already offered
// for the word, on the need-list convention, and never costs them an answer:
// not within one tab, and not across two tabs or devices that read the same
// earlier list (the stamp expects the root it read).

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { NEED_LIST_VALUE_MAX, NEED_LIST_VALUES_MAX, needListKey, needListOf } from '../../../sharing/need-lists.js'
import { findFragments, fragmentProblems, paths, shippedLocales } from '../words/assemble-words.mjs'
import { starterListOf, type StarterList } from './choice-list.js'
import {
  choiceOfferMessage, choiceOfferMessageKey, offerChoice,
  type ChoiceOfferDeps, type ChoiceOfferFailure, type ChoiceOfferResult, type OfferedHere,
} from './offer-choice.js'

const here = dirname(fileURLToPath(import.meta.url))

const STRENGTH: StarterList = starterListOf({
  kind: 'choice-list', word: 'strength', values: [{ id: 'mild' }, { id: 'mild-medium', was: ['Mild to medium'] }],
})!

/** One participant's index on each host, kept in memory; every write is counted. */
const hive = (options: { unread?: boolean; publish?: boolean; stamp?: boolean; slow?: boolean } = {}) => {
  const records = new Map<string, string>()
  const index = new Map<string, string>()
  const writes: string[] = []
  let n = 0
  const deps: ChoiceOfferDeps = {
    put: async text => {
      writes.push('put')
      const sig = (++n).toString(16).padStart(64, '0')
      records.set(sig, text)
      return sig
    },
    publish: async () => {
      writes.push('publish')
      return options.publish === false ? { ok: false, error: 'host refused' } : { ok: true }
    },
    stampExpecting: async (host, key, sig, expect) => {
      writes.push('stamp')
      if (options.stamp === false) return { ok: false, reason: 'no signer' }
      if ((index.get(`${host}|${key}`) ?? null) !== expect) return { ok: false, reason: 'moved: since read', moved: true }
      index.set(`${host}|${key}`, sig)
      return { ok: true }
    },
    now: () => 1,
    offered: async (host, key, molecule): Promise<OfferedHere> => {
      if (options.slow) await new Promise(resolve => setTimeout(resolve, 5))
      if (options.unread) return { state: 'unread' }
      const sig = index.get(`${host}|${key}`)
      if (!sig) return { state: 'none' }
      const record = await needListOf(JSON.parse(records.get(sig)!), molecule)
      return record ? { state: 'held', values: record.values, sig } : { state: 'unread' }
    },
  }
  const listOn = async (host: string, word: string): Promise<readonly string[]> => {
    const sig = index.get(`${host}|${await needListKey(word)}`)
    return sig ? JSON.parse(records.get(sig)!).values : []
  }
  return { deps, writes, listOn, index, records }
}

/** Another tab or device of the same person files `values` as the list on `host`. */
const elsewhere = async (h: ReturnType<typeof hive>, host: string, word: string, values: string[]): Promise<string> => {
  const sig = (0xf000 + h.records.size).toString(16).padStart(64, '0')
  h.records.set(sig, JSON.stringify({ kind: 'need-list', name: word, values, at: 2 }))
  h.index.set(`${host}|${await needListKey(word)}`, sig)
  return sig
}

const failed = (result: ChoiceOfferResult): ChoiceOfferFailure | 'ok' => (result.ok ? 'ok' : result.reason)

describe('shared choices: the offerer', () => {
  it('files a need-list record for the word under this person\'s own key', async () => {
    const { deps, index, records } = hive()
    const result = await offerChoice({ host: 'One.Test ', word: 'Strength', typed: '  Peppery   finish ' }, deps)
    expect(result).toMatchObject({ ok: true, value: 'Peppery finish', host: 'one.test', already: false, values: ['Peppery finish'] })
    const key = (await needListKey('strength'))!
    const sig = index.get(`one.test|${key}`)!
    expect(result.ok && result.sig).toBe(sig)
    expect(JSON.parse(records.get(sig)!)).toEqual({ kind: 'need-list', name: 'strength', values: ['Peppery finish'], at: 1 })
  })

  it('keeps every answer offered there before', async () => {
    const { deps, listOn } = hive()
    await offerChoice({ host: 'one.test', word: 'strength', typed: 'Smooth' }, deps)
    await offerChoice({ host: 'one.test', word: 'strength', typed: 'Earthy' }, deps)
    expect(await listOn('one.test', 'strength')).toEqual(['Smooth', 'Earthy'])
    // another host is another list
    await offerChoice({ host: 'two.test', word: 'strength', typed: 'Leather' }, deps)
    expect(await listOn('two.test', 'strength')).toEqual(['Leather'])
    expect(await listOn('one.test', 'strength')).toEqual(['Smooth', 'Earthy'])
  })

  it('offers a starter value as its id, so every language joins at one key', async () => {
    const { deps, listOn } = hive()
    const result = await offerChoice({ host: 'one.test', word: 'strength', typed: 'Mild to medium', starter: STRENGTH }, deps)
    expect(result.ok && result.value).toBe('mild-medium')
    expect(await listOn('one.test', 'strength')).toEqual(['mild-medium'])
  })

  it('writes nothing for an answer already offered there, however it is spelled', async () => {
    const { deps, writes } = hive()
    await offerChoice({ host: 'one.test', word: 'vitola', typed: 'Petit-Corona' }, deps)
    const before = writes.length
    const again = await offerChoice({ host: 'one.test', word: 'vitola', typed: 'petit corona' }, deps)
    expect(again).toMatchObject({ ok: true, already: true, values: ['Petit-Corona'] })
    expect(writes.length).toBe(before)
    // an old English label and its id are one answer too
    await offerChoice({ host: 'one.test', word: 'strength', typed: 'mild-medium', starter: STRENGTH }, deps)
    const label = await offerChoice({ host: 'one.test', word: 'strength', typed: 'Mild to medium', starter: STRENGTH }, deps)
    expect(label.ok && label.already).toBe(true)
  })

  it('writes nothing at all when the earlier list cannot be read', async () => {
    const { deps, writes } = hive({ unread: true })
    const result = await offerChoice({ host: 'one.test', word: 'strength', typed: 'Smooth' }, deps)
    expect(failed(result)).toBe('unread')
    expect(writes).toEqual([])
  })

  it('refuses what cannot be offered, before any read or write', async () => {
    const { deps, writes } = hive()
    const cases: [Parameters<typeof offerChoice>[0], ChoiceOfferFailure][] = [
      [{ host: '', word: 'strength', typed: 'Smooth' }, 'no-host'],
      [{ host: 'one.test', word: '', typed: 'Smooth' }, 'no-list'],
      [{ host: 'one.test', word: 'bees', typed: 'Smooth' }, 'no-list'],
      [{ host: 'one.test', word: 'strength', typed: '   ' }, 'no-value'],
      [{ host: 'one.test', word: 'strength', typed: 'bell\u0007' }, 'no-value'],
      [{ host: 'one.test', word: 'strength', typed: 'x'.repeat(NEED_LIST_VALUE_MAX + 1) }, 'too-long'],
    ]
    for (const [ask, reason] of cases) expect(failed(await offerChoice(ask, deps)), reason).toBe(reason)
    expect(writes).toEqual([])
  })

  it('keeps what the host or the index said when it refuses, for callers and logs', async () => {
    const refused = await offerChoice({ host: 'one.test', word: 'strength', typed: 'Smooth' }, hive({ publish: false }).deps)
    expect(refused).toMatchObject({ ok: false, reason: 'failed', detail: 'host refused' })
    const unsigned = await offerChoice({ host: 'one.test', word: 'strength', typed: 'Smooth' }, hive({ stamp: false }).deps)
    expect(unsigned).toMatchObject({ ok: false, reason: 'failed', detail: 'no signer' })
  })

  it('loses no answer when another tab or device moved the list after it was read', async () => {
    const h = hive()
    await offerChoice({ host: 'one.test', word: 'strength', typed: 'Smooth' }, h.deps)
    // this tab read [Smooth]; before it stamps, another device files [Smooth, Earthy]
    const read = h.deps.offered
    let first = true
    h.deps.offered = async (host, key, molecule) => {
      const here = await read(host, key, molecule)
      if (first) { first = false; await elsewhere(h, 'one.test', 'strength', ['Smooth', 'Earthy']) }
      return here
    }
    const result = await offerChoice({ host: 'one.test', word: 'strength', typed: 'Leather' }, h.deps)
    expect(result).toMatchObject({ ok: true, already: false, values: ['Smooth', 'Earthy', 'Leather'] })
    expect(await h.listOn('one.test', 'strength')).toEqual(['Smooth', 'Earthy', 'Leather'])
  })

  it('a list that appeared elsewhere after "nothing yet" is kept too', async () => {
    const h = hive()
    const read = h.deps.offered
    let first = true
    h.deps.offered = async (host, key, molecule) => {
      const here = await read(host, key, molecule)
      if (first) { first = false; await elsewhere(h, 'one.test', 'strength', ['Earthy']) }
      return here
    }
    await offerChoice({ host: 'one.test', word: 'strength', typed: 'Smooth' }, h.deps)
    expect(await h.listOn('one.test', 'strength')).toEqual(['Earthy', 'Smooth'])
  })

  it('reads again only once; moved twice, it overwrites nothing and says moved', async () => {
    const h = hive()
    await offerChoice({ host: 'one.test', word: 'strength', typed: 'Smooth' }, h.deps)
    const read = h.deps.offered
    let n = 0
    h.deps.offered = async (host, key, molecule) => {
      const here = await read(host, key, molecule)
      await elsewhere(h, 'one.test', 'strength', ['Smooth', `Other ${++n}`])
      return here
    }
    const result = await offerChoice({ host: 'one.test', word: 'strength', typed: 'Leather' }, h.deps)
    expect(result).toMatchObject({ ok: false, reason: 'moved', value: 'Leather', host: 'one.test' })
    expect(n).toBe(2)
    // the other device's list stands as it filed it
    expect(await h.listOn('one.test', 'strength')).toEqual(['Smooth', 'Other 2'])
  })

  it('never throws', async () => {
    const { deps } = hive()
    deps.offered = async () => { throw new Error('boom') }
    expect(await offerChoice({ host: 'one.test', word: 'strength', typed: 'Smooth' }, deps))
      .toMatchObject({ ok: false, reason: 'failed', detail: 'boom' })
  })

  it('keeps the newest answers when the list is full', async () => {
    const h = hive()
    const { deps, listOn } = h
    const full = Array.from({ length: NEED_LIST_VALUES_MAX }, (_, i) => `answer ${i}`)
    await elsewhere(h, 'one.test', 'strength', full)
    await offerChoice({ host: 'one.test', word: 'strength', typed: 'Newest' }, deps)
    const list = await listOn('one.test', 'strength')
    expect(list).toHaveLength(NEED_LIST_VALUES_MAX)
    expect(list[0]).toBe('answer 1')
    expect(list.at(-1)).toBe('Newest')
  })

  it('two quick answers to one list both land', async () => {
    const { deps, listOn } = hive({ slow: true })
    await Promise.all([
      offerChoice({ host: 'one.test', word: 'strength', typed: 'Smooth' }, deps),
      offerChoice({ host: 'one.test', word: 'strength', typed: 'Earthy' }, deps),
    ])
    expect(await listOn('one.test', 'strength')).toEqual(['Smooth', 'Earthy'])
  })
})

describe('shared choices: what an offer says', () => {
  const english = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')).en as Record<string, string>

  it('has a word in the fragment for every outcome', () => {
    const outcomes: ChoiceOfferResult[] = [
      { ok: true, value: 'v', host: 'h', already: false, values: [] },
      { ok: true, value: 'v', host: 'h', already: true, values: [] },
      ...(['no-host', 'no-list', 'no-value', 'too-long', 'unread', 'moved', 'failed'] as const)
        .map((reason): ChoiceOfferResult => ({ ok: false, reason, value: 'v', host: 'h' })),
    ]
    for (const outcome of outcomes) expect(english, choiceOfferMessageKey(outcome)).toHaveProperty([choiceOfferMessageKey(outcome)])
  })

  it('is a sound fragment in every locale the shell ships, and names no key another fragment names', () => {
    const fragment = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8'))
    const locales = shippedLocales(paths.catalogs)
    expect(locales).toHaveLength(14)
    expect(fragmentProblems(fragment, locales)).toEqual([])
    const mine = Object.keys(english)
    const elsewhere = findFragments(paths.domain).filter(({ where }) => where !== 'journal/choices/words/words.json')
    for (const { fragment: other } of elsewhere) {
      const theirs = Object.keys((other as { en?: Record<string, string> } | undefined)?.en ?? {})
      expect(theirs.filter(key => mine.includes(key))).toEqual([])
    }
    // the shared list's own labels are another prefix, which this fragment never takes
    expect(mine.every(key => key.startsWith('journal.choices.'))).toBe(true)
  })

  it('hands the value, the host and the limit to the words, never the English detail', () => {
    const asked: [string, Record<string, string | number> | undefined][] = []
    const say = (key: string, params?: Record<string, string | number>): string => { asked.push([key, params]); return key }
    choiceOfferMessage({ ok: false, reason: 'failed', value: 'Smooth', host: 'one.test', detail: 'index-unsafe: unreachable' }, say)
    expect(asked).toEqual([['journal.choices.failed', { value: 'Smooth', host: 'one.test', max: NEED_LIST_VALUE_MAX }]])
  })

  it('names no placeholder the message is not handed, in any locale', () => {
    const fragment = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as Record<string, Record<string, string>>
    for (const [locale, table] of Object.entries(fragment)) {
      for (const [key, text] of Object.entries(table)) {
        // The offer of cigars says its own words in this fragment (cigar-offer.ts), handed a count and the words said.
        const handed = key.startsWith('journal.choices.cigar.') ? ['count', 'words'] : ['value', 'host', 'max']
        for (const [, name] of text.matchAll(/\{(\w+)\}/g)) expect(handed, `${locale} ${key}`).toContain(name)
      }
    }
  })
})
