import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const shared = join(here, '..', '..', '..', 'hypercomb-shared')
const DRONE = readFileSync(join(here, 'publish-status.drone.ts'), 'utf8')
const HOSTS_DRONE = readFileSync(join(here, 'hosts.drone.ts'), 'utf8')
const PUBLISH_BRANCH = readFileSync(join(here, 'publish-branch.ts'), 'utf8')
const HOST_SYNC = readFileSync(join(here, 'host-sync.service.ts'), 'utf8')
const HTML = readFileSync(join(shared, 'ui', 'publish-panel', 'publish-panel.component.html'), 'utf8')
const TS = readFileSync(join(shared, 'ui', 'publish-panel', 'publish-panel.component.ts'), 'utf8')
/** The host directory — one framework-free element (host-directory-view.spec.ts). */
const VIEW = readFileSync(join(here, 'host-directory.view.ts'), 'utf8')
const EN = JSON.parse(readFileSync(join(shared, 'i18n', 'en.json'), 'utf8')) as Record<string, string>

// TWO FACTS, KEPT APART. What you carry is a community of host artifacts; where
// a branch publishes is a mark that branch wears. Collapsing them is what made
// one mistyped hostname permanent — it entered as a claim, and a claim was
// never withdrawn.
//
// A THIRD separation joined them: the community is no longer a TAB inside
// publish. A host exists before any branch names it and outlives every branch
// that does, so it has its own window and its own drone, and publish reads the
// same pool rather than owning it.
describe('the host directory — the set, apart from the publishing', () => {
  it('left the publish panel entirely — no tab, no case, no handlers', () => {
    expect(HTML).not.toMatch(/setTab\('community'\)/)
    expect(HTML).not.toMatch(/@case \('community'\)/)
    expect(HTML).not.toMatch(/setTab\('domains'\)/)
    expect(TS).not.toMatch(/'community'/)
    expect(EN['publish.tab.community']).toBeUndefined()
  })

  // 11e42505e (2026-09-22) took the tabs out: the panel is the layer you are
  // on, with one switch per domain, so no stored tab is left to restore.
  it('has no tabs left, so no stored tab can land it on nothing', () => {
    expect(HTML).not.toMatch(/class="publish-tabs"/)
    expect(TS).not.toMatch(/setTab\(/)
  })

  it('adds and REMOVES hosts, through the drone that owns the pool', () => {
    expect(VIEW).toMatch(/EffectBus\.emit\('hosts:add', \{ zone \}\)/)
    expect(VIEW).toMatch(/EffectBus\.emit\('hosts:remove', \{ zone \}\)/)
    expect(HOSTS_DRONE).toMatch(/onEffect<\{ zone\?: string \}>\('hosts:add'/)
    expect(HOSTS_DRONE).toMatch(/onEffect<\{ zone\?: string \}>\('hosts:remove'/)
  })

  // The outgoing firewall moves when the person clicks Block or Resume in this
  // directory. The button names the zone. The view does not write the list, and
  // neither does a word that adds a host.
  it('leaves the outgoing firewall to a click in this directory', () => {
    expect(VIEW).toMatch(/data-hc-firewall/)
    expect(VIEW).not.toMatch(/setPaused/)
    expect(HOSTS_DRONE).not.toMatch(/__hcFirewall|setPaused|hc:sw:paused/)
    const follow = readFileSync(join(here, 'follow.queen.ts'), 'utf8')
    const domain = readFileSync(join(here, '..', 'commands', 'domain.queen.ts'), 'utf8')
    expect(follow).not.toMatch(/__hcFirewall|setPaused|hc:sw:paused|data-hc-firewall/)
    expect(domain).not.toMatch(/__hcFirewall|setPaused|hc:sw:paused|data-hc-firewall/)
  })

  it('has ONE writer — the publish drone reads the pool and no longer acts on it', () => {
    expect(DRONE).not.toMatch(/publish:community-add/)
    expect(DRONE).not.toMatch(/publish:community-remove/)
    expect(DRONE).not.toMatch(/removeCommunityHost/)
    expect(DRONE).not.toMatch(/addCommunityHost/)
    expect(HOSTS_DRONE).toMatch(/removeCommunityHost/)
    expect(HOSTS_DRONE).toMatch(/addCommunityHost/)
  })

  it('reads the list eagerly, so the publish picker is never empty for want of a look', () => {
    expect(HOSTS_DRONE).toMatch(/void this\.#read\(\)/)
    expect(HOSTS_DRONE).toMatch(/await listCommunityHosts\(\)/)
  })

  it('tells "none yet" from "not read yet" instead of flashing an empty state', () => {
    expect(HOSTS_DRONE).toMatch(/loaded: boolean/)
    expect(VIEW).toMatch(/this\.#reading \|\| !this\.#loaded/)
  })

  // ONE READER of "what does this domain publish". The shim asks it on a cold
  // boot and the directory asks it through the install port; two copies would
  // drift on the first change to the pool shape.
  it('reads what a host publishes from runtime, never from a second copy', () => {
    const runtime = readFileSync(join(here, '..', '..', '..', 'hypercomb-runtime', 'src', 'host-packages.ts'), 'utf8')
    const shimReplicate = readFileSync(join(here, '..', '..', '..', 'hypercomb-shim', 'src', 'bootstrap', 'replicate.ts'), 'utf8')

    expect(runtime).toMatch(/export const listHostPackages/)
    expect(runtime).toMatch(/export const hostBases/)
    expect(shimReplicate).toMatch(/from '@hypercomb\/runtime\/acquire'/)
    expect(shimReplicate).not.toMatch(/export const listHostPackages = async/)
    expect(shimReplicate).not.toMatch(/export const installPackage = async/)
    expect(shimReplicate).not.toMatch(/const basesFor =/)
    // The directory reads packages through the install port and nothing else;
    // the drone never asks a domain what it publishes.
    expect(VIEW).not.toMatch(/host-packages|listHostPackages/)
    expect(HOSTS_DRONE).not.toMatch(/listHostPackages/)
  })

  it('asks a domain for its creations ON DEMAND, never on open', () => {
    const creations = VIEW.slice(VIEW.indexOf("t('hosts.creations.title'"))
    expect(creations).toMatch(/this\.#view = 'creations'[\s\S]{0,80}?EffectBus\.emit\('hosts:creations', \{ zone: this\.#scope \}\)/)
    const connected = VIEW.slice(VIEW.indexOf('connectedCallback(): void {'), VIEW.indexOf('disconnectedCallback(): void {'))
    expect(connected).not.toContain("emit('hosts:creations'")
  })

  // jwize, 2026-12-03, in a hive running at jwize.com: "I only see hosts and open to jwize.com and hypercomb.com
  // but no way to apply to jwize.com". The hive's own row offered only what runs here, so the domain it stands on
  // was the one domain whose creations it could not list.
  it('lists the creations of the hive\'s OWN domain from its own row, by the same list and the same switch', () => {
    const body = VIEW.slice(VIEW.indexOf('  #sectionBody(zone: string): HTMLElement {'), VIEW.indexOf('    if (lines.childElementCount) section.append(lines)'))
    const own = body.slice(body.indexOf('    } else {'))
    // The own row names the domain the page stands on, asks it on a press, and never on open.
    expect(own).toMatch(/if \(this\.#home\) \{\s*const creations = button\('hd-link', t\('hosts\.creations\.title', 'Creations on \{host\}', \{ host: this\.#home \}\)\)/)
    expect(own).toMatch(/this\.#creationsOf = this\.#home\s*this\.#view = 'creations'\s*this\.#render\(\)\s*EffectBus\.emit\('hosts:creations', \{ zone: this\.#home \}\)/)
    // An open domain's press says whose list it is too, so one list never shows under the other's name.
    const followed = body.slice(0, body.indexOf('    } else {'))
    expect(followed).toMatch(/this\.#creationsOf = this\.#scope\s*this\.#view = 'creations'/)
    // One renderer for both: it lists the domain the press named.
    const render = VIEW.slice(VIEW.indexOf('  #renderCreations(body: HTMLElement): void {'), VIEW.indexOf('  #renderMine(body: HTMLElement): void {'))
    expect(render).toMatch(/const zone = this\.#creationsOf \|\| this\.#scope/)
    expect(render).toMatch(/const known = this\.#creations\.get\(zone\)/)
    // The own row keeps everything it had.
    expect(own).toMatch(/hosts\.mine\.open/)
    expect(own).toMatch(/hosts\.package\.open/)
    expect(own).toMatch(/hosts\.root\.open/)
  })

  // WHO MAY MAKE IT LIVE. Integrity proves the bytes; it never proved the
  // publisher. Activation asks the authority gate BEFORE a byte moves, and the
  // directory offers the honest alternative — visit their domain.
  it('refuses a package no followed publisher signed, before fetching it', () => {
    const acquire = readFileSync(join(here, '..', '..', '..', 'hypercomb-runtime', 'src', 'acquire.ts'), 'utf8')
    const gate = acquire.indexOf('await activationAuthority(')
    expect(gate).toBeGreaterThan(-1)
    expect(gate).toBeLessThan(acquire.indexOf('deriveInventory(pkg.packageSig'))
    expect(acquire).toMatch(/if \(!authority\.ok\) return fail\(authority\.error\)/)
    // Their door, never drawn on the domain you are on.
    expect(VIEW).toMatch(/if \(hostZone\(this\.#scope\) !== this\.#home\) \{\s*const visit = make\('a'/)
    expect(VIEW).toMatch(/visit\.target = '_blank'/)
  })

  it('one stamp says which build runs, left by both install paths', () => {
    const root = join(here, '..', '..', '..')
    const runtime = readFileSync(join(root, 'hypercomb-runtime', 'src', 'installed-package.ts'), 'utf8')
    const acquire = readFileSync(join(root, 'hypercomb-runtime', 'src', 'acquire.ts'), 'utf8')
    const ensureInstall = readFileSync(join(root, 'hypercomb-web', 'src', 'setup', 'ensure-install.ts'), 'utf8')
    expect(runtime).toMatch(/export const installedPackageSig/)
    expect(runtime).toMatch(/export const stampInstalledPackage/)
    expect(acquire).toMatch(/stampInstalledPackage\(packageSig\)/)
    expect(acquire).not.toMatch(/localStorage\.setItem\(INSTALLED_KEY/)
    expect(ensureInstall).toMatch(/stampInstalledPackage\(bundled\.packageSig\)/)
  })

  // jwize 2026-11-04: "manage hosts and groups are not needed". The window
  // opens on its own word and its own rail door; Publish carries no link to it.
  it('opens on its own, and Publish carries no link to it', () => {
    expect(HTML).not.toMatch(/openHosts\(\)/)
    expect(TS).not.toMatch(/openHosts/)
    expect(HOSTS_DRONE).toMatch(/'hosts:open'/)
    expect(EN['publish.action.manage-hosts']).toBe('Manage hosts')
  })

  // HOSTING IS A SWITCH, NOT A VERB. There is no `/host` behaviour: either
  // this participant puts bytes on a public host or they do not, and a branch
  // is published from its own line item in the publish panel.
  it('has no /host behaviour anywhere', () => {
    const sideEffects = readFileSync(join(here, '..', 'side-effects.ts'), 'utf8')
    expect(sideEffects).not.toMatch(/sharing\/host\.queen/)
    expect(() => readFileSync(join(here, 'host.queen.ts'), 'utf8')).toThrow()
    expect(EN['slash.host']).toBeUndefined()
    const gesture = readFileSync(join(here, 'host-gesture.ts'), 'utf8')
    expect(gesture).toMatch(/export const hostCurrentBranch/)
    expect(gesture).not.toMatch(/readonly command = 'host'/)
    expect(gesture).not.toMatch(/HostQueenBee/)
  })

  it('has NO hosting switch — publishing is the gesture', () => {
    // ON armed something `publishBranch` arms itself; OFF read as "my sites
    // come down" and did nothing of the kind. Taking something down is
    // `unpublishBranch`.
    expect(VIEW).not.toMatch(/toggleHosting|hosts-switch|hosting/)
    expect(HOSTS_DRONE).not.toMatch(/hosts:set-hosting/)
    expect(HOSTS_DRONE).not.toMatch(/disablePublicHost/)
  })

  it('leaves no orphan strings behind for controls that are gone', () => {
    for (const key of Object.keys(EN)) {
      expect(key.startsWith('hosts.hosting.')).toBe(false)
      for (const gone of ['hosts.offer.', 'hosts.hidden.', 'hosts.builds', 'hosts.confirm.', 'hosts.return.', 'hosts.guide.', 'hosts.home', 'hosts.naming.']) {
        expect(key.startsWith(gone)).toBe(false)
      }
    }
  })

  it('seeds NO host into an empty pool — there is no default host (jwize 2026-10-11)', () => {
    // b99e6770e (2026-10-01) seeded hypercomb.com; "Let's just make sure that
    // there isn't a default host" took the seed out. The bee lists, and it
    // still reads again once the Store registers.
    expect(HOSTS_DRONE).not.toMatch(/\bSEED_HOST\b/)
    expect(HOSTS_DRONE).not.toMatch(/#seedOnce/)
    expect(HOSTS_DRONE).toMatch(/whenReady\?\.\(STORE_KEY, \(\) => \{ void this\.#read\(\) \}\)/)
  })

  it('the drilldown lists the domains, and the hosts are managed in their own window', () => {
    expect(HTML).toMatch(/@for \(zone of visibleDomains\(\); track zone\)/)
    expect(TS).toMatch(/readonly domains = computed<string\[\]>\(\(\) => \{[\s\S]{0,200}?\[\.\.\.new Set\(\[\.\.\.this\.hosts\(\)/)
    expect(HTML).not.toMatch(/pcur-hosts-manage/)
  })

  it('renders no branch details in the list at all', () => {
    expect(HTML).not.toMatch(/row\.expanded/)
    expect(HTML).not.toMatch(/class="prow-detail"/)
    expect(TS).not.toMatch(/expanded: boolean/)
    expect(DRONE).not.toMatch(/publish:expand/)
    expect(DRONE).toMatch(/publish:inspect/)
  })

  it('the pick-list is the community, never a union of past claims', () => {
    // 8696916c1 (2026-09-22): plus every domain the host SERVES, from its own
    // ledger — still never a union of past claims.
    expect(DRONE).toMatch(/#knownZones\(\): string\[\] \{[\s\S]{0,900}?return \[\.\.\.new Set\(\[\.\.\.this\.#community, \.\.\.this\.#served\]\)\]/)
    expect(DRONE).toMatch(/this\.#community = await listCommunityHosts\(\)/)
    expect(DRONE).not.toMatch(/#readCommunity/)
    expect(DRONE).not.toMatch(/publicHostDomainsFor/)
  })

  it('a branch answers only with the marks it wears, then the standing fallback', () => {
    expect(DRONE).toMatch(/const named = this\.#branchHosts\.get\(key\) \?\? \[\][\s\S]{0,200}?if \(named\.length > 0\) return named/)
    expect(DRONE).toMatch(/await setBranchHosts\(row\.segments, ordered\)/)
    expect(DRONE).toMatch(/await hostsOfBranch\(/)
    expect(PUBLISH_BRANCH).toMatch(/branchZones = await hostsOfBranch\(segs\)/)
    expect(PUBLISH_BRANCH).not.toMatch(/publicHostDomainsFor/)
    expect(HOST_SYNC).not.toMatch(/PUBLIC_HOST_DOMAINS_KEY/)
    expect(HOST_SYNC).not.toMatch(/publicHostDomainFor|publicHostDomainsFor|setPublicHostDomainsFor/)
  })

  it('updates the publish picker from hosts:render without starting a publish sweep', () => {
    expect(HOSTS_DRONE).not.toMatch(/publish:refresh/)
    expect(DRONE).toMatch(/'hosts:render'/)
    expect(DRONE).toMatch(/hosts: this\.#knownZones\(\)/)
  })
})

// ── what a domain serves besides packages: creations ────────────────────────
//
// Jaime, 2026-09-09: "just a sidebar with a list of domains, and each time you
// select one you get to see the list of features — and then when you're done
// you just see the list of features that your domain has."
//
// The switch on each creation is an OFFER and nothing else. Per the static
// peers ruling: shaded by default, and the walk in is the adopt.
const STATIC_PEERS = readFileSync(join(here, 'static-peers.drone.ts'), 'utf8')

describe('the host directory shows the creations a domain serves', () => {
  it('asks the domain for its creations when you open them, answered by the drone that owns the offers', () => {
    expect(STATIC_PEERS).toMatch(/this\.onEffect<\{ zone\?: string \}>\('hosts:creations'/)
    expect(STATIC_PEERS).toMatch(/'community:offers-render'/)
    expect(STATIC_PEERS).toMatch(/'hosts:creations:render'/)
    expect(STATIC_PEERS).toMatch(/#renderCreations = \(zone: string\): void => \{[\s\S]{0,600}?offered: this\.#offers\.has\(row\.name\)/)
    expect(STATIC_PEERS).toMatch(/#renderOfferState = \(\): void => \{[\s\S]{0,200}?this\.#renderMine\(\)[\s\S]{0,200}?this\.#renderCreations\(zone\)/)
    expect(VIEW).toMatch(/EffectBus\.on<[^>]*>\('hosts:creations:render'/)
  })

  it('mints the offer where the offers live — the directory never builds one', () => {
    expect(STATIC_PEERS).toMatch(/const offer = offerFromHostOffering\(card, zone\)/)
    expect(VIEW).not.toMatch(/offerFromCard/)
    expect(VIEW).toMatch(/offer: unknown \| null/)
    expect(VIEW).toMatch(/else if \(row\.offer\) EffectBus\.emit\('community:offer', row\.offer\)/)
  })

  it('offers a creation and withdraws it — and never adopts a branch', () => {
    expect(VIEW).toMatch(/EffectBus\.emit\('community:withdraw', \{ name: row\.name \}\)/)
    expect(VIEW).not.toMatch(/adopt/i)
    expect(EN['hosts.creations.show-title']).toMatch(/shaded until you walk into it/i)
    expect(EN['hosts.mine.note']).toMatch(/taking one tile never takes its branch/i)
  })

  it('draws no switch on a plate it could not hold', () => {
    expect(VIEW).toMatch(/if \(row\.offer \|\| row\.offered\)/)
    expect(EN['hosts.creations.unheld']).toBeTruthy()
  })

  it('uses neutral copy when the pool yields no verified offering', () => {
    expect(STATIC_PEERS).toMatch(/answered: cards\.length > 0/)
    expect(VIEW).toMatch(/known\.answered\s*\?\s*t\('hosts\.creations\.none'/)
    expect(EN['hosts.creations.silent']).toMatch(/offerings available/i)
  })

  it('asks the domain’s signed offering pool through the shared reader', () => {
    expect(STATIC_PEERS).toMatch(/readHostOfferings\(zone, index => verifyEvent\(index as never\)\)/)
    expect(STATIC_PEERS).not.toMatch(/fetchPublicationCards/)
  })

  it('shows what your hive carries without being asked, from every domain at once', () => {
    expect(STATIC_PEERS).toMatch(/await this\.#migrateLegacyFollows\(\)[\s\S]{0,300}?this\.#renderMine\(\)/)
    expect(VIEW).toMatch(/EffectBus\.on<[^>]*>\('community:offers-render'/)
    expect(EN['hosts.mine.open']).toMatch(/\{count\}/)
  })

  it('no builds and no switch — one list of packages, on or off', () => {
    for (const gone of ['hosts-inspector', 'hosts-return', 'hosts-confirm', 'switchBack', 'confirmSwitch', 'SWITCHED_KEY', 'createRestorePoint', 'hosts.offer', 'hosts.builds']) {
      expect(VIEW).not.toContain(gone)
    }
  })
})

// ── updating happens in the host directory ───────────────────────────────────
//
// Jaime, 2026-09-13: "it's just on or off in your domain; look at other
// domains to see what's on or off there; there is no switching." The notice
// and /upgrade open the directory and nothing else.
describe('updating happens in the host directory', () => {
  const root = join(here, '..', '..', '..')
  const INDICATOR = readFileSync(join(shared, 'ui', 'upgrade-indicator', 'upgrade-indicator.component.ts'), 'utf8')
  const APP = readFileSync(join(root, 'hypercomb-web', 'src', 'app', 'app.ts'), 'utf8')
  const UPGRADE = readFileSync(join(here, '..', 'commands', 'upgrade.queen.ts'), 'utf8')
  const ACQUIRE = readFileSync(join(root, 'hypercomb-runtime', 'src', 'acquire.ts'), 'utf8')

  it('the pill is a notice: it opens the directory and never installs — a package door\'s own offer aside', () => {
    expect(INDICATOR).not.toMatch(/hypercomb:apply-update/)
    expect(INDICATOR).toMatch(/EffectBus\.emit\('packages:open', \{ packageSig:/)
    // One acquisition, in the door's own act, of the door's root from the door.
    expect(INDICATOR.match(/\.acquire\(/g)).toHaveLength(1)
    expect(INDICATOR.slice(INDICATOR.indexOf('readonly takeFromDoor'))).toMatch(/install\?\.acquire\(sig, \[location\.host\]\)/)
    expect(APP).not.toMatch(/addEventListener\('hypercomb:apply-update'/)
    expect(UPGRADE).not.toMatch(/hypercomb:apply-update/)
    expect(UPGRADE).toMatch(/EffectBus\.emit\('packages:open', \{\}\)/)
  })

  it('this origin is a byte source only when it is among the domains asked — a shell is not a host', () => {
    expect(ACQUIRE).toMatch(/export const originAmong = \(zones: readonly string\[\]\): boolean =>/)
    expect(ACQUIRE).toMatch(/\.\.\.\(originAmong\(\[pkg\.zone, \.\.\.alsoFrom\]\) \? selfBases\(\) : \[\]\)/)
    expect(ACQUIRE).toMatch(/\.\.\.\(originAmong\(zones\) \? selfBases\(\) : \[\]\)/)
    expect(ACQUIRE).not.toMatch(/^\s*\.\.\.selfBases\(\),?\s*$/m)
    expect(ACQUIRE).not.toMatch(/'bundled'/)
  })
})
