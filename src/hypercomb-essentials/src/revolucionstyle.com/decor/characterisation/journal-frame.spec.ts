// revolucionstyle.com/decor/characterisation/journal-frame.spec.ts
//
// CHARACTERISATION (W0-10a): the journal's frame and wiring TODAY: what it
// registers, what the queen's words do, the surface it mounts, its header and
// way out, its styles rule by rule, when it rebuilds and when it leaves a
// live scene alone, and how it gives up (journal-scene.drone.ts constructor,
// heartbeat, #reconcile, #giveUp, #frame, #chrome, #setActive,
// SCENE_CHROME_CSS; journal.queen.ts; decor.ts JOURNAL_*).
//
// Every later step of the carve must keep this file green; a step may change
// only the import paths in today.test.ts, and says so.
//
// RE-CUT after Wave 1 Stage 1A, which changed what is pinned here on purpose:
// the surface is painted in daylight with the look's --journal-* roles
// (W1-05), the way out is an icon button with no text (W1-05), the styles are
// the light chrome's, the shelf names' (W1-01) and the picker panel's (W1-07),
// and what is said on giving up is the frame's own words (journal.chrome.*).
// Each guard is as before.
//
// RE-CUT after Wave 1 Stage 1B, which changed two of the sheets on purpose:
// the writing box is a clear text area under the lines the text layout
// engine sets (W1-22, `.hc-journal-scene-writing-lines`), and the picker
// panel is the drawer of answer cards (`.hc-journal-picker*`). The frame's
// and the shelf names' sheets are read again unchanged. The guard is as
// before: every rule, by the same strict parser, at every moment.
//
// RE-CUT after Wave 1 Stage 1B's scene wiring (W1-27), which changed two
// things on purpose: the queen's "remove" is "unmark" (no sub-word may be a
// behaviour word of its own, and "remove" is the hive's word for removing
// tiles), and what cannot be shown no longer leaves at once: the frame shows
// its designed card (scene/chrome/chrome-states.ts) saying what failed, with
// "Try again" where trying again can help (not for no WebGL) and "Back to the
// hexagons". The card is the message, so nothing is said in the activity log
// for it. Each guard is as before: the mark comes off with the queen's word,
// and the scene never traps: the way back is always on the surface and goes
// back to the hexagons. While the card stands the view is up (`view:active`),
// so the hive is put away behind it and Back leaves it; leaving lets it go.
//
// RE-CUT after Wave 2's contract and scene package (W2-CT), which changed the
// writing box's sheet on purpose: the page is never lifted onto a plate (the
// `.lifted::before` rule is gone; a sheet too small to read is brought nearer
// by the stage itself), the words are clipped to the sheet by a leaf that
// carries the pen's stroke (`.leaf`), the caret is a nib (`.caret::after`),
// and the clear box under the lines draws no focus ring of its own
// (`textarea...:focus-visible`): the caret is where the writing is. The rules
// go from 116 to 118. The guard is as before: every rule, by the same strict
// parser, at every moment.
//
// RE-CUT after Wave 2's scene wiring (W2-17), which changed three things on
// purpose:
//   - `journal here` also makes the journal the tile's default view
//     (commands/view-default.ts, a `view:default` record of `{ view:
//     'journal' }`), so a marked tile opens as the journal when it is walked
//     into; said again, the default is already the journal's and is left as
//     it is. `unmark` takes that default off as well, only where it is the
//     journal's. The guards are as before: one mark, replaced not doubled,
//     and every journal mark off with "unmark".
//   - the surface carries the wall's row (scene/seams/post-press.ts
//     rowSheet): 26 more rules, 118 to 144; none of the others changed.
//   - the stage is made only once the entry's standing has been told
//     (post-press `stand`, awaited before the stage), which reads through
//     modules brought on first use. So the bare word waits for the stage as
//     `open` does, rather than a fixed number of turns; nothing else in that
//     case changed (it opens on the word, one stage, and closes on the next).

import { afterEach, describe, expect, it, vi } from 'vitest'
import { bootToday, type Journal } from './today.test.js'
import { FakeI18n, World, settle, sha256 } from './world.test.js'

// The desk itself is pinned here, not the pages over it (D-49).
vi.mock('../scene/seams/pages.js', async load => (await import('./desk-seen.test.js')).deskSeen(load))

const JOURNAL = ['cigar-journal']
const TRAITS = ['cigar', 'scroll', 'humidor', 'flavour', 'strength', 'wrapper', 'vitola', 'burn', 'draw', 'pairing']
const ICON = 'local_fire_department'

let world: World
let journal: Journal

afterEach(() => { journal?.close() })

async function boot(ready?: (world: World, keys: { i18nKey: string }) => void): Promise<Journal> {
  world = new World()
  world.hive.tile([...JOURNAL, 'scroll'])
  journal = await bootToday(world, keys => ready?.(world, keys))
  return journal
}

describe('what the journal registers', () => {
  it('answers each of the view\'s ten words with an artifact of that name', async () => {
    await boot()
    expect(journal.view.traits).toEqual(TRAITS)
    for (const word of TRAITS) expect(journal.registry.has(word), word).toBe(true)
    expect((await journal.registry.load(TRAITS)).map(artifact => artifact.name)).toEqual(TRAITS)
  })

  it('gives every seal the part its line opens with, the humidor naming the cigar', async () => {
    await boot()
    const seals = await journal.registry.load(TRAITS.slice(2))
    expect(seals.map(seal => [seal.name, seal.label, seal.aspect?.part, !!seal.aspect?.names])).toEqual([
      ['humidor', 'Cigar', 'Cigar', true],
      ['flavour', 'Flavour', 'Flavour', false],
      ['strength', 'Strength', 'Strength', false],
      ['wrapper', 'Wrapper', 'Wrapper', false],
      ['vitola', 'Vitola', 'Vitola', false],
      ['burn', 'Burn', 'Burn', false],
      ['draw', 'Draw', 'Draw', false],
      ['pairing', 'Pairing', 'Pairing', false],
    ])
  })

  it('declares the view to the hive: its word, its mark, its traits and its queen', async () => {
    await boot()
    expect(world.visuals.get('journal')).toMatchObject({
      view: 'journal',
      slashCommand: '/journal',
      iconName: ICON,
      toggleIcon: ICON,
      behavior: 'render',
      decorationKind: 'visual:journal:scene',
      labelKey: 'view.journal',
      descriptionKey: 'view.journal.description',
      queenKey: '@revolucionstyle.com/JournalQueenBee',
      traits: TRAITS,
      attachable: true,
      scope: 'node',
      pheromones: ['platform:desktop', 'platform:mobile'],
    })
    expect(journal.view.kind).toBe('visual:journal:scene')
  })

  it('lights the journal\'s kind once on a hive that keeps an on-list, and leaves a hive that opened dark alone', async () => {
    const ON = 'hc:behavior-global-on', SEEDED = 'hc:behavior-seeded'
    try {
      await boot()
      expect(localStorage.getItem(ON)).toBeNull()
      expect(localStorage.getItem(SEEDED)).toBeNull()
      journal.close()

      localStorage.setItem(ON, JSON.stringify(['visual:cubes:scene']))
      await boot()
      expect(JSON.parse(localStorage.getItem(ON) ?? 'null')).toEqual(['visual:cubes:scene', 'visual:journal:scene'])
      expect(JSON.parse(localStorage.getItem(SEEDED) ?? 'null')).toEqual(['journal-scene'])
      journal.close()

      // Lit once: put out again by the participant, it stays out.
      localStorage.setItem(ON, JSON.stringify(['visual:cubes:scene']))
      await boot()
      expect(JSON.parse(localStorage.getItem(ON) ?? 'null')).toEqual(['visual:cubes:scene'])
    } finally {
      for (const key of [ON, SEEDED, 'hc:behavior-global-off']) localStorage.removeItem(key)
    }
  })

  it('registers the page slot, with no triggers', async () => {
    await boot()
    expect(world.slots.slots).toContainEqual({ slot: 'page', triggers: [] })
  })

  it('takes the back gesture for the journal, and gives it up when its bee is disposed', async () => {
    await boot()
    expect(world.back.entries.map(entry => entry.owner)).toEqual(['journal'])
    journal.scene.markDisposed()
    expect(world.back.entries).toEqual([])
  })

  it('says the view is active while the scene is up, and not once it is down', async () => {
    await boot()
    await journal.open(JOURNAL)
    expect(world.modes.log).toEqual(['enter view:active journal'])
    world.view.setMode('hexagons')
    await settle()
    expect(world.modes.log).toEqual(['enter view:active journal', 'exit view:active journal'])
  })
})

describe('the queen\'s words', () => {
  it('answers to "journal", with "here", "unmark" and "off" among its words', async () => {
    await boot()
    expect(journal.queen.command).toBe('journal')
    expect(journal.queen.options).toEqual(expect.arrayContaining(['here', 'unmark', 'off']))
  })

  it('opens the scene on the tile stood on with the bare word, and closes it with the next', async () => {
    await boot()
    world.lineage.stand(JOURNAL)
    await journal.queen.invoke('')
    expect(world.view.mode).toBe('journal')
    // The stage follows the entry's standing (W2-17): waited for, as `open` does.
    await vi.waitFor(() => { if (!world.stages.length) throw new Error('the scene is still opening') }, { timeout: 5000, interval: 2 })
    await settle()
    expect(world.view.mode).toBe('journal')
    expect(world.stages).toHaveLength(1)

    await journal.queen.invoke('')
    await settle()
    expect(world.view.mode).toBe('hexagons')
    expect(world.host).toBeNull()
  })

  it('goes back to the hexagons with "off" or "close", and stays there', async () => {
    await boot()
    await journal.open(JOURNAL)
    await journal.queen.invoke('off')
    await settle()
    expect(world.view.mode).toBe('hexagons')
    await journal.queen.invoke('off')
    expect(world.view.mode).toBe('hexagons')

    await journal.open(JOURNAL)
    await journal.queen.invoke('close')
    await settle()
    expect(world.view.mode).toBe('hexagons')
  })

  it('marks the tile stood on to open as the scene with "here"', async () => {
    await boot()
    world.lineage.stand(JOURNAL)
    await journal.queen.invoke('here')

    const record = { kind: 'visual:journal:scene', appliesTo: JOURNAL, payload: { version: 1 }, mark: 'persistent' }
    const sig = sha256(JSON.stringify(record))
    // W2-17: and the tile's default view is the journal, so it opens on walk-in.
    const opens = { kind: 'view:default', appliesTo: JOURNAL, payload: { view: 'journal' }, mark: 'persistent' }
    const opensSig = sha256(JSON.stringify(opens))
    expect(world.hive.text(sig)).toBe(JSON.stringify(record))
    expect(world.hive.text(opensSig)).toBe(JSON.stringify(opens))
    expect(world.hive.slotEdits).toEqual([
      { op: 'append', segments: JOURNAL, slot: 'decorations', sig },
      { op: 'append', segments: JOURNAL, slot: 'decorations', sig: opensSig },
    ])
    expect(world.hive.layerAt(JOURNAL)?.['decorations']).toEqual([sig, opensSig])
    expect(journal.emitted).toEqual([
      { effect: 'decorations:changed', payload: { segments: JOURNAL, op: 'append', sig, viaUpdate: true } },
      { effect: 'decorations:changed', payload: { segments: JOURNAL, op: 'append', sig: opensSig, viaUpdate: true } },
      { effect: 'activity:log', payload: { message: 'This tile opens as a journal scene now', icon: ICON } },
    ])
    // A mark is not a view: the hive is still showing the hexagons.
    expect(world.view.mode).toBe('hexagons')
  })

  it('replaces the mark it made before when "here" is said again', async () => {
    await boot()
    world.lineage.stand(JOURNAL)
    await journal.queen.invoke('here')
    const sig = world.hive.slotEdits[0]!.sig
    const opensSig = world.hive.slotEdits[1]!.sig
    await journal.queen.invoke('here')

    // The mark is replaced; the default, already the journal's, is left alone (W2-17).
    expect(journal.emitted.filter(({ effect }) => effect === 'decorations:changed').map(({ payload }) => payload)).toEqual([
      { segments: JOURNAL, op: 'append', sig, viaUpdate: true },
      { segments: JOURNAL, op: 'append', sig: opensSig, viaUpdate: true },
      { segments: JOURNAL, op: 'removeSig', sig },
      { segments: JOURNAL, op: 'append', sig, viaUpdate: true },
    ])
    expect([...(world.hive.layerAt(JOURNAL)?.['decorations'] as string[] | undefined) ?? []].sort()).toEqual([sig, opensSig].sort())
  })

  it('takes every journal mark off the tile with "unmark", and says so only when there was one', async () => {
    await boot()
    world.lineage.stand(JOURNAL)
    await journal.queen.invoke('unmark')
    expect(world.hive.slotEdits).toEqual([])
    expect(journal.emitted).toEqual([])

    await journal.queen.invoke('here')
    const sig = world.hive.slotEdits[0]!.sig
    const opensSig = world.hive.slotEdits[1]!.sig
    await journal.queen.invoke('unmark')
    // The mark, then the journal's default it brought (W2-17).
    expect(world.hive.slotEdits.slice(-2)).toEqual([
      { op: 'remove', segments: JOURNAL, slot: 'decorations', sig },
      { op: 'remove', segments: JOURNAL, slot: 'decorations', sig: opensSig },
    ])
    expect(world.hive.layerAt(JOURNAL)?.['decorations']).toEqual([])
    expect(journal.emitted.at(-1)).toEqual({ effect: 'activity:log', payload: { message: 'The journal scene is off this tile', icon: ICON } })
  })
})

describe('the surface', () => {
  it('mounts one surface between the rails, a daylit room behind a clear canvas', async () => {
    await boot()
    const stage = await journal.open(JOURNAL)
    const host = world.host!

    expect(host.parentElement).toBe(document.body)
    expect(document.querySelectorAll('#hc-journal-scene-host')).toHaveLength(1)
    expect(host.hasAttribute('data-consumes-wheel')).toBe(true)
    // W1-05 (light chrome): the surface carries the look's roles as
    // --journal-* variables and is painted in daylight, the ground washed
    // lighter a little above the middle (scene/chrome/chrome-sheet.ts
    // frameStyle). Where it stands is as before.
    expect(host.style.cssText).toBe(
      'position: fixed; top: 0px; bottom: 0px; left: var(--hc-inset-left,0px); right: var(--hc-inset-right,0px); ' +
      'z-index: 150; overflow: hidden; ' +
      '--journal-ground: #f8f3e8; --journal-ground-lit: #fffdf7; --journal-ground-far: #efe7d6; ' +
      '--journal-plate: #fffdf7; --journal-sunk: #efe7d6; ' +
      '--journal-ink-loud: #31241a; --journal-ink-plain: #5c4630; --journal-ink-quiet: #74603f; ' +
      '--journal-hairline: #b8933f; --journal-gilt: #8b651b; ' +
      '--journal-accent-fill: #f4ac03; --journal-accent-ink: #111111; ' +
      '--journal-name-red: #7a1616; --journal-alert: #a63410; --journal-shadow: #3a2a1c; --journal-smoke: #8b95a1; ' +
      '--journal-light-key: #fff7ea; --journal-light-fill: #ffe8cc; --journal-light-rim: #f1f5ff; ' +
      '--journal-light-sky: #fffaf0; --journal-light-bounce: #eadfc8; ' +
      'color: rgb(92, 70, 48); background-color: rgb(248, 243, 232); ' +
      'background-image: radial-gradient(at 50% 38%, rgb(255, 253, 247) 0%, rgb(248, 243, 232) 55%, rgb(239, 231, 214) 100%);',
    )
    expect(stage.host).toBe(host)
  })

  it('heads the page with the tile\'s name read as words, and a way out', async () => {
    await boot()
    await journal.open(['my_cigar--journal'])
    const header = world.header!

    expect(header.tagName).toBe('H1')
    expect(header.parentElement).toBe(world.host)
    expect(header.textContent).toBe('my cigar journal')

    // W1-05: the way out is an icon button. Its mark is drawn (an svg hidden
    // from assistive tools), so it has no text; its words are its name.
    const close = world.host!.querySelector<HTMLButtonElement>('.hc-journal-scene-close')!
    expect([close.tagName, close.type, close.textContent, close.title, close.getAttribute('aria-label')])
      .toEqual(['BUTTON', 'button', '', 'Leave the journal', 'Leave the journal'])
    const mark = close.querySelector('svg')
    expect([mark?.getAttribute('aria-hidden'), mark?.getAttribute('focusable')]).toEqual(['true', 'false'])
    close.click()
    await settle()
    expect(world.view.mode).toBe('hexagons')
    expect(world.host).toBeNull()
  })

  it('heads the page with the view\'s own name where no tile is stood on', async () => {
    await boot()
    await journal.open([])
    expect(world.header?.textContent).toBe('Journal')
  })

  it('heads the page with the view\'s name in the participant\'s language', async () => {
    await boot((w, keys) => w.ioc.register(keys.i18nKey, new FakeI18n({ 'view.journal': 'Diario' })))
    const stage = await journal.open([])
    expect(world.header?.textContent).toBe('Diario')
    stage.press('scroll', 'write')
    await settle()
    expect(world.box?.getAttribute('aria-label')).toBe('Diario')
  })

  it('invites in the participant\'s language when the page is empty', async () => {
    await boot((w, keys) => w.ioc.register(keys.i18nKey, new FakeI18n({ 'view.journal.scroll.invite': 'Escribe aquí' })))
    const stage = await journal.open(JOURNAL)
    expect(stage.said.get('scroll')).toEqual({ words: '', invitation: 'Escribe aquí' })
  })

  it('keeps today\'s styles, rule by rule, while each part of the chrome is up', async () => {
    await boot()
    // The sheets are read at each moment a part of the chrome is up (the
    // frame, the writing box, the decisions panel), since a part may bring its
    // own sheet and take it away with it.
    const moments: string[] = []
    const look = (): void => {
      moments.push([...document.querySelectorAll('style')].map(style => style.textContent ?? '').join('\n'))
    }

    const stage = await journal.open(JOURNAL)
    look()
    stage.press('scroll', 'write')
    await settle()
    expect(world.box).not.toBeNull()
    look()
    world.box!.blur()
    await settle()
    stage.press('strength', 'use')
    await settle()
    expect(world.host?.querySelector('.hc-journal-scene-choices')).not.toBeNull()
    look()

    // Today's hundred and fifty-three rules, counting each selector of a list,
    // each rule inside an @media and each keyframe stop: re-cut after Wave 3
    // (the picker's answers are the kit's cards, W3-R04; the wall's row is
    // the one wall card under its band, W3-R12; the drawer's pull is pushed
    // in by a tap, MS2 defect 4), and again for the answers as rows of a list
    // and the writing box's rail and offered rows (D-45), and for the ruler
    // under an answer that comes in stops (D-56), and for the Thirds button
    // on the writing box's rail, drawn only where a room gives its word (D-55).
    expect(Object.keys(rules(TODAY_CSS))).toHaveLength(153)
    expect(seen(moments)).toEqual(rules(TODAY_CSS))
  })
})

describe('what is shown, and when it is made again', () => {
  it('asks the stage for the view\'s words in order', async () => {
    await boot()
    const stage = await journal.open(JOURNAL)
    expect(stage.asked).toEqual(TRAITS)
  })

  it('leaves a live scene alone when nothing it shows has changed', async () => {
    await boot()
    const stage = await journal.open(JOURNAL)
    const host = world.host

    journal.emit('decorations:changed', { segments: JOURNAL })
    journal.registry.dispatchEvent(new CustomEvent('change'))
    await journal.scene.pulse('')
    await settle()

    expect(world.stages).toHaveLength(1)
    expect(stage.disposed).toBe(false)
    expect(world.host).toBe(host)
  })

  it('brings a word given to the tile into the scene once something answers to it', async () => {
    await boot()
    world.traits.give(JOURNAL, 'ashtray', 'cigar')
    await journal.open(JOURNAL)
    expect(world.stage.asked).toEqual(TRAITS)

    journal.registry.add({ name: 'ashtray', label: 'an ashtray', make: () => { throw new Error('not made here') } })
    await settle()
    expect(world.stages).toHaveLength(2)
    expect(world.stages[0]!.disposed).toBe(true)
    expect(world.stage.asked).toEqual([...TRAITS, 'ashtray'])
  })

  it('makes the scene again for the tile walked to', async () => {
    await boot()
    await journal.open(JOURNAL)
    world.lineage.walk(['another-journal'])
    await settle()

    expect(world.stages).toHaveLength(2)
    expect(world.stages[0]!.disposed).toBe(true)
    expect(world.header?.textContent).toBe('another journal')
    expect(document.querySelectorAll('#hc-journal-scene-host')).toHaveLength(1)
  })

  it('takes everything down when another view is chosen', async () => {
    await boot()
    const stage = await journal.open(JOURNAL)
    world.view.setMode('hexagons')
    await settle()

    expect(stage.disposed).toBe(true)
    expect(world.host).toBeNull()
  })

  it('lets Escape be when the journal is not the view', async () => {
    await boot()
    const pressed = world.key('Escape')
    expect(pressed.defaultPrevented).toBe(false)
    expect(world.view.set).toEqual([])
  })
})

describe('never trapped', () => {
  // The frame's own words (scene/chrome/words/words.json): a card titled for
  // what failed, no WebGL told apart from the other three, which say one
  // thing; "Try again" where it can help, the entry read as a page where the
  // scene cannot be drawn (W3-12 F24), and always the way back.
  const NOT_DRAWN = 'The journal could not be drawn here'
  const WEBGL = 'This browser is not giving the journal its 3D'
  const RETRY = 'Try again'
  const BACK = 'Back to the hexagons'
  const PAGE = 'Read it as a page'
  const failures: [string, World['stageWill'] | 'none', string, string[]][] = [
    ['no WebGL', 'webgl', WEBGL, [PAGE, BACK]],
    ['a renderer that cannot be made', 'renderer', NOT_DRAWN, [RETRY, PAGE, BACK]],
    ['a stage that throws', 'throw', NOT_DRAWN, [RETRY, PAGE, BACK]],
    ['nothing that came up', 'none', NOT_DRAWN, [RETRY, PAGE, BACK]],
  ]
  const card = (): HTMLElement | null =>
    world.host?.querySelector<HTMLElement>('.hc-journal-scene-state:not([data-state="loading"])') ?? null

  for (const [what, will, title, offered] of failures) {
    it(`shows the way back to the hexagons with ${what}, and says why on the card`, async () => {
      await boot()
      if (will === 'none') TRAITS.forEach(word => world.refuse.add(word))
      else world.stageWill = will
      world.lineage.stand(JOURNAL)
      world.view.setMode('journal')
      await vi.waitFor(() => { if (!card()) throw new Error('the scene is still opening') }, { timeout: 5000, interval: 2 })
      await settle()

      expect(world.view.mode).toBe('journal')
      expect(card()!.getAttribute('data-state')).toBe('error')
      expect(card()!.getAttribute('role')).toBe('alert')
      expect(card()!.querySelector('.hc-journal-scene-state-title')?.textContent).toBe(title)
      const buttons = [...card()!.querySelectorAll('button')]
      expect(buttons.map(button => button.textContent)).toEqual(offered)
      // The card stands until it is left, so the view is up while it does:
      // the hive is put away behind it and Back leaves it.
      expect(world.modes.log).toEqual(['enter view:active journal'])
      for (const stage of world.stages) expect(stage.disposed).toBe(true)
      if (will === 'throw') expect(world.warned.some(args => args[0] === '[journal-scene] the scene could not be made:')).toBe(true)

      buttons.find(button => button.textContent === BACK)!.click()
      await settle()
      expect(world.view.mode).toBe('hexagons')
      expect(world.host).toBeNull()
      expect(journal.emitted.filter(({ effect }) => effect === 'activity:log')).toEqual([])
      expect(world.modes.log).toEqual(['enter view:active journal', 'exit view:active journal'])
    })
  }
})

// ── today's styles ────────────────────────────────────────────────────

/** The scene's style sheets as they are today, copied here so a move cannot
 *  change them unseen. Re-read from the real chrome after Wave 1 Stage 1A
 *  (W1-05 light chrome, W1-01 stage v2, W1-07 picker panel), the writing
 *  box and the decisions again after Stage 1B (W1-22 the lines over the box,
 *  the picker drawer), and the writing box again after Wave 2 (W2-CT: no
 *  plate, the leaf, the nib caret, no focus ring on the clear box), in the
 *  order the parts give them to the surface:
 *    the frame       scene/chrome/chrome-sheet.ts chromeSheet(LOOK)
 *    the shelf names scene/seams/layout.ts LAYOUT_CSS
 *    the writing box scene/writing/writing-desk.ts WRITING_CSS
 *    the decisions   kit/picker-panel/picker-panel.ts PICKER_CSS (the panel
 *                    the seals open since W1-07, a drawer of cards since
 *                    Stage 1B; its rules are the picker's own,
 *                    `.hc-journal-picker*`, where the bare listbox's were
 *                    `.hc-journal-scene-choices*`)
 *    the wall's row  scene/seams/post-press.ts rowSheet(LOOK) (W2-17) */
const TODAY_CSS = `
#hc-journal-scene-host canvas{z-index:1}
#hc-journal-scene-host .hc-journal-scene-header{position:absolute;z-index:0;top:calc(11% + env(safe-area-inset-top,0px));left:0.5rem;margin:0 0.5rem 0 0;max-width:92%;box-sizing:border-box;padding:0 0.5rem 0.5rem;text-align:center;white-space:normal;overflow-wrap:anywhere;hyphens:auto;text-wrap:balance;color:var(--journal-ink-loud);font:600 2.5rem/1.15 "Source Serif 4","Iowan Old Style",Georgia,serif;border-bottom:0.0625rem solid var(--journal-hairline);pointer-events:none}
#hc-journal-scene-host .hc-journal-scene-close{position:absolute;z-index:6;top:calc(0.75rem + env(safe-area-inset-top,0px));right:calc(0.75rem + env(safe-area-inset-right,0px));box-sizing:border-box;width:2.75rem;height:2.75rem;display:flex;align-items:center;justify-content:center;padding:0;border-radius:50%;background:var(--journal-plate);border:0.0625rem solid var(--journal-gilt);color:var(--journal-ink-loud);box-shadow:0.03125rem 0.0625rem 0.125rem 0rem rgba(58,42,28,0.08),0.1875rem 0.625rem 1.5rem -0.75rem rgba(58,42,28,0.28);cursor:pointer;transition:background-color 130ms cubic-bezier(0.2,0.7,0.2,1),box-shadow 130ms cubic-bezier(0.2,0.7,0.2,1)}
#hc-journal-scene-host .hc-journal-scene-close svg{width:1.5rem;height:1.5rem;display:block}
#hc-journal-scene-host .hc-journal-scene-close:hover{background:var(--journal-sunk);box-shadow:0.0625rem 0.125rem 0.1875rem 0rem rgba(58,42,28,0.1),0.375rem 1.125rem 2.125rem -0.875rem rgba(58,42,28,0.4)}
#hc-journal-scene-host .hc-journal-scene-close:active{box-shadow:0.03125rem 0.0625rem 0.125rem 0rem rgba(58,42,28,0.14)}
#hc-journal-scene-host .hc-journal-scene-close:focus-visible{outline:0.125rem solid #8b651b;outline-offset:0.1875rem;box-shadow:0 0 0 0.4375rem #fffdf7,0.03125rem 0.0625rem 0.125rem 0rem rgba(58,42,28,0.08),0.1875rem 0.625rem 1.5rem -0.75rem rgba(58,42,28,0.28)}
#hc-journal-scene-host .hc-journal-scene-said{position:absolute;width:0.0625rem;height:0.0625rem;margin:0;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
#hc-journal-scene-host .hc-journal-scene-state{position:absolute;inset:0;z-index:5;box-sizing:border-box;display:flex;align-items:center;justify-content:center;padding:calc(4rem + env(safe-area-inset-top,0px)) 1rem 1.5rem;overflow:auto}
#hc-journal-scene-host .hc-journal-scene-state[data-state="loading"]{pointer-events:none;animation:hc-journal-scene-arrive 130ms cubic-bezier(0.2,0.7,0.2,1) 400ms both}
#hc-journal-scene-host .hc-journal-scene-state-card{box-sizing:border-box;width:100%;max-width:32rem;display:flex;flex-direction:column;align-items:flex-start;gap:0.75rem;padding:1.5rem;text-align:start;color:var(--journal-ink-plain)}
#hc-journal-scene-host .hc-journal-scene-state[data-state="empty"] .hc-journal-scene-state-card{background:var(--journal-plate);border-radius:var(--hc-radius-card,0.1875rem);box-shadow:0.03125rem 0.0625rem 0.125rem 0rem rgba(58,42,28,0.08),0.1875rem 0.625rem 1.5rem -0.75rem rgba(58,42,28,0.28)}
#hc-journal-scene-host .hc-journal-scene-state[data-state="error"] .hc-journal-scene-state-card{background:var(--journal-plate);border-radius:var(--hc-radius-card,0.1875rem);box-shadow:0.03125rem 0.0625rem 0.125rem 0rem rgba(58,42,28,0.08),0.1875rem 0.625rem 1.5rem -0.75rem rgba(58,42,28,0.28)}
#hc-journal-scene-host .hc-journal-scene-state[data-state="loading"] .hc-journal-scene-state-card{align-items:center;text-align:center}
#hc-journal-scene-host .hc-journal-scene-state-mark{width:2.5rem;height:2.5rem;flex:none;color:var(--journal-gilt)}
#hc-journal-scene-host .hc-journal-scene-state[data-state="error"] .hc-journal-scene-state-mark{color:var(--journal-alert)}
#hc-journal-scene-host .hc-journal-scene-state-title{margin:0;color:var(--journal-ink-loud);font:600 1.5rem/1.2 "Source Serif 4","Iowan Old Style",Georgia,serif;overflow-wrap:anywhere}
#hc-journal-scene-host .hc-journal-scene-state[data-state="error"] .hc-journal-scene-state-title{color:var(--journal-alert)}
#hc-journal-scene-host .hc-journal-scene-state[data-state="loading"] .hc-journal-scene-state-title{padding-bottom:0.5rem;border-bottom:0.0625rem solid var(--journal-hairline)}
#hc-journal-scene-host .hc-journal-scene-state-body{margin:0;color:var(--journal-ink-plain);font:400 1rem/1.55 "Source Serif 4","Iowan Old Style",Georgia,serif;overflow-wrap:anywhere}
#hc-journal-scene-host .hc-journal-scene-state[data-state="loading"] .hc-journal-scene-state-body{color:var(--journal-ink-quiet);font:italic 400 0.875rem/1.4 "Source Serif 4","Iowan Old Style",Georgia,serif}
#hc-journal-scene-host .hc-journal-scene-state-command{display:inline-block;margin:0;padding:0 0.5rem;border-radius:var(--hc-radius-control,0.125rem);background:var(--journal-sunk);color:var(--journal-ink-loud);font:500 0.9375rem/1.25 Inter,"Segoe UI Variable",ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;white-space:nowrap;unicode-bidi:isolate;direction:ltr}
#hc-journal-scene-host .hc-journal-scene-state-actions{display:flex;flex-wrap:wrap;gap:0.5rem;margin-top:0.5rem}
#hc-journal-scene-host .hc-journal-scene-state-primary{box-sizing:border-box;min-width:2.75rem;min-height:2.75rem;padding:0.5rem 1rem;font:500 0.9375rem/1.25 Inter,"Segoe UI Variable",ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;white-space:normal;text-align:center;border:0.0625rem solid var(--journal-gilt);border-radius:var(--hc-radius-control,0.125rem);cursor:pointer;transition:background-color 130ms cubic-bezier(0.2,0.7,0.2,1),box-shadow 130ms cubic-bezier(0.2,0.7,0.2,1);background:var(--journal-accent-fill);color:var(--journal-accent-ink)}
#hc-journal-scene-host .hc-journal-scene-state-secondary{box-sizing:border-box;min-width:2.75rem;min-height:2.75rem;padding:0.5rem 1rem;font:500 0.9375rem/1.25 Inter,"Segoe UI Variable",ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;white-space:normal;text-align:center;border:0.0625rem solid var(--journal-gilt);border-radius:var(--hc-radius-control,0.125rem);cursor:pointer;transition:background-color 130ms cubic-bezier(0.2,0.7,0.2,1),box-shadow 130ms cubic-bezier(0.2,0.7,0.2,1);background:var(--journal-plate);color:var(--journal-ink-loud)}
#hc-journal-scene-host .hc-journal-scene-state-primary:hover{box-shadow:0.0625rem 0.125rem 0.1875rem 0rem rgba(58,42,28,0.1),0.375rem 1.125rem 2.125rem -0.875rem rgba(58,42,28,0.4)}
#hc-journal-scene-host .hc-journal-scene-state-secondary:hover{background:var(--journal-sunk)}
#hc-journal-scene-host .hc-journal-scene-state-primary:active{box-shadow:0.03125rem 0.0625rem 0.125rem 0rem rgba(58,42,28,0.14)}
#hc-journal-scene-host .hc-journal-scene-state-secondary:active{box-shadow:0.03125rem 0.0625rem 0.125rem 0rem rgba(58,42,28,0.14)}
#hc-journal-scene-host .hc-journal-scene-state-primary:focus-visible{outline:0.125rem solid #8b651b;outline-offset:0.1875rem}
#hc-journal-scene-host .hc-journal-scene-state-secondary:focus-visible{outline:0.125rem solid #8b651b;outline-offset:0.1875rem}
@keyframes hc-journal-scene-arrive{from{opacity:0}}
@keyframes hc-journal-scene-arrive{to{opacity:1}}
@media (prefers-reduced-motion:reduce){#hc-journal-scene-host .hc-journal-scene-close{transition:none}}
@media (prefers-reduced-motion:reduce){#hc-journal-scene-host .hc-journal-scene-state-primary{transition:none}}
@media (prefers-reduced-motion:reduce){#hc-journal-scene-host .hc-journal-scene-state-secondary{transition:none}}
#hc-journal-scene-host .hc-journal-scene-aspect{position:absolute;z-index:0;transform:translateY(-50%);color:var(--journal-ink-quiet,#b89a55);font-family:"Source Serif 4","Iowan Old Style",Georgia,serif;letter-spacing:.14em;text-transform:uppercase;white-space:nowrap;pointer-events:none;opacity:.8}
#hc-journal-scene-host .hc-journal-scene-wall-row{position:absolute;z-index:4;display:grid;justify-items:center;width:15rem;max-width:calc(100% - 3rem);min-height:2.75rem;padding:0.5rem;margin:0;border:0;background:none;color:var(--journal-ink-plain);font:italic 400 0.875rem/1.4 "Source Serif 4","Iowan Old Style",Georgia,serif;text-align:start;cursor:pointer;-webkit-tap-highlight-color:transparent;left:calc(1.5rem + env(safe-area-inset-left,0px));bottom:calc(1.5rem + env(safe-area-inset-bottom,0px));top:auto;right:auto}
#hc-journal-scene-host .hc-journal-scene-wall-row[hidden]{display:none}
#hc-journal-scene-host .hc-journal-scene-wall-row[data-fit="none"]{display:none}
#hc-journal-scene-host .hc-journal-scene-wall-row[data-corner="bottom-left"]{left:calc(1.5rem + env(safe-area-inset-left,0px));bottom:calc(1.5rem + env(safe-area-inset-bottom,0px));top:auto;right:auto}
#hc-journal-scene-host .hc-journal-scene-wall-row[data-corner="bottom-right"]{right:calc(1.5rem + env(safe-area-inset-right,0px));bottom:calc(1.5rem + env(safe-area-inset-bottom,0px));top:auto;left:auto}
#hc-journal-scene-host .hc-journal-scene-wall-row[data-corner="top-left"]{left:calc(1.5rem + env(safe-area-inset-left,0px));top:calc(1.5rem + env(safe-area-inset-top,0px));bottom:auto;right:auto}
#hc-journal-scene-host .hc-journal-scene-wall-row[data-fit="small"]{width:8.5rem;padding:0.25rem}
#hc-journal-scene-host .hc-journal-scene-wall-row[data-fit="small"][data-corner="bottom-left"]{left:calc(0.75rem + env(safe-area-inset-left,0px));bottom:calc(0.75rem + env(safe-area-inset-bottom,0px))}
#hc-journal-scene-host .hc-journal-scene-wall-row[data-fit="small"][data-corner="bottom-right"]{right:calc(0.75rem + env(safe-area-inset-right,0px));bottom:calc(0.75rem + env(safe-area-inset-bottom,0px))}
#hc-journal-scene-host .hc-journal-scene-wall-row[data-fit="small"][data-corner="top-left"]{left:calc(0.75rem + env(safe-area-inset-left,0px));top:calc(0.75rem + env(safe-area-inset-top,0px))}
#hc-journal-scene-host .hc-journal-scene-wall-row:focus{outline:none}
#hc-journal-scene-host .hc-journal-scene-wall-row:focus-visible{outline:0.125rem solid #8b651b;outline-offset:0.1875rem;box-shadow:0 0 0 0.4375rem #fffdf7;border-radius:var(--hc-radius-card,0.1875rem)}
#hc-journal-scene-host .hc-journal-scene-wall-row .hc-journal-scene-wall-row-pile{display:grid;width:100%;padding:0.5rem 0.5rem 0}
#hc-journal-scene-host .hc-journal-scene-wall-row .hc-journal-scene-wall-row-card{grid-area:1/1;display:flex;width:100%;transform-origin:20% 80%;rotate:calc(var(--fan,0) * -3deg);translate:calc(var(--fan,0) * 0.3rem) calc(var(--fan,0) * -0.2rem)}
#hc-journal-scene-host .hc-journal-scene-wall-row:hover .hc-journal-scene-wall-row-card{box-shadow:inset 0.0625rem 0.0625rem 0 var(--journal-plate,#fffdf7),inset -0.0625rem -0.0625rem 0 color-mix(in srgb,var(--journal-shadow,#3a2a1c) 18%,transparent),0.0625rem 0.125rem 0.1875rem 0rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 10%,transparent),0.375rem 1.125rem 2.125rem -0.875rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 40%,transparent)}
#hc-journal-scene-host .hc-journal-scene-wall-row:focus-visible .hc-journal-scene-wall-row-card{box-shadow:inset 0.0625rem 0.0625rem 0 var(--journal-plate,#fffdf7),inset -0.0625rem -0.0625rem 0 color-mix(in srgb,var(--journal-shadow,#3a2a1c) 18%,transparent),0.0625rem 0.125rem 0.1875rem 0rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 10%,transparent),0.375rem 1.125rem 2.125rem -0.875rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 40%,transparent)}
@media (prefers-reduced-motion: no-preference){#hc-journal-scene-host .hc-journal-scene-wall-row:hover .hc-journal-scene-wall-row-card:last-child{--hc-rise:-0.5rem}}
@media (prefers-reduced-motion: no-preference){#hc-journal-scene-host .hc-journal-scene-wall-row:focus-visible .hc-journal-scene-wall-row-card:last-child{--hc-rise:-0.5rem}}
#hc-journal-scene-host .hc-journal-scene-wall-row .hc-journal-scene-wall-row-band{position:relative;z-index:4;width:calc(100% + 0.75rem);margin-top:-0.75rem}
#hc-journal-scene-host .hc-journal-scene-wall-row .hc-journal-scene-wall-row-band .hc-band-name{font-size:1rem;line-height:1.2}
#hc-journal-scene-host .hc-journal-scene-wall-row[data-fit="small"] .hc-journal-scene-wall-row-band{display:none}
#hc-journal-scene-host .hc-journal-scene-wall-row[data-fit="small"] .hc-journal-scene-wall-row-card :is(.hc-journal-card-note{display:none}
@media (prefers-reduced-motion: reduce){#hc-journal-scene-host .hc-journal-scene-wall-row .hc-journal-scene-wall-row-card{transition:none}}
#hc-journal-scene-host .hc-journal-scene-writing{position:absolute;z-index:3;margin:0;padding:0;border:0;outline:0;resize:none;overflow:hidden;background:transparent;color:transparent;caret-color:transparent;font-style:italic;font-family:"Segoe Script","Bradley Hand","Snell Roundhand","Apple Chancery","Brush Script MT","Source Serif 4","Iowan Old Style",Georgia,serif;box-sizing:border-box}
#hc-journal-scene-host textarea.hc-journal-scene-writing:focus-visible{outline:0}
#hc-journal-scene-host .hc-journal-scene-writing::placeholder{color:transparent}
#hc-journal-scene-host .hc-journal-scene-writing::selection{color:transparent;background:transparent}
#hc-journal-scene-host .hc-journal-scene-writing-lines{position:absolute;z-index:3;margin:0;padding:0;box-sizing:border-box;overflow:visible;background:transparent;cursor:text;touch-action:none;user-select:none;-webkit-user-select:none;color:#31241a;font-kerning:normal;font-variant-ligatures:common-ligatures;transform-origin:0 0;transition:transform 360ms cubic-bezier(0.2,0.7,0.2,1)}
#hc-journal-scene-host .hc-journal-scene-writing-lines .leaf{position:absolute;inset:0;clip-path:inset(0 -1em);-webkit-text-stroke-width:var(--hc-writing-pen,0px)}
#hc-journal-scene-host .hc-journal-scene-writing-lines .row{position:absolute;left:0;right:0;white-space:pre;text-align:start}
#hc-journal-scene-host .hc-journal-scene-writing-lines .chosen{background:rgba(184,147,63,0.32)}
#hc-journal-scene-host .hc-journal-scene-writing-lines .caret{position:relative;display:inline-block;width:0;height:1em;vertical-align:-0.18em;margin-inline-end:-0.0625em;border-inline-start:0.0625em solid #31241a;animation:hc-journal-caret 1.06s steps(1) infinite}
#hc-journal-scene-host .hc-journal-scene-writing-lines .caret::after{content:'';position:absolute;bottom:-0.1em;inset-inline-start:-0.16em;width:0.26em;height:0.26em;background:#31241a;clip-path:polygon(50% 100%,0 0,100% 0)}
#hc-journal-scene-host .hc-journal-scene-writing-lines .folio{position:absolute;left:0;right:0;text-align:center;white-space:nowrap;letter-spacing:0;color:#74603f}
@media (prefers-reduced-motion: reduce){#hc-journal-scene-host .hc-journal-scene-writing-lines .caret{animation:none}}
@media (prefers-reduced-motion: reduce){#hc-journal-scene-host .hc-journal-scene-writing-lines{transition:none}}
.hc-journal-picker-title{--journal-plate:#fffdf7;--journal-sunk:#efe7d6;--journal-ink-loud:#31241a;--journal-ink-plain:#5c4630;--journal-ink-quiet:#74603f;--journal-hairline:#b8933f;--journal-gilt:#8b651b;--journal-name-red:#7a1616;--journal-alert:#a63410;position:relative;flex:1 1 11rem;min-width:0;margin:0;padding:0.5rem 1.25rem;border-radius:var(--hc-radius-control,0.125rem);background-color:var(--journal-plate,#fffdf7);background-image:linear-gradient(160deg,var(--journal-plate,#fffdf7) 0%,var(--journal-plate,#fffdf7) 48%,color-mix(in srgb,var(--journal-plate,#fffdf7) 45%,var(--journal-sunk,#efe7d6)) 100%);box-shadow:0.0313rem 0.0625rem 0.125rem 0rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 8%,transparent),0.1875rem 0.625rem 1.5rem -0.75rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 28%,transparent);font:600 1.5rem/1.2 "Source Serif 4","Iowan Old Style",Georgia,serif;color:var(--journal-ink-loud,#31241a);overflow-wrap:anywhere;transform:rotate(-0.6deg)}
.hc-journal-picker-write{--journal-plate:#fffdf7;--journal-sunk:#efe7d6;--journal-ink-loud:#31241a;--journal-ink-plain:#5c4630;--journal-ink-quiet:#74603f;--journal-hairline:#b8933f;--journal-gilt:#8b651b;--journal-name-red:#7a1616;--journal-alert:#a63410;position:relative;box-sizing:border-box;flex:0 1 auto;display:inline-flex;align-items:center;gap:0.25rem;min-height:2.75rem;min-width:2.75rem;max-width:100%;margin:0;padding:0.5rem 0.75rem;border:0;border-radius:var(--hc-radius-card,0.1875rem);background-color:var(--journal-plate,#fffdf7);background-image:repeating-linear-gradient(180deg,transparent 0 1.3125rem,color-mix(in srgb,var(--journal-hairline,#b8933f) 50%,transparent) 1.3125rem 1.375rem),linear-gradient(160deg,var(--journal-plate,#fffdf7) 0%,var(--journal-plate,#fffdf7) 48%,color-mix(in srgb,var(--journal-plate,#fffdf7) 45%,var(--journal-sunk,#efe7d6)) 100%);background-position:0 0.25rem,0 0;box-shadow:inset 0.0625rem 0.0625rem 0 var(--journal-plate,#fffdf7),inset -0.0625rem -0.0625rem 0 color-mix(in srgb,var(--journal-shadow,#3a2a1c) 18%,transparent),0.0313rem 0.0625rem 0.125rem 0rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 8%,transparent),0.1875rem 0.625rem 1.5rem -0.75rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 28%,transparent);color:var(--journal-ink-plain,#5c4630);font:italic 400 0.9375rem/1.4 "Segoe Script","Bradley Hand","Snell Roundhand","Apple Chancery","Brush Script MT","Source Serif 4","Iowan Old Style",Georgia,serif;letter-spacing:0.0281rem;text-align:start;overflow-wrap:anywhere;cursor:pointer;-webkit-tap-highlight-color:transparent;transform:rotate(1.4deg);transition:transform 130ms cubic-bezier(0.2,0.7,0.2,1),box-shadow 130ms ease}
.hc-journal-picker-search{--journal-plate:#fffdf7;--journal-sunk:#efe7d6;--journal-ink-loud:#31241a;--journal-ink-plain:#5c4630;--journal-ink-quiet:#74603f;--journal-hairline:#b8933f;--journal-gilt:#8b651b;--journal-name-red:#7a1616;--journal-alert:#a63410;box-sizing:border-box;flex:1 1 100%;width:100%;min-height:2.75rem;margin:0;padding:0 0.75rem;border:0;border-radius:var(--hc-radius-card,0.1875rem);background-color:var(--journal-plate,#fffdf7);background-image:repeating-linear-gradient(180deg,transparent 0 1.3125rem,color-mix(in srgb,var(--journal-hairline,#b8933f) 50%,transparent) 1.3125rem 1.375rem);background-position:0 0.5rem;box-shadow:inset 0.0625rem 0.0625rem 0 var(--journal-plate,#fffdf7),inset -0.0625rem -0.0625rem 0 color-mix(in srgb,var(--journal-shadow,#3a2a1c) 18%,transparent),0.0313rem 0.0625rem 0.125rem 0rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 8%,transparent),0.1875rem 0.625rem 1.5rem -0.75rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 28%,transparent);color:var(--journal-ink-loud,#31241a);font:italic 400 1.375rem/1.95 "Segoe Script","Bradley Hand","Snell Roundhand","Apple Chancery","Brush Script MT","Source Serif 4","Iowan Old Style",Georgia,serif;letter-spacing:0.0894rem;-webkit-appearance:none;appearance:none;animation:hc-journal-picker-write 220ms cubic-bezier(0.2,0.7,0.2,1) both}
.hc-journal-picker-empty{--journal-plate:#fffdf7;--journal-sunk:#efe7d6;--journal-ink-loud:#31241a;--journal-ink-plain:#5c4630;--journal-ink-quiet:#74603f;--journal-hairline:#b8933f;--journal-gilt:#8b651b;--journal-name-red:#7a1616;--journal-alert:#a63410;max-width:22rem;margin:1rem 0.25rem 0;padding:0.5rem 0.75rem;border-radius:var(--hc-radius-control,0.125rem);background-color:var(--journal-plate,#fffdf7);background-image:linear-gradient(160deg,var(--journal-plate,#fffdf7) 0%,var(--journal-plate,#fffdf7) 48%,color-mix(in srgb,var(--journal-plate,#fffdf7) 45%,var(--journal-sunk,#efe7d6)) 100%);box-shadow:0.0313rem 0.0625rem 0.125rem 0rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 14%,transparent);font:italic 400 0.9375rem/1.4 "Segoe Script","Bradley Hand","Snell Roundhand","Apple Chancery","Brush Script MT","Source Serif 4","Iowan Old Style",Georgia,serif;color:var(--journal-ink-plain,#5c4630);overflow-wrap:anywhere;transform:rotate(-0.8deg)}
.hc-journal-picker{position:absolute;z-index:4;box-sizing:border-box;display:flex;flex-direction:column;width:min(27rem,calc(100% - 1rem));max-height:min(78%,44rem);margin:0;padding:0.625rem 0.625rem 0;overflow:hidden;border:0;border-radius:var(--hc-radius-floating,0.25rem);background-color:#c49a5e;background-image:linear-gradient(180deg,color-mix(in srgb,#e3cfa8 38%,transparent) 0%,transparent 35%,transparent 70%,color-mix(in srgb,#6e4a2c 22%,transparent) 100%),repeating-linear-gradient(1.5deg,transparent 0 0.85rem,color-mix(in srgb,#6e4a2c 16%,transparent) 0.85rem 0.95rem,transparent 0.95rem 2.2rem,color-mix(in srgb,#e3cfa8 34%,transparent) 2.2rem 2.32rem),repeating-linear-gradient(-0.8deg,transparent 0 3.1rem,color-mix(in srgb,#6e4a2c 10%,transparent) 3.1rem 3.55rem);box-shadow:0.0625rem 0.125rem 0.1875rem 0rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 10%,transparent),0.375rem 1.125rem 2.125rem -0.875rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 40%,transparent),inset 0 0.0625rem 0 color-mix(in srgb,#e3cfa8 70%,transparent),inset 0 -0.0625rem 0 color-mix(in srgb,#6e4a2c 60%,transparent);color:var(--journal-ink-plain,#5c4630);font:400 1rem/1.55 "Source Serif 4","Iowan Old Style",Georgia,serif;text-align:start;transform-origin:var(--hc-picker-origin,0 50%);animation:hc-journal-picker-in 360ms cubic-bezier(0.2,0.7,0.2,1) both}
.hc-journal-picker:focus{outline:none}
.hc-journal-picker:focus-visible{outline:0.125rem solid var(--journal-gilt,#8b651b);outline-offset:0.1875rem;box-shadow:0 0 0 0.4375rem var(--journal-plate,#fffdf7),0.0625rem 0.125rem 0.1875rem 0rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 10%,transparent),0.375rem 1.125rem 2.125rem -0.875rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 40%,transparent)}
.hc-journal-picker [hidden]{display:none!important}
.hc-journal-picker-head{flex:none;display:flex;flex-wrap:wrap;align-items:center;gap:0.5rem 0.75rem;padding:0.25rem 0.25rem 0.75rem}
.hc-journal-picker-title::before{content:"";position:absolute;top:0.5rem;width:0.4375rem;height:0.4375rem;border-radius:50%;background-image:radial-gradient(circle at 35% 30%,#d9b96a 0%,#b8933f 55%,#8b651b 100%);box-shadow:0.0625rem 0.0625rem 0.0625rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 32%,transparent);inset-inline-start:0.5rem}
.hc-journal-picker-title::after{content:"";position:absolute;top:0.5rem;width:0.4375rem;height:0.4375rem;border-radius:50%;background-image:radial-gradient(circle at 35% 30%,#d9b96a 0%,#b8933f 55%,#8b651b 100%);box-shadow:0.0625rem 0.0625rem 0.0625rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 32%,transparent);inset-inline-end:0.5rem}
.hc-journal-picker-write::before{content:"\\2712";flex:none;font-style:normal;color:var(--journal-ink-loud,#31241a)}
@media (hover:hover){.hc-journal-picker-write:hover{transform:translateY(-0.75rem) rotate(0deg);box-shadow:inset 0.0625rem 0.0625rem 0 var(--journal-plate,#fffdf7),inset -0.0625rem -0.0625rem 0 color-mix(in srgb,var(--journal-shadow,#3a2a1c) 18%,transparent),0.0625rem 0.125rem 0.1875rem 0rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 10%,transparent),0.375rem 1.125rem 2.125rem -0.875rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 40%,transparent);color:var(--journal-ink-loud,#31241a)}}
.hc-journal-picker-write:active{transform:rotate(0deg);box-shadow:inset 0.0625rem 0.0625rem 0 var(--journal-plate,#fffdf7),inset -0.0625rem -0.0625rem 0 color-mix(in srgb,var(--journal-shadow,#3a2a1c) 18%,transparent),0.0313rem 0.0625rem 0.125rem 0rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 14%,transparent)}
.hc-journal-picker-write:focus{outline:none}
.hc-journal-picker-write:focus-visible{outline:0.125rem solid var(--journal-gilt,#8b651b);outline-offset:0.1875rem;box-shadow:0 0 0 0.4375rem var(--journal-plate,#fffdf7),inset 0.0625rem 0.0625rem 0 var(--journal-plate,#fffdf7),inset -0.0625rem -0.0625rem 0 color-mix(in srgb,var(--journal-shadow,#3a2a1c) 18%,transparent),0.0625rem 0.125rem 0.1875rem 0rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 10%,transparent),0.375rem 1.125rem 2.125rem -0.875rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 40%,transparent)}
.hc-journal-picker-search::-webkit-search-cancel-button{-webkit-appearance:none;appearance:none}
.hc-journal-picker-search::-webkit-search-decoration{-webkit-appearance:none;appearance:none}
.hc-journal-picker-search::placeholder{color:var(--journal-ink-quiet,#74603f);opacity:1;font-size:var(--hc-hint-size,1em)}
.hc-journal-picker-search:focus{outline:0.125rem solid var(--journal-gilt,#8b651b);outline-offset:0.1875rem;box-shadow:0 0 0 0.4375rem var(--journal-plate,#fffdf7),inset 0.0625rem 0.0625rem 0 var(--journal-plate,#fffdf7),inset -0.0625rem -0.0625rem 0 color-mix(in srgb,var(--journal-shadow,#3a2a1c) 18%,transparent),0.0313rem 0.0625rem 0.125rem 0rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 8%,transparent),0.1875rem 0.625rem 1.5rem -0.75rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 28%,transparent)}
.hc-journal-picker-list{position:relative;flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;margin:0;padding:0.25rem 0.75rem 1rem;border-radius:var(--hc-radius-control,0.125rem);background-color:var(--journal-sunk,#efe7d6);background-image:radial-gradient(130% 90% at 18% 0%,color-mix(in srgb,var(--journal-plate,#fffdf7) 55%,transparent) 0%,transparent 62%);box-shadow:inset 0 0.3125rem 0.75rem -0.125rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 26%,transparent),inset 0 0.0625rem 0.125rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 20%,transparent),inset 0 -0.0625rem 0 color-mix(in srgb,#e3cfa8 60%,transparent);animation:hc-journal-picker-slide 220ms cubic-bezier(0.2,0.7,0.2,1) backwards;animation-delay:78ms}
.hc-journal-picker-pull{position:relative;flex:none;height:1.625rem;cursor:pointer;touch-action:manipulation;margin:0 -0.625rem;box-shadow:inset 0 0.125rem 0.1875rem -0.0625rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 30%,transparent),inset 0 -0.0625rem 0 color-mix(in srgb,#6e4a2c 55%,transparent)}
.hc-journal-picker-pull::before{content:"";position:absolute;left:0;right:0;top:-0.5625rem;bottom:-0.5625rem}
.hc-journal-picker-pull::after{content:"";position:absolute;left:50%;top:50%;width:3.5rem;height:0.5rem;margin:-0.1875rem 0 0 -1.75rem;border-radius:var(--hc-radius-pill,62.5rem);background-image:linear-gradient(180deg,#d9b96a 0%,#b8933f 55%,#8b651b 100%);box-shadow:0.0625rem 0.125rem 0.1875rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 35%,transparent)}
.hc-journal-picker-section{position:relative;margin-top:0.75rem}
.hc-journal-picker-heading{position:relative;display:block;width:max-content;max-width:100%;box-sizing:border-box;margin:0;padding:0 0.25rem 0.125rem;background-image:linear-gradient(color-mix(in srgb,var(--journal-ink-quiet,#74603f) 55%,transparent),color-mix(in srgb,var(--journal-ink-quiet,#74603f) 55%,transparent));background-size:100% 0.0625rem;background-position:0 100%;background-repeat:no-repeat;font:italic 400 0.9375rem/1.4 "Segoe Script","Bradley Hand","Snell Roundhand","Apple Chancery","Brush Script MT","Source Serif 4","Iowan Old Style",Georgia,serif;letter-spacing:0.0281rem;color:var(--journal-ink-plain,#5c4630);overflow-wrap:anywhere;transform:rotate(-1.5deg);transform-origin:0 100%}
.hc-journal-picker-row{display:flex;flex-wrap:wrap;align-items:flex-start;gap:0.75rem 0;padding-block:1rem 0.25rem;padding-inline:0.25rem 1.125rem}
.hc-journal-picker-nearest .hc-journal-picker-row{gap:0.75rem 0.75rem;padding-inline-end:0.25rem}
.hc-journal-picker-option{min-width:3.625rem;margin-inline-end:-0.875rem;padding-inline:1.625rem;animation:hc-journal-picker-deal 220ms cubic-bezier(0.2,0.7,0.2,1) backwards;animation-delay:calc(130ms + var(--hc-deal,0) * 28ms)}
.hc-journal-picker-nearest .hc-journal-picker-option{--hc-lie-scale:0.5;margin-inline-end:0;padding:0.75rem 1rem}
@media (hover:hover){.hc-journal-picker-use:hover{background-image:linear-gradient(var(--hc-tip-at,180deg),transparent 30%,color-mix(in srgb,var(--journal-shadow,#3a2a1c) var(--hc-tip,0%),transparent) 100%),repeating-linear-gradient(180deg,transparent 0 1.3125rem,color-mix(in srgb,var(--journal-hairline,#b8933f) 50%,transparent) 1.3125rem 1.375rem)}}
.hc-journal-picker-next{--hc-turn:0deg;--hc-rise:-0.75rem;scale:1.04;z-index:2;padding-inline-end:3.125rem;box-shadow:inset 0.0625rem 0.0625rem 0 var(--journal-plate,#fffdf7),inset -0.0625rem -0.0625rem 0 color-mix(in srgb,var(--journal-shadow,#3a2a1c) 18%,transparent),0.0625rem 0.125rem 0.1875rem 0rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 10%,transparent),0.375rem 1.125rem 2.125rem -0.875rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 40%,transparent)}
.hc-journal-picker-next::after{content:"\\21B5";position:absolute;bottom:0.5rem;inset-inline-end:1.625rem;font:600 0.8125rem/1.25 Inter,"Segoe UI Variable",ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--journal-ink-quiet,#74603f)}
.hc-journal-picker-use{background-color:var(--journal-plate,#fffdf7);background-image:repeating-linear-gradient(180deg,transparent 0 1.3125rem,color-mix(in srgb,var(--journal-hairline,#b8933f) 50%,transparent) 1.3125rem 1.375rem);background-position:0 0.4rem;font:italic 400 0.9375rem/1.4 "Segoe Script","Bradley Hand","Snell Roundhand","Apple Chancery","Brush Script MT","Source Serif 4","Iowan Old Style",Georgia,serif;font-size:1.0625rem;color:var(--journal-ink-loud,#31241a)}
.hc-journal-picker-row,.hc-journal-picker-nearest .hc-journal-picker-row{flex-direction:column;flex-wrap:nowrap;align-items:stretch;gap:0.25rem;padding-block:0.5rem 0.25rem;padding-inline:0}
.hc-journal-picker-row .hc-journal-picker-option,.hc-journal-picker-nearest .hc-journal-picker-row .hc-journal-picker-option{display:flex;align-items:center;justify-content:flex-start;box-sizing:border-box;width:100%;min-width:0;min-height:3rem;margin:0;padding:0.5rem 1rem;text-align:start;transform:none!important;rotate:none!important;scale:none!important;animation:hc-journal-picker-fade 130ms linear backwards;animation-delay:0ms}
.hc-journal-picker-heading{transform:none}
.hc-journal-picker-row .hc-journal-ruler{--journal-alert:#a63410;--journal-gilt:#8b651b;--journal-hairline:#b8933f;--journal-ink-loud:#31241a;--journal-ink-plain:#5c4630;--journal-ink-quiet:#74603f;--journal-name-red:#7a1616;--journal-plate:#fffdf7;--journal-sunk:#efe7d6;background-color:var(--journal-plate,#fffdf7);background-image:linear-gradient(160deg,var(--journal-plate,#fffdf7) 0%,var(--journal-plate,#fffdf7) 48%,color-mix(in srgb,var(--journal-plate,#fffdf7) 45%,var(--journal-sunk,#efe7d6)) 100%);border-radius:0 0 var(--hc-radius-card,0.1875rem) var(--hc-radius-card,0.1875rem);box-shadow:inset 0.0625rem 0.0625rem 0 var(--journal-plate,#fffdf7),inset -0.0625rem -0.0625rem 0 color-mix(in srgb,var(--journal-shadow,#3a2a1c) 18%,transparent),0.0313rem 0.0625rem 0.125rem 0rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 14%,transparent);margin-block:-0.25rem 0.5rem}
.hc-journal-picker-quiet{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
.hc-journal-picker-option.hc-journal-picker-flight{position:absolute;z-index:5;margin:0;pointer-events:none;animation:none;transform:none;background-color:var(--journal-plate,#fffdf7);background-image:linear-gradient(160deg,var(--journal-plate,#fffdf7) 0%,var(--journal-plate,#fffdf7) 48%,color-mix(in srgb,var(--journal-plate,#fffdf7) 45%,var(--journal-sunk,#efe7d6)) 100%);box-shadow:inset 0 0 0 0.25rem var(--journal-plate,#fffdf7),inset 0 0 0 0.375rem var(--journal-gilt,#8b651b),0.0625rem 0.125rem 0.1875rem 0rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 10%,transparent),0.375rem 1.125rem 2.125rem -0.875rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 40%,transparent)}
@keyframes hc-journal-picker-in{from{opacity:0;transform:perspective(60rem) rotateX(28deg) scale(0.22)}}
@keyframes hc-journal-picker-in{40%{opacity:1}}
@keyframes hc-journal-picker-in{to{opacity:1;transform:none}}
@keyframes hc-journal-picker-slide{from{clip-path:inset(0 0 100% 0)}}
@keyframes hc-journal-picker-slide{to{clip-path:inset(0 0 0 0)}}
@keyframes hc-journal-picker-deal{from{opacity:0;transform:perspective(12rem) translate(-1.5rem,-2.75rem) rotate(-16deg) scale(0.9)}}
@keyframes hc-journal-picker-write{from{opacity:0;transform:rotate(1.4deg) scale(0.94)}}
@keyframes hc-journal-picker-write{to{opacity:1;transform:none}}
@keyframes hc-journal-picker-fade{from{opacity:0}}
@keyframes hc-journal-picker-fade{to{opacity:1}}
@media (prefers-reduced-motion:reduce){.hc-journal-picker{animation:hc-journal-picker-fade 130ms linear both}}
@media (prefers-reduced-motion:reduce){.hc-journal-picker-list{animation:none}}
@media (prefers-reduced-motion:reduce){.hc-journal-picker-title{transform:none}}
@media (prefers-reduced-motion:reduce){.hc-journal-picker-write{transform:none;transition:box-shadow 130ms linear}}
@media (prefers-reduced-motion:reduce){.hc-journal-picker-write:hover{transform:none}}
@media (prefers-reduced-motion:reduce){.hc-journal-picker-write:active{transform:none}}
@media (prefers-reduced-motion:reduce){.hc-journal-picker-heading{transform:none}}
@media (prefers-reduced-motion:reduce){.hc-journal-picker-empty{transform:none}}
@media (prefers-reduced-motion:reduce){.hc-journal-picker-search{animation:hc-journal-picker-fade 130ms linear both}}
@media (prefers-reduced-motion:reduce){.hc-journal-picker-next{--hc-turn:calc(var(--hc-lie,0deg) * var(--hc-lie-scale,1));--hc-rise:0rem;--hc-lean-x:0deg;--hc-lean-y:0deg;scale:none}}
@media (prefers-reduced-motion:reduce){.hc-journal-picker-option{animation:hc-journal-picker-fade 130ms linear backwards;animation-delay:0ms}}
@media (prefers-reduced-motion:reduce){.hc-journal-picker-flight{display:none}}
#hc-journal-scene-host .hc-journal-writing-rail{position:absolute;z-index:5;inset-block:0;inset-inline-start:0;box-sizing:border-box;width:var(--hc-writing-rail,4.75rem);display:flex;flex-direction:column;align-items:stretch;margin:0;padding:0.25rem;background:var(--journal-plate);border-inline-end:0.0625rem solid var(--journal-sunk)}
#hc-journal-scene-host .hc-journal-writing-rail .hc-journal-writing-rail-things{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;align-items:stretch;gap:0.25rem;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none}
#hc-journal-scene-host .hc-journal-writing-rail button{flex:none;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:0.125rem;min-height:3rem;margin:0;padding:0.25rem 0;border:0;border-radius:var(--hc-radius-card,0.1875rem);background:none;color:var(--journal-ink-plain);font:italic 400 0.875rem/1.4 "Source Serif 4","Iowan Old Style",Georgia,serif;text-align:center;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
#hc-journal-scene-host .hc-journal-writing-rail button:hover,#hc-journal-scene-host .hc-journal-writing-rail button:active{background:var(--journal-sunk);color:var(--journal-ink-loud)}
#hc-journal-scene-host .hc-journal-writing-rail button svg{flex:none;width:2rem;height:2rem;border-radius:50%;background:var(--journal-sunk);color:var(--journal-ink-loud)}
#hc-journal-scene-host .hc-journal-writing-rail button span{display:block;max-width:100%;overflow-wrap:anywhere;line-height:1.15}
#hc-journal-scene-host .hc-journal-writing-rail .hc-journal-writing-rail-foot{flex:none;display:grid;grid-template-columns:1fr 1fr;gap:0.25rem;padding-top:0.25rem;border-top:0.0625rem solid var(--journal-sunk)}
#hc-journal-scene-host .hc-journal-writing-rail .hc-journal-writing-rail-foot button{font:400 1rem/1.55 "Source Serif 4","Iowan Old Style",Georgia,serif;background:var(--journal-sunk)}
#hc-journal-scene-host .hc-journal-writing-rail .hc-journal-writing-rail-foot .hc-journal-writing-rail-thirds{grid-column:1 / -1;padding-inline:0.75rem}
#hc-journal-scene-host .hc-journal-writing-rail .hc-journal-writing-rail-foot .hc-journal-writing-rail-done{grid-column:1 / -1;background:var(--journal-ink-loud);color:var(--journal-plate);font:600 0.8125rem/1.25 Inter,"Segoe UI Variable",ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}
#hc-journal-scene-host .hc-journal-writing-rail .hc-journal-writing-rail-foot .hc-journal-writing-rail-done:hover,#hc-journal-scene-host .hc-journal-writing-rail .hc-journal-writing-rail-foot .hc-journal-writing-rail-done:active{background:var(--journal-ink-plain);color:var(--journal-plate)}
#hc-journal-scene-host .hc-journal-writing-offers{position:absolute;z-index:5;inset-inline:calc(var(--hc-writing-rail,4.75rem) + 0.5rem) 0.5rem;bottom:0;max-width:24rem;box-sizing:border-box;display:flex;flex-direction:column;margin:0;padding:0;max-height:45%;overflow-y:auto;overscroll-behavior:contain;background:var(--journal-plate);border:0.0625rem solid var(--journal-sunk);border-radius:var(--hc-radius-card,0.1875rem);filter:drop-shadow(0 0.25rem 0.5rem rgba(49,36,26,0.22))}
#hc-journal-scene-host .hc-journal-writing-offers[hidden]{display:none}
#hc-journal-scene-host .hc-journal-writing-offers button{flex:none;box-sizing:border-box;display:flex;align-items:center;width:100%;min-height:3rem;margin:0;padding:0.25rem 1rem;border:0;border-bottom:0.0625rem solid var(--journal-sunk);background:none;color:var(--journal-ink-loud);font:400 1rem/1.55 "Source Serif 4","Iowan Old Style",Georgia,serif;text-align:start;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
#hc-journal-scene-host .hc-journal-writing-offers button:first-child,#hc-journal-scene-host .hc-journal-writing-offers button:hover,#hc-journal-scene-host .hc-journal-writing-offers button:active{background:var(--journal-sunk)}
`

type Rules = Record<string, Record<string, string>>

/** Each block at the top of a sheet: what stands before its brace, and what
 *  is inside it (which, for an at-rule, is blocks again). A brace inside a
 *  quoted string is not a block's. */
function blocks(css: string): { readonly prelude: string; readonly body: string }[] {
  const out: { prelude: string; body: string }[] = []
  let depth = 0, start = 0, open = 0
  let quote: string | null = null
  for (let at = 0; at < css.length; at++) {
    const c = css[at]!
    if (quote) { if (c === '\\') at++; else if (c === quote) quote = null; continue }
    if (c === '"' || c === '\'') quote = c
    else if (c === '{') { if (depth++ === 0) open = at }
    else if (c === '}' && depth > 0 && --depth === 0) {
      out.push({ prelude: css.slice(start, open), body: css.slice(open + 1, at) })
      start = at + 1
    }
  }
  return out
}

/** A rule's declarations, the last word on a property winning. */
function declarations(body: string, squeeze: (text: string) => string): Record<string, string> {
  const properties: Record<string, string> = {}
  for (const part of body.split(';')) {
    const colon = part.indexOf(':')
    if (colon < 0) continue
    properties[part.slice(0, colon).trim()] = squeeze(part.slice(colon + 1))
  }
  return properties
}

/** The journal's own selectors: the scene's, and the picker panel's. */
const OURS = /hc-journal-(scene|picker)/

/** Style sheets as the browser reads them, in document order: each of the
 *  journal's selectors (a selector list counts as each of its selectors) with
 *  its properties, the last word on a property winning. A rule inside a
 *  conditional at-rule (`@media`) is known by the condition and its selector
 *  together; a keyframe by its animation's name and its stop. So the same
 *  rules written twice, in another order, split across sheets or selector
 *  lists, spaced otherwise or with comments read the same, and a changed,
 *  added or missing value does not. Today's selectors hold no comma of their
 *  own. */
function rules(css: string, within = ''): Rules {
  const squeeze = (text: string): string => text.replace(/\s*,\s*/g, ',').replace(/\s+/g, ' ').trim()
  const out: Rules = {}
  for (const { prelude, body } of blocks(css.replace(/\/\*[\s\S]*?\*\//g, ''))) {
    const head = squeeze(prelude)
    if (head.startsWith('@keyframes')) {
      if (!OURS.test(head)) continue
      for (const stop of blocks(body)) {
        for (const at of squeeze(stop.prelude).split(',')) {
          Object.assign(out[`${within}${head} ${at}`] ??= {}, declarations(stop.body, squeeze))
        }
      }
    } else if (head.startsWith('@')) {
      for (const [selector, properties] of Object.entries(rules(body, `${within}${head} `))) {
        Object.assign(out[selector] ??= {}, properties)
      }
    } else {
      for (const selector of head.split(',')) {
        if (OURS.test(selector)) Object.assign(out[`${within}${selector}`] ??= {}, declarations(body, squeeze))
      }
    }
  }
  return out
}

/** Every value any moment gave each of the journal's properties, as one map.
 *  A property two moments disagree on reads as both its values, so it never
 *  matches today's one; a rule present at any moment counts as present. */
function seen(moments: readonly string[]): Rules {
  const values = new Map<string, Map<string, Set<string>>>()
  for (const moment of moments) {
    for (const [selector, properties] of Object.entries(rules(moment))) {
      const held = values.get(selector) ?? new Map<string, Set<string>>()
      values.set(selector, held)
      for (const [property, value] of Object.entries(properties)) {
        held.set(property, (held.get(property) ?? new Set<string>()).add(value))
      }
    }
  }
  return Object.fromEntries([...values].map(([selector, held]) => [
    selector,
    Object.fromEntries([...held].map(([property, set]) => [property, [...set].sort().join(' | ')])),
  ]))
}
