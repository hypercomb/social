// revolucionstyle.com/journal/follow/journal-follow-words.spec.ts
//
// How recommend and follow are said: the fragment is sound in every locale
// the shell ships, every sentence the code asks for is in it, and the one
// line that says how a word stands names only whom the reader follows.

import { afterEach, describe, expect, it } from 'vitest'
import { I18N_IOC_KEY } from '@hypercomb/core'
import { fragmentProblems, paths, placeholders, shippedLocales } from '../words/assemble-words.mjs'
import { JOURNAL_INTEREST_WORDS, type InterestSaid } from './journal-interest.js'
import {
  followEnglish, followWord, hostAct, hostAsk, hostDone, interestAct, interestDone, interestLine, interestRefused,
} from './journal-follow-words.js'
import fragment from './words/words.json'

const words = fragment as unknown as Record<string, Record<string, string>>
/** The holes a sentence is said with, by name. */
const holes = (text: string): string[] => placeholders(text).map(hole => hole.replace(/[{}]/g, '')).sort()
const said = (you: boolean, by: readonly string[] = [], whisper = false): InterestSaid => ({ you, by, whisper })
const names: Record<string, string> = { a: 'Ana', b: 'Ben' }
const nameOf = (key: string): string => names[key] ?? ''

afterEach(() => { delete (globalThis as { ioc?: unknown }).ioc })

describe('the follow fragment', () => {
  it('is sound in every locale the shell ships', () => {
    const locales = shippedLocales(paths.catalogs)
    expect(locales).toHaveLength(14)
    expect(fragmentProblems(words, locales)).toEqual([])
  })

  it('keeps every key under journal.follow., so no other fragment can own one', () => {
    for (const key of Object.keys(words['en']!)) expect(key.startsWith('journal.follow.')).toBe(true)
  })

  it('carries every form of every word, with the holes each is said with', () => {
    const en = words['en']!
    const forms: Record<string, readonly string[]> = {
      act: [], actOff: [], said: [], saidOff: [], refuseOwn: [], you: [], whisper: [],
      name: ['name'], youName: ['name'],
      'nameMore.one': ['count', 'name'], 'nameMore.other': ['count', 'name'],
      'count.one': ['count'], 'count.other': ['count'],
      'youMore.one': ['count'], 'youMore.other': ['count'],
    }
    for (const word of JOURNAL_INTEREST_WORDS) {
      for (const [form, wanted] of Object.entries(forms)) {
        const text = en[`journal.follow.${word}.${form}`]
        expect(text, `journal.follow.${word}.${form}`).toBeTruthy()
        expect(holes(text!).filter(hole => hole !== 'who'), `journal.follow.${word}.${form}`).toEqual([...wanted].sort())
      }
    }
    // A word said about a writer has a sentence for a writer whose name is not known.
    for (const form of ['act', 'actOff', 'said', 'saidOff', 'you']) {
      expect(holes(en[`journal.follow.follow.${form}`]!)).toEqual(['who'])
      expect(holes(en[`journal.follow.follow.${form}Unnamed`]!)).toEqual([])
    }
    for (const refusal of ['target', 'visitor', 'signer', 'store']) expect(en[`journal.follow.refuse.${refusal}`]).toBeTruthy()
  })
})

describe('saying a word', () => {
  it('speaks this fragment\'s English where no language service answers', () => {
    expect(followWord('journal.follow.recommend.act')).toBe('Recommend this entry')
    expect(followWord('journal.follow.count', { count: 1 })).toBe('1 recommendation or follow')
    expect(followWord('journal.follow.count', { count: 3 })).toBe('3 recommendations and follows')
    expect(followEnglish('journal.follow.nothing')).toBe('journal.follow.nothing')
  })

  it('speaks the hive\'s language when one answers', () => {
    const spoken: Record<string, string> = { 'journal.follow.recommend.act': 'Recomendar esta entrada' }
    ;(globalThis as { ioc?: unknown }).ioc = { get: (key: string) => key === I18N_IOC_KEY ? { t: (word: string) => spoken[word] ?? word } : undefined }
    expect(followWord('journal.follow.recommend.act')).toBe('Recomendar esta entrada')
    expect(followWord('journal.follow.recommend.actOff')).toBe('Take your recommendation back')
  })

  it('asks the language service only for keys this fragment carries', () => {
    // Every key a locale cannot answer is remembered and shown as a word still to translate
    // (hypercomb-runtime/src/i18n.service.ts): a key that exists nowhere could never be filled.
    const asked = new Set<string>()
    ;(globalThis as { ioc?: unknown }).ioc = {
      get: (key: string) => key === I18N_IOC_KEY ? { t: (word: string) => { asked.add(word); return word } } : undefined,
    }
    const states = [
      said(false), said(true), said(true, ['a']), said(true, ['a', 'b']), said(true, ['x']),
      said(false, ['a']), said(false, ['a', 'b']), said(false, ['x']), said(false, ['x', 'y']), said(false, [], true),
    ]
    for (const word of JOURNAL_INTEREST_WORDS) {
      for (const who of [undefined, '  ', 'Ana']) {
        for (const standing of [false, true]) {
          interestAct(word, standing, who)
          interestDone(word, standing, who)
        }
        for (const state of states) interestLine(word, state, nameOf, who)
      }
      for (const refusal of ['target', 'visitor', 'own', 'signer', 'store'] as const) interestRefused(word, refusal)
    }
    hostAsk('lounge.example'); hostAct('lounge.example'); hostDone('lounge.example')
    followWord('journal.follow.count', { count: 1 }); followWord('journal.follow.count', { count: 4 })
    followWord('journal.follow.count.one'); followWord('journal.follow.count.other')

    const en = words['en']!
    // A counted sentence is asked for by its stem; the service picks `.one` or `.other`.
    const carried = (key: string): boolean => en[key] !== undefined || (en[`${key}.one`] !== undefined && en[`${key}.other`] !== undefined)
    expect([...asked].filter(key => !carried(key))).toEqual([])
    // And the walk above did ask: every sentence of both words but the plural stems' own forms.
    expect(asked.size).toBeGreaterThanOrEqual(Object.keys(en).filter(key => !/\.(one|other)$/.test(key)).length)
  })

  it('names the gesture and its opposite, with the writer\'s name when one is known', () => {
    expect(interestAct('recommend', false)).toBe('Recommend this entry')
    expect(interestAct('recommend', true)).toBe('Take your recommendation back')
    expect(interestAct('follow', false, 'Ana')).toBe('Follow Ana')
    expect(interestAct('follow', true, 'Ana')).toBe('Stop following Ana')
    expect(interestAct('follow', false)).toBe('Follow this writer')
    expect(interestAct('follow', true, '  ')).toBe('Stop following this writer')
  })

  it('says what was done, and that it leaves only with a publish', () => {
    expect(interestDone('recommend', true)).toContain('the next time you publish')
    expect(interestDone('recommend', false)).toContain('next time you publish')
    expect(interestDone('follow', true, 'Ana')).toMatch(/^You follow Ana\./)
    expect(interestDone('follow', false, 'Ana')).toMatch(/^You no longer follow Ana\./)
    expect(interestDone('follow', true)).toMatch(/^You follow this writer\./)
  })

  it('says why nothing was said', () => {
    expect(interestRefused('recommend', 'own')).toBe('This entry is your own. A recommendation is for someone else\'s.')
    expect(interestRefused('follow', 'own')).toBe('This is you. Following is for someone else.')
    expect(interestRefused('follow', 'visitor')).toBe('This visitor hive only reads, so nothing was kept.')
    expect(interestRefused('recommend', 'signer')).toContain('Nothing was kept.')
    expect(interestRefused('recommend', 'store')).toContain('Nothing was sent.')
    expect(interestRefused('recommend', 'target')).toBe('There is nothing here to mark yet.')
  })

  it('says the three sentences of reading a host', () => {
    expect(hostAsk('lounge.example')).toContain('lounge.example, which you do not read yet')
    expect(hostAct('lounge.example')).toBe('Read lounge.example')
    expect(hostDone('lounge.example')).toMatch(/^You now read lounge\.example\./)
  })
})

describe('how a word stands, in one line', () => {
  it('is empty when nobody says it', () => {
    expect(interestLine('recommend', said(false))).toBe('')
  })

  it('names the reader, then whom they follow, then how many more', () => {
    expect(interestLine('recommend', said(true))).toBe('You recommend this entry.')
    expect(interestLine('recommend', said(false, ['a']), nameOf)).toBe('Recommended by Ana.')
    expect(interestLine('recommend', said(false, ['a', 'b']), nameOf)).toBe('Recommended by Ana and 1 more you follow.')
    expect(interestLine('recommend', said(false, ['a', 'b', 'c']), nameOf)).toBe('Recommended by Ana and 2 more you follow.')
    expect(interestLine('recommend', said(true, ['a']), nameOf)).toBe('Recommended by you and Ana.')
    expect(interestLine('recommend', said(true, ['a', 'b']), nameOf)).toBe('Recommended by you and 2 more you follow.')
  })

  it('counts the followed whose names are not known, and never shows a key', () => {
    expect(interestLine('recommend', said(false, ['x']))).toBe('Recommended by 1 person you follow.')
    expect(interestLine('recommend', said(false, ['x', 'y']))).toBe('Recommended by 2 people you follow.')
    expect(interestLine('recommend', said(true, ['x']))).toBe('Recommended by you and 1 more you follow.')
    // The first with a name is named, wherever it stands in the list.
    expect(interestLine('recommend', said(false, ['x', 'b']), nameOf)).toBe('Recommended by Ben and 1 more you follow.')
  })

  it('says a stranger\'s is a stranger\'s, and only when nobody the reader follows says it', () => {
    expect(interestLine('recommend', said(false, [], true))).toBe('Recommended by someone you do not follow.')
    expect(interestLine('recommend', said(false, ['a'], true), nameOf)).toBe('Recommended by Ana.')
    expect(interestLine('recommend', said(true, [], true))).toBe('You recommend this entry.')
  })

  it('says a follow about the writer it is on', () => {
    expect(interestLine('follow', said(true), nameOf, 'Ana')).toBe('You follow Ana.')
    expect(interestLine('follow', said(true))).toBe('You follow this writer.')
    expect(interestLine('follow', said(false, ['b']), nameOf, 'Ana')).toBe('Followed by Ben.')
    expect(interestLine('follow', said(false, [], true))).toBe('Followed by someone you do not follow.')
  })

  it('says every word through the same forms', () => {
    const asked: string[] = []
    const say = (key: string): string => { asked.push(key); return key }
    for (const word of JOURNAL_INTEREST_WORDS) {
      interestLine(word, said(false, ['a']), nameOf, undefined, say)
      expect(asked.at(-1)).toBe(`journal.follow.${word}.name`)
    }
  })
})
