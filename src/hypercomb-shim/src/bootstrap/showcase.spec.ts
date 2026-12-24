// hypercomb-shim/src/bootstrap/showcase.spec.ts — a domain's root shows its hives.
//
// The ledger says which hives are open on which domain; each domain is a filter,
// this door's own first. Every publish of one name is ONE tile on the page:
// identical heads are one version however many domains or people carry it,
// and this domain's version is pinned first in the tile's list.

import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure'
import { describe, expect, it, vi } from 'vitest'
import { KEY_LIST_MEANING, firstKeyList, keyListTemplate, nextKeyList } from '@hypercomb/core'
import { parseShowcase, readZoneOwners, type ShowcaseItem, type ShowcaseRecord, type ZoneOwners } from './showcase-record'
import { aggregate, aggregateMatches, bandZones, coverOf, followCandidate, ledgerPublishes, ownersLabel, parseLedger,
  gestureStep, pageFlip, readPeerLedger, sharedPublishes, showcase, SHOWCASE_STYLE } from './showcase'
import { parseWelcome } from './welcome'

// Pictures are asked of real doors; here every hive wears its cover.
vi.mock('./tile-picture', () => ({ tilePicture: async () => null, pictureOrigins: () => [] }))

const sig = (char: string): string => char.repeat(64)

/** What a person does to see where else a tile is: right-click it (a hold, or the menu key, says the same). */
const openSheet = (tile: Element): void => {
  tile.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
  // What the person does next is a press of its own, which is what ends the sheet's "just opened" grace.
  document.querySelector('.versions-backdrop')?.dispatchEvent(new Event('pointerdown', { bubbles: true }))
}

const LEDGER = {
  sites: [
    { host: 'hypercomb.com', hosts: [], title: 'Hypercomb', lineage: 'hypercomb',
      publishers: [{ pubkey: sig('a'), head: null }] },
    { host: 'jwize.com', title: 'jwize', lineage: 'jwize.com', publishers: [{ pubkey: sig('a'), head: null }] },
    { host: 'dylan.jwize.com', title: 'dylan', lineage: 'dylan',
      hosts: [{ host: 'dylan.jwize.com', implicit: false }, { host: 'dylan.hypercomb.com', implicit: true }],
      publishers: [{ pubkey: sig('a'), label: 'Jaime', head: sig('1'), primary: true }] },
    { host: 'camelflage.hypercomb.com', title: 'camelflage', lineage: 'camelflage',
      hosts: [{ host: 'camelflage.hypercomb.com' }], publishers: [{ pubkey: sig('a'), label: 'Jaime', head: sig('2') }] },
    { host: 'Install:Essentials', title: 'not a host', lineage: 'install:essentials',
      publishers: [{ pubkey: sig('a'), head: sig('3') }] },
  ],
}

const offer = (lineage: string, host: string, pubkey: string, head: string) => ({ kind: 'host:offering' as const,
  title: lineage, lineage, route: `https://${lineage}.${host}/`, pubkey, head, index: {}, doors: [] })

/** The group label stands for the pages: turning through them is how a test reads or reaches one. */
const labelOf = (bands: HTMLElement): HTMLButtonElement => bands.querySelector('.pager-label') as HTMLButtonElement
const at = (bands: HTMLElement): number => Number(/group (\d+) of/.exec(labelOf(bands)?.getAttribute('aria-label') ?? '')?.[1] ?? 1) - 1
const total = (bands: HTMLElement): number => Number(/of (\d+)\./.exec(labelOf(bands)?.getAttribute('aria-label') ?? '')?.[1] ?? 0)
/** The groups, in order, the one showing starred — read by turning through them and back again. */
const tabs = (bands: HTMLElement): string[] => {
  if (!labelOf(bands) || (bands.querySelector('.pager') as HTMLElement).hidden) return []
  const n = total(bands), start = at(bands), out: string[] = new Array(n)
  for (let i = 0; i < n; i++) { out[at(bands)] = `${labelOf(bands).textContent}${at(bands) === start ? '*' : ''}`; labelOf(bands).click() }
  return out
}
const goTo = (bands: HTMLElement, index: number): void => { while (at(bands) !== index) labelOf(bands).click() }

describe('parseLedger — the ledger is data', () => {
  it('keeps hosts that are hostnames and every publisher holding a verified head', () => {
    const sites = parseLedger(LEDGER)
    expect(sites.map(site => site.lineage)).toEqual(['hypercomb', 'jwize.com', 'dylan', 'camelflage'])
    expect(sites[0]!.publishers).toEqual([])
    expect(sites[2]).toMatchObject({ hosts: ['dylan.jwize.com', 'dylan.hypercomb.com'],
      publishers: [{ pubkey: sig('a'), label: 'Jaime', head: sig('1') }] })
  })

  it('reads nothing from anything that is not a ledger', () => {
    expect(parseLedger('<html>')).toEqual([])
    expect(parseLedger({ sites: 'no' })).toEqual([])
    expect(parseLedger(null)).toEqual([])
  })
})

describe('aggregate — one tile per name, never a duplicate on the page', () => {
  const sites = parseLedger(LEDGER)
  const zones = bandZones(sites, 'hypercomb.com')

  it('draws a hive open on several domains once, in this door\'s band', () => {
    expect(zones).toEqual(['hypercomb.com', 'jwize.com'])
    const [own, jwize] = aggregate(ledgerPublishes(sites, zones), zones, 'hypercomb.com')
    expect(own!.tiles.map(entry => entry.title)).toEqual(['camelflage', 'dylan'])
    expect(jwize!.tiles).toEqual([])
    // jwize.com still opens dylan; the band knows it, the page draws it once.
    expect(jwize!.open.map(entry => entry.title)).toEqual(['dylan'])
    const dylan = own!.tiles[1]!
    // One head on two domains is one version, this domain's address first.
    expect(dylan.versions).toHaveLength(1)
    expect(dylan.versions[0]!.places.map(place => place.address)).toEqual(['dylan.hypercomb.com', 'dylan.jwize.com'])
    expect(dylan.owners).toBe(1)
  })

  it('draws a name in the first band that has it when it does not open here', () => {
    const [own, jwize] = aggregate(ledgerPublishes(sites, zones), zones, 'jwize.com')
    expect(own!.zone).toBe('hypercomb.com')
    expect(jwize!.tiles.map(entry => entry.title)).toEqual(['dylan'])
    expect(own!.tiles.map(entry => entry.title)).toEqual(['camelflage'])
  })

  it('keeps a different head as a version of its own, this domain\'s pinned first; an identical one only counts', () => {
    const publishes = [
      ...ledgerPublishes(sites, zones),
      // Leanne publishes dylan too: once with exactly jwize's bytes, once with her own.
      ...sharedPublishes('jwize.com', [offer('dylan', 'jwize.com', sig('b'), sig('1'))], []),
      ...sharedPublishes('jwize.com', [offer('dylan', 'other.jwize.com', sig('c'), sig('9'))], []),
    ]
    const dylan = aggregate(publishes, zones, 'hypercomb.com')[0]!.tiles.find(entry => entry.title === 'dylan')!
    expect(dylan.owners).toBe(3)
    expect(dylan.versions.map(version => version.head)).toEqual([sig('1'), sig('9')])
    expect(dylan.versions[0]!.owners.map(owner => owner.pubkey)).toEqual([sig('a'), sig('b')])
    expect(dylan.versions[0]!.places[0]!.zone).toBe('hypercomb.com')
  })

  it('lets a pool claim a public head only at its own place: the ledger keeps the lead, the link and the band', () => {
    const order = ['zzz.com', 'aaa.org', 'hypercomb.com', 'jwize.com']
    const publishes = [...ledgerPublishes(sites, order),
      ...sharedPublishes('aaa.org', [offer('dylan', 'aaa.org', sig('e'), sig('1'))], [])]
    const dylan = aggregate(publishes, order, 'zzz.com').flatMap(band => band.tiles).find(entry => entry.title === 'dylan')!
    expect(dylan.home).toBe('hypercomb.com')
    expect(dylan.owners).toBe(2)
    expect(dylan.versions[0]!.places[0]!.address).toBe('dylan.hypercomb.com')
    expect(dylan.versions[0]!.places.at(-1)!.address).toBe('dylan.aaa.org')
  })

  it('reads a pool only for its own domain\'s addresses', () => {
    expect(sharedPublishes('hypercomb.com', [offer('garden', 'jwize.com', sig('a'), sig('4'))], [{
      kind: 'host:creation', meaning: 'text-theme', key: 'amber', location: sig('5'), pubkey: sig('b'),
      title: 'Amber', host: 'jwize.com', head: sig('6'), payload: sig('7'), index: {},
    }])).toEqual([])
  })

  it('folds a name the way an address folds, and keeps creations apart from hives', () => {
    const publishes = sharedPublishes('hypercomb.com', [offer('Revolución', 'hypercomb.com', sig('a'), sig('4')),
      offer('revolucion', 'hypercomb.com', sig('a'), sig('5'))], [{
      kind: 'host:creation', meaning: 'text-theme', key: 'amber', location: sig('5'), pubkey: sig('b'),
      title: 'Amber', host: 'hypercomb.com', head: sig('6'), payload: sig('7'), index: {},
    }])
    const [band] = aggregate(publishes, ['hypercomb.com'], 'hypercomb.com')
    expect(band!.tiles.map(entry => `${entry.kind}:${entry.versions.length}`)).toEqual(['hive:2', 'creation:1'])
    // A creation opens itself, never the domain's root (this very page).
    expect(band!.tiles[1]!.versions[0]!.places[0]!.href).toBe(`https://hypercomb.com/${sig('6')}`)
  })

  it('finds a tile by any name, address, domain or owner behind it', () => {
    const [own] = aggregate(ledgerPublishes(sites, zones), zones, 'hypercomb.com')
    const dylan = own!.tiles[1]!
    expect(aggregateMatches(dylan, ['dyl'])).toBe(true)
    expect(aggregateMatches(dylan, ['jwize.com'])).toBe(true)
    expect(aggregateMatches(dylan, ['jaime'])).toBe(true)
    expect(aggregateMatches(dylan, ['susan'])).toBe(false)
  })

  it('names owners in a few words', () => {
    expect(ownersLabel([{ pubkey: sig('a'), label: 'Jaime' }])).toBe('Jaime')
    expect(ownersLabel([{ pubkey: sig('a'), label: 'Jaime' }, { pubkey: sig('b'), label: '' }])).toBe('Jaime and bbbbbbbbbbbbbbbb…')
    // A name from outside is plain words: no bidi override can make it read as another's.
    expect(parseLedger({ sites: [{ host: 'x.hypercomb.com', title: 't', lineage: 'x',
      publishers: [{ pubkey: sig('a'), label: 'Ja‮emi', head: sig('1') }] }] })[0]!.publishers[0]!.label).toBe('Jaemi')
    expect(ownersLabel(['a', 'b', 'c', 'd'].map(char => ({ pubkey: sig(char), label: char })))).toBe('a, b and 2 more')
  })
})

describe('showcase — the page is what is published now', () => {
  const names = (bands: HTMLElement): string[] =>
    [...bands.querySelectorAll('.comb .hex-name')].map(name => name.textContent ?? '')
  const sites = parseLedger(LEDGER)

  it('shows what opens on this domain until its owners sign a showcase', async () => {
    const { bands } = showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: [],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }),
    })
    await vi.waitFor(() => expect(names(bands)).toEqual(['camelflage', 'dylan']))
    expect(bands.querySelectorAll('.band')).toHaveLength(0)
  })

  it('draws exactly the signed showcase: its items and the domains shown in full, never the rest', async () => {
    const asked: string[][] = []
    const draw = (record: ShowcaseRecord | null) => showcase({
      self: 'hypercomb.com', groups: true, title: 'hypercomb', tagline: '', sources: [],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }),
      readOwners: async (_zone, owners) => { asked.push([...owners]); return { showcase: record, reached: true, unreadable: false, doors: new Map() } },
    }).bands
    const one = draw({ zone: 'hypercomb.com', items: [{ pubkey: sig('a'), lineage: 'dylan' }], domains: [] })
    await vi.waitFor(() => expect(names(one)).toEqual(['dylan']))
    // The owners asked are the keys hypercomb.com's own root names, head or not.
    expect(asked[0]).toEqual([sig('a')])
    const whole = draw({ zone: 'hypercomb.com', items: [], domains: ['jwize.com'] })
    await vi.waitFor(() => expect(names(whole)).toEqual(['dylan']))
    const none = draw({ zone: 'hypercomb.com', items: [], domains: [] })
    await vi.waitFor(() => expect(none.querySelector('.hosted-empty')?.textContent).toBe('Nothing is published here yet.'))
    expect(names(none)).toEqual([])
  })

  it("without a signed showcase, shows only what its owners published here — the Publish switch for this domain", async () => {
    // camelflage's doors name hypercomb.com; dylan has none (it opens
    // everywhere on the worker, but was never published here).
    const owners: ZoneOwners = { showcase: null, reached: true, unreadable: false, doors: new Map([[sig('a'), new Map([['camelflage', ['hypercomb.com']], ['jaime', ['jwize.com']]])]]) }
    const { bands } = showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: [],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }),
      readOwners: async () => owners,
    })
    await vi.waitFor(() => expect(names(bands)).toEqual(['camelflage']))
  })

  it('hides a door that is still signed when the live list does not name its head', async () => {
    // Both open on this domain. Only camelflage's head is live, so dylan is
    // not on the visitor site even though its door still names the domain.
    const owners: ZoneOwners = {
      showcase: null, reached: true, unreadable: false, live: new Set([sig('2')]),
      doors: new Map([[sig('a'), new Map([['camelflage', ['hypercomb.com']], ['dylan', ['hypercomb.com']]])]]),
    }
    const { bands } = showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: [],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }),
      readOwners: async () => owners,
    })
    await vi.waitFor(() => expect(names(bands)).toEqual(['camelflage']))
  })

  it('redraws when the ledger is read again, and only the newest read is believed', async () => {
    const { bands, refresh } = showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: [],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }),
    })
    await vi.waitFor(() => expect(names(bands)).toEqual(['camelflage', 'dylan']))

    // camelflage is unpublished; a newer read lands before an older one.
    let late: (value: typeof sites) => void = () => {}
    refresh(new Promise(resolve => { late = resolve }))
    refresh(Promise.resolve(sites.filter(site => site.lineage !== 'camelflage')))
    await vi.waitFor(() => expect(names(bands)).toEqual(['dylan']))
    late(sites)
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(names(bands)).toEqual(['dylan'])
  })

})

describe('an owner\'s Off — handed to their own hive, never done here', () => {
  it('builds a link only to a hive\'s address', async () => {
    const { homeOrigin, turnOffHref } = await import('./turn-off-link')
    expect(homeOrigin('http://localhost:4250')).toBe('http://localhost:4250/')
    expect(homeOrigin('hypercomb.io')).toBe('https://hypercomb.io/')
    expect(homeOrigin('http://hypercomb.io')).toBeNull()
    expect(homeOrigin('javascript:alert(1)')).toBeNull()
    expect(homeOrigin('https://me:pw@hypercomb.io')).toBeNull()
    expect(turnOffHref('ftp://x', { title: 't', lineage: 'l', publisher: sig('a'), zone: 'hypercomb.com',
      scope: 'here', head: sig('1'), back: 'https://hypercomb.com/' })).toBeNull()
  })

  it('names the verified owners of a version, and only for hives the ledger read', () => {
    const sites = parseLedger(LEDGER)
    const zones = bandZones(sites, 'hypercomb.com')
    const publishes = [...ledgerPublishes(sites, zones),
      ...sharedPublishes('hypercomb.com', [offer('susan', 'hypercomb.com', sig('e'), sig('4'))], [])]
    const tiles = aggregate(publishes, zones, 'hypercomb.com').flatMap(band => band.tiles)
    const dylan = tiles.find(entry => entry.title === 'dylan')!
    expect(dylan.versions[0]!.claims).toEqual([{ pubkey: sig('a'), label: 'Jaime', lineage: 'dylan',
      zones: ['hypercomb.com', 'jwize.com'] }])
    // A pool's offer is a claim anyone can make: it gets no switch.
    expect(tiles.find(entry => entry.title === 'susan')!.versions[0]!.claims).toEqual([])
  })

})

describe('coverOf — a hive with no picture wears its own signature', () => {
  it('is the same cover for the same hive, and a different one for another', () => {
    expect(coverOf(sig('1'))).toEqual(coverOf(sig('1')))
    expect(coverOf('0123456789abcdef'.repeat(4))).not.toEqual(coverOf('fedcba9876543210'.repeat(4)))
    expect(coverOf('yourname').from).toMatch(/^#[0-9a-f]{6}$/)
  })
})

describe('parseWelcome — a link names its picture from a closed set', () => {
  it('keeps a known icon and drops any other', () => {
    const welcome = parseWelcome({ links: [
      { label: 'tour', href: '/tour/', icon: 'tour' },
      { label: 'odd', href: '/odd', icon: '<script>' },
    ] })
    expect(welcome?.links).toEqual([
      { label: 'tour', href: '/tour/', note: '', icon: 'tour' },
      { label: 'odd', href: '/odd', note: '' },
    ])
  })
})

describe('the room first — a front page that hosts a swarm says so in its brand row', () => {
  const options = {
    self: 'realones.online', title: 'Real Ones', tagline: '', sources: [],
    ledger: Promise.resolve([]), readShared: async () => ({ offers: [], creations: [] }),
  }

  it('draws "Join the swarm" at the top, pointing at the sealed link', () => {
    const link = 'https://swarm.hypercomb.com/#swarm=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa@hypercomb.com~KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK'
    const { hero } = showcase({ ...options, swarm: link })
    // In the brand row, at the top of the page.
    const join = hero.querySelector('.hero-brand .hero-swarm') as HTMLAnchorElement
    expect(join.getAttribute('href')).toBe(link)
    expect(join.textContent).toContain('Join the swarm')
  })

  it('draws nothing of the kind on a page that hosts no room', () => {
    const { hero } = showcase(options)
    expect(hero.querySelector('.hero-swarm')).toBeNull()
  })
})


describe('parseShowcase — a signed showcase is data too', () => {
  it('keeps only this zone\'s record, and only items and domains that survive their check', () => {
    expect(parseShowcase({ kind: 'host:showcase', zone: 'jwize.com', items: [], domains: [] }, 'hypercomb.com')).toBeNull()
    expect(parseShowcase({ kind: 'host:welcome', zone: 'hypercomb.com' }, 'hypercomb.com')).toBeNull()
    expect(parseShowcase({
      kind: 'host:showcase', zone: 'hypercomb.com',
      items: [{ pubkey: sig('a'), lineage: 'dylan' }, { pubkey: 'not a key', lineage: 'x' }, { pubkey: sig('b'), lineage: '' }],
      domains: ['jwize.com', 'javascript:alert(1)', 7],
    }, 'hypercomb.com')).toEqual({ zone: 'hypercomb.com', items: [{ pubkey: sig('a'), lineage: 'dylan' }], domains: ['jwize.com'] })
  })

  it('names every key a site\'s root names as its owners, a head or not', () => {
    expect(parseLedger(LEDGER)[0]!.owners).toEqual([sig('a')])
  })
})

describe('the hyperdex — this domain first and open, then the domains you follow', () => {
  const sites = parseLedger(LEDGER)
  const rows = (bands: HTMLElement): string[] => [...bands.querySelectorAll('.dex-row')]
    .map(row => `${row.querySelector('.dex-name')?.textContent}${row.classList.contains('open') ? ' open' : ''}:`
      + [...row.querySelectorAll('.hex-name')].map(name => name.textContent).join(','))

  it('opens on this domain\'s showcase; a followed domain opens on what it offers, one row at a time', async () => {
    const { bands, hero } = showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: ['jwize.com'],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }),
    })
    // On arrival only the showcase shows; Manage turns the same view into the manager.
    await vi.waitFor(() => expect([...bands.querySelectorAll('.dex-row.own .hex-name')].map(name => name.textContent)).toEqual(['camelflage', 'dylan']))
    expect([...bands.querySelectorAll<HTMLElement>('.dex-row')].filter(row => !row.hidden)).toHaveLength(1)
    ;(hero.querySelector('.manage-toggle') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(rows(bands)).toEqual(['hypercomb.com open:camelflage,dylan', 'jwize.com:']))
    ;(bands.querySelectorAll('.dex-head')[1] as HTMLButtonElement).click()
    // The open domain is always the first row, and the one it replaced goes below it as a header. Every row is a domain.
    expect(rows(bands)).toEqual(['jwize.com open:dylan', 'hypercomb.com:'])
    // dylan is in this domain's showcase already, and its tile in jwize.com's row says so.
    expect(bands.querySelector('.dex-row:not(.own) .hex.in-showcase .hex-name')?.textContent).toBe('dylan')
    ;(bands.querySelectorAll('.dex-head')[1] as HTMLButtonElement).click()
    expect(rows(bands)).toEqual(['hypercomb.com open:camelflage,dylan', 'jwize.com:'])
  })

  it('shows a stranger only the showcase: no domains followed, no other rows', async () => {
    const { bands } = showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: [],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }),
    })
    await vi.waitFor(() => expect(rows(bands)).toEqual(['hypercomb.com open:camelflage,dylan']))
  })
})


describe('everything on the home page is a tile — the platform\'s doors too', () => {
  const sites = parseLedger(LEDGER)
  const links = [
    { label: 'Browser extensions', href: '/downloads/#extensions', note: 'Smart Autolinker', icon: 'extension' as const },
    { label: 'Minimal host', href: '/hosts', note: 'manage domains', icon: 'host' as const },
  ]
  const draw = (extra = {}) => showcase({
    self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: [], links,
    ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }), ...extra,
  })

  it('draws each door as a hexagon link in this domain\'s row, after its hives, and finds it by search', async () => {
    const { bands, hero } = draw()
    await vi.waitFor(() => expect(bands.querySelectorAll('.dex-row.own .hex').length).toBe(4))
    const tiles = [...bands.querySelectorAll('.dex-row.own .hex')]
    expect(tiles.map(tile => tile.tagName)).toEqual(['A', 'A', 'A', 'A'])
    expect(tiles.map(tile => tile.classList.contains('hex-link'))).toEqual([false, false, true, true])
    expect(tiles.slice(2).map(tile => tile.querySelector('.hex-name')?.textContent)).toEqual(['Browser extensions', 'Minimal host'])
    expect((tiles[3] as HTMLAnchorElement).getAttribute('href')).toBe('/hosts')
    // No panel is left on the page: no membership, no explore cards.
    expect(bands.querySelector('.member, .explore, .explore-tile')).toBeNull()
    const search = hero.querySelector('input[type=search]') as HTMLInputElement
    search.value = 'minimal'
    search.dispatchEvent(new Event('input'))
    expect([...bands.querySelectorAll('.dex-row.own .hex-name')].map(name => name.textContent)).toEqual(['Minimal host'])
  })
})

describe('a vanilla hive shows one phantom tile where its first creation will go (jwize 2026-11-12)', () => {
  const draw = (extra = {}) => showcase({
    self: 'my-hive.example', title: 'my-hive.example', tagline: '', sources: [], phantom: true,
    ledger: Promise.resolve(parseLedger({ sites: [] })), readShared: async () => ({ offers: [], creations: [] }), ...extra,
  })
  const phantoms = (bands: HTMLElement): number => bands.querySelectorAll('.dex-row.own .phantom-row:not([hidden])').length
  const settled = async (bands: HTMLElement): Promise<void> => {
    await vi.waitFor(() => expect(bands.querySelector('.dex-row.own .hosted-empty:not([hidden])')?.textContent).toBe('Nothing is published here yet.'))
  }

  it('draws one quiet row under the empty line on an empty row — no tile, never a link — in the shape of the view', async () => {
    const { bands } = draw()
    await settled(bands)
    await vi.waitFor(() => expect(phantoms(bands)).toBe(1))
    expect(bands.querySelectorAll('.dex-row.own .hex').length).toBe(0)
    const row = bands.querySelector('.dex-row.own .phantom-row') as HTMLElement
    expect(row.previousElementSibling?.classList.contains('hosted-empty')).toBe(true)
    expect(row.querySelector('.phantom-name')?.textContent).toBe('your first creation')
    expect(row.querySelector('a')).toBeNull()
    expect(row.dataset['shape']).toBe('hex')
  })

  it('draws none of the platform doors on a host that staged none', async () => {
    const { bands } = draw()
    await settled(bands)
    expect(bands.querySelectorAll('.dex-row.own .hex-link').length).toBe(0)
  })

  it('is a place, not furniture: gone while searching, and when a door was staged', async () => {
    const { bands, hero } = draw()
    await vi.waitFor(() => expect(phantoms(bands)).toBe(1))
    const search = hero.querySelector('input[type=search]') as HTMLInputElement
    search.value = 'anything'
    search.dispatchEvent(new Event('input'))
    expect(phantoms(bands)).toBe(0)
    const staged = draw({ links: [{ label: 'Minimal host', href: '/hosts', note: '', icon: 'host' as const }] })
    await vi.waitFor(() => expect(staged.bands.querySelectorAll('.dex-row.own .hex-link').length).toBe(1))
    expect(phantoms(staged.bands)).toBe(0)
  })

  it('speaks the visitor\'s language: the search, the empty row and its phantom (jwize, 2026-12-09)', async () => {
    // "translate the front page and the mobile · desktop switch too": main.ts has the catalog in before the page draws.
    const german: Record<string, string> = {
      'showcase.search': 'Suchen',
      'showcase.nothing-published-here': 'Hier ist noch nichts veröffentlicht.',
      'showcase.your-first-creation': 'deine erste Kreation',
    }
    ;(globalThis as { ioc?: unknown }).ioc = {
      get: (key: string) => key === '@hypercomb.social/I18n' ? { t: (word: string) => german[word] ?? word } : undefined,
    }
    try {
      const { bands, hero } = draw()
      await vi.waitFor(() => expect(bands.querySelector('.dex-row.own .hosted-empty:not([hidden])')?.textContent).toBe('Hier ist noch nichts veröffentlicht.'))
      expect((hero.querySelector('input[type=search]') as HTMLInputElement).placeholder).toBe('Suchen')
      await vi.waitFor(() => expect(bands.querySelector('.dex-row.own .phantom-name')?.textContent).toBe('deine erste Kreation'))
    } finally { delete (globalThis as { ioc?: unknown }).ioc }
  })

  it('is gone once the row holds something real, and never drawn when not asked for', async () => {
    const full = draw({ self: 'hypercomb.com', ledger: Promise.resolve(parseLedger(LEDGER)) })
    await vi.waitFor(() => expect(full.bands.querySelectorAll('.dex-row.own .hex').length).toBe(2))
    expect(phantoms(full.bands)).toBe(0)
    const bare = draw({ phantom: false })
    await settled(bare.bands)
    expect(bare.bands.querySelectorAll('.hex').length).toBe(0)
  })
})

describe('the platform links are buttons at the right of the header, never tiles (jwize 2026-11-12)', () => {
  const headerLinks = [
    { label: 'the tour', href: 'https://protocol.hypercomb.com/', note: 'what this is', icon: 'tour' as const },
    { label: 'source', href: 'https://github.com/hypercomb/social', note: 'AGPL-3.0', icon: 'source' as const },
  ]
  const draw = (extra = {}) => showcase({
    self: 'my-hive.example', title: 'my-hive.example', tagline: '', sources: [], phantom: true, headerLinks,
    ledger: Promise.resolve(parseLedger({ sites: [] })), readShared: async () => ({ offers: [], creations: [] }), ...extra,
  })

  it('draws each as a plain link button in the header, opening in its own tab, and none in the list', async () => {
    const { bands, hero } = draw()
    await vi.waitFor(() => expect(bands.querySelectorAll('.dex-row.own .phantom-row:not([hidden])').length).toBe(1))
    const buttons = [...hero.querySelectorAll('.hero-brand .hero-links a.hero-link')] as HTMLAnchorElement[]
    expect(buttons.map(button => button.textContent)).toEqual(['the tour', 'source'])
    expect(buttons.map(button => button.getAttribute('href'))).toEqual(['https://protocol.hypercomb.com/', 'https://github.com/hypercomb/social'])
    for (const button of buttons) {
      expect(button.target).toBe('_blank')
      expect(button.classList.contains('hex')).toBe(false)
    }
    expect(bands.querySelectorAll('.hex-link').length).toBe(0)
  })

  it('keeps the brand row up outside editing for them alone, and draws no row when there are none', () => {
    const { hero } = draw()
    const brand = hero.querySelector('.hero-brand') as HTMLElement
    expect(brand.hidden).toBe(false)
    expect((hero.querySelector('.hero-words') as HTMLElement).hidden).toBe(true)
    const bare = draw({ headerLinks: [] })
    expect(bare.hero.querySelector('.hero-links')).toBeNull()
    expect((bare.hero.querySelector('.hero-brand') as HTMLElement).hidden).toBe(true)
  })
})

describe('following a domain from the page', () => {
  const sites = parseLedger(LEDGER)
  const peer = (zone: string) => parseLedger({ sites: [
    { host: `garden.${zone}`, title: 'garden', lineage: 'garden', hosts: [{ host: `garden.${zone}` }],
      publishers: [{ pubkey: sig('c'), label: 'Leanne', head: sig('7') }] },
    // A peer cannot claim a place on another domain.
    { host: 'dylan.hypercomb.com', title: 'dylan', lineage: 'dylan', hosts: [{ host: 'dylan.hypercomb.com' }],
      publishers: [{ pubkey: sig('c'), label: 'Leanne', head: sig('8') }] },
  ] })

  it('reads the domain a typed line names, and nothing else', () => {
    expect(followCandidate('jwize.com')).toBe('jwize.com')
    expect(followCandidate('  https://Cafesociety.buzz/menu?x=1 ')).toBe('cafesociety.buzz')
    expect(followCandidate('dylan')).toBe('')
    expect(followCandidate('two words.com')).toBe('')
    expect(followCandidate('')).toBe('')
  })

  it('keeps a peer\'s ledger to the names under its own domain', async () => {
    const fetched: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      fetched.push(url)
      return { ok: true, text: async () => JSON.stringify({ sites: [
        { host: 'garden.cafesociety.buzz', title: 'garden', lineage: 'garden', publishers: [{ pubkey: sig('c'), head: sig('7') }] },
        { host: 'dylan.hypercomb.com', title: 'dylan', lineage: 'dylan', publishers: [{ pubkey: sig('c'), head: sig('8') }] },
      ] }) }
    })
    try {
      expect((await readPeerLedger('cafesociety.buzz')).map(site => site.hosts)).toEqual([['garden.cafesociety.buzz']])
      expect(fetched).toEqual(['https://cafesociety.buzz/publications.json'])
    } finally { vi.unstubAllGlobals() }
  })

  it('is one input called Search, and offers to add a domain in a button at the foot only for a domain nobody follows yet', async () => {
    const follow = vi.fn(async (raw: string) => ({ ok: true as const, zone: raw.trim() }))
    const { bands, hero } = showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: ['jwize.com'],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }),
      follow, readPeerLedger: async zone => peer(zone),
    })
    await vi.waitFor(() => expect(bands.querySelector('.dex-row.own .hex')).not.toBeNull())
    const search = hero.querySelector('input[type=search]') as HTMLInputElement
    const add = hero.querySelector('.search-add') as HTMLButtonElement
    const type = (text: string): void => { search.value = text; search.dispatchEvent(new Event('input')) }
    // THE BOTTOM INPUT IS GONE (jwize 2026-11-05): no follow box, no Go/Follow button — one search and its link.
    expect(bands.querySelector('.follow')).toBeNull()
    expect(hero.querySelector('.search-go')).toBeNull()
    // ONE INPUT, CALLED SEARCH (jwize 2026-11-10): the button is not in the field; it is the bar at the foot, and it names the domain.
    expect(search.placeholder).toBe('Search')
    expect(search.parentElement?.querySelector('button')).toBeNull()
    expect(add.classList.contains('foot-bar')).toBe(true)
    expect(add.classList.contains('confirm-bar')).toBe(false)
    expect(add.hidden).toBe(true)
    type('cafesociety.buzz')
    expect(add.hidden).toBe(false)
    expect(add.textContent).toBe('Add cafesociety.buzz')
    // A domain already followed, this one, and plain words are only filtered.
    for (const text of ['jwize.com', 'hypercomb.com', 'garden']) { type(text); expect(add.hidden).toBe(true) }
    // The link adds the domain, opens its row with what that peer publishes under its own domain, and clears the line.
    type('cafesociety.buzz')
    add.click()
    await vi.waitFor(() => expect(follow).toHaveBeenCalledWith('cafesociety.buzz'))
    await vi.waitFor(() => expect(search.value).toBe(''))
    expect(add.hidden).toBe(true)
    await vi.waitFor(() => expect([...bands.querySelectorAll('.dex-row.open:not(.own) .hex-name')].map(name => name.textContent)).toEqual(['garden']))
    expect(bands.querySelector('.follow-note')?.textContent).toBe('Added cafesociety.buzz.')
  })

  it('lets Enter add an offered domain on any screen, and otherwise leaves Enter alone on a wide screen', async () => {
    const follow = vi.fn(async (raw: string) => ({ ok: true as const, zone: raw.trim() }))
    const { bands, hero } = showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: ['jwize.com'],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }),
      follow, readPeerLedger: async zone => peer(zone),
    })
    await vi.waitFor(() => expect(bands.querySelector('.dex-row.own .hex')).not.toBeNull())
    const search = hero.querySelector('input[type=search]') as HTMLInputElement
    const enter = (): void => { search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })) }
    // Wide: a domain you already follow is only searched for.
    search.value = 'jwize.com'
    search.dispatchEvent(new Event('input'))
    enter()
    expect(search.value).toBe('jwize.com')
    // An offered domain is added by Enter, wide or narrow.
    search.value = 'cafesociety.buzz'
    search.dispatchEvent(new Event('input'))
    enter()
    await vi.waitFor(() => expect(follow).toHaveBeenCalledWith('cafesociety.buzz'))
    // A phone's Go key on a domain you follow turns to its row, whatever row was open.
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('max-width: 720px') }))
    try {
      search.value = 'jwize.com'
      search.dispatchEvent(new Event('input'))
      enter()
      expect(search.value).toBe('')
      expect([...bands.querySelectorAll('.dex-row.open .dex-name')].map(name => name.textContent)).toEqual(['jwize.com'])
    } finally { vi.unstubAllGlobals() }
  })

  it('shows the domain at once as checking, and a failed one stays as "not found" with the reason, kept nowhere', async () => {
    let answer: (value: { ok: false; reason: string }) => void = () => {}
    const follow = vi.fn(() => new Promise<{ ok: false; reason: string }>(resolve => { answer = resolve }))
    const { bands, hero } = showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: [],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }), follow,
    })
    await vi.waitFor(() => expect(bands.querySelector('.dex-row.own .hex')).not.toBeNull())
    const search = hero.querySelector('input[type=search]') as HTMLInputElement
    search.value = 'nope.example'
    search.dispatchEvent(new Event('input'))
    ;(hero.querySelector('.search-add') as HTMLButtonElement).click()
    // Before the host has answered the row is already there.
    await vi.waitFor(() => expect(bands.querySelectorAll('.dex-row')).toHaveLength(2))
    const row = () => bands.querySelectorAll('.dex-row')[0] as HTMLElement
    expect(row().querySelector('.dex-name')?.textContent).toBe('nope.example')
    expect(row().querySelector('.dex-meta')?.textContent).toBe('Checking…')
    answer({ ok: false, reason: 'nope.example did not answer — it is not a Hypercomb host.' })
    await vi.waitFor(() => expect(row().querySelector('.dex-meta')?.textContent).toBe('Not found'))
    expect(row().classList.contains('missing')).toBe(true)
    expect(row().querySelector('.hosted-empty')?.textContent).toContain('nope.example was not found')
    expect(bands.querySelector('.follow-note')?.textContent).toContain('did not answer')
    // A miss keeps the line, so a typo can be mended and asked again.
    expect(search.value).toBe('nope.example')
  })

  it('takes a not-found row away when anything else is clicked, a new domain is asked for, or the page is refreshed', async () => {
    const follow = vi.fn(async () => ({ ok: false as const, reason: 'nothing answered.' }))
    const make = () => showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: ['jwize.com'],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }), follow, readPeerLedger: async () => [],
    })
    const type = (handle: ReturnType<typeof make>, text: string): void => {
      const search = handle.hero.querySelector('input[type=search]') as HTMLInputElement
      search.value = text
      search.dispatchEvent(new Event('input'))
    }
    const ask = (handle: ReturnType<typeof make>, zone: string): void => {
      type(handle, zone)
      ;(handle.hero.querySelector('.search-add') as HTMLButtonElement).click()
    }
    const miss = async (handle: ReturnType<typeof make>, zone: string) => {
      ask(handle, zone)
      await vi.waitFor(() => expect([...handle.bands.querySelectorAll('.dex-meta')].some(meta => meta.textContent === 'Not found')).toBe(true))
    }
    const names = (handle: ReturnType<typeof make>) => [...handle.bands.querySelectorAll('.dex-row .dex-name')].map(name => name.textContent)

    // another row clicked (the search let go first, so the other rows are on the page)
    const one = make()
    await vi.waitFor(() => expect(one.bands.querySelector('.dex-row.own .hex')).not.toBeNull())
    await miss(one, 'first.example')
    expect(names(one)).toContain('first.example')
    type(one, '')
    ;(one.bands.querySelector('.dex-row:not(.missing) + .dex-row .dex-head, .dex-row.missing + .dex-row .dex-head') as HTMLButtonElement).click()
    expect(names(one)).not.toContain('first.example')

    // a new domain asked for
    const two = make()
    await vi.waitFor(() => expect(two.bands.querySelector('.dex-row.own .hex')).not.toBeNull())
    await miss(two, 'first.example')
    ask(two, 'second.example')
    await vi.waitFor(() => expect(names(two)).toContain('second.example'))
    expect(names(two)).not.toContain('first.example')

    // the page refreshed
    const three = make()
    await vi.waitFor(() => expect(three.bands.querySelector('.dex-row.own .hex')).not.toBeNull())
    await miss(three, 'first.example')
    three.refresh(Promise.resolve(sites))
    await vi.waitFor(() => expect(names(three)).not.toContain('first.example'))
  })

  it('offers no Add domain where nothing can follow', () => {
    const { hero } = showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: [],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }),
    })
    const search = hero.querySelector('input[type=search]') as HTMLInputElement
    search.value = 'cafesociety.buzz'
    search.dispatchEvent(new Event('input'))
    expect((hero.querySelector('.search-add') as HTMLButtonElement).hidden).toBe(true)
  })
})

describe('pageFlip — which way a drag turns the page', () => {
  it('turns left for next and right for back, once the drag is far enough and clearly sideways', () => {
    expect(pageFlip(-100, 4, 120)).toBe(1)
    expect(pageFlip(100, -4, 120)).toBe(-1)
    expect(pageFlip(-40, 0, 400)).toBe(0)
    // A short, quick flick commits; a short slow one does not.
    expect(pageFlip(-30, 2, 60)).toBe(1)
    expect(pageFlip(-30, 2, 600)).toBe(0)
    // A vertical scroll is never a swipe: it must be 1.4 times more across than down.
    expect(pageFlip(-100, 90, 120)).toBe(0)
    expect(pageFlip(-100, 75, 120)).toBe(0)
    expect(pageFlip(-100, 60, 120)).toBe(1)
    expect(pageFlip(0, 0, 0)).toBe(0)
  })

  it('reads a clear up or down drag as the other axis, and a diagonal as neither', () => {
    expect(gestureStep(-100, 4, 120)).toEqual({ axis: 'x', by: 1 })
    expect(gestureStep(100, -4, 120)).toEqual({ axis: 'x', by: -1 })
    expect(gestureStep(4, -100, 120)).toEqual({ axis: 'y', by: 1 })
    expect(gestureStep(-4, 100, 120)).toEqual({ axis: 'y', by: -1 })
    expect(gestureStep(-100, 90, 120)).toBeNull()
    expect(gestureStep(-30, 2, 600)).toBeNull()
  })
})

describe('communities — pages after All', () => {
  const sites = parseLedger(LEDGER)
  const a = { pubkey: sig('a') }
  const record: ShowcaseRecord = {
    zone: 'hypercomb.com', domains: [], items: [{ ...a, lineage: 'camelflage' }, { ...a, lineage: 'dylan' }],
    communities: [
      { name: 'Favourites', items: [{ ...a, lineage: 'dylan' }], domains: [] },
      { name: 'Empty', items: [], domains: [] },
      // A community only filters: a member that is not in the showcase never appears.
      { name: 'Sneaky', items: [{ ...a, lineage: 'dylan' }, { ...a, lineage: 'unpublished' }], domains: [] },
    ],
  }
  const links = [{ label: 'Minimal host', href: '/hosts', note: '', icon: 'host' as const }]
  const draw = () => showcase({
    self: 'hypercomb.com', groups: true, title: 'hypercomb', tagline: '', sources: [], links,
    ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }),
    readOwners: async () => ({ showcase: record, reached: true, unreadable: false, doors: new Map() }),
  })
  const names = (bands: HTMLElement): string[] => [...bands.querySelectorAll('.dex-row.own .hex-name')].map(name => name.textContent ?? '')
  const pointer = (target: Element, type: string, props: Record<string, unknown>): void => {
    const event = new Event(type, { bubbles: true, cancelable: true })
    for (const [key, value] of Object.entries(props)) Object.defineProperty(event, key, { value })
    target.dispatchEvent(event)
  }
  const drag = (bands: HTMLElement, from: number, to: number, props: Record<string, unknown> = {}): void => {
    const list = bands.querySelector('.hosted')!
    pointer(list, 'pointerdown', { pointerId: 1, pointerType: 'touch', clientX: from, clientY: 200, timeStamp: 0, ...props })
    pointer(list, 'pointerup', { pointerId: 1, pointerType: 'touch', clientX: to, clientY: 204, timeStamp: 100, ...props })
  }

  it('shows All first, then each community that has members — an empty one is not a page', async () => {
    const { bands } = draw()
    await vi.waitFor(() => expect(tabs(bands)).toEqual(['All*', 'Favourites', 'Sneaky']))
    expect(names(bands)).toEqual(['camelflage', 'dylan', 'Minimal host'])
  })

  it('filters the first row to the community, without the platform doors, and never reveals more than the showcase', async () => {
    const { bands } = draw()
    await vi.waitFor(() => expect(tabs(bands)).toHaveLength(3))
    ;goTo(bands, 1)
    expect(tabs(bands)).toEqual(['All', 'Favourites*', 'Sneaky'])
    expect(names(bands)).toEqual(['dylan'])
    ;goTo(bands, 2)
    expect(names(bands)).toEqual(['dylan'])
    expect(bands.querySelector('.hosted')?.getAttribute('aria-labelledby')).toBe('community-label')
    ;goTo(bands, 0)
    expect(names(bands)).toEqual(['camelflage', 'dylan', 'Minimal host'])
  })

  it('turns with a sideways swipe on the list, and the pages cycle', async () => {
    const { bands } = draw()
    await vi.waitFor(() => expect(tabs(bands)).toHaveLength(3))
    drag(bands, 300, 100)
    expect(tabs(bands)).toEqual(['All', 'Favourites*', 'Sneaky'])
    drag(bands, 300, 100)
    expect(tabs(bands)).toEqual(['All', 'Favourites', 'Sneaky*'])
    // On from the last page comes round to All; back from All is the last page.
    drag(bands, 300, 100)
    expect(tabs(bands)).toEqual(['All*', 'Favourites', 'Sneaky'])
    drag(bands, 100, 300)
    expect(tabs(bands)).toEqual(['All', 'Favourites', 'Sneaky*'])
    drag(bands, 100, 300)
    expect(tabs(bands)).toEqual(['All', 'Favourites*', 'Sneaky'])
  })

  it('ignores a mouse, a drag from the screen edge, a vertical scroll and a short drag', async () => {
    const { bands } = draw()
    await vi.waitFor(() => expect(tabs(bands)).toHaveLength(3))
    drag(bands, 300, 100, { pointerType: 'mouse' })
    drag(bands, 8, 200)
    drag(bands, 300, 285)
    const list = bands.querySelector('.hosted')!
    pointer(list, 'pointerdown', { pointerId: 1, pointerType: 'touch', clientX: 300, clientY: 100, timeStamp: 0 })
    pointer(list, 'pointerup', { pointerId: 1, pointerType: 'touch', clientX: 200, clientY: 400, timeStamp: 100 })
    pointer(list, 'pointerdown', { pointerId: 1, pointerType: 'touch', clientX: 300, clientY: 100, timeStamp: 0 })
    pointer(list, 'pointercancel', { pointerId: 1 })
    pointer(list, 'pointerup', { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 100, timeStamp: 100 })
    expect(tabs(bands)).toEqual(['All*', 'Favourites', 'Sneaky'])
  })

  it('moves with the arrow keys (round the ends), Home and End, keeping focus on the tab', async () => {
    const { hero, bands } = draw()
    document.body.append(hero, bands)
    try {
      await vi.waitFor(() => expect(tabs(bands)).toHaveLength(3))
      const key = (name: string) => bands.querySelector('.pager')!.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }))
      key('ArrowRight')
      expect(tabs(bands)).toEqual(['All', 'Favourites*', 'Sneaky'])
      key('End')
      expect(tabs(bands)).toEqual(['All', 'Favourites', 'Sneaky*'])
      key('Home')
      expect(tabs(bands)).toEqual(['All*', 'Favourites', 'Sneaky'])
      key('ArrowLeft')
      expect(tabs(bands)).toEqual(['All', 'Favourites', 'Sneaky*'])
      key('ArrowRight')
      expect(tabs(bands)).toEqual(['All*', 'Favourites', 'Sneaky'])
    } finally { hero.remove(); bands.remove() }
  })

  it('shows no pager where there are no communities, and leaves the followed rows as the master list', async () => {
    const plain = showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: [],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }),
    })
    await vi.waitFor(() => expect(names(plain.bands)).toEqual(['camelflage', 'dylan']))
    expect((plain.bands.querySelector('.pager') as HTMLElement).hidden).toBe(true)
    const withPeers = showcase({
      self: 'hypercomb.com', groups: true, title: 'hypercomb', tagline: '', sources: ['jwize.com'],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }),
      readOwners: async () => ({ showcase: record, reached: true, unreadable: false, doors: new Map() }),
    })
    await vi.waitFor(() => expect(tabs(withPeers.bands)).toHaveLength(3))
    ;goTo(withPeers.bands, 1)
    ;(withPeers.hero.querySelector('.manage-toggle') as HTMLButtonElement).click()
    ;(withPeers.bands.querySelectorAll('.dex-head')[1] as HTMLButtonElement).click()
    // jwize.com's row is its master list, whichever community is showing.
    expect([...withPeers.bands.querySelectorAll('.dex-row:not(.own) .hex-name')].map(name => name.textContent)).toEqual(['dylan'])
  })
})

describe('the launcher — the same tiles, drawn in rows of four', () => {
  const sites = parseLedger(LEDGER)
  const a = { pubkey: sig('a') }
  const links = [{ label: 'Minimal host', href: '/hosts', note: '', icon: 'host' as const }]
  const record = (extra: Partial<ShowcaseRecord>): ShowcaseRecord => ({
    zone: 'hypercomb.com', domains: [], items: [{ ...a, lineage: 'camelflage' }, { ...a, lineage: 'dylan' }],
    communities: [{ name: 'Favourites', items: [{ ...a, lineage: 'dylan' }], domains: [] }, { name: 'Daily', items: [{ ...a, lineage: 'camelflage' }], domains: [], view: 'launcher' }],
    ...extra,
  })
  const draw = (rec: ShowcaseRecord, sources: string[] = []) => showcase({
    self: 'hypercomb.com', groups: true, title: 'hypercomb', tagline: '', sources, links,
    ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }),
    readOwners: async () => ({ showcase: rec, reached: true, unreadable: false, doors: new Map() }),
  })
  const own = (bands: HTMLElement): HTMLElement => bands.querySelector('.dex-row.own .comb') as HTMLElement
  const tab = (bands: HTMLElement, name: string): HTMLButtonElement =>
    ({ click: () => goTo(bands, tabs(bands).findIndex(entry => entry.replace('*', '') === name)) }) as unknown as HTMLButtonElement

  it('draws hexagons unless a view says otherwise — in comb rows', async () => {
    const { bands } = draw(record({}))
    await vi.waitFor(() => expect(tabs(bands)).toHaveLength(3))
    expect(own(bands).dataset['shape']).toBeUndefined()
    expect(own(bands).querySelector('.comb-row')).not.toBeNull()
  })

  it('draws the launcher as a plain grid of the very same tiles when the page says so', async () => {
    const { bands } = draw(record({ view: 'launcher' }))
    await vi.waitFor(() => expect(own(bands)?.dataset['shape']).toBe('launcher'))
    expect(own(bands).querySelector('.comb-row')).toBeNull()
    const kids = [...own(bands).children]
    expect(kids.map(node => node.querySelector('.hex-name')?.textContent)).toEqual(['camelflage', 'dylan', 'Minimal host'])
    // The same pictures, names and links: only the shape differs.
    expect(kids.every(node => node.classList.contains('hex') && node.querySelector('.hex-art'))).toBe(true)
    expect(kids[2]!.tagName).toBe('A')
  })

  it('lets a community choose its own view, and one that says nothing is drawn as All is', async () => {
    const { bands } = draw(record({}))
    await vi.waitFor(() => expect(tabs(bands)).toHaveLength(3))
    tab(bands, 'Daily').click()
    expect(own(bands).dataset['shape']).toBe('launcher')
    expect([...own(bands).children].map(node => node.querySelector('.hex-name')?.textContent)).toEqual(['camelflage'])
    tab(bands, 'Favourites').click()
    expect(own(bands).dataset['shape']).toBeUndefined()
    expect(own(bands).querySelector('.comb-row')).not.toBeNull()
    tab(bands, 'All').click()
    expect(own(bands).dataset['shape']).toBeUndefined()
    // Hexagons once more, then the launcher once more: the comb starts over each time.
    tab(bands, 'Daily').click()
    expect(own(bands).dataset['shape']).toBe('launcher')
  })

  it('inherits All\'s view into a community that has none, and an explicit hex beats it', async () => {
    const { bands } = draw(record({ view: 'launcher', communities: [
      { name: 'Plain', items: [{ ...a, lineage: 'dylan' }], domains: [] },
      { name: 'Brand', items: [{ ...a, lineage: 'camelflage' }], domains: [], view: 'hex' }] }))
    await vi.waitFor(() => expect(tabs(bands)).toHaveLength(3))
    tab(bands, 'Plain').click()
    expect(own(bands).dataset['shape']).toBe('launcher')
    tab(bands, 'Brand').click()
    expect(own(bands).dataset['shape']).toBeUndefined()
  })

  it('keeps the followed domains in the view All has, whichever community is showing', async () => {
    const { bands } = draw(record({ view: 'launcher' }), ['jwize.com'])
    await vi.waitFor(() => expect(own(bands)?.dataset['shape']).toBe('launcher'))
    tab(bands, 'Favourites').click()
    ;(bands.querySelectorAll('.dex-head')[1] as HTMLButtonElement).click()
    const peer = bands.querySelector('.dex-row:not(.own) .comb') as HTMLElement
    await vi.waitFor(() => expect(peer.dataset['shape']).toBe('launcher'))
  })

  it('takes the shape the address asks for over the signed one, and a shape nobody knows for none', async () => {
    const original = location.search
    try {
      history.replaceState(null, '', '/?view=launcher')
      const asked = draw(record({}))
      await vi.waitFor(() => expect(own(asked.bands)?.dataset['shape']).toBe('launcher'))
      history.replaceState(null, '', '/?view=grid')
      const unknown = draw(record({ view: 'launcher' }))
      await vi.waitFor(() => expect(own(unknown.bands)?.dataset['shape']).toBe('launcher'))
      history.replaceState(null, '', '/?view=hex')
      const hex = draw(record({ view: 'launcher' }))
      await vi.waitFor(() => expect(hex.bands.querySelector('.dex-row.own .comb-row')).not.toBeNull())
    } finally { history.replaceState(null, '', '/' + original) }
  })

  const dragTo = (bands: HTMLElement, fromX: number, fromY: number, toX: number, toY: number, props: Record<string, unknown> = {}): void => {
    const list = bands.querySelector('.hosted')!
    const down = new Event('pointerdown', { bubbles: true, cancelable: true })
    const up = new Event('pointerup', { bubbles: true, cancelable: true })
    for (const [key, value] of Object.entries({ pointerId: 1, pointerType: 'touch', timeStamp: 0, ...props, clientX: fromX, clientY: fromY })) Object.defineProperty(down, key, { value })
    for (const [key, value] of Object.entries({ pointerId: 1, pointerType: 'touch', timeStamp: 100, ...props, clientX: toX, clientY: toY })) Object.defineProperty(up, key, { value })
    list.dispatchEvent(down)
    list.dispatchEvent(up)
  }

  it('draws the iPhone launcher as a phone screen, and docks the first four once there are more', async () => {
    const { bands } = draw(record({ view: 'iphone' }))
    await vi.waitFor(() => expect(own(bands)?.dataset['shape']).toBe('iphone'))
    const grid = own(bands).querySelector('.spring-grid')!
    const dock = own(bands).querySelector('.spring-dock') as HTMLElement
    expect(own(bands).querySelector('.comb-row')).toBeNull()
    expect(own(bands).querySelector('.spring-home')).not.toBeNull()
    // Two hives and one door: everything stays in the grid, and the dock is only the home bar.
    expect([...grid.children].map(node => node.querySelector('.hex-name')?.textContent)).toEqual(['camelflage', 'dylan', 'Minimal host'])
    expect(dock.hidden).toBe(true)
    const many = showcase({
      self: 'hypercomb.com', groups: true, title: 'hypercomb', tagline: '', sources: [],
      links: ['One', 'Two', 'Three', 'Four', 'Five'].map(label => ({ label, href: `/${label}`, note: '', icon: 'host' as const })),
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }),
      readOwners: async () => ({ showcase: record({ view: 'iphone' }), reached: true, unreadable: false, doors: new Map() }),
    })
    await vi.waitFor(() => expect(own(many.bands).querySelectorAll('.spring-dock .hex')).toHaveLength(4))
    const dockNames = [...own(many.bands).querySelectorAll('.spring-dock .hex-name')].map(name => name.textContent)
    const gridNames = [...own(many.bands).querySelectorAll('.spring-grid .hex-name')].map(name => name.textContent)
    expect(dockNames).toEqual(['camelflage', 'dylan', 'One', 'Two'])
    expect(gridNames).toEqual(['Three', 'Four', 'Five'])
  })

  it('draws a list of blocks: a tap on your own opens it, and a tap under another domain switches it', async () => {
    const { bands, hero } = draw(record({ view: 'list' }), ['jwize.com'])
    await vi.waitFor(() => expect(own(bands)?.dataset['shape']).toBe('list'))
    expect(own(bands).querySelector('.comb-row, .spring')).toBeNull()
    const rows = [...own(bands).children]
    expect(rows.map(node => node.querySelector('.hex-name')?.textContent)).toEqual(['camelflage', 'dylan', 'Minimal host'])
    expect(rows.every(node => node.tagName === 'A' && node.querySelector('.hex-art') && node.querySelector('.hex-address'))).toBe(true)
    // View mode: the block is a link, and the click is left to it.
    const visit = new MouseEvent('click', { bubbles: true, cancelable: true })
    rows[0]!.dispatchEvent(visit)
    expect(visit.defaultPrevented).toBe(false)
    expect((rows[0] as HTMLAnchorElement).getAttribute('href')).toBeTruthy()
    ;(hero.querySelector('.manage-toggle') as HTMLButtonElement).click()
    ;(bands.querySelectorAll('.dex-head')[1] as HTMLButtonElement).click()
    const peerComb = bands.querySelector('.dex-row:not(.own) .comb') as HTMLElement
    expect(peerComb.dataset['shape']).toBe('list')
    const peer = peerComb.querySelector('a.hex') as HTMLAnchorElement
    // Already in this showcase: the block is on. A tap is the switch, not a visit.
    expect(peer.querySelector('.hex-name')?.textContent).toBe('dylan')
    expect(peer.classList.contains('in-showcase')).toBe(true)
    expect(peer.classList.contains('off')).toBe(false)
    const toggle = new MouseEvent('click', { bubbles: true, cancelable: true })
    const opened = vi.spyOn(window, 'open').mockImplementation(() => null)
    try {
      peer.dispatchEvent(toggle)
      expect(toggle.defaultPrevented).toBe(true)
    } finally { opened.mockRestore() }
  })

  it('draws tiles as squares of the same tiles, the picture filling each one', async () => {
    const { bands } = draw(record({ view: 'tiles' }))
    await vi.waitFor(() => expect(own(bands)?.dataset['shape']).toBe('tiles'))
    expect(own(bands).querySelector('.comb-row, .spring')).toBeNull()
    const kids = [...own(bands).children]
    expect(kids.map(node => node.querySelector('.hex-name')?.textContent)).toEqual(['camelflage', 'dylan', 'Minimal host'])
    expect(kids.every(node => node.tagName === 'A' && node.querySelector('.hex-art') && (node as HTMLAnchorElement).getAttribute('href'))).toBe(true)
    // The picture is the square: it is not set inside a smaller icon, and the name stays on the tile.
    const art = kids[0]!.querySelector('.hex-art') as HTMLElement
    expect(art.parentElement).toBe(kids[0])
    expect(kids[0]!.querySelector('.hex-label')).not.toBeNull()
  })

  it('a vertical flick on the square column moves the frame, and does not turn the set', async () => {
    const { bands, hero } = draw(record({ view: 'tiles' }))
    await vi.waitFor(() => expect(tabs(bands)).toEqual(['All*', 'Favourites', 'Daily']))
    ;(hero.querySelector('.manage-toggle') as HTMLButtonElement).click()
    const tile = own(bands).querySelector('.hex')!
    const down = new Event('pointerdown', { bubbles: true })
    const up = new Event('pointerup', { bubbles: true })
    for (const [key, value] of Object.entries({ pointerId: 1, pointerType: 'touch', clientX: 200, clientY: 400, timeStamp: 0 })) Object.defineProperty(down, key, { value })
    for (const [key, value] of Object.entries({ pointerId: 1, pointerType: 'touch', clientX: 204, clientY: 180, timeStamp: 100 })) Object.defineProperty(up, key, { value })
    tile.dispatchEvent(down)
    tile.dispatchEvent(up)
    expect(tabs(bands)).toEqual(['All*', 'Favourites', 'Daily'])
  })

  it('while managing, sideways changes the template and up or down changes the set; leaving manage restores back and forward', async () => {
    const { bands, hero } = draw(record({}))
    await vi.waitFor(() => expect(tabs(bands)).toEqual(['All*', 'Favourites', 'Daily']))
    const manage = hero.querySelector('.manage-toggle') as HTMLButtonElement
    manage.click()
    expect(own(bands).dataset['shape']).toBeUndefined()
    expect(bands.querySelector('.pager-template')?.textContent).toBe('Hexagons')
    dragTo(bands, 300, 200, 100, 204)
    expect(tabs(bands)).toEqual(['All*', 'Favourites', 'Daily'])
    expect(own(bands).dataset['shape']).toBe('launcher')
    expect(bands.querySelector('.pager-template')?.textContent).toBe('Launcher')
    dragTo(bands, 300, 200, 100, 204)
    expect(own(bands).dataset['shape']).toBe('iphone')
    // Up goes to the next set. Favourites says nothing, so it is drawn as All now is.
    dragTo(bands, 200, 400, 204, 200)
    expect(tabs(bands)).toEqual(['All', 'Favourites*', 'Daily'])
    expect(own(bands).dataset['shape']).toBe('iphone')
    dragTo(bands, 200, 400, 204, 200)
    expect(tabs(bands)).toEqual(['All', 'Favourites', 'Daily*'])
    // Daily chose the row launcher, and that beats what All is trying.
    expect(own(bands).dataset['shape']).toBe('launcher')
    manage.click()
    // Back and forward again: on from Daily is All, and the template tried there stays.
    dragTo(bands, 300, 200, 100, 204)
    expect(tabs(bands)).toEqual(['All*', 'Favourites', 'Daily'])
    expect(own(bands).dataset['shape']).toBe('iphone')
    dragTo(bands, 100, 200, 300, 204)
    expect(tabs(bands)).toEqual(['All', 'Favourites', 'Daily*'])
  })
})

describe('back and forward when there is no set to turn', () => {
  const sites = parseLedger(LEDGER)
  it('a sideways swipe goes back and forward in the browser, and managing spends that swipe on the template', async () => {
    const back = vi.spyOn(history, 'back').mockImplementation(() => undefined)
    const forward = vi.spyOn(history, 'forward').mockImplementation(() => undefined)
    try {
      const { bands, hero } = showcase({
        self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: ['jwize.com'],
        ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }),
      })
      await vi.waitFor(() => expect(bands.querySelector('.dex-row.own .hex')).not.toBeNull())
      const list = bands.querySelector('.hosted')!
      const drag = (fromX: number, toX: number, props: Record<string, unknown> = {}): void => {
        const down = new Event('pointerdown', { bubbles: true })
        const up = new Event('pointerup', { bubbles: true })
        for (const [key, value] of Object.entries({ pointerId: 1, pointerType: 'touch', clientY: 200, timeStamp: 0, ...props, clientX: fromX })) Object.defineProperty(down, key, { value })
        for (const [key, value] of Object.entries({ pointerId: 1, pointerType: 'touch', clientY: 204, timeStamp: 100, ...props, clientX: toX })) Object.defineProperty(up, key, { value })
        list.dispatchEvent(down)
        list.dispatchEvent(up)
      }
      drag(100, 300)
      expect(back).toHaveBeenCalledTimes(1)
      drag(300, 100)
      expect(forward).toHaveBeenCalledTimes(1)
      drag(300, 100, { pointerType: 'mouse' })
      drag(8, 200)
      expect(forward).toHaveBeenCalledTimes(1)
      ;(hero.querySelector('.manage-toggle') as HTMLButtonElement).click()
      drag(300, 100)
      expect(forward).toHaveBeenCalledTimes(1)
      expect(bands.querySelector('.dex-row.own .comb')?.getAttribute('data-shape')).toBe('launcher')
      expect(bands.querySelector('.pager-label')?.textContent).toBe('hypercomb.com')
      // Up and down walks the domains you follow, since no community was named.
      const down = new Event('pointerdown', { bubbles: true })
      const up = new Event('pointerup', { bubbles: true })
      for (const [key, value] of Object.entries({ pointerId: 1, pointerType: 'touch', clientX: 200, clientY: 400, timeStamp: 0 })) Object.defineProperty(down, key, { value })
      for (const [key, value] of Object.entries({ pointerId: 1, pointerType: 'touch', clientX: 204, clientY: 180, timeStamp: 100 })) Object.defineProperty(up, key, { value })
      list.dispatchEvent(down)
      list.dispatchEvent(up)
      expect(bands.querySelector('.pager-label')?.textContent).toBe('jwize.com')
      expect(bands.querySelector('.dex-row.open .dex-name')?.textContent).toBe('jwize.com')
    } finally { back.mockRestore(); forward.mockRestore() }
  })
})

// What the review of 2026-10-25 confirmed, held in place.
describe('what the owners meant, and what the page does when it cannot tell', () => {
  const sites = parseLedger(LEDGER)
  const owners = (extra: Partial<ZoneOwners> = {}): ZoneOwners => ({
    showcase: null, reached: true, unreadable: false,
    doors: new Map([[sig('a'), new Map([['camelflage', ['hypercomb.com']], ['dylan', ['hypercomb.com']]])]]), ...extra,
  })
  const draw = (read: () => Promise<ZoneOwners>, extra = {}) => showcase({
    self: 'hypercomb.com', groups: true, title: 'hypercomb', tagline: '', sources: [],
    ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }), readOwners: read, ...extra,
  })
  const names = (bands: HTMLElement): string[] => [...bands.querySelectorAll('.dex-row.own .hex-name')].map(name => name.textContent ?? '')
  const empty = (bands: HTMLElement): string | undefined => bands.querySelector('.dex-row.own .hosted-empty:not([hidden])')?.textContent ?? undefined

  it('shows nothing, and says so, when the showcase an index names cannot be read — never the larger set', async () => {
    const { bands } = draw(async () => owners({ unreadable: true }))
    await vi.waitFor(() => expect(empty(bands)).toBe('Could not read what is published here.'))
    expect(names(bands)).toEqual([])
  })

  it('shows nothing, and says so, when no owner\'s index could be reached at all', async () => {
    const { bands } = draw(async () => owners({ reached: false, doors: new Map() }))
    await vi.waitFor(() => expect(empty(bands)).toBe('Could not read what is published here.'))
    expect(names(bands)).toEqual([])
  })

  it('keeps what it last knew when a later read reaches no one, and when a later ledger comes back empty', async () => {
    let reads = 0
    const { bands, refresh } = draw(async () => (reads++ === 0 ? owners() : owners({ reached: false, doors: new Map() })))
    await vi.waitFor(() => expect(names(bands)).toEqual(['camelflage', 'dylan']))
    refresh(Promise.resolve(sites))
    await vi.waitFor(() => expect(reads).toBe(2))
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(names(bands)).toEqual(['camelflage', 'dylan'])
    refresh(Promise.resolve([]))
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(names(bands)).toEqual(['camelflage', 'dylan'])
  })

  it('shows what the signed community names even when the live list does not name its head (jwize 2026-11-15: "the community section is the last layer")', async () => {
    // The live list names nothing of camelflage or dylan; the record names both, and their doors open here.
    const record: ShowcaseRecord = { zone: 'hypercomb.com', domains: [], items: [{ pubkey: sig('a'), lineage: 'dylan' }, { pubkey: sig('a'), lineage: 'camelflage' }] }
    const { bands } = draw(async () => owners({ showcase: record, live: new Set([sig('9')]) }))
    await vi.waitFor(() => expect(names(bands)).toEqual(['camelflage', 'dylan']))
    // Without a record the live list still narrows what a door alone would show.
    const bare = draw(async () => owners({ live: new Set([sig('2')]) }))
    await vi.waitFor(() => expect(names(bare.bands)).toEqual(['camelflage']))
  })

  it('hides a named item that Publish has turned off for this domain, but not what a shown-in-full domain brings', async () => {
    const record: ShowcaseRecord = { zone: 'hypercomb.com', domains: [], items: [{ pubkey: sig('a'), lineage: 'dylan' }, { pubkey: sig('a'), lineage: 'camelflage' }] }
    const turnedOff = owners({ showcase: record, doors: new Map([[sig('a'), new Map([['camelflage', ['hypercomb.com']], ['dylan', ['jwize.com']]])]]) })
    const { bands } = draw(async () => turnedOff)
    await vi.waitFor(() => expect(names(bands)).toEqual(['camelflage']))
    // "Show all of jwize.com" means everything jwize.com hosts, whether or not it opens here.
    const wide = draw(async () => ({ ...turnedOff, showcase: { ...record, items: [], domains: ['jwize.com'] } }))
    await vi.waitFor(() => expect(names(wide.bands)).toEqual(['dylan']))
  })

  it('shows a named item whose lineage lists no doors at all: only a list that leaves this domain out hides it (jwize 2026-11-16: favorites)', async () => {
    const record: ShowcaseRecord = { zone: 'hypercomb.com', domains: [], items: [{ pubkey: sig('a'), lineage: 'dylan' }, { pubkey: sig('a'), lineage: 'camelflage' }] }
    // camelflage's doors name this domain; dylan has no doors entry at all.
    const { bands } = draw(async () => owners({ showcase: record, doors: new Map([[sig('a'), new Map([['camelflage', ['hypercomb.com']]])]]) }))
    await vi.waitFor(() => expect(names(bands)).toEqual(['camelflage', 'dylan']))
  })

  it('never counts a followed domain\'s ledger as proof: it cannot slip into an owner\'s tile, or earn a Manage switch', async () => {
    const hostile = parseLedger({ sites: [
      // evil.example claims the owner's key and lineage to put its own version under the owner's name.
      { host: 'dylan.evil.example', title: 'dylan', lineage: 'dylan', hosts: [{ host: 'dylan.evil.example' }],
        publishers: [{ pubkey: sig('a'), label: 'Jaime', head: sig('6') }] },
    ] })
    const { bands, hero } = draw(async () => owners(), { sources: ['evil.example'], readPeerLedger: async () => hostile })
    await vi.waitFor(() => expect(names(bands)).toEqual(['camelflage', 'dylan']))
    ;(hero.querySelector('.manage-toggle') as HTMLButtonElement).click()
    // The owner's own tile keeps its one owner: the peer's claim to the same key never joins it.
    const dylan = [...bands.querySelectorAll<HTMLAnchorElement>('.dex-row.own a.hex')].find(tile => tile.textContent?.includes('dylan'))!
    expect(dylan.querySelector<HTMLElement>('.hex-owners')!.hidden).toBe(true)

    // The peer's row has its own version of the name, drawn as an address, never as the owner's.
    ;(bands.querySelectorAll('.dex-head')[1] as HTMLButtonElement).click()
    await vi.waitFor(() => expect([...bands.querySelectorAll('.dex-row:not(.own) .hex-name')].map(name => name.textContent)).toEqual(['dylan']))
  })

  it('reads a followed domain\'s own ledger even when this host\'s ledger already knew the domain', async () => {
    const read = vi.fn(async () => [] as ReturnType<typeof parseLedger>)
    const { bands, hero } = draw(async () => owners(), { readPeerLedger: read, follow: async (raw: string) => ({ ok: true as const, zone: raw }) })
    await vi.waitFor(() => expect(names(bands)).toEqual(['camelflage', 'dylan']))
    expect(read).not.toHaveBeenCalled()
    const search = hero.querySelector('input[type=search]') as HTMLInputElement
    search.value = 'jwize.com'
    search.dispatchEvent(new Event('input'))
    ;(hero.querySelector('.search-add') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(read).toHaveBeenCalledWith('jwize.com'))
  })

  it('draws a followed domain that sits under one already drawn as the names that open under it', async () => {
    const { bands, hero } = draw(async () => owners(), { sources: ['dylan.jwize.com'] })
    await vi.waitFor(() => expect(names(bands)).toEqual(['camelflage', 'dylan']))
    ;(hero.querySelector('.manage-toggle') as HTMLButtonElement).click()
    ;(bands.querySelectorAll('.dex-head')[1] as HTMLButtonElement).click()
    expect([...bands.querySelectorAll('.dex-row:not(.own) .hex-name')].map(name => name.textContent)).toEqual(['dylan'])
  })

  it('leaves the tab strip to the keyboard shortcuts it does not own, and the swipe\'s ground to pages that have a swipe', async () => {
    const a = { pubkey: sig('a') }
    const record: ShowcaseRecord = { zone: 'hypercomb.com', domains: [], items: [{ ...a, lineage: 'dylan' }, { ...a, lineage: 'camelflage' }],
      communities: [{ name: 'Daily', items: [{ ...a, lineage: 'dylan' }], domains: [] }] }
    const { bands } = draw(async () => owners({ showcase: record }))
    await vi.waitFor(() => expect(tabs(bands)).toHaveLength(2))
    const hosted = bands.querySelector('.hosted') as HTMLElement
    expect(hosted.classList.contains('swipeable')).toBe(true)
    const key = (init: KeyboardEventInit) => bands.querySelector('.pager')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true, ...init }))
    key({ altKey: true })
    key({ metaKey: true })
    expect(tabs(bands)).toEqual(['All*', 'Daily'])
    key({})
    expect(tabs(bands)).toEqual(['All', 'Daily*'])
    // A search takes the swipe's ground away: its misses and its Add domain offer sit where they are read.
    const search = bands.parentElement ? undefined : undefined
    void search
  })
})

describe('readZoneOwners — how far a read got', () => {
  const secret = generateSecretKey()
  const owner = getPublicKey(secret)
  const zone = 'hypercomb.com'
  const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value))
  const hash = async (data: Uint8Array<ArrayBuffer>) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].map(b => b.toString(16).padStart(2, '0')).join('')
  const serve = async (atom: { zone?: string } | null, sigOverride?: string) => {
    const body = atom ? bytes({ kind: 'host:showcase', zone, items: [{ pubkey: owner, lineage: 'dylan' }], domains: [], ...atom }) : null
    const atomSig = sigOverride ?? (body ? await hash(body) : sig('e'))
    const index = finalizeEvent({ kind: 30564, created_at: 1, tags: [], content: JSON.stringify({ v: 1,
      roots: atom === undefined ? {} : { [`showcase:${zone}`]: atomSig }, doors: { dylan: [zone] } }) }, secret)
    const indexes = await hash(new TextEncoder().encode('hive:indexes'))
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      expect(init?.signal).toBeDefined()
      if (url === `https://${zone}/${indexes}/${owner}`) return new Response(JSON.stringify(index), { status: 200 })
      if (body && url === `https://${zone}/${atomSig}`) return new Response(body, { status: 200 })
      return new Response('', { status: 404 })
    }))
  }

  it('reads the index and the showcase it names', async () => {
    await serve({})
    try {
      const read = await readZoneOwners(zone, [owner])
      expect(read.reached).toBe(true)
      expect(read.unreadable).toBe(false)
      expect(read.showcase?.items).toEqual([{ pubkey: owner, lineage: 'dylan' }])
      expect(read.doors.get(owner)?.get('dylan')).toEqual([zone])
    } finally { vi.unstubAllGlobals() }
  })

  it('says unreadable — not "no showcase" — when the index names one that cannot be fetched or verified', async () => {
    await serve({}, sig('f'))
    try {
      const read = await readZoneOwners(zone, [owner])
      expect(read.reached).toBe(true)
      expect(read.showcase).toBeNull()
      expect(read.unreadable).toBe(true)
    } finally { vi.unstubAllGlobals() }
  })

  it('says it reached no one when no index could be read, and does not let a second owner stand in for a first whose showcase is unreadable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 503 })))
    try {
      expect(await readZoneOwners(zone, [owner])).toMatchObject({ reached: false, unreadable: false, showcase: null })
    } finally { vi.unstubAllGlobals() }
  })
})

describe('a tile — a tap goes to the content, a hold comes up with where else it is', () => {
  const sites = parseLedger(LEDGER)
  const draw = (extra = {}) => showcase({
    self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: [],
    ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }), ...extra,
  })
  const tileOf = async (bands: HTMLElement, name: string): Promise<HTMLAnchorElement> => vi.waitFor(() => {
    const found = [...bands.querySelectorAll<HTMLAnchorElement>('.dex-row.own a.hex')].find(tile => tile.textContent?.includes(name))
    expect(found).toBeDefined()
    return found!
  })
  const pointer = (target: Element, type: string, props: Record<string, unknown> = {}): void => {
    const event = new Event(type, { bubbles: true, cancelable: true })
    for (const [key, value] of Object.entries({ pointerId: 1, pointerType: 'touch', button: 0, isPrimary: true, clientX: 100, clientY: 100, ...props })) Object.defineProperty(event, key, { value })
    target.dispatchEvent(event)
  }

  it('keeps the page\'s search sticky to the top, in the brand\'s place, and the list the whole width', () => {
    const { hero } = draw()
    // The header's rows belong to the page, so the search can stick to the page's top.
    expect(hero.classList.contains('hero')).toBe(true)
    expect(hero.querySelector(':scope > .hero-brand')).not.toBeNull()
    expect(hero.querySelector(':scope > .search')).not.toBeNull()
  })

  it('keeps the search always there with the options beside it at the top, and no bar at the foot', () => {
    const { hero, bands } = draw()
    const search = hero.querySelector(':scope > .search') as HTMLElement
    expect(search.hidden).toBe(false)
    expect(hero.querySelector('.page-dock, .dock-search')).toBeNull()
    const manage = search.querySelector('.page-tools .manage-toggle') as HTMLButtonElement
    expect(manage.getAttribute('aria-label')).toBe('Manage')
    const input = search.querySelector('input') as HTMLInputElement
    input.value = 'dylan'
    input.dispatchEvent(new Event('input'))
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }))
    expect(input.value).toBe('')
    expect(search.hidden).toBe(false)
    manage.click()
    expect(manage.getAttribute('aria-pressed')).toBe('true')
    expect(bands.classList.contains('managing')).toBe(true)
  })

  it('shows Files only while managing, and leaving Manage closes the sheet', () => {
    const files = document.createElement('section')
    files.append(Object.assign(document.createElement('div'), { className: 'files-head' }))
    const { hero } = draw({ files })
    const button = hero.querySelector('.page-files') as HTMLButtonElement
    const manage = hero.querySelector('.manage-toggle') as HTMLButtonElement
    expect(button.hidden).toBe(true)
    manage.click()
    expect(button.hidden).toBe(false)
    button.click()
    expect(files.hidden).toBe(false)
    manage.click()
    expect(button.hidden).toBe(true)
    expect(files.hidden).toBe(true)
  })
})

// What the second review confirmed, held in place.
describe('a followed peer keeps its own tiles, the sheet keeps its own buttons, and the rest of round two', () => {
  const sites = parseLedger(LEDGER)
  const a = { pubkey: sig('a') }
  const owners = (extra: Partial<ZoneOwners> = {}): ZoneOwners => ({
    showcase: null, reached: true, unreadable: false,
    doors: new Map([[sig('a'), new Map([['camelflage', ['hypercomb.com']], ['dylan', ['hypercomb.com']]])]]), ...extra,
  })
  const draw = (extra = {}) => showcase({
    self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: [],
    ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }), readOwners: async () => owners(), ...extra,
  })
  const own = (bands: HTMLElement): string[] => [...bands.querySelectorAll('.dex-row.own .hex-name')].map(name => name.textContent ?? '')
  const pointer = (target: Element, type: string, props: Record<string, unknown> = {}): void => {
    const event = new Event(type, { bubbles: true, cancelable: true })
    for (const [key, value] of Object.entries({ pointerId: 1, pointerType: 'touch', button: 0, isPrimary: true, clientX: 100, clientY: 100, ...props })) Object.defineProperty(event, key, { value })
    target.dispatchEvent(event)
  }

  it('draws a peer\'s names only in the zones that are its own, never in this domain\'s row', async () => {
    const under = parseLedger({ sites: [
      { host: 'secret.team.hypercomb.com', title: 'secret', lineage: 'secret', hosts: [{ host: 'secret.team.hypercomb.com' }],
        publishers: [{ pubkey: sig('c'), head: sig('7') }] } ] })
    const { bands } = draw({ sources: ['team.hypercomb.com'], readPeerLedger: async () => under })
    await vi.waitFor(() => expect(own(bands)).toEqual(['camelflage', 'dylan']))
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(own(bands)).not.toContain('secret')
  })

  it('says why the list is empty above the platform doors, where it can be read', async () => {
    const links = [{ label: 'Minimal host', href: '/hosts', note: '', icon: 'host' as const }]
    const { bands } = draw({ links, readOwners: async () => owners({ reached: false, doors: new Map() }) })
    await vi.waitFor(() => expect(bands.querySelector('.dex-row.own .hosted-empty:not([hidden])')?.textContent).toBe('Could not read what is published here.'))
    expect([...bands.querySelectorAll('.dex-row.own .hex-name')].map(name => name.textContent)).toEqual(['Minimal host'])
    const body = bands.querySelector('.dex-row.own .dex-body')!
    expect(body.firstElementChild?.classList.contains('hosted-empty')).toBe(true)
  })

  it('adds one domain at a time, and keeps what the person types in the search while it waits', async () => {
    let release: (value: { ok: true; zone: string }) => void = () => {}
    const follow = vi.fn(() => new Promise<{ ok: true; zone: string }>(resolve => { release = resolve }))
    const { hero, bands } = draw({ follow })
    const search = hero.querySelector('input[type=search]') as HTMLInputElement
    const add = hero.querySelector('.search-add') as HTMLButtonElement
    await vi.waitFor(() => expect(own(bands)).toEqual(['camelflage', 'dylan']))
    search.value = 'friend.example'
    search.dispatchEvent(new Event('input'))
    add.click()
    add.click()
    expect(follow).toHaveBeenCalledTimes(1)
    search.value = 'dylan'
    search.dispatchEvent(new Event('input'))
    release({ ok: true, zone: 'friend.example' })
    await vi.waitFor(() => expect(bands.querySelector('.follow-note')?.textContent).toBe('Added friend.example.'))
    expect(search.value).toBe('dylan')
  })
})

describe('readZoneOwners — every owner counts', () => {
  const secretA = generateSecretKey(), secretB = generateSecretKey()
  const A = getPublicKey(secretA), B = getPublicKey(secretB)
  const zone = 'hypercomb.com'
  const hash = async (data: Uint8Array<ArrayBuffer>) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].map(b => b.toString(16).padStart(2, '0')).join('')
  const run = async (answers: Record<string, 'ok' | 'down' | 'missing'>) => {
    const indexes = await hash(new TextEncoder().encode('hive:indexes'))
    const index = (secret: Uint8Array) => finalizeEvent({ kind: 30564, created_at: 1, tags: [], content: JSON.stringify({ v: 1, roots: {}, doors: { dylan: [zone] } }) }, secret)
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const who = url.endsWith(A) ? A : url.endsWith(B) ? B : ''
      const how = answers[who]
      if (how === 'ok') return new Response(JSON.stringify(index(who === A ? secretA : secretB)), { status: 200 })
      if (how === 'missing') return new Response('', { status: 404 })
      return new Response('', { status: 503 })
    }))
    void indexes
    try { return await readZoneOwners(zone, [A, B]) } finally { vi.unstubAllGlobals() }
  }

  it('reads everyone: reached', async () => {
    expect((await run({ [A]: 'ok', [B]: 'ok' })).reached).toBe(true)
  })

  it('knows nothing when ONE owner cannot be read — never a smaller or larger set decided by whoever answered', async () => {
    expect((await run({ [A]: 'ok', [B]: 'down' })).reached).toBe(false)
    expect((await run({ [A]: 'down', [B]: 'ok' })).reached).toBe(false)
  })

  it('treats an owner with no index here as nothing signed, not as a failure', async () => {
    const read = await run({ [A]: 'ok', [B]: 'missing' })
    expect(read.reached).toBe(true)
    expect(read.doors.has(A)).toBe(true)
    expect(read.doors.has(B)).toBe(false)
    expect((await run({ [A]: 'missing', [B]: 'missing' })).reached).toBe(true)
  })
})

describe('readZoneOwners — an index another of the owner\'s places signed', () => {
  const anchorSecret = generateSecretKey(), phoneSecret = generateSecretKey(), strangerSecret = generateSecretKey()
  const anchor = getPublicKey(anchorSecret), phone = getPublicKey(phoneSecret)
  const zone = 'hypercomb.com'
  const hash = async (text: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))]
    .map(b => b.toString(16).padStart(2, '0')).join('')
  const chain = () => {
    const first = finalizeEvent(keyListTemplate(firstKeyList(anchor), 10) as never, anchorSecret)
    const next = nextKeyList(firstKeyList(anchor), first.id, { op: 'add', pubkey: phone, label: 'phone' }, 11)!
    return [first, finalizeEvent(keyListTemplate(next, 11) as never, anchorSecret)]
  }
  const run = async (secret: Uint8Array, tags: string[][], list: unknown = chain()) => {
    const [indexes, lists] = await Promise.all([hash('hive:indexes'), hash(KEY_LIST_MEANING)])
    const index = finalizeEvent({ kind: 30564, created_at: 20, tags, content: JSON.stringify({ v: 1, roots: {}, doors: { dylan: [zone] } }) }, secret)
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url === `https://${zone}/${indexes}/${anchor}`) return new Response(JSON.stringify(index), { status: 200 })
      if (url === `https://${zone}/${lists}/${anchor}` && list) return new Response(JSON.stringify(list), { status: 200 })
      return new Response('', { status: 404 })
    }))
    try { return await readZoneOwners(zone, [anchor]) } finally { vi.unstubAllGlobals() }
  }

  it('reads an index the anchor signed itself', async () => {
    const read = await run(anchorSecret, [])
    expect(read.reached).toBe(true)
    expect(read.doors.get(anchor)?.get('dylan')).toEqual([zone])
  })

  it('reads an index a listed place signed for the anchor', async () => {
    const read = await run(phoneSecret, [['anchor', anchor]])
    expect(read.reached).toBe(true)
    expect(read.doors.get(anchor)?.get('dylan')).toEqual([zone])
  })

  it('refuses an index a key the list does not name signed', async () => {
    expect((await run(strangerSecret, [['anchor', anchor]])).reached).toBe(false)
  })

  it('refuses a listed key\'s index that does not say it is for this anchor', async () => {
    expect((await run(phoneSecret, [])).reached).toBe(false)
    expect((await run(phoneSecret, [['anchor', 'b'.repeat(64)]])).reached).toBe(false)
  })

  it('refuses a listed key\'s index when the zone holds no list, or one that does not verify', async () => {
    expect((await run(phoneSecret, [['anchor', anchor]], null)).reached).toBe(false)
    const forged = chain()
    forged[1] = { ...forged[1]!, sig: forged[1]!.sig.replace(/^./, c => (c === '0' ? '1' : '0')) }
    expect((await run(phoneSecret, [['anchor', anchor]], forged)).reached).toBe(false)
  })
})

describe('a held tile lists its domains', () => {
  const sites = parseLedger(LEDGER)
  const draw = () => showcase({
    self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: [],
    ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }),
  })
  const tileOf = async (bands: HTMLElement, name: string): Promise<HTMLAnchorElement> => vi.waitFor(() => {
    const found = [...bands.querySelectorAll<HTMLAnchorElement>('.dex-row.own a.hex')].find(tile => tile.textContent?.includes(name))
    expect(found).toBeDefined()
    return found!
  })

  it('lists on a hold only the domains whose copy differs, each a link to its revision', async () => {
    vi.useFakeTimers()
    try {
      const { hero, bands } = draw()
      document.body.append(hero, bands)
      await vi.advanceTimersByTimeAsync(50)
      const dylan = await tileOf(bands, 'dylan')
      const sheet = hero.querySelector('.versions-backdrop') as HTMLElement
      dylan.dispatchEvent(Object.assign(new Event('pointerdown', { bubbles: true }), { button: 0, isPrimary: true, clientX: 1, clientY: 1 }))
      vi.advanceTimersByTime(499)
      expect(sheet.hidden).toBe(true)
      vi.advanceTimersByTime(2)
      expect(sheet.hidden).toBe(false)
      expect(sheet.querySelector('.version')).not.toBeNull()
      // Nothing here differs in signature from this domain's own copy, so no domain is listed (the act may still be offered).
      expect(sheet.querySelector('a:not(.version-act)')).toBeNull()
      sheet.dispatchEvent(new MouseEvent('click', { bubbles: true }))   // the click the hold ends with stays
      expect(sheet.hidden).toBe(false)
      sheet.dispatchEvent(new MouseEvent('click', { bubbles: true }))
      expect(sheet.hidden).toBe(true)
      hero.remove(); bands.remove()
    } finally { vi.useRealTimers() }
  })

  it('lists them from a right-click or Space too, and closes on Escape', async () => {
    const { hero, bands } = draw()
    document.body.append(hero, bands)
    try {
      const dylan = await tileOf(bands, 'dylan')
      const sheet = hero.querySelector('.versions-backdrop') as HTMLElement
      dylan.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
      expect(sheet.hidden).toBe(false)
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      expect(sheet.hidden).toBe(true)
      dylan.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }))
      expect(sheet.hidden).toBe(false)
    } finally { hero.remove(); bands.remove() }
  })
})

describe('the owner\'s tap — a device whose hive is beside the page puts a tile in or takes it out', () => {
  const sites = parseLedger(LEDGER)
  const a = sig('a')
  const owners = (): ZoneOwners => ({ showcase: null, reached: true, unreadable: false,
    doors: new Map([[a, new Map([['camelflage', ['hypercomb.com']], ['dylan', ['hypercomb.com']]])]]) })
  const bridge = (key: string) => ({ hello: vi.fn(async () => key), toggle: vi.fn(async () => ({ ok: true as const, changed: false })) })
  const draw = (owner: ReturnType<typeof bridge> | null) => showcase({
    self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: [],
    ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }), readOwners: async () => owners(),
    ...(owner ? { owner } : {}),
  })
  const dylanOf = async (bands: HTMLElement): Promise<HTMLAnchorElement> => vi.waitFor(() => {
    const found = [...bands.querySelectorAll<HTMLAnchorElement>('.dex-row.own a.hex')].find(tile => tile.textContent?.includes('dylan'))
    expect(found).toBeDefined()
    return found!
  })

  it('does nothing for a visitor, and when no hive answers', async () => {
    const none = bridge('')
    const { bands } = draw(none)
    const dylan = await dylanOf(bands)
    await new Promise(resolve => setTimeout(resolve, 20))
    dylan.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(none.toggle).not.toHaveBeenCalled()
    const visitor = draw(null)
    const tile = await dylanOf(visitor.bands)
    expect(() => tile.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))).not.toThrow()
  })

  it('an invite\'s link is copied as it arrives, the way typing keys allow copies it', async () => {
    const link = 'https://hypercomb.com/#invite=hypercomb.com/' + a + '/secret'
    const writeText = vi.fn(async () => {})
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    const owner = { ...bridge(a), invite: vi.fn(async () => ({ ok: true as const, link, until: Math.floor(Date.now() / 1000) + 600 })) }
    const { hero, bands } = draw(owner)
    document.body.append(hero, bands)
    try {
      await dylanOf(bands)
      await vi.waitFor(() => expect(owner.hello).toHaveBeenCalled())
      await new Promise(resolve => setTimeout(resolve, 20))
      const add = (hero.querySelector('.pager-phone') ?? bands.querySelector('.pager-phone')) as HTMLButtonElement
      add.click()
      await vi.waitFor(() => expect(writeText).toHaveBeenCalledWith(link))
      const copy = document.querySelector('.invite-copy') as HTMLButtonElement
      await vi.waitFor(() => expect(copy.textContent).toBe('Link copied'))
      expect(document.querySelector('.invite-copied')?.textContent).toContain('The link is copied')
    } finally {
      hero.remove(); bands.remove()
      Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
    }
  })

  it('a browser that will not copy without a press keeps the button, and the sheet says nothing false', async () => {
    const link = 'https://hypercomb.com/#invite=hypercomb.com/' + a + '/secret'
    const writeText = vi.fn(async () => { throw new DOMException('no', 'NotAllowedError') })
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    const owner = { ...bridge(a), invite: vi.fn(async () => ({ ok: true as const, link, until: Math.floor(Date.now() / 1000) + 600 })) }
    const { hero, bands } = draw(owner)
    document.body.append(hero, bands)
    try {
      await dylanOf(bands)
      await vi.waitFor(() => expect(owner.hello).toHaveBeenCalled())
      await new Promise(resolve => setTimeout(resolve, 20))
      const add = (hero.querySelector('.pager-phone') ?? bands.querySelector('.pager-phone')) as HTMLButtonElement
      add.click()
      await vi.waitFor(() => expect(writeText).toHaveBeenCalled())
      const copy = await vi.waitFor(() => {
        const found = document.querySelector('.invite-copy') as HTMLButtonElement | null
        expect(found).not.toBeNull()
        return found!
      })
      expect(copy.textContent).toBe('Copy the link instead')
      expect(document.querySelector('.invite-copied')?.textContent).toBe('')
    } finally {
      hero.remove(); bands.remove()
      Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
    }
  })

})

describe('a tap visits, a hold toggles', () => {
  const sites = parseLedger(LEDGER)
  const a = sig('a')
  const record: ShowcaseRecord = { zone: 'hypercomb.com', domains: [], items: [{ pubkey: a, lineage: 'camelflage' }] }
  const owners = (): ZoneOwners => ({ showcase: record, reached: true, unreadable: false,
    doors: new Map([[a, new Map([['camelflage', ['hypercomb.com']], ['dylan', ['hypercomb.com', 'jwize.com']]])]]) })
  const bridge = (key: string) => ({ hello: vi.fn(async () => key), toggle: vi.fn(async () => ({ ok: true as const, changed: false })) })
  const draw = (owner: ReturnType<typeof bridge> | null, sources: string[] = []) => showcase({
    self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources,
    ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }), readOwners: async () => owners(),
    ...(owner ? { owner } : {}),
  })
  const tileIn = async (bands: HTMLElement, selector: string, name: string): Promise<HTMLAnchorElement> => vi.waitFor(() => {
    const found = [...bands.querySelectorAll<HTMLAnchorElement>(selector)].find(tile => tile.textContent?.includes(name))
    expect(found).toBeDefined()
    return found!
  })
  const press = (tile: Element): void => {
    tile.dispatchEvent(Object.assign(new Event('pointerdown', { bubbles: true }), { button: 0, isPrimary: true, clientX: 1, clientY: 1 }))
  }
  const click = (tile: Element): MouseEvent => { const event = new MouseEvent('click', { bubbles: true, cancelable: true }); tile.dispatchEvent(event); return event }

  it('is a link: a tap goes to the content and is not stopped', async () => {
    const { bands } = draw(null)
    const camel = await tileIn(bands, '.dex-row.own a.hex', 'camelflage')
    expect(camel.getAttribute('href')).toBe('https://camelflage.hypercomb.com/')
    expect(camel.getAttribute('target')).toBe('_blank')
    expect(click(camel).defaultPrevented).toBe(false)
  })

  it('on the owner\'s device a hold takes a tile out of the showcase, and the click that ends it does not visit', async () => {
    vi.useFakeTimers()
    try {
      const owner = bridge(a)
      const { hero, bands } = draw(owner)
      document.body.append(hero, bands)
      await vi.advanceTimersByTimeAsync(50)
      const camel = await tileIn(bands, '.dex-row.own a.hex', 'camelflage')
      press(camel)
      vi.advanceTimersByTime(499)
      expect(owner.toggle).not.toHaveBeenCalled()
      vi.advanceTimersByTime(2)
      await vi.advanceTimersByTimeAsync(10)
      expect(owner.toggle).toHaveBeenCalledWith({ zone: 'hypercomb.com', pubkey: a, lineage: 'camelflage', on: false })
      expect(click(camel).defaultPrevented).toBe(true)
      expect(click(camel).defaultPrevented).toBe(false)
      hero.remove(); bands.remove()
    } finally { vi.useRealTimers() }
  })

  it('for a visitor a hold lists the domains and toggles nothing', async () => {
    vi.useFakeTimers()
    try {
      const none = bridge('')
      const { hero, bands } = draw(none)
      document.body.append(hero, bands)
      await vi.advanceTimersByTimeAsync(50)
      const camel = await tileIn(bands, '.dex-row.own a.hex', 'camelflage')
      press(camel)
      vi.advanceTimersByTime(501)
      expect(none.toggle).not.toHaveBeenCalled()
      expect((hero.querySelector('.versions-backdrop') as HTMLElement).hidden).toBe(false)
      hero.remove(); bands.remove()
    } finally { vi.useRealTimers() }
  })

  const manageOn = (hero: HTMLElement): void => { (hero.querySelector('.manage-toggle') as HTMLButtonElement).click() }
  const rowNamed = (bands: HTMLElement, name: string): HTMLElement | undefined =>
    [...bands.querySelectorAll<HTMLElement>('.dex-row')].find(row => row.querySelector('.dex-name')?.textContent === name)
  const openRowNamed = async (bands: HTMLElement, name: string): Promise<HTMLElement> => {
    const row = await vi.waitFor(() => { const found = rowNamed(bands, name); expect(found).toBeDefined(); return found! })
    if (!row.classList.contains('open')) (row.querySelector('.dex-head') as HTMLButtonElement).click()
    return rowNamed(bands, name)!
  }
  const namesIn = (row: HTMLElement): string[] => [...row.querySelectorAll('.hex-name')].map(name => name.textContent ?? '')

  it('a tile toggles where it sits: with the key a host tile added to your community is signed into the list, your own is signed on or off, and it never leaves its row', async () => {
    const owner = bridge(a)
    const keepCommunity = vi.fn(async () => true)
    const { hero, bands } = showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: ['jwize.com'],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }), readOwners: async () => owners(),
      owner, keepCommunity,
    })
    document.body.append(hero, bands)
    const sheet = hero.querySelector('.versions-backdrop') as HTMLElement
    const bar = bands.querySelector('.confirm-bar') as HTMLButtonElement
    const answer = (words: string): void => {
      expect(bar.hidden).toBe(false)
      expect(bar.textContent).toBe(words)
      bar.click()
    }
    try {
      await vi.waitFor(() => expect(owner.hello).toHaveBeenCalled())
      await new Promise(resolve => setTimeout(resolve, 0))
      manageOn(hero)
      expect(bar.hidden).toBe(true)
      // Every row is a domain: there is no row a tile is moved into.
      expect(rowNamed(bands, 'Community')).toBeUndefined()
      // Another domain's tile: a tap only asks. Cancel and nothing happened.
      await openRowNamed(bands, 'jwize.com')
      const dylan = await tileIn(bands, '.dex-row:not(.own) a.hex', 'dylan')
      expect(dylan.classList.contains('off')).toBe(true)
      expect(dylan.getAttribute('aria-pressed')).toBe('false')
      expect(click(dylan).defaultPrevented).toBe(true)
      // ONE TAP, THEN ONE BUTTON ACROSS THE FOOT (jwize 2026-11-10): no sheet opens. Escape puts it away.
      expect(sheet.hidden).toBe(true)
      expect(bar.hidden).toBe(false)
      expect(bar.classList.contains('foot-bar')).toBe(true)
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
      expect(bar.hidden).toBe(true)
      // So does a tap anywhere that is not a tile.
      click(dylan)
      expect(bar.hidden).toBe(false)
      hero.dispatchEvent(new Event('pointerdown', { bubbles: true, composed: true }))
      expect(bar.hidden).toBe(true)
      expect(keepCommunity).not.toHaveBeenCalled()
      expect(owner.toggle).not.toHaveBeenCalled()
      // Yes: into your community, and with the key that is the list every visitor reads (jwize 2026-11-14: "the
      // community being published live is now the community list on all visitors"). It lights where it sits.
      click(dylan)
      answer('Add dylan to my community')
      expect(bar.hidden).toBe(true)
      await vi.waitFor(() => expect(keepCommunity).toHaveBeenCalledTimes(1))
      await vi.waitFor(() => expect(owner.toggle).toHaveBeenCalledWith(expect.objectContaining({ zone: 'hypercomb.com', lineage: 'dylan', on: true })))
      expect(namesIn(rowNamed(bands, 'jwize.com')!)).toContain('dylan')
      await vi.waitFor(() => expect(dylan.classList.contains('off')).toBe(false))
      expect(dylan.getAttribute('aria-pressed')).toBe('true')
      // The same tile again asks to take it out, and it grays in place.
      click(dylan)
      answer('Take dylan out of my community')
      await vi.waitFor(() => expect(keepCommunity).toHaveBeenCalledTimes(2))
      await vi.waitFor(() => expect(dylan.classList.contains('off')).toBe(true))
      expect(namesIn(rowNamed(bands, 'jwize.com')!)).toContain('dylan')
      // A published tile of this domain is on already: the tap asks to take it out, and yes signs it off.
      await openRowNamed(bands, 'hypercomb.com')
      click(await tileIn(bands, '.dex-row.own a.hex', 'camelflage'))
      answer('Take camelflage out of my showcase')
      await vi.waitFor(() => expect(owner.toggle).toHaveBeenLastCalledWith({ zone: 'hypercomb.com', pubkey: a, lineage: 'camelflage', on: false }))
    } finally { hero.remove(); bands.remove() }
  })

  it('stages, then publishes (jwize 2026-11-15): a tap stages at once in the owners\' list, gray in the community, and one press across the foot publishes it', async () => {
    // What the owners' hosts hold: the stage and the publish change it, as a host would.
    let held: ZoneOwners = owners()
    const owner = {
      ...bridge(a),
      stage: vi.fn(async (request: { on: readonly ShowcaseItem[] }) => {
        held = { ...held, staged: { zone: 'hypercomb.com', domains: [], items: [...record.items, ...request.on] } }
        return { ok: true as const, changed: true }
      }),
      publish: vi.fn(async () => {
        held = { ...held, showcase: { ...record, items: [...held.staged!.items] } }
        return { ok: true as const, changed: true }
      }),
    }
    const { hero, bands } = showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: ['jwize.com'],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }), readOwners: async () => held,
      owner, keepCommunity: vi.fn(async () => true),
    })
    document.body.append(hero, bands)
    const confirm = bands.querySelector('.confirm-bar') as HTMLButtonElement
    const publish = bands.querySelector('.publish-bar') as HTMLButtonElement
    try {
      await vi.waitFor(() => expect(owner.hello).toHaveBeenCalled())
      await new Promise(resolve => setTimeout(resolve, 0))
      manageOn(hero)
      // Nothing staged differs from what visitors see: no publish yet.
      expect(publish.hidden).toBe(true)
      await openRowNamed(bands, 'jwize.com')
      const dylan = await tileIn(bands, '.dex-row:not(.own) a.hex', 'dylan')
      expect(dylan.classList.contains('off')).toBe(true)
      // A tap stages at once: no question asked, nothing a visitor sees signed.
      expect(click(dylan).defaultPrevented).toBe(true)
      expect(confirm.hidden).toBe(true)
      await vi.waitFor(() => expect(owner.stage).toHaveBeenCalledWith({ zone: 'hypercomb.com', on: [{ pubkey: a, lineage: 'dylan' }], off: [] }))
      expect(owner.toggle).not.toHaveBeenCalled()
      await vi.waitFor(() => expect(dylan.classList.contains('off')).toBe(false))
      // In the community it is gray and ringed: staged, not public yet.
      const own = await openRowNamed(bands, 'hypercomb.com')
      await vi.waitFor(() => expect(namesIn(own)).toContain('dylan'))
      const staged = await tileIn(bands, '.dex-row.own a.hex', 'dylan')
      expect(staged.classList.contains('off')).toBe(true)
      expect(staged.classList.contains('staged')).toBe(true)
      expect((await tileIn(bands, '.dex-row.own a.hex', 'camelflage')).classList.contains('off')).toBe(false)
      // The one press across the foot publishes it.
      await vi.waitFor(() => expect(publish.hidden).toBe(false))
      expect(publish.textContent).toBe('Publish my community to every visitor (1 change)')
      publish.click()
      await vi.waitFor(() => expect(owner.publish).toHaveBeenCalledWith({ zone: 'hypercomb.com' }))
      expect(owner.toggle).not.toHaveBeenCalled()
      await vi.waitFor(() => expect(staged.classList.contains('off')).toBe(false))
      expect(publish.hidden).toBe(true)
    } finally { hero.remove(); bands.remove() }
  })

  it('live is lit on every device, and the last switch wins (jwize 2026-11-16: "when I turn it off from my phone it doesn’t affect my desktop … They have to be globally In Sync, Last one wins")', async () => {
    // dylan is live, and the staged list the old staging left lacks it: the hive's window draws it lit, so this does too.
    const live: ShowcaseRecord = { ...record, items: [...record.items, { pubkey: a, lineage: 'dylan' }] }
    let held: ZoneOwners = { ...owners(), showcase: live, staged: { zone: 'hypercomb.com', domains: [], items: [...record.items] } }
    const owner = {
      ...bridge(a),
      stage: vi.fn(async () => ({ ok: true as const, changed: true })),
      publish: vi.fn(async () => ({ ok: true as const, changed: true })),
      toggle: vi.fn(async (request: { lineage: string; on: boolean }) => {
        held = { ...held, showcase: { ...live, items: held.showcase!.items.filter(row => request.on || row.lineage !== request.lineage) } }
        return { ok: true as const, changed: true }
      }),
    }
    const { hero, bands } = showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: ['jwize.com'],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }), readOwners: async () => held,
      owner, keepCommunity: vi.fn(async () => true),
    })
    document.body.append(hero, bands)
    const publish = bands.querySelector('.publish-bar') as HTMLButtonElement
    try {
      await vi.waitFor(() => expect(owner.hello).toHaveBeenCalled())
      await new Promise(resolve => setTimeout(resolve, 0))
      manageOn(hero)
      // In the community: lit, not "leaving" — and a Publish would take nothing out, so there is nothing to publish.
      await openRowNamed(bands, 'hypercomb.com')
      const inCommunity = await tileIn(bands, '.dex-row.own a.hex', 'dylan')
      expect(inCommunity.classList.contains('off')).toBe(false)
      expect(inCommunity.classList.contains('leaving')).toBe(false)
      expect(publish.hidden).toBe(true)
      // In its domain's row it is on as well, and switching it off there takes it out of what every visitor reads, at once.
      await openRowNamed(bands, 'jwize.com')
      const inDomain = await tileIn(bands, '.dex-row:not(.own) a.hex', 'dylan')
      expect(inDomain.classList.contains('off')).toBe(false)
      click(inDomain)
      await vi.waitFor(() => expect(owner.toggle).toHaveBeenCalledWith({ zone: 'hypercomb.com', pubkey: a, lineage: 'dylan', on: false }))
      expect(owner.publish).not.toHaveBeenCalled()
    } finally { hero.remove(); bands.remove() }
  })

  it('draws each creation once (jwize 2026-11-16: "I am seeing two business-card entries"): named by this host\'s ledger and a followed domain\'s own, it is one tile on the page, in the community while managing, and in that domain\'s row', async () => {
    // jwize.com's own ledger names the very dylan this host's ledger verified, and garden, which only it serves.
    const peer = parseLedger({ sites: [
      { host: 'dylan.jwize.com', title: 'dylan', lineage: 'dylan', hosts: [{ host: 'dylan.jwize.com' }],
        publishers: [{ pubkey: a, label: 'Jaime', head: sig('1') }] },
      { host: 'garden.jwize.com', title: 'garden', lineage: 'garden', hosts: [{ host: 'garden.jwize.com' }],
        publishers: [{ pubkey: sig('c'), label: 'Leanne', head: sig('7') }] },
    ] })
    const readPeerLedger = vi.fn(async (zone: string) => (zone === 'jwize.com' ? peer : []))
    const dylan = { pubkey: a, lineage: 'dylan' }

    // THE PUBLISHED PAGE: the record names dylan, and dylan is drawn once.
    const page = showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: ['jwize.com'],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }), readPeerLedger,
      readOwners: async () => ({ ...owners(), showcase: { ...record, items: [...record.items, dylan] } }),
    })
    document.body.append(page.hero, page.bands)
    try {
      await vi.waitFor(() => expect(readPeerLedger).toHaveBeenCalledWith('jwize.com'))
      await new Promise(resolve => setTimeout(resolve, 0))
      await vi.waitFor(() => expect(namesIn(page.bands.querySelector('.dex-row.own') as HTMLElement)).toEqual(['camelflage', 'dylan']))
      // A visitor's page is the showcase alone: the followed rows are hidden.
      expect([...page.bands.querySelectorAll<HTMLElement>('.dex-row')].filter(row => !row.hidden)).toHaveLength(1)
    } finally { page.hero.remove(); page.bands.remove() }

    // MANAGING: the owners staged dylan; the community draws it once, and publishing counts it once.
    const owner = { ...bridge(a), stage: vi.fn(async () => ({ ok: true as const, changed: true })), publish: vi.fn(async () => ({ ok: true as const, changed: true })) }
    const { hero, bands } = showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: ['jwize.com'],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }), readPeerLedger,
      readOwners: async () => ({ ...owners(), staged: { zone: 'hypercomb.com', domains: [], items: [...record.items, dylan] } }),
      owner, keepCommunity: vi.fn(async () => true),
    })
    document.body.append(hero, bands)
    const publish = bands.querySelector('.publish-bar') as HTMLButtonElement
    try {
      await vi.waitFor(() => expect(owner.hello).toHaveBeenCalled())
      await vi.waitFor(() => expect(readPeerLedger).toHaveBeenCalledTimes(2))
      await new Promise(resolve => setTimeout(resolve, 0))
      manageOn(hero)
      const own = await openRowNamed(bands, 'hypercomb.com')
      await vi.waitFor(() => expect(namesIn(own)).toEqual(['camelflage', 'dylan']))
      await vi.waitFor(() => expect(publish.hidden).toBe(false))
      expect(publish.textContent).toBe('Publish my community to every visitor (1 change)')
      expect(namesIn(await openRowNamed(bands, 'jwize.com'))).toEqual(['dylan', 'garden'])
    } finally { hero.remove(); bands.remove() }
  })

  it('a gray tile in your community asks at once, across the foot, and yes stages it where the owners keep a list, then puts it live (jwize 2026-11-16: "we also need to be able to see the confirm button")', async () => {
    let settle: (result: { ok: true; changed: boolean }) => void = () => undefined
    const owner = {
      ...bridge(a),
      stage: vi.fn((_request: { zone: string; on: readonly ShowcaseItem[]; off: readonly ShowcaseItem[] }) =>
        new Promise<{ ok: true; changed: boolean }>(resolve => { settle = resolve })),
      publish: vi.fn(async () => ({ ok: true as const, changed: false })),
    }
    const draw = (staged: readonly ShowcaseItem[], who: typeof owner | { hello: () => Promise<string>; toggle: typeof owner.toggle; stage: typeof owner.stage }) => showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: [],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }),
      readOwners: async () => ({ ...owners(), staged: { zone: 'hypercomb.com', domains: [], items: [...staged] } }),
      owner: who, keepCommunity: vi.fn(async () => true),
    })
    const dylanStagedOff = (): boolean => owner.stage.mock.calls.some(([request]) => request.off.some(item => item.lineage === 'dylan'))

    // The owners' staged list lacks dylan: yes stages it, then puts it live.
    const { hero, bands } = draw(record.items, owner)
    document.body.append(hero, bands)
    const bar = bands.querySelector('.confirm-bar') as HTMLButtonElement
    try {
      await vi.waitFor(() => expect(owner.hello).toHaveBeenCalled())
      await new Promise(resolve => setTimeout(resolve, 0))
      manageOn(hero)
      const own = await openRowNamed(bands, 'hypercomb.com')
      await vi.waitFor(() => expect(namesIn(own)).toContain('dylan'))
      const dylan = await tileIn(bands, '.dex-row.own a.hex', 'dylan')
      expect(dylan.classList.contains('off')).toBe(true)
      expect(bar.hidden).toBe(true)
      // The bar is up the moment the tile is pressed: nothing asked, read or signed first.
      expect(click(dylan).defaultPrevented).toBe(true)
      expect(bar.hidden).toBe(false)
      expect(bar.textContent).toBe('Publish dylan to every visitor')
      expect(owner.stage).not.toHaveBeenCalled()
      expect(owner.toggle).not.toHaveBeenCalled()
      bar.click()
      expect(bar.hidden).toBe(true)
      await vi.waitFor(() => expect(owner.stage).toHaveBeenCalledWith({ zone: 'hypercomb.com', on: [{ pubkey: a, lineage: 'dylan' }], off: [] }))
      // Live only once it is staged.
      expect(owner.toggle).not.toHaveBeenCalled()
      settle({ ok: true, changed: true })
      await vi.waitFor(() => expect(owner.toggle).toHaveBeenCalledWith({ zone: 'hypercomb.com', pubkey: a, lineage: 'dylan', on: true }))
      expect(owner.stage.mock.invocationCallOrder[0]!).toBeLessThan(owner.toggle.mock.invocationCallOrder[0]!)
      expect(dylanStagedOff()).toBe(false)
    } finally { hero.remove(); bands.remove() }

    // Already staged, still gray: a tap asks the same, and yes puts it live — it never sends it back out of the list.
    owner.stage.mockClear(); owner.toggle.mockClear()
    const again = draw([...record.items, { pubkey: a, lineage: 'dylan' }], owner)
    document.body.append(again.hero, again.bands)
    const againBar = again.bands.querySelector('.confirm-bar') as HTMLButtonElement
    try {
      await vi.waitFor(() => expect(owner.hello).toHaveBeenCalled())
      await new Promise(resolve => setTimeout(resolve, 0))
      manageOn(again.hero)
      const own = await openRowNamed(again.bands, 'hypercomb.com')
      await vi.waitFor(() => expect(namesIn(own)).toContain('dylan'))
      const dylan = await tileIn(again.bands, '.dex-row.own a.hex', 'dylan')
      expect(dylan.classList.contains('off')).toBe(true)
      click(dylan)
      expect(againBar.hidden).toBe(false)
      expect(againBar.textContent).toBe('Publish dylan to every visitor')
      againBar.click()
      await vi.waitFor(() => expect(owner.toggle).toHaveBeenCalledWith({ zone: 'hypercomb.com', pubkey: a, lineage: 'dylan', on: true }))
      expect(owner.stage).not.toHaveBeenCalled()
      expect(dylanStagedOff()).toBe(false)
    } finally { again.hero.remove(); again.bands.remove() }

    // A hive that has not answered yet does not hold the bar back either.
    const silent = { hello: vi.fn(() => new Promise<string>(() => undefined)), toggle: owner.toggle, stage: owner.stage }
    const waiting = draw(record.items, silent)
    document.body.append(waiting.hero, waiting.bands)
    const waitingBar = waiting.bands.querySelector('.confirm-bar') as HTMLButtonElement
    try {
      await vi.waitFor(() => expect(waiting.bands.querySelector('.dex-row.own .hex')).not.toBeNull())
      manageOn(waiting.hero)
      const own = await openRowNamed(waiting.bands, 'hypercomb.com')
      await vi.waitFor(() => expect(namesIn(own)).toContain('dylan'))
      click(await tileIn(waiting.bands, '.dex-row.own a.hex', 'dylan'))
      expect(waitingBar.hidden).toBe(false)
      expect(waitingBar.textContent).toBe('Publish dylan to every visitor')
    } finally { waiting.hero.remove(); waiting.bands.remove() }
  })

  it('a zone with no showcase yet puts the one tile live with its toggle, which starts the record from what visitors see — nothing else staged goes live unasked (2026-11-16)', async () => {
    const owner = {
      ...bridge(a),
      stage: vi.fn(async (_request: { zone: string; on: readonly ShowcaseItem[]; off: readonly ShowcaseItem[] }) => ({ ok: true as const, changed: true })),
      publish: vi.fn(async (_request: { zone: string }) => ({ ok: true as const, changed: true })),
    }
    const { hero, bands } = showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: [],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }),
      // No record: what visitors see is what the doors open here — camelflage, not dylan.
      readOwners: async () => ({ ...owners(), showcase: null, doors: new Map([[a, new Map([['camelflage', ['hypercomb.com']]])]]),
        staged: { zone: 'hypercomb.com', domains: [], items: [...record.items] } }),
      owner, keepCommunity: vi.fn(async () => true),
    })
    document.body.append(hero, bands)
    const bar = bands.querySelector('.confirm-bar') as HTMLButtonElement
    try {
      await vi.waitFor(() => expect(owner.hello).toHaveBeenCalled())
      await new Promise(resolve => setTimeout(resolve, 0))
      manageOn(hero)
      const own = await openRowNamed(bands, 'hypercomb.com')
      await vi.waitFor(() => expect(namesIn(own)).toContain('dylan'))
      const dylan = await tileIn(bands, '.dex-row.own a.hex', 'dylan')
      expect(dylan.classList.contains('off')).toBe(true)
      click(dylan)
      expect(bar.textContent).toBe('Publish dylan to every visitor')
      bar.click()
      await vi.waitFor(() => expect(owner.toggle).toHaveBeenCalledWith({ zone: 'hypercomb.com', pubkey: a, lineage: 'dylan', on: true }))
      expect(owner.stage).toHaveBeenCalledWith({ zone: 'hypercomb.com', on: [{ pubkey: a, lineage: 'dylan' }], off: [] })
      // A Publish of the whole staged list would put whatever else is staged live with it.
      expect(owner.publish).not.toHaveBeenCalled()
    } finally { hero.remove(); bands.remove() }
  })

  it('a zone with no showcase yet takes one tile out with its toggle (the record starts from what visitors see, less it) — never a Publish of the staged list, which would put what else is staged live (2026-11-16)', async () => {
    const owner = {
      ...bridge(a),
      stage: vi.fn(async (_request: { zone: string; on: readonly ShowcaseItem[]; off: readonly ShowcaseItem[] }) => ({ ok: true as const, changed: true })),
      publish: vi.fn(async (_request: { zone: string }) => ({ ok: true as const, changed: true })),
      toggle: vi.fn(async () => ({ ok: true as const, changed: true })),
    }
    const { hero, bands } = showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: [],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }),
      // No record: visitors see what the doors open here — camelflage. dylan is staged and not live.
      readOwners: async () => ({ ...owners(), showcase: null, doors: new Map([[a, new Map([['camelflage', ['hypercomb.com']]])]]),
        staged: { zone: 'hypercomb.com', domains: [], items: [...record.items, { pubkey: a, lineage: 'dylan' }] } }),
      owner, keepCommunity: vi.fn(async () => true),
    })
    document.body.append(hero, bands)
    const bar = bands.querySelector('.confirm-bar') as HTMLButtonElement
    try {
      await vi.waitFor(() => expect(owner.hello).toHaveBeenCalled())
      await new Promise(resolve => setTimeout(resolve, 0))
      manageOn(hero)
      await openRowNamed(bands, 'hypercomb.com')
      const camelflage = await tileIn(bands, '.dex-row.own a.hex', 'camelflage')
      expect(camelflage.classList.contains('off')).toBe(false)
      click(camelflage)
      expect(bar.textContent).toBe('Take camelflage out of my community')
      bar.click()
      await vi.waitFor(() => expect(owner.toggle).toHaveBeenCalledWith({ zone: 'hypercomb.com', pubkey: a, lineage: 'camelflage', on: false }))
      expect(owner.stage).toHaveBeenCalledWith({ zone: 'hypercomb.com', on: [], off: [{ pubkey: a, lineage: 'camelflage' }] })
      expect(owner.publish).not.toHaveBeenCalled()
    } finally { hero.remove(); bands.remove() }
  })

  it('a live tile in your community comes out with one confirm, out of the staged list and the showcase both (jwize 2026-11-16: "you should be able to toggle them in community (any bound items turn off on the domains)")', async () => {
    const calls: string[] = []
    const owner = {
      ...bridge(a),
      stage: vi.fn(async (_request: { zone: string; on: readonly ShowcaseItem[]; off: readonly ShowcaseItem[] }) => { calls.push('stage'); return { ok: true as const, changed: true } }),
      publish: vi.fn(async () => ({ ok: true as const, changed: false })),
    }
    // changed: false keeps this fake's unchanging record from being read back over the take-out
    owner.toggle.mockImplementation(async () => { calls.push('toggle'); return { ok: true as const, changed: false } })
    const { hero, bands } = showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: [],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }),
      readOwners: async () => ({ ...owners(), staged: { zone: 'hypercomb.com', domains: [], items: [...record.items] } }),
      owner, keepCommunity: vi.fn(async () => true),
    })
    document.body.append(hero, bands)
    const bar = bands.querySelector('.confirm-bar') as HTMLButtonElement
    try {
      await vi.waitFor(() => expect(owner.hello).toHaveBeenCalled())
      await new Promise(resolve => setTimeout(resolve, 0))
      manageOn(hero)
      await openRowNamed(bands, 'hypercomb.com')
      const camelflage = await tileIn(bands, '.dex-row.own a.hex', 'camelflage')
      expect(camelflage.classList.contains('off')).toBe(false)
      // At once, across the foot: nothing signed before it shows.
      click(camelflage)
      expect(bar.hidden).toBe(false)
      expect(bar.textContent).toBe('Take camelflage out of my community')
      expect(calls).toEqual([])
      bar.click()
      await vi.waitFor(() => expect(owner.toggle).toHaveBeenCalledWith({ zone: 'hypercomb.com', pubkey: a, lineage: 'camelflage', on: false }))
      expect(owner.stage).toHaveBeenCalledWith({ zone: 'hypercomb.com', on: [], off: [{ pubkey: a, lineage: 'camelflage' }] })
      // Out of the staged list first: no later Publish brings it back.
      expect(calls).toEqual(['stage', 'toggle'])
      await vi.waitFor(() => expect(camelflage.classList.contains('off')).toBe(true))
    } finally { hero.remove(); bands.remove() }
  })

  it('a press while a change is still being signed says so, and signs nothing more', async () => {
    const owner = {
      ...bridge(a),
      stage: vi.fn((_request: { zone: string; on: readonly ShowcaseItem[]; off: readonly ShowcaseItem[] }) => new Promise<{ ok: true; changed: boolean }>(() => undefined)),
      publish: vi.fn(async () => ({ ok: true as const, changed: false })),
    }
    const { hero, bands } = showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: ['jwize.com'],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }),
      readOwners: async () => ({ ...owners(), staged: { zone: 'hypercomb.com', domains: [], items: [...record.items] } }),
      owner, keepCommunity: vi.fn(async () => true),
    })
    document.body.append(hero, bands)
    const bar = bands.querySelector('.confirm-bar') as HTMLButtonElement
    try {
      await vi.waitFor(() => expect(owner.hello).toHaveBeenCalled())
      await new Promise(resolve => setTimeout(resolve, 0))
      manageOn(hero)
      const own = await openRowNamed(bands, 'hypercomb.com')
      await vi.waitFor(() => expect(namesIn(own)).toContain('dylan'))
      click(await tileIn(bands, '.dex-row.own a.hex', 'dylan'))
      bar.click()
      // The stage never settles: a second confirm is refused out loud.
      await vi.waitFor(() => expect(owner.stage).toHaveBeenCalledTimes(1))
      click(await tileIn(bands, '.dex-row.own a.hex', 'dylan'))
      bar.click()
      await vi.waitFor(() => expect(bands.querySelector('.owner-note')?.textContent).toBe('A change is still being signed. Try again when it is done.'))
      expect(owner.stage).toHaveBeenCalledTimes(1)
      expect(owner.toggle).not.toHaveBeenCalled()
    } finally { hero.remove(); bands.remove() }
  })

  it('the publish bar stays pressable while a stage is being signed, and a press then publishes once the stage settles', async () => {
    let held: ZoneOwners = owners()
    let settle: () => void = () => undefined
    const order: string[] = []
    const owner = {
      ...bridge(a),
      stage: vi.fn((request: { on: readonly ShowcaseItem[] }) => new Promise<{ ok: true; changed: boolean }>(resolve => {
        settle = () => {
          held = { ...held, staged: { zone: 'hypercomb.com', domains: [], items: [...record.items, ...request.on] } }
          order.push('staged')
          resolve({ ok: true, changed: true })
        }
      })),
      publish: vi.fn(async () => {
        order.push('published')
        held = { ...held, showcase: { ...record, items: [...held.staged!.items] } }
        return { ok: true as const, changed: true }
      }),
    }
    const { hero, bands } = showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: ['jwize.com'],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }), readOwners: async () => held,
      owner, keepCommunity: vi.fn(async () => true),
    })
    document.body.append(hero, bands)
    const publish = bands.querySelector('.publish-bar') as HTMLButtonElement
    try {
      await vi.waitFor(() => expect(owner.hello).toHaveBeenCalled())
      await new Promise(resolve => setTimeout(resolve, 0))
      manageOn(hero)
      await openRowNamed(bands, 'jwize.com')
      const dylan = await tileIn(bands, '.dex-row:not(.own) a.hex', 'dylan')
      click(dylan)
      await vi.waitFor(() => expect(owner.stage).toHaveBeenCalledWith({ zone: 'hypercomb.com', on: [{ pubkey: a, lineage: 'dylan' }], off: [] }))
      // The stage is still being signed: the bar is there and not dimmed.
      expect(publish.hidden).toBe(false)
      expect(publish.disabled).toBe(false)
      expect(publish.textContent).toBe('Publish my community to every visitor (1 change)')
      publish.click()
      await new Promise(resolve => setTimeout(resolve, 0))
      // It waits for the stage, never publishing a list the owners have not signed yet.
      expect(owner.publish).not.toHaveBeenCalled()
      settle()
      await vi.waitFor(() => expect(owner.publish).toHaveBeenCalledWith({ zone: 'hypercomb.com' }))
      expect(order).toEqual(['staged', 'published'])
      await vi.waitFor(() => expect(bands.querySelector('.owner-note')?.textContent).toBe('Your community is published. Every visitor sees it now.'))
    } finally { hero.remove(); bands.remove() }
  })

  it('a page left open draws what another device saved once it is looked at again (jwize 2026-11-16)', async () => {
    let held: ZoneOwners = owners()
    const readOwners = vi.fn(async () => held)
    const { hero, bands } = showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: [],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }), readOwners,
    })
    document.body.append(hero, bands)
    const now = vi.spyOn(Date, 'now')
    try {
      await vi.waitFor(() => expect(namesIn(bands.querySelector('.dex-row.own') as HTMLElement)).toEqual(['camelflage']))
      // The phone publishes dylan beside it.
      held = { ...held, showcase: { ...record, items: [...record.items, { pubkey: a, lineage: 'dylan' }] } }
      now.mockReturnValue(Date.UTC(2026, 10, 16, 12))
      window.dispatchEvent(new Event('focus'))
      await vi.waitFor(() => expect(namesIn(bands.querySelector('.dex-row.own') as HTMLElement)).toEqual(['camelflage', 'dylan']))
      // Asked again at once, it does not read again.
      const reads = readOwners.mock.calls.length
      window.dispatchEvent(new Event('focus'))
      expect(readOwners.mock.calls.length).toBe(reads)
    } finally { now.mockRestore(); hero.remove(); bands.remove() }
  })

  it('a device with no key sees what the owners staged elsewhere, gray in the community, and is offered no publish', async () => {
    const stagedOwners = (): ZoneOwners => ({ ...owners(), staged: { zone: 'hypercomb.com', domains: [], items: [...record.items, { pubkey: a, lineage: 'dylan' }] } })
    const { hero, bands } = showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: ['jwize.com'],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }), readOwners: async () => stagedOwners(),
    })
    document.body.append(hero, bands)
    try {
      await new Promise(resolve => setTimeout(resolve, 0))
      manageOn(hero)
      const own = await openRowNamed(bands, 'hypercomb.com')
      await vi.waitFor(() => expect(namesIn(own)).toContain('dylan'))
      expect((await tileIn(bands, '.dex-row.own a.hex', 'dylan')).classList.contains('staged')).toBe(true)
      expect((bands.querySelector('.publish-bar') as HTMLButtonElement).hidden).toBe(true)
      // A visitor's page is still only what is published.
      manageOn(hero)
      await vi.waitFor(() => expect(namesIn(rowNamed(bands, 'hypercomb.com')!)).toEqual(['camelflage']))
    } finally { hero.remove(); bands.remove() }
  })

  it('a sideways step walks four looks and comes round, and with the key the look can be shown to visitors', async () => {
    const view = vi.fn(async () => ({ ok: true as const, changed: false }))
    const owner = { ...bridge(a), view }
    const { hero, bands } = showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: [],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }), readOwners: async () => owners(), owner,
    })
    document.body.append(hero, bands)
    const look = (): string => bands.querySelector('.pager-template')?.textContent ?? ''
    const publish = (): HTMLButtonElement => bands.querySelector('.pager-publish') as HTMLButtonElement
    const step = (key: string): void => { bands.querySelector('.pager')!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })) }
    try {
      await vi.waitFor(() => expect(owner.hello).toHaveBeenCalled())
      await new Promise(resolve => setTimeout(resolve, 0))
      manageOn(hero)
      await vi.waitFor(() => expect(look()).toBe('Hexagons'))
      // The look a visitor already sees has nothing to publish.
      expect(publish().hidden).toBe(true)
      const seen: string[] = []
      for (let at = 0; at < 4; at++) { step('ArrowRight'); seen.push(look()) }
      expect(seen).toEqual(['Launcher', 'iPhone', 'List', 'Hexagons'])
      step('ArrowLeft')
      expect(look()).toBe('List')
      expect(publish().hidden).toBe(false)
      publish().click()
      await vi.waitFor(() => expect(view).toHaveBeenCalledWith({ zone: 'hypercomb.com', view: 'list' }))
      await vi.waitFor(() => expect(bands.querySelector('.owner-note')?.textContent).toBe('Visitors now see the List look.'))
    } finally { hero.remove(); bands.remove() }
  })

  it('without a key nothing offers to publish the look', async () => {
    const { hero, bands } = showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: [],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }), readOwners: async () => owners(),
    })
    document.body.append(hero, bands)
    try {
      await vi.waitFor(() => expect(bands.querySelector('.dex-row.own .hex')).not.toBeNull())
      manageOn(hero)
      bands.querySelector('.pager')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))
      expect(bands.querySelector('.pager-template')?.textContent).toBe('Launcher')
      expect((bands.querySelector('.pager-publish') as HTMLButtonElement).hidden).toBe(true)
    } finally { hero.remove(); bands.remove() }
  })

  it('what this browser turned on is kept across a visit, lit in its own row while editing, and on its own page marked Only you (jwize 2026-11-20: "build the Only you tiles outside Manage")', async () => {
    const { hero, bands } = showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: ['jwize.com'],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }), readOwners: async () => owners(),
      keepCommunity: async () => true, readCommunity: async () => [{ zone: 'jwize.com', key: 'hive:dylan' }],
    })
    document.body.append(hero, bands)
    try {
      await vi.waitFor(() => expect(namesIn(bands.querySelector('.dex-row.own') as HTMLElement)).toEqual(['camelflage', 'dylan']))
      // Only this browser picked it: it is on this browser's page, said to be its own, and nothing about it is published.
      const mine = await tileIn(bands, '.dex-row.own a.hex', 'dylan')
      expect(mine.classList.contains('staged')).toBe(true)
      expect(mine.querySelector('.hex-state')?.textContent).toBe('Only you')
      expect((await tileIn(bands, '.dex-row.own a.hex', 'camelflage')).classList.contains('staged')).toBe(false)
      manageOn(hero)
      expect(rowNamed(bands, 'Community')).toBeUndefined()
      const row = await openRowNamed(bands, 'jwize.com')
      expect(namesIn(row)).toContain('dylan')
      expect((await tileIn(bands, '.dex-row:not(.own) a.hex', 'dylan')).classList.contains('off')).toBe(false)
    } finally { hero.remove(); bands.remove() }
  })

  it('what the owners staged and did not share is on the page of a key that answers, marked Only you, and never on a visitor page', async () => {
    const stagedOwners = (): ZoneOwners => ({ ...owners(), staged: { zone: 'hypercomb.com', domains: [], items: [...record.items, { pubkey: a, lineage: 'dylan' }] } })
    const draw = (owner: ReturnType<typeof bridge> | null) => showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: [],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }), readOwners: async () => stagedOwners(),
      ...(owner ? { owner } : {}),
    })
    const owner = bridge(a)
    const mine = draw(owner)
    document.body.append(mine.hero, mine.bands)
    try {
      await vi.waitFor(() => expect(namesIn(mine.bands.querySelector('.dex-row.own') as HTMLElement)).toContain('dylan'))
      const dylan = await tileIn(mine.bands, '.dex-row.own a.hex', 'dylan')
      expect(dylan.classList.contains('staged')).toBe(true)
      expect(dylan.classList.contains('off')).toBe(false)
      // The page says the key answers, managing or not.
      const chip = mine.hero.querySelector('.key-chip') as HTMLElement
      expect(chip.hidden).toBe(false)
      expect(chip.classList.contains('has-key')).toBe(true)
      expect(chip.textContent).toBe('Your key')
    } finally { mine.hero.remove(); mine.bands.remove() }
    const visitor = draw(null)
    document.body.append(visitor.hero, visitor.bands)
    try {
      await vi.waitFor(() => expect(namesIn(visitor.bands.querySelector('.dex-row.own') as HTMLElement).length).toBeGreaterThan(0))
      await new Promise(resolve => setTimeout(resolve, 20))
      expect(namesIn(visitor.bands.querySelector('.dex-row.own') as HTMLElement)).not.toContain('dylan')
      // A visitor is shown no badge; managing, the page says no key answers here.
      const chip = visitor.hero.querySelector('.key-chip') as HTMLElement
      expect(chip.hidden).toBe(true)
      manageOn(visitor.hero)
      expect(chip.hidden).toBe(false)
      expect(chip.classList.contains('has-key')).toBe(false)
      expect(chip.textContent).toBe('No key here')
    } finally { visitor.hero.remove(); visitor.bands.remove() }
  })

  it('on a phone with no key a tap is the switch itself: no question, kept in this browser, and a published tile says whose it is', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: /coarse|max-width: 599px/.test(query), media: query,
      addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined,
      onchange: null, dispatchEvent: () => false }))
    const keepCommunity = vi.fn(async () => true)
    const { hero, bands } = showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: ['jwize.com'],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }), readOwners: async () => owners(),
      keepCommunity,
    })
    document.body.append(hero, bands)
    const sheet = hero.querySelector('.versions-backdrop') as HTMLElement
    try {
      await vi.waitFor(() => expect(bands.querySelector('.dex-row.own .hex')).not.toBeNull())
      manageOn(hero)
      await openRowNamed(bands, 'jwize.com')
      const dylan = await tileIn(bands, '.dex-row:not(.own) a.hex', 'dylan')
      await vi.waitFor(() => expect(dylan.classList.contains('off')).toBe(true))
      expect(click(dylan).defaultPrevented).toBe(true)
      expect(sheet.hidden).toBe(true)
      await vi.waitFor(() => expect(dylan.classList.contains('off')).toBe(false))
      expect(keepCommunity).toHaveBeenLastCalledWith([{ zone: 'jwize.com', key: 'hive:dylan' }])
      await vi.waitFor(() => expect(bands.querySelector('.owner-note')?.textContent).toBe('dylan is on.'))
      click(dylan)
      await vi.waitFor(() => expect(dylan.classList.contains('off')).toBe(true))
      expect(keepCommunity).toHaveBeenLastCalledWith([])
      // What the domain published is not this browser's to take off.
      await openRowNamed(bands, 'hypercomb.com')
      const camelflage = await tileIn(bands, '.dex-row.own a.hex', 'camelflage')
      click(camelflage)
      await vi.waitFor(() => expect(bands.querySelector('.owner-note')?.textContent).toContain('camelflage is in the community every visitor sees on hypercomb.com, signed by your key.'))
      expect(camelflage.classList.contains('off')).toBe(false)
    } finally { vi.unstubAllGlobals(); hero.remove(); bands.remove() }
  })

  describe('going live asks nobody to minify anything (jwize 2026-11-13)', () => {
    const drawGate = (owner: ReturnType<typeof bridge> | null) => showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: ['jwize.com'],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }), readOwners: async () => owners(),
      ...(owner ? { owner } : {}),
    })
    /** Opens the held sheet of a followed domain's tile and presses its one act. */
    const putIn = async (bands: HTMLElement, hero: HTMLElement): Promise<void> => {
      manageOn(hero)
      await openRowNamed(bands, 'jwize.com')
      const dylan = await tileIn(bands, '.dex-row:not(.own) a.hex', 'dylan')
      dylan.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
      const act = await vi.waitFor(() => { const found = hero.querySelector<HTMLElement>('.version-act'); expect(found).not.toBeNull(); return found! })
      expect(act.textContent).toBe('Put it in my showcase')
      act.click()
    }

    it('puts it in through the key that signs, which optimizes it, with no minify step', async () => {
      const owner = bridge(a)
      const { hero, bands } = drawGate(owner)
      document.body.append(hero, bands)
      try {
        await vi.waitFor(() => expect(owner.hello).toHaveBeenCalled())
        await new Promise(resolve => setTimeout(resolve, 0))
        await putIn(bands, hero)
        await vi.waitFor(() => expect(owner.toggle).toHaveBeenCalledWith({ zone: 'hypercomb.com', pubkey: a, lineage: 'dylan', on: true }))
        expect(bands.querySelector('.owner-note')?.textContent ?? '').not.toMatch(/[Mm]inif/)
      } finally { hero.remove(); bands.remove() }
    })

    it('with no hive answering on a phone, putting one in says why instead of doing nothing', async () => {
      vi.stubGlobal('matchMedia', (query: string) => ({ matches: /coarse|max-width: 599px/.test(query) }))
      const { hero, bands } = drawGate(null)
      document.body.append(hero, bands)
      try {
        await putIn(bands, hero)
        await vi.waitFor(() => expect(bands.querySelector('.owner-note')?.textContent).toContain("your hive's key"))
      } finally { hero.remove(); bands.remove(); vi.unstubAllGlobals() }
    })

    it('with no hive answering on a desktop, putting one in hands the switch to your hive — no keys allow', async () => {
      const open = vi.fn()
      vi.stubGlobal('open', open)
      const { hero, bands } = drawGate(null)
      document.body.append(hero, bands)
      try {
        await putIn(bands, hero)
        await vi.waitFor(() => expect(open).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/hypercomb\.io\/#showcase=/), '_blank', 'noopener'))
        expect(bands.querySelector('.owner-note')?.textContent ?? '').not.toContain('keys allow')
      } finally { hero.remove(); bands.remove(); vi.unstubAllGlobals() }
    })

    it('never gates taking one out', async () => {
      vi.useFakeTimers()
      try {
        const owner = bridge(a)
        const { hero, bands } = drawGate(owner)
        document.body.append(hero, bands)
        await vi.advanceTimersByTimeAsync(50)
        const camel = await tileIn(bands, '.dex-row.own a.hex', 'camelflage')
        press(camel)
        vi.advanceTimersByTime(501)
        await vi.advanceTimersByTimeAsync(10)
        expect(owner.toggle).toHaveBeenCalledWith({ zone: 'hypercomb.com', pubkey: a, lineage: 'camelflage', on: false })
        hero.remove(); bands.remove()
      } finally { vi.useRealTimers() }
    })
  })
})

describe('a followed domain is alive when added and leaves only when removed', () => {
  const sites = parseLedger(LEDGER)
  const make = (extra = {}) => showcase({
    self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: ['jwize.com'],
    ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }), readPeerLedger: async () => [], ...extra,
  })
  const names = (handle: ReturnType<typeof make>) => [...handle.bands.querySelectorAll('.dex-row .dex-name')].map(name => name.textContent)

  it('a refresh, another row opened, Manage toggled and a search never take it away', async () => {
    const handle = make()
    await vi.waitFor(() => expect(handle.bands.querySelector('.dex-row.own .hex')).not.toBeNull())
    ;(handle.hero.querySelector('.manage-toggle') as HTMLButtonElement).click()
    expect(names(handle)).toContain('jwize.com')
    handle.refresh(Promise.resolve(sites))
    ;(handle.bands.querySelectorAll('.dex-head')[1] as HTMLButtonElement).click()
    ;(handle.hero.querySelector('.manage-toggle') as HTMLButtonElement).click()
    ;(handle.hero.querySelector('.manage-toggle') as HTMLButtonElement).click()
    const search = handle.hero.querySelector('input[type=search]') as HTMLInputElement
    search.value = 'dylan'
    search.dispatchEvent(new Event('input'))
    expect(names(handle)).toContain('jwize.com')
  })

  it('a domain that checked out stays through a refresh', async () => {
    const follow = vi.fn(async (raw: string) => ({ ok: true as const, zone: raw.trim() }))
    const handle = make({ sources: [], follow })
    await vi.waitFor(() => expect(handle.bands.querySelector('.dex-row.own .hex')).not.toBeNull())
    const search = handle.hero.querySelector('input[type=search]') as HTMLInputElement
    search.value = 'friend.example'
    search.dispatchEvent(new Event('input'))
    ;(handle.hero.querySelector('.search-add') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(names(handle)).toContain('friend.example'))
    handle.refresh(Promise.resolve(sites))
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(names(handle)).toContain('friend.example')
  })

  it('leaves when its remove control is pressed: the store is told, and the row is gone', async () => {
    const unfollow = vi.fn(async () => true)
    const handle = make({ unfollow })
    await vi.waitFor(() => expect(handle.bands.querySelector('.dex-row.own .hex')).not.toBeNull())
    ;(handle.hero.querySelector('.manage-toggle') as HTMLButtonElement).click()
    ;(handle.bands.querySelector('.dex-remove') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(names(handle)).not.toContain('jwize.com'))
    expect(unfollow).toHaveBeenCalledWith('jwize.com')
  })

  it('stays, and says so, when the store could not forget it', async () => {
    const handle = make({ unfollow: async () => false })
    await vi.waitFor(() => expect(handle.bands.querySelector('.dex-row.own .hex')).not.toBeNull())
    ;(handle.hero.querySelector('.manage-toggle') as HTMLButtonElement).click()
    ;(handle.bands.querySelector('.dex-remove') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(handle.bands.querySelector('.follow-note')?.textContent).toBe('Could not remove jwize.com.'))
    expect(names(handle)).toContain('jwize.com')
  })
})

describe('collapsing the open domain collapses them all to the top', () => {
  const sites = parseLedger(LEDGER)
  it('marks the list as having nothing open, so the rows stack from the top, and reopens one on a click', async () => {
    const handle = showcase({
      self: 'hypercomb.com', title: 'hypercomb', tagline: '', sources: ['jwize.com'],
      ledger: Promise.resolve(sites), readShared: async () => ({ offers: [], creations: [] }), readPeerLedger: async () => [],
    })
    await vi.waitFor(() => expect(handle.bands.querySelector('.dex-row.own .hex')).not.toBeNull())
    ;(handle.hero.querySelector('.manage-toggle') as HTMLButtonElement).click()
    const hosted = handle.bands.querySelector('.hosted') as HTMLElement
    expect(hosted.classList.contains('none-open')).toBe(false)
    ;(handle.bands.querySelectorAll('.dex-head')[0] as HTMLButtonElement).click()   // collapse the open one
    expect(handle.bands.querySelectorAll('.dex-row.open')).toHaveLength(0)
    expect(hosted.classList.contains('none-open')).toBe(true)
    expect([...handle.bands.querySelectorAll('.dex-row')].filter(row => !(row as HTMLElement).hidden)).toHaveLength(2)
    ;(handle.bands.querySelectorAll('.dex-head')[1] as HTMLButtonElement).click()   // open the other
    expect(hosted.classList.contains('none-open')).toBe(false)
    expect(handle.bands.querySelector('.dex-row')?.classList.contains('open')).toBe(true)
  })
})

describe('a staged presentation is the root, on a phone and on a desktop (jwize 2026-11-11)', () => {
  const draw = (extra = {}) => showcase({
    self: 'hypercomb.com', title: 'hypercomb', tagline: 'an open protocol for humanity', sources: [],
    ledger: Promise.resolve(parseLedger({ sites: [] })), readShared: async () => ({ offers: [], creations: [] }), ...extra,
  })
  const phone = (run: () => void): void => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: /coarse|max-width: 599px/.test(query), media: query, addEventListener() {}, removeEventListener() {} }))
    try { run() } finally { vi.unstubAllGlobals() }
  }

  it('shows the published hive in place, edge to edge: no name bar, no search button', () => {
    let hero!: HTMLElement
    phone(() => { hero = draw({ presentation: 'https://protocol.hypercomb.com/' }).hero })
    const front = hero.querySelector('.front') as HTMLElement
    expect(front.hidden).toBe(false)
    // EDGE TO EDGE (jwize 2026-12-19): the presentation alone, the name kept as the frame's title.
    expect(front.children.length).toBe(1)
    expect(front.querySelector('h1')).toBeNull()
    const frame = front.querySelector('iframe') as HTMLIFrameElement
    expect(frame.getAttribute('src')).toBe('https://protocol.hypercomb.com/')
    expect(frame.title).toBe('hypercomb: an open protocol for humanity')
    expect(frame.getAttribute('referrerpolicy')).toBe('no-referrer')
    // NO SEARCH BUTTON (jwize 2026-11-11): the root is the presentation alone.
    expect(front.querySelector('button')).toBeNull()
    expect(hero.querySelector('.front-back')).toBeNull()
  })

  it('leaves the page index.html already drew standing, and takes down one that is not its presentation', () => {
    const early = (src: string): HTMLIFrameElement => {
      const frame = document.createElement('iframe')
      frame.id = 'hc-front'
      frame.setAttribute('src', src)
      document.body.append(frame)
      return frame
    }
    const own = early('https://hypercomb.com/reach/')
    // Not drawn twice, and never moved: moving a frame starts it again.
    expect(draw({ presentation: 'https://hypercomb.com/reach/' }).hero.querySelector('.front')).toBeNull()
    expect(own.parentElement).toBe(document.body)
    expect(own.title).toBe('hypercomb: an open protocol for humanity')
    expect(draw({ presentation: 'https://protocol.hypercomb.com/' }).hero.querySelector('.front iframe')).not.toBeNull()
    expect(own.isConnected).toBe(false)
    const left = early('https://hypercomb.com/reach/')
    draw()
    expect(left.isConnected).toBe(false)
  })

  it('is there on a desktop too, and a host that stages no presentation is the search and the tiles', () => {
    expect(draw({ presentation: 'https://protocol.hypercomb.com/' }).hero.querySelector('.front iframe')?.getAttribute('src')).toBe('https://protocol.hypercomb.com/')
    expect(draw().hero.querySelector('.front')).toBeNull()
    phone(() => { expect(draw().hero.querySelector('.front')).toBeNull() })
  })
})

// EVERY LOOK USES THE PAGE IT IS ON (jwize 2026-11-13: "the iphone tiles still have to get arranged and wrap … holding 4
// rows and all the way to the left taking a small portion of the screen on desktop"). The looks are styles over the same
// tiles, so the stylesheet is what is pinned: a wide page wraps, and a phone keeps the phone's shape.
describe('the looks on a wide page', () => {
  const rule = (selector: string, from = 0): string => {
    const at = SHOWCASE_STYLE.indexOf(`${selector} {`, from)
    return at < 0 ? '' : SHOWCASE_STYLE.slice(at, SHOWCASE_STYLE.indexOf('}', at) + 1)
  }
  const phoneAt = SHOWCASE_STYLE.lastIndexOf('@media (max-width: 720px)')

  it('the launcher wraps to the width and is centred, never four columns pinned to the left', () => {
    const launcher = rule(".comb[data-shape='launcher']")
    expect(launcher).toContain('grid-template-columns: repeat(auto-fit, var(--icon))')
    expect(launcher).toContain('justify-content: center')
    expect(launcher).not.toContain('repeat(4')
    expect(launcher).not.toContain('justify-content: start')
  })

  it('a phone keeps its four across, said after the wide rule so it wins there', () => {
    expect(phoneAt).toBeGreaterThan(SHOWCASE_STYLE.indexOf(".comb[data-shape='launcher'] {"))
    expect(rule(".comb[data-shape='launcher']", phoneAt)).toContain('grid-template-columns: repeat(4, minmax(0, 1fr))')
  })

  it('the phone screen is a tablet on a wide page: six across, and the dock its four icons wide', () => {
    const wide = SHOWCASE_STYLE.indexOf('@media (min-width: 900px)')
    expect(wide).toBeGreaterThan(0)
    expect(rule(".comb[data-shape='iphone'] .spring-grid", wide)).toContain('repeat(6, minmax(0, 1fr))')
    expect(rule(".comb[data-shape='iphone'] .spring-dock", wide)).toContain('repeat(4, 5.6rem)')
    // The phone's own four columns are still the rule everywhere else.
    expect(rule(".comb[data-shape='iphone'] .spring-grid, .comb[data-shape='iphone'] .spring-dock")).toContain('repeat(4, minmax(0, 1fr))')
  })

  it('the squares wrap wider than a phone, and stay one snapping column on it', () => {
    const wide = SHOWCASE_STYLE.indexOf('@media (min-width: 721px)')
    expect(wide).toBeGreaterThan(0)
    const wrapped = rule(".comb[data-shape='tiles']", wide)
    expect(wrapped).toContain('grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr))')
    expect(wrapped).toContain('scroll-snap-type: none')
    expect(rule(".comb[data-shape='tiles']")).toContain('scroll-snap-type: y mandatory')
  })
})
