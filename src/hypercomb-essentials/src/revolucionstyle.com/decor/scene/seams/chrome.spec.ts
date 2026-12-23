// revolucionstyle.com/decor/scene/seams/chrome.spec.ts
//
// ONE HEADER, AND A TILE NAMED IN WORDS (W2-CT; plan 7.7; MS1.15). Where the
// stage on the surface paints a header, the page's heading keeps its place
// for the layout but is clipped out of sight and out of the reading order,
// the painted header is handed the tile's title (an entry's cigar and day),
// and its own words are mirrored for assistive tools, again when the
// language changes. Where nothing paints one, the page's heading is seen.
// An entry is headed by what its name holds, never by its suffix; the
// painted header is always handed an entry's day on its own line, and the
// cigar its made title holds rather than that title with the day in it; a
// title handed in one language is taken back in one the tile has none in.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HEADER_MIRROR_CLASS } from '../../artifacts/header/header-mirror.js'
import type { DecorProps, DecorRole, DecorSpoken } from '../../kit/decor.js'
import { standOn, leaveFrom, type StageSpeaking } from '../../stage/stage-on.js'
import { sceneChrome } from './chrome.js'

/** The tiles' titles, by name and language, and the language the hive
 *  speaks: the decoration index as the chrome reads it. */
const titles = vi.hoisted(() => ({ locale: 'en', of: new Map<string, Record<string, string>>() }))
vi.mock('../../../../commands/decoration-kind-index.js', () => ({
  activeTitleLocale: () => titles.locale,
  titleForLabel: (label: string, locale: string = titles.locale) => titles.of.get(label)?.[locale] ?? '',
}))

/** A stage that paints a header (or none): what it was handed, and what it says. */
function stageWith(roles: Record<string, DecorRole>) {
  const handed: { name: string; props: DecorProps }[] = []
  let shown: DecorProps = { title: '', when: 0 }
  const stage: StageSpeaking = {
    get names() { return Object.keys(roles) },
    role: name => roles[name] ?? null,
    spoken: (name): DecorSpoken | null => roles[name] === 'header'
      ? { title: String(shown['title'] || 'Cigar Journal'), date: shown['when'] ? 'a day' : undefined, datetime: shown['when'] ? '2026-12-11' : undefined }
      : null,
    set: (name, props) => { handed.push({ name, props }); shown = { ...shown, ...props } },
  }
  return { stage, handed }
}

const surface = (): HTMLElement => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  return host
}
const heading = (host: HTMLElement): HTMLElement => sceneChrome.header(host)!
const mirror = (host: HTMLElement): HTMLElement | null => host.querySelector(`:scope > .${HEADER_MIRROR_CLASS}`)

const ENTRY = 'padron-1964-2026-12-11-ac8483'
const DAY = new Date(2026, 11, 11, 12)
const medium = (locale: string): string => new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(DAY)

// The hive's services, as a shell holds them: none answers here.
beforeEach(() => { vi.stubGlobal('ioc', { get: () => undefined }) })

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.replaceChildren()
  document.documentElement.lang = ''
  vi.restoreAllMocks()
  titles.locale = 'en'
  titles.of.clear()
})

/** An entry's title as it is made (journal/entry/entry-create.ts
 *  `entryTitle`): the cigar and the day joined as the language joins two
 *  things, the time added where a sibling had the same. */
const madeTitle = (cigar: string, locale: string, timed = false): string => {
  const day = timed ? new Date(2026, 11, 11, 15, 4) : DAY
  const date = new Intl.DateTimeFormat(locale, timed ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' }).format(day)
  return cigar ? new Intl.ListFormat(locale, { style: 'short', type: 'unit' }).format([cigar, date]) : date
}

describe('what the painted header is handed', () => {
  const WHEN = Math.floor(DAY.getTime() / 1000)
  const handedFor = (title: Record<string, string> | null, name = ENTRY): DecorProps | undefined => {
    if (title) titles.of.set(name, title)
    const host = surface()
    const { stage, handed } = stageWith({ header: 'header' })
    sceneChrome.dress(host, ['journal', name], undefined, stage)
    titles.of.clear()
    return handed.at(-1)?.props
  }

  it('hands a titled entry what it is about and its day, the day on the header\'s own line, whatever title it has', () => {
    // The title it was made with: the cigar as written, and the day once.
    expect(handedFor({ en: madeTitle('Padrón 1964', 'en') })).toEqual({ title: 'Padrón 1964', when: WHEN })
    // Made beside a sibling of the same day, so with the time: the same.
    expect(handedFor({ en: madeTitle('Padrón 1964', 'en', true) })).toEqual({ title: 'Padrón 1964', when: WHEN })
    // The day alone (no cigar was chosen): the header's own name, with the day.
    expect(handedFor({ en: madeTitle('', 'en') }, '2026-12-11-ac8483')).toEqual({ title: '', when: WHEN })
    // A title the writer gave it, even one that ends like a day: theirs, with the day.
    expect(handedFor({ en: 'My birthday smoke' })).toEqual({ title: 'My birthday smoke', when: WHEN })
    expect(handedFor({ en: `Padrón 1964, ${medium('en')} was a fine day` })).toEqual({ title: `Padrón 1964, ${medium('en')} was a fine day`, when: WHEN })
    // No title in this language: the cigar its name holds, in the same shape.
    expect(handedFor(null)).toEqual({ title: 'padron 1964', when: WHEN })
    // In other languages, by their own formats.
    for (const locale of ['ja', 'de', 'ar', 'es']) {
      titles.locale = locale
      expect(handedFor({ [locale]: madeTitle('Padrón 1964', locale) }), locale).toEqual({ title: 'Padrón 1964', when: WHEN })
      expect(handedFor({ [locale]: madeTitle('Padrón 1964', locale, true) }), `${locale} timed`).toEqual({ title: 'Padrón 1964', when: WHEN })
    }
  })

  it('hands any other titled tile its title and no day', () => {
    expect(handedFor({ en: 'My Journal' }, 'cigar-journal')).toEqual({ title: 'My Journal', when: 0 })
  })

  it('takes a title back when the language changes to one the tile has none in, and hands it again on the way back', async () => {
    titles.of.set('my-journal', { en: 'My Journal' })
    const host = surface()
    const { stage, handed } = stageWith({ header: 'header' })
    document.documentElement.lang = 'en'
    sceneChrome.dress(host, ['my-journal'], undefined, stage)
    expect(handed.map(each => each.props)).toEqual([{ title: 'My Journal', when: 0 }])
    expect(mirror(host)?.querySelector('h1')?.textContent).toBe('My Journal')
    titles.locale = 'ja'
    document.documentElement.lang = 'ja'
    await new Promise(resolve => setTimeout(resolve, 0))
    // The header's own name, and the page's heading and its mirror with it.
    expect(handed.at(-1)?.props).toEqual({ title: '', when: 0 })
    expect(mirror(host)?.querySelector('h1')?.textContent).toBe('Cigar Journal')
    expect(heading(host).textContent).toBe('Cigar Journal')
    // Said once: another change with no title hands nothing more.
    document.documentElement.lang = 'ko'
    titles.locale = 'ko'
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(handed).toHaveLength(2)
    titles.locale = 'en'
    document.documentElement.lang = 'en'
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(handed.at(-1)?.props).toEqual({ title: 'My Journal', when: 0 })
  })
})

describe('a tile named in words', () => {
  it('reads an entry\'s name as the cigar and the day, never the suffix, and any other name as it is', () => {
    const headed = (name: string): string => {
      const host = surface()
      sceneChrome.dress(host, [name], undefined, null)
      return heading(host).textContent ?? ''
    }
    expect(headed('padron-1964-2026-12-11-ac8483')).not.toMatch(/ac8483/)
    // Not an entry: no day that is one, or a suffix that is not one, is read as a name.
    expect(headed('cigar-journal')).toBe('cigar journal')
    expect(headed('padron-2026-02-30-ac8483')).toBe('padron 2026 02 30 ac8483')
    expect(headed('padron-2026-12-11-zzzzzz')).toBe('padron 2026 12 11 zzzzzz')
  })

  it('heads an entry by its cigar and its day, and one with no cigar by its day', () => {
    const host = surface()
    sceneChrome.dress(host, ['journal', ENTRY], undefined, null)
    const text = heading(host).textContent ?? ''
    expect(text).toContain('padron 1964')
    expect(text).toContain(medium('en'))
    expect(text).not.toMatch(/ac8483|2026 12 11/)
    const bare = surface()
    sceneChrome.dress(bare, ['2026-12-11-ac8483'], undefined, null)
    expect(heading(bare).textContent).toBe(medium('en'))
  })

  it('heads an artifact\'s own level in an entry by its entry, never by the artifact\'s tile word (MS3)', () => {
    const host = surface()
    sceneChrome.dress(host, ['cigar-journal', ENTRY, 'stamp'], undefined, null)
    const text = heading(host).textContent ?? ''
    expect(text).toContain('padron 1964')
    expect(text).toContain(medium('en'))
    expect(text).not.toMatch(/stamp/)
    // Not in an entry, a tile is headed by its own name, as before.
    const loose = surface()
    sceneChrome.dress(loose, ['cigar-journal', 'stamp'], undefined, null)
    expect(heading(loose).textContent).toBe('stamp')
  })
})

describe('one header', () => {
  it('shows the page\'s heading where nothing paints a header', () => {
    const host = surface()
    const { stage } = stageWith({ cigar: 'beside-header', scroll: 'surface' })
    sceneChrome.dress(host, ['my_cigar--journal'], undefined, stage)
    expect(heading(host).textContent).toBe('my cigar journal')
    expect(heading(host).style.getPropertyValue('clip-path')).toBe('')
    expect(heading(host).hasAttribute('aria-hidden')).toBe(false)
    expect(mirror(host)).toBeNull()
    // No stage at all: the same.
    const alone = surface()
    sceneChrome.dress(alone, ['a'], undefined, null)
    expect(heading(alone).style.getPropertyValue('clip-path')).toBe('')
  })

  it('hands the painted header an entry\'s cigar and day, keeps the heading only for its measure, and mirrors the painted words', () => {
    const host = surface()
    const { stage, handed } = stageWith({ header: 'header', cigar: 'beside-header' })
    sceneChrome.dress(host, ['journal', ENTRY], () => undefined, stage)
    expect(handed).toEqual([{ name: 'header', props: { title: 'padron 1964', when: Math.floor(DAY.getTime() / 1000) } }])
    const h1 = heading(host)
    // In its place and its size, out of sight and out of the reading order.
    expect(h1.style.getPropertyValue('clip-path')).toBe('inset(50%)')
    expect(h1.getAttribute('aria-hidden')).toBe('true')
    expect(h1.dataset['painted']).toBe('header')
    expect(h1.isConnected).toBe(true)
    // Measured by the words painted, and those words read from the mirror, first.
    expect(h1.textContent).toBe('padron 1964')
    expect(mirror(host)).toBe(host.firstElementChild)
    expect(mirror(host)?.querySelector('h1')?.textContent).toBe('padron 1964')
    expect(mirror(host)?.querySelector('time')?.dateTime).toBe('2026-12-11')
    // Exactly one heading is read: the mirror's.
    const read = [...host.querySelectorAll('h1')].filter(one => !one.closest('[aria-hidden="true"]'))
    expect(read).toHaveLength(1)
    expect(read[0]!.parentElement).toBe(mirror(host))
  })

  it('hands a plain tile\'s header nothing, so it keeps its own words', () => {
    const host = surface()
    const { stage, handed } = stageWith({ header: 'header' })
    sceneChrome.dress(host, ['cigar-journal'], undefined, stage)
    expect(handed).toEqual([])
    expect(heading(host).textContent).toBe('Cigar Journal')
    expect(mirror(host)?.querySelector('h1')?.textContent).toBe('Cigar Journal')
  })

  it('finds the stage standing on the surface when none is given, and says it again when the language changes', async () => {
    const host = surface()
    const { stage, handed } = stageWith({ header: 'header' })
    standOn(host, stage)
    sceneChrome.dress(host, [ENTRY])
    expect(handed).toHaveLength(1)
    document.documentElement.lang = 'ja'
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(handed).toHaveLength(2)
    expect(mirror(host)).not.toBeNull()
    // Dressed again: the old listener goes, one is heard per change.
    leaveFrom(host, stage)
    sceneChrome.dress(host, [ENTRY])
    expect(mirror(host)).toBeNull()
    document.documentElement.lang = 'fr'
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(handed).toHaveLength(2)
  })

  it('takes the mirror away and shows the heading when the header goes', () => {
    const host = surface()
    const painted = stageWith({ header: 'header' })
    sceneChrome.dress(host, [ENTRY], undefined, painted.stage)
    expect(mirror(host)).not.toBeNull()
    heading(host).remove()
    sceneChrome.dress(host, [ENTRY], undefined, stageWith({ cigar: 'beside-header' }).stage)
    expect(mirror(host)).toBeNull()
    expect(heading(host).style.getPropertyValue('clip-path')).toBe('')
  })
})
