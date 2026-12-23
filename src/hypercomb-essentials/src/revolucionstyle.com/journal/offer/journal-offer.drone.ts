// revolucionstyle.com/journal/offer/journal-offer.drone.ts
//
// THE JOURNAL'S OFFER BEE (W1-08). The one bee that says what a journal entry
// is to the pools, once, at load, by the convention recipe already uses
// (recipe/recipe.queen.ts):
//
//   · THE POOL CONTRIBUTION (pools/pool-contributions.ts): a lit entry tile
//     leaves its row in `journal:entry` at the participant's own root domain,
//     and only when they publish (journal-offer.ts).
//   · THE ENTRY FORM (pools/open-entries-forms.ts): what a pool opened for
//     posts asks a phone to fill (journal-form.ts), and how its posted rows
//     are brought home as entry tiles (journal/keep/journal-keep.ts).
//
// It stays awake (no `renders`, no `wakesOn`): a participant may publish, or
// open the "Collect from phones" card, without ever opening the journal. It
// brings none of the keeping until a leader presses to bring posts home:
// journal-keep.ts (and the making it stands on) is imported then, never at
// load. It does nothing when pulsed.
//
// It adds no decoration kind, so it seeds no cohort.

import { Drone } from '@hypercomb/core'
import { registerEntryForm } from '../../../pools/open-entries-forms.js'
import { registerPoolContribution } from '../../../pools/pool-contributions.js'
import { JOURNAL_ENTRY_MEANING } from '../entry/journal-row.js'
import { journalFormTemplates } from './journal-form.js'
import { journalEntryContribution } from './journal-offer.js'

const JOURNAL_OFFER_DRONE_KEY = '@revolucionstyle.com/JournalOfferDrone'

export class JournalOfferDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'

  public override description =
    'Offers lit journal entries on Publish, and brings entries posted by phone home as entry tiles.'

  protected override sense = (): boolean => false
}

registerPoolContribution(journalEntryContribution())
registerEntryForm({
  meaning: JOURNAL_ENTRY_MEANING,
  templates: journalFormTemplates,
  bring: async (rows, source) => (await import('../keep/journal-keep.js')).bringJournalPosts(rows, source),
})

window.ioc.register(JOURNAL_OFFER_DRONE_KEY, new JournalOfferDrone())
