import { describe, expect, it } from 'vitest'
import { moleculeKey } from '@hypercomb/core'
import { foldValue, isValueId, sameValue } from './cigar-words.js'

describe('foldValue', () => {
  it('makes "Petit Corona" and "petit-corona" one value', () => {
    expect(foldValue('Petit Corona')).toBe('petit-corona')
    expect(foldValue('petit-corona')).toBe('petit-corona')
    expect(sameValue('Petit Corona', 'petit-corona')).toBe(true)
  })

  it('folds case, spacing and punctuation, and nothing else', () => {
    // The last two: an en dash, and a no-break space.
    const one = ['Petit Corona', 'PETIT CORONA', '  petit   corona ', 'petit_corona', 'petit corona.', 'Petit–Corona', 'Petit Corona']
    for (const spelling of one) expect(foldValue(spelling)).toBe('petit-corona')
    // A different word stays a different value.
    expect(sameValue('Petit Corona', 'Corona')).toBe(false)
    expect(sameValue('Robusto', 'Robustos')).toBe(false)
  })

  it('keeps digits and letters of any script, so they stay values of their own', () => {
    expect(foldValue('Padrón 1964')).toBe('padrón-1964')
    expect(sameValue('Serie 1', 'Serie 2')).toBe(false)
    expect(foldValue('葉巻')).toBe('葉巻')
    // The same letters composed two ways are one value.
    expect(sameValue('Café', 'Café')).toBe(true)
  })

  it('folds case the same on every machine', () => {
    // toLocaleLowerCase would answer differently under a Turkish locale.
    expect(foldValue('TORPEDO I')).toBe('torpedo-i')
  })

  it('answers nothing for nothing, and nothing is no value', () => {
    expect(foldValue('')).toBe('')
    expect(foldValue('   ')).toBe('')
    expect(foldValue(undefined)).toBe('')
    expect(foldValue(null)).toBe('')
    expect(sameValue('', '')).toBe(false)
    expect(sameValue('  ', undefined)).toBe(false)
  })

  it('a value is text: anything else is nothing, never its printed form', () => {
    for (const not of [7, 0, 1964, true, false, {}, [], ['Robusto'], { toString: () => 'robusto' }, Symbol('x'), () => 'x']) {
      expect(foldValue(not)).toBe('')
      expect(sameValue(not, not)).toBe(false)
    }
    expect(sameValue(7, '7')).toBe(false)
    expect(sameValue('true', true)).toBe(false)
    expect(sameValue({}, 'object-object')).toBe(false)
    // The text of a number is a value like any other.
    expect(foldValue('1964')).toBe('1964')
  })

  it('keeps a value written only in symbols distinct', () => {
    expect(foldValue('★')).toBe('★')
    expect(sameValue('★', '★★')).toBe(false)
  })

  it('folding a fold changes nothing', () => {
    const written = [
      'Petit Corona', 'Padrón 1964', 'Café', '葉巻', '★', ' ★ ★ ', 'a.b', '-x-',
      'İnce', 'İnce', 'i̇nce', 'ILIK', 'ılık',
      'किम', 'काम', 'मीठा स्वाद', 'عَسَل', 'عسل', 'קָפֶה', 'ไม้ซีดาร์',
      '́a', 'a ́', 'e​́',
    ]
    for (const text of written) {
      const once = foldValue(text)
      expect(once.length).toBeGreaterThan(0)
      expect(foldValue(once)).toBe(once)
    }
  })
})

// The value fold is written in cigar-words.ts and is not core's `moleculeKey`.
// These cases are the whole of the difference, and why.
describe('the value fold and the address fold', () => {
  it('are the same answer for text that carries no combining mark', () => {
    for (const text of [
      'Petit Corona', 'petit-corona', 'Mild to medium', 'Colorado maduro', 'Padrón 1964', 'Café',
      'Serie V', 'N°2', 'Ring Gauge 52', '葉巻', 'Эспрессо', 'καφές', '★', '  ', '',
    ]) {
      expect(foldValue(text)).toBe(moleculeKey(text))
    }
  })

  it('Hindi: two words stay two values (the address fold makes them one)', () => {
    // The vowel signs are marks. The address fold cuts at them.
    expect(moleculeKey('किम')).toBe(moleculeKey('काम'))
    expect(sameValue('किम', 'काम')).toBe(false)
    expect(foldValue('किम')).toBe('किम')
    expect(foldValue('  मीठा   स्वाद ')).toBe('मीठा-स्वाद')
    expect(sameValue('मीठा स्वाद', 'मीठा-स्वाद')).toBe(true)
  })

  it('Arabic: a vowelled word is one word, not cut at its vowel marks', () => {
    expect(moleculeKey('عَسَل')).toBe('ع-س-ل')
    expect(foldValue('عَسَل')).toBe('عَسَل')
    expect(foldValue('قهوة عربية')).toBe('قهوة-عربية')
  })

  it('Turkish: a capital İ is the letter i, however it was written', () => {
    expect(foldValue('İnce')).toBe('ince')
    expect(sameValue('İnce', 'ince')).toBe(true)
    expect(sameValue('İNCE', 'INCE')).toBe(true)
    // Written as I and a combining dot, and as what lowercasing leaves behind.
    expect(sameValue('İnce', 'ince')).toBe(true)
    expect(sameValue('i̇nce', 'ince')).toBe(true)
    // The address fold is not its own fold here.
    expect(moleculeKey(moleculeKey('İnce'))).not.toBe(moleculeKey('İnce'))
  })
})

// Decided, not overlooked. Each of these could have gone the other way; this
// is the way it goes, and a change here is a change to what joins.
describe('what the fold leaves apart on purpose', () => {
  it('an accent is part of the word', () => {
    expect(sameValue('Padrón', 'Padron')).toBe(false)
    expect(sameValue('Café', 'Cafe')).toBe(false)
  })

  it('an Arabic word with its vowel marks and without are two values', () => {
    expect(sameValue('عَسَل', 'عسل')).toBe(false)
  })

  it('Turkish dotless ı is a letter of its own', () => {
    // An all-capitals ILIK lowercases to ilik on every machine, so it does
    // not meet ılık. Folding ı into i would merge words that differ.
    expect(foldValue('ILIK')).toBe('ilik')
    expect(sameValue('ILIK', 'ılık')).toBe(false)
  })
})

describe('isValueId', () => {
  it('holds for a machine name, which is already its own fold', () => {
    for (const id of ['petit-corona', 'robusto', 'black-pepper', 'mild-medium', '1964', 'serie-5', 'a']) {
      expect(isValueId(id)).toBe(true)
      expect(foldValue(id)).toBe(id)
      expect(moleculeKey(id)).toBe(id)
    }
  })

  it('refuses display text, loose hyphens and anything a catalog key cannot end in', () => {
    for (const not of ['Petit Corona', 'Robusto', 'petit corona', 'petit--corona', '-robusto', 'robusto-', 'a.b', 'a:b', 'a/b', 'a_b', '★', '.', '-', '', ' ', 'robusto\n']) {
      expect(isValueId(not)).toBe(false)
    }
    expect(isValueId(undefined)).toBe(false)
    expect(isValueId(7)).toBe(false)
  })

  it('refuses letters outside a to z: they are fine values and are not ids', () => {
    for (const not of ['café', 'padrón', '葉巻', 'किम', 'عسل', 'ınce']) {
      expect(isValueId(not)).toBe(false)
      expect(foldValue(not)).toBe(not)
    }
  })

  it('an id and the text that names it are one value', () => {
    expect(sameValue('petit-corona', 'Petit Corona')).toBe(true)
    expect(sameValue('black-pepper', 'Black Pepper')).toBe(true)
  })
})

describe('folding a fold changes nothing', () => {
  it('holds for every Latin, Greek and Cyrillic capital with any combining mark', () => {
    const capitals: string[] = ['\u0130']
    for (const [from, to] of [[0x41, 0x24f], [0x391, 0x42f]] as const) {
      for (let code = from; code <= to; code++) {
        const letter = String.fromCharCode(code)
        if (letter !== letter.toLowerCase()) capitals.push(letter)
      }
    }
    const marks = ['']
    for (let code = 0x300; code <= 0x36f; code++) marks.push(String.fromCharCode(code))
    const unsettled: string[] = []
    for (const capital of capitals) for (const mark of marks) for (const second of ['', '\u0301', '\u0307']) {
      const text = `${capital}${mark}${second}x`
      if (foldValue(foldValue(text)) !== foldValue(text)) unsettled.push(JSON.stringify(text))
    }
    expect(unsettled).toEqual([])
  })

  it('a capital with a mark below meets its composed lowercase', () => {
    expect(sameValue('H\u0331x', '\u1e96x')).toBe(true)
    expect(sameValue('J\u030cx', '\u01f0x')).toBe(true)
  })
})
