/* 프레임 시퀀스를 WebGL 텍스처 한 장으로 올리는 로더.
 * shared/js/framescrub.js 와 같은 창 방식: 첫 장 + 8장 간격 키프레임을 먼저 받고, 현재 프레임 앞뒤 window 장만 디코드 상태로 둔다.
 * 창 밖 프레임은 ImageBitmap.close()로 풀고, 다시 필요해지면 HTTP 캐시에서 읽는다. 없는 프레임은 가장 가까운 프레임으로 대체. */
import * as THREE from 'three';

export class SeqTex {
  constructor(o) {
    this.o = Object.assign({ ext: 'webp', pad: 3, window: 30, key: 8, lite: false }, o);
    this.n = this.o.count;
    this.bmp = new Array(this.n); this.ok = new Uint8Array(this.n); this.busy = new Uint8Array(this.n);
    this.queue = []; this.active = 0; this.p = 0; this.shown = -1; this.dead = false; this.ready = false; this.uploads = 0;
    const t = this.tex = new THREE.Texture();
    t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter;
    this.want(0, true);
    if (this.o.lite) this.want(this.n - 1);
    else for (let i = 0; i < this.n; i += this.o.key) this.want(i);
  }
  url(i) { return this.o.base + String(i + 1).padStart(this.o.pad, '0') + '.' + this.o.ext; }
  isKey(i) { return i === 0 || i === this.n - 1 || i % this.o.key === 0; }
  want(i, front) {
    if (i < 0 || i >= this.n || this.ok[i] || this.busy[i]) return;
    this.busy[i] = 1; front ? this.queue.unshift(i) : this.queue.push(i); this.pump();
  }
  pump() {
    while (this.active < 6 && this.queue.length) {
      const i = this.queue.shift(); this.active++;
      fetch(this.url(i)).then(r => { if (!r.ok) throw 0; return r.blob(); }).then(b => createImageBitmap(b)).then(bm => {
        if (this.dead) { bm.close(); return; }
        this.bmp[i] = bm; this.ok[i] = 1;
        if (!this.ready) { this.ready = true; this.o.onFirst && this.o.onFirst(); }
      }).catch(() => { }).then(() => { this.active--; this.busy[i] = 0; if (!this.dead) this.pump(); });
    }
  }
  target() { return this.o.lite ? (this.p < .5 ? 0 : this.n - 1) : Math.round(this.p * (this.n - 1)); }
  fill() {
    if (this.o.lite) return;
    const t = this.target(), w = this.o.window;
    this.queue = this.queue.filter(i => { const keep = this.isKey(i) || Math.abs(i - t) <= w; if (!keep) this.busy[i] = 0; return keep; });
    for (let d = 0; d <= w; d++) { this.want(t + d); this.want(t - d); }
    for (let i = 0; i < this.n; i++) if (this.ok[i] && !this.isKey(i) && Math.abs(i - t) > w + 6 && i !== this.shown) { this.bmp[i].close(); this.bmp[i] = null; this.ok[i] = 0; }
  }
  nearest(t) {
    if (this.ok[t]) return t;
    for (let d = 1; d < this.n; d++) { if (t - d >= 0 && this.ok[t - d]) return t - d; if (t + d < this.n && this.ok[t + d]) return t + d; }
    return -1;
  }
  /* 매 프레임 호출. 진행률 0..1 */
  set(p) {
    p = Math.min(1, Math.max(0, p));
    if (p !== this.p) { this.p = p; this.fill(); }
    const i = this.nearest(this.target());
    if (i >= 0 && i !== this.shown) { this.shown = i; this.tex.image = this.bmp[i]; this.tex.needsUpdate = true; this.uploads++; }
  }
  alive() { let c = 0; for (let i = 0; i < this.n; i++) c += this.ok[i]; return c; }
  destroy() {
    this.dead = true; this.queue = [];
    for (let i = 0; i < this.n; i++) if (this.bmp[i]) { this.bmp[i].close(); this.bmp[i] = null; }
    this.tex.dispose();
  }
}
