// revolucionstyle.com/decor/scene/seams/setting.ts
//
// SEAM (CT11): which setting the scene uses. Owner once its stage starts:
// W1-27, then W2-29.
//
// Today's rig: the stage, made over the surface with the 3D library, in the
// one room there is (the evening lounge the stage lights itself with).

import type { DecorArtifact } from '../../kit/decor.js'
import { DecorStage, type DecorStageResult } from '../../stage/decor-stage.js'

export type SceneStage = DecorStage
export type SceneStageMade = DecorStageResult

export interface SceneSetting {
  /** Make the stage the artifacts stand on, drawing into the surface. */
  stage(host: HTMLElement, artifacts: readonly DecorArtifact[]): Promise<SceneStageMade>
}

export const sceneSetting: SceneSetting = {
  stage: async (host, artifacts) => DecorStage.create(await import('@pixi/3d'), host, artifacts),
}
