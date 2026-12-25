// revolucionstyle.com/decor/kit/parts/drawn/vessel.ts
//
// A GLASS OR A CUP WITH WHAT WAS POURED IN IT, seen a little from above,
// under the same window. A true profile turned about its middle; light goes
// through glass, drink and air as it does, so the glow on the sheet is the
// drink's own. WebGL2, one short program, no library. The picture comes out
// with an alpha: the vessel solid, its shadow a veil and its glow a light,
// so it stands on any sheet.
//
// THIS ONE IS SLOW: a second or more for one glass. It is drawn where the
// stills are baked and shipped drawn; it is never traced while somebody
// waits (PLAN section 8).
//
// Which vessel a drink stands in and what light it leaves are its row
// (pairing-pictures.json); the vessels' profiles are vessels.json.

import { hex } from './chance.js'

type Pt = readonly [number, number]

/** A vessel's profile, millimetres: outside from the middle of the foot up
 *  to the lip, then inside from the lip down to the middle of the floor. */
export interface VesselShape {
  readonly out: readonly Pt[]
  readonly in: readonly Pt[]
  /** How high a pour stands in it. */
  readonly fill: number
  readonly per: number
  /** Not glass: 1. */
  readonly china?: number
  readonly foam?: number
  /** Its saucer's radius. */
  readonly saucer?: number
  readonly handle?: readonly [number, number, number, number]
}

/** A drink (a pairing's row): its vessel, what light is left of white
 *  after `deep` mm of it, how full, and what lies on top. */
export interface Drink {
  readonly vessel: string
  readonly left: string
  readonly deep: number
  readonly fill?: number
  readonly top?: string
  readonly crust?: string
  readonly crema?: number
  readonly fizz?: number
}

export interface VesselOptions {
  readonly drink: Drink
  readonly shape: VesselShape
  /** The picture, device pixels. */
  readonly W: number
  readonly H: number
  /** How many millimetres the picture is tall. */
  readonly mm: number
  readonly x?: number
  readonly y?: number
  readonly seed?: number
  readonly passes?: number
  /** 0..1 of the pour. */
  readonly level?: number
  readonly tilt?: number
  readonly light?: { readonly power?: number; readonly room?: number; readonly from?: readonly [number, number, number] }
  readonly sheet?: number
}

const smooth$ = (pts: readonly Pt[], per = 4): Pt[] => {
  const out: Pt[] = []
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[Math.max(0, i - 1)],
      b = pts[i],
      c = pts[i + 1],
      d = pts[Math.min(pts.length - 1, i + 2)]
    for (let k = 0; k < per; k++) {
      const t = k / per,
        q = (j: 0 | 1): number => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)
      out.push([Math.max(0, q(0)), q(1)])
    }
  }
  out.push(pts[pts.length - 1])
  return out
}
const VERT = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`
const FRAG = `#version 300 es
precision highp float;precision highp int;
uniform vec4 seg[72],nor[72];uniform int kind[72];uniform int count,pass,china;uniform vec2 size;uniform vec3 middle;uniform float half_,tilt;
uniform vec3 soak,topCol,from;uniform float topKind,level,reach,power,room,fizz,seed;uniform vec4 handle;uniform float saucer;
layout(location=0) out vec4 thing;layout(location=1) out vec4 sheet;
uint st;float rnd(){st=st*747796405u+2891336453u;uint w=((st>>((st>>28u)+4u))^st)*277803737u;w=(w>>22u)^w;return float(w>>8u)/16777216.;}
float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=p-i;f=f*f*(3.-2.*f);vec2 e=vec2(0,1);return mix(mix(mix(h3(i),h3(i+e.yxx),f.x),mix(h3(i+e.xyx),h3(i+e.yyx),f.x),f.y),mix(mix(h3(i+e.xxy),h3(i+e.yxy),f.x),mix(h3(i+e.xyy),h3(i+e.yyy),f.x),f.y),f.z);}
vec3 sky(vec3 d){float up=d.y;vec3 c=mix(vec3(.62,.60,.56),vec3(.80,.81,.82),smoothstep(-.2,.8,up))*room;c*=.62+.55*smoothstep(-.8,.9,dot(normalize(d.xz+1e-5),normalize(from.xz)));
 vec3 r=normalize(cross(vec3(0,1,0),from)),u=cross(from,r);float k=dot(d,from);if(k>0.){vec2 w=vec2(dot(d,r),dot(d,u))/k/vec2(.52,.40);if(abs(w.x)<1.&&abs(w.y)<1.)c+=power*smoothstep(.03,.06,abs(w.x))*smoothstep(.03,.06,abs(w.y));}
 return c;}
float grip(vec3 p){vec3 q=p-vec3(handle.x+3.,handle.y,0);float a=length(q.xy*vec2(1.,.82))-handle.z;return length(vec2(a,q.z*.8))-handle.w;}
void main(){
 vec2 px=gl_FragCoord.xy;st=uint(px.x)*1973u+uint(px.y)*9277u+uint(pass)*26699u+uint(seed)|1u;rnd();rnd();rnd();
 float ct=cos(tilt),si=sin(tilt);vec3 R=vec3(1,0,0),U=vec3(0,ct,-si),V=vec3(0,-si,-ct);
 vec4 A=vec4(0),B=vec4(0);
 for(int s=0;s<4;s++){
  vec2 j=vec2(rnd()+rnd(),rnd()+rnd())-1.;vec2 q=((px+j*.75)/size*2.-1.)*vec2(size.x/size.y,1.)*half_;
  vec3 o=middle+R*q.x+U*q.y-V*700.,d=V,T=vec3(1),L=vec3(0);int in_=0;bool onThing=false,first=true;   // in_: 0 air 1 glass 2 drink
  for(int b=0;b<14;b++){
   float t=1e9;int hit=-1;vec3 n=vec3(0);
   for(int i=0;i<count;i++){vec4 g=seg[i];float dy=g.w-g.y;
    if(abs(dy)<1e-3){if(abs(d.y)<1e-6)continue;float x=(g.y-o.y)/d.y;if(x<2e-3||x>t)continue;vec2 p=o.xz+d.xz*x;float r=length(p);if(r<min(g.x,g.z)||r>max(g.x,g.z))continue;t=x;hit=i;}
    else{float k=(g.z-g.x)/dy,a0=g.x+k*(o.y-g.y),a1=k*d.y;float A2=dot(d.xz,d.xz)-a1*a1,B2=dot(o.xz,d.xz)-a0*a1,C2=dot(o.xz,o.xz)-a0*a0,D2=B2*B2-A2*C2;if(D2<0.||abs(A2)<1e-9)continue;D2=sqrt(D2);
     float x=(-B2-D2)/A2,y2=(-B2+D2)/A2;if(x>y2){float z=x;x=y2;y2=z;}
     for(int w=0;w<2;w++){float z=w==0?x:y2;if(z<2e-3||z>t)continue;float y=o.y+d.y*z;if(y<min(g.y,g.w)||y>max(g.y,g.w)||a0+a1*z<0.)continue;t=z;hit=i;}}}
   float tp=d.y<-1e-5?-o.y/d.y:1e9;bool page=tp>2e-3&&tp<t;
   if(handle.w>0.){vec3 q0=o-vec3(handle.x+3.,handle.y,0);float bb=dot(q0,d),cc=dot(q0,q0)-pow(handle.z*1.3+handle.w*2.,2.),dd=bb*bb-cc;if(dd>0.){dd=sqrt(dd);float a=max(.02,-bb-dd),z=min(min(t,tp),-bb+dd);for(int i=0;i<44;i++){if(a>z)break;float h=grip(o+d*a);if(h<.02){vec3 p=o+d*a;if(length(p.xz)>handle.x*.8+p.y*.12){vec2 e=vec2(.05,0);n=normalize(vec3(grip(p+e.xyy)-grip(p-e.xyy),grip(p+e.yxy)-grip(p-e.yxy),grip(p+e.yyx)-grip(p-e.yyx)));t=a;hit=100;page=false;}break;}a+=h*.8;}}}
   if(!page&&hit<0){L+=T*sky(d);if(first)B.a+=0.;break;}
   if(page){vec3 p=o+d*tp;if(first){first=false;}else if(!onThing){}
    T*=vec3(.80,.765,.70);float a=6.2831853*rnd(),r2=rnd();d=vec3(cos(a)*sqrt(r2),sqrt(1.-r2),sin(a)*sqrt(r2));o=p+vec3(0,2e-3,0);in_=0;continue;}
   vec3 p=o+d*t;if(first){first=false;onThing=true;}
   int k=hit==100?4:kind[hit];
   if(hit!=100){vec4 g=seg[hit],m=nor[hit];float f=abs(g.w-g.y)>1e-3?(p.y-g.y)/(g.w-g.y):(length(p.xz)-g.x)/(g.z-g.x+1e-6);vec2 e=normalize(mix(m.xy,m.zw,clamp(f,0.,1.)));vec2 rr=length(p.xz)>1e-3?normalize(p.xz):vec2(1,0);n=vec3(e.x*rr.x,e.y,e.x*rr.y);}
   if(in_==2)T*=exp(-soak*t);
   if(k==4||k==5||(k==3&&topKind>.5)){                                    // china, saucer, or what lies on the drink
    vec3 c=vec3(.82,.80,.755);float sp=.045,ro=0.;if(k==3){float cl=vn(vec3(p.xz*.16,seed))*.6+vn(vec3(p.xz*.5,seed+3.))*.4,r=length(p.xz)/reach;c=topCol*(topKind>1.5?mix(.62,1.32,cl)*mix(1.,.72,smoothstep(.82,1.,r)):.93+.12*cl);n=normalize(n+.10*vec3(vn(vec3(p.xz*1.1,1.))-.5,0,vn(vec3(p.xz*1.1,9.))-.5));sp=.02;}
    if(dot(n,d)>0.)n=-n;float cs=-dot(n,d),F=sp+(1.-sp)*pow(1.-cs,5.);if(rnd()<F){d=reflect(d,n);o=p+n*2e-3;continue;}
    T*=c;float a=6.2831853*rnd(),r2=rnd();vec3 t1=normalize(abs(n.y)>.9?cross(n,vec3(1,0,0)):cross(n,vec3(0,1,0))),t2=cross(n,t1);d=normalize(t1*cos(a)*sqrt(r2)+t2*sin(a)*sqrt(r2)+n*sqrt(1.-r2));o=p+n*2e-3;in_=0;continue;}
   // glass: kind 0 outside (air | glass), 1 inside dry (air | glass), 2 inside wet (drink | glass), 3 the drink's face (air | drink)
   bool into=dot(n,d)<0.;int a=k==2?2:0,c=k==3?2:1;int go=into?c:a,was=into?a:c;float ia=was==0?1.:was==1?1.5:1.345,ib=go==0?1.:go==1?1.5:1.345,eta=ia/ib;vec3 m=into?n:-n;
   if(k==3)m=normalize(m+vec3(vn(vec3(p.xz*.05,3.))-.5,0,vn(vec3(p.xz*.05,7.))-.5)*.02);
   if(fizz>.5&&k==2&&vn(p*1.5+seed)>.80){T*=.93;m=normalize(m+.5*(vec3(h3(floor(p*2.)),h3(floor(p*2.)+5.),h3(floor(p*2.)+9.))-.5));}
   float cs=clamp(-dot(d,m),0.,1.),k2=1.-eta*eta*(1.-cs*cs),r0=pow((ia-ib)/(ia+ib),2.),F=k2<0.?1.:r0+(1.-r0)*pow(1.-(ia>ib?sqrt(k2):cs),5.);
   if(rnd()<F){d=reflect(d,m);o=p+m*2e-3;}else{d=normalize(refract(d,m,eta));o=p-m*2e-3;in_=go;}
   T*=.997;if(b==13)L+=T*room*.55;
  }
  if(any(isnan(L)))L=vec3(0);L=min(L,vec3(9));if(onThing)A+=vec4(L,1);else B+=vec4(L,1);
 }
 thing=A;sheet=B;}`

const profile = (pts: readonly Pt[], kindOf: (y: number) => number, segs: number[], nors: number[], kinds: number[], flip: number): void => {
  const n = pts.length,
    nr = pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)],
        b = pts[Math.min(n - 1, i + 1)]
      const x = b[1] - a[1],
        y = -(b[0] - a[0])
      const l = Math.hypot(x, y) || 1
      return [(x / l) * flip, (y / l) * flip]
    })
  for (let i = 0; i < n - 1; i++) {
    const [r0, y0] = pts[i],
      [r1, y1] = pts[i + 1]
    if (Math.hypot(r1 - r0, y1 - y0) < 1e-4) continue
    segs.push(r0, Math.abs(y1 - y0) < 1e-3 ? y1 : y0, r1, y1)
    nors.push(...nr[i], ...nr[i + 1])
    kinds.push(kindOf((y0 + y1) / 2))
  }
}
const cutAt = (pts: readonly Pt[], y: number): Pt[] => {
  const out: Pt[] = []
  for (let i = 0; i < pts.length; i++) {
    out.push(pts[i])
    const a = pts[i],
      b = pts[i + 1]
    if (b && (a[1] - y) * (b[1] - y) < 0) {
      const t = (y - a[1]) / (b[1] - a[1])
      out.push([a[0] + (b[0] - a[0]) * t, y])
    }
  }
  return out
}
/** How deep a shade on the sheet must be before it is kept, 0..1. */
const SHADE_DEAD = 0.02
/** The lightest a shade's own colour may be. */
const SHADE_MOST = [0.06, 0.042, 0.03]
/** How strong a light on the sheet must be before it is kept, 0..1. */
const LIGHT_DEAD = 0.25

/** A drink in its vessel, on a canvas with an alpha; null where the machine cannot. */
export function vessel(o: VesselOptions): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const drink = o.drink,
    v = o.shape,
    china = v.china ?? 0,
    floor = v.in[v.in.length - 1][1],
    level = floor + ((drink.fill ?? v.fill) - floor) * (o.level ?? 1),
    wet = (o.level ?? 1) > 0.02
  const S: number[] = [],
    N: number[] = [],
    K: number[] = [],
    per = Math.min(3, v.per)
  const outer = smooth$(v.out, per),
    inner = cutAt(smooth$(v.in, per), level),
    rim = outer[outer.length - 1],
    lip: Pt[] = [rim, [(rim[0] + inner[0][0]) / 2, rim[1] + (rim[0] - inner[0][0]) * 0.34], inner[0]]
  const base = v.saucer ? 6 : 0,
    up = (p: readonly Pt[]): Pt[] => p.map(([r, y]): Pt => [r, y + base])
  profile(up(outer), () => (china ? 4 : 0), S, N, K, 1)
  profile(up(lip), () => (china ? 4 : 0), S, N, K, 1)
  profile(up(inner), y => (china ? 4 : y < level + base && wet ? 2 : 1), S, N, K, 1)
  const at = inner.find(p => Math.abs(p[1] - level) < 1e-6) ?? inner[inner.length - 1],
    foam = v.foam ?? 0
  if (wet) {
    const y = level + base + foam
    const edge = (foam ? cutAt(smooth$(v.in, per), level + foam).find(p => Math.abs(p[1] - level - foam) < 1e-6) : at) ?? at
    S.push(0, y, edge[0] - 0.02, y)
    N.push(0, 1, 0, 1)
    K.push(3)
    if (foam) {
      S.push(at[0] - 0.05, level + base, edge[0] - 0.05, y)
      N.push(1, 0, 1, 0)
      K.push(3)
      S.push(0, level + base, at[0] - 0.02, level + base)
      N.push(0, -1, 0, -1)
      K.push(3)
    }
  }
  if (v.saucer) {
    const d = v.saucer
    const dish: Pt[] = [[0, 2.2], [d * 0.52, 2.2], [d * 0.6, 3.6], [d, 11], [d + 0.8, 11.4], [d + 0.3, 10], [d * 0.55, 0.6], [0.1, 0.6]]
    profile(dish, () => 5, S, N, K, -1)
  }
  const c = document.createElement('canvas')
  c.width = o.W
  c.height = o.H
  const gl = c.getContext('webgl2', { preserveDrawingBuffer: true })
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) return null
  gl.getExtension('EXT_float_blend')
  const p = gl.createProgram()!
  for (const [k, s] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const q = gl.createShader(k)!
    gl.shaderSource(q, s)
    gl.compileShader(q)
    if (!gl.getShaderParameter(q, gl.COMPILE_STATUS)) throw new Error(`[drawn] the vessel's shader did not build: ${gl.getShaderInfoLog(q) ?? ''}`)
    gl.attachShader(p, q)
  }
  gl.linkProgram(p)
  gl.useProgram(p)
  gl.bindVertexArray(gl.createVertexArray())
  const u = (n: string): WebGLUniformLocation | null => gl.getUniformLocation(p, n),
    pad = (n: number[]): Float32Array => {
      const a = new Float32Array(72 * 4)
      a.set(n.slice(0, 288))
      return a
    },
    L = { power: 7.5, room: 0.62, from: [-0.62, 0.72, -0.42] as readonly [number, number, number], ...o.light },
    fl = Math.hypot(L.from[0], L.from[1], L.from[2]),
    tall = v.out[v.out.length - 1][1] + base,
    tilt = o.tilt ?? 0.52
  gl.uniform4fv(u('seg'), pad(S))
  gl.uniform4fv(u('nor'), pad(N))
  const ks = new Int32Array(72)
  ks.set(K.slice(0, 72))
  gl.uniform1iv(u('kind'), ks)
  gl.uniform1i(u('count'), Math.min(72, K.length))
  gl.uniform1i(u('china'), china)
  gl.uniform2f(u('size'), o.W, o.H)
  gl.uniform1f(u('half_'), o.mm / 2)
  gl.uniform1f(u('tilt'), tilt)
  gl.uniform3f(u('middle'), o.x ?? 0, tall / 2 + (o.y ?? 0), 0)
  gl.uniform3fv(u('soak'), hex(drink.left).map(q => -Math.log(q) / drink.deep))
  gl.uniform3fv(u('topCol'), hex(drink.top ?? drink.crust ?? '#ffffff'))
  gl.uniform1f(u('topKind'), drink.top ? (drink.crema ? 2 : 1) : 0)
  gl.uniform1f(u('reach'), at[0])
  gl.uniform1f(u('level'), level + base)
  gl.uniform3f(u('from'), L.from[0] / fl, L.from[1] / fl, L.from[2] / fl)
  gl.uniform1f(u('power'), L.power)
  gl.uniform1f(u('room'), L.room)
  gl.uniform1f(u('fizz'), drink.fizz ?? 0)
  gl.uniform1f(u('seed'), (o.seed ?? 1) % 997)
  if (v.handle) gl.uniform4f(u('handle'), v.handle[0], v.handle[1] + base, v.handle[2], v.handle[3])
  else gl.uniform4f(u('handle'), 0, 0, 0, 0)
  gl.uniform1f(u('saucer'), v.saucer ?? 0)
  const fb = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
  for (let i = 0; i < 2; i++) {
    const t = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, o.W, o.H)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)
  }
  gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1])
  gl.viewport(0, 0, o.W, o.H)
  gl.clearColor(0, 0, 0, 0)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE)
  const passes = o.passes ?? 200
  for (let i = 0; i < passes; i++) {
    gl.uniform1i(u('pass'), i)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    if (i % 8 === 7) gl.finish()
  }
  const get = (i: number): Float32Array => {
      const a = new Float32Array(o.W * o.H * 4)
      gl.readBuffer(gl.COLOR_ATTACHMENT0 + i)
      gl.readPixels(0, 0, o.W, o.H, gl.RGBA, gl.FLOAT, a)
      return a
    },
    A = get(0),
    B = get(1)
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  // the bare sheet's own light, from the corner nothing reaches
  const ref = [0, 0, 0]
  let n = 0
  for (let y = Math.floor(o.H * 0.86); y < o.H; y++)
    for (let x = 0; x < o.W * 0.1; x++) {
      const i = (y * o.W + x) * 4
      if (B[i + 3] < passes * 3.9) continue
      for (let k = 0; k < 3; k++) ref[k] += B[i + k] / B[i + 3]
      n++
    }
  for (let k = 0; k < 3; k++) ref[k] = n ? ref[k] / n : 0.8
  // The sheet's grain of chance is smoothed; the vessel is left sharp.
  const W = o.W,
    H = o.H,
    ratio = new Float32Array(W * H * 3),
    soft = new Float32Array(W * H * 3),
    rad = Math.max(2, Math.round(W / 200))
  for (let i = 0; i < W * H; i++) for (let k = 0; k < 3; k++) ratio[i * 3 + k] = B[i * 4 + 3] ? B[i * 4 + k] / B[i * 4 + 3] / ref[k] : -1
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x
      if (ratio[i * 3] < 0) continue
      let m = 0
      const q = [0, 0, 0]
      for (let b = -rad; b <= rad; b++)
        for (let a = -rad; a <= rad; a++) {
          const X = x + a,
            Y = y + b
          if (X < 0 || Y < 0 || X >= W || Y >= H) continue
          const j = (Y * W + X) * 3
          if (ratio[j] < 0) continue
          const w = Math.exp(-(a * a + b * b) / (0.75 * rad * rad))
          m += w
          for (let k = 0; k < 3; k++) q[k] += w * ratio[j + k]
        }
      for (let k = 0; k < 3; k++) soft[i * 3 + k] = q[k] / m
    }
  const enc = (q: number): number => {
      q = q < 0.62 ? q : 0.62 + 0.38 * (1 - Math.exp(-(q - 0.62) / 0.38))
      return q <= 0.0031308 ? q * 12.92 : 1.055 * Math.pow(q, 1 / 2.4) - 0.055
    },
    out = document.createElement('canvas')
  out.width = W
  out.height = H
  const g = out.getContext('2d')
  if (!g) return null
  const im = g.createImageData(W, H),
    page = [0.8, 0.752, 0.668].map(q => q * (o.sheet ?? 1.09) * 1.0)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (H - 1 - y) * W + x,
        e = (y * W + x) * 4,
        a = A[i * 4 + 3],
        cov = a / (a + B[i * 4 + 3]),
        near = Math.min(1, Math.min(x, y, W - 1 - x, H - 1 - y) / (0.07 * Math.min(W, H)))
      // the sheet as light left (r) and light added (over): kept as one colour with an alpha
      let al = 0,
        c: number[] = [0, 0, 0]
      if (cov < 1) {
        const r = [0, 1, 2].map(k => 1 + (soft[i * 3 + k] - 1) * near)
        const lit = r.map((q, k) => enc(Math.max(0, q) * page[k])),
          was = page.map(enc)
        let need = 0
        let dark = 0
        for (let k = 0; k < 3; k++) {
          need = Math.max(need, lit[k] < was[k] ? 1 - lit[k] / was[k] : (lit[k] - was[k]) / (1 - was[k]))
          dark = Math.max(dark, 1 - lit[k] / was[k])
        }
        need = Math.min(1, need)
        // Chance's own grain is not a veil. A shade must be this deep before
        // it is kept, and a light deeper still: on a dark sheet a light
        // speck shows where on paper nothing would.
        const dead = dark >= need * 0.999 ? SHADE_DEAD : LIGHT_DEAD
        if (need > dead) {
          al = (need - dead) / (1 - dead)
          c = lit.map((q, k) => Math.max(0, Math.min(1, (q - was[k] * (1 - need)) / need)))
          // a shade's own colour is kept darker than the darkest sheet it may lie on: it never lightens
          if (dead === SHADE_DEAD) c = c.map((q, k) => Math.min(q, SHADE_MOST[k]))
        }
      }
      const all = cov + al * (1 - cov)
      if (all <= 0) continue
      for (let k = 0; k < 3; k++) {
        const t = a ? enc((A[i * 4 + k] / a / ref[k]) * page[k]) : 0
        im.data[e + k] = (255 * (t * cov + c[k] * al * (1 - cov))) / all
      }
      im.data[e + 3] = 255 * all
    }
  g.putImageData(im, 0, 0)
  return out
}
