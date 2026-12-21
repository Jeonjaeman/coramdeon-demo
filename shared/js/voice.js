/* Coramdeon 공통: 좋아요 · 원해요 · 한마디 (취향 수집 블록)
 * <div data-coram-voice></div> 자리에 스스로 그린다. data-compact 를 붙이면 사진 없는 목록형.
 * 시안 단계: 선택과 글은 localStorage('coramdeon-voice') 에만 남고 어디로도 전송하지 않는다.
 * 본 제작: save() 한 곳만 서버 저장으로 바꾸면 된다(항목 id, 종류, 글, 언어, 시각).
 * 가짜 숫자를 보이지 않기 위해 집계 수치는 화면에 내지 않는다.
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
    done: ['고맙습니다. 시안이라 전송되지는 않았습니다.', 'ありがとうございます。デモのため送信はされていません。'],
    note: ['시안입니다. 선택과 글은 이 기기에만 저장됩니다. 실제 사이트에서는 익명으로 모아 일정 기획에 씁니다.', 'デモ版です。選択とコメントはこの端末にのみ保存されます。実際のサイトでは匿名で集計し、旅程づくりに活かします。']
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
    '.cv-note{margin:18px 0 0;font-size:12px;opacity:.6;max-width:46em}' +
    '.cv[data-compact]{margin-top:28px;font-size:14px}.cv[data-compact] .cv-t{font-size:20px}.cv[data-compact] .cv-d{display:none}' +
    '.cv[data-compact] .cv-ph{display:none!important}.cv[data-compact] .cv-list{grid-template-columns:1fr;gap:0}' +
    '.cv[data-compact] .cv-list li{display:flex;border-bottom:1px solid var(--cv-l);align-items:center;justify-content:space-between;gap:10px;padding:7px 0;border-bottom:1px solid var(--cv-l)}' +
    '.cv[data-compact] .cv-n{margin:0;font-size:14px}.cv[data-compact] .cv-b{flex-wrap:nowrap;flex:none}.cv[data-compact] button{min-height:34px;padding:0 12px;font-size:12px}' +
    '.cv[data-compact] .cv-say{margin-top:16px}' +
    '@media (max-width:820px){.cv-list{grid-template-columns:repeat(2,minmax(0,1fr))}.cv button{padding:0 12px;font-size:12.5px}.cv-n{font-size:14px}}';
  var HEART = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10.1A4.2 4.2 0 0 1 12 8a4.2 4.2 0 0 1 7.5 2.4c0 5.5-7.5 10.1-7.5 10.1z"/></svg>';
  var STAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 3.5l2.2 6.3 6.3 2.2-6.3 2.2L12 20.5l-2.2-6.3-6.3-2.2 6.3-2.2z"/></svg>';
  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { } }
  function esc(s) { return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }
  function tx(tag, cls, pair, extra) { return '<' + tag + ' class="' + cls + '" data-ko="' + esc(pair[0]) + '" data-ja="' + esc(pair[1]) + '"' + (extra || '') + '>' + pair[0] + '</' + tag + '>'; }
  function build(root, n) {
    var d = load(); d.like = d.like || {}; d.want = d.want || {}; d.notes = d.notes || [];
    var base = root.getAttribute('data-root') || '../shared/', id = 'cvsay' + n;
    root.classList.add('cv');
    root.innerHTML = tx('p', 'cv-eye', T.eye) + tx('h3', 'cv-t', T.title) + tx('p', 'cv-d', T.desc) +
      '<ul class="cv-list">' + ITEMS.map(function (it) {
        return '<li><img class="cv-ph" loading="lazy" decoding="async" width="1200" height="675" alt="" src="' + base + 'img/' + it.img + '@1200.webp">' +
          tx('span', 'cv-n', [it.ko, it.ja]) + '<span class="cv-b">' +
          '<button type="button" data-cv="like" data-id="' + it.id + '" aria-pressed="' + !!d.like[it.id] + '">' + HEART + tx('span', '', T.like) + '</button>' +
          '<button type="button" data-cv="want" data-id="' + it.id + '" aria-pressed="' + !!d.want[it.id] + '">' + STAR + tx('span', '', T.want) + '</button></span></li>';
      }).join('') + '</ul>' +
      '<div class="cv-say">' + tx('label', '', T.say, ' for="' + id + '"') +
      '<textarea id="' + id + '" maxlength="300" rows="1" placeholder="' + esc(T.ph[0]) + '" data-ko-placeholder="' + esc(T.ph[0]) + '" data-ja-placeholder="' + esc(T.ph[1]) + '"></textarea>' +
      '<button type="button" class="cv-send" data-cv="send">' + tx('span', '', T.send) + '</button>' +
      tx('p', 'cv-msg', T.done, ' hidden role="status"') + '</div>' + tx('p', 'cv-note', T.note);
    var lang = document.documentElement.lang === 'ja' ? 'ja' : 'ko';
    if (lang === 'ja') {
      root.querySelectorAll('[data-ja]').forEach(function (el) { el.innerHTML = el.getAttribute('data-ja'); });
      root.querySelectorAll('[data-ja-placeholder]').forEach(function (el) { el.placeholder = el.getAttribute('data-ja-placeholder'); });
    }
    root.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-cv]'); if (!b) return;
      var d = load(); d.like = d.like || {}; d.want = d.want || {}; d.notes = d.notes || [];
      var k = b.getAttribute('data-cv');
      if (k === 'send') {
        var ta = root.querySelector('textarea'), v = ta.value.trim(); if (!v) { ta.focus(); return; }
        d.notes.push({ text: v, lang: document.documentElement.lang, at: new Date().toISOString() }); save(d);
        ta.value = ''; root.querySelector('.cv-msg').hidden = false; return;
      }
      var on = b.getAttribute('aria-pressed') !== 'true', pid = b.getAttribute('data-id');
      if (on) d[k][pid] = 1; else delete d[k][pid]; save(d);
      document.querySelectorAll('button[data-cv="' + k + '"][data-id="' + pid + '"]').forEach(function (x) { x.setAttribute('aria-pressed', String(on)); });
    });
  }
  function init() {
    var roots = document.querySelectorAll('[data-coram-voice]'); if (!roots.length) return;
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    roots.forEach(build);
  }
  init();
})();
