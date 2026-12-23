// Shared renderer for resolved, host-selected trait values.
export function applySkin(style){
  if(!style)return
  const root=document.documentElement
  root.style.setProperty('--ink',style.ink)
  root.style.setProperty('--wash',style.wash)
  root.style.setProperty('--font',style.font)
  root.dataset.tiles=style.layout
  root.dataset.frame=style.frame
  document.getElementById('mark').textContent=style.glyph
}
export const skinCSS=`
:root{--ink:#11574f;--wash:#edf6f3;--font:system-ui}
.identityHex{display:inline-block;flex:none;width:17px;height:19px;background:#90999f;clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%);vertical-align:middle;margin-inline:6px}
.identityHex.proven{background:#126bd9}
.identityHex.proven:after{content:'';display:block;width:8px;height:4px;border:solid white;border-width:0 0 2px 2px;transform:translate(4px,5px) rotate(-45deg)}
#mark{color:var(--ink);font:1.35em/1 system-ui;margin-right:6px}
h1,h2,#heading,.brand,strong{font-family:var(--font);color:var(--ink)}
#metrics,#send:not(:disabled),#replySend,.primary,#joinButton{background:var(--ink);color:white}
#intro .quick .pick,nav [aria-selected=true]{color:var(--ink)}
header{border-color:var(--ink)}
.user,.bubble.my,#intro .quick .pick:hover{background:var(--wash)}
#qr{background:white;padding:8px;border-radius:8px;margin:12px auto}
[data-frame=border] #qr{outline:4px solid var(--ink)}
[data-frame=poster] #invite{background:var(--wash);border-top:8px solid var(--ink)}
[data-frame=poster] #invite h1{font-size:2.15em}
[data-tiles=cards] #intro .quick .pick,[data-tiles=grid] #intro .quick .pick{border:1px solid var(--ink);background:var(--wash);padding:12px;border-radius:14px;margin:6px 0}
[data-tiles=grid] #intro .quick,[data-tiles=grid] #feed,[data-tiles=grid] #board.gallery{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
[data-tiles=grid] article{min-width:0;padding:12px;overflow-wrap:anywhere}
[data-tiles=cards] article,[data-tiles=cards] #board article{background:var(--wash);border-left:4px solid var(--ink)}
`
