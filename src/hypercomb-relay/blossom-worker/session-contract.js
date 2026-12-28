// Inert contracts. No scripts, HTML, endpoint URLs or model tools from a host.
export function contracts() {
  function check(ok) { if (!ok) throw Error('Unsupported publication shape.') }
  const label = (v,n) => typeof v === 'string' && v.length <= n && !!v.trim()
  const token = v => /^[a-z][a-z0-9-]{0,47}$/.test(v) && v !== 'constructor'
  function catalog(list) {
    check(Array.isArray(list) && list.length > 0 && list.length <= 20)
    const seen = new Set()
    return list.map(({format,meaning,description,fields}) => {
      check(format === 1 && typeof meaning === 'string' && meaning.split(':').length === 2 &&
        meaning.split(':').every(token) && !seen.has(meaning) && label(description,120))
      seen.add(meaning)
      const keys = Object.keys(fields).sort()
      check(keys.length && keys.length <= 12)
      const out = {}
      for (const name of keys) {
        check(token(name))
        const f = fields[name]
        if (Array.isArray(f.choices)) {
          check(f.choices.length && f.choices.length <= 32 && f.choices.every(v=>label(v,80)))
          out[name] = { choices:f.choices }
        } else if (f.colour === true) out[name] = { colour:true }
        else if (f.text === true) out[name] = { text:true }
        else {
          check(Number.isSafeInteger(f.min) && Number.isSafeInteger(f.max) && f.min <= f.max)
          out[name] = { min:f.min, max:f.max }
        }
        check(JSON.stringify(f,Object.keys(f).sort()) === JSON.stringify(out[name],Object.keys(out[name]).sort()))
      }
      return { format,meaning,description,fields:out }
    })
  }
  // One text field alone is a message, and a chat holds hundreds of those, so
  // each stays short. A record of several fields holds whole recipes and
  // memories. The shape says which, so no template carries a limit of its own
  // and every signature made before stays what it was.
  function longest(need) {
    const only = Object.values(need.fields)
    return only.length === 1 && only[0].text === true ? 500 : 4000
  }
  function valid(f,v,most=500) {
    return f.choices ? f.choices.includes(v) : f.text ? label(v,most) :
      f.colour ? typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) : Number.isSafeInteger(v) && v>=f.min && v<=f.max
  }
  function complete(need,values) {
    return values && typeof values === 'object' && !Array.isArray(values) &&
      Object.keys(values).length === Object.keys(need.fields).length &&
      Object.entries(need.fields).every(([k,f])=>Object.hasOwn(values,k) && valid(f,values[k],longest(need)))
  }
  // A template is the shape alone: its trait words and what each one holds.
  // No name is inside, so one template under any name has one signature,
  // and every record made from it reads the same wherever it was posted.
  function template(need) {
    const fields = {}
    for (const word of Object.keys(need.fields).sort()) fields[word] = need.fields[word]
    return { format:need.format, fields }
  }
  // An application is the traits a participant holds. A template is open to
  // it when it holds every trait the template asks for.
  function traits(words) {
    return Array.isArray(words) && words.length <= 40 && words.every(w => typeof w === 'string' && token(w)) ? words : []
  }
  function fits(shape, words) {
    return Object.keys(shape.fields).every(word => words.includes(word))
  }
  return { catalog, valid, longest, complete, template, traits, fits, token }
}

export const defaults = [
  { format:1, meaning:'meeting:introduction', description:'Introduce yourself', fields:{ name:{text:true}, interests:{text:true} } },
  { format:1, meaning:'community:question', description:'Ask the group a question', fields:{ question:{text:true} } },
  { format:1, meaning:'meeting:topic', description:'Suggest a discussion topic', fields:{ topic:{text:true}, details:{text:true} } }
]

// A few templates hosted as examples, each under a name of its own. Two of
// them are one template under two names, so their records read the same.
export const examples = [
  { format:1, meaning:'guestbook:entry', description:'Sign the guestbook', fields:{ name:{text:true}, message:{text:true} } },
  { format:1, meaning:'club:welcome', description:'Say hello to the club', fields:{ name:{text:true}, message:{text:true} } },
  { format:1, meaning:'event:rsvp', description:'Answer the invitation', fields:{ name:{text:true}, attending:{choices:['Yes','Maybe','No']}, guests:{min:0,max:8} } },
  { format:1, meaning:'recipe:card', description:'Share a recipe', fields:{ title:{text:true}, ingredients:{text:true}, steps:{text:true} } },
  { format:1, meaning:'palette:swatch', description:'Add a colour to the palette', fields:{ name:{text:true}, colour:{colour:true} } }
]
