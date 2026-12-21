/* DOM 글자 연출: 제목은 줄 리빌 + 글자 색 스크럽, 본문은 줄 리빌. 언어가 바뀌거나 폭이 바뀌면 다시 나눈다.
 * 숨김 상태는 전부 여기서(JS가 켜졌을 때만) 준다. */
export function initText({ gsap, ST, lenis, mobile }) {
  const E = window.CustomEase;
  const SIG = E ? E.create('sig', '.4,0,.1,1') : 'power3.out';
  const EXPO = E ? E.create('expoOut', '.14,1,.34,1') : 'expo.out';
  const lang = () => document.documentElement.lang === 'ja' ? 'ja' : 'ko';
  let ctx = null;      // 만든 트윈·트리거 묶음(gsap.context). 다시 나눌 때 통째로 되돌린다
  const keep = t => t;
  const plain = h => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent; };
  const src = el => { if (el._src == null) el._src = el.innerHTML; return el.getAttribute('data-' + lang()) || el._src; };

  function splitTitle(el) {
    const lines = src(el).split(/<br\s*\/?>/i).map(plain);
    el.textContent = '';
    const sr = document.createElement('span'); sr.className = 'sr'; sr.textContent = lines.join(' '); el.appendChild(sr);
    const out = { lines: [], chars: [] };
    lines.forEach(t => {
      const ln = document.createElement('span'); ln.className = 'ln'; ln.setAttribute('aria-hidden', 'true');
      t.split(' ').forEach((w, i) => {
        if (i) ln.appendChild(document.createTextNode(' '));
        const ws = document.createElement('span'); ws.className = 'w';
        [...w].forEach(ch => { const c = document.createElement('span'); c.className = 'c'; c.textContent = ch; ws.appendChild(c); out.chars.push(c); });
        ln.appendChild(ws);
      });
      el.appendChild(ln); out.lines.push(ln);
    });
    return out;
  }

  function tokens(text) {
    if (lang() !== 'ja') return text.split(/(\s+)/).filter(Boolean);
    let seg;
    try { seg = [...new Intl.Segmenter('ja', { granularity: 'word' }).segment(text)].map(s => s.segment); } catch (e) { seg = [...text]; }
    const out = [];
    seg.forEach(s => {                                    // 줄머리 금칙: 닫는 문장부호·작은 가나·장음은 앞 조각에 붙인다
      if (out.length && (/^[、。，．・:;!?!?)」』】〕〉》〜ー…ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ\)\]]/.test(s) || /[(「『【〔〈《\(\[]$/.test(out[out.length - 1]))) out[out.length - 1] += s;
      else out.push(s);
    });
    return out;
  }
  function splitLines(el) {
    const text = plain(src(el).replace(/<br\s*\/?>/gi, ' '));
    el.textContent = '';
    const spans = tokens(text).map(t => {
      if (/^\s+$/.test(t)) { el.appendChild(document.createTextNode(' ')); return null; }
      const s = document.createElement('span'); s.style.display = 'inline-block'; s.textContent = t; el.appendChild(s); return s;
    }).filter(Boolean);
    const rows = []; let top = null;
    spans.forEach(s => { const y = s.offsetTop; if (top === null || Math.abs(y - top) > 4) { rows.push([]); top = y; } rows[rows.length - 1].push(s.textContent); });
    const sp = lang() === 'ja' ? '' : ' ';
    el.textContent = '';
    return rows.map(r => { const ln = document.createElement('span'); ln.className = 'ln'; ln.textContent = r.join(sp); el.appendChild(ln); return ln; });
  }

  function build() {
    if (ctx) ctx.revert();
    ctx = gsap.context(make);
    ST.refresh();
  }
  function make() {
    document.querySelectorAll('[data-title]').forEach(el => {
      const { lines, chars } = splitTitle(el);
      const cs = getComputedStyle(el), full = cs.getPropertyValue('--tx').trim() || cs.color, dim = cs.getPropertyValue('--tx-dim').trim() || full;
      const own = el.classList.contains('qp-t') ? cs.color : full;
      keep(gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 90%' } })
        .fromTo(lines, { y: '0.4em' }, { y: 0, duration: 1.2, ease: 'power2.out', stagger: .15 }, 0)
        .fromTo(lines, { opacity: 0 }, { opacity: 1, duration: .8, ease: 'none', stagger: .15 }, 0));
      keep(gsap.fromTo(chars, { color: dim }, { color: own, ease: 'none', stagger: { amount: .7 }, duration: .3,
        scrollTrigger: { trigger: el, start: 'top 84%', end: 'top 38%', scrub: true } }));
    });
    document.querySelectorAll('[data-lines]').forEach(el => {
      const lines = splitLines(el);
      keep(gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 88%' } })
        .fromTo(lines, { y: '0.6em' }, { y: 0, duration: 1.2, ease: EXPO, stagger: .12 }, 0)
        .fromTo(lines, { opacity: 0 }, { opacity: 1, duration: .8, ease: 'none', stagger: .12 }, 0));
    });
    document.querySelectorAll('[data-fade]').forEach(el => {
      keep(gsap.fromTo(el, { y: '1.4em', opacity: 0 }, { y: 0, opacity: 1, duration: 1.4, ease: SIG, clearProps: 'transform', scrollTrigger: { trigger: el, start: 'top 92%' } }));
    });
    document.querySelectorAll('[data-rule]').forEach(el => {
      keep(gsap.fromTo(el, { scaleX: 0 }, { scaleX: 1, duration: 2, ease: SIG, scrollTrigger: { trigger: el, start: 'top 94%' } }));
    });
    document.querySelectorAll('[data-row]').forEach(el => {
      keep(gsap.fromTo(el.querySelectorAll('time,.day-t'), { y: 26, opacity: 0 }, { y: 0, opacity: 1, duration: 1.3, ease: 'power2.out', stagger: .1, scrollTrigger: { trigger: el, start: 'top 92%' } }));
    });
    // 히어로: 첫 화면에서 스크롤하면 서서히 물러난다
    const hero = document.querySelector('.hero');
    keep(gsap.fromTo(hero, { opacity: 1, y: 0 }, { opacity: 0, y: -60, ease: 'none', scrollTrigger: { trigger: hero, start: 'top top', end: '70% top', scrub: true } }));
  }

  function heroIn() {
    const h = document.querySelector('[data-hero-title]'); if (!h) return;
    const lines = h.innerHTML.split(/<br\s*\/?>/i);
    h.innerHTML = lines.map(l => `<span class="ln">${l}</span>`).join('');
    const tl = gsap.timeline();
    tl.fromTo(h.children, { y: '0.9em', opacity: 0 }, { y: 0, opacity: 1, duration: 1.7, ease: SIG, stagger: .16 }, .25)
      .fromTo('[data-hero]', { y: '1.2em', opacity: 0 }, { y: 0, opacity: 1, duration: 1.4, ease: SIG, stagger: .14 }, .7);
  }

  let lastW = innerWidth, to = 0, ready = false, heroShown = false;
  const start = () => { build(); if (!heroShown) gsap.set('[data-hero-title],[data-hero]', { opacity: 0 }); };
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(() => { start(); ready && heroShow(); });
  function heroShow() { if (heroShown) return; heroShown = true; gsap.set('[data-hero-title]', { opacity: 1 }); heroIn(); }
  document.addEventListener('mf:ready', () => { ready = true; setTimeout(heroShow, 150); });
  setTimeout(() => { ready = true; heroShow(); }, 9000);
  document.addEventListener('langchange', () => { build(); if (heroShown) { gsap.set('[data-hero-title],[data-hero]', { opacity: 1, y: 0 }); } });
  addEventListener('resize', () => { if (innerWidth === lastW) return; lastW = innerWidth; clearTimeout(to); to = setTimeout(build, 260); });
}
