// games/solomon/art/island-features.ts
//
// The ways in that the island painter bakes into the ground itself. A door
// whose look is baked has no sprite of its own; every other look is drawn as
// a sprite on the place layer. Empty until the island painter bakes any.

export const BAKED_LOOKS: ReadonlySet<string> = new Set<string>()
