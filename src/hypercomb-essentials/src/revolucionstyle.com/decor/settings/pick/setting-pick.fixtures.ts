// revolucionstyle.com/decor/settings/pick/setting-pick.fixtures.ts
//
// THE WAYS THE ROOM CARD IS SHOWN, for conformance and for a contact sheet:
// as it comes (the daylight desk in its window), and showing the evening
// lounge, so `set` is proved to change the room it shows.

import type { DecorFixture } from '../../kit/decor.js'
import type { SettingSchema } from './setting-word.js'

export const settingPickFixtures: readonly DecorFixture<SettingSchema>[] = [
  { name: 'as it comes: the daylight desk' },
  { name: 'the evening lounge', props: { room: 'evening-lounge' } },
]
