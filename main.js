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

  // Custom BMW model picker (replaces native select scrollbar)
  var sel = document.getElementById('modelSelect');
  var pick = document.getElementById('modelPick');
  var pickBtn = document.getElementById('modelPickBtn');
  var pickVal = document.getElementById('modelPickVal');
  var pickPanel = document.getElementById('modelPickPanel');
  var pickList = document.getElementById('modelPickList');
  var pickSearch = document.getElementById('modelPickSearch');
  var models = window.BASHARA_MODELS || [];
  var PLACEHOLDER = 'აირჩიეთ თქვენი მოდელი...';

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  if (sel) {
    models.forEach(function (m) {
      var o = document.createElement('option');
      o.value = m;
      o.textContent = m;
      sel.appendChild(o);
    });
  }

  function renderModelList(filter) {
    if (!pickList) return;
    var q = (filter || '').trim().toLowerCase();
    var list = !q ? models : models.filter(function (m) { return m.toLowerCase().indexOf(q) !== -1; });
    var current = sel ? sel.value : '';
    pickList.innerHTML = list.length
      ? list.map(function (m) {
          return '<button type="button" class="pick__opt' + (m === current ? ' is-active' : '') + '" role="option" data-value="' + esc(m) + '">' + esc(m) + '</button>';
        }).join('')
      : '<p class="pick__empty">მოდელი ვერ მოიძებნა</p>';
  }

  function setModel(value) {
    if (!sel) return;
    sel.value = value || '';
    sel.classList.toggle('invalid', false);
    if (pickVal) {
      pickVal.textContent = value || PLACEHOLDER;
      pickVal.classList.toggle('is-placeholder', !value);
    }
    if (pickList) {
      pickList.querySelectorAll('.pick__opt').forEach(function (b) {
        b.classList.toggle('is-active', b.getAttribute('data-value') === value);
      });
    }
  }

  function closePick() {
    if (!pick || !pickPanel || !pickBtn) return;
    pick.classList.remove('is-open');
    pickPanel.hidden = true;
    pickBtn.setAttribute('aria-expanded', 'false');
  }

  function openPick() {
    if (!pick || !pickPanel || !pickBtn) return;
    pick.classList.add('is-open');
    pickPanel.hidden = false;
    pickBtn.setAttribute('aria-expanded', 'true');
    renderModelList(pickSearch ? pickSearch.value : '');
    if (pickSearch) setTimeout(function () { pickSearch.focus(); }, 0);
  }

  if (pick && pickBtn && pickList) {
    pickVal && pickVal.classList.add('is-placeholder');
    renderModelList('');

    pickBtn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (pick.classList.contains('is-open')) closePick();
      else openPick();
    });

    pickList.addEventListener('click', function (e) {
      var opt = e.target.closest('.pick__opt');
      if (!opt) return;
      setModel(opt.getAttribute('data-value') || '');
      closePick();
    });

    if (pickSearch) {
      pickSearch.addEventListener('input', function () {
        renderModelList(pickSearch.value);
      });
      pickSearch.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
          e.preventDefault();
          closePick();
          pickBtn.focus();
        }
      });
    }

    document.addEventListener('click', function (e) {
      if (!pick.classList.contains('is-open')) return;
      if (!e.target.closest('#modelPick')) closePick();
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && pick.classList.contains('is-open')) closePick();
    });
  }

  // Booking form -> WhatsApp
  var form = document.getElementById('bookingForm');
  var err = document.getElementById('formError');
  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = form.elements;
    var req = ['first', 'last', 'phone', 'model'];
    var bad = req.filter(function (n) {
      var ok = f[n].value.trim() !== '';
      f[n].classList.toggle('invalid', !ok);
      if (n === 'model' && pickBtn) pickBtn.classList.toggle('invalid', !ok);
      return !ok;
    });
    err.hidden = bad.length === 0;
    if (bad.length) {
      if (bad[0] === 'model' && pickBtn) {
        openPick();
        pickBtn.focus();
      } else {
        f[bad[0]].focus();
      }
      return;
    }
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
