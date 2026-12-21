/* Coramdeon 공통: 캔버스 프레임 스크럽 v2 (메모리 창 관리)
 * const fs = new FrameScrub(canvas, { base:'../shared/seq/v5_hanok/pc/', count:120, ext:'webp', pad:3,
 *                                    focusX:.5, focusY:.5, zoom:1, window:30, onFirst(){} });
 * fs.progress(p)   // 0..1
 * FrameScrub.pick('v5_hanok', root) // 화면 폭에 맞춰 pc(120장)/m(60장) 옵션을 돌려줌
 * - 첫 프레임 + 8장 간격 키프레임을 먼저 받고 나머지는 load 뒤 또는 스크롤 시작 시 받음
 * - 디코드된 이미지는 현재 프레임 앞뒤 window 장 + 키프레임만 유지, 나머지는 해제(HTTP 캐시에서 다시 읽음)
 * - 아직 없는 프레임은 가장 가까운 프레임으로 대체(빈 화면 없음), cover 맞춤, DPR 최대 2
 * - prefers-reduced-motion / saveData / 2g·3g 면 FrameScrub.lite === true → 호출 쪽에서 정지 프레임 2장 전환으로 대체
 */
(function (g) {
  const conn = navigator.connection || {};
  const lite = matchMedia('(prefers-reduced-motion: reduce)').matches || conn.saveData === true || /(^|-)2g|3g/.test(conn.effectiveType || '');
  class FrameScrub {
    constructor(canvas, o) {
      this.c = canvas; this.ctx = canvas.getContext('2d', { alpha: false });
      this.o = Object.assign({ ext: 'webp', focusX: .5, focusY: .5, pad: 3, zoom: 1, window: 30, key: 8 }, o);
      this.n = this.o.count; this.img = new Array(this.n); this.ok = new Uint8Array(this.n); this.busy = new Uint8Array(this.n);
      this.p = 0; this.drawn = -1; this.dirty = true; this.active = 0; this.queue = []; this.started = false;
      this._resize = this.resize.bind(this); addEventListener('resize', this._resize); this.resize();
      this.want(0, true);
      for (let i = 0; i < this.n; i += this.o.key) this.want(i);
      const more = () => { this.started = true; this.fill(); };
      if (document.readyState === 'complete') setTimeout(more, 300); else addEventListener('load', () => setTimeout(more, 300), { once: true });
      const tick = () => { if (this.dirty) this.draw(); this.raf = requestAnimationFrame(tick); };
      this.raf = requestAnimationFrame(tick);
    }
    static pick(name, root, o) {
      const m = matchMedia('(max-width: 820px)').matches || matchMedia('(orientation: portrait)').matches;
      return Object.assign({ base: (root || '../shared/') + 'seq/' + name + (m ? '/m/' : '/pc/'), count: m ? 60 : 120, mobile: m }, o);
    }
    url(i) { return this.o.base + String(i + 1).padStart(this.o.pad, '0') + '.' + this.o.ext; }
    isKey(i) { return i === 0 || i === this.n - 1 || i % this.o.key === 0; }
    want(i, front) { if (i < 0 || i >= this.n || this.ok[i] || this.busy[i]) return; this.busy[i] = 1; front ? this.queue.unshift(i) : this.queue.push(i); this.pump(); }
    pump() {
      if (this.dead) return;
      while (this.active < 6 && this.queue.length) {
        const i = this.queue.shift(); this.active++;
        const im = new Image(); im.decoding = 'async';
        const done = () => { this.active--; this.busy[i] = 0; this.pump(); };
        im.onload = () => { (im.decode ? im.decode() : Promise.resolve()).catch(() => { }).then(() => { if (this.dead) { done(); return; } this.img[i] = im; this.ok[i] = 1; this.dirty = true; if (i === 0 && this.o.onFirst) { this.o.onFirst(); this.o.onFirst = null; } done(); }); };
        im.onerror = done; im.src = this.url(i);
      }
    }
    fill() { // 현재 프레임 주변을 가까운 순서로 요청하고, 창 밖은 해제
      if (!this.started) return;
      const t = this.target(), w = this.o.window;
      this.queue = this.queue.filter(i => { const keep = this.isKey(i) || Math.abs(i - t) <= w; if (!keep) this.busy[i] = 0; return keep; });
      for (let d = 0; d <= w; d++) { this.want(t + d); this.want(t - d); }
      for (let i = 0; i < this.n; i++) if (this.ok[i] && !this.isKey(i) && Math.abs(i - t) > w + 6) { this.img[i] = null; this.ok[i] = 0; }
    }
    resize() {
      const r = this.c.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
      this.c.width = Math.max(1, Math.round(r.width * d)); this.c.height = Math.max(1, Math.round(r.height * d));
      this.dirty = true; this.drawn = -1;
    }
    target() { return Math.round(this.p * (this.n - 1)); }
    progress(p) { p = Math.min(1, Math.max(0, p)); if (p === this.p) return; this.p = p; this.dirty = true; if (!this.started && p > 0) this.started = true; this.fill(); }
    nearest(t) { if (this.ok[t]) return t; for (let d = 1; d < this.n; d++) { if (t - d >= 0 && this.ok[t - d]) return t - d; if (t + d < this.n && this.ok[t + d]) return t + d; } return -1; }
    draw() {
      this.dirty = false;
      const t = this.target(), i = this.nearest(t);
      if (i < 0) { this.dirty = true; return; }
      if (i !== t) this.dirty = true;
      if (i === this.drawn) return; this.drawn = i;
      const im = this.img[i], W = this.c.width, H = this.c.height;
      const s = Math.max(W / im.naturalWidth, H / im.naturalHeight) * this.o.zoom;
      const w = im.naturalWidth * s, h = im.naturalHeight * s;
      this.ctx.drawImage(im, (W - w) * this.o.focusX, (H - h) * this.o.focusY, w, h);
    }
    destroy() { this.dead = true; this.queue = []; cancelAnimationFrame(this.raf); removeEventListener('resize', this._resize); this.img = []; }
  }
  FrameScrub.lite = lite;
  g.FrameScrub = FrameScrub;
})(window);
