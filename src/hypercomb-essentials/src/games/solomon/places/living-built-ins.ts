// games/solomon/places/living-built-ins.ts
//
// The first members of the living world: the people, secrets, stages and
// finds the game itself leaves in the four pools (parts/living-members.ts).
// They are members like anyone's: a world reads them out of the gather beside
// whatever the hosts a hive follows offer, and nothing here is a closed table.
// Plain data.

import type { LivingContent, LivingFind, LivingPerson, LivingSecret, LivingStage } from './living-world.js'

const ISLAND = 'island'
const GREENWOOD = 'greenwood'
/** The way between the island and the Greenwood: the grove's south side, and the wood's gate. */
const GROVE: readonly [number, number] = [65.5, 115.5]
const GATE: readonly [number, number] = [36.5, 47.5]

// ── people ──────────────────────────────────────────────────────────────────

const PERSONS: readonly LivingPerson[] = [
  {
    id: 'ode', who: 'island/ode', name: 'Ode', role: 'Net mender', color: '#6fa3b8',
    temper: 'Patient and superstitious. Counts everything twice.',
    wants: 'To net the silver eel that slips his mesh every dusk.',
    lines: [],
    stops: [
      { hour: 5, world: ISLAND, x: 70.5, y: 134.5, doing: 'fishing', says: 'First light is for eels. They come into the bay to count the stones, same as me.' },
      { hour: 10, world: ISLAND, x: 87, y: 143, doing: 'mending', says: 'Forty knots to a hand of net. One wrong and the whole hand goes back.' },
      { hour: 14, world: ISLAND, x: 84.5, y: 141.5, doing: 'trading', says: 'I sell what I catch and buy twine with it. The sea keeps the difference.' },
      { hour: 17, world: ISLAND, x: 138.5, y: 163.5, doing: 'fishing', says: 'I walk out to Tidewater for the evening run. Six tides I understand.' },
      { hour: 21, world: ISLAND, x: 87, y: 143, doing: 'sleeping', says: 'Too dark to mend. Ask me at first light, on the bay.' },
    ],
  },
  {
    id: 'tamsin', who: 'island/tamsin', name: 'Tamsin', role: 'Harbour keeper of Saltmere', color: '#c98f5a',
    temper: 'Brisk and proud of Saltmere. Says she hates gossip, and trades in it.',
    wants: 'To see Saltmere a real port again.',
    lines: [],
    stops: [
      { hour: 6, world: ISLAND, x: 72.5, y: 139.5, doing: 'watching', says: 'I count the boats in every morning. There are never enough.' },
      { hour: 9, world: ISLAND, x: 82.5, y: 141.5, doing: 'trading', says: 'If it comes through Saltmere it comes past me.' },
      { hour: 13, world: ISLAND, x: 66.5, y: 129.5, doing: 'patrolling', says: 'I walk the valley road once a day. A port is only as good as the road behind it.' },
      { hour: 16, world: ISLAND, x: 80, y: 140, doing: 'trading', says: 'Back at my post. What did the valley have to say?' },
      { hour: 20, world: ISLAND, x: 85.5, y: 140.5, doing: 'lamplighting', says: 'I light the quay myself. Nobody else does it straight.' },
      { hour: 22.5, world: ISLAND, x: 80, y: 140, doing: 'sleeping', says: 'The harbour is shut. So am I.' },
    ],
  },
  {
    id: 'pell', who: 'island/pell', name: 'Pell', role: 'Harbour child', color: '#e0c35c',
    temper: 'Curious and fearless. Never finishes a sentence.',
    wants: 'To make a stone come up out of the water all by herself.',
    lines: [],
    stops: [
      { hour: 7, world: ISLAND, x: 83, y: 140, doing: 'idle', says: 'I am waiting for something to happen. It usually does.' },
      { hour: 9, world: ISLAND, x: 90.5, y: 117.5, doing: 'watching', says: 'Hollis lets me watch if I do not touch. I am not touching.' },
      { hour: 13, world: ISLAND, x: 66.5, y: 124.5, doing: 'foraging', says: 'I am looking for good stones. Flat ones. Do not ask why.' },
      { hour: 16, world: ISLAND, x: 84.5, y: 140.5, doing: 'singing', says: 'It is a song about a fish. I made it up. It has forty verses.' },
      { hour: 19.5, world: ISLAND, x: 83, y: 140, doing: 'sleeping', says: 'I am not tired. I am just looking at the inside of my eyes.' },
    ],
  },
  {
    id: 'hollis', who: 'island/hollis', name: 'Hollis', role: 'Brickwarden of the Brick Garden', color: '#b77a4a',
    temper: 'Exacting, and kind under it. Talks to his bricks.',
    wants: 'To find the one brick the old builders left unlaid.',
    lines: [],
    stops: [
      { hour: 6, world: ISLAND, x: 90.5, y: 116.5, doing: 'gardening', says: 'Moss gets between the courses overnight. Every morning I ask it nicely to leave.' },
      { hour: 12, world: ISLAND, x: 97.5, y: 116.5, doing: 'digging', says: 'I dig along the wall from noon. The builders left more in this ground than they ever wrote down.' },
      { hour: 17, world: ISLAND, x: 89.5, y: 109.5, doing: 'watching', says: 'I watch the pond at evening. The stones you raised are still standing. Good.' },
      { hour: 21, world: ISLAND, x: 90.5, y: 116.5, doing: 'sleeping', says: 'The bricks sleep. So should we.' },
    ],
  },
  {
    id: 'brannoch', who: 'island/brannoch', name: 'Brannoch', role: 'Lamplighter of Lanternwick', color: '#d8a24a',
    temper: 'Dry and watchful. Trusts lamps more than people.',
    wants: 'To understand the one lamp the wood has never put out.',
    lines: [],
    stops: [
      { hour: 0.5, world: ISLAND, x: 52.5, y: 84.5, doing: 'lamplighting', says: 'The grove stones get a lamp too. Nobody lives here. Something might.' },
      { hour: 2.5, world: ISLAND, x: 74.5, y: 62.5, doing: 'patrolling', says: 'The last round. If a lamp is out now, the wood put it out.' },
      { hour: 6, world: ISLAND, x: 71, y: 56, doing: 'sleeping', says: 'I work nights. Come back when the light goes.' },
      { hour: 14, world: ISLAND, x: 73.5, y: 57.5, doing: 'mending', says: 'Wicks, oil, glass. A lamp is three things and a habit.' },
      { hour: 17.5, world: ISLAND, x: 73.5, y: 58.5, doing: 'lamplighting', says: 'Town first. Then the road.' },
      { hour: 19, world: ISLAND, x: 73.5, y: 71.5, doing: 'lamplighting', says: 'The deer track lamp. I come out here every evening, and every evening it is already lit.' },
    ],
  },
  {
    id: 'ilse', who: 'island/ilse', name: 'Ilse', role: 'Woodcarver', color: '#9c7bc4',
    temper: 'Dreamy, and exact with a knife. Collects stories about doors.',
    wants: 'To carve a door for a shrine that does not exist yet.',
    lines: ['I come into the wood for the grain. Out there the trees grow straight. In here they grow stories.'],
    stops: [
      { hour: 7, world: ISLAND, x: 76, y: 59, doing: 'carving', says: 'This one is a door. It does not know where it goes yet.' },
      { hour: 9.5, world: ISLAND, x: 65.5, y: 109.5, doing: 'sketching', says: 'I am drawing the grove before I go in. It looks smaller every time.' },
      { hour: 11, world: GREENWOOD, x: 21.5, y: 25.5, doing: 'foraging', says: 'Fallen limbs only. You do not cut a tree that is listening.', via: GROVE, from: GATE },
      { hour: 15, world: ISLAND, x: 76, y: 59, doing: 'carving', says: 'Greenwood oak. Feel that. It cuts like it wants to be something.', via: GATE, from: GROVE },
      { hour: 20.5, world: ISLAND, x: 76, y: 59, doing: 'sleeping', says: 'I dream in doors. Come by in the morning.' },
    ],
  },
  {
    id: 'harl', who: 'island/harl', name: 'Harl', role: 'Pass warden of Cinderreach', color: '#8fa0b3',
    temper: 'Blunt. Counts travellers and never leaves a post early.',
    wants: 'To learn who lights the fire on the Spine that nobody admits to.',
    lines: [],
    stops: [
      { hour: 6, world: ISLAND, x: 180, y: 94, doing: 'patrolling', says: 'I count everyone through the pass. One more than I can name, if you count whoever lit that fire.' },
      { hour: 10, world: ISLAND, x: 162.5, y: 44.5, doing: 'patrolling', says: 'I walk up to the cliffside plot most days. Somebody has been sitting here. The ash is warm.' },
      { hour: 15, world: ISLAND, x: 184.5, y: 96.5, doing: 'watching', says: 'From the square I can see the whole road down. Nobody passes me twice.' },
      { hour: 20, world: ISLAND, x: 180, y: 94, doing: 'patrolling', says: 'Night watch. Look up at the Spine. Tell me that is not a fire.' },
      { hour: 23.5, world: ISLAND, x: 180, y: 94, doing: 'sleeping', says: 'Off watch. The pass keeps itself till morning.' },
    ],
  },
  {
    id: 'veya', who: 'island/veya', name: 'Veya', role: 'Smith', color: '#c46a4f',
    temper: 'Loud and generous. Bored by anything that is not iron.',
    wants: 'Ore from the seam the mountain keeps hidden.',
    lines: [],
    stops: [
      { hour: 5.5, world: ISLAND, x: 187, y: 97, doing: 'smithing', says: 'Hear that ring? Good iron. You can tell it with your eyes shut.' },
      { hour: 10, world: ISLAND, x: 200.5, y: 74.5, doing: 'digging', says: 'This is the side of the mountain that keeps its iron. Dry, it looks like any other rock.' },
      { hour: 16, world: ISLAND, x: 184.5, y: 95.5, doing: 'trading', says: 'Nails, hinges, hooks. Everything a town is held together with.' },
      { hour: 22, world: ISLAND, x: 187, y: 97, doing: 'sleeping', says: 'The forge is banked. Morning.' },
    ],
  },
  {
    id: 'orrin', who: 'island/orrin', name: 'Orrin', role: 'Traveller', color: '#7fb07a',
    temper: 'Restless and cheerful. Never tells a story the same way twice.',
    wants: 'To walk every road of the island in a single day.',
    lines: [],
    stops: [
      { hour: 6, world: ISLAND, x: 183, y: 97, doing: 'idle', says: 'Boots on. Today I mean to see the whole island before dark.' },
      { hour: 8, world: ISLAND, x: 128.5, y: 107.5, doing: 'sketching', says: 'Mirror Lake before the wind gets up. You can see the Spine twice.' },
      { hour: 11, world: ISLAND, x: 79.5, y: 117.5, doing: 'idle', says: 'The Brick Garden gate. I never go in. Too many things to trip over.' },
      { hour: 13, world: ISLAND, x: 66.5, y: 121.5, doing: 'watching', says: 'The valley at noon. Everyone here is waiting for something to open.' },
      { hour: 15, world: ISLAND, x: 85.5, y: 141.5, doing: 'trading', says: 'Saltmere for supper. A walker goes where the fish is.' },
      { hour: 18, world: ISLAND, x: 149.5, y: 158.5, doing: 'watching', says: 'Tidewater at sunset. This is where I turn for home.' },
      { hour: 21, world: ISLAND, x: 183, y: 97, doing: 'sleeping', says: 'Every road but one, today. Tomorrow that one.' },
    ],
  },
  {
    id: 'sorrel', who: 'island/sorrel', name: 'Sorrel', role: 'Hunter of Whisperwood', color: '#7c8c4f',
    temper: 'Quiet and proud. Will not hunt anything she has given a name.',
    wants: 'One clear sight of the white stag that leaves no track.',
    lines: [
      'Whisperwood feeds Lanternwick, if you let it. Take what runs slow. Leave what looks back at you.',
      'A track tells you where a thing was. I want to know where it will be.',
    ],
    stops: [
      { hour: 5, world: ISLAND, x: 46.5, y: 79.5, doing: 'hunting', says: 'Dawn at the wood’s west edge. Stand downwind of me, please.' },
      { hour: 9, world: ISLAND, x: 56.5, y: 88.5, doing: 'hunting', says: 'Hares, on the south edge. Nothing with a name.' },
      { hour: 12, world: ISLAND, x: 73.5, y: 59.5, doing: 'trading', says: 'Two hares for lamp oil. Brannoch drives a hard bargain for a man who sleeps all day.' },
      { hour: 15, world: ISLAND, x: 50.5, y: 85.5, doing: 'hunting', says: 'Something beds near these old stones. I have found the grass pressed flat, and no way in or out.' },
      { hour: 19, world: ISLAND, x: 73.5, y: 73.5, doing: 'watching', says: 'I watch the deer track at dusk. Not to shoot. To learn.' },
      { hour: 22, world: ISLAND, x: 70.5, y: 60.5, doing: 'sleeping', says: 'Bow is unstrung. Good night.' },
    ],
  },
  {
    id: 'quill', who: 'island/quill', name: 'Quill', role: 'Goatherd of the north meadows', color: '#b9a37a',
    temper: 'Slow-spoken. Sings to the herd and knows every star by a goat’s name.',
    wants: 'To find the goat that walked into the Spine and came back wearing a bell.',
    lines: [
      'Nobody comes up to the north meadows. That is what they are for.',
      'A goat will show you every path a mountain has. Then it will stand on the one you cannot follow.',
    ],
    stops: [
      { hour: 6, world: ISLAND, x: 150.5, y: 26.5, doing: 'herding', says: 'Morning grass, by the cape. They like the salt on it.' },
      { hour: 12, world: ISLAND, x: 164.5, y: 34.5, doing: 'herding', says: 'Up under the cliffs by noon. The shade is theirs. I get the sun.' },
      { hour: 17, world: ISLAND, x: 150.5, y: 22.5, doing: 'singing', says: 'You sing them home. Any tune, so long as it is the same one.' },
      { hour: 20, world: ISLAND, x: 146.5, y: 17.5, doing: 'stargazing', says: 'There is the Kid. There is the Bell. The Lame One comes up last, as she would.' },
      { hour: 23, world: ISLAND, x: 150.5, y: 26.5, doing: 'sleeping', says: 'The herd is down. Hush.' },
    ],
  },
  {
    id: 'isk', who: 'island/isk', name: 'Isk', role: 'Lake fisher of Mirror Lake', color: '#5f8f9f',
    temper: 'A cheerful liar. Afraid of his own reflection.',
    wants: 'To fish up the thing he dropped in the lake as a boy.',
    lines: [
      'Biggest fish in Mirror Lake? I have had it on the line nine times. Ten. It was ten.',
      'I do not look straight down into the water. Somebody down there looks back.',
    ],
    stops: [
      { hour: 5, world: ISLAND, x: 134.5, y: 112.5, doing: 'fishing', says: 'West shore at first light. Stand still a minute. Hear that? No? Stiller.' },
      { hour: 11, world: ISLAND, x: 182.5, y: 95.5, doing: 'trading', says: 'Lake trout! Caught this morning. Yesterday morning. Recently.' },
      { hour: 15, world: ISLAND, x: 150.5, y: 114.5, doing: 'fishing', says: 'East shore in the afternoon. The fish are the same but the lies are fresher.' },
      { hour: 19.5, world: ISLAND, x: 128.5, y: 105.5, doing: 'watching', says: 'I sit on the terrace at dusk and watch the lake pretend to be the sky.' },
      { hour: 22, world: ISLAND, x: 129.5, y: 107.5, doing: 'sleeping', says: 'Asleep. Mostly.' },
    ],
  },
  {
    id: 'moss', who: 'greenwood/moss', name: 'Moss', role: 'Keeper of Fernhollow', color: '#6f9a4a',
    temper: 'Unhurried and amused. Older than he says.',
    wants: 'To keep the wood bigger on the inside than the grove on the outside.',
    lines: [],
    stops: [
      { hour: 2, world: GREENWOOD, x: 36.5, y: 33.5, doing: 'sleeping', says: 'Even keepers sleep. The wood watches itself for an hour or two.' },
      { hour: 6, world: GREENWOOD, x: 36.5, y: 33.5, doing: 'gardening', says: 'Ferns want telling which way is up, every morning.' },
      { hour: 10, world: GREENWOOD, x: 28.5, y: 28.5, doing: 'watching', says: 'I look in on Still Pond before noon. It likes company and will not say so.' },
      { hour: 14, world: GREENWOOD, x: 37.5, y: 34.5, doing: 'idle', says: 'An afternoon in Fernhollow is its own work.' },
      { hour: 18, world: GREENWOOD, x: 36.5, y: 37.5, doing: 'lamplighting', says: 'One lamp at the south gate of the hamlet. So the wood knows where we are.' },
      { hour: 21, world: GREENWOOD, x: 36.5, y: 10.5, doing: 'stargazing', says: 'I come up to the tarn after dark. On a clear night it holds more stars than the sky does.' },
    ],
  },
  {
    id: 'gw-tamsin', who: 'greenwood/tamsin', name: 'Tamsin', role: 'Forager', color: '#b0874f',
    temper: 'Sharp-eyed and sharp-tongued. Shares food, never secrets, until she does.',
    wants: 'The black morel that only comes up while the wood is wet.',
    lines: ['Valley folk pay well for what grows free in the wood. I do not correct them.'],
    stops: [
      { hour: 6, world: GREENWOOD, x: 22.5, y: 26.5, doing: 'foraging', says: 'Early is for mushrooms. By noon the slugs have had the best of them.' },
      { hour: 10, world: GREENWOOD, x: 15.5, y: 41.5, doing: 'foraging', says: 'The western trees. Mind the burrow. Something down there breathes.' },
      { hour: 13, world: GREENWOOD, x: 40.5, y: 34.5, doing: 'trading', says: 'Sorted and counted. Bracken carries the valley’s share out. I do not go.' },
      { hour: 15, world: GREENWOOD, x: 37.5, y: 48.5, doing: 'trading', says: 'Greenwood mushrooms, picked this morning, for whoever comes in by the gate. No, I will not tell you where.' },
      { hour: 18.5, world: GREENWOOD, x: 53.5, y: 33.5, doing: 'foraging', says: 'Roots and bark, under the Mossback, while there is light.' },
      { hour: 22, world: GREENWOOD, x: 40.5, y: 34.5, doing: 'sleeping', says: 'Basket is empty and so am I.' },
    ],
  },
  {
    id: 'bracken', who: 'greenwood/bracken', name: 'Bracken', role: 'Trapper of the Mossback', color: '#8a6f52',
    temper: 'Wary and soft-voiced. Apologises to what she catches.',
    wants: 'To see where the ridge owl lands.',
    lines: [
      'I set snares along the stream. Small ones. The wood keeps count of what you take.',
      'The Mossback is easy going up. Coming down it remembers you.',
    ],
    stops: [
      { hour: 5, world: GREENWOOD, x: 45.5, y: 27.5, doing: 'hunting', says: 'I walk the snare line at dawn, along the stream.' },
      { hour: 9, world: GREENWOOD, x: 46.5, y: 16.5, doing: 'hunting', says: 'Up the shoulder by mid-morning. The ridge hares come out on the warm rock.' },
      { hour: 13, world: GREENWOOD, x: 38.5, y: 36.5, doing: 'mending', says: 'Snares fray. Everything in a wood frays.' },
      { hour: 15, world: ISLAND, x: 62.5, y: 118.5, doing: 'trading', says: 'Hare skins, and mushrooms our forager picked this morning. I am sorry about the hares.', via: GATE, from: GROVE },
      { hour: 17.5, world: GREENWOOD, x: 46.5, y: 15.5, doing: 'watching', says: 'Dusk on the shoulder. The owl comes over, low and quiet. I come up for it every evening.', via: GROVE, from: GATE },
      { hour: 21, world: GREENWOOD, x: 39.5, y: 38.5, doing: 'sleeping', says: 'Quietly, please. The wood hears.' },
    ],
  },
  {
    id: 'wick', who: 'greenwood/wick', name: 'Wick', role: 'Pond angler', color: '#6aa0c4',
    temper: 'Boastful and lazy. Right more often than he deserves.',
    wants: 'The carp with a ring through its lip.',
    lines: [
      'Fishing is mostly sitting. I am the best there is at sitting.',
      'Still Pond is not as still as all that. Watch the middle.',
    ],
    stops: [
      { hour: 7, world: GREENWOOD, x: 25.5, y: 28.5, doing: 'fishing', says: 'Morning perch. Not what I am here for, but they do not know that.' },
      { hour: 12, world: GREENWOOD, x: 30.5, y: 27.5, doing: 'sleeping', says: 'I am resting my eyes. The fish are resting theirs.' },
      { hour: 15, world: GREENWOOD, x: 35.5, y: 10.5, doing: 'fishing', says: 'The tarn in the afternoon. Cold water, slow fish, nobody to bother me.' },
      { hour: 18, world: GREENWOOD, x: 25.5, y: 28.5, doing: 'fishing', says: 'Dusk. This is the hour. Stand by me and keep your shadow off the water.' },
      { hour: 21, world: GREENWOOD, x: 34.5, y: 36.5, doing: 'sleeping', says: 'It was this big. Ask anyone. Ask me.' },
    ],
  },
]

// ── secrets ─────────────────────────────────────────────────────────────────

const SECRETS: readonly LivingSecret[] = [
  // The island.
  {
    id: 'eel-stone', world: ISLAND, name: 'The Eel Stone', tier: 1, x: 70.5, y: 134.5, reach: 3, verb: 'search', needs: [],
    hints: [{ by: 'island/ode', text: 'There is a flat stone on the bay west of the yards with a ring cut in it. My grandfather tied his eel line there. Nobody has looked under it since.', needs: [] }],
    close: 'Smooth sand and one flat stone. You are not sure what you expected.',
    found: {
      words: 'Under the ringed stone on the bay: a tin of eel-catcher’s tally coins, and a note in a square hand. “Six tides I counted. I waited all my life for the seventh.”',
      items: [{ kind: 'coins', name: 'Eel-catcher’s tally coins' }, { kind: 'note', name: 'Grandfather’s tally' }],
    },
    gossip: 'Somebody turned over the old eel stone on the bay. Ode has been unbearable about it ever since.',
  },
  {
    id: 'pell-hoard', world: ISLAND, name: 'Pell’s Hoard', tier: 1, x: 65.5, y: 128.5, reach: 2.5, verb: 'search', needs: [],
    hints: [{ by: 'island/pell', text: 'I hid my best things behind the signpost on the valley’s south road. All of them. Do not tell anyone. I just told you.', needs: [] }],
    close: 'A signpost, and trodden grass behind it.',
    found: {
      words: 'Behind the signpost, under a slate: six very flat stones, a gull feather, and a drawing of a stone rising out of water with a small figure beside it, arms up.',
      items: [{ kind: 'feather', name: 'Pell’s gull feather' }, { kind: 'note', name: 'Pell’s drawing' }],
    },
    gossip: 'Pell says a thief found her hoard and left it better than they found it. She is very pleased with the thief.',
  },
  {
    id: 'drowned-bell', world: ISLAND, name: 'The Drowned Bell', tier: 2, x: 134.5, y: 112.5, reach: 3, verb: 'listen',
    needs: [{ phase: ['dawn'] }, { still: 4 }],
    hints: [
      { by: 'island/isk', text: 'At first light the lake rings. Once. You have to stand dead still on the west shore or the water drowns it out. I dropped that bell. I was seven.', needs: [] },
      { by: 'island/orrin', text: 'Isk swears Mirror Lake has a bell in it. Isk swears a lot of things. But I did hear something there one dawn, on the west shore.', needs: [] },
    ],
    close: 'The lake says nothing. Another hour, perhaps, and standing stiller.',
    found: {
      words: 'You stand still on the west shore as the light comes. Under the water, once, a bell. The ripple it makes comes all the way in and leaves something at your feet.',
      items: [{ kind: 'lodestone', name: 'Bell-clapper stone' }, { kind: 'gem', name: 'Lake-polished glass' }],
    },
    gossip: 'They say the lake rang for a stranger at dawn. Isk has stopped telling the story. He just smiles now.',
  },
  {
    id: 'lamp-that-stays', world: ISLAND, name: 'The Lamp That Stays Lit', tier: 2, x: 73.5, y: 71.5, reach: 3, verb: 'wait',
    needs: [{ phase: ['night'] }, { beside: 'island/brannoch' }],
    hints: [
      { by: 'island/brannoch', text: 'One lamp by the deer track has never gone out, not once, and I do not fill it. Come and stand by it with me after dark and tell me what you see.', needs: [{ phase: ['day', 'dusk'] }] },
      { by: 'island/ilse', text: 'Brannoch walks out to the deer track every evening. He says he is lighting lamps. One of them was already lit.', needs: [] },
    ],
    close: 'A lamp on a post, burning steadily. It would be worth asking the lamplighter, here, after dark.',
    found: {
      words: 'You wait by the lamp with Brannoch. Near midnight a small hand of light reaches out of the wood, trims the wick, and is gone. “Well,” he says. “Now there are two of us.” Something is left on the post.',
      items: [{ kind: 'lantern', name: 'Wood-light wick' }, { kind: 'note', name: 'Brannoch’s lamp tally' }],
    },
    gossip: 'Brannoch says someone finally saw what trims the deer track lamp. He will not say what. He has started leaving it oil.',
  },
  {
    id: 'hidden-seam', world: ISLAND, name: 'The Hidden Seam', tier: 2, x: 200.5, y: 74.5, reach: 3.5, verb: 'dig',
    needs: [{ weather: ['rain', 'mist'] }],
    hints: [{ by: 'island/veya', text: 'In rain or mist the Spine bleeds rust in one place, on its far side. Take the pass road to its end, the cliffside plot, then leave it and go east and south with the stone on your right hand. I dig there early in the afternoon.', needs: [] }],
    close: 'Dry rock, grey all the way along. Veya said it only shows when the Spine is wet.',
    found: {
      words: 'Wet, the rock gives itself away: a red-brown line as wide as your hand, running into the mountain. You pry a lump free. It is heavier than it looks.',
      items: [{ kind: 'lodestone', name: 'Spine ore' }, { kind: 'gem', name: 'Rust garnet' }],
    },
    gossip: 'Veya has ore. Real ore, out of the Spine. She says a traveller showed her where the mountain bleeds.',
  },
  {
    id: 'unlaid-brick', world: ISLAND, name: 'The Unlaid Brick', tier: 2, x: 97.5, y: 116.5, reach: 2.5, verb: 'dig',
    needs: [{ story: { all: [{ done: 'island/cache:court-cache' }, { done: 'island/cache:pond-cache' }, { done: 'island/cache:nook-cache' }] } }, { beside: 'island/hollis' }],
    hints: [{
      by: 'island/hollis', text: 'You have opened every coffer I knew of. So I will tell you what I do not know: the builders left one brick unlaid, along the east wall. I dig there from noon and have never found it. Come and dig beside me. Fresh eyes might.',
      needs: [{ story: { all: [{ done: 'island/cache:court-cache' }, { done: 'island/cache:pond-cache' }, { done: 'island/cache:nook-cache' }] } }],
    }],
    close: 'Turned earth along the wall, and nothing in it yet. It would be worth digging here beside Hollis, from noon.',
    found: {
      words: 'A hand’s depth down, wrapped in oilcloth: one brick, never laid, with a builder’s mark on every face. Under it, a line scratched in the footing: “Left for whoever finishes.”',
      items: [{ kind: 'key', name: 'The unlaid brick' }, { kind: 'note', name: 'Builder’s footing mark' }],
    },
    gossip: 'Hollis has his brick. He carries it about in an oilcloth and will not put it down, not even to dig.',
  },
  {
    id: 'white-stag', world: ISLAND, name: 'The White Stag’s Bed', tier: 3, x: 50.5, y: 84.5, reach: 3.5, verb: 'search',
    needs: [{ heard: 'white-stag.1' }, { phase: ['dusk', 'night'] }, { trail: [[72.5, 63.5], [72.5, 72.5]] }],
    hints: [
      { by: 'island/sorrel', text: 'A white stag beds somewhere in Whisperwood and leaves no track going in. The Greenwood trapper says her people know how to find a bed like that. I have been too proud to ask.', needs: [] },
      { by: 'greenwood/bracken', text: 'A bed with no track? Then you walk the way it walks. At dusk, leave Lanternwick by its south road, pass the deer track, and go on to the old grove stones before the night is done. Search there. Stray and it knows.', needs: [{ heard: 'white-stag.0' }] },
    ],
    close: 'Grass pressed flat among the stones, and no track in or out. There is a way to come here that you have not walked.',
    found: {
      words: 'You come to the grove stones the way it comes. The pressed grass is still warm. In it: one shed tine, white as salt, and a hoofprint filling slowly with light.',
      items: [{ kind: 'feather', name: 'White tine' }, { kind: 'map', name: 'The stag’s way' }],
    },
    gossip: 'Sorrel says someone found the white stag’s bed, and that was all she ever wanted to know. She still walks the wood before dawn. She hums now.',
  },
  {
    id: 'spine-fire', world: ISLAND, name: 'The Fire Nobody Lights', tier: 3, x: 162.5, y: 43.5, reach: 3.5, verb: 'wait',
    needs: [{ heard: 'spine-fire.1' }, { secret: 'hidden-seam' }, { phase: ['night'] }, { still: 6 }],
    hints: [
      { by: 'island/harl', text: 'Some nights there is a fire up at the cliffside plot. Nobody on my rolls lit it. Moss, in that wood inside the grove, is older than my rolls. If anyone knows, he does.', needs: [] },
      { by: 'greenwood/moss', text: 'A fire nobody lights? Ours burns on the Mossback the same nights. Whoever tends it loves iron. Go up at night knowing where the mountain keeps its seam, sit quite still, and it will let you stay.', needs: [{ heard: 'spine-fire.0' }, { phase: ['night'] }] },
    ],
    close: 'Warm ash in a ring of stones. Whoever sits here is not sitting here now, or not for you, yet.',
    found: {
      words: 'You sit still by the cold ring, thinking of the seam. The fire is simply there, as if it had never gone out, and across it someone small is turning a lump of ore in the flames. They nod. In the morning the ore is a key.',
      items: [{ kind: 'great-key', name: 'Fire-drawn key' }, { kind: 'gem', name: 'Ember bead' }],
    },
    gossip: 'Harl has written a twelfth name on his rolls. He will not say whose. He says the fire is accounted for.',
  },
  {
    id: 'seven-tides', world: ISLAND, name: 'The Seventh Tide', tier: 4, x: 138.5, y: 163.5, reach: 4, verb: 'wait',
    needs: [{ heard: 'seven-tides.2' }, { secret: 'drowned-bell' }, { phase: ['night'] }, { weather: ['clear'] }, { beside: 'island/ode' }, { still: 8 }],
    hints: [
      { by: 'island/ode', text: 'Seven tides come in at Tidewater. Six are water. My grandfather waited all his life for the seventh. The pond boy in the Greenwood says he knows what it is. He would.', needs: [{ stage: 'island/saltmere', min: 2 }] },
      { by: 'greenwood/wick', text: 'The seventh tide? Easy. It is light. It only comes for someone the water has already rung for, on a clear night. Which stars, I never learned. There is a goatherd up north who counts them.', needs: [{ heard: 'seven-tides.0' }, { secret: 'ring-carp' }] },
      { by: 'island/quill', text: 'When the Bell stands over the south sea, soon after dark, on a clear night. Stand where the net mender stands, beside him, and do not move until it comes. It will not come for someone fidgeting.', needs: [{ heard: 'seven-tides.1' }, { phase: ['night'] }] },
    ],
    close: 'The sixth tide goes out. You are not yet the one the seventh comes for, or this is not its night.',
    found: {
      words: 'Clear sky, first dark, Ode beside you, neither of you moving. The sixth tide goes out. Then the sea comes in once more with no water in it at all, only light, up over your boots and back. Ode counts it. “Seven,” he says, and has to sit down.',
      items: [{ kind: 'great-key', name: 'Tide of light' }, { kind: 'gem', name: 'Seventh-tide pearl' }, { kind: 'map', name: 'Grandfather’s tally, finished' }],
    },
    gossip: 'Ode counted seven. Ask him. He will tell you whether you ask or not.',
  },
  // The Greenwood.
  {
    id: 'hollow-toll', world: GREENWOOD, name: 'The Hollow’s Toll', tier: 1, x: 19.5, y: 25.5, reach: 2.5, verb: 'search', needs: [],
    hints: [{ by: 'greenwood/moss', text: 'Before the old hollow let anyone in, folk left a toll in the roots on its south side. Nobody ever came out to collect it.', needs: [] }],
    close: 'Roots like knuckles. Something could be tucked in anywhere.',
    found: {
      words: 'Between two roots on the hollow’s south side: a clay cup of coins gone green, and a leaf pressed flat with one word on it. “Thanks.”',
      items: [{ kind: 'coins', name: 'Hollow toll coins' }, { kind: 'note', name: 'Pressed leaf' }],
    },
    gossip: 'The hollow’s toll has finally been collected. Moss says the wood seems lighter for it.',
  },
  {
    id: 'black-morel', world: GREENWOOD, name: 'The Black Morel', tier: 2, x: 15.5, y: 41.5, reach: 3, verb: 'search',
    needs: [{ weather: ['rain', 'mist'] }],
    hints: [{ by: 'greenwood/tamsin', text: 'Fine. The black morel comes up by the burrow in the western trees, and only while the wood is wet. Rain or mist. Dry, you will find dirt.', needs: [] }],
    close: 'Dry leaf litter by the burrow. Tamsin said it wants the wood wet.',
    found: {
      words: 'In the wet, by the burrow’s lip: one morel, black as a burnt match, the size of your fist. Under its cap someone small has been keeping things dry.',
      items: [{ kind: 'gem', name: 'Morel-cap opal' }, { kind: 'feather', name: 'Wren feather' }],
    },
    gossip: 'Tamsin is furious that somebody found the black morel, and has told everyone exactly how furious, in detail.',
  },
  {
    id: 'ring-carp', world: GREENWOOD, name: 'The Ringed Carp', tier: 2, x: 25.5, y: 28.5, reach: 3, verb: 'fish',
    needs: [{ phase: ['dusk'] }, { beside: 'greenwood/wick' }],
    hints: [{ by: 'greenwood/wick', text: 'There is a carp in Still Pond with a ring through its lip. It only rises at dusk, and only where I sit, on the north bank. Come and stand by me then. Bring no shadow.', needs: [] }],
    close: 'A flat pond and a few rings from small fish. The angler is not here, or the hour is wrong.',
    found: {
      words: 'Dusk, the north bank, Wick beside you pretending he is not holding his breath. The carp rises, old and slow, looks at you both, and lets the ring go. It is a key ring. There is a key on it.',
      items: [{ kind: 'key', name: 'The carp’s key' }, { kind: 'coins', name: 'Pond-bottom coins' }],
    },
    gossip: 'Wick says he caught the ringed carp. He says the stranger helped. Both of those are new for Wick.',
  },
  {
    id: 'owl-post', world: GREENWOOD, name: 'The Owl’s Post', tier: 3, x: 47.5, y: 15.5, reach: 3, verb: 'listen',
    needs: [{ heard: 'owl-post.1' }, { phase: ['dusk'] }, { still: 5 }],
    hints: [
      { by: 'greenwood/bracken', text: 'An owl hunts the ridge at dusk. I have never seen where it lands. The lamplighter out in Lanternwick is said to know how an owl chooses a post. Lamps taught him, apparently.', needs: [] },
      { by: 'island/brannoch', text: 'Owls? They take the highest thing that does not move. Sit by the climbers’ cache on that ridge of theirs at dusk, still as a post yourself, and it will take you for one.', needs: [{ heard: 'owl-post.0' }] },
    ],
    close: 'Wind on the shoulder of the ridge. Something passes overhead and does not stop for you.',
    found: {
      words: 'You sit by the cache as the light goes, and do not move. Weight on your shoulder, light as a hat. When it lifts off again it has left you a pellet, and in the pellet, a ring that was never an owl’s.',
      items: [{ kind: 'gem', name: 'Owl-pellet ring' }, { kind: 'feather', name: 'Ridge owl feather' }],
    },
    gossip: 'Bracken saw the owl land at last. On a person. She has not stopped laughing.',
  },
  {
    id: 'tarn-stars', world: GREENWOOD, name: 'The Tarn of Fallen Stars', tier: 3, x: 36.5, y: 10.5, reach: 3, verb: 'fish',
    needs: [{ heard: 'tarn-stars.1' }, { phase: ['night'] }, { weather: ['clear'] }],
    hints: [
      { by: 'greenwood/moss', text: 'On a clear night the tarn holds more stars than the sky. There is a goatherd on the island’s north meadows who counts stars. Ask which ones are missing up there.', needs: [{ phase: ['night'] }] },
      { by: 'island/quill', text: 'Missing? Three. The Kid, the Bell and the Lame One have each a twin that fell. If your tarn has them, reach in from the sand on its south bank, on a clear night, under the Bell.', needs: [{ heard: 'tarn-stars.0' }] },
    ],
    close: 'Black water and cloud, or the wrong hour. The tarn is keeping its stars to itself.',
    found: {
      words: 'A clear night. The tarn holds the whole sky and three stars more. You reach in from the sand under the Bell’s reflection, and your hand closes on something cold that goes on shining in your palm.',
      items: [{ kind: 'gem', name: 'Fallen star' }, { kind: 'lodestone', name: 'Sky iron' }],
    },
    gossip: 'There are only two extra stars in the tarn now. Moss says the third went to someone who asked properly.',
  },
  {
    id: 'heart-of-the-wood', world: GREENWOOD, name: 'The Heart of the Wood', tier: 4, x: 36.5, y: 47.5, reach: 3, verb: 'wait',
    needs: [
      { heard: 'heart-of-the-wood.1' }, { secret: 'hollow-toll' }, { secret: 'black-morel' }, { secret: 'ring-carp' }, { secret: 'owl-post' },
      { secret: 'tarn-stars' }, { phase: ['dawn'] }, { trail: [[27.5, 28.5], [37.5, 34.5]] },
    ],
    hints: [
      { by: 'greenwood/moss', text: 'The wood has a heart. It beats once, at dawn, for whoever has found everything else it hid. I have never heard it. The carver who comes in from the valley dreamed the way to it once.', needs: [{ stage: 'greenwood/fernhollow', min: 2 }] },
      { by: 'island/ilse', text: 'I dreamed it as a door with no wall. At dawn, walk from the pond’s signpost to the middle of Fernhollow, then wait at the gate you first came in by. Only one who has followed the white stag can walk it.', needs: [{ heard: 'heart-of-the-wood.0' }, { secret: 'white-stag' }] },
    ],
    close: 'The gate, the trees, the quiet. The wood is holding its breath for something you have not finished.',
    found: {
      words: 'Dawn. Pond, hamlet, gate. You stand where you first stood in the wood and the whole of it beats once, under your feet and in your ribs. When it passes, the gate behind you is a door, and it was always a door.',
      items: [{ kind: 'great-key', name: 'Heartwood key' }, { kind: 'lantern', name: 'Green lantern' }, { kind: 'map', name: 'The wood, whole' }],
    },
    gossip: 'Everyone in Fernhollow felt it. One beat, at dawn. Moss cried, and says he did not.',
  },
]

// ── stages ──────────────────────────────────────────────────────────────────

const STAGES: readonly LivingStage[] = [
  {
    id: 'saltmere-yards', world: ISLAND, place: 'saltmere', step: 1, name: 'The Drying Yards', needs: [{ days: 1 }],
    arrives: 'Saltmere has put its drying racks up again. The yards smell of salt.',
    props: [{ look: 'fish-rack', x: 79.5, y: 144.5 }, { look: 'crates', x: 88.5, y: 139.5 }, { look: 'boat', x: 68.5, y: 137.5 }],
    lines: [
      { by: 'island/tamsin', text: 'The racks are up. First time in years the yards smell of salt and not of dust. Something is turning.' },
      { by: 'island/ode', text: 'More fish than I can dry. I have not said that since I was a boy.' },
    ],
  },
  {
    id: 'saltmere-quay', world: ISLAND, place: 'saltmere', step: 2, name: 'The Lantern Quay', needs: [{ secret: 'eel-stone' }],
    arrives: 'Lanterns go up along Saltmere’s quay. Word of the eel stone has brought the old families back to the bay.',
    props: [{ look: 'lantern-post', x: 79.5, y: 141.5 }, { look: 'lantern-post', x: 88.5, y: 144.5 }, { look: 'lantern-post', x: 73.5, y: 139.5 }, { look: 'boat', x: 64.5, y: 139.5 }],
    lines: [
      { by: 'island/tamsin', text: 'Lanterns on the quay! You turned over one stone and half the bay remembered it used to fish. I light them myself.' },
      { by: 'island/pell', text: 'There are lights now. At night! I am allowed to stay up to see them lit. Once.' },
    ],
  },
  {
    id: 'saltmere-market', world: ISLAND, place: 'saltmere', step: 3, name: 'The Night Market', needs: [{ secret: 'drowned-bell' }],
    arrives: 'Saltmere holds a night market. Traders have come down from Mirror Lake to hear about the bell.',
    props: [{ look: 'stall', x: 81.5, y: 143.5 }, { look: 'stall', x: 86.5, y: 140.5 }, { look: 'banner', x: 84.5, y: 139.5 }, { look: 'bonfire', x: 84.5, y: 142.5 }],
    lines: [
      { by: 'island/tamsin', text: 'A night market. In Saltmere. I have wanted to say that for twenty years.' },
      { by: 'island/orrin', text: 'Every road on the island leads to a market now. I approve. It gives a walker somewhere to be going.' },
    ],
  },
  {
    id: 'lanternwick-row', world: ISLAND, place: 'lanternwick', step: 1, name: 'The Carvers’ Row', needs: [{ secret: 'lamp-that-stays' }],
    arrives: 'Lanternwick sets carved posts along its square. Each one carries a lamp for the thing in the wood.',
    props: [{ look: 'lantern-post', x: 71.5, y: 56.5 }, { look: 'lantern-post', x: 76.5, y: 59.5 }, { look: 'bench', x: 74.5, y: 59.5 }, { look: 'statue', x: 74.5, y: 57.5 }],
    lines: [
      { by: 'island/ilse', text: 'Brannoch asked me for posts. Carved ones. He has never asked anyone for anything.' },
      { by: 'island/brannoch', text: 'If the wood can keep a lamp, the town can keep a few more. It is only fair.' },
    ],
  },
  {
    id: 'lanternwick-hundred', world: ISLAND, place: 'lanternwick', step: 2, name: 'The Hundred Lamps', needs: [{ secret: 'white-stag' }],
    arrives: 'Lanternwick lights a lamp for the white stag, and then cannot stop. They call it the Hundred Lamps.',
    props: [{ look: 'lantern-post', x: 70.5, y: 58.5 }, { look: 'lantern-post', x: 77.5, y: 56.5 }, { look: 'banner', x: 73.5, y: 55.5 }, { look: 'flower-bed', x: 75.5, y: 60.5 }],
    lines: [
      { by: 'island/sorrel', text: 'They light a lamp for the stag now. I told them it does not need one. They said that was not the point.' },
      { by: 'island/brannoch', text: 'A hundred lamps. I counted. I am going to need an apprentice.' },
    ],
  },
  {
    id: 'cinderreach-ore', world: ISLAND, place: 'cinderreach', step: 1, name: 'The Ore Market', needs: [{ secret: 'hidden-seam' }],
    arrives: 'Cinderreach has ore. Carts stand in the square and Veya’s forge has not gone cold since.',
    props: [{ look: 'cart', x: 182.5, y: 98.5 }, { look: 'crates', x: 187.5, y: 95.5 }, { look: 'stall', x: 185.5, y: 97.5 }],
    lines: [
      { by: 'island/veya', text: 'Ore! Carts of it! I have three apprentices and none of them can hold a hammer. It is wonderful.' },
      { by: 'island/harl', text: 'Twenty through the pass yesterday. Miners, most of them. I need a longer roll.' },
    ],
  },
  {
    id: 'cinderreach-beacon', world: ISLAND, place: 'cinderreach', step: 2, name: 'The Beacon Town', needs: [{ secret: 'spine-fire' }],
    arrives: 'Cinderreach builds a signal fire of its own, to answer the one on the Spine.',
    props: [{ look: 'signal-fire', x: 184.5, y: 93.5 }, { look: 'banner', x: 180.5, y: 97.5 }, { look: 'bell', x: 188.5, y: 94.5 }],
    lines: [
      { by: 'island/harl', text: 'We light ours when theirs is lit. Nobody ordered it. It seemed rude not to answer.' },
      { by: 'island/veya', text: 'The key that fire drew for you is better work than mine. I am not bitter. I am taking notes.' },
    ],
  },
  {
    id: 'valley-waking', world: ISLAND, place: 'valley', step: 1, name: 'The Waking Valley', needs: [{ story: { done: 'island/socket:dawn-shrine:0' } }],
    arrives: 'The valley has noticed the Dawn Shrine is open. Somebody has planted flowers by the road.',
    props: [{ look: 'flower-bed', x: 58.5, y: 120.5 }, { look: 'bench', x: 63.5, y: 120.5 }, { look: 'banner', x: 61.5, y: 116.5 }],
    lines: [{ by: 'island/orrin', text: 'Flowers in the valley. Somebody thinks things are looking up. I think they are right.' }],
  },
  {
    id: 'fernhollow-tables', world: GREENWOOD, place: 'fernhollow', step: 1, name: 'The Mushroom Tables', needs: [{ secret: 'black-morel' }],
    arrives: 'Fernhollow sets out mushroom tables. If the black morel can be found, anything can.',
    props: [{ look: 'stall', x: 36.5, y: 35.5 }, { look: 'crates', x: 39.5, y: 32.5 }, { look: 'bench', x: 38.5, y: 35.5 }],
    lines: [
      { by: 'greenwood/tamsin', text: 'Tables. In the square. Everyone is a forager now. I have never been so insulted or sold so much.' },
      { by: 'greenwood/moss', text: 'The hamlet smells of frying. I had forgotten that smell.' },
    ],
  },
  {
    id: 'fernhollow-ring', world: GREENWOOD, place: 'fernhollow', step: 2, name: 'The Ring of Lamps', needs: [{ secret: 'owl-post' }],
    arrives: 'Fernhollow rings itself with lamps, set high, for the owl to choose between.',
    props: [{ look: 'lantern-post', x: 35.5, y: 32.5 }, { look: 'lantern-post', x: 40.5, y: 32.5 }, { look: 'lantern-post', x: 35.5, y: 35.5 }, { look: 'lantern-post', x: 40.5, y: 35.5 }],
    lines: [
      { by: 'greenwood/bracken', text: 'We put the lamps up high. The owl has sat on every one. It is choosing. It is taking its time.' },
      { by: 'greenwood/wick', text: 'It is too bright to nap in the square now. I have complained. Nobody cares.' },
    ],
  },
  {
    id: 'fernhollow-fair', world: GREENWOOD, place: 'fernhollow', step: 3, name: 'The Greenwood Fair', needs: [{ secret: 'heart-of-the-wood' }],
    arrives: 'The wood beat once, and Fernhollow answered with a fair that shows no sign of ending.',
    props: [{ look: 'banner', x: 37.5, y: 32.5 }, { look: 'bonfire', x: 38.5, y: 33.5 }, { look: 'tent', x: 33.5, y: 34.5 }, { look: 'standing-stone', x: 38.5, y: 46.5 }],
    lines: [
      { by: 'greenwood/moss', text: 'I kept this wood for longer than I will tell you, and never once heard its heart. Thank you. Have some soup.' },
      { by: 'greenwood/tamsin', text: 'The fair has run four days. Nobody remembers who started it. I think it was the wood.' },
    ],
  },
]

// ── finds ───────────────────────────────────────────────────────────────────

const FINDS: readonly LivingFind[] = [
  {
    id: 'pond-heron', world: ISLAND, cache: 'pond-cache', step: 1, needs: [{ days: 1 }], name: 'The Heron’s Leavings',
    lore: 'The chest on the islet is shut again. A heron has been using it as a shelf: two bright things, laid side by side, as if for you.',
    items: [{ kind: 'gem', name: 'Heron’s green pebble' }, { kind: 'feather', name: 'Second heron feather' }],
  },
  {
    id: 'pond-bell', world: ISLAND, cache: 'pond-cache', step: 2, needs: [{ secret: 'drowned-bell' }], name: 'The Ferryman’s Answer',
    lore: 'A new note in the stone-ferry chest, the ink still dark. “You heard the bell. Then you know water keeps things for whoever stands still.”',
    items: [{ kind: 'note', name: 'Ferryman’s second note' }, { kind: 'coins', name: 'Ferry fare, returned' }],
  },
  {
    id: 'nook-pell', world: ISLAND, cache: 'nook-cache', step: 1, needs: [{ secret: 'pell-hoard' }], name: 'Pell’s Second Hoard',
    lore: 'Somebody small has found the nook behind the cracked brick and moved in. A slate reads: “BETTER HIDING PLACE. THANK YOU THIEF.”',
    items: [{ kind: 'note', name: 'Pell’s slate' }, { kind: 'gem', name: 'A very flat stone' }],
  },
  {
    id: 'court-brick', world: ISLAND, cache: 'court-cache', step: 1, needs: [{ secret: 'unlaid-brick' }], name: 'The Coffer, Refilled',
    lore: 'Hollis has put something in the court’s coffer for you and sealed it again, so that you would have to earn it properly.',
    items: [{ kind: 'gem', name: 'Brickwarden’s garnet' }, { kind: 'note', name: 'Hollis’s thanks' }],
  },
  {
    id: 'climbers-owl', world: GREENWOOD, cache: 'climbers-cache', step: 1, needs: [{ secret: 'owl-post' }], name: 'The Owl’s Larder',
    lore: 'The owl has taken the climbers’ cache for a larder. Among the things best not described is something that shines.',
    items: [{ kind: 'gem', name: 'Owl’s moonstone' }],
  },
  {
    id: 'climbers-again', world: GREENWOOD, cache: 'climbers-cache', step: 2, needs: [{ days: 2 }, { stage: 'greenwood/fernhollow', min: 1 }], name: 'New Climbers',
    lore: 'There are new names scratched inside the lid. The Mossback has climbers again, and they have left the next one a gift.',
    items: [{ kind: 'map', name: 'New climbers’ map' }, { kind: 'coins', name: 'Summit coins' }],
  },
]

/** What the game itself leaves in the four pools. */
export const BUILT_IN_LIVING: LivingContent = Object.freeze({ persons: PERSONS, secrets: SECRETS, stages: STAGES, finds: FINDS })
