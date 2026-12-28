import { signature } from './publication-adapter.js'
import { contracts } from './session-contract.js'

export function sessionPage() {
  const nonce = crypto.randomUUID()
  return new Response(`<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Community session · Hypercomb</title>
<style nonce="${nonce}">
*{box-sizing:border-box}body{margin:0;background:#f6f6ef;color:#152f30;font:16px/1.45 system-ui,sans-serif}
main{max-width:650px;margin:auto;padding:20px 18px calc(30px + env(safe-area-inset-bottom));overflow-wrap:anywhere}
header,nav,.row{display:flex;align-items:center;gap:8px}header{justify-content:space-between;margin-bottom:24px}
strong{letter-spacing:-.5px;font-size:19px}header strong:before{content:'⬢';color:#db8a16;margin-right:6px}
small,#credit{color:#426561;font-size:13px}#credit{font-variant-numeric:tabular-nums}
nav:empty{display:none}nav{background:#e4ebe4;padding:4px;border-radius:15px;gap:2px}
button,input,textarea{font:inherit;border-radius:12px;padding:12px;border:1px solid #c8d4cc;min-height:46px}
button{background:white;color:#153f3c;cursor:pointer;font-weight:600}
button:hover,button:focus-visible{border-color:#007463}button:disabled{opacity:.55;cursor:default}
nav button{flex:1;font-size:14px;background:transparent;border:0;padding:9px 2px}
button.active,.primary{background:#12594f;color:white}
h1{font-size:clamp(27px,7vw,36px);letter-spacing:-1.2px;line-height:1.12;margin:20px 0 10px}
p{margin:8px 0 14px}h2{font-size:14px;letter-spacing:.04em;margin:22px 0 8px;color:#426561}
.card,article{padding:16px;background:white;border:1px solid #d8e0d7;border-radius:16px;margin:10px 0;white-space:pre-wrap}
.domain{margin:10px 0;background:white;border:1px solid #d8e0d7;border-radius:16px;overflow:hidden}
.domain>.row{padding:5px 10px}.toggle{flex:1;min-width:0;text-align:left;border:0;padding:10px 6px}
.toggle:before{content:'▸';float:left;margin:1px 10px 12px 0;color:#067261}
.toggle[aria-expanded=true]:before{content:'▾'}.toggle small,.action small{display:block;font-weight:400;margin:3px 0}
.quiet{background:transparent;border:0;font-size:14px;text-decoration:underline;text-underline-offset:3px}
.actions{padding:0 15px}.action{border-top:1px solid #e0e7de;padding:14px 0}
.action .row{margin-top:10px;gap:6px;flex-wrap:wrap}.action button{padding:10px;font-size:14px}
select{width:100%;font:inherit;min-height:46px;border:1px solid #c8d4cc;border-radius:12px;background:white;color:inherit}
input,textarea{background:white;color:inherit;width:100%;min-width:0}textarea{resize:vertical;display:block;margin:8px 0}
label{display:block;margin:10px 0}input[type=checkbox]{width:20px;min-height:20px;vertical-align:middle;accent-color:#12594f}
#notice:not(:empty){background:#ffedc7;border-radius:10px;padding:12px;margin:12px 0}
#notice{white-space:pre-line}.mine{background:#dceee6;margin-left:27px}.hint{color:#44635f;font-size:14px}
.full{width:100%;margin-top:8px}.row button{flex-shrink:0}form{margin-top:12px}.row:not(form){flex-wrap:wrap}
body{background:#f4f6f5;color:#142f33;font-family:"Segoe UI",system-ui,sans-serif}
main{max-width:628px;margin:0 auto;padding:18px 18px calc(36px + env(safe-area-inset-bottom))}
header{margin-bottom:18px}header strong{display:flex;gap:9px;align-items:center;font-size:21px;letter-spacing:-.9px}
header strong:before,.toggle:before{display:none}#credit{font-size:12px;font-weight:600;padding:5px 9px;background:#e1ece8;border-radius:8px}
nav{border-bottom:1px solid #cad8d4;padding:0 0 1px;border-radius:0;background:none;gap:0}
nav button,nav button.active{border-radius:0;background:none;color:#4d676b;font-size:15px;border-bottom:3px solid transparent}
nav button.active{border-color:#086454;color:#08574b}
button:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible{outline:3px solid #cf8d21;outline-offset:2px}
button{font-size:15px;line-height:1.35;transition:background .15s}
button:hover{background:#edf4f1}button.primary:hover{background:#063f36}button:active{transform:translateY(1px)}
h1{margin:24px 0 12px;font-size:clamp(26px,6vw,33px);font-weight:680}
h2{letter-spacing:1.2px;text-transform:uppercase;font-size:11px;color:#496864;margin:22px 0 9px}
.mast{margin:20px 0 16px;position:relative;overflow:hidden;background:#103e40;color:white;border-radius:19px;padding:20px}
.mast:after{content:"";pointer-events:none;position:absolute;right:-37px;top:-20px;width:146px;height:150px;background:url("data:image/svg+xml,%3Csvg width='52' height='90' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M0 15 26 0 52 15V45L26 60 0 45ZM26 60V90M26 0V-1M0 45 -26 60M52 45 78 60' stroke='%2375b3a3' fill='none'/%3E%3C/svg%3E");opacity:.33;transform:rotate(12deg)}
.mast h1{font-size:clamp(26px,6vw,33px);margin:8px 0;position:relative;z-index:1}
.mast small{color:#bde0d7;font-size:13px}.mast b{color:#ffcf74;text-transform:uppercase;font-size:11px;letter-spacing:1.6px}
.domain{border-radius:17px;box-shadow:0 2px 6px #193c3510}.domain>.row{background:#fff;padding:6px 10px}
.toggle{display:grid;grid-template-columns:1fr auto;align-items:center;gap:0 8px}
.toggle span{font-size:17px}.toggle small{font-size:12px;margin:1px 0 0}.toggle:after{content:'⌄';font-size:22px;grid-column:2;grid-row:1/3}
.toggle[aria-expanded=true]:after{transform:rotate(180deg)}
.action{padding:16px 0}.action b{font-size:17px;font-weight:650}.action small{font-size:13px}
.action button{border-radius:10px;flex:auto;padding:9px 7px;min-height:44px;font-size:14px}
.action .row{gap:7px}.action .row button:last-child{background:#eef3f1;border-color:#eef3f1}
.action .row button.primary{color:#fff;background:#0c6053;border-color:#0c6053}
label{font-weight:600}textarea,input,select{font-weight:400}
form.row{background:#fff;border:1px solid #abc3bb;border-radius:16px;padding:6px;box-shadow:0 2px 6px #193c350a}
form.row input{border:0;padding:10px 6px}form.row button{min-height:44px}
article{font-size:16px;white-space:pre-wrap}article p{margin:5px 0}article small{font-size:12px}
.mine{border-radius:16px 16px 4px 16px;background:#def0e9}
.review{padding:18px}.review b{display:block;text-transform:capitalize;font-size:14px;color:#426561}
.review p{margin:4px 0 12px}.review button{font-size:14px;min-height:42px}
.preview{padding-top:18px;display:flex;gap:10px;align-items:center;justify-content:space-between}
.preview button{font-size:13px;flex-shrink:0;padding:6px 9px}
@media(max-width:370px){main{padding-inline:12px}.actions{padding:0 10px}.mast{padding:17px}header strong{font-size:19px}nav button{font-size:14px}.action .row{gap:4px}.action button{padding:8px 6px;font-size:13px}}

</style></head><body><main><header><strong><svg width="29" height="31" viewBox="0 0 30 32" aria-hidden="true"><path fill="#0d5953" d="M15 0 29 8v16l-14 8L1 24V8z"/><path fill="none" stroke="#ffc357" stroke-width="3" d="M9 9v14m12-14v14M9 16h12"/></svg>Hypercomb</strong><span id="credit"></span></header>
<nav hidden id="tabs"></nav><div id="notice" role="status"></div><section id="screen"></section>
</main><script nonce="${nonce}">const __name = fn => fn; (${client.toString()})((${contracts.toString()})(),(${signature.toString()}))</script></body></html>`,
  {headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store',
    'Content-Security-Policy':"default-src 'none'; img-src data:; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'; connect-src https: 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"}})
}

function client({catalog,valid,longest,complete},signature) {
  const $ = id=>document.getElementById(id)
  const screen=$('screen'), notice=$('notice'), tabs=$('tabs')
  tabs.hidden=false
  function el(tag,text='',cls='',parent=screen) {
    const node=document.createElement(tag)
    node.textContent=text
    node.className=cls
    parent.append(node)
    return node
  }
  let busy=false
  async function run(fn) {
    if (busy) return
    busy=true
    notice.textContent=''
    try { await fn() } catch(e) { notice.textContent=e.message }
    finally { busy=false }
  }
  function button(label,fn,cls='',parent=screen) {
    const b=el('button',label,cls,parent)
    b.type='button'
    b.onclick=()=>run(fn)
    return b
  }
  function form(placeholder,fn,label='Send') {
    const f=el('form','','row'), input=el('input','','',f)
    input.placeholder=placeholder
    input.setAttribute('aria-label',placeholder)
    input.required=true; input.autocomplete='off'
    input.maxLength=800
    const b=el('button',label,'primary',f)
    f.onsubmit=e=>{
      e.preventDefault()
      if (!input.value.trim()) return
      run(async()=>{ b.disabled=true
        try { await fn(input.value.trim()) } finally { b.disabled=false }
      })
    }
    return input
  }
  const home=location.origin
  const storage='hypercomb-session:'
  const fragment=location.hash.slice(1)
  history.replaceState(null,'',location.pathname)
  const rooms=new Map()
  const passes=JSON.parse(sessionStorage.getItem(storage+'passes')||'{}')
  const meeting=!!(fragment||passes[home])
  const followed=new Set(JSON.parse(localStorage.getItem(storage+'follow')||'[]'))
  if(meeting) followed.clear()
  let tab='Chat', draft, log=[], current=home, mode='Feed'
  const device=origin=>{
    const key=storage+'key:'+origin
    if (!localStorage.getItem(key)) localStorage.setItem(key,Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join(''))
    return localStorage.getItem(key)
  }
  async function pool(origin,meaning,limit) {
    const url=origin+'/'+await signature(meaning)+'/'
    async function get(path,max) {
      const response=await fetch(path,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(7000)})
      if(!response.ok || response.status===204) throw Error(host(origin)+' does not offer '+meaning)
      const reader=response.body.getReader(), decoder=new TextDecoder('utf-8',{fatal:true})
      let text=''
      while(true) {
        const {value,done}=await reader.read()
        if(done) return text+decoder.decode()
        max-=value.length
        if(max<0){await reader.cancel();throw Error('Pool response too large.')}
        text+=decoder.decode(value,{stream:true})
      }
    }
    const names=(await get(url+'?held',65536)).trim().split(/\s+/).filter(Boolean)
    if(names.some(n=>!/^[a-f0-9]{64}$/.test(n))) throw Error('Unsupported pool listing.')
    return Promise.all(names.slice(0,limit).map(async name=>{
      const body=await get(origin+'/'+name,40000)
      if(await signature(body)!==name) throw Error('Publication signature mismatch.')
      return JSON.parse(body)
    }))
  }
  async function request(origin,action,data={}) {
    const room=rooms.get(origin)
    if(room?.adapter) {
      if(action==='post') {
        const body=JSON.stringify(data.values,Object.keys(data.values).sort()), name=await signature(body)
        const response=await fetch(origin+'/'+await signature(data.meaning)+'/'+name,{method:'PUT',credentials:'omit',
          redirect:'error',signal:AbortSignal.timeout(10000),body,headers:{'Content-Type':'application/json','If-Match':'"'+data.contract+'"'}})
        if(!response.ok || await response.text()!==name) throw Error('Publication unconfirmed. Refresh the domain and review.')
        room.posts.unshift({meaning:data.meaning,values:data.values})
      } else {
        const posts=[]
        for(const need of room.offers) {
          const rows=await pool(origin,need.meaning,20)
          for(const values of rows) if(complete(need,values)) posts.push({meaning:need.meaning,values})
        }
        room.posts=posts
      }
      return
    }
    const response=await fetch(origin+'/session',{method:'POST',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(75000),
      headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,action,pass:passes[origin],device:device(origin)})})
    const result=await response.json()
    if (result.remaining!=null) {
      if(action==='join' && result.offers) result.offers=catalog(result.offers)
      Object.assign(rooms.get(origin),result)
      balance()
    }
    if (!response.ok) throw Error(result.error||'Session unavailable.')
    return result
  }
  function balance() {
    const room=rooms.get(home)
    $('credit').textContent=room?.ai ? '$'+(Math.floor(room.remaining/1000)/1000).toFixed(3)+' shared AI left' : 'Guided chat'
  }
  async function follow(value,pass) {
    const url=new URL(value.includes('://')?value:'https://'+value)
    if (!meeting && url.pathname==='/session' && url.hash && url.origin===home){location.assign(url.href);location.reload();return}
    if (url.username || url.password) throw Error('Enter a domain without credentials.')
    if (url.protocol!=='https:' && url.origin!==home) throw Error('Use a secure domain.')
    const origin=url.origin
    if (url.pathname==='/session' && url.hash) {if(origin!==home) throw Error('Open that QR link directly to join the other meeting.');pass=url.hash.slice(1)}
    if(meeting && origin===home){
      rooms.set(home,{offers:[],writable:true})
      if(pass) passes[home]=pass
      await request(home,'join')
      sessionStorage.setItem(storage+'passes',JSON.stringify(passes))
      return
    }
    const rows=await pool(origin,'requirements:records',20)
    if(!rows.length || !['session','write','read'].includes(rows[0].access) || rows.some(r=>r.access!==rows[0].access))
      throw Error('No compatible publication shapes on '+url.host)
    const adapter=rows[0].access!=='session'
    const offers=catalog(rows.map(r=>r.need))
    rooms.set(origin,{offers,adapter,writable:rows[0].access!=='read'})
    if(origin!==home) followed.add(origin)
    localStorage.setItem(storage+'follow',JSON.stringify([...followed]))
    if(pass) passes[origin]=pass
    sessionStorage.setItem(storage+'passes',JSON.stringify(passes))
    if(adapter) rooms.get(origin).posts=[]
    else if(origin===home && passes[origin]) await request(origin,'join')
  }
  const host=o=>new URL(o).host
  const promptFor=(name,f)=>name.replaceAll('-',' ')+(f.choices?' ('+f.choices.join(', ')+')':f.colour?' (#rrggbb)':f.text?'':' ('+f.min+'–'+f.max+')')
  // Both entry points point to the same verified catalog items. A search
  // can only narrow the list. It never changes subscriptions or posts data.
  const expanded=new Set([home])
  let search='', suggested=null, viewMeaning=''
  const origins=()=>[home,...[...followed].filter(o=>o!==home)]
  const keyOf=(o,n)=>o+'|'+JSON.stringify(n)
  function actionList(){
    return origins().flatMap(origin=>(rooms.get(origin)?.offers||[]).map(need=>({origin,need,key:keyOf(origin,need)})))
  }
  function words(text){
    const stop=new Set('want meeting group post thing a an about all action actions any are available be can communities community could create data do domain domains discover does explore find for follow followed from get have help here how i in input is it like list me my of on or our please record records show some something start that the their there these things this to want what whats where which with would you your'.split(' '))
    return (text.toLowerCase().replace(/introductions?|introductions?\b/g,'introduce').replace(/ideas?|suggestions?/g,'topic').replace(/myself/g,'yourself').replace(/['’]/g,'').match(/[\p{L}\p{N}]+/gu)||[])
      .map(w=>w.replace(/ies$/,'y').replace(/([^s])s$/,'$1')).filter(w=>!stop.has(w))
  }
  function localMatches(message){
    const names=message.toLowerCase().match(/\b[a-z0-9.-]+\.[a-z]{2,}\b/g)||[]
    const terms=words(message.replace(/\b[a-z0-9.-]+\.[a-z]{2,}\b/gi,''))
    const matches=actionList().filter(a=>!names.length||names.includes(host(a.origin)))
    const ranked=matches.map(a=>{
      const {need,origin}=a
      const labels=words([need.meaning,need.description,...Object.keys(need.fields),host(origin).split('.')[0]].join(' '))
      const score=terms.reduce((sum,t)=>sum+(labels.includes(t)?1:0),0)
      return {...a,score}
    })
    const best=Math.max(0,...ranked.map(a=>a.score))
    return {matches,short:ranked.filter(a=>!terms.length||a.score===best&&best>0)}
  }
  function start(origin,need,direct){
    if(draft && (origin!==draft.origin || keyOf(origin,need)!==keyOf(origin,draft.need)) &&
       !confirm('Discard your current draft and start a different action?')) return
    if(!draft || origin!==draft.origin || keyOf(origin,need)!==keyOf(origin,draft.need))
      draft={origin,need,values:{},id:Array.from(crypto.getRandomValues(new Uint8Array(18)),n=>n.toString(16).padStart(2,'0')).join(''),sent:new Set(),targets:new Set([origin]),back:tab}
    draft.direct=direct
    show('Chat')
  }
  function domainRow(origin,items,shortlist=false){
    const room=rooms.get(origin)
    const group=el('div','','domain')
    const row=el('div','','row',group)
    const body=el('div','','actions',group)
    const toggle=button('',()=>{
      body.hidden=!body.hidden
      if(!shortlist) body.hidden?expanded.delete(origin):expanded.add(origin)
      toggle.setAttribute('aria-expanded',String(!body.hidden))
    },'toggle',row)
    body.hidden=!(shortlist||expanded.has(origin))
    toggle.setAttribute('aria-expanded',String(!body.hidden))
    el('span',host(origin),'',toggle)
    el('small',room?items.length+(items.length===1?' action':' actions'):'Unavailable','',toggle)
    if(origin!==home && !shortlist) button('Unfollow',()=>{
      followed.delete(origin); rooms.delete(origin);delete passes[origin];expanded.delete(origin)
      localStorage.setItem(storage+'follow',JSON.stringify([...followed]))
      sessionStorage.setItem(storage+'passes',JSON.stringify(passes))
      if(current===origin) {current=home;viewMeaning=''}
      if(draft?.origin===origin) draft=null
      draft?.targets.delete(origin)
      suggested=null
      show(tab)
    },'quiet',row)
    if(!room){
      button('Try again',async()=>{await follow(origin);show(tab)},'',body)
      return
    }
    if(!room.posts) el('p','Paste this domain’s invitation in Communities to post.','hint',body)
    for(const {need} of items){
      const entry=el('div','','action',body)
      el('b',need.description,'',entry)
      el('small',Object.keys(need.fields).map(k=>k.replaceAll('-',' ')).join(' · '),'',entry)
      const controls=el('div','','row',entry)
      if(room.writable){
        button('Start chat',()=>start(origin,need,false),'primary',controls)
        button('Open form',()=>start(origin,need,true),'',controls)
      }
      if(room.posts) button('View',async()=>{
        await request(origin,'read')
        current=origin;viewMeaning=need.meaning;show('Views')
      },'',controls)
    }
  }
  async function discoverWithAI(){
    const {matches,short}=localMatches(search)
    const priority=new Set(short.map(a=>a.key))
    const candidates=matches.filter(a=>a.origin===home).sort((a,b)=>Number(priority.has(b.key))-Number(priority.has(a.key)))
    const entries=[]
    for(const {origin,need} of candidates) {
      const item=[host(origin),need.description,need.meaning,Object.keys(need.fields)]
      if(entries.length===20||JSON.stringify([...entries,item]).length>2350) break
      entries.push(item)
    }
    if(!entries.length) throw Error('Try a followed domain.')
    notice.textContent='Finding relevant actions…'
    const result=await request(home,'ask',{purpose:'discover',message:search,meanings:entries.map(e=>e[2])})
    let ids
    try{ ids=JSON.parse(result.answer) }catch{}
    if(!Array.isArray(ids)) throw Error('No usable suggestion. Your local results are still here.')
    suggested=new Set(ids.filter(i=>Number.isInteger(i)&&i>=0&&i<entries.length).map(i=>candidates[i].key))
    show('Chat')
    notice.textContent=entries.length<matches.length?'AI considered the first '+entries.length+' actions. Narrow your question to a domain to see more.':''
  }
  function discovery(){
    if(meeting) {
      const mast=el('div','','mast')
      el('b','Guest '+rooms.get(home).guest+'  ·  Private session','',mast)
      el('h1','Group meeting','',mast)
      el('small','Choose an action or tell me what you’d like to share.','',mast)
    } else {
      el('h1','What would you like to do?')
      el('p','Ask about a domain or search across your communities.','hint')
    }
    for(const line of log.slice(-2)) el('article',line.text,'mine')
    form(meeting?'I want to suggest a topic':'What can I do here?',message=>{
      search=message; suggested=null; log.push({text:message});show('Chat')
    })
    const {matches,short}=localMatches(search)
    const selected=suggested?matches.filter(a=>suggested.has(a.key)):short
    const groups=new Map()
    for(const item of selected) {
      if(!groups.has(item.origin)) groups.set(item.origin,[])
      groups.get(item.origin).push(item)
    }
    if(search){
      el('p',selected.length?'I found '+selected.length+(selected.length===1?' action':' actions')+' across '+groups.size+(groups.size===1?' domain.':' domains.'):'No matching actions. Try another topic or check your followed domains.','hint')
      if(rooms.get(home)?.canDiscover && matches.length && !suggested){
        button('Find matches with JEV',discoverWithAI,'full')
        el('small','Uses session credit. Sends your question, domain names, actions and field names to JEV on OpenRouter via '+host(home)+'.')
      }
      button(meeting?'Show all actions':'Show all domains',()=>{search='';suggested=null;log=[];show('Chat')},'quiet')
    }
    el('h2',search?'Matches':meeting?'Meeting host':'Followed domains')
    for(const [origin,items] of groups) domainRow(origin,items,!!search)
    if(rooms.get(home)?.ai) el('p','Shared AI budget · $5 for the meeting. Guided chat and posting are free.','hint')
  }
  function community(){
    el('h1','Communities')
    el('p','Follow a domain to explore its actions. Paste a session invite to participate.','hint')
    form('Domain or invitation link',async value=>{
      await follow(value)
      expanded.add(new URL(value.includes('://')?value:'https://'+value).origin)
      suggested=null
      show(tab)
    },'Follow')
    el('h2','Followed domains')
    const items=actionList()
    for(const o of origins()) domainRow(o,items.filter(a=>a.origin===o))
  }
  function directForm(fields){
    const {values}=draft
    const f=el('form')
    for(const [key,rule] of fields){
      const label=el('label',promptFor(key,rule),'',f)
      const control=el(rule.choices?'select':rule.text?'textarea':'input','','',label)
      if(rule.choices) {
        el('option','Choose…','',control).value=''
        for(const choice of rule.choices) el('option',choice,'',control)
      } else if(rule.text) control.maxLength=longest(draft.need)
      else if(rule.colour) {control.placeholder='#336699';control.pattern='#[0-9A-Fa-f]{6}'}
      else {control.type='number';control.min=rule.min;control.max=rule.max;control.step=1}
      control.required=true;control.value=values[key]??''
      control.oninput=()=>{
        if(!control.value) delete values[key]
        else values[key]='min' in rule?Number(control.value):control.value
      }
    }
    el('button','Review record','primary full',f)
    f.onsubmit=e=>{
      e.preventDefault()
      run(()=>{
        if(!complete(draft.need,values)) throw Error('Check the required fields.')
        draft.direct=false;show('Chat')
      })
    }
    button('Continue in chat',()=>{draft.direct=false;show('Chat')},'full')
  }

  function conversation() {
    const {need,origin,values,targets,sent}=draft
    const fields=Object.entries(need.fields)
    if(need.meaning==='meeting:introduction'||need.meaning==='meeting:topic') fields.reverse()
    el('h1',need.description)
    el('small',meeting?'Private group meeting · Guest '+rooms.get(home).guest:host(origin)+'  /  '+need.meaning)
    const missing=fields.find(([k,f])=>!valid(f,values[k],longest(need)))
    if (draft.direct && !sent.size) directForm(fields)
    else if (!missing) {
      el('h2','Review before sharing')
      for (const [k] of fields) {
        const row=el('article','','review')
        el('b',k,'',row);el('p',String(values[k]),'',row)
        if(!sent.size) button('Edit',()=>{draft.direct=true;show(tab)},'',row)
      }
      if(meeting) el('p','Visible to the host and everyone in this meeting.','hint')
      else el('h2','Post to')
      targets.forEach(o=>{if(!rooms.get(o)?.posts || !rooms.get(o).writable) targets.delete(o)})
      if(!meeting) for(const [o,room] of rooms) {
        if (!room.posts || !room.writable || !room.offers.some(n=>JSON.stringify(n)===JSON.stringify(need))) continue
        const label=el('label'), box=el('input','','',label)
        box.type='checkbox';box.checked=targets.has(o);box.disabled=sent.has(o)
        box.onchange=()=>box.checked?targets.add(o):targets.delete(o)
        label.append(' '+host(o)+(sent.has(o)?' · shared':''))
      }
      if(!rooms.get(origin)?.posts) el('p','Add a session invite in Communities to share there.')
      button(meeting?'Post to meeting':'Post to selected',async()=>{
        if(!complete(need,values)) throw Error('Check your answers.')
        const dest=[...targets].filter(o=>!sent.has(o))
        if(!dest.length) throw Error('Select a new destination.')
        const contract=meeting ? rooms.get(home).shapes[need.meaning] : await signature(JSON.stringify(need))
        const messages=[]
        for(const o of dest) {
          try {await request(o,'post',{contract,meaning:need.meaning,id:draft.id,values}); sent.add(o);current=o;messages.push(meeting?'Posted to the meeting board.':'Shared on '+host(o))}
          catch(e){messages.push(host(o)+' · '+e.message)}
        }
        if(dest.every(o=>sent.has(o))) {draft=null;viewMeaning='';show('Views')} else show(tab)
        notice.textContent=messages.join('\n')
      },'primary full')
    } else {
      for(const [k] of fields) if(Object.hasOwn(values,k)) el('article',k+' · '+values[k],'mine')
      const [name,f]=missing
      const prompts={name:'What name would you like the group to see?',interests:'What are you interested in discussing today?',question:'What would you like to ask the group?',topic:'What topic should we discuss?',details:'What would you like the group to know about it?'}
      el('h2','Question '+(fields.indexOf(missing)+1)+' of '+fields.length)
      el('article',prompts[name]||'What would you enter for '+promptFor(name,f)+'?')
      const accept=v=>{if(!valid(f,v,longest(need))) throw Error('Please check '+promptFor(name,f)+'.'); values[name]=v;show(tab)}
      if (f.choices) for(const v of f.choices) button(v,()=>accept(v))
      const input=form('Your answer',v=>accept('min' in f?Number(v):v))
      input.maxLength=f.text?longest(need):80
      if ('min' in f) input.inputMode='numeric'
      if(origin===home && rooms.get(home)?.canAsk){
        button('Fill several fields with AI',async()=>{
          if(!input.value.trim()) throw Error('Describe your record in the answer box first.')
          notice.textContent='Reading your answer…'
          const result=await request(home,'ask',{message:input.value,meaning:need.meaning,current:name})
          notice.textContent=''
          let fields
          try {fields=JSON.parse(result.answer.replace(/^\s*```(?:json)?|```\s*$/g,''))}catch{}
          const accepted=Object.entries(need.fields).filter(([k,s])=>!Object.hasOwn(values,k)&&valid(s,fields?.[k],longest(need)))
          if(!accepted.length) throw Error('No matching fields. Try a single answer.')
          for(const [k] of accepted){values[k]=fields[k];}
          show(tab)
        },'full')
        el('p','Send answers one at a time for free. AI sends this answer and the field definitions through '+host(home)+' to OpenRouter. JEV decides whether a small model is needed.','hint')
      } else el('p','Guided chat is free. You can review and edit before posting.','hint')
    }
    if(missing&&!draft.direct) button('Open form',()=>{draft.direct=true;show(tab)},'full')
    button(draft.back==='Communities'?'Back to communities':'Back to actions',()=>{
      if(Object.keys(values).length && !confirm('Discard this draft?')) return
      const back=draft.back;draft=null;show(back)
    },'full')
  }
  function views(){
    el('h1',meeting?'Meeting board':'Records')
    if(!meeting) for(const [o,r] of rooms) if(r.posts) button(host(o),async()=>{await request(o,'read');current=o;viewMeaning='';show(tab)},current===o?'active':'')
    const row=el('div','','row')
    for(const view of ['Feed','By topic']) button(view,()=>{mode=view;show(tab)},mode===view?'active':'',row)
    button('Refresh',async()=>{await request(current,'read');show(tab)},'',row)
    const room=rooms.get(current)
    const title=m=>room?.offers.find(n=>n.meaning===m)?.description||m
    if(viewMeaning) button(title(viewMeaning)+' · Show all topics',()=>{viewMeaning='';show(tab)},'full')
    const posts=(room?.posts||[]).filter(p=>!viewMeaning||p.meaning===viewMeaning)
    if(room?.adapter) el('p','Up to 20 records per pool. Refresh for changes.','hint')
    if(!posts.length) el('p',room?.writable?'No records yet. Start a conversation to add one.':'Select a connected community to view its records.')
    const render=p=>{
      const card=el('article')
      el('small',(p.author?'Guest '+p.author+' · ':'')+(p.at?new Date(p.at).toLocaleTimeString()+' · ':'')+title(p.meaning),'',card)
      for(const [key,value] of Object.entries(p.values)) el('p',key+' · '+value,'',card)
    }
    if(mode==='Feed') posts.forEach(render)
    else for(const key of new Set(posts.map(p=>p.meaning))) {
      el('h2',title(key));posts.filter(p=>p.meaning===key).forEach(render)
    }
  }
  function show(next){
    tab=next;screen.replaceChildren();tabs.replaceChildren()
    for(const t of (meeting?['Chat','Views']:['Chat','Communities','Views'])) {
      const label=meeting?(t==='Views'?'Meeting board':draft?'Resume chat':'Chat'):t
      button(label,async()=>{if(t==='Views'&&rooms.get(current)?.posts) {viewMeaning='';await request(current,'read')}show(t)},tab===t?'active':'',tabs)
    }
    if(tab==='Communities') community()
    else if(tab==='Views') views()
    else if(draft) conversation()
    else discovery()
    window.scrollTo(0,0)
  }
  run(async()=>{
    el('h1','Join a session')
    el('p','Scan the host’s code or paste an invitation to get started.')
    form('Session invitation',value=>{
      const url=new URL(value)
      if(url.pathname!=='/session'||!url.hash||url.origin!==home) throw Error('Paste this host’s complete invitation.')
      if(url.origin!==home) throw Error('Open the invitation on the original host.')
      location.assign(url.href);location.reload()
    },'Join')
    if(!meeting) button('Explore communities',async()=>{
      delete passes[home]
      await follow(home)
      for(const o of followed) if(o!==home) {try {await follow(o)}catch{}}
      show('Communities')
    },'full')
    if(!fragment&&!passes[home]) return
    notice.textContent='Joining the meeting…'
    await follow(home,fragment)
    notice.textContent=''
    show('Chat')
    for(const o of followed) if(o!==home) {
      try {await follow(o)}catch{}
    }
    if(!draft && tab==='Chat' && !screen.querySelector('input')?.value) show(tab)
  })
}
