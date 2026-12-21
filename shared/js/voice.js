/* Coramdeon 공통: 좋아요 · 원해요 · 한마디 (취향 수집 블록)
 * <div data-coram-voice></div> 자리에 스스로 그린다. data-compact 를 붙이면 사진 없는 목록형.
 * 누적 저장: Cloudflare Worker + D1 (../voice-api). 좋아요 수와 한마디는 공개 누적, 원해요는 운영자만 보는 수요 자료.
 * 개인정보는 받지 않는다. 방문자 구분은 브라우저의 무작위 값뿐.
 * 숫자는 실제 누적만 보이고 0이면 숨긴다.
 */
(function () {
  var KEY = 'coramdeon-voice';
  var ITEMS = [
    { id: 'cafe', img: 's4_cafe', ko: '숲 정원 카페의 차 한 잔', ja: '森の庭カフェでお茶を' },
    { id: 'fortress', img: 's4_fortress', ko: '산성 성곽길 산책', ja: '山城の城壁道をさんぽ' },
    { id: 'dining', img: 's4_dining', ko: '한옥에서의 한우 코스', ja: '韓屋でいただく韓牛コース' },
    { id: 'hanok', img: 's5_courtyard', ko: '한옥 독채의 하룻밤', ja: '韓屋一棟で過ごす一夜' },
    { id: 'lake', img: 's4_lake', ko: '호숫가의 고요한 시간', ja: '湖畔の静かな時間' },
    { id: 'valley', img: 's4_valley', ko: '계곡 물소리 곁의 오후', ja: 'せせらぎのそばの午後' }
  ];
  var T = {
    eye: ['Your Voice', 'Your Voice'],
    title: ['어떤 순간에 마음이 가나요', 'どの瞬間に心が動きますか'],
    desc: ['끌리는 순간에 표시해 주세요. 남겨 주신 마음을 모아 다음 여정을 짓습니다.', '気になる瞬間にしるしを付けてください。いただいた声を集めて、次の旅をつくります。'],
    like: ['좋아요', 'いいね'], want: ['원해요', '行きたい'],
    say: ['한마디 남기기', 'ひとこと残す'],
    ph: ['예: 혼자 걷는 시간이 조금 더 길었으면 해요', '例：ひとりで歩く時間がもう少しほしいです'],
    send: ['남기기', '残す'],
    done: ['고맙습니다. 남겨 주신 한마디가 아래에 더해졌습니다.', 'ありがとうございます。いただいたひとことを下に加えました。'],
    err: ['지금은 남기지 못했습니다. 잠시 뒤 다시 시도해 주세요. 주소나 연락처는 적을 수 없습니다.', 'ただいま送信できませんでした。少し時間をおいてお試しください。URLや連絡先は書けません。'],
    tot: ['지금까지 모인 한마디', 'これまでに集まったひとこと'],
    note: ['좋아요 수와 한마디는 다녀가신 분들이 남긴 그대로 쌓입니다. 이름과 연락처는 받지 않습니다.', 'いいねの数とひとことは、訪れた方が残したものがそのまま積み重なります。お名前や連絡先はいただきません。']
  };
  var CSS = '.cv{margin-top:clamp(56px,9vh,120px);text-align:left;font-size:15px;line-height:1.6;--cv-a:#c4a264;--cv-l:color-mix(in srgb,currentColor 26%,transparent)}' +
    '.cv *{box-sizing:border-box}' +
    '.cv-eye{font-size:12px;letter-spacing:.32em;text-transform:uppercase;opacity:.7;margin:0 0 14px}' +
    '.cv-t{font:inherit;font-size:clamp(24px,2.6vw,40px);line-height:1.3;font-weight:500;margin:0 0 12px}' +
    '.cv-d{max-width:34em;opacity:.8;margin:0 0 clamp(22px,4vh,40px)}' +
    '.cv-list{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(18px,2.4vw,34px) clamp(12px,1.8vw,26px)}' +
    '.cv .cv-list li{display:block;position:static!important;margin:0;padding:0;min-width:0;width:auto!important;height:auto!important;transform:none!important;opacity:1!important;border:0;background:none;counter-increment:none}.cv .cv-list li::before,.cv .cv-list li::after{content:none!important}' +
    '.cv .cv-ph{display:block!important;position:static!important;inset:auto!important;width:100%!important;max-width:100%!important;height:auto!important;aspect-ratio:4/3!important;object-fit:cover!important;object-position:50% 50%!important;transform:none!important;opacity:1!important;filter:none!important;clip-path:none!important;border-radius:2px;margin:0 0 12px!important}' +
    '.cv-n{display:block;margin-bottom:10px;font-size:15px}' +
    '.cv-b{display:flex;flex-wrap:wrap;gap:8px}' +
    '.cv button{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:0 16px;border:1px solid var(--cv-l);border-radius:999px;font-size:13px;letter-spacing:.04em;transition:background .25s,color .25s,border-color .25s;-webkit-tap-highlight-color:transparent}' +
    '.cv button:hover{border-color:currentColor}.cv button:focus-visible{outline:2px solid var(--cv-a);outline-offset:2px}' +
    '.cv button[aria-pressed=true],.cv .cv-send{background:var(--cv-a);border-color:var(--cv-a);color:#17130d}' +
    '.cv button svg{width:14px;height:14px;flex:none}.cv button[aria-pressed=true] svg{fill:currentColor}' +
    '.cv-say{margin-top:clamp(26px,4.5vh,46px);display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px 14px;align-items:end;max-width:760px}' +
    '.cv-say label{grid-column:1/-1;font-size:13px;letter-spacing:.08em;opacity:.8}' +
    '.cv-say textarea{font:inherit;color:inherit;background:color-mix(in srgb,currentColor 5%,transparent);border:0;border-bottom:1px solid var(--cv-l);border-radius:0;padding:12px 12px;min-height:48px;height:48px;resize:vertical;width:100%}' +
    '.cv-say textarea::placeholder{color:inherit;opacity:.5}.cv-say textarea:focus{outline:none;border-bottom-color:var(--cv-a)}' +
    '.cv-msg{grid-column:1/-1;margin:0;font-size:13px;color:var(--cv-a)}' +
    '.cv .cv-c{font-weight:600;font-variant-numeric:tabular-nums}.cv .cv-c:empty{display:none}' +
    '.cv-err{color:#c4553f!important}.cv button[disabled]{opacity:.5;cursor:default}' +
    '.cv-tot{margin:26px 0 0;font-size:13px;letter-spacing:.06em;opacity:.8}.cv-tot b{color:var(--cv-a);margin-left:4px}' +
    '.cv .cv-cm{list-style:none;margin:10px 0 0;padding:0;max-width:760px;max-height:340px;overflow-y:auto;overscroll-behavior:contain;border-top:1px solid var(--cv-l)}' +
    '.cv .cv-cm:empty{display:none}.cv .cv-cm li{display:flex!important;justify-content:space-between;align-items:baseline;gap:16px;padding:12px 0;border-bottom:1px solid var(--cv-l);position:static!important;opacity:1!important;transform:none!important}' +
    '.cv .cv-cm p{margin:0;font-size:14px;line-height:1.6;overflow-wrap:anywhere}.cv .cv-cm time{flex:none;font-size:11px;letter-spacing:.06em;opacity:.55}' +
    '.cv-note{margin:18px 0 0;font-size:12px;opacity:.6;max-width:46em}' +
    '.cv[data-compact]{margin-top:28px;font-size:14px}.cv[data-compact] .cv-t{font-size:20px}.cv[data-compact] .cv-d{display:none}' +
    '.cv[data-compact] .cv-ph{display:none!important}.cv[data-compact] .cv-list{grid-template-columns:1fr;gap:0}' +
    '.cv[data-compact] .cv-list li{display:flex;border-bottom:1px solid var(--cv-l);align-items:center;justify-content:space-between;gap:10px;padding:7px 0;border-bottom:1px solid var(--cv-l)}' +
    '.cv[data-compact] .cv-n{margin:0;font-size:14px}.cv[data-compact] .cv-b{flex-wrap:nowrap;flex:none}.cv[data-compact] button{min-height:34px;padding:0 12px;font-size:12px}' +
    '.cv[data-compact] .cv-say{margin-top:16px}' +
    '@media (max-width:820px){.cv-list{grid-template-columns:repeat(2,minmax(0,1fr))}.cv button{padding:0 12px;font-size:12.5px}.cv-n{font-size:14px}}';
  var HEART = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10.1A4.2 4.2 0 0 1 12 8a4.2 4.2 0 0 1 7.5 2.4c0 5.5-7.5 10.1-7.5 10.1z"/></svg>';
  var STAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 3.5l2.2 6.3 6.3 2.2-6.3 2.2L12 20.5l-2.2-6.3-6.3-2.2 6.3-2.2z"/></svg>';
  var API = 'https://coramdeon-voice.jeonjaeman9668.workers.dev';
  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { } }
  function visitor() {
    var d = load();
    if (!d.v) { d.v = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'v-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12); save(d); }
    return d.v;
  }
  function call(path, body) {
    return fetch(API + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {})
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw j; return j; }); });
  }
  function esc(s) { return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }
  function tx(tag, cls, pair, extra) { return '<' + tag + ' class="' + cls + '" data-ko="' + esc(pair[0]) + '" data-ja="' + esc(pair[1]) + '"' + (extra || '') + '>' + pair[0] + '</' + tag + '>'; }
  var roots = [], st8 = null;
  function paint() {                       // 서버 상태(누적 수, 한마디, 내 선택)를 모든 블록에 반영
    if (!st8) return;
    var mine = {}; st8.mine.forEach(function (m) { mine[m.kind + ':' + m.item] = 1; });
    roots.forEach(function (root) {
      root.querySelectorAll('button[data-id]').forEach(function (b) {
        var k = b.getAttribute('data-cv'), id = b.getAttribute('data-id');
        b.setAttribute('aria-pressed', String(!!mine[k + ':' + id]));
        if (k === 'like') { var c = b.querySelector('.cv-c'), n = st8.likes[id] || 0; c.textContent = n ? String(n) : ''; }
      });
      var ul = root.querySelector('.cv-cm'); ul.textContent = '';
      st8.comments.forEach(function (c) {
        var li = document.createElement('li'), p = document.createElement('p'), t = document.createElement('time');
        p.textContent = c.text; p.lang = c.lang; t.textContent = c.at.slice(0, 10).replace(/-/g, '.'); t.dateTime = c.at;
        li.appendChild(p); li.appendChild(t); ul.appendChild(li);
      });
      root.querySelector('.cv-tot b').textContent = String(st8.total);
      root.querySelector('.cv-tot').hidden = !st8.total;
    });
  }
  function build(root, n) {
    var base = root.getAttribute('data-root') || '../shared/', id = 'cvsay' + n;
    root.classList.add('cv');
    root.innerHTML = tx('p', 'cv-eye', T.eye) + tx('h3', 'cv-t', T.title) + tx('p', 'cv-d', T.desc) +
      '<ul class="cv-list">' + ITEMS.map(function (it) {
        return '<li><img class="cv-ph" loading="lazy" decoding="async" width="1200" height="675" alt="" src="' + base + 'img/' + it.img + '@1200.webp">' +
          tx('span', 'cv-n', [it.ko, it.ja]) + '<span class="cv-b">' +
          '<button type="button" data-cv="like" data-id="' + it.id + '" aria-pressed="false">' + HEART + tx('span', '', T.like) + '<b class="cv-c"></b></button>' +
          '<button type="button" data-cv="want" data-id="' + it.id + '" aria-pressed="false">' + STAR + tx('span', '', T.want) + '</button></span></li>';
      }).join('') + '</ul>' +
      '<div class="cv-say">' + tx('label', '', T.say, ' for="' + id + '"') +
      '<textarea id="' + id + '" maxlength="300" rows="1" placeholder="' + esc(T.ph[0]) + '" data-ko-placeholder="' + esc(T.ph[0]) + '" data-ja-placeholder="' + esc(T.ph[1]) + '"></textarea>' +
      '<button type="button" class="cv-send" data-cv="send">' + tx('span', '', T.send) + '</button>' +
      tx('p', 'cv-msg', T.done, ' hidden role="status"') + tx('p', 'cv-msg cv-err', T.err, ' hidden role="alert"') + '</div>' +
      '<p class="cv-tot" hidden>' + tx('span', '', T.tot) + ' <b></b></p><ul class="cv-cm" aria-live="polite"></ul>' + tx('p', 'cv-note', T.note);
    if (document.documentElement.lang === 'ja') {
      root.querySelectorAll('[data-ja]').forEach(function (el) { el.innerHTML = el.getAttribute('data-ja'); });
      root.querySelectorAll('[data-ja-placeholder]').forEach(function (el) { el.placeholder = el.getAttribute('data-ja-placeholder'); });
    }
    root.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-cv]'); if (!b || b.disabled) return;
      var k = b.getAttribute('data-cv'), ok = root.querySelector('.cv-msg:not(.cv-err)'), err = root.querySelector('.cv-err');
      if (k === 'send') {
        var ta = root.querySelector('textarea'), v = ta.value.trim(); if (v.length < 2) { ta.focus(); return; }
        b.disabled = true; ok.hidden = true; err.hidden = true;
        call('/comment', { visitor: visitor(), text: v, lang: document.documentElement.lang }).then(function (s) { st8 = s; ta.value = ''; ok.hidden = false; paint(); })
          .catch(function () { err.hidden = false; }).then(function () { b.disabled = false; });
        return;
      }
      var on = b.getAttribute('aria-pressed') !== 'true', pid = b.getAttribute('data-id');
      b.setAttribute('aria-pressed', String(on));                    // 먼저 눌린 모습으로, 서버 응답으로 확정
      if (st8) { st8.mine = st8.mine.filter(function (m) { return !(m.kind === k && m.item === pid); }); if (on) st8.mine.push({ kind: k, item: pid }); if (k === 'like') st8.likes[pid] = Math.max(0, (st8.likes[pid] || 0) + (on ? 1 : -1)); paint(); }
      call('/react', { visitor: visitor(), item: pid, kind: k, on: on }).then(function (s) { st8 = s; paint(); }).catch(function () { });
    });
  }
  function init() {
    roots = Array.prototype.slice.call(document.querySelectorAll('[data-coram-voice]')); if (!roots.length) return;
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    roots.forEach(build);
    call('/state?v=' + encodeURIComponent(visitor())).then(function (s) { st8 = s; paint(); }).catch(function () { });
  }
  init();
})();
