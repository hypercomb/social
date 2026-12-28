import {skinCSS,applySkin} from './meeting-skin.js'
import {contracts} from './session-contract.js'

export function meetingChat(){
  const nonce=crypto.randomUUID()
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
<title>Community session · Hypercomb</title><style nonce="${nonce}">
*{box-sizing:border-box}body{margin:0;background:#fff;color:#192725;font:16px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
button,textarea,input,select{font:inherit;color:inherit}button{cursor:pointer;border:none;background:none;min-height:44px;padding:0 10px;font-size:14px;font-weight:530}
button:focus-visible,select:focus-visible{outline:2px solid #157667;outline-offset:-2px}
button:disabled{opacity:.45}button:hover{background:#eff5f3;border-radius:10px}
[hidden]{display:none!important}main{height:100vh;height:100dvh;display:flex;flex-direction:column;margin:auto;max-width:800px}
header,nav,.tools,.line,.head{display:flex;align-items:center;gap:6px}
header{flex:none;padding:calc(8px + env(safe-area-inset-top)) 15px 8px;border-bottom:1px solid #e9eceb;justify-content:space-between}
.brand{font-weight:660;letter-spacing:-.6px;font-size:19px;display:flex;align-items:center;gap:8px}
nav{padding:3px;border-radius:14px;background:#f1f4f3;gap:0}nav button{min-height:36px;padding:0 13px;color:#586762;border-radius:11px}
nav [aria-selected=true]{background:white;box-shadow:0 1px 4px #0f23181a;color:#0c594e;font-weight:620}
#thread,#views{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:16px clamp(16px,4vw,36px);min-height:0;scrollbar-width:thin}
#thread{display:flex;flex-direction:column;gap:19px}
#thread>*{flex:none}p{margin:0;overflow-wrap:anywhere;white-space:pre-wrap}
.assistant{max-width:96%;line-height:1.6}.user{align-self:flex-end;border-radius:20px 20px 5px 20px;padding:10px 16px;background:#e7f3ef;color:#133d36;max-width:87%}
footer{padding:6px 14px calc(8px + env(safe-area-inset-bottom));background:white}
form{border:1px solid #d2dcd8;border-radius:24px;box-shadow:0 3px 16px #2b443a0c;padding:11px 10px 8px}
form:focus-within{border-color:#8ea8a1}textarea{border:0;outline:0;resize:none;width:100%;display:block;min-height:38px;max-height:132px;padding:2px 7px;background:none}
.tools{justify-content:space-between}.tools button{border-radius:24px;min-height:39px}.tools #browse{padding:0 8px;display:flex;align-items:center;gap:6px}
#send{background:#0b574b;color:white;width:40px;height:40px;display:grid;place-items:center;margin-left:3px}
#send:disabled{opacity:1;color:#87948f;background:#eef1f0}
#model{margin-left:auto;min-width:0;max-width:50%;width:auto;padding:4px;background:none;color:#55645f;border:0;font-size:13px;min-height:40px}
#status{font-size:12px;color:#647571;text-align:center;padding-top:8px}
small{font-size:13px;color:#63716e}#thread .pick{margin:0;align-self:stretch;border-block:1px solid #dee6e3}
.pick,.option{width:100%;display:flex;justify-content:space-between;align-items:center;text-align:left;min-height:56px;padding:13px 3px;gap:12px;font-size:16px}
.pick:after,.option:after{content:'›';font-size:22px;color:#528277}
.option+.option{border-top:1px solid #e1e8e5}.option span{overflow-wrap:anywhere}.option small{display:block;margin-top:2px}
h3{font-size:13px;letter-spacing:.25px;color:#476c63;margin:20px 0 4px}
#views article{border-top:1px solid #e2e7e5;padding:18px 0}article p{margin:4px 0}#views select{max-width:100%;border:0;background:transparent;font-weight:600}
#views .line{justify-content:space-between;margin:4px 0 16px}#views button{color:#115c4f}
#busy{font-size:14px;color:#657c76;padding:0 20px 6px}

.photo{display:block;width:100%;max-height:64vh;object-fit:contain;border-radius:12px;margin:8px auto}
#thread .photo{max-width:380px;max-height:32vh}
.remember{text-align:center;font:italic 28px/1.25 Georgia,serif;color:#355648;margin:28px auto}
#board .tribute{margin:14px 0;padding:24px 22px;border:0;background:#f8f6ef;border-radius:13px;font:19px/1.65 Georgia,serif;color:#394b42;overflow-wrap:anywhere}
.tribute small{display:block;margin-top:14px;font:italic 16px Georgia,serif}
.stamp{display:block;margin-top:16px}.right{text-align:right}.bubble{margin:5px 0 10px;max-width:85%;width:fit-content;padding:9px 15px;border-radius:5px 18px 18px;background:#eff3f1}
.bubble.my{margin-left:auto;border-radius:18px 5px 18px 18px;background:#def1e9}
#reply{padding:6px 14px calc(10px + env(safe-area-inset-bottom))}
#replyForm{display:flex;align-items:center;gap:6px;padding:6px}
#groupText{min-width:0;flex:1;padding:0 12px;border:0;outline:none;background:none}
#replySend{background:#11574c;color:white;padding:0 18px;border-radius:24px}
@media(max-width:360px){.brand{font-size:17px}nav button{padding:0 9px}header{padding-inline:10px}footer{padding-inline:8px}}
${skinCSS}
.choices{width:100%;max-width:540px;align-self:flex-start}
.choices .option{min-height:46px;padding:9px 2px;color:var(--ink);font-size:15px}
.choices h3{margin:10px 0 2px}.choices h3:first-child{margin-top:0}
#thread small{line-height:1.45;max-width:540px}
#thread .assistant{max-width:570px}
#thread .pick{min-height:44px;font-size:15px;color:var(--ink)}
#thread .user{background:var(--wash)}
#thread .receipt{color:var(--ink);font-size:14px}
#thread .photo{margin-left:0}
#thread .choices .option:hover{background:var(--wash)}
.deck{align-self:stretch;max-width:570px}
.deckHead{display:flex;align-items:center;gap:2px}.deckHead small{margin-right:auto}
.deckHead button{color:var(--ink);min-width:44px}.deckHead .step{font-size:24px}
.cards{position:relative;display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;padding:4px 0 10px;overscroll-behavior-x:contain}
.cards:focus-visible{outline:2px solid var(--ink);outline-offset:2px;border-radius:18px}
.card{flex:0 0 86%;min-width:0;scroll-snap-align:center;display:flex;flex-direction:column;gap:8px;padding:16px;border:1px solid #d5e0dc;border-radius:18px;background:white}
.listed .cards{flex-direction:column;overflow:visible}.listed .card{flex:none}.listed .step{display:none}
.card h4{margin:0;font:600 19px/1.3 var(--font);color:var(--ink)}
.state.ready{color:var(--ink);font-weight:600}
.sheet{flex:1;display:grid;align-content:start;gap:10px;padding:12px 14px;border-radius:12px;background:var(--wash)}
.trait small{display:block;text-transform:capitalize}
.held.open{color:#7c8a86;font-style:italic}
.swatch{display:inline-block;width:22px;height:22px;margin-right:8px;border-radius:6px;border:1px solid #0002;vertical-align:middle}
.chips{display:flex;flex-wrap:wrap;gap:6px}.chip{padding:2px 10px;border:1px solid #c8d6d1;border-radius:14px;background:white;font-size:14px}
.chip.on{background:var(--ink);border-color:var(--ink);color:white}
.attach{width:100%;border-radius:22px}.primary.attach:hover{background:var(--ink);opacity:.9}
.card{opacity:.55;transition:opacity .2s}.card.using,.listed .card{opacity:1}.card.using{border-color:var(--ink)}
.asking{outline:2px solid var(--ink);outline-offset:6px;border-radius:6px}
.question{font-weight:600;color:var(--ink)}
button.chip{min-height:34px;font-size:14px;color:inherit}button.chip.on{color:white}.kinds{margin:2px 0 6px}.worn{letter-spacing:.3px;text-transform:uppercase;font-size:11px}
#thread.plain>.assistant,#thread.plain>.choices,#thread.plain>.deck,#thread.plain>.pick,#thread.plain>small:not(.stamp),#thread.plain>.user:not(.sent){display:none}
#thread .heading{align-self:center;margin:6px 0 -6px;font-weight:600;color:var(--ink)}
#thread .bubble{margin:0}#thread .stamp{margin:0 0 -14px}
.failed{opacity:.5}.failed:after{content:' · not sent';font-size:12px}
#assist{color:#55645f;font-size:13px}#assist[aria-pressed=true]{color:var(--ink)}
.together{min-height:0;padding:4px 0;text-align:left;font-size:13px;color:var(--ink)}
#directory{flex:1;overflow:auto;padding:16px 20px;min-height:0}
#directory h2{margin:0 0 4px;font-size:20px}
#directory input[type=search]{width:100%;padding:10px 14px;margin:14px 0;border:1px solid #cedbd7;border-radius:14px}
#roster label{display:flex;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid #e3ece8;overflow-wrap:anywhere}
#roster input{width:18px;height:18px;accent-color:var(--ink);flex:none}
#roster small{display:block}
#account{display:flex;min-width:0;align-items:center;font-size:16px;font-weight:600;padding:0 4px}
#username{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
nav{flex:none}
#domainTools button{color:var(--ink);padding:0 12px 0 0}
#domainTools small{display:block}
#roster .person{display:flex;align-items:center;border-bottom:1px solid #e3ece8}
#roster .person label{border:none;min-width:0}
#roster .ownHex{display:grid;place-items:center;min-width:44px}
#showPeople{background:var(--ink);color:white;border-radius:22px;padding:0 18px}
#directory .line{flex-wrap:wrap;justify-content:space-between}
#directory button:not(#showPeople),#clearFilter{color:var(--ink);padding:0}
#clearFilter{display:block;text-align:left;overflow-wrap:anywhere}
@media(max-width:400px){nav button{padding-inline:8px;font-size:13px}header{padding-inline:8px}.brand{font-size:16px}#mark{margin-right:2px}}
@media(max-width:330px){#mark{display:none}nav button{padding-inline:6px}}
</style></head><body><main>
<header><div id="brand" class="brand"><span id="mark">⬢</span>Hypercomb</div>
<button id="account" hidden><span id="username"></span><span id="myHex" class="identityHex" aria-hidden="true"></span></button>
<nav hidden><button id="chat" aria-selected="true">Chat</button><button id="view" aria-selected="false">Views</button><button id="people" aria-selected="false" hidden>People</button></nav></header>
<section id="thread" role="log" aria-label="Conversation"></section>
<section id="directory" hidden><h2>People</h2><p>Select whose posts to see in Views. Only your screen changes.</p>
<div id="domainTools" hidden><p id="domainState"></p><button id="verify">Verify my domain</button><button id="domainEdit">Change</button><button id="domainRemove">Remove</button><small id="verification" role="status"></small></div>
<input id="findPeople" type="search" placeholder="Search names or domains" aria-label="Search names or domains">
<div class="line"><button id="everyone">Clear selection</button><button id="chatPeople" disabled>Chat with them</button><button id="showPeople">Show all posts</button></div>
<div id="roster"></div></section>
<section id="views" hidden><div class="line"><select id="layout" aria-label="Meeting view"></select><button id="refresh">Refresh</button></div><button hidden id="clearFilter"></button><div id="board"></div></section>
<div id="busy" role="status">Joining…</div>
<footer hidden><form><textarea rows="1" maxlength="4000" aria-label="Message" placeholder="Message Hypercomb…"></textarea>
<div class="tools"><button type="button" id="browse"><svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 5h1m4 0h9M3 10h1m4 0h9M3 15h1m4 0h9"/></svg>Actions</button>
<button type="button" id="assist" aria-pressed="true" hidden>Assistant</button>
<select id="model" aria-label="Chat model"><option value="">Guided chat</option></select>
<button id="send" aria-label="Send" disabled><svg width="21" height="21" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M10 17V3m-6 6 6-6 6 6"/></svg></button></div></form><div id="status"></div></footer><div id="reply" hidden><form id="replyForm"><input aria-label="Group message" id="groupText" maxlength="500" placeholder="Message everyone…" required><button id="replySend">Send</button></form><small role="status" id="replyStatus"></small></div>
</main><script nonce="${nonce}">const __name=fn=>fn;(${client.toString()})((${contracts.toString()})(),(${applySkin.toString()}))</script></body></html>`,
  {headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; img-src data: blob:; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'; connect-src 'self' https:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}})
}

function client({valid,longest,complete,catalog,template,fits,token},skin){
 const $=id=>document.getElementById(id)
 const thread=$('thread'),box=document.querySelector('textarea'),footer=document.querySelector('footer')
 const hex=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),b=>b.toString(16).padStart(2,'0')).join('')
 const pass=location.hash.slice(1)||sessionStorage.getItem('meeting-pass')
 // The pass leaves the address bar; the place stays, so a reload is still the app.
 history.replaceState(null,'',location.pathname+(new URLSearchParams(location.search).has('session')?'?session':''))
 const device=localStorage.getItem('meeting-device')||hex(32)
 localStorage.setItem('meeting-device',device)
 const state={}
 let draft=null,busy=false,lastPrompt=''
 const suspended=[]
 const create=(parent,tag,text='',cls='')=>{
   const n=document.createElement(tag);n.className=cls;n.textContent=text;parent.append(n);return n
 }
 const action=(parent,text,fn,cls='')=>{
   const b=create(parent,'button',text,cls);b.type='button';b.onclick=()=>{if(!busy)fn()};return b
 }
 function bottom(){thread.scrollTop=thread.scrollHeight}
 function say(text,mine=false){
   if(mine)clearChoices()
   const n=create(thread,'p',text,mine?'user':'assistant')

   bottom();return n
 }
 function resize(){
   box.style.height='auto';box.style.height=Math.min(box.scrollHeight,132)+'px'
   $('send').disabled=busy||!box.value.trim()
 }
 function status(){
   const ai=$('model').value
   $('status').textContent=!state.views?'A nickname is fine.':ai?'OpenRouter · $'+(Math.floor(state.remaining/1000)/1000).toFixed(3).replace(/(\.\d\d)0$/,'$1')+' shared AI left':'Guided chat · No AI credits used'
   $('browse').disabled=$('model').disabled=busy||addingDomain
   resize()
 }
 async function api(action,data={}){
   const r=await fetch('/session',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'omit',redirect:'error',
     signal:AbortSignal.timeout(75000),body:JSON.stringify({pass,device,action,conversations:talk?.address&&action!=='ask'?[talk.address]:undefined,...data})})
   const result=await r.json()
   if(action==='challenge'&&r.ok)return result
   if(result.identify){
     skin(result.style)
     footer.hidden=false
     $('view').parentElement.hidden=true
     $('browse').hidden=$('model').hidden=true
     box.placeholder='Username…'
     if(data.profile)say('Please use a username of up to 60 characters.')
     else{
       say('Welcome! What username would you like to use?')
       create(thread,'small','Your username appears beside your posts and in People. The host can keep contributions after the meeting.')
     }
     status()
     return null
   }
   if(!r.ok) {if(r.status===429)$('model').value='';throw Error(result.error||'Could not reach the meeting.')}
   if(result.style)skin(result.style)
   if(action!=='join'&&result.allowed&&state.accessVersion!==result.accessVersion){
     const selected=state.views[$('layout').selectedIndex]?.meaning
     await api('join')
     if(state.views.some(v=>v.meaning===selected))$('layout').selectedIndex=state.views.findIndex(v=>v.meaning===selected)
     if(!draft&&($('choices')||$('waiting'))){$('waiting')?.remove();clearChoices();browse()}
     if(draft&&!remote.has(draft.need)&&!state.allowed.includes(draft.need.meaning)){
       draft.panel?.remove();draft=null;say('Access changed. Choose another action.')
     }
     return result
   }
   Object.assign(state,result)
   talkSync();knock()
   if(state.profile)paintAccount()
   if(result.views)$('layout').replaceChildren(...state.views.map(v=>new Option(v.title)))
   if(!state.canAsk)$('model').value=''
   return result
 }
 let choices=[]
 function clearChoices(){
   $('choices')?.remove();choices=[]
 }
 function list(title,items){
   clearChoices()
   if(!items.length){say('There are no actions available yet. Ask the host for access.');return}
   const options=create(thread,'div','','choices');options.id='choices'
   options.setAttribute('aria-label',title)
   choices=items
   let group=''
   for(const [index,item] of items.entries()){
     if(item.group&&group!==item.group){group=item.group;create(options,'h3',group)}
     const b=action(options,'',()=>choose(item),'option')
     const label=create(b,'span',(index+1)+'. '+item.name)
     if(item.detail)create(label,'small',item.detail)
   }
   bottom()
   if(options.offsetHeight>thread.clientHeight*.8)thread.scrollTop=options.offsetTop-thread.offsetTop-40
 }
 function choose(item){
   clearChoices()
   return item.pick()
 }
 function mode(views){
   $('directory').hidden=true;$('people').setAttribute('aria-selected','false')
   $('views').hidden=!views;thread.hidden=footer.hidden=views
   if(!views)$('reply').hidden=true
   $('view').setAttribute('aria-selected',String(views));$('chat').setAttribute('aria-selected',String(!views))
   if(!views)bottom()
 }
 // Local HTTP over private Wi-Fi lacks SubtleCrypto on many phones.
 // Keep the digest on the device even there. No draft is sent for hashing.
 async function digest(text){
   const bytes=new TextEncoder().encode(text)
   if(crypto.subtle)return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')
   const rotr=(x,n)=>x>>>n|x<<(32-n)
   const constants=[],h=[]
   for(let p=2;constants.length<64;p++){
     let prime=true
     for(let d=2;d*d<=p;d++)if(p%d===0){prime=false;break}
     if(!prime)continue
     if(h.length<8)h.push(Math.floor(Math.sqrt(p)*4294967296)|0)
     constants.push(Math.floor(Math.cbrt(p)*4294967296)|0)
   }
   const padded=new Uint8Array(Math.ceil((bytes.length+9)/64)*64)
   padded.set(bytes);padded[bytes.length]=128
   const view=new DataView(padded.buffer)
   view.setUint32(padded.length-4,bytes.length*8)
   for(let off=0;off<padded.length;off+=64){
     const w=new Int32Array(64)
     for(let i=0;i<16;i++)w[i]=view.getInt32(off+i*4)
     for(let i=16;i<64;i++){
       const x=w[i-15],y=w[i-2]
       w[i]=w[i-16]+(rotr(x,7)^rotr(x,18)^x>>>3)+w[i-7]+(rotr(y,17)^rotr(y,19)^y>>>10)
     }
     let [a,b,c,d,e,f,g,z]=h
     for(let i=0;i<64;i++){
       const t=z+(rotr(e,6)^rotr(e,11)^rotr(e,25))+((e&f)^(~e&g))+constants[i]+w[i]
       const u=(rotr(a,2)^rotr(a,13)^rotr(a,22))+((a&b)^(a&c)^(b&c))
       z=g;g=f;f=e;e=(d+t)|0;d=c;c=b;b=a;a=(t+u)|0
     }
     ;[a,b,c,d,e,f,g,z].forEach((x,i)=>h[i]=(h[i]+x)|0)
   }
   return h.map(x=>(x>>>0).toString(16).padStart(8,'0')).join('')
 }
 async function postExternal(need,values,quiet){
   const {name,access}=remote.get(need)
   if(access!=='write')throw Error('This pool does not accept public posts.')
   const body=JSON.stringify(values,Object.keys(values).sort())
   const member=await digest(body),address=await digest(need.meaning)
   const shape=await digest(JSON.stringify(need))
   const r=await fetch('https://'+name+'/'+address+'/'+member,{
     method:'PUT',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',
     headers:{'Content-Type':'application/json','If-Match':'"'+shape+'"'},body,signal:AbortSignal.timeout(12000)
   })
   if(r.status===412)throw Error('The fields changed. Cancel and explore the domain again before posting.')
   if(!r.ok||!r.body)throw Error('The domain did not confirm the post. Your draft is still here.')
   const receipt=r.body.getReader(),decoder=new TextDecoder()
   let text=''
   while(text.length<=66){
     const chunk=await receipt.read()
     if(chunk.done)break
     text+=decoder.decode(chunk.value)
   }
   if(text.trim()!==member)throw Error('I couldn’t verify the receipt. Check the pool before retrying.')
   if(quiet)return
   say('Published to '+need.meaning+' on '+name+'.')
   action(thread,'View published record',()=>publicView(need,[member]),'pick')
 }
 function key(need){return JSON.stringify([domain(need),remote.get(need)?.access,need])}


 // Keep discovery on the guest device. A public catalog cannot extend the
 // meeting's write permissions, redirect a draft or choose an AI endpoint.
 const followsKey='hypercomb-session:follow'
 const validHost=name=>typeof name==='string'&&name.length<=253&&/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(name)&&!/\.(?:localhost|local|internal|lan|home|arpa)$/.test(name)
 const saved=JSON.parse(localStorage.getItem(followsKey)||'[]')
 const follows=new Set(saved.filter(o=>typeof o==='string'&&o.startsWith('https://')&&validHost(o.slice(8))).map(o=>o.slice(8)))
 const results=new Map()
 const recentKey='meeting-domain'
 let lastDomain=sessionStorage.getItem(recentKey)||''
 function remember(name){lastDomain=name;sessionStorage.setItem(recentKey,name)}
 function saveFollows(){localStorage.setItem(followsKey,JSON.stringify([...follows].map(n=>'https://'+n)))}
 async function publicText(name,path,integrity){
   const response=await fetch('https://'+name+'/'+path,{method:'GET',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
     cache:'no-store',signal:AbortSignal.timeout(8500),...(integrity?{integrity}:{})})
   if(response.status===404||response.status===204)return ''
   if(!response.ok||!response.body)throw Error('Unavailable')
   const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true})
   let size=0,text=''
   for(;;){
     const {value,done}=await reader.read()
     if(done)return text+decoder.decode()
     size+=value.length
     if(size>24000){await reader.cancel();throw Error('Publication too large')}
     text+=decoder.decode(value,{stream:true})
   }
 }
 async function publicActions(name){
   // SHA-256 of "requirements:records", the pilot's discovery pool.
   const listing=await publicText(name,'7c20f50d00521b35f9b56a91e16831ae4dca72a9ff083dd5e6c9e91448437cfa/?held')
   const signatures=[...new Set(listing.trim().split(/\s+/).filter(Boolean))]
   if(signatures.length>20||signatures.some(s=>!/^[a-f0-9]{64}$/.test(s)))throw Error('Invalid pool')
   const rows=await Promise.all(signatures.map(async sig=>{
     const integrity='sha256-'+btoa(String.fromCharCode(...sig.match(/../g).map(pair=>parseInt(pair,16))))
     const raw=await publicText(name,sig,integrity)
     if(await digest(raw)!==sig)throw Error('Signature mismatch')
     const row=JSON.parse(raw)
     if(!['write','session','read'].includes(row.access))throw Error('Unsupported action')
     return row
   }))
   if(!rows.length)return []
   const needs=catalog(rows.map(r=>r.need))
   for(const need of needs)shapes.set(need,await digest(JSON.stringify(template(need))))
   return needs.map((need,index)=>{
     const same=state.offers.find(n=>domain(n)===name&&JSON.stringify(n)===JSON.stringify(need))
     if(same && rows[index].access==='session')return same

     const authored=rows[index].authoring||{}
     const keys=Object.keys(need.fields)
     const order=Array.isArray(authored.order)&&authored.order.length===keys.length&&keys.every(k=>authored.order.includes(k))?authored.order:keys
     const prompts={}
     for(const k of keys){
       const prompt=authored.prompts?.[k]
       if(typeof prompt==='string'&&prompt.length<=200)prompts[k]=prompt
     }
     const tags=Array.isArray(authored.tags)?authored.tags.filter(tag=>typeof tag==='string'&&token(tag)).slice(0,6):[]
     remote.set(need,{name,access:rows[index].access,domain:name,order,prompts,tags})
     return need
   })
 }
 const remote=new WeakMap()
 function allActions(){
   const all=new Set(state.offers)
   for(const items of results.values())for(const item of items)all.add(item)
   return [...all]
 }
 async function publicRows(need,ids){
   const {name}=remote.get(need)
   if(!ids){
     const listing=await publicText(name,(await digest(need.meaning))+'/?held')
     ids=[...new Set(listing.trim().split(/\s+/).filter(Boolean))].slice(0,20)
   }
   if(ids.some(s=>!/^[a-f0-9]{64}$/.test(s)))throw Error()
   const rows=await Promise.all(ids.map(async sig=>{
     const raw=await publicText(name,sig)
     if(await digest(raw)!==sig)throw Error()
     const values=JSON.parse(raw)
     return complete(need,values)?values:null
   }))
   return rows.filter(Boolean)
 }
 function showRows(layout){
   let index=state.views.findIndex(v=>v.publicTitle===layout.publicTitle)
   if(index<0){index=state.views.push(layout)-1;$('layout').add(new Option(layout.title))}
   else state.views[index]=layout
   $('layout').selectedIndex=index;mode(true);board()
 }
 async function publicView(need,ids){
   const {name}=remote.get(need)
   try{
     const title=name+' · '+need.meaning
     showRows({title,publicTitle:title,rows:await publicRows(need,ids),need})
   }catch{say('Could not verify the public records on '+name+'.')}
 }

 // The template is the starting point. Traits are the words this participant
 // holds, kept on this device. A template is open when every trait it asks
 // for is held, and every pool made from one template holds the same records.
 const traitsKey='hypercomb-session:traits'
 const traits=new Map(Object.entries(JSON.parse(localStorage.getItem(traitsKey)||'{}')).filter(([word,value])=>token(word)&&typeof value==='string'&&value.length<=500))
 const saveTraits=()=>localStorage.setItem(traitsKey,JSON.stringify(Object.fromEntries(traits)))
 const shapes=new WeakMap()
 const shapeOf=need=>remote.has(need)?shapes.get(need):state.templates?.[need.meaning]
 const peers=need=>allActions().filter(other=>shapeOf(other)&&shapeOf(other)===shapeOf(need))
 function heldValue(field,word){
   const text=traits.get(word)
   if(!text)return
   const value=field.choices?field.choices.find(c=>c.toLowerCase()===text.toLowerCase()):'min' in field?Number(text):text
   return valid(field,value)?value:undefined
 }
 async function match(){return (await api('match',{traits:[...traits.keys()]})).eligible}
 // No template menu and no preview step. The template in view is the one in
 // use: swipe to change it, swipe back to return to the other one. What was
 // already answered follows by trait word, since one word means one thing in
 // every template. The deck gathers the host's templates, the ones people
 // here shared, and the ones offered by every followed domain.
 let deck=null
 function closeDeck(){
   if(!deck)return
   deck.root.remove();deck=null
   if(draft?.deck)draft=null
   box.placeholder='Message Hypercomb…'
 }
 function sheet(root,need,values,current){
   for(const word of fields(need)){
     const field=need.fields[word],value=values[word],label=word.replaceAll('-',' ')
     const row=create(root,'div','','trait'+(word===current?' asking':''))
     create(row,'small',label)
     if(field.choices){
       const line=create(row,'div','','chips')
       for(const choice of field.choices){
         if(word===current)action(line,choice,()=>submit(choice),'chip')
         else create(line,'span',choice,'chip'+(choice===value?' on':''))
       }
     }else if(field.colour){
       create(row,'span','','swatch').style.background=value||'#d5dedb'
       create(row,'span',value||'a colour','held'+(value?'':' open'))
     }else create(row,'p',value!==undefined?String(value):'min' in field?'a number from '+field.min+' to '+field.max:'your '+label,'held'+(value!==undefined?'':' open'))
   }
 }
 function deckFill(need){
   const values={}
   for(const word of Object.keys(need.fields)){
     const field=need.fields[word]
     const value=Object.hasOwn(deck.pool,word)?deck.pool[word]:heldValue(field,word)
     if(valid(field,value,longest(need)))values[word]=value
   }
   return values
 }
 function deckPaint(){
   const {rows,cards,index}=deck
   deck.count.textContent=(index+1)+' of '+cards.length
   deck.back.disabled=index===0;deck.on.disabled=index===cards.length-1
   cards.forEach((card,i)=>{
     const {need,open,writable}=rows[i],using=i===index&&draft?.deck&&draft.need===need
     card.replaceChildren()
     card.classList.toggle('using',i===index)
     const lacking=Object.keys(need.fields).filter(word=>!traits.has(word))
     const worn=rows[i].changed?[]:tagsOf(need)
     create(card,'small',worn.length?worn.join(' · '):'No tag · no meaning yet','worn')
     create(card,'small',rows[i].changed?'Your change · not hosted yet':!writable?'View only here':open?'Open to your traits':'Asks for · '+lacking.join(' · '),'state'+(open?' ready':''))
     create(card,'h4',need.description)
     create(card,'small',rows[i].changed?'from '+need.meaning:domain(need)+' · '+need.meaning)
     const values=using?draft.values:deckFill(need),next=using?missing():undefined
     sheet(create(card,'div','','sheet'),need,values,next)
     const same=peers(need).filter(other=>other!==need).map(other=>other.meaning)
     if(same.length)action(card,'Same template as '+same.join(' · ')+' · read them together',()=>compatible(need),'together')
     if(i!==index)return
     if(isPhoto(need))action(card,'Choose a photo',()=>{closeDeck();begin(need,false)},'primary attach')
     else if(rows[i].changed)create(card,'p','Changed. Type “share your:name” to host it beside the other.','question')
     else if(!writable)action(card,remote.get(need).access==='read'?'Browse published records':'Not opened by this host',()=>inspect(need),'attach')
     else{
       if(!remote.has(need)&&fields(need).length===1&&need.fields[fields(need)[0]].text)action(card,'Open as a chat between people',()=>converse(need.meaning),'together')
       if(!next)action(card,'Post',()=>submit('post'),'primary attach')
       else create(card,'p',extra(need).prompts?.[next]||'What should I put for '+next.replaceAll('-',' ')+'?','question')
     }
   })
   const {need,writable}=rows[index]
   box.placeholder=!draft?.deck?'Swipe to another template…':missing()?'Your answer…':'Post or make a change…'
 }
 function deckUse(index){
   if(draft?.deck)Object.assign(deck.pool,draft.values)
   deck.index=Math.max(0,Math.min(deck.cards.length-1,index))
   const {need,writable}=deck.rows[deck.index]
   draft=writable&&!isPhoto(need)?{need,values:deckFill(need),id:hex(18),deck:true}:null
   deckPaint()
 }
 async function gather(){
   for(const name of follows){
     if(results.has(name))continue
     try{results.set(name,await publicActions(name))}catch{}
   }
 }
 // A tag is a pool of its own that holds the signatures of the templates
 // wearing it. It is never part of a name, so there is no order of tags for
 // two hosts to disagree about, and a memorial template stays out of the way
 // of an invitation. A template in no tag pool has no meaning yet.
 const tagsOf=need=>remote.has(need)?remote.get(need).tags:Object.keys(state.tags||{}).filter(tag=>state.tags[tag].includes(shapeOf(need)))
 async function templates(focus,kind){
   const words=[...traits.keys()]
   await gather()
   const eligible=await match()
   const every=allActions(),kinds=[...new Set(every.flatMap(tagsOf))].sort()
   if(every.some(need=>!tagsOf(need).length))kinds.push('untagged')
   let chosen=every
   if(kind){
     chosen=every.filter(need=>kind==='untagged'?!tagsOf(need).length:tagsOf(need).includes(kind))
     if(!chosen.length)chosen=every.filter(need=>(need.meaning+' '+need.description).toLowerCase().split(/[^a-z0-9]+/).includes(kind))
     if(!chosen.length){say('Nothing here is tagged “'+kind+'”. Showing every kind · '+kinds.join(' · ')+'.');chosen=every;kind=''}
   }
   const rows=chosen.map(need=>{
     const info=remote.get(need)
     return {need,shape:shapeOf(need)||'',writable:!info||info.access==='write',
       open:info?info.access==='write'&&fits(template(need),words):eligible.includes(need.meaning)}
   })
   const pool={...deck?.pool,...(draft?.deck?draft.values:{})}
   closeDeck();clearChoices()
   if(!rows.length)return say('No templates are hosted here yet.')
   const root=create(thread,'section','','deck')
   root.setAttribute('aria-label','Templates')
   const head=create(root,'div','','deckHead'),count=create(head,'small')
   const tags=create(root,'div','','chips kinds')
   for(const tag of ['',...kinds]){
     const chip=action(tags,tag||'all',()=>templates(undefined,tag),'chip'+(tag===(kind||'')?' on':''))
     chip.setAttribute('aria-pressed',String(tag===(kind||'')))
   }
   const strip=create(root,'div','','cards')
   strip.tabIndex=0
   const cards=rows.map(()=>create(strip,'article','','card'))
   const centre=card=>card.offsetLeft+card.clientWidth/2
   const go=index=>{
     deckUse(index)
     const card=cards[deck.index]
     if(root.classList.contains('listed'))card.scrollIntoView({behavior:'smooth',block:'nearest'})
     else strip.scrollTo({left:centre(card)-strip.clientWidth/2,behavior:'smooth'})
   }
   const back=action(head,'‹',()=>go(deck.index-1),'step'),on=action(head,'›',()=>go(deck.index+1),'step')
   back.setAttribute('aria-label','Previous template');on.setAttribute('aria-label','Next template')
   const toggle=action(head,'List',()=>deck.layout(!root.classList.contains('listed')))
   deck={root,rows,cards,count,back,on,index:0,pool,go,
     layout(listed){root.classList.toggle('listed',listed);toggle.textContent=listed?'Swipe':'List';go(deck.index)}}
   let settle
   strip.onscroll=()=>{
     if(!deck||root.classList.contains('listed'))return
     clearTimeout(settle)
     settle=setTimeout(()=>{
       if(!deck||deck.root!==root||busy)return
       const middle=strip.scrollLeft+strip.clientWidth/2
       const nearest=cards.reduce((best,card,i)=>Math.abs(centre(card)-middle)<Math.abs(centre(cards[best])-middle)?i:best,0)
       if(nearest!==deck.index)deckUse(nearest)
     },140)
   }
   cards.forEach((card,i)=>card.onclick=()=>{if(deck&&i!==deck.index&&!busy)go(i)})
   strip.onkeydown=e=>{
     if(e.key==='ArrowRight')go(deck.index+1)
     else if(e.key==='ArrowLeft')go(deck.index-1)
   }
   create(root,'small','Swipe to change the template. Swipe back to return to the other one. Your answers follow by trait. “template add word” or “template remove word” changes the one in view.')
   const start=rows.findIndex(r=>r.need.meaning===focus)
   deckUse(start<0?Math.max(0,rows.findIndex(r=>r.open)):start)
   bottom()
   if(deck.index)strip.scrollTo({left:centre(cards[deck.index])-strip.clientWidth/2})
 }
 // Sharing puts the template in view beside the hosted ones under a name of
 // your own. Everyone in the room then finds it in their deck and adopts it
 // by swiping to it, so two people can open a chat between themselves.
 async function share(meaning,description,tags=[]){
   const row=deck?.rows[deck.index],source=row?.need
   if(!tags.length&&!(source&&!row.changed&&tagsOf(source).length))
     return say('This template isn’t tagged, so it has no meaning here yet. Say what it is for: “share '+meaning+' tagged party invitation”.')
   const shape=source?source.fields:Object.fromEntries([...traits.keys()].slice(0,12).map(word=>[word,{text:true}]))
   if(!Object.keys(shape).length)return say('Add a trait first, or open “templates” and share the one in view.')
   const words=meaning.split(':').map(word=>word.replaceAll('-',' ')).join(' · ')
   await api('share',{tags,need:{format:1,meaning,description:description||source?.description||words,fields:shape}})
   say('Shared '+meaning+' on this host. Anyone here can type “templates” and swipe to it. It holds '+Object.keys(shape).join(' · ')+'.')
   const one=Object.values(shape)
   if(one.length===1&&one[0].text)return converse(meaning)
   await templates(meaning)
 }
 async function compatible(need){
   const shape=shapeOf(need),pools=peers(need)
   const rows=state.posts.filter(p=>p.template===shape).map(p=>p.values)
   let missed=0
   for(const other of pools){
     if(!remote.has(other)||remote.get(other).access==='session')continue
     try{rows.push(...await publicRows(other))}catch{missed++}
   }
   const title='Compatible · '+Object.keys(need.fields).join(' + ')
   showRows({title,publicTitle:title,rows,need,shared:true,
     note:pools.length+' pools share this template'+(missed?' · '+missed+' could not be read':'')})
 }
 // A chat is a pool both people adopted: what is typed goes to the
 // participants and nothing else does. The assistant's lines exist only in
 // this browser. It never posts, and it can be hidden to leave the people.
 let talk=null
 function talkSync(){
   if(!talk?.need||!state.posts)return
   const fresh=state.posts.filter(p=>p.meaning===talk.need.meaning&&p.conversation===talk.address&&!talk.seen.has(p.id)).reverse()
   for(const p of fresh){
     talk.seen.add(p.id)
     const mine=p.author===state.guest
     if(!mine)create(thread,'small',(p.by||'Guest '+p.author)+' · '+new Date(p.at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}),'stamp')
     create(thread,'p',p.values[talk.field],mine?'user sent':'bubble')
   }
   if(fresh.length)bottom()
 }
 let resting=''
 function plain(on){
   const was=thread.classList.contains('plain')
   thread.classList.toggle('plain',on)
   $('assist').setAttribute('aria-pressed',String(!on))
   $('assist').textContent=on?'Show assistant':'Assistant'
   $('browse').hidden=on;$('model').hidden=on||!state.models.length
   if(on&&!was){resting=$('model').value;$('model').value=''}
   if(!on&&was)$('model').value=state.canAsk?resting:''
   status();bottom()
 }
 function talkClose(){
   plain(false);talk=null;$('assist').hidden=true
   box.placeholder='Message Hypercomb…'
   say('Left the chat. The messages stay in its pool.')
 }
 async function talkSend(text,node){
   if(text.length>500){node.classList.add('sent','failed');return say('Please keep a message to 500 characters.')}
   const id=hex(18),{need,field}=talk
   node.classList.add('sent')
   try{
     if(need){talk.seen.add(id);await api('post',{id,meaning:need.meaning,contract:state.shapes[need.meaning],conversation:talk.address,values:{[field]:text}})}
     else{
       const door=talk.far.find(n=>remote.get(n).access==='write')
       if(!door)throw Error('None of these domains takes posts. You can read this conversation here.')
       talk.seen.add(domain(door)+'|'+JSON.stringify({[field]:text}))
       await postExternal(door,{[field]:text},true)
     }
   }catch(error){node.classList.add('failed');throw error}
 }
 // A conversation is a name, the template it is made from, and the domains
 // that hold its pool. The name is the parent: every domain keeps its part at
 // sign(name), and the history is the union of those parts read together.
 // The signature of that small record is the conversation's identifier: the
 // same combination always gives the same one, and every message posted
 // through this host is tagged with it. A domain is the participant. An
 // alias is this reader's own label for it.
 const aliasesKey='hypercomb-session:aliases',conversationsKey='hypercomb-session:conversations'
 const aliases=new Map(Object.entries(JSON.parse(localStorage.getItem(aliasesKey)||'{}')).filter(([host,label])=>typeof label==='string'&&label.length<=40))
 const called=host=>aliases.has(host)?aliases.get(host)+' · '+host:host
 async function farSync(){
   const open=talk
   if(!open?.far.length)return
   for(const need of open.far){
     let rows
     try{rows=await publicRows(need)}catch{continue}
     if(talk!==open)return
     for(const values of rows){
       const mark=domain(need)+'|'+JSON.stringify(values)
       if(open.seen.has(mark))continue
       open.seen.add(mark)
       create(thread,'small',called(domain(need)),'stamp')
       create(thread,'p',String(values[open.field]),'bubble')
     }
   }
   bottom()
 }
 async function converse(meaning,names=[],secret){
   const bad=names.find(name=>!validHost(name))
   if(bad)return say('“'+bad+'” is not a domain. Try “conversation '+meaning+' jwize.com hypercomb.io”.')
   for(const name of names){
     if(results.has(name))continue
     try{results.set(name,await publicActions(name))}catch{say('I couldn’t read '+name+'. I’ll combine the others.')}
   }
   await match()
   // Nothing holds the name yet: open it here as the plainest chat, one text trait.
   if(!names.length&&!state.offers.some(n=>n.meaning===meaning))
     await api('share',{tags:['chat'],need:{format:1,meaning,description:'Conversation · '+meaning.replace(':',' · '),fields:{message:{text:true}}}})
   const local=state.offers.find(n=>n.meaning===meaning)
   const found=[local,...names.map(name=>(results.get(name)||[]).find(n=>n.meaning===meaning&&remote.has(n)))].filter(Boolean)
   if(!found.length)return say('Nothing here holds '+meaning+' yet. Type “share '+meaning+'” to open it on this host.')
   const shape=shapeOf(found[0]),parts=found.filter(n=>shapeOf(n)===shape),words=Object.keys(parts[0].fields)
   if(words.length!==1||!parts[0].fields[words[0]].text)return say(meaning+' holds '+words.join(' · ')+'. A conversation is made from a template with one text trait.')
   // The opener's secret is signed in with the record, so the identifier is
   // a signature no one can work out from the name and the domains. It
   // reaches the other people only inside the invitation.
   const kept=JSON.parse(localStorage.getItem(conversationsKey)||'{}')
   const domains=parts.map(domain).sort()
   const record=Object.values(kept).find(r=>r.name===meaning&&r.template===shape&&String(r.domains)===String(domains)&&(!secret||r.secret===secret))||
     {format:1,name:meaning,template:shape,domains,secret:secret||hex(32)}
   const address=await digest(JSON.stringify(record))
   kept[address]=record
   localStorage.setItem(conversationsKey,JSON.stringify(kept))
   closeDeck()
   talk={need:parts.includes(local)?local:null,field:words[0],seen:new Set(),address,
     far:parts.filter(n=>remote.has(n)&&remote.get(n).access!=='session')}
   $('assist').hidden=false
   say('Conversation · '+meaning+' · '+record.domains.map(called).join(', ')+'.'+(found.length>parts.length?' '+(found.length-parts.length)+' left out for holding another template.':'')+
     '\nWhat you type now goes to the people in it. I stay on this device: nothing I say is sent, and “Assistant” below hides me. Type “leave chat” to close it.')
   create(thread,'small','Conversation identifier · '+address)
   const invitation='conversation '+[meaning,...record.domains.filter(host=>host!==location.host)].join(' ')+' key '+record.secret
   action(thread,'Copy the invitation for the people you include',async()=>{
     try{await navigator.clipboard.writeText(invitation);say('Copied. Whoever pastes it into their chat here joins this conversation. Without it no one can find it.')}
     catch{say('Send them this line to paste into their chat:\n'+invitation)}
   },'pick')
   create(thread,'small',meaning+' · '+record.domains.map(called).join(', '),'stamp heading')
   talkSync()
   await farSync()
   box.placeholder='Message '+meaning+'…'
 }
 function conversations(){
   const kept=Object.entries(JSON.parse(localStorage.getItem(conversationsKey)||'{}'))
   if(!kept.length)return say('No conversations yet. Type “chat ada:bob” to open one here, or “conversation ada:bob jwize.com” to combine a name with the domains that hold it.')
   list('Conversations',kept.map(([address,record])=>({name:record.name+' · '+record.domains.map(called).join(' · '),detail:address,
     pick:()=>converse(record.name,record.domains.filter(host=>host!==location.host),record.secret)})))
 }
 // Turning people on is opening the conversation among exactly them. The
 // host signs the set into an identifier, so the same people always meet in
 // the same place, and a modifier gives the same people another one.
 const knocked=new Set()
 const namesOf=circle=>circle.people.filter(n=>n!==state.guest).map(n=>personName(state.people?.find(p=>p.number===n)||{number:n})).join(', ')+(circle.modifier?' · '+circle.modifier:'')
 function openCircle(circle){
   const need=state.offers.find(n=>n.meaning===circle.meaning)
   if(!need)return say('That conversation’s template isn’t open to you here.')
   closeDeck();mode(false)
   knocked.add(circle.id)
   talk={need,field:Object.keys(need.fields)[0],seen:new Set(),far:[],address:circle.id,circle}
   $('assist').hidden=false
   say('Conversation with '+namesOf(circle)+'. Only the people in it are handed its messages. I stay on this device, and “Assistant” below hides me. “copy to your:name” keeps a copy as a conversation of your own. “leave chat” closes it.')
   create(thread,'small','Conversation with '+namesOf(circle),'stamp heading')
   talkSync()
   box.placeholder='Message '+namesOf(circle)+'…'
 }
 async function among(people,modifier){
   const {circle}=await api('among',{people,modifier})
   openCircle(circle)
 }
 function knock(){
   for(const circle of state.circles||[]){
     if(knocked.has(circle.id)||talk?.address===circle.id||!state.posts.some(p=>p.conversation===circle.id&&p.author!==state.guest))continue
     knocked.add(circle.id)
     action(thread,namesOf(circle)+' wrote to you · open the conversation',()=>openCircle(circle),'pick')
     bottom()
   }
 }
 async function copyTo(meaning){
   if(!talk?.need)return say('Open a conversation on this host first, then copy it.')
   await match()
   if(!state.offers.some(n=>n.meaning===meaning))
     await api('share',{tags:['chat'],need:{format:1,meaning,description:'Conversation · '+meaning.replace(':',' · '),fields:{message:{text:true}}}})
   if(state.templates[meaning]!==shapeOf(talk.need))return say(meaning+' is made from another template, so this conversation can’t be copied into it.')
   const record={format:1,name:meaning,template:state.templates[meaning],domains:[location.host],secret:hex(32)}
   const address=await digest(JSON.stringify(record))
   const kept=JSON.parse(localStorage.getItem(conversationsKey)||'{}')
   kept[address]=record
   localStorage.setItem(conversationsKey,JSON.stringify(kept))
   await api('copy',{from:talk.address,to:address,meaning})
   await converse(meaning,[],record.secret)
 }
 async function traitCommand(text){
   const command=text.trim().replace(/[.?!]+$/,'')
   if(draft&&!/^(?:share|next|previous|prev|back|list|swipe|close|done|templates?|chat|conversations?|combine|alias|copy)\b/i.test(command))return false
   if(/^(?:show |list )?(?:my )?conversations$/i.test(command)){conversations();return true}
   const copied=command.match(/^copy(?: this)?(?: conversation)? (?:to|into) ([a-z][a-z0-9-]*:[a-z][a-z0-9-]*)$/i)
   if(copied){await copyTo(copied[1].toLowerCase());return true}
   const withPeople=state.people&&command.match(/^chat with (.+?)(?: about (.{1,40}))?$/i)
   if(withPeople){
     const wanted=withPeople[1].split(/,| and /).map(name=>name.trim().toLowerCase()).filter(Boolean)
     const found=wanted.map(name=>state.people.find(p=>p.number!==state.guest&&[p.name?.toLowerCase(),p.domain,'guest '+p.number].includes(name)))
     if(found.some(p=>!p))say('I couldn’t find '+wanted.filter((name,i)=>!found[i]).join(', ')+' here. Open People to see who joined.')
     else await among(found.map(p=>p.number),withPeople[2]?.trim())
     return true
   }
   const combined=command.match(/^(?:conversation|combine) ([a-z][a-z0-9-]*:[a-z][a-z0-9-]*)((?: +(?!key )[a-z0-9.-]+)*)(?: +key ([a-f0-9]{64}))?$/i)
   if(combined){await converse(combined[1].toLowerCase(),combined[2].toLowerCase().split(' ').filter(Boolean),combined[3]?.toLowerCase());return true}
   const named=command.match(/^alias ([a-z0-9.:-]+)(?: (.{1,40}))?$/i)
   if(named){
     const host=named[1].toLowerCase()
     if(named[2])aliases.set(host,named[2].trim());else aliases.delete(host)
     localStorage.setItem(aliasesKey,JSON.stringify(Object.fromEntries(aliases)))
     say(named[2]?'On this device '+host+' is now “'+named[2].trim()+'”. The domain stays its identity.':'Removed your label for '+host+'.')
     return true
   }
   const opened=command.match(/^(?:open )?chat(?: in| on)? ([a-z][a-z0-9-]*:[a-z][a-z0-9-]*)$/i)
   if(opened){await converse(opened[1].toLowerCase());return true}
   if(talk&&/^(?:leave|close|end) (?:the )?chat$/i.test(command)){talkClose();return true}
   if(/^(?:show |list )?(?:my )?traits$/i.test(command)){
     if(!traits.size)say('You have no traits yet. Type “trait name Ada” to add one. Traits stay on this device, and only the words are matched.')
     else say('Your traits\n'+[...traits].map(([word,value])=>word+(value?' · '+value:'')).join('\n')+'\n\nType “templates” to swipe through what they open, or “trait off name” to drop one.')
     return true
   }
   const asked=command.match(/^(?:(?:show |list |preview )?(?:my |eligible )?templates(?: (?:for |about |tagged )?([a-z0-9-]+))?|what am i eligible for)$/i)
   if(asked){await templates(undefined,asked[1]?.toLowerCase());return true}
   const shared=command.match(/^share(?: template)? ([a-z][a-z0-9-]*:[a-z][a-z0-9-]*)(?: tagged ([a-z0-9, -]+?))?(?: as ([\s\S]+))?$/i)
   if(shared){await share(shared[1].toLowerCase(),shared[3]?.trim(),(shared[2]||'').toLowerCase().split(/[ ,]+/).filter(token));return true}
   if(/^share(?: template)?$/i.test(command)){say('Give it a name of your own, two words joined by a colon, like “share ada:bob”.');return true}
   const edit=deck&&command.match(/^template (add|remove|drop) (\S+)$/i)
   if(edit){
     const row=deck.rows[deck.index],word=edit[2].toLowerCase(),adding=edit[1].toLowerCase()==='add',shape={...row.need.fields}
     if(adding?!token(word)||Object.hasOwn(shape,word)||Object.keys(shape).length>=12:!Object.hasOwn(shape,word)||Object.keys(shape).length<2){
       say(adding?'A trait is one new word of letters, numbers and dashes, up to twelve in a template.':'This template has no trait “'+word+'” to take out, or it is the last one.')
       return true
     }
     if(adding)shape[word]={text:true};else delete shape[word]
     // The hosted template is never altered. This is a new one, yours until
     // you share it beside the other under a name of your own.
     Object.assign(row,{need:{format:1,meaning:row.need.meaning,description:row.need.description,fields:shape},changed:true,writable:false,open:false,shape:''})
     if(draft?.deck){Object.assign(deck.pool,draft.values);draft=null}
     deckPaint()
     return true
   }
   if(deck){
     if(/^next$/i.test(command)){deck.go(deck.index+1);return true}
     if(/^(?:previous|prev|back)$/i.test(command)){deck.go(deck.index-1);return true}
     if(/^(?:list|swipe)$/i.test(command)){deck.layout(/^list$/i.test(command));return true}
     if(/^(?:close|done)$/i.test(command)){closeDeck();say('Closed the templates.');return true}
   }
   const off=command.match(/^(?:trait off|remove trait|drop trait)\s+(\S+)$/i)
   if(off){
     const did=traits.delete(off[1].toLowerCase());saveTraits()
     say(did?'Dropped the trait “'+off[1].toLowerCase()+'”.':'You don’t hold that trait.')
     return true
   }
   const add=command.match(/^(?:add )?trait\s+(\S+)(?:\s+([\s\S]+))?$/i)
   if(!add)return false
   const word=add[1].toLowerCase(),value=(add[2]||'').trim()
   if(!token(word)){say('A trait is one word of letters, numbers and dashes, like “name” or “home-town”.');return true}
   if(value.length>500){say('Please keep what a trait holds to 500 characters.');return true}
   if(!traits.has(word)&&traits.size>=40){say('You hold 40 traits already. Drop one first with “trait off …”.');return true}
   traits.set(word,value);saveTraits()
   const open=(await match()).length
   say('Added the trait “'+word+'”'+(value?' · '+value:'')+'. '+open+(open===1?' template here is':' templates here are')+' open to you. Type “templates” to swipe through them.')
   return true
 }
 function inspect(need){
   const info=remote.get(need)
   if(!info||info.access==='write')return begin(need)
   if(info.access==='read')return publicView(need)
   remember(info.name)
   const message=info.access==='read'?'This is a read-only publication.':'This action hasn’t been enabled by the meeting host.'
   say(need.description+' · '+info.name+'\n'+Object.keys(need.fields).map(k=>k.replaceAll('-',' ')).join(' · ')+'\n'+message)
 }
 async function explore(name){
   remember(name)
   $('busy').textContent='Reading '+name+'…'
   const local=state.offers.filter(n=>domain(n)===name)
   results.delete(name)
   let items
   try{items=await publicActions(name)}catch{
     if(!local.length)return say('I couldn’t verify the public actions on '+name+'. The domain may be offline or may not share a compatible catalog.')
     say('I couldn’t refresh '+name+'. These actions were loaded by the host when the meeting started.')
     return browse(local)
   }
   results.set(name,items)
   if(!items.length){
     say('I found no published actions on '+name+'.')
     if(local.length)browse(local)
     return
   }
   say('I found '+items.length+(items.length===1?' published action':' published actions')+' on '+name+'.')
   showMatches(items)
 }
 async function domainCommand(text){
   const command=text.trim().toLowerCase().replace(/^(?:please |can you |could you )+/,'').replace(/[.?!]+$/,'').trim()
   if(/^(?:show |list )?(?:my )?(?:followed domains|domains i follow|following|follow)$/.test(command)){
     if(!follows.size)say('To add a domain, type “follow jwize.com”.')
     else list('Following',[...follows].map(name=>({name,pick:()=>submit('explore '+name)})))
     return true
   }
   if(/^(?:explain |show me |tell me )?(?:what(?:'s| is) available|what can i do)(?: there| on that domain)?$/.test(command)&&lastDomain){
     await explore(lastDomain);return true
   }
   if(/^(?:explore|show|list) (?:all |my )?pools$/.test(command)||/^(?:post|publish) (?:arbitrary |some )?(?:information|text|a note)(?: to a pool)?$/.test(command)){
     const writable=allActions().filter(n=>!remote.has(n)||remote.get(n).access==='write')
     const items=command.includes('pools')?writable:writable.filter(n=>fields(n).length===1&&n.fields[fields(n)[0]].text)
     if(!items.length)say('No text pools are available. Explore a domain that accepts notes first.')
     else list('Choose a pool',items.sort((a,b)=>domain(a).localeCompare(domain(b))).map(n=>({name:n.meaning,group:domain(n),detail:n.description,pick:()=>begin(n)})))
     return true
   }
   const named=command.match(/^(?:post|publish)(?: to)?(?: pool)? ([a-z0-9-]+:[a-z0-9-]+)(?: on ([a-z0-9.-]+))?$/)
   if(named){
     const found=allActions().filter(n=>n.meaning===named[1]&&(!named[2]||domain(n)===named[2]))
     if(found.length===1)inspect(found[0])
     else showMatches(found)
     return true
   }
   const parsed=command.match(/^(follow off|unfollow|follow|explore|discover|show (?:me )?(?:the )?actions (?:on|for)|what can i do (?:on|at))\s+(.+)$/)
   if(!parsed)return false
   const [,op,target]=parsed
   const reference=/^(?:(?:that|this|the last) domain|it|there)$/.test(target)
   const name=reference?lastDomain:target.replace(/^https:\/\//,'').replace(/\/$/,'')
   if(!reference&&!validHost(name)&&!op.includes('follow')&&!target.includes('.'))return false
   if(!validHost(name)){say('Which domain? Try “follow jwize.com” or “explore jwize.com”.');return true}
   if(op==='follow'){
     const already=follows.has(name)
     follows.add(name);saveFollows();remember(name)
     say((already?'You’re already following ':'Following ')+name+' in this browser. Type “explore that domain” to see its actions.')
   }else if(op==='follow off'||op==='unfollow'){
     const did=follows.delete(name)
     saveFollows();results.delete(name)
     if(lastDomain===name)remember('')
     say(did?'Stopped following '+name+'.':'You weren’t following '+name+'.')
   }else await explore(name)
   return true
 }


 function extra(need){return remote.get(need)||state.authoring?.[need.meaning]||{}}
 function domain(need){return extra(need).domain||location.host}
 function section(need){
   if(state.demo&&!remote.has(need))return need.meaning==='chat:message'?state.demo.title:'Celebration of life'
   return domain(need)
 }
 function options(offers){
   return [...offers].sort((a,b)=>domain(a).localeCompare(domain(b))).map(need=>({
     group:section(need),name:need.description,detail:remote.has(need)?need.meaning+' · '+({read:'view only',session:'invite required',write:'public post'})[remote.get(need).access]:'',pick:()=>inspect(need)
   }))
 }
 function browse(offers){
   const full=!offers
   offers=offers||allActions()
   const items=options(offers)
   if(draft) items.unshift({name:'Continue '+draft.need.description.toLowerCase(),pick:()=>{mode(false);askNext()}})
   if(full)for(const name of follows)if(!offers.some(n=>domain(n)===name))items.push({group:name,name:'Explore actions',pick:()=>submit('explore '+name)})
   list(full?'All actions':'Matching actions',items)
 }
 function showMatches(offers){
   if(!offers.length){say('I couldn’t match that to an action here. Try “show all actions” or “show the meeting board”.');return}
   browse(offers)
 }
 const fields=need=>extra(need).order||Object.keys(need.fields)
 // What someone said when they chose an action often already answers it, so
 // the assistant reads it into the answers before any question is asked.
 let told=''
 const assisted=need=>!!$('model').value&&state.canAsk&&!remote.has(need)&&!isPhoto(need)
 async function hear(need,values,current,text){
   const result=await api('ask',{model:$('model').value,meaning:need.meaning,current,message:text})
   const supplied=JSON.parse(result.answer)
   let accepted=false
   for(const field of fields(need))if(!Object.hasOwn(values,field)&&valid(need.fields[field],supplied[field],longest(need))){
     values[field]=supplied[field];accepted=true
   }
   return accepted
 }
 async function listen(text){
   const {need,values}=draft,mine=!busy
   if(mine){busy=true;status();$('busy').hidden=false;$('busy').textContent='Working…'}
   try{await hear(need,values,missing(),text)}
   catch{say('I couldn’t read that all at once, so I’ll ask one question at a time.')}
   finally{if(mine){busy=false;$('busy').hidden=true;status()}}
   if(draft?.need===need)askNext()
 }
 const missing=()=>fields(draft.need).find(k=>!valid(draft.need.fields[k],draft.values[k],longest(draft.need)))
 function begin(need,echo=true){
   const text=told;told=''
   mode(false)
   thread.querySelectorAll('.pick').forEach(n=>n.remove())
   closeDeck()
   if(draft && key(draft.need)===key(need)){askNext();return}
   const previous=suspended.findIndex(d=>key(d.need)===key(need))
   const saved=previous<0?null:suspended.splice(previous,1)[0]
   if(draft){draft.panel?.remove();suspended.push(draft)}
   draft=saved||{need,values:{},id:hex(18)}
   if(!saved&&state.demo&&state.profile&&!remote.has(need)&&need.meaning.startsWith('life:')&&need.fields.signature)
     draft.values.signature=state.profile.name||state.profile.domain
   if(echo)say(need.description,true)
   if(!saved&&!isPhoto(need)){
     const filled=Object.keys(need.fields).filter(word=>!Object.hasOwn(draft.values,word)&&heldValue(need.fields[word],word)!==undefined)
     for(const word of filled)draft.values[word]=heldValue(need.fields[word],word)
     if(filled.length)say('Filled from your traits · '+filled.join(' · ')+'. Type “change '+filled[0]+'” to revise.')
   }
   if(peers(need).length>1)action(thread,'Browse compatible records',()=>compatible(need),'pick')
   if(remote.has(need)){
     remember(domain(need))
     say('Public submission to '+domain(need)+' · '+need.meaning+'. Your answers stay on this device until you type “post”. Do not enter passwords or keys.')
     action(thread,'Browse published records',()=>publicView(need),'pick')
   }
   if(text&&missing()&&assisted(need))return listen(text)
   askNext()
 }
 const isPhoto=need=>state.demo&&!remote.has(need)&&need.meaning==='meeting:photo'
 async function preparePhoto(file){
   if(file.size>32000000||!/^image\/(jpeg|png|webp|heic|heif|avif)$/i.test(file.type))throw Error('Choose a photo under 32 MB. JPEG and PNG work best.')
   const url=URL.createObjectURL(file)
   try{
     const img=new Image()
     img.src=url
     await img.decode()
     const canvas=document.createElement('canvas')
     const ctx=canvas.getContext('2d')
     for(const edge of [1440,1120,840,640]){
       const scale=Math.min(1,edge/Math.max(img.naturalWidth,img.naturalHeight))
       canvas.width=Math.max(1,Math.round(img.naturalWidth*scale))
       canvas.height=Math.max(1,Math.round(img.naturalHeight*scale))
       ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)
       ctx.drawImage(img,0,0,canvas.width,canvas.height)
       const jpeg=canvas.toDataURL('image/jpeg',.82).split(',')[1]
       if(jpeg&&jpeg.length<=400000)return jpeg
     }
     throw Error('This photo is too large. Try another one.')
   }finally{URL.revokeObjectURL(url)}
 }
 function photoPrompt(step){
   step.panel?.remove()
   const panel=step.panel=create(thread,'div')
   if(step.jpeg){
     const img=create(panel,'img','','photo')
     img.alt='Your photo preview';img.onload=bottom;img.src='data:image/jpeg;base64,'+step.jpeg
   }
   const picker=create(panel,'input');picker.type='file';picker.accept='image/*';picker.hidden=true
   action(panel,step.jpeg?'Choose another photo':'Choose a photo',()=>{if(step===draft)picker.click()},'pick')
   picker.onchange=async()=>{
     const file=picker.files[0]
     if(!file||busy||step!==draft)return
     busy=true;status();picker.value=''
     $('busy').hidden=false;$('busy').textContent='Preparing photo…'
     try{
       step.jpeg=await preparePhoto(file)
       step.id=hex(18)
       askNext()
     }catch(e){say(e.name==='Error'?e.message:'Unable to read this photo. Try a JPEG or PNG.')}
     finally{busy=false;status();$('busy').hidden=true;bottom()}
   }
   const caption=step.values.caption
   create(panel,'p',!step.jpeg?'Choose a picture from your phone. It stays here until you post.':
     (caption?caption+'\n\nType “post” to share or enter a new caption.':'Add a caption, or type “post” without one.')+' People with photo access can see it once posted.','assistant')
   box.placeholder=step.jpeg?'Caption or “post”…':'Choose a photo or type “cancel”…'
   bottom()
 }
 function askNext(){
   if(draft.deck&&deck)return deckPaint()
   const {need,values}=draft
   if(isPhoto(need))return photoPrompt(draft)
   const k=missing()
   if(!k){
     const target=remote.has(need)?'publicly on '+domain(need):'with this meeting'
     const text=state.demo&&!remote.has(need)
       ? (values.memory||values.message)+(values.signature?'\n— '+values.signature:'')
       : fields(need).map(key=>key.replaceAll('-',' ')+' · '+values[key]).join('\n')
     say('Here’s what I’ll share '+target+'.\n\n“'+text+'”\n\nType “post” to share or “edit” to make a change.')
     box.placeholder='Post or make a change…'
     return
   }
   const f=need.fields[k]
   const question=extra(need).prompts?.[k]||'What should I put for '+k.replaceAll('-',' ')+'?'
   lastPrompt=question
   say(question+('min' in f?' Use a number from '+f.min+' to '+f.max+'.':f.colour?' Use a hex colour like #336699.':''))
   box.placeholder='Your answer…'
   if(f.choices){
     list(question,f.choices.map(value=>({name:value,pick:()=>submit(value)})))
   }
 }
 function matches(text){
   const domains=text.toLowerCase().match(/[a-z0-9-]+(?:\.[a-z0-9-]+)+/g)||[]
   const scoped=allActions().filter(n=>!domains.length||domains.includes(domain(n).split(':')[0])||domains.includes(location.hostname))
   const clean=t=>t.toLowerCase().replace(/\b(photos?|pictures?|images?|pics?)\b/g,'photo').replace(/memories|stories|story|tribute|remember/g,'memory').replace(/messages/g,'message').replace(/topics?/g,'topic').replace(/introductions?|yourself|myself|who i am/g,'introduce').replace(/suggestions?|ideas?|agenda/g,'topic').replace(/questions?/g,'question')
   const words=clean(text.replace(/[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi,'')).match(/[\p{L}\p{N}]+/gu)||[]
   const tokens=words.filter(t=>t.length>2&&!('the this you for share can how about app application applications and what have show here domain domains group available want post explore meeting actions data are'.split(' ').includes(t)))
   const ranked=scoped.map(n=>{
     const hay=clean([n.description,n.meaning,section(n),...fields(n)].join(' ')).split(/[^\p{L}\p{N}]+/u)
     return {n,score:tokens.filter(t=>hay.includes(t)).length}
   })
   const best=Math.max(0,...ranked.map(r=>r.score))
   return {scoped,local:ranked.filter(r=>r.score===best&&(!tokens.length||best)).map(r=>r.n)}
 }
 async function discover(text){
   if(/^(what can i do( here)?|what('s| is) available( here)?|help|how can i contribute)[?.!]*$/i.test(text)){
     say('Choose a line or type its number. I’ll ask for the details.')
     return browse()
   }
   told=text.split(/\s+/).length>5?text:''
   const {scoped,local}=matches(text)
   if(!scoped.length)return say('That domain hasn’t published any actions to this meeting. Open Actions to see the available domains.')
   let found=local
   if(!scoped.some(n=>remote.has(n)) && $('model').value && state.canDiscover && (!local.length || local.length>1)){
     try{
       const result=await api('ask',{purpose:'discover',message:text,meanings:scoped.map(n=>n.meaning)})
       const ids=JSON.parse(result.answer)
       if(ids.length) found=ids.map(i=>scoped[i]).filter(Boolean)
     }catch{say('I’ll use the published descriptions instead.')}
   }
   if(!found.length&&/^(hi|hello|hey)\b/i.test(text)) return say('Hi! What would you like to contribute to this meeting?')
   if(found.length===1&&!remote.has(found[0]))return begin(found[0],false)
   if(found.length)say('Which one would you like? You can reply with a number.')
   showMatches(found)

 }
 async function interview(text){
   if(/^cancel( draft)?[.!]?$/i.test(text)){
     draft.panel?.remove();closeDeck()
     draft=suspended.pop()||null;say('I’ve set that aside.');box.placeholder='Message Hypercomb…'
     if(draft)askNext();return
   }
   const {need,values}=draft
   if(isPhoto(need)){
     if(!draft.jpeg)return photoPrompt(draft)
     if(!/^post[.!]?$/i.test(text)){
       if(text.length>500)return say('Please keep your caption to 500 characters.')
       values.caption=text.replace(/^change caption to /i,'').trim()
       return photoPrompt(draft)
     }
     if(!values.caption)values.caption='Photo'
   }
   let k=missing()
   if(!k&&/^(yes|send|submit|post|publish|share|go ahead)( it| now| to meeting)?[.!]?$/i.test(text)){
     if(!complete(need,values))return askNext()
     if(remote.has(need)){
       if(!/^post[.!]?$/i.test(text))return say('Type “post” to confirm the public destination '+domain(need)+'.')
       await postExternal(need,values)
     }else{
     const result=await api('post',{id:draft.id,meaning:need.meaning,contract:state.shapes[need.meaning],values,jpeg:draft.jpeg})
     if(!result.posts.some(p=>p.id===draft.id))throw Error('No receipt yet. Type post to retry.')
     const layout=state.views.findIndex(v=>v.meaning===need.meaning)
     if(layout>=0)$('layout').selectedIndex=layout
     draft.panel?.remove()
     const saved=result.posts.find(p=>p.id===draft.id)
     say('Posted to '+(state.views[layout]?.title||'the meeting board')+' on the meeting host.').classList.add('receipt')
     if(draft.jpeg){
       const image=create(thread,'img','','photo')
       image.alt=saved.values.caption;image.onload=bottom;image.src='data:image/jpeg;base64,'+draft.jpeg
     }

     action(thread,'View my contribution',async()=>{
       selectedPeople.clear()
       await refresh()
       const index=state.views.findIndex(v=>v.meaning===need.meaning)
       $('layout').selectedIndex=Math.max(0,index)
       mode(true);board()
     },'pick')
     }
     if(deck){deck.root.remove();deck=null}
     draft=suspended.pop()||null;box.placeholder='Message Hypercomb…'
     if(draft){say('Let’s finish the earlier request.');askNext()}
     return
   }
   const edit=text.match(/^(?:change|edit|update|replace)\s+(?:the |my )?([\w-]+)(?:\s+(?:to|with)\s+|:\s*)?(.*)$/i)
   if(edit&&Object.hasOwn(need.fields,edit[1].toLowerCase())){
     k=edit[1].toLowerCase();delete values[k];text=edit[2].trim()
     if(!text)return askNext()
   }
   if(!k && /^(?:edit|change|revise)$/i.test(text)){
     say('Which part would you like to change?')
     list('Which answer?',fields(need).map(name=>({name:name.replaceAll('-',' '),pick:()=>submit('change '+name)})));return
   }
   if(!k)return say('Type “post” to share, “cancel” to discard, or “change '+fields(need)[0]+' to …” to revise your answer.')
   const rule=need.fields[k]
   let v=rule.choices?rule.choices.find(c=>c.toLowerCase()===text.toLowerCase()):'min' in rule?Number(text):text
   if(!edit && assisted(need) && !rule.choices){
     try{
       if(await hear(need,values,k,text))return askNext()
       return say('Could you clarify? '+lastPrompt)
     }catch{say('AI is unavailable. I’ll use your answer for this question only.')}
   }
   // A long answer that does not fit goes back in the box, never away.
   const most=longest(need)
   if(rule.text&&!valid(rule,v,most)){box.value=text;resize()}
   if(!valid(rule,v,most))return say(rule.choices?'Type one of these answers or select it from the list. '+rule.choices.join(' · '):rule.text?'Please keep your answer to '+most.toLocaleString()+' characters.':'Please check the format. '+lastPrompt)
   if(rule.choices)thread.querySelectorAll('.pick').forEach(n=>n.remove())
   values[k]=v;askNext()
 }
 async function submit(text){
   text=text.trim()
   if(!text||busy)return
   if(choices.length){
     const match=choices.find((v,i)=>String(i+1)===text||v.name.toLowerCase()===text.toLowerCase())
     if(match){box.value='';resize();return choose(match)}
   }
   busy=true;box.value='';status()
   const typed=say(text,true)

   $('busy').hidden=false;$('busy').textContent='Working…'
   try{
     if(!state.views)return await identify(text)
     if(addingDomain){
       if(!/^cancel$/i.test(text)){await api('domain',{domain:text});$('verification').textContent=''}
       addingDomain=false;box.placeholder=priorPrompt
       if(/^cancel$/i.test(text))say('No changes made.')
       else showDomain()
       if(draft)askNext()
       return
     }
     if(talk&&!draft&&thread.classList.contains('plain'))return await talkSend(text,typed)
     if(!draft&&state.people&&/^(?:people|participants|show people|who(?:’s|'s| is) here|who joined)[?.!]*$/i.test(text))return openPeople()
     if(!draft&&state.people&&/^(add|change|share) my domain[.!]?$/i.test(text))return promptDomain()
     if(!draft&&state.demo&&/^(?:show|open|view|read)(?: me)?(?: the)? (group chat|memory book|memories|photos|pictures|messages for the family)[.!]?$/i.test(text)){
       const meaning=/photos|pictures/i.test(text)?'meeting:photo':/group chat/i.test(text)?'chat:message':/family/i.test(text)?'life:condolence':'life:memory'
       const index=state.views.findIndex(v=>v.meaning===meaning)
       if(index>=0){$('layout').selectedIndex=index;mode(true);board();await refresh();return}
     }
     if(draft&&isPhoto(draft))return await interview(text)
     if((!draft||draft.deck)&&await traitCommand(text))return
     if(await domainCommand(text))return
     if(/^(?:(?:show|open|view|see|go to)(?: me)? )?(?:the )?(?:views?|board|meeting board|results|posts|contributions)[.?!]?$/i.test(text)){
       say('Opening Views. You can return here to continue.');mode(true);board();await refresh()
     }
     else if(/^(?:show |list )?(?:all )?(?:actions|applications|domains|apps)(?: please)?[.?!]?$/i.test(text))browse()
     else if(draft)await interview(text)
     else if(talk)await talkSend(text,typed)
     else await discover(text)
   }catch(error){say(error.message)}
   finally{busy=false;$('busy').hidden=true;status();bottom()}
 }
 const photos=new Map()
 async function loadPhoto(sig){
   const r=await fetch('/'+sig,{headers:{Authorization:'Meeting '+pass+' '+device},redirect:'error',credentials:'omit'})
   if(!r.ok)throw Error()
   const text=await r.text()
   if(await digest(text)!==sig)throw Error()
   return 'data:image/jpeg;base64,'+JSON.parse(text).jpeg
 }
 function board(){
   const panel=$('views'),atBottom=panel.scrollHeight-panel.scrollTop-panel.clientHeight<60
   const root=$('board');root.replaceChildren()
   const layout=state.views[$('layout').selectedIndex]
   $('clearFilter').hidden=!!layout.publicTitle||!selectedPeople.size
   $('clearFilter').textContent=(selectedPeople.size===1?personName(state.people.find(p=>selectedPeople.has(p.number))):selectedPeople.size+' people')+' · Clear filter ×'
   if(layout.publicTitle){
     $('reply').hidden=true;root.classList.remove('gallery')
     create(root,'small',layout.publicTitle+' · '+(layout.note||'Up to 20 verified public records'))
     if(!layout.rows.length)create(root,'p','No matching records yet.')
     for(const values of layout.rows){
       const row=create(root,'article')
       for(const [k,v] of Object.entries(values))create(row,'p',k+' · '+v)
     }
     return
   }
   if(layout.meaning?.startsWith('life:')&&state.demo){
     create(root,'div',state.demo.name?'Remembering '+state.demo.name:'Celebration of life','remember')
   }
   $('reply').hidden=$('views').hidden||!state.demo||layout.meaning!=='chat:message'
   root.classList.toggle('gallery',layout.meaning==='meeting:photo')
   const posts=state.posts.filter(p=>(!layout.meaning||p.meaning===layout.meaning)&&(!selectedPeople.size||selectedPeople.has(p.author)))
   if(!posts.length)create(root,'p','No contributions here yet.')
   const title=p=>state.offers.find(n=>n.meaning===p.meaning)?.description||p.meaning
   function show(p){
     if(state.demo&&p.meaning==='meeting:photo'){
       const card=create(root,'article','','tribute')
       const img=create(card,'img','','photo')
       img.alt=p.values.caption;img.loading='lazy'
       if(!photos.has(p.sig))photos.set(p.sig,loadPhoto(p.sig))
       photos.get(p.sig).then(src=>img.src=src).catch(()=>{photos.delete(p.sig);img.alt='Photo unavailable'})
       if(p.values.caption!=='Photo')create(card,'p',p.values.caption)
       create(card,'small',(p.by||'Guest '+p.author))
       return
     }
     if(state.demo&&p.meaning==='chat:message'){
       const mine=p.author===state.guest
       create(root,'small',(mine?'You':(p.by||'Guest '+p.author))+' · '+new Date(p.at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}),'stamp'+(mine?' right':''))
       create(root,'p',p.values.message,'bubble'+(mine?' my':''))
       return
     }
     if(state.demo&&p.meaning.startsWith('life:')){
       const page=create(root,'article','','tribute')
       create(page,'p',p.values.memory||p.values.message)
       create(page,'small','— '+(p.by?.split(' · ').includes(p.values.signature)?p.by:p.values.signature+(p.by?' · '+p.by:'')))
       return
     }
     const row=create(root,'article')
     create(row,'small',(p.by||'Guest '+p.author)+' · '+new Date(p.at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})+' · '+title(p))
     for(const [key,value] of Object.entries(p.values))create(row,'p',key.replaceAll('-',' ')+' · '+value)
   }
   if(layout.style==='grouped'){
     for(const key of new Set(posts.map(title))){create(root,'h3',key);posts.filter(p=>title(p)===key).forEach(show)}
   }else if(layout.meaning==='chat:message'){
     posts.slice().reverse().forEach(show)
     if(atBottom)panel.scrollTop=panel.scrollHeight
   }else posts.forEach(show)
 }
 const selectedPeople=new Set()
 let addingDomain=false,priorPrompt='',lastRoster=''
 const personName=p=>p.name||p.domain||'Guest '+p.number
 function badgeText(p){
   return !p.domain?'Add a domain':p.domain+(p.verified?' · Verified domain key':' · Unverified domain')
 }
 function paintAccount(){
   const p=state.profile
   $('brand').hidden=true;$('account').hidden=false
   $('username').textContent=personName(p)
   $('myHex').classList.toggle('proven',p.verified===true)
   $('account').title=badgeText(p)
   $('account').setAttribute('aria-label',personName(p)+' · '+badgeText(p))
   $('domainState').textContent=badgeText(p)
   $('verify').textContent=p.verified?'Recheck my domain':'Verify my domain'
   $('domainRemove').hidden=!p.name
   if(!p.domain)$('domainTools').hidden=true
 }
 function showDomain(){
   mode(false)
   thread.append($('domainTools'));$('domainTools').hidden=false
   paintAccount();bottom()
 }
 function account(){
   if(busy)return
   if(addingDomain){mode(false);box.focus();return}
   if(state.profile.domain)showDomain()
   else promptDomain()
 }
 $('account').onclick=account
 function selection(){
   const count=selectedPeople.size
   $('showPeople').textContent=count?'Show posts from '+count+(count===1?' person':' people'):'Show all posts'
   $('everyone').disabled=!count
   $('chatPeople').disabled=![...selectedPeople].some(n=>n!==state.guest)
 }
 function roster(){
   const query=$('findPeople').value.trim().toLowerCase()
   const key=JSON.stringify([state.people,query,[...selectedPeople]])
   if(key===lastRoster)return
   lastRoster=key
   const root=$('roster');root.replaceChildren()
   for(const p of state.people){
     if(![p.name,p.domain,'Guest '+p.number].join(' ').toLowerCase().includes(query))continue
     const wrap=create(root,'div','','person'),row=create(wrap,'label'),check=create(row,'input')
     check.type='checkbox';check.checked=selectedPeople.has(p.number)
     check.onchange=()=>{if(check.checked)selectedPeople.add(p.number);else selectedPeople.delete(p.number);selection()}
     const text=create(row,'span',personName(p)+(p.number===state.guest?' (you)':''))
     create(text,'small','Guest '+p.number+(p.domain&&p.name?' · '+p.domain:''))
     const mine=p.number===state.guest
     const target=mine?action(wrap,'',account,'ownHex'):create(wrap,'span')
     target.title=mine?badgeText(p):p.domain?badgeText(p):'Unverified username'
     target.setAttribute('aria-label',target.title)
     create(target,'span','','identityHex'+(p.verified?' proven':''))
   }
   if(!root.children.length)create(root,'p','No one matches that search.')
   selection()
 }
 function openPeople(){
   if(!state.people)return
   thread.hidden=footer.hidden=$('views').hidden=$('reply').hidden=true
   $('directory').hidden=false
   for(const id of ['chat','view','people'])$(id).setAttribute('aria-selected',String(id==='people'))
   roster();refresh()
 }
 function promptDomain(){
   mode(false);clearChoices()
   $('domainTools').hidden=true
   if(!addingDomain)priorPrompt=box.placeholder
   addingDomain=true;box.placeholder='example.com';status()
   say('Which domain would you like to show in People? Everyone in this meeting will see it. Type “cancel” to go back.')
   box.focus()
 }
 $('people').onclick=openPeople
 $('chatPeople').onclick=()=>{if(busy)return;among([...selectedPeople]).catch(e=>{mode(false);say(e.message)})}
 $('findPeople').oninput=roster
 $('everyone').onclick=()=>{selectedPeople.clear();lastRoster='';roster()}
 $('showPeople').onclick=()=>{$('layout').selectedIndex=0;mode(true);board();refresh()}
 $('clearFilter').onclick=()=>{selectedPeople.clear();board()}
 $('domainEdit').onclick=()=>{if(!busy)promptDomain()}
 $('verify').onclick=async()=>{
   if(busy)return
   const note=$('verification')
   if(!window.nostr?.signEvent){note.textContent='Verification needs a Nostr signer in this browser. You can still post through the meeting host.';return}
   busy=true;status();$('verify').disabled=true
   try{
     note.textContent='Approve the meeting challenge in your signer.'
     const {event}=await api('challenge')
     const signed=await window.nostr.signEvent(event)
     await api('verify',{event:{pubkey:signed.pubkey,id:signed.id,sig:signed.sig}})
     note.textContent='Key checked for this meeting. This does not grant hosting or group access.'
     roster()
   }catch(e){note.textContent=e.message||'Signature declined.'}
   finally{busy=false;status();$('verify').disabled=false}
 }
 $('domainRemove').onclick=async()=>{
   if(busy)return
   busy=true
   try{await api('domain',{domain:''});$('verification').textContent='';if(addingDomain)box.placeholder=priorPrompt;addingDomain=false;say('Domain removed. Your username stays the same.')}
   catch(e){mode(false);say(e.message)}finally{busy=false;status()}
 }
 let refreshing=false,replyDraft=null
 $('replyForm').onsubmit=async e=>{
   e.preventDefault()
   const input=$('groupText'),message=input.value.trim()
   if(!message||busy||$('reply').hidden)return
   busy=true;input.disabled=$('replySend').disabled=true
   $('replyStatus').textContent='Sending…'
   const meaning='chat:message'
   if(!replyDraft||replyDraft.values.message!==message)
     replyDraft={meaning,id:hex(18),contract:state.shapes[meaning],values:{message}}
   try{
     const data=await api('post',replyDraft)
     if(!data.posts.some(p=>p.id===replyDraft.id))throw Error('No receipt. Send again to retry.')
     input.value='';replyDraft=null;$('replyStatus').textContent=''
     board();$('views').scrollTop=$('views').scrollHeight
   }catch(err){$('replyStatus').textContent=err.message}
   finally{busy=false;input.disabled=$('replySend').disabled=false;status();if(!$('reply').hidden)input.focus()}
 }
 async function refresh(){
   if(refreshing)return
   refreshing=true
   try{await api('read');if(!$('directory').hidden)roster();else if(!$('views').hidden)board();status()}catch(e){$('board').textContent=e.message}finally{refreshing=false}
 }
 $('chat').onclick=()=>mode(false)
 $('view').onclick=()=>{if(!state.views)return;mode(true);board();refresh()}
 setInterval(async()=>{
   if(document.hidden||busy||refreshing||!state.views)return
   if(!$('directory').hidden||!$('views').hidden)return refresh()
   if((state.allowed&&!draft)||talk){
     refreshing=true
     try{await api('read')}catch{}finally{refreshing=false}
     if(talk?.far.length&&Date.now()-(talk.read||0)>20000){talk.read=Date.now();farSync()}
   }
 },4000)
 $('layout').onchange=board;$('refresh').onclick=()=>{
   const layout=state.views[$('layout').selectedIndex]
   if(layout.shared)return compatible(layout.need)
   if(layout.publicTitle)return publicView(layout.need)
   refresh()
 }
 $('browse').onclick=()=>browse()
 $('assist').onclick=()=>plain(!thread.classList.contains('plain'))
 $('model').onchange=()=>{status();if($('model').value)say('Shared AI is on. Your chat text may go through the host to OpenRouter. You can switch back to guided chat anytime.')}
 box.oninput=resize
 box.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();submit(box.value)}}
 document.querySelector('form').onsubmit=e=>{e.preventDefault();submit(box.value)}
 async function identify(text){
   const name=text.replace(/^(?:my name is|i am|i’m|i'm|call me)\s+/i,'').trim()
   if(/https?:|\s@|@.+\.|\.\w{2,}\b/i.test(name))return say('Please enter just your username. You can add a domain later by tapping the gray hexagon.')
   await init({name})
 }
 async function init(profile){
   if(!pass){
     say('Scan the host’s meeting QR code to join.')
     action(thread,'Explore public domains',()=>location.assign('/session?explore'),'pick')
     return
   }
   sessionStorage.setItem('meeting-pass',pass)
   if(!await api('join',{profile}))return
   footer.hidden=false;$('view').parentElement.hidden=false
   $('people').hidden=!state.people
   $('browse').hidden=false;$('model').hidden=!state.models.length
   box.placeholder='Message Hypercomb…'
   for(const m of state.models)$('model').add(new Option(m.name,m.id))
   if(state.canAsk&&state.models.length)$('model').value=state.models[0].id
   const demo=state.demo
   const where=!demo?'the meeting':demo.kind==='chat'?demo.title:demo.name?'the gathering for '+demo.name:'the celebration of life'
   const who=state.profile?.name||state.profile?.domain
   say((who?'Hi '+who+'! ':'')+'You’re guest '+state.guest+' at '+where+'.')
   if(state.offers.length){
     say('What would you like to do? You can type a reply or pick a number.')
     list('Available actions',options(state.offers))
   }else say('The host hasn’t opened any actions for you yet.').id='waiting'
   say('Type “templates” to swipe through what you can start from, or “chat ada:bob” to open a conversation with someone here.')
   if($('model').value)say('The assistant is on. Say everything in one go and it fills in the answers for you to check. It sends what you type here to OpenRouter. Choose “Guided chat” below to turn it off.')
   if(!demo)say('You can also type “follow jwize.com” to explore another domain, or “trait name Ada” to add a trait of your own.')
   status()
 }
 init().catch(e=>say(e.message)).finally(()=>{$('busy').hidden=true})
}
