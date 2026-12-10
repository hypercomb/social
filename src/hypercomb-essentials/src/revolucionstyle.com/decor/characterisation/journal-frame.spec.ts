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

import { afterEach, describe, expect, it } from 'vitest'
import { bootToday, type Journal } from './today.test.js'
import { FakeI18n, World, settle, sha256 } from './world.test.js'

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
  it('answers to "journal", with "here", "remove" and "off" among its words', async () => {
    await boot()
    expect(journal.queen.command).toBe('journal')
    expect(journal.queen.options).toEqual(expect.arrayContaining(['here', 'remove', 'off']))
  })

  it('opens the scene on the tile stood on with the bare word, and closes it with the next', async () => {
    await boot()
    world.lineage.stand(JOURNAL)
    await journal.queen.invoke('')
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
    expect(world.hive.text(sig)).toBe(JSON.stringify(record))
    expect(world.hive.slotEdits).toEqual([{ op: 'append', segments: JOURNAL, slot: 'decorations', sig }])
    expect(world.hive.layerAt(JOURNAL)?.['decorations']).toEqual([sig])
    expect(journal.emitted).toEqual([
      { effect: 'decorations:changed', payload: { segments: JOURNAL, op: 'append', sig, viaUpdate: true } },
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
    await journal.queen.invoke('here')

    expect(journal.emitted.filter(({ effect }) => effect === 'decorations:changed').map(({ payload }) => payload)).toEqual([
      { segments: JOURNAL, op: 'append', sig, viaUpdate: true },
      { segments: JOURNAL, op: 'removeSig', sig },
      { segments: JOURNAL, op: 'append', sig, viaUpdate: true },
    ])
    expect(world.hive.layerAt(JOURNAL)?.['decorations']).toEqual([sig])
  })

  it('takes every journal mark off the tile with "remove", and says so only when there was one', async () => {
    await boot()
    world.lineage.stand(JOURNAL)
    await journal.queen.invoke('remove')
    expect(world.hive.slotEdits).toEqual([])
    expect(journal.emitted).toEqual([])

    await journal.queen.invoke('here')
    const sig = world.hive.slotEdits[0]!.sig
    await journal.queen.invoke('remove')
    expect(world.hive.slotEdits.at(-1)).toEqual({ op: 'remove', segments: JOURNAL, slot: 'decorations', sig })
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

    // Today's eighty-five rules, counting each selector of a list, each rule
    // inside an @media and each keyframe stop: the frame's 36, the shelf
    // names' 1, the writing box's 2 and the picker panel's 46.
    expect(Object.keys(rules(TODAY_CSS))).toHaveLength(85)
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
  // The words are the frame's own now (scene/chrome/words/words.json, asked
  // for through chromeWord): `journal.chrome.webgl.said` for no WebGL, and
  // `journal.chrome.renderer.said` (its {command} the word that opens the
  // journal) for the other three, each saying what to do next. As before, no
  // WebGL is told apart from the other three, which say one thing.
  const WEBGL = 'The journal needs WebGL. Turn on hardware acceleration in the browser\'s settings, or open it in another browser.'
  const NOT_DRAWN = 'The journal could not be drawn here. Type journal to try again, and reload the page if it happens a second time.'
  const failures: [string, World['stageWill'] | 'none', string][] = [
    ['no WebGL', 'webgl', WEBGL],
    ['a renderer that cannot be made', 'renderer', NOT_DRAWN],
    ['a stage that throws', 'throw', NOT_DRAWN],
    ['nothing that came up', 'none', NOT_DRAWN],
  ]

  for (const [what, will, message] of failures) {
    it(`goes straight back to the hexagons with ${what}, and says why`, async () => {
      await boot()
      if (will === 'none') TRAITS.forEach(word => world.refuse.add(word))
      else world.stageWill = will
      await journal.open(JOURNAL)

      expect(world.view.mode).toBe('hexagons')
      expect(world.host).toBeNull()
      expect(journal.emitted).toContainEqual({ effect: 'activity:log', payload: { message, icon: ICON } })
      expect(world.modes.log).toEqual([])
      for (const stage of world.stages) expect(stage.disposed).toBe(true)
      if (will === 'throw') expect(world.warned.some(args => args[0] === '[journal-scene] the scene could not be made:')).toBe(true)
    })
  }
})

// ── today's styles ────────────────────────────────────────────────────

/** The scene's style sheets as they are today, copied here so a move cannot
 *  change them unseen. Re-read from the real chrome after Wave 1 Stage 1A
 *  (W1-05 light chrome, W1-01 stage v2, W1-07 picker panel), in the order the
 *  parts give them to the surface:
 *    the frame       scene/chrome/chrome-sheet.ts chromeSheet(LOOK)
 *    the shelf names scene/seams/layout.ts LAYOUT_CSS
 *    the writing box scene/writing/writing-desk.ts WRITING_CSS
 *    the decisions   kit/picker-panel/picker-panel.ts PICKER_CSS (the panel
 *                    the seals open since W1-07; its rules are the picker's
 *                    own, `.hc-journal-picker*`, where the bare listbox's
 *                    were `.hc-journal-scene-choices*`) */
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
#hc-journal-scene-host .hc-journal-scene-state[data-state="empty"] .hc-journal-scene-state-card,#hc-journal-scene-host .hc-journal-scene-state[data-state="error"] .hc-journal-scene-state-card{background:var(--journal-plate);border-radius:var(--hc-radius-card,0.1875rem);box-shadow:0.03125rem 0.0625rem 0.125rem 0rem rgba(58,42,28,0.08),0.1875rem 0.625rem 1.5rem -0.75rem rgba(58,42,28,0.28)}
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
#hc-journal-scene-host .hc-journal-scene-state-primary:active,#hc-journal-scene-host .hc-journal-scene-state-secondary:active{box-shadow:0.03125rem 0.0625rem 0.125rem 0rem rgba(58,42,28,0.14)}
#hc-journal-scene-host .hc-journal-scene-state-primary:focus-visible,#hc-journal-scene-host .hc-journal-scene-state-secondary:focus-visible{outline:0.125rem solid #8b651b;outline-offset:0.1875rem}
@keyframes hc-journal-scene-arrive{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:reduce){#hc-journal-scene-host .hc-journal-scene-close,#hc-journal-scene-host .hc-journal-scene-state-primary,#hc-journal-scene-host .hc-journal-scene-state-secondary{transition:none}}

#hc-journal-scene-host .hc-journal-scene-aspect{position:absolute;z-index:0;transform:translateY(-50%);color:var(--journal-ink-quiet,#b89a55);font-family:"Source Serif 4","Iowan Old Style",Georgia,serif;letter-spacing:.14em;text-transform:uppercase;white-space:nowrap;pointer-events:none;opacity:.8}

#hc-journal-scene-host .hc-journal-scene-writing{position:absolute;z-index:3;margin:0;padding:0;border:0;outline:0;resize:none;overflow:hidden;background:transparent;color:#3b2410;caret-color:#7a1616;font-style:italic;font-family:"Segoe Script","Bradley Hand","Snell Roundhand","Apple Chancery","Brush Script MT",cursive;box-sizing:border-box}
#hc-journal-scene-host .hc-journal-scene-writing::placeholder{color:rgba(92,58,24,.5)}

.hc-journal-picker{position:absolute;z-index:4;box-sizing:border-box;display:flex;flex-direction:column;width:min(24rem,calc(100% - 1rem));max-height:min(70%,40rem);margin:0;padding:0;overflow:hidden;border:0;border-radius:var(--hc-radius-card,0.1875rem);background:var(--journal-plate,#fffdf7);box-shadow:0.0313rem 0.0625rem 0.125rem 0rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 8%,transparent),0.1875rem 0.625rem 1.5rem -0.75rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 28%,transparent);color:var(--journal-ink-plain,#5c4630);font:400 1rem/1.55 "Source Serif 4","Iowan Old Style",Georgia,serif;text-align:start;transform-origin:var(--hc-picker-origin,0 50%);animation:hc-journal-picker-in 360ms cubic-bezier(0.2,0.7,0.2,1) both}
.hc-journal-picker:focus{outline:none}
.hc-journal-picker:focus-visible{outline:0.125rem solid var(--journal-gilt,#8b651b);outline-offset:0.1875rem;box-shadow:0 0 0 0.4375rem var(--journal-plate,#fffdf7),0.0313rem 0.0625rem 0.125rem 0rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 8%,transparent),0.1875rem 0.625rem 1.5rem -0.75rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 28%,transparent)}
.hc-journal-picker [hidden]{display:none!important}
.hc-journal-picker-head{flex:none;display:flex;flex-direction:column;align-items:flex-start;gap:0.25rem;padding:0.75rem 1rem 0.5rem}
.hc-journal-picker-title{margin:0;font:600 1.5rem/1.2 "Source Serif 4","Iowan Old Style",Georgia,serif;color:var(--journal-ink-loud,#31241a);overflow-wrap:anywhere}
.hc-journal-picker-write{box-sizing:border-box;display:inline-flex;align-items:center;gap:0.25rem;min-height:2.75rem;min-width:2.75rem;max-width:100%;margin:0 0 0 -0.5rem;padding:0 0.5rem;border:0;border-radius:var(--hc-radius-control,0.125rem);background:transparent;color:var(--journal-ink-plain,#5c4630);font:italic 400 0.875rem/1.4 "Source Serif 4","Iowan Old Style",Georgia,serif;text-align:start;overflow-wrap:anywhere;text-decoration:underline;text-decoration-color:var(--journal-gilt,#8b651b);text-underline-offset:0.25rem;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:color 130ms ease}
.hc-journal-picker-write::before{content:"\\270E";font-style:normal;text-decoration:none;display:inline-block}
@media (hover:hover){.hc-journal-picker-write:hover{color:var(--journal-ink-loud,#31241a)}}
.hc-journal-picker-write:focus{outline:none}
.hc-journal-picker-write:focus-visible{outline:0.125rem solid var(--journal-gilt,#8b651b);outline-offset:0.1875rem;box-shadow:0 0 0 0.4375rem var(--journal-plate,#fffdf7)}
.hc-journal-picker-search{box-sizing:border-box;width:100%;min-height:2.75rem;margin:0;padding:0 0.75rem;border:0.0625rem solid var(--journal-gilt,#8b651b);border-radius:var(--hc-radius-control,0.125rem);background:var(--journal-plate,#fffdf7);color:var(--journal-ink-loud,#31241a);font:500 0.9375rem/1.25 Inter,"Segoe UI Variable",ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-appearance:none;appearance:none;animation:hc-journal-picker-fade 130ms linear both}
.hc-journal-picker-search::-webkit-search-cancel-button,.hc-journal-picker-search::-webkit-search-decoration{-webkit-appearance:none;appearance:none}
.hc-journal-picker-search::placeholder{color:var(--journal-ink-quiet,#74603f);opacity:1}
.hc-journal-picker-search:focus{outline:0.125rem solid var(--journal-gilt,#8b651b);outline-offset:0.1875rem;box-shadow:0 0 0 0.4375rem var(--journal-plate,#fffdf7)}
.hc-journal-picker-list{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;padding:0.25rem 1rem 1rem;background:var(--journal-sunk,#efe7d6);box-shadow:inset 0 0.125rem 0.5rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 14%,transparent),inset 0 -0.0625rem 0 color-mix(in srgb,var(--journal-shadow,#3a2a1c) 6%,transparent)}
.hc-journal-picker-section{margin-top:0.75rem}
.hc-journal-picker-heading{margin:0 0 0.5rem;font:600 0.8125rem/1.25 Inter,"Segoe UI Variable",ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;letter-spacing:0.0488rem;color:var(--journal-ink-quiet,#74603f)}
.hc-journal-picker-row{display:flex;flex-wrap:wrap;gap:0.5rem 0.75rem;padding:0.25rem 0}
.hc-journal-picker-option{--hc-turn:0deg;--hc-rise:0rem;--hc-lean-x:0deg;--hc-lean-y:0deg;position:relative;box-sizing:border-box;display:inline-flex;flex-flow:row wrap;align-items:center;min-height:2.75rem;min-width:2.75rem;max-width:100%;margin:0;padding:0.5rem 0.75rem;border:0;border-radius:var(--hc-radius-card,0.1875rem);background:var(--journal-plate,#fffdf7);box-shadow:0.0313rem 0.0625rem 0.125rem 0rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 8%,transparent),0.1875rem 0.625rem 1.5rem -0.75rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 28%,transparent);color:var(--journal-ink-plain,#5c4630);font:500 0.9375rem/1.25 Inter,"Segoe UI Variable",ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;text-align:start;overflow-wrap:anywhere;cursor:pointer;-webkit-tap-highlight-color:transparent;transform:perspective(24rem) translateY(var(--hc-rise)) rotate(var(--hc-turn)) rotateX(var(--hc-lean-x)) rotateY(var(--hc-lean-y));transition:transform 130ms cubic-bezier(0.2,0.7,0.2,1),box-shadow 130ms ease,background-color 130ms ease,color 130ms ease;animation:hc-journal-picker-deal 220ms cubic-bezier(0.2,0.7,0.2,1) backwards;animation-delay:calc(130ms + var(--hc-deal,0) * 24ms)}
.hc-journal-picker-option:nth-child(3n+1){--hc-turn:-0.6deg}
.hc-journal-picker-option:nth-child(3n+2){--hc-turn:0.5deg}
@media (hover:hover){.hc-journal-picker-option:hover{--hc-rise:-0.1875rem;box-shadow:0.0625rem 0.125rem 0.1875rem 0rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 10%,transparent),0.375rem 1.125rem 2.125rem -0.875rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 40%,transparent);color:var(--journal-ink-loud,#31241a)}}
.hc-journal-picker-next{--hc-rise:-0.1875rem;box-shadow:0.0625rem 0.125rem 0.1875rem 0rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 10%,transparent),0.375rem 1.125rem 2.125rem -0.875rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 40%,transparent)}
.hc-journal-picker-option:active{--hc-rise:0rem;--hc-lean-x:0deg;--hc-lean-y:0deg;box-shadow:0.0313rem 0.0625rem 0.125rem 0rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 14%,transparent);transition-duration:65ms}
.hc-journal-picker-option.chosen{--hc-rise:0rem;background:var(--journal-ink-loud,#31241a);color:var(--journal-plate,#fffdf7);box-shadow:0.0313rem 0.0625rem 0.125rem 0rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 14%,transparent)}
.hc-journal-picker-option.chosen::before{content:"\\2713";margin-inline-end:0.25rem;font-weight:600}
.hc-journal-picker-next::after{content:"\\21B5";margin-inline-start:0.5rem;opacity:0.8}
.hc-journal-picker-option:focus{outline:none}
.hc-journal-picker-option:focus-visible{outline:0.125rem solid var(--journal-gilt,#8b651b);outline-offset:0.1875rem;box-shadow:0 0 0 0.4375rem var(--journal-plate,#fffdf7),0.0625rem 0.125rem 0.1875rem 0rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 10%,transparent),0.375rem 1.125rem 2.125rem -0.875rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 40%,transparent)}
.hc-journal-picker-use{font-style:italic}
.hc-journal-picker-note{display:block;flex-basis:100%;font:italic 400 0.875rem/1.4 "Source Serif 4","Iowan Old Style",Georgia,serif;color:var(--journal-ink-quiet,#74603f)}
.hc-journal-picker-option.chosen .hc-journal-picker-note{color:var(--journal-plate,#fffdf7)}
.hc-journal-picker-empty{margin:0.75rem 0 0;font:italic 400 0.875rem/1.4 "Source Serif 4","Iowan Old Style",Georgia,serif;color:var(--journal-ink-quiet,#74603f)}
.hc-journal-picker-quiet{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
.hc-journal-picker-flight{position:absolute;z-index:5;margin:0;pointer-events:none;animation:none;box-shadow:0.0625rem 0.125rem 0.1875rem 0rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 10%,transparent),0.375rem 1.125rem 2.125rem -0.875rem color-mix(in srgb,var(--journal-shadow,#3a2a1c) 40%,transparent)}
@keyframes hc-journal-picker-in{from{opacity:0;transform:scale(0.4)}55%{opacity:1}to{opacity:1;transform:none}}
@keyframes hc-journal-picker-deal{from{opacity:0;transform:perspective(24rem) translateY(-0.75rem) rotate(-4deg) scale(0.92)}}
@keyframes hc-journal-picker-fade{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:reduce){.hc-journal-picker{animation:hc-journal-picker-fade 130ms linear both}.hc-journal-picker-option{transform:none;transition:box-shadow 130ms linear,background-color 130ms linear,color 130ms linear;animation:hc-journal-picker-fade 130ms linear backwards;animation-delay:0ms}.hc-journal-picker-flight{display:none}}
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
