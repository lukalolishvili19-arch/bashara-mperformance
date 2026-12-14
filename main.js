(function () {
  'use strict';

  // Mobile menu
  var burger = document.getElementById('burger');
  function closeMenu() { document.body.classList.remove('menu-open'); burger && burger.setAttribute('aria-expanded', 'false'); }
  if (burger) burger.addEventListener('click', function () {
    var open = document.body.classList.toggle('menu-open');
    burger.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  document.querySelectorAll('#nav a').forEach(function (a) { a.addEventListener('click', closeMenu); });

  // Results rendering moved to js/public-content.js (data-adapter)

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
