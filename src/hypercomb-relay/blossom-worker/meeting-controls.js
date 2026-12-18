export const controls=`
<div class="line" id="controls"><button id="people">People & access</button><button id="look">Presentation</button></div>
<dialog id="settings"><div class="line"><h2 id="settingsTitle"></h2><button id="dismiss">Close</button></div>
<div id="editor"></div><p role="alert" id="problem"></p><button class="primary" id="apply">Save changes</button></dialog>`
export const controlCSS=`
#controls{justify-content:flex-start;margin:0 0 18px}
#settings{width:min(540px,96vw);max-height:90dvh;overflow:auto;padding:22px;border:0;border-radius:20px;color:inherit}
#settings::backdrop{background:#12272470}
#settings h3{margin:20px 0 6px}#settings button,#settings input,#settings select{min-width:0}
#settings input[type=checkbox]{width:auto;accent-color:var(--ink);margin:0 10px 0 0}
#settings .check{display:flex;align-items:center;font-weight:400;border-bottom:1px solid #dce6e0;margin:0;padding:11px 0;overflow-wrap:anywhere}
#settings .line>input,#settings .line>select{flex:1}
#settings .line{margin:10px 0}#problem{color:#90241e;margin-top:16px}
#apply{width:100%}#editor p{font-size:14px;margin:8px 0}#matches{max-height:23vh;overflow:auto}
#editor details{border-bottom:1px solid #d7e1dc;padding:10px 0}summary{cursor:pointer}
`
export function manage($,latest,api,refresh,skin){
  const modal=$('settings'),root=$('editor')
  const add=(parent,tag,text='',cls='')=>{
    const el=document.createElement(tag);el.textContent=text;el.className=cls;parent.append(el);return el
  }
  function check(parent,text,on,fn){
    const row=add(parent,'label','','check'),input=add(row,'input')
    input.type='checkbox';input.checked=on;input.onchange=()=>fn(input.checked)
    row.append(document.createTextNode(text))
    return row
  }
  function open(appearance){
    const data=latest()
    const {groups,rules,version}=structuredClone(data.access)
    let fills=structuredClone(data.fills)
    root.replaceChildren();$('problem').textContent=''
    $('settingsTitle').textContent=appearance?'Presentation':'People & access'
    modal.showModal()
    if(appearance){
      const {templates,traits,choices}=data.designs
      add(root,'p','Apply a template or mix individual parts. Your invitation and access rules stay the same.')
      const field=(title,items)=>{
        const label=add(root,'label',title),select=add(label,'select')
        for(const [text,value] of items)select.add(new Option(text,value))
        return select
      }
      const preset=field('Template',[['Custom',''],...templates.map(t=>[t.title,t.title])])
      const fields=traits.map(word=>{
        const options=choices.filter(c=>c.word===word)
        const select=field(word==='qr'?'QR frame':word[0].toUpperCase()+word.slice(1),options.map(c=>[c.title,c.sig]))
        select.onchange=()=>{fills=fills.filter(f=>f.word!==word);fills.push({word,sig:select.value});draw()}
        return {word,select}
      })
      function draw(){
        preset.value=templates.find(t=>t.fills.every(f=>fills.some(x=>x.word===f.word&&x.sig===f.sig)))?.title||''
        const style={}
        for(const {word,select} of fields){
          const c=choices.find(x=>x.word===word&&x.sig===fills.find(f=>f.word===word)?.sig)||choices.find(x=>x.word===word)
          select.value=c.sig;Object.assign(style,c.value)
        }
        skin(style)
      }
      preset.onchange=()=>{if(preset.value)fills=structuredClone(templates.find(t=>t.title===preset.value).fills);draw()}
      draw()
    }else{
      add(root,'p','Domains are self-reported. Confirm the guest number before adding someone. Access follows that guest, even if another person enters the same domain.')
      const row=add(root,'div','','line'),name=add(row,'input')
      name.placeholder='New group name';name.maxLength=48;name.setAttribute('aria-label','New group name')
      const create=add(row,'button','Create group')
      const selectRow=add(root,'div','','line'),select=add(selectRow,'select'),remove=add(selectRow,'button','Delete group')
      select.setAttribute('aria-label','Edit group')
      const filter=add(root,'input');filter.placeholder='Find a name or domain';filter.type='search';filter.setAttribute('aria-label','Find a name or domain')
      const bulk=add(root,'div','','line')
      const matches=add(root,'div');matches.id='matches'
      let roster=''
      add(root,'h3','View access')
      add(root,'p','Each view includes its records and posting action. Uncheck everyone to choose groups. With no groups selected, only the host has access.')
      const views=add(root,'div')
      function members(){
        roster=JSON.stringify(latest().people)
        bulk.replaceChildren()
        matches.replaceChildren()
        const group=groups.find(g=>g.id===select.value)
        const people=latest().people.filter(p=>p.label.toLowerCase().includes(filter.value.trim().toLowerCase())).sort((a,b)=>a.domain.localeCompare(b.domain))
        if(!people.length)add(matches,'p',latest().people.length?'No matching participants.':'Guests will appear here when they join.')
        if(group&&people.length>1){
          const nums=people.map(p=>p.number)
          add(bulk,'button','Add '+nums.length+' matches').onclick=()=>{group.members=[...new Set([...group.members,...nums])];members()}
          add(bulk,'button','Remove matches').onclick=()=>{group.members=group.members.filter(n=>!nums.includes(n));members()}
        }
        for(const p of people){
          const label=p.label+' · Guest '+p.number
          const row=!group?add(matches,'p',label):check(matches,label,group.members.includes(p.number),on=>{
            group.members=group.members.filter(n=>n!==p.number)
            if(on)group.members.push(p.number)
          })
          const badge=add(row,'span','','identityHex'+(p.verified?' proven':''))
          badge.title=p.verified?'Verified domain key':'Unverified'
          badge.setAttribute('aria-label',badge.title)
        }
      }
      function access(expand){
        views.replaceChildren()
        for(const {meaning,title} of data.scopes){
          const box=add(views,'details');box.open=expand===meaning
          const ids=rules[meaning]
          add(box,'summary',title+' · '+(!ids?'Everyone':ids.length?groups.filter(g=>ids.includes(g.id)).map(g=>g.name).join(', '):'Host only'))
          check(box,'Everyone with this pass',!ids,on=>{
            if(on)delete rules[meaning];else rules[meaning]=[]
            access(meaning)
          })
          if(ids)for(const g of groups)check(box,g.name,ids.includes(g.id),on=>{
            rules[meaning]=on?[...ids,g.id]:ids.filter(id=>id!==g.id);access(meaning)
          })
        }
      }
      function draw(id){
        selectRow.hidden=!groups.length
        select.replaceChildren(...groups.map(g=>new Option(g.name,g.id)))
        if(id)select.value=id
        members();access()
      }
      select.onchange=filter.oninput=members
      create.onclick=()=>{
        const value=name.value.trim()
        if(!value||groups.some(g=>g.name.toLowerCase()===value.toLowerCase())||groups.length>=24){$('problem').textContent='Choose a unique name. Up to 24 groups.';return}
        const id=crypto.randomUUID();groups.push({id,name:value,members:[]});name.value='';$('problem').textContent='';draw(id)
      }
      remove.onclick=()=>{
        const id=select.value
        groups.splice(groups.findIndex(g=>g.id===id),1)
        for(const key in rules)rules[key]=rules[key].filter(x=>x!==id)
        draw()
      }
      draw()
      const timer=setInterval(()=>{if(latest()&&roster!==JSON.stringify(latest().people))members()},3000)
      modal.addEventListener('close',()=>clearInterval(timer),{once:true})
    }
    $('apply').onclick=async()=>{
      $('apply').disabled=true
      try{
        const result=await api('manage',{link:data.link,version,groups,rules,fills})
        refresh(result);modal.close()
      }catch(e){$('problem').textContent=e.message}finally{$('apply').disabled=false}
    }
  }
  $('people').onclick=()=>open(false)
  $('look').onclick=()=>open(true)
  $('dismiss').onclick=()=>modal.close()
  modal.onclose=()=>skin(latest()?.style)
}
