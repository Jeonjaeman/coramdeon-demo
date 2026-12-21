/* Coramdeon 시안 03: RAINFOREST 문법
 * 가로로 이어진 한 장의 월드. 가상 좌표 pos(화면 폭 단위) 하나가 모든 것을 움직인다.
 *  - 슬라이드는 1칸 들어오고, still 만큼 제자리에 머문 뒤 밀려 나간다(머무는 동안 내부 연출)
 *  - 레이어마다 시차 계수 q(이동 시차), m(마우스 시차)
 *  - 이동 속도에 비례해 월드 전체가 기울고 커진다(최대 2.4도, +0.09배)
 *  - 프레임 구간(scrub) 슬라이드는 휠·드래그가 프레임을 감고, 다 감은 뒤에야 다음 칸으로
 */
(function () {
  'use strict';
  var root = document.documentElement;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var ss = function (a, b, v) { var t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  var SH = '../shared/';

  /* ---------- 두 모드 공통: 상담 폼(전송하지 않음) ---------- */
  var form = $('#form');
  function demoNote(e) { e.preventDefault(); var m = $('#formMsg'); if (m) m.hidden = false; }
  if (form) form.addEventListener('submit', demoNote);
  $$('[data-todo]').forEach(function (a) { a.addEventListener('click', demoNote); });

  var sections = $$('.slide');
  var byId = {}; sections.forEach(function (s, i) { byId[s.id] = i; });
  function hashIndex() { var h = decodeURIComponent(location.hash || '').replace(/^#!?\/?/, ''); return h in byId ? byId[h] : -1; }

  /* ---------- 문서 모드: 세로로 쌓인 일반 문서 ---------- */
  if (!root.classList.contains('world')) {
    var jump = function () { var i = hashIndex(); if (i >= 0 && /^#!?\//.test(location.hash)) sections[i].scrollIntoView(); };
    addEventListener('hashchange', jump); addEventListener('load', jump);
    return;
  }

  /* ---------- 월드 정의 ---------- */
  var SLIDES = {
    intro:   { still: 0, fx: 'none', scenes: [{ ridge: 1 }] },
    tokyo:   { still: 1, inner: 'dive', fx: 'dust', scenes: [
      { layers: 's1_office', p: SH + 'seq/v1_tokyo/m/001.webp', scrim: 's-t' },
      { layers: 's1_crossing', qa: .3, p: SH + 'img/s1_tokyo_p.webp', scrim: 's-l', pscrim: 's-b' }] },
    flight:  { still: 2.4, scrub: 'v2_flight', inner: 'flight', fx: 'none', scenes: [
      { seq: 1, scrim: 's-ll', pscrim: 's-pt' },
      { layers: 's2_aerial', focus: .62, fog: 1, scrim: 's-l', pscrim: 's-b', amp: .8 }] },
    arrival: { still: 1, inner: 'dolly', fx: 'dust', scenes: [
      { layers: 's3_concierge', qa: .3, focus: .12, pfocus: .2, scrim: 's-lr', pscrim: 's-b' },
      { layers: 's3_van', qa: .35, p: SH + 'img/s3_airport_p.webp', scrim: 's-l', pscrim: 's-b' }] },
    goesan:  { still: 1, inner: 'dolly', fx: 'pollen', scenes: [
      { layers: 's4_lake', p: SH + 'img/s4_goesan_p.webp', fog: 1, scrim: 's-c' },
      { layers: 's4_cafe', qa: .3, focus: .56, scrim: 's-l', pscrim: 's-b' }] },
    day:     { still: 0, fx: 'pollen', scenes: [{ layers: 's4_fortress', focus: .5, scrim: 's-day', pscrim: 's-pd', amp: .7 }] },
    stay:    { still: 2, scrub: 'v5_hanok', inner: 'stay', fx: 'firefly', scenes: [{ seq: 1, scrim: 's-b', glow: 1 }] },
    pass:    { still: 1, inner: 'dissolve', fx: 'firefly', scenes: [
      { layers: 's5_courtyard', focus: .62, scrim: 's-l', pscrim: 's-pd' },
      { layers: 's5_morning', focus: .34, fog: 1, scrim: 's-tr', pscrim: 's-pt' }] },
    contact: { still: 0, fx: 'none', scenes: [{ ridge: 1 }] }
  };
  var Q = [0.09, 0.04, 0];       // 이동 시차: 원경일수록 슬라이드보다 느리게 흐른다
  var M = [3, 8, 16];           // 마우스 시차(px, 1440 기준): 전경일수록 크게
  var BASE = 1.05, OVER = 1.05;  // 월드 기본 배율, 장면 여유 배율

  var W = innerWidth, H = innerHeight, portrait = H > W;
  var world = document.createElement('div'); world.id = 'world'; world.setAttribute('aria-hidden', 'true');
  document.body.insertBefore(world, $('#main'));
  var fxc = document.createElement('canvas'); fxc.id = 'fx'; fxc.setAttribute('aria-hidden', 'true');
  document.body.insertBefore(fxc, $('#main'));

  var slides = sections.map(function (sec, i) {
    var def = SLIDES[sec.id], el = document.createElement('div');
    el.className = 'w-slide' + (def.scenes[0].ridge ? ' is-paper' : ''); world.appendChild(el);
    var copies = $$('.copy', sec).map(function (c) {
      var r = (c.getAttribute('data-range') || '0,1').split(',').map(Number);
      $$('.rv', c).forEach(function (n, k) { n.style.setProperty('--n', k); });
      return { el: c, a: r[0], b: r[1], tone: c.getAttribute('data-tone') || 'light', ptone: c.getAttribute('data-ptone'), ui: c.getAttribute('data-ui'), state: null };
    });
    return { i: i, id: sec.id, sec: sec, def: def, el: el, still: def.still, copies: copies, scenes: [], built: false, vis: false, p: 0, fs: null, ready: null };
  });
  var off = 0, stops = [];
  slides.forEach(function (s) {
    s.off = off;
    stops.push({ pos: off, s: s });
    if (s.still) stops.push({ pos: off + s.still, s: s });
    off += 1 + s.still;
  });
  var MAX = slides[slides.length - 1].off;
  function unpinned(x) { var u = x; for (var k = 0; k < slides.length; k++) u -= clamp(x - slides[k].off, 0, slides[k].still); return u; }
  function slideAt(x) { var r = slides[0]; for (var k = 0; k < slides.length; k++) if (x >= slides[k].off - .5) r = slides[k]; return r; }
  function scrubAt(x) { var s = slideAt(x); return s.def.scrub && x >= s.off - 1e-4 && x <= s.off + s.still + 1e-4 ? s : null; }

  /* ---------- 장면 만들기(가까운 슬라이드만) ---------- */
  function img(src, cls) { var im = new Image(); im.decoding = 'async'; im.alt = ''; im.draggable = false; im.className = cls; im.src = src; return im; }
  function loaded(im) { return new Promise(function (res) { if (im.complete && im.naturalWidth) return res(); im.onload = im.onerror = function () { res(); }; }); }
  function build(s) {
    if (s.built) return s.ready;
    s.built = true; var waits = [];
    s.def.scenes.forEach(function (d) {
      var sc = { def: d, el: document.createElement('div'), layers: [], box: null, aspect: 16 / 9 };
      sc.el.className = 'scene';
      if (d.ridge) {
        sc.box = document.createElement('div'); sc.box.className = 'ridge-wrap'; sc.aspect = 2400 / 1028; sc.ridge = true;
        [1, 2].forEach(function (n) { var im = img('assets/layers/b_ridge_' + n + '.webp', 'layer'); sc.box.appendChild(im); sc.layers.push({ el: im, k: n }); waits.push(loaded(im)); });
        sc.el.appendChild(sc.box);
      } else if (d.seq) {
        var o = FrameScrub.pick(s.def.scrub, SH, { window: 36 });
        sc.cv = document.createElement('canvas'); sc.cv.className = 'seq';
        sc.cv.style.backgroundImage = 'url(' + o.base + '001.webp)';
        sc.el.appendChild(sc.cv); sc.seq = o;
        waits.push(loaded(img(o.base + '001.webp', '')));
        if (d.glow) { sc.glow = document.createElement('div'); sc.glow.className = 'glow'; sc.el.appendChild(sc.glow); }
      } else {
        sc.box = document.createElement('div'); sc.box.className = 'scene-box';
        if (portrait && d.p) { sc.aspect = 9 / 16; var one = img(d.p, 'layer'); sc.box.appendChild(one); sc.layers.push({ el: one, k: 1, flat: true }); waits.push(loaded(one)); }
        else [0, 1, 2].forEach(function (n) { var im = img('assets/layers/' + d.layers + '_' + n + '.webp', 'layer'); sc.box.appendChild(im); sc.layers.push({ el: im, k: n }); waits.push(loaded(im)); });
        sc.el.appendChild(sc.box);
        if (d.fog) { var f1 = document.createElement('div'); f1.className = 'fog'; var f2 = document.createElement('div'); f2.className = 'fog f2'; sc.el.appendChild(f1); sc.el.appendChild(f2); }
      }
      var scrim = portrait && d.pscrim ? d.pscrim : d.scrim;
      if (scrim) { var sm = document.createElement('div'); sm.className = 'scrim ' + scrim; sc.el.appendChild(sm); }
      s.el.appendChild(sc.el); s.scenes.push(sc);
    });
    if (s.def.inner === 'flight') {
      s.veil = document.createElement('div'); s.veil.className = 'veil';
      s.clouds = document.createElement('div'); s.clouds.className = 'clouds'; s.cl = [];
      var dirs = [[-.9, .25], [.85, .35], [-.5, -.5], [.6, -.42], [-.2, .7], [.95, -.1], [.1, .5]];
      dirs.forEach(function (dv, n) { var im = img('assets/decor/cloud' + (n % 3 + 1) + '.webp', ''); s.clouds.appendChild(im); s.cl.push({ el: im, d: dv, at: .3 + n * .062 }); });
      s.el.insertBefore(s.clouds, s.scenes[1].el); s.el.insertBefore(s.veil, s.scenes[1].el);
    }
    size(s);
    s.ready = Promise.all(waits);
    return s.ready;
  }
  function unbuild(s) {
    if (!s.built) return;
    if (s.fs) { s.fs.destroy(); s.fs = null; }
    s.el.textContent = ''; s.scenes = []; s.built = false; s.ready = null; s.veil = s.clouds = s.cl = null;
  }
  function size(s) {
    s.scenes.forEach(function (sc) {
      if (sc.ridge) {
        var h = Math.max(W / sc.aspect * 1.12, H * .5), w = h * sc.aspect;
        sc.box.style.width = w + 'px'; sc.box.style.height = h + 'px';
      } else if (sc.box) {
        var bh = Math.max(W / sc.aspect, H) * OVER, bw = bh * sc.aspect;
        var fx = sc.layers[0] && sc.layers[0].flat ? .5 : (portrait && sc.def.pfocus != null ? sc.def.pfocus : sc.def.focus == null ? .5 : sc.def.focus);
        sc.box.style.width = bw + 'px'; sc.box.style.height = bh + 'px';
        sc.box.style.left = clamp(W / 2 - bw * fx, W - bw, 0) + 'px'; sc.box.style.top = (H - bh) / 2 + 'px';
      }
    });
  }
  function seqSync(s, want) {   // 프레임 시퀀스는 가까울 때만 살린다
    var sc = s.scenes[0];
    if (!sc || !sc.seq) return;
    if (want && !FrameScrub.lite) { if (!s.fs) s.fs = new FrameScrub(sc.cv, sc.seq); }
    else if (want && !sc.endImg) {   // 데이터 절약 모드: 끝 프레임 한 장을 겹쳐 전환
      sc.endImg = img(sc.seq.base + String(sc.seq.count).padStart(3, '0') + '.webp', 'seq-still'); sc.endImg.style.opacity = 0; sc.el.insertBefore(sc.endImg, sc.cv.nextSibling);
    } else if (!want && s.fs) { s.fs.destroy(); s.fs = null; }
  }

  /* ---------- 머무는 구간의 내부 연출 ---------- */
  var INNER = {
    dive: function (s, p) {      // 창가에서 거리로 내려앉는다
      var e = ss(0, 1, p), A = s.scenes[0], B = s.scenes[1];
      A.el.style.visibility = p > .7 ? 'hidden' : ''; B.el.style.opacity = ss(.3, .68, p); B.el.style.visibility = p < .28 ? 'hidden' : '';
      A.layers.forEach(function (l) { l.ey = -e * H * [.1, .2, .34][l.k]; l.es = 1 + e * [.24, .28, .34][l.k]; });
      B.layers.forEach(function (l) { l.ey = (1 - e) * H * .1; l.es = 1 + (1 - e) * .2; });   // 들어오는 장면은 한 덩어리로(윤곽 어긋남 방지)
    },
    dolly: function (s, p) {     // 앞으로 밀고 들어가 다음 장면으로
      var e = ss(0, 1, p), A = s.scenes[0], B = s.scenes[1];
      A.el.style.visibility = p > .7 ? 'hidden' : ''; B.el.style.opacity = ss(.3, .68, p); B.el.style.visibility = p < .28 ? 'hidden' : '';
      A.layers.forEach(function (l) { l.es = 1 + e * [.22, .36, .62][l.k]; });
      B.layers.forEach(function (l) { l.es = 1 + (1 - e) * .12; });
    },
    dissolve: function (s, p) {  // 같은 집의 밤에서 아침으로
      var e = ss(0, 1, p), A = s.scenes[0], B = s.scenes[1];
      A.el.style.visibility = p > .82 ? 'hidden' : ''; B.el.style.opacity = ss(.22, .8, p); B.el.style.visibility = p < .2 ? 'hidden' : '';
      A.layers.forEach(function (l) { l.ex = -e * W * [.01, .02, .04][l.k]; l.es = 1 + e * .05; });
      B.layers.forEach(function (l) { l.ex = (1 - e) * W * .02; l.es = 1 + (1 - e) * .04; });
    },
    flight: function (s, p) {    // 프레임을 감아 창밖으로, 구름을 지나 구름 아래로
      var A = s.scenes[0], B = s.scenes[1], f = clamp(p / .7, 0, 1);
      if (s.fs) s.fs.progress(f); else if (A.endImg) A.endImg.style.opacity = ss(.2, .8, f);
      A.cv.style.transform = 'scale(' + (1 + ss(.55, .9, p) * .22).toFixed(4) + ')';
      A.el.style.visibility = p > .93 ? 'hidden' : '';
      s.cl.forEach(function (c) {
        var t = (p - c.at) / .3;
        if (t <= 0 || t >= 1) { c.el.style.opacity = 0; return; }
        var r = .04 + t * t * .7;
        c.el.style.opacity = (Math.pow(Math.sin(Math.PI * t), .7) * .95).toFixed(3);
        c.el.style.transform = 'translate3d(' + (c.d[0] * r * W).toFixed(1) + 'px,' + (c.d[1] * r * H).toFixed(1) + 'px,0) scale(' + (.5 + t * t * 3.2).toFixed(3) + ')';
      });
      s.veil.style.opacity = (Math.min(ss(.62, .78, p), 1 - ss(.82, .97, p)) * .92).toFixed(3);
      var e = ss(.76, 1, p);
      B.el.style.opacity = ss(.76, .9, p); B.el.style.visibility = p < .74 ? 'hidden' : '';
      B.layers.forEach(function (l) { l.ey = (1 - e) * H * [0, .07, .22][l.k]; l.es = 1 + (1 - e) * [.1, .15, .24][l.k]; });
    },
    stay: function (s, p) {      // 프레임을 감아 대문이 열린다
      var A = s.scenes[0], f = clamp(p / .84, 0, 1);
      if (s.fs) s.fs.progress(f); else if (A.endImg) A.endImg.style.opacity = ss(.2, .8, f);
      A.cv.style.transform = 'scale(' + (1 + p * .04).toFixed(4) + ')';
      if (A.glow) A.glow.style.opacity = (.12 + .4 * ss(.3, 1, p)).toFixed(3);
    }
  };

  /* ---------- 제목 글자 분할 ---------- */
  function split() {
    var ja = root.lang === 'ja';
    $$('.title').forEach(function (h) {
      var html = h.getAttribute('data-' + (ja ? 'ja' : 'ko')) || h.innerHTML, i = 0;
      h.setAttribute('aria-label', html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
      h.innerHTML = html.split(/<br\s*\/?>/i).map(function (line) {
        return '<span aria-hidden="true">' + line.split(' ').map(function (word) {
          var arr = Array.from(word), out = '';
          for (var n = 0; n < arr.length; n++) {
            var one = '<span class="ch" style="--i:' + (i++) + '">' + arr[n] + '</span>';
            // 일본어는 글자마다 줄바꿈 가능, 다만 구두점은 앞 글자에 붙여 줄 머리에 오지 않게
            if (ja && /[、。,.]/.test(arr[n + 1] || '')) { one = '<span class="w">' + one + '<span class="ch" style="--i:' + (i++) + '">' + arr[++n] + '</span></span>'; }
            out += one;
          }
          return ja ? out : '<span class="w">' + out + '</span>';
        }).join(' ') + '</span>';
      }).join('<br>');
    });
  }
  split();
  document.addEventListener('langchange', split);

  /* ---------- 여정 선(점 내비 + 진행 표시) ---------- */
  var route = $('#route'), dots = [];
  route.hidden = false;
  route.innerHTML = '<i class="route__line"></i><i class="route__fill"></i>';
  var MAIN = { tokyo: 1, flight: 1, arrival: 1, goesan: 1, stay: 1 };
  slides.forEach(function (s, i) {
    var b = document.createElement('button'); b.type = 'button';
    b.style.left = (i / (slides.length - 1) * 100) + '%';
    if (!MAIN[s.id]) b.className = 'minor';
    b.setAttribute('aria-label', s.sec.getAttribute('data-label'));
    b.innerHTML = '<span aria-hidden="true">' + s.sec.getAttribute('data-label') + '</span>';
    b.addEventListener('click', function () { goSlide(i); });
    route.appendChild(b); dots.push(b);
  });
  var rFill = $('.route__fill', route), rDot = document.createElement('i'); rDot.className = 'route__dot'; route.appendChild(rDot);
  var scrubEl = $('#scrub'), scrubP = $('.p', scrubEl), scrubOn = false;

  /* ---------- 이동 상태 ---------- */
  var pos = 0, goal = 0, target = 0, from = 0, t0 = 0, dur = 500, tween = false, tau = 320;
  var settled = false, cur = -1, rot = 0, lastU = 0, lastT = performance.now(), cam = { x: 0, y: 0, tx: 0, ty: 0 };
  var bez = function (t) { var u = 1 - t; return 3 * u * u * t * .33 + 3 * u * t * t * .66 + t * t * t; };   // cubic-bezier(0,.33,.66,1)
  function go(x, opt) {
    x = clamp(x, 0, MAX); opt = opt || {};
    if (opt.instant) { pos = target = goal = x; tween = false; lastU = unpinned(x); rot = 0; onGoal(); return; }
    if (Math.abs(unpinned(x) - unpinned(pos)) > 2.6) {      // 먼 점프는 살짝 가렸다가 도착
      world.classList.add('is-veil'); goal = x; tween = false; target = pos; from = pos; t0 = Infinity; tween = true; onGoal();
      setTimeout(function () { go(x, { instant: true }); world.classList.remove('is-veil'); }, 300); return;
    }
    from = target; goal = x; t0 = performance.now(); dur = opt.dur || 500; tween = true; tau = 320; onGoal();
  }
  function goSlide(i) { go(slides[clamp(i, 0, slides.length - 1)].off); }
  function step(dir) {
    var k, t = null;
    if (dir > 0) { for (k = 0; k < stops.length; k++) if (stops[k].pos > goal + 1e-3) { t = stops[k]; break; } }
    else { for (k = stops.length - 1; k >= 0; k--) if (stops[k].pos < goal - 1e-3) { t = stops[k]; break; } }
    if (t) go(t.pos);
    return !!t;
  }
  function onGoal() {
    var s = slideAt(goal);
    if (s.i !== cur) {
      cur = s.i;
      try { history.replaceState(null, '', '#/' + s.id); } catch (e) { }
      dots.forEach(function (b, i) { b.setAttribute('aria-current', i === cur ? 'true' : 'false'); });
      fxKind(s.def.fx);
    }
    slides.forEach(function (o) {
      var d = Math.abs(o.i - cur);
      if (d <= 1) { build(o); seqSync(o, true); }
      else if (d > 2) unbuild(o); else seqSync(o, false);
    });
  }

  /* ---------- 매 프레임 ---------- */
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(100, now - lastT); lastT = now; if (dt <= 0) return;
    if (tween) { var k = clamp((now - t0) / dur, 0, 1); target = from + (goal - from) * bez(k); if (k >= 1) tween = false; } else target = goal;
    pos += (target - pos) * (1 - Math.exp(-dt / tau));
    if (Math.abs(target - pos) < 2e-4) pos = target;
    if (pos === goal && !settled) { settled = true; onGoal(); } else if (pos !== goal) settled = false;   // 도착하면 먼 슬라이드를 정리
    cam.x += (cam.tx - cam.x) * (1 - Math.exp(-dt / 330)); cam.y += (cam.ty - cam.y) * (1 - Math.exp(-dt / 330));

    // 이동 속도 → 월드 기울기와 확대
    var u = unpinned(pos), v = (u - lastU) / dt; lastU = u;
    var rt = clamp(-v * 1500, -2.4, 2.4);
    rot += (rt - rot) * (1 - Math.exp(-dt / 260));
    if (rt === 0 && Math.abs(rot) < .002) rot = 0;
    world.style.transform = 'rotate(' + rot.toFixed(3) + 'deg) scale(' + (BASE + Math.abs(rot) / 2.4 * .09).toFixed(4) + ')';

    var ms = W / 1440 * (portrait ? 1.6 : 1);
    for (var i = 0; i < slides.length; i++) {
      var s = slides[i], sx = s.off - pos, vis = sx < 1.03 && sx > -(1.03 + s.still);
      if (vis !== s.vis) { s.vis = vis; s.el.style.visibility = vis ? 'visible' : 'hidden'; }
      if (!vis) continue;
      if (!s.built) { build(s); seqSync(s, true); }
      var pin = sx < 0 ? Math.min(-sx, s.still) : 0, x = sx + pin;
      s.p = s.still ? clamp(-sx / s.still, 0, 1) : 0;
      s.el.style.transform = 'translate3d(' + (x * W).toFixed(2) + 'px,0,0)';
      if (s.def.inner) INNER[s.def.inner](s, s.p);
      for (var a = 0; a < s.scenes.length; a++) {
        var sc = s.scenes[a], amp = sc.def.amp == null ? 1 : sc.def.amp;
        for (var b = 0; b < sc.layers.length; b++) {
          var l = sc.layers[b], q = sc.ridge ? [0, .16, .06][l.k] : Q[l.k], m = (sc.ridge ? [0, 8, 20][l.k] : M[l.k]) * ms * amp;
          var tx = -x * q * W * amp * (sc.def.qa || 1) - cam.x * m + (l.ex || 0), ty = -cam.y * m * .55 + (l.ey || 0);
          l.el.style.transform = 'translate3d(' + tx.toFixed(2) + 'px,' + ty.toFixed(2) + 'px,0) scale(' + (l.es || 1).toFixed(4) + ')';
        }
      }
    }
    copyState();
    // 여정 선
    var c = slideAt(pos), fr = (c.i + (c.i < slides.length - 1 ? clamp((pos - c.off) / (1 + c.still), 0, 1) : 0)) / (slides.length - 1);
    rFill.style.transform = 'scaleX(' + fr.toFixed(4) + ')';
    rDot.style.transform = 'translate3d(' + (fr * route.clientWidth).toFixed(1) + 'px,0,0)';
    var sb = scrubAt(pos), on = !!sb && sb.p < .995;
    if (on !== scrubOn) { scrubOn = on; scrubEl.classList.toggle('on', on); }
    if (sb) scrubP.style.strokeDashoffset = (125.7 * (1 - sb.p)).toFixed(1);
    fxDraw(dt);
  }
  function copyState() {
    var g = slideAt(goal), tone = null;
    for (var i = 0; i < slides.length; i++) {
      var s = slides[i], p = s.def.scrub ? s.p : (s.still ? clamp((goal - s.off) / s.still, 0, 1) : 0);
      for (var k = 0; k < s.copies.length; k++) {
        var c = s.copies[k], st = s.i < g.i ? 'past' : s.i > g.i ? '' : (p > c.b + 1e-3 ? 'past' : p < c.a - 1e-3 ? '' : 'on');
        if (st === 'on') tone = portrait && c.ptone ? c.ptone : (c.ui || c.tone);
        if (st !== c.state) {
          c.state = st; c.el.classList.toggle('on', st === 'on'); c.el.classList.toggle('past', st === 'past');
          if (st === 'on') c.el.removeAttribute('inert'); else c.el.setAttribute('inert', '');
        }
      }
    }
    if (tone && root.getAttribute('data-tone') !== tone) root.setAttribute('data-tone', tone);
  }

  /* ---------- 입자(먼지·꽃가루·등불 빛) ---------- */
  var fx = fxc.getContext('2d'), parts = [], fkind = 'none', fa = 0;
  function fxSize() { fxc.width = Math.round(W / 2); fxc.height = Math.round(H / 2); }
  function fxKind(k) {
    fkind = k;
    var n = k === 'firefly' ? 16 : k === 'pollen' ? 26 : k === 'dust' ? 18 : 0;
    if (portrait) n = Math.round(n * .6);
    parts = [];
    for (var i = 0; i < n; i++) parts.push({ x: Math.random(), y: Math.random(), r: (k === 'firefly' ? 2.2 : 1.1) + Math.random() * (k === 'firefly' ? 2.6 : 1.8), vx: (Math.random() - .5) * .012, vy: -(Math.random() * .01 + .002), ph: Math.random() * 6.28, sp: .4 + Math.random() * .9 });
  }
  function fxDraw(dt) {
    fx.clearRect(0, 0, fxc.width, fxc.height);
    if (!parts.length) return;
    fa += dt / 1000;
    var col = fkind === 'firefly' ? '255,196,110' : fkind === 'pollen' ? '255,244,210' : '220,230,255';
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      p.x += (p.vx + Math.sin(fa * p.sp + p.ph) * .004) * dt / 1000; p.y += p.vy * dt / 1000;
      if (p.y < -.05) { p.y = 1.05; p.x = Math.random(); } if (p.x < -.05) p.x = 1.05; if (p.x > 1.05) p.x = -.05;
      var al = (fkind === 'firefly' ? .25 + .75 * Math.pow(.5 + .5 * Math.sin(fa * p.sp * 1.6 + p.ph), 2) : .3 + .3 * Math.sin(fa * p.sp + p.ph)) * .8;
      var X = p.x * fxc.width - cam.x * 6, Y = (fkind === 'firefly' ? .35 + p.y * .6 : p.y) * fxc.height - cam.y * 4, R = p.r * (fkind === 'firefly' ? 2.4 : 2);
      var g = fx.createRadialGradient(X, Y, 0, X, Y, R);
      g.addColorStop(0, 'rgba(' + col + ',' + al.toFixed(3) + ')'); g.addColorStop(1, 'rgba(' + col + ',0)');
      fx.fillStyle = g; fx.fillRect(X - R, Y - R, R * 2, R * 2);
    }
  }

  /* ---------- 입력: 휠 ---------- */
  var lastStep = 0, lastScrub = 0;
  function scrollable(t, d) {
    var el = t && t.closest && t.closest('.scrolly');
    if (!el || !el.classList.contains('on') || el.scrollHeight <= el.clientHeight + 2) return false;
    return d > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 2 : el.scrollTop > 2;
  }
  addEventListener('wheel', function (e) {
    var d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (e.deltaMode === 1) d *= 40;
    if (e.ctrlKey) return;
    if (scrollable(e.target, d)) return;
    e.preventDefault();
    var now = performance.now(), s = scrubAt(goal);
    if (s) {
      if (now - lastStep < 650) return;       // 막 도착한 직후의 휠 관성은 무시
      var end = s.off + s.still, edge = (d > 0 && goal >= end - 1e-4) || (d < 0 && goal <= s.off + 1e-4);
      if (!edge) { tween = false; tau = 240; goal = clamp(goal + clamp(d, -160, 160) / 100 * s.still / 6, s.off, end); lastScrub = now; onGoal(); return; }
      if (now - lastScrub < 420) return;      // 다 감은 직후의 관성은 무시, 새 휠에서 다음 칸
    }
    if (Math.abs(d) < 8 || now - lastStep < 1000) return;   // 휠 1회 = 1칸, 1초 잠금
    lastStep = now; step(d > 0 ? 1 : -1);
  }, { passive: false });

  /* ---------- 입력: 키보드 ---------- */
  addEventListener('keydown', function (e) {
    var tg = e.target.tagName;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(tg) || e.altKey || e.ctrlKey || e.metaKey) return;
    var k = e.key, dir = (k === 'ArrowRight' || k === 'ArrowDown' || k === 'PageDown' || (k === ' ' && tg !== 'BUTTON' && tg !== 'A')) ? 1 : (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp') ? -1 : 0;
    if (k === 'Home') { e.preventDefault(); return go(0); }
    if (k === 'End') { e.preventDefault(); return go(MAX); }
    if (!dir) return;
    e.preventDefault();
    var s = scrubAt(goal);
    if (s) { var end = s.off + s.still; if (!((dir > 0 && goal >= end - 1e-4) || (dir < 0 && goal <= s.off + 1e-4))) return go(clamp(goal + dir * s.still / 4, s.off, end), { dur: 600 }); }
    step(dir);
  });

  /* ---------- 입력: 드래그·스와이프, 놓으면 가장 가까운 칸으로 ---------- */
  var drag = null, moved = 0;
  addEventListener('pointerdown', function (e) {
    moved = 0;
    if (e.button || !e.target.closest || e.target.closest('a,button,input,textarea,select,label,.form')) return;
    var sc = e.target.closest('.scrolly.on');
    drag = { x: e.clientX, y: e.clientY, last: 0, g0: goal, touch: e.pointerType !== 'mouse', scrub: scrubAt(goal), scrolly: !!sc && sc.scrollHeight > sc.clientHeight + 2, axis: null };
    moved = 0;
  });
  addEventListener('pointermove', function (e) {
    if (e.pointerType === 'mouse') { cam.tx = (e.clientX / W - .5) * 2; cam.ty = (e.clientY / H - .5) * 2; }
    if (!drag) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.axis) { if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return; drag.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y'; document.body.classList.add('is-drag'); }
    if (drag.scrolly && drag.axis === 'y') return;                 // 상담 폼 안의 세로 스크롤은 그대로 둔다
    var useY = drag.touch && drag.axis === 'y', d = useY ? dy : dx, inc = -(d - drag.last) / (useY ? H * .8 : W);
    drag.last = d; moved = Math.max(moved, Math.abs(d));
    tween = false; tau = 90;
    if (drag.scrub) goal = clamp(goal + inc * 2.4, drag.scrub.off, drag.scrub.off + drag.scrub.still);
    else goal = clamp(clamp(goal + inc, drag.g0 - 1, drag.g0 + 1), -.06, MAX + .06);
  });
  function release() {
    if (!drag) return;
    var d = drag; drag = null; document.body.classList.remove('is-drag'); tau = 320;
    if (!d.axis || (d.scrolly && d.axis === 'y')) return;
    var delta = goal - d.g0, dir = delta > 0 ? 1 : -1;
    if (d.scrub) {
      var end = d.scrub.off + d.scrub.still, out = (d.last < 0 ? 1 : -1), atEdge = (out > 0 && d.g0 >= end - 1e-3) || (out < 0 && d.g0 <= d.scrub.off + 1e-3);
      if (atEdge && moved > 40) { goal = d.g0; step(out); } else onGoal();
      return;
    }
    goal = d.g0; target = pos;
    if (Math.abs(delta) > .08) { if (!step(dir)) go(d.g0); } else go(d.g0);
  }
  addEventListener('pointerup', release); addEventListener('pointercancel', release);
  addEventListener('click', function (e) { if (moved > 8) { e.preventDefault(); e.stopPropagation(); } moved = 0; }, true);
  addEventListener('dragstart', function (e) { e.preventDefault(); });

  /* ---------- 내부 링크, 해시 ---------- */
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]'); if (!a || a.hasAttribute('data-todo')) return;
    var id = a.getAttribute('href').slice(1); if (!(id in byId)) return;
    e.preventDefault(); goSlide(byId[id]);
  });
  addEventListener('hashchange', function () { var i = hashIndex(); if (i >= 0 && i !== cur) goSlide(i); });

  /* ---------- 크기 변경, 탭 복귀 ---------- */
  var rz;
  addEventListener('resize', function () {
    clearTimeout(rz); rz = setTimeout(function () {
      var was = portrait; W = innerWidth; H = innerHeight; portrait = H > W; fxSize();
      if (was !== portrait) { slides.forEach(unbuild); onGoal(); fxKind(slides[cur].def.fx); }
      else slides.forEach(function (s) { if (s.built) size(s); });
    }, 120);
  });
  document.addEventListener('visibilitychange', function () { lastT = performance.now(); });

  /* ---------- 시작 ---------- */
  fxSize();
  var start = hashIndex(); if (start < 0) start = 0;
  go(slides[start].off, { instant: true });
  var bar = $('#loaderBar'); if (bar) bar.style.transform = 'scaleX(.5)';
  var ready = false, done = function () { if (ready) return; ready = true; if (bar) bar.style.transform = 'scaleX(1)'; setTimeout(function () { root.classList.add('is-ready'); }, 260); };
  Promise.all([slides[start].ready, document.fonts ? document.fonts.ready : null]).then(done);
  setTimeout(done, 5000);
  requestAnimationFrame(frame);
  window.__world = { get pos() { return pos; }, get goal() { return goal; }, get rot() { return rot; }, slides: slides, stops: stops, go: go, goSlide: goSlide, step: step, cam: cam };
})();
