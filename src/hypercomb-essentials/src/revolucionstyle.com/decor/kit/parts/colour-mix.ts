// revolucionstyle.com/decor/kit/parts/colour-mix.ts
//
// THE TWO WAYS A PAGE MIXES THE LOOK'S COLOURS.
//
// A page reads a role through the scene's variable, so a change of setting
// changes every rule at once. A variable is not a colour the look can do
// sums on (`rgba` and `mix` in journal-look.ts take a hex and give one), so
// the mixing is left to the browser: a colour let through (`veil`) or two
// colours mixed (`blend`), written as CSS.
//
// The drawer, the wall, a published door and the offer tag each wrote these
// two lines for themselves. They are written once here.
//
// No colour is written in this file and none is made here. Both take the
// colours they are given, which are the look's: a role, or a material tint.

/** A colour as CSS with some of what is behind it showing through: `percent`
 *  of it kept. The colour may be a role's variable, which `rgba` cannot take. */
export const veil = (colour: string, percent: number): string => `color-mix(in srgb,${colour} ${Math.round(percent)}%,transparent)`

/** Two colours as CSS, mixed: `percent` of the first. Either may be a role's variable. */
export const blend = (one: string, other: string, percent: number): string => `color-mix(in srgb,${one} ${Math.round(percent)}%,${other})`
