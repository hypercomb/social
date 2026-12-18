import {contracts,defaults} from './session-contract.js'

const builtins={
  'meeting:introduction':{order:['name','interests'],prompts:{name:'What name would you like the group to see?',interests:'What are you interested in discussing today?'}},
  'community:question':{prompts:{question:'What would you like to ask the group?'}},
  'meeting:topic':{order:['topic','details'],prompts:{topic:'What topic should we discuss?',details:'What would you like the group to know about it?'}}
}
export function publicationMetadata(offers,metadata={}){
  const authoring={},views=[]
  for(const need of offers){
    const raw=metadata[need.meaning]||builtins[need.meaning]||{}
    const keys=Object.keys(need.fields)
    const order=Array.isArray(raw.order)&&raw.order.length===keys.length&&keys.every(k=>raw.order.includes(k))?raw.order:keys
    const prompts={}
    for(const k of keys){
      const prompt=raw.prompts?.[k]
      if(typeof prompt==='string'&&prompt.trim()&&prompt.length<=200)prompts[k]=prompt
    }
    const domain=typeof raw.domain==='string'&&/^[a-z0-9.-]{1,180}$/i.test(raw.domain)?raw.domain:''
    authoring[need.meaning]={domain,order,prompts}
    if(typeof raw.view==='string'&&raw.view.trim()&&raw.view.length<=60)
      views.push({meaning:need.meaning,title:raw.view,style:'feed'})
  }
  return {authoring,views}
}

export function meetingCatalog(imports=[],grouped=true){
  if(!Array.isArray(imports)||imports.length>20)throw Error('Use at most 20 actions.')
  const offers=contracts().catalog(imports.length?imports.map(i=>i.need):defaults)
  const metadata={}
  for(const item of imports){
    metadata[item.need.meaning]={...item.authoring,domain:item.domain}
    if(item.access==='read')throw Error('Read-only offers cannot accept a post.')
  }
  return {offers,metadata,grouped}
}

export function demoCatalog(kind,person='',group=''){
  const name=String(person).trim().slice(0,64)
  const title=String(group).trim().slice(0,48)||'Group chat'
  const imports=[]
  if(kind==='both'||kind==='chat'){
    imports.push({domain:'',access:'session',need:{format:1,meaning:'chat:message',description:'Send a group message',fields:{message:{text:true}}},
      authoring:{prompts:{message:'What would you like to say to the group?'},view:title}})
  }
  if(kind==='both'||kind==='memories'){
    imports.push({domain:'',access:'session',need:{format:1,meaning:'life:memory',description:'Share a memory',fields:{memory:{text:true},signature:{text:true}}},
      authoring:{order:['memory','signature'],prompts:{memory:name?'What is a moment with '+name+' that you’d like to remember?':'What memory would you like to share?',signature:'How would you like to sign your memory?'},view:'Memory book'}})
    imports.push({domain:'',access:'session',need:{format:1,meaning:'life:condolence',description:'Leave a message for the family',fields:{message:{text:true},signature:{text:true}}},
      authoring:{order:['message','signature'],prompts:{message:'What would you like the family to know?',signature:'How would you like to sign your message?'},view:'Messages for the family'}})
  }
  if(imports.length)imports.push({domain:'',access:'session',need:{format:1,meaning:'meeting:photo',description:'Share a photo',fields:{caption:{text:true}}},
    authoring:{view:'Photos',prompts:{caption:'Add a caption, or type “post” to share without one.'}}})
  const catalog=meetingCatalog(imports,false)
  return {...catalog,demo:{kind,name,title}}
}
