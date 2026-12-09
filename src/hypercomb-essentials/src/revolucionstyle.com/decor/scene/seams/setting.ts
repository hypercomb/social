// revolucionstyle.com/decor/scene/seams/setting.ts
//
// SEAM (CT11): which setting the scene uses. Owner once its stage starts:
// W1-27, then W2-29.
//
// Today's room: the stage, made over the surface with the 3D library, in the
// one setting there is (the evening lounge, settings/evening-lounge/rig.ts),
// lit by that setting's rig, at the top tier, its camera reading the page.

import type { DecorArtifact } from '../../kit/decor.js'
import { eveningLounge, eveningLoungeRig } from '../../settings/evening-lounge/rig.js'
import { DecorStage, type DecorStageResult } from '../../stage/decor-stage.js'

export type SceneStage = DecorStage
export type SceneStageMade = DecorStageResult

export interface SceneSetting {
  /** Make the stage the artifacts stand on, drawing into the surface. */
  stage(host: HTMLElement, artifacts: readonly DecorArtifact[]): Promise<SceneStageMade>
}

export const sceneSetting: SceneSetting = {
  stage: async (host, artifacts) =>
    DecorStage.create({ p3d: await import('@pixi/3d'), setting: eveningLounge, rig: eveningLoungeRig }, host, artifacts),
}
