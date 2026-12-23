// revolucionstyle.com/decor/kit/parts/band/band.fixtures.ts
//
// THE WAYS THE BAND IS SHOWN, for conformance and for a contact sheet: the
// Hypercomb band kept round, as it comes; pressed flat; the Revolución band;
// a maker's band round and flat, with a name and blank; a long name that
// must stand as initials round a cigar and in full pressed flat.

import type { DecorFixture } from '../../decor.js'
import type { BAND_SCHEMA } from './band-decor.js'

export const bandFixtures: readonly DecorFixture<typeof BAND_SCHEMA>[] = [
  { name: 'house, round' },
  { name: 'house, flat', props: { flat: true } },
  { name: 'second, round', props: { kind: 'second' } },
  { name: 'second, flat', props: { kind: 'second', flat: true } },
  { name: 'maker, round', props: { kind: 'maker', maker: 'Padrón' } },
  { name: 'maker, flat', props: { kind: 'maker', maker: 'Padrón', flat: true } },
  { name: 'maker, long name, round', props: { kind: 'maker', maker: 'Arturo Fuente Hemingway' } },
  { name: 'maker, long name, flat', props: { kind: 'maker', maker: 'Arturo Fuente Hemingway', flat: true } },
  { name: 'maker, blank', props: { kind: 'maker' } },
]
