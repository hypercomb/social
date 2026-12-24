// hypercomb-shim/src/host-panel.ts
//
// THE ONLY SURFACE THE SHIM OWNS. One card is every host's front door:
// the mark, the host's name, its public creation pool, and a way to add a
// chosen implementation. An operator may stage a title, sentence, and links.
// That is the whole interaction, deliberately:
// every other panel in the system arrives as a behaviour, through the very
// package this card replicates.
//
// It appears before adopted code loads. A hive that already holds a package
// lets its surface take over after the first pulse; the card remains available
// at /hosts and /@hypercomb. On an empty origin it is also the website.
//
// Framework-free by necessity, not taste. This runs BEFORE any bee exists, so
// there is nothing to render with but the DOM.

import { addHostZone, hostZone, listHostZones, removeHostZone } from './hosts'
import { keepCommunityTiles, readCommunityTiles } from './community-tiles'
import { hostRouteName } from '@hypercomb/runtime/host-activation'
import { askHostPackages, isDebuggerPackage } from '@hypercomb/runtime/host-packages'
import { rootScreenHref } from '@hypercomb/runtime/root-ask'
import { say as sayInLanguage } from '@hypercomb/runtime/root-screen'
import { deskAnswers, openHostsDesk, showHostsDoor } from './hosts-door'
import { debuggerPackage } from './debugger-package'
import { acquire, installPackage, installedPackageSig, type HostPackage, type InstallOutcome, type InstallPhase } from './replicate'
import { dropEarlyFront } from './early-front'
import { frontDoorOf, readWelcome, type FrontDoor, type Welcome, type WelcomeLink } from './welcome'
import { pictureOrigins, tilePicture } from './tile-picture'
import { SHOWCASE_STYLE, doorOrigin, matchesDomain, readLedger, readLedgerAt, readPeerLedger, rootZones, searchTerms, showcase,
  type LedgerSite } from './showcase'
import { ownerBridge } from './owner-bridge'
import { allowInvite, captureDeviceInvite, dropInvite, heldInvite } from './device-invite'
import { deviceOwner, eitherOwner } from './device-owner'
import { readZoneOwners } from './showcase-record'
import { readDetails } from './item-details'
import { readMeeting } from './meeting-row'
import { branchView } from './branch-view'
import { beesOnDisk, MANAGE_LEAVE_HREF, manageRecord, siteDoorZone, type ManageRecord } from './manage-record'
import { showManagedKey } from './managed-key'
import { readFromZone, readVerified } from './branch-files'
import { addOffering, addPublicCreation, clearPendingSelection, listActiveOfferings,
  listActivePublicCreations, listAdoptions, listPendingSelections, stagePendingSelection, stagePendingCreation,
  listRevisionCandidates, publicCreationOrigin, readOfferings, readPublicCreations, rememberRevisionCandidate,
  rememberPublicCreationCandidate,
  turnOffOffering, turnOffPublicCreation,
  type ActiveOffering, type ActivePublicCreation, type Adoption, type Offering, type PublicCreation,
  type PendingSelection, type ReplicationProgress } from './offerings'

/** Where a publisher's signed index lives on any host: sign('hive:indexes'). */
const HIVE_INDEXES: Promise<string> = crypto.subtle.digest('SHA-256', new TextEncoder().encode('hive:indexes'))
  .then(bytes => [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, '0')).join(''))

const STYLE = `
:host { all: initial }
.card {
  box-sizing: border-box; position: fixed; inset: 0; z-index: 2147483100;
  display: grid; place-items: start center; overflow: auto;
  background: radial-gradient(ellipse 75% 40% at 84% 0%, color-mix(in srgb, var(--md-primary) 9%, transparent), transparent 80%),
    linear-gradient(180deg, var(--md-surface-c-low), var(--md-surface) 25%, var(--md-surface));
  font: 14px/1.55 var(--md-font-ui, Inter, system-ui, sans-serif); color: var(--md-on-surface);
  color-scheme: var(--md-color-scheme);
}
/* A front door is taller than the viewport, and a grid that centres taller
   content clips its top where it cannot be scrolled back — so it starts at
   the top, with the brand's own margin as the breathing room. */
.panel { box-sizing: border-box; width: min(76rem, calc(100vw - 3rem)); margin: clamp(2rem, 5vh, 4.5rem) 0 5rem; }
h1 { margin: 0 0 .35rem; font-size: 1.2rem; font-weight: 600; color: var(--md-on-surface-strong); }
p.lede { margin: 0 0 1.25rem; color: var(--md-on-surface-var); }

/* the front door — the mark, the name, and what this is */
.brand { display: grid; grid-template-columns: 4.2rem minmax(0, 1fr); column-gap: 1.35rem; align-items: center; margin-bottom: clamp(2.4rem, 6vh, 4.2rem); }
.brand svg { width: 4rem; height: 4rem; color: var(--md-primary); grid-row: span 2; align-self: start; margin-top: .35rem; }
.brand h1 {
  margin: 0; color: var(--md-on-surface-strong); overflow-wrap: anywhere;
  font: 500 clamp(2.3rem, 6vw, 4.4rem)/1.02 'Source Serif 4', Georgia, serif; letter-spacing: -.045em;
}
.brand p { max-width: 44rem; margin: .6rem 0 0; color: var(--md-on-surface-var); font-size: clamp(.98rem, 1.6vw, 1.14rem); line-height: 1.5; }

/* section headings, and the label above the directory */
.lbl {
  margin: 0 0 .75rem; font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  font-size: 10px; font-weight: 500; letter-spacing: .28em; text-transform: uppercase; color: var(--md-on-surface-faint);
}
section { margin-bottom: 2rem; }
.panel > section:last-of-type { margin-bottom: 0; }

/* chips: the places this origin sends you. A grid rather than a wrapping row —
   the directory is a list of equals and reads as one when the columns line up. */
.chips { display: grid; grid-template-columns: repeat(auto-fill, minmax(11.5rem, 1fr)); gap: .5rem; }
.chips.wide { grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); }
a.chip {
  display: flex; flex-direction: column; gap: .15rem; min-width: 0;
  padding: .6rem .85rem; text-decoration: none;
  border: 1px solid var(--md-outline); border-radius: var(--md-shape-s);
  transition: border-color .2s, background .2s;
}
a.chip b { font-weight: 500; color: var(--md-on-surface); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
a.chip b i { font-style: normal; margin-left: .35em; color: var(--md-on-surface-faint); }
a.chip span {
  font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace; font-size: .78em;
  color: var(--md-on-surface-faint); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
a.chip:hover { border-color: var(--md-primary); background: var(--md-surface-c-low); }
a.chip:focus-visible { outline: 2px solid var(--md-primary); outline-offset: 2px; }
a.chip.lead { border-color: var(--md-primary); background: var(--md-primary-container); }
a.chip.lead b { color: var(--md-on-primary-c); }
a.chip.lead:hover { background: var(--md-surface-c-high); }
a.chip.lead:focus-visible { outline-color: var(--md-primary); }

form { display: flex; gap: .5rem; }
input {
  flex: 1; box-sizing: border-box; min-width: 0; padding: .78rem 1rem; color: var(--md-on-surface);
  background: var(--md-surface-c-lowest); border: 1px solid var(--md-outline-variant); border-radius: .7rem;
  font: inherit;
}
input:focus { outline: 2px solid var(--md-primary); outline-offset: 1px; }
button {
  padding: .68rem .95rem; font: inherit; color: var(--md-on-surface); cursor: pointer;
  background: var(--md-surface-c-high); border: 1px solid var(--md-outline-variant);
  border-radius: .65rem; transition: background .18s, border-color .18s, transform .18s;
}
button:hover:not(:disabled) { background: var(--md-surface-c-highest); border-color: var(--md-outline); }
button:focus-visible { outline: 2px solid var(--md-primary); outline-offset: 2px; }
button:disabled { opacity: .5; cursor: default; }
ul { list-style: none; margin: 0; padding: 0; }
li { display: flex; align-items: center; gap: .75rem; padding: .55rem .75rem; border-top: 1px solid var(--md-outline-variant); }
.status { min-height: 1.4em; margin: 1rem 0 0; color: var(--md-on-surface-var); }
.invite-card { margin: .75rem 0; padding: .9rem 1rem; border: 1px solid var(--md-outline-variant); border-radius: var(--hc-radius-card, 3px);
  background: var(--md-surface-c-low); color: var(--md-on-surface); }
.invite-card p { margin: 0; line-height: 1.45; }
.invite-actions { display: flex; gap: .5rem; margin-top: .75rem; }
.invite-actions button { min-height: 2.5rem; padding: 0 1.1rem; border-radius: 999px; font: inherit; cursor: pointer;
  border: 1px solid var(--md-outline-variant); background: transparent; color: var(--md-on-surface); }
.invite-actions .invite-allow { border-color: transparent; background: var(--md-primary); color: var(--md-on-primary); font-weight: 600; }
.invite-actions .invite-allow:hover:not(:disabled) { border-color: transparent; background: color-mix(in srgb, var(--md-primary) 86%, white); }
.invite-actions button:disabled { opacity: .55; cursor: default; }
.invite-note { margin-top: .5rem !important; color: var(--md-on-surface-var); font-size: .9rem; }
.invite-note:empty { display: none; }
/* FILES: a title, a sentence, a short list of revisions, one box. Opening a revision swaps the list for its files. */
.files-head { display: flex; align-items: center; gap: .5rem; }
.files-title { margin: 0; }
.files-back { display: none; padding: .45rem .8rem; border-radius: var(--hc-radius-control, 2px); font-weight: 600; }
.files-open.browsing .files-back { display: inline-block; }
.files-open.browsing .files-lede, .files-open.browsing .files-list, .files-open.browsing .files-sig, .files-open.browsing .files-note { display: none; }
.files-lede { margin: 0 0 .9rem; color: var(--md-on-surface-var); font-size: 1rem; line-height: 1.45; }
.files-list { display: grid; gap: .5rem; margin: 0 0 1rem; }
.files-row { display: flex; flex-direction: column; align-items: flex-start; gap: .2rem; width: 100%; box-sizing: border-box;
  padding: .8rem 1rem; text-align: left; border-radius: var(--hc-radius-control, 2px); }
.files-row b { color: var(--md-on-surface-strong); font-size: 1rem; font-weight: 600; overflow-wrap: anywhere; }
.files-row span { color: var(--md-on-surface-var); font-size: .85rem; line-height: 1.35; overflow-wrap: anywhere; }
.files-sig input { font-size: 1rem; }
.files-note { margin: .7rem 0 0; color: var(--md-on-surface-var); font-size: .9rem; line-height: 1.4; }
.files-note:empty { display: none; }
.status[data-tone="bad"] { color: var(--hc-status-alert); }
.status[data-tone="good"] { color: var(--hc-status-ok); }
.gallery-search { display: block; width: 100%; margin: 0 0 .75rem; padding: 1rem 1.15rem; font-size: 1.02rem; box-shadow: var(--md-elev-1); }
.gallery-search::placeholder { color: var(--md-on-surface-faint); }
.source-filter { margin: 0 0 .25rem; border: 1px solid var(--md-outline-variant); border-radius: .85rem; background: var(--md-surface-c-low); }
.source-filter > summary { display: flex; align-items: center; gap: .7rem; padding: .7rem 1rem; cursor: pointer; list-style: none; color: var(--md-on-surface-strong); font-weight: 600; }
.source-filter > summary::-webkit-details-marker { display: none; }
.source-filter > summary::after { content: '⌄'; margin-left: auto; font-size: 1.15rem; color: var(--md-on-surface-var); transition: transform .18s; }
.source-filter[open] > summary::after { transform: rotate(180deg); }
.source-filter > summary small { color: var(--md-on-surface-faint); font-size: .78rem; font-weight: 400; }
.source-search { display: block; width: calc(100% - 2rem); margin: .25rem 1rem .7rem; }
.domain-list { display: grid; gap: .4rem; margin: 0 1rem .5rem; max-height: 15rem; overflow: auto; }
.domain-row { display: flex; align-items: center; gap: .55rem; min-width: 0; padding: .45rem .55rem; border: 1px solid var(--md-outline-variant); border-radius: .6rem; background: var(--md-surface-c-lowest); }
.domain-row[data-pinned='true'] { border-color: color-mix(in srgb, var(--md-primary) 50%, var(--md-outline-variant)); }
.domain-row .domain-link { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--md-on-surface-strong); font-weight: 600; text-decoration: none; }
.domain-row .domain-link:hover { color: var(--md-primary); text-decoration: underline; }
.domain-row .domain-link:focus-visible { outline: 2px solid var(--md-primary); outline-offset: 2px; }
.domain-row span { color: var(--md-on-surface-var); font-size: .8rem; }
.domain-row button { padding: .25rem .55rem; font-size: .78rem; }
.domain-row .source-remove { color: var(--md-on-surface-faint); background: transparent; border-color: transparent; }
.source-note { margin: .25rem 1rem .6rem; color: var(--md-on-surface-faint); font-size: .78rem; }
.gallery-count { color: var(--md-on-surface-var); font-size: .82rem; margin: .9rem 0 1.1rem; }
.update-mark { color: var(--hc-status-ok) !important; font-weight: 600; }
.gallery-more { display: block; margin: 1.5rem auto 0; }
.gallery-more[hidden] { display: none; }
.offer-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 17.5rem), 1fr)); gap: 1.15rem; align-items: stretch; }
.offer { display: flex; flex-direction: column; min-width: 0; border: 1px solid var(--md-outline-variant); border-radius: 1.05rem; background: var(--md-surface-c-low); overflow: hidden; box-shadow: var(--md-elev-1); transition: transform .2s, border-color .2s, box-shadow .2s; }
.offer[hidden] { display: none; }
.offer:hover { transform: translateY(-3px); border-color: color-mix(in srgb, var(--md-primary) 55%, var(--md-outline-variant)); box-shadow: var(--md-elev-2); }
.offer:focus-within { outline: 2px solid var(--md-primary); outline-offset: 2px; }
.offer-main { display: flex; flex: 1; flex-direction: column; width: 100%; padding: 0; color: var(--md-on-surface); text-decoration: none; }
.offer-main[type='button'] { text-align: left; border: 0; border-radius: 0; background: transparent; }
.offer-main[type='button']:hover { background: transparent; }
.offer-art { position: relative; display: grid; place-items: center; width: 100%; aspect-ratio: 16 / 10; min-height: 11rem; overflow: hidden; isolation: isolate;
  background: radial-gradient(circle at 75% 30%, hsl(var(--art-hue) 48% 38% / .38), transparent 48%),
    linear-gradient(145deg, hsl(var(--art-hue) 28% 23%), hsl(var(--art-hue) 38% 11%));
  color: hsl(var(--art-hue) 58% 82%); }
.offer-art::before, .offer-art::after { content: ''; position: absolute; width: 9rem; height: 9rem; border: 1px solid currentColor; opacity: .12;
  clip-path: polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%); background: currentColor; transform: rotate(30deg); }
.offer-art::before { left: -2rem; bottom: -4.5rem; }
.offer-art::after { right: -1rem; top: -5rem; width: 13rem; height: 13rem; opacity: .07; }
.art-kind { position: absolute; top: .85rem; left: 1rem; z-index: 1; font: 600 .62rem/1.4 ui-monospace, Menlo, Consolas, monospace; letter-spacing: .18em; }
.art-monogram { position: relative; z-index: 1; font: 400 5.5rem/.8 'Source Serif 4', Georgia, serif; text-shadow: 0 .3rem 1.4rem hsl(var(--art-hue) 65% 5% / .22); }
.offer-copy { display: flex; flex: 1; flex-direction: column; align-items: flex-start; gap: .35rem; min-width: 0; padding: 1rem 1.15rem 1.2rem; }
.offer-main b { color: var(--md-on-surface-strong); font-size: 1.15rem; font-weight: 650; line-height: 1.25; letter-spacing: -.025em; }
.offer-main .offer-copy > span { color: var(--md-on-surface-var); font-size: .78rem; overflow-wrap: anywhere; }
.offer-main .offer-copy .offer-visit { margin-top: .45rem; color: var(--md-primary); font-weight: 600; }
.offer-main em { font-style: normal; color: var(--hc-status-ok); font-size: .85rem; }
.offer-update { display: block; margin: 0 1rem 1rem; padding: .55rem .75rem; border: 1px solid var(--md-primary); border-radius: .6rem;
  background: var(--md-primary-container); color: var(--md-on-primary-c); font: 600 .78rem/1.4 var(--md-font-ui, Inter, system-ui, sans-serif);
  text-align: left; text-decoration: none; }
.offer-update:hover { background: var(--md-surface-c-high); color: var(--md-primary); }
.offer-select { margin: 0 1rem 1rem; color: var(--md-on-primary); background: var(--md-primary); border-color: var(--md-primary); font-weight: 700; }
.offer-select:hover { background: var(--md-primary-container); color: var(--md-on-primary-c); }
.offer-select[aria-pressed='true'] { color: var(--md-on-surface); background: var(--md-surface-c-high); }
.selection-return { display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap; margin: 0 0 1.2rem; padding: .85rem 1rem; border: 1px solid var(--md-primary); border-radius: var(--md-shape-s); background: var(--md-primary-container); color: var(--md-on-primary-c); }
.selection-return a { color: var(--md-on-primary-c); font-weight: 700; }
.offer-routes { display: flex; flex-wrap: wrap; gap: .35rem; padding: 0 1rem .75rem; }
.offer-routes a { padding: .2rem .45rem; border: 1px solid var(--md-outline); border-radius: var(--md-shape-xs); color: var(--md-on-surface); font-size: .75rem; text-decoration: none; }
.offer-routes a:hover { border-color: var(--md-primary); color: var(--md-primary); }
.offer-details { padding: .7rem 1.1rem; border-top: 1px solid var(--md-outline-variant); }
.offer-details summary { cursor: pointer; color: var(--md-on-surface-var); font-size: .78rem; }
.offer-details code { display: block; margin: .5rem 0; overflow-wrap: anywhere; color: var(--md-on-surface-var); font-size: .75rem; }
.offer-files { display: flex; gap: 1rem; margin: .5rem 0 .8rem; }
.offer-files a { color: var(--md-primary); font-size: .8rem; }
.offer-details button { width: 100%; }
.offer-details > a { display: block; padding: .5rem .65rem; border: 1px solid var(--md-outline); border-radius: var(--md-shape-xs); color: var(--md-on-surface); background: var(--md-surface-c-high); text-align: center; text-decoration: none; }
.offer-details > a:hover { border-color: var(--md-primary); color: var(--md-primary); }
.review { margin-bottom: 2rem; padding: clamp(1rem, 3vw, 1.7rem); border: 1px solid var(--md-outline-variant); border-radius: 1rem; background: var(--md-surface-c-low); }
.review h2 { margin: 0 0 1rem; font: 500 clamp(1.45rem, 3vw, 1.9rem)/1.2 'Source Serif 4', Georgia, serif; color: var(--md-on-surface-strong); }
.review p { margin: .35rem 0; color: var(--md-on-surface-var); }
.review code { display: block; margin: .6rem 0; overflow-wrap: anywhere; color: var(--md-on-surface-var); font-size: .75rem; }
.review a { color: var(--md-primary); }
.review button { margin-top: .8rem; }
.review-actions { display: flex; gap: .6rem; margin: .7rem 0 1rem; }
.review-actions button { margin-top: 0; color: var(--md-on-primary); background: var(--md-primary); border-color: var(--md-primary); font-weight: 650; }
.pending-tile { padding: 1rem 0; border-top: 1px solid var(--md-outline-variant); }
.pending-tile h3 { margin: 0; color: var(--md-on-surface-strong); font-size: 1rem; }
.pending-tile .pending-revision { margin: .35rem 0; font-size: .82rem; }
.pending-proof { margin: .5rem 0; color: var(--md-on-surface-var); font-size: .78rem; }
.pending-proof summary { cursor: pointer; }
.pending-actions { display: flex; align-items: center; flex-wrap: wrap; gap: .5rem 1rem; }
.pending-actions button { margin-top: 0; }
.source-form { margin: .8rem 1rem 1rem; }
.status { margin: .2rem 1rem 1rem; }
/* a creation's own picture, when its tile wears one */
.offer-art .art-picture { position: absolute; inset: 0; z-index: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; animation: art-in .35s ease forwards; }
.offer-art.has-picture::before { display: none; }
.offer-art.has-picture::after { display: block; inset: 0; width: auto; height: auto; z-index: 1; border: 0; opacity: 1; clip-path: none; transform: none;
  background: linear-gradient(180deg, rgb(0 0 0 / .38), transparent 42%); }
.offer-art.has-picture .art-monogram { display: none; }
.offer-art.has-picture .art-kind { z-index: 2; color: #fff; text-shadow: 0 1px 3px rgb(0 0 0 / .6); }
@keyframes art-in { to { opacity: 1; } }

/* one section per domain, this door's own first */
.gallery-tools { display: flex; flex-wrap: wrap; align-items: flex-start; gap: .6rem; margin: 0 0 1.6rem; }
.gallery-tools .gallery-search { flex: 1 1 18rem; width: auto; margin: 0; padding: .72rem 1rem; font-size: .95rem; box-shadow: none; }
.gallery-tools .source-filter { flex: 0 0 auto; margin: 0; }
.gallery-tools .source-filter[open] { flex: 1 1 100%; }
.gallery-tools .gallery-count { flex-basis: 100%; margin: .1rem 0 0; }
.domain-section { margin: 0 0 3rem; }
.domain-head { display: flex; align-items: baseline; flex-wrap: wrap; gap: .35rem .9rem; margin: 0 0 1.1rem; padding-bottom: .7rem; border-bottom: 1px solid var(--md-outline-variant); }
.domain-head .lbl { margin: 0; }
.domain-head h2 { margin: 0; color: var(--md-on-surface-strong); font: 500 clamp(1.5rem, 3.2vw, 2.15rem)/1.15 'Source Serif 4', Georgia, serif; letter-spacing: -.035em; overflow-wrap: anywhere; }
.domain-head a { margin-left: auto; color: var(--md-primary); font-size: .84rem; font-weight: 600; text-decoration: none; }
.domain-head a:hover { text-decoration: underline; }
.domain-empty { margin: 0; padding: 1.4rem 1.2rem; border: 1px dashed var(--md-outline-variant); border-radius: 1rem; color: var(--md-on-surface-var); }
.offer-waiting { opacity: .6; border-style: dashed; box-shadow: none; }
.offer-waiting:hover { opacity: .92; }
.offer-waiting .offer-art { filter: grayscale(1); }

/* management: present for whoever keeps this door, out of a visitor's way */
.manage { margin-top: 3rem; border: 1px solid var(--md-outline-variant); border-radius: 1rem; background: var(--md-surface-c-low); }
.manage > summary { display: flex; flex-wrap: wrap; align-items: baseline; gap: .2rem .7rem; padding: .9rem 1.1rem; cursor: pointer; list-style: none; color: var(--md-on-surface-strong); font-weight: 600; }
.manage > summary::-webkit-details-marker { display: none; }
.manage > summary small { color: var(--md-on-surface-faint); font-weight: 400; }
.manage > summary::after { content: '⌄'; margin-left: auto; color: var(--md-on-surface-var); transition: transform .18s; }
.manage[open] > summary::after { transform: rotate(180deg); }
.manage > .manage-body { padding: 0 1.1rem 1.1rem; }
.manage .technical { margin-top: 1rem; }

.technical { margin-top: 2rem; padding-top: 1rem; border-top: 1px solid var(--md-outline-variant); }
.technical > summary { cursor: pointer; color: var(--md-on-surface-var); }
.deployments { display: grid; gap: .75rem; margin-top: 1rem; }
.deployment { padding: .8rem 1rem; border: 1px solid var(--md-outline); border-radius: var(--md-shape-s); background: var(--md-surface-c-low); }
.deployment h3 { margin: 0; color: var(--md-on-surface-strong); }
.deployment p { margin: .35rem 0; color: var(--md-on-surface-var); }
.deployment a { color: var(--md-primary); }
.deployment details { margin-top: .6rem; }
.deployment summary { cursor: pointer; }

/* package replication — what this hive runs, and where to take another from */
.packages .revision { display: grid; gap: .25rem; margin: 0 0 1rem; color: var(--md-on-surface-var); font-size: .84rem; }
.packages .revision code { overflow-wrap: anywhere; color: var(--md-on-surface-strong); font-size: .78rem; }
/* set the root: a link, because the address is what opens the root screen */
.packages .root-acts { display: flex; flex-wrap: wrap; gap: .6rem; margin: 0 0 1rem; }
.packages .root-open, .packages .desk-open { display: inline-block; margin: 0; padding: .68rem .95rem; color: var(--md-on-surface-strong); text-decoration: none; font: inherit; font-weight: 600; cursor: pointer;
  background: var(--md-surface-c-high); border: 1px solid var(--md-outline); border-radius: .65rem; transition: background .18s, border-color .18s; }
.packages .root-open:hover, .packages .desk-open:hover { background: var(--md-surface-c-highest); border-color: var(--md-primary); }
.packages .root-open:focus-visible, .packages .desk-open:focus-visible { outline: 2px solid var(--md-primary); outline-offset: 2px; }
.packages .desk-open[hidden] { display: none; }
.host { margin: 0 0 .9rem; border: 1px solid var(--md-outline-variant); border-radius: .85rem; background: var(--md-surface-c-low); overflow: hidden; }
.host > header { display: flex; align-items: center; gap: .6rem; padding: .6rem .9rem; }
.host .zone { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--md-on-surface-strong); font-weight: 600; }
.host .tag { color: var(--md-on-surface-faint); font-size: .75rem; }
.host .body { padding: 0 .9rem .8rem; }
.host .body > .lbl { margin: .2rem 0 .4rem; }
.host li { flex-wrap: wrap; padding: .55rem 0; }
.host .label { display: grid; flex: 1; min-width: 0; }
.host .label b { color: var(--md-on-surface-strong); font-weight: 600; }
.host .label span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--md-on-surface-var); font-size: .78rem; }
.muted { margin: .2rem 0; color: var(--md-on-surface-faint); font-size: .82rem; }
.history { margin-top: .4rem; }
.history summary, .more-hosts > summary { cursor: pointer; color: var(--md-on-surface-var); font-size: .82rem; }
.history details { margin: .3rem 0 0 .6rem; }
.more-hosts { margin-top: .4rem; }
.more-hosts > div { margin-top: .8rem; }
.more-hosts form { margin: .6rem 0 0; }
/* a replication moving: the bar under the row, the count under the bar */
.replication { flex-basis: 100%; margin: .45rem 0 0; }
.replication-track { display: block; position: relative; height: 4px; border-radius: 2px; overflow: hidden; background: color-mix(in srgb, var(--md-primary) 14%, transparent); }
.replication-fill { display: block; width: 0; height: 100%; background: var(--md-primary); transition: width .2s ease-out; }
.replication.indeterminate .replication-fill { width: 30%; animation: replication-slide 1.2s ease-in-out infinite; }
.replication.done .replication-fill { background: var(--hc-status-ok); }
.replication-count { display: block; margin-top: .3rem; color: var(--md-on-surface-var); font-size: .75rem; font-variant-numeric: tabular-nums; }
@keyframes replication-slide { from { transform: translateX(-100%); } to { transform: translateX(340%); } }

/* the footer — where the platform explains itself, on every host */
footer {
  display: flex; flex-wrap: wrap; align-items: center; gap: .4rem 1.1rem;
  margin-top: 2.5rem; padding-top: 1rem; border-top: 1px solid var(--md-outline-variant);
  font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace; font-size: 11px;
  letter-spacing: .12em; color: var(--md-on-surface-faint);
}
footer .made { display: inline-flex; align-items: center; gap: .45rem; margin-right: auto; }
footer .made svg { width: 1rem; height: 1rem; color: var(--md-primary); }
footer a { color: var(--md-on-surface-var); text-decoration: none; border-bottom: 1px solid transparent; }
footer a:hover { color: var(--md-primary); border-bottom-color: var(--md-primary); }
footer a:focus-visible { outline: 2px solid var(--md-primary); outline-offset: 2px; }
@media (max-width: 640px) {
  .panel { width: calc(100vw - 1.5rem); margin: 1.4rem 0 3rem; }
  .brand { grid-template-columns: 2.9rem minmax(0, 1fr); gap: .35rem .8rem; margin-bottom: 2.2rem; }
  .brand svg { width: 2.7rem; height: 2.7rem; margin-top: .2rem; }
  .brand h1 { font-size: 2.2rem; }
  .manage > summary small { flex-basis: 100%; order: 2; }
  .brand p { grid-column: 1 / -1; margin-top: .35rem; }
  .gallery-search { font-size: .92rem; }
  .domain-row { flex-wrap: wrap; }
  .domain-row .domain-link { min-width: 55%; }
  .offer-art { min-height: 10rem; }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { transition-duration: .01ms !important; }
  .replication.indeterminate .replication-fill { width: 100%; opacity: .45; animation: none; }
}
`

// The mark, drawn rather than fetched: this card renders before this origin
// holds any content, so it cannot depend on a file it has not got. A constant
// — no data from anywhere reaches this string.
const MARK = '<svg viewBox="-52 -52 104 104" aria-hidden="true" focusable="false">' +
  '<polygon points="50,0 25,43.3 -25,43.3 -50,0 -25,-43.3 25,-43.3" fill="none" stroke="currentColor" stroke-width="2.5"/>' +
  '<polygon points="30,0 15,26 -15,26 -30,0 -15,-26 15,-26" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".5"/>' +
  '<circle r="4" fill="currentColor"/></svg>'

const mark = (): Element => {
  const holder = document.createElement('div')
  holder.innerHTML = MARK
  return holder.firstElementChild ?? holder
}

/** A quiet, deterministic cover — and, once it arrives, the picture the
 *  creation's own tile wears (tile-picture.ts). */
const tileArt = (title: string, kind: string, signature: string,
  picture?: { head: string; route: string }): HTMLElement => {
  const art = document.createElement('div')
  art.className = 'offer-art'
  art.style.setProperty('--art-hue', String(170 + (Number.parseInt(signature.slice(0, 2), 16) || 0) % 110))
  const type = document.createElement('span')
  type.className = 'art-kind'
  type.textContent = kind
  const monogram = document.createElement('span')
  monogram.className = 'art-monogram'
  monogram.textContent = title.trim().slice(0, 1).toLocaleUpperCase() || 'H'
  art.append(type, monogram)
  if (picture) {
    void tilePicture(picture.head, pictureOrigins(picture.route)).then(url => {
      if (!url) return
      const image = document.createElement('img')
      image.className = 'art-picture'
      image.alt = ''
      image.decoding = 'async'
      image.src = url
      art.prepend(image)
      art.classList.add('has-picture')
    })
  }
  return art
}

/** The zone a card speaks for: host.<zone> is a front-door zone's card door
 *  (HOST_DOOR_LABEL in the worker), so it names <zone>, never itself. */
export const cardZone = (host: string): string => {
  const zone = hostZone(host)
  return /^host\.[a-z0-9-]+(\.[a-z0-9-]+)+(:\d{1,5})?$/.test(zone) ? zone.slice('host.'.length) : zone
}

/** A module is named `<sig>.js` in one record and `<sig>` in another. */
const bareSig = (sig: string): string => sig.trim().toLowerCase().replace(/\.(?:js|json)$/, '')

/** One replication moving, as a bar and a count. With no known total the bar
 *  says only that files are arriving; it never claims an end it cannot see. */
const replicationMeter = (label: string): { element: HTMLElement; paint(done: number, total: number): void; say(text: string): void } => {
  const element = document.createElement('div')
  element.className = 'replication indeterminate'
  element.setAttribute('role', 'progressbar')
  element.setAttribute('aria-label', label)
  element.setAttribute('aria-valuemin', '0')
  const track = document.createElement('span')
  track.className = 'replication-track'
  const fill = document.createElement('span')
  fill.className = 'replication-fill'
  track.append(fill)
  const count = document.createElement('span')
  count.className = 'replication-count'
  count.textContent = sayInLanguage('host-panel.starting', 'Starting…')
  element.append(track, count)
  const paint = (done: number, total: number): void => {
    const known = total > 0
    const shown = known ? Math.min(done, total) : done
    element.classList.toggle('indeterminate', !known)
    element.classList.toggle('done', known && shown >= total)
    if (known) {
      element.setAttribute('aria-valuemax', String(total))
      element.setAttribute('aria-valuenow', String(shown))
      fill.style.width = `${Math.round(100 * shown / total)}%`
      count.textContent = sayInLanguage('host-panel.files-held-of-total', '{shown} of {total} files held',
        { shown: String(shown), total: String(total) })
    } else {
      element.removeAttribute('aria-valuemax')
      element.removeAttribute('aria-valuenow')
      fill.style.width = ''
      count.textContent = done === 1
        ? sayInLanguage('host-panel.files-held.one', '{count} file held', { count: '1' })
        : sayInLanguage('host-panel.files-held.other', '{count} files held', { count: String(done) })
    }
  }
  // Once every file is held the count has nothing left to say, and a full bar
  // that says nothing reads as a hang — the line says what is happening now.
  const say = (text: string): void => { count.textContent = text }
  return { element, paint, say }
}

type Answer = { packages: HostPackage[]; answered: boolean }

const rootDoor = (offer: Offering): string => {
  const host = new URL(offer.route).host
  return offer.doors.filter(door => matchesDomain(host, door)).sort((a, b) => a.length - b.length)[0] ?? host
}

/** Keep one-click adoption collision-resistant and name the local destination
 *  before the click. A later route chooser can shorten this suggested label. */
const localRouteFor = (offer: Offering, home: string): string => {
  const native = (window as unknown as { __TAURI__?: unknown }).__TAURI__
  const root = hostRouteName(native ? 'localhost' : home)
  if (!root) return ''
  const source = new URL(offer.route).hostname
  const plain = source.replaceAll('.', '-')
  let hash = 2166136261
  for (const char of source) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
  const label = plain.length <= 63 ? plain : `${plain.slice(0, 54)}-${(hash >>> 0).toString(16).padStart(8, '0')}`
  const route = `${label}.${root}`
  return hostRouteName(route)
}

const visitHref = (route: string, source: string): string => {
  const url = new URL(route)
  const native = (window as unknown as { __TAURI__?: unknown }).__TAURI__
  url.searchParams.set('home', returnHome()?.href ?? (native ? 'hypercomb://offering/' : location.origin))
  url.searchParams.set('source', source)
  return url.href
}

type RemoteSiteChoice = { add: string; publisher: string; lineage: string; head: string }
type RemoteCreationChoice = { kind: 'creation'; publisher: string; meaning: string;
  key: string; location: string; head: string }
type RemoteChoice = RemoteSiteChoice | RemoteCreationChoice
const choiceKey = (choice: RemoteChoice): string => 'kind' in choice
  ? `creation:${choice.publisher}:${choice.meaning}:${choice.key}`
  : `site:${choice.publisher}:${choice.lineage}`
const returnHome = (): URL | null => {
  const raw = new URLSearchParams(location.search).get('home')
  if (!raw) return null
  try {
    const home = new URL(raw)
    if (home.href === 'hypercomb://offering/') return home
    const loopback = home.hostname === 'localhost' || home.hostname.endsWith('.localhost')
    if ((home.protocol !== 'https:' && !(loopback && home.protocol === 'http:'))
      || home.pathname !== '/' || home.search || home.hash || home.username || home.password) return null
    return home
  } catch { return null }
}

const returnHref = (home: URL, source: string, choices: RemoteChoice[]): string => {
  const url = home.protocol === 'hypercomb:' ? new URL(home) : new URL('/hosts', home)
  url.searchParams.set('source', source)
  url.searchParams.set('select', JSON.stringify(choices))
  return url.href
}

const domainVisitHref = (zone: string, self: string): string => {
  const visit = new URL(publicCreationOrigin(zone))
  if (zone !== self) {
    const native = (window as unknown as { __TAURI__?: unknown }).__TAURI__
    visit.searchParams.set('home', native ? 'hypercomb://offering/' : `${location.origin}/`)
  }
  return visit.href
}

/** What a door answered, kept for the life of the card: the origin's own
 *  packages cannot change between two renders of the same page. */
type PendingReview = { selection: PendingSelection; offer: Offering | PublicCreation | null;
  localRoute: string; heldHead: string | null; alreadyOn: boolean }
type NativeReview = { add: string; publisher: string; lineage: string; source: string | null }
  | { select: RemoteChoice[]; source: string }
type NativeReviewBridge = {
  core?: { invoke<T>(command: string): Promise<T> }
  event?: { listen(name: string, listener: () => void): Promise<() => void> }
}

class HostPanelElement extends HTMLElement {
  readonly #root = this.attachShadow({ mode: 'open' })
  #busy = false
  /** Undefined until read once; null when this host stages no front door. */
  #welcome: Welcome | null | undefined = undefined
  #handoffAttempted = false
  #reviews: PendingReview[] | null = null
  #reviewSource = ''
  #pending: PendingSelection[] = []
  /** Bumps on every render so a late selection list cannot mark a card that
   *  has already been replaced. */
  #renderSeq = 0
  #nativeUnlisten: (() => void) | null = null
  /** The origin you are standing on, as a zone — `` when it is not one
   *  (a file:// preview, an address with no dots that is not loopback).
   *  The card's own door, host.<zone>, speaks for its zone. */
  readonly #self = cardZone(location.host)
  #galleryPins: Set<string> | null = null
  #galleryOffers = new Map<string, Offering[]>()
  #galleryCreations = new Map<string, PublicCreation[]>()
  #galleryQueue: string[] = []
  #galleryPending = new Set<string>()
  #gallerySearchZones = new Set<string>()
  #galleryReaders = 0
  #galleryRefresh: (() => void) | null = null
  #expandedTiles = new Set<string>()
  /** The tile each pending review was drawn in, so its bar lands on it. */
  #reviewTiles = new Map<PendingReview, HTMLElement>()
  #selfAnswer: Promise<Answer> | undefined = undefined
  /** The ledger is read once per card; a re-render after an action redraws
   *  the showcase without asking the origin again. */
  #ledger: Promise<LedgerSite[]> | undefined = undefined
  #ledgerAt = 0
  #showcaseRefresh: ((ledger: Promise<LedgerSite[]>) => void) | null = null
  /** The showcase's Files sheet, while the page is a showcase; null on the choosing page, where Files stays in the flow. */
  #showFiles: ((on: boolean) => void) | null = null
  /** A re-render after an action keeps the keeper where they were. */
  #manageOpen = false
  #curationOpen = false
  #refreshOnReturn = (): void => {
    if (!this.isConnected || document.visibilityState === 'hidden') return
    for (const zone of new Set([...(this.#galleryPins ?? []), ...this.#gallerySearchZones])) {
      this.#galleryOffers.delete(zone)
      this.#galleryCreations.delete(zone)
      this.#queueGalleryZone(zone)
    }
    this.#galleryRefresh?.()
    // A tab left open reads what is published again on return, at most every
    // half minute, so a hive published meanwhile takes its place.
    if (this.#showcaseRefresh && Date.now() - this.#ledgerAt > 30_000) {
      this.#ledgerAt = Date.now()
      this.#ledger = readLedger()
      this.#showcaseRefresh(this.#ledger)
    }
  }

  connectedCallback(): void {
    window.addEventListener('focus', this.#refreshOnReturn)
    document.addEventListener('visibilitychange', this.#refreshOnReturn)
    void this.#render()
    void this.#listenNativeReview()
  }

  disconnectedCallback(): void {
    window.removeEventListener('focus', this.#refreshOnReturn)
    document.removeEventListener('visibilitychange', this.#refreshOnReturn)
    this.#nativeUnlisten?.()
    this.#nativeUnlisten = null
    // The front page goes with the console it stands for; a console only moved keeps it.
    queueMicrotask(() => { if (!this.isConnected) dropEarlyFront() })
  }

  async #listenNativeReview(): Promise<void> {
    const bridge = (window as unknown as { __TAURI__?: NativeReviewBridge }).__TAURI__
    if (!bridge?.core?.invoke || !bridge.event?.listen) return
    const receive = async (): Promise<void> => {
      const review = await bridge.core!.invoke<NativeReview | null>('take_offering_review').catch(() => null)
      if (!review || !this.isConnected) return
      const query = 'select' in review
        ? new URLSearchParams({ select: JSON.stringify(review.select), source: review.source })
        : new URLSearchParams({ add: review.add, publisher: review.publisher, lineage: review.lineage })
      if ('add' in review && review.source) query.set('source', review.source)
      await this.#takeHandoff(query, false)
    }
    const unlisten = await bridge.event.listen('hypercomb:offering-review', () => { void receive() }).catch(() => null)
    if (!unlisten) return
    if (!this.isConnected) { unlisten(); return }
    this.#nativeUnlisten = unlisten
    await receive()
  }

  #say(message: string, tone: 'neutral' | 'good' | 'bad' = 'neutral'): void {
    const status = this.#root.querySelector('.status')
    if (!status) return
    status.textContent = message
    status.setAttribute('data-tone', tone)
  }

  /** THE INVITE, HELD (device-invite.ts): opening the link spends nothing; the Allow tap is the owner's
   *  word that this browser may publish for them. Null when the page was not opened with one. */
  #inviteCard(): HTMLElement | null {
    const parts = heldInvite()
    if (!parts) return null
    const card = document.createElement('section')
    card.className = 'invite-card'
    card.setAttribute('role', 'region')
    card.setAttribute('aria-label', sayInLanguage('host-panel.invitation-to-publish', 'Invitation to publish'))
    const words = document.createElement('p')
    words.textContent = sayInLanguage('host-panel.invited-to-publish',
      'This browser is invited to publish for {anchor}… on {host}. '
        + 'Allow makes a key for this browser and adds it to that list. The key never leaves this browser.',
      { anchor: parts.anchor.slice(0, 8), host: parts.host })
    const note = document.createElement('p')
    note.className = 'invite-note'
    note.setAttribute('role', 'status')
    const actions = document.createElement('div')
    actions.className = 'invite-actions'
    const allow = document.createElement('button')
    allow.type = 'button'
    allow.className = 'invite-allow'
    allow.textContent = sayInLanguage('host-panel.allow', 'Allow')
    const later = document.createElement('button')
    later.type = 'button'
    later.className = 'invite-later'
    later.textContent = sayInLanguage('host-panel.not-now', 'Not now')
    later.addEventListener('click', () => { dropInvite(); card.remove() })
    allow.addEventListener('click', () => {
      allow.disabled = true
      later.disabled = true
      note.textContent = sayInLanguage('host-panel.adding-this-browser-to-the-list', 'Adding this browser to the list…')
      void allowInvite(parts).then(result => {
        if (!result.ok) { note.textContent = result.reason; allow.disabled = false; later.disabled = false; return }
        note.textContent = sayInLanguage('host-panel.this-browser-publishes-for-you',
          'This browser publishes for you now. Turn on Manage and tap a tile in your row to go live.')
        // Drawn again so the page asks the new key who it publishes for.
        setTimeout(() => { void this.#render() }, 1200)
      })
    })
    actions.append(allow, later)
    card.append(words, actions, note)
    return card
  }

  async #render(): Promise<void> {
    // An invite in the address is taken out of it at once and held, unspent.
    captureDeviceInvite(location, history)
    // A MANAGED SITE DOOR (manage-record.ts) is not a host's front door: on the
    // first visit it installs the host's package and goes straight to the card.
    const managed = manageRecord()
    if (managed) {
      dropEarlyFront()
      // THE PAGE'S OWN KEY (managed-key.ts): the invite this page was opened
      // with, or the one line that gets one, in a corner of its own — it stays
      // when this card gives the page to the package's surfaces.
      void showManagedKey(managed)
      // Warm takes both: bees on disk (a visitor's look writes the stamp from a
      // hive that lived only in memory) AND a package stamped as installed (an
      // install that stopped partway leaves bees and no stamp — only a finished
      // one stamps). Anything less is cold, and setup offers Install again.
      // Warm: the package's surfaces take the page after the first pulse (main.ts).
      if (!installedPackageSig() || !(await beesOnDisk())) this.#renderManageSetup(managed)
      else {
        this.#root.replaceChildren()
        void this.#followDebugger(managed)
      }
      return
    }
    // The front door is read once per card, not once per render: adding a
    // domain must not re-ask the origin for a file that cannot have changed.
    // The welcome and the followed domains are asked together. The selection
    // list does not hold the tiles back: it only adds the waiting note.
    const token = ++this.#renderSeq
    const welcomePromise = this.#welcome === undefined ? readWelcome() : Promise.resolve(this.#welcome)
    const zonesPromise = listHostZones()
    const pendingPromise = listPendingSelections().catch(() => [] as PendingSelection[])
    const [welcome, zonesAll] = await Promise.all([welcomePromise, zonesPromise])
    if (token !== this.#renderSeq || !this.isConnected) return
    this.#welcome = welcome
    // Named as the zone it is — `localhost:4270` on a machine, the hostname
    // everywhere else — so the title and the box below it agree.
    const door: FrontDoor = frontDoorOf(this.#welcome, this.#self || location.hostname, location.origin)
    if (token !== this.#renderSeq || !this.isConnected) return
    // The tab is named for the place, not for the shell that drew it.
    document.title = door.title
    const zones = zonesAll.filter(zone => zone !== this.#self)
    this.#root.replaceChildren()

    const style = document.createElement('style')
    style.textContent = STYLE + SHOWCASE_STYLE

    const card = document.createElement('div')
    card.className = 'card'
    const panel = document.createElement('div')
    panel.className = 'panel'

    // Choosing tiles for a hive elsewhere is a task, not a visit: it keeps the
    // gallery and its return bar. Everyone else is shown the place.
    const home = returnHome()
    const selecting = !!home && (home.protocol === 'hypercomb:' || home.origin !== location.origin)
    let waitingAnchor: HTMLElement | null = null
    const manageBody = document.createElement('div')
    manageBody.className = 'manage-body'
    const filesSection = this.#filesOpener(zones)
    this.#showFiles = null
    if (selecting) {
      dropEarlyFront()
      this.#showcaseRefresh = null
      const [identity, ...doorLinks] = this.#frontDoor(door)
      panel.append(identity, ...doorLinks)
      if (this.#reviews?.length) panel.append(this.#reviewSection(this.#reviews))
      panel.append(this.#gallery(rootZones([this.#self, ...zones])))
    } else {
      // THE ROOT IS A SHOWCASE (jwize 2026-10-24): a small brand row, the search,
      // and only what this domain's owners signed as its showcase — never their
      // connections; the doors to everything else at the foot.
      card.classList.add('showcase-page')
      if (!this.#ledger) { this.#ledger = readLedger(); this.#ledgerAt = Date.now() }
      const { hero, bands, refresh, showFiles } = showcase({
        self: this.#self || location.host,
        title: door.title,
        tagline: door.tagline,
        presentation: door.presentation,
        swarm: door.swarm,
        sources: zones,
        ledger: this.#ledger,
        // A followed domain's offerings name routes anywhere, and reading one would send this
        // browser to places nobody chose: only this domain's own pool is read for them; a peer
        // is read by its ledger and by the creations it holds itself.
        readShared: zone => Promise.all([zone === (this.#self || location.host) ? readOfferings(zone).catch(() => []) : Promise.resolve([]),
          readPublicCreations(zone).catch(() => [])]).then(([offers, creations]) => ({ offers, creations })),
        readOwners: readZoneOwners,
        readLedgerAt,
        // What is said about an item: its details pool, read where its owners' index and its own site are.
        readDetails,
        readMeeting,
        // The hive beside this page signs when there is one; else this browser's own key, when it took its
        // owner's invite (device-owner.ts) — a phone, where no hive runs.
        // It signs where this domain's visitors read the index (device-owner.ts indexHomeFor): the ledger names
        // the domain's sites and the zone roots that take its writes.
        owner: eitherOwner(ownerBridge(), deviceOwner(this.#self || location.host, {
          sites: async () => (await (this.#ledger ?? readLedger())).flatMap(site => site.hosts),
        })),
        readCommunity: readCommunityTiles,
        keepCommunity: keepCommunityTiles,
        onManage: on => { manage.hidden = !on },
        // EVERYTHING ON THE HOME PAGE IS A TILE (jwize 2026-10-25): the doors this
        // domain staged are tiles in its row, not panels. The platform's own doors
        // are staged by hypercomb.com and nowhere else (jwize 2026-11-04, 2026-11-12):
        // a hive of your own is vanilla, with one phantom hexagon where its first
        // creation will go while its row is empty.
        links: door.links,
        phantom: door.phantom,
        // The platform's links this host did not stage are buttons at the right of the header (jwize 2026-11-12).
        headerLinks: door.footer,
        follow: raw => this.#follow(raw),
        unfollow: zone => removeHostZone(zone),
        readPeerLedger,
        onOpenHead: (head, zone) => { this.#openBranch(head, zone) },
        files: filesSection,
      })
      this.#showcaseRefresh = refresh
      this.#showFiles = showFiles
      panel.append(hero)
      const invite = this.#inviteCard()
      if (invite) panel.append(invite)
      if (this.#reviews?.length) panel.append(this.#reviewSection(this.#reviews))
      else waitingAnchor = bands
      panel.append(bands)
      // What this door carries and from where — the gallery that turns a
      // domain's offerings on here — waits with the rest of the keeping.
      const curation = document.createElement('details')
      curation.className = 'technical'
      const curationSummary = document.createElement('summary')
      curationSummary.textContent = sayInLanguage('host-panel.creations-and-sources', 'Creations and sources')
      curation.append(curationSummary)
      const fill = (): void => {
        if (curation.childElementCount > 1) return
        curation.append(this.#gallery(rootZones([this.#self, ...zones])))
      }
      curation.addEventListener('toggle', () => {
        this.#curationOpen = curation.open
        if (curation.open) fill()
      })
      if (this.#curationOpen) { curation.open = true; fill() }
      manageBody.append(curation)
    }
    // MANAGEMENT IS HERE, NOT IN THE WAY (jwize 2026-10-07): packages, revisions
    // and deployments wait behind one line at the foot of the welcome.
    const manage = document.createElement('details')
    manage.className = 'manage'
    // The page is the brand and the tiles; the setup waits until Manage is turned on.
    manage.hidden = true
    manage.open = this.#manageOpen
    manage.addEventListener('toggle', () => { this.#manageOpen = manage.open })
    const manageSummary = document.createElement('summary')
    const manageNote = document.createElement('small')
    manageNote.textContent = selecting
      ? sayInLanguage('host-panel.packages-revisions-and-deployments', 'packages, revisions and deployments')
      : sayInLanguage('host-panel.creations-sources-packages-and-deployments', 'creations, sources, packages and deployments')
    manageSummary.append(document.createTextNode(sayInLanguage('host-panel.manage-this-hive', 'Manage this hive')), manageNote)
    manage.append(manageSummary, manageBody)
    panel.append(filesSection)
    manageBody.append(this.#packages(zones))
    const technical = document.createElement('details')
    technical.className = 'technical'
    const summary = document.createElement('summary')
    summary.textContent = sayInLanguage('host-panel.deployment-tiles-and-revisions', 'Deployment tiles and revisions')
    technical.append(summary)
    technical.addEventListener('toggle', () => {
      if (!technical.open || technical.childElementCount > 1) return
      const contents = document.createElement('div')
      contents.className = 'deployments'
      contents.textContent = sayInLanguage('host-panel.reading-local-deployments', 'Reading local deployments…')
      technical.append(contents)
      void this.#fillDeploymentDetails(contents)
    })
    manageBody.append(technical)
    panel.append(manage)
    // Choosing tiles keeps the old footer; the page's doors are tiles in its list.
    if (selecting && door.footer.length > 0) panel.append(this.#footer(door.footer))

    card.append(panel)
    this.#root.append(style, card)
    void pendingPromise.then(rows => {
      if (token !== this.#renderSeq || !this.isConnected) return
      this.#pending = rows
      if (!waitingAnchor?.isConnected) return
      const waiting = new Map<string, number>()
      for (const row of rows) if (row.selected !== false) waiting.set(row.source, (waiting.get(row.source) ?? 0) + 1)
      if (waiting.size) waitingAnchor.before(this.#waitingNote(waiting))
    })
    if (!this.#handoffAttempted && ['add', 'select'].some(key => new URLSearchParams(location.search).has(key))) {
      this.#handoffAttempted = true
      void this.#takeHandoff()
    }
  }

  /** Follow a domain from the page: it must answer the way a Hypercomb host
   *  does — across origins, since a host exists to be read from — and then it is
   *  kept in this browser's community. Typed by the person, so no further
   *  confirm; the check is never skipped. */
  async #follow(raw: string): Promise<{ ok: true; zone: string } | { ok: false; reason: string }> {
    const zone = hostZone(raw)
    const self = this.#self || location.hostname
    const typed = String(raw).trim()
    if (!zone) return { ok: false, reason: typed
      ? sayInLanguage('host-panel.typed-is-not-a-domain', '{typed} is not a domain.', { typed })
      : sayInLanguage('host-panel.that-is-not-a-domain', 'That is not a domain.') }
    if (zone === self || zone.endsWith(`.${self}`)) {
      return { ok: false, reason: sayInLanguage('host-panel.that-is-this-domain', 'That is this domain.') }
    }
    // A host answers one of three ways, across origins — /pin with a signature, a ledger, or a
    // package manifest — and says so with a good status and the right shape. Anything that merely
    // allows cross-origin reads is not a host.
    const origin = doorOrigin(zone)
    const answers = (path: string, accept: (body: string, type: string) => boolean, method = 'GET'): Promise<boolean> =>
      fetch(`${origin}${path}`, { method, cache: 'no-store', signal: AbortSignal.timeout(8_000) })
        .then(async response => response.ok && accept(method === 'HEAD' ? '' : await response.text(), response.headers.get('content-type') ?? ''))
        .catch(() => false)
    const json = (body: string, type: string): boolean => type.toLowerCase().includes('json') && /^\s*[{[]/.test(body)
    const host = (await Promise.all([
      answers('/pin', body => /^[0-9a-f]{64}\s*$/i.test(body)),
      answers('/publications.json', json),
      answers('/content/manifest.json', (_body, type) => type.toLowerCase().includes('json'), 'HEAD'),
    ])).some(Boolean)
    if (!host) return { ok: false, reason: sayInLanguage('host-panel.did-not-answer-like-a-hypercomb-host',
      '{zone} did not answer like a Hypercomb host.', { zone }) }
    const added = await addHostZone(zone)
    return added ? { ok: true, zone: added }
      : { ok: false, reason: sayInLanguage('host-panel.could-not-be-kept-here', 'It could not be kept here.') }
  }

  #frontDoor(door: FrontDoor): HTMLElement[] {
    const parts: HTMLElement[] = []

    const brand = document.createElement('div')
    brand.className = 'brand'
    brand.append(mark())
    const title = document.createElement('h1')
    title.textContent = door.title
    brand.append(title)
    const tagline = document.createElement('p')
    tagline.textContent = door.tagline
    brand.append(tagline)
    parts.push(brand)

    if (door.links.length > 0) {
      const links = document.createElement('section')
      const row = document.createElement('div')
      row.className = 'chips wide'
      // The first link leads: it is the one thing this origin most wants read.
      door.links.forEach((link, index) => row.append(this.#linkChip(link, index === 0)))
      links.append(row)
      parts.push(links)
    }

    return parts
  }

  /** Selections made on another domain, one review button per source. */
  #waitingNote(waiting: Map<string, number>): HTMLElement {
    const note = document.createElement('div')
    note.className = 'selection-return waiting-note'
    const total = [...waiting.values()].reduce((sum, count) => sum + count, 0)
    const text = document.createElement('span')
    text.textContent = total === 1
      ? sayInLanguage('host-panel.selected-tiles-wait.one', '{count} selected tile waits to be turned on here', { count: '1' })
      : sayInLanguage('host-panel.selected-tiles-wait.other', '{count} selected tiles wait to be turned on here',
        { count: String(total) })
    note.append(text)
    for (const [source, count] of waiting) {
      const review = document.createElement('button')
      review.type = 'button'
      review.textContent = sayInLanguage('host-panel.review-from', 'Review {count} from {source}', { count: String(count), source })
      review.addEventListener('click', () => { void this.#openPending(source) })
      note.append(review)
    }
    return note
  }

  #reviewSection(reviews: PendingReview[]): HTMLElement {
    this.#reviewTiles.clear()
    const section = document.createElement('section')
    section.className = 'review'
    const heading = document.createElement('h2')
    heading.textContent = reviews.length === 1
      ? sayInLanguage('host-panel.review-selected-revisions.one', 'Review {count} selected revision from {source}',
        { count: '1', source: this.#reviewSource })
      : sayInLanguage('host-panel.review-selected-revisions.other', 'Review {count} selected revisions from {source}',
        { count: String(reviews.length), source: this.#reviewSource })
    section.append(heading)
    const available = reviews.filter(review => review.offer && (review.alreadyOn
      || 'kind' in review.selection || review.localRoute))
    for (const review of reviews) {
      const tile = document.createElement('article')
      tile.className = 'pending-tile'
      const title = document.createElement('h3')
      title.textContent = review.offer?.title ?? ('kind' in review.selection
        ? review.selection.key : new URL(review.selection.route).host)
      const revision = document.createElement('p')
      revision.className = 'pending-revision'
      revision.textContent = review.heldHead && review.heldHead !== review.selection.head
        ? `${review.heldHead.slice(0, 12)}… → ${review.selection.head.slice(0, 12)}…`
        : review.alreadyOn ? sayInLanguage('host-panel.revision-already-on-here', 'This revision is already on here.')
          : sayInLanguage('host-panel.selected-head', 'Selected head {head}…', { head: review.selection.head.slice(0, 12) })
      const proof = document.createElement('details')
      proof.className = 'pending-proof'
      const proofTitle = document.createElement('summary')
      proofTitle.textContent = sayInLanguage('host-panel.signed-details', 'Signed details')
      const provenance = document.createElement('code')
      provenance.textContent = [
        sayInLanguage('host-panel.provenance-publisher', 'Publisher {publisher}', { publisher: review.selection.pubkey }),
        sayInLanguage('host-panel.provenance-head', 'Head {head}', { head: review.selection.head }),
        ...('kind' in review.selection ? [
          sayInLanguage('host-panel.provenance-meaning', 'Meaning {meaning}', { meaning: review.selection.meaning }),
          sayInLanguage('host-panel.provenance-location', 'Location {location}', { location: review.selection.location }),
        ] : [review.localRoute
          ? sayInLanguage('host-panel.provenance-local-route', 'Local route {route}', { route: review.localRoute })
          : sayInLanguage('host-panel.provenance-local-route-unavailable', 'Local route unavailable')]),
      ].join('\n')
      provenance.style.whiteSpace = 'pre-wrap'
      proof.append(proofTitle, provenance)
      const actions = document.createElement('div')
      actions.className = 'pending-actions'
      const visit = document.createElement('a')
      visit.href = 'kind' in review.selection
        ? new URL(`/${review.selection.head}`, publicCreationOrigin(review.selection.source)).href
        : visitHref(review.selection.route, review.selection.source)
      visit.target = '_blank'
      visit.rel = 'noopener'
      visit.textContent = sayInLanguage('host-panel.inspect-at-source', 'Inspect at source')
      const action = document.createElement('button')
      action.type = 'button'
      action.textContent = !review.offer ? sayInLanguage('host-panel.dismiss-changed-tile', 'Dismiss changed tile')
        : review.alreadyOn ? sayInLanguage('host-panel.already-on-clear-selection', 'Already on · clear selection')
          : sayInLanguage('host-panel.turn-on-here', 'Turn on here')
      action.disabled = !!review.offer && !review.alreadyOn
        && !('kind' in review.selection) && !review.localRoute
      action.addEventListener('click', () => { void this.#completePending(review, action) })
      actions.append(visit, action)
      tile.append(title, revision, proof, actions)
      this.#reviewTiles.set(review, tile)
      section.append(tile)
    }
    if (available.length > 1) {
      const actions = document.createElement('div')
      actions.className = 'review-actions'
      const all = document.createElement('button')
      all.type = 'button'
      all.textContent = sayInLanguage('host-panel.turn-on-all', 'Turn on all {count}', { count: String(available.length) })
      all.addEventListener('click', () => { void this.#completeAllPending(available, all) })
      actions.append(all)
      section.append(actions)
    }
    return section
  }

  async #openPending(source: string): Promise<void> {
    const selected = this.#pending.filter(row => row.source === source)
    if (!selected.length) return
    const [offers, creations, active, activeCreations] = await Promise.all([
      readOfferings(source).catch(() => []), readPublicCreations(source).catch(() => []),
      listActiveOfferings().catch(() => []), listActivePublicCreations().catch(() => []),
    ])
    this.#reviewSource = source
    this.#reviews = selected.map(selection => {
      if ('kind' in selection) {
        const offer = creations.find(row => row.pubkey === selection.pubkey
          && row.meaning === selection.meaning && row.key === selection.key
          && row.location === selection.location && row.head === selection.head) ?? null
        const live = activeCreations.find(row => row.pubkey === selection.pubkey
          && row.meaning === selection.meaning && row.key === selection.key)
        return { selection, offer, localRoute: '', heldHead: live?.head ?? null,
          alreadyOn: live?.head === selection.head }
      }
      const offer = offers.find(row => row.route === selection.route
        && row.pubkey === selection.pubkey && row.lineage === selection.lineage
        && row.head === selection.head) ?? null
      const live = active.find(row => row.pubkey === selection.pubkey && row.lineage === selection.lineage)
      return { selection, offer, localRoute: live?.localRoute ?? (offer ? localRouteFor(offer, this.#self) : ''),
        heldHead: live?.head ?? null, alreadyOn: live?.head === selection.head }
    })
    await this.#render()
    this.#root.querySelector('.review')?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
  }

  async #completePending(review: PendingReview, button: HTMLButtonElement): Promise<void> {
    if (this.#busy) return
    this.#busy = true
    button.disabled = true
    button.textContent = review.offer ? sayInLanguage('host-panel.verifying-revision', 'Verifying revision…')
      : sayInLanguage('host-panel.dismissing-changed-tile', 'Dismissing changed tile…')
    const ok = await this.#commitPending(review, true, this.#meterFor(review))
    if (!ok) {
      this.#busy = false
      button.disabled = false
      button.textContent = sayInLanguage('host-panel.try-again', 'Try again')
      this.#say(sayInLanguage('host-panel.selected-tile-could-not-be-verified',
        'The selected tile could not be verified or installed. It remains pending.'), 'bad')
      return
    }
    await this.#refreshPendingReview(review.selection.source)
    this.#busy = false
    this.#say(review.offer
      ? sayInLanguage('host-panel.title-is-on-in-this-hive', '{title} is on in this hive.', { title: review.offer.title })
      : sayInLanguage('host-panel.changed-selection-dismissed', 'Changed selection dismissed.'), 'good')
  }

  /** Every action re-reads the signed current head before holding its closure. */
  async #commitPending(review: PendingReview, dismissChanged: boolean,
    onProgress?: (progress: ReplicationProgress) => void): Promise<boolean> {
    if (!review.offer) return dismissChanged
      && await clearPendingSelection(review.selection).catch(() => false)
    let ok = review.alreadyOn
    if (!ok && review.offer && 'kind' in review.selection) {
      const selected = review.selection
      const offered = await readPublicCreations(selected.source).catch(() => [])
      const current = offered.find(row => row.pubkey === selected.pubkey
        && row.meaning === selected.meaning && row.key === selected.key
        && row.location === selected.location && row.head === selected.head)
      ok = !!current && await addPublicCreation(current).catch(() => false)
    } else if (!ok && review.offer && !('kind' in review.selection) && review.localRoute) {
      const selected = review.selection
      const offered = await readOfferings(selected.source).catch(() => [])
      const current = offered.find(row => row.route === selected.route
        && row.pubkey === selected.pubkey && row.lineage === selected.lineage
        && row.head === selected.head)
      ok = !!current && await addOffering(current, review.localRoute, selected.source, onProgress).catch(() => false)
    }
    return ok && await clearPendingSelection(review.selection).catch(() => false)
  }

  async #refreshPendingReview(source: string): Promise<void> {
    this.#pending = await listPendingSelections()
    const remains = this.#pending.some(row => row.source === source)
    if (remains) await this.#openPending(source)
    else { this.#reviews = null; this.#reviewSource = ''; await this.#render() }
  }

  async #completeAllPending(reviews: PendingReview[], button: HTMLButtonElement): Promise<void> {
    if (this.#busy) return
    this.#busy = true
    button.disabled = true
    let completed = 0
    for (const [index, review] of reviews.entries()) {
      button.textContent = sayInLanguage('host-panel.verifying-of-total', 'Verifying {index} of {total}…',
        { index: String(index + 1), total: String(reviews.length) })
      if (await this.#commitPending(review, false, this.#meterFor(review))) completed++
    }
    await this.#refreshPendingReview(reviews[0]!.selection.source)
    this.#busy = false
    this.#say(completed === reviews.length
      ? sayInLanguage('host-panel.selected-revisions-are-on', '{count} selected revisions are on in this hive.',
        { count: String(completed) })
      : sayInLanguage('host-panel.some-revisions-are-on', '{count} of {total} revisions are on. The others remain selected for review.',
        { count: String(completed), total: String(reviews.length) }),
    completed === reviews.length ? 'good' : 'bad')
  }

  /** A bar on the review's own tile, fed by the closure walk. Only an offering
   *  carries a closure; a text theme is two files and needs none. */
  #meterFor(review: PendingReview): ((progress: ReplicationProgress) => void) | undefined {
    const tile = this.#reviewTiles.get(review)
    if (!tile || !review.offer || review.alreadyOn || 'kind' in review.selection) return undefined
    tile.querySelector('.replication')?.remove()
    const meter = replicationMeter(sayInLanguage('host-panel.replicating-name', 'Replicating {name}', { name: review.offer.title }))
    tile.append(meter.element)
    return ({ done, total }) => meter.paint(done, total)
  }

  #linkChip(link: WelcomeLink, lead: boolean): HTMLElement {
    const anchor = document.createElement('a')
    anchor.className = lead ? 'chip lead' : 'chip'
    anchor.href = link.href
    const label = document.createElement('b')
    label.textContent = link.label
    // Somewhere else on the web opens in its own tab and says so; somewhere on
    // this origin is this site still, and replaces the page it was clicked from.
    if (anchor.origin !== location.origin) {
      anchor.target = '_blank'
      anchor.rel = 'noopener'
      const out = document.createElement('i')
      out.setAttribute('aria-hidden', 'true')
      out.textContent = '↗'
      label.append(out)
    }
    anchor.append(label)
    if (link.note) {
      const note = document.createElement('span')
      note.textContent = link.note
      anchor.append(note)
    }
    return anchor
  }

  #pinsFor(zones: string[]): Set<string> {
    if (!this.#galleryPins) {
      let saved: unknown = null
      try { saved = JSON.parse(localStorage.getItem('hypercomb:gallery:pins') ?? 'null') } catch { /* private storage */ }
      const initial = Array.isArray(saved) ? saved : [this.#self, zones.find(zone => zone !== this.#self)]
      this.#galleryPins = new Set(initial.filter((zone): zone is string => typeof zone === 'string' && zones.includes(zone)))
    }
    for (const zone of this.#galleryPins) if (!zones.includes(zone)) this.#galleryPins.delete(zone)
    return this.#galleryPins
  }

  #savePins(): void {
    try { localStorage.setItem('hypercomb:gallery:pins', JSON.stringify([...this.#galleryPins ?? []])) }
    catch { /* the selection still works for this visit */ }
  }

  #queueGalleryZone(zone: string): void {
    if ((this.#galleryOffers.has(zone) && this.#galleryCreations.has(zone)) || this.#galleryPending.has(zone)) return
    this.#galleryPending.add(zone)
    this.#galleryQueue.push(zone)
    this.#drainGalleryQueue()
  }

  #drainGalleryQueue(): void {
    while (this.#galleryReaders < 3 && this.#galleryQueue.length) {
      const zone = this.#galleryQueue.shift()!
      if (!this.#galleryPins?.has(zone) && !this.#gallerySearchZones.has(zone)) {
        this.#galleryPending.delete(zone)
        continue
      }
      this.#galleryReaders++
      void Promise.all([readOfferings(zone).catch(() => []), readPublicCreations(zone).catch(() => [])]).then(([offers, creations]) => {
        this.#galleryOffers.set(zone, offers)
        this.#galleryCreations.set(zone, creations)
        this.#galleryPending.delete(zone)
        this.#galleryReaders--
        this.#galleryRefresh?.()
        this.#drainGalleryQueue()
      })
    }
  }

  #gallery(zones: string[]): HTMLElement {
    const home = returnHome()
    const selecting = !!home && (home.protocol === 'hypercomb:' || home.origin !== location.origin)
    // A visitor sees this domain's own offers. Their choices remain in the
    // URL until they return home; nothing is installed on the visited host.
    const pins = selecting ? (this.#galleryPins = new Set([this.#self])) : this.#pinsFor(zones)
    const choices = new Map<string, RemoteChoice>()
    if (selecting) {
      try {
        const raw = JSON.parse(new URLSearchParams(location.search).get('select') ?? '[]') as unknown
        if (Array.isArray(raw)) for (const value of raw.slice(0, 24)) {
          if (!value || typeof value !== 'object') continue
          const choice = value as Partial<RemoteSiteChoice & RemoteCreationChoice>
          if (typeof choice.publisher !== 'string' || typeof choice.head !== 'string') continue
          if (choice.kind === 'creation') {
            if (typeof choice.meaning !== 'string' || typeof choice.key !== 'string'
              || typeof choice.location !== 'string') continue
          } else if (typeof choice.add !== 'string' || typeof choice.lineage !== 'string') continue
          choices.set(choiceKey(choice as RemoteChoice), choice as RemoteChoice)
        }
      } catch { /* malformed URL choices are ignored */ }
    }
    const section = document.createElement('section')
    const returnBar = document.createElement('div')
    returnBar.className = 'selection-return'
    const returnNote = document.createElement('span')
    const returnLink = document.createElement('a')
    returnLink.textContent = sayInLanguage('host-panel.return-to-my-hive', 'Return to my hive')
    returnBar.append(returnNote, returnLink)
    const saveChoices = (): void => {
      const query = new URLSearchParams(location.search)
      if (choices.size) query.set('select', JSON.stringify([...choices.values()]))
      else query.delete('select')
      history.replaceState(history.state, '', `${location.pathname}?${query}${location.hash}`)
    }
    const toggleChoice = (offer: Offering): void => {
      const key = `site:${offer.pubkey}:${offer.lineage}`
      if (choices.has(key)) choices.delete(key)
      else if (choices.size < 24) choices.set(key, {
        add: offer.route, publisher: offer.pubkey, lineage: offer.lineage, head: offer.head,
      })
      saveChoices()
      paint()
    }
    const toggleCreationChoice = (creation: PublicCreation): void => {
      const key = `creation:${creation.pubkey}:${creation.meaning}:${creation.key}`
      if (choices.has(key)) choices.delete(key)
      else if (choices.size < 24) choices.set(key, { kind: 'creation', publisher: creation.pubkey,
        meaning: creation.meaning, key: creation.key, location: creation.location, head: creation.head })
      saveChoices()
      paint()
    }
    const search = document.createElement('input')
    search.className = 'gallery-search'
    search.type = 'search'
    search.placeholder = sayInLanguage('host-panel.search-creations-or-a-domain', 'Search creations or a domain · hypercomb.com camel')
    search.setAttribute('aria-label', sayInLanguage('host-panel.search-domains-and-creations', 'Search domains and creations'))
    search.addEventListener('input', () => { limit = 36; paint() })
    const sources = document.createElement('details')
    sources.className = 'source-filter'
    const sourcesSummary = document.createElement('summary')
    const sourcesName = document.createElement('span')
    sourcesName.textContent = sayInLanguage('host-panel.sources', 'Sources')
    const sourcesCount = document.createElement('small')
    sourcesSummary.append(sourcesName, sourcesCount)
    sources.append(sourcesSummary)
    const sourceSearch = document.createElement('input')
    sourceSearch.className = 'source-search'
    sourceSearch.type = 'search'
    sourceSearch.placeholder = sayInLanguage('host-panel.find-a-domain-to-show-or-remove', 'Find a domain to show or remove')
    sourceSearch.setAttribute('aria-label', sayInLanguage('host-panel.find-an-added-domain', 'Find an added domain'))
    sourceSearch.addEventListener('input', () => paint())
    const pinnedRows = document.createElement('div')
    pinnedRows.className = 'domain-list'
    const foundRows = document.createElement('div')
    foundRows.className = 'domain-list'
    const sourceNote = document.createElement('p')
    sourceNote.className = 'source-note'
    const count = document.createElement('p')
    count.className = 'gallery-count'
    const sectionsHost = document.createElement('div')
    sectionsHost.className = 'domain-sections'
    const more = document.createElement('button')
    more.className = 'gallery-more'
    more.type = 'button'
    more.textContent = sayInLanguage('host-panel.show-more-creations', 'Show more creations')
    more.addEventListener('click', () => { limit += 36; paint() })
    let limit = 36
    let adoptions: Adoption[] = []
    let active: ActiveOffering[] = []
    let activeCreations: ActivePublicCreation[] = []
    const remembered = new Set<string>()

    const previousByIdentity = (): Map<string, Adoption> => {
      const previous = new Map<string, Adoption>()
      for (const row of adoptions) {
        const key = `${row.pubkey}:${row.lineage}`
        if (!previous.has(key)) previous.set(key, row)
      }
      return previous
    }

    const activeByIdentity = (): Map<string, ActiveOffering> => {
      const enabled = new Map<string, ActiveOffering>()
      for (const row of active) {
        const key = `${row.pubkey}:${row.lineage}`
        if (!enabled.has(key)) enabled.set(key, row)
      }
      return enabled
    }

    const domainRow = (zone: string, selected: boolean): HTMLElement => {
      const row = document.createElement('div')
      row.className = 'domain-row'
      row.dataset['pinned'] = String(selected)
      const label = document.createElement('a')
      label.className = 'domain-link'
      label.textContent = zone
      label.href = domainVisitHref(zone, this.#self)
      label.target = '_blank'
      label.rel = 'noopener'
      label.setAttribute('aria-label', sayInLanguage('host-panel.visit-zone-to-select-tiles', 'Visit {zone} to select tiles for this hive', { zone }))
      const offers = this.#galleryOffers.get(zone)
      const creations = this.#galleryCreations.get(zone)
      const pending = this.#pending.filter(row => row.source === zone).length
      const info = document.createElement(pending ? 'button' : 'span')
      const offered = offers && creations ? offers.length + creations.length : 0
      info.textContent = pending ? sayInLanguage('host-panel.count-selected', '{count} selected', { count: String(pending) })
        : !offers && this.#galleryPending.has(zone) ? sayInLanguage('host-panel.reading', 'Reading…')
        : offers && creations ? (offered === 1
          ? sayInLanguage('host-panel.creations-count.one', '{count} creation', { count: '1' })
          : sayInLanguage('host-panel.creations-count.other', '{count} creations', { count: String(offered) })) : ''
      if (pending) {
        info.className = 'update-mark'
        info.setAttribute('type', 'button')
        info.setAttribute('aria-label', sayInLanguage('host-panel.review-selected-tiles-from', 'Review {count} selected tiles from {zone}',
          { count: String(pending), zone }))
        info.addEventListener('click', () => { void this.#openPending(zone) })
      }
      const pin = document.createElement('button')
      pin.type = 'button'
      pin.textContent = selected ? sayInLanguage('host-panel.unpin', 'Unpin') : sayInLanguage('host-panel.pin', 'Pin')
      pin.setAttribute('aria-label', selected ? sayInLanguage('host-panel.unpin-zone', 'Unpin {zone}', { zone })
        : sayInLanguage('host-panel.pin-zone', 'Pin {zone}', { zone }))
      pin.addEventListener('click', () => {
        if (selected) pins.delete(zone)
        else { pins.add(zone); this.#queueGalleryZone(zone) }
        this.#savePins()
        paint()
      })
      row.append(label, info, pin)
      if (zone !== this.#self) {
        const remove = document.createElement('button')
        remove.type = 'button'
        remove.className = 'source-remove'
        remove.textContent = sayInLanguage('host-panel.remove', 'Remove')
        remove.setAttribute('aria-label', sayInLanguage('host-panel.remove-zone-from-added-domains', 'Remove {zone} from added domains', { zone }))
        remove.addEventListener('click', () => { void this.#remove(zone) })
        row.append(remove)
      }
      return row
    }

    const paint = (): void => {
      if (selecting && home) {
        const chosen = String(choices.size)
        returnNote.textContent = home.protocol === 'hypercomb:'
          ? (choices.size === 1
            ? sayInLanguage('host-panel.tiles-selected-for-my-local-hive.one', '{count} tile selected for my local hive', { count: chosen })
            : sayInLanguage('host-panel.tiles-selected-for-my-local-hive.other', '{count} tiles selected for my local hive', { count: chosen }))
          : (choices.size === 1
            ? sayInLanguage('host-panel.tiles-selected-for-host.one', '{count} tile selected for {host}', { count: chosen, host: home.host })
            : sayInLanguage('host-panel.tiles-selected-for-host.other', '{count} tiles selected for {host}', { count: chosen, host: home.host }))
        returnLink.href = returnHref(home, this.#self, [...choices.values()])
        returnLink.setAttribute('aria-label', sayInLanguage('host-panel.return-to-my-hive-with-selected-tiles',
          'Return to my hive with {count} selected tiles', { count: chosen }))
      }
      const terms = searchTerms(search.value)
      const previous = previousByIdentity()
      const enabled = activeByIdentity()
      const sourceTerm = sourceSearch.value.toLowerCase().trim()
      const matchingSources = zones.filter(zone => zone.includes(sourceTerm))
      pinnedRows.replaceChildren(...[...pins].filter(zone => zone.includes(sourceTerm))
        .map(zone => domainRow(zone, true)))
      const candidates = matchingSources.filter(zone => !pins.has(zone))
      foundRows.replaceChildren(...candidates.slice(0, 3).map(zone => domainRow(zone, false)))
      sourceNote.textContent = candidates.length > 3
        ? sayInLanguage('host-panel.more-domains-keep-typing', '{count} more domains · keep typing to narrow the list',
          { count: String(candidates.length - 3) }) : ''
      sourcesCount.textContent = sayInLanguage('host-panel.count-shown', '{count} shown', { count: String(pins.size) })
      const domainTerms = terms.filter(term => zones.some(zone => zone.includes(term)))
      this.#gallerySearchZones = new Set(domainTerms.length
        ? zones.filter(zone => domainTerms.every(term => zone.includes(term))).slice(0, 12) : [])
      for (const zone of this.#gallerySearchZones) this.#queueGalleryZone(zone)
      const visibleZones = new Set([...pins, ...this.#gallerySearchZones])
      const activeByCreation = new Map(activeCreations.map(row =>
        [`${row.pubkey}:${row.meaning}:${row.key}`, row.head]))
      // ONE SECTION PER DOMAIN, this door's own first (jwize 2026-10-07: "each
      // host tile section should be separated by the domain"). A creation two
      // domains both offer is shown under each: each domain is its own place.
      const order = [...new Set([this.#self, ...pins, ...this.#gallerySearchZones].filter(Boolean))]
        .filter(zone => zone === this.#self || visibleZones.has(zone))
      let shown = 0
      let total = 0
      const sectionsOut: HTMLElement[] = []
      for (const zone of order) {
        const own = zone === this.#self
        const groups = new Map<string, { offer: Offering; offers: Offering[]; sources: Set<string> }>()
        for (const offer of this.#galleryOffers.get(zone) ?? []) {
          const key = `${offer.pubkey}:${offer.lineage}`
          const found = groups.get(key)
          if (!found) { groups.set(key, { offer, offers: [offer], sources: new Set([zone]) }); continue }
          if (!found.offers.some(row => row.route === offer.route)) found.offers.push(offer)
          if (Number(offer.index['created_at']) > Number(found.offer.index['created_at'])) found.offer = offer
        }
        const sites = [...groups.values()].filter(({ offer, offers }) =>
          terms.every(term => [offer.title, offer.lineage, zone, ...offers.map(row => new URL(row.route).host)]
            .some(value => value.toLowerCase().includes(term))))
        const creations = (this.#galleryCreations.get(zone) ?? [])
          .filter((creation, index, all) => all.findIndex(row =>
            row.pubkey === creation.pubkey && row.location === creation.location) === index)
          .filter(creation => terms.every(term => [creation.title, creation.meaning, creation.key, creation.host, zone]
            .some(value => value.toLowerCase().includes(term))))
        // CHOSEN ELSEWHERE, WAITING HERE: a tile picked on another domain shows
        // grayed in this door's own section until it is turned on here.
        const waiting = own && !selecting ? this.#pending.filter(row => row.selected !== false
          && !('kind' in row ? creations.some(item => item.pubkey === row.pubkey && item.key === row.key)
            : sites.some(({ offer }) => offer.pubkey === row.pubkey && offer.lineage === row.lineage))
          && terms.every(term => ['kind' in row ? row.key : row.lineage, row.source]
            .some(value => value.toLowerCase().includes(term)))) : []
        total += sites.length + creations.length
        const room = Math.max(0, limit - shown)
        const siteCards = sites.slice(0, room).map(group => this.#offeringTile(group, previous, enabled, remembered,
          selecting ? { choices, toggleChoice } : null))
        const creationCards = creations.slice(0, Math.max(0, room - siteCards.length))
          .map(creation => this.#publicCreationTile({ creation, sources: new Set([zone]) }, activeByCreation, remembered,
            selecting ? { choices, toggleChoice: toggleCreationChoice } : null))
        shown += siteCards.length + creationCards.length
        sectionsOut.push(this.#domainSection(zone, own, [...siteCards, ...creationCards, ...waiting.map(row => this.#waitingTile(row))], {
          reading: this.#galleryPending.has(zone) && !this.#galleryOffers.has(zone),
          searching: terms.length > 0,
        }))
      }
      sectionsHost.replaceChildren(...sectionsOut)
      const across = { count: String(total), domains: String(order.length) }
      count.textContent = !total ? ''
        : order.length === 1
          ? (total === 1
            ? sayInLanguage('host-panel.creations-across-one-domain.one', '{count} creation across {domains} domain', across)
            : sayInLanguage('host-panel.creations-across-one-domain.other', '{count} creations across {domains} domain', across))
          : (total === 1
            ? sayInLanguage('host-panel.creations-across-domains.one', '{count} creation across {domains} domains', across)
            : sayInLanguage('host-panel.creations-across-domains.other', '{count} creations across {domains} domains', across))
      more.hidden = total <= limit
    }

    const form = document.createElement('form')
    form.className = 'source-form'
    const input = document.createElement('input')
    input.placeholder = sayInLanguage('host-panel.add-a-root-domain', 'Add a root domain')
    input.spellcheck = false
    input.autocapitalize = 'off'
    input.setAttribute('aria-label', sayInLanguage('host-panel.root-domain-to-add', 'Root domain to add'))
    const add = document.createElement('button')
    add.type = 'submit'
    add.textContent = sayInLanguage('host-panel.add-domain', 'Add domain')
    form.append(input, add)
    form.addEventListener('submit', event => { event.preventDefault(); void this.#add(input.value) })
    const status = document.createElement('p')
    status.className = 'status'
    sources.append(sourceSearch, pinnedRows, foundRows, sourceNote, form, status)
    const tools = document.createElement('div')
    tools.className = 'gallery-tools'
    if (selecting) {
      tools.append(search, count)
      section.append(returnBar, tools, sectionsHost, more)
    } else {
      tools.append(search, sources, count)
      section.append(tools, sectionsHost, more)
    }
    this.#galleryRefresh = () => { if (section.isConnected) paint() }
    paint()
    queueMicrotask(() => { for (const zone of pins) this.#queueGalleryZone(zone) })
    void listAdoptions().then(rows => { adoptions = rows; this.#galleryRefresh?.() }).catch(() => {})
    void listActiveOfferings().then(rows => { active = rows; this.#galleryRefresh?.() }).catch(() => {})
    void listActivePublicCreations().then(rows => { activeCreations = rows; this.#galleryRefresh?.() }).catch(() => {})
    return section
  }

  /** One domain's creations, under its own name. */
  #domainSection(zone: string, own: boolean, cards: HTMLElement[],
    state: { reading: boolean; searching: boolean }): HTMLElement {
    const section = document.createElement('section')
    section.className = own ? 'domain-section own' : 'domain-section'
    const head = document.createElement('header')
    head.className = 'domain-head'
    const kicker = document.createElement('span')
    kicker.className = 'lbl'
    kicker.textContent = own ? sayInLanguage('host-panel.on-this-domain', 'On this domain') : sayInLanguage('host-panel.from', 'From')
    const name = document.createElement('h2')
    name.textContent = zone
    head.append(kicker, name)
    if (!own) {
      const visit = document.createElement('a')
      visit.href = domainVisitHref(zone, this.#self)
      visit.target = '_blank'
      visit.rel = 'noopener'
      visit.textContent = sayInLanguage('host-panel.visit', 'Visit ↗')
      visit.setAttribute('aria-label', sayInLanguage('host-panel.visit-zone', 'Visit {zone}', { zone }))
      head.append(visit)
    }
    section.append(head)
    if (cards.length) {
      const grid = document.createElement('div')
      grid.className = 'offer-grid'
      grid.append(...cards)
      section.append(grid)
    } else {
      const note = document.createElement('p')
      note.className = 'domain-empty'
      note.textContent = state.reading ? sayInLanguage('host-panel.reading-what-this-domain-offers', 'Reading what this domain offers…')
        : state.searching ? sayInLanguage('host-panel.nothing-matches-your-search', 'Nothing here matches your search.')
          : own ? sayInLanguage('host-panel.nothing-is-published-here-yet', 'Nothing is published here yet.')
            : sayInLanguage('host-panel.nothing-is-offered-here-right-now', 'Nothing is offered here right now.')
      section.append(note)
    }
    return section
  }

  /** A tile chosen on another domain and not yet turned on here: grayed, and
   *  one click from its review. */
  #waitingTile(row: PendingSelection): HTMLElement {
    const creation = 'kind' in row
    const title = creation ? row.key : row.lineage
    const tile = document.createElement('article')
    tile.className = 'offer offer-waiting'
    const main = document.createElement('button')
    main.type = 'button'
    main.className = 'offer-main'
    main.setAttribute('aria-label', sayInLanguage('host-panel.review-title-selected-on', 'Review {title}, selected on {source}',
      { title, source: row.source }))
    main.append(tileArt(title, sayInLanguage('host-panel.cover-label-selected', 'SELECTED'), row.head,
      creation ? undefined : { head: row.head, route: row.route }))
    const copy = document.createElement('span')
    copy.className = 'offer-copy'
    const name = document.createElement('b')
    name.textContent = title
    const from = document.createElement('span')
    from.textContent = sayInLanguage('host-panel.selected-on', 'Selected on {source}', { source: row.source })
    const next = document.createElement('span')
    next.className = 'offer-visit'
    next.textContent = sayInLanguage('host-panel.review-to-turn-on-here', 'Review to turn on here')
    copy.append(name, from, next)
    main.append(copy)
    main.addEventListener('click', () => { void this.#openPending(row.source) })
    tile.append(main)
    return tile
  }

  #updateBadge(source: string, title: string, selected: boolean): HTMLElement {
    const badge = selected ? document.createElement('button') : document.createElement('a')
    badge.className = 'offer-update'
    badge.textContent = selected ? sayInLanguage('host-panel.selected-revision-review-here', '↻ Selected revision · review here')
      : sayInLanguage('host-panel.new-revision-choose-at-source', '↻ New revision · choose at source')
    badge.setAttribute('aria-label', selected
      ? sayInLanguage('host-panel.review-selected-revision-of', 'Review selected revision of {title}', { title })
      : sayInLanguage('host-panel.visit-source-to-choose-the-new-revision', 'Visit {source} to choose the new revision of {title}',
        { source, title }))
    if (badge instanceof HTMLButtonElement) {
      badge.type = 'button'
      badge.addEventListener('click', () => { void this.#openPending(source) })
    } else {
      badge.href = domainVisitHref(source, this.#self)
      badge.target = '_blank'
      badge.rel = 'noopener'
    }
    return badge
  }

  #offeringTile(group: { offer: Offering; offers: Offering[]; sources: Set<string> },
    previous: Map<string, Adoption>, enabled: Map<string, ActiveOffering>, remembered: Set<string>,
    selection: { choices: Map<string, RemoteChoice>; toggleChoice: (offer: Offering) => void } | null = null): HTMLElement {
    const { offer, offers, sources } = group
    const identity = `${offer.pubkey}:${offer.lineage}`
    const held = previous.get(identity)
    const live = enabled.get(identity)
    const installed = live?.head === offer.head
    const localRoute = live?.localRoute ?? localRouteFor(offer, this.#self)
    const update = !selection && !!held && held.head !== offer.head
    const pending = selection ? undefined : this.#pending.find(row => !('kind' in row)
      && row.pubkey === offer.pubkey && row.lineage === offer.lineage)
    const source = pending?.source ?? [...sources][0] ?? rootDoor(offer)
    if (update) {
      const key = `${offer.pubkey}:${offer.lineage}:${held.head}:${offer.head}`
      if (!remembered.has(key)) { remembered.add(key); void rememberRevisionCandidate(held, offer) }
    }
    const tile = document.createElement('article')
    tile.className = 'offer'
    const link = document.createElement('a')
    link.className = 'offer-main'
    link.href = visitHref(offer.route, source)
    link.target = '_blank'
    link.rel = 'noopener'
    link.append(tileArt(offer.title, sayInLanguage('host-panel.cover-label-creation', 'CREATION'), offer.head,
      { head: offer.head, route: offer.route }))
    const copy = document.createElement('span')
    copy.className = 'offer-copy'
    const name = document.createElement('b')
    name.textContent = offer.title
    const address = document.createElement('span')
    address.textContent = new URL(offer.route).host
    const visit = document.createElement('span')
    visit.className = 'offer-visit'
    visit.textContent = sayInLanguage('host-panel.explore-creation', 'Explore creation ↗')
    copy.append(name, address, visit)
    if (update) {
      const mark = document.createElement('em')
      mark.textContent = sayInLanguage('host-panel.update-available', '↻ Update available')
      copy.append(mark)
    }
    link.append(copy)
    tile.append(link)
    if (!selection && (pending || update)) tile.append(this.#updateBadge(source, offer.title, !!pending))
    if (selection) {
      const selected = selection.choices.get(`site:${identity}`)?.head === offer.head
      const toggle = document.createElement('button')
      toggle.type = 'button'
      toggle.className = 'offer-select'
      toggle.textContent = selected ? sayInLanguage('host-panel.turn-off', 'Turn off') : sayInLanguage('host-panel.turn-on', 'Turn on')
      toggle.setAttribute('aria-pressed', String(selected))
      toggle.setAttribute('aria-label', selected
        ? sayInLanguage('host-panel.turn-off-title-for-my-hive', 'Turn off {title} for my hive', { title: offer.title })
        : sayInLanguage('host-panel.turn-on-title-for-my-hive', 'Turn on {title} for my hive', { title: offer.title }))
      toggle.addEventListener('click', () => selection.toggleChoice(offer))
      tile.append(toggle)
    }
    if (offers.length > 1) {
      const endpoints = document.createElement('div')
      endpoints.className = 'offer-routes'
      for (const row of offers) {
        const endpoint = document.createElement('a')
        endpoint.href = visitHref(row.route, [...sources][0] ?? rootDoor(row))
        endpoint.target = '_blank'
        endpoint.rel = 'noopener'
        endpoint.textContent = new URL(row.route).host
        endpoints.append(endpoint)
      }
      tile.append(endpoints)
    }
    const details = document.createElement('details')
    details.className = 'offer-details'
    const detailKey = `site:${identity}`
    details.open = this.#expandedTiles.has(detailKey)
    details.addEventListener('toggle', () => {
      if (!details.isConnected) return
      if (details.open) this.#expandedTiles.add(detailKey)
      else this.#expandedTiles.delete(detailKey)
    })
    const summary = document.createElement('summary')
    summary.textContent = selection ? sayInLanguage('host-panel.inspect-signed-revision', 'Inspect signed revision')
      : sayInLanguage('host-panel.details-and-revision', 'Details and revision')
    const provenance = document.createElement('code')
    provenance.textContent = [
      sayInLanguage('host-panel.provenance-from', 'From {sources}', { sources: [...sources].join(', ') }),
      localRoute ? sayInLanguage('host-panel.provenance-local-route', 'Local route {route}', { route: localRoute })
        : sayInLanguage('host-panel.provenance-local-route-unavailable', 'Local route unavailable'),
      sayInLanguage('host-panel.provenance-current', 'Current {head}', { head: offer.head }),
      ...(held ? [sayInLanguage('host-panel.provenance-held', 'Held {head}', { head: held.head })] : []),
    ].join('\n')
    provenance.style.whiteSpace = 'pre-wrap'
    const files = document.createElement('div')
    files.className = 'offer-files'
    for (const [label, href] of [
      [sayInLanguage('host-panel.signed-index', 'Signed index'), ''],
      [sayInLanguage('host-panel.payload-bytes', 'Payload bytes'), new URL(offer.head, offer.route).href],
    ]) {
      const file = document.createElement('a')
      file.href = href
      file.target = '_blank'
      file.rel = 'noopener'
      file.textContent = label
      // The publisher's signed index: the member of sign('hive:indexes') named by their key.
      if (!href) void HIVE_INDEXES.then(pool => { file.href = new URL(`${pool}/${offer.pubkey}`, offer.route).href })
      files.append(file)
    }
    const action = installed ? document.createElement('button') : document.createElement('a')
    if (installed) {
      action.setAttribute('type', 'button')
      action.textContent = sayInLanguage('host-panel.turn-off-here', 'Turn off here')
      action.addEventListener('click', () => { void this.#turnOffOffering(offer, action as HTMLButtonElement) })
    } else {
      action.textContent = live ? sayInLanguage('host-panel.visit-host-to-review-update', 'Visit host to review update')
        : sayInLanguage('host-panel.visit-host-to-turn-on', 'Visit host to turn on')
      action.setAttribute('href', domainVisitHref(source, this.#self))
      action.setAttribute('target', '_blank')
      action.setAttribute('rel', 'noopener')
    }
    details.append(summary, provenance, files)
    if (!selection) details.append(action)
    if (!selection && live && !installed) {
      const off = document.createElement('button')
      off.type = 'button'
      off.textContent = sayInLanguage('host-panel.turn-off', 'Turn off')
      off.addEventListener('click', () => { void this.#turnOffOffering(offer, off) })
      details.append(off)
    }
    tile.append(details)
    return tile
  }

  #publicCreationTile(group: { creation: PublicCreation; sources: Set<string> },
    active: Map<string, string>, remembered: Set<string>,
    selection: { choices: Map<string, RemoteChoice>; toggleChoice: (creation: PublicCreation) => void } | null = null): HTMLElement {
    const { creation, sources } = group
    const accepted = active.get(`${creation.pubkey}:${creation.meaning}:${creation.key}`)
    const installed = accepted === creation.head
    const pending = selection ? undefined : this.#pending.find(row => 'kind' in row
      && row.pubkey === creation.pubkey && row.meaning === creation.meaning && row.key === creation.key)
    const source = pending?.source ?? [...sources][0] ?? creation.host
    if (!selection && accepted && !installed) {
      const key = `${creation.pubkey}:${creation.location}:${accepted}:${creation.head}`
      if (!remembered.has(key)) {
        remembered.add(key)
        void rememberPublicCreationCandidate({ meaning: creation.meaning, key: creation.key,
          pubkey: creation.pubkey, head: accepted }, creation, source)
      }
    }
    const tile = document.createElement('article')
    tile.className = 'offer'
    const details = document.createElement('details')
    details.className = 'offer-details'
    const detailKey = `creation:${creation.pubkey}:${creation.location}`
    details.open = this.#expandedTiles.has(detailKey)
    details.addEventListener('toggle', () => {
      if (!details.isConnected) return
      if (details.open) this.#expandedTiles.add(detailKey)
      else this.#expandedTiles.delete(detailKey)
    })
    const main = document.createElement('button')
    main.className = 'offer-main'
    main.type = 'button'
    main.setAttribute('aria-label', sayInLanguage('host-panel.inspect-title', 'Inspect {title}', { title: creation.title }))
    main.append(tileArt(creation.title, sayInLanguage('host-panel.cover-label-creation', 'CREATION'), creation.head))
    const copy = document.createElement('span')
    copy.className = 'offer-copy'
    const name = document.createElement('b')
    name.textContent = creation.title
    const address = document.createElement('span')
    address.textContent = `${creation.meaning} · ${creation.host}`
    const inspect = document.createElement('span')
    inspect.className = 'offer-visit'
    inspect.textContent = sayInLanguage('host-panel.inspect-creation', 'Inspect creation ↓')
    copy.append(name, address, inspect)
    if (accepted && !installed) {
      const mark = document.createElement('em')
      mark.textContent = sayInLanguage('host-panel.update-available', '↻ Update available')
      copy.append(mark)
    }
    main.append(copy)
    main.addEventListener('click', () => {
      details.open = !details.open
      if (details.open) this.#expandedTiles.add(detailKey)
      else this.#expandedTiles.delete(detailKey)
    })
    tile.append(main)
    if (!selection && (pending || (accepted && !installed))) {
      tile.append(this.#updateBadge(source, creation.title, !!pending))
    }
    if (selection) {
      const selected = selection.choices.get(`creation:${creation.pubkey}:${creation.meaning}:${creation.key}`)?.head === creation.head
      const toggle = document.createElement('button')
      toggle.type = 'button'
      toggle.className = 'offer-select'
      toggle.textContent = selected ? sayInLanguage('host-panel.turn-off', 'Turn off') : sayInLanguage('host-panel.turn-on', 'Turn on')
      toggle.setAttribute('aria-pressed', String(selected))
      toggle.setAttribute('aria-label', selected
        ? sayInLanguage('host-panel.turn-off-title-for-my-hive', 'Turn off {title} for my hive', { title: creation.title })
        : sayInLanguage('host-panel.turn-on-title-for-my-hive', 'Turn on {title} for my hive', { title: creation.title }))
      toggle.addEventListener('click', () => selection.toggleChoice(creation))
      tile.append(toggle)
    }
    const summary = document.createElement('summary')
    summary.textContent = selection ? sayInLanguage('host-panel.inspect-signed-revision', 'Inspect signed revision')
      : sayInLanguage('host-panel.details-and-revision', 'Details and revision')
    const provenance = document.createElement('code')
    provenance.textContent = [
      sayInLanguage('host-panel.provenance-from', 'From {sources}', { sources: [...sources].join(', ') }),
      sayInLanguage('host-panel.provenance-location', 'Location {location}', { location: creation.location }),
      sayInLanguage('host-panel.provenance-current', 'Current {head}', { head: creation.head }),
      ...(accepted ? [sayInLanguage('host-panel.provenance-accepted', 'Accepted {head}', { head: accepted })] : []),
    ].join('\n')
    provenance.style.whiteSpace = 'pre-wrap'
    const files = document.createElement('div')
    files.className = 'offer-files'
    for (const [label, sig] of [
      [sayInLanguage('host-panel.signed-meta', 'Signed meta'), creation.head],
      [sayInLanguage('host-panel.theme-layer', 'Theme layer'), creation.payload],
    ] as const) {
      const file = document.createElement('a')
      file.href = new URL(`/${sig}`, publicCreationOrigin(creation.host)).href
      file.target = '_blank'
      file.rel = 'noopener'
      file.textContent = label
      files.append(file)
    }
    const button = installed || source === this.#self
      ? document.createElement('button') : document.createElement('a')
    if (button instanceof HTMLButtonElement) {
      button.type = 'button'
      button.textContent = installed ? sayInLanguage('host-panel.turn-off', 'Turn off')
        : accepted ? sayInLanguage('host-panel.turn-on-latest', 'Turn on latest') : sayInLanguage('host-panel.turn-on', 'Turn on')
      button.addEventListener('click', () => {
        if (installed) void this.#turnOffPublicCreation(creation, button)
        else void this.#addPublicCreation(creation, button)
      })
    } else {
      button.textContent = accepted ? sayInLanguage('host-panel.visit-host-to-review-update', 'Visit host to review update')
        : sayInLanguage('host-panel.visit-host-to-turn-on', 'Visit host to turn on')
      button.href = domainVisitHref(source, this.#self)
      button.target = '_blank'
      button.rel = 'noopener'
    }
    details.append(summary, provenance, files)
    if (!selection) details.append(button)
    tile.append(details)
    return tile
  }

  async #addPublicCreation(creation: PublicCreation, button: HTMLButtonElement): Promise<void> {
    if (this.#busy) return
    this.#busy = true
    button.disabled = true
    button.textContent = sayInLanguage('host-panel.verifying-creation', 'Verifying creation…')
    const ok = await addPublicCreation(creation).catch(() => false)
    this.#busy = false
    if (ok) await this.#render()
    else { button.disabled = false; button.textContent = sayInLanguage('host-panel.turn-on', 'Turn on') }
    this.#say(ok
      ? sayInLanguage('host-panel.creation-is-on-at-its-accepted-revision', '{title} is on in this hive at its accepted revision.',
        { title: creation.title })
      : sayInLanguage('host-panel.could-not-turn-on-creation', 'Could not turn on {title}; its signed head or bytes did not verify.',
        { title: creation.title }), ok ? 'good' : 'bad')
  }

  async #turnOffPublicCreation(creation: PublicCreation, button: HTMLButtonElement): Promise<void> {
    if (this.#busy) return
    this.#busy = true
    button.disabled = true
    const ok = await turnOffPublicCreation(creation).catch(() => false)
    this.#busy = false
    if (ok) await this.#render()
    else button.disabled = false
    this.#say(ok
      ? sayInLanguage('host-panel.creation-is-off-here', '{title} is off here. Its accepted bytes remain available.', { title: creation.title })
      : sayInLanguage('host-panel.could-not-turn-off', 'Could not turn off {title}.', { title: creation.title }), ok ? 'good' : 'bad')
  }

  async #turnOffOffering(offer: Offering, button: HTMLButtonElement): Promise<void> {
    if (this.#busy) return
    this.#busy = true
    button.disabled = true
    const ok = await turnOffOffering(offer.pubkey, offer.lineage).catch(() => false)
    this.#busy = false
    if (ok) await this.#render()
    else button.disabled = false
    this.#say(ok
      ? sayInLanguage('host-panel.offering-is-off-here', '{title} is off here. Its signed bytes remain addressable.', { title: offer.title })
      : sayInLanguage('host-panel.could-not-turn-off', 'Could not turn off {title}.', { title: offer.title }), ok ? 'good' : 'bad')
  }

  async #takeHandoff(query = new URLSearchParams(location.search), clearQuery = true): Promise<void> {
    const source = hostZone(query.get('source'))
    let choices: RemoteChoice[]
    try {
      if (query.has('select')) {
        const decoded = JSON.parse(query.get('select') ?? '') as unknown
        if (!source || !Array.isArray(decoded) || decoded.length > 24) throw new Error('invalid selection')
        choices = decoded as RemoteChoice[]
      } else {
        const add = query.get('add') ?? ''
        const publisher = query.get('publisher') ?? ''
        const lineage = query.get('lineage') ?? ''
        choices = [{ add, publisher, lineage, head: '' }]
      }
      for (const choice of choices) {
        if (!/^[a-f0-9]{64}$/.test(choice.publisher) || typeof choice.head !== 'string'
          || (choice.head && !/^[a-f0-9]{64}$/.test(choice.head))) throw new Error('invalid tile reference')
        if ('kind' in choice) {
          if (choice.kind !== 'creation' || !/^[a-f0-9]{64}$/.test(choice.location)
            || !/^[a-z][a-z0-9-]*:[a-z][a-z0-9-]*$/.test(choice.meaning)
            || !choice.key || choice.key.length > 512 || !choice.head) throw new Error('invalid creation reference')
        } else {
          const route = new URL(choice.add)
          if (route.href !== `${route.origin}/` || !choice.lineage) throw new Error('invalid site reference')
        }
      }
    } catch {
      this.#say(sayInLanguage('host-panel.tile-selection-is-malformed', 'The tile selection is malformed.'), 'bad')
      return
    }
    const chosenSource = source || (choices[0] && !('kind' in choices[0]) ? new URL(choices[0].add).host : '')
    if (!chosenSource) {
      this.#say(sayInLanguage('host-panel.tile-selection-has-no-source-domain', 'The tile selection has no source domain.'), 'bad')
      return
    }
    if (this.#self && chosenSource.endsWith(`.${this.#self}`)) {
      this.#say(sayInLanguage('host-panel.zone-is-this-host', '{zone} is this host — what it publishes is already on the page.',
        { zone: chosenSource }))
      return
    }
    this.#say(sayInLanguage('host-panel.checking-zone', 'Checking {zone}…', { zone: chosenSource }))
    try {
      const [offered, created] = await Promise.all([readOfferings(chosenSource), readPublicCreations(chosenSource)])
      const selected = choices.map(choice => 'kind' in choice
        ? created.find(row => row.pubkey === choice.publisher && row.meaning === choice.meaning
          && row.key === choice.key && row.location === choice.location && row.head === choice.head)
        : offered.find(row => row.route === choice.add && row.pubkey === choice.publisher
          && row.lineage === choice.lineage && (!choice.head || row.head === choice.head)))
      if (selected.some(offer => !offer)) {
        throw new Error(sayInLanguage('host-panel.tile-changed-or-absent', 'a tile changed or is absent from this domain’s signed pool'))
      }
      let staged = 0
      for (const offer of selected) if (offer && await ('meaning' in offer
        ? stagePendingCreation(offer, chosenSource) : stagePendingSelection(offer, chosenSource))) staged++
      if (staged !== selected.length) {
        throw new Error(sayInLanguage('host-panel.only-some-selections-stored', 'only {staged} of {total} selections could be stored',
          { staged: String(staged), total: String(selected.length) }))
      }
      if (chosenSource !== this.#self) {
        const added = await addHostZone(chosenSource)
        if (added) {
          // The gallery waits closed under Manage, so its pins may not be read
          // yet: read them first, or saving would write an empty list.
          this.#pinsFor(rootZones([this.#self, ...await listHostZones()])).add(added)
          this.#savePins()
        }
      }
      if (clearQuery) {
        query.delete('add')
        query.delete('publisher')
        query.delete('lineage')
        query.delete('select')
        query.delete('source')
        history.replaceState(history.state, '', `${location.pathname}${query.size ? '?' + query : ''}${location.hash}`)
      }
      this.#pending = await listPendingSelections()
      if (staged) await this.#openPending(chosenSource)
      else await this.#render()
      this.#say(!staged ? sayInLanguage('host-panel.no-tiles-selected-from', 'No tiles selected from {zone}.', { zone: chosenSource })
        : staged === 1
          ? sayInLanguage('host-panel.revisions-selected-from.one', '{count} revision selected from {zone}. Review them below.',
            { count: '1', zone: chosenSource })
          : sayInLanguage('host-panel.revisions-selected-from.other', '{count} revisions selected from {zone}. Review them below.',
            { count: String(staged), zone: chosenSource }), 'good')
    } catch (error) {
      this.#say(sayInLanguage('host-panel.could-not-stage-tiles-from', 'Could not stage tiles from {zone}: {reason}.', {
        zone: chosenSource,
        reason: error instanceof Error ? error.message : sayInLanguage('host-panel.verification-failed', 'verification failed'),
      }), 'bad')
    }
  }

  /** Show only the implementations this hive actually serves. Accepted and
   * observed older heads stay available for a later signed diff or audit. */
  async #fillDeploymentDetails(into: HTMLElement): Promise<void> {
    const [active, adoptions, candidates] = await Promise.all([
      listActiveOfferings(), listAdoptions(), listRevisionCandidates(),
    ])
    if (!into.isConnected) return
    into.replaceChildren()
    if (!active.length) {
      const empty = document.createElement('p')
      empty.className = 'lede'
      empty.textContent = sayInLanguage('host-panel.no-deployment-tiles-are-on-here-yet', 'No deployment tiles are on here yet.')
      into.append(empty)
      return
    }
    for (const route of active) {
      const tile = document.createElement('article')
      tile.className = 'deployment'
      const title = document.createElement('h3')
      title.textContent = route.lineage.split('/').at(-1)?.replace(/(^|-)([a-z])/g,
        (_match, _dash: string, letter: string) => ` ${letter.toUpperCase()}`).trim() || route.localRoute
      const address = document.createElement('p')
      address.textContent = sayInLanguage('host-panel.route-from-source', '{route} · from {source}',
        { route: route.localRoute, source: route.source })
      const source = document.createElement('a')
      source.href = route.sourceRoute
      source.target = '_blank'
      source.rel = 'noopener'
      source.textContent = sayInLanguage('host-panel.visit-implementation', 'Visit implementation')
      const current = document.createElement('p')
      current.textContent = sayInLanguage('host-panel.current-revision', 'Current revision {revision}…', { revision: route.head.slice(0, 12) })
      current.title = route.head
      tile.append(title, address, source, current)
      const known = new Set<string>()
      for (const adoption of adoptions) {
        if (adoption.pubkey === route.pubkey && adoption.lineage === route.lineage
          && adoption.head !== route.head) known.add(adoption.head)
      }
      for (const candidate of candidates) {
        if ('lineage' in candidate && candidate.pubkey === route.pubkey
          && candidate.lineage === route.lineage) {
          if (candidate.from !== route.head) known.add(candidate.from)
          if (candidate.to !== route.head) known.add(candidate.to)
        }
      }
      if (known.size) {
        const revisions = document.createElement('details')
        const summary = document.createElement('summary')
        summary.textContent = known.size === 1
          ? sayInLanguage('host-panel.known-revisions.one', '{count} known revision', { count: '1' })
          : sayInLanguage('host-panel.known-revisions.other', '{count} known revisions', { count: String(known.size) })
        const list = document.createElement('ul')
        for (const sig of known) {
          const item = document.createElement('li')
          item.textContent = sig.slice(0, 12) + '…'
          item.title = sig
          list.append(item)
        }
        revisions.append(summary, list)
        tile.append(revisions)
      }
      into.append(tile)
    }
  }

  /** Any signature on this page, opened as the folders it names. A followed
   *  domain opens the revision it publishes now. */
  #filesOpener(zones: string[]): HTMLElement {
    // FILES, SIMPLE (jwize 2026-11-04: "janky and confusing … greatly simplified and made readable"): one title, one
    // sentence, a short list of revisions to look inside — the one loaded here, the newest on each domain — and one
    // box for any signature. Opening one replaces the list with that revision's files and a Back to the list; the
    // tools that change a branch wait behind one line inside it.
    const section = document.createElement('section')
    section.className = 'files-open'
    const head = document.createElement('div')
    head.className = 'files-head'
    const back = document.createElement('button')
    back.type = 'button'
    back.className = 'files-back'
    back.textContent = sayInLanguage('host-panel.back', '‹ Back')
    back.addEventListener('click', () => {
      section.classList.remove('browsing')
      section.querySelector('.branch-view')?.remove()
    })
    const heading = document.createElement('h2')
    heading.className = 'lbl files-title'
    heading.textContent = sayInLanguage('host-panel.files', 'Files')
    head.append(back, heading)
    const body = document.createElement('div')
    body.className = 'files-body'
    const lede = document.createElement('p')
    lede.className = 'files-lede'
    lede.textContent = sayInLanguage('host-panel.every-revision-is-a-set-of-files', 'Every revision is a set of files. Choose one to look inside it.')
    const note = document.createElement('p')
    note.className = 'files-note'
    note.setAttribute('role', 'status')
    const list = document.createElement('div')
    list.className = 'files-list'
    const origin = this.#self || zones[0] || ''
    const row = (name: string, detail: string, press: (detail: HTMLElement) => void): void => {
      const item = document.createElement('button')
      item.type = 'button'
      item.className = 'files-row'
      const title = document.createElement('b')
      title.textContent = name
      const sub = document.createElement('span')
      sub.textContent = detail
      item.append(title, sub)
      item.addEventListener('click', () => { note.textContent = ''; press(sub) })
      list.append(item)
    }
    const loaded = installedPackageSig()
    if (loaded) row(sayInLanguage('host-panel.loaded-here', 'Loaded here'), `${loaded.slice(0, 12)}…`, () => { this.#openBranch(loaded, origin) })
    for (const zone of [this.#self, ...zones].filter((zone): zone is string => !!zone)) {
      row(sayInLanguage('host-panel.newest-on-zone', 'Newest on {zone}', { zone }),
        sayInLanguage('host-panel.the-latest-revision-it-publishes', 'The latest revision it publishes'), sub => {
        const was = sub.textContent
        sub.textContent = sayInLanguage('host-panel.looking', 'Looking…')
        void this.#ask(zone).then(answer => {
          sub.textContent = was
          const pkg = answer.packages[0]
          if (!pkg) {
            note.textContent = sayInLanguage('host-panel.zone-has-not-published-a-revision-yet', '{zone} has not published a revision yet.', { zone })
            return
          }
          this.#openBranch(pkg.packageSig, pkg.zone, pkg.base)
        }, () => { sub.textContent = was; note.textContent = sayInLanguage('host-panel.zone-did-not-answer', '{zone} did not answer.', { zone }) })
      })
    }
    const form = document.createElement('form')
    form.className = 'files-sig'
    const input = document.createElement('input')
    input.placeholder = sayInLanguage('host-panel.or-paste-a-revision-signature', 'Or paste a revision signature')
    input.spellcheck = false
    input.autocapitalize = 'off'
    input.autocomplete = 'off'
    input.setAttribute('aria-label', sayInLanguage('host-panel.revision-signature-to-open', 'Revision signature to open'))
    const open = document.createElement('button')
    open.type = 'submit'
    open.textContent = sayInLanguage('host-panel.open', 'Open')
    form.append(input, open)
    form.addEventListener('submit', event => {
      event.preventDefault()
      const sig = input.value.trim().toLowerCase()
      if (!/^[a-f0-9]{64}$/.test(sig)) {
        note.textContent = sayInLanguage('host-panel.a-signature-is-64-characters', 'A signature is 64 characters: the numbers 0–9 and the letters a–f.')
        return
      }
      note.textContent = ''
      this.#openBranch(sig, origin)
    })
    body.append(lede, list, form, note)
    section.append(head, body)
    return section
  }

  #openBranch(sig: string, zone: string, base?: string): void {
    const panel = this.#root.querySelector('.panel')
    if (!panel) return
    this.#root.querySelector('.branch-view')?.remove()
    const view = branchView({
      rootSig: sig,
      source: zone,
      installed: installedPackageSig() ?? undefined,
      read: file => base ? readVerified(base, file) : zone ? readFromZone(zone, file) : Promise.resolve(null),
    })
    // The showcase keeps the page still: the branch opens in the Files sheet in place of its list, and the sheet's body
    // scrolls on its own (never scrollIntoView here: it would drag the still page with it).
    const sheet = this.#showFiles ? this.#root.querySelector('.files-sheet') : null
    const body = sheet?.querySelector('.files-body')
    if (sheet && body && this.#showFiles) {
      body.append(view)
      sheet.classList.add('browsing')
      body.scrollTop = 0
      this.#showFiles(true)
      return
    }
    panel.append(view)
    view.scrollIntoView({ block: 'start' })
  }

  /** THE PACKAGE THIS HIVE RUNS, and where to take another from. Not tiles:
   *  a package is transport inventory, not a creation. It is still the one
   *  act that turns a cold origin into a working hive, so the card keeps it —
   *  the selected revision, what this host offers, the hosts you carry, and a
   *  known signature — each with a bar while its files arrive. */
  #packages(zones: string[]): HTMLElement {
    const section = document.createElement('section')
    section.className = 'packages'
    const heading = document.createElement('h2')
    heading.className = 'lbl'
    heading.textContent = sayInLanguage('host-panel.package-replication', 'Package replication')

    const revision = document.createElement('p')
    revision.className = 'revision'
    const sig = installedPackageSig()
    if (sig) {
      const code = document.createElement('code')
      code.textContent = sig
      const note = document.createElement('span')
      note.textContent = sayInLanguage('host-panel.selected-revision-replicate-another',
        'Selected revision. Replicate another package to switch, or this one again to repair missing files.')
      revision.append(code, note)
    } else {
      revision.textContent = sayInLanguage('host-panel.no-package-revision-selected',
        'No package revision selected. Choose a host offer or enter a known signature.')
    }
    section.append(heading, revision)

    // SET THE ROOT (jwize 2026-12-01: "it's just another operating system that we manage from hosts … we have access
    // to the hosts setup that we can set a new signature as the root"). What runs at this address is a root taken by
    // its signature, and this is the way to the screen that takes one (runtime root-screen.ts). It is a LINK to this
    // page's own address asking for the screen: the page starts again and the screen stands before any package code,
    // so it works the same on a cold host and on one whose package will not come up. Nothing is taken by the link.
    const root = document.createElement('a')
    root.className = 'root-open'
    root.href = rootScreenHref(location.href)
    root.textContent = sig ? sayInLanguage('host-panel.set-another-root', 'Set another root…')
      : sayInLanguage('host-panel.set-the-root', 'Set the root…')
    root.title = sayInLanguage('host-panel.set-the-root-explained',
      'Starts this page again on the root screen, before any package code loads: take a root by its signature, '
        + 'from what this domain offers, or go back to one that ran here before.')
    // The two ways on from here stand on one line; what each does is its tooltip, not a paragraph.
    const rootActs = document.createElement('div')
    rootActs.className = 'root-acts'
    rootActs.append(root)
    section.append(rootActs)

    // CHOOSE WHAT RUNS (jwize 2026-12-01: "follow other domains and use there packages as well … select the items you
    // want active and save a new root signature for the install that you can host on your machine"). Composing an
    // install is the hosts desk's work, and the desk is the running package's own (essentials sharing): this is the
    // way to it from the host's console. It shows only once a package that answers the desk's door is up — the
    // console is drawn before any package code, so it asks again when the runtime says it is ready.
    if (sig) {
      const desk = document.createElement('button')
      desk.type = 'button'
      desk.className = 'desk-open'
      desk.textContent = sayInLanguage('host-panel.choose-what-runs-here', 'Choose what runs here…')
      desk.title = sayInLanguage('host-panel.choose-what-runs-here-explained',
        'Opens the hosts desk of the package running here: turn packages on or off, use packages from the '
          + 'domains you follow, and save what runs as a root of its own that your host can serve.')
      const reveal = (): void => { desk.hidden = !deskAnswers() }
      reveal()
      window.addEventListener('hypercomb:runtime-ready', reveal, { once: true })
      desk.addEventListener('click', () => {
        if (!openHostsDesk()) { reveal(); return }
        // The desk takes the page; the console steps aside and leaves its word behind.
        hideHostPanel()
        showHostsDoor()
      })
      rootActs.append(desk)
    }

    if (this.#self) {
      const box = this.#hostBox(this.#self, true)
      this.#selfAnswer ??= this.#ask(this.#self)
      void this.#fill(box, this.#selfAnswer, sayInLanguage('host-panel.nothing-published-here-yet', 'Nothing published here yet.'))
      section.append(box)
    }

    // The other hosts are asked only when opened: the gallery already asks
    // them for creations, and a packages pool is a second read per domain.
    const more = document.createElement('details')
    more.className = 'more-hosts'
    const summary = document.createElement('summary')
    summary.textContent = !zones.length
      ? sayInLanguage('host-panel.replicate-a-package-by-signature', 'Replicate a package by signature')
      : zones.length === 1
        ? sayInLanguage('host-panel.packages-on-other-hosts.one', 'Packages on {count} other host, or by signature', { count: '1' })
        : sayInLanguage('host-panel.packages-on-other-hosts.other', 'Packages on {count} other hosts, or by signature',
          { count: String(zones.length) })
    more.append(summary)
    more.addEventListener('toggle', () => {
      if (!more.open || more.childElementCount > 1) return
      const contents = document.createElement('div')
      for (const zone of zones) {
        const box = this.#hostBox(zone, false)
        void this.#fill(box, this.#ask(zone), sayInLanguage('host-panel.nothing-published-here', 'Nothing published here.'))
        contents.append(box)
      }
      contents.append(this.#bySignature())
      more.append(contents)
    })

    const status = document.createElement('p')
    status.className = 'status package-status'
    status.setAttribute('role', 'status')
    section.append(more, status)
    return section
  }

  /** The first visit to a managed site door: one line, a meter, and the way
   *  back — while the host's newest package installs, then the page starts again. */
  /** A WARM DEBUGGER FOLLOWS ITS PACKAGE. When the publisher has since named
   *  another `debugger` package, it is replicated in the background while the
   *  page keeps working; the next start runs it. Quiet: nothing to press, and
   *  nothing said unless it fails. */
  async #followDebugger(record: ManageRecord): Promise<void> {
    const pkg = await debuggerPackage(record, siteDoorZone(location.host, record.lineage))
    if (!pkg || pkg.packageSig === installedPackageSig() || this.#busy) return
    this.#busy = true
    try {
      const outcome = await installPackage(pkg, [], { self: siteDoorZone(location.host, record.lineage) })
      if (!outcome.ok) console.warn('[shim] the debugger package did not replicate', outcome.error)
      else console.log(`[shim] debugger package ${pkg.packageSig.slice(0, 12)} is ready — the next start runs it`)
    } catch (error) {
      console.warn('[shim] the debugger package did not replicate', error)
    } finally {
      this.#busy = false
    }
  }

  #renderManageSetup(record: ManageRecord): void {
    const style = document.createElement('style')
    style.textContent = MANAGE_SETUP_CSS
    const card = document.createElement('section')
    card.className = 'manage-setup'
    const title = document.createElement('h1')
    title.textContent = sayInLanguage('host-panel.setting-up-title', 'Setting up {title}', { title: record.title })
    const line = document.createElement('p')
    line.textContent = sayInLanguage('host-panel.installing-this-page-once', 'Installing this page once, so your card and the chat can open here.')
    const status = document.createElement('p')
    status.className = 'package-status'
    const take = document.createElement('button')
    take.type = 'button'
    take.textContent = sayInLanguage('host-panel.install', 'Install')
    take.hidden = true
    const back = document.createElement('a')
    back.href = MANAGE_LEAVE_HREF
    back.textContent = sayInLanguage('host-panel.back-to-the-site', 'Back to the site')
    card.append(title, line, status, take, back)
    this.#root.replaceChildren(style, card)
    const install = async (): Promise<void> => {
      take.hidden = true
      // The zone root serves the publisher's packages; the site door itself does not.
      const zone = siteDoorZone(location.host, record.lineage)
      // The debugger's own package when its publisher keeps one (debugger-package.ts),
      // else the host's newest that is not the debugger's.
      const named = await debuggerPackage(record, zone)
      const answer = named ? { packages: [named], answered: true } : await this.#ask(zone)
      const pkg = answer.packages.find(row => row === named || !isDebuggerPackage(row))
      if (!pkg) {
        status.textContent = answer.answered ? sayInLanguage('host-panel.this-site-offers-no-package-yet', 'This site offers no package yet.')
          : sayInLanguage('host-panel.the-host-did-not-answer', 'The host did not answer.')
        take.hidden = false
        return
      }
      const total = new Set([...pkg.layers, ...pkg.bees, ...pkg.dependencies].map(bareSig)).size
      // The page runs as its zone: the zone's package is its own (runsAs).
      const self = siteDoorZone(location.host, record.lineage)
      await this.#replicate(pkg.packageSig, take, card, total, (onHeld, onPhase) => installPackage(pkg, [], { onHeld, onPhase, self }))
      // A failed install leaves the button to try again.
      if (!this.#busy) take.hidden = false
    }
    take.addEventListener('click', () => { void install() })
    void install()
  }

  #sayPackages(message: string, tone: 'neutral' | 'good' | 'bad' = 'neutral'): void {
    const status = this.#root.querySelector('.package-status')
    if (!status) return
    status.textContent = message
    status.setAttribute('data-tone', tone)
  }

  /** A known signature can be replicated even when no host lists it. The
   *  same authority and byte-verification gates handle listed and pasted roots. */
  #bySignature(): HTMLElement {
    const form = document.createElement('form')
    const input = document.createElement('input')
    input.placeholder = sayInLanguage('host-panel.package-signature-placeholder', '64-character package signature')
    input.spellcheck = false
    input.autocapitalize = 'off'
    input.setAttribute('aria-label', sayInLanguage('host-panel.package-signature', 'Package signature'))
    const take = document.createElement('button')
    take.type = 'submit'
    take.textContent = sayInLanguage('host-panel.replicate', 'Replicate')
    const open = document.createElement('button')
    open.type = 'button'
    open.textContent = sayInLanguage('host-panel.open', 'Open')
    open.addEventListener('click', () => {
      const sig = input.value.trim().toLowerCase()
      if (!/^[a-f0-9]{64}$/.test(sig)) return
      this.#openBranch(sig, this.#self)
    })
    form.append(input, take, open)
    form.addEventListener('submit', event => {
      event.preventDefault()
      void this.#installSignature(input.value, take)
    })
    return form
  }

  #hostBox(zone: string, self: boolean): HTMLElement {
    const host = document.createElement('section')
    host.className = self ? 'host self' : 'host'
    const header = document.createElement('header')
    const name = document.createElement('span')
    name.className = 'zone'
    name.textContent = zone
    header.append(name)
    if (self) {
      const tag = document.createElement('span')
      tag.className = 'tag'
      tag.textContent = sayInLanguage('host-panel.this-host', 'this host')
      header.append(tag)
    }
    const body = document.createElement('div')
    body.className = 'body'
    const loading = document.createElement('p')
    loading.className = 'muted'
    loading.textContent = sayInLanguage('host-panel.asking', 'Asking…')
    body.append(loading)
    host.append(header, body)
    return host
  }

  async #ask(zone: string): Promise<Answer> {
    try { return await askHostPackages(zone, { limit: 1 }) } catch { return { packages: [], answered: false } }
  }

  /** "Publishes nothing" and "did not answer" are different facts, and only
   *  the second is about reachability — the box says which. */
  async #fill(box: HTMLElement, pending: Promise<Answer>, nothing: string): Promise<void> {
    const { packages, answered } = await pending
    const body = box.querySelector('.body')
    if (!body) return
    body.replaceChildren()
    if (packages.length === 0) {
      const none = document.createElement('p')
      none.className = 'muted'
      none.textContent = answered ? nothing : sayInLanguage('host-panel.the-host-did-not-answer', 'The host did not answer.')
      body.append(none)
      return
    }
    const latest = document.createElement('p')
    latest.className = 'lbl'
    latest.textContent = sayInLanguage('host-panel.latest-offered-revision', 'Latest offered revision')
    const list = document.createElement('ul')
    list.append(this.#packageRow(packages[0]!))

    const history = document.createElement('details')
    history.className = 'history'
    const summary = document.createElement('summary')
    summary.textContent = sayInLanguage('host-panel.browse-publication-history', 'Browse publication history')
    const contents = document.createElement('div')
    history.append(summary, contents)
    let loaded = false
    history.addEventListener('toggle', () => {
      if (!history.open || loaded) return
      loaded = true
      void this.#loadHistory(packages[0]!.zone, contents, [])
    })
    body.append(latest, list, history)
  }

  async #loadHistory(zone: string, into: HTMLElement, held: HostPackage[]): Promise<void> {
    const before = held.at(-1)?.poolIndex
    into.textContent = sayInLanguage('host-panel.loading-revisions', 'Loading revisions…')
    let page: HostPackage[]
    try { page = (await askHostPackages(zone, { limit: 25, ...(before !== undefined ? { before } : {}) })).packages }
    catch {
      into.textContent = sayInLanguage('host-panel.could-not-read-publication-history', 'Could not read publication history.')
      return
    }
    if (!into.isConnected) return
    const rows = [...held, ...page]
    into.replaceChildren()
    const groups = new Map<string, HostPackage[]>()
    for (const row of rows) {
      const name = row.label || sayInLanguage('host-panel.unlabeled', 'Unlabeled')
      const group = groups.get(name) ?? []
      group.push(row)
      groups.set(name, group)
    }
    for (const [name, revisions] of groups) {
      const group = document.createElement('details')
      const title = document.createElement('summary')
      title.textContent = name
      const list = document.createElement('ul')
      for (const revision of revisions) list.append(this.#packageRow(revision, true))
      group.append(title, list)
      into.append(group)
    }
    if (page.length === 25 && rows.at(-1)?.poolIndex !== 0) {
      const more = document.createElement('button')
      more.type = 'button'
      more.textContent = sayInLanguage('host-panel.load-older-revisions', 'Load older revisions')
      more.addEventListener('click', () => { void this.#loadHistory(zone, into, rows) })
      into.append(more)
    }
  }

  #packageRow(pkg: HostPackage, revision = false): HTMLElement {
    const row = document.createElement('li')
    const label = document.createElement('div')
    label.className = 'label'
    const title = document.createElement('b')
    const named = { revision: pkg.packageSig.slice(0, 12) }
    title.textContent = revision ? sayInLanguage('host-panel.revision', 'Revision {revision}…', named) : pkg.label
    const detail = document.createElement('span')
    const atoms = pkg.bees.length + pkg.dependencies.length + pkg.layers.length
    detail.textContent = revision
      ? (pkg.at ? pkg.at.slice(0, 10) : pkg.packageSig)
      : atoms > 0
        ? sayInLanguage('host-panel.revision-atoms-bees-dependencies-layers',
          'Revision {revision}… · {atoms} atoms · {bees} bees, {dependencies} deps, {layers} layers', {
            ...named, atoms: String(atoms), bees: String(pkg.bees.length),
            dependencies: String(pkg.dependencies.length), layers: String(pkg.layers.length),
          })
        : pkg.at
          ? sayInLanguage('host-panel.revision-on-date', 'Revision {revision}… · {date}', { ...named, date: pkg.at.slice(0, 10) })
          : sayInLanguage('host-panel.revision', 'Revision {revision}…', named)
    detail.title = pkg.packageSig
    label.append(title, detail)

    const take = document.createElement('button')
    take.type = 'button'
    take.textContent = pkg.packageSig === installedPackageSig() ? sayInLanguage('host-panel.repair', 'Repair')
      : sayInLanguage('host-panel.replicate', 'Replicate')
    const open = document.createElement('button')
    open.type = 'button'
    open.textContent = sayInLanguage('host-panel.open', 'Open')
    open.addEventListener('click', () => { this.#openBranch(pkg.packageSig, pkg.zone, pkg.base) })
    // A row that states its atoms gives the bar an end; one that does not
    // (admission derives the real inventory) moves as a count.
    const total = new Set([...pkg.layers, ...pkg.bees, ...pkg.dependencies].map(bareSig)).size
    take.addEventListener('click', () => {
      void this.#replicate(pkg.packageSig, take, row, total, (onHeld, onPhase) => installPackage(pkg, [], { onHeld, onPhase }))
    })
    row.append(label, take, open)
    return row
  }

  async #installSignature(raw: string, button: HTMLButtonElement): Promise<void> {
    if (this.#busy) return
    const sig = raw.trim().toLowerCase()
    if (!/^[a-f0-9]{64}$/.test(sig)) {
      this.#sayPackages(sayInLanguage('host-panel.enter-a-package-signature', 'Enter a 64-character package signature.'), 'bad')
      return
    }
    const zones = [...new Set([this.#self, ...await listHostZones()].filter(Boolean))]
    if (zones.length === 0) {
      this.#sayPackages(sayInLanguage('host-panel.add-a-domain-that-holds-this-package', 'Add a domain that holds this package first.'), 'bad')
      return
    }
    const form = button.closest('form') ?? button
    await this.#replicate(sig, button, form as HTMLElement, 0, (onHeld, onPhase) => acquire(sig, zones, { onHeld, onPhase }))
  }

  async #replicate(
    sig: string,
    button: HTMLButtonElement,
    at: HTMLElement,
    total: number,
    run: (onHeld: (sig: string) => void, onPhase: (phase: InstallPhase) => void) => Promise<InstallOutcome>,
  ): Promise<void> {
    if (this.#busy) return
    this.#busy = true
    for (const other of this.#root.querySelectorAll('button')) other.disabled = true
    const action = button.textContent ?? sayInLanguage('host-panel.replicate', 'Replicate')
    button.textContent = sayInLanguage('host-panel.replicating', 'Replicating…')
    this.#sayPackages(sayInLanguage('host-panel.replicating-revision', 'Replicating {revision}…', { revision: sig.slice(0, 12) }))

    // Under the row it replicates; a form is a single line, so beneath it.
    const meter = replicationMeter(sayInLanguage('host-panel.replicating-name', 'Replicating {name}', { name: sig.slice(0, 12) }))
    if (at.tagName === 'FORM') at.after(meter.element)
    else at.append(meter.element)
    // Files arrive by the hundred: count every one, paint at most every tenth
    // of a second. A timer, not a frame — a hidden tab never runs a frame.
    const held = new Set<string>()
    let painting = 0
    const paint = (): void => { painting = 0; meter.paint(held.size, total) }
    const onHeld = (file: string): void => {
      held.add(bareSig(file))
      if (!painting) painting = window.setTimeout(paint, 100)
    }
    const onPhase = (phase: InstallPhase): void => {
      window.clearTimeout(painting)
      painting = 0
      paint()
      meter.say(phase === 'checking'
        ? sayInLanguage('host-panel.every-file-is-held-checking-the-package', 'Every file is held — checking the package…')
        : sayInLanguage('host-panel.putting-the-package-in-place', 'Putting the package in place…'))
    }
    const restore = (message: string): void => {
      window.clearTimeout(painting)
      this.#busy = false
      for (const other of this.#root.querySelectorAll('button')) other.disabled = false
      button.textContent = action
      meter.element.remove()
      this.#sayPackages(message, 'bad')
    }

    let outcome: InstallOutcome
    try { outcome = await run(onHeld, onPhase) }
    catch (error) {
      restore(error instanceof Error ? error.message : sayInLanguage('host-panel.replication-failed', 'Replication failed.'))
      return
    }
    if (!outcome.ok) {
      restore(outcome.error ?? sayInLanguage('host-panel.replication-failed', 'Replication failed.'))
      console.warn('[shim] replication incomplete', outcome)
      return
    }

    window.clearTimeout(painting)
    const count = outcome.fetched + outcome.present
    meter.paint(count, Math.max(total, count))
    meter.say(sayInLanguage('host-panel.ready-restarting-into-it-now', 'Ready — restarting into it now…'))
    this.#sayPackages(sayInLanguage('host-panel.held-atoms-restarting', 'Held {count} atoms ({fetched} fetched). Restarting…',
      { count: String(count), fetched: String(outcome.fetched) }), 'good')
    console.log('[shim] replication complete', outcome)
    // A reload, and only here. The import map has to be live BEFORE the first
    // module script evaluates, and the bees that just landed are exactly those
    // module scripts — so the honest move after a cold install is to start the
    // boot again with the heap full, rather than to patch a running graph.
    setTimeout(() => location.reload(), 400)
  }


  #footer(links: readonly WelcomeLink[]): HTMLElement {
    const footer = document.createElement('footer')
    const made = document.createElement('span')
    made.className = 'made'
    made.append(mark(), document.createTextNode('hypercomb'))
    footer.append(made)
    for (const link of links) {
      const anchor = document.createElement('a')
      anchor.href = link.href
      anchor.textContent = link.label
      if (link.note) anchor.title = link.note
      if (anchor.origin !== location.origin) {
        anchor.target = '_blank'
        anchor.rel = 'noopener'
      }
      footer.append(anchor)
    }
    return footer
  }

  async #add(raw: string): Promise<void> {
    if (this.#busy) return
    const zone = hostZone(raw)
    if (!zone) {
      this.#say(sayInLanguage('host-panel.typed-is-not-a-hostname', '"{typed}" is not a hostname.', { typed: raw.trim() }), 'bad')
      return
    }
    if (zone === this.#self || zone.endsWith(`.${this.#self}`)) {
      this.#say(sayInLanguage('host-panel.zone-is-this-host', '{zone} is this host — what it publishes is already on the page.', { zone }))
      return
    }
    const added = await addHostZone(zone)
    if (!added) { this.#say(sayInLanguage('host-panel.could-not-add-zone', 'Could not add {zone}.', { zone }), 'bad'); return }
    this.#galleryPins?.add(added)
    this.#savePins()
    await this.#render()
    this.#say(sayInLanguage('host-panel.added-zone', 'Added {zone}.', { zone: added }), 'good')
  }

  async #remove(zone: string): Promise<void> {
    if (this.#busy) return
    await removeHostZone(zone)
    this.#galleryPins?.delete(zone)
    this.#savePins()
    await this.#render()
    this.#say(sayInLanguage('host-panel.removed-zone', 'Removed {zone}.', { zone }))
  }


}

const TAG = 'hc-shim-hosts'

/** Put the card up. Idempotent — a second call is a no-op, so a caller may
 *  ask on any path without tracking whether it already asked. */
export const showHostPanel = (): void => {
  if (!customElements.get(TAG)) customElements.define(TAG, HostPanelElement)
  if (document.querySelector(TAG)) return
  document.body.append(document.createElement(TAG))
}

/** A loaded package has supplied its own surface. Keep the host manager
 * available through /hosts and /@hypercomb, but let that surface take over. */
export const hideHostPanel = (): void => {
  document.querySelector(TAG)?.remove()
}

/** The managed site door's first visit: centred, quiet, the way back always there. */
const MANAGE_SETUP_CSS = `
:host { all: initial }
.manage-setup {
  box-sizing: border-box; position: fixed; inset: 0; z-index: 2147483100; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 0.75rem; padding: 1.5rem; text-align: center;
  background: #0b0d10; color: #e8e8ea; font: 15px/1.5 system-ui, sans-serif;
}
.manage-setup h1 { margin: 0; font-size: 1.15rem; font-weight: 600; }
.manage-setup p { margin: 0; max-width: 30rem; color: #b9bcc2; }
.manage-setup .package-status { min-height: 1.5em; font-size: 0.85rem; }
.manage-setup .package-status[data-tone='bad'] { color: #f87171; }
.manage-setup .package-status[data-tone='good'] { color: #34d399; }
.manage-setup button { padding: 0.4rem 1rem; border-radius: 4px; border: 1px solid #3a3f47; background: #1a1e24; color: #e8e8ea; font: inherit; cursor: pointer; }
.manage-setup a { color: #c8975a; font-size: 0.85rem; }
` 