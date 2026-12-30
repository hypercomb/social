// messages/messages.queen.ts
//
// THE WORD `messages`, and what every hive is told about the view: its name in
// the views list. The view's drone sleeps until its view is asked for; this
// bee is awake on every hive, which is why the registration is here.
//
// A tile may be marked to open them. The mark is all it carries: messages are
// a person's, never a tile's, so whoever opens it sees their own.

import { EffectBus, QueenBee, get, packageDoorOf } from '@hypercomb/core'
import type { VisualBeeRegistry } from '../commands/visual-bee-registry.js'
import { VIEW_SPAWN_EFFECT, type ViewSpawn } from '../presentation/tiles/view-spawn.js'
import { MESSAGE_WORDS } from './message-words.js'

const QUEEN_KEY = '@diamondcoreprocessor.com/MessagesQueenBee'
export const MESSAGES_VIEW = 'messages'
const MESSAGES_KIND = 'visual:messages:page'

const live = <T>(key: string): T | undefined => {
  try { return get<T>(key) } catch { return undefined }
}

export class MessagesQueenBee extends QueenBee {
  readonly namespace = 'diamondcoreprocessor.com'
  readonly command = 'messages'
  override description = MESSAGE_WORDS['slash.messages']
  override descriptionKey = 'slash.messages'
  override examples = [{ input: '/messages', result: 'Opens your private messages, over the place you are standing in' }]

  protected execute(): void {
    const segments = (live<{ explorerSegments?(): readonly string[] }>('@hypercomb.social/Lineage')?.explorerSegments?.() ?? [])
      .map(part => String(part ?? '').trim()).filter(Boolean)
    const at = Date.now()
    const mode = String(live<{ mode?: string }>('@hypercomb.social/ViewMode')?.mode ?? '').trim()
    // Where they stood and what was up, said before the view takes over; never said again from inside it.
    if (mode !== MESSAGES_VIEW) {
      const spawn: ViewSpawn & { at: number } = { view: MESSAGES_VIEW, mode, segments, at }
      EffectBus.emit(VIEW_SPAWN_EFFECT, spawn)
    }
    live<{ setMode?(mode: string): void }>('@hypercomb.social/ViewMode')?.setMode?.(MESSAGES_VIEW)
  }
}

window.ioc.register(QUEEN_KEY, new MessagesQueenBee())

// AT AN ADDRESS OF THEIR OWN THEY ARE WHAT OPENS (documentation/messages.md, "Its own address"): once, as the page
// arrives. Leaving them there leaves them, until the page is opened again. The kind is read off the one predicate
// every shell already has, so a shell older than this address answers "no" and still loads this module.
if ((packageDoorOf(globalThis.location?.hostname ?? '')?.kind as string | undefined) === MESSAGES_VIEW) {
  window.ioc.whenReady<{ setMode(mode: string): void }>('@hypercomb.social/ViewMode', mode => mode.setMode(MESSAGES_VIEW))
}

window.ioc.whenReady<VisualBeeRegistry>('@diamondcoreprocessor.com/VisualBeeRegistry', registry => registry.register({
  view: MESSAGES_VIEW,
  slashCommand: '/messages',
  iconName: 'forum',
  toggleIcon: 'forum',
  behavior: 'render',
  scope: 'node',
  decorationKind: MESSAGES_KIND,
  labelKey: 'view.messages',
  descriptionKey: 'view.messages.description',
  queenKey: QUEEN_KEY,
  opensOnTileClick: true,
  attachable: true,
  pheromones: ['platform:desktop', 'platform:mobile'],
}))
