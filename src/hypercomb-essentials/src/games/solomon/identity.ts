// games/solomon/identity.ts
//
// Who the game is: its persisted id, the names a player sees and the words
// that open it. It imports nothing, so anything in the game may read it.

/** The game's persisted id: every save, pool and key is filed under it. Never changes. */
export const GAME_ID = 'solomon'
/** The game's name, as the player sees it. */
export const GAME_TITLE = "Solomon's Kingdom"
/** The hero's name. */
export const HERO_NAME = 'Wren'
/** The command words that open the game. */
export const COMMAND_WORDS = ['solomons-kingdom', 'solomon'] as const
/** IoC key of the parts catalog the look view reads. The drone registers one
 *  holder under it; the game hands its catalog to that holder once it has one. */
export const SOLOMONS_KINGDOM_CATALOG_KEY = '@diamondcoreprocessor.com/SolomonsKingdomCatalog'
