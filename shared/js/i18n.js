/* Coramdeon 공통: 한국어/일본어 전환
 * 마크업: <h1 data-ko="당신은 원래 여왕이다" data-ja="あなたは、もともと女王。"></h1>
 *         줄바꿈은 값 안에 <br> 사용 가능(innerHTML로 넣음). 속성용: data-ko-aria-label / data-ja-aria-label, data-ko-placeholder ...
 * 전환 버튼: <button data-lang="ko">KO</button> <button data-lang="ja">JA</button> (현재 언어에 aria-pressed="true")
 * 주소 ?lang=ja 가 가장 우선, 다음 localStorage, 다음 브라우저 언어(ja면 ja), 기본 ko.
 * 언어가 바뀌면 document에 'langchange' 이벤트(detail.lang). 글자 분할 애니메이션은 이 이벤트에서 다시 분할할 것.
 */
(function () {
  const KEY = 'coramdeon-lang';
  const q = new URLSearchParams(location.search).get('lang');
  let lang = (q === 'ja' || q === 'ko') ? q : (localStorage.getItem(KEY) || ((navigator.language || '').toLowerCase().startsWith('ja') ? 'ja' : 'ko'));
  function apply(l, silent) {
    lang = l; document.documentElement.lang = l; document.documentElement.dataset.lang = l;
    document.querySelectorAll('[data-' + l + ']').forEach(el => { el.innerHTML = el.getAttribute('data-' + l); });
    ['aria-label', 'placeholder', 'title', 'alt', 'content'].forEach(a => {
      document.querySelectorAll('[data-' + l + '-' + a + ']').forEach(el => el.setAttribute(a, el.getAttribute('data-' + l + '-' + a)));
    });
    document.querySelectorAll('[data-lang]:not(html)').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === l)));
    try { localStorage.setItem(KEY, l); } catch (e) { }
    if (!silent) document.dispatchEvent(new CustomEvent('langchange', { detail: { lang: l } }));
  }
  window.CoramLang = { get: () => lang, set: l => apply(l) };
  document.addEventListener('click', e => { const b = e.target.closest('[data-lang]:not(html)'); if (b) { e.preventDefault(); apply(b.dataset.lang); } });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => apply(lang, true)); else apply(lang, true);
})();
