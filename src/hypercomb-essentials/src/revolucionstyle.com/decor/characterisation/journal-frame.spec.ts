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
  it('mounts one surface between the rails, a dim room behind a clear canvas', async () => {
    await boot()
    const stage = await journal.open(JOURNAL)
    const host = world.host!

    expect(host.parentElement).toBe(document.body)
    expect(document.querySelectorAll('#hc-journal-scene-host')).toHaveLength(1)
    expect(host.hasAttribute('data-consumes-wheel')).toBe(true)
    expect(host.style.cssText).toBe(
      'position: fixed; top: 0px; bottom: 0px; left: var(--hc-inset-left,0px); right: var(--hc-inset-right,0px); ' +
      'z-index: 150; overflow: hidden; ' +
      'background: radial-gradient(at 50% 55%, rgb(42, 28, 18) 0%, rgb(18, 11, 7) 60%, rgb(7, 4, 3) 100%);',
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

    const close = world.host!.querySelector<HTMLButtonElement>('.hc-journal-scene-close')!
    expect([close.tagName, close.type, close.textContent, close.title, close.getAttribute('aria-label')])
      .toEqual(['BUTTON', 'button', '×', 'Leave the journal', 'Leave the journal'])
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

    // Today's fourteen rules, two of them selector lists of two.
    expect(Object.keys(rules(TODAY_CSS))).toHaveLength(16)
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
  const failures: [string, World['stageWill'] | 'none', string][] = [
    ['no WebGL', 'webgl', 'The journal scene needs WebGL, and this browser is not giving it up'],
    ['a renderer that cannot be made', 'renderer', 'The journal scene could not be drawn here'],
    ['a stage that throws', 'throw', 'The journal scene could not be drawn here'],
    ['nothing that came up', 'none', 'The journal scene could not be drawn here'],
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

/** The scene's style sheet as it is today (journal-scene.drone.ts
 *  SCENE_CHROME_CSS), copied here so a move cannot change it unseen. */
const TODAY_CSS = `
#hc-journal-scene-host .hc-journal-scene-close{position:absolute;z-index:5;top:calc(.75rem + env(safe-area-inset-top,0px));right:calc(.75rem + env(safe-area-inset-right,0px));width:2.25rem;height:2.25rem;display:flex;align-items:center;justify-content:center;border-radius:50%;background:rgba(20,12,7,.82);border:1px solid rgba(212,175,55,.45);color:#e8d9ae;cursor:pointer;padding:0;font:1.3rem/1 serif;opacity:.55;transition:opacity .16s ease}
#hc-journal-scene-host .hc-journal-scene-close:hover,#hc-journal-scene-host .hc-journal-scene-close:focus-visible{opacity:1}
#hc-journal-scene-host canvas{z-index:1}
#hc-journal-scene-host .hc-journal-scene-header{position:absolute;z-index:0;top:calc(11% + env(safe-area-inset-top,0px));left:0;margin:0;max-width:92vw;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#e8d9ae;font:400 clamp(1.6rem,4.2vw,3.2rem)/1.2 Georgia,"Times New Roman",serif;letter-spacing:.22em;text-transform:uppercase;padding:0 .22em .5em;border-bottom:1px solid rgba(212,175,55,.45);box-sizing:border-box;pointer-events:none;text-shadow:0 2px 18px rgba(0,0,0,.6)}
#hc-journal-scene-host .hc-journal-scene-writing{position:absolute;z-index:3;margin:0;padding:0;border:0;outline:0;resize:none;overflow:hidden;background:transparent;color:#3b2410;caret-color:#7a1616;font-style:italic;font-family:"Segoe Script","Bradley Hand","Snell Roundhand","Apple Chancery","Brush Script MT",cursive;box-sizing:border-box}
#hc-journal-scene-host .hc-journal-scene-writing::placeholder{color:rgba(92,58,24,.5)}
#hc-journal-scene-host .hc-journal-scene-aspect{position:absolute;z-index:0;transform:translateY(-50%);color:#d9c79a;font-family:Georgia,"Times New Roman",serif;letter-spacing:.14em;text-transform:uppercase;white-space:nowrap;pointer-events:none;opacity:.8}
#hc-journal-scene-host .hc-journal-scene-choices{position:absolute;z-index:4;box-sizing:border-box;width:min(22rem,86vw);max-height:70%;overflow:auto;padding:.9rem 1rem 1rem;border-radius:var(--hc-radius-floating,4px);background:rgba(24,15,9,.96);border:1px solid rgba(212,175,55,.5);box-shadow:0 18px 50px rgba(0,0,0,.6);color:#e8d9ae;font-family:Georgia,"Times New Roman",serif}
#hc-journal-scene-host .hc-journal-scene-choices-title{font-size:1rem;font-style:italic;margin-bottom:.6rem;color:#f0e2b8}
#hc-journal-scene-host .hc-journal-scene-choices-group{margin:.7rem 0 .35rem;font-size:.72rem;letter-spacing:.16em;text-transform:uppercase;color:#b89a55}
#hc-journal-scene-host .hc-journal-scene-choices-row{display:flex;flex-wrap:wrap;gap:.4rem}
#hc-journal-scene-host .hc-journal-scene-choices button{font:inherit;font-size:.92rem;padding:.32rem .7rem;border-radius:999px;border:1px solid rgba(212,175,55,.4);background:rgba(212,175,55,.06);color:#e8d9ae;cursor:pointer;transition:background .14s ease,border-color .14s ease}
#hc-journal-scene-host .hc-journal-scene-choices button:hover,#hc-journal-scene-host .hc-journal-scene-choices button:focus-visible{background:rgba(212,175,55,.2);border-color:rgba(212,175,55,.85);outline:0}
#hc-journal-scene-host .hc-journal-scene-choices button.chosen{background:rgba(212,175,55,.85);border-color:#d4af37;color:#1c120a}
`

type Rules = Record<string, Record<string, string>>

/** Style sheets as the browser reads them, in document order: each of the
 *  scene's selectors (a selector list counts as each of its selectors) with
 *  its properties, the last word on a property winning. So the same rules
 *  written twice, in another order, split across sheets or selector lists,
 *  spaced otherwise or with comments read the same, and a changed, added or
 *  missing value does not. Today's selectors hold no comma of their own. */
function rules(css: string): Rules {
  const squeeze = (text: string): string => text.replace(/\s*,\s*/g, ',').replace(/\s+/g, ' ').trim()
  const out: Rules = {}
  for (const chunk of css.replace(/\/\*[\s\S]*?\*\//g, '').split('}')) {
    const at = chunk.indexOf('{')
    if (at < 0) continue
    const properties: Record<string, string> = {}
    for (const part of chunk.slice(at + 1).split(';')) {
      const colon = part.indexOf(':')
      if (colon < 0) continue
      properties[part.slice(0, colon).trim()] = squeeze(part.slice(colon + 1))
    }
    for (const selector of chunk.slice(0, at).split(',').map(squeeze)) {
      if (selector.includes('hc-journal-scene')) Object.assign(out[selector] ??= {}, properties)
    }
  }
  return out
}

/** Every value any moment gave each of the scene's properties, as one map. A
 *  property two moments disagree on reads as both its values, so it never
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
