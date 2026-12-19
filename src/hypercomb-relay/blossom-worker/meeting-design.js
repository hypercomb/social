import {createHash} from 'node:crypto'
import {resolveTrait} from '../../hypercomb-core/src/core/trait.ts'

// Local, inert presentation parts. The invitation, permissions and event handlers
// live outside the template. Extend a trait by registering another part here.
const parts={
  theme:[['Evergreen',{ink:'#11574f',wash:'#edf6f3'}],['Plum',{ink:'#663f62',wash:'#faf1f6'}],['Ocean',{ink:'#225381',wash:'#edf5fc'}]],
  logo:[['Honeycomb',{glyph:'⬢'}],['Flower',{glyph:'✿'}],['Star',{glyph:'✦'}]],
  qr:[['Plain',{frame:'plain'}],['Bordered',{frame:'border'}],['Poster',{frame:'poster'}]],
  tiles:[['List',{layout:'list'}],['Cards',{layout:'cards'}],['Grid',{layout:'grid'}]],
  typography:[['Modern',{font:'system-ui'}],['Book',{font:'Georgia, serif'}]]
}
const traits=Object.keys(parts)
const choices=traits.flatMap(word=>parts[word].map(([title,value])=>{
  const sig=createHash('sha256').update(JSON.stringify({word,value})).digest('hex')
  return {word,title,value,sig}
}))
const templates=['Classic','Remembrance','Gathering'].map((title,i)=>({
  title,fills:traits.map(word=>({word,sig:choices.filter(x=>x.word===word)[i%parts[word].length].sig}))
}))
export const designs={traits,choices,templates}
export function presentation(fills=[]){
  if(!Array.isArray(fills)||fills.length>traits.length||new Set(fills.map(f=>f.word)).size!==fills.length)throw Error()
  if(fills.some(f=>!choices.some(c=>c.word===f.word&&c.sig===f.sig)))throw Error()
  const style={}
  for(const word of traits){
    const result=resolveTrait({word,own:true},{fills,children:[],hive:[]})
    const part=choices.find(c=>c.word===word&&(result.rung==='own'||result.sig===c.sig))
    Object.assign(style,part.value)
  }
  return style
}
