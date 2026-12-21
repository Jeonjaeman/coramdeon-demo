/* Coramdeon 시안 01: 고정 WebGL 캔버스 한 장 + 연속 값 uChapter 하나로 여정 5씬을 잇는다.
 * 섹션마다 uChapter가 1씩 오르고, 모든 재질이 그 값의 구간에서 등장·퇴장을 정한다. */
import * as THREE from 'three';
import { SeqTex } from './seqtex.js';
import * as SH from './shaders.js';
import { initText } from './text.js';

const html = document.documentElement;
const clamp01 = v => Math.min(1, Math.max(0, v));
const sstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const toStatic = () => { html.classList.remove('gl', 'loading'); html.classList.add('static'); };

if (html.classList.contains('gl')) { try { boot(); } catch (e) { console.warn('[coramdeon] WebGL 초기화 실패, 정지 화면으로 대체', e); toStatic(); } }

function boot() {
  const canvas = document.getElementById('gl'), wrap = document.getElementById('gl-wrap');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!renderer.capabilities.isWebGL2) throw new Error('webgl2');
  renderer.autoClear = false;
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); toStatic(); });

  const FS = window.FrameScrub || { lite: false, pick: (n, r) => ({ base: r + 'seq/' + n + '/pc/', count: 120, mobile: false }) };
  const MOBILE = !!FS.pick('v5_hanok', '../shared/').mobile;
  const FINE = matchMedia('(hover: hover) and (pointer: fine)').matches && !MOBILE;
  const IMG = '../shared/img/';
  const FOV = 50, S = 22, DMIN = 72, LOCKD = 80;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 1200);
  const camAt = (ch, v) => v.set(2.2 * Math.sin(ch * 1.05 + .4), 1.3 * Math.sin(ch * .8 + 1.), -S * ch);

  /* 공용 노이즈 256² (타일 가능한 값 노이즈, 채널마다 주파수 대역이 다름) */
  const tNoise = (() => {
    let seed = 20261221; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    const N = 256, d = new Uint8Array(N * N * 4), q = t => t * t * t * (t * (t * 6 - 15) + 10);
    [[4, 8, 16], [8, 16, 32], [16, 32, 64]].forEach((oct, c) => {
      const w = [.5, .3, .2], g = oct.map(n => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = rnd(); return a; });
      let lo = 1, hi = 0; const buf = new Float32Array(N * N);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        let v = 0;
        for (let o = 0; o < 3; o++) {
          const n = oct[o], a = g[o], fx = x / N * n, fy = y / N * n, x0 = fx | 0, y0 = fy | 0, tx = q(fx - x0), ty = q(fy - y0), x1 = (x0 + 1) % n, y1 = (y0 + 1) % n;
          v += w[o] * ((a[y0 * n + x0] * (1 - tx) + a[y0 * n + x1] * tx) * (1 - ty) + (a[y1 * n + x0] * (1 - tx) + a[y1 * n + x1] * tx) * ty);
        }
        buf[y * N + x] = v; lo = Math.min(lo, v); hi = Math.max(hi, v);
      }
      for (let i = 0; i < N * N; i++) d[i * 4 + c] = Math.round((buf[i] - lo) / (hi - lo) * 255);
    });
    for (let i = 0; i < N * N; i++) d[i * 4 + 3] = 255;
    const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
  })();

  const U = { uChapter: { value: 0 }, uTime: { value: 0 }, uRatio: { value: 1 }, uRes: { value: new THREE.Vector2(1, 1) }, tNoise: { value: tNoise }, tTrail: { value: null }, uTrailOn: { value: 0 } };

  const loader = new THREE.TextureLoader();
  const loadTex = (url, wrapX) => new Promise((res, rej) => loader.load(url, t => { t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; if (wrapX) t.wrapS = wrapX; res(t); }, undefined, rej));

  /* 마우스 잔상 (가는 포인터에서만) */
  const mouse = new THREE.Vector2(0, 0), mouseL = new THREE.Vector2(0, 0), mouseUv = new THREE.Vector2(.5, .5), mouseUvL = new THREE.Vector2(.5, .5), mouseVel = new THREE.Vector2();
  let mouseMoved = 0;
  const fsGeo = new THREE.PlaneGeometry(2, 2), fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const trail = FINE ? (() => {
    const opt = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    const rt = [new THREE.WebGLRenderTarget(256, 256, opt), new THREE.WebGLRenderTarget(256, 256, opt)];
    const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: SH.FS_VERT, fragmentShader: SH.TRAIL_FRAG,
      uniforms: { tPrev: { value: null }, tNoise: U.tNoise, uPoint: { value: new THREE.Vector2(.5, .5) }, uVel: { value: new THREE.Vector2() }, uRatio: U.uRatio, uForce: { value: 0 }, uTime: U.uTime } });
    const quad = new THREE.Mesh(fsGeo, mat); quad.frustumCulled = false; let i = 0;
    U.uTrailOn.value = 1; U.tTrail.value = rt[0].texture;
    return { update(dt) {
      const prevX = mouseUvL.x, prevY = mouseUvL.y;
      mouseUvL.lerp(mouseUv, Math.min(1, dt * 9));
      mouseVel.set((mouseUvL.x - prevX) / Math.max(dt, .001), (mouseUvL.y - prevY) / Math.max(dt, .001));
      mat.uniforms.uPoint.value.copy(mouseUvL); mat.uniforms.uVel.value.copy(mouseVel).multiplyScalar(.2);
      mat.uniforms.uForce.value = Math.min(1, mouseVel.length() * 1.6) * mouseMoved;
      const w = rt[i % 2], r = rt[(i + 1) % 2]; i++;
      mat.uniforms.tPrev.value = r.texture;
      renderer.setRenderTarget(w); renderer.render(quad, fsCam); renderer.setRenderTarget(null);
      U.tTrail.value = w.texture;
    } };
  })() : null;
  if (FINE) addEventListener('pointermove', e => { mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); mouseUv.set(e.clientX / innerWidth, 1 - e.clientY / innerHeight); mouseMoved = 1; }, { passive: true });

  /* 배경 */
  const bgU = { uChapter: U.uChapter, uTime: U.uTime, uRatio: U.uRatio, tNoise: U.tNoise, uDark: { value: 0 }, uTall: { value: 1 }, uRidgeOk: { value: 0 }, uHanjiOk: { value: 0 }, tHanji: { value: null }, tRidge: { value: null } };
  const bg = new THREE.Mesh(fsGeo, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: SH.FS_VERT, fragmentShader: SH.BG_FRAG, uniforms: bgU }));
  bg.frustumCulled = false; bg.renderOrder = -1000; scene.add(bg);
  let paperReq = false;
  const loadPaper = () => { if (paperReq) return; paperReq = true;
    loadTex(IMG + 'b_ridge@1200.webp', THREE.MirroredRepeatWrapping).then(t => { bgU.tRidge.value = t; bgU.uRidgeOk.value = 1; }).catch(() => { });
    loadTex(IMG + 'b_hanji@1200.webp', THREE.MirroredRepeatWrapping).then(t => { t.wrapT = THREE.MirroredRepeatWrapping; bgU.tHanji.value = t; bgU.uHanjiOk.value = 1; }).catch(() => { }); };

  /* 사진·프레임 평면 */
  const P = MOBILE;
  const CFG = [
    { id: 'tokyo', map: P ? 's1_tokyo_p' : 's1_office', portrait: P, depth: !P, from: -9, out: .84, outAxis: [0, .28, 0, 0], cloud: [.955, .93, .885], shade: [-1, .46, .16], shadeCol: [.03, .04, .08], amp: .26, vig: .55 },
    { id: 'flight', seq: 'v2_flight', from: .78, out: 1.44, f0: .95, f1: 1.42, outAxis: [0, .22, 0, 0], cloud: [1, .985, .955], shade: [-1, .34, 0], shadeCol: [.97, .945, .9], vig: .15 },
    { id: 'aerial', map: 's2_aerial', depth: true, from: 1.38, out: 1.97, outAxis: [0, 0, 0, .04], noise: .15, band: .08, cloud: [1, .985, .955], shade: [0, 0, 0], shadeCol: [1, 1, 1], amp: .2, vig: .15, hi: true },
    { id: 'doors', map: 's3_doors', depth: true, from: 1.9, in: 1.97, inAxis: [0, 0, 0, 0], out: 2.46, outAxis: [0, 0, .26, 0], cloud: [1, .975, .92], shade: [-1, .68, 0], shadeCol: [.965, .94, .895], amp: .24, vig: .2, hi: true },
    { id: 'van', map: P ? 's3_airport_p' : 's3_van', portrait: P, depth: !P, from: 2.4, out: 2.9, outAxis: [0, .24, 0, 0], cloud: [.95, .925, .875], shade: [0, 0, 0], shadeCol: [0, 0, 0], amp: .2, vig: .3, hi: true },
    { id: 'lake', map: P ? 's4_goesan_p' : 's4_lake', portrait: P, depth: !P, from: 3.1, in: 3.16, inAxis: [0, -.12, 0, .12], out: 3.9, outAxis: [0, .26, 0, 0], cloud: [.93, .925, .9], cloudOut: [.5, .54, .64], shade: [1, .34, .12], shadeCol: [.03, .07, .06], amp: .22, vig: .35, hi: true,
      water: P ? [1, .5, -1, 0] : [1, .46, .2, .5], fog: .17, fogCol: [.93, .94, .9] },
    { id: 'gate', seq: 'v5_hanok', from: 3.84, out: 4.6, f0: 4.04, f1: 4.58, outAxis: [0, 0, .14, 0], cloud: [1, .93, .8], band: .1, soft: .2, noise: .08, cloudAmt: .12, shade: [-1, .5, .1], shadeCol: [.025, .03, .055], vig: .5 },
    { id: 'court', map: 's5_courtyard', depth: true, focus: .62, from: 4.54, out: 4.95, outAxis: [0, .26, 0, 0], cloud: [.952, .93, .882], shade: [0, .08, 0], shadeCol: [.03, .03, .05], amp: .2, vig: .45, hi: true },
  ];

  let VW = 1, VH = 1; const log = [];
  const tmp = new THREE.Vector3(), fwd = new THREE.Vector3();
  class Plane {
    constructor(c, idx) {
      this.c = c; this.idx = idx; this.req = 0; this.ready = false; this.tok = 0; this.tex = []; this.seq = null; this.hiReq = false;
      this.aspect = c.seq ? (P ? 9 / 16 : 16 / 9) : (c.portrait ? 9 / 16 : 16 / 9);
      const flat = !!c.seq;
      const geo = flat ? new THREE.PlaneGeometry(1, 1) : (c.depth ? new THREE.PlaneGeometry(1, 1, 208, 117) : new THREE.PlaneGeometry(1, 1, 8, 48));
      const ax = c.outAxis, ia = c.inAxis || [0, 0, 0, 0], nz = c.noise || .13;
      this.maxDelay = Math.abs(ax[0]) + Math.abs(ax[1]) + ax[2] + ax[3] + nz + (c.soft || 0);
      const u = this.u = {
        uChapter: U.uChapter, uTime: U.uTime, uRatio: U.uRatio, uRes: U.uRes, tNoise: U.tNoise, tTrail: U.tTrail, uTrailOn: U.uTrailOn,
        tMap: { value: null }, tDepth: { value: null }, uRef: { value: new THREE.Vector3() },
        uAmp: { value: flat ? 0 : (c.depth ? c.amp : .12) }, uHasDepth: { value: 0 }, uPseudo: { value: c.depth ? 0 : 1 },
        uFade: { value: 0 }, uIn: { value: c.in ?? -99 }, uOut: { value: c.out }, uFlipY: { value: flat ? 1 : 0 }, uNoiseAmp: { value: nz },
        uInAxis: { value: new THREE.Vector4(...ia) }, uOutAxis: { value: new THREE.Vector4(...ax) }, uWater: { value: new THREE.Vector4(...(c.water || [0, 0, 0, 0])) },
        uCloud: { value: new THREE.Vector3(...c.cloud) }, uFog: { value: c.fog || 0 }, uFogCol: { value: new THREE.Vector3(...(c.fogCol || [1, 1, 1])) },
        uShade: { value: new THREE.Vector3(...c.shade) }, uShadeCol: { value: new THREE.Vector3(...c.shadeCol) }, uVig: { value: c.vig || 0 }, uSoft: { value: c.soft || .055 }, uCloudAmt: { value: c.cloudAmt ?? 1 }, uBand: { value: c.band || .18 }, uMouseUv: { value: new THREE.Vector2() },
      };
      const m = this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthTest: !flat, depthWrite: !flat, vertexShader: SH.PLANE_VERT, fragmentShader: SH.PLANE_FRAG, uniforms: u }));
      m.frustumCulled = false; m.visible = false; m.renderOrder = -idx;
      if (!flat) m.onBeforeRender = r => { r.state.buffers.depth.setMask(true); r.clearDepth(); };   // 깊이 쓰기가 꺼진 재질 뒤에는 clear가 먹지 않으므로 마스크를 먼저 켠다   // 평면끼리는 그리는 순서로만 겹치고, 한 평면 안의 접힘만 깊이로 가린다
      scene.add(m);
    }
    layout() {
      const c = this.c, t = Math.tan(FOV * Math.PI / 360), va = VW / VH, ia = this.aspect, fx = c.focus ?? .5;
      if (c.seq) {
        const h = 2 * t * LOCKD * 1.01, w = h * va, ph = Math.max(h, w / ia), pw = ph * ia;
        this.mesh.scale.set(pw, ph, 1); this.shift = (.5 - fx) * (pw - w); return;
      }
      const vs = Math.max(c.from, 0), cRef = vs + (c.out - vs) * .3, zP = -S * (c.out + .42) - DMIN;
      const R = camAt(cRef, this.u.uRef.value), b = S * (cRef - vs), D = R.z - zP, sMin = 1 - this.u.uAmp.value;
      const hh = t * (D + b / sMin) * 1.07 + 1.6, hw = hh * va, ph = Math.max(2 * hh, 2 * hw / ia), pw = ph * ia;
      this.mesh.scale.set(pw, ph, 1); this.mesh.position.set(R.x + (.5 - fx) * (pw - 2 * hw), R.y, zP);
    }
    url(hi) { const c = this.c; return IMG + c.map + (c.portrait ? '.webp' : (hi ? '.webp' : '@1200.webp')); }
    load() {
      const c = this.c, tok = ++this.tok; this.req = 1; log.push('load ' + c.id + ' @' + U.uChapter.value.toFixed(2));
      if (c.seq) {
        const o = FS.pick(c.seq, '../shared/');
        this.seq = new SeqTex({ base: o.base, count: o.count, lite: !!FS.lite, onFirst: () => { if (tok === this.tok) { this.seq.set(this.seqP || 0); this.ready = true; } } });
        this.u.tMap.value = this.seq.tex; return;
      }
      const jobs = [loadTex(this.url(false))];
      if (c.depth) jobs.push(loadTex(IMG + 'depth/' + c.map + '.png'));
      Promise.all(jobs).then(([m, d]) => {
        if (tok !== this.tok) { m.dispose(); d && d.dispose(); return; }
        this.tex.push(m); this.u.tMap.value = m;
        if (d) { this.tex.push(d); this.u.tDepth.value = d; this.u.uHasDepth.value = 1; }
        this.ready = true;
      }).catch(() => { this.req = 0; });
    }
    loadHi() {
      this.hiReq = true; const tok = this.tok;
      loadTex(this.url(true)).then(m => {
        if (tok !== this.tok) { m.dispose(); return; }
        const old = this.u.tMap.value; this.u.tMap.value = m; this.tex.push(m);
        const i = this.tex.indexOf(old); if (i >= 0) this.tex.splice(i, 1); old && old.dispose(); this.hi = true;
      }).catch(() => { });
    }
    unload() {
      log.push('unload ' + this.c.id + ' @' + U.uChapter.value.toFixed(2)); this.tok++; this.req = 0; this.ready = false; this.hiReq = false; this.hi = false; this.u.uFade.value = 0; this.mesh.visible = false;
      this.tex.forEach(t => t.dispose()); this.tex = [];
      if (this.seq) { this.seq.destroy(); this.seq = null; }
      this.u.tMap.value = null; this.u.tDepth.value = null; this.u.uHasDepth.value = 0;
    }
    update(ch, dt) {
      const c = this.c;
      const need = ch > c.from - .7 && ch < c.out + .95;
      if (need && !this.req) this.load();
      else if (this.req && (ch > c.out + 1.5 || ch < c.from - 1.4)) this.unload();
      if (this.ready && c.hi && !this.hiReq && !c.portrait && VW * renderer.getPixelRatio() > 1300 && ch > c.from - .3) this.loadHi();
      if (c.seq) { this.seqP = (ch - c.f0) / (c.f1 - c.f0); if (this.seq && this.ready) this.seq.set(this.seqP); }
      this.u.uFade.value = this.ready ? Math.min(1, this.u.uFade.value + dt * 1.8) : 0;
      if (c.cloudOut) this.u.uCloud.value.fromArray(ch > (c.in + c.out) / 2 ? c.cloudOut : c.cloud);
      const vis = this.ready && ch > c.from - .03 && ch < c.out + this.maxDelay + .09;
      this.mesh.visible = vis && !(window.__mfHide && window.__mfHide[c.id]);
      if (vis && c.seq) {
        camera.getWorldDirection(fwd);
        this.mesh.position.copy(camera.position).addScaledVector(fwd, LOCKD); this.mesh.quaternion.copy(camera.quaternion);
        this.mesh.translateX(this.shift || 0);
        this.u.uMouseUv.value.set(-mouseL.x * .004, -mouseL.y * .004);
      }
    }
  }
  const planes = CFG.map((c, i) => new Plane(c, i));

  /* 구름 쿼드: 카메라 앞쪽 가상 거리에서 다가와 지나간다 */
  const cloudGeo = new THREE.PlaneGeometry(1, 1);
  const mkCloud = (seed, a, b, flow) => {
    const m = new THREE.Mesh(cloudGeo, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, vertexShader: SH.CLOUD_VERT, fragmentShader: SH.CLOUD_FRAG,
      uniforms: { uTime: U.uTime, uRes: U.uRes, tNoise: U.tNoise, tTrail: U.tTrail, uTrailOn: U.uTrailOn, uSeed: { value: seed }, uAlpha: { value: 0 }, uFlow: { value: new THREE.Vector2(...flow) }, uColA: { value: new THREE.Vector3(...a) }, uColB: { value: new THREE.Vector3(...b) } } }));
    m.frustumCulled = false; m.visible = false; m.renderOrder = 20; scene.add(m); return m;
  };
  let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const flightClouds = [];
  const nFly = MOBILE ? 5 : 8;
  for (let i = 0; i < nFly; i++) {
    const z = 44 + i * (100 / nFly) + rnd() * 8, side = i % 2 ? 1 : -1;
    flightClouds.push({ m: mkCloud(rnd() * 9, [.8, .83, .88], [1, .99, .965], [.006, .002]), z, x: side * (18 + rnd() * 52) * (MOBILE ? .45 : 1), y: -46 + rnd() * 22, w: 120 + rnd() * 50, h: 52 + rnd() * 22, a: .8 });
  }
  [[164, 6, -6], [180, -10, 2]].forEach(([z, x, y]) => flightClouds.push({ m: mkCloud(rnd() * 9, [.9, .9, .89], [1, .985, .95], [.008, .003]), z, x, y, w: 300, h: 190, a: .78, far: [30, 66] }));
  const mists = [];
  for (let i = 0; i < (MOBILE ? 2 : 4); i++) mists.push({ m: mkCloud(rnd() * 9, [.86, .89, .86], [.97, .975, .95], [.012 + i * .004, 0]), z: 44 + i * 9, x: (i % 2 ? 30 : -34) * (MOBILE ? .3 : 1), y: -15 + i * 2, w: 190, h: 26 + i * 4, a: .3 });

  /* 금빛 먼지 (PC만) */
  const dust = FINE ? (() => {
    const n = 150, pos = new Float32Array(n * 3), seedA = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { pos[i * 3] = (rnd() - .5) * 130; pos[i * 3 + 1] = 0; pos[i * 3 + 2] = -24 - rnd() * 70; for (let k = 0; k < 4; k++) seedA[i * 4 + k] = rnd(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seedA, 4));
    const u = { uTime: U.uTime, uScale: { value: 1 }, uAlpha: { value: 0 } };
    const p = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: SH.DUST_VERT, fragmentShader: SH.DUST_FRAG, uniforms: u }));
    p.frustumCulled = false; p.renderOrder = 30; p.visible = false; scene.add(p); return { p, u };
  })() : null;

  /* 스크롤과 챕터 */
  const lenis = new window.Lenis({ lerp: .1, smoothWheel: true });
  window.__lenis = lenis;
  const gsap = window.gsap, ST = window.ScrollTrigger;
  gsap.registerPlugin(ST); if (window.CustomEase) gsap.registerPlugin(window.CustomEase);
  lenis.on('scroll', ST.update);
  const chapters = [...document.querySelectorAll('[data-chapter]')].map(el => ({ el }));
  const qp = document.querySelector('.ch-qp'); let qpTop = 0, qpH = 1, lastW = 0, lastH = 0;
  function measure(force) {
    const w = wrap.clientWidth, h = wrap.clientHeight, vh = innerHeight, sy = scrollY;
    chapters.forEach((c, i) => { const r = c.el.getBoundingClientRect(), top = r.top + sy; c.start = i === 0 ? top : top - vh; c.nEnd = Math.max(c.start + 1, top + r.height - vh); });
    const qr = qp.getBoundingClientRect(); qpTop = qr.top + sy; qpH = qr.height;
    if (!force && w === lastW && Math.abs(h - lastH) < 2) return;
    lastW = w; lastH = h; VW = w; VH = h;
    const dpr = Math.min(devicePixelRatio || 1, MOBILE ? 1.5 : 2);
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    U.uRes.value.set(w * dpr, h * dpr); U.uRatio.value = w / h;
    if (dust) dust.u.uScale.value = h * dpr / 900;
    planes.forEach(p => p.layout());
  }
  addEventListener('resize', () => measure());
  new ResizeObserver(() => measure()).observe(document.querySelector('main'));

  /* UI 톤, 여정 표시, 커서 */
  const cnav = document.querySelector('.cnav'), cnavA = [...cnav.querySelectorAll('a')]; let tone = '', navOn = -2;
  const cursor = document.querySelector('.cursor'); const cur = { x: innerWidth / 2, y: innerHeight / 2, tx: innerWidth / 2, ty: innerHeight / 2 };
  if (FINE) {
    addEventListener('pointermove', e => { cur.tx = e.clientX; cur.ty = e.clientY; }, { passive: true });
    document.addEventListener('pointerover', e => cursor.classList.toggle('on', !!e.target.closest('a,button,label,input,textarea')));
  }

  let lerped = scrollY, last = performance.now(), raf = 0, started = false, ch = 0;
  const stat = { n: 0, sum: 0, max: 0, over: 0 };
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const raw = (now - last) / 1000; last = now;
    const dt = Math.min(.06, raw);
    if (raw < .5) { stat.n++; stat.sum += raw * 1000; stat.max = Math.max(stat.max, raw * 1000); if (raw > .0225) stat.over++; }
    lenis.raf(now);
    const sy = Math.max(0, lenis.scroll || 0);
    lerped += (sy - lerped) * Math.min(1, dt * 2.6);          // Lenis 위에 한 번 더 감쇠: 카메라가 손보다 반 박자 늦게 따라온다
    if (Math.abs(sy - lerped) < .05) lerped = sy;
    ch = 0; for (const c of chapters) ch += clamp01((lerped - c.start) / (c.nEnd - c.start));
    U.uChapter.value = ch; U.uTime.value = now / 1000;

    // 카메라: 앞으로만 나아가는 경로 + 마우스 패럴랙스(느리게 따라옴)
    camAt(ch, camera.position); camera.rotation.set(0, 0, 0);
    if (FINE) {
      mouseL.lerp(mouse, Math.min(1, dt * 1.4));
      camera.position.x += mouseL.x * 1.5; camera.position.y += mouseL.y * .9;
      camera.rotation.set(-mouseL.y * .007, mouseL.x * .011, 0);
    }
    camera.updateMatrixWorld();

    if (ch > 2.1) loadPaper();
    const vh = innerHeight;
    const dark = clamp01((sy + vh * .4 - qpTop) / (vh * .36)) * clamp01((qpTop + qpH - sy - vh * .62) / (vh * .36));
    bgU.uDark.value = dark; bgU.uTall.value = 1 - sstep(4, 4.9, ch);
    for (const p of planes) p.update(ch, dt);

    // 비행 구간 구름
    const fa = sstep(1.46, 1.6, ch) * (1 - sstep(2.1, 2.24, ch));
    const travel = (ch - 1.5) * 300;
    for (const c of flightClouds) {
      const far = c.far || [170, 235], z = c.z - travel, a = fa * c.a * sstep(1.5, 26, z) * (1 - sstep(far[0], far[1], z));
      c.m.visible = a > .01 && z > 1.2 && !(window.__mfHide && window.__mfHide.clouds);
      if (c.m.visible) { c.m.position.set(camera.position.x + c.x, camera.position.y + c.y, camera.position.z - z); c.m.scale.set(c.w, c.h, 1); c.m.material.uniforms.uAlpha.value = a; }
    }
    // 괴산 물안개
    const ma = sstep(3.42, 3.56, ch) * (1 - sstep(3.86, 3.98, ch));
    for (const c of mists) {
      c.m.visible = ma > .01;
      if (c.m.visible) { c.m.position.set(camera.position.x + c.x + Math.sin(now * .00006 + c.z) * 9, camera.position.y + c.y, camera.position.z - c.z); c.m.scale.set(c.w, c.h, 1); c.m.material.uniforms.uAlpha.value = ma * c.a; }
    }
    if (dust) {
      const da = sstep(4.05, 4.25, ch) * (1 - sstep(4.86, 4.98, ch)) * .8 + dark * .7;
      dust.p.visible = da > .01; dust.u.uAlpha.value = da;
      if (dust.p.visible) { dust.p.position.copy(camera.position); dust.p.quaternion.copy(camera.quaternion); }
    }

    if (trail) trail.update(dt);
    renderer.clear(); renderer.render(scene, camera);

    // UI
    const t = (ch < .98 || (ch > 3.92 && ch < 4.97) || dark > .5) ? 'dark' : 'light';
    if (t !== tone) { tone = t; html.dataset.tone = t; }
    const on = ch >= 5.05 ? -1 : Math.min(4, Math.floor(ch + .12));
    if (on !== navOn) { navOn = on; cnav.classList.toggle('off', on < 0); cnavA.forEach((a, i) => a.classList.toggle('is-on', i === on)); }
    if (FINE) { cur.x += (cur.tx - cur.x) * Math.min(1, dt * 9); cur.y += (cur.ty - cur.y) * Math.min(1, dt * 9); cursor.style.transform = `translate3d(${cur.x}px,${cur.y}px,0)`; }

    if (!started && (planes[0].ready || now > 7000)) { started = true; html.classList.remove('loading'); document.dispatchEvent(new CustomEvent('mf:ready')); }
  }
  document.addEventListener('visibilitychange', () => {            // 탭이 가려지면 렌더 정지
    cancelAnimationFrame(raf); if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); }
  });

  window.__mf = {
    get ch() { return ch; }, planes, renderer, lenis,
    snap() { lerped = Math.max(0, scrollY); },
    stat(reset) { const r = { frames: stat.n, avg: stat.n ? stat.sum / stat.n : 0, max: stat.max, over22ms: stat.over }; if (reset) { stat.n = stat.sum = stat.max = stat.over = 0; } return r; },
    seq() { return planes.filter(p => p.seq).map(p => ({ id: p.c.id, shown: p.seq.shown, p: +p.seq.p.toFixed(3), decoded: p.seq.alive(), uploads: p.seq.uploads })); },
    info() { return { ch, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, tex: renderer.info.memory.textures, visible: planes.filter(p => p.mesh.visible).map(p => p.c.id + (p.hi ? '@hi' : '')) }; },
    log,
    /* 계측용: 지금 장면을 다시 그리고 가운데 256² 픽셀을 읽어 해시로 돌려준다 */
    hash() {
      renderer.clear(); renderer.render(scene, camera);
      const gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, n = 256, px = new Uint8Array(n * n * 4);
      gl.readPixels((w - n) >> 1, (h - n) >> 1, n, n, gl.RGBA, gl.UNSIGNED_BYTE, px);
      let hsh = 2166136261, sum = 0; for (let i = 0; i < px.length; i += 4) { hsh = Math.imul(hsh ^ px[i], 16777619); hsh = Math.imul(hsh ^ px[i + 1], 16777619); hsh = Math.imul(hsh ^ px[i + 2], 16777619); sum += px[i] + px[i + 1] + px[i + 2]; }
      return (hsh >>> 0).toString(16).padStart(8, '0') + ' mean=' + (sum / (n * n * 3)).toFixed(1);
    },
    chapterScroll(v) { let i = Math.min(chapters.length - 1, Math.floor(v)), f = v - i; const c = chapters[i]; return c.start + (c.nEnd - c.start) * f; },
  };

  measure(true);
  initText({ gsap, ST, lenis, mobile: MOBILE });
  raf = requestAnimationFrame(frame);
}
