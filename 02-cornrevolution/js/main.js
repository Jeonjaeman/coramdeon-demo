/* Coramdeon 02 · CORN REVOLUTION 문법
 * 스프링 스냅 가상 스크롤 + 챕터별 scene/camera 렌더 타깃 + 사선 마스크 합성 + 깊이맵 2.5D + 절차 파티클 + 프레임 시퀀스 스크럽 */
import * as THREE from 'three';
import { SHOT_VS, SHOT_FS, PT_VS, PT_FS, COMP_VS, COMP_FS } from './shaders.js';

const html = document.documentElement;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const map = (v, a, b, c, d) => c + (d - c) * clamp((v - a) / (b - a), 0, 1);
const kf = (q, k, d = 0) => {                                   // 구간 선형 키프레임 [[q, v], ...]
  if (!k) return d; if (q <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (q <= k[i][0]) return lerp(k[i - 1][1], k[i][1], (q - k[i - 1][0]) / (k[i][0] - k[i - 1][0]));
  return k[k.length - 1][1];
};
const lang = () => (window.CoramLang ? window.CoramLang.get() : 'ko');

/* ---------- 두 모드 공통 ---------- */
/* shared/js/i18n.js 는 <html> 에 data-lang 을 달아 두는데, 같은 파일의 클릭 처리기가 closest('[data-lang]') 로
   <html> 까지 잡아 모든 클릭에 preventDefault 를 건다(링크 · 체크박스가 먹지 않음). shared 는 고치지 않고 여기서 속성만 떼어 우회한다. */
const i18nApplied = html.hasAttribute('data-lang');
const strip = () => { html.removeAttribute('data-lang'); html.removeAttribute('aria-pressed'); };
if (i18nApplied) strip(); else document.addEventListener('DOMContentLoaded', strip);
document.addEventListener('langchange', strip);
$('#form').addEventListener('submit', e => { e.preventDefault(); $('#notice').hidden = false; });
$$('[data-todo]').forEach(a => a.addEventListener('click', e => e.preventDefault()));

function fail(err) {
  if (err) console.warn('[coramdeon] WebGL 무대를 끄고 일반 문서로 보여 줍니다:', err && err.message || err);
  clearTimeout(window.__glTimer);
  html.classList.remove('gl', 'loading', 'sheet-open'); html.classList.add('gl-failed');
}

if (html.classList.contains('gl')) {
  const start = () => { try { boot(); } catch (e) { fail(e); } };
  if (i18nApplied || document.readyState === 'complete') start(); else document.addEventListener('DOMContentLoaded', start);
}

/* =================================================================== */
function boot() {
  const ROOT = '../shared/';
  const U = 900;                         // 가상 길이 단위: 화면 1장 = 900
  const CAMZ = 10, FOV = 45, HV = 2 * CAMZ * Math.tan(FOV / 2 * Math.PI / 180);
  const DAMP = .88, PULL = .0035, PRED = 15;   // 60Hz 고정 스텝 기준 계수

  /* ---------- 챕터 정의: 정지점 3곳(q = 0, 1, 2) 사이를 q 로 진행 ---------- */
  const CHS = [
    { id: 'tokyo', label: 'Tokyo', copies: ['hero', 'tokyo', 'tokyo'],
      scrim: [[.45, 0], [.95, .92]], center: [[0, 1], [.5, 0]], expo: [[0, .86], [1, .94]],
      layers: [
        { k: 'still', n: 's1_office', amp: 2.2, focus: 0.1 },
        { k: 'seq', n: 'v1_tokyo', a: [.02, .14], p: [[0, 0], [1, 1]] },
        { k: 'still', n: 's1_night', flip: 1, a: [1.16, 1.72], z: [[1.1, 0], [3.2, 1.3]], amp: 1.7, fx: .66, focus: 0.55 },
      ],
      pts: [
        { n: 150, size: [4, 72], a: '#ffc873', b: '#7fd9c4', op: .34, sides: 6, flow: [.06, .02, 0], wander: .45, tw: .55, box: [20, 11, 7], cen: [0, 0, 5] },
        { n: 60, size: [2, 30], a: '#fff1d6', b: '#ffd9a0', op: .6, sides: 6, flow: [.03, .05, 0], wander: .6, tw: .9, box: [18, 10, 5], cen: [0, 0, 3.5] },
      ] },
    { id: 'flight', label: 'Flight', copies: ['flight', 'flight', 'flight'],
      scrim: [[0, .95], [1, .9], [2, .86]], expo: [[0, .9], [1, .96]],
      layers: [
        { k: 'still', n: 's2_window', ox: [[0, .13], [1, 0]], sc: [[0, 1.22], [1, 1]], amp: 1.5, focus: 0.1 },
        { k: 'seq', n: 'v2_flight', a: [.02, .14], p: [[0, 0], [1, 1]], ox: [[0, .13], [1, 0]], sc: [[0, 1.22], [1, 1]] },
        { k: 'still', n: 's2_aerial', a: [1.16, 1.72], z: [[1.1, 0], [3.2, 1.5]], amp: 2.4, focus: 0.3 },
      ],
      pts: [
        { n: 90, size: [60, 300], a: '#ffffff', b: '#eaf2ff', op: .085, sides: 0, soft: .6, flow: [-.5, .04, 1.5], wander: .3, tw: 0, box: [24, 12, 9], cen: [0, -.5, 5], normal: 1 },
        { n: 110, size: [1.5, 12], a: '#ffffff', b: '#dfeeff', op: .7, sides: 0, soft: .3, flow: [-.9, .1, 2.6], wander: .15, tw: .6, box: [20, 11, 8], cen: [0, 0, 5] },
      ] },
    { id: 'arrival', label: 'Arrival', copies: ['arrival', 'arrival', 'arrival'],
      scrim: [[0, .96], [1, .96], [1.7, .7]], expo: [[0, .9], [2, .96]],
      layers: [
        { k: 'still', n: 's3_concierge', flip: 1, z: [[-1.4, 0], [.3, .35]], amp: 1.7, fx: .74, focus: 0.6 },
        { k: 'seq', n: 'v3_airport', a: [.06, .3], p: [[.22, 0], [1, 1]] },
        { k: 'still', n: 's3_backseat', a: [1.16, 1.72], z: [[1.1, 0], [3.2, 1.2]], amp: 2.2, fx: .62, focus: 0.1 },
      ],
      pts: [
        { n: 240, size: [2, 44], a: '#fff3dc', b: '#ffe2b0', op: .42, sides: 6, flow: [.04, .07, 0], wander: .55, tw: .85, box: [20, 11, 7], cen: [0, 0, 5] },
      ] },
    { id: 'goesan', label: 'Goesan', copies: ['goesan', 'goesan', 'goesan'],
      scrim: [[0, .9], [2, .9]], expo: [[0, .92], [2, .96]],
      layers: [
        { k: 'still', n: 's4_lake', amp: 2.4, focus: 0.12 },
        { k: 'seq', n: 'v4_goesan', a: [.02, .14], p: [[0, 0], [1, 1]] },
        { k: 'still', n: 's4_fortress', a: [1.16, 1.72], z: [[1.1, 0], [3.2, 1.4]], amp: 2.4, fx: .43, focus: 0.28 },
      ],
      pts: [
        { n: 46, size: [150, 420], a: '#dfeee9', b: '#f1f6f2', op: .075, sides: 0, soft: .7, flow: [.32, 0, 0], wander: .25, tw: 0, box: [26, 3.4, 5], cen: [0, -1.6, 4.5], normal: 1 },
        { n: 64, size: [4, 30], a: '#d9ff8a', b: '#86e6c8', op: .95, sides: 0, soft: .55, flow: [.02, .03, 0], wander: 1.1, tw: 1, box: [20, 8, 6], cen: [0, -.6, 5] },
      ] },
    { id: 'stay', label: 'Stay', copies: ['stay', 'stay', 'stay'],
      scrim: [[0, .93], [1, .93], [2, .8]], expo: [[0, .95], [2, 1]],
      layers: [
        { k: 'still', n: 's5_gate', ox: [[0, .09], [1, 0]], sc: [[0, 1.13], [1, 1]], amp: 1.9, focus: 0.45 },
        { k: 'seq', n: 'v5_hanok', a: [.02, .14], p: [[0, 0], [1, 1]], ox: [[0, .09], [1, 0]], sc: [[0, 1.13], [1, 1]] },
        { k: 'still', n: 's5_courtyard', a: [1.16, 1.72], z: [[1.1, 0], [3.2, 1.3]], amp: 2.2, fx: .6, focus: 0.35 },
      ],
      pts: [
        { n: 150, size: [2.5, 24], a: '#ff8a3a', b: '#ffcf7a', op: .95, sides: 0, soft: .35, flow: [.06, .55, 0], wander: .7, tw: .9, box: [20, 11, 7], cen: [0, 0, 5] },
        { n: 46, size: [18, 130], a: '#ff9b4a', b: '#ffc98a', op: .2, sides: 6, flow: [0, .04, 0], wander: .4, tw: .4, box: [20, 11, 5], cen: [0, 0, 6] },
      ] },
  ];
  const NCH = CHS.length;

  /* ---------- 화면 상태 ---------- */
  const V = { w: 1, h: 1, mob: false, dpr: 1, maxSlope: .3, s0: .1 };
  const QSTEPS = [1, .8, .64];
  let qStep = 0;
  function measure() {
    V.w = innerWidth; V.h = innerHeight;
    V.mob = V.w <= 820 || V.h > V.w;
    V.dpr = Math.min(V.mob ? 1.5 : 2, devicePixelRatio || 1) * QSTEPS[qStep];
    V.maxSlope = 900 / 1400 / (V.h / V.w) * .3;
    V.s0 = 1.05 / 3 * V.maxSlope;
  }
  measure();

  /* ---------- 정지점 ---------- */
  let stops = [], docPos = 0;
  function buildStops() {
    stops = []; let top = 0;
    CHS.forEach((c, i) => { c.size = 3; c.top = top; c.u = [V.s0, 1, 2 - V.s0];
      c.u.forEach((u, k) => stops.push({ ch: i, k, pos: (top + u) * U, copy: c.copies[k] })); top += c.size; });
    docPos = (top + V.s0) * U;
    stops.push({ ch: NCH, k: 0, pos: docPos, copy: 'doc' });
  }
  buildStops();
  const nearest = p => { let b = 0, d = 1e9; for (let i = 0; i < stops.length; i++) { const e = Math.abs(stops[i].pos - p); if (e < d) { d = e; b = i; } } return b; };
  const qOf = (c, posU) => {                                     // 챕터 안 진행: 정지점에서 정수
    const u = posU - c.top, [a, b, d] = c.u;
    return u <= b ? (u - a) / (b - a) : 1 + (u - b) / (d - b);
  };

  /* ---------- 렌더러 ---------- */
  THREE.ColorManagement.enabled = false;
  const canvas = $('#gl');
  let running = true;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.autoClear = false;
  renderer.setClearColor(0x0b0b0c, 1);
  const gl = renderer.getContext();
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); running = false; fail(new Error('context lost')); });
  const RT = [0, 1].map(() => new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false }));
  const px1 = (r, g, b) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
  const TEX_INK = px1(11, 11, 12), TEX_MID = px1(128, 128, 128);
  const GEO_STILL = new THREE.PlaneGeometry(1, 1, 256, 144), GEO_FLAT = new THREE.PlaneGeometry(1, 1);

  const comp = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: COMP_VS, fragmentShader: COMP_FS,
    uniforms: { tA: { value: null }, tB: { value: null }, uRes: { value: new THREE.Vector2() }, uEdge: { value: 2 }, uSlope: { value: 0 }, uHasB: { value: 0 },
      uReveal: { value: 0 }, uDim: { value: 1 }, uScrimA: { value: 0 }, uScrimB: { value: 0 }, uCenterA: { value: 0 }, uCenterB: { value: 0 }, uMobile: { value: 0 }, uSeam: { value: .5 } } });
  const quadScene = new THREE.Scene(), quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), comp); quad.frustumCulled = false; quadScene.add(quad);

  function shotMat() {
    return new THREE.ShaderMaterial({ vertexShader: SHOT_VS, fragmentShader: SHOT_FS, transparent: true, depthTest: false, depthWrite: false,
      uniforms: { uMap: { value: TEX_INK }, uDepth: { value: TEX_MID }, uAmp: { value: 0 }, uFlip: { value: 0 }, uCam: { value: CAMZ }, uOff: { value: new THREE.Vector2() },
        uOpacity: { value: 1 }, uFocus: { value: .5 }, uBlur: { value: 0 }, uBlurAll: { value: 0 }, uExpo: { value: 1 }, uSat: { value: 1 }, uPx: { value: new THREE.Vector2() }, uTint: { value: new THREE.Color(1, 1, 1) } } });
  }
  function points(o) {
    const pos = new Float32Array(o.n * 3), seed = new Float32Array(o.n * 4);
    for (let i = 0; i < o.n; i++) { pos[i * 3] = (Math.random() - .5) * o.box[0]; pos[i * 3 + 1] = (Math.random() - .5) * o.box[1]; pos[i * 3 + 2] = (Math.random() - .5) * o.box[2];
      seed.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    const m = new THREE.ShaderMaterial({ vertexShader: PT_VS, fragmentShader: PT_FS, transparent: true, depthTest: false, depthWrite: false,
      blending: o.normal ? THREE.NormalBlending : THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uFocusZ: { value: CAMZ - 1.5 }, uDof: { value: 5.5 }, uScale: { value: 1 }, uWander: { value: o.wander || 0 },
        uBox: { value: new THREE.Vector3(...o.box) }, uCenter: { value: new THREE.Vector3(...o.cen) }, uFlow: { value: new THREE.Vector3(...o.flow) }, uSize: { value: new THREE.Vector2(...o.size) },
        uColA: { value: new THREE.Color(o.a) }, uColB: { value: new THREE.Color(o.b) }, uOpacity: { value: o.op }, uSides: { value: o.sides }, uTwinkle: { value: o.tw || 0 }, uSoft: { value: o.soft || 0 } } });
    const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 50; return p;
  }

  CHS.forEach(c => {
    c.scene = new THREE.Scene(); c.cam = new THREE.PerspectiveCamera(FOV, V.w / V.h, .5, 60);
    c.layers.forEach((L, i) => {
      L.mat = shotMat(); L.mesh = new THREE.Mesh(L.k === 'still' ? GEO_STILL : GEO_FLAT, L.mat);
      L.mesh.frustumCulled = false; L.mesh.renderOrder = i; L.mesh.visible = false; c.scene.add(L.mesh);
      L.mat.uniforms.uFlip.value = L.flip ? 1 : 0; L.ready = false; L.fade = 0; L.op = 0; L.fo = L.focus == null ? .5 : L.focus;
    });
    c.grp = new THREE.Group(); c.scene.add(c.grp);
    c.pt = c.pts.map(o => { const p = points(o); c.grp.add(p); return p; });
    c.loaded = false; c.token = 0;
  });

  /* ---------- 텍스처 지연 로드 / 해제 ---------- */
  const loadImg = src => new Promise((res, rej) => { const im = new Image(); im.decoding = 'async'; im.onload = () => res(im); im.onerror = () => rej(new Error('img ' + src)); im.src = src; });
  const bigTex = () => V.h * V.dpr > 760 || V.w * V.dpr > 1300;
  function loadChapter(i) {
    const c = CHS[i]; if (!c) return null; if (c.loaded) return c.promise;
    c.loaded = true; const tk = ++c.token;
    c.promise = Promise.all(c.layers.filter(L => L.k === 'still').map(async L => {
      const [im, dm] = await Promise.all([loadImg(ROOT + 'img/' + L.n + (bigTex() ? '' : '@1200') + '.webp'), loadImg(ROOT + 'img/depth/' + L.n + '.png')]);
      if (im.decode) await im.decode().catch(() => { });
      if (c.token !== tk || !c.loaded) return;
      const t = new THREE.Texture(im); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
      t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true;
      /* 깊이맵은 경계를 뭉개서 올린다(변위 늘어짐 완화). 포인터 초점용으로 값도 보관 */
      const dc = document.createElement('canvas'); dc.width = 512; dc.height = Math.round(512 * dm.naturalHeight / dm.naturalWidth);
      const dx = dc.getContext('2d', { willReadFrequently: true }); dx.filter = 'blur(5px)'; dx.drawImage(dm, -8, -8, dc.width + 16, dc.height + 16);
      const d = new THREE.CanvasTexture(dc); d.generateMipmaps = false; d.minFilter = d.magFilter = THREE.LinearFilter;
      L.dw = dc.width; L.dh = dc.height; L.dd = dx.getImageData(0, 0, dc.width, dc.height).data;
      L.tex = t; L.dtex = d; L.mat.uniforms.uMap.value = t; L.mat.uniforms.uDepth.value = d; L.ready = true;
    })).catch(e => { console.warn(e.message); });
    return c.promise;
  }
  function freeChapter(i) {
    const c = CHS[i]; if (!c || !c.loaded) return; c.loaded = false; c.token++;
    c.layers.forEach(L => { if (L.k !== 'still') return; L.ready = false; L.fade = 0; if (L.tex) L.tex.dispose(); if (L.dtex) L.dtex.dispose(); L.tex = L.dtex = L.dd = null;
      L.mat.uniforms.uMap.value = TEX_INK; L.mat.uniforms.uDepth.value = TEX_MID; });
  }

  /* ---------- 프레임 시퀀스: shared FrameScrub 의 창 방식(앞뒤 30장)을 그대로 쓰고, 그 캔버스를 WebGL 텍스처로 올린다 ---------- */
  class GLScrub extends window.FrameScrub {
    resize() { this.c.width = this.o.cw; this.c.height = this.o.ch; this.dirty = true; this.drawn = -1; }
  }
  function makeSeq(L) {
    if (L.fs) return;
    const o = window.FrameScrub.pick(L.n, ROOT, { window: 30 });
    o.cw = o.mobile ? 720 : 1600; o.ch = o.mobile ? 1280 : 900;
    const cv = document.createElement('canvas');
    L.fs = new GLScrub(cv, o); L.count = o.count; L.aspect = o.cw / o.ch; L.last = -2;
    const t = new THREE.CanvasTexture(cv); t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter;
    L.tex = t; L.mat.uniforms.uMap.value = t; L.ready = false;
  }
  function killSeq(L) {
    if (!L.fs) return; L.fs.destroy(); L.fs = null; L.ready = false; L.mat.uniforms.uMap.value = TEX_INK; if (L.tex) L.tex.dispose(); L.tex = null;
  }
  let assetKey = '';
  function manageAssets() {
    const posU = sc.pos / U, cur = clamp(Math.floor(posU / 3), 0, NCH - 1), u = posU - CHS[cur].top;
    const nb = u > 1.5 ? cur + 1 : u < .5 ? cur - 1 : -1;
    const key = cur + ':' + nb + ':' + V.mob; if (key === assetKey) return; assetKey = key;
    CHS.forEach((c, i) => {
      if (Math.abs(i - cur) <= 1) loadChapter(i); else freeChapter(i);
      const want = i === cur || i === nb;                        // 동시에 살아 있는 시퀀스는 2개 이하
      c.layers.forEach(L => { if (L.k !== 'seq') return; if (want) { if (L.fs && L.fs.o.mobile !== V.mob) killSeq(L); makeSeq(L); } else killSeq(L); });
    });
  }

  /* ---------- 스크롤 엔진 ---------- */
  const sc = { pos: stops[0].pos, vel: 0, prev: stops[0].pos, speed: 0, target: stops[0].pos, lock: false, tween: null };
  const fx = { dim: 1, open: 0, reveal: 0 };
  let slope = V.maxSlope / 3;
  const drag = { on: false, mode: '', y0: 0, pos0: 0, i0: 0, y: 0, t: 0, vy: 0, pull: 0, top0: 0 };
  let sheet = null, docTouchT = 0;
  const pointer = { x: .5, y: .5, ex: .5, ey: .5, down: false, seen: false };
  const doc = $('#doc');
  const inDoc = () => !sc.tween && Math.abs(sc.pos - docPos) < 1.5;
  const curIndex = () => nearest(sc.lock || sc.tween ? sc.target : sc.pos);

  function go(i, far) {
    i = clamp(i, 0, stops.length - 1); const t = stops[i].pos, d = t - sc.pos;
    if (Math.abs(d) < .5) return;
    if (i === stops.length - 1) doc.scrollTop = 0;
    loadChapter(Math.min(stops[i].ch, NCH - 1));
    if (far || Math.abs(d) > 1.5 * U) {                          // 먼 이동: 시간 보간(easeInOutCubic)
      const from = sc.pos, t0 = performance.now(), dur = clamp(1300 + Math.abs(d) / U * 180, 1400, 2800);
      sc.vel = 0; sc.lock = false; sc.target = t;
      sc.tween = now => { const k = clamp((now - t0) / dur, 0, 1), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; sc.pos = from + d * e; if (k >= 1) { sc.pos = t; sc.tween = null; } };
    } else { sc.tween = null; sc.lock = true; sc.target = t; sc.vel += Math.sign(d) * 7; }
  }
  const next = () => go(curIndex() + 1), prev = () => go(curIndex() - 1);

  function step(now) {
    sc.prev = sc.pos;
    if (sc.tween) sc.tween(now);
    else if (drag.on && drag.mode === 'drag') sc.vel = 0;
    else {
      if (!sc.lock) sc.target = stops[nearest(sc.pos + PRED * sc.vel)].pos;      // 예측 위치에서 가장 가까운 정지점으로 당긴다
      sc.vel = sc.vel * DAMP + clamp(PULL * (sc.target - sc.pos), -12, 12);
      sc.pos += sc.vel;
      if (Math.abs(sc.target - sc.pos) < .4 && Math.abs(sc.vel) < .08) { sc.pos = sc.target; sc.vel = 0; sc.lock = false; }
      sc.pos = clamp(sc.pos, stops[0].pos - 150, docPos + 150);
    }
    sc.speed = Math.min(Math.abs(sc.pos - sc.prev), 50) / 50;
    slope += .07 * ((1 / 3 + sc.speed * 2 / 3) * V.maxSlope - slope);              // 빠를수록 사선이 눕는다
    if (!pointer.seen) { const t = now / 1000; pointer.x = .5 + .36 * Math.sin(t * .23); pointer.y = .5 + .3 * Math.sin(t * .17 + 1); }
    pointer.ex += .08 * (pointer.x - pointer.ex); pointer.ey += .08 * (pointer.y - pointer.ey);
    fx.dim += .09 * ((sheet ? .42 : 1) - fx.dim); fx.open += .06 * ((sheet ? 1 : 0) - fx.open);
    hero.step();
  }

  addEventListener('wheel', e => {
    if (e.ctrlKey) return;
    const d = clamp(e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? V.h : 1), -260, 260);
    if (sheet) { e.preventDefault(); if (Math.abs(d) > 30) closeSheet(); return; }
    const now = performance.now();
    if (inDoc()) {
      if (d > 0 || doc.scrollTop > 0) { docTouchT = now; if (!doc.contains(e.target)) { e.preventDefault(); doc.scrollTop += d; } return; }
      e.preventDefault(); if (now - docTouchT < 380) return;
    } else e.preventDefault();
    sc.tween = null; sc.lock = false;
    const i = nearest(sc.pos), j = clamp(i + Math.sign(d), 0, stops.length - 1);
    const gap = Math.abs(stops[j].pos - stops[i].pos) || U;
    sc.vel = clamp(sc.vel + d * .15 * map(gap, 600, 1200, 1, 1.5), -62, 62);
  }, { passive: false });

  addEventListener('keydown', e => {
    if (e.key === 'Escape' && sheet) { closeSheet(); return; }
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target, tag = t && t.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const k = e.key; let dir = 0;
    if (k === 'ArrowDown' || k === 'PageDown' || (k === ' ' && !e.shiftKey)) dir = 1;
    else if (k === 'ArrowUp' || k === 'PageUp' || (k === ' ' && e.shiftKey)) dir = -1;
    else if (k === 'Home') { e.preventDefault(); closeSheet(); go(0, true); return; }
    else if (k === 'End') { e.preventDefault(); closeSheet(); go(stops.length - 1, true); return; }
    if (!dir) return;
    if (k === ' ' && t && t.closest && t.closest('button,a')) return;
    e.preventDefault();
    if (sheet) { if (k !== ' ') stepSheet(dir); return; }
    if (inDoc() && (dir > 0 || doc.scrollTop > 0)) { doc.scrollBy({ top: dir * V.h * .7, behavior: 'smooth' }); return; }
    dir > 0 ? next() : prev();
  });

  addEventListener('touchstart', e => {
    if (e.touches.length > 1) return; const y = e.touches[0].clientY;
    drag.on = true; drag.y0 = drag.y = y; drag.t = performance.now(); drag.vy = 0; drag.pull = 0;
    if (sheet) { drag.mode = 'sheet'; return; }
    if (inDoc()) { drag.mode = 'doc'; drag.top0 = doc.scrollTop; return; }
    drag.mode = 'drag'; sc.tween = null; sc.lock = false; drag.pos0 = sc.pos; drag.i0 = nearest(sc.target); sc.vel = 0;
  }, { passive: true });
  addEventListener('touchmove', e => {
    if (!drag.on) return; const y = e.touches[0].clientY, now = performance.now();
    drag.vy = lerp(drag.vy, (drag.y - y) / Math.max(1, now - drag.t), .5); drag.y = y; drag.t = now;
    if (drag.mode === 'drag') {
      if (e.cancelable) e.preventDefault();
      const i = drag.i0, up = stops[Math.max(0, i - 1)].pos, dn = stops[Math.min(stops.length - 1, i + 1)].pos;
      sc.pos = clamp(drag.pos0 + (drag.y0 - y) * U / V.h, Math.min(drag.pos0, lerp(stops[i].pos, up, .6)) - (i === 0 ? 60 : 0), Math.max(drag.pos0, lerp(stops[i].pos, dn, .6)) + (i === stops.length - 1 ? 60 : 0));
    } else if (drag.mode === 'doc') {
      if (drag.top0 <= 0 && doc.scrollTop <= 0 && y > drag.y0) { drag.pull = y - drag.y0; if (e.cancelable) e.preventDefault(); }
    }
  }, { passive: false });
  const touchEnd = () => {
    if (!drag.on) return; drag.on = false; const dy = drag.y0 - drag.y;
    if (drag.mode === 'drag') {                                   // 모바일: 한 번 쓸면 한 칸
      const dir = Math.abs(dy) > V.h * .07 || (Math.abs(drag.vy) > .45 && Math.abs(dy) > 14) ? Math.sign(dy) : 0;
      const i = clamp(drag.i0 + dir, 0, stops.length - 1);
      sc.lock = true; sc.target = stops[i].pos; sc.vel = clamp(drag.vy * 16 * U / V.h, -30, 30);
      if (i === stops.length - 1) doc.scrollTop = 0;
    } else if (drag.mode === 'doc') { if (drag.pull > 64) prev(); }
    else if (drag.mode === 'sheet') { if (Math.abs(dy) > 70) closeSheet(); }
  };
  addEventListener('touchend', touchEnd); addEventListener('touchcancel', touchEnd);
  addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; pointer.seen = true; pointer.x = e.clientX / V.w; pointer.y = e.clientY / V.h; });
  addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') pointer.down = true; });
  addEventListener('pointerup', () => { pointer.down = false; });
  doc.addEventListener('scroll', () => { if (doc.scrollTop > 0) docTouchT = performance.now(); }, { passive: true });
  /* 포커스가 문서 패널 안으로 들어오면(Tab, 건너뛰기 링크) 패널로 이동 */
  doc.addEventListener('focusin', () => { if (!inDoc() && sc.target !== docPos) go(stops.length - 1, true); });
  $('.skip').addEventListener('click', e => { e.preventDefault(); go(stops.length - 1, true); setTimeout(() => { const c = $('#contact'); doc.scrollTop = c.offsetTop - 40; const f = $('input', c); if (f) f.focus({ preventScroll: true }); }, 2900); });
  $('.brand').addEventListener('click', e => { e.preventDefault(); closeSheet(); go(0, true); });

  /* ---------- 글자 분할(외곽선 먼저, 뒤에 채움) ---------- */
  const titles = $$('.ch .ttl');
  function split(el) {
    const tmp = document.createElement('div'); tmp.innerHTML = el.getAttribute('data-' + lang()) || el.innerHTML;
    el.setAttribute('aria-label', tmp.textContent.replace(/\s+/g, ' ').trim());
    const seg = window.Intl && Intl.Segmenter ? new Intl.Segmenter(lang(), { granularity: 'grapheme' }) : null;
    const build = () => { const f = document.createDocumentFragment(); let i = 0;
      tmp.childNodes.forEach(n => {
        if (n.nodeType !== 3) { f.append(n.cloneNode(true)); return; }
        n.textContent.split(/(\s+)/).forEach(w => { if (!w) return; if (/^\s+$/.test(w)) { f.append(' '); return; }
          const s = document.createElement('span'); s.className = 'w';
          (seg ? [...seg.segment(w)].map(x => x.segment) : [...w]).forEach(ch => { const c = document.createElement('span'); c.className = 'c'; c.style.setProperty('--i', i++); c.textContent = ch; s.append(c); });
          f.append(s); });
      }); return f; };
    el.textContent = '';
    (el.closest('.hero') ? ['fill', 'line'] : ['fill']).forEach(cls => { const s = document.createElement('span'); s.className = cls; s.setAttribute('aria-hidden', 'true'); s.append(build()); el.append(s); });
  }
  titles.forEach(split);

  /* ---------- 히어로 제목: 포인터 주변 원 안에서는 채움이 빠지고 외곽선만 남으며 별자리 점이 뜬다 ---------- */
  const hero = (() => {
    const copy = $('.copy.hero'), h1 = $('.ttl', copy);
    const cv = document.createElement('canvas'); cv.className = 'stars'; cv.setAttribute('aria-hidden', 'true'); copy.append(cv);
    const cx = cv.getContext('2d'); const M = 150; let rect = null, pts = [], r = 0, rv = 0, mx = 0, my = 0, on = false, d = 1;
    function measureHero() {
      const cr = copy.getBoundingClientRect(), hr = h1.getBoundingClientRect(); if (!hr.width) return;
      rect = { x: hr.left, y: hr.top, w: hr.width, h: hr.height }; d = Math.min(2, devicePixelRatio || 1);
      cv.style.left = (hr.left - cr.left - M) + 'px'; cv.style.top = (hr.top - cr.top - M) + 'px';
      cv.style.width = (hr.width + 2 * M) + 'px'; cv.style.height = (hr.height + 2 * M) + 'px';
      cv.width = Math.round((hr.width + 2 * M) * d); cv.height = Math.round((hr.height + 2 * M) * d);
      const n = Math.round(clamp(hr.width * (hr.height + 2 * M) / 3800, 60, 190)); pts = [];
      for (let i = 0; i < n; i++) pts.push({ x: Math.random() * (hr.width + 2 * M), y: Math.random() * (hr.height + 2 * M), s: Math.random(), big: Math.random() < .12 });
    }
    function stepHero() {
      if (!rect || V.mob || !pointer.seen) return;
      const px = pointer.x * V.w - rect.x, py = pointer.y * V.h - rect.y;
      mx += .12 * (px - mx); my += .12 * (py - my);
      const near = on && px > -90 && px < rect.w + 90 && py > -70 && py < rect.h + 70 && fx.reveal > .95;
      const R = clamp(V.w / 1440, .7, 1.25) * 118 * (pointer.down ? 1.9 : 1);
      rv += ((near ? R : 0) - r) * .05; rv *= .6; r = Math.max(0, r + rv);
    }
    function drawHero(t) {
      if (!rect || V.mob) return;
      h1.style.setProperty('--mx', mx.toFixed(1) + 'px'); h1.style.setProperty('--my', my.toFixed(1) + 'px'); h1.style.setProperty('--r', r.toFixed(1) + 'px');
      cx.setTransform(d, 0, 0, d, 0, 0); cx.clearRect(0, 0, cv.width, cv.height); if (r < 2) return;
      const ox = mx + M, oy = my + M, ins = [];
      for (const p of pts) { const x = p.x + 5 * Math.sin(t * .6 + p.s * 40), y = p.y + 5 * Math.cos(t * .5 + p.s * 30), q = Math.hypot(x - ox, y - oy); if (q < r - 3) ins.push([x, y, 1 - q / r, p]); }
      cx.lineWidth = .8;
      for (let i = 0; i < ins.length; i++) for (let j = i + 1; j < ins.length; j++) { const a = ins[i], b = ins[j], q = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (q < 54) { cx.strokeStyle = `rgba(134,214,192,${(.5 * (1 - q / 54) * Math.min(a[2], b[2]) * 3).toFixed(3)})`; cx.beginPath(); cx.moveTo(a[0], a[1]); cx.lineTo(b[0], b[1]); cx.stroke(); } }
      for (const a of ins) { const al = Math.min(1, a[2] * 4) * (.5 + .5 * Math.sin(t * 2 + a[3].s * 50)); cx.fillStyle = a[3].big ? `rgba(216,182,110,${al.toFixed(3)})` : `rgba(244,237,221,${(al * .9).toFixed(3)})`;
        cx.beginPath(); cx.arc(a[0], a[1], a[3].big ? 2.6 : 1.3, 0, 6.2832); cx.fill(); }
      cx.strokeStyle = 'rgba(244,237,221,.22)'; cx.lineWidth = 1; cx.beginPath(); cx.arc(ox, oy, Math.max(0, r - .5), 0, 6.2832); cx.stroke();
    }
    return { measure: measureHero, step: stepHero, draw: drawHero, set: v => { on = v; } };
  })();

  /* ---------- 내비 · 카운터 · 다음 버튼 · 핫스팟 DOM ---------- */
  const T = {
    ch: [['도쿄, 오늘도 같은 창가', '東京、今日も同じ窓辺'], ['비행, 구름 위 두 시간 남짓', 'フライト、雲の上二時間あまり'], ['도착, 청주공항 의전', '到着、清州空港でのお出迎え'], ['괴산, 숲과 호수의 마을', '槐山、森と湖の里'], ['숙소, 한옥 독채', '滞在、韓屋一棟'], ['일정 · 철학 · 상담', '行程 · 理念 · ご相談']],
    stop: ['장면', '場面'], next: ['다음 장면', '次の場面へ'], close: ['닫기', '閉じる'], nav: ['여정 진행', '旅の進行'],
  };
  const tr = (el, pair, attr) => { el.setAttribute('data-ko' + (attr ? '-' + attr : ''), pair[0]); el.setAttribute('data-ja' + (attr ? '-' + attr : ''), pair[1]); };
  const trAll = () => $$('[data-gen]').forEach(el => { const l = lang();
    if (el.hasAttribute('data-' + l + '-aria-label')) el.setAttribute('aria-label', el.getAttribute('data-' + l + '-aria-label'));
    if (el.hasAttribute('data-' + l)) el.innerHTML = el.getAttribute('data-' + l); });
  const mk = (tag, cls, htmlStr) => { const e = document.createElement(tag); if (cls) e.className = cls; if (htmlStr) e.innerHTML = htmlStr; return e; };
  document.addEventListener('langchange', () => { titles.forEach(split); hero.measure(); trAll(); });

  const prog = mk('nav', 'prog'); prog.setAttribute('data-gen', ''); tr(prog, T.nav, 'aria-label');
  const pgs = [];
  for (let i = 0; i <= NCH; i++) {
    const g = mk('div', 'pg');
    const b = mk('button', 'pg-ring', `<svg viewBox="0 0 26 26"><circle class="c0" cx="13" cy="13" r="11"/><circle class="c1" cx="13" cy="13" r="11"/></svg><span class="pg-l">${i < NCH ? CHS[i].label : 'Contact'}</span>`);
    b.type = 'button'; b.setAttribute('data-gen', ''); tr(b, [`${String(i + 1).padStart(2, '0')} ${T.ch[i][0]}`, `${String(i + 1).padStart(2, '0')} ${T.ch[i][1]}`], 'aria-label');
    b.addEventListener('click', () => { closeSheet(); go(i * 3, true); });
    g.append(b); const dots = [];
    if (i < NCH) { const dw = mk('div', 'pg-dots'); for (let k = 0; k < 3; k++) { const d = mk('button', 'pg-dot'); d.type = 'button'; d.setAttribute('data-gen', '');
      tr(d, [`${T.ch[i][0]} ${T.stop[0]} ${k + 1}`, `${T.ch[i][1]} ${T.stop[1]} ${k + 1}`], 'aria-label'); d.addEventListener('click', () => { closeSheet(); go(i * 3 + k); }); dw.append(d); dots.push(d); } g.append(dw); }
    prog.append(g); pgs.push({ g, arc: $('.c1', b), dots, v: -1 });
  }
  const count = mk('p', 'count', `<b>01</b>/ ${String(stops.length).padStart(2, '0')}`); count.setAttribute('aria-hidden', 'true');
  const nextB = mk('button', 'next', '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="23"/><path d="M17 21l7 7 7-7"/></svg>'); nextB.type = 'button'; nextB.setAttribute('data-gen', ''); tr(nextB, T.next, 'aria-label');
  nextB.addEventListener('click', () => { closeSheet(); next(); });
  const hint = mk('p', 'hint', 'Scroll'); hint.setAttribute('aria-hidden', 'true');
  const seam = mk('div', 'seam'); seam.setAttribute('aria-hidden', 'true');
  const hs = mk('div', 'hs');
  document.body.append(prog, count, nextB, hint, hs, seam);

  const ringSvg = r => `<svg viewBox="0 0 ${2 * r + 2} ${2 * r + 2}"><circle class="r0" cx="${r + 1}" cy="${r + 1}" r="${r}"/><circle class="r1" cx="${r + 1}" cy="${r + 1}" r="${r}"/></svg>`;
  /* 괴산 핫스팟 4개 */
  const spots = $('#spots'), spotLis = $$('li', spots);
  const gSpots = mk('div', 'hs-g'); gSpots.innerHTML = '<svg class="hs-route" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline/></svg>';
  spotLis.forEach((li, i) => {
    const h = $('h3', li), b = mk('button', 'ring', ringSvg(55) + `<span data-ko="${h.dataset.ko}" data-ja="${h.dataset.ja}" data-gen>${h.getAttribute('data-' + lang())}</span>`);
    b.type = 'button'; b.style.cssText = `--x:${li.dataset.x};--y:${li.dataset.y};--mx:${li.dataset.mx};--my:${li.dataset.my};--n:${i}`;
    b.addEventListener('click', () => openSheet(spots, i, b)); gSpots.append(b);
  });
  /* 한옥 Queen Pass 3개 */
  const qp = $('#qp'), qpLis = $$('ol li', qp);
  const gQp = mk('div', 'hs-g'); const cap = mk('p', 'hs-cap', 'Queen Pass'); cap.style.cssText = '--x:76;--y:45;--mx:50;--my:21'; cap.setAttribute('aria-hidden', 'true'); gQp.append(cap);
  qpLis.forEach((li, i) => {
    const h = $('h4', li), b = mk('button', 'ring num', ringSvg(34) + `<span>${i + 1}</span>`);
    b.type = 'button'; b.setAttribute('data-gen', ''); tr(b, [`Queen Pass ${i + 1}: ${h.dataset.ko}`, `Queen Pass ${i + 1}: ${h.dataset.ja}`], 'aria-label');
    b.style.cssText = `--x:${66 + i * 10};--y:57;--mx:${26 + i * 24};--my:30;--n:${i}`;
    b.addEventListener('click', () => openSheet(qp, i, b)); gQp.append(b);
  });
  hs.append(gSpots, gQp);
  const qpImg = mk('img', 'qp-img'); qpImg.alt = ''; qpImg.setAttribute('aria-hidden', 'true'); qp.prepend(qpImg);
  function layoutRoute() { $('polyline', gSpots).setAttribute('points', spotLis.map(li => (V.mob ? li.dataset.mx : li.dataset.x) + ',' + (V.mob ? li.dataset.my : li.dataset.y)).join(' ')); }

  /* 시트(핫스팟 상세) */
  let sheetFrom = null, sheetTimer = 0;
  [spots, qp].forEach(s => {
    s.setAttribute('role', 'dialog'); s.setAttribute('aria-modal', 'true');
    const x = mk('button', 'sheet-x', '<svg viewBox="0 0 56 56"><circle cx="28" cy="28" r="27"/><path d="M21 21l14 14M35 21L21 35"/></svg>'); x.type = 'button'; x.setAttribute('data-gen', ''); tr(x, T.close, 'aria-label');
    x.addEventListener('click', () => closeSheet()); s.append(x);
    const lis = s === spots ? spotLis : qpLis, nums = mk('div', 'nums');
    lis.forEach((li, i) => { const b = mk('button', '', String(i + 1)); b.type = 'button'; b.addEventListener('click', () => showPage(s, i)); nums.append(b); });
    (s === qp ? $('.qp-in', s) : s).append(nums); s._lis = lis; s._nums = [...nums.children]; s._x = x;
    s.addEventListener('click', e => { if (e.target === s) closeSheet(); });
  });
  function showPage(s, i) { s._i = i; s._lis.forEach((li, k) => li.classList.toggle('cur', k === i)); s._nums.forEach((b, k) => b.setAttribute('aria-current', String(k === i))); }
  function openSheet(s, i, from) {
    clearTimeout(sheetTimer); if (sheet && sheet !== s) sheet.classList.remove('open', 'closing');
    if (s === qp && !qpImg.getAttribute('src')) qpImg.src = ROOT + 'img/b_card@1200.webp';
    sheet = s; sheetFrom = from; showPage(s, i); s.classList.remove('closing'); s.classList.add('open'); html.classList.add('sheet-open');
    sc.vel = 0; setTimeout(() => s._x.focus({ preventScroll: true }), 60);
  }
  function closeSheet() {
    if (!sheet) return; const s = sheet; sheet = null; s.classList.add('closing'); html.classList.remove('sheet-open');
    sheetTimer = setTimeout(() => s.classList.remove('open', 'closing'), 380);
    if (sheetFrom && document.activeElement && s.contains(document.activeElement)) sheetFrom.focus({ preventScroll: true });
  }
  function stepSheet(dir) { if (sheet) showPage(sheet, (sheet._i + dir + sheet._lis.length) % sheet._lis.length); }
  trAll();

  /* 문서 패널 안 등장 */
  const rv = $$('.doc .eyebrow, .doc .doc-h, .doc .tl li, .doc .note, .doc .quote, .doc .phil-b, .doc .value, .doc .contact-l, .doc .form, .doc .foot');
  rv.forEach(e => e.classList.add('rv'));
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { root: doc, rootMargin: '0px 0px -8% 0px' });

  /* ---------- 크기 ---------- */
  function resize() {
    const idx = nearest(sc.lock || sc.tween ? sc.target : sc.pos);
    measure(); buildStops();
    sc.pos = sc.prev = sc.target = stops[idx].pos; sc.vel = 0; sc.tween = null; sc.lock = false;
    renderer.setPixelRatio(V.dpr); renderer.setSize(V.w, V.h, false);
    const w = Math.round(V.w * V.dpr), h = Math.round(V.h * V.dpr);
    RT.forEach(r => r.setSize(w, h)); comp.uniforms.uRes.value.set(w, h); comp.uniforms.uMobile.value = V.mob ? 1 : 0;
    CHS.forEach(c => { c.cam.aspect = V.w / V.h; c.cam.updateProjectionMatrix(); c.pt.forEach(p => { p.material.uniforms.uScale.value = h / 900; }); });
    assetKey = ''; layoutRoute(); hero.measure();
  }
  let rzT = 0; addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(resize, 120); });
  resize();

  /* ---------- 챕터 한 장 그리기 ---------- */
  function drawChapter(c, rt, q, time) {
    const wv = HV * V.w / V.h, ex = (pointer.ex - .5) * 2, ey = (pointer.ey - .5) * 2;
    const ORBX = V.mob ? .34 : .62, ORBY = V.mob ? .26 : .36;
    c.cam.position.set(ex * ORBX, -ey * ORBY, CAMZ - fx.open * 1.1); c.cam.lookAt(0, 0, 0);
    const expo = kf(q, c.expo, 1);
    const Ls = c.layers; let cover = false;
    for (let i = Ls.length - 1; i >= 0; i--) {
      const L = Ls[i]; let op = L.a ? smooth(L.a[0], L.a[1], q) : 1;
      if (L.k === 'seq') {
        if (L.fs) { L.fs.progress(clamp(kf(q, L.p), 0, 1)); if (L.fs.drawn !== L.last) { L.last = L.fs.drawn; L.tex.needsUpdate = true; } L.ready = L.fs.drawn >= 0; }
        L.fade = L.ready ? 1 : 0;
      } else L.fade = L.ready ? Math.min(1, L.fade + .04) : 0;
      op *= L.fade; L.op = op;
      const vis = op > .002 && !cover; L.mesh.visible = vis; if (op > .998) cover = true; if (!vis) continue;
      const I = L.k === 'seq' ? L.aspect : 16 / 9, os = 1.08;
      let W, H; if (wv / HV > I) { W = wv * os; H = W / I; } else { H = HV * os; W = H * I; }
      const s = V.mob ? lerp(1, kf(q, L.sc, 1), .35) : kf(q, L.sc, 1); W *= s; H *= s;
      let ox = V.mob ? 0 : kf(q, L.ox, 0) * W;
      if (V.mob && L.k === 'still' && L.fx != null) { const lim = Math.max(0, (W - wv * 1.1) / 2); ox = clamp((.5 - L.fx) * W, -lim, lim); }
      const z = L.k === 'still' ? kf(q, L.z, 0) : 0;
      L.mesh.scale.set(W, H, 1); L.mesh.position.set(ox, 0, z);
      const u = L.mat.uniforms; u.uOpacity.value = op; u.uCam.value = CAMZ - z; u.uOff.value.set(ox / W, 0); u.uExpo.value = expo;
      u.uPx.value.set(wv / (W * V.w), HV / (H * V.h)); u.uBlurAll.value = fx.open * 7;
      if (L.k === 'still') {
        u.uAmp.value = L.amp * (V.mob ? .8 : 1);
        if (L.dd && pointer.seen) {                              // 초점이 포인터 아래의 깊이를 따라간다
          let pu = .5 + (pointer.ex - .5) * wv / W - ox / W; const pv = .5 + (pointer.ey - .5) * HV / H; if (L.flip) pu = 1 - pu;
          const xi = clamp(Math.round(pu * L.dw), 0, L.dw - 1), yi = clamp(Math.round(pv * L.dh), 0, L.dh - 1);
          L.fo += .05 * (lerp(L.focus, L.dd[(yi * L.dw + xi) * 4] / 255, .6) - L.fo);
        }
        u.uFocus.value = L.fo; u.uBlur.value = V.mob ? 3.5 : 4.8;
      }
    }
    c.grp.rotation.y = ex * .05; c.grp.rotation.x = ey * .03;
    c.pt.forEach(p => { p.material.uniforms.uTime.value = time; });
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(c.scene, c.cam);
  }

  /* ---------- 한 프레임 ---------- */
  const ui = { copy: null, idx: -1, spots: null, qp: null, doc: '' };
  const copies = {}; $$('.ch .copy').forEach(e => { copies[e.dataset.copy] = e; });
  function draw(now) {
    const time = now / 1000, posU = sc.pos / U, cu = comp.uniforms;
    /* 화면에 걸친 챕터만 렌더(최대 2장) */
    const vis = []; const bleed = slope + .012;
    for (let i = 0; i < NCH; i++) { const c = CHS[i], yt = c.top - posU, yb = yt + c.size; if (yt - bleed < 1 && yb + bleed > 0) vis.push(i); }
    if (!vis.length) vis.push(NCH - 1);
    const A = CHS[vis[0]], B = vis.length > 1 ? CHS[vis[1]] : null;
    const qa = qOf(A, posU); drawChapter(A, RT[0], qa, time);
    cu.tA.value = RT[0].texture; cu.uScrimA.value = kf(qa, A.scrim, 0); cu.uCenterA.value = kf(qa, A.center, 0);
    if (B) { const qb = qOf(B, posU); drawChapter(B, RT[1], qb, time); cu.tB.value = RT[1].texture; cu.uScrimB.value = kf(qb, B.scrim, 0); cu.uCenterB.value = kf(qb, B.center, 0); cu.uEdge.value = B.top - posU; cu.uHasB.value = 1; }
    else { cu.tB.value = RT[0].texture; cu.uHasB.value = 0; }
    cu.uSlope.value = slope; cu.uReveal.value = fx.reveal; cu.uDim.value = fx.dim; cu.uSeam.value = .35 + .65 * sc.speed;
    renderer.setRenderTarget(null); renderer.render(quadScene, quadCam);

    /* 문서 패널의 사선 가장자리(같은 기울기) */
    const de = NCH * 3 - posU;                                     // 패널 윗변의 화면 내 위치(화면 높이 비율)
    const st = de - slope > 1.02 ? 'far' : (Math.abs(sc.pos - docPos) < 1.5 && !sc.tween ? 'full' : 'near');
    if (st === 'near') {
      doc.style.setProperty('--yl', ((de + slope) * V.h).toFixed(1) + 'px'); doc.style.setProperty('--yr', ((de - slope) * V.h).toFixed(1) + 'px');
      seam.style.opacity = '1'; seam.style.transform = `translateY(${(de * V.h).toFixed(1)}px) rotate(${Math.atan2(-2 * slope * V.h, V.w).toFixed(4)}rad)`;
    } else seam.style.opacity = '0';
    if (st !== ui.doc) { ui.doc = st; doc.classList.toggle('near', st !== 'far'); doc.classList.toggle('full', st === 'full'); html.classList.toggle('in-doc', st === 'full'); if (st !== 'far' && !ui.obs) { ui.obs = true; rv.forEach(e => io.observe(e)); } }

    /* 글 · 내비 */
    const ni = nearest(sc.pos), s = stops[ni]; let cp = '';
    if (s.ch < NCH) { const c = CHS[s.ch]; if (posU >= c.top + c.u[0] - .07 && posU <= c.top + c.u[2] + .07) cp = s.copy; }
    if (fx.reveal < .25 || sheet) cp = '';
    if (cp !== ui.copy) { ui.copy = cp; for (const k in copies) copies[k].classList.toggle('on', k === cp); hint.classList.toggle('on', cp === 'hero'); hero.set(cp === 'hero'); if (cp === 'hero') hero.measure(); }
    const li = nearest(sc.lock || sc.tween ? sc.target : sc.pos);
    if (li !== ui.idx) { ui.idx = li; count.firstChild.textContent = String(li + 1).padStart(2, '0'); nextB.classList.toggle('off', li === stops.length - 1);
      pgs.forEach((p, i) => { p.g.classList.toggle('on', i === stops[li].ch); p.dots.forEach((d, k) => d.classList.toggle('on', i === stops[li].ch && k === stops[li].k)); }); }
    pgs.forEach((p, i) => { const c = CHS[i]; const v = c ? clamp((posU - c.top - c.u[0]) / (c.u[2] - c.u[0]), 0, 1) : clamp(1 - de, 0, 1); if (p.v !== v) { p.v = v; p.arc.style.strokeDashoffset = (69.1 * (1 - v)).toFixed(2); } });
    const sOn = !sheet && cp === 'goesan' && s.k >= 1 && Math.abs(sc.pos - s.pos) < .32 * U;
    if (sOn !== ui.spots) { ui.spots = sOn; gSpots.classList.toggle('on', sOn); }
    const qOn = !sheet && cp === 'stay' && s.k === 2 && Math.abs(sc.pos - s.pos) < .32 * U;
    if (qOn !== ui.qp) { ui.qp = qOn; gQp.classList.toggle('on', qOn); }
    hero.draw(time);
  }

  /* ---------- 루프: 60Hz 고정 스텝 적분, 탭이 가려지면 정지 ---------- */
  let last = 0, acc = 0, raf = 0;
  const stat = { n: 0, sum: 0, avg: 0, max: 0, slow: 0, t0: 0, log: [] };
  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    if (!last) last = now; const dt = now - last; last = now;
    acc += Math.min(100, dt); let n = 0;
    while (acc >= 1000 / 60 && n++ < 6) { step(now); acc -= 1000 / 60; }
    manageAssets(); draw(now);
    if (dt > 0 && dt < 200 && fx.reveal > .99) { stat.n++; stat.sum += dt; stat.max = Math.max(stat.max, dt); if (stat.rec) stat.log.push(dt);
      if (stat.n >= 90) { stat.avg = stat.sum / stat.n;
        if (stat.avg > 22 && now - stat.t0 > 3000 && qStep < QSTEPS.length - 1) { if (++stat.slow >= 2) { qStep++; stat.slow = 0; stat.t0 = now; resize(); } } else if (stat.avg <= 22) stat.slow = 0;
        stat.n = stat.sum = stat.max = 0; } }
  }
  document.addEventListener('visibilitychange', () => { cancelAnimationFrame(raf); last = 0; acc = 0; if (!document.hidden && running) raf = requestAnimationFrame(frame); });

  /* ---------- 프리로더 → 인트로 ---------- */
  const arc = $('#preArc'), num = $('#preNum'); let done = 0; const total = 3;
  const tick = () => { done++; const p = done / total; arc.style.strokeDashoffset = (326.7 * (1 - p)).toFixed(1); num.textContent = Math.round(p * 100); };
  const fonts = (document.fonts && document.fonts.ready ? Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 3500))]) : Promise.resolve()).then(tick);
  manageAssets();
  const first = Promise.race([CHS[0].promise, new Promise(r => setTimeout(r, 9000))]).then(tick);
  Promise.all([fonts, first]).then(() => {
    tick(); clearTimeout(window.__glTimer);
    raf = requestAnimationFrame(frame);
    setTimeout(() => {
      html.classList.remove('loading'); hero.measure();
      const t0 = performance.now(); (function up() { const k = clamp((performance.now() - t0 - 350) / 2600, 0, 1); fx.reveal = 1 - Math.pow(1 - k, 4); if (k < 1) requestAnimationFrame(up); })();
    }, 450);
  });

  /* 계측용 */
  window.__cr = { sc, V, stat, fx, get stops() { return stops; }, go, next, prev, CHS,
    state: () => ({ pos: sc.pos, vel: sc.vel, target: sc.target, idx: nearest(sc.pos), slope, reveal: fx.reveal, dpr: V.dpr, avg: stat.avg }),
    seq: () => CHS.flatMap(c => c.layers.filter(L => L.k === 'seq' && L.fs).map(L => ({ n: L.n, drawn: L.fs.drawn, target: L.fs.target(), count: L.count, op: +L.op.toFixed(3) }))),
    sample: () => { draw(performance.now()); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, out = [], b = new Uint8Array(4);
      for (let y = 1; y < 12; y++) for (let x = 1; x < 20; x++) { gl.readPixels(Math.round(w * x / 20), Math.round(h * y / 12), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); out.push(b[0], b[1], b[2]); } return out; } };
}
