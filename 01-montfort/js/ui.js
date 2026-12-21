/* 캔버스와 무관하게 늘 도는 것: 상담 폼 안내, 여정 표시 클릭 */
(function () {
  var form = document.querySelector('.fm');
  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault();
    var n = form.querySelector('.fm-note'); n.hidden = false; n.focus && n.setAttribute('tabindex', '-1'); n.focus();
  });
  document.querySelectorAll('[data-todo]').forEach(function (a) {
    a.addEventListener('click', function (e) { e.preventDefault(); var n = document.querySelector('.fm-note'); if (n) { n.hidden = false; n.scrollIntoView({ block: 'center', behavior: 'smooth' }); } });
  });
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#"]'); if (!a) return;
    var id = a.getAttribute('href'); if (id.length < 2) return;
    var el = document.querySelector(id); if (!el) return;
    e.preventDefault();
    if (window.__lenis) window.__lenis.scrollTo(el, { duration: 2.2 }); else el.scrollIntoView({ behavior: 'smooth' });
    el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true });
  });
})();
