import { afterEach, describe, expect, it } from 'vitest'
import { pagesQuestion, pagesVoice, pagesWord } from './pages-words.js'

let off: (() => void) | null = null
afterEach(() => { off?.(); off = null })

describe('another app on the same pages', () => {
  it('says the journal\'s own words until an app speaks for them, and again once it has left', () => {
    const own = pagesWord('invite')
    off = pagesVoice(key => key === 'journal.pages.invite' ? 'Start with your name.' : undefined)
    expect(pagesWord('invite')).toBe('Start with your name.')
    expect(pagesWord('chat')).toBe('Chat')
    off()
    expect(pagesWord('invite')).toBe(own)
  })

  it('asks the app what the chat asks about a part, by the part\'s name', () => {
    off = pagesVoice((key, params) => key === 'journal.pages.question.memory' ? `Tell me (${params?.['part']})` : undefined)
    expect(pagesQuestion('memory', 'Memory')).toBe('Tell me (Memory)')
    expect(pagesQuestion('other', 'Other')).toBe('Other?')
  })

  it('is not taken down by an earlier app leaving, and a voice that throws says nothing', () => {
    const first = pagesVoice(() => 'first')
    off = pagesVoice(() => { throw new Error('no') })
    first()
    expect(pagesWord('chat')).toBe('Chat')
  })
})
