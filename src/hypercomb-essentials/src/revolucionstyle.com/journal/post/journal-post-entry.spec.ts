// revolucionstyle.com/journal/post/journal-post-entry.spec.ts : the rules
// under the phone post page. Real: the entry's reader and writer, the cigar
// record, the starter lists and the member's measure. No DOM, no network.

import { describe, expect, it, beforeEach } from 'vitest'
import { I18N_IOC_KEY } from '@hypercomb/core'
import { ENTRY_LIMITS, entryRoomLeft, type EntryRow } from '../../../pools/open-entries.js'
import { makeCigarRecord } from '../../cigar/cigar-record.js'
import { journalRowOfPost } from '../entry/journal-row.js'
import { parseJournalPost } from '../entry/journal-document.js'
import FORM from '../offer/post-form.json'
import EXPERIENCE_WORDS from '../../experience/words/words.json'
import {
  JOURNAL_POST_CHANGES,
  NEAR_SHARE,
  answerLabel,
  forgetRoomPosts,
  journalPostChanges,
  journalPostContent,
  journalPostDraft,
  journalPostEntry,
  journalPostHostRefusal,
  journalPostMeasure,
  journalPostTitle,
  readRoomPosts,
  roomChoices,
  roomSameCigar,
  roomTonight,
  starterIdOf,
  storedAnswers,
  typedCigarSig,
  type JournalPostFields,
} from './journal-post-entry.js'

const SALT = 'a'.repeat(32)
const WHEN = 1_800_000_000
const form = { aspects: FORM.aspects, ratings: FORM.ratings }
const stamp = { when: WHEN, salt: SALT }

const fields = (over: Partial<JournalPostFields> = {}): JournalPostFields => ({ name: 'Ana', aspects: {}, ...over })

beforeEach(() => forgetRoomPosts())

/** Speak Spanish for the moment's labels while `run` runs: every other key is answered with the key. */
const inSpanish = async <T>(run: () => T | Promise<T>): Promise<T> => {
  const es = (EXPERIENCE_WORDS as unknown as Record<string, Record<string, string>>)['es']!
  const provider = { locale: 'es', t: (key: string) => es[key] ?? key }
  const hold = globalThis as { ioc?: unknown }
  const before = hold.ioc
  hold.ioc = { get: (key: string) => (key === I18N_IOC_KEY ? provider : undefined) }
  try { return await run() } finally { hold.ioc = before }
}

describe('what a phone posts', () => {
  it('posts the cigar, the moment, a few lines and the ratings as one words-only entry the reader takes', async () => {
    const built = await journalPostEntry(form, fields({
      cigar: { brand: '  Padrón ', line: '1964 Anniversary', vitola: 'Torpedo', wrapper: '', origin: 'Nicaragua' },
      aspects: { moment: 'Evening, close friends, patio', flavour: 'cedar, Cocoa' },
      lines: 'Slow and even.\nA long finish.\n\n',
      ratings: { draw: 4, overall: 5 },
    }), stamp)
    expect(built.ok, JSON.stringify(built)).toBe(true)
    if (!built.ok) return
    expect(built.name).toBe('Ana')
    expect(built.title).toBe('Padrón 1964 Anniversary Torpedo')
    const read = await parseJournalPost(built.content)
    expect(read.ok).toBe(true)
    if (!read.ok) return
    expect(read.sig).toBe(built.sig)
    expect(read.said.cigar).toEqual({ brand: 'Padrón', line: '1964 Anniversary', vitola: 'Torpedo', origin: 'Nicaragua' })
    expect(read.said.words?.text).toBe('Slow and even.\nA long finish.')
    // A starter answer is kept as its id; the moment's three are the moment list's.
    expect(read.said.aspects?.['moment']).toEqual(['evening', 'close-friends', 'patio'])
    expect(read.said.aspects?.['flavour']?.length).toBe(2)
    expect(read.said.ratings).toEqual({ draw: 4, overall: 5 })
    expect(read.said.when).toBe(WHEN)
    const record = await makeCigarRecord({ brand: 'Padrón', line: '1964 Anniversary', vitola: 'Torpedo', origin: 'Nicaragua' })
    expect(record.ok && built.cigar === record.sig && read.journal.cigar === record.sig).toBe(true)
  })

  it('is the same row the room would write (CT4): the member title and content resolve to one row', async () => {
    const built = await journalPostEntry(form, fields({ cigar: { brand: 'Arturo Fuente' }, ratings: { overall: 3 } }), stamp)
    expect(built.ok).toBe(true)
    if (!built.ok) return
    const row = await journalRowOfPost({ title: built.title, content: built.content })
    expect(row.ok).toBe(true)
    if (row.ok) expect(row.row.journal).toBe(built.sig)
  })

  it('leaves out what was not said: an empty aspect, an unmarked rating, a blank line, a part not on the surface', async () => {
    const draft = journalPostDraft(form, fields({ aspects: { moment: ' , ', pairing: 'Rum' }, ratings: { draw: 0, burn: 6 }, lines: '   ' }), WHEN, SALT)
    expect(draft).toEqual({ when: WHEN, aspects: { pairing: ['Rum'] }, salt: SALT })
    // A word the form does not offer is not posted, whatever the page handed in.
    expect(journalPostDraft(form, fields({ aspects: { vitola: 'Robusto' } }), WHEN, SALT).aspects).toBeUndefined()
  })

  it('splits answers at commas, keeps each once by its identity, and keeps a starter value as its id', () => {
    expect(storedAnswers('moment', 'Golden hour, golden-hour,  Late   night ')).toEqual(['golden-hour', 'late-night'])
    expect(storedAnswers('pairing', 'Añejo rum, añejo RUM')).toEqual(['Añejo rum'])
    expect(storedAnswers('moment', 'Evening、Patio')).toEqual(['evening', 'patio'])
  })

  it('keeps a starter value written as its label in the reader\'s language as its id, never as the label (CT6)', async () => {
    await inSpanish(() => {
      expect(storedAnswers('moment', 'Anochecer, azotea, Golden hour')).toEqual(['evening', 'rooftop', 'golden-hour'])
      expect(starterIdOf('moment', 'ANOCHECER')).toBe('evening')
      expect(starterIdOf('moment', 'Under the stars')).toBe('')
      expect(storedAnswers('pairing', 'Ron')).toEqual(['Ron'])
    })
    // In English the Spanish label is someone's own words.
    expect(storedAnswers('moment', 'Anochecer')).toEqual(['Anochecer'])
  })

  it('refuses in words, naming the part: no name, no part, a cigar with no brand, nothing filled in', async () => {
    expect(await journalPostEntry(form, fields({ name: ' ', lines: 'x' }), stamp)).toMatchObject({ ok: false, at: 'name' })
    expect(await journalPostEntry(form, fields({ name: 'x'.repeat(ENTRY_LIMITS.name + 1), lines: 'x' }), stamp)).toMatchObject({ ok: false, at: 'name' })
    expect(await journalPostEntry(form, fields(), stamp)).toMatchObject({ ok: false, at: 'parts' })
    expect(await journalPostEntry(form, fields({ cigar: { line: 'Maduro' } }), stamp)).toMatchObject({ ok: false, at: 'cigar' })
    expect(await journalPostEntry(form, fields({ aspects: { moment: '' }, lines: '' }), stamp)).toMatchObject({ ok: false, at: 'parts' })
    const symbols = await journalPostEntry(form, fields({ cigar: { brand: '!!!' } }), stamp)
    expect(symbols).toMatchObject({ ok: false, at: 'cigar' })
    if (!symbols.ok) expect(symbols.reason.length).toBeGreaterThan(10)
  })

  it('refuses a post over one member: the reader\'s own size rule, said in words', async () => {
    const built = await journalPostEntry(form, fields({ lines: 'word '.repeat(900).trim() }), stamp)
    expect(built.ok).toBe(false)
  })

  it('titles a post by its cigar, clipped to one host line, or "A smoke"', () => {
    expect(journalPostTitle({})).toBe('A smoke')
    expect(journalPostTitle({ cigar: { brand: 'Davidoff', wrapper: 'Connecticut' } })).toBe('Davidoff')
    const long = journalPostTitle({ cigar: { brand: 'B'.repeat(70), line: 'L'.repeat(70) } })
    expect([...long].length).toBe(ENTRY_LIMITS.title)
    expect(long.endsWith('…')).toBe(true)
  })

  it('knows the typed cigar by its record signature (CT5), however it is spelled', async () => {
    const a = await typedCigarSig({ cigar: { brand: 'Padrón', vitola: 'Petit Corona' } })
    const b = await typedCigarSig({ cigar: { brand: 'padrón', vitola: 'petit-corona' } })
    expect(a).toMatch(/^[0-9a-f]{64}$/)
    expect(b).toBe(a)
    expect(await typedCigarSig({ cigar: { line: 'No brand' } })).toBe('')
  })
})

describe('the room left in one post', () => {
  it('says nothing until near, then says near, then over', () => {
    expect(journalPostMeasure(3000, 3500).tone).toBe('quiet')
    expect(journalPostMeasure(Math.floor(3500 * NEAR_SHARE), 3500).tone).toBe('near')
    expect(journalPostMeasure(1, 3500)).toEqual({ tone: 'near', share: 0.01 })
    expect(journalPostMeasure(-35, 3500)).toEqual({ tone: 'over', share: 0.01 })
  })

  it('measures the draft the way the host counts a member: a full lines part runs the room out', () => {
    const page = 'c'.repeat(64)
    const pool = 'd'.repeat(64)
    const whole = entryRoomLeft({ pool, page, name: '', title: '', content: '' })
    const small = journalPostContent(journalPostDraft(form, fields({ lines: 'Short.' }), WHEN, SALT))
    expect(journalPostMeasure(entryRoomLeft({ pool, page, name: 'Ana', title: 'A smoke', content: small }), whole).tone).toBe('quiet')
    const big = journalPostContent(journalPostDraft(form, fields({ lines: 'y'.repeat(3500) }), WHEN, SALT))
    expect(journalPostMeasure(entryRoomLeft({ pool, page, name: 'Ana', title: 'A smoke', content: big }), whole).tone).toBe('over')
  })
})

describe('changes and the host\'s words', () => {
  it('spends one of 8 per post, change and take-back, and keeps the last for taking back', () => {
    expect(journalPostChanges(0, 'none')).toEqual({ left: JOURNAL_POST_CHANGES, post: true, takeBack: false })
    expect(journalPostChanges(6, 'posted')).toEqual({ left: 2, post: true, takeBack: true })
    expect(journalPostChanges(7, 'posted')).toEqual({ left: 1, post: false, takeBack: true })
    expect(journalPostChanges(8, 'posted')).toEqual({ left: 0, post: false, takeBack: false })
  })

  it('says the host\'s refusal in the page\'s words, and an unknown one in the host\'s own', () => {
    expect(journalPostHostRefusal('this one is closed')).toBe('This one is closed, so your smoke was not posted.')
    expect(journalPostHostRefusal('this key has posted its 8 here')).toBe('You have used all 8 changes here.')
    expect(journalPostHostRefusal('an entry is at most 4096 bytes')).toBe('Your smoke is too long for this host.')
    expect(journalPostHostRefusal('something new')).toBe('The host did not take your smoke. It said: something new')
    expect(journalPostHostRefusal('')).toBe('')
  })
})

describe('the room read back', () => {
  const row = async (member: string, signer: string, at: number, over: Partial<JournalPostFields>): Promise<EntryRow> => {
    const built = await journalPostEntry(form, fields(over), { when: at, salt: SALT })
    if (!built.ok) throw new Error(built.reason)
    return { signer, label: over.name ?? 'Ana', title: built.title, page: 'e'.repeat(64), at, content: built.content, member, bytes: new Uint8Array() }
  }
  const NOW = WHEN + 100

  it('reads the pool\'s posts newest first, however old (the pool is the evening), the same cigar by its record, and the choices used, joined by the fold', async () => {
    const rows = [
      await row('1'.repeat(64), 'k1', NOW - 60, { name: 'Ana', cigar: { brand: 'Padrón', vitola: 'Petit Corona' }, aspects: { moment: 'Evening, Patio' } }),
      await row('2'.repeat(64), 'k2', NOW - 30, { name: 'Ben', cigar: { brand: 'padrón', vitola: 'petit-corona' }, aspects: { moment: 'evening', pairing: 'Rum' } }),
      await row('3'.repeat(64), 'k3', NOW - 13 * 3600, { name: 'Cleo', cigar: { brand: 'Cohiba' }, aspects: { moment: 'Morning' } }),
      { signer: 'k4', label: 'Dee', title: 'x', page: 'e'.repeat(64), at: NOW, content: '{"not":"an entry"}', member: '4'.repeat(64), bytes: new Uint8Array() },
    ]
    const { posts, unread } = await readRoomPosts(rows)
    expect(posts).toHaveLength(3)
    expect(unread).toBe(1)
    const tonight = roomTonight(posts)
    expect(tonight.map(post => post.label)).toEqual(['Ben', 'Ana', 'Cleo'])
    const sig = await typedCigarSig({ cigar: { brand: 'PADRÓN', vitola: 'Petit corona' } })
    expect(roomSameCigar(tonight, sig).map(post => post.label)).toEqual(['Ben', 'Ana'])
    expect(roomSameCigar(tonight, '')).toEqual([])
    const chosen = roomChoices(tonight, form.aspects)
    expect(chosen.map(one => one.word)).toEqual(['moment', 'pairing'])
    expect(chosen[0]!.values.map(value => [value.label, value.count])).toEqual([['Evening', 2], ['Morning', 1], ['Patio', 1]])
    expect(chosen[1]!.values.map(value => [value.label, value.count])).toEqual([['Rum', 1]])
  })
})

describe('the room read back in another language', () => {
  it('reads a burn and the stop it stood at by their words, and typed words as typed', () => {
    const hold = globalThis as { ioc?: unknown }, before = hold.ioc
    const said: Record<string, string> = { 'journal.choice.burn.canoed': 'Canoed', 'journal.choice.burn.a-long-run': 'A long run' }
    hold.ioc = { get: (key: string) => key === I18N_IOC_KEY ? { t: (asked: string) => said[asked] ?? asked } : undefined }
    try { expect(['canoed', 'a-long-run', 'sideways', 'Went Out twice'].map(one => answerLabel('burn', one))).toEqual(['Canoed', 'A long run', 'sideways', 'Went Out twice']) } finally { hold.ioc = before }
  })

  it('joins an answer posted as a Spanish label with the same value posted by its id, and reads both in the reader\'s words', async () => {
    const rows = await inSpanish(async () => {
      const one = await journalPostEntry(form, fields({ name: 'Ana', aspects: { moment: 'Anochecer' } }), { when: WHEN, salt: SALT })
      if (!one.ok) throw new Error(one.reason)
      return [{ signer: 'k1', label: 'Ana', title: one.title, page: 'e'.repeat(64), at: WHEN, content: one.content, member: '5'.repeat(64), bytes: new Uint8Array() }]
    })
    const english = await journalPostEntry(form, fields({ name: 'Ben', aspects: { moment: 'Evening' } }), { when: WHEN + 1, salt: SALT })
    if (!english.ok) throw new Error(english.reason)
    rows.push({ signer: 'k2', label: 'Ben', title: english.title, page: 'e'.repeat(64), at: WHEN + 1, content: english.content, member: '6'.repeat(64), bytes: new Uint8Array() })
    const { posts } = await readRoomPosts(rows)
    // The Spanish phone posted the id, so the English reader reads its own word.
    expect(posts.map(post => post.aspects['moment'])).toEqual([['evening'], ['evening']])
    expect(roomChoices(posts, ['moment'])[0]!.values.map(value => [value.stored, value.label, value.count])).toEqual([['evening', 'Evening', 2]])
    const spanish = await inSpanish(() => roomChoices(posts, ['moment']))
    expect(spanish[0]!.values.map(value => [value.label, value.count])).toEqual([['Anochecer', 2]])
  })

  it('joins an older post that kept the label as text with the id, for a reader of that language', async () => {
    const rows: EntryRow[] = []
    const posted = await journalPostEntry(form, fields({ aspects: { moment: 'Evening' } }), stamp)
    if (!posted.ok) throw new Error(posted.reason)
    rows.push({ signer: 'k1', label: 'Ana', title: posted.title, page: 'e'.repeat(64), at: WHEN, content: posted.content, member: '7'.repeat(64), bytes: new Uint8Array() })
    // An older page kept the Spanish word as typed.
    const old = await journalPostEntry(form, fields({ aspects: { moment: 'Anochecer' } }), { when: WHEN + 2, salt: SALT })
    if (!old.ok) throw new Error(old.reason)
    rows.push({ signer: 'k2', label: 'Ben', title: old.title, page: 'e'.repeat(64), at: WHEN + 2, content: old.content, member: '8'.repeat(64), bytes: new Uint8Array() })
    const { posts } = await readRoomPosts(rows)
    expect(posts[1]!.aspects['moment']).toEqual(['Anochecer'])
    const spanish = await inSpanish(() => roomChoices(posts, ['moment']))
    expect(spanish[0]!.values.map(value => [value.stored, value.label, value.count])).toEqual([['evening', 'Anochecer', 2]])
  })
})

describe('the page\'s words', () => {
  it('are journal keys in all 14 locales, each with the same keys and placeholders as English, translated', async () => {
    const words = (await import('./words/words.json')).default as Record<string, Record<string, string>>
    const locales = ['en', 'ar', 'de', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'pt', 'ru', 'tr', 'zh']
    expect(Object.keys(words).sort()).toEqual([...locales].sort())
    const en = words['en']!
    const holes = (text: string): string => [...text.matchAll(/\{([a-z]+)\}/g)].map(match => match[1]).sort().join()
    for (const key of Object.keys(en)) expect(key).toMatch(/^journal(?:\.[A-Za-z0-9-]+)+$/)
    for (const locale of locales.slice(1)) {
      const one = words[locale]!
      expect(Object.keys(one), locale).toEqual(Object.keys(en))
      for (const key of Object.keys(en)) expect(holes(one[key]!), `${locale} ${key}`).toBe(holes(en[key]!))
      const same = Object.keys(en).filter(key => one[key] === en[key] && /[a-z]{4}/.test(en[key]!.replace(/\{[a-z]+\}/g, '')))
      expect(same.length, `${locale} left in English: ${same.join(', ')}`).toBeLessThanOrEqual(4)
    }
  })
})
