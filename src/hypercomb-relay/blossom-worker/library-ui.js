export const libraryUI=`<button id="library">Host library</button>
<dialog id="shelf"><div class="line"><h2>Host library</h2><button id="closeShelf">Close</button></div>
<p>Private copies on this computer. Guests cannot open the library.</p>
<div id="collection"></div></dialog>`
export function libraryControls($,api,latest,paint){
  const adopted=new Set()
  const button=(parent,title,fn)=>{
    const b=document.createElement('button');b.textContent=title;b.onclick=fn;parent.append(b);return b
  }
  async function keep(b,fields){
    b.disabled=true
    try{
      const saved=await api('adopt',{link:latest().link,...fields})
      adopted.add(saved.sig)
      b.textContent='In host library'
    }catch(e){b.disabled=false;$('error').textContent=e.message}
  }
  $('keepView').onclick=()=>{
    const meaning=$('filter').value
    if(meaning)keep($('keepView'),{meaning,title:$('filter').selectedOptions[0].textContent})
  }
  $('closeShelf').onclick=()=>$('shelf').close()
  $('library').onclick=async()=>{
    const root=$('collection')
    root.textContent='Loading…';$('shelf').showModal()
    try{
      const {items}=await api('library')
      root.textContent=items.length?'':'Choose a view or a record on your board and select Adopt to keep it here.'
      for(const item of items){
        const card=document.createElement('article')
        const h=document.createElement('h3');h.textContent=item.title;card.append(h)
        const label=document.createElement('small');label.textContent=item.meaning+' · '+(item.kind==='view'?'View template':'Record')+' · '+new Date(item.at).toLocaleString();card.append(label)
        root.append(card)
        const body=document.createElement('div');card.append(body)
        if(item.kind==='view'){
          if(latest()?.scopes.some(s=>s.meaning===item.meaning)){
            button(card,'Use this presentation',async()=>{
              try{
                const data=latest()
                const result=await api('manage',{link:data.link,...data.access,fills:item.fills})
                $('filter').value=item.meaning
                paint(result);$('filter').onchange();$('shelf').close()
              }catch(e){body.textContent=e.message}
            })
          }
        }else{
          const b=button(card,'Open record',async()=>{
            try{
              const record=await api('member',{sig:item.sig})
              body.replaceChildren()
              if(record.jpeg){const img=document.createElement('img');img.src='data:image/jpeg;base64,'+record.jpeg;img.alt=record.values.caption;body.append(img)}
              for(const [key,value] of Object.entries(record.values)){
                const p=document.createElement('p');p.textContent=key+' · '+value;body.append(p)
              }
              b.remove()
            }catch(e){body.textContent=e.message}
          })
        }
      }
    }catch(e){root.textContent=e.message}
  }
  return (card,sig)=>{
    const b=button(card,adopted.has(sig)?'In host library':'Adopt record',()=>keep(b,{sig}))
    b.disabled=adopted.has(sig)
  }
}
