// revolucionstyle.com/decor/artifacts/scroll/scroll.fixtures.ts
//
// THE WAYS THE SCROLL IS SHOWN, for conformance and for a contact sheet. It
// has nothing to set; it is written on, so it is shown bare, with a few
// words, as an entry is written (a name, then a line for each part), and
// with more than one page of words, so the page's number and the ribbon that
// turns it are shown too.

import type { DecorFixture } from '../../kit/decor.js'

/** An entry as it is written: the cigar's name, then a line for each part. */
const ENTRY = [
  'Padrón 1964 Anniversary Maduro',
  'Flavour: cocoa, cedar and a little black pepper',
  'Strength: medium to full',
  'Burn: even, a firm grey ash',
  'Pairing: an aged rum, neat',
].join('\n')

/** An entry long enough to go on to a second page. */
const LONG = [
  ENTRY,
  '',
  'The first third opened on toasted bread and a sweetness like dark honey; the draw was easy and the smoke thick and cool.',
  'By the middle the cedar came forward and the pepper settled into a warm spice at the back of the palate.',
  'The last third grew richer, with espresso and leather, and never turned bitter. A slow evening, well spent.',
].join('\n')

export const scrollFixtures: readonly DecorFixture[] = [
  { name: 'blank' },
  { name: 'written', words: 'Cedar and cocoa; an even burn, a slow evening.' },
  { name: 'entry', words: ENTRY },
  { name: 'two pages', words: LONG },
]
