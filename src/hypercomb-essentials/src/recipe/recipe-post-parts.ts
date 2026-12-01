// recipe/recipe-post-parts.ts
//
// THE RECIPE'S PARTS, AS THE POSTING PAGE OFFERS THEM (recipe-post.ts). A part
// is one thing an entry may hold: the name its writer goes by, its title, and
// each section of the pool's template. This file is what each part carries of
// its own: the icon it wears on the rail (pools/entry-parts-tray.ts) and the
// words that say how it is written. The page asks here and decides nothing
// about a part itself, so a part's look and words live with the part.
//
// An icon is chosen by what the section IS in a recipe (its key: the story,
// what you need, how it is made, at the table), and only then by the kind of
// value it holds, so a template's own section still wears a fitting one.
//
// Drawn inline, in the ink of whatever holds it: nothing is fetched (T7).

import { recipeSvg, recipeWords, type RecipeSay } from './recipe-style.js'
import type { RecipeSection } from './recipe-template.js'

/** One line each, drawn as strokes on a 24 box. */
const PART_MARKS = {
  // A person: the name the writer goes by.
  person: 'M12 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5 20c.6-3.6 3.4-5.5 7-5.5s6.4 1.9 7 5.5',
  // A recipe card with its heading line: the entry's title.
  card: 'M4.5 5.5h15v13h-15zM7.5 9.5h9M7.5 13h6M7.5 15.5h4',
  // An open book: the story.
  book: 'M12 6.5C10.2 5.2 7.7 4.7 4.5 5v13c3.2-.3 5.7.2 7.5 1.5 1.8-1.3 4.3-1.8 7.5-1.5V5c-3.2-.3-5.7.2-7.5 1.5zM12 6.5v13',
  // A clock: at a glance (serves, time).
  clock: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 7.5V12l3 2',
  // A basket: what you need.
  basket: 'M4 10h16l-1.6 9H5.6zM8 10l3-5.5M16 10l-3-5.5M9.5 13v3.5M14.5 13v3.5',
  // A pot on the stove, steam rising: how it is made.
  pot: 'M5 11h14v5.5a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3zM3 11h18M9.5 8c0-1.3 1-1.3 1-2.6M13.5 8c0-1.3 1-1.3 1-2.6',
  // A plate between a fork and a knife: at the table.
  plate: 'M12 17.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11zM3.5 4v16M2 4v4a1.5 1.5 0 0 0 3 0V4M21 20V4c-1.5 1.5-2 4-2 7h2',
  // A screen with a play mark: watch and read.
  screen: 'M4 5.5h16v11H4zM10 8.5l4.5 2.5-4.5 2.5zM9 20h6',
  // Two arrows passing: swaps and shortcuts.
  swap: 'M6 8h12l-3-3M18 16H6l3 3',
  // Lines of writing: any other text.
  lines: 'M5 7h14M5 12h14M5 17h9',
} as const

export type RecipePostPartMark = keyof typeof PART_MARKS

const BY_KEY: Readonly<Record<string, RecipePostPartMark>> = {
  story: 'book', facts: 'clock', ingredients: 'basket', steps: 'pot', experience: 'plate', links: 'screen', swaps: 'swap',
}
const BY_KIND: Readonly<Record<string, RecipePostPartMark>> = {
  text: 'lines', facts: 'clock', ingredients: 'basket', steps: 'pot', links: 'screen',
}

/** Which icon a section wears: what it is in a recipe first, the kind of value it holds second. */
export function recipePostSectionMark(section: Pick<RecipeSection, 'key' | 'kind'>): RecipePostPartMark {
  return BY_KEY[section.key] ?? BY_KIND[section.kind] ?? 'lines'
}

/** A part's icon. Hidden from a reader: the press that wears it names itself. */
export function recipePostPartMark(name: RecipePostPartMark): SVGSVGElement {
  const svg = recipeSvg('svg', { viewBox: '0 0 24 24', class: 'hc-recipe-post-mark', 'aria-hidden': 'true', focusable: 'false', 'data-mark': name })
  svg.appendChild(recipeSvg('path', { d: PART_MARKS[name] }))
  return svg
}

/** How a section's words are typed on the posting page ('' for plain text). */
export function recipePostHow(section: Pick<RecipeSection, 'kind'>, say: RecipeSay): string {
  const words = (key: string, fallback: string): string => recipeWords(say, key, fallback)
  return section.kind === 'ingredients' ? words('recipe.post.hint.ingredients', 'One a line, the amount first: 2 cups flour.')
    : section.kind === 'steps' ? words('recipe.post.hint.steps', 'One step a line.')
      : section.kind === 'links' ? words('recipe.post.hint.links', 'One link a line, with any words about it after it.')
        : section.kind === 'facts' ? words('recipe.post.hint.facts', 'One a line, a name and its value: Serves: 4.')
          : ''
}
