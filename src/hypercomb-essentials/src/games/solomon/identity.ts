// games/solomon/identity.ts
//
// Who the game is: its persisted id, the names a player sees and the words
// that open it. It imports nothing, so anything in the game may read it.

/** The game's persisted id: every save, pool and key is filed under it. Never changes. */
export const GAME_ID = 'solomon'
/** The game's name, as the player sees it. */
export const GAME_TITLE = 'Hexwright'
/** The hero's name. */
export const HERO_NAME = 'Wren'
/** The command words that open the game. */
export const COMMAND_WORDS = ['hexwright', 'solomon'] as const
/** The label the games launcher shows; jwize kept it, 2026-12-09. */
export const LAUNCHER_LABEL = "Solomon's Key"
