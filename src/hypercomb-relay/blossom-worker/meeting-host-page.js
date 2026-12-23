import {skinCSS,applySkin} from './meeting-skin.js'
import {controls,controlCSS,manage} from './meeting-controls.js'
import {libraryUI,libraryControls} from './library-ui.js'
export function hostPage(nonce){
return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Hypercomb · Meeting host</title><style>
*{box-sizing:border-box}body{margin:0;background:#f2f6f4;color:#133935;font:16px/1.5 "Segoe UI",system-ui,sans-serif}
main{max-width:1160px;margin:auto;padding:28px 4vw}header,.line{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
header{margin-bottom:30px}strong{font-size:22px;letter-spacing:-1px}strong:before{content:'⬢';color:#cf8612;margin-right:8px}
small{font-size:14px;color:#456862}h1,h2,p{margin:0 0 12px}h1{letter-spacing:-1px;line-height:1.12}
.box,article{border:1px solid #d4e1da;background:white;border-radius:18px;padding:24px}
#setup{max-width:530px;margin:0 auto}label{display:block;font-weight:600;margin:18px 0 6px}
input,select,button{font:inherit;border-radius:11px;padding:11px 14px;border:1px solid #b8ccc5}
input,select{width:100%}button{cursor:pointer;color:#114f47;background:white;font-weight:600}
button:disabled{opacity:.6}button:hover{border-color:#005341}.primary{background:#11574f;color:white}
#start{margin-top:22px;width:100%}.grid{display:grid;grid-template-columns:minmax(290px,40%) 1fr;gap:32px;align-items:start}
#qr svg{width:100%;display:block}#invite{text-align:center;position:sticky;top:16px}
#metrics{background:#123f3e;color:#eafff7;padding:14px 20px;border-radius:12px;margin:18px 0}
#metrics b{color:#ffda89}article{margin-bottom:12px;padding:18px}article p{white-space:pre-wrap;margin:5px 0;overflow-wrap:anywhere}
#heading{font:28px Georgia,serif;margin:16px 0}#error:not(:empty),#summary:not(:empty){background:#fff1c8;padding:12px;margin:10px 0;border-radius:12px;white-space:pre-wrap}
article img{display:block;width:100%;max-height:70vh;object-fit:contain;margin:12px auto;border-radius:10px}
[hidden]{display:none!important}@media(max-width:740px){.grid{display:block}#invite{position:static;margin-bottom:20px}#qr{max-width:320px;margin:auto}}
strong:before{display:none}
${skinCSS}
${controlCSS}
#shelf{border:0;border-radius:18px;color:inherit;width:min(560px,94vw);padding:24px}#shelf::backdrop{background:#12272470}
#shelf article{margin-top:12px}#shelf h3{margin:0;overflow-wrap:anywhere}article button{margin-top:12px;font-size:14px;padding:7px 12px}
</style><main><header><strong><span id="mark">⬢</span>Hypercomb</strong><small>Meeting host · Private on this computer</small>${libraryUI}<button id="end" hidden>End meeting</button></header>
<div role="status" id="error"></div>
<section id="setup" class="box">
<h1>Start a group meeting</h1><p>Show one QR code. Guests join on their phones and post to your board.</p>
<label for="kind">Applications</label>
<select id="kind"><option value="both">Group chat + Celebration of life</option><option value="chat">Group chat</option><option value="memories">Celebration of life</option><option value="meeting">Group meeting or published domains</option></select>
<div id="groupField"><label for="group">Group name</label><input id="group" maxlength="48" placeholder="Group chat"></div>
<div id="personField"><label for="person">Remembering <small>· optional</small></label><input id="person" maxlength="64" placeholder="Name for the memory book"></div>
<label for="address">Host network</label><select id="address"></select>
<small>Use trusted private Wi-Fi. The local guest link uses HTTP, so other devices on the network could intercept traffic.</small>
<label for="shared">Shared test key <small>· optional</small></label>
<div class="line" id="saved" hidden><label><input type="checkbox" id="useSaved" style="width:auto"> Use saved key</label><button id="forget">Forget</button></div>
<input id="shared" type="password" autocomplete="off" placeholder="Shared OpenRouter key">
<small>Guest AI and requested host summaries share up to $5 across all tests. Use a lifetime limit with no reset.</small>
<label id="saveOption" hidden><input id="remember" type="checkbox" checked style="width:auto"> Remember on this PC</label>
<details style="margin-top:16px"><summary>Host summary settings</summary>
<label><input id="sharedSummary" type="checkbox" checked style="width:auto"> Allow summaries with the shared key</label>
<label for="mine">Separate summary key <small>· optional</small></label><input id="mine" type="password" autocomplete="off" placeholder="Personal OpenRouter key">
<small>Overrides the shared key for summaries. Billed separately and never saved.</small></details>
<details id="custom" hidden style="margin-top:18px"><summary>Applications and views</summary>
<label for="domains">Published domains</label><input id="domains" placeholder="domain.com, nextdomain.com">
<small>Leave blank for the three meeting actions. A domain must publish a requirements:records pool. Imported actions collect records for this private meeting only.</small>
<label><input id="grouped" type="checkbox" checked style="width:auto"> Include a view grouped by action</label>
</details>
<button id="start" class="primary">Start meeting & show QR</button>
</section>
<section id="room" hidden class="grid">
<div class="box" id="invite"><h1>Scan to join</h1><small>Connect to the host’s Wi-Fi first.</small><div id="qr"></div>
<button id="copy">Copy guest link</button>
<details style="margin:12px 0"><summary>Show invitation link</summary><input id="inviteLink" readonly aria-label="Guest invitation link"><small>Anyone with this link can join. Share it privately.</small></details>
<small id="time"></small></div>
<div><div class="line"><h1>Meeting board</h1><small id="live">Updating every 2 seconds</small></div>
<div id="metrics" class="line"></div>
${controls}<div id="summary"></div><div id="filters" class="line" hidden><select id="filter" aria-label="Board view"></select><button id="keepView" hidden>Adopt view template</button></div><div id="heading"></div><div id="feed"></div>
<button id="summarize" hidden>Summarize posts</button></div>
</section></main><script nonce="${nonce}">const __name=fn=>fn;(${dashboard.toString()})("${nonce}",(${manage.toString()}),(${applySkin.toString()}),(${libraryControls.toString()}))</script></html>`
}

function dashboard(nonce,manage,skin,libraryControls){
 const $=id=>document.getElementById(id)
 const config=()=>{
   const k=$('kind').value
   $('custom').hidden=k!=='meeting'
   $('groupField').hidden=!['both','chat'].includes(k)
   $('personField').hidden=!['both','memories'].includes(k)
 }
 $('kind').onchange=config;config()
 let latest
 const photos=new Map()
 $('filter').onchange=()=>{last='';paint(latest)}
 let active='',pending=false,last='',timer
 async function api(path,body={}){
   const resp=await fetch('/'+path,{method:'POST',headers:{'X-Meeting':nonce,'Content-Type':'application/json'},body:JSON.stringify(body)})
   const result=await resp.json()
   if(!resp.ok)throw Error(result.error||'Unable to connect.')
   return result
 }
 function paint(data){
   const joined=!!data.link
   $('setup').hidden=joined;$('room').hidden=$('end').hidden=!joined
   if(!joined){
     $('inviteLink').value=''
     if($('settings').open)$('settings').close()
     photos.clear()
     $('saved').hidden=!data.hasSaved
     $('useSaved').checked=data.hasSaved
     $('shared').placeholder=data.hasSaved?'Enter a different key to override':'Shared OpenRouter key'
     $('saveOption').hidden=!data.canSave||!$('shared').value.trim()
     $('shared').oninput=()=>{$('saveOption').hidden=!data.canSave||!$('shared').value.trim()}
     latest=null;active=last='';$('heading').textContent='';$('person').value=$('group').value='';$('qr').replaceChildren();$('summary').textContent='';$('feed').replaceChildren()
     $('address').replaceChildren(...data.addresses.map(a=>new Option(a,a)))
     $('start').disabled=!data.addresses.length
     if(!data.addresses.length)$('error').textContent='Connect to private Wi-Fi and reload.'
     else if(data.lan?.length)$('error').textContent='Only this PC can join. To let phones on your Wi-Fi scan in, restart the host with HYPERCOMB_HOST_BIND='+data.lan[0]+(data.lan.length>1?' (or '+data.lan.slice(1).join(', ')+')':'')+'.'
     return
   }
   if(!$('settings').open)skin(data.style)
   if(active!==data.link){
     $('filters').hidden=false
     $('filter').replaceChildren(new Option('All contributions',''))
     if(!data.demo)for(const v of data.scopes)$('filter').add(new Option(v.title,v.meaning))
     if(data.demo)$('filter').add(new Option('Photos','meeting:photo'))
     if(data.demo&&data.demo.kind!=='memories')$('filter').add(new Option(data.demo.title,'chat:message'))
     if(data.demo&&data.demo.kind!=='chat'){
       $('filter').add(new Option('Memory book','life:memory'))
       $('filter').add(new Option('Messages for the family','life:condolence'))
     }
     active=data.link;$('qr').innerHTML=data.qr
     $('inviteLink').value=active
     $('copy').textContent='Copy guest link'
     $('time').textContent='Up to 50 guests · Ends '+new Date(data.expires).toLocaleTimeString()
   }
   if(Date.now()>=data.expires)$('time').textContent='Session expired. New posts are closed.'
   $('metrics').replaceChildren()
   for(const label of [data.guests+(data.guests===1?' guest':' guests'),data.posts.length+(data.posts.length===1?' post':' posts'),data.credit===null?'Guided chat':'$'+(Math.floor(data.credit*1000)/1000).toFixed(3)+' AI left']){
     const b=document.createElement('b');b.textContent=label;$('metrics').append(b)
   }
   $('summarize').hidden=!data.personal||!data.posts.some(p=>p.meaning!=='meeting:photo')
   latest=data
   const tag=data.access.version+'|'+data.people.map(p=>p.verified?p.domain:'').join(',')+'|'+data.posts.map(p=>p.sig).join(',')
   if(last===tag)return
   last=tag
   $('feed').replaceChildren()
   const selected=$('filter').value
   $('keepView').hidden=!selected;$('keepView').disabled=false;$('keepView').textContent='Adopt view template'
   const rows=data.posts.filter(p=>!selected||p.meaning===selected)
   $('heading').textContent=selected.startsWith('life:')&&data.demo?.name?'Remembering '+data.demo.name:''
   if(!rows.length)$('feed').textContent='Waiting for the first contribution…'
   for(const post of rows){
     const article=document.createElement('article')
     const meta=document.createElement('small')
     const owner=data.people.find(p=>p.number===post.author)
     if(post.by){
       const badge=document.createElement('span')
       badge.className='identityHex'+(owner?.verified?' proven':'')
       badge.title=owner?.verified?'Verified domain key · '+owner.domain:'Unverified'
       badge.setAttribute('aria-label',badge.title)
       meta.append(post.by,badge)
     }
     meta.append('Guest '+post.author+' · '+post.meaning.split(':').pop()+' · '+new Date(post.at).toLocaleTimeString())
     article.append(meta)
     if(data.demo&&post.meaning==='meeting:photo'){
       const img=document.createElement('img')
       img.alt=post.values.caption
       article.append(img)
       if(!photos.has(post.sig))photos.set(post.sig,api('photo',{sig:post.sig}))
       photos.get(post.sig).then(({jpeg})=>{img.src='data:image/jpeg;base64,'+jpeg}).catch(()=>{photos.delete(post.sig);img.alt='Photo unavailable';last=''})
     }
     for(const [key,value] of Object.entries(post.values)){
       if(key==='signature'&&post.by?.split(' · ').includes(value))continue
       const p=document.createElement('p')
       p.textContent=post.meaning.startsWith('life:')||post.meaning==='chat:message'?(key==='signature'?'— ':'')+value:key[0].toUpperCase()+key.slice(1)+' · '+value
       article.append(p)
     }
     adopt(article,post.sig)
     $('feed').append(article)
   }
 }
 async function published(){
   const domains=[...new Set($('domains').value.toLowerCase().split(/[,\s]+/).filter(Boolean))]
   if(domains.length>8)throw Error('Choose up to eight domains.')
   async function digest(s){
     return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),v=>v.toString(16).padStart(2,'0')).join('')
   }
   const pool=await digest('requirements:records')
   const imports=[]
   for(const domain of domains){
     if(!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain))throw Error('Use a domain name only.')
     async function read(path){
       const r=await fetch('https://'+domain+'/'+path,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8000)})
       if(!r.ok||!r.body)throw Error('Could not read published actions from '+domain)
       const reader=r.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true})
       let data='',total=0
       for(;;){
         const {done,value}=await reader.read()
         if(done)return data+decoder.decode()
         total+=value.length
         if(total>16000){await reader.cancel();throw Error('Publication is too large.')}
         data+=decoder.decode(value,{stream:true})
       }
     }
     const names=(await read(pool+'/?held')).trim().split(/\s+/)
     if(names.length>20)throw Error('Too many offers on '+domain)
     const start=imports.length
     for(const name of names){
       if(!/^[0-9a-f]{64}$/.test(name))throw Error('Unexpected pool on '+domain)
       const body=await read(name)
       if(await digest(body)!==name)throw Error('Invalid signature on '+domain)
       const row=JSON.parse(body)
       if(['write','session'].includes(row.access))imports.push({domain,need:row.need,authoring:row.authoring,access:row.access})
     }
     if(imports.length===start)throw Error('No writable publications on '+domain)
   }
   return imports
 }
 async function update(action='status'){
   if(pending)return
   pending=true;clearTimeout(timer)
   $('start').disabled=true;$('error').textContent=''
   try{
     const result=await api(action,action==='start'?{useSaved:$('useSaved').checked,remember:!$('saveOption').hidden&&$('remember').checked,sharedSummary:$('sharedSummary').checked,personal:$('mine').value.trim(),shared:$('shared').value.trim(),address:$('address').value,grouped:$('grouped').checked,kind:$('kind').value,group:$('group').value,person:$('person').value,imports:$('kind').value==='meeting'?await published():[]}:{})
     if(action==='start')$('mine').value=$('shared').value=''
     paint(result)
     $('live').textContent='Updating every 2 seconds'
   }catch(e){$('error').textContent=e.message;$('live').textContent='Reconnecting…'}
   finally{pending=false;$('start').disabled=!$('address').value;if(active)timer=setTimeout(()=>update(),2000)}
 }
 manage($,()=>latest,api,paint,skin)
 const adopt=libraryControls($,api,()=>latest,paint)
 $('start').onclick=()=>update('start')
 $('forget').onclick=()=>{if(confirm('Remove the saved test key from this PC?'))update('forget')}
 $('end').onclick=()=>{if(confirm('End the meeting and clear the temporary board? Any saved test key stays on this PC.'))update('end')}
 $('inviteLink').onclick=()=>$('inviteLink').select()
 $('copy').onclick=async()=>{
   try{await navigator.clipboard.writeText(active);$('copy').textContent='Copied'}
   catch{$('inviteLink').parentElement.open=true;$('inviteLink').select();$('copy').textContent='Select and copy the link'}
 }
 $('summarize').onclick=async()=>{
   if(!confirm('Send meeting posts to OpenRouter for a summary using the configured summary key?'))return
   const link=active
   $('summarize').disabled=true
   try{const result=await api('summary');if(link===active)$('summary').textContent=result.summary}
   catch(e){$('summary').textContent=e.message}finally{$('summarize').disabled=false}
 }
 update()
}
