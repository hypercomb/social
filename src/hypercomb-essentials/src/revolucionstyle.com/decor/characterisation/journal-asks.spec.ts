// revolucionstyle.com/decor/characterisation/journal-asks.spec.ts
//
// CHARACTERISATION (W0-10a): what a press asks of the journal scene TODAY,
// and what the seals offer (journal-scene.drone.ts onAsk, onDrop, #write,
// #setDown, #decide, #undecide, #key; aspect-decor.ts; decor.ts writeAspect;
// documentation/journal-decor.md "The scroll" and "Aspects").
//
//   - a press on the page asks to write: a clear box over the page, in hand
//   - a seal pressed, or carried onto the page, offers its decisions beside
//     the page; each one chosen is written as the part's own line and kept
//   - a naming seal (the humidor) sets the first line and takes one decision
//   - a seal with nothing to offer opens its line and hands over the pen
//   - the tiles under a seal's own tile are decisions too, offered first
//   - the pen is put down before a decision, so the decision joins the words
//   - a press elsewhere, or Escape, puts the decisions away
//
// Every later step of the carve must keep this file green; a step may change
// only the import paths in today.test.ts, and says so.
//
// RE-CUT after Wave 1 Stage 1A (W1-07): a seal's decisions open in the picker
// panel, a dialog holding the listbox, with a quiet "Write your own" under the
// hint ahead of the answers. Each guard is as before; where the panel's own
// button now comes first, it is pinned first and the answers after it in
// their order as before.
//
// RE-CUT after Wave 1 Stage 1B: FLAVOURS ARE THE WHEEL'S (jwize's ruling;
// scene/seams/choices.ts, kit/picker-panel/picker-panel.ts). The flavour seal
// no longer offers the wheel's flavours family by family in a panel: pressed,
// it opens the existing flavour wheel (`wheel:open`), and what the wheel
// selects is written on the page by the same rule as any decision. No panel
// ever lists a flavour, even where no wheel is listening. The guards are as
// before: the flavour seal offers the wheel's flavours (now in the wheel), and
// a decision is written through the scene as by the rule (now as the wheel
// makes it).

import { afterEach, describe, expect, it, vi } from 'vitest'
import { bootToday, type Journal } from './today.test.js'
import { FakeCatalog, World, settle, sha256, type FakeStage } from './world.test.js'

// The desk itself is pinned here, not the pages over it (D-49).
vi.mock('../scene/seams/pages.js', async load => (await import('./desk-seen.test.js')).deskSeen(load))

const JOURNAL = ['cigar-journal']
const SCROLL = [...JOURNAL, 'scroll']
const INVITATION =
  'Press here and tell this cigar’s story. Begin with its name, then give each part its own line, like Flavour: cocoa and cedar.'

let world: World
let journal: Journal | undefined

afterEach(() => { journal?.close(); journal = undefined })

/** A journal with a scroll child, its page holding these words (if any).
 *  `ready` furnishes the world before the journal starts. */
async function openWith(words?: string, ready?: (world: World) => void): Promise<FakeStage> {
  world = new World()
  if (words === undefined) world.hive.tile(SCROLL)
  else world.hive.page(SCROLL, words)
  ready?.(world)
  const booted = journal = await bootToday(world)
  return booted.open(JOURNAL)
}

/** The journal booted by this test. */
const running = (): Journal => {
  if (!journal) throw new Error('no journal was booted')
  return journal
}

const labels = (): string[] => world.choices.map(button => button.textContent ?? '')
/** The panel's quiet way to the participant's own words, ahead of every
 *  answer since W1-07 (kit/picker-panel/picker-panel.ts, `journal.picker.write`). */
const WRITE_YOUR_OWN = 'Write your own'
/** The flavour wheel's own effects (wheel/flavor-wheel.drone.ts and its
 *  service), as the choices seam speaks them. */
const WHEEL_OPEN = 'wheel:open'
const WHEEL_PICKED = 'wheel:selection-changed'

interface BusSeen { on(effect: string, handler: (payload: unknown) => void): () => void }
/** The effect bus this test's journal was booted with (core keeps one per
 *  page on globalThis; bootToday gives each test its own). */
const bus = (): BusSeen => (globalThis as unknown as { __hypercombEffectBus: BusSeen }).__hypercombEffectBus

/** A wheel listening, as the flavour wheel's bee listens: what it was asked
 *  to open on, each time. */
function listeningWheel(): { readonly opened: { readonly profile?: { readonly selected?: readonly string[] } }[]; stop(): void } {
  const opened: { profile?: { selected?: readonly string[] } }[] = []
  const stop = bus().on(WHEEL_OPEN, payload => { opened.push(payload as { profile?: { selected?: readonly string[] } }) })
  return { opened, stop }
}

/** Every flavour the wheel holds, by its words, and by its id. */
const flavourWords = (): string[] => running().flavours.flatMap(family => family.flavors.map(flavour => flavour.label))
const flavourId = (label: string): string =>
  (running().flavours.flatMap(family => family.flavors).find(flavour => flavour.label === label) as { id?: string } | undefined)?.id ?? ''

const pages = (): string[] => world.hive.commits.map(commit => world.hive.text((commit.layer['page'] as string[])[0]) ?? '')

describe('a press on the page asks to write', () => {
  it('lays a writing box over the page, ready for the pen, its keys kept from the hive', async () => {
    const stage = await openWith('Padron 1964')
    stage.press('scroll', 'write')
    await settle()
    const box = world.box!

    expect(box.tagName).toBe('TEXTAREA')
    expect(box.parentElement).toBe(world.host)
    expect(box.spellcheck).toBe(false)
    expect(box.placeholder).toBe(INVITATION)
    expect(box.getAttribute('aria-label')).toBe('Journal')
    expect(document.activeElement).toBe(box)
    expect([box.selectionStart, box.selectionEnd]).toEqual([11, 11])

    let heard = 0
    const ear = (): void => { heard++ }
    window.addEventListener('keydown', ear)
    try {
      box.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }))
      expect(heard).toBe(0)
    } finally { window.removeEventListener('keydown', ear) }
  })

  it('opens one writing box at a time', async () => {
    const stage = await openWith()
    stage.press('scroll', 'write')
    stage.press('scroll', 'write')
    await settle()
    expect(document.querySelectorAll('.hc-journal-scene-writing')).toHaveLength(1)
  })

  it('writes only on an artifact that has a page', async () => {
    const stage = await openWith()
    stage.press('cigar', 'write')
    await settle()
    expect(world.box).toBeNull()
  })
})

describe('a seal offers its decisions', () => {
  it('offers them beside the page, under the seal\'s hint', async () => {
    const stage = await openWith('Padron 1964')
    stage.press('strength', 'use')
    await settle()
    const panel = world.panel!

    // W1-07: the panel is a dialog named for the seal; the answers are a
    // listbox inside it, labelled by the seal's hint.
    expect(panel.parentElement).toBe(world.host)
    expect(panel.getAttribute('role')).toBe('dialog')
    expect(panel.getAttribute('aria-label')).toBe('Strength')
    const title = panel.querySelector('.hc-journal-scene-choices-title')
    expect(title?.textContent).toBe('How strong it was.')
    const list = panel.querySelector('[role="listbox"]')
    expect(list?.getAttribute('aria-labelledby')).toBe(title?.id)
    expect(panel.querySelectorAll('.hc-journal-scene-choices-group')).toHaveLength(0)

    // "Write your own" first, a plain button that opens the field; then the
    // answers in their order as before, each an option of the listbox.
    expect(labels()).toEqual([WRITE_YOUR_OWN, 'Mild', 'Mild to medium', 'Medium', 'Medium to full', 'Full'])
    const [write, ...answers] = world.choices
    expect([write!.type, write!.getAttribute('role'), write!.closest('[role="listbox"]')]).toEqual(['button', null, null])
    expect(answers.every(button => button.getAttribute('role') === 'option' && button.type === 'button')).toBe(true)
    expect(answers.every(button => button.closest('[role="listbox"]') === list)).toBe(true)
  })

  it('writes each decision chosen as the part\'s own line, keeps it, and stays up for more', async () => {
    const stage = await openWith('Padron 1964')
    stage.press('strength', 'use')
    await settle()

    world.choice('Medium').click()
    await settle()
    expect(stage.said.get('scroll')).toEqual({ words: 'Padron 1964\nStrength: Medium', invitation: INVITATION })
    expect(world.choice('Medium').classList.contains('chosen')).toBe(true)

    world.choice('Full').click()
    await settle()
    expect(stage.said.get('scroll')?.words).toBe('Padron 1964\nStrength: Medium, Full')
    expect(world.panel).not.toBeNull()
    expect(pages()).toEqual(['Padron 1964\nStrength: Medium', 'Padron 1964\nStrength: Medium, Full'])
    expect(world.hive.commits.every(commit => commit.segments.join('/') === SCROLL.join('/'))).toBe(true)
  })

  it('takes a decision off when it is chosen again, and never writes it twice', async () => {
    const stage = await openWith('Padron 1964\nStrength: Medium')
    stage.press('strength', 'use')
    await settle()
    world.choice('Medium').click()
    await settle()

    expect(stage.said.get('scroll')?.words).toBe('Padron 1964')

    world.choice('Medium').click()
    await settle()
    expect(stage.said.get('scroll')?.words).toBe('Padron 1964\nStrength: Medium')
  })

  it('opens the flavour wheel for the flavour seal, on no flavour the page does not say, and lays no panel', async () => {
    const stage = await openWith('Padron 1964\nFlavour: Cocoa')
    const wheel = listeningWheel()
    try {
      stage.press('flavour', 'use')
      await settle()

      expect(wheel.opened).toHaveLength(1)
      const selected = wheel.opened[0]?.profile?.selected
      expect(Array.isArray(selected)).toBe(true)
      for (const flavour of selected ?? []) expect(['Cocoa', flavourId('Cocoa')]).toContain(flavour)
      expect(world.panel).toBeNull()
      expect(document.querySelectorAll('.hc-journal-picker, .hc-journal-scene-choices')).toHaveLength(0)
    } finally { wheel.stop() }
  })

  it('lists no flavour in a panel, even where no wheel is listening: the participant\'s own words only', async () => {
    const stage = await openWith()
    stage.press('flavour', 'use')
    await settle()

    expect(world.panel?.getAttribute('aria-label')).toBe('Flavour')
    expect(labels()).toEqual([WRITE_YOUR_OWN])
    const words = new Set(flavourWords())
    const shown = [...world.panel!.querySelectorAll('button, [role="option"]')].map(part => part.textContent ?? '')
    expect(shown.filter(text => words.has(text))).toEqual([])
    expect(world.panel!.querySelectorAll('[role="option"]')).toHaveLength(0)
  })

  it('names the cigar with the humidor: the kept cigars by maker, one decision, the first line', async () => {
    const stage = await openWith('Flavour: Cocoa', w => {
      w.ioc.register('@revolucionstyle.com/CigarCatalogService', new FakeCatalog([
        { brand: 'Padron', line: '1964 Anniversary', name: 'Maduro', vitola: 'Toro', wrapper: 'Maduro', origin: 'Nicaragua', strength: 'full' },
        { brand: 'Arturo Fuente', line: 'Opus X', name: 'Robusto', vitola: 'Robusto', wrapper: 'Rosado', origin: 'Dominican Republic', strength: 'full' },
        { brand: 'Padron', line: '1926', name: 'No. 9', vitola: 'Robusto', wrapper: 'Maduro', origin: 'Nicaragua', strength: 'full' },
      ]))
    })
    stage.press('humidor', 'use')
    // The catalog's records are made (hashed) before the humidor deals them.
    for (let wait = 0; wait < 200 && !world.panel; wait++) await new Promise<void>(done => setTimeout(done, 10))

    expect(world.panel?.getAttribute('aria-label')).toBe('Cigar')
    // Re-pinned for Wave 3: the humidor deals the kit's cards (W3-R04), each
    // its cigar's name, then its vitola, where it came from and its leaf, in
    // the catalog's order. Re-pinned for the closing pass: a maker's cigars
    // lie together under ONE heading of its name (it showed Padron twice and
    // Arturo Fuente under none), each maker headed once a family is dealt.
    // Re-pinned for W3-12 owed 2: the house's examples stay offered BESIDE
    // the kept cigars (the one chooser's `houseBeside`), after them.
    const names = ['Padron 1964 Anniversary Maduro', 'Padron 1926 No. 9', 'Arturo Fuente Opus X Robusto']
    expect(labels()[0]).toBe(WRITE_YOUR_OWN)
    expect(labels().slice(1, 1 + names.length).map(label => names.find(name => label.startsWith(name)) ?? label)).toEqual(names)
    const beside = labels().slice(1 + names.length)
    expect(beside.length).toBeGreaterThan(0)
    expect(beside.every(label => label.startsWith('Revolución'))).toBe(true)
    const headings = [...world.panel!.querySelectorAll('[role="group"][aria-labelledby]')]
      .map(group => (world.panel!.ownerDocument.getElementById(group.getAttribute('aria-labelledby')!)?.textContent ?? '').trim())
      .filter(Boolean)
    expect(headings.filter(heading => /padron/i.test(heading))).toHaveLength(1)
    expect(headings.filter(heading => /fuente/i.test(heading))).toHaveLength(1)
    // One decision: the answers are not a multiple choice.
    expect(world.panel!.querySelector('[role="listbox"]')?.hasAttribute('aria-multiselectable')).toBe(false)

    // The line names the record as its words make it: its name and its vitola (humidorRecordWords).
    world.choices.find(card => (card.textContent ?? '').startsWith('Padron 1926 No. 9'))!.click()
    await settle()
    expect(stage.said.get('scroll')?.words).toBe('Padron 1926 No. 9 Robusto\nFlavour: Cocoa')
    expect(world.panel).toBeNull()
    expect(pages()).toEqual(['Padron 1926 No. 9 Robusto\nFlavour: Cocoa'])
  })

  it('opens the pen on the page as it is when the humidor has no kept cigars', async () => {
    const stage = await openWith('Flavour: Cocoa')
    stage.press('humidor', 'use')
    // The humidor asks its catalog before it answers (W3-R20: an empty one
    // deals the house's examples), so the pen is waited for, not a turn count.
    for (let wait = 0; wait < 200 && !world.box && !world.panel; wait++) await new Promise<void>(done => setTimeout(done, 10))

    expect(world.panel).toBeNull()
    expect(world.box?.value).toBe('Flavour: Cocoa')
  })

  it('opens the line and hands over the pen when the seal has nothing to choose among', async () => {
    const stage = await openWith('Padron 1964')
    stage.press('pairing', 'use')
    await settle()

    expect(world.panel).toBeNull()
    expect(world.box?.value).toBe('Padron 1964\nPairing: ')
    expect(world.hive.commits).toEqual([])

    world.box!.value += 'Rum'
    world.box!.blur()
    await settle()
    expect(pages()).toEqual(['Padron 1964\nPairing: Rum'])
  })

  it('offers the tiles under the seal\'s own tile first, read as words, never twice', async () => {
    const stage = await openWith(undefined, w => {
      w.hive.tile([...JOURNAL, 'burn', 'tunnelled'])
      w.hive.tile([...JOURNAL, 'burn', 'razor-even'])
      w.hive.tile([...JOURNAL, 'burn', 'self_correcting'])
    })
    stage.press('burn', 'use')
    await settle()

    expect(labels()).toEqual([WRITE_YOUR_OWN, 'tunnelled', 'self correcting', 'Razor even', 'Even', 'A little wavy', 'Canoed', 'Needed relighting'])
  })
})

describe('a seal carried onto the page', () => {
  it('offers its decisions when it is let go over the page', async () => {
    const stage = await openWith()
    stage.drop('wrapper', 'scroll', { x: 500, y: 400 })
    await settle()
    expect(world.panel?.getAttribute('aria-label')).toBe('Wrapper')
  })

  it('offers nothing when it is let go over nothing, or over what is not written on', async () => {
    const stage = await openWith()
    stage.drop('wrapper', null, { x: 500, y: 400 })
    stage.drop('wrapper', 'cigar', { x: 500, y: 400 })
    stage.drop('cigar', 'scroll', { x: 500, y: 400 })
    await settle()
    expect(world.panel).toBeNull()
    expect(world.box).toBeNull()
  })
})

describe('the pen and the decisions', () => {
  it('puts the pen down before offering, so a decision joins what was just written', async () => {
    const stage = await openWith()
    stage.press('scroll', 'write')
    await settle()
    world.box!.value = 'Padron'

    stage.press('strength', 'use')
    await settle()
    expect(world.box).toBeNull()
    world.choice('Mild').click()
    await settle()

    expect(pages()).toEqual(['Padron', 'Padron\nStrength: Mild'])
    expect(stage.said.get('scroll')?.words).toBe('Padron\nStrength: Mild')
  })

  it('puts the decisions away at a press elsewhere, not at a press among them', async () => {
    const stage = await openWith()
    stage.press('vitola', 'use')
    await settle()

    world.pointerDown(world.choice('Robusto'))
    expect(world.panel).not.toBeNull()
    world.pointerDown(world.host!)
    expect(world.panel).toBeNull()
  })

  // RE-PINNED 2026-12-20 (jwize: "when you're in the journal you're in the journal"): the
  // next Escape stays; the frame's way out is the act that leaves.
  it('puts the decisions away on Escape, and stays in the journal on the next', async () => {
    const stage = await openWith()
    stage.press('draw', 'use')
    await settle()

    const first = world.key('Escape')
    expect(first.defaultPrevented).toBe(true)
    expect(world.panel).toBeNull()
    expect(world.view.mode).toBe('journal')

    world.key('Escape')
    await settle()
    expect(world.view.mode).toBe('journal')
  })

  it('replaces the decisions on show when another seal is pressed', async () => {
    const stage = await openWith()
    stage.press('draw', 'use')
    await settle()
    stage.press('burn', 'use')
    await settle()

    expect(document.querySelectorAll('.hc-journal-scene-choices')).toHaveLength(1)
    expect(world.panel?.getAttribute('aria-label')).toBe('Burn')
  })

  it('offers nothing until the scene has read its page', async () => {
    world = new World()
    world.hive.page(SCROLL, 'Old words')
    journal = await bootToday(world)
    const release = world.hive.hold()
    const first = await running().open(JOURNAL)
    first.press('scroll', 'write')
    await settle()
    world.box!.value = 'New words'
    world.box!.blur()
    await settle()
    world.view.setMode('hexagons')
    await settle()

    const again = await running().open(JOURNAL)
    again.press('strength', 'use')
    await settle()
    expect(world.panel).toBeNull()

    release()
    await settle()
    world.choice('Mild').click()
    await settle()
    expect(again.said.get('scroll')?.words).toBe('New words\nStrength: Mild')
  })
})

describe('the rule a decision is written by', () => {
  const cases: [string, [string, string, string, boolean?], string][] = [
    ['starts the part\'s line at the end', ['Padron 1964', 'Flavour', 'Cocoa'], 'Padron 1964\nFlavour: Cocoa'],
    ['adds to the part\'s line after a comma', ['Padron 1964\nFlavour: Cocoa', 'flavour', 'Cedar'], 'Padron 1964\nFlavour: Cocoa, Cedar'],
    ['never writes a decision twice, in any case', ['Flavour: Cocoa', 'Flavour', 'cocoa'], 'Flavour: Cocoa'],
    ['opens an empty line for an empty decision', ['Padron 1964', 'Pairing', ''], 'Padron 1964\nPairing: '],
    ['fills a line left open', ['Pairing: ', 'Pairing', 'Rum'], 'Pairing: Rum'],
    ['drops blank lines before a new line', ['Padron 1964\n\n\n', 'Burn', 'Even'], 'Padron 1964\nBurn: Even'],
    ['knows a part by a full-width colon', ['Burn： Even', 'Burn', 'Canoed'], 'Burn： Even, Canoed'],
    ['names on a first line that is not a part', ['Old name\nBurn: even', 'Cigar', 'Padron 1964', true], 'Padron 1964\nBurn: even'],
    ['names above a first line that is a part', ['Burn: even', 'Cigar', 'Padron 1964', true], 'Padron 1964\nBurn: even'],
    ['names a blank page', ['', 'Cigar', 'Padron 1964', true], 'Padron 1964'],
    ['leaves the page alone for an empty name', ['Burn: even', 'Cigar', '', true], 'Burn: even'],
  ]

  it.each(cases)('%s', async (_, [words, part, decision, names], expected) => {
    world = new World()
    journal = await bootToday(world)
    expect(running().writeAspect(words, part, decision, names)).toBe(expected)
  })

  it('writes the same line through the scene as by the rule', async () => {
    const stage = await openWith('Padron 1964\nFlavour: Cocoa')
    const wheel = listeningWheel()
    stage.press('flavour', 'use')
    await settle()
    const cedar = running().flavours.flatMap(family => family.flavors).find(flavour => flavour.label !== 'Cocoa')!.label
    // A flavour is chosen in the wheel: it holds what it was opened on, and
    // the flavour taken, by its id, as the wheel's service says it.
    const held = wheel.opened[0]?.profile?.selected ?? []
    running().emit(WHEEL_PICKED, { selected: [...held, flavourId(cedar)] })
    await settle()
    wheel.stop()

    const expected = running().writeAspect('Padron 1964\nFlavour: Cocoa', 'Flavour', cedar)
    expect(stage.said.get('scroll')?.words).toBe(expected)
    expect(world.hive.commits.map(commit => commit.layer['page'])).toEqual([[sha256(expected)]])
  })
})
