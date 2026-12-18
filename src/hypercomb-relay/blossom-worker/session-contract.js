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
  function valid(f,v) {
    return f.choices ? f.choices.includes(v) : f.text ? label(v,500) :
      f.colour ? typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) : Number.isSafeInteger(v) && v>=f.min && v<=f.max
  }
  function complete(need,values) {
    return values && typeof values === 'object' && !Array.isArray(values) &&
      Object.keys(values).length === Object.keys(need.fields).length &&
      Object.entries(need.fields).every(([k,f])=>Object.hasOwn(values,k) && valid(f,values[k]))
  }
  return { catalog, valid, complete }
}

export const defaults = [
  { format:1, meaning:'meeting:introduction', description:'Introduce yourself', fields:{ name:{text:true}, interests:{text:true} } },
  { format:1, meaning:'community:question', description:'Ask the group a question', fields:{ question:{text:true} } },
  { format:1, meaning:'meeting:topic', description:'Suggest a discussion topic', fields:{ topic:{text:true}, details:{text:true} } }
]
