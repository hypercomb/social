// revolucionstyle.com/journal/offer/journal-form.spec.ts
//
// WHAT A PHONE IS ASKED TO FILL, AND THE CHECK A PHONE MAKES (W1-08). The
// form is one strict document under one signature; the default one is the
// data file's words, spelled; the leader is offered it by its own bytes. The
// phone's meaning check is recipe's twin: a code for another meaning is
// refused before any form is drawn, and a form that does not read by its own
// bytes is refused too. The directory's words are in all fourteen locales.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { SignatureService } from '@hypercomb/core'
import { RECIPE_ENTRY_MEANING } from '../../../recipe/recipe-entries.js'
import { JOURNAL_ENTRY_MEANING } from '../entry/journal-row.js'
import DEFAULT_FORM from './post-form.json'
import {
  JOURNAL_FORM_LIMITS,
  defaultJournalForm,
  journalFormBytes,
  journalFormTemplates,
  journalPostForm,
  journalPostRefusalWords,
  makeJournalForm,
  parseJournalForm,
  takesJournalPosts,
} from './journal-form.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const utf8 = new TextEncoder()
const sha = (bytes: Uint8Array): Promise<string> =>
  SignatureService.sign(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)

/** The recipe post bee's own check, as it stands at recipe/recipe-post.drone.ts (`record.meaning !== RECIPE_ENTRY_MEANING`). */
const recipeTakes = (record: { meaning?: unknown }): boolean => record.meaning === RECIPE_ENTRY_MEANING

describe('the journal form', () => {
  it('reads back what it spells, under the hash of its bytes', async () => {
    const made = await makeJournalForm({ aspects: ['moment', 'flavour'], ratings: ['overall'] })
    expect(made.ok).toBe(true)
    if (!made.ok) return
    expect(new TextDecoder().decode(made.bytes)).toBe('{"journal:form":1,"aspects":["moment","flavour"],"ratings":["overall"]}')
    expect(made.sig).toBe(await sha(made.bytes))
    const read = await parseJournalForm(made.bytes, made.sig)
    expect(read.ok && read.form).toEqual({ aspects: ['moment', 'flavour'], ratings: ['overall'], sig: made.sig })
  })

  it('refuses what the format does not say, and never mends', async () => {
    const cases: [unknown, string][] = [
      [{ 'journal:form': 2, aspects: [], ratings: [] }, 'version'],
      [{ 'journal:form': 1, aspects: [], ratings: [], extra: 1 }, 'field'],
      [{ 'journal:form': 1, ratings: [] }, 'field'],
      [{ 'journal:form': 1, aspects: ['Moment'], ratings: [] }, 'word'],
      [{ 'journal:form': 1, aspects: ['constructor'], ratings: [] }, 'word'],
      [{ 'journal:form': 1, aspects: ['moment', 'moment'], ratings: [] }, 'repeated'],
      [{ 'journal:form': 1, aspects: Array.from({ length: JOURNAL_FORM_LIMITS.aspects + 1 }, (_, at) => `w${at}`), ratings: [] }, 'count'],
    ]
    for (const [doc, refusal] of cases) {
      expect(await parseJournalForm(utf8.encode(JSON.stringify(doc)))).toEqual({ ok: false, refusal })
    }
    // Spelled any other way, the same words are not the same form.
    expect(await parseJournalForm(utf8.encode('{ "journal:form": 1, "aspects": [], "ratings": [] }'))).toEqual({ ok: false, refusal: 'spelling' })
    expect(await parseJournalForm(utf8.encode('[]'))).toEqual({ ok: false, refusal: 'json' })
    expect(await parseJournalForm(new Uint8Array(JOURNAL_FORM_LIMITS.bytes + 1))).toEqual({ ok: false, refusal: 'bytes' })
    const good = journalFormBytes({ aspects: [], ratings: [] })
    expect(await parseJournalForm(good, 'a'.repeat(64))).toEqual({ ok: false, refusal: 'signature' })
  })

  it('offers by default the words its data file lists, in that order', async () => {
    const made = await defaultJournalForm()
    expect(made.ok && made.form).toMatchObject({ aspects: DEFAULT_FORM.aspects, ratings: DEFAULT_FORM.ratings })
  })

  it('is offered to the leader by its own bytes, named in words', async () => {
    const [template, ...more] = await journalFormTemplates()
    expect(more).toEqual([])
    expect(template).toBeDefined()
    if (!template) return
    expect(template.sig).toBe(await sha(template.bytes))
    expect((await parseJournalForm(template.bytes, template.sig)).ok).toBe(true)
    // No language service in a spec: the directory's own English, never the key.
    expect(template.name).toBe('Cigar journal')
  })
})

describe('the phone\'s meaning check is recipe\'s twin', () => {
  it('takes a journal code and refuses every other meaning, as recipe refuses every meaning but its own', () => {
    expect(takesJournalPosts({ meaning: JOURNAL_ENTRY_MEANING })).toBe(true)
    expect(recipeTakes({ meaning: JOURNAL_ENTRY_MEANING })).toBe(false)
    expect(takesJournalPosts({ meaning: RECIPE_ENTRY_MEANING })).toBe(false)
    expect(recipeTakes({ meaning: RECIPE_ENTRY_MEANING })).toBe(true)
    for (const meaning of ['journal:entries', 'journal:setting', 'JOURNAL:ENTRY', '', undefined, 1]) {
      expect(takesJournalPosts({ meaning })).toBe(false)
    }
    expect(takesJournalPosts(null)).toBe(false)
  })

  it('draws the form only when the record is the journal\'s and its template reads by its own bytes', async () => {
    const made = await defaultJournalForm()
    if (!made.ok) throw new Error('form')
    expect(await journalPostForm({ meaning: JOURNAL_ENTRY_MEANING, template: made.sig }, made.bytes)).toEqual({ ok: true, form: made.form })
    expect(await journalPostForm({ meaning: RECIPE_ENTRY_MEANING, template: made.sig }, made.bytes)).toEqual({ ok: false, refusal: 'meaning' })
    expect(await journalPostForm({ meaning: JOURNAL_ENTRY_MEANING, template: made.sig }, null)).toEqual({ ok: false, refusal: 'form' })
    expect(await journalPostForm({ meaning: JOURNAL_ENTRY_MEANING, template: 'b'.repeat(64) }, made.bytes)).toEqual({ ok: false, refusal: 'form' })
    // A recipe template handed to a journal code is not a journal form.
    const other = utf8.encode('{"recipe:template":1}')
    expect(await journalPostForm({ meaning: JOURNAL_ENTRY_MEANING, template: await sha(other) }, other)).toEqual({ ok: false, refusal: 'form' })
  })

  it('says each refusal in words', () => {
    expect(journalPostRefusalWords('meaning')).toBe('This code is for something this page cannot take.')
    expect(journalPostRefusalWords('form')).toBe('This code asks for a form this page cannot fill in.')
  })
})

describe('the offer\'s words', () => {
  const fragment = JSON.parse(readFileSync(join(HERE, 'words', 'words.json'), 'utf8')) as Record<string, Record<string, string>>
  const locales = readdirSync(join(HERE, '../../../../../hypercomb-shared/i18n'))
    .filter(name => /^[a-z]{2}\.json$/.test(name)).map(name => name.slice(0, 2)).sort()
  const holes = (text: string): string[] => [...text.matchAll(/\{([A-Za-z0-9_]+)\}/g)].map(match => match[1]!).sort()

  it('are in every locale the shell ships, each with exactly the English keys and holes', () => {
    expect(locales).toHaveLength(14)
    expect(Object.keys(fragment).sort()).toEqual(locales)
    const english = fragment['en']!
    for (const locale of locales) {
      const words = fragment[locale]!
      expect(Object.keys(words).sort(), locale).toEqual(Object.keys(english).sort())
      for (const [key, text] of Object.entries(words)) {
        expect(key.startsWith('journal.offer.'), key).toBe(true)
        expect(text.trim().length, `${locale} ${key}`).toBeGreaterThan(0)
        expect(holes(text), `${locale} ${key}`).toEqual(holes(english[key]!))
        if (locale !== 'en' && key !== 'journal.offer.count.one') expect(text, `${locale} ${key} is English copied`).not.toBe(english[key])
      }
    }
  })
})
