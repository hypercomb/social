// The menu's words: which actions a menu tile can name. The hive keeps the
// menu as tiles, so the tile surface reads these without importing the menu's
// drawing.

export type MenuAction = 'continue' | 'items' | 'island' | 'saves' | 'sound' | 'fullscreen' | 'designer' | 'close'

export const MENU_ACTIONS: readonly MenuAction[] = ['continue', 'items', 'island', 'saves', 'sound', 'fullscreen', 'designer', 'close']

/** One option. The tile's name is its label; a tile that names no known
 *  action is still shown, locked and inert. */
export interface MenuOption { readonly name: string; readonly action: MenuAction | null }

export const isMenuAction = (value: unknown): value is MenuAction =>
  typeof value === 'string' && (MENU_ACTIONS as readonly string[]).includes(value)
