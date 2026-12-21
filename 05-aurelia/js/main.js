/* Coramdeon 시안 05 · AURELIA 문법
 * 오버추어 → 좌우 문짝 → 한옥 대문(v5_hanok 프레임 스크롤) → 여정 5씬
 * 전부 바닐라 JS + Lenis. 핀은 position: sticky, 진행도는 rAF 한 개에서 계산한다.
 */
(() => {
  'use strict';
  const html = document.documentElement;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const sm = (p, a, b) => { const t = clamp((p - a) / (b - a)); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;

  const lite = !!(window.FrameScrub && FrameScrub.lite) || matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (lite) html.classList.add('lite');
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (fine && !lite) html.classList.add('fine');
  const isPortrait = () => matchMedia('(max-width: 820px), (orientation: portrait)').matches;

  /* ---------- Lenis ---------- */
  let lenis = null;
  if (!lite && window.Lenis) { try { lenis = new Lenis({ lerp: 0.1 }); } catch (e) { lenis = null; } }

  /* ---------- 진입: 오버추어 → 문짝 ---------- */
  const gate = $('.gate'), ov = $('.ov');
  const lock = on => { html.style.overflowY = on ? 'hidden' : ''; if (lenis) on ? lenis.stop() : lenis.start(); };
  let doorAt = 350;
  if (ov && !html.classList.contains('seen')) {
    try { sessionStorage.setItem('cd5-ov', '1'); } catch (e) { }
    const a = lite ? 300 : 2100, b = lite ? 700 : 3300;
    lock(true);
    setTimeout(() => ov.classList.add('split'), a);
    setTimeout(() => { ov.remove(); lock(false); }, b);
    doorAt = a + 150;
  } else if (ov) ov.remove();
  setTimeout(() => gate.classList.add('open'), doorAt);
  setTimeout(() => { gate.classList.add('on'); $$('.gate-title [data-split], .gate-title [data-chars]').forEach(el => el.classList.add('in')); }, doorAt + (lite ? 0 : 900));
  setTimeout(() => { gate.classList.add('live'); force = true; }, doorAt + (lite ? 50 : 3200));

  /* ---------- 글자 분할 (단어 70ms / 글자 40ms) ---------- */
  const HIRA = /^[぀-ゟ]/, PUNC = /^[、。，．！？!?」』）)\]・ー〜~…：:；;]/, KANJI = /^[一-鿿々]/;
  function chunksJa(text) {
    if (!('Segmenter' in Intl)) return [text];
    const seg = [...new Intl.Segmenter('ja', { granularity: 'word' }).segment(text)].map(s => s.segment);
    const out = [];
    seg.forEach((s, i) => {
      const prev = out[out.length - 1];
      const honorific = (s === 'お' || s === 'ご') && seg[i + 1] && KANJI.test(seg[i + 1]);
      const openEnd = prev && /[「『（(\[]$/.test(prev);
      const prevHon = prev === 'お' || prev === 'ご';
      if (prev !== undefined && !/^\s+$/.test(prev) && !/^\s+$/.test(s) && (openEnd || prevHon || ((HIRA.test(s) || PUNC.test(s)) && !honorific))) out[out.length - 1] += s;
      else out.push(s);
    });
    return out;
  }
  function splitNode(node, st, lang) {
    [...node.childNodes].forEach(ch => {
      if (ch.nodeType === 3) {
        const parts = lang === 'ja' ? chunksJa(ch.nodeValue) : ch.nodeValue.split(/(\s+)/);
        const f = document.createDocumentFragment();
        parts.forEach(t => {
          if (!t) return;
          if (/^\s+$/.test(t)) { f.append(' '); return; }
          const s = document.createElement('span'); s.className = 'w'; s.textContent = t; s.style.setProperty('--i', st.i++); f.append(s);
        });
        ch.replaceWith(f);
      } else if (ch.nodeType === 1 && ch.tagName !== 'BR' && !ch.classList.contains('w')) splitNode(ch, st, lang);
    });
  }
  function splitAll() {
    const lang = html.lang === 'ja' ? 'ja' : 'ko';
    $$('[data-split]').forEach(el => { if (!el.querySelector('.w')) splitNode(el, { i: 0 }, lang); });
    $$('[data-chars]').forEach(el => {
      if (el.querySelector('.c')) return;
      const t = el.textContent; el.textContent = ''; el.setAttribute('aria-label', t);
      let i = 0;
      t.split(' ').forEach((word, k) => {
        if (k) el.append(' ');
        const wrap = document.createElement('span'); wrap.style.whiteSpace = 'nowrap'; wrap.setAttribute('aria-hidden', 'true');
        [...word].forEach(c => { const s = document.createElement('span'); s.className = 'c'; s.textContent = c; s.style.setProperty('--i', i++); wrap.append(s); });
        el.append(wrap);
      });
    });
  }

  /* ---------- 리빌 (IO 1회 발화) ---------- */
  function initReveal() {
    $$('.rv').forEach(el => {
      const sib = [...el.parentElement.children].filter(c => c.classList.contains('rv'));
      el.style.setProperty('--d', Math.min(450, sib.indexOf(el) * 90) + 'ms');
    });
    if (lite || !('IntersectionObserver' in window)) { $$('.rv, [data-split], [data-chars], .fil, .tri').forEach(el => el.classList.add('in')); return; }
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      const el = e.target; el.classList.add('in'); io.unobserve(el);
      if (el.classList.contains('rv')) setTimeout(() => el.classList.remove('rv', 'in'), 2000);
    }), { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
    $$('.rv, .fil, .tri').forEach(el => io.observe(el));
    $$('[data-split], [data-chars]').forEach(el => { if (!el.closest('.gate')) io.observe(el); });
  }

  /* ---------- 프레임 시퀀스: 가까울 때 만들고 멀어지면 해제 ---------- */
  function seqCtl(sec, name) {
    const canvas = $('canvas.seq', sec), still = $('.still-b', sec);
    let fs = null;
    return {
      get fs() { return fs; },
      update(fp, r, vh) {
        const near = r.top < vh * 3 && r.bottom > -vh * 2;
        if (near && !still.getAttribute('src')) still.src = isPortrait() ? still.dataset.m : still.dataset.pc;
        still.classList.toggle('on', fp > 0.5);
        if (lite || !window.FrameScrub) return;
        if (near && !fs) {
          fs = new FrameScrub(canvas, FrameScrub.pick(name, '../shared/', { onFirst() { canvas.classList.add('on'); } }));
        } else if (!near && fs) {
          fs.queue = []; fs.destroy(); fs = null; canvas.classList.remove('on');   // 대기열도 비운다(공통 destroy 는 대기열을 남김)
        }
        if (fs) fs.progress(fp);
      }
    };
  }
  const gateCtl = seqCtl(gate, 'v5_hanok');
  const flight = $('.flight');
  const flightCtl = seqCtl(flight, 'v2_flight');

  /* ---------- 요소 캐시 ---------- */
  const hd = $('.hd'), bar = $('.bar i');
  const gTitle = $('.gate-title'), gMsg = $('.gate-msg'), gCue = $('.cue'), gVeil = $('.gate-veil');
  const pxImgs = $$('[data-px]').map((el, i) => ({ el, box: el.parentElement, speed: 0.08 + (i % 3) * 0.025 }));
  const cf = $('.cf'), cfStage = $('.cf-stage'), cfTrack = $('.cf-track'), cfCards = $$('.cf-card');
  const cfImgs = cfCards.map(c => $('img', c)), cfNow = $('.cf-now'), cfLine = $('.cf-line i');
  const conv = $('.conv'), cvPh = $$('.cv-ph'), cvMsg = $('.cv-msg'), cvRot = [-3, 2, 3, -2];
  let vw = 0, vh = 0, docH = 1, force = true, lastY = -1, hdY = 0, hdHide = false;
  let fl0 = { t: 19, b: 19, s: 36.5, r: 11.5 };
  let cfC = [], cfW = 0, cfX0 = 0, cfX1 = 0, cfX = 0, cfPrev = 0, cfVel = 0, cfNear = false, cfMid = -1;

  function layout() {
    vw = html.clientWidth; vh = innerHeight;
    const cs = getComputedStyle(flight);
    fl0 = { t: parseFloat(cs.getPropertyValue('--t0')) || 19, b: parseFloat(cs.getPropertyValue('--b0')) || 19, s: parseFloat(cs.getPropertyValue('--s0')) || 36.5, r: parseFloat(cs.getPropertyValue('--r0')) || 11.5 };
    if (!lite && cfCards.length) {
      cfTrack.style.transform = 'none';
      cfC = cfCards.map(c => c.offsetLeft + c.offsetWidth / 2);
      cfW = cfCards[0].offsetWidth;
      cfX0 = cfC[0] - vw / 2; cfX1 = cfC[cfC.length - 1] - vw / 2;
      cf.style.height = Math.round(vh + (cfX1 - cfX0) * 1.15) + 'px';
    }
    docH = Math.max(1, html.scrollHeight - vh);
    force = true;
  }

  /* ---------- 스크롤 진행도 ---------- */
  const pinP = r => clamp(-r.top / Math.max(1, r.height - vh));
  function update(y) {
    const gateEnd = gate.offsetTop + gate.offsetHeight - 80;
    hd.classList.toggle('sc', y > gateEnd);
    if (y < gateEnd || y < hdY - 6) hdHide = false; else if (y > hdY + 6) hdHide = true;
    hdY = y; hd.classList.toggle('hide', hdHide);
    bar.style.transform = 'scaleX(' + clamp(y / docH).toFixed(4) + ')';

    // 0. 대문
    let r = gate.getBoundingClientRect();
    if (r.bottom > -vh * 2.2) {
      const p = pinP(r);
      gateCtl.update(lite ? p : clamp(p / 0.8), r, vh);
      if (gate.classList.contains('live') && r.bottom > 0) {
        const o = 1 - sm(p, 0.05, 0.24);
        gTitle.style.opacity = o.toFixed(3);
        gTitle.style.transform = 'translateY(calc(-52% - ' + (p * 160).toFixed(1) + 'px))';
        gTitle.style.visibility = o < 0.01 ? 'hidden' : '';
        gCue.style.opacity = (1 - sm(p, 0.02, 0.1)).toFixed(3);
        const m = p > 0.56;
        gMsg.classList.toggle('in', m);
        gMsg.style.opacity = lite ? (m ? 1 : 0) : '';
        gVeil.style.backgroundColor = 'rgba(8,7,6,' + (0.34 * sm(p, 0.5, 0.72)).toFixed(3) + ')';
      }
    } else gateCtl.update(1, r, vh);

    // 2. 비행기 창
    r = flight.getBoundingClientRect();
    {
      const p = pinP(r);
      const e = lite ? (p > 0.3 ? 1 : 0) : sm(p, 0.03, 0.42);
      flightCtl.update(lite ? p : clamp((p - 0.16) / 0.76), r, vh);
      if (r.top < vh * 1.5 && r.bottom > -vh * 0.5) {
        const s = flight.style;
        s.setProperty('--t', (fl0.t * (1 - e)).toFixed(3));
        s.setProperty('--b', (fl0.b * (1 - e)).toFixed(3));
        s.setProperty('--s', (fl0.s * (1 - e)).toFixed(3));
        s.setProperty('--r', (fl0.r * (1 - e)).toFixed(3));
        s.setProperty('--rim', (1 - sm(e, 0.35, 0.95)).toFixed(3));
        s.setProperty('--hd', lite ? 1 - e : (1 - sm(p, 0.05, 0.2)).toFixed(3));
        s.setProperty('--out', (e * 180).toFixed(1));
        s.setProperty('--sh', sm(p, 0.4, 0.66).toFixed(3));
        s.setProperty('--cd', lite ? e : sm(p, 0.62, 0.76).toFixed(3));
      }
    }

    if (lite) return;

    // 스케일 패럴랙스
    for (const o of pxImgs) {
      const b = o.box.getBoundingClientRect();
      if (b.bottom < -100 || b.top > vh + 100 || !b.height) continue;
      const lim = b.height * 0.055;
      const yy = clamp(-((b.top + b.height / 2 - vh / 2) / vh) * 60 * o.speed * 6, -lim, lim);
      o.el.style.transform = 'translate3d(0,' + yy.toFixed(2) + 'px,0) scale(1.12)';
    }

    // 4. 커버플로 트랙
    r = cf.getBoundingClientRect();
    cfNear = r.top < vh * 1.2 && r.bottom > -vh * 0.2;
    if (cfNear) {
      const p = pinP(r);
      cfX = lerp(cfX0, cfX1, p);
      const half = vw / 2 + cfW / 2;
      let mid = 0, best = 1e9;
      cfCards.forEach((c, k) => {
        const d = cfC[k] - cfX - vw / 2, j = clamp(d / half, -1, 1), a = Math.abs(j);
        c.style.transform = 'perspective(1100px) translateZ(' + (-a * 80).toFixed(1) + 'px) rotateY(' + (j * -14).toFixed(2) + 'deg) scale(' + (1 - a * 0.1).toFixed(4) + ')';
        cfImgs[k].style.transform = 'translateX(' + (j * -28).toFixed(1) + 'px) scale(1.18)';
        if (Math.abs(d) < best) { best = Math.abs(d); mid = k; }
      });
      if (mid !== cfMid) { cfMid = mid; cfCards.forEach((c, k) => c.classList.toggle('mid', k === mid)); cfNow.textContent = String(mid + 1).padStart(2, '0'); }
      cfLine.style.transform = 'scaleX(' + p.toFixed(4) + ')';
    }

    // 5. 흩어진 사진 수렴
    r = conv.getBoundingClientRect();
    if (r.top < vh * 1.1 && r.bottom > -vh * 0.1) {
      const p = clamp((vh / 2 - (r.top + r.height / 2)) / ((vh + r.height) / 2), -1.2, 1.2);
      cvPh.forEach((el, k) => { el.style.transform = 'translate3d(0,' + ((k < 2 ? p : -p) * 78).toFixed(2) + 'vh,0) rotate(' + (cvRot[k] + p * (k % 2 ? -5 : 5)).toFixed(2) + 'deg)'; });
      cvMsg.style.opacity = (1 - sm(Math.abs(p), 0.32, 0.72)).toFixed(3);
    }
  }

  /* ---------- 커서 ---------- */
  const cur = $('.cur'), ring = $('.cur-ring'), dot = $('.cur-dot');
  let mx = -100, my = -100, rx = -100, ry = -100;
  if (fine && !lite) {
    addEventListener('mousemove', e => { mx = e.clientX; my = e.clientY; cur.classList.add('on'); }, { passive: true });
    document.addEventListener('mouseleave', () => cur.classList.remove('on'));
    document.addEventListener('mouseover', e => cur.classList.toggle('act', !!e.target.closest('a, button, label, input, textarea, .cf-card, .tri-p')));
  }

  function frame(t) {
    if (lenis) lenis.raf(t);
    const y = window.scrollY;
    if (y !== lastY || force) { force = false; lastY = y; update(y); }
    if (!lite && cfNear) {
      cfVel += ((cfX - cfPrev) - cfVel) * 0.12; cfPrev = cfX;
      const sk = clamp(cfVel * 0.12, -6, 6);
      cfTrack.style.transform = 'translate3d(' + (-cfX).toFixed(1) + 'px,0,0) skewX(' + (Math.abs(sk) < 0.01 ? 0 : sk.toFixed(2)) + 'deg)';
    }
    if (fine && !lite) {
      rx += (mx - rx) * 0.18; ry += (my - ry) * 0.18;
      ring.style.transform = 'translate3d(' + rx.toFixed(1) + 'px,' + ry.toFixed(1) + 'px,0)';
      dot.style.transform = 'translate3d(' + mx + 'px,' + my + 'px,0)';
    }
    requestAnimationFrame(frame);
  }

  /* ---------- 3. 도착: 영상 지연 로드 + 3단계 자동 순환 ---------- */
  function initArrival() {
    const sec = $('.arr'), v = $('video', sec), steps = $$('.arr-steps li', sec), th = $$('.arr-thumb img', sec), dots = $$('.arr-dots i', sec);
    let i = 0, timer = null;
    const show = n => { i = (n + steps.length) % steps.length; [steps, th, dots].forEach(a => a.forEach((el, k) => el.classList.toggle('on', k === i))); };
    const start = () => { if (!timer && !lite) timer = setInterval(() => show(i + 1), 4000); };
    const stop = () => { clearInterval(timer); timer = null; };
    steps.forEach((li, k) => li.addEventListener('click', () => { show(k); stop(); start(); }));
    if (!('IntersectionObserver' in window)) return;
    new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) {
        start();
        if (lite) return;
        if (!v.getAttribute('src')) v.src = v.dataset.src;
        if (v.ended) v.currentTime = 0;
        const pr = v.play(); if (pr && pr.catch) pr.catch(() => { });
      } else { stop(); if (!v.paused) v.pause(); }
    }), { threshold: 0.25 }).observe(sec);
  }

  /* ---------- 낮/밤 ---------- */
  function setTheme(night) {
    html.classList.toggle('night', night);
    $$('[data-theme-set]').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.themeSet === 'night') === night)));
    $$('[data-theme-toggle]').forEach(b => b.setAttribute('aria-pressed', String(night)));
  }

  /* ---------- 시작 ---------- */
  function init() {
    splitAll();
    initReveal();
    initArrival();

    const sp = $('.sparks');
    if (sp && !lite) for (let k = 0; k < 14; k++) {
      const s = document.createElement('i');
      s.style.left = (6 + Math.random() * 88).toFixed(1) + '%';
      s.style.setProperty('--t', (9 + Math.random() * 8).toFixed(1) + 's');
      s.style.setProperty('--dl', (-Math.random() * 16).toFixed(1) + 's');
      s.style.setProperty('--dx', (Math.random() * 120 - 60).toFixed(0) + 'px');
      sp.append(s);
    }

    // 공통 i18n.js 는 <html data-lang> 때문에 모든 클릭을 언어 버튼으로 오인해 preventDefault 한다.
    // shared 는 고치지 않고, 언어 버튼이 아닌 클릭은 body 에서 전파를 끊어 우회한다.
    document.body.addEventListener('click', e => {
      if (!e.target.closest('button[data-lang]')) e.stopPropagation();
      const ts = e.target.closest('[data-theme-set]'); if (ts) { setTheme(ts.dataset.themeSet === 'night'); return; }
      if (e.target.closest('[data-theme-toggle]')) { setTheme(!html.classList.contains('night')); return; }
      const a = e.target.closest('a[href^="#"]'); if (!a) return;
      e.preventDefault();
      const id = a.getAttribute('href');
      if (id === '#') { const n = $('.cs-note'); if (n) n.hidden = false; return; }   // LINE 자리표시
      const tg = id === '#top' ? null : $(id);
      const to = tg ? tg.getBoundingClientRect().top + window.scrollY : 0;
      if (lenis) lenis.scrollTo(to, { duration: 1.6 }); else window.scrollTo({ top: to, behavior: lite ? 'auto' : 'smooth' });
      if (tg) { tg.setAttribute('tabindex', '-1'); tg.focus({ preventScroll: true }); }
    });
    const form = $('.cs-form');
    form.addEventListener('submit', e => { e.preventDefault(); $('.cs-note').hidden = false; });   // 전송하지 않는다

    const clocks = $$('[data-clock]');
    const tick = () => clocks.forEach(b => { try { b.textContent = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: b.dataset.clock }).format(new Date()); } catch (e) { } });
    tick(); setInterval(tick, 15000);

    document.addEventListener('langchange', () => { splitAll(); requestAnimationFrame(layout); });
    addEventListener('resize', layout);
    addEventListener('load', layout);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
    if ('ResizeObserver' in window) new ResizeObserver(() => { docH = Math.max(1, html.scrollHeight - innerHeight); }).observe(document.body);
    layout();
    requestAnimationFrame(frame);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

  window.__cd5 = { gate: gateCtl, flight: flightCtl, lite, setTheme, lenis };
})();
