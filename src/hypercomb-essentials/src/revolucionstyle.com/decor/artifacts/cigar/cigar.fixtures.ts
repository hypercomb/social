// revolucionstyle.com/decor/artifacts/cigar/cigar.fixtures.ts
//
// THE WAYS THE CIGAR IS SHOWN, for conformance and for a contact sheet: as it
// comes (a habano robusto, lit), on the frame it is lit, as three vitolas a
// smoker would tell apart at a glance, in a pale and a dark wrapper, with a
// pointed head, and with another word on its band; and whole, as a humidor
// or an ashtray holds it before it is lit, with its maker's band (W3-R11);
// and standing alone in a band of its own, its smoke climbing (D-54).

import type { DecorFixture } from '../../kit/decor.js'
import type { CIGAR_SCHEMA } from './cigar-decor.js'

export const cigarFixtures: readonly DecorFixture<typeof CIGAR_SCHEMA>[] = [
  { name: 'lit' },
  { name: 'just lit', at: 0 },
  { name: 'robusto', props: { vitola: 'robusto' } },
  { name: 'churchill', props: { vitola: 'churchill', shade: 'colorado' } },
  { name: 'petit corona', props: { vitola: 'petit-corona', shade: 'maduro' } },
  { name: 'claro lancero', props: { vitola: 'lancero', shade: 'claro' } },
  { name: 'torpedo', props: { vitola: 'torpedo', shade: 'oscuro' } },
  { name: 'band', props: { band: 'CIGAR JOURNAL' } },
  { name: 'whole', props: { lit: false } },
  { name: 'whole perfecto', props: { vitola: 'perfecto', shade: 'colorado', lit: false } },
  { name: 'maker', props: { vitola: 'toro', lit: false, maker: 'Padrón' } },
  { name: 'alone', props: { smoke: 'up' } },
  { name: 'maker lit', props: { vitola: 'churchill', shade: 'maduro', maker: 'Davidoff' } },
]
