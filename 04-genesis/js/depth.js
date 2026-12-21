/* 깊이맵 2.5D 마우스 시차 (씬 4 호수, Queen Pass 카드). WebGL이 안 되면 원래 <img>가 그대로 보인다. */
import * as THREE from 'three';

const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const FINE = matchMedia('(hover: hover) and (pointer: fine)').matches;
const pointer = { x: 0, y: 0, cx: innerWidth / 2, cy: innerHeight / 2 };
addEventListener('pointermove', e => { pointer.cx = e.clientX; pointer.cy = e.clientY; }, { passive: true });

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const FRAG = `
precision highp float;
uniform sampler2D uMap; uniform sampler2D uDepth;
uniform vec2 uScale; uniform vec2 uShift; uniform vec2 uMouse; uniform float uStr;
varying vec2 vUv;
void main(){
  vec2 uv = (vUv - 0.5) * uScale + 0.5 + uShift;
  float d = texture2D(uDepth, uv).r;
  vec2 p = uv + uMouse * (d - 0.45) * uStr;
  gl_FragColor = vec4(texture2D(uMap, clamp(p, 0.001, 0.999)).rgb, 1.0);
}`;

function create(host) {
  const img = host.querySelector('img');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'low-power' });
  } catch (e) { return null; }
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  host.appendChild(canvas);

  const aspect = parseFloat(host.dataset.depthAspect) || 16 / 9;
  const uniforms = {
    uMap: { value: null }, uDepth: { value: null },
    uScale: { value: new THREE.Vector2(1, 1) }, uShift: { value: new THREE.Vector2(0, 0) },
    uMouse: { value: new THREE.Vector2(0, 0) }, uStr: { value: parseFloat(host.dataset.depthStr) || 0.02 }
  };
  const scene = new THREE.Scene(), cam = new THREE.Camera();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, depthTest: false }));
  scene.add(mesh);

  const st = { on: false, ready: false, raf: 0, mx: 0, my: 0, dead: false };
  function fit() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    const ca = w / h, zoom = 0.94;
    const sx = (ca > aspect ? 1 : ca / aspect) * zoom, sy = (ca > aspect ? aspect / ca : 1) * zoom;
    const pos = getComputedStyle(img).objectPosition.split(' ').map(v => parseFloat(v) / 100);
    const px = isFinite(pos[0]) ? pos[0] : 0.5, py = isFinite(pos[1]) ? pos[1] : 0.5;
    uniforms.uScale.value.set(sx, sy);
    uniforms.uShift.value.set((px - 0.5) * (1 - sx), -(py - 0.5) * (1 - sy));
  }
  function frame(t) {
    st.raf = 0;
    if (!st.on || !st.ready || st.dead) return;
    let tx, ty;
    if (FINE) {
      const r = host.getBoundingClientRect();
      tx = Math.max(-1, Math.min(1, (pointer.cx - (r.left + r.width / 2)) / (innerWidth / 2)));
      ty = Math.max(-1, Math.min(1, (pointer.cy - (r.top + r.height / 2)) / (innerHeight / 2)));
    } else { tx = Math.sin(t * 0.00032) * 0.7; ty = Math.cos(t * 0.00026) * 0.45; }
    st.mx += (tx - st.mx) * 0.05; st.my += (ty - st.my) * 0.05;
    uniforms.uMouse.value.set(st.mx, -st.my);
    renderer.render(scene, cam);
    st.raf = requestAnimationFrame(frame);
  }
  st.kick = () => { if (!st.raf && st.on && st.ready) st.raf = requestAnimationFrame(frame); };

  const loader = new THREE.TextureLoader();
  const load = url => new Promise((res, rej) => loader.load(url, tx => { tx.minFilter = THREE.LinearFilter; tx.generateMipmaps = false; res(tx); }, undefined, rej));
  Promise.all([load(host.dataset.depthSrc), load(host.dataset.depth)]).then(([map, depth]) => {
    uniforms.uMap.value = map; uniforms.uDepth.value = depth;
    fit(); st.ready = true;
    renderer.render(scene, cam);
    host.classList.add('is-depth');
    st.kick();
  }).catch(() => { st.dead = true; canvas.remove(); });

  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); st.dead = true; host.classList.remove('is-depth'); });
  if ('ResizeObserver' in window) new ResizeObserver(fit).observe(host); else addEventListener('resize', fit);
  return st;
}

if (!RM) {
  document.querySelectorAll('[data-depth]').forEach(host => {
    let st = null;
    new IntersectionObserver(es => {
      const vis = es[0].isIntersecting;
      if (vis && !st) st = create(host);
      if (st) { st.on = vis; if (vis) st.kick(); }
    }, { rootMargin: '40% 0px' }).observe(host);
  });
}
