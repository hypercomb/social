/* Hypercomb card animation — adapted from 'Animated hexagon business card'
   (three-d-stage + the v2 scene). three.js is bundled into the page. */
(() => {
  const stylesheet = `
    :host {
      position: relative;
      display: block;
      width: 100%;
      height: 100vh;
      background: var(--stage-bg, #161826);
      overflow: hidden;
    }
    canvas { display: block; outline: none; }
    .err {
      position: absolute;
      inset: 0;
      display: none;
      align-items: center;
      justify-content: center;
      padding: 24px;
      font: 500 14px/1.6 "Inter", system-ui, sans-serif;
      color: #d2cefd;
      text-align: center;
      white-space: pre-line;
    }
  `;

  let _threeUrl = null;
  function threeUrl() {
    if (!_threeUrl) _threeUrl = URL.createObjectURL(new Blob([document.getElementById('three-src').textContent], { type: 'text/javascript' }));
    return _threeUrl;
  }

  class ThreeDStage extends HTMLElement {
    constructor() {
      super();
      const root = this.attachShadow({ mode: 'open' });
      const style = document.createElement('style');
      style.textContent = stylesheet;
      root.appendChild(style);
      this._err = document.createElement('div');
      this._err.className = 'err';
      root.appendChild(this._err);
      /** Resolves with { THREE } once the scene is live — build the model
       *  in `await stage.ready` so nothing races the library load. */
      this.ready = new Promise((resolve, reject) => {
        this._readyResolve = resolve;
        this._readyReject = reject;
      });
    }

    connectedCallback() {
      if (this._booted) {
        // Re-attached after a removal — resume what disconnected stopped.
        if (this._renderer) {
          this._renderer.setAnimationLoop(this._loop);
          this._ro && this._ro.observe(this);
        }
        return;
      }
      this._booted = true;
      this._boot().catch((err) => {
        this._err.style.display = 'flex';
        this._err.textContent =
          'three.js failed to load.\n\n' +
          String(err && err.message ? err.message : err);
        this._readyReject(err);
      });
    }

    async _boot() {
      const bg = this.getAttribute('background');
      if (bg) this.style.setProperty('--stage-bg', bg);
      // three.js ships inside the page (no third-party fetch): a text block
      // turned into a module URL on first use.
      const controlsMod = await import(threeUrl());
      const THREE = controlsMod.THREE;
      this._THREE = THREE;
      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this._renderer = renderer;
      this.shadowRoot.insertBefore(renderer.domElement, this._err);

      const scene = new THREE.Scene();
      this._scene = scene;

      const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 500);
      camera.position.set(3, 2.2, 4);
      this._camera = camera;

      const controls = new controlsMod.OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      this._controls = controls;

      // Neutral studio: soft sky/ground wash, a shadow-casting key light,
      // and a dim fill from behind so silhouettes never go black.
      scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d2c4, 1.0));
      const key = new THREE.DirectionalLight(0xffffff, 2.2);
      key.position.set(4, 7, 5);
      key.castShadow = true;
      key.shadow.mapSize.set(2048, 2048);
      key.shadow.bias = -0.0002;
      this._key = key;
      scene.add(key);
      const fill = new THREE.DirectionalLight(0xfff4e6, 0.5);
      fill.position.set(-5, 3, -4);
      scene.add(fill);

      const fit = () => {
        const w = this.clientWidth || 1;
        const h = this.clientHeight || 1;
        renderer.setSize(w, h);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      fit();
      this._ro = new ResizeObserver(fit);
      this._loop = () => {
        if (this.onFrame) this.onFrame();
        controls.update();
        renderer.render(scene, camera);
      };
      // Detached while three.js was fetching? Stay idle — the
      // connectedCallback resume starts the loop and observer on
      // reattach.
      if (this.isConnected) {
        this._ro.observe(this);
        renderer.setAnimationLoop(this._loop);
      }

      this._readyResolve({ THREE });
    }

    get renderer() { return this._renderer; }
    get scene() { return this._scene; }
    get camera() { return this._camera; }
    get controls() { return this._controls; }
    get keyLight() { return this._key; }

    disconnectedCallback() {
      // Stop rendering and observing while detached; connectedCallback
      // resumes both. (The renderer itself is kept — a move within the
      // document must not rebuild the scene.)
      if (this._renderer) this._renderer.setAnimationLoop(null);
      if (this._ro) this._ro.disconnect();
    }

    /** Show (and own) the object. Replaces any previous object, enables
     *  shadows on every mesh, rests it on the ground plane, and frames
     *  the camera to its bounds. */
    setObject(object) {
      const THREE = this._THREE;
      if (!THREE) throw new Error('three-d-stage: not ready — await stage.ready first');
      if (this._object) this._scene.remove(this._object);
      this._object = object;
      object.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      const box = new THREE.Box3().setFromObject(object);
      if (!box.isEmpty()) {
        const sphere = box.getBoundingSphere(new THREE.Sphere());
        const dist =
          (sphere.radius / Math.tan((this._camera.fov * Math.PI) / 360)) * 1.35;
        const dir = new THREE.Vector3(1, 0.55, 1.25).normalize();
        this._camera.position
          .copy(sphere.center)
          .add(dir.multiplyScalar(dist));
        this._camera.near = Math.max(dist / 100, 0.01);
        this._camera.far = dist * 100;
        this._camera.updateProjectionMatrix();
        this._controls.target.copy(sphere.center);
        this._controls.update();
        const span = sphere.radius * 3;
        this._key.shadow.camera.left = -span;
        this._key.shadow.camera.right = span;
        this._key.shadow.camera.top = span;
        this._key.shadow.camera.bottom = -span;
        this._key.shadow.camera.updateProjectionMatrix();
      }
      this._scene.add(object);
    }
  }

  if (!customElements.get('three-d-stage')) customElements.define('three-d-stage', ThreeDStage);   // the hive re-runs the page each time it is shown
})();


window.startCardAnimation = async function (stage, content, opts) {
const { THREE } = await stage.ready;
const TH = (() => {
  const D = {
    accent: 0xff1f35, accentAlt: 0xff4a5a, accentDeep: 0xd0101c,
    metal: 0xf2b63e, metalRGB: '242,182,62', metalDark: 0x3a2a0c, metalDarkLit: 0x3a2a08,
    plate: ['#1d1d20', '#0f0f10', '#070708'], stud: '#0b0b0c',
    font: '"Segoe UI", system-ui, -apple-system, Roboto, sans-serif',
    ink: { name: '#f6c453', roles: ['#efbf55', '#d9a441', '#c9a86a', '#bca27a'], link: '#f0bb4e', plain: '#bfa57a', linkLine: '' },
    rule: '',
    art: { walls: ['#f6c453', '#d9a441', '#bca27a'], cellRGB: '217,164,65', foil: ['#ffe08a', '#f2b63e', '#b9831c', '#e8b04a'],
      warmRGB: '242,182,62', beamRGB: '255,236,200', poolRGB: '255,232,190', glintRGB: '255,236,190' },
    glass: ['rgba(74,76,84,0.26)', 'rgba(52,54,60,0.24)', 'rgba(255,255,255,0.045)'],
    body: { obsidian: 0x141415, slate: 0x2a2a2d, tint: 0x4a0a12, deep: 0x18181a, graphite: 0x111112,
      shard: 0x1a1a1c, shardDark: 0x0c0c0d, wall: 0x121213, wallLit: 0x2a0306, wallPlane: 0x050505 },
    back: { cell: 0x3b3b40, glow: 0x18181b },
    light: { hemiSky: 0x6a6266, hemiGround: 0x140306, fill: 0xd0d0d6, env: 0x0a0a0b, envPanel: 0xd8d8de, fog: 0x060606 },
  };
  const num = v => typeof v === 'string' && /^#?[0-9a-f]{6}$/i.test(v) ? parseInt(v.replace('#', ''), 16) : v;
  // A theme is somebody's data: a colour the canvas would refuse falls back to its default, value by value.
  const probe = document.createElement('canvas').getContext('2d').createLinearGradient(0, 0, 1, 0);
  const isRGB = d => /^\d+,\d+,\d+$/.test(d);
  const okColour = (v, d) => {
    if (typeof v !== 'string' || v.length > 120) return false;
    if (d === '') return v === '' || /^#[0-9a-f]{6}$/i.test(v);
    if (isRGB(d)) return /^\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*$/.test(v);
    try { probe.addColorStop(0, v); return true; } catch { return false; }
  };
  const merge = (d, t) => {
    if (!t || typeof t !== 'object' || Array.isArray(d)) return Array.isArray(d) && Array.isArray(t) && t.length === d.length ? d.map((x, i) => okColour(t[i], x) ? t[i] : x) : d;
    const o = {};
    for (const k of Object.keys(d)) {
      const v = t[k];
      if (v === undefined || v === null) o[k] = d[k];
      else if (typeof d[k] === 'number') { const n = num(v); o[k] = typeof n === 'number' && isFinite(n) ? n : d[k]; }
      else if (typeof d[k] === 'string') o[k] = k === 'font' ? (typeof v === 'string' && v.length < 200 ? v : d[k]) : okColour(v, d[k]) ? v : d[k];
      else o[k] = merge(d[k], v);
    }
    return o;
  };
  return merge(D, opts.theme);
})();
const renderer = stage.renderer, scene = stage.scene, camera = stage.camera, controls = stage.controls, canvasEl = renderer.domElement;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.5;

// ---------- content (edit here) ----------
let CONTENT = content;   // { name, roles[], contact[] } from the card being shown

// ---------- dimensions (metres) — standard 3.5" × 2" card ----------
const DUR = 6.0;
// The intro plays faster than it was authored: its 6 s of choreography in 3 s (jwize, 2026-10-11: "the animation is
// too long, shorten it"). Every intro clock reads through PACE, so the camera, light, text and picture keep in step.
const PACE = 2;
const ASPECT = Math.min(4, Math.max(0.25, opts.aspect || 1.75)), PORTRAIT = ASPECT < 1.6, SHORT = 0.0508;
// exactly the screen's proportions (minus the margin): stacked layout below 1.6, side by side above
const H = PORTRAIT ? Math.max(0.0889, SHORT / ASPECT) : SHORT, W = H * ASPECT;
const T = 0.0009, BEV = 0.0002, CR = 0.0025;
const ZF = T / 2 + 0.00005;
const ACCENT = TH.accent;   // crisp red: edges, rim, light
// Hypercomb double-hex: right of the text in landscape, centred below it in portrait
const MARK = PORTRAIT ? { x: 0, y: -0.023, R: 0.0118, s: 0.00126 } : { x: W / 2 - 0.026, y: H / 2 - 0.0275, R: 0.0118, s: 0.00126 };
const PBS = PORTRAIT ? { x: W / 2 - 0.0102, y: -H / 2 + 0.0105, R: 0.0034 } : { x: W / 2 - 0.0102, y: -H / 2 + 0.0105, R: 0.0034 };   // PBS cube, bottom right — clear of the corner icons and the border
const FOV = 28, DREF = 0.155;
const TOP = opts.top || 0;   // what the page keeps clear above the card, in pixels: the world runs on behind it

// ---------- easing ----------
const clamp01 = x => x < 0 ? 0 : x > 1 ? 1 : x;
const span = (t, a, b) => clamp01((t - a) / (b - a));
const lerp = (a, b, x) => a + (b - a) * x;
const outCubic = x => 1 - Math.pow(1 - x, 3);
const inOutCubic = x => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const inOutQuart = x => x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
const outBack = (x, s) => 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2);
const inOutBack = (x, c1) => { const c2 = c1 * 1.525; return x < 0.5 ? (Math.pow(2 * x, 2) * ((c2 + 1) * 2 * x - c2)) / 2 : (Math.pow(2 * x - 2, 2) * ((c2 + 1) * (x * 2 - 2) + c2) + 2) / 2; };
const smooth = (a, b, x) => { const s = span(x, a, b); return s * s * (3 - 2 * s); };
const hash = (a, b) => { const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return h - Math.floor(h); };

// ---------- shapes ----------
function hexPts(r, flat = true) { return [0, 1, 2, 3, 4, 5].map(i => { const a = (flat ? 0 : Math.PI / 2) + i * Math.PI / 3; return [r * Math.cos(a), r * Math.sin(a)]; }); }
function pathFrom(pts, P) { const p = new P(); pts.forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y)); p.closePath(); return p; }
function shapeOf(pts, holePts) { const s = pathFrom(pts, THREE.Shape); if (holePts) s.holes.push(pathFrom(holePts, THREE.Path)); return s; }
function hexRing(R, s) { return shapeOf(hexPts(R), hexPts(R - s)); }
function roundedRect(w, h, r, P = THREE.Shape) {
  const s = new P(), x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, 1.5 * Math.PI, false);
  s.closePath(); return s;
}
function extrude(shape, depth, bevel = 0, segs = 2, curve = 1) {
  return new THREE.ExtrudeGeometry(shape, bevel
    ? { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: segs, curveSegments: curve }
    : { depth, bevelEnabled: false, curveSegments: curve });
}
function setCardUV(g) { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / W + 0.5, p.getY(i) / H + 0.5); uv.needsUpdate = true; }
function mergeTranslated(geo, offsets) {
  const p = geo.attributes.position, n = geo.attributes.normal, u = geo.attributes.uv, c = p.count;
  const pos = new Float32Array(c * 3 * offsets.length), nor = new Float32Array(c * 3 * offsets.length), uv = new Float32Array(c * 2 * offsets.length);
  offsets.forEach(([tx, ty, tz], k) => {
    for (let i = 0; i < c; i++) {
      const o = (k * c + i) * 3, ou = (k * c + i) * 2;
      pos[o] = p.getX(i) + tx; pos[o + 1] = p.getY(i) + ty; pos[o + 2] = p.getZ(i) + tz;
      nor[o] = n.getX(i); nor[o + 1] = n.getY(i); nor[o + 2] = n.getZ(i);
      uv[ou] = u.getX(i); uv[ou + 1] = u.getY(i);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// ---------- materials ----------
const std = (name, p) => Object.assign(new THREE.MeshStandardMaterial(p), { name });
const M = {
  obsidian: std('obsidian', { color: TH.body.obsidian, roughness: 0.14, metalness: 0.95 }),
  edge: std('gold_edge', { color: TH.metalDark, emissive: TH.metal, emissiveIntensity: 0.12, roughness: 0.2, metalness: 0.9 }),
  rim: std('gold_rim', { color: TH.metal, emissive: TH.metal, emissiveIntensity: 0.55, roughness: 0.22, metalness: 0.8 }),
  glow: std('gold_glow', { color: TH.metal, emissive: TH.metal, emissiveIntensity: 0, roughness: 0.3, metalness: 0.4 }),
  slate: std('slate', { color: TH.body.slate, roughness: 0.2, metalness: 0.92 }),
  tint: std('tint', { color: TH.body.tint, roughness: 0.22, metalness: 0.85 }),
  deep: std('deep', { color: TH.body.deep, roughness: 0.24, metalness: 0.92 }),
  lit: std('cell_lit', { color: TH.metalDarkLit, emissive: TH.metal, emissiveIntensity: 0, roughness: 0.28, metalness: 0.6 }),
  graphite: std('graphite', { color: TH.body.graphite, roughness: 0.18, metalness: 0.94 }),
  shard: std('shard', { color: TH.body.shard, roughness: 0.16, metalness: 0.97 }),
  shardDark: std('shard_dark', { color: TH.body.shardDark, roughness: 0.22, metalness: 0.96 }),
  ring: std('shard_ring', { color: TH.accent, emissive: TH.accent, emissiveIntensity: 1.2, roughness: 0.3, metalness: 0 }),
  wall: std('wall', { color: TH.body.wall, roughness: 0.18, metalness: 0.97 }),
  wallLit: std('wall_lit', { color: TH.body.wallLit, emissive: TH.accent, emissiveIntensity: 0.8, roughness: 0.25, metalness: 0.7 }),
  wallPlane: std('wall_plane', { color: TH.body.wallPlane, emissive: TH.accent, emissiveIntensity: 0.04, roughness: 0.95, metalness: 0 }),   // red seeping between the cells
  pbsRed: std('pbs_red', { color: 0xe0463f, roughness: 0.38, metalness: 0.15 }),
  pbsRose: std('pbs_rose', { color: 0xf3a2a2, roughness: 0.45, metalness: 0.1 }),
  pbsCoral: std('pbs_coral', { color: 0xe9736f, roughness: 0.42, metalness: 0.12 }),
  ivory: std('pbs_ivory', { color: 0xf3f1ec, roughness: 0.5, metalness: 0 }),
};

for (const k of ['wall', 'wallLit', 'shard', 'shardDark', 'obsidian', 'graphite', 'slate', 'deep', 'tint']) M[k].envMapIntensity = 2.2;   // crisp metal sheen
// ---------- textures ----------
const maxAniso = renderer.capabilities.getMaxAnisotropy();
const mkTex = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; return t; };
const PX = 24; // texture px per mm
const font = (w, px) => `${w} ${px}px ${TH.font}`;
// The card is drawn like security print: brushed metal, guilloché, hairlines, microprint.
const GOLD_RGB = TH.metalRGB;
const ICON = { c: 2.9, size: 4.6 };   // mm — where the page's two icons sit on the card (centre in from the corner) and how big
const mm = v => v * PX;   // millimetres → texture px
const ROSETTE = (() => {   // mm — as large as the space around the mark allows
  const cx = (MARK.x + W / 2) * 1000, cy = (H / 2 - MARK.y) * 1000, w = W * 1000, h = H * 1000;
  let r = Math.min(17, cx - 6.5, w - cx - 6.5, h - cy - 6.5, PORTRAIT ? cy - 47 : cy - 6.5);
  if (opts.pbs) r = Math.min(r, Math.hypot(MARK.x - PBS.x, MARK.y - PBS.y) * 1000 - 8);
  if (!PORTRAIT) r = Math.min(r, cx - 2.6 - 44);   // keep clear of the text column
  return Math.max(8, r);
})();
const BACK_ROSETTE = Math.max(10, Math.min(W, H) * 1000 / 2 - 9);
let MICRO = [CONTENT.name, 'Hypercomb'].filter(Boolean).join(' \u2022 ').toUpperCase();
function brushed(g, w, h, seed) {
  const bg = g.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, TH.plate[0]); bg.addColorStop(0.5, TH.plate[1]); bg.addColorStop(1, TH.plate[2]);
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.lineWidth = 1;
  for (let i = 0; i < 2600; i++) {
    const y = hash(i, seed) * h, x = hash(seed, i) * w, len = 40 + hash(i + 7, seed + 3) * 260;
    g.strokeStyle = `rgba(255,255,255,${0.015 + hash(i + 3, seed) * 0.035})`;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + len, y + (hash(i, seed + 9) - 0.5) * 2); g.stroke();
  }
}
function waves(g, w, h, alpha) {   // hairline wave bands across the whole face
  const count = Math.round(h / mm(2.2));
  g.lineWidth = 1.2; g.strokeStyle = `rgba(${GOLD_RGB},${alpha})`;
  for (let i = 0; i < count; i++) {
    const y0 = (i + 0.5) / count * h;
    g.beginPath();
    for (let x = 0; x <= w; x += 6) { const y = y0 + mm(1.1) * Math.sin(x / mm(7) + i * 0.45) + mm(0.5) * Math.sin(x / mm(2.3) - i * 0.9); x ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
  }
}
function rosette(g, cx, cy, R, petals) {   // two interlaced families of modulated rings, a hairline bezel and a ring of ticks
  g.beginPath(); g.arc(cx, cy, R + mm(2.8), 0, Math.PI * 2); g.fillStyle = 'rgba(7,7,8,0.88)'; g.fill();   // quiet the waves under it
  const J = 22, step = Math.PI / 720;
  g.lineWidth = 1.8;
  for (const dir of [1, -1]) for (let j = 0; j < J; j++) {
    const base = R * (0.42 + 0.58 * j / (J - 1)), amp = R * 0.055;
    g.strokeStyle = `rgba(${GOLD_RGB},${0.3 + 0.35 * j / (J - 1)})`;
    g.beginPath();
    for (let a = 0; a <= Math.PI * 2 + step; a += step) {
      const r = base + amp * Math.sin(petals * a + dir * j * 0.36), x = cx + r * Math.cos(a), y = cy + r * Math.sin(a);
      a ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.closePath(); g.stroke();
  }
  g.lineWidth = 1.4; g.strokeStyle = `rgba(${GOLD_RGB},0.55)`;
  for (const r of [R + mm(0.7), R + mm(1.2)]) { g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke(); }
  g.lineWidth = 1.2; g.strokeStyle = `rgba(${GOLD_RGB},0.45)`;
  for (let i = 0; i < 144; i++) {
    const a = i / 144 * Math.PI * 2, r0 = R + mm(1.6), r1 = R + mm(i % 6 ? 2.0 : 2.6);
    g.beginPath(); g.moveTo(cx + r0 * Math.cos(a), cy + r0 * Math.sin(a)); g.lineTo(cx + r1 * Math.cos(a), cy + r1 * Math.sin(a)); g.stroke();
  }
}
function frame(g, w, h, micro) {   // double hairline border, hexagon studs at the corners, a line of microprint
  const o1 = mm(2.6), o2 = mm(3.2), open = mm(ICON.c + ICON.size / 2 + 0.7);   // the top corners open for the icons
  const border = (o, lw, a) => {
    g.lineWidth = lw; g.strokeStyle = `rgba(${GOLD_RGB},${a})`; g.beginPath();
    g.moveTo(open, o); g.lineTo(w - open, o);                       // top, between the two icons
    g.moveTo(w - o, open); g.lineTo(w - o, h - o); g.lineTo(o, h - o); g.lineTo(o, open);   // right, bottom, left
    g.stroke();
  };
  border(o1, 1.6, 0.6); border(o2, 1, 0.3);
  for (const [x, y] of [[o1, h - o1], [w - o1, h - o1]]) {
    g.beginPath(); hexPts(mm(1.1), false).forEach(([px, py], j) => j ? g.lineTo(x + px, y + py) : g.moveTo(x + px, y + py)); g.closePath();
    g.fillStyle = TH.stud; g.fill(); g.lineWidth = 1.5; g.strokeStyle = `rgba(${GOLD_RGB},0.75)`; g.stroke();
    g.beginPath(); g.arc(x, y, mm(0.28), 0, Math.PI * 2); g.fillStyle = `rgba(${GOLD_RGB},0.8)`; g.fill();
  }
  g.save();
  g.beginPath(); g.rect(o2 + mm(2), 0, w - 2 * o2 - mm(4), h); g.clip();
  g.font = font(600, Math.round(mm(0.95))); if ('letterSpacing' in g) g.letterSpacing = '2px';
  const fade = g.createLinearGradient(o2 + mm(2), 0, w - mm(20), 0);   // the microprint fades out before the corner cube
  fade.addColorStop(0, `rgba(${GOLD_RGB},0.42)`); fade.addColorStop(0.7, `rgba(${GOLD_RGB},0.3)`); fade.addColorStop(1, `rgba(${GOLD_RGB},0)`);
  g.fillStyle = fade;
  g.fillText((micro + ' \u2022 ').repeat(40), o2 + mm(2), h - o2 - mm(0.9));
  g.restore();
}
function faceCanvas() {
  const c = document.createElement('canvas'); c.width = Math.round(W * 1000 * PX); c.height = Math.round(H * 1000 * PX);
  const g = c.getContext('2d'), w = c.width, h = c.height;
  brushed(g, w, h, 11);   // the honeycomb and the border are drawn over it, on the art layer
  return c;
}
function backCanvas() {
  const c = document.createElement('canvas'); c.width = Math.round(W * 1000 * PX); c.height = Math.round(H * 1000 * PX);
  const g = c.getContext('2d'), w = c.width, h = c.height;
  brushed(g, w, h, 29); waves(g, w, h, 0.08);
  rosette(g, w / 2, h / 2, mm(BACK_ROSETTE), 30);
  frame(g, w, h, 'HYPERCOMB \u2022 SCAN THE CODE');
  return c;
}
// gold outline, front and back alike
function goldRim(parent, name) {
  const ring = roundedRect(W - 0.0012, H - 0.0012, CR - 0.0006); ring.holes.push(roundedRect(W - 0.0021, H - 0.0021, CR - 0.00105, THREE.Path));
  const m = new THREE.Mesh(extrude(ring, 0.00035, 0, 2, 8), M.rim); m.name = name; m.position.z = ZF; parent.add(m);
}
function radialCanvas(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d'), grad = g.createRadialGradient(256, 256, 0, 256, 256, 256);
  stops.forEach(([o, col]) => grad.addColorStop(o, col)); g.fillStyle = grad; g.fillRect(0, 0, 512, 512); return c;
}

// ---------- model ----------
const reveals = [], textMats = [];
const root = new THREE.Group(); root.name = 'hypercomb_card_scene';
const card = new THREE.Group(); card.name = 'card'; root.add(card);

const body = new THREE.Mesh(extrude(roundedRect(W, H, CR), T - 2 * BEV, BEV, 2, 8), [M.obsidian, M.edge]);
body.geometry.translate(0, 0, -(T - 2 * BEV) / 2); body.name = 'card_body'; card.add(body);

const faceGeo = new THREE.ShapeGeometry(roundedRect(W - 0.0008, H - 0.0008, CR - 0.0003), 8); setCardUV(faceGeo);
const face = new THREE.Mesh(faceGeo, (() => { const t = mkTex(faceCanvas()); return std('face', { color: 0xffffff, map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.35, roughness: 0.24, metalness: 0.5 }); })());
face.name = 'card_face'; face.position.z = T / 2 + 0.00002; card.add(face);
goldRim(card, 'card_rim_front');
// ---------- Honeycomb Edge: a true honeycomb anchored to the right edge, dissolving into the open space ----------
const CW = W * 1000, CH = H * 1000, CS = Math.min(CW, CH);
const CELL = CS * 0.095;                      // mm — large cells, about 8 mm across
const CELL_H = Math.sqrt(3) / 2 * CELL;       // half height of a flat-topped cell
const GUTTER = 0.86;                          // each cell drawn a little smaller than its slot, so the comb breathes
// Everything stays inside the inner border with room to spare, and well clear of the type and the cube.
const IN = { x0: 6.5, y0: 6.5, x1: CW - 6.5, y1: CH - 8.5 };          // inside the hairline border, above the microprint
const TEXT_X = PORTRAIT ? 47 : 42;                                     // mm — how far right the type may reach (the comb keeps clear of this)
let typeReach = 0;                                                     // mm — how far right the type actually reaches, measured as each text plane is drawn
const CLEAR = [[0, 0, TEXT_X, 50], [CW - 14, 0, CW, 14]];              // [x0, y0, x1, y1] mm: the type, the list icon
const GAP = 3.5;                                                      // breathing room between the comb and the type
const pbsX = (PBS.x + W / 2) * 1000, pbsY = (H / 2 - PBS.y) * 1000;
const clearOf = (x, y) => {
  if (x - CELL < IN.x0 || x + CELL > IN.x1 || y - CELL_H < IN.y0 || y + CELL_H > IN.y1) return false;
  if (CLEAR.some(([a, b, c, d]) => x + CELL + GAP > a && x - CELL - GAP < c && y + CELL_H + GAP > b && y - CELL_H - GAP < d)) return false;
  return !opts.pbs || Math.hypot(x - pbsX, y - pbsY) > CELL + 8;
};
// The lattice: flat-topped columns parallel to the right edge, the first one resting against the inner border.
const CELLS = [], COMB = { cx: 0, cy: 0, r: 1 };   // the comb's centre and reach, in mm
{
  const dx = 1.5 * CELL, dy = 2 * CELL_H;
  // How many cells: the count the edge-dissolve layout gave, kept so the comb stays the same size.
  let N = 0;
  for (let c = 0; ; c++) {
    const x = IN.x1 - CELL - c * dx; if (x < IN.x0) break;
    for (let y = (c & 1 ? CELL_H : 0) + IN.y0; y < IN.y1; y += dy) {
      if (!clearOf(x, y)) continue;
      const d = (IN.x1 - x) / (PORTRAIT ? IN.x1 - IN.x0 : IN.x1 - TEXT_X);
      if (hash(c * 3.1 + 11, Math.round(y * 10) * 0.37) <= clamp01(1.0 - d * 1.15)) N++;
    }
  }
  if (!PORTRAIT) N = Math.max(10, Math.round(N * 1.5));   // landscape has a wide open area: fill it a little more
  // The open area's centre (in landscape nudged toward the middle of the card), and a lattice laid so one cell sits right on it.
  const cx = PORTRAIT ? (IN.x0 + IN.x1) / 2 : (TEXT_X + GAP + IN.x1) / 2 - CELL * 0.5;
  const cy = PORTRAIT ? (50 + GAP + IN.y1) / 2 : (IN.y0 + IN.y1) / 2;
  const lattice = (ox, oy) => {
    const out = [];
    for (let c = -12; c <= 12; c++) for (let r = -12; r <= 12; r++) {
      const x = cx + ox + c * dx, y = cy + oy + (c & 1 ? CELL_H : 0) + r * dy;
      if (clearOf(x, y)) out.push({ x, y, d: Math.hypot((x - cx) * (PORTRAIT ? 1 : 0.78), (y - cy) * 1.05) + hash(c + 40, r + 9) * 0.6 });   // wider than tall in landscape
    }
    return out.sort((a, b) => a.d - b.d).slice(0, N);   // the N cells nearest the centre: one compact comb
  };
  let pick = lattice(0, 0);
  // If the cube or a margin pushed the comb off-centre, slide the whole lattice back toward the middle.
  for (let k = 0; k < 4 && pick.length; k++) {
    const mx = pick.reduce((s, p) => s + p.x, 0) / pick.length - cx, my = pick.reduce((s, p) => s + p.y, 0) / pick.length - cy;
    if (Math.hypot(mx, my) < 0.4) break;
    const moved = lattice(-mx * 0.8, -my * 0.8);
    if (moved.length === N) pick = moved; else break;
  }
  const far = Math.max(...pick.map(p => Math.hypot(p.x - cx, p.y - cy)), 1);
  COMB.cx = cx; COMB.cy = cy; COMB.r = far;
  for (const p of pick) {
    const r = Math.hypot(p.x - cx, p.y - cy) / far;
    CELLS.push({ x: p.x, y: p.y, a: 0.5 + 0.5 * (1 - r), t: r * 1.0 + hash(p.x, p.y) * 0.2 });   // brighter at the heart, revealed from the centre out
  }
  // one foil cell, just off the centre
  let best = null;
  for (const cell of CELLS) { const s = Math.hypot(cell.x - (cx + CELL * 1.2), cell.y - (cy - CELL_H)); if (!best || s < best.s) best = { cell, s }; }
  if (best) best.cell.foil = true;
}

// One spotlight: a beam from beyond the top-right corner down to a pool of light on the comb.
const SPOT = (() => {
  const sx = CW + 6, sy = -8, tx = COMB.cx + CELL * 0.6, ty = COMB.cy - CELL * 0.4;
  return { sx, sy, tx, ty, pool: COMB.r + CELL * 0.9 }
})();
function beamPath(g, k, spread) {   // the beam as a soft-edged wedge, in canvas units of k px per mm
  const { sx, sy, tx, ty, pool } = SPOT, ang = Math.atan2(ty - sy, tx - sx), nx = -Math.sin(ang), ny = Math.cos(ang), w0 = 2.5, w1 = pool * spread;
  g.beginPath();
  g.moveTo((sx + nx * w0) * k, (sy + ny * w0) * k); g.lineTo((tx + nx * w1) * k, (ty + ny * w1) * k);
  g.lineTo((tx - nx * w1) * k, (ty - ny * w1) * k); g.lineTo((sx - nx * w0) * k, (sy - ny * w0) * k); g.closePath();
}
function lightBeam(g, k, a) {   // the beam brightening as it nears the comb, and the pool where it lands
  const { sx, sy, tx, ty, pool } = SPOT
  const along = g.createLinearGradient(sx * k, sy * k, tx * k, ty * k)
  along.addColorStop(0, `rgba(${TH.art.beamRGB},0)`); along.addColorStop(0.62, `rgba(${TH.art.beamRGB},0)`); along.addColorStop(1, `rgba(${TH.art.beamRGB},${a})`);
  beamPath(g, k, 0.95); g.fillStyle = along; g.fill();
  const p = g.createRadialGradient(tx * k, ty * k, 0, tx * k, ty * k, pool * 1.15 * k);
  p.addColorStop(0, `rgba(${TH.art.poolRGB},${a * 1.4})`); p.addColorStop(0.6, `rgba(${TH.art.poolRGB},${a * 0.5})`); p.addColorStop(1, `rgba(${TH.art.poolRGB},0)`);
  g.fillStyle = p; g.fillRect(0, 0, CW * k, CH * k);
}

const APX = 16;
// THE MIDDLE PICTURE. A card may carry a picture of its own for the open area (opts.art — an image the
// hive's AI made, say). It fills the box the comb occupies — so it is clear of the type, the icons and the
// cube and inside the borders by construction — feathered at its edges so it dissolves into the metal.
const ART_IMG = opts.art || null;
const ART_BOX = (() => {   // mm
  if (!CELLS.length) return null;
  const pad = CELL * 0.2, xs = CELLS.map(c => c.x), ys = CELLS.map(c => c.y);
  return { x0: Math.min(...xs) - CELL - pad, y0: Math.min(...ys) - CELL_H - pad, x1: Math.max(...xs) + CELL + pad, y1: Math.max(...ys) + CELL_H + pad };
})();
let artLayerCanvas = null;
function artLayer() {
  if (artLayerCanvas) return artLayerCanvas;
  const c = document.createElement('canvas'); c.width = Math.round(CW * APX); c.height = Math.round(CH * APX);
  const g = c.getContext('2d'), P = APX, b = ART_BOX, bw = (b.x1 - b.x0) * P, bh = (b.y1 - b.y0) * P;
  const iw = ART_IMG.width || ART_IMG.naturalWidth, ih = ART_IMG.height || ART_IMG.naturalHeight, s = Math.max(bw / iw, bh / ih);
  g.drawImage(ART_IMG, b.x0 * P + (bw - iw * s) / 2, b.y0 * P + (bh - ih * s) / 2, iw * s, ih * s);   // cover the box
  const feather = Math.min(bw, bh) * 0.12;
  g.globalCompositeOperation = 'destination-in';   // keep only the box, softened at its edges
  g.filter = `blur(${Math.round(feather / 2)}px)`; g.fillStyle = '#000';
  roundedRectPath(g, b.x0 * P + feather / 2, b.y0 * P + feather / 2, bw - feather, bh - feather, 2.4 * P); g.fill();
  g.filter = 'none'; g.globalCompositeOperation = 'destination-out';   // and never over the type, the icons or the cube
  for (const [x0, y0, x1, y1] of CLEAR) g.fillRect((x0 - GAP / 2) * P, (y0 - GAP / 2) * P, (x1 - x0 + GAP) * P, (y1 - y0 + GAP) * P);
  if (opts.pbs) {   // around the cube the picture fades away rather than being cut
    const r = (CELL + 6) * P, fade = g.createRadialGradient(pbsX * P, pbsY * P, r * 0.55, pbsX * P, pbsY * P, r * 1.25);
    fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = fade; g.fillRect(0, 0, c.width, c.height);
  }
  return artLayerCanvas = c;
}
// THE CONCEPTS: what the open area holds. The comb is one concept; a template names another in its theme
// (`concept`), and the colours, metal and light stay the theme's, so every concept wears every colourway
// (jwize, 2026-10-14: "we need other concepts not just the hexagons").
//   comb      the honeycomb (a card's own picture takes the comb's box, as before)
//   photo     a picture across the whole open side, feathered into the type — the card's own, else a stand-in portrait
//   type      nothing but the light: the type is the card
//   contour   contour lines from a field seeded by the card's name, so every card's lines are its own
//   monogram  the initials, cut into the metal
const CONCEPTS = ['comb', 'photo', 'type', 'contour', 'monogram'];
const CONCEPT = CONCEPTS.includes(opts.theme && opts.theme.concept) ? opts.theme.concept : 'comb';
const OPEN = PORTRAIT ? { x0: IN.x0, y0: 50 + GAP, x1: IN.x1, y1: IN.y1 } : { x0: TEXT_X + GAP, y0: IN.y0, x1: IN.x1, y1: IN.y1 };   // mm
function openLayer(paint, edge) {   // a card-sized canvas painted inside OPEN, softened at its edges, kept off the type, the list icon and the cube
  const c = document.createElement('canvas'); c.width = Math.round(CW * APX); c.height = Math.round(CH * APX);
  const g = c.getContext('2d'), P = APX, b = OPEN, bw = (b.x1 - b.x0) * P, bh = (b.y1 - b.y0) * P;
  paint(g, P, b, bw, bh);
  const feather = Math.min(bw, bh) * (edge || 0.1);
  g.globalCompositeOperation = 'destination-in';
  g.filter = `blur(${Math.round(feather / 2)}px)`; g.fillStyle = '#000';
  roundedRectPath(g, b.x0 * P + feather / 2, b.y0 * P + feather / 2, bw - feather, bh - feather, 2.4 * P); g.fill();
  g.globalCompositeOperation = 'destination-out';   // off the type and the list icon, with a soft edge, never a notch
  g.filter = `blur(${Math.round(GAP * P / 2)}px)`;
  for (const [x0, y0, x1, y1] of CLEAR) g.fillRect((x0 - GAP / 2) * P, (y0 - GAP / 2) * P, (x1 - x0 + GAP) * P, (y1 - y0 + GAP) * P);
  g.filter = 'none';
  if (opts.pbs) {
    const r = (CELL + 6) * P, fade = g.createRadialGradient(pbsX * P, pbsY * P, r * 0.55, pbsX * P, pbsY * P, r * 1.25);
    fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = fade; g.fillRect(0, 0, c.width, c.height);
  }
  return c;
}
const nameOf = () => String((CONTENT && CONTENT.name) || '');
const seedOf = s => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };
const photoLayer = () => openLayer((g, P, b, bw, bh) => {
  if (ART_IMG) {
    const iw = ART_IMG.width || ART_IMG.naturalWidth, ih = ART_IMG.height || ART_IMG.naturalHeight, s = Math.max(bw / iw, bh / ih);
    g.drawImage(ART_IMG, b.x0 * P + (bw - iw * s) / 2, b.y0 * P + (bh - ih * s) / 2, iw * s, ih * s);
  } else {   // the stand-in: a lit backdrop and a head and shoulders, in the theme's own light, until a picture is added
    const cx = b.x0 * P + bw / 2, cy = b.y0 * P + bh / 2, u = Math.min(bw, bh);
    const back = g.createRadialGradient(cx, cy - u * 0.1, 0, cx, cy, u * 0.75);
    back.addColorStop(0, `rgba(${TH.art.warmRGB},0.32)`); back.addColorStop(1, `rgba(${TH.art.cellRGB},0.06)`);
    g.fillStyle = back; g.fillRect(b.x0 * P, b.y0 * P, bw, bh);
    g.fillStyle = `rgba(${TH.art.cellRGB},0.34)`;
    g.beginPath(); g.arc(cx, cy - u * 0.12, u * 0.17, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(cx, cy + u * 0.36, u * 0.33, u * 0.24, 0, Math.PI, 0); g.fill();
  }
  // the picture dissolves toward the type: transparent on the type's side, full a third of the way in
  g.globalCompositeOperation = 'destination-in';
  const toward = PORTRAIT ? g.createLinearGradient(0, b.y0 * P, 0, b.y0 * P + bh * 0.35) : g.createLinearGradient(b.x0 * P, 0, b.x0 * P + bw * 0.35, 0);
  toward.addColorStop(0, 'rgba(0,0,0,0)'); toward.addColorStop(1, 'rgba(0,0,0,1)');
  g.fillStyle = toward; g.fillRect(0, 0, g.canvas.width, g.canvas.height);
  g.globalCompositeOperation = 'source-over';
}, 0.06);
const contourLayer = () => openLayer((g, P, b) => {
  // a smooth field: a few soft hills and hollows placed by the name's seed, plus a long swell
  const s0 = seedOf(nameOf() || 'card'), hills = [];
  for (let i = 0; i < 6; i++) hills.push({ x: b.x0 + hash(s0 * 97 + i, 3.1) * (b.x1 - b.x0), y: b.y0 + hash(s0 * 53 + i, 7.7) * (b.y1 - b.y0), r: 6 + hash(i, s0 * 31) * 12, w: (i & 1 ? -0.7 : 1) * (0.6 + hash(s0 * 11, i) * 0.6) });
  const a = hash(s0 * 7, 1.3) * Math.PI;
  const f = (x, y) => hills.reduce((v, h) => v + h.w * Math.exp(-((x - h.x) ** 2 + (y - h.y) ** 2) / (2 * h.r * h.r)), 0) + 0.25 * Math.sin((x * Math.cos(a) + y * Math.sin(a)) * 0.12);
  const step = 0.8, nx = Math.ceil((b.x1 - b.x0) / step) + 1, ny = Math.ceil((b.y1 - b.y0) / step) + 1, v = new Float32Array(nx * ny);
  let lo = Infinity, hi = -Infinity;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const z = f(b.x0 + i * step, b.y0 + j * step); v[j * nx + i] = z; lo = Math.min(lo, z); hi = Math.max(hi, z); }
  const walls = g.createLinearGradient(b.x1 * P, 0, b.x0 * P, 0);
  walls.addColorStop(0, TH.art.walls[0]); walls.addColorStop(0.5, TH.art.walls[1]); walls.addColorStop(1, TH.art.walls[2]);
  g.strokeStyle = walls; g.lineCap = 'round';
  const levels = 14;
  for (let L = 1; L < levels; L++) {   // marching squares, one level at a time; every fourth line a little heavier
    const t = lo + (hi - lo) * L / levels;
    g.lineWidth = (L % 4 ? 0.12 : 0.22) * P; g.globalAlpha = L % 4 ? 0.55 : 0.85;
    g.beginPath();
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const p = [v[j * nx + i], v[j * nx + i + 1], v[(j + 1) * nx + i + 1], v[(j + 1) * nx + i]];
      const corners = [[0, 0], [1, 0], [1, 1], [0, 1]], pts = [];
      for (let e = 0; e < 4; e++) {
        const z0 = p[e], z1 = p[(e + 1) % 4];
        if ((z0 < t) === (z1 < t)) continue;
        const k = (t - z0) / (z1 - z0), [ax, ay] = corners[e], [bx, by] = corners[(e + 1) % 4];
        pts.push([(b.x0 + (i + ax + (bx - ax) * k) * step) * P, (b.y0 + (j + ay + (by - ay) * k) * step) * P]);
      }
      for (let q = 0; q + 1 < pts.length; q += 2) { g.moveTo(pts[q][0], pts[q][1]); g.lineTo(pts[q + 1][0], pts[q + 1][1]); }
    }
    g.stroke();
  }
  g.globalAlpha = 1;
}, 0.14);
const monogramLayer = () => openLayer((g, P, b, bw, bh) => {
  const words = nameOf().trim().split(/\s+/).filter(Boolean);
  const initials = (words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] || '?').slice(0, 2)).toUpperCase();
  const cx = b.x0 * P + bw / 2, cy = b.y0 * P + bh / 2, size = Math.min(bw / (initials.length * 0.86), bh * 0.66);
  g.font = `600 ${Math.round(size)}px Georgia, "Times New Roman", serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillText(initials, cx + 0.45 * P, cy + 0.55 * P);   // the cut: its shadow side
  const foil = g.createLinearGradient(cx - size / 2, cy - size / 2, cx + size / 2, cy + size / 2);
  foil.addColorStop(0, TH.art.foil[0]); foil.addColorStop(0.35, TH.art.foil[1]); foil.addColorStop(0.7, TH.art.foil[2]); foil.addColorStop(1, TH.art.foil[3]);
  g.fillStyle = foil; g.fillText(initials, cx, cy);
  g.lineWidth = 0.12 * P; g.strokeStyle = `rgba(${TH.art.glintRGB},0.45)`; g.strokeText(initials, cx - 0.12 * P, cy - 0.12 * P);   // its lit edge
}, 0.04);
const conceptLayers = { photo: photoLayer, contour: contourLayer, monogram: monogramLayer };
let conceptCanvas = null, conceptKey = '';
function conceptLayer() {   // drawn once per name (the contour lines and the initials follow the name being typed)
  const key = CONCEPT + '|' + nameOf() + '|' + !!ART_IMG;
  if (conceptCanvas && key === conceptKey) return conceptCanvas;
  conceptKey = key;
  return conceptCanvas = conceptLayers[CONCEPT] ? conceptLayers[CONCEPT]() : null;
}
let softLightCanvas = null;
function softLight() {   // the spotlight, rendered once and blurred so it has no edges
  if (softLightCanvas) return softLightCanvas;
  const c = document.createElement('canvas'); c.width = Math.round(CW * APX); c.height = Math.round(CH * APX);
  const g = c.getContext('2d'); g.filter = `blur(${Math.round(2.4 * APX)}px)`; g.globalCompositeOperation = 'lighter';
  lightBeam(g, APX, 0.075);
  return softLightCanvas = c;
}   // px per mm — the art is soft light and shade, so it needs less than the print
const artCanvas = document.createElement('canvas');
artCanvas.width = Math.round(CW * APX); artCanvas.height = Math.round(CH * APX);
const ag = artCanvas.getContext('2d'), artTex = mkTex(artCanvas);
const cellPath = (g, x, y, r) => { g.beginPath(); hexPts(r, true).forEach(([px, py], j) => j ? g.lineTo(x + px, y + py) : g.moveTo(x + px, y + py)); g.closePath(); };
function roundedRectPath(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
// reveal: 0–1, the cells appearing from the edge inward; sweep: a glint crossing the walls (−9 = none)
function drawHexArt(reveal, sweep) {
  const g = ag, P = APX, cw = artCanvas.width, ch = artCanvas.height;
  g.clearRect(0, 0, cw, ch);
  g.save();
  roundedRectPath(g, 0.4 * P, 0.4 * P, cw - 0.8 * P, ch - 0.8 * P, (CR * 1000 - 0.3) * P); g.clip();   // keep to the card's shape
  // a faint warmth along the edge the honeycomb grows from
  const wx = (PORTRAIT ? (IN.x0 + IN.x1) / 2 : (TEXT_X + GAP + IN.x1) / 2 - CELL * 0.5) * P, wy = (PORTRAIT ? (50 + GAP + IN.y1) / 2 : (IN.y0 + IN.y1) / 2) * P, warm = g.createRadialGradient(wx, wy, 0, wx, wy, CS * 0.75 * P);
  warm.addColorStop(0, `rgba(${TH.art.warmRGB},${0.08 * reveal})`); warm.addColorStop(1, `rgba(${TH.art.warmRGB},0)`);
  g.fillStyle = warm; g.fillRect(0, 0, cw, ch);
  const walls = g.createLinearGradient(cw, 0, cw * 0.35, 0);   // bright at the edge, muted toward the middle
  walls.addColorStop(0, TH.art.walls[0]); walls.addColorStop(0.45, TH.art.walls[1]); walls.addColorStop(1, TH.art.walls[2]);
  g.lineJoin = 'round';
  const shown = [];
  if (CONCEPT !== 'comb') {   // another concept holds the open area, fading in as the comb would grow
    const k = outCubic(clamp01((reveal * 1.45 - 0.05) * 1.6)), layer = conceptLayer();
    if (k > 0 && layer) { g.globalAlpha = k; g.drawImage(layer, 0, 0); g.globalAlpha = 1; }
  }
  else if (ART_IMG && ART_BOX) {   // a picture of the card's own takes the comb's place, fading in as the comb would grow
    const k = outCubic(clamp01((reveal * 1.45 - 0.05) * 1.6));
    if (k > 0) { g.globalAlpha = k; g.drawImage(artLayer(), 0, 0); g.globalAlpha = 1; }
  }
  else for (const cell of CELLS) {
    const p = clamp01((reveal * 1.45 - cell.t) * 4); if (p <= 0) continue;
    const a = cell.a * 0.82 * outCubic(p), r = CELL * GUTTER * (0.94 + 0.06 * outCubic(p)), X = cell.x * P, Y = cell.y * P, R = r * P;
    shown.push([X, Y, R, a]);
    g.globalAlpha = a;
    if (cell.foil) {   // gold foil: a metallic sweep across the face, a bright upper edge
      const f = g.createLinearGradient(X - R, Y - R, X + R, Y + R);
      f.addColorStop(0, TH.art.foil[0]); f.addColorStop(0.35, TH.art.foil[1]); f.addColorStop(0.7, TH.art.foil[2]); f.addColorStop(1, TH.art.foil[3]);
      cellPath(g, X, Y, R - 0.25 * P); g.fillStyle = f; g.fill();
    } else {           // the open cell: dark at its heart, a little gold where it meets its walls
      const f = g.createRadialGradient(X, Y, R * 0.3, X, Y, R);
      f.addColorStop(0, `rgba(${TH.art.cellRGB},0)`); f.addColorStop(1, `rgba(${TH.art.cellRGB},0.12)`);
      cellPath(g, X, Y, R); g.fillStyle = f; g.fill();
    }
    cellPath(g, X, Y, R); g.lineWidth = 0.22 * P; g.strokeStyle = walls; g.stroke();
  }
  g.globalAlpha = 1;
  // shade: the comb sinks into shadow away from the pool of light
  g.save(); g.globalCompositeOperation = 'source-atop';
  const sh = g.createRadialGradient(SPOT.tx * P, SPOT.ty * P, SPOT.pool * 0.35 * P, SPOT.tx * P, SPOT.ty * P, SPOT.pool * 1.6 * P);
  sh.addColorStop(0, 'rgba(0,0,0,0.05)'); sh.addColorStop(0.55, 'rgba(0,0,0,0.45)'); sh.addColorStop(1, 'rgba(0,0,0,0.72)');
  g.fillStyle = sh; g.fillRect(0, 0, cw, ch); g.restore();
  // the spotlight itself, falling across it
  g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = reveal; g.drawImage(softLight(), 0, 0); g.restore();
  if (sweep > -1) {   // now and then a glint runs across the walls
    const gl = g.createLinearGradient(cw, 0, 0, ch);
    for (const [o, al] of [[sweep - 0.08, 0], [sweep, 0.85], [sweep + 0.08, 0]]) if (o >= 0 && o <= 1) gl.addColorStop(o, `rgba(${TH.art.glintRGB},${al})`);
    for (const [X, Y, R, a] of shown) { cellPath(g, X, Y, R); g.globalAlpha = a; g.lineWidth = 0.26 * P; g.strokeStyle = gl; g.stroke(); }
  }
  // a pane of smoked glass behind the type: dark grey, seen through, so the text reads over the chrome and the light
  {
    // mm — the name, roles and contact lines; it hugs the type, with as much room under the last line as above the first,
    // and never crosses the border or runs into the microprint
    const inkBottom = PORTRAIT ? 44.8 : 42.4;                                    // the underline of the last contact line
    //<edit>
    const laid = layoutPane();
    //</edit>
    const [x0, y0, x1, y1] = laid || [5.0, 6.0, Math.min((typeReach || TEXT_X) + 1.5, CW - 5.0), Math.min(inkBottom + 3.3, CH - 5.65)];
    g.save(); roundedRectPath(g, x0 * P, y0 * P, (x1 - x0) * P, (y1 - y0) * P, 0.4 * P);   // a 3 px corner
    const glass = g.createLinearGradient(x0 * P, y0 * P, x1 * P, y1 * P);
    glass.addColorStop(0, TH.glass[0]); glass.addColorStop(1, TH.glass[1]);   // lifts the chrome a little, not a slab
    g.fillStyle = glass; g.fill();
    g.lineWidth = 0.12 * P; g.strokeStyle = TH.glass[2]; g.stroke();   // a faint edge, like the lip of the glass
    g.restore();
  }
  g.restore();
  // the hairline border, corner studs and microprint sit above the honeycomb
  g.save(); g.scale(APX / PX, APX / PX); frame(g, cw * PX / APX, ch * PX / APX, MICRO); g.restore();
  artTex.needsUpdate = true;
}
const artMat = std('hex_art_mat', { color: 0xffffff, map: artTex, emissive: 0xffffff, emissiveMap: artTex, emissiveIntensity: 0.6, roughness: 0.4, metalness: 0.3, transparent: true, depthWrite: false });
const artPlane = new THREE.Mesh(new THREE.PlaneGeometry(W, H), artMat); artPlane.name = 'hex_art';
artPlane.position.z = T / 2 + 0.00003; card.add(artPlane);   // over the face, under the gold outline and the type
let growStart = -1e9, lastDraw = 0, lastKey = '';
function updateArt(now) {
  const e = (now - growStart) / 1000 * PACE, reveal = clamp01((e - 3.0) / 2.8);
  const phase = (now / 1000) % 8, sweep = reveal >= 1 && phase < 2.2 ? phase / 2.2 * 1.3 - 0.15 : -9;   // every 8 s a glint crosses
  const key = reveal.toFixed(3) + '|' + (sweep > -9 ? sweep.toFixed(3) : 'rest');
  if (key === lastKey || now - lastDraw < 33) return;
  lastKey = key; lastDraw = now; drawHexArt(reveal, sweep);
}
drawHexArt(1, -9);


// sparse keyframe tracks: hold `from` until t0, ease to `to` by t1, hold
function sparseTrack(obj, prop, from, to, t0, t1, ease) {
  const times = [0, t0], vals = [...from, ...from], N = 12;
  for (let i = 1; i <= N; i++) { const u = i / N, e = ease(u); times.push(t0 + (t1 - t0) * u); for (let k = 0; k < from.length; k++) vals.push(lerp(from[k], to[k], e)); }
  if (t1 < DUR - 1e-3) { times.push(DUR); vals.push(...to); }
  return new THREE.VectorKeyframeTrack(obj.name + '.' + prop, times, vals);
}
const scaleTrack = (o, a, b, t0, t1, e) => sparseTrack(o, 'scale', a, b, t0, t1, e);
const posTrack = (o, a, b, t0, t1, e) => sparseTrack(o, 'position', a, b, t0, t1, e);

// text — each block its own plane so it can rise + fade on its own beat
function inkReach(g, w, h) {   // px — the rightmost column with any ink
  const d = g.getImageData(0, 0, w, h).data;
  for (let x = w - 1; x >= 0; x--) for (let y = 0; y < h; y++) if (d[(y * w + x) * 4 + 3]) return x + 1;
  return 0;
}
//<edit>
// IN-PLACE EDITING. Each block of type (name, roles, contact) sits in a holder: moving, sizing and aligning a
// block act on its holder, so the entrance's own tracks on the type are untouched. With no layout every holder
// is the identity and every line starts at the left: the card as it was made.
var PLANES;   // hoisted: the glass is first drawn before the type's planes exist (a laid-out card then hugs them on its next draw)
PLANES = {}; const BLOCK_OF = { text_name: 'name', text_roles: 'roles', text_contact: 'contact' };
let editing = false;
const ghostA = (block, i) => { const G = CONTENT.ghost; return G && (block === 'name' ? G.name : (G[block] || []).includes(i)) ? 0.34 : 1; };
const rawLay = block => { const l = (CONTENT.layout || {})[block] || {}; return { dx: Math.max(-60, Math.min(60, +l.dx || 0)), dy: Math.max(-90, Math.min(90, +l.dy || 0)), s: Math.min(1.6, Math.max(0.6, +l.s || 1)), a: l.a === 'center' || l.a === 'right' ? l.a : 'left' }; };
// Centre and right are measured in the card's own column: a type plane is wider than an upright card.
const COL = Math.min(46, CW - 13), colOf = P => Math.min(P.box[2], COL);
const alignX = (block, cw, w) => { const a = rawLay(block).a, c = Math.min(cw, COL * PX); return a === 'center' ? Math.max(0, (c - w) / 2) : a === 'right' ? Math.max(0, c - w) : 0; };
const measureCtx = document.createElement('canvas').getContext('2d');
const measureMM = (f, text, spacing) => { measureCtx.font = f; if ('letterSpacing' in measureCtx) measureCtx.letterSpacing = spacing || '0px'; return measureCtx.measureText(text || '').width / PX; };
const LINES = {   // each block's lines as drawn: [width mm, top px, height px] in its plane
  name: () => [[measureMM(font(500, 118), CONTENT.name, '-2.5px'), 38, 140]],
  roles: () => CONTENT.roles.map((t, i) => [measureMM(font(500, 56), t), 60 + i * 80 - 50, 70]),
  contact: () => CONTENT.contact.slice(0, 3).map((t, i) => [measureMM(font(400, 46), t), LINE0 + i * LINE - 40, 54]),
};
function lay(block) {   // a moved block stays on the card it is drawn on, whatever shape that card has (a layout made upright, seen wide)
  const L = rawLay(block), P = PLANES && PLANES['text_' + block];
  if ((!L.dx && !L.dy) || !P) return L;
  const lines = LINES[block](); if (!lines.length) return L;
  const [xm, ym] = P.box, c = colOf(P), ax = L.a === 'center' ? xm + c / 2 : L.a === 'right' ? xm + c : xm;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [w, top, h] of lines) {
    const x = xm + (L.a === 'center' ? Math.max(0, (c - w) / 2) : L.a === 'right' ? Math.max(0, c - w) : 0), y = ym + top / PX;
    x0 = Math.min(x0, ax + (x - ax) * L.s); x1 = Math.max(x1, ax + (x + w - ax) * L.s); y0 = Math.min(y0, ym + (y - ym) * L.s); y1 = Math.max(y1, ym + (y + h / PX - ym) * L.s);
  }
  const hold = (v, lo, hi) => Math.max(Math.min(lo, 0), Math.min(Math.max(hi, 0), v));   // never further out than it was made; unmoved stays put
  return { ...L, dx: hold(L.dx, IN.x0 - x0, IN.x1 - x1), dy: hold(L.dy, IN.y0 - y0, IN.y1 - y1) };
}
function blockRects() {   // mm from the card's top-left: each block and each of its lines, as drawn (moved, sized, aligned)
  const out = {};
  const place = (block, P, x, y) => { const L = lay(block), [xm, ym] = P.box, c = colOf(P), ax = L.a === 'center' ? xm + c / 2 : L.a === 'right' ? xm + c : xm; return [ax + (x - ax) * L.s + L.dx, ym + (y - ym) * L.s + L.dy]; };
  const line = (block, P, wmm, topPx, hPx) => { const L = lay(block), [xm, ym] = P.box, c = colOf(P), x = xm + (L.a === 'center' ? Math.max(0, (c - wmm) / 2) : L.a === 'right' ? Math.max(0, c - wmm) : 0), y = ym + topPx / PX;
    const [x0, y0] = place(block, P, x, y), [x1, y1] = place(block, P, x + Math.max(wmm, 4), y + hPx / PX); return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; };
  for (const block of ['name', 'roles', 'contact']) { const P = PLANES['text_' + block]; if (P) out[block] = { lines: LINES[block]().map(([w, top, h]) => line(block, P, w, top, h)) }; }
  for (const [k, b] of Object.entries(out)) {
    if (!b.lines.length) { const P = PLANES['text_' + k], [x0, y0] = place(k, P, P.box[0], P.box[1]), [x1, y1] = place(k, P, P.box[0] + P.box[2], P.box[1] + P.box[3]); Object.assign(b, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }); continue; }
    const xs = b.lines.flatMap(l => [l.x, l.x + l.w]), ys = b.lines.flatMap(l => [l.y, l.y + l.h]);
    Object.assign(b, { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) });
  }
  return out;
}
function layoutPane() {   // a laid-out card: the glass hugs wherever the type now is, inside the borders
  if (!CONTENT.layout || !PLANES || !PLANES.text_contact) return null;
  const r = Object.values(blockRects()), pad = 1.5;
  return [Math.max(5.0, Math.min(...r.map(b => b.x)) - pad), Math.max(6.0, Math.min(...r.map(b => b.y)) - pad),
    Math.min(CW - 5.0, Math.max(...r.map(b => b.x + b.w)) + pad), Math.min(CH - 5.65, Math.max(...r.map(b => b.y + b.h)) + pad + 1.6)];
}
function applyLayout() {
  for (const [name, P] of Object.entries(PLANES)) {
    const L = lay(BLOCK_OF[name]), [xm, ym] = P.box, c = colOf(P), ax = L.a === 'center' ? xm + c / 2 : L.a === 'right' ? xm + c : xm;
    const Ax = -W / 2 + ax / 1000, Ay = H / 2 - ym / 1000;
    P.holder.scale.set(L.s, L.s, 1);
    P.holder.position.set((1 - L.s) * Ax + L.dx / 1000, (1 - L.s) * Ay - L.dy / 1000, 0);
  }
  const L = lay('name'), [xm] = PLANES.text_name.box, c = colOf(PLANES.text_name);
  rule.position.x = -W / 2 + (xm + (L.a === 'center' ? (c - 22) / 2 : L.a === 'right' ? c - 22 : 0)) / 1000;
}
function setContent(next) {   // new words, alignment, size or place: drawn again where they are, nothing rebuilt
  CONTENT = next; MICRO = [CONTENT.name, 'Hypercomb'].filter(Boolean).join(' \u2022 ').toUpperCase();
  typeReach = 0;
  for (const P of Object.values(PLANES)) {
    P.g.clearRect(0, 0, P.cw, P.ch); P.g.save(); P.draw(P.g, P.cw, P.ch); P.g.restore();
    typeReach = Math.max(typeReach, P.box[0] + inkReach(P.g, P.cw, P.ch) / PX); P.tex.needsUpdate = true;
  }
  applyLayout(); lastKey = ''; drawHexArt(1, -9);
}
function setEditing(on) {   // editing holds the card flat, face up and still, so the page can lay its handles over the type
  editing = !!on;
  if (editing) { if (!done) finish(); showSide('front'); drag = null; spin.dragging = false; controls.enabled = false; canvasEl.style.cursor = ''; }
  else if (done && card.visible) controls.enabled = true;
}
//</edit>
function textPlane(name, box, t0, t1, draw) {
  const [xm, ym, wm, hm] = box, cw = Math.round(wm * PX), ch = Math.round(hm * PX);
  const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const g = c.getContext('2d'); g.textBaseline = 'alphabetic'; g.textAlign = 'left'; draw(g, cw, ch);
  typeReach = Math.max(typeReach, xm + inkReach(g, cw, ch) / PX);
  const tex = mkTex(c);
  const mat = std(name + '_mat', { color: 0xffffff, map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.5, roughness: 0.7, metalness: 0, transparent: true, opacity: 0, depthWrite: false });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(wm / 1000, hm / 1000), mat); m.name = name;
  const cx = -W / 2 + (xm + wm / 2) / 1000, cy = H / 2 - (ym + hm / 2) / 1000, z = ZF + 0.00002;
  m.position.set(cx, cy, z);
  //<edit>
  const holder = new THREE.Group(); holder.name = name + '_holder'; holder.add(m); card.add(holder);
  PLANES[name] = { c, g, cw, ch, draw, tex, holder, box };
  //</edit>
  reveals.push(() => posTrack(m, [cx, cy - 0.0015, z], [cx, cy, z], t0, t1, outCubic));
  textMats.push({ mat, t0, t1 });
}
textPlane('text_name', [6.5, 6.5, 46, 8], 3.7, 4.4, (g, cw) => { g.font = font(500, 118); g.fillStyle = TH.ink.name; if ('letterSpacing' in g) g.letterSpacing = '-2.5px'; g.globalAlpha = ghostA('name', 0); g.fillText(CONTENT.name, alignX('name', cw, g.measureText(CONTENT.name).width), 150); });
textPlane('text_roles', [6.5, 17.2, 46, 14.6], 4.1, 4.8, (g, cw) => { g.font = font(500, 56); const cols = TH.ink.roles; CONTENT.roles.forEach((s, i) => { g.fillStyle = cols[i] || cols[2]; g.globalAlpha = ghostA('roles', i); g.fillText(s, alignX('roles', cw, g.measureText(s).width), 60 + i * 80); }); });
const LINE0 = 48, LINE = 58, contactWidths = [], contactStarts = [];
textPlane('text_contact', [6.5, PORTRAIT ? 37.6 : 35.2, 46, 7.6], 4.4, 5.1, (g, cw) => {   // higher in landscape, clear of the microprint
  g.font = font(400, 46);
  CONTENT.contact.slice(0, 3).forEach((s, i) => {
    const linked = !!(CONTENT.links && CONTENT.links[i]);
    g.fillStyle = linked ? TH.ink.link : TH.ink.plain; g.globalAlpha = ghostA('contact', i);
    contactWidths[i] = g.measureText(s).width; contactStarts[i] = alignX('contact', cw, contactWidths[i]); g.fillText(s, contactStarts[i], LINE0 + i * LINE);
    if (linked) { if (TH.ink.linkLine) g.fillStyle = TH.ink.linkLine; g.fillRect(contactStarts[i], LINE0 + i * LINE + 7, contactWidths[i], 2); }
  });
});

// accent rule under the name — draws left → right
const RULE_MAT = /^#?[0-9a-f]{6}$/i.test(TH.rule) ? (() => { const m = M.glow.clone(), c = parseInt(TH.rule.replace('#', ''), 16); m.color.setHex(c); m.emissive.setHex(c); m.name = 'rule_mat'; return m; })() : M.glow;
const rule = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.00022, 0.00012).translate(0.011, 0, 0.00006), RULE_MAT);
rule.name = 'rule'; rule.position.set(-W / 2 + 0.0065, H / 2 - 0.0155, ZF); PLANES.text_name.holder.add(rule);
//<edit>
applyLayout();
//</edit>
reveals.push(() => scaleTrack(rule, [0.001, 1, 1], [1, 1, 1], 3.95, 4.55, inOutCubic));

// PBS mark — isometric cube, red faces, violet halo
const pbs = new THREE.Group(); pbs.name = 'pbs_mark'; pbs.position.set(PBS.x, PBS.y, ZF);
if (opts.pbs) {
  card.add(pbs);
  const R = PBS.R, hv = deg => { const a = deg * Math.PI / 180; return [R * Math.cos(a), R * Math.sin(a)]; }, C = [0, 0];
  const f = (name, pts, mat, d) => { const m = new THREE.Mesh(extrude(shapeOf(pts), d), mat); m.name = name; pbs.add(m); };
  f('pbs_top', [C, hv(150), hv(90), hv(30)], M.pbsRed, 0.0003);
  f('pbs_left', [C, hv(150), hv(210), hv(270)], M.pbsRose, 0.0003);
  f('pbs_right', [C, hv(30), hv(330), hv(270)], M.pbsCoral, 0.0003);
  reveals.push(() => scaleTrack(pbs, [0.001, 0.001, 0.001], [1, 1, 1], 4.6, 5.05, x => outBack(x, 1.3)));
  const halo = new THREE.Mesh(extrude(shapeOf(hexPts(R + 0.0013, false), hexPts(R + 0.0008, false)), 0.00025), M.glow);
  halo.name = 'pbs_halo'; halo.position.set(PBS.x, PBS.y, ZF); card.add(halo);
  reveals.push(() => scaleTrack(halo, [0.001, 0.001, 0.001], [1, 1, 1], 4.85, 5.3, x => outBack(x, 1.0)));
}

// back — the original: black metal, the gold outline, a seven-cell honeycomb with a lit centre
const back = new THREE.Group(); back.name = 'card_back_group'; back.rotation.y = Math.PI; card.add(back);
const backPlate = new THREE.Mesh(new THREE.ShapeGeometry(roundedRect(W - 0.0008, H - 0.0008, CR - 0.0003), 8), M.graphite);
backPlate.name = 'card_back'; backPlate.position.z = T / 2 + 0.00002; back.add(backPlate);
goldRim(back, 'card_rim_back');
{
  const bigR = 0.0066, bigP = 0.0075, cellGeo = extrude(shapeOf(hexPts(bigR, false)), 0.0004);
  const cellMat = std('back_cell', { color: TH.back.cell, roughness: 0.3, metalness: 0.7, emissive: TH.back.glow, emissiveIntensity: 1 });   // charcoal metal, visible on the black
  [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]].forEach(([q, r], i) => {
    const m = new THREE.Mesh(cellGeo, i === 0 ? M.rim : cellMat);
    m.name = 'back_cell_' + i; m.position.set(Math.sqrt(3) * bigP * (q + r / 2), 1.5 * bigP * r, ZF); back.add(m);
  });
}
// QR glyph, bottom-right of the back — click it to open the code
const qrIcon = new THREE.Group(); qrIcon.name = 'qr_icon'; qrIcon.position.set(W / 2 - 0.0100, -H / 2 + 0.0100, ZF); back.add(qrIcon);
{
  const rect = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
  const part = (name, sh, x, y, mat = M.rim) => { const m = new THREE.Mesh(extrude(sh, 0.00035), mat); m.name = name; m.position.set(x, y, 0); qrIcon.add(m); };
  [[-0.0022, 0.0022], [0.0022, 0.0022], [-0.0022, -0.0022]].forEach(([x, y], i) => { part('qr_eye_' + i, shapeOf(rect(0.0024, 0.0024), rect(0.0014, 0.0014)), x, y); part('qr_eye_dot_' + i, shapeOf(rect(0.0008, 0.0008)), x, y); });
  [[0.0014, -0.0014], [0.0028, -0.0014], [0.0014, -0.0028], [0.0028, -0.0028]].forEach(([x, y], i) => part('qr_dot_' + i, shapeOf(rect(0.0007, 0.0007)), x, y, i === 3 ? M.slate : M.rim));
}
const qrHit = new THREE.Mesh(new THREE.PlaneGeometry(0.012, 0.012), new THREE.MeshBasicMaterial());
qrHit.name = 'qr_hit'; qrHit.visible = false; qrHit.position.set(qrIcon.position.x, qrIcon.position.y, ZF + 0.0004); back.add(qrHit);
const qrHits = [qrHit];   // every spot a tap opens the code from: the back's glyph, and the front's cube
if (opts.pbs) {
  const pbsHit = new THREE.Mesh(new THREE.PlaneGeometry(0.012, 0.012), new THREE.MeshBasicMaterial());
  pbsHit.name = 'pbs_hit'; pbsHit.visible = false; pbsHit.position.set(PBS.x, PBS.y, ZF + 0.0004); card.add(pbsHit); qrHits.push(pbsHit);
}

// floating hex shards — parallax layers between camera and wall
const field = new THREE.Group(); field.name = 'field'; root.add(field);
[[-0.24, 0.12, -0.14, 0.045, [0.35, -0.5, 0.2], 0, 0], [0.22, -0.10, -0.16, 0.055, [-0.3, 0.45, -0.15], 1, 1],
 [-0.16, -0.15, -0.08, 0.040, [0.5, 0.3, 0.4], 1, 0], [0.17, 0.13, -0.24, 0.050, [-0.2, -0.6, 0.1], 0, 0],
 [-0.33, -0.02, -0.22, 0.060, [0.4, 0.7, -0.3], 1, 0], [0.09, 0.055, -0.26, 0.048, [0.15, -0.35, 0.25], 0, 1],
 [-0.10, -0.085, -0.23, 0.038, [-0.4, 0.25, 0.3], 1, 0], [0.03, -0.075, -0.31, 0.050, [0.2, 0.5, -0.2], 0, 0]].forEach(([x, y, z, r, rot, dark, ring], i) => {
  const g = new THREE.Group(); g.name = 'shard_' + i; g.position.set(x, y, z); g.rotation.set(rot[0], rot[1], rot[2]); field.add(g);
  g.userData.base = { y, rx: rot[0], rz: rot[2] };
  const m = new THREE.Mesh(extrude(shapeOf(hexPts(r)), 0.0015, 0.0008, 3), dark ? M.shardDark : M.shard);
  m.geometry.translate(0, 0, -0.00075); m.name = 'shard_' + i + '_plate'; g.add(m);
  if (ring) { const rg = new THREE.Mesh(extrude(shapeOf(hexPts(r - 0.0025), hexPts(r - 0.0037)), 0.0002), M.ring); rg.name = 'shard_' + i + '_ring'; rg.position.z = 0.00105; g.add(rg); }
});

const MACRO = new THREE.Vector3();   // the cell the intro opens on
// honeycomb wall, far back
const wall = new THREE.Group(); wall.name = 'wall'; wall.position.set(0.02, 0, -0.33); wall.rotation.y = 0.07; root.add(wall);
{
  const Rg = 0.0215, geo = extrude(shapeOf(hexPts(0.0178)), 0.003, 0.0012, 3), plain = [], lit = [];
  for (let q = -17; q <= 17; q++) for (let r = -22; r <= 22; r++) {
    const x = 1.5 * Rg * q, y = Math.sqrt(3) * Rg * (r + q / 2); if (Math.abs(y) > 0.40) continue;
    const vig = (1 - clamp01((Math.abs(x) - 0.30) / 0.28)) * (1 - clamp01((Math.abs(y) - 0.20) / 0.18));
    if (hash(q + 101, r + 57) > 0.82 * vig) continue;
    (hash(q + 33, r + 13) > 0.965 ? lit : plain).push([x, y, (hash(q + 5, r + 77) - 0.5) * 0.006]);
  }
  const mk = (list, mat, name) => { if (!list.length) return; const m = new THREE.Mesh(mergeTranslated(geo, list), mat); m.name = name; wall.add(m); };
  mk(plain, M.wall, 'wall_cells'); mk(lit, M.wallLit, 'wall_cells_lit');
  const near = plain.reduce((b, c) => Math.hypot(c[0] - 0.03, c[1] - 0.02) < Math.hypot(b[0] - 0.03, b[1] - 0.02) ? c : b, plain[0]);
  wall.updateMatrixWorld(true); MACRO.set(near[0], near[1], near[2] + 0.004).applyMatrix4(wall.matrixWorld);
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.1), M.wallPlane); plane.name = 'wall_plane'; plane.position.z = -0.004; wall.add(plane);
}

// shot camera — exported with the GLB so the engine gets the same move
const shotCam = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.02, 20); shotCam.name = 'shot_camera'; root.add(shotCam);

// ---------- motion ----------
const P0 = [-1.9, -0.4, -2.6], P1 = [-0.8, 0.3, -1.15], P2 = [0, 0, 0];      // card path (× DREF)
const C0 = [-0.35, -0.12, 1.8], C1 = [0.5, 0.22, 1.25], C2 = [0, 0, 1];  // camera path (× fit distance)
const T0 = [0.35, 0, -0.6], _mp = new THREE.Vector3(), _mt = new THREE.Vector3(), _mo = new THREE.Vector3(), _ep = new THREE.Vector3(), _eo = new THREE.Vector3();
const _e = new THREE.Euler(), _v = new THREE.Vector3(), _cp = new THREE.Vector3(), _cq = new THREE.Quaternion(), _tf = new THREE.Vector3(), _t0 = new THREE.Vector3();
const bez = (out, a, b, c, s, k) => { const u = 1 - s; out.set((u * u * a[0] + 2 * u * s * b[0] + s * s * c[0]) * k, (u * u * a[1] + 2 * u * s * b[1] + s * s * c[1]) * k, (u * u * a[2] + 2 * u * s * b[2] + s * s * c[2]) * k); };
function fitDistFor(aspect) {
  const tv = Math.tan(THREE.MathUtils.degToRad(FOV) / 2), m = opts.margin || 16;
  const vw = stage.clientWidth || innerWidth, vh = stage.clientHeight || innerHeight;
  const fw = Math.max(0.5, (vw - 2 * m) / vw), fh = Math.max(0.5, (vh - TOP - 2 * m) / vh);
  return T / 2 + Math.max(W / (2 * tv * aspect * fw), H / (2 * tv * fh));
}
function cardPose(t, pos, quat) {
  bez(pos, P0, P1, P2, inOutQuart(span(t, 0.3, 4.2)), DREF);
  const r = 1 - inOutBack(span(t, 1.0, 4.4), 0.6);   // back first, edge-on streak, opens to face us, mild settle
  quat.setFromEuler(_e.set(0.35 * r, -2.3 * r, 0.25 * r, 'YXZ'));
}
function camPose(t, aspect, out) {
  const D = fitDistFor(aspect);
  bez(out.pos, C0, C1, C2, inOutCubic(span(t, 0.15, 5.2)), D);
  cardPose(t, _cp, _cq);
  _tf.set(0, 0, 0); _cp.lerp(_tf, inOutCubic(span(t, 3.0, 5.0)));
  _t0.set(T0[0] * D, T0[1] * D, T0[2] * D);
  out.tgt.copy(_t0).lerp(_cp, smooth(0.4, 2.0, t));
  const roll = -0.06 * (1 - inOutCubic(span(t, 0.8, 4.8)));
  out.up.set(Math.sin(roll), Math.cos(roll), 0);
  const mk = smooth(0, 2.6, t);
  if (mk < 1) { out.pos.lerpVectors(_mp.copy(MACRO).add(_mo.set(-0.02, -0.025, 0.05)), out.pos, mk); out.tgt.lerpVectors(_mt.copy(MACRO), out.tgt, mk); }
}
function bakeClip() {
  const times = [], cp = [], cq = [], kp = [], kq = [];
  const out = { pos: new THREE.Vector3(), tgt: new THREE.Vector3(), up: new THREE.Vector3() };
  for (let i = 0; i <= Math.ceil(DUR * 30); i++) {
    const tt = Math.min(DUR, i / 30); times.push(tt);
    cardPose(tt, _cp, _cq); cp.push(_cp.x, _cp.y, _cp.z); cq.push(_cq.x, _cq.y, _cq.z, _cq.w);
    camPose(tt, 16 / 9, out); shotCam.position.copy(out.pos); shotCam.up.copy(out.up); shotCam.lookAt(out.tgt);
    kp.push(out.pos.x, out.pos.y, out.pos.z); kq.push(shotCam.quaternion.x, shotCam.quaternion.y, shotCam.quaternion.z, shotCam.quaternion.w);
  }
  return new THREE.AnimationClip('open', DUR, [
    new THREE.VectorKeyframeTrack('card.position', times, cp), new THREE.QuaternionKeyframeTrack('card.quaternion', times, cq),
    new THREE.VectorKeyframeTrack('shot_camera.position', times, kp), new THREE.QuaternionKeyframeTrack('shot_camera.quaternion', times, kq),
    ...reveals.map(f => f()),
  ]);
}
const clip = bakeClip();
root.animations = [clip];
const mixer = new THREE.AnimationMixer(root);
mixer.clipAction(clip).play();

// ---------- lighting ----------
function makeEnv() {
  const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene();
  es.add(new THREE.Mesh(new THREE.BoxGeometry(12, 12, 12), new THREE.MeshBasicMaterial({ color: TH.light.env, side: THREE.BackSide })));
  const panel = (w, h, color, k, pos) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(...pos); m.lookAt(0, 0, 0); es.add(m); };
  panel(6, 1.2, 0xffffff, 4, [0, 5.5, 2]);
  panel(1.0, 4, TH.light.envPanel, 2, [-5.5, 1, 2.5]);
  panel(0.6, 5, ACCENT, 3.5, [5.5, 1.5, -1.5]);
  panel(3, 0.8, TH.accent, 3.5, [0, -1, -5.5]);
  panel(5, 1.2, TH.accent, 2.5, [0, -5, 1]);
  panel(1.2, 4, TH.accentDeep, 2.5, [-5.5, -1, -3]);
  const t = pm.fromScene(es, 0.03).texture; pm.dispose(); return t;
}
scene.traverse(o => {
  if (o.isHemisphereLight) { o.color.set(TH.light.hemiSky); o.groundColor.set(TH.light.hemiGround); o.intensity = 0.5; }
  else if (o.isDirectionalLight && o !== stage.keyLight) { o.color.set(ACCENT); o.intensity = 1.6; o.position.set(1.8, 0.9, -2.2); }
});
const key = stage.keyLight;
key.color.set(0xffffff); key.intensity = 1.2;
key.shadow.bias = -0.00005; key.shadow.normalBias = 0.0006; key.shadow.camera.near = 0.5; key.shadow.camera.far = 8;
const fill = new THREE.DirectionalLight(TH.light.fill, 0.35); fill.position.set(-3, -1, 2); scene.add(fill);
const cardLight = new THREE.PointLight(ACCENT, 0, 0.45, 2); scene.add(cardLight);
const ember = new THREE.PointLight(TH.accent, 0.02, 0.4, 2); ember.position.set(0.05, -0.03, -0.29); scene.add(ember);
const sheen = new THREE.PointLight(0xffffff, 0.006, 0.35, 2); sheen.position.set(-0.05, 0.03, -0.29); scene.add(sheen);
scene.fog = new THREE.Fog(TH.light.fog, 0.32, 1.05);
scene.environment = makeEnv();
scene.environmentIntensity = 0.7;

// runtime-only glow (not exported)
const glowTex = new THREE.CanvasTexture(radialCanvas([[0, 'rgba(255,255,255,1)'], [0.2, 'rgba(255,255,255,0.45)'], [0.5, 'rgba(255,255,255,0.1)'], [1, 'rgba(255,255,255,0)']]));
glowTex.colorSpace = THREE.SRGBColorSpace;
const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: ACCENT, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
halo.scale.set(0.24, 0.24, 1); halo.renderOrder = -1; scene.add(halo);

// ---------- stage ----------
mixer.setTime(DUR - 0.001);
stage.setObject(root);
card.traverse(o => { if (o.isMesh) { o.castShadow = o === body; o.receiveShadow = false; } });
camera.fov = FOV; camera.near = 0.02; camera.far = 30; camera.updateProjectionMatrix();
let viewed = '';   // the size of the stage the card was last set in
function setView() {   // the card rests in the middle of what is left; false where it does already
  const vw = stage.clientWidth || innerWidth, vh = stage.clientHeight || innerHeight, size = vw + 'x' + vh;
  if (size === viewed) return false;
  viewed = size; if (TOP) camera.setViewOffset(vw, vh, 0, -TOP / 2, vw, vh);
  return true;
}
setView();
{ const sc = key.shadow.camera; sc.left = sc.bottom = -0.5; sc.right = sc.top = 0.5; sc.updateProjectionMatrix(); }
controls.enablePan = false; controls.enableRotate = false; controls.minDistance = 0.08; controls.maxDistance = 1.0;   // drag turns the card itself; wheel / pinch still zooms

const camOut = { pos: new THREE.Vector3(), tgt: new THREE.Vector3(), up: new THREE.Vector3() };
function applyCamera(t) { camPose(t, camera.aspect, camOut); camera.position.copy(camOut.pos); camera.up.copy(camOut.up); controls.target.copy(camOut.tgt); }
function runtime(t) {
  renderer.toneMappingExposure = lerp(0.7, 1.1, outCubic(span(t, 0, 2.6)));
  const sw = inOutCubic(span(t, 2.3, 4.7));   // key light sweeps left → right: a glint crosses the face as it lands
  key.position.set(lerp(-2.4, 1.1, sw), lerp(1.0, 1.9, sw), lerp(1.6, 2.3, sw));
  key.intensity = lerp(1.2, 2.1, smooth(0.5, 3.0, t));
  const edge = Math.sin(Math.PI * span(t, 1.2, 3.6));   // peaks as the card is edge-on
  M.edge.emissiveIntensity = 0.12 + 0.8 * edge;
  M.rim.emissiveIntensity = 0.55 + 0.9 * edge;
  M.glow.emissiveIntensity = 1.3 * outCubic(span(t, 3.2, 4.3)); RULE_MAT.emissiveIntensity = M.glow.emissiveIntensity;
  M.lit.emissiveIntensity = 0.2 * outCubic(span(t, 3.6, 4.6));
  for (const { mat, t0, t1 } of textMats) mat.opacity = outCubic(span(t, t0, t1));
  card.getWorldPosition(_v);
  cardLight.position.set(_v.x, _v.y + 0.01, _v.z - 0.02);
  cardLight.intensity = 0.006 * Math.sin(Math.PI * span(t, 0.5, 4.6)) + 0.002 * smooth(3.5, 5.0, t);
  halo.position.set(_v.x, _v.y, _v.z - 0.012);
  halo.material.opacity = 0.12 * smooth(0.6, 1.6, t) + 0.33 * outCubic(span(t, 3.2, 4.6)) - 0.15 * smooth(4.6, 5.6, t);
}

// ---------- the card tells its own page what happens (a window event) ----------
const notify = (type, extra) => {
  const msg = Object.assign({ type: 'hypercomb-card:' + type }, extra || {});
  window.dispatchEvent(new CustomEvent('hypercomb-card', { detail: msg }));
};
let startAt = null, t = DUR - 0.001, done = false, doneAt = performance.now(), lastNow = performance.now();
const qIdle = new THREE.Quaternion(), qSpin = new THREE.Quaternion();
const spin = { yaw: 0, pitch: 0, vy: 0, vp: 0, target: 0, dragging: false, side: 'front' };
function sideOf(target) { return ((Math.round(target / Math.PI) % 2) + 2) % 2 ? 'back' : 'front'; }
function stepSpin(dt) {   // critically damped spring toward the nearest face — carries a flick's momentum, then settles
  if (spin.dragging) return;
  const w = 8;
  spin.vy += (-2 * w * spin.vy - w * w * (spin.yaw - spin.target)) * dt; spin.yaw += spin.vy * dt;
  spin.vp += (-2 * w * spin.vp - w * w * spin.pitch) * dt; spin.pitch += spin.vp * dt;
  if (Math.abs(spin.yaw - spin.target) < 1e-4 && Math.abs(spin.vy) < 1e-3) {
    spin.yaw = spin.target; spin.vy = 0;
    const n = Math.round(spin.target / (2 * Math.PI)); if (n) { spin.yaw -= n * 2 * Math.PI; spin.target -= n * 2 * Math.PI; }
  }
  const side = sideOf(spin.target); if (side !== spin.side) { spin.side = side; notify('side', { side }); }
}
function settle() { camera.up.set(0, 1, 0); controls.target.set(0, 0, 0); controls.enabled = card.visible; canvasEl.style.cursor = 'grab'; }
function start() {
  startAt = growStart = performance.now(); t = 0; done = false; controls.enabled = false; drag = null; canvasEl.style.cursor = '';
  Object.assign(spin, { yaw: 0, pitch: 0, vy: 0, vp: 0, target: 0, dragging: false, side: 'front' }); slideTo(0, 0); hideQR(); notify('start');
}
function flip() { if (!done) finish(); spin.target = Math.round(spin.target / Math.PI) * Math.PI + Math.PI; spin.vy += 3; }
function spinCard(turns = 1) { if (!done) finish(); spin.target += 2 * Math.PI * turns; spin.vy += 10 * Math.sign(turns || 1); }
function reset() { if (!done) finish(); spin.target = Math.round(spin.yaw / (2 * Math.PI)) * 2 * Math.PI; }
let recenter = null;
function setCard(v) {
  card.visible = v; halo.visible = v; cardLight.visible = v;
  field.visible = v;   // the floating shards belong to the card's world; the page behind it keeps the wall, the light and the motes
  if (!v) { drag = null; slideTo(0, 0); spin.dragging = false; controls.enabled = false; canvasEl.style.cursor = ''; } else if (done) controls.enabled = true;
}
function toggleSide() { if (!done) finish(); showSide(sideOf(spin.target) === 'back' ? 'front' : 'back'); }
function showSide(side) {
  if (!done) finish();
  const front = Math.round(spin.yaw / (2 * Math.PI)) * 2 * Math.PI;
  spin.target = side === 'back' ? (spin.yaw >= front ? front + Math.PI : front - Math.PI) : front;
  camPose(DUR - 0.001, camera.aspect, camOut);
  recenter = { from: camera.position.clone(), to: camOut.pos.clone(), at: performance.now() };
}
function refit(margin) {   // the stage changed size and its scene stays (the phone's keyboard, up or down): the card goes where the page measures it, at once
  if (!setView()) return;
  opts.margin = margin; recenter = null; camPose(DUR - 0.001, (stage.clientWidth || innerWidth) / (stage.clientHeight || innerHeight), camOut); camera.position.copy(camOut.pos);
}
// A CARD SLID AWAY, and the next one in its place. At each press the page says which ways a slide may go (opts.slides);
// a finger that sets out one of those ways carries the card, and any other drag turns it as always. Let go far enough,
// or fast enough, the page is asked for the next card (opts.onSlide) and moves this one off itself; else it comes back.
const slide = { x: 0, y: 0, run: null, away: false };   // how far the card is from its rest, in pixels
function slideTo(x, y, ms = 0) {   // at once, or over a time; done when it is there, or when something else moves the card
  if (slide.run) slide.run.done();
  if (!ms) { slide.x = x; slide.y = y; tellSlide(); return Promise.resolve(); }
  return new Promise(there => {
    const run = slide.run = { x0: slide.x, y0: slide.y, x, y, at: performance.now(), ms, done: () => { clearTimeout(run.late); slide.run = null; slide.x = x; slide.y = y; tellSlide(); there(); } };
    run.late = setTimeout(run.done, ms + 300);   // a hidden page draws no frames
  });
}
function tellSlide() {   // what the page lays over the card goes while the card is away from its rest
  const away = !!(slide.x || slide.y);
  if (away !== slide.away) { slide.away = away; notify('slide', { away }); }
}
function stepSlide(now) {
  const run = slide.run;
  if (run) { const k = span(now, run.at, run.at + run.ms), e = outCubic(k); slide.x = lerp(run.x0, run.x, e); slide.y = lerp(run.y0, run.y, e); if (k >= 1) run.done(); }
  if (!slide.x && !slide.y) return;
  const vw = stage.clientWidth || innerWidth, vh = stage.clientHeight || innerHeight;
  const m = 2 * camera.position.length() * Math.tan(THREE.MathUtils.degToRad(FOV) / 2) / vh;   // metres to a pixel where the card rests
  card.position.x += slide.x * m; card.position.y -= slide.y * m;
  card.quaternion.multiply(qIdle.setFromEuler(_e.set(0.3 * slide.y / vh, 0.45 * slide.x / vw, -0.05 * slide.x / vw, 'YXZ')));   // it leans the way it is carried
  halo.position.x = card.position.x; halo.position.y = card.position.y;   // set, never added: it was put where the card was drawn last, which had the slide in it
}
function faceUp() {   // the next card is met by its front, squarely, whatever was done with the last one
  Object.assign(spin, { yaw: 0, pitch: 0, vy: 0, vp: 0, target: 0, dragging: false });
  if (spin.side !== 'front') { spin.side = 'front'; notify('side', { side: 'front' }); }
  camPose(DUR - 0.001, camera.aspect, camOut);
  recenter = { from: camera.position.clone(), to: camOut.pos.clone(), at: performance.now() };
}
function seek(tt) { startAt = null; done = false; controls.enabled = false; t = Math.min(DUR - 0.001, Math.max(0, tt)); }
function finish(quiet) {
  const wasRunning = !done;
  startAt = null; t = DUR - 0.001; done = true; doneAt = performance.now(); growStart = -1e9;
  mixer.setTime(t); cardPose(DUR, card.position, card.quaternion); runtime(t);
  if (wasRunning) { applyCamera(t); settle(); if (!quiet) notify('done'); }
}
const motes = [[-0.18, 0.1, -0.27, 0.32], [0.2, -0.08, -0.28, 0.4], [0.02, 0.16, -0.3, 0.28], [-0.05, -0.17, -0.26, 0.34]].map(([x, y, z, k], i) => {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: i % 2 ? TH.accent : TH.accentAlt, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  sp.scale.set(k, k, 1); sp.position.set(x, y, z); sp.userData.base = [x, y, z]; scene.add(sp); return sp;
});
function ambient(s) {
  motes.forEach((sp, i) => {
    const [x, y] = sp.userData.base;
    sp.position.x = x + 0.03 * Math.sin(s * 0.05 + i * 2); sp.position.y = y + 0.02 * Math.sin(s * 0.07 + i);
    sp.material.opacity = 0.14 + 0.1 * (0.5 + 0.5 * Math.sin(s * 0.4 + i * 1.3));
  });
  field.children.forEach((g, i) => {
    const b = g.userData.base; if (!b) return;
    g.position.y = b.y + 0.004 * Math.sin(s * 0.23 + i * 1.7);
    g.rotation.x = b.rx + 0.04 * Math.sin(s * 0.13 + i * 2.1); g.rotation.z = b.rz + 0.06 * Math.sin(s * 0.11 + i);
  });
  wall.rotation.y = 0.07 + 0.012 * Math.sin(s * 0.06); wall.position.x = 0.02 + 0.005 * Math.sin(s * 0.08);
  const flick = 0.5 + 0.5 * Math.sin(s * 1.3) * Math.sin(s * 2.9 + 1);
  M.wallLit.emissiveIntensity = 0.5 + 0.45 * flick; M.wallPlane.emissiveIntensity = 0.02 + 0.04 * flick;
  ember.position.set(0.02 + 0.22 * Math.sin(s * 0.11), 0.12 * Math.sin(s * 0.083 + 1), -0.29); ember.intensity = 0.016 + 0.01 * flick;
  // in the intro the red light starts on the very cell the camera opens on, fading up out of black,
  // then creeps away across the wall as the camera pulls back
  const k = done ? 1 : smooth(0.4, 3.4, t);
  if (k < 1) { ember.position.lerpVectors(_ep.copy(MACRO).add(_eo.set(0.014, -0.01, 0.024)), ember.position, k); ember.intensity = lerp(0.005 * smooth(0, 1.4, t), ember.intensity, k); }
  sheen.position.set(0.02 - 0.2 * Math.sin(s * 0.07 + 2), -0.1 * Math.sin(s * 0.061), -0.285);
}
stage.onFrame = () => {
  const now = performance.now();
  ambient(now / 1000);
  if (startAt !== null) t = Math.min(DUR - 0.001, (now - startAt) / 1000 * PACE);
  mixer.setTime(t);
  runtime(t);
  updateArt(now);
  if (!done) {
    applyCamera(t);
    if (t >= DUR - 0.002) { done = true; startAt = null; doneAt = now; settle(); notify('done'); }
  } else {
    const tau = (now - doneAt) / 1000, dt = Math.min(0.05, Math.max(0, now - lastNow) / 1000);
    stepSpin(dt);   // resting: user spin on top of the absolute rest pose, plus a slow float and a breathing glow
    cardPose(DUR, card.position, card.quaternion);
    card.quaternion.multiply(qSpin.setFromEuler(_e.set(spin.pitch, spin.yaw, 0, 'YXZ')));
    card.position.y += 0.00012 * Math.sin(tau * 0.55);
    card.quaternion.multiply(qIdle.setFromEuler(_e.set(0.004 * Math.sin(tau * 0.41), 0.005 * Math.sin(tau * 0.31), 0.002 * Math.sin(tau * 0.23))));
    M.glow.emissiveIntensity = 1.3 + 0.12 * Math.sin(tau * 0.9); RULE_MAT.emissiveIntensity = M.glow.emissiveIntensity;
    halo.material.opacity = 0.36 + 0.07 * Math.sin(tau * 0.7);
    stepSlide(now);
    if (recenter) {
      const k = outCubic(span(now, recenter.at, recenter.at + 450));
      camera.position.lerpVectors(recenter.from, recenter.to, k); camera.up.set(0, 1, 0); controls.target.set(0, 0, 0);
      if (k >= 1) recenter = null;
    }
  }
  lastNow = now;
};

// ---------- drag to turn, flick to spin, tap the QR glyph ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function linkAt(e) {
  if (!card.visible || !CONTENT.links || spin.side !== 'front') return null;
  const r = canvasEl.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObject(card.getObjectByName('text_contact'), false)[0];
  if (!hit || !hit.uv) return null;
  const px = hit.uv.x * 46 * PX, py = (1 - hit.uv.y) * 7.6 * PX, i = Math.floor((py - (LINE0 - 40)) / LINE);
  return i >= 0 && px >= (contactStarts[i] || 0) - 24 && px <= (contactStarts[i] || 0) + (contactWidths[i] || 0) + 24 ? CONTENT.links[i] || null : null;
}
function overQR(e) {
  if (!card.visible) return false;
  const r = canvasEl.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  return ray.intersectObjects(qrHits, false).length > 0;
}
let drag = null;
const down = new Set();   // the fingers on the card now
canvasEl.addEventListener('pointerdown', e => {
  if (e.isTrusted && e.isPrimary) down.clear();   // the first finger of a touch: no other is down, even one whose lifting was never told
  const more = [...down].some(id => id !== e.pointerId); down.add(e.pointerId);
  if (!done || !card.visible || editing || (e.pointerType === 'mouse' && e.button !== 0)) return;
  try { canvasEl.setPointerCapture(e.pointerId); } catch (err) {}
  const may = opts.slides?.() || null;
  if (drag?.way || slide.run || (may && more)) {   // where a card can slide, a second finger is a pinch: it goes back to its rest, and nothing carries it until every finger is up. A card on its way is let go there
    if (drag?.way) slideTo(0, 0, 180);
    drag = null; spin.dragging = false; return;
  }
  drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: performance.now(), moved: false, from: Math.round(spin.yaw / Math.PI) * Math.PI, may, way: '', v: 0 };
  spin.vy = 0; spin.vp = 0;
});
const dragged = e => {
  if (!drag) { if (done && e.pointerType === 'mouse') canvasEl.style.cursor = overQR(e) || linkAt(e) ? 'pointer' : 'grab'; return; }
  if (e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
  if (!drag.moved && Math.hypot(dx, dy) < (drag.may ? 8 : 4)) return;
  if (!drag.moved) {
    drag.moved = true; canvasEl.style.cursor = 'grabbing';
    if (drag.may) drag.way = Math.abs(dx) > Math.abs(dy) ? (drag.may.across ? 'x' : '') : drag.may.up ? 'y' : '';
    spin.dragging = !drag.way;
    if (drag.way) { drag.x = e.clientX; drag.y = e.clientY; drag.t = performance.now(); }   // a slide's speed starts here: the strip hands over its press and its first move in one instant. A turn is measured from the press, or a flick of one or two moves would be no flick
  }
  if (drag.way) {   // carried one to one
    const now = performance.now(), by = drag.way === 'x' ? e.clientX - drag.x : e.clientY - drag.y;
    drag.v = 0.4 * drag.v + 0.6 * by / Math.max(4, now - drag.t); drag.x = e.clientX; drag.y = e.clientY; drag.t = now;
    slideTo(drag.way === 'x' ? dx : 0, drag.way === 'y' ? dy : 0); return;
  }
  const now = performance.now(), dt = Math.max(0.004, (now - drag.t) / 1000);
  const dyaw = (e.clientX - drag.x) * 0.0092;
  spin.yaw = Math.max(drag.from - Math.PI, Math.min(drag.from + Math.PI, spin.yaw + dyaw)); spin.vy = 0.4 * spin.vy + 0.6 * (dyaw / dt);
  spin.pitch = Math.max(-0.55, Math.min(0.55, spin.pitch + (e.clientY - drag.y) * 0.006));
  drag.x = e.clientX; drag.y = e.clientY; drag.t = now;
};
canvasEl.addEventListener('pointermove', dragged);
function endDrag(e, click) {
  if (!drag || e.pointerId !== drag.id) return;
  if (click && !drag.moved) dragged(e);   // let go far from the press with no move between: a flick, never a tap
  const d = drag; drag = null; spin.dragging = false;
  if (!d.moved) { if (!click) return; const link = linkAt(e); if (link) { notify('link', { url: link }); if (opts.onLink) opts.onLink(link); } else if (overQR(e)) showQR(); return; }
  if (d.way) {
    canvasEl.style.cursor = 'grab';
    const gone = d.way === 'x' ? slide.x : slide.y, v = performance.now() - d.t > 80 ? 0 : d.v;
    const far = Math.abs(gone) > 0.22 * (d.way === 'x' ? stage.clientWidth : stage.clientHeight) || (Math.abs(gone) > 24 && Math.abs(v) > 0.5 && v * gone > 0);
    if (!click || !far || !opts.onSlide?.(d.way, gone < 0 ? 1 : -1)) slideTo(0, 0, 220);
    return;
  }
  if (performance.now() - d.t > 80) spin.vy = 0;   // held still before letting go: no flick
  const from = d.from;   // the side the card showed when the swipe began
  spin.target = Math.max(from - Math.PI, Math.min(from + Math.PI, Math.round((spin.yaw + spin.vy * 0.24) / Math.PI) * Math.PI));
  canvasEl.style.cursor = 'grab';
}
canvasEl.addEventListener('pointerup', e => { down.delete(e.pointerId); endDrag(e, true); });
canvasEl.addEventListener('pointercancel', e => { down.delete(e.pointerId); endDrag(e, false); });

// the back's QR glyph opens the page's own QR overlay
const showQR = () => { notify('qr-open'); if (opts.onQR) opts.onQR(); }, hideQR = () => {};

const setChrome = () => {};
const api = {
  cardMM: { w: W * 1000, h: H * 1000 }, icon: ICON,
  showSide, toggleSide, slideTo, faceUp, refit, setCard, setContent, blockRects, setEditing, play: start, finish: () => finish(), flip, spin: spinCard, reset, showQR, hideQR, seek, setChrome, duration: DUR,
  get side() { return spin.side; },
  get state() { return !done ? 'intro' : spin.dragging ? 'dragging' : Math.abs(spin.yaw - spin.target) > 1e-3 ? 'settling' : 'idle'; },
};

finish(true);
notify('ready');
// A scene about to play its intro holds the intro's first pose until it starts, never the card at rest: the stage
// draws one frame before the queued start runs, and while a cold GPU compiles the intro's first close-up that
// frame of the finished card stayed on screen for half a second (jwize, 2026-10-11).
if (!opts.still && !matchMedia('(prefers-reduced-motion: reduce)').matches) { seek(0); requestAnimationFrame(start); }
return api;
};
