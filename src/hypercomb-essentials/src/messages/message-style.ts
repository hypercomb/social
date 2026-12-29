// messages/message-style.ts
//
// THE LOOK OF PRIVATE MESSAGES: flat and quiet, one ground, hairlines where
// frames would be, corners on the shape ladder (control 2px, card 3px). Colour
// is by role (the shell's inks, lines and tints, with a fallback of its own
// for each), and one identity, a cold blue, for what is yours and what can be
// pressed. It is taken deep under a bright look.
//
// One stylesheet, injected once, in the light DOM under the `hc-msg` prefix.
// Nothing here loads anything (T7). Pure: it exports and never registers.

import { interviewCss } from '../interview/interview-chat.js'
import { CHAT_MARK } from './message-chat.js'

const STYLE_ID = 'hc-msg-style'
const READ = 'var(--hc-read,var(--hc-font,system-ui,-apple-system,"Segoe UI",sans-serif))'

const CHAT = interviewCss('.hc-msg', CHAT_MARK, {
  loud: 'var(--ms-loud)', plain: 'var(--ms-quiet)', accent: 'var(--ms-accent)', accentFill: 'var(--ms-accent)', accentInk: 'var(--ms-on-accent)',
  rule: 'var(--ms-line)', sunk: 'var(--ms-tint)',
  voice: `400 1.0625rem/1.5 ${READ}`, you: `400 1.0625rem/1.45 ${READ}`, press: `500 1.0625rem/1.3 ${READ}`,
  note: `400 .8125rem/1.4 ${READ}`, box: `400 1.0625rem/1.4 ${READ}`, send: `600 .9375rem/1.25 ${READ}`,
  boxRadius: 'var(--ms-control)', sendRadius: 'var(--ms-control)', column: '34rem',
})

const STYLE = `
.hc-msg{
  --ms-ink:var(--hc-panel-ink,227,237,245);--ms-pane:var(--hc-panel-pane,10,13,17);--ms-deepen:var(--hc-deepen,0%);
  --ms-ground:var(--md-surface,rgb(var(--ms-pane)));
  --ms-loud:var(--hc-window-ink-loud,rgba(var(--ms-ink),0.96));--ms-plain:var(--hc-window-ink-plain,rgba(var(--ms-ink),0.86));
  --ms-quiet:var(--hc-window-ink-quiet,rgba(var(--ms-ink),0.68));
  --ms-line:var(--hc-window-line,rgba(var(--ms-ink),0.14));--ms-tint:var(--hc-window-tint,rgba(var(--ms-ink),0.05));--ms-tint-strong:var(--hc-window-tint-strong,rgba(var(--ms-ink),0.1));
  --ms-accent:color-mix(in srgb,rgb(116,190,255),rgb(var(--ms-ink)) var(--ms-deepen));--ms-on-accent:rgb(var(--ms-pane));
  --ms-control:var(--hc-radius-control,2px);--ms-card:var(--hc-radius-card,3px);
  position:absolute;inset:0;display:flex;flex-direction:column;min-height:0;box-sizing:border-box;padding-bottom:var(--ms-keyboard,0px);
  background:var(--ms-ground);color:var(--ms-plain);font:400 1rem/1.45 ${READ};-webkit-text-size-adjust:100%;text-size-adjust:100%}
@media (prefers-color-scheme:light){:root:not([data-theme]) .hc-msg{--ms-ink:var(--hc-panel-ink,26,33,48);--ms-pane:var(--hc-panel-pane,253,254,255);--ms-deepen:var(--hc-deepen,46%)}}
.hc-msg *,.hc-msg *::before,.hc-msg *::after{box-sizing:border-box}
.hc-msg [hidden]{display:none!important}
.hc-msg :focus-visible{outline:2px solid var(--ms-accent);outline-offset:-2px}
.hc-msg button{font:inherit;color:inherit;cursor:pointer;touch-action:manipulation}
.hc-msg-hidden{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}

.hc-msg-head{flex:none;display:grid;grid-template-columns:1fr auto 1fr;align-items:stretch;min-height:3.25rem;border-bottom:1px solid var(--ms-line)}
.hc-msg-back{justify-self:start;padding:0 1rem;border:0;background:none;color:var(--ms-quiet)!important}
.hc-msg-tabs{display:flex}
.hc-msg-tab{position:relative;padding:0 1rem;border:0;background:none;color:var(--ms-quiet)!important;font-weight:500!important}
.hc-msg-tab[aria-selected="true"]{color:var(--ms-loud)!important;box-shadow:inset 0 -2px 0 var(--ms-accent)}
.hc-msg-tab[data-unread]:not([data-unread=""])::after{content:attr(data-unread);margin-inline-start:.4rem;color:var(--ms-accent);font-size:.8125rem;font-variant-numeric:tabular-nums}

.hc-msg-chatview{flex:1 1 auto;min-height:0;display:flex;flex-direction:column}
.hc-msg-messages{flex:1 1 auto;min-height:0;display:flex}
.hc-msg-list,.hc-msg-open{flex:1 1 0;min-width:0;min-height:0;display:flex;flex-direction:column}
.hc-msg-messages[data-at="list"] .hc-msg-open,.hc-msg-messages:not([data-at="list"]) .hc-msg-list{display:none}
.hc-msg-rows,.hc-msg-page,.hc-msg-lines{flex:1 1 auto;min-height:0;overflow:hidden auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--ms-line) transparent}
.hc-msg-page,.hc-msg-lines{padding:1rem max(1rem,calc(50% - 17rem))}
.hc-msg-row{appearance:none;display:block;width:100%;min-height:4.25rem;padding:.75rem 1rem;border:0;border-bottom:1px solid var(--ms-line);border-radius:0;background:none;text-align:start}
.hc-msg-page .hc-msg-row{padding-inline:0}
.hc-msg-row-top{display:flex;align-items:baseline;gap:.75rem}
.hc-msg-row b{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500;font-size:1.0625rem;color:var(--ms-loud)}
.hc-msg-row small{flex:none;font-size:.8125rem;color:var(--ms-quiet)}
.hc-msg-row-last{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.9375rem;color:var(--ms-quiet)}
.hc-msg-row[data-unread] b{font-weight:700}
.hc-msg-row[data-unread] small{color:var(--ms-accent)}
.hc-msg-row[data-unread] .hc-msg-row-last{color:var(--ms-loud)}
.hc-msg-row[aria-current]{background:var(--ms-tint);box-shadow:inset 2px 0 0 var(--ms-accent)}
.hc-msg-row:active{background:var(--ms-tint-strong)}
@media (hover:hover){.hc-msg-row:hover{background:var(--ms-tint)}.hc-msg-back:hover,.hc-msg-tab:hover{color:var(--ms-loud)!important}}

.hc-msg-ask{margin:1.25rem 0 .75rem;font-size:1.25rem;line-height:1.35;color:var(--ms-loud);text-wrap:balance}
.hc-msg-ask:first-child{margin-top:0}
.hc-msg-words{margin:.75rem 0;color:var(--ms-quiet);text-wrap:pretty}
.hc-msg-rows>.hc-msg-words{padding-inline:1rem}
.hc-msg-field{appearance:none;display:block;width:100%;min-height:3rem;margin:0;padding:.75rem .875rem;border:0;border-radius:var(--ms-control);background:var(--ms-tint);color:var(--ms-loud);font:400 1.0625rem/1.4 ${READ};resize:none}
.hc-msg-field::placeholder{color:var(--ms-quiet);opacity:1}
.hc-msg-line{appearance:none;display:block;min-height:2.75rem;padding:.5rem 0;border:0;background:none;color:var(--ms-accent)!important;font-weight:500!important;text-align:start}

.hc-msg-title{flex:none;display:flex;align-items:baseline;gap:.75rem;padding:.75rem max(1rem,calc(50% - 17rem));border-bottom:1px solid var(--ms-line)}
.hc-msg-title h2{flex:0 1 auto;min-width:0;margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:1.0625rem;font-weight:600;color:var(--ms-loud)}
.hc-msg-title small{flex:1 1 0;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.8125rem;color:var(--ms-quiet)}
.hc-msg-day{margin:1.25rem 0 .5rem;font-size:.8125rem;color:var(--ms-quiet)}
.hc-msg-day:first-child{margin-top:0}
.hc-msg-said{margin:0;padding:.125rem 0}
.hc-msg-said:has(.hc-msg-by){margin-top:.75rem}
.hc-msg-by{display:flex;align-items:baseline;gap:.5rem;font-size:.8125rem;color:var(--ms-quiet)}
.hc-msg-by b{font-weight:600;color:var(--ms-plain)}
.hc-msg-said[data-mine] .hc-msg-by b{color:var(--ms-accent)}
.hc-msg-said p{margin:0;font-size:1.0625rem;color:var(--ms-loud);white-space:pre-wrap;overflow-wrap:anywhere;unicode-bidi:plaintext}
.hc-msg-said[data-mine]{padding-inline-start:.75rem;border-inline-start:2px solid var(--ms-accent)}

.hc-msg-finish{flex:none}
.hc-msg-finish .hc-msg-field{border-top:1px solid var(--ms-line);border-radius:0;padding:.875rem max(1rem,calc(50% - 17rem));background:none;overflow:hidden auto}
.hc-msg-told{margin:0;padding:.5rem max(1rem,calc(50% - 17rem));font-size:.9375rem;color:var(--ms-loud)}
.hc-msg-told:empty{display:none}
.hc-msg-go{appearance:none;display:block;width:100%;min-height:3.5rem;padding:.75rem 1rem;border:0;border-radius:0;background:var(--ms-accent);color:var(--ms-on-accent)!important;font-weight:600!important;font-size:1.0625rem!important}
.hc-msg-go.is-quiet{background:var(--ms-tint);color:var(--ms-plain)!important}
.hc-msg-go:disabled{opacity:.6;cursor:default}

@media (min-width:52rem){
.hc-msg-messages:not([data-at="start"]) .hc-msg-list{display:flex;flex:0 0 20rem;border-inline-end:1px solid var(--ms-line)}
.hc-msg-messages[data-at="list"] .hc-msg-open{display:flex}
}
.hc-msg .${CHAT_MARK}-log p[data-by="you"]{width:fit-content;max-width:86%;margin-inline-start:auto;text-align:start;unicode-bidi:plaintext}
`

/** Put the styles in the document, once. */
export function layMessageStyle(): void {
  if (document.getElementById(STYLE_ID)) return
  const sheet = document.createElement('style')
  sheet.id = STYLE_ID
  sheet.textContent = STYLE + CHAT
  document.head.append(sheet)
}
