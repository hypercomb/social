// revolucionstyle.com/decor/kit/parts/drawn/window.ts
//
// THE NORTH WINDOW. Lights a Table (table.ts): one tall soft window up and
// to the left, a quiet room, and light thrown back by the things themselves.
// Each pass sends one ray to the window and one into the room from every
// point; passes gather until the picture is still. WebGL2 with float
// buffers, no library. THE ONLY PART OF `drawn/` THAT NEEDS A GPU: a device
// without one draws nothing live and keeps the shipped pictures.
//
// THE PICTURE COMES OUT CUT FROM ITS SHEET. A row's picture is shown on
// whatever sheet the look has, so the sheet itself is not in it. Every pass
// lights each point twice with the same chance: once as it stands, and once
// as the bare sheet would be with nothing on it. Where the two agree the
// picture is clear; where the sheet is darker for a thing standing by, that
// is its shadow, kept as a dark veil that darkens any sheet; where a thing
// lies, it is solid. No edge is guessed, so no edge halos. (`cut: 'sheet'`
// keeps the lit sheet instead, fading out at its border: a moment is the
// light on the sheet, so there the sheet IS the picture.)
//
// WORK THAT CAN BE PUT DOWN. `lit` and `taken` are `Spread`s (kit/spread.ts).
// Each step ends by waiting for the GPU to finish what the step asked of it,
// so a step's own time is its true cost and whoever spends it a few
// milliseconds a frame is told the truth.
//
// ONE CONTEXT, LENT. A browser allows only a few WebGL contexts, and the
// journal's stage has one. `lendWindow` hands every asker the same one and
// lets it go when the last has given it back.

import type { Spread } from '../../spread.js'
import type { Table } from './table.js'

type Vec3 = readonly [number, number, number]

/** How the window stands and what it gives. */
export interface WindowLook {
  /** Where the light comes from: x right, y down the sheet, z up off it. */
  readonly from: Vec3
  /** The window's half width and half height, as seen from the sheet. */
  readonly pane: readonly [number, number]
  readonly power: number
  readonly winTint: Vec3
  /** How bright the room is beside the window. */
  readonly room: number
  readonly roomTint: Vec3
  /** How much the light falls off across the sheet. */
  readonly fade: number
  readonly exposure: number
  readonly tone: Vec3
}

/** The plain window every picture is lit by: up and to the left, soft. It
 *  never mirrors. A moment changes this light and nothing else. */
export const NORTH: WindowLook = {
  from: [-0.55, -0.62, 1.15], pane: [0.46, 0.34], power: 5.9, winTint: [1.015, 1.0, 0.972],
  room: 0.36, roomTint: [1.005, 1.0, 0.985], fade: 0.07, exposure: 1.09, tone: [1.0, 1.0, 1.0],
}

/** What is kept of the sheet: nothing but its shadows (`thing`), all of it
 *  fading out at the border (`sheet`), or all of it to the edge (`whole`). */
export type Cut = 'thing' | 'sheet' | 'whole'

export interface LightOptions extends Partial<WindowLook> {
  /** The number of the first pass: passes of the same number see the same chance. */
  readonly first?: number
  readonly passes?: number
  /** How finely a ray looks for what stands in its way. */
  readonly steps?: number
  readonly cut?: Cut
  /** `sheet` only: how much of the shorter side the border fades over. */
  readonly border?: number
  /** `thing` only: fade the picture out toward its left edge over this much
   *  of its width (a roll's body running off into the row). */
  readonly leftFade?: number
}

export interface TakeOptions extends LightOptions {
  /** How many times the picture is taken, each moved part of a pixel, so
   *  every edge is clean: 1, 2 or 4. */
  readonly shots?: number
}

const VERT = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`

// `lit(true)` is the bare sheet: the same chance, nothing in the way.
const LIGHT = `#version 300 es
precision highp float;precision highp int;
uniform sampler2D shape,stuff,glow,more;uniform ivec2 size;uniform float tall,scale;uniform int pass;
uniform vec3 from,winTint,roomTint,sheet;uniform vec2 pane;uniform float power,room,fade;uniform vec2 far;
layout(location=0) out vec4 col;layout(location=1) out vec4 bare;
uint st;int dim=0;float rnd(){st=st*747796405u+2891336453u;uint w=((st>>((st>>28u)+4u))^st)*277803737u;w=(w>>22u)^w;const uint A[8]=uint[8](3242174889u,2447445414u,1847505447u,1394628313u,1052764587u,794702146u,2654435769u,1779033703u);w+=uint(pass)*A[dim&7]*(1u+2u*uint(dim>>3));dim++;return float(w>>8u)/16777216.;}
const float PI=3.14159265;
float high(vec2 p){return texelFetch(shape,clamp(ivec2(p),ivec2(0),size-1),0).x;}
// does anything stand in the way? the place it stands in w.xy
vec3 way(vec2 p,float h,vec3 d,bool open){float top=tall-h;if(top<=.01)return vec3(0);float reach=min(top/max(d.z,.02),far.x);float j=rnd();if(open)return vec3(0);
 for(int i=0;i<STEPS;i++){float f=(float(i)+j)/float(STEPS),t=reach*f*sqrt(f)+.8;vec2 q=p+d.xy*t;if(high(q)>h+d.z*t+.35)return vec3(q,1);}return vec3(0);}
vec3 right,up;
// what a polished thing sees: a dim room, a paler ceiling, the window with its bars
vec3 seen(vec3 d,bool withWindow){float u=d.z*.5+.5;vec3 c=roomTint*room*mix(.45,1.15,u)*(1.+.35*dot(d.xy,normalize(from.xy)));
 if(withWindow){float k=dot(d,from);if(k>0.){vec3 q=d/k;vec2 w=vec2(dot(q,right)/pane.x,dot(q,up)/pane.y);if(abs(w.x)<1.&&abs(w.y)<1.){float b=step(.045,abs(w.x))*step(.05,abs(w.y+.12));c+=winTint*power*b;}}}return c;}
vec3 lit(bool open){ivec2 at=ivec2(gl_FragCoord.xy);at.y=size.y-1-at.y;st=uint(at.x)*1973u+uint(at.y)*9277u|1u;rnd();rnd();dim=0;
 vec4 S=texelFetch(shape,at,0),M=texelFetch(stuff,at,0),G=texelFetch(glow,at,0),X=texelFetch(more,at,0);
 if(open){S=vec4(0,0,0,1);M=vec4(sheet,.85);G=vec4(0);X=vec4(.4,0,0,0);}
 vec3 n=vec3(S.yz,sqrt(max(.0004,1.-dot(S.yz,S.yz))));n=normalize(n);vec3 alb=M.rgb;float ro=max(.06,M.a),al=ro*ro,shine=X.x,metal=X.y,keep=S.w;vec3 V=vec3(0,0,1);
 vec2 p=vec2(at)+vec2(rnd(),rnd());float h=S.x+.05;vec3 f0=mix(vec3(.04*shine),alb,metal);vec3 sum=G.rgb;
 float place=1.-fade*dot(vec2(at)/vec2(size)-.35,vec2(.55,.75));
 // the window
 vec3 l=normalize(from+right*(rnd()*2.-1.)*pane.x+up*(rnd()*2.-1.)*pane.y);float nl=dot(n,l);
 if(nl>0.){vec3 w=way(p,h,l,open);if(w.z<.5){float E=power*pane.x*pane.y*4.*place;vec3 b=alb*(1.-metal)/PI;
  if(ro>=.3){vec3 H=normalize(l+V);float nh=dot(n,H),nv=n.z,a2=al*al,q=nh*nh*(a2-1.)+1.,D=a2/(PI*q*q),k=al*.5;vec3 F=f0+(1.-f0)*pow(1.-dot(V,H),5.)*(1.-ro*.6);b+=D*F/(4.*(nl*(1.-k)+k)*(nv*(1.-k)+k));}
  sum+=b*nl*E*winTint*keep*(1.-X.a);}}
 // the room, and what the things around give back
 float a=6.2831853*rnd(),r2=rnd(),r=sqrt(r2);vec3 t=normalize(abs(n.x)>.5?cross(n,vec3(0,1,0)):cross(n,vec3(1,0,0))),bt=cross(n,t);vec3 d=normalize(t*cos(a)*r+bt*sin(a)*r+n*sqrt(1.-r2));
 vec3 back=vec3(0);if(d.z>.02){vec3 w=way(p,h,d,open);back=w.z<.5?seen(d,false):texelFetch(stuff,clamp(ivec2(w.xy),ivec2(0),size-1),0).rgb*roomTint*room*.75+texelFetch(glow,clamp(ivec2(w.xy),ivec2(0),size-1),0).rgb;}else{vec2 q=clamp(p+d.xy*min(h/max(.05,-d.z),400.),vec2(0),vec2(size)-1.);back=(open?sheet:texelFetch(stuff,ivec2(q),0).rgb)*power*pane.x*pane.y*.55*winTint;}
 sum+=alb*(1.-metal)*back*keep;
 // its polish
 {float u1=rnd(),u2=rnd();float ct=sqrt((1.-u1)/(1.+(al*al-1.)*u1)),s2=sqrt(max(0.,1.-ct*ct));vec3 H=normalize(t*cos(6.2831853*u2)*s2+bt*sin(6.2831853*u2)*s2+n*ct);vec3 R=reflect(-V,H);if(dot(R,n)>0.){vec3 F=f0+(max(vec3(1.-ro),f0)-f0)*pow(1.-max(0.,dot(V,H)),5.);vec3 g;if(R.z>.02){vec3 w=way(p,h,R,open);g=w.z<.5?seen(R,ro<.3):texelFetch(stuff,clamp(ivec2(w.xy),ivec2(0),size-1),0).rgb*room*.8;}else g=alb*room*.4;sum+=F*min(g,vec3(30.))*mix(1.,keep,.7);}}
 if(any(isnan(sum)))sum=vec3(0);
 return sum;}
void main(){right=normalize(cross(vec3(0,0,1),from));up=cross(from,right);col=vec4(lit(false),1);bare=vec4(lit(true),1);}`

// What is shown of what was gathered. cut 0: the thing and its shadow; 1: the lit sheet, fading at its border; 2: all of it.
const SHOW = `#version 300 es
precision highp float;uniform sampler2D sum,bare,cover;uniform float exposure,border,leftFade;uniform int cut,calm;uniform ivec2 size;uniform vec3 tone;out vec4 col;
vec3 cam(vec3 v){v*=exposure*tone;v=mix(v,.62+.38*(1.-exp(-(v-.62)/.38)),step(.62,v));return mix(v*12.92,1.055*pow(max(v,vec3(.0031)),vec3(1./2.4))-.055,step(.0031308,v));}
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){ivec2 b=ivec2(gl_FragCoord.xy);vec4 s=texelFetch(sum,b,0);vec3 lit=cam(s.rgb/s.a),c=lit+(h(gl_FragCoord.xy)-.5)/255.;
 if(cut==2){col=vec4(c,1);return;}
 vec2 e=min(gl_FragCoord.xy,vec2(size)-gl_FragCoord.xy);
 if(cut==1){float a=smoothstep(0.,border*float(min(size.x,size.y)),min(e.x,e.y));col=vec4(c*a,a);return;}
 vec4 o=texelFetch(bare,b,0);vec3 was=cam(o.rgb/o.a);float on=texelFetch(cover,ivec2(b.x,size.y-1-b.y),0).r;
 // the bare sheet, darker for what stands by: a veil that darkens whatever sheet it is shown on.
 // A shadow is soft and chance is grainy: the veil is the shade of the sheet about this point
 // (never of the thing beside it), so the grain of few passes is not in it.
 vec3 q=vec3(0);float m=0.;
 for(int j=-calm;j<=calm;j++)for(int i=-calm;i<=calm;i++){ivec2 p=clamp(b+ivec2(i,j),ivec2(0),size-1);
  float w=exp(-float(i*i+j*j)/(.6*float(calm*calm)+.3))*(1.-texelFetch(cover,ivec2(p.x,size.y-1-p.y),0).r);
  vec4 s1=texelFetch(sum,p,0),o1=texelFetch(bare,p,0);q+=w*clamp(cam(s1.rgb/s1.a)/max(cam(o1.rgb/o1.a),vec3(1e-4)),0.,1.);m+=w;}
 q=m>1e-4?q/m:vec3(1);
 // Less than a hair darker is the two lightings rounding apart, and is nothing.
 float least=min(q.r,min(q.g,q.b)),veil=clamp((1.-least-.03)/.97,0.,1.);
 // The veil's own colour is kept darker than the darkest sheet it may lie on: a shade never lightens.
 vec3 tint=veil>1e-4?min(was*(q-least)/veil,vec3(.06,.042,.03)):vec3(0);
 float a=on+veil*(1.-on);vec3 pre=c*on+tint*veil*(1.-on);
 float k=leftFade>0.?smoothstep(0.,leftFade*float(size.x),gl_FragCoord.x):1.;
 col=vec4(pre*k,a*k);}`

const NAMES = ['shape', 'stuff', 'glow', 'more'] as const

/** How many times a fence is asked after before the GPU is waited for inside
 *  the step. A frame at a time this is a second and more; run whole, at once. */
const PATIENCE = 90

/** A window open on one WebGL2 context: it lights tables, one at a time. */
export interface DrawnWindow {
  /** The canvas the lit picture stands on after `lit` is done: draw it at
   *  once, before the window lights another. */
  readonly canvas: HTMLCanvasElement
  /** Light a table and show it on `canvas`. A step is a few passes. */
  lit(table: Table, options?: LightOptions): Spread<void>
  /** True while its last step found the GPU still at what it was asked:
   *  another step now would do nothing. Whoever spends its work a frame at a
   *  time stops for this frame; the next frame asks again. */
  waiting(): boolean
  /** What comes next cannot be cut and may be long (a shader's first use, a
   *  picture read back): one step in which the window waits, so whoever
   *  spends the work a frame at a time gives the next step a frame where
   *  nothing was drawn before it. */
  apart(): Spread<void>
  /** True once its context is gone: it lights nothing more. */
  lost(): boolean
  /** Let the context go. */
  close(): void
}

/** A window of its own on a new canvas. Null where the machine cannot:
 *  no WebGL2, or no float buffers to gather the light in. */
export function openWindow(): DrawnWindow | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true })
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) return null
  // Light is gathered by adding pass to pass; a buffer of whole floats can only be added to with this.
  const whole32 = !!gl.getExtension('EXT_float_blend')
  const sumFormat = whole32 ? gl.RGBA32F : gl.RGBA16F

  // Where the machine can build a shader beside the page, it is waited for
  // between steps and never inside one.
  const beside = gl.getExtension('KHR_parallel_shader_compile')
  const build = function* (fragment: string): Spread<WebGLProgram> {
    const program = gl.createProgram()!
    for (const [kind, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(kind)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(program)
    if (beside) {
      wait = true
      try {
        while (!gl.getProgramParameter(program, beside.COMPLETION_STATUS_KHR) && !gl.isContextLost()) yield
      } finally {
        wait = false
      }
    }
    if (gl.isContextLost()) throw new Error('[drawn] the window was lost while its shader built')
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`[drawn] the window's shader did not build: ${gl.getProgramInfoLog(program) ?? ''}`)
    return program
  }
  /** What the lighting in hand has made on the GPU: given back when it ends, however it ends. */
  let textures: WebGLTexture[] = []
  const texture = (): WebGLTexture => {
    const made = gl.createTexture()!
    textures.push(made)
    gl.bindTexture(gl.TEXTURE_2D, made)
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST)
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE)
    return made
  }
  let wait = false
  /**
   * Wait for the GPU to have done everything asked so far, BETWEEN steps and
   * never inside one: a fence is set and asked after, a step at a time. The
   * browser answers a fence only once the page has had a turn, so whoever
   * runs this must let it (see `waiting`). Someone who runs the work whole,
   * in one go, would ask for ever: after `PATIENCE` askings the GPU is
   * waited for the old way, inside the step. The answer is how many times
   * it was asked after.
   */
  const settled = function* (): Spread<number> {
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    gl.flush()
    if (!fence) { gl.finish(); return PATIENCE }
    wait = true
    try {
      for (let asked = 0; ; asked++) {
        const state = gl.clientWaitSync(fence, 0, 0)
        if (state !== gl.TIMEOUT_EXPIRED || gl.isContextLost()) return asked
        if (asked >= PATIENCE) { gl.finish(); return asked }
        yield
      }
    } finally {
      wait = false
      gl.deleteSync(fence)
    }
  }

  const apart = function* (): Spread<void> {
    wait = true
    try {
      yield
    } finally {
      wait = false
    }
  }

  let show: WebGLProgram | null = null
  const lights = new Map<number, WebGLProgram>()
  gl.bindVertexArray(gl.createVertexArray())

  return {
    canvas,
    waiting: () => wait,
    apart,
    lost: () => gl.isContextLost(),
    close() {
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      canvas.width = canvas.height = 0
    },
    *lit(table: Table, { first = 0, passes = 64, steps = 40, cut = 'thing', border = 0.07, leftFade = 0, ...look }: LightOptions = {}): Spread<void> {
      const l: WindowLook = { ...NORTH, ...look }
      const { W, H } = table
      const f = l.from
      const m = Math.hypot(f[0], f[1], f[2])
      let light = lights.get(steps)
      if (!light) {
        light = yield* build(LIGHT.replaceAll('STEPS', String(steps)))
        lights.set(steps, light)
        yield
      }
      if (!show) {
        show = yield* build(SHOW)
        yield
      }
      const shown = show
      textures = []
      const mineToGiveBack = textures
      let gathered: WebGLFramebuffer | null = null
      try {
        // a canvas of another size is a new buffer: a step of its own
        if (canvas.width !== W || canvas.height !== H) {
          canvas.width = W
          canvas.height = H
          yield
        }
        const maps: WebGLTexture[] = []
        for (const [i, name] of NAMES.entries()) {
          gl.activeTexture(gl.TEXTURE0 + i)
          const made = texture()
          gl.texImage2D(gl.TEXTURE_2D, 0, i ? gl.RGBA16F : gl.RGBA32F, W, H, 0, gl.RGBA, gl.FLOAT, table[name])
          maps.push(made)
          // a map is megabytes: one a step
          yield
        }
        gl.activeTexture(gl.TEXTURE4)
        const sum = texture()
        gl.texStorage2D(gl.TEXTURE_2D, 1, sumFormat, W, H)
        gl.activeTexture(gl.TEXTURE5)
        const bare = texture()
        gl.texStorage2D(gl.TEXTURE_2D, 1, sumFormat, W, H)
        gl.activeTexture(gl.TEXTURE6)
        const cover = texture()
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, W, H, 0, gl.RED, gl.FLOAT, table.cover)
        gathered = gl.createFramebuffer()
        gl.bindFramebuffer(gl.FRAMEBUFFER, gathered)
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sum, 0)
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, bare, 0)
        gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1])
        gl.viewport(0, 0, W, H)
        gl.clearColor(0, 0, 0, 0)
        gl.clear(gl.COLOR_BUFFER_BIT)
        gl.useProgram(light)
        const lighting = light
        const u = (name: string): WebGLUniformLocation | null => gl.getUniformLocation(lighting, name)
        NAMES.forEach((name, i) => gl.uniform1i(u(name), i))
        gl.uniform2i(u('size'), W, H)
        gl.uniform1f(u('tall'), table.tall * table.S)
        gl.uniform1f(u('scale'), table.S)
        gl.uniform3f(u('from'), f[0] / m, f[1] / m, f[2] / m)
        gl.uniform3fv(u('winTint'), l.winTint)
        gl.uniform3fv(u('roomTint'), l.roomTint)
        gl.uniform3fv(u('sheet'), table.sheet)
        gl.uniform2fv(u('pane'), l.pane)
        gl.uniform1f(u('power'), l.power)
        gl.uniform1f(u('room'), l.room)
        gl.uniform1f(u('fade'), l.fade)
        gl.uniform2f(u('far'), Math.max(W, H), 0)
        gl.enable(gl.BLEND)
        gl.blendFunc(gl.ONE, gl.ONE)
        gl.readBuffer(gl.COLOR_ATTACHMENT0)
        yield* settled()
        // the first passes: the lighting's first use on this table
        yield* apart()
        // Whoever was let in between may have lit a table of their own.
        const mine = (): void => {
          gl.bindFramebuffer(gl.FRAMEBUFFER, gathered)
          gl.viewport(0, 0, W, H)
          gl.useProgram(lighting)
          gl.enable(gl.BLEND)
          gl.blendFunc(gl.ONE, gl.ONE)
          NAMES.forEach((_, n) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, maps[n]) })
        }
        mine()
        // A step is as many passes as light about forty thousand points; more,
        // up to four times that, while the GPU answers the first time it is
        // asked after, and fewer when it is slow to. The passes are the same
        // passes however they are grouped, so the picture is the same picture.
        const least = Math.max(1, Math.min(4, Math.round(40_000 / (W * H))))
        let burst = least
        let since = 0
        const passAt = u('pass')
        for (let i = 0; i < passes; i++) {
          gl.uniform1i(passAt, first + i)
          gl.drawArrays(gl.TRIANGLES, 0, 3)
          if (++since >= burst && i < passes - 1) {
            since = 0
            const asked = yield* settled()
            burst = asked <= 1 ? Math.min(4 * least, burst + 1) : Math.max(1, burst - 1)
            yield
            mine()
          }
        }
        yield* settled()
        // showing what was gathered: a step of its own
        yield* apart()
        gl.disable(gl.BLEND)
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
        gl.drawBuffers([gl.BACK])
        gl.viewport(0, 0, W, H)
        gl.clear(gl.COLOR_BUFFER_BIT)
        gl.useProgram(shown)
        const v = (name: string): WebGLUniformLocation | null => gl.getUniformLocation(shown, name)
        gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, sum)
        gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, bare)
        gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, cover)
        gl.uniform1i(v('sum'), 4)
        gl.uniform1i(v('bare'), 5)
        gl.uniform1i(v('cover'), 6)
        gl.uniform1f(v('exposure'), l.exposure)
        gl.uniform3fv(v('tone'), l.tone)
        gl.uniform1i(v('cut'), cut === 'thing' ? 0 : cut === 'sheet' ? 1 : 2)
        gl.uniform1f(v('border'), border)
        gl.uniform1f(v('leftFade'), leftFade)
        // about a millimetre and a half of the sheet, and never more than the shader may loop over
        gl.uniform1i(v('calm'), Math.max(1, Math.min(6, Math.round(1.4 * table.S))))
        gl.uniform2i(v('size'), W, H)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        yield* settled()
      } finally {
        // stopped half way or done: nothing of it stays on the GPU
        if (!gl.isContextLost()) {
          for (const made of mineToGiveBack) gl.deleteTexture(made)
          if (gathered) gl.deleteFramebuffer(gathered)
          gl.bindFramebuffer(gl.FRAMEBUFFER, null)
        }
      }
    },
  }
}

// ── the one window everybody is lent ──────────────────────────────────

let lent: DrawnWindow | null = null
let holders = 0

/** True while the window everybody is lent waits on the GPU (`DrawnWindow.waiting`). */
export const lentWindowWaits = (): boolean => lent?.waiting() ?? false

/** The window every picture shares, and the way to give it back. Null
 *  where the machine cannot light. The context is let go when the last
 *  holder has given it back. */
export function lendWindow(): { readonly window: DrawnWindow; giveBack(): void } | null {
  if (lent?.lost()) { lent = null; holders = 0 }
  lent ??= openWindow()
  if (!lent) return null
  const window = lent
  holders++
  let given = false
  return {
    window,
    giveBack() {
      if (given) return
      given = true
      if (lent !== window) return
      if (--holders <= 0) { window.close(); lent = null; holders = 0 }
    },
  }
}

/** Where each of four shots is moved to, in parts of a pixel. */
const MOVES: readonly (readonly [number, number])[] = [[-0.25, -0.25], [0.25, 0.25], [0.25, -0.25], [-0.25, 0.25]]

/**
 * The whole of a picture, on `into` (a 2D canvas, sized to the table):
 * `build(dx, dy)` lays the table moved by part of a pixel; the shots are
 * laid over one another, so every edge is clean. False where the window
 * could not light, and then `into` is left as it was.
 */
export function* taken(
  window: DrawnWindow,
  into: HTMLCanvasElement,
  build: (dx: number, dy: number) => Spread<Table>,
  { shots = 4, passes = 48, ...light }: TakeOptions = {},
): Spread<boolean> {
  let brush: CanvasRenderingContext2D | null = null
  for (let i = 0; i < shots; i++) {
    const [dx, dy] = shots === 1 ? [0, 0] : MOVES[i % MOVES.length]
    const table = yield* build(dx, dy)
    if (window.lost()) return false
    yield* window.lit(table, { passes, first: i * passes, ...light })
    if (window.lost()) return false
    // the lit picture is read off the window: a step of its own
    yield* window.apart()
    if (window.lost()) return false
    if (!brush) {
      into.width = table.W
      into.height = table.H
      brush = into.getContext('2d')
      if (!brush) return false
      brush.clearRect(0, 0, into.width, into.height)
    }
    // Each shot is laid in at its share, so all of them weigh the same.
    if (i === 0) {
      brush.globalCompositeOperation = 'copy'
      brush.globalAlpha = 1
      brush.drawImage(window.canvas, 0, 0)
    } else {
      const share = 1 / (i + 1)
      const held = keep(into)
      brush.globalCompositeOperation = 'copy'
      brush.globalAlpha = 1 - share
      brush.drawImage(held, 0, 0)
      brush.globalCompositeOperation = 'lighter'
      brush.globalAlpha = share
      brush.drawImage(window.canvas, 0, 0)
    }
    yield
  }
  if (brush) {
    brush.globalAlpha = 1
    brush.globalCompositeOperation = 'source-over'
  }
  return brush !== null
}

let spare: HTMLCanvasElement | null = null
/** A copy of a canvas as it stands, on one spare canvas kept for it. */
function keep(canvas: HTMLCanvasElement): HTMLCanvasElement {
  spare ??= document.createElement('canvas')
  if (spare.width !== canvas.width || spare.height !== canvas.height) {
    spare.width = canvas.width
    spare.height = canvas.height
  }
  const brush = spare.getContext('2d')!
  brush.globalCompositeOperation = 'copy'
  brush.drawImage(canvas, 0, 0)
  return spare
}
