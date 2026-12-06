(function () {
  'use strict';
  var CONCEPT = 'დიზაინის კონცეპტი / შეივსება კლიენტის მასალით';

  // Mobile menu
  var burger = document.getElementById('burger');
  function closeMenu() { document.body.classList.remove('menu-open'); burger && burger.setAttribute('aria-expanded', 'false'); }
  if (burger) burger.addEventListener('click', function () {
    var open = document.body.classList.toggle('menu-open');
    burger.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  document.querySelectorAll('#nav a').forEach(function (a) { a.addEventListener('click', closeMenu); });

  // Results
  var grid = document.getElementById('resultsGrid');
  var empty = document.getElementById('resultsEmpty');
  var data = window.BASHARA_RESULTS || [];
  var state = { series: 'all', stage: 'all' };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function val(v, unit) { return (v === null || v === undefined || v === '') ? '<i class="dash">—</i>' : esc(v) + (unit ? '<small>' + unit + '</small>' : ''); }
  function card(r) {
    var hasNums = [r.hpStock, r.hpTuned, r.t0_100, r.t100_200, r.quarterMile].some(function (v) { return v !== null && v !== undefined && v !== ''; });
    var photo = r.photo ? '<img src="' + esc(r.photo) + '" alt="' + esc(r.model) + '">' :
      '<div class="photo photo--card"><div class="photo__stripe"></div><div class="photo__label"><b>ფოტო</b><span>' + CONCEPT + '</span></div></div>';
    return '<article class="rcard">' +
      '<div class="rcard__media">' + photo + (r.verified ? '<span class="flag">Bashara-ს სამუშაო</span>' : '<span class="flag flag--muted">მაგალითი</span>') + '</div>' +
      '<div class="rcard__body">' +
        '<div class="rcard__title"><h3>' + esc(r.model) + '</h3><span class="code">' + esc(r.chassis) + ' · ' + esc(r.engine) + '</span></div>' +
        '<div class="rcard__tags">' + (r.work || []).map(function (w) { return '<span>' + esc(w) + '</span>'; }).join('') + '</div>' +
        '<div class="hp"><div><span>სტოკი</span><b>' + val(r.hpStock, 'ც.ძ.') + '</b></div><em>→</em><div><span>ტიუნინგი</span><b class="blue">' + val(r.hpTuned, 'ც.ძ.') + '</b></div></div>' +
        '<dl class="metrics"><div><dt>0-100</dt><dd>' + val(r.t0_100, 'წმ') + '</dd></div><div><dt>100-200</dt><dd>' + val(r.t100_200, 'წმ') + '</dd></div><div><dt>1/4 მილი</dt><dd>' + val(r.quarterMile, 'წმ') + '</dd></div></dl>' +
        (hasNums ? '' : '<p class="concept-badge">' + CONCEPT + '</p>') +
      '</div></article>';
  }
  function render() {
    if (!grid) return;
    var list = data.filter(function (r) {
      return (state.series === 'all' || r.series === state.series) && (state.stage === 'all' || String(r.stage) === state.stage);
    });
    var limit = parseInt(grid.getAttribute('data-limit'), 10);
    if (limit) list = list.slice(0, limit);
    grid.innerHTML = list.map(card).join('');
    if (empty) empty.hidden = list.length > 0;
  }
  document.querySelectorAll('.fgroup').forEach(function (g) {
    var key = g.getAttribute('data-filter');
    g.querySelectorAll('.chip').forEach(function (b) {
      b.addEventListener('click', function () {
        g.querySelectorAll('.chip').forEach(function (x) { x.classList.toggle('is-active', x === b); });
        state[key] = b.getAttribute('data-value');
        render();
      });
    });
  });
  render();


  // Booking form -> WhatsApp
  var sel = document.getElementById('modelSelect');
  (window.BASHARA_MODELS || []).forEach(function (m) { var o = document.createElement('option'); o.value = m; o.textContent = m; sel && sel.appendChild(o); });
  var form = document.getElementById('bookingForm');
  var err = document.getElementById('formError');
  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = form.elements;
    var req = ['first', 'last', 'phone', 'model'];
    var bad = req.filter(function (n) { var ok = f[n].value.trim() !== ''; f[n].classList.toggle('invalid', !ok); return !ok; });
    err.hidden = bad.length === 0;
    if (bad.length) { f[bad[0]].focus(); return; }
    var svcs = Array.prototype.filter.call(form.querySelectorAll('input[name="svc"]'), function (c) { return c.checked; }).map(function (c) { return c.value; });
    var text = 'გამარჯობა! ჯავშნის მოთხოვნა საიტიდან:\n' +
      'სახელი: ' + f.first.value.trim() + ' ' + f.last.value.trim() + '\n' +
      'ტელეფონი: ' + f.phone.value.trim() + '\n' +
      'BMW: ' + f.model.value + '\n' +
      'სერვისები: ' + (svcs.length ? svcs.join(', ') : '—') + '\n' +
      'მიზანი: ' + (f.goal.value.trim() || '—');
    var url = 'https://wa.me/995571089988?text=' + encodeURIComponent(text);
    form.setAttribute('data-wa', url);
    window.open(url, '_blank', 'noopener');
  });
})();
