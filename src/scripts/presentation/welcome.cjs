// THE FRONT DOOR OF hypercomb.com, as one small file the host serves.
//
//   node scripts/presentation/welcome.cjs           # write dist/welcome.json
//   node scripts/presentation/welcome.cjs --print   # show it, write nothing
//
// The apex is a HOST now: it serves the shim, publishes packages by signature,
// and opens the add-a-domain card to anyone whose browser is holding nothing.
// That card is therefore also this domain's website — and a website that can
// only offer a text field has lost every link the splash used to carry.
//
// So the links are given back to it as CONTENT. `welcome.json` is staged next
// to the shell at deploy time and read by the card (hypercomb-shim/src/
// bootstrap/welcome.ts); the shim itself stays generic and knows nothing about
// hypercomb.com. Any host may stage its own, and a host with none renders the
// default front door: its own name, what it publishes, and one faux "Start
// here" tile — the platform's doors below are hypercomb.com's, not every host's.
//
// The directory of doors is the SAME derivation the presentation splash bakes
// in — hosts.cjs, from the worker's ledger of signed heads — so the two pages
// can never disagree about what is live, and neither asks a third party for it
// at view time (documentation/no-third-party-requests.md).
const fs = require('fs')
const path = require('path')
const hosts = require('./hosts.cjs')

const OUT = path.join(__dirname, 'dist', 'welcome.json')

// The tour is the presentation, kept whole and moved to /tour/ when the shim
// took the apex. It is the first link because it is the one thing this domain
// most wants read: nineteen minutes that explain the rest.
//
// /downloads/ stays the page for the desktop release and the browser utilities.
// It is not a door on this front page. The extensions link opens that page.
const compose = (doors) => ({
  title: 'hypercomb',
  // jwize 2026-11-11: "On the front page hypercomb an open protocol for humanity".
  tagline: 'an open protocol for humanity',
  // The root is the protocol presentation, shown in place from the published hive, on every screen (jwize 2026-11-11:
  // "for hypercomb.com on the mobile we are going to put the protocol presentation" · "the desktop also has the
  // presentation as the root").
  // jwize 2026-12-19: "it could be the front page since it is simple" · "yes, make it front". The root opens on
  // privacy and freedom of reach (the /reach tile; scripts/bridge/_privacy-reach/), whose last scene leads into the
  // protocol presentation ("How it works"), which stays whole at protocol.hypercomb.com and as the tour below.
  // jwize 2026-12-23: "Load it directly". It is this host's own copy, staged at /reach/ by deploy-azure.cjs from
  // scripts/bridge/_privacy-reach/, so it is on the screen before the host has loaded. A change to it reaches the
  // front page with a deploy; sharing the /reach tile updates reach.hypercomb.com alone.
  presentation: 'https://hypercomb.com/reach/',
  // /hosts remains the operator console. It is not a door on this front page.
  links: [
    // The tour is the protocol hive (jwize 2026-11-10).
    { label: 'Take the tour', href: 'https://protocol.hypercomb.com/', note: 'what this is, and how it works', icon: 'tour' },
    { label: 'Open hypercomb.io', href: 'https://hypercomb.io', note: 'the main app — start a hive of your own', icon: 'app' },
    { label: 'Host your hive', href: 'https://host-setup.hypercomb.com/', note: 'on your device, your own server, or in the cloud', icon: 'app' },
    { label: 'Browser extensions', href: '/downloads/#extensions', note: 'Smart Autolinker · No YouTube Shorts', icon: 'extension' },
    // The platform's own doors are THIS front page's tiles and no other host's
    // (jwize 2026-11-04): a participant's own hive is vanilla, so source and
    // licensing — once the shim's built-in footer on every host — are staged here.
    { label: 'source', href: 'https://github.com/hypercomb/social', note: 'AGPL-3.0', icon: 'source' },
    { label: 'licensing', href: 'https://github.com/hypercomb/social/blob/main/src/documentation/licensing.md', note: '', icon: 'docs' },
  ],
  doorsLabel: `live on ${hosts.ZONE} · ${doors.length} ${doors.length === 1 ? 'hive' : 'hives'}`,
  doors: doors.map(d => ({ title: d.title, host: d.host })),
})

// hosts.json is refreshed by every presentation build and committed, so this
// reads it rather than dialling the ledger again: a deploy with no network
// stages exactly what the last build proved.
const welcome = () => compose(hosts.load().doors)

const write = () => {
  const door = welcome()
  fs.mkdirSync(path.dirname(OUT), { recursive: true })
  fs.writeFileSync(OUT, JSON.stringify(door, null, 2) + '\n')
  console.log(`welcome: ${OUT} — ${door.links.length} link(s), ${door.doors.length} door(s)`)
  return OUT
}

module.exports = { welcome, write, OUT }

if (require.main === module) {
  if (process.argv.includes('--print')) console.log(JSON.stringify(welcome(), null, 2))
  else write()
}
