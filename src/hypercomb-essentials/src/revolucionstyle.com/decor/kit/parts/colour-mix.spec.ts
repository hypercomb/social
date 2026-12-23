// revolucionstyle.com/decor/kit/parts/colour-mix.spec.ts
//
// The one veil and the one blend: that each is the line four files wrote for
// themselves, and that neither holds or makes a colour of its own.
//
// The copies are written out below as their files held them at commit
// ef701554f. The units that own those files delete them; what they wrote
// stays pinned here.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { LOOK, MATERIAL_TINT, lookVar } from '../../look/journal-look.js'
import { blend, veil } from './colour-mix.js'

// ── the copies ────────────────────────────────────────────────────────

/** kit/picker-panel/picker-panel.ts 840 and 843; journal/choices/offer/offer-tag.ts 363-364. */
const drawerVeil = (colour: string, percent: number): string => `color-mix(in srgb,${colour} ${Math.round(percent)}%,transparent)`
const drawerBlend = (one: string, other: string, percent: number): string => `color-mix(in srgb,${one} ${Math.round(percent)}%,${other})`
/** journal/wall/wall-view.ts 168 and 170; journal/wall/door/door-face-view.ts 152-153. Not rounded. */
const wallVeil = (colour: string, percent: number): string => `color-mix(in srgb,${colour} ${percent}%,transparent)`
const wallBlend = (one: string, other: string, percent: number): string => `color-mix(in srgb,${one} ${percent}%,${other})`

const ROLE = `var(--journal-sunk,${LOOK.sunk})`
const BARE = lookVar('plate')
const TINT = MATERIAL_TINT.wood.pale

describe('the one veil and the one blend', () => {
  it('are the drawer\'s and the offer tag\'s, whatever they are given', () => {
    for (const colour of [ROLE, BARE, TINT]) {
      for (const percent of [0, 9, 18, 37.6, 45, 50, 92.5, 100]) {
        expect(veil(colour, percent)).toBe(drawerVeil(colour, percent))
        expect(blend(colour, ROLE, percent)).toBe(drawerBlend(colour, ROLE, percent))
      }
    }
  })

  it('are the wall\'s and the door\'s at every strength those two files ask for, which are whole', () => {
    // Every strength wall-view.ts and door-face-view.ts pass, in their 44 calls: each a whole number.
    for (const percent of [18, 22, 26, 30, 35, 38, 40, 45, 55, 60, 70, 72, 75, 90, 92, 95]) {
      expect(veil(BARE, percent)).toBe(wallVeil(BARE, percent))
      expect(blend(BARE, ROLE, percent)).toBe(wallBlend(BARE, ROLE, percent))
    }
  })

  it('a strength worked out from a sum is a whole percent, never a long fraction in a sheet', () => {
    expect(veil(TINT, 0.07 * 100)).toBe(`color-mix(in srgb,${TINT} 7%,transparent)`)
    expect(veil(TINT, 0.29 * 100)).toBe(`color-mix(in srgb,${TINT} 29%,transparent)`)
    expect(blend(TINT, ROLE, 100 / 3)).toBe(`color-mix(in srgb,${TINT} 33%,${ROLE})`)
  })

  it('neither holds a colour: every colour in what they give was handed to them', () => {
    const given = [ROLE, BARE, TINT]
    for (const colour of given) {
      for (const css of [veil(colour, 40), blend(colour, ROLE, 40)]) {
        let rest = css
        for (const one of [colour, ROLE]) rest = rest.split(one).join('')
        expect(rest).not.toMatch(/#[0-9a-f]{3,8}\b/i)
        expect(rest).not.toMatch(/\b(?:rgb|hsl|hwb|lab|lch|oklab|oklch)a?\(/i)
        expect(rest).not.toMatch(/\b(?:black|white|gr[ae]y)\b/i)
      }
    }
  })

  it('the file writes the mix twice, each time over the colours it is given, and no colour beside', () => {
    const code = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'colour-mix.ts'), 'utf8')
    const lines = code.split(/\r?\n/).filter(line => !/^\s*(?:\/\/|\/\*\*|\*)/.test(line))
    const written = lines.join('\n')
    expect(written.match(/color-mix\(/g)?.length).toBe(2)
    expect(written.match(/color-mix\(in srgb,\$\{/g)?.length).toBe(2)
    expect(written).not.toMatch(/(?<![\w.])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|\b0x[0-9a-f]{6}\b|\b(?:rgba?|hsla?|oklch|oklab)\(/i)
    expect(written).not.toMatch(/^import /m)
  })
})
