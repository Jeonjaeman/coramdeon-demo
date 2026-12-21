/* Coramdeon 04 GENESIS 문법
 * 1 필름 캐러셀(영상 길이 = 체류 시간, 진행 막대 5칸)  2 프레임 스크롤(씬 2, 씬 5)
 * 3 풀폭 이미지 lerp 패럴랙스(최대 80px)               4 라인업 탭, 레일, 폼
 */
(function () {
  'use strict';
  const root = document.documentElement;
  const $ = (s, c) => (c || document).querySelector(s);
  const $$ = (s, c) => Array.prototype.slice.call((c || document).querySelectorAll(s));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hasGsap = !!(window.gsap && window.ScrollTrigger);
  const LITE = !hasGsap || !window.FrameScrub || window.FrameScrub.lite;
  const NARROW = matchMedia('(max-width: 820px)');
  const isMobileClip = NARROW.matches || matchMedia('(orientation: portrait)').matches;
  const lang = () => (window.CoramLang ? window.CoramLang.get() : 'ko');

  if (LITE) $$('.scrub').forEach(s => s.classList.add('is-lite'));
  root.classList.add('anim');

  /* 스크롤 엔진 */
  let lenis = null;
  if (hasGsap) {
    gsap.registerPlugin(ScrollTrigger);
    if (!RM && window.Lenis) {
      lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
      lenis.on('scroll', ScrollTrigger.update);
      gsap.ticker.add(t => lenis.raf(t * 1000));
      gsap.ticker.lagSmoothing(0);
    }
  }

  /* 앵커 이동 */
  // shared/js/i18n.js 는 <html data-lang> 때문에 모든 클릭에 preventDefault 를 건다(체크박스, 폼 제출이 막힘).
  // shared 는 고치지 않고, 언어 버튼이 아닌 클릭은 document 까지 올라가지 않게 body 에서 멈춘다.
  document.body.addEventListener('click', e => {
    if (!e.target.closest('button[data-lang]')) e.stopPropagation();
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute('href').slice(1);
    e.preventDefault();
    if (!id) return; // LINE 자리표시 등
    const el = document.getElementById(id);
    if (!el) return;
    let y = el.getBoundingClientRect().top + window.scrollY;
    if (el.classList.contains('scrub') && !el.classList.contains('is-lite')) y += (el.offsetHeight - innerHeight) * 0.3;
    if (lenis) lenis.scrollTo(y, { duration: 1.5 }); else window.scrollTo({ top: y, behavior: RM ? 'auto' : 'smooth' });
    if (history.replaceState) history.replaceState(null, '', '#' + id);
  });

  /* GNB: 히어로 밖에서 어두운 바, 현재 씬 탭 표시 */
  const gnb = $('#gnb');
  const tabs = $$('.gnb__tabs a');
  const scenes = tabs.map(t => document.getElementById(t.dataset.tab));
  const dayEl = $('#day');
  let navTick = false;
  function navUpdate() {
    navTick = false;
    gnb.classList.toggle('is-stuck', window.scrollY > 40);
    const mid = innerHeight * 0.5;
    let cur = -1;
    scenes.forEach((s, i) => { if (s && s.getBoundingClientRect().top <= mid) cur = i; });
    if (dayEl && dayEl.getBoundingClientRect().top <= mid) cur = -1;
    tabs.forEach((t, i) => {
      t.classList.toggle('is-active', i === cur);
      if (i === cur) t.setAttribute('aria-current', 'true'); else t.removeAttribute('aria-current');
    });
  }
  addEventListener('scroll', () => { if (!navTick) { navTick = true; requestAnimationFrame(navUpdate); } }, { passive: true });
  navUpdate();

  /* 글자 단위 분할 */
  const GLUE = /[、。,.!?」』)]/;
  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  function charsHTML(str) {
    return str.split('|').map(line => {
      const words = line.split(' ').map(word => {
        const out = [];
        Array.from(word).forEach(ch => { if (GLUE.test(ch) && out.length) out[out.length - 1] += ch; else out.push(ch); });
        return '<span class="w">' + out.map(c => '<span class="c">' + esc(c) + '</span>').join('') + '</span>';
      });
      return '<span class="ln">' + words.join(' ') + '</span>';
    }).join('');
  }
  function charsHTMLja(str) { // 일본어는 낱말 묶음 없이 글자 단위(구두점은 앞 글자에 붙임)
    return str.split('|').map(line => {
      const out = [];
      Array.from(line).forEach(ch => { if (GLUE.test(ch) && out.length) out[out.length - 1] += ch; else out.push(ch); });
      return '<span class="ln">' + out.map(c => '<span class="c">' + esc(c) + '</span>').join('') + '</span>';
    }).join('');
  }

  /* KV 필름 캐러셀 */
  (function kvInit() {
    const kv = $('.kv');
    if (!kv) return;
    const slides = $$('.kv__slide', kv), vids = slides.map(s => $('video', s));
    const segs = $$('.kv__seg', kv), fills = segs.map(s => $('.kv__fill', s));
    const title = $('#kvTitle'), noEl = $('#kvNo'), placeEl = $('#kvPlace'), pauseBtn = $('#kvPause');
    const n = slides.length, DUR = 5040;
    let cur = 0, paused = RM, visible = true, wait = 0, last = performance.now(), tl = null;

    vids.forEach(v => {
      const clip = v.dataset.clip;
      if (isMobileClip) v.poster = '../shared/seq/' + clip + '/m/001.webp';
      else if (v.dataset.poster) v.poster = v.dataset.poster;
      v.addEventListener('error', () => { v.dataset.bad = '1'; });
    });
    const srcOf = v => '../shared/video/' + v.dataset.clip + (isMobileClip ? '_m' : '') + '.mp4';
    function prime(i) { const v = vids[i]; if (!v.getAttribute('src')) { v.preload = 'auto'; v.src = srcOf(v); } }
    function play() {
      if (paused || !visible || document.hidden) return;
      prime(cur);
      const p = vids[cur].play();
      if (p && p.catch) p.catch(() => { });
    }
    function halt() { vids.forEach(v => { if (!v.paused) v.pause(); }); }

    function caption(i, animate) {
      const b = segs[i], l = lang();
      const raw = b.getAttribute('data-title-' + l) || b.getAttribute('data-title-ko');
      const html = '<span class="sr">' + esc(raw.replace(/\|/g, ' ')) + '</span><span aria-hidden="true">' + (l === 'ja' ? charsHTMLja(raw) : charsHTML(raw)) + '</span>';
      const swap = () => { title.innerHTML = html; noEl.textContent = b.dataset.no; placeEl.textContent = b.dataset.place; };
      if (tl) { tl.kill(); tl = null; }
      if (!animate || RM || !hasGsap) { swap(); return; }
      const old = $$('.c', title);
      tl = gsap.timeline();
      if (old.length) tl.to(old, { opacity: 0, yPercent: -45, filter: 'blur(6px)', duration: 0.32, ease: 'power2.in', stagger: { each: 0.012, from: 'start' } });
      tl.to([noEl, placeEl], { opacity: 0, duration: 0.25 }, 0);
      tl.add(() => {
        swap();
        const now = $$('.c', title);
        gsap.fromTo(now, { opacity: 0, yPercent: 60, filter: 'blur(10px)' }, { opacity: 1, yPercent: 0, filter: 'blur(0px)', duration: 0.95, ease: 'power3.out', stagger: 0.032, clearProps: 'filter' });
        gsap.to([noEl, placeEl], { opacity: 1, duration: 0.6 });
      });
    }

    function go(i, force) {
      i = (i + n) % n;
      if (i === cur && !force) return;
      const prev = cur; cur = i; wait = 0;
      slides.forEach((s, k) => s.classList.toggle('is-selected', k === i));
      segs.forEach((b, k) => {
        b.classList.toggle('is-active', k === i);
        b.classList.toggle('is-done', k < i);
        if (k === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
        if (k !== i) fills[k].style.transform = '';
      });
      const v = vids[i];
      if (v.getAttribute('src')) { try { v.currentTime = 0; } catch (e) { } }
      play();
      if (prev !== i) setTimeout(() => { if (cur !== prev) vids[prev].pause(); }, 950);
      caption(i, prev !== i);
    }

    function tick(now) {
      const dt = Math.min(100, now - last); last = now;
      if (visible) {
        const v = vids[cur], running = !paused && !document.hidden;
        let p = 0;
        const ready = v.readyState >= 2 && v.duration && !v.dataset.bad;
        if (ready) p = v.ended ? 1 : v.currentTime / v.duration;
        else if (running) { wait += dt; p = v.dataset.bad ? wait / DUR : Math.max(0, (wait - 3000) / DUR); }
        p = clamp(p, 0, 1);
        fills[cur].style.transform = 'scaleX(' + p.toFixed(4) + ')';
        if (running && p > 0.45) prime((cur + 1) % n);
        if (running && p >= 0.999) go(cur + 1);
      }
      requestAnimationFrame(tick);
    }

    segs.forEach((b, i) => b.addEventListener('click', () => go(i, true)));
    function setPaused(v) {
      paused = v;
      pauseBtn.setAttribute('aria-pressed', String(paused));
      const l = lang();
      const txt = paused ? (l === 'ja' ? 'フィルムを再生' : '필름 재생') : (l === 'ja' ? 'フィルムを一時停止' : '필름 일시정지');
      pauseBtn.setAttribute('aria-label', txt);
      if (paused) halt(); else play();
    }
    pauseBtn.addEventListener('click', () => setPaused(!paused));
    new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) play(); else halt(); }, { threshold: 0.05 }).observe(kv);
    document.addEventListener('visibilitychange', () => { if (document.hidden) halt(); else play(); });
    document.addEventListener('langchange', () => { caption(cur, false); setPaused(paused); });

    caption(0, false);
    setPaused(paused);
    requestAnimationFrame(tick);

    if (hasGsap && !RM) {
      gsap.to('.kv__media', { y: 120, ease: 'none', scrollTrigger: { trigger: kv, start: 'top top', end: 'bottom top', scrub: true } });
      gsap.to('.kv__copy', { y: -50, opacity: 0, ease: 'none', scrollTrigger: { trigger: kv, start: '18% top', end: '70% top', scrub: true } });
    }
  })();

  /* 등장 */
  (function reveals() {
    const els = $$('.reveal, .bleed');
    if (!('IntersectionObserver' in window)) { els.forEach(e => e.classList.add('is-in')); return; }
    const io = new IntersectionObserver(es => {
      es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    els.forEach(e => io.observe(e));
  })();

  /* 풀폭 이미지 패럴랙스: lerp .08, 진폭 최대 80px(600px 미만 20px) */
  (function parallax() {
    const items = $$('[data-parallax]').map(el => {
      let amp = parseFloat(el.dataset.amp) || 80;
      if (innerWidth < 600) amp = Math.min(amp, 20);
      el.style.setProperty('--amp', amp + 'px');
      return { el, px: $('.px', el), amp, y: 0, on: false };
    }).filter(o => o.px);
    if (RM || !items.length) return;
    const io = new IntersectionObserver(es => {
      es.forEach(e => { const it = items.find(o => o.el === e.target); if (it) it.on = e.isIntersecting; });
    }, { rootMargin: '20% 0px' });
    items.forEach(o => io.observe(o.el));
    (function loop() {
      const vh = innerHeight;
      for (const o of items) {
        if (!o.on) continue;
        const r = o.el.getBoundingClientRect();
        const t = clamp((0.5 - (vh - r.top) / (vh + r.height)) * 2 * o.amp, -o.amp, o.amp);
        o.y += (t - o.y) * 0.08;
        if (Math.abs(t - o.y) < 0.02) o.y = t;
        o.px.style.transform = 'translate3d(0,' + o.y.toFixed(2) + 'px,0)';
      }
      requestAnimationFrame(loop);
    })();
  })();

  /* 프레임 스크롤 */
  (function scrubs() {
    const pad = v => String(v).padStart(3, '0');
    $$('.scrub').forEach(sec => {
      const poster = $('.scrub__poster', sec), canvas = $('.scrub__canvas', sec);
      const beats = $$('.scrub__beat', sec), frameEl = $('.scrub__frame', sec), totalEl = $('.scrub__total', sec), trackI = $('.scrub__track i', sec);
      if (LITE) { // 정지 프레임 2장 전환
        const end = new Image();
        end.className = 'scrub__poster scrub__poster--end'; end.alt = ''; end.decoding = 'async'; end.loading = 'lazy';
        end.src = poster.dataset.end;
        poster.after(end);
        new IntersectionObserver(es => sec.classList.toggle('is-end', es[0].intersectionRatio > 0.55), { threshold: [0, 0.55, 1] }).observe(sec);
        return;
      }
      const name = sec.dataset.seq;
      let fs = null, prog = 0, count = 120;
      const frameP = () => clamp(prog / 0.9, 0, 1);
      function paint() {
        const fp = frameP();
        if (fs) fs.progress(fp);
        frameEl.textContent = pad(Math.round(fp * (count - 1)) + 1);
        trackI.style.transform = 'scaleX(' + prog.toFixed(4) + ')';
      }
      function make() {
        if (fs) return;
        const o = FrameScrub.pick(name, '../shared/', {
          focusX: parseFloat(sec.dataset.fx) || 0.5, focusY: parseFloat(sec.dataset.fy) || 0.5,
          onFirst() { sec.classList.add('is-live'); }
        });
        count = o.count; totalEl.textContent = pad(count);
        fs = new FrameScrub(canvas, o);
        sec._fs = fs;
        paint();
      }
      function kill() {
        if (!fs) return;
        fs.destroy(); fs = null; sec._fs = null;
        sec.classList.remove('is-live');
      }
      const near = ScrollTrigger.create({
        trigger: sec, start: 'top bottom+=200%', end: 'bottom top-=200%',
        onToggle: self => (self.isActive ? make() : kill())
      });
      requestAnimationFrame(() => { if (near.isActive) make(); });

      const from = { opacity: 0, filter: 'blur(18px)', y: 34 }, to = { opacity: 1, filter: 'blur(0px)', y: 0, ease: 'none' };
      const tl = gsap.timeline({
        scrollTrigger: { trigger: sec, start: 'top top', end: 'bottom bottom', scrub: true, onUpdate: self => { prog = self.progress; paint(); } }
      });
      tl.fromTo(beats[0], from, Object.assign({ duration: 0.2 }, to), 0.05);
      if (beats[1]) tl.fromTo(beats[1], from, Object.assign({ duration: 0.2 }, to), 0.42);
      tl.set({}, {}, 1);
    });
  })();

  /* 레일: 화살표, 끌기 */
  $$('.rail-wrap').forEach(wrap => {
    const rail = $('.rail', wrap), arrows = $$('.arrow', wrap);
    const step = () => { const c = rail.children[0]; return c.getBoundingClientRect().width + parseFloat(getComputedStyle(rail).columnGap || 0); };
    const sync = () => {
      const max = rail.scrollWidth - rail.clientWidth - 2;
      arrows.forEach(a => { a.disabled = a.dataset.dir === '-1' ? rail.scrollLeft <= 2 : rail.scrollLeft >= max; });
    };
    arrows.forEach(a => a.addEventListener('click', () => rail.scrollBy({ left: step() * parseInt(a.dataset.dir, 10), behavior: RM ? 'auto' : 'smooth' })));
    rail.addEventListener('scroll', sync, { passive: true });
    addEventListener('resize', sync); sync();
    let down = false, sx = 0, sl = 0, moved = false;
    rail.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button !== 0) return; down = true; moved = false; sx = e.clientX; sl = rail.scrollLeft; });
    addEventListener('pointermove', e => {
      if (!down) return;
      const dx = e.clientX - sx;
      if (!moved && Math.abs(dx) > 4) { moved = true; rail.classList.add('is-drag'); }
      if (moved) rail.scrollLeft = sl - dx;
    });
    addEventListener('pointerup', () => {
      if (!down) return; down = false;
      if (!moved) return;
      const s = step(), target = Math.round(rail.scrollLeft / s) * s;
      rail.scrollTo({ left: target, behavior: 'smooth' });
      setTimeout(() => rail.classList.remove('is-drag'), 420);
    });
  });

  /* A DAY 라인업 탭 */
  (function lineup() {
    const wrap = $('#lineup');
    if (!wrap) return;
    const units = $$('.unit', wrap), btns = $$('.day__tabs button');
    let cur = 0;
    function mark(i) {
      cur = i;
      units.forEach((u, k) => u.classList.toggle('is-active', k === i));
      btns.forEach((b, k) => { b.classList.toggle('is-active', k === i); b.setAttribute('aria-pressed', String(k === i)); });
      const b = btns[i], box = b.parentElement;
      if (box.scrollWidth > box.clientWidth) box.scrollTo({ left: b.offsetLeft - box.clientWidth / 2 + b.offsetWidth / 2, behavior: RM ? 'auto' : 'smooth' });
    }
    function select(i) {
      mark(i);
      if (NARROW.matches) wrap.scrollTo({ left: units[i].offsetLeft - parseFloat(getComputedStyle(wrap).paddingLeft), behavior: RM ? 'auto' : 'smooth' });
    }
    btns.forEach((b, i) => b.addEventListener('click', () => select(i)));
    units.forEach((u, i) => u.addEventListener('click', () => { if (!NARROW.matches) select(i); }));
    let t = 0;
    wrap.addEventListener('scroll', () => {
      if (!NARROW.matches) return;
      clearTimeout(t);
      t = setTimeout(() => {
        const padL = parseFloat(getComputedStyle(wrap).paddingLeft);
        let best = 0, bd = 1e9;
        units.forEach((u, k) => { const d = Math.abs(u.offsetLeft - padL - wrap.scrollLeft); if (d < bd) { bd = d; best = k; } });
        if (wrap.scrollLeft >= wrap.scrollWidth - wrap.clientWidth - 4) best = units.length - 1;
        if (best !== cur) mark(best);
      }, 90);
    }, { passive: true });
  })();

  /* 숫자 카운트 */
  $$('[data-count]').forEach(el => {
    if (RM || !hasGsap) return;
    const end = parseInt(el.dataset.count, 10), o = { v: 0 };
    el.textContent = '00';
    new IntersectionObserver((es, io) => {
      if (!es[0].isIntersecting) return;
      io.disconnect();
      gsap.to(o, { v: end, duration: 1.6, ease: 'power2.out', onUpdate() { el.textContent = String(Math.round(o.v)).padStart(2, '0'); } });
    }, { threshold: 0.6 }).observe(el);
  });

  /* 상담 폼: 전송하지 않고 안내만 */
  const form = $('#form');
  if (form) form.addEventListener('submit', e => { e.preventDefault(); const m = $('#formMsg'); m.hidden = false; });

  if (hasGsap) {
    addEventListener('load', () => ScrollTrigger.refresh());
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => ScrollTrigger.refresh());
  }
})();
