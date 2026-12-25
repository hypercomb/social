import { describe, expect, it } from 'vitest'
import {
  isCelebrationMeaning, makeCelebration, makeCelebrationLook, makeCelebrationPage,
  makeCelebrationTemplate, newCelebrationId, newPageSalt, pageFits, pageLacks, pageTitle, parseCelebration, parseCelebrationLook,
  parseCelebrationPage, parseCelebrationSlot, parseCelebrationTemplate, promptFor, valueTyped,
  type CelebrationDocument, type CelebrationPage, type CelebrationTemplate,
} from './celebration-document.js'

const SIG = (letter: string): string => letter.repeat(64)
const utf8 = new TextEncoder()

const TEMPLATE: CelebrationTemplate = {
  meaning: 'life:memory', description: 'Share a memory', view: 'Memory book',
  fields: { signature: { text: true }, memory: { text: true } }, order: ['memory', 'signature'],
  prompts: { memory: 'A moment with {name}?', signature: 'Sign it' },
}
const DOC: CelebrationDocument = { id: 'a'.repeat(32), title: 'Ada Marsh', words: '1931 to 2026\nA gardener.', templates: [SIG('1')] }
const PAGE: CelebrationPage = { of: DOC.id, meaning: 'life:memory', values: { signature: 'Tom', memory: 'She taught me to graft apple trees.' }, when: 1_800_000_000, salt: 'b'.repeat(16) }

describe('the four documents of a celebration', () => {
  it('each reads back from its own bytes under its own name', async () => {
    const template = await makeCelebrationTemplate(TEMPLATE)
    const doc = await makeCelebration(DOC)
    const page = await makeCelebrationPage(PAGE)
    const look = await makeCelebrationLook({ name: 'Evening', colours: { plate: '#180f09', inkLoud: '#f0e2b8' } })
    if (!template.ok || !doc.ok || !page.ok || !look.ok) throw new Error('one was refused')
    expect(await parseCelebrationTemplate(template.bytes, template.sig)).toMatchObject({ ok: true, template: TEMPLATE })
    expect(await parseCelebration(doc.bytes, doc.sig)).toMatchObject({ ok: true, celebration: DOC })
    expect(await parseCelebrationPage(page.bytes, page.sig)).toMatchObject({ ok: true, page: PAGE })
    expect(await parseCelebrationLook(look.bytes, look.sig)).toMatchObject({ ok: true, look: { colours: { plate: '#180f09' } } })
  })

  it('is one spelling: the same page, written with its fields in any order, is the same signature', async () => {
    const one = await makeCelebrationPage(PAGE)
    const other = await makeCelebrationPage({ salt: PAGE.salt, when: PAGE.when, values: { memory: PAGE.values['memory']!, signature: 'Tom' }, meaning: PAGE.meaning, of: PAGE.of })
    expect(one.ok && other.ok && one.sig === other.sig).toBe(true)
  })

  it('says what it is by its first key, and a slot is read by what its bytes say', async () => {
    const doc = await makeCelebration(DOC), page = await makeCelebrationPage(PAGE)
    if (!doc.ok || !page.ok) throw new Error('refused')
    expect(new TextDecoder().decode(doc.bytes).startsWith('{"celebration":1,')).toBe(true)
    expect(new TextDecoder().decode(page.bytes).startsWith('{"celebration:page":1,')).toBe(true)
    expect(await parseCelebrationSlot(doc.bytes)).toHaveProperty('celebration')
    expect(await parseCelebrationSlot(page.bytes)).toHaveProperty('page')
    expect(await parseCelebrationSlot(utf8.encode('{"recipe":1}'))).toMatchObject({ ok: false })
  })

  it('refuses bytes that are not its own spelling, not its own name, or say more than the format does', async () => {
    const page = await makeCelebrationPage(PAGE)
    if (!page.ok) throw new Error('refused')
    const text = new TextDecoder().decode(page.bytes)
    const refusal = async (bytes: string, sig?: string): Promise<string> => {
      const read = await parseCelebrationPage(utf8.encode(bytes), sig)
      return read.ok ? 'ok' : read.refusal.code
    }
    expect(await refusal(text, SIG('f'))).toBe('signature')
    expect(await refusal(` ${text}`)).toBe('spelling')
    expect(await refusal(text.replace('"when"', '"extra":1,"when"'))).toBe('unknownField')
    expect(await refusal(text.replace(PAGE.of, 'not an id'))).toBe('id')
    expect(await refusal(text.replace('"life:memory"', '"Life Memory"'))).toBe('meaning')
    expect(await refusal('not json')).toBe('unreadable')
    expect(await refusal('[]')).toBe('notPage')
  })

  it('refuses a page too large to wait on a list, and text that turns the reading direction around', async () => {
    const long = await makeCelebrationPage({ ...PAGE, values: { a: 'x'.repeat(2000), b: 'x'.repeat(2000), c: 'x'.repeat(200) } })
    expect(long).toMatchObject({ ok: false, refusal: { code: 'tooLarge' } })
    expect(await makeCelebrationPage({ ...PAGE, values: { memory: 'safe\u202egnp.exe' } })).toMatchObject({ ok: false, refusal: { code: 'value' } })
    expect(await makeCelebration({ ...DOC, title: 'Two\nlines' })).toMatchObject({ ok: false, refusal: { code: 'text', field: 'title' } })
  })

  it('names nobody who keeps it: the family is whoever, among the hosts followed, offers this id', async () => {
    const made = await makeCelebration(DOC)
    if (!made.ok) throw new Error('unmade')
    const naming = utf8.encode(JSON.stringify({ ...JSON.parse(new TextDecoder().decode(made.bytes)), hosts: ['marsh.example'] }))
    expect(await parseCelebration(naming)).toMatchObject({ ok: false, refusal: { code: 'unknownField' } })
  })

  it('refuses a celebration that takes nothing, or names what is no signature', async () => {
    expect(await makeCelebration({ ...DOC, templates: [] })).toMatchObject({ ok: false, refusal: { code: 'templates' } })
    expect(await makeCelebration({ ...DOC, picture: 'no' })).toMatchObject({ ok: false, refusal: { code: 'signature', field: 'picture' } })
  })

  it('takes a look that is colours by name and nothing else: a look is data, never code', async () => {
    const look = { name: 'Mine', colours: { plate: '#ffffff', inkLoud: '#000000' } }
    expect(await makeCelebrationLook(look)).toMatchObject({ ok: true })
    expect(await makeCelebrationLook({ name: 'Plain', colours: {} })).toMatchObject({ ok: true })
    expect(await makeCelebrationLook({ ...look, colours: { plate: 'url(x)' } })).toMatchObject({ ok: false, refusal: { code: 'colour', field: 'plate' } })
    expect(await makeCelebrationLook({ ...look, colours: { plate: '#FFF' } })).toMatchObject({ ok: false })
    expect(await makeCelebrationLook({ ...look, colours: { 'not a name': '#ffffff' } })).toMatchObject({ ok: false, refusal: { code: 'colour' } })
    expect(await parseCelebrationLook(utf8.encode(JSON.stringify({ 'celebration:look': 1, ...look, css: 'body{}' })))).toMatchObject({ ok: false, refusal: { code: 'unknownField' } })
  })

  it('spells a look the same whatever order its colours were given in', async () => {
    const one = await makeCelebrationLook({ name: 'Mine', colours: { plate: '#ffffff', inkLoud: '#000000' } })
    const other = await makeCelebrationLook({ name: 'Mine', colours: { inkLoud: '#000000', plate: '#ffffff' } })
    expect(one.ok && other.ok && one.sig === other.sig).toBe(true)
  })

  it('refuses a template whose order is not its fields', async () => {
    expect(await makeCelebrationTemplate({ ...TEMPLATE, order: ['memory'] })).toMatchObject({ ok: false, refusal: { code: 'order' } })
    expect(await makeCelebrationTemplate({ ...TEMPLATE, prompts: { other: 'x' } })).toMatchObject({ ok: false, refusal: { code: 'prompts' } })
    expect(await makeCelebrationTemplate({ ...TEMPLATE, fields: { memory: { choices: [] } }, order: ['memory'] })).toMatchObject({ ok: false, refusal: { code: 'field' } })
  })
})

describe('a page against its template', () => {
  it('fits only with every field, each as the field says, and no other', () => {
    expect(pageFits(PAGE, TEMPLATE)).toBe(true)
    expect(pageFits({ ...PAGE, values: { memory: 'x' } }, TEMPLATE)).toBe(false)
    expect(pageFits({ ...PAGE, values: { ...PAGE.values, extra: 'x' } }, TEMPLATE)).toBe(false)
    expect(pageFits({ ...PAGE, meaning: 'life:condolence' }, TEMPLATE)).toBe(false)
    expect(pageLacks({ memory: 'x' }, TEMPLATE)).toEqual(['signature'])
  })

  it('takes a typed answer as the field takes it', () => {
    expect(valueTyped({ text: true }, '  two\r\nlines  ')).toBe('two\nlines')
    expect(valueTyped({ text: true }, '   ')).toBeUndefined()
    expect(valueTyped({ min: 1, max: 5 }, '4')).toBe(4)
    expect(valueTyped({ min: 1, max: 5 }, '6')).toBeUndefined()
    expect(valueTyped({ min: 1, max: 5 }, '4.5')).toBeUndefined()
    expect(valueTyped({ choices: ['Family', 'Friend'] }, 'friend')).toBe('Friend')
    expect(valueTyped({ choices: ['Family', 'Friend'] }, 'Stranger')).toBeUndefined()
    expect(valueTyped({ colour: true }, '#AABBCC')).toBe('#aabbcc')
  })

  it('is titled by its first words, on one line', () => {
    expect(pageTitle(PAGE, TEMPLATE)).toBe('She taught me to graft apple trees.')
    expect(pageTitle({ values: { memory: `${'word '.repeat(30)}` } }, TEMPLATE, 20)).toHaveLength(20)
    expect(promptFor('A moment with {name}?', 'Ada')).toBe('A moment with Ada?')
  })
})

describe('small rules', () => {
  it('a meaning is family:name', () => {
    expect(isCelebrationMeaning('life:memory')).toBe(true)
    for (const no of ['life', 'life:memory:more', 'Life:memory', ':memory', 'life:']) expect(isCelebrationMeaning(no)).toBe(false)
  })

  it('draws an id and a salt of the right shape, never the same twice', () => {
    expect(newCelebrationId()).toMatch(/^[0-9a-f]{32}$/)
    expect(newPageSalt()).toMatch(/^[0-9a-f]{16}$/)
    expect(newCelebrationId()).not.toBe(newCelebrationId())
  })
})
