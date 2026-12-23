// expansion — what a trait expands to, who names it, and what stands meanwhile.
//
// On the left, one trait: a word a creation leaves open. Above it, the thing
// that makes an open trait an ordinary state: its OWN working version. Two
// kinds of part can replace it. Upward, DATA: checked against its signature and
// only ever read, because data cannot run. Downward, a BEHAVIOUR: it runs only
// if this hive already admitted it, and otherwise the own version stands. A
// behaviour brings its OWN renderer, and the library it draws with is LENT by
// the place it opens in, never imported, so no part leans on another. On the
// right, dashed because it is proposed and not built: one signed record that
// names the part for every open place.
//
// Docs: documentation/trait-expansion.md, documentation/configuration-not-adoption.md.
const { hex, CELL, STEEL, marker, flow, ghost, text, note, svg } = require('../../../../presentation/plates/lib.cjs')

// the trait, its own version, and the two kinds of part
const TX = 118, TY = 204, TR = 52
const OX = 118, OY = 62, OR = 32
const DATA = { x: 302, y: 58, w: 148, h: 92 }
const DCX = DATA.x + DATA.w / 2
const BX = 376, BY = 296, BR = 56
// what the behaviour brings, and what it is lent
const RX = 580, RY = 296, RR = 44
const TECH = { x: 762, y: 296, r: 40 }
// the record that would name them all
const CONF = { x: 672, y: 40, w: 254, h: 166 }
const row = (i, name, sig) =>
  text(CONF.x + 20, CONF.y + 72 + i * 32, name, 'k', 16, 'start') +
  text(CONF.x + CONF.w - 20, CONF.y + 72 + i * 32, sig, 'm f', 15, 'end')

const OPEN = 'fill="none" stroke="var(--honey)" stroke-width="2" stroke-dasharray="5 6"'
const LOAN = 'fill="none" stroke="var(--steel)" stroke-width="1.5" stroke-dasharray="5 6"'

module.exports = () => svg('a trait with a working version of its own, replaced either by a part made of data, which is checked and only read, or by a behaviour, which runs only if this hive already admitted it; the behaviour brings its own renderer and is lent the library it draws with; to the right, one signed record naming the part for every open place, proposed and not built', [
  `<defs>${marker('te-ah')}</defs>`,
  // the version already there, which stands whenever nothing fits
  `<g data-id="own">${hex(OX, OY, OR, CELL) + text(OX, OY + 5, 'own', 'k', 15) +
    text(OX + OR + 12, OY - 4, 'already', 'd', 16, 'start') + text(OX + OR + 12, OY + 16, 'works', 'd', 16, 'start') +
    ghost(`M${TX},${TY - TR - 6} V${OY + OR + 8}`)}</g>`,
  // the trait: a word left open
  `<g data-id="trait">${hex(TX, TY, TR, OPEN) + text(TX, TY + 6, 'cigar', 'k', 20) +
    text(TX, TY + TR + 26, 'a word left open', 'd', 18)}</g>`,
  // what each kind must pass
  `<g data-id="bars"><rect x="26" y="306" width="184" height="78" rx="3" fill="var(--panel)" stroke="var(--line-strong)" stroke-width="1.2"/>` +
    text(42, 330, 'BEFORE USE', 'm hy', 13, 'start', 'letter-spacing="2"') +
    text(42, 353, 'data: checked', 'd', 15, 'start') +
    text(42, 375, 'code: and admitted', 'd', 15, 'start') + `</g>`,
  // upward: data, which cannot run
  `<g data-id="data">${note(DATA.x, DATA.y, DATA.w, DATA.h) +
    text(DCX, DATA.y + DATA.h + 26, 'data', 'k', 18) +
    text(DCX, DATA.y + DATA.h + 48, 'only ever read', 'd', 16)}` +
    flow(`M${TX + TR * 0.866 + 8},${TY - 14} C${TX + 110},${TY - 46} ${DATA.x - 60},${DATA.y + 70} ${DATA.x - 6},${DATA.y + 54}`, 'te-ah') + `</g>`,
  // downward: a behaviour, which runs only once admitted
  `<g data-id="behaviour">${hex(BX, BY, BR, CELL) + text(BX, BY + 6, 'behaviour', 'k', 18) +
    text(BX, BY + BR + 28, 'or the own one stands', 'd', 16)}` +
    flow(`M${TX + TR * 0.866 + 8},${TY + 14} C${TX + 110},${TY + 48} ${BX - 120},${BY - 36} ${BX - BR * 0.866 - 8},${BY - 6}`, 'te-ah') + `</g>`,
  // the behaviour brings its own renderer
  `<g data-id="renderer">${hex(RX, RY, RR, STEEL) + text(RX, RY + 5, 'renderer', 'k', 15) +
    text(RX, RY + RR + 26, 'its own', 'd', 16) +
    flow(`M${BX + BR * 0.866 + 8},${BY} H${RX - RR * 0.866 - 8}`, 'te-ah')}</g>`,
  // and the place it opens in lends the library
  `<g data-id="tech">${hex(TECH.x, TECH.y, TECH.r, LOAN) + text(TECH.x, TECH.y + 5, 'pixi', 'k', 15) +
    text(TECH.x, TECH.y + TECH.r + 26, 'lent, not carried', 'd', 16) +
    flow(`M${TECH.x - TECH.r * 0.866 - 8},${TECH.y} H${RX + RR * 0.866 + 8}`, 'te-ah')}</g>`,
  // proposed: one record that names the part for every open place
  `<g data-id="configuration"><rect x="${CONF.x}" y="${CONF.y}" width="${CONF.w}" height="${CONF.h}" rx="3" fill="none" stroke="var(--line-strong)" stroke-width="1.4" stroke-dasharray="6 6"/>` +
    text(CONF.x + 20, CONF.y + 32, 'CONFIGURATION', 'm hy', 14, 'start', 'letter-spacing="2"') +
    `<path d="M${CONF.x + 14},${CONF.y + 46} H${CONF.x + CONF.w - 14}" stroke="var(--line)" stroke-width="1"/>` +
    row(0, 'cigar', '7f3c') + row(1, 'palette', 'a19b') +
    text(CONF.x + CONF.w / 2, CONF.y + 144, 'proposed, not built', 'd', 16) + `</g>`,
].join('\n'))
