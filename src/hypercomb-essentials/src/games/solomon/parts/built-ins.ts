// games/solomon/parts/built-ins.ts
//
// The game's own members: a foe for each of the engine's foe kinds and an
// item for each of its item kinds, with the names, looks and notes a player
// sees. Only these may wear the engine's own kind words as ids; every other
// supplier is refused them. Each look is the kind word its painter already
// draws by. The tunes are filled in from the sound lane's texts. Loaded only
// when a climb or the look view asks (parts/built-in-supplier.ts).

import { writeFoeMember, writeItemMember, type FoeMember, type ItemMember } from './content-members.js'

/** Every foe wears its own behaviour at the tuning it has always had. */
const SHIPPED_SPEED = 1
const SHIPPED_WAKE = 0

const foe = (id: FoeMember['behaviour'], name: string, note: string): FoeMember =>
  ({ id, name, note, behaviour: id, look: id, speed: SHIPPED_SPEED, wake: SHIPPED_WAKE })

export const BUILT_IN_FOES: readonly FoeMember[] = [
  foe('goblin', 'Bramble imp', 'A seed pod on root stubs that walks its ledge and runs at Wren when it spots her.'),
  foe('gargoil', 'Kiln face', 'A squat clay dome on stubby legs whose grate mouth spits hot coals.'),
  foe('dragon', 'Slag tortoise', 'A low shell of cooling slag that sends molten balls rolling along the floor.'),
  foe('saramandor', 'Flint hare', 'A lean grey hare whose flint feet strike sparks before it bounds away.'),
  foe('ghost', 'Murk', 'A drifting blot of soot with two pale slits for eyes.'),
  foe('neul', 'Dusk owlet', 'A round little owl that hovers, then tucks its wings and dives.'),
  foe('sparkball', 'Fizz', 'A tiny ball with a burning fuse that skitters off every wall.'),
  foe('demonhead', 'Echo', 'A pale outline of Wren that slips out of a rift and comes after her.'),
  foe('panel', 'Watch glyph', 'A carved eye in the wall that spits grit while it is open. It cannot be hurt.'),
]

const item = (id: string, name: string, note: string): ItemMember => ({ id, name, note, look: id })

export const BUILT_IN_ITEMS: readonly ItemMember[] = [
  item('key', 'Key', 'Opens the door of the room it is found in.'),
  item('jewel', 'Hex gem', 'A cut stone, worth points.'),
  item('treasure', 'Purse', 'A tied leather pouch, worth a good many points.'),
  item('bell', 'Chime', 'Three brass tubes that ring a wisp free.'),
  item('fairy', 'Wisp', 'A soft flame that drifts toward hidden things. Enough of them make a spare candle.'),
  item('jar', 'Ember jar', 'Fills the lantern with embers to throw.'),
  item('superjar', 'Brimming jar', 'Fills the lantern with a bright ember.'),
  item('scroll', 'Tinder roll', 'Lets the lantern hold one more ember.'),
  item('hourglass', 'Wax drop', 'Fills the candle to the top.'),
  item('hourglassHalf', 'Half drop', 'Brings the candle to half its height.'),
  item('life', 'Spare candle', 'One more try.'),
  item('seal', 'Glyph', 'A carved slate disc with one gold wedge, counted at the end.'),
  item('zodiac', 'Star chart', 'A rolled map of the sky that widens the reach of dowsing.'),
  item('wings', 'Kite', 'A paper kite that doubles the wax bonus when the room is cleared.'),
  item('pageTime', 'Sun dial', 'Holds the candle still for a few seconds.'),
  item('pageSpace', 'Moon dial', 'Slows every foe for a few seconds.'),
  item('princess', 'the Keeper', 'The lamplighter at the top of the Tower. Reach her and the climb is won.'),
  item('stele', 'Stele', 'A standing stone that teaches a skill.'),
  item('chest', 'Chest', 'Holds a weapon.'),
  item('barrier', 'Sealed stone', 'A stone that opens only for the right skill.'),
  item('glint', 'Glint', "A six-sided spark, the climb's coin, spent at the landing plinths."),
]

/** The tunes the game ships, as `solomon:tune` texts. */
export const BUILT_IN_TUNE_ROWS: readonly string[] = []

export const BUILT_IN_ROWS: readonly string[] = [
  ...BUILT_IN_FOES.map(writeFoeMember),
  ...BUILT_IN_ITEMS.map(writeItemMember),
  ...BUILT_IN_TUNE_ROWS,
]
