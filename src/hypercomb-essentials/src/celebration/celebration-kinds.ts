// celebration/celebration-kinds.ts
//
// WHAT A NEW CELEBRATION BEGINS WITH. A kind is a starting set and nothing
// more: the templates people may post through and the look the pages wear.
// A template is a TYPE OF PAGE: what the pages offer to add, each with its
// own parts (celebration-entry.ts). Adding a type is adding a template.
// Once a celebration is made it names its own templates and look by
// signature, and a kind is never asked again.
//
// The first kind is a celebration of life: a memory, and a message for the
// family. Both templates are the ones the meeting's memory book already hosts
// (hypercomb-relay/blossom-worker/meeting-catalog.js `life:memory`,
// `life:condolence`): the same names and the same fields, so what is posted
// here and what is posted there are rows of one table (T9, and jwize
// 2026-12-18: never rename an old name).
//
// The looks are DATA (celebration-document.ts): colours for the pages the
// journal already has. Two ship here, its day and its evening, and any other
// is a document somebody made and a celebration names.
//
// Pure: it exports and never registers.

import { EVENING_LOOK } from '../revolucionstyle.com/decor/look/journal-look.js'
import {
  makeCelebrationLook, makeCelebrationTemplate,
  type CelebrationLook, type CelebrationTemplate, type LookRead, type TemplateRead,
} from './celebration-document.js'

/** A celebration itself, offered so that the people who follow its keeper can find it and keep a copy. */
export const LIFE_CELEBRATION_MEANING = 'life:celebration'
/** A memory of somebody: the pool its pages are members of. */
export const LIFE_MEMORY_MEANING = 'life:memory'
/** A message for the family. */
export const LIFE_CONDOLENCE_MEANING = 'life:condolence'
/** A page on its way to a celebration's keeper: a waiting list's member, never one that is read as posted. */
export const CELEBRATION_WAITING_MEANING = 'celebration:waiting'

/** Every pool a celebration made here leaves pages in. One contribution is handed in for each (celebration-pool.ts). */
export const CELEBRATION_PAGE_MEANINGS: readonly string[] = Object.freeze([LIFE_MEMORY_MEANING, LIFE_CONDOLENCE_MEANING])

const LIFE_TEMPLATES: readonly CelebrationTemplate[] = [
  {
    meaning: LIFE_MEMORY_MEANING,
    description: 'Share a memory',
    view: 'Memory book',
    fields: { memory: { text: true }, signature: { text: true } },
    order: ['memory', 'signature'],
    prompts: {
      memory: 'What is a moment with {name} that you would like to remember?',
      signature: 'How would you like to sign your memory?',
    },
  },
  {
    meaning: LIFE_CONDOLENCE_MEANING,
    description: 'Leave a message for the family',
    view: 'Messages for the family',
    fields: { message: { text: true }, signature: { text: true } },
    order: ['message', 'signature'],
    prompts: {
      message: 'What would you like the family to know?',
      signature: 'How would you like to sign your message?',
    },
  },
]

const LOOKS: readonly CelebrationLook[] = [
  // The pages as they come: warm paper by day.
  { name: 'Day', colours: {} },
  // The same pages by evening.
  { name: 'Evening', colours: { ...EVENING_LOOK } },
]

export type CelebrationKindName = 'life'

type MadeTemplate = Extract<TemplateRead, { ok: true }>
type MadeLook = Extract<LookRead, { ok: true }>

let templates: Promise<readonly MadeTemplate[]> | null = null
let looks: Promise<readonly MadeLook[]> | null = null


/** The templates that ship, each with its bytes and its signature. */
export const builtInTemplates = (): Promise<readonly MadeTemplate[]> =>
  templates ??= Promise.all(LIFE_TEMPLATES.map(template => makeCelebrationTemplate(template))).then(all => all.filter((one): one is MadeTemplate => one.ok))

/** The looks that ship, the first being the one a new celebration wears. */
export const builtInLooks = (): Promise<readonly MadeLook[]> =>
  looks ??= Promise.all(LOOKS.map(look => makeCelebrationLook(look))).then(all => all.filter((one): one is MadeLook => one.ok))

/** What a new celebration of a kind names: its templates and its look, by signature, with their bytes to keep. */
export async function celebrationKind(_kind: CelebrationKindName = 'life'): Promise<{ readonly templates: readonly MadeTemplate[]; readonly look: MadeLook | null }> {
  return { templates: await builtInTemplates(), look: (await builtInLooks())[0] ?? null }
}

/**
 * The i18n key of a built-in template's words, so they are read in the
 * reader's language; null for a template somebody else made, whose words are
 * its own. `part`: `description`, `view`, or `prompt.<field>`.
 */
export async function builtInWordKey(sig: string, part: string): Promise<string | null> {
  const found = (await builtInTemplates()).find(template => template.sig === sig)
  return found ? `celebration.template.${found.template.meaning.replace(':', '.')}.${part}` : null
}

/** The i18n key of a built-in look's name; null for any other. */
export async function builtInLookKey(sig: string): Promise<string | null> {
  const found = (await builtInLooks()).find(look => look.sig === sig)
  return found ? `celebration.look.${found.look.name.toLowerCase()}` : null
}
