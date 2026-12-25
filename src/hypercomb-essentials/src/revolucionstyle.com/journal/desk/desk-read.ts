// revolucionstyle.com/journal/desk/desk-read.ts
//
// The journal's waiting list, read as anyone reads it (pools/waiting-read.ts):
// the desk the publisher's index names under `journal:desk`, the pool's public
// record, and where the pool stands. The visitor who sends and the owner who
// decides both begin here.

import { readWaitingDesk, type WaitingDeskRead, type WaitingFound } from '../../../pools/waiting-read.js'
import { DESK_ROOT, JOURNAL_WAITING } from './desk-seal.js'

export type DeskFound = WaitingFound
export type DeskRead = WaitingDeskRead

/** `page`: the origin the atoms and the pool are asked at; the record's own page where left out. */
export const readDesk = (host: string, by: string, page?: string): Promise<DeskRead> =>
  readWaitingDesk(JOURNAL_WAITING, DESK_ROOT, host, by, page)
