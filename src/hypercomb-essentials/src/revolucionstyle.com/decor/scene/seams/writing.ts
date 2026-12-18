// revolucionstyle.com/decor/scene/seams/writing.ts
//
// SEAM (CT11): the writing box. Owner once its stage starts: W1-22.
//
// Today's text box (scene/writing/writing-desk.ts): a clear box laid over an
// artifact's page, in its hand, and the words an empty page invites; a sheet
// drawn too small to read is brought toward the reader by the stage while it
// is written on. A tool that asks to write (the pen, which has no page) opens
// it on the room's surface, and is told it is set down when it closes (W2-CT).

import { WritingDesk, writingInvitation, type WritingScene } from '../writing/writing-desk.js'

/** The box a scene writes with, as the scene uses it. */
export type SceneWritingDesk = Pick<WritingDesk, 'holding' | 'open' | 'write' | 'seat' | 'blur' | 'drop'>

export interface SceneWriting {
  /** What an empty page says to whoever is looking at it. */
  invitation(): string
  /** The box for one scene. */
  desk(scene: WritingScene): SceneWritingDesk
}

export const sceneWriting: SceneWriting = {
  invitation: writingInvitation,
  desk: scene => new WritingDesk(scene),
}
