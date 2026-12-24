// @vitest-environment jsdom
//
// The journal's pages in the scene itself (D-47, D-49): on a wide surface as
// on a phone, and what is typed on them is kept however the scene is left.
import { afterEach, describe, expect, it } from 'vitest'
import { bootToday, type Journal } from '../../characterisation/today.test.js'
import { World, settle, sha256 } from '../../characterisation/world.test.js'

const JOURNAL = ['cigar-journal']
let world: World
let journal: Journal | undefined

async function open(width: number, height: number): Promise<void> {
  world = new World()
  world.screen.viewport = { width, height }
  world.hive.tile([...JOURNAL, 'scroll'])
  journal = await bootToday(world)
  await journal.open(JOURNAL)
  await settle()
}
const box = (): HTMLTextAreaElement | null => world.host?.querySelector<HTMLTextAreaElement>('.hc-journal-pages-edit textarea') ?? null

/** The app's own line that puts the pen on the page. */
const write = (): void => {
  world.host!.querySelector<HTMLElement>('[data-view="app"]')!.click()
  ;[...world.host!.querySelectorAll<HTMLElement>('.hc-journal-pages-press')].find(one => one.textContent === 'Write on the page')!.click()
}

afterEach(async () => { journal?.scene.markDisposed(); await settle(); journal = undefined })

describe('the pages in the scene', () => {
  for (const [width, height] of [[375, 812], [1440, 900], [2286, 781]] as const) {
    it(`opens on the chat at ${width} by ${height}, with no icon beside it and no pen down`, async () => {
      await open(width, height)
      expect(world.host!.querySelector<HTMLElement>('.hc-journal-pages-chat')?.hidden).toBe(false)
      expect(world.host!.querySelectorAll('.hc-journal-pages-icon')).toHaveLength(0)
      expect(box()).toBeNull()
      expect(world.box ?? null).toBeNull()
    })
  }

  it('makes no commit for a page opened to be written on and left as it was', async () => {
    await open(1440, 900)
    write()
    box()!.blur()
    await settle()
    expect(world.hive.commits).toHaveLength(0)
  })

  const ways: [string, () => unknown][] = [
    ['a walk to another tile', () => world.lineage.walk(['elsewhere'])],
    ['another view chosen', () => world.view.setMode('hexagons')],
    ['the queen\'s word "off"', () => journal!.queen.invoke('off')],
    ['the close button', () => { world.host?.querySelector<HTMLButtonElement>('.hc-journal-scene-close')?.click() }],
    ['the scene\'s bee disposed', () => journal!.scene.markDisposed()],
  ]
  for (const [way, leaveBy] of ways) {
    it(`keeps what is being typed when the scene is left by ${way}`, async () => {
      await open(1440, 900)
      write()
      box()!.value = 'Under the pen'
      await leaveBy()
      for (let i = 0; i < 4; i++) await settle()
      expect(world.hive.commits).toHaveLength(1)
      expect(world.hive.text(sha256('Under the pen'))).toBe('Under the pen')
    })
  }
})
