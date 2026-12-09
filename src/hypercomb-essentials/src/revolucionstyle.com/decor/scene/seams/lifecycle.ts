// revolucionstyle.com/decor/scene/seams/lifecycle.ts
//
// SEAM (CT11): open, arrival, back, leave, dispose. Owner once its stage
// starts: W1-06.
//
// Today's enter and leave: the scene is up while the view mode is the
// journal's; Escape and the back gesture go back to the hexagons; a scene
// that cannot be shown NEVER TRAPS, it goes straight back to the hexagons and
// says why.

import { EffectBus } from '@hypercomb/core'
import type { BackGesture } from '../../../../navigation/back-gesture.service.js'
import { JOURNAL_VIEW } from '../../kit/decor.js'
import { sceneService } from '../scene-host.js'

const HEXAGONS = 'hexagons'

type ViewModeShape = EventTarget & { mode: string; setMode(next: string): void }
type ModeRegistryShape = { enter(mode: string, owner: string): void; exit(mode: string, owner: string): void }

const viewMode = (): ViewModeShape | undefined => sceneService<ViewModeShape>('@hypercomb.social/ViewMode')

export interface SceneLifecycle {
  /** Whether the journal is the view now. */
  open(): boolean
  /** Back to the hexagons. */
  leave(): void
  /** Back to the hexagons, saying why. */
  giveUp(message: string): void
  /** Tell the hive the view is up, or no longer. */
  active(up: boolean): void
  /** Listen for the view changing and for the ways out: `change` when the
   *  view mode changes, `escape` for an Escape pressed in the journal. The
   *  back gesture leaves. Answers the way to stop listening. */
  bind(scene: { change: () => void; escape: () => void }): () => void
}

export const sceneLifecycle: SceneLifecycle = {
  open: () => viewMode()?.mode === JOURNAL_VIEW,

  leave: () => { viewMode()?.setMode(HEXAGONS) },

  giveUp: message => {
    viewMode()?.setMode(HEXAGONS)
    EffectBus.emit('activity:log', { message, icon: 'local_fire_department' })
  },

  active: up => {
    const modes = sceneService<ModeRegistryShape>('@diamondcoreprocessor.com/ModeRegistry')
    if (up) modes?.enter('view:active', JOURNAL_VIEW)
    else modes?.exit('view:active', JOURNAL_VIEW)
  },

  bind: scene => {
    const key = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || viewMode()?.mode !== JOURNAL_VIEW) return
      event.preventDefault()
      event.stopImmediatePropagation()
      scene.escape()
    }
    viewMode()?.addEventListener('change', scene.change)
    window.addEventListener('keydown', key, true)
    const backOff = sceneService<BackGesture>('@diamondcoreprocessor.com/BackGesture')
      ?.register({ owner: JOURNAL_VIEW, back: () => sceneLifecycle.leave() }) ?? null
    return () => {
      viewMode()?.removeEventListener('change', scene.change)
      window.removeEventListener('keydown', key, true)
      backOff?.()
    }
  },
}
