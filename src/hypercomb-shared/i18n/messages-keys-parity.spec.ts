import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { MESSAGE_WORDS } from '../../hypercomb-essentials/src/messages/message-words.js'

// PRIVATE MESSAGES ARE READ IN EVERY LANGUAGE.
//
// Every word they say (messages/message-words.ts) is in the English catalog
// exactly as the code says it where no catalog answers, and in every other
// catalog with every placeholder intact.

const DIR = __dirname
const KEYS = Object.keys(MESSAGE_WORDS) as (keyof typeof MESSAGE_WORDS)[]
const placeholders = (text: string): string[] => [...new Set(text.match(/\{[A-Za-z0-9_]+\}/g) ?? [])].sort()
const catalogs = readdirSync(DIR).filter(file => file.endsWith('.json'))
const read = (file: string): Record<string, string> => JSON.parse(readFileSync(join(DIR, file), 'utf8')) as Record<string, string>

describe('private messages: catalog parity', () => {
  it('finds every catalog, and the English says what the code says, no more and no less', () => {
    expect(catalogs.length).toBeGreaterThanOrEqual(14)
    const en = read('en.json')
    expect(KEYS.filter(key => en[key] !== MESSAGE_WORDS[key])).toEqual([])
    expect(Object.keys(en).filter(key => /^(messages\.|view\.messages|slash\.messages$)/.test(key) && !(key in MESSAGE_WORDS))).toEqual([])
  })

  for (const file of catalogs) {
    it(`${file} carries every word, placeholders intact`, () => {
      const json = read(file)
      expect(KEYS.filter(key => typeof json[key] !== 'string' || !json[key]!.trim())).toEqual([])
      expect(KEYS.filter(key => placeholders(json[key]!).join() !== placeholders(MESSAGE_WORDS[key]).join())).toEqual([])
    })
  }
})
