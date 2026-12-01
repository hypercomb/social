// recipe/recipe-post.spec.ts : the form a phone posts from. The rules that turn
// what was typed into an entry, the changes a poster has left, and the page as
// DOM (jsdom). No network and no IoC.

import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  RECIPE_POST_CHANGES,
  recipePostChanges,
  recipePostDocument,
  recipePostPage,
  recipePostRecipe,
  recipePostRefusal,
  recipePostSections,
  type RecipePostPageOptions,
} from './recipe-post.js'
import { parseRecipe, recipeBytes, recipeSignatures, type RecipeTemplateDocument } from './recipe-template.js'

const say = (_key: string, fallback: string): string => fallback
const SIG = 'c'.repeat(64)

const LAYOUT: RecipeTemplateDocument = {
  name: 'Class',
  sections: [
    { key: 'story', kind: 'text', label: 'The story' },
    { key: 'look', kind: 'pictures', label: 'How it looks' },
    { key: 'facts', kind: 'facts', label: 'At a glance', fields: ['Serves', 'Time'] },
    { key: 'ingredients', kind: 'ingredients', label: 'What you need' },
    { key: 'steps', kind: 'steps', label: 'How it is made' },
    { key: 'links', kind: 'links', label: 'Watch' },
  ],
}
const TEMPLATE = { ...LAYOUT, sig: SIG }

const fields = (values: Record<string, string>, name = 'Ana', title = 'Sunday soup') => ({ name, title, values })

describe('the sections a poster fills', () => {
  it('leaves pictures out, and says which', () => {
    const { asked, leftOut } = recipePostSections(LAYOUT)
    expect(asked.map(section => section.key)).toEqual(['story', 'facts', 'ingredients', 'steps', 'links'])
    expect(leftOut.map(section => section.key)).toEqual(['look'])
  })
})

describe('what was typed, as a recipe', () => {
  it('reads each kind from plain lines, and names the template and nothing else', async () => {
    const made = recipePostDocument(TEMPLATE, fields({
      story: '  Grandmother made it.\r\nOn Sundays.  ',
      facts: 'Serves: 4\nTime:\n',
      ingredients: '2 cups flour\nsalt',
      steps: '1. Boil water\n2) Add salt',
      links: 'https://example.com/v A video of it\n\nhttps://example.org',
    }), say)
    expect(made.problem).toBeUndefined()
    expect(made.recipe.template).toBe(SIG)
    expect(made.recipe.values).toEqual({
      story: { kind: 'text', text: 'Grandmother made it.\nOn Sundays.' },
      // A suggested name with nothing after it was not answered.
      facts: { kind: 'facts', facts: [{ label: 'Serves', value: '4' }] },
      ingredients: { kind: 'ingredients', items: [{ amount: '2 cups', item: 'flour' }, { item: 'salt' }] },
      steps: { kind: 'steps', steps: [{ text: 'Boil water' }, { text: 'Add salt' }] },
      links: { kind: 'links', links: [{ url: 'https://example.com/v', label: 'A video of it' }, { url: 'https://example.org/' }] },
    })
    expect(recipeSignatures(made.recipe)).toEqual([SIG])
  })

  it('leaves an empty section out', () => {
    const made = recipePostDocument(TEMPLATE, fields({ story: 'Hi', ingredients: '  \n ' }), say)
    expect(Object.keys(made.recipe.values)).toEqual(['story'])
  })

  it('names the line of a link section that is not a link, and keeps the rest to measure', () => {
    const made = recipePostDocument(TEMPLATE, fields({ story: 'Hi', links: 'https://example.com\njust words' }), say)
    expect(made.problem).toBe('In Watch, line 2 is not a link. A link begins with https://.')
    expect(Object.keys(made.recipe.values)).toEqual(['story'])
  })

  it('names the line of a facts section with no colon', () => {
    expect(recipePostDocument(TEMPLATE, fields({ facts: 'Serves four' }), say).problem)
      .toBe('In At a glance, write line 1 as a name, a colon and its value, like "Serves: 4".')
  })
})

describe('the entry a press posts', () => {
  it('is the canonical recipe as text, which the reader accepts', async () => {
    const built = await recipePostRecipe(TEMPLATE, fields({ story: 'Hi', ingredients: '1 egg' }, '  Ana  ', ' Soup '), say)
    expect(built.ok).toBe(true)
    if (!built.ok) return
    expect(built.name).toBe('Ana')
    expect(built.title).toBe('Soup')
    const bytes = new TextEncoder().encode(built.content)
    expect(bytes).toEqual(recipeBytes(built.recipe))
    expect((await parseRecipe(bytes)).ok).toBe(true)
  })

  it('refuses a name or a title out of the reader\'s one-line rule', async () => {
    expect(await recipePostRecipe(TEMPLATE, fields({ story: 'Hi' }, '   '), say)).toMatchObject({ ok: false, reason: expect.stringContaining('name you go by') })
    expect(await recipePostRecipe(TEMPLATE, fields({ story: 'Hi' }, 'a'.repeat(49)), say)).toMatchObject({ ok: false })
    expect(await recipePostRecipe(TEMPLATE, fields({ story: 'Hi' }, 'Ana‮'), say)).toMatchObject({ ok: false })
    expect(await recipePostRecipe(TEMPLATE, fields({ story: 'Hi' }, 'Ana', ''), say)).toMatchObject({ ok: false, reason: expect.stringContaining('title') })
    expect(await recipePostRecipe(TEMPLATE, fields({ story: 'Hi' }, 'Ana', 't'.repeat(121)), say)).toMatchObject({ ok: false })
  })

  it('refuses an entry with nothing written, and a line that is not right', async () => {
    // No part in the entry at all: said at the tray the parts are pulled from.
    expect(await recipePostRecipe(TEMPLATE, fields({}), say)).toEqual({ ok: false, reason: 'Add a part to your entry first, then write in it.', at: 'parts' })
    // A part pulled in and left empty: said at the first of them.
    expect(await recipePostRecipe(TEMPLATE, fields({ steps: '', story: '  ' }), say)).toEqual({ ok: false, reason: 'Write something in your entry before you post it.', at: 'section:steps' })
    expect(await recipePostRecipe(TEMPLATE, fields({ story: 'Hi', links: 'nope' }), say)).toMatchObject({ ok: false, reason: expect.stringContaining('line 1 is not a link') })
  })

  it('names the field a refusal is about, so the page can say it there', async () => {
    expect(await recipePostRecipe(TEMPLATE, fields({ story: 'Hi' }, ''), say)).toMatchObject({ ok: false, at: 'name' })
    expect(await recipePostRecipe(TEMPLATE, fields({ story: 'Hi' }, 'Ana', ''), say)).toMatchObject({ ok: false, at: 'title' })
    expect(await recipePostRecipe(TEMPLATE, fields({ story: 'Hi', facts: 'Serves four' }), say)).toMatchObject({ ok: false, at: 'section:facts' })
    // The first line that is not right is the one named.
    expect(recipePostDocument(TEMPLATE, fields({ facts: 'Serves four', links: 'nope' }), say).problemAt).toBe('facts')
  })

  it('refuses what the reader would refuse', async () => {
    const built = await recipePostRecipe(TEMPLATE, fields({ ingredients: 'x'.repeat(201) }), say)
    expect(built).toMatchObject({ ok: false, reason: expect.stringContaining('cannot be posted') })
  })
})

describe('the changes a poster has left', () => {
  it('spends one of 8 a press, and keeps the last for a take-back', () => {
    expect(RECIPE_POST_CHANGES).toBe(8)
    expect(recipePostChanges(0, 'none')).toEqual({ left: 8, post: true, takeBack: false })
    expect(recipePostChanges(6, 'posted')).toEqual({ left: 2, post: true, takeBack: true })
    expect(recipePostChanges(7, 'posted')).toEqual({ left: 1, post: false, takeBack: true })
    expect(recipePostChanges(8, 'posted')).toEqual({ left: 0, post: false, takeBack: false })
  })

  it('takes back only an entry that is posted', () => {
    expect(recipePostChanges(2, 'gone').takeBack).toBe(false)
    expect(recipePostChanges(2, 'none').takeBack).toBe(false)
  })
})

describe('the host\'s refusals, in the page\'s words', () => {
  it('says each reason the host sends for an entry as a sentence of the page\'s, under its key', () => {
    const keys: string[] = []
    const keyed = (key: string, fallback: string, params?: Record<string, string | number>): string => {
      keys.push(key)
      return fallback.replace(/\{(\w+)\}/g, (hole, name: string) => params && name in params ? String(params[name]) : hole)
    }
    expect(recipePostRefusal('this one is closed', keyed)).toBe('This one is closed, so your entry was not posted.')
    expect(recipePostRefusal('this one has expired', keyed)).toBe('This one has expired, so your entry was not posted.')
    expect(recipePostRefusal('this one is full', keyed)).toBe('This one is full, so your entry was not posted.')
    expect(recipePostRefusal('this key has posted its 8 here', keyed)).toBe('You have used all 8 changes here.')
    expect(recipePostRefusal('an entry is at most 4096 bytes', keyed)).toBe('Your entry is too long for this host.')
    expect(recipePostRefusal('entry stamp is more than ten minutes from this host\'s clock', keyed)).toContain('too far apart')
    expect(recipePostRefusal('an entry carries a title of one line, 1 to 120 characters', keyed)).toContain('name or title')
    expect(recipePostRefusal('no pool is open at this address', keyed)).toBe('This host is not taking posts for this code.')
    expect(recipePostRefusal('this address is not an entry pool', keyed)).toBe('This host is not taking posts for this code.')
    expect(recipePostRefusal('this host could not take the entry', keyed)).toContain('Try again in a moment')
    expect(recipePostRefusal('invalid entry signature', keyed)).toBe('This host could not read the entry this page made, so it was not posted.')
    expect(recipePostRefusal('the id is not the lowercase hash of this event', keyed)).toBe('This host could not read the entry this page made, so it was not posted.')
    expect(keys.every(key => key.startsWith('recipe.post.refused.'))).toBe(true)
    expect(keys).not.toContain('recipe.post.refused.other')
  })

  it('keeps a reason it does not know in the host\'s own words, inside a sentence of the page\'s, and says nothing for none', () => {
    expect(recipePostRefusal('  the moon is\nin the way ', say)).toBe('The host did not take your entry. It said: the moon is in the way')
    expect(recipePostRefusal('', say)).toBe('')
  })
})

/** Put every part the form offers on the surface, each chosen on the rail and added from its details: the entry opens empty. */
const pullIn = (root: HTMLElement): void => {
  for (const key of [...root.querySelectorAll<HTMLButtonElement>('.hc-parts-offer:not(.is-in)')].map(offer => offer.dataset['part'])) {
    root.querySelector<HTMLButtonElement>(`.hc-parts-offer[data-part="${key}"]`)!.click()
    root.querySelector<HTMLButtonElement>('.hc-parts-add')!.click()
  }
}

describe('the page', () => {
  const made: { dispose(): void }[] = []
  afterEach(() => { for (const page of made.splice(0)) page.dispose() })

  const page = (over: Partial<RecipePostPageOptions> = {}) => {
    const calls = { close: 0, input: 0, post: 0, back: 0, opened: [] as string[] }
    const handle = recipePostPage({
      say, title: 'Tuesday class',
      onClose: () => { calls.close++ }, onInput: () => { calls.input++ }, onPost: () => { calls.post++ },
      onTakeBack: () => { calls.back++ }, onOpen: sig => { calls.opened.push(sig) },
      ...over,
    })
    document.body.append(handle.element)
    made.push(handle)
    return { handle, calls, root: handle.element }
  }

  it('adds no listener when its module loads: only a page made listens', async () => {
    // A fresh copy, its imports loaded first, so only this module's own top level runs under the spy.
    vi.resetModules()
    await Promise.all([
      import('@hypercomb/core'), import('../pools/open-entries.js'), import('./recipe-catalogue.js'), import('./recipe-page.js'),
      import('./recipe-post-style.js'), import('./recipe-style.js'), import('./recipe-template.js'),
    ])
    // jsdom's window holds its own copy of the method, so it is watched beside the prototype.
    const spies = [vi.spyOn(EventTarget.prototype, 'addEventListener'), vi.spyOn(window, 'addEventListener'), vi.spyOn(document, 'addEventListener')]
    try {
      const again = await import('./recipe-post.js')
      expect(typeof again.recipePostPage).toBe('function')
      for (const spy of spies) expect(spy).not.toHaveBeenCalled()
    } finally { for (const spy of spies) spy.mockRestore() }
  })

  it('draws one part per section, says pictures are left out, and keeps what was typed for the same template', () => {
    const { handle, root, calls } = page()
    handle.setForm(LAYOUT)
    pullIn(root)
    const areas = [...root.querySelectorAll('textarea')]
    expect(areas.map(area => area.dataset['kind'])).toEqual(['text', 'facts', 'ingredients', 'steps', 'links'])
    expect(root.textContent).toContain('Pictures cannot be posted from this page, so How it looks is left out.')
    expect(root.textContent).toContain('can be read by anyone with this code')
    const facts = areas[1] as HTMLTextAreaElement
    expect(facts.placeholder).toBe('Serves: \nTime: ')
    const story = areas[0] as HTMLTextAreaElement
    const before = calls.input
    story.value = 'Hi'
    story.dispatchEvent(new Event('input'))
    expect(calls.input).toBe(before + 1)
    handle.setForm(LAYOUT)
    expect(handle.fields().values['story']).toBe('Hi')
    expect(root.querySelectorAll('textarea')).toHaveLength(5)
    handle.setForm(null)
    expect((root.querySelector('[role="form"]') as HTMLElement).hidden).toBe(true)
  })

  it('puts focus on its heading, and offers Try again only when asked to', () => {
    let retried = 0
    const { handle, root } = page({ onRetry: () => { retried++ } })
    handle.focus()
    expect(document.activeElement).toBe(root.querySelector('h1'))
    const retry = root.querySelector<HTMLButtonElement>('.hc-recipe-post-retry')!
    expect(retry.hidden).toBe(true)
    handle.setRetry(true)
    expect(retry.hidden).toBe(false)
    retry.click()
    retry.click()
    expect(retried).toBe(1)
    expect(retry.hidden).toBe(true)
    expect(document.activeElement).toBe(root.querySelector('h1'))
  })

  it('says the press under way on the press, and shuts both while it runs', () => {
    const { handle, root, calls } = page()
    handle.setForm(LAYOUT)
    const [post, back] = [...root.querySelectorAll('.hc-recipe-post-actions button')] as HTMLButtonElement[]
    // Take it back is a plain word: only Post carries a weight of its own.
    expect(back!.className).toBe('hc-recipe-btn')
    handle.setActions({ post: true, takeBack: true, posted: true, sending: 'post' })
    expect(post!.textContent).toBe('Posting…')
    expect(post!.disabled).toBe(true)
    expect(back!.disabled).toBe(true)
    post!.click()
    expect(calls.post).toBe(0)
    handle.setActions({ post: true, takeBack: true, posted: true, sending: 'back' })
    expect(back!.textContent).toBe('Taking it back…')
    handle.setActions({ post: true, takeBack: true, posted: true })
    expect(post!.textContent).toBe('Post the change')
    expect(back!.textContent).toBe('Take it back')
    expect(post!.disabled).toBe(false)
  })

  it('says the state and when it ends, and presses only what is open', () => {
    const { handle, root, calls } = page()
    handle.setState('This one is open.', 'Open until Tuesday.')
    expect(root.querySelector('.hc-recipe-post-state')?.textContent).toBe('This one is open.')
    expect(root.textContent).toContain('Open until Tuesday.')
    handle.setForm(LAYOUT)
    const [post, back] = [...root.querySelectorAll('.hc-recipe-post-actions button')] as HTMLButtonElement[]
    handle.setActions({ post: false, takeBack: false, posted: false })
    post!.click()
    expect(calls.post).toBe(0)
    expect(back!.hidden).toBe(true)
    handle.setActions({ post: true, takeBack: true, posted: true })
    expect(post!.textContent).toBe('Post the change')
    post!.click()
    back!.click()
    expect(calls).toMatchObject({ post: 1, back: 1 })
  })

  it('opens empty, and holds only the parts put on its surface, in the order they were put there', () => {
    const { handle, root, calls } = page()
    handle.setForm(LAYOUT)
    const rail = (): string[] => [...root.querySelectorAll<HTMLButtonElement>('.hc-parts-offer')].map(one => `${one.title}${one.classList.contains('is-in') ? ' (in)' : ''}`)
    const onSurface = (): string[] => [...root.querySelectorAll('.hc-recipe-post-surface .hc-recipe-label')].map(one => one.textContent ?? '')
    const offer = (label: string): HTMLButtonElement => [...root.querySelectorAll<HTMLButtonElement>('.hc-parts-offer')].find(one => one.title === label)!
    const add = (): HTMLButtonElement => root.querySelector<HTMLButtonElement>('.hc-parts-add')!
    // Three columns: the rail, the entry, the details.
    const form = root.querySelector('.hc-recipe-post-form[role="form"]')!
    expect([...form.children].map(one => one.className)).toEqual(['hc-parts', 'hc-recipe-post-entry', 'hc-parts-details'])
    // Nothing is on the surface, not even the name: every part is on the rail, pictures never.
    expect(onSurface()).toEqual([])
    expect(root.querySelector('.hc-recipe-post-surface')?.classList.contains('is-empty')).toBe(true)
    expect(root.querySelector('.hc-recipe-post-empty')?.textContent).toBe('Your entry is empty. Drag a part here from the left.')
    expect(root.querySelectorAll('.hc-recipe-post-form input, .hc-recipe-post-form textarea')).toHaveLength(0)
    expect(handle.fields()).toEqual({ name: '', title: '', values: {} })
    expect(rail()).toEqual(['The name you go by', 'The title of your entry', 'The story', 'At a glance', 'What you need', 'How it is made', 'Watch'])
    // Each part wears the icon of what it is in a recipe.
    expect([...root.querySelectorAll('.hc-parts-offer svg')].map(one => one.getAttribute('data-mark'))).toEqual(['person', 'card', 'book', 'clock', 'basket', 'pot', 'screen'])
    // Before a part is chosen the details say how the page works.
    expect(root.querySelector('.hc-parts-about')?.textContent).toBe('Drag a part onto your entry. Press one to read what it is for.')
    expect(add().hidden).toBe(true)
    // Pressed: the details say what it is and how it is written, with a press that adds it. Nothing is added yet.
    offer('What you need').click()
    expect(root.querySelector('.hc-parts-title')?.textContent).toBe('What you need')
    expect(root.querySelector('.hc-parts-how')?.textContent).toContain('amount first')
    expect(offer('What you need').getAttribute('aria-pressed')).toBe('true')
    expect(add().textContent).toBe('Add to my entry')
    expect(onSurface()).toEqual([])
    // Added: it is on the surface with its instructions, takes the focus, and the room is measured again.
    add().click()
    offer('The story').click()
    // A section whose template says nothing about it has nothing to say here either.
    expect(root.querySelector<HTMLElement>('.hc-parts-about')?.hidden).toBe(true)
    add().click()
    expect(onSurface()).toEqual(['What you need', 'The story'])
    expect(rail()).toContain('The story (in)')
    expect(root.querySelector('.hc-recipe-post-surface .hc-recipe-hint')?.textContent).toContain('amount first')
    expect((document.activeElement as HTMLElement | null)?.dataset['kind']).toBe('text')
    expect(calls.input).toBe(2)
    expect(Object.keys(handle.fields().values)).toEqual(['ingredients', 'story'])
    // A part on the surface says so in the details, and can be taken out from there.
    offer('What you need').click()
    expect(root.querySelector<HTMLElement>('.hc-parts-in')?.hidden).toBe(false)
    expect(add().textContent).toBe('Take it out')
    // Taken out by its own press: it is on offer again, focus goes to its icon, and its words are kept.
    const story = root.querySelector<HTMLTextAreaElement>('textarea[data-kind="text"]')!
    story.value = 'Sundays.'
    const out = story.closest('.hc-recipe-post-part')!.querySelector<HTMLButtonElement>('.hc-recipe-post-out')!
    expect(out.getAttribute('aria-label')).toBe('Take The story out')
    out.click()
    expect(onSurface()).toEqual(['What you need'])
    expect(document.activeElement).toBe(offer('The story'))
    expect(handle.fields().values).toEqual({ ingredients: '' })
    offer('The story').click()
    add().click()
    expect(handle.fields().values['story']).toBe('Sundays.')
    // The name and the title are parts like any other.
    offer('The name you go by').click()
    add().click()
    ;(document.activeElement as HTMLInputElement).value = 'Ana'
    expect(handle.fields().name).toBe('Ana')
    expect(handle.fields().title).toBe('')
  })

  it('takes a part dragged from the rail where it is let go on the surface, and nothing let go elsewhere', () => {
    const { handle, root } = page()
    handle.setForm(LAYOUT)
    const surface = root.querySelector<HTMLElement>('.hc-recipe-post-surface')!
    surface.getBoundingClientRect = () => ({ left: 100, right: 500, top: 0, bottom: 400, width: 400, height: 400, x: 100, y: 0, toJSON: () => ({}) })
    const offer = (label: string): HTMLButtonElement => [...root.querySelectorAll<HTMLButtonElement>('.hc-parts-offer')].find(one => one.title === label)!
    const onSurface = (): string[] => [...root.querySelectorAll('.hc-recipe-post-surface .hc-recipe-label')].map(one => one.textContent ?? '')
    const pointer = (target: Element, type: string, x: number, y: number): void => { target.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y })) }
    const drag = (label: string, x: number, y: number): void => {
      const from = offer(label)
      pointer(from, 'pointerdown', 20, 20)
      pointer(from, 'pointermove', 60, 30)
      expect(root.querySelector('.hc-parts-ghost')).not.toBeNull()
      expect(surface.classList.contains('is-target')).toBe(true)
      pointer(from, 'pointermove', x, y)
      pointer(from, 'pointerup', x, y)
      // The click a browser sends after the release is the drag's own, never a choice.
      from.click()
      expect(root.querySelector('.hc-parts-ghost')).toBeNull()
      expect(surface.classList.contains('is-target')).toBe(false)
    }
    // Let go off the surface: nothing is added.
    drag('The story', 50, 300)
    expect(onSurface()).toEqual([])
    drag('The story', 300, 200)
    expect(onSurface()).toEqual(['The story'])
    // A drag never opens the details.
    expect(root.querySelector('.hc-parts-details')?.hasAttribute('data-chosen')).toBe(false)
    // Let go above the middle of a part already there: it goes in above it.
    root.querySelector<HTMLElement>('.hc-recipe-post-part')!.getBoundingClientRect = () => ({ left: 100, right: 500, top: 0, bottom: 200, width: 400, height: 200, x: 100, y: 0, toJSON: () => ({}) })
    drag('What you need', 300, 50)
    expect(onSurface()).toEqual(['What you need', 'The story'])
    drag('Watch', 300, 350)
    expect(onSurface()).toEqual(['What you need', 'The story', 'Watch'])
    // A press that barely moves is a press: it chooses.
    pointer(offer('At a glance'), 'pointerdown', 20, 20)
    pointer(offer('At a glance'), 'pointermove', 22, 21)
    pointer(offer('At a glance'), 'pointerup', 22, 21)
    offer('At a glance').click()
    expect(root.querySelector('.hc-parts-title')?.textContent).toBe('At a glance')
    expect(onSurface()).toEqual(['What you need', 'The story', 'Watch'])
  })

  it('says a refusal about a part that is not on the surface beside that part\'s add press, and takes it away once it is added', () => {
    const { handle, root } = page()
    handle.setForm(LAYOUT)
    const line = root.querySelector<HTMLElement>('.hc-parts-said')!
    // No name on the surface: the name is chosen, and the sentence stands with its add press.
    handle.setSaid('Write the name you go by.', 'bad', 'name')
    expect(line.hidden).toBe(false)
    expect(line.getAttribute('role')).toBe('alert')
    expect(line.textContent).toBe('Write the name you go by.')
    expect(root.querySelector('.hc-parts-title')?.textContent).toBe('The name you go by')
    expect((document.activeElement as HTMLElement).dataset['part']).toBe('name')
    expect(root.querySelector('.hc-recipe-post-said')?.textContent).toBe('Write the name you go by.')
    root.querySelector<HTMLButtonElement>('.hc-parts-add')!.click()
    expect(line.hidden).toBe(true)
    // Put right: the same sentence under the press goes too.
    expect(root.querySelector('.hc-recipe-post-said')?.textContent).toBe('')
    // An entry holding no section yet: the first section still on offer is chosen.
    handle.setSaid('Add a part to your entry first, then write in it.', 'bad', 'parts')
    expect(line.textContent).toBe('Add a part to your entry first, then write in it.')
    expect(root.querySelector('.hc-parts-title')?.textContent).toBe('The story')
  })

  it('says a refusal under the field it is about: marked, focused, and cleared once the field is typed in', () => {
    const { handle, root } = page()
    handle.setForm(LAYOUT)
    pullIn(root)
    const seen: Element[] = []
    const scrolled = vi.fn(function (this: Element) { seen.push(this) })
    Element.prototype.scrollIntoView = scrolled
    try {
      const facts = [...root.querySelectorAll<HTMLTextAreaElement>('textarea.hc-recipe-field')].find(one => one.dataset['kind'] === 'facts')!
      handle.setSaid('In At a glance, write line 1 as a name.', 'bad', 'section:facts')
      expect(facts.getAttribute('aria-invalid')).toBe('true')
      const line = facts.nextElementSibling as HTMLElement
      expect(line.className).toBe('hc-recipe-post-wrong')
      expect(line.getAttribute('role')).toBe('alert')
      expect(line.textContent).toBe('In At a glance, write line 1 as a name.')
      expect(document.activeElement).toBe(facts)
      expect(seen).toEqual([facts])
      // The line under the press says it too.
      expect(root.querySelector('.hc-recipe-post-said')?.textContent).toBe('In At a glance, write line 1 as a name.')
      // Typing in the field takes the mark away; typing elsewhere leaves it.
      const name = root.querySelector<HTMLInputElement>('input.hc-recipe-field')!
      name.dispatchEvent(new Event('input'))
      expect(facts.getAttribute('aria-invalid')).toBe('true')
      facts.dispatchEvent(new Event('input'))
      expect(facts.hasAttribute('aria-invalid')).toBe(false)
      expect(root.querySelector('.hc-recipe-post-wrong')).toBeNull()
      // Put right: the same sentence under the press goes too.
      expect(root.querySelector('.hc-recipe-post-said')?.textContent).toBe('')
      // One mark at a time: the next refusal moves it.
      handle.setSaid('Write the name you go by.', 'bad', 'name')
      handle.setSaid('Give your entry a title.', 'bad', 'title')
      expect(root.querySelectorAll('.hc-recipe-post-wrong')).toHaveLength(1)
      expect(root.querySelectorAll('[aria-invalid="true"]')).toHaveLength(1)
      expect(name.hasAttribute('aria-invalid')).toBe(false)
    } finally {
      delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView
    }
  })

  it('brings what a press came to into view where it stands, and clears a mark when the post goes through', () => {
    const { handle, root } = page()
    handle.setForm(LAYOUT)
    const seen: Element[] = []
    Element.prototype.scrollIntoView = vi.fn(function (this: Element) { seen.push(this) })
    try {
      const said = root.querySelector('.hc-recipe-post-said')!
      handle.setSaid('Write the name you go by.', 'bad', 'name')
      handle.setSaid('Posting your entry.')
      // A plain word (the press under way) moves nothing and takes the mark away.
      expect(root.querySelector('.hc-recipe-post-wrong')).toBeNull()
      expect(seen).toHaveLength(1)
      handle.setSaid('Posted to Tuesday class at example.com.', 'good')
      expect(seen[1]).toBe(said)
      expect(said.classList.contains('is-good')).toBe(true)
      // A refusal the host sent names no field: it is said under the press, in view.
      handle.setSaid('This one is full.', 'bad')
      expect(seen[2]).toBe(said)
      // A field this form does not have is not invented.
      handle.setSaid('Somewhere else.', 'bad', 'section:nope')
      expect(seen[3]).toBe(said)
      expect(root.querySelector('.hc-recipe-post-wrong')).toBeNull()
    } finally {
      delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView
    }
  })

  it('lists what was posted with the catalogue\'s cards, and opens one in the read-along over the page', () => {
    const { handle, root, calls } = page()
    handle.setPosted([{ sig: 'e'.repeat(64), name: 'Soup', nodes: [{ kind: 'participant', id: 'a'.repeat(64), name: 'Ana' }] }])
    const card = root.querySelector('.hc-recipe-catalogue-card') as HTMLButtonElement
    expect(card.textContent).toContain('Soup')
    card.click()
    expect(calls.opened).toEqual(['e'.repeat(64)])
    handle.showRecipe({ title: 'Soup', recipe: { values: { story: { kind: 'text', text: 'Hi' } } }, template: LAYOUT })
    expect((root.querySelector('.hc-recipe-post-scroll') as HTMLElement).inert).toBe(true)
    expect(root.querySelectorAll(':scope > .hc-recipe').length).toBe(1)
    // Focus goes in with it; Escape closes it, never the page, and focus comes back to the row.
    const reading = root.querySelector(':scope > .hc-recipe') as HTMLElement
    expect(reading.contains(document.activeElement)).toBe(true)
    ;(document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    expect(root.querySelectorAll(':scope > .hc-recipe').length).toBe(0)
    expect(calls.close).toBe(0)
    expect(document.activeElement).toBe(card)
    expect((root.querySelector('.hc-recipe-post-scroll') as HTMLElement).inert).toBe(false)
    handle.showRecipe({ title: 'Soup', recipe: { values: { story: { kind: 'text', text: 'Hi' } } }, template: LAYOUT })
    handle.closeRecipe()
    expect(root.querySelectorAll(':scope > .hc-recipe').length).toBe(0)
    handle.setPosted(null)
    expect((root.querySelector('.hc-recipe-post-posted') as HTMLElement).hidden).toBe(true)
  })

  it('lets go of everything when it is disposed', () => {
    const { handle, root, calls } = page()
    handle.setForm(LAYOUT)
    handle.setActions({ post: true, takeBack: false, posted: false })
    const post = root.querySelector('.hc-recipe-post-actions button') as HTMLButtonElement
    handle.dispose()
    post.click()
    expect(calls.post).toBe(0)
    expect(root.isConnected).toBe(false)
  })
})
