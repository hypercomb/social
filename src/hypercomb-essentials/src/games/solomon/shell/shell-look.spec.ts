// @vitest-environment jsdom
//
// games/solomon/shell/shell-look.spec.ts
//
// `/solomons-kingdom look` reaches the shell's own look view: the surface the drone
// registers is mounted by the shell under its tag before anything defines
// it, and the game's lazy shell defines it and opens it on the game's catalog.

import { afterEach, describe, expect, it } from 'vitest'
import { SOLOMONS_KINGDOM_CATALOG_KEY } from '../identity.js'
import { GAME_LOOK_TAG } from '../../look/game-look.js'
import { openShellLook } from './overlay.js'

afterEach(() => { document.body.replaceChildren() })

describe("the shell's look view", () => {
  it('opens on the game catalog once the game asks, though nothing defined it before', () => {
    const surface = document.createElement(GAME_LOOK_TAG)
    document.body.append(surface)
    expect(surface.hasAttribute('open')).toBe(false)
    openShellLook()
    expect(customElements.get(GAME_LOOK_TAG)).toBeDefined()
    expect(surface.hasAttribute('open')).toBe(true)
    expect(surface.getAttribute('catalog')).toBe(SOLOMONS_KINGDOM_CATALOG_KEY)
  })
})
