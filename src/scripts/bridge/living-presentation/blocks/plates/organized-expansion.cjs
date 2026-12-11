// expansion — what a trait expands to, and who brings the rest.
//
// On the left, one trait: a place a part leaves open, and above it the thing
// this page adds, the KIND it admits. Two ways it can be satisfied: upward to
// DATA, bytes checked against their signature and nothing more, because data
// cannot execute; downward to a BEHAVIOUR, which clears three more gates — the
// sideways check, runnable by this shell's core, and accepted in the brood,
// since foreign code never runs as you. The admission panel says those two
// bars plainly. A behaviour then brings its OWN renderer, which is why
// templating is never a shell decision, and reaches a technology that
// side-loads by signature only because it is needed (Pixi today). On the right,
// the root: the table that says which signature each name means, signed and
// composed rather than kept in browser storage.
//
// Docs: documentation/trait-expansion.md.
const { hex, CELL, STEEL, marker, flow, ghost, text, note, svg } = require('../../../../presentation/plates/lib.cjs')

// the trait, and the two things it expands to
const TX = 118, TY = 200, TR = 56
const DATA = { x: 302, y: 64, w: 148, h: 92 }
const DCX = DATA.x + DATA.w / 2
const BX = 376, BY = 300, BR = 56
// what the behaviour brings
const RX = 580, RY = 300, RR = 44
const TECH = { x: 762, y: 300, r: 40 }
// the resolution table
const ROOT = { x: 700, y: 56, w: 226, h: 150 }
const row = (i, name, sig) =>
  text(ROOT.x + 20, ROOT.y + 68 + i * 36, name, 'k', 16, 'start') +
  text(ROOT.x + ROOT.w - 20, ROOT.y + 68 + i * 36, sig, 'm f', 15, 'end')

const OPEN = 'fill="none" stroke="var(--honey)" stroke-width="2" stroke-dasharray="5 6"'
const LOAN = 'fill="none" stroke="var(--steel)" stroke-width="1.5" stroke-dasharray="5 6"'

module.exports = () => svg('a trait that declares the kind it admits, expanding upward to data checked only against its signature and downward to a behaviour that clears three more gates, the behaviour bringing its own renderer and side-loading a technology, with the root as the table that resolves each name to a signature', [
  `<defs>${marker('te-ah')}</defs>`,
  // the trait: a place left open, and the kind it admits
  `<g data-id="kind">${text(TX, TY - TR - 14, 'kind: behaviour', 'm hy', 16)}</g>`,
  `<g data-id="trait">${hex(TX, TY, TR, OPEN) + text(TX, TY + 6, 'surface', 'k', 20) +
    text(TX, TY + TR + 32, 'a place left open', 'd', 18)}</g>`,
  // the two bars, said plainly
  `<g data-id="bars"><rect x="34" y="306" width="150" height="78" rx="3" fill="var(--panel)" stroke="var(--line-strong)" stroke-width="1.2"/>` +
    text(50, 330, 'ADMISSION', 'm hy', 13, 'start', 'letter-spacing="2"') +
    text(50, 353, 'data: bytes', 'd', 15, 'start') +
    text(50, 375, 'code: and 3 more', 'd', 15, 'start') + `</g>`,
  // upward: data, which cannot execute
  `<g data-id="data">${note(DATA.x, DATA.y, DATA.w, DATA.h) +
    text(DCX, DATA.y + DATA.h + 26, 'data', 'k', 18) +
    text(DCX, DATA.y + DATA.h + 48, 'checked, that is all', 'd', 16)}` +
    flow(`M${TX + TR * 0.866 + 8},${TY - 16} C${TX + 110},${TY - 50} ${DATA.x - 60},${DATA.y + 70} ${DATA.x - 6},${DATA.y + 54}`, 'te-ah') + `</g>`,
  // downward: a behaviour, which clears three more gates
  `<g data-id="behaviour">${hex(BX, BY, BR, CELL) + text(BX, BY + 6, 'behaviour', 'k', 18) +
    text(BX, BY + BR + 30, 'and only once accepted', 'd', 16)}` +
    flow(`M${TX + TR * 0.866 + 8},${TY + 16} C${TX + 110},${TY + 52} ${BX - 120},${BY - 36} ${BX - BR * 0.866 - 8},${BY - 6}`, 'te-ah') + `</g>`,
  // the behaviour brings its own renderer
  `<g data-id="renderer">${hex(RX, RY, RR, STEEL) + text(RX, RY + 5, 'renderer', 'k', 15) +
    text(RX, RY + RR + 26, 'its own', 'd', 16) +
    flow(`M${BX + BR * 0.866 + 8},${BY} H${RX - RR * 0.866 - 8}`, 'te-ah')}</g>`,
  // and side-loads a technology only because it is needed
  `<g data-id="tech">${hex(TECH.x, TECH.y, TECH.r, LOAN) + text(TECH.x, TECH.y + 5, 'pixi', 'k', 15) +
    text(TECH.x, TECH.y + TECH.r + 26, 'side-loaded', 'd', 16) +
    ghost(`M${RX + RR * 0.866 + 8},${RY} H${TECH.x - TECH.r * 0.866 - 8}`)}</g>`,
  // the root: which signature each name means
  `<g data-id="root"><rect x="${ROOT.x}" y="${ROOT.y}" width="${ROOT.w}" height="${ROOT.h}" rx="3" fill="var(--panel)" stroke="var(--line-strong)" stroke-width="1.2"/>` +
    text(ROOT.x + 20, ROOT.y + 32, 'ROOT', 'm hy', 16, 'start', 'letter-spacing="3"') +
    `<path d="M${ROOT.x + 14},${ROOT.y + 46} H${ROOT.x + ROOT.w - 14}" stroke="var(--line)" stroke-width="1"/>` +
    row(0, 'surface', '7f3c') + row(1, 'pixi', 'a19b') +
    ghost(`M${ROOT.x - 6},${ROOT.y + 64} H${DATA.x + DATA.w + 8}`) +
    ghost(`M${ROOT.x + 110},${ROOT.y + ROOT.h + 6} C${ROOT.x + 98},${TECH.y - 60} ${TECH.x + 6},${TECH.y - 70} ${TECH.x},${TECH.y - TECH.r - 8}`) + `</g>`,
].join('\n'))
