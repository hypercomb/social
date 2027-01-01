// scripts/business-card/card-chat.look.ts
//
// The chat every app shares, in the card page's own ground, ink and accent. The
// colours are the page's variables, so a card's theme reaches the chat too.
// What only this page's chat wears comes after the shared part: your own words
// as a quiet block, a line as a flat cell that lifts and points on, a tick drawn
// as lightly as that pointer, and a Send that is solid only while the box holds
// words. Nothing here answers a hover on a screen that is only touched.

import { interviewCss } from '../../hypercomb-essentials/src/interview/interview-chat.js'

const FACE = 'var(--face)'
const QUICK = 'var(--quick) var(--ease)'

const shared = interviewCss('#chatView', 'card-chat', {
  loud: 'var(--ink)', plain: 'var(--muted)', accent: 'var(--gold-hi)', accentFill: 'var(--gold-hi)', accentInk: 'var(--on-accent)',
  rule: 'var(--line)', sunk: 'var(--lift)',
  voice: `400 1.0625rem/1.5 ${FACE}`, you: `400 1.0625rem/1.45 ${FACE}`, press: `500 1.0625rem/1.3 ${FACE}`,
  note: `400 .8125rem/1.4 ${FACE}`, box: `400 1.0625rem/1.4 ${FACE}`, send: `600 .9375rem/1.25 ${FACE}`,
  boxRadius: 'var(--r-control)', sendRadius: 'var(--r-control)', column: '30.5rem',
})

const own = `
#chatView .card-chat-log p{text-wrap:pretty;unicode-bidi:plaintext}
#chatView .card-chat-log p[data-by="you"]{width:fit-content;max-width:86%;margin-inline-start:auto;padding:.5rem .75rem;border-radius:var(--r-card);background:var(--lift-hi);color:var(--ink);text-align:start}
#chatView .card-chat-press{position:relative;width:calc(100% + 1.5rem);margin-inline:-.75rem;min-height:3.25rem;padding:.875rem .75rem;border-bottom-color:transparent;border-radius:var(--r-card);transition:background ${QUICK},color ${QUICK}}
#chatView .card-chat-press::before{content:"";position:absolute;inset-inline:.75rem;bottom:0;height:.0625rem;background:var(--line)}
#chatView .card-chat-press:not([aria-pressed]){padding-inline-end:2.25rem}
#chatView .card-chat-press:not([aria-pressed])::after{content:"";position:absolute;inset-inline-end:.875rem;top:50%;width:.4375rem;height:.4375rem;border:solid var(--muted);border-width:.09375rem .09375rem 0 0;transform:translateY(-50%) rotate(45deg);opacity:.6;transition:opacity ${QUICK},border-color ${QUICK}}
#chatView .card-chat-press:not([aria-pressed]):dir(rtl)::after{transform:translateY(-50%) rotate(-135deg)}
#chatView .card-chat-press[data-main]:not([aria-pressed])::after{opacity:1;border-color:currentColor}
#chatView .card-chat-press[aria-pressed]{padding-inline-end:.625rem}
#chatView .card-chat-press[aria-pressed]::after{width:.4375rem;height:.875rem;border-width:0 .09375rem .09375rem 0}
#chatView .card-chat-press[aria-pressed="true"]{color:var(--ink)}
#chatView .card-chat-press[aria-pressed="true"]::after{border-color:var(--gold-hi)}
#chatView .card-chat-press:focus-visible{outline-offset:-2px}
#chatView .card-chat-press:active{background:var(--lift-hi)}
@media (hover:hover){
#chatView .card-chat-press:hover{background:var(--lift);border-bottom-color:transparent}
#chatView .card-chat-press:not([aria-pressed]):hover::after{opacity:1;border-color:currentColor}
#chatView .card-chat-told .card-chat-press:hover{background:none;text-decoration-color:currentColor}
}
#chatView .card-chat-press small{margin-inline-start:.25rem}
#chatView .card-chat-told .card-chat-press{width:auto;margin-inline:0;min-height:2.75rem;padding:.5rem 0;color:var(--ink);text-decoration:underline;text-decoration-color:var(--line-firm);text-underline-offset:.25em}
#chatView .card-chat-told .card-chat-press::before,#chatView .card-chat-told .card-chat-press:not([aria-pressed])::after{content:none}
#chatView .card-chat-told .card-chat-press:active{background:none;text-decoration-color:currentColor}
#chatView .card-chat-tell{gap:.375rem;padding:.5rem 1rem .875rem}
#chatView .card-chat-tell textarea{padding:.6875rem .875rem;border:.0625rem solid transparent;unicode-bidi:plaintext;field-sizing:content;transition:background ${QUICK},border-color ${QUICK}}
#chatView .card-chat-tell textarea:focus{background:var(--lift-hi);border-color:rgba(var(--gold-rgb),.65)}
#chatView .card-chat-tell button{padding:0 1.125rem;letter-spacing:.01em;transition:background ${QUICK},color ${QUICK}}
#chatView .card-chat-tell textarea:placeholder-shown+button{background:var(--lift);color:var(--muted)}
#chatView .card-chat-tell button:active{opacity:.85}
@media (forced-colors:active){#chatView .card-chat-press[aria-pressed="false"]::after{visibility:hidden}}
`

export const css = shared + own
