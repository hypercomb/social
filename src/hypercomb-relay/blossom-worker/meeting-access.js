export function profile(input){
  const name=typeof input?.name==='string'?input.name.trim():''
  const domain=typeof input?.domain==='string'?input.domain.trim().toLowerCase().replace(/^https?:\/\//,'').replace(/\/$/,''):''
  if(!name&&!domain||name.length>60||/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(name))return null
  if(domain&&(domain.length>253||!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)))return null
  return {domain,name,label:[name,domain].filter(Boolean).join(' · ')}
}

export function canView(access,number,meaning){
  const ids=access?.rules[meaning]
  return !ids||access.groups.some(g=>ids.includes(g.id)&&g.members.includes(number))
}

export function setAccess(previous,body,people,meanings){
  if(previous.version!==body.version)throw Error('Refresh before saving.')
  const {groups,rules}=body
  if(!Array.isArray(groups)||groups.length>24||!rules||Array.isArray(rules)||typeof rules!=='object')throw Error()
  const ids=new Set(),names=new Set()
  const clean=groups.map(({id,name,members})=>{
    if(typeof name!=='string'||!name.trim()||name.length>48||names.has(name.trim().toLowerCase())||
       typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id)||ids.has(id)||!Array.isArray(members)||members.length>50||
       !members.every(n=>people.some(p=>p.number===n)))throw Error()
    ids.add(id);names.add(name.trim().toLowerCase())
    return {id,name:name.trim(),members:[...new Set(members)]}
  })
  for(const [meaning,list] of Object.entries(rules)){
    if(!meanings.includes(meaning)||!Array.isArray(list)||list.length>24||!list.every(id=>ids.has(id)))throw Error()
  }
  return {version:previous.version+1,groups:clean,rules}
}
