// revolucionstyle.com/decor/kit/parts/tag/tag.fixtures.ts
//
// THE WAYS THE TAG IS SHOWN, for conformance and for a contact sheet: blank,
// as it comes; a flavour of the wheel, printed for its family, chosen; an
// answer with a brass eyelet and a pencilled note; a word that breaks onto
// two lines; one with rounded corners and no mark.

import type { DecorFixture } from '../../decor.js'
import type { TAG_SCHEMA } from './tag.js'

export const tagFixtures: readonly DecorFixture<typeof TAG_SCHEMA>[] = [
  { name: 'blank' },
  { name: 'a flavour, chosen', props: { words: 'Cedar', hue: 'woody', chosen: true } },
  { name: 'an answer, an eyelet and a note', props: { words: 'Rum and coffee', note: 'pairing', mark: 'eyelet' } },
  { name: 'a long word', props: { words: 'Harmonização' } },
  { name: 'rounded, no mark', props: { words: 'Earth', cut: 'round', mark: 'none' } },
]
