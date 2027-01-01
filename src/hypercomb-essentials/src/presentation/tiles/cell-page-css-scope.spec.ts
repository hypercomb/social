import { describe, expect, it } from 'vitest'
import { scopeCellPageCss } from './cell-page-css-scope.js'

const HOST = '#hc-site-view-host'
const scope = (css: string): string => scopeCellPageCss(css, HOST).replace(/\s+/g, ' ').trim()

describe('scopeCellPageCss', () => {
  it('confines an ordinary rule to the host', () => {
    expect(scope('.card { padding: 1rem }')).toBe('#hc-site-view-host .card { padding: 1rem }')
  })

  it('maps the page roots onto the host — the artifact IS the page root', () => {
    expect(scope('body { background: #fff }')).toBe('#hc-site-view-host { background: #fff }')
    expect(scope('html { color: red }')).toBe('#hc-site-view-host { color: red }')
    expect(scope(':root { --bg: #000 }')).toBe('#hc-site-view-host { --bg: #000 }')
    expect(scope('html, body { margin: 0 }')).toBe('#hc-site-view-host, #hc-site-view-host { margin: 0 }')
  })

  it('keeps what is attached to a root compound, so mirrored classes still match', () => {
    expect(scope('body.dark .card { color: #eee }'))
      .toBe('#hc-site-view-host.dark .card { color: #eee }')
    expect(scope('html[data-theme="light"] a { color: #06c }'))
      .toBe('#hc-site-view-host[data-theme="light"] a { color: #06c }')
  })

  it('collapses a chained root pair — html and body are the same element here', () => {
    expect(scope('html body .x { color: red }')).toBe('#hc-site-view-host .x { color: red }')
    expect(scope('html > body { margin: 0 }')).toBe('#hc-site-view-host { margin: 0 }')
  })

  it('merges qualifiers across the collapse — the dark-mode pattern', () => {
    expect(scope('html.dark body { background: #10131a }'))
      .toBe('#hc-site-view-host.dark { background: #10131a }')
    expect(scope('html[data-theme="dark"] body .card { color: #eee }'))
      .toBe('#hc-site-view-host[data-theme="dark"] .card { color: #eee }')
    expect(scope('body.dark, html.dark body { color: #eee }'))
      .toBe('#hc-site-view-host.dark, #hc-site-view-host.dark { color: #eee }')
  })

  it('does not mistake a class or element that merely starts with a root name', () => {
    expect(scope('.bodycopy { color: red }')).toBe('#hc-site-view-host .bodycopy { color: red }')
    expect(scope('body-note { color: red }')).toBe('#hc-site-view-host body-note { color: red }')
  })

  it('splits a selector list without breaking on commas inside :is()/:not()', () => {
    expect(scope(':is(h1, h2) span { margin: 0 }'))
      .toBe('#hc-site-view-host :is(h1, h2) span { margin: 0 }')
  })

  it('recurses into conditional groups', () => {
    expect(scope('@media (min-width: 40em) { .card { display: grid } }'))
      .toBe('@media (min-width: 40em) { #hc-site-view-host .card { display: grid } }')
    expect(scope('@supports (display: grid) { body { display: grid } }'))
      .toBe('@supports (display: grid) { #hc-site-view-host { display: grid } }')
  })

  it('leaves describing at-rules alone', () => {
    expect(scope('@keyframes spin { from { transform: rotate(0) } to { transform: rotate(1turn) } }'))
      .toBe('@keyframes spin { from { transform: rotate(0) } to { transform: rotate(1turn) } }')
    expect(scope('@font-face { font-family: X; src: url(x.woff2) }'))
      .toBe('@font-face { font-family: X; src: url(x.woff2) }')
  })

  it('passes statement at-rules through in place', () => {
    expect(scope('@import url("x.css"); .a { color: red }'))
      .toBe('@import url("x.css"); #hc-site-view-host .a { color: red }')
  })

  it('never treats braces or commas inside strings and comments as structure', () => {
    expect(scope('.a::after { content: "}" } /* .b { x } */ .c { color: red }'))
      .toBe('#hc-site-view-host .a::after { content: "}" } /* .b { x } */ #hc-site-view-host .c { color: red }')
  })

  it('knows an at-rule by what it is, whatever comment stands before it', () => {
    // Everything since the last closing brace is the next rule's head, a comment
    // included. Taken for a selector, the at-rule comes out as `#host @media (…)`
    // and a browser drops it whole, block and all.
    expect(scope('.a { color: red } /* with a pointer */\n@media (hover: hover) { .a:hover { color: blue } }'))
      .toBe('#hc-site-view-host .a { color: red } /* with a pointer */ @media (hover: hover) { #hc-site-view-host .a:hover { color: blue } }')
    expect(scope('/* one */ /* two */\n@supports (display: grid) { body { display: grid } }'))
      .toBe('/* one */ /* two */ @supports (display: grid) { #hc-site-view-host { display: grid } }')
    expect(scope('/* spin */ @keyframes spin { from { opacity: 0 } to { opacity: 1 } }'))
      .toBe('/* spin */ @keyframes spin { from { opacity: 0 } to { opacity: 1 } }')
    expect(scope('/* face */ @font-face { font-family: X; src: url(x.woff2) }'))
      .toBe('/* face */ @font-face { font-family: X; src: url(x.woff2) }')
    expect(scope('/* not known here */ @position-try --below { top: anchor(bottom) }'))
      .toBe('/* not known here */ @position-try --below { top: anchor(bottom) }')
    expect(scope('/* first */ @import url("x.css"); .a { color: red }'))
      .toBe('/* first */ @import url("x.css"); #hc-site-view-host .a { color: red }')
  })

  it('knows one inside a group the same way', () => {
    expect(scope('@media (min-width: 40rem) { .a { color: red } /* wider */ @media (hover: hover) { .a:hover { color: blue } } }'))
      .toBe('@media (min-width: 40rem) { #hc-site-view-host .a { color: red } /* wider */ @media (hover: hover) { #hc-site-view-host .a:hover { color: blue } } }')
    expect(scope('@media print { /* frames */ @keyframes fade { to { opacity: 0 } } }'))
      .toBe('@media print { /* frames */ @keyframes fade { to { opacity: 0 } } }')
  })

  it('still scopes an ordinary rule that a comment stands before', () => {
    expect(scope('/* the page */ :root { --bg: #000 }')).toBe('/* the page */ #hc-site-view-host { --bg: #000 }')
    expect(scope('.a { color: red } /* then */ .b { color: blue }'))
      .toBe('#hc-site-view-host .a { color: red } /* then */ #hc-site-view-host .b { color: blue }')
    expect(scope('/* @media is only a word here */ .a { color: red }'))
      .toBe('/* @media is only a word here */ #hc-site-view-host .a { color: red }')
  })

  it('goes inside @starting-style, whose rules would otherwise reach the whole hive', () => {
    expect(scope('@starting-style { .a { opacity: 0 } }'))
      .toBe('@starting-style { #hc-site-view-host .a { opacity: 0 } }')
    expect(scope('/* on entry */ @starting-style { body { opacity: 0 } }'))
      .toBe('/* on entry */ @starting-style { #hc-site-view-host { opacity: 0 } }')
  })

  it('reads past the comment marks an old page wraps its styles in', () => {
    // `<style><!-- … --></style>`: a browser skips both marks at the top of a sheet.
    expect(scope('<!--\n.a { color: red }\n-->')).toBe('<!-- #hc-site-view-host .a { color: red } -->')
    expect(scope('<!-- @media (hover: hover) { .a:hover { color: blue } } -->'))
      .toBe('<!-- @media (hover: hover) { #hc-site-view-host .a:hover { color: blue } } -->')
    expect(scope('.a { color: red } --> .b { color: blue }'))
      .toBe('#hc-site-view-host .a { color: red } --> #hc-site-view-host .b { color: blue }')
  })

  it('keeps a dollar sign the author wrote, in a selector or in the comment before it', () => {
    expect(scope("a[data-unit='$'] { color: red }")).toBe("#hc-site-view-host a[data-unit='$'] { color: red }")
    expect(scope('a[data-x="$&"] { color: red }')).toBe('#hc-site-view-host a[data-x="$&"] { color: red }')
    expect(scope('/* the $& sign */ .a { color: red }')).toBe('/* the $& sign */ #hc-site-view-host .a { color: red }')
    expect(scope('a[href$=".pdf"] { color: red }')).toBe('#hc-site-view-host a[href$=".pdf"] { color: red }')
  })

  it('is a no-op on empty input', () => {
    expect(scopeCellPageCss('', HOST)).toBe('')
  })
})
