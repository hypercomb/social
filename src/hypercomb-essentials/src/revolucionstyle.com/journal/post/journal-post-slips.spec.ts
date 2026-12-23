// revolucionstyle.com/journal/post/journal-post-slips.spec.ts
//
// The phone's room slips are the entry's own card (W3-R12): each named in the
// one shape the wall names the same post by (its cigar and its day, in the
// reader's words), lying as the same row lies on the wall, laid as paper that
// is read and never handled on its own.

import { afterEach, describe, expect, it } from 'vitest'
import type { EntryRow } from '../../../pools/open-entries.js'
import { journalRowOfPost } from '../entry/journal-row.js'
import FORM from '../offer/post-form.json'
import { cigarLine } from '../wall/wall-read.js'
import { ENTRY_CARD_CSS, entryCardName, wallLie } from '../wall/wall-card.js'
import { journalWord } from '../words/journal-words.js'
import { forgetRoomPosts, journalPostEntry, readRoomPosts, type JournalPostFields } from './journal-post-entry.js'
import { JOURNAL_POST_STYLE_ID } from './journal-post-style.js'
import { journalPostPage, type RoomCard } from './journal-post-page.js'

const WHEN = Date.UTC(2026, 11, 18, 21, 30) / 1000
const form = { aspects: FORM.aspects, ratings: FORM.ratings }
const fields = (over: Partial<JournalPostFields> = {}): JournalPostFields => ({ name: 'Ana', aspects: {}, ...over })

afterEach(() => {
  forgetRoomPosts()
  document.body.replaceChildren()
  document.getElementById(JOURNAL_POST_STYLE_ID)?.remove()
})

/** A post as the room's pool hands it back. */
async function posted(over: Partial<JournalPostFields>): Promise<EntryRow> {
  const built = await journalPostEntry(form, fields(over), { when: WHEN, salt: 'a'.repeat(32) })
  if (!built.ok) throw new Error(built.reason)
  return { signer: 'k1', label: 'Ana', title: built.title, page: 'e'.repeat(64), at: WHEN, content: built.content, member: '5'.repeat(64), bytes: new Uint8Array() }
}

/** The slip the page lays for a card. */
function slipOf(card: RoomCard): HTMLElement {
  const page = journalPostPage({ title: 'Lounge', onClose: () => undefined, onInput: () => undefined, onPost: () => undefined, onTakeBack: () => undefined })
  document.body.append(page.element)
  page.setRoom({ tonight: [card], same: { asked: false, cards: [] }, choices: [], note: '', offered: false })
  return page.element.querySelector<HTMLElement>('.hc-jpost-card')!
}

describe('a slip in the room is the entry\'s card', () => {
  it('is named as the wall names the same post: its cigar and its day, and lies as the same row lies there', async () => {
    const row = await posted({ cigar: { brand: 'Padrón', line: '1964 Anniversary', vitola: 'Torpedo', origin: 'Nicaragua' }, aspects: { moment: 'Evening' } })
    const { posts } = await readRoomPosts([row])
    const post = posts[0]!
    // The wall's card for the same post (journal/wall/wall-read.ts `postedCard`): the row it resolves to.
    const made = await journalRowOfPost({ title: row.title, content: row.content })
    if (!made.ok) throw new Error('no row')
    expect(post.row).toBe(made.sig)
    expect(post.when).toBe(made.entry.journal.when)
    const onTheWall = entryCardName(journalWord, { name: made.row.name, when: made.entry.journal.when }, cigarLine(made.entry.said.cigar))

    const slip = slipOf({
      member: post.member, sig: post.row!, title: post.title, when: post.when!, cigar: cigarLine(post.cigar),
      by: post.label, own: false, answers: [], marks: [],
    })
    expect(slip.tagName).toBe('LI')
    expect(slip.firstChild?.textContent).toBe(onTheWall)
    expect(onTheWall).toMatch(/^Padrón 1964 Anniversary Torpedo.+2026/)
    // Its cigar's words are not said twice: a post is titled by its cigar.
    expect(slip.querySelector('.hc-journal-wall-own')).toBeNull()
    expect(slip.querySelector('.hc-jpost-card-by')?.textContent).toBe('by Ana')
    // It lies as the row lies on the wall, turned by the row's own signature.
    expect(slip.dataset['sig']).toBe(made.sig)
    expect(wallLie(made.sig).turn).toEqual(expect.any(Number))
  })

  it('with no cigar named, it is named by its day, never "No cigar named"', async () => {
    const row = await posted({ aspects: { moment: 'Evening' }, lines: 'A quiet one.' })
    const { posts } = await readRoomPosts([row])
    const post = posts[0]!
    const slip = slipOf({ member: post.member, sig: post.row!, title: post.title, when: post.when!, cigar: cigarLine(post.cigar), by: post.label, own: false, answers: [], marks: [] })
    expect(slip.firstChild?.textContent).toBe(new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(WHEN * 1000)))
  })

  it('is paper, read and never handled on its own: it neither lifts nor straightens under the pointer', async () => {
    const slip = slipOf({ member: '6'.repeat(64), sig: 'b'.repeat(64), title: 'By the window', cigar: '', by: 'Ben', own: false, answers: [], marks: [] })
    expect(slip.dataset['laid']).toBe('paper')
    expect(document.getElementById(JOURNAL_POST_STYLE_ID)?.textContent).toContain(ENTRY_CARD_CSS)
    expect(ENTRY_CARD_CSS).toMatch(/\.hc-journal-card\[data-laid="paper"\]:hover\{--hc-turn:[^;]+;--hc-rise:0rem;scale:none;z-index:auto;/)
  })
})
