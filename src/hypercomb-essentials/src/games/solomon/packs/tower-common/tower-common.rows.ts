// games/solomon/packs/tower-common/tower-common.rows.ts
//
// The member texts of the Tower pack: the landing between worlds, the
// Vault, Quill's offers and the charms a climb earns. Each text is its own
// identity; the readers take them strictly, as written here.

export const TOWER_COMMON_ROWS: readonly string[] = [
  // The landing between worlds: Quill, three plinths, the lectern, the way out and the stair.
  'solomon:tower-room 1\nid tower-landing\nname The landing\nworld tower\nrole landing\ncandle 4000\nlook cellar\ndanger none\nglyph 0 trader\nglyph 1 plinth\nglyph 2 lectern\nglyph 3 exit\nmap\n################\n#..............#\n#..............#\n#..............#\n#..............#\n#..............#\n#..............#\n#..............#\n#..............#\n#..............#\n#3P2.1.1.1..0.D#\n################\nroute\n12 1\n219 2\nend\n',
  // The Vault behind a live arch: sixteen glint spots, two Purses, the way out.
  // Its door is never a way out: the runtime holds it shut.
  'solomon:tower-room 1\nid tower-vault\nname The Vault\nworld tower\nrole vault\ncandle 3000\nlook cellar\ndanger none\nglyph 0 vault-exit\nglyph 1 glint\nmap\n################\n#.............D#\n#..............#\n#..............#\n#..............#\n#..............#\n#..............#\n#..1........1..#\n#..$........$..#\n#...1...1......#\n#P1111111111110#\n################\nroute\n1 10\n2 2\n19 10\n203 2\nend\n',
  // Quill's offers.
  'solomon:item 1\nid offer-life\nname Spare candle\nnote A fresh candle: one more life.\nlook spare-candle\noffer life 1 8 -\nend\n',
  'solomon:item 1\nid offer-embers\nname Ember jar\nnote Two more embers, up to what you can carry.\nlook ember-jar\noffer embers 2 3 -\nend\n',
  'solomon:item 1\nid offer-wax-drop\nname Wax drop\nnote Held once: refills the candle the first time it burns low.\nlook wax-drop\noffer wax-drop 1 4 -\nend\n',
  'solomon:item 1\nid offer-ward\nname Ward Stone\nnote Takes one hit, then cracks.\nlook ward-stone\noffer ward 1 5 -\nend\n',
  'solomon:item 1\nid offer-key-finder\nname Key Whistle\nnote Next world: the key glows through stone when you are near.\nlook key-whistle\noffer key-finder 1 5 gardeners-set\nend\n',
  'solomon:item 1\nid offer-slow-sand\nname Damp Wick\nnote Next world: the candle burns slower.\nlook damp-wick\noffer slow-sand 1 4 beachcombers-set\nend\n',
  'solomon:item 1\nid offer-chime\nname Chime\nnote Next world: a wisp joins you at each room start.\nlook chime\noffer chime 1 3 clockmakers-set\nend\n',
  // The charms a climb earns by its skills.
  'solomon:item 1\nid charm-thimble\nname Mason\'s Thimble\nnote An ember waits in your hand at each room start.\nlook masons-thimble\ncharm ember-start crush 10\nend\n',
  'solomon:item 1\nid charm-plumb-bob\nname Plumb Bob\nnote A shorter fall is enough to finish a foe.\nlook plumb-bob\ncharm drop-short drop 6\nend\n',
  'solomon:item 1\nid charm-hazel-fork\nname Hazel Fork\nnote The dowsing hum reaches a cell further.\nlook hazel-fork\ncharm dowse-wide deep 3\nend\n',
  'solomon:item 1\nid charm-glove\nname Unsinged Glove\nnote The first hit in each room is turned aside.\nlook unsinged-glove\ncharm ward-once clean 5\nend\n',
  'solomon:item 1\nid charm-slow-wick\nname Slow Wick\nnote The candle burns a little slower.\nlook slow-wick\ncharm candle-slow wick 6\nend\n',
  'solomon:item 1\nid charm-moon-bow\nname Moon Bow\nnote Taking the key slows foes for four seconds.\nlook moon-bow\ncharm key-moon clean 2\nend\n',
  'solomon:item 1\nid charm-sun-prism\nname Sun Prism\nnote Each Hex gem stops the candle for three seconds.\nlook sun-prism\ncharm gem-sun wick 3\nend\n',
  'solomon:item 1\nid charm-coal-acorn\nname Coal Acorn\nnote Each Purse adds a brimming ember if you have space.\nlook coal-acorn\ncharm purse-ember deep 1\nend\n',
]
