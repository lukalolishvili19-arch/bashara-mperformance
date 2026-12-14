(function () {
  'use strict';
  var D = window.BasharaData;
  var CFG = window.BASHARA_CONFIG || {};
  if (!D) {
    document.body.innerHTML = '<p style="padding:24px">data-adapter ვერ ჩაიტვირთა.</p>';
    return;
  }

  var loginView = document.getElementById('loginView');
  var appView = document.getElementById('appView');
  var modalRoot = document.getElementById('modalRoot');
  var urlCache = {};

  function toast(msg, type) {
    var el = document.createElement('div');
    el.className = 'toast toast--' + (type || 'ok');
    el.textContent = msg;
    document.getElementById('toasts').appendChild(el);
    setTimeout(function () { el.remove(); }, 3200);
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function confirmDel(label) {
    return window.confirm('წავშალოთ „' + label + '“? ეს მოქმედება ადასტურებას საჭიროებს.');
  }

  var TAB_IDS = ['prices', 'categories', 'presets', 'guides', 'posts', 'cars'];
  var GEN_OPTS = ['E', 'F', 'G'];
  var guidesFilterState = { categoryId: '', generation: '', engine: '' };
  var categoriesCache = [];
  var presetsCache = { sections: [], engines: [], engines_by_gen: {}, chassis_by_gen: {} };

  function callData(method) {
    var args = Array.prototype.slice.call(arguments, 1);
    if (typeof D[method] !== 'function') {
      toast('მეთოდი „' + method + '“ ჯერ არ არის data-adapter-ში', 'err');
      return Promise.reject(new Error('missing ' + method));
    }
    return D[method].apply(D, args);
  }

  function newLocalId(prefix) {
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }

  function isServiceCard(s) {
    return Array.isArray(s.bullets);
  }

  function serviceHasBullets(s) {
    return Array.isArray(s.bullets) && s.bullets.length > 0;
  }

  function cselectPairHtml(fieldClass, pairs, current, modClass) {
    var list = pairs.slice();
    if (current && !list.some(function (p) { return p.value === current; })) {
      list.unshift({ value: current, label: current });
    }
    var value = current || (list[0] && list[0].value) || '';
    var label = value;
    list.forEach(function (p) { if (p.value === value) label = p.label; });
    var opts = list.map(function (p) {
      return '<button type="button" class="cselect__opt' + (p.value === value ? ' is-active' : '') + '" role="option" data-value="' + esc(p.value) + '">' + esc(p.label) + '</button>';
    }).join('');
    return '<div class="cselect ' + fieldClass + (modClass ? ' ' + modClass : '') + '" data-value="' + esc(value) + '">' +
      '<button type="button" class="cselect__btn" aria-haspopup="listbox" aria-expanded="false">' +
        '<span class="cselect__val">' + esc(label) + '</span><i class="cselect__chev" aria-hidden="true"></i>' +
      '</button>' +
      '<div class="cselect__list" role="listbox">' + opts + '</div>' +
    '</div>';
  }

  function normalizeStep(step) {
    if (step == null) return { text: '', media: [] };
    if (typeof step === 'string') return { text: step, media: [] };
    return { text: step.text || '', media: (step.media || []).slice() };
  }

  function sanitizeHtml(dirty) {
    var allowed = { P: 1, BR: 1, STRONG: 1, B: 1, EM: 1, I: 1, U: 1, H3: 1, H4: 1, UL: 1, OL: 1, LI: 1, A: 1, IMG: 1, VIDEO: 1, SOURCE: 1, DIV: 1 };
    var wrap = document.createElement('div');
    wrap.innerHTML = dirty || '';
    function clean(node) {
      var children = Array.prototype.slice.call(node.childNodes);
      children.forEach(function (ch) {
        if (ch.nodeType === 8) { node.removeChild(ch); return; }
        if (ch.nodeType === 3) return;
        if (ch.nodeType !== 1) { node.removeChild(ch); return; }
        var tag = ch.tagName;
        if (!allowed[tag]) {
          while (ch.firstChild) node.insertBefore(ch.firstChild, ch);
          node.removeChild(ch);
          return;
        }
        Array.prototype.slice.call(ch.attributes).forEach(function (attr) {
          var n = attr.name.toLowerCase();
          if (n.indexOf('on') === 0 || n === 'style') ch.removeAttribute(attr.name);
        });
        if (tag === 'A') {
          var href = (ch.getAttribute('href') || '').trim();
          if (!/^(https?:|mailto:)/i.test(href) || /javascript:/i.test(href)) {
            ch.removeAttribute('href');
          } else ch.setAttribute('href', href);
          ch.removeAttribute('target');
        }
        if (tag === 'IMG') {
          var src = (ch.getAttribute('src') || '').trim();
          if (!src || /javascript:/i.test(src)) node.removeChild(ch);
          else { ch.setAttribute('src', src); Array.prototype.slice.call(ch.attributes).forEach(function (a) {
            if (a.name !== 'src' && a.name !== 'alt') ch.removeAttribute(a.name);
          }); }
          return;
        }
        if (tag === 'VIDEO') {
          Array.prototype.slice.call(ch.attributes).forEach(function (a) {
            if (a.name !== 'src' && a.name !== 'controls') ch.removeAttribute(a.name);
          });
        }
        if (tag === 'SOURCE') {
          var ssrc = (ch.getAttribute('src') || '').trim();
          if (!ssrc || /javascript:/i.test(ssrc)) node.removeChild(ch);
          else ch.setAttribute('src', ssrc);
        }
        if (tag === 'DIV') {
          var p = document.createElement('p');
          while (ch.firstChild) p.appendChild(ch.firstChild);
          node.replaceChild(p, ch);
          clean(p);
          return;
        }
        clean(ch);
      });
    }
    clean(wrap);
    return wrap.innerHTML.trim();
  }

  function rteHtml(name, html) {
    return '<div class="rte" data-rte="' + esc(name) + '">' +
      '<div class="rte__bar">' +
        '<button type="button" data-cmd="bold"><b>B</b></button>' +
        '<button type="button" data-cmd="italic"><i>I</i></button>' +
        '<button type="button" data-cmd="h3">H3</button>' +
        '<button type="button" data-cmd="h4">H4</button>' +
        '<button type="button" data-cmd="ul">• სია</button>' +
        '<button type="button" data-cmd="ol">1. სია</button>' +
        '<button type="button" data-cmd="link">ლინკი</button>' +
        '<button type="button" data-cmd="image">სურათი</button>' +
      '</div>' +
      '<div class="rte__body" contenteditable="true">' + (html || '') + '</div>' +
    '</div>';
  }

  function bindRte(root) {
    root.querySelectorAll('.rte').forEach(function (rte) {
      var body = rte.querySelector('.rte__body');
      rte.querySelectorAll('.rte__bar button').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
          e.preventDefault();
          body.focus();
          var cmd = btn.getAttribute('data-cmd');
          if (cmd === 'h3' || cmd === 'h4') document.execCommand('formatBlock', false, cmd);
          else if (cmd === 'link') {
            var u = window.prompt('URL (https://…)', 'https://');
            if (u) document.execCommand('createLink', false, u);
          } else if (cmd === 'image') {
            var src = window.prompt('სურათის URL', 'https://');
            if (src) document.execCommand('insertImage', false, src);
          } else document.execCommand(cmd, false, null);
        });
      });
    });
  }

  function rteValue(root, name) {
    var el = root.querySelector('.rte[data-rte="' + name + '"] .rte__body');
    return el ? sanitizeHtml(el.innerHTML) : '';
  }

  function chipsHtml(fieldClass, values) {
    var chips = (values || []).map(function (v) {
      return '<span class="chip" data-val="' + esc(v) + '">' + esc(v) + '<button type="button" class="js-chip-del" aria-label="წაშლა">×</button></span>';
    }).join('');
    return '<div class="chips ' + fieldClass + '" data-values="' + esc(JSON.stringify(values || [])) + '">' + chips +
      '<input type="text" class="js-chip-in" placeholder="+ დაამატე Enter-ით"></div>';
  }

  function readChips(root, fieldClass) {
    var box = root.querySelector('.' + fieldClass);
    if (!box) return [];
    try { return JSON.parse(box.getAttribute('data-values') || '[]'); } catch (e) { return []; }
  }

  function bindChips(root) {
    root.querySelectorAll('.chips').forEach(function (box) {
      function sync() {
        var vals = [];
        box.querySelectorAll('.chip').forEach(function (c) { vals.push(c.getAttribute('data-val')); });
        box.setAttribute('data-values', JSON.stringify(vals));
      }
      box.addEventListener('click', function (e) {
        if (e.target.classList.contains('js-chip-del')) {
          e.target.closest('.chip').remove();
          sync();
        }
      });
      var inp = box.querySelector('.js-chip-in');
      if (inp) {
        inp.addEventListener('keydown', function (e) {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          var v = inp.value.trim();
          if (!v) return;
          var span = document.createElement('span');
          span.className = 'chip';
          span.setAttribute('data-val', v);
          span.innerHTML = esc(v) + '<button type="button" class="js-chip-del" aria-label="წაშლა">×</button>';
          box.insertBefore(span, inp);
          inp.value = '';
          sync();
        });
      }
    });
  }

  function stringListHtml(items, rowClass) {
    var list = items && items.length ? items : [''];
    return list.map(function (t) {
      return '<div class="list-editor__row ' + (rowClass || '') + '">' +
        '<input type="text" class="js-str-item" value="' + esc(typeof t === 'string' ? t : (t.text || '')) + '">' +
        '<button type="button" class="btn btn--sm btn--danger js-str-del">×</button></div>';
    }).join('');
  }

  function readStringList(root, selector) {
    return Array.prototype.map.call(root.querySelectorAll(selector || '.js-str-item'), function (i) {
      return i.value.trim();
    }).filter(Boolean);
  }

  function categoryLabel(id) {
    var c = categoriesCache.find(function (x) { return x.id === id; });
    return c ? c.title : (id || '—');
  }

  function categoryOptions(includeEmpty) {
    var pairs = includeEmpty ? [{ value: '', label: '— ყველა —' }] : [{ value: '', label: '— არჩევა —' }];
    categoriesCache.forEach(function (c) {
      var pref = c.parent_id ? '↳ ' : '';
      pairs.push({ value: c.id, label: pref + (c.title || c.id) });
    });
    return pairs;
  }

  function closeModal() { modalRoot.innerHTML = ''; }

  function openModalShell(title, bodyHtml, wide) {
    modalRoot.innerHTML =
      '<div class="modal" role="dialog" aria-modal="true">' +
        '<div class="modal__box' + (wide ? ' modal__box--wide' : '') + '">' +
          '<div class="modal__head"><h3>' + esc(title) + '</h3>' +
          '<button type="button" class="btn btn--line btn--sm" id="modalClose">დახურვა</button></div>' +
          bodyHtml +
        '</div></div>';
    document.getElementById('modalClose').onclick = closeModal;
    modalRoot.querySelector('.modal').addEventListener('click', function (ev) {
      if (ev.target.classList.contains('modal')) closeModal();
    });
  }

  function resolve(ref) {
    if (!ref) return Promise.resolve(null);
    if (urlCache[ref]) return Promise.resolve(urlCache[ref]);
    return D.resolveUrl(ref).then(function (u) {
      if (u) urlCache[ref] = u;
      return u;
    });
  }

  /* ---------- auth ---------- */
  var needAuth = !!CFG.REQUIRE_AUTH;

  function showApp() {
    loginView.classList.add('hidden');
    appView.classList.remove('hidden');
    document.getElementById('logoutBtn').classList.toggle('hidden', !needAuth);
    document.getElementById('modeBadge').textContent = D.mode + (D.mode === 'local' ? ' · პაროლის გარეშე' : '');
    refreshAll();
  }

  function showLogin() {
    appView.classList.add('hidden');
    loginView.classList.remove('hidden');
    document.getElementById('logoutBtn').classList.add('hidden');
  }

  if (!needAuth) {
    D.login('').then(showApp).catch(showApp);
  } else {
    D.getSession().then(function (s) {
      if (s && s.ok) showApp();
      else showLogin();
    });
  }

  document.getElementById('loginForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var err = document.getElementById('loginErr');
    err.classList.add('hidden');
    D.login(document.getElementById('loginPass').value).then(showApp).catch(function (ex) {
      err.textContent = ex.message || 'შეცდომა';
      err.classList.remove('hidden');
    });
  });

  document.getElementById('logoutBtn').addEventListener('click', function () {
    D.logout().then(showLogin);
  });

  /* ---------- tabs ---------- */
  document.querySelectorAll('.navbtn[data-tab]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('.navbtn[data-tab]').forEach(function (b) { b.classList.toggle('is-active', b === btn); });
      var tab = btn.getAttribute('data-tab');
      TAB_IDS.forEach(function (id) {
        document.getElementById('tab-' + id).classList.toggle('hidden', id !== tab);
      });
      if (tab === 'guides') renderGuides();
      if (tab === 'posts') renderPosts();
      if (tab === 'presets') renderPresets();
      if (tab === 'categories') renderCategories();
    });
  });

  function refreshAll() {
    return Promise.all([
      callData('getCategories').then(function (cats) { categoriesCache = cats || []; }).catch(function () { categoriesCache = []; }),
      callData('getPresets').then(function (p) { presetsCache = p || presetsCache; }).catch(function () {})
    ]).then(function () {
      return Promise.all([
        renderServices(),
        renderCategories(),
        renderPresets(),
        renderGuides(),
        renderPosts(),
        renderProjects()
      ]);
    });
  }

  function slugifyId(title) {
    var map = {
      'ძრავის ტიუნინგი': 'engine-tuning',
      'გადაცემათა ტიუნინგი': 'transmission-tuning',
      'BMW კოდირება': 'bmw-coding',
      'BMW სერვისი': 'bmw-service',
      'გაგრილების სისტემა': 'cooling-system'
    };
    if (map[title]) return map[title];
    return String(title || 'cat').toLowerCase().replace(/[^a-z0-9ა-ჰ]+/gi, '-').replace(/^-|-$/g, '') || ('cat-' + Date.now().toString(36));
  }

  function renumberCategories(list) {
    var tops = list.filter(function (c) { return !c.parent_id; })
      .sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });
    tops.forEach(function (t, i) {
      t.sort_order = i + 1;
      t.number = String(i + 1).padStart(2, '0');
      var kids = list.filter(function (c) { return c.parent_id === t.id; })
        .sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });
      kids.forEach(function (k, j) {
        k.sort_order = j + 1;
        k.number = t.number + '.' + (j + 1);
      });
    });
    return list;
  }

  function flattenCategoryTree(list) {
    var tops = list.filter(function (c) { return !c.parent_id; })
      .sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });
    var out = [];
    tops.forEach(function (t) {
      out.push(t);
      list.filter(function (c) { return c.parent_id === t.id; })
        .sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); })
        .forEach(function (k) { out.push(k); });
    });
    return out;
  }

  function sectionPresetById(id) {
    return (presetsCache.sections || []).find(function (s) { return s.id === id; }) || null;
  }

  function sectionPresetByTitle(title) {
    return (presetsCache.sections || []).find(function (s) { return s.title === title; }) || null;
  }

  function toggleChipsHtml(fieldClass, options, selected) {
    var sel = selected || [];
    return '<div class="toggles ' + fieldClass + '" data-values="' + esc(JSON.stringify(sel)) + '">' +
      (options || []).map(function (o) {
        var on = sel.indexOf(o) >= 0;
        return '<button type="button" class="chip-toggle' + (on ? ' is-on' : '') + '" data-val="' + esc(o) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
          (on ? '<span class="chip-toggle__check" aria-hidden="true">✓</span>' : '') +
          esc(o) + '</button>';
      }).join('') +
      (!(options || []).length ? '<span class="muted" style="font-size:13px">ამ ერთეულისთვის აღწერის ჩიპები არ არის</span>' : '') +
    '</div>';
  }

  function readToggles(root, fieldClass) {
    var box = root.querySelector('.' + fieldClass);
    if (!box) return [];
    try { return JSON.parse(box.getAttribute('data-values') || '[]'); } catch (e) { return []; }
  }

  function bindToggles(root) {
    root.querySelectorAll('.toggles').forEach(function (box) {
      box.addEventListener('click', function (e) {
        var btn = e.target.closest('.chip-toggle');
        if (!btn) return;
        btn.classList.toggle('is-on');
        var on = btn.classList.contains('is-on');
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        var check = btn.querySelector('.chip-toggle__check');
        if (on && !check) {
          btn.insertAdjacentHTML('afterbegin', '<span class="chip-toggle__check" aria-hidden="true">✓</span>');
        } else if (!on && check) {
          check.remove();
        }
        var vals = [];
        box.querySelectorAll('.chip-toggle.is-on').forEach(function (b) { vals.push(b.getAttribute('data-val')); });
        box.setAttribute('data-values', JSON.stringify(vals));
        box.dispatchEvent(new CustomEvent('toggleschange', { bubbles: true }));
      });
    });
  }

  function enginesForGens(gens) {
    var map = presetsCache.engines_by_gen || {};
    var flat = presetsCache.engines || [];
    if (!gens || !gens.length) return flat.slice();
    var set = {};
    gens.forEach(function (g) {
      (map[g] || []).forEach(function (e) { set[e] = true; });
    });
    var out = Object.keys(set);
    return out.length ? out : flat.slice();
  }

  function chassisForGens(gens) {
    var map = presetsCache.chassis_by_gen || {};
    if (!gens || !gens.length) {
      return [].concat(map.E || [], map.F || [], map.G || []);
    }
    var set = {};
    gens.forEach(function (g) {
      (map[g] || []).forEach(function (c) { set[c] = true; });
    });
    return Object.keys(set);
  }

  function categorySectionSubHtml(sectionId, subId, prefix) {
    var tops = categoriesCache.filter(function (c) { return !c.parent_id; })
      .sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });
    var secOpts = [{ value: '', label: '— სექცია —' }].concat(tops.map(function (c) {
      return { value: c.id, label: (c.number ? c.number + ' ' : '') + c.title };
    }));
    var kids = sectionId
      ? categoriesCache.filter(function (c) { return c.parent_id === sectionId; })
        .sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); })
      : [];
    var subOpts = [{ value: '', label: '— ქვეკატეგორია —' }].concat(kids.map(function (c) {
      return { value: c.id, label: (c.number ? c.number + ' ' : '') + c.title };
    }));
    var p = prefix || 'js';
    return '<div class="form-row cat-dep">' +
      '<label>სექცია ' + cselectPairHtml(p + '-sec', secOpts, sectionId || '', 'cselect--wide') + '</label>' +
      '<label>ქვეკატეგორია ' + cselectPairHtml(p + '-sub', subOpts, subId || '', 'cselect--wide') + '</label>' +
      '</div>';
  }

  function resolveSectionSub(categoryId) {
    var cat = categoriesCache.find(function (c) { return c.id === categoryId; });
    if (!cat) return { sectionId: '', subId: '' };
    if (cat.parent_id) return { sectionId: cat.parent_id, subId: cat.id };
    return { sectionId: cat.id, subId: '' };
  }

  function bindCategoryDep(form, prefix) {
    var p = prefix || 'js';
    form.addEventListener('click', function (e) {
      var opt = e.target.closest('.cselect.' + p + '-sec .cselect__opt');
      if (!opt) return;
      setTimeout(function () {
        var secId = cselectValue(form, p + '-sec');
        var wrap = form.querySelector('.cselect.' + p + '-sub');
        if (!wrap) return;
        var kids = categoriesCache.filter(function (c) { return c.parent_id === secId; })
          .sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });
        var pairs = [{ value: '', label: '— ქვეკატეგორია —' }].concat(kids.map(function (c) {
          return { value: c.id, label: (c.number ? c.number + ' ' : '') + c.title };
        }));
        var html = cselectPairHtml(p + '-sub', pairs, '', 'cselect--wide');
        var tmp = document.createElement('div');
        tmp.innerHTML = html;
        wrap.replaceWith(tmp.firstChild);
      }, 0);
    });
  }

  function persistCategories(list) {
    renumberCategories(list);
    var chain = Promise.resolve();
    list.forEach(function (c) {
      chain = chain.then(function () { return callData('saveCategory', c); });
    });
    return chain.then(function () { return callData('getCategories'); }).then(function (cats) {
      categoriesCache = cats || [];
      return cats;
    });
  }

  /* ---------- services ---------- */
  var SERVICE_TITLES = [
    'Stage 1',
    'xHP',
    'ძრავის ტიუნინგი',
    'გადაცემათა ტიუნინგი',
    'BMW კოდირება',
    'BMW სერვისი'
  ];
  var SERVICE_DESCRIPTIONS = [
    'ძრავის ტიუნინგი',
    'გადაცემათა კოლოფის ტიუნინგი',
    'ინდივიდუალური, BM3, MHD, MGFlasher',
    'როგორც ინდივიდუალური, ასევე xHP',
    'ნებისმიერი ჩეკის მოგვარება / გაუქმება',
    'ძრავისა და ელექტროობის შემოწმება'
  ];
  function cselectHtml(fieldClass, options, current, modClass) {
    var list = options.slice();
    if (current && list.indexOf(current) < 0) list.unshift(current);
    var value = current || list[0] || '';
    var opts = list.map(function (o) {
      return '<button type="button" class="cselect__opt' + (o === value ? ' is-active' : '') + '" role="option" data-value="' + esc(o) + '">' + esc(o) + '</button>';
    }).join('');
    return '<div class="cselect ' + fieldClass + (modClass ? ' ' + modClass : '') + '" data-value="' + esc(value) + '">' +
      '<button type="button" class="cselect__btn" aria-haspopup="listbox" aria-expanded="false">' +
        '<span class="cselect__val">' + esc(value) + '</span><i class="cselect__chev" aria-hidden="true"></i>' +
      '</button>' +
      '<div class="cselect__list" role="listbox">' + opts + '</div>' +
    '</div>';
  }

  function cselectValue(root, fieldClass) {
    var el = root.querySelector('.' + fieldClass);
    return el ? (el.getAttribute('data-value') || '') : '';
  }

  function closeAllCselects(except) {
    document.querySelectorAll('.cselect.is-open').forEach(function (el) {
      if (except && el === except) return;
      el.classList.remove('is-open');
      var btn = el.querySelector('.cselect__btn');
      if (btn) btn.setAttribute('aria-expanded', 'false');
    });
  }

  document.addEventListener('click', function (e) {
    var opt = e.target.closest('.cselect__opt');
    if (opt) {
      if (opt.disabled || opt.classList.contains('is-disabled') || opt.getAttribute('aria-disabled') === 'true') {
        e.preventDefault();
        return;
      }
      var box = opt.closest('.cselect');
      var val = opt.getAttribute('data-value') || '';
      box.setAttribute('data-value', val);
      box.querySelector('.cselect__val').textContent = (opt.textContent || val).trim().replace(/ \(გამოყენებული\)$/, '');
      box.querySelectorAll('.cselect__opt').forEach(function (o) {
        o.classList.toggle('is-active', o === opt);
      });
      closeAllCselects();
      e.preventDefault();
      return;
    }
    var btn = e.target.closest('.cselect__btn');
    if (btn) {
      var box = btn.closest('.cselect');
      var open = !box.classList.contains('is-open');
      closeAllCselects(open ? box : null);
      box.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) {
        var list = box.querySelector('.cselect__list');
        var rect = btn.getBoundingClientRect();
        var width = Math.max(rect.width, box.classList.contains('cselect--cur') ? 96 : 180);
        var top = rect.bottom + 6;
        var maxH = Math.min(260, window.innerHeight * 0.42);
        if (top + maxH > window.innerHeight - 8) {
          top = Math.max(8, rect.top - maxH - 6);
        }
        list.style.left = Math.min(rect.left, window.innerWidth - width - 8) + 'px';
        list.style.top = top + 'px';
        list.style.width = width + 'px';
      }
      e.preventDefault();
      return;
    }
    if (!e.target.closest('.cselect')) closeAllCselects();
  });

  window.addEventListener('scroll', function () { closeAllCselects(); }, true);
  window.addEventListener('resize', function () { closeAllCselects(); });

  function renderServices() {
    return D.getServices().then(function (list) {
      var body = document.getElementById('servicesBody');
      // Price rows only — homepage bullet cards live under «სერვისის სექციები»
      var priced = list.filter(function (s) { return !isServiceCard(s); });
      body.innerHTML = priced.map(function (s) {
        var cur = (s.currency === 'USD') ? 'USD' : 'GEL';
        return '<tr data-id="' + esc(s.id) + '">' +
          '<td><input type="number" class="js-order adm-input" value="' + (s.sort_order != null ? s.sort_order : '') + '" style="max-width:70px"></td>' +
          '<td>' + cselectHtml('js-title', SERVICE_TITLES, s.title || SERVICE_TITLES[0]) + '</td>' +
          '<td>' + cselectHtml('js-desc', SERVICE_DESCRIPTIONS, s.description || SERVICE_DESCRIPTIONS[0], 'cselect--wide') + '</td>' +
          '<td><input type="number" class="js-price adm-input" value="' + (s.price != null ? s.price : '') + '" placeholder="—"></td>' +
          '<td>' + cselectHtml('js-cur', ['GEL', 'USD'], cur, 'cselect--cur') + '</td>' +
          '<td><input type="checkbox" class="js-vis" ' + (s.is_visible ? 'checked' : '') + '></td>' +
          '<td class="row-actions">' +
            '<button type="button" class="btn btn--sm btn--blue js-save">შენახვა</button>' +
            '<button type="button" class="btn btn--sm btn--danger js-del">წაშლა</button>' +
          '</td></tr>';
      }).join('') || '<tr><td colspan="7" class="muted">ფასიანი სერვისები არ არის</td></tr>';
    });
  }

  document.getElementById('servicesBody').addEventListener('click', function (e) {
    if (e.target.closest('.cselect')) return;
    var tr = e.target.closest('tr[data-id]');
    if (!tr) return;
    var id = tr.getAttribute('data-id');
    if (e.target.classList.contains('js-del')) {
      var title = cselectValue(tr, 'js-title') || id;
      if (!confirmDel(title)) return;
      D.deleteService(id).then(function () { toast('წაიშალა'); return renderServices(); }).catch(function (err) { toast(err.message, 'err'); });
      return;
    }
    if (e.target.classList.contains('js-save')) {
      var priceRaw = tr.querySelector('.js-price').value.trim();
      callData('getServices').then(function (list) {
        var prev = list.find(function (x) { return x.id === id; }) || {};
        var payload = Object.assign({}, prev, {
          id: id,
          title: cselectValue(tr, 'js-title').trim(),
          description: cselectValue(tr, 'js-desc').trim(),
          price: priceRaw === '' ? null : Number(priceRaw),
          currency: cselectValue(tr, 'js-cur').trim() || 'GEL',
          sort_order: Number(tr.querySelector('.js-order').value) || 0,
          is_visible: tr.querySelector('.js-vis').checked
        });
        return callData('saveService', payload);
      }).then(function () { toast('შენახულია'); return renderServices(); })
        .catch(function (err) { if (err.message !== 'missing saveService') toast(err.message, 'err'); });
    }
  });

  document.getElementById('addServiceBtn').addEventListener('click', function () {
    D.getServices().then(function (list) {
      return D.saveService({
        title: SERVICE_TITLES[0],
        description: SERVICE_DESCRIPTIONS[0],
        price: null,
        currency: 'GEL',
        sort_order: list.length + 1,
        is_visible: true
      });
    }).then(function () { toast('დაემატა'); return renderServices(); }).catch(function (err) { toast(err.message, 'err'); });
  });

  /* ---------- projects (images only) ---------- */
  var PROJECT_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
  var PROJECT_IMAGE_MAX = (window.BASHARA_CONFIG && window.BASHARA_CONFIG.MAX_PROJECT_IMAGE_BYTES) || (5 * 1024 * 1024);
  var PROJECT_IMAGE_ERR = 'აქ მხოლოდ სურათის ატვირთვაა შესაძლებელი (JPG, PNG, WEBP)';

  function projectCoverSrc(p) {
    var images = (p && p.images) || [];
    if (!images.length) return null;
    var i = typeof p.cover === 'number' ? p.cover : 0;
    if (i < 0 || i >= images.length) i = 0;
    return images[i] && images[i].src ? images[i].src : null;
  }

  function isProjectImageFile(file) {
    if (!file) return false;
    if (PROJECT_IMAGE_TYPES.indexOf(file.type) >= 0) return true;
    return /\.(jpe?g|png|webp)$/i.test(file.name || '');
  }

  function showProjectVideoMigrationNotice() {
    var host = document.getElementById('tab-cars');
    if (!host) return;
    var old = host.querySelector('.proj-video-notice');
    if (old) old.remove();
    var titles = [];
    try { titles = JSON.parse(sessionStorage.getItem('bashara_proj_video_dropped') || '[]'); } catch (e) { titles = []; }
    var shown = false;
    try { shown = sessionStorage.getItem('bashara_proj_video_notice_shown') === '1'; } catch (e) { /* ignore */ }
    if (!titles.length || shown) return;
    var box = document.createElement('div');
    box.className = 'proj-video-notice';
    box.innerHTML = '<strong>ვიდეო ამოღებულია.</strong> შემდეგ პროექტებში ვიდეო აღარ ინახება (სურათები დარჩა): ' +
      esc(titles.join(', ')) +
      ' <button type="button" class="btn btn--sm btn--line js-dismiss-video-notice">გასაგებია</button>';
    var top = host.querySelector('.topbar');
    if (top && top.nextSibling) host.insertBefore(box, top.nextSibling);
    else host.insertBefore(box, host.firstChild);
    box.querySelector('.js-dismiss-video-notice').onclick = function () {
      try {
        sessionStorage.setItem('bashara_proj_video_notice_shown', '1');
        sessionStorage.removeItem('bashara_proj_video_dropped');
      } catch (e) { /* ignore */ }
      box.remove();
    };
  }

  function renderProjects() {
    showProjectVideoMigrationNotice();
    return D.getProjects().then(function (list) {
      showProjectVideoMigrationNotice();
      var grid = document.getElementById('projectsGrid');
      if (!list.length) {
        grid.innerHTML = '<p class="muted">ავტომობილები ჯერ არ არის.</p>';
        return;
      }
      return Promise.all(list.map(function (p) {
        return resolve(projectCoverSrc(p)).then(function (cover) {
          return '<article class="pcard" data-id="' + esc(p.id) + '">' +
            '<div class="pcard__media">' + (cover ? '<img src="' + esc(cover) + '" alt="" loading="lazy">' : 'ფოტო არაა') + '</div>' +
            '<div class="pcard__body">' +
              '<div><h3>' + esc(p.title || (p.car_make + ' ' + p.car_model)) + '</h3>' +
              '<span class="muted" style="font-size:12px">' + esc(p.description || '') + '</span>' +
              ((p.hpStock != null || p.hpTuned != null)
                ? '<p class="pcard__hp">' +
                    (p.hpStock != null ? '<span>სტოკი <b>' + esc(p.hpStock) + '</b></span>' : '') +
                    (p.hpStock != null && p.hpTuned != null ? '<em>→</em>' : '') +
                    (p.hpTuned != null ? '<span>ტიუნინგი <b class="blue">' + esc(p.hpTuned) + '</b></span>' : '') +
                  '</p>'
                : '') +
              '</div>' +
              '<div class="pcard__tags">' +
                (p.stage != null && p.stage !== ''
                  ? '<span>' + (String(p.stage) === 'individual' ? 'ინდივიდუალური' : ('Stage ' + esc(p.stage))) + '</span>'
                  : '') +
                (p.work_done || []).map(function (w) { return '<span>' + esc(w) + '</span>'; }).join('') +
              '</div>' +
              '<div>' + (p.is_published
                ? '<span class="badge badge--ok">გამოქვეყნებული</span>'
                : '<span class="badge badge--off">დრაფტი</span>') + '</div>' +
              '<div class="row-actions">' +
                '<button type="button" class="btn btn--sm btn--blue js-edit">რედაქტირება</button>' +
                '<button type="button" class="btn btn--sm btn--line js-pub">' + (p.is_published ? 'დამალვა' : 'გამოქვეყნება') + '</button>' +
                '<button type="button" class="btn btn--sm btn--danger js-del">წაშლა</button>' +
              '</div>' +
            '</div></article>';
        });
      })).then(function (htmls) { grid.innerHTML = htmls.join(''); });
    });
  }

  document.getElementById('projectsGrid').addEventListener('click', function (e) {
    var card = e.target.closest('.pcard[data-id]');
    if (!card) return;
    var id = card.getAttribute('data-id');
    if (e.target.classList.contains('js-del')) {
      if (!confirmDel(id)) return;
      D.deleteProject(id).then(function () { toast('წაიშალა'); return renderProjects(); }).catch(function (err) { toast(err.message, 'err'); });
      return;
    }
    if (e.target.classList.contains('js-pub')) {
      D.getProjects().then(function (list) {
        var p = list.find(function (x) { return x.id === id; });
        if (!p) return;
        p.is_published = !p.is_published;
        return D.saveProject(p);
      }).then(function () { toast('განახლდა'); return renderProjects(); }).catch(function (err) { toast(err.message, 'err'); });
      return;
    }
    if (e.target.classList.contains('js-edit')) {
      openProjectModal(id);
    }
  });

  document.getElementById('addProjectBtn').addEventListener('click', function () {
    openProjectModal(null);
  });

  function openProjectModal(id) {
    (id
      ? D.getProjects().then(function (list) { return list.find(function (p) { return p.id === id; }) || null; })
      : Promise.resolve(null)
    ).then(function (found) {
      var p = found || {
        id: '',
        car_make: 'BMW',
        car_model: '',
        year: null,
        title: '',
        description: '',
        work_done: [],
        images: [],
        cover: 0,
        is_published: false,
        sort_order: 99,
        chassis: '',
        series: 'F',
        engine: '',
        stage: null,
        verified: false
      };
      if (D.normalizeProject) p = D.normalizeProject(p);

      var draftImages = (p.images || []).map(function (img) {
        return { src: img.src, alt: img.alt || '', preview: null };
      });
      var draftCover = typeof p.cover === 'number' ? p.cover : 0;
      if (draftCover >= draftImages.length) draftCover = 0;

      var workHtml = (p.work_done && p.work_done.length ? p.work_done : ['']).map(function (w) {
        return '<div class="work-row"><input type="text" class="js-work" value="' + esc(w) + '"><button type="button" class="btn btn--sm btn--danger js-work-del">×</button></div>';
      }).join('');

      modalRoot.innerHTML =
        '<div class="modal" role="dialog" aria-modal="true">' +
          '<div class="modal__box">' +
            '<div class="modal__head"><h3>' + (p.id ? 'რედაქტირება' : 'ახალი ავტომობილი') + '</h3>' +
            '<button type="button" class="btn btn--line btn--sm" id="modalClose">დახურვა</button></div>' +
            '<form class="form-grid" id="projectForm">' +
              '<div class="form-row">' +
                '<label>მარკა<input name="car_make" value="' + esc(p.car_make || '') + '" required></label>' +
                '<label>მოდელი<input name="car_model" value="' + esc(p.car_model || '') + '" required></label>' +
              '</div>' +
              '<div class="form-row">' +
                '<label>წელი<input type="number" name="year" value="' + (p.year != null ? p.year : '') + '"></label>' +
                '<label>სათაური<input name="title" value="' + esc(p.title || '') + '"></label>' +
              '</div>' +
              '<label>აღწერა<textarea name="description">' + esc(p.description || '') + '</textarea></label>' +
              '<div class="form-row">' +
                '<label>შასი<input name="chassis" value="' + esc(p.chassis || '') + '"></label>' +
                '<label>ძრავი<input name="engine" value="' + esc(p.engine || '') + '"></label>' +
              '</div>' +
              '<div class="form-row">' +
                '<label>სერია<select name="series"><option value="F"' + (p.series === 'F' ? ' selected' : '') + '>F</option><option value="G"' + (p.series === 'G' ? ' selected' : '') + '>G</option><option value="E"' + (p.series === 'E' ? ' selected' : '') + '>E</option></select></label>' +
                '<label>სტეიჯი<select name="stage">' +
                  '<option value=""' + (p.stage == null || p.stage === '' ? ' selected' : '') + '>—</option>' +
                  '<option value="1"' + (String(p.stage) === '1' ? ' selected' : '') + '>Stage 1</option>' +
                  '<option value="2"' + (String(p.stage) === '2' ? ' selected' : '') + '>Stage 2</option>' +
                  '<option value="3"' + (String(p.stage) === '3' ? ' selected' : '') + '>Stage 3</option>' +
                  '<option value="individual"' + (String(p.stage) === 'individual' ? ' selected' : '') + '>ინდივიდუალური</option>' +
                '</select></label>' +
              '</div>' +
              '<div class="proj-hp">' +
                '<span class="proj-imgs__lab">ცხენის ძალა</span>' +
                '<p class="muted proj-imgs__hint">სტოკი — რამდენი ცხ.ძ. იყო; ტიუნინგი — რამდენი არის ახლა.</p>' +
                '<div class="form-row">' +
                  '<label>სტოკი (ცხ.ძ.)<input type="number" name="hpStock" min="0" step="1" value="' + (p.hpStock != null ? p.hpStock : '') + '" placeholder="მაგ. 431"></label>' +
                  '<label>ტიუნინგის შემდეგ (ცხ.ძ.)<input type="number" name="hpTuned" min="0" step="1" value="' + (p.hpTuned != null ? p.hpTuned : '') + '" placeholder="მაგ. 520"></label>' +
                '</div>' +
              '</div>' +
              '<div class="proj-hp">' +
                '<span class="proj-imgs__lab">დროები (წმ)</span>' +
                '<p class="muted proj-imgs__hint">ცარიელი დატოვე თუ გაზომვა არ გაქვს — საიტზე გამოჩნდება „—“.</p>' +
                '<div class="form-row form-row--3">' +
                  '<label>0–100<input name="t0_100" value="' + esc(p.t0_100 != null ? p.t0_100 : '') + '" placeholder="მაგ. 4.1" inputmode="decimal"></label>' +
                  '<label>100–200<input name="t100_200" value="' + esc(p.t100_200 != null ? p.t100_200 : '') + '" placeholder="მაგ. 9.8" inputmode="decimal"></label>' +
                  '<label>1/4 მილი<input name="quarterMile" value="' + esc(p.quarterMile != null ? p.quarterMile : '') + '" placeholder="მაგ. 12.3" inputmode="decimal"></label>' +
                '</div>' +
              '</div>' +
              '<label>რიგი<input type="number" name="sort_order" value="' + (p.sort_order != null ? p.sort_order : 1) + '"></label>' +
              '<div><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><span style="font-weight:700;color:var(--soft);font-size:13px">შესრულებული სამუშაო</span><button type="button" class="btn btn--sm btn--line" id="addWork">+</button></div><div class="work-list" id="workList">' + workHtml + '</div></div>' +
              '<div class="proj-imgs">' +
                '<span class="proj-imgs__lab">სურათები</span>' +
                '<p class="muted proj-imgs__hint">ატვირთე ერთი ან რამდენიმე სურათი. ★ – მთავარი სურათი.</p>' +
                '<div class="drop proj-drop" id="projDrop" tabindex="0">' +
                  '<p>გადმოაგდე სურათები აქ ან <button type="button" class="btn btn--sm btn--line" id="projPickBtn">აირჩიე ფაილები</button></p>' +
                  '<p class="muted" style="font-size:12px;margin-top:6px">JPG, PNG, WEBP · მაქს. 5 მბ / სურათი</p>' +
                  '<input type="file" id="projFileInput" accept="image/jpeg,image/png,image/webp" multiple hidden>' +
                '</div>' +
                '<div class="proj-thumbs" id="projThumbs"></div>' +
              '</div>' +
              '<label class="chk"><input type="checkbox" name="is_published"' + (p.is_published ? ' checked' : '') + '> გამოქვეყნებული</label>' +
              '<label class="chk"><input type="checkbox" name="verified"' + (p.verified ? ' checked' : '') + '> Bashara-ს სამუშაო</label>' +
              '<div class="row-actions"><button type="submit" class="btn btn--blue">შენახვა</button><button type="button" class="btn btn--line" id="modalCancel">გაუქმება</button></div>' +
            '</form>' +
          '</div>' +
        '</div>';

      function close() { modalRoot.innerHTML = ''; }

      document.getElementById('modalClose').onclick = close;
      document.getElementById('modalCancel').onclick = close;
      modalRoot.querySelector('.modal').addEventListener('click', function (ev) {
        if (ev.target.classList.contains('modal')) close();
      });

      document.getElementById('addWork').onclick = function () {
        var row = document.createElement('div');
        row.className = 'work-row';
        row.innerHTML = '<input type="text" class="js-work" value=""><button type="button" class="btn btn--sm btn--danger js-work-del">×</button>';
        document.getElementById('workList').appendChild(row);
      };
      document.getElementById('workList').addEventListener('click', function (ev) {
        if (ev.target.classList.contains('js-work-del')) ev.target.closest('.work-row').remove();
      });

      var thumbs = document.getElementById('projThumbs');
      var drop = document.getElementById('projDrop');
      var fileInput = document.getElementById('projFileInput');
      var dragFrom = null;

      function paintThumbs() {
        if (!draftImages.length) {
          thumbs.innerHTML = '<p class="muted" style="font-size:13px">სურათები ჯერ არ არის.</p>';
          return;
        }
        Promise.all(draftImages.map(function (img, i) {
          if (img.preview) return Promise.resolve({ i: i, url: img.preview, img: img });
          return resolve(img.src).then(function (url) { return { i: i, url: url, img: img }; });
        })).then(function (rows) {
          thumbs.innerHTML = rows.map(function (row) {
            var isCover = row.i === draftCover;
            return '<div class="proj-thumb' + (isCover ? ' is-cover' : '') + '" draggable="true" data-idx="' + row.i + '">' +
              (row.url ? '<img src="' + esc(row.url) + '" alt="' + esc(row.img.alt || '') + '">' : '<span class="muted">…</span>') +
              '<div class="proj-thumb__bar">' +
                '<button type="button" class="proj-thumb__star js-cover" title="მთავარი სურათი" aria-label="მთავარი სურათი">' + (isCover ? '★' : '☆') + '</button>' +
                '<button type="button" class="proj-thumb__x js-rm" title="წაშლა" aria-label="წაშლა">✕</button>' +
              '</div>' +
              (isCover ? '<span class="proj-thumb__badge">მთავარი</span>' : '') +
            '</div>';
          }).join('');
        });
      }

      function acceptFiles(fileList) {
        var files = Array.prototype.slice.call(fileList || []);
        if (!files.length) return;
        var chain = Promise.resolve();
        files.forEach(function (file) {
          chain = chain.then(function () {
            if (!isProjectImageFile(file)) {
              toast(PROJECT_IMAGE_ERR, 'err');
              return;
            }
            if (file.size > PROJECT_IMAGE_MAX) {
              toast('სურათი ძალიან დიდია (მაქს. 5 მბ). შეამცირე ზომა და სცადე თავიდან.', 'err');
              return;
            }
            return D.uploadMedia(file, { kind: 'image' }).then(function (entry) {
              draftImages.push({ src: entry.url, alt: '', preview: null });
              if (draftImages.length === 1) draftCover = 0;
              paintThumbs();
            });
          });
        });
        return chain.catch(function (err) { toast(err.message || 'ატვირთვა ვერ მოხერხდა', 'err'); });
      }

      document.getElementById('projPickBtn').onclick = function () { fileInput.click(); };
      fileInput.addEventListener('change', function () {
        acceptFiles(fileInput.files);
        fileInput.value = '';
      });

      ['dragenter', 'dragover'].forEach(function (evName) {
        drop.addEventListener(evName, function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          drop.classList.add('is-over');
        });
      });
      ['dragleave', 'drop'].forEach(function (evName) {
        drop.addEventListener(evName, function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          if (evName === 'dragleave') drop.classList.remove('is-over');
        });
      });
      drop.addEventListener('drop', function (ev) {
        drop.classList.remove('is-over');
        acceptFiles(ev.dataTransfer && ev.dataTransfer.files);
      });

      thumbs.addEventListener('click', function (ev) {
        var thumb = ev.target.closest('.proj-thumb');
        if (!thumb) return;
        var idx = Number(thumb.getAttribute('data-idx'));
        if (ev.target.closest('.js-rm')) {
          draftImages.splice(idx, 1);
          if (draftCover === idx) draftCover = 0;
          else if (draftCover > idx) draftCover -= 1;
          if (draftCover >= draftImages.length) draftCover = 0;
          paintThumbs();
          return;
        }
        if (ev.target.closest('.js-cover')) {
          draftCover = idx;
          paintThumbs();
        }
      });

      thumbs.addEventListener('dragstart', function (ev) {
        var thumb = ev.target.closest('.proj-thumb');
        if (!thumb) return;
        dragFrom = Number(thumb.getAttribute('data-idx'));
        thumb.classList.add('is-dragging');
        ev.dataTransfer.setData('text/plain', String(dragFrom));
      });
      thumbs.addEventListener('dragend', function () {
        thumbs.querySelectorAll('.is-dragging').forEach(function (el) { el.classList.remove('is-dragging'); });
        dragFrom = null;
      });
      thumbs.addEventListener('dragover', function (ev) { ev.preventDefault(); });
      thumbs.addEventListener('drop', function (ev) {
        ev.preventDefault();
        var target = ev.target.closest('.proj-thumb');
        if (!target || dragFrom == null) return;
        var to = Number(target.getAttribute('data-idx'));
        if (to === dragFrom) return;
        var coverSrc = draftImages[draftCover] && draftImages[draftCover].src;
        var moved = draftImages.splice(dragFrom, 1)[0];
        draftImages.splice(to, 0, moved);
        if (coverSrc) {
          var nix = draftImages.findIndex(function (img) { return img.src === coverSrc; });
          draftCover = nix >= 0 ? nix : 0;
        }
        paintThumbs();
      });

      paintThumbs();

      document.getElementById('projectForm').onsubmit = function (ev) {
        ev.preventDefault();
        var f = ev.target;
        var work = Array.prototype.map.call(f.querySelectorAll('.js-work'), function (i) { return i.value.trim(); }).filter(Boolean);
        var yearRaw = f.year.value.trim();
        var stageRaw = f.stage.value.trim();
        var hpStockRaw = f.hpStock.value.trim();
        var hpTunedRaw = f.hpTuned.value.trim();
        var stageVal = null;
        if (stageRaw === 'individual') stageVal = 'individual';
        else if (stageRaw !== '') stageVal = Number(stageRaw);
        var payload = {
          id: p.id || undefined,
          car_make: f.car_make.value.trim(),
          car_model: f.car_model.value.trim(),
          year: yearRaw === '' ? null : Number(yearRaw),
          title: f.title.value.trim() || (f.car_make.value.trim() + ' ' + f.car_model.value.trim()),
          description: f.description.value.trim(),
          work_done: work,
          images: draftImages.map(function (img) { return { src: img.src, alt: img.alt || '' }; }),
          cover: draftImages.length ? draftCover : 0,
          is_published: f.is_published.checked,
          sort_order: Number(f.sort_order.value) || 1,
          chassis: f.chassis.value.trim(),
          engine: f.engine.value.trim(),
          series: f.series.value,
          stage: stageVal,
          verified: f.verified.checked,
          created_at: p.created_at,
          hpStock: hpStockRaw === '' ? null : Number(hpStockRaw),
          hpTuned: hpTunedRaw === '' ? null : Number(hpTunedRaw),
          t0_100: f.t0_100.value.trim() === '' ? null : f.t0_100.value.trim(),
          t100_200: f.t100_200.value.trim() === '' ? null : f.t100_200.value.trim(),
          quarterMile: f.quarterMile.value.trim() === '' ? null : f.quarterMile.value.trim()
        };
        D.saveProject(payload).then(function () {
          toast('შენახულია ✓');
          close();
          return renderProjects();
        }).catch(function (err) { toast(err.message, 'err'); });
      };
    }).catch(function (err) { toast(err.message, 'err'); });
  }

  /* ---------- categories / service sections (tree + homepage card bullets) ---------- */
  var CANON_TOP = ['engine-tuning', 'transmission-tuning', 'bmw-coding', 'bmw-service'];

  function selectedChipsFromSubtitle(subtitle, chips) {
    var s = subtitle || '';
    return (chips || []).filter(function (chip) { return s.indexOf(chip) >= 0; });
  }

  function subtitleChipsForCategory(c, list) {
    if (!c.parent_id) {
      var preset = sectionPresetById(c.id) || sectionPresetByTitle(c.title);
      return (preset && preset.subtitle_chips) || [];
    }
    var parent = list.find(function (p) { return p.id === c.parent_id; });
    var preset = parent ? (sectionPresetById(parent.id) || sectionPresetByTitle(parent.title)) : null;
    if (preset && preset.subcategory_chips && preset.subcategory_chips[c.title]) {
      return preset.subcategory_chips[c.title];
    }
    return [];
  }

  function titleOptionsForCategory(c, list, asTop) {
    var used = {};
    var parentId = asTop ? null : (c.parent_id || null);
    list.forEach(function (x) {
      if (x.id !== c.id && (x.parent_id || null) === parentId) used[x.title] = true;
    });
    var opts = [];
    if (asTop || !c.parent_id) {
      (presetsCache.sections || []).forEach(function (s) {
        opts.push({
          value: s.title,
          label: s.title + (used[s.title] && c.title !== s.title ? ' (უკვეა)' : ''),
          disabled: !!(used[s.title] && c.title !== s.title)
        });
      });
    } else {
      var parent = list.find(function (p) { return p.id === c.parent_id; });
      var preset = parent ? (sectionPresetById(parent.id) || sectionPresetByTitle(parent.title)) : null;
      ((preset && preset.subcategories) || []).forEach(function (t) {
        opts.push({
          value: t,
          label: t + (used[t] && c.title !== t ? ' (უკვეა)' : ''),
          disabled: !!(used[t] && c.title !== t)
        });
      });
    }
    if (c.title && !opts.some(function (o) { return o.value === c.title; })) {
      opts.unshift({ value: c.title, label: c.title });
    }
    if (!opts.length) opts.push({ value: c.title || '', label: c.title || '—' });
    return opts;
  }

  function cselectPairHtmlDisabled(fieldClass, pairs, current, modClass) {
    var list = pairs.slice();
    if (current && !list.some(function (p) { return p.value === current; })) {
      list.unshift({ value: current, label: current });
    }
    var value = current || (list[0] && list[0].value) || '';
    var label = value;
    list.forEach(function (p) { if (p.value === value) label = p.label.replace(/ \(უკვეა\)$/, ''); });
    var opts = list.map(function (p) {
      return '<button type="button" class="cselect__opt' + (p.value === value ? ' is-active' : '') + (p.disabled ? ' is-disabled' : '') + '" role="option" data-value="' + esc(p.value) + '"' + (p.disabled ? ' disabled aria-disabled="true"' : '') + '>' + esc(p.label) + '</button>';
    }).join('');
    return '<div class="cselect ' + fieldClass + (modClass ? ' ' + modClass : '') + '" data-value="' + esc(value) + '">' +
      '<button type="button" class="cselect__btn" aria-haspopup="listbox" aria-expanded="false">' +
        '<span class="cselect__val">' + esc(label) + '</span><i class="cselect__chev" aria-hidden="true"></i>' +
      '</button>' +
      '<div class="cselect__list" role="listbox">' + opts + '</div>' +
    '</div>';
  }

  function switchHtml(on, cls) {
    return '<button type="button" class="switch ' + (cls || '') + (on ? ' is-on' : '') + '" role="switch" aria-checked="' + (on ? 'true' : 'false') + '"><span class="switch__knob"></span></button>';
  }

  function ensureCanonOrder(list) {
    var tops = list.filter(function (c) { return !c.parent_id; });
    var byId = {};
    tops.forEach(function (t) { byId[t.id] = t; });
    var changed = false;
    CANON_TOP.forEach(function (id, i) {
      if (byId[id] && byId[id].sort_order !== i + 1) {
        byId[id].sort_order = i + 1;
        changed = true;
      }
    });
    return changed;
  }

  function siblingsOf(list, cat) {
    return list.filter(function (c) {
      return cat.parent_id ? c.parent_id === cat.parent_id : !c.parent_id;
    }).sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });
  }

  function closeCatDrawer() {
    var d = document.getElementById('catDrawer');
    if (!d) return;
    d.hidden = true;
    d.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('drawer-open');
  }

  function openCatDrawer(title, bodyHtml) {
    var d = document.getElementById('catDrawer');
    document.getElementById('catDrawerTitle').textContent = title;
    document.getElementById('catDrawerBody').innerHTML = bodyHtml;
    d.hidden = false;
    d.setAttribute('aria-hidden', 'false');
    document.body.classList.add('drawer-open');
  }

  function renderCategories() {
    var host = document.getElementById('categoriesTree');
    if (!host) return Promise.resolve();
    return Promise.all([
      callData('getCategories'),
      callData('getServices').catch(function () { return []; })
    ]).then(function (pair) {
      var list = pair[0] || [];
      var services = pair[1] || [];
      var needsFix = list.some(function (c) {
        if (!c.parent_id) return !c.number || !/^\d{2}$/.test(String(c.number));
        return !c.number || !/^\d{2}\.\d+$/.test(String(c.number));
      }) || ensureCanonOrder(list);
      if (needsFix && list.length) {
        return persistCategories(list).then(function () {
          return Promise.all([callData('getCategories'), Promise.resolve(services)]);
        });
      }
      return [list, services];
    }).then(function (pair) {
      var list = pair[0] || [];
      var services = pair[1] || [];
      categoriesCache = list;
      var cardById = {};
      services.forEach(function (s) {
        if (isServiceCard(s)) cardById[s.id] = s;
      });
      var tops = list.filter(function (c) { return !c.parent_id; })
        .sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });
      if (!tops.length) {
        host.innerHTML = '<p class="muted">სექციები ჯერ არ არის.</p>';
        return;
      }
      host.innerHTML = tops.map(function (sec) {
        var kids = list.filter(function (c) { return c.parent_id === sec.id; })
          .sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });
        var card = cardById[sec.id];
        var bullets = (card && card.bullets) || [];
        var bulletsHtml = bullets.length
          ? '<ul class="cat-card__bullets">' + bullets.slice(0, 4).map(function (b) {
              return '<li>' + esc(b) + '</li>';
            }).join('') + (bullets.length > 4 ? '<li class="muted">…</li>' : '') + '</ul>'
          : '<p class="muted cat-card__bullets-empty">ბარათის ბულეტები ჯერ არ არის — ✎ რედაქტირებით დაამატე.</p>';
        var kidsHtml = kids.map(function (k) {
          return '<div class="cat-subrow" data-id="' + esc(k.id) + '" data-parent="' + esc(sec.id) + '">' +
            '<span class="drag-handle js-drag" draggable="true" title="გადაათრიე">⋮⋮</span>' +
            '<span class="cat-badge cat-badge--sm">' + esc(k.number || '') + '</span>' +
            '<div class="cat-subrow__text">' +
              '<b>' + esc(k.title) + '</b>' +
              (k.subtitle ? '<span class="muted">' + esc(k.subtitle) + '</span>' : '') +
            '</div>' +
            switchHtml(k.is_visible !== false, 'js-vis-toggle') +
            '<div class="cat-actions">' +
              '<button type="button" class="iconbtn js-edit" title="რედაქტირება" aria-label="რედაქტირება">✎</button>' +
              '<button type="button" class="iconbtn iconbtn--danger js-del" title="წაშლა" aria-label="წაშლა">🗑</button>' +
            '</div>' +
          '</div>';
        }).join('');
        return '<article class="cat-card" data-id="' + esc(sec.id) + '">' +
          '<div class="cat-card__head">' +
            '<span class="drag-handle js-drag" draggable="true" title="გადაათრიე">⋮⋮</span>' +
            '<span class="cat-badge">' + esc(sec.number || '') + '</span>' +
            '<div class="cat-card__titles">' +
              '<h3>' + esc(sec.title) + '</h3>' +
              (sec.subtitle ? '<p class="muted">' + esc(sec.subtitle) + '</p>' : '') +
            '</div>' +
            '<div class="cat-card__right">' +
              '<span class="cat-vis-label">საიტზე ჩანს</span>' +
              switchHtml(sec.is_visible !== false, 'js-vis-toggle') +
              '<div class="cat-actions">' +
                '<button type="button" class="iconbtn js-edit" title="რედაქტირება" aria-label="რედაქტირება">✎</button>' +
                '<button type="button" class="iconbtn iconbtn--danger js-del" title="წაშლა" aria-label="წაშლა">🗑</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
          bulletsHtml +
          '<div class="cat-card__subs" data-parent="' + esc(sec.id) + '">' + kidsHtml + '</div>' +
          '<button type="button" class="btn btn--line btn--sm cat-add-sub js-add-sub" data-parent="' + esc(sec.id) + '">+ ქვეკატეგორიის დამატება</button>' +
        '</article>';
      }).join('');
    }).catch(function (err) { toast(err.message, 'err'); });
  }

  function bulletRowsHtml(bullets) {
    var list = bullets && bullets.length ? bullets : [''];
    return list.map(function (b) {
      return '<div class="list-editor__row">' +
        '<input type="text" class="js-bullet" value="' + esc(b) + '" placeholder="ბულეტის ტექსტი">' +
        '<span class="row-actions">' +
          '<button type="button" class="btn btn--sm btn--line js-b-up">↑</button>' +
          '<button type="button" class="btn btn--sm btn--line js-b-down">↓</button>' +
          '<button type="button" class="btn btn--sm btn--danger js-b-del">×</button>' +
        '</span></div>';
    }).join('');
  }

  function readDraftBullets(form) {
    return Array.prototype.map.call(form.querySelectorAll('.js-bullet'), function (i) {
      return i.value.trim();
    }).filter(Boolean);
  }

  function syncServiceCardForSection(cat, bullets, anchor) {
    if (cat.parent_id) return Promise.resolve();
    return callData('getServices').then(function (svcs) {
      var prev = (svcs || []).find(function (s) { return s.id === cat.id; }) || {};
      var payload = Object.assign({}, prev, {
        id: cat.id,
        title: cat.title,
        description: cat.subtitle || '',
        number: cat.number || prev.number || '',
        bullets: bullets || [],
        anchor: (anchor || prev.anchor || '').trim() || slugifyId(cat.title).slice(0, 40),
        is_visible: cat.is_visible !== false,
        sort_order: cat.sort_order != null ? cat.sort_order + 2 : (prev.sort_order || 3),
        price: prev.price != null ? prev.price : null,
        currency: prev.currency || 'GEL'
      });
      return callData('saveService', payload);
    });
  }

  function openCategoryEditor(id, forceParent) {
    Promise.all([
      callData('getCategories'),
      callData('getServices').catch(function () { return []; })
    ]).then(function (pair) {
      var list = pair[0] || [];
      var services = pair[1] || [];
      categoriesCache = list;
      var isNew = !id;
      var c = id ? (list.find(function (x) { return x.id === id; }) || null) : {
        id: '',
        title: '',
        subtitle: '',
        parent_id: forceParent || null,
        is_visible: true,
        sort_order: 1,
        number: ''
      };
      if (!c) { toast('კატეგორია ვერ მოიძებნა', 'err'); return; }
      var svcCard = (services || []).find(function (s) { return s.id === c.id && isServiceCard(s); }) || null;
      var tops = list.filter(function (x) { return !x.parent_id && x.id !== c.id; });
      var belongOpts = [{ value: '', label: 'ცალკე სექცია (მთავარ გვერდზე)' }].concat(
        tops.map(function (t) { return { value: t.id, label: t.title }; })
      );
      if (c.parent_id && !belongOpts.some(function (o) { return o.value === c.parent_id; })) {
        var par = list.find(function (x) { return x.id === c.parent_id; });
        if (par) belongOpts.push({ value: par.id, label: par.title });
      }
      var draft = {
        id: c.id,
        title: c.title,
        subtitle: c.subtitle || '',
        parent_id: c.parent_id || null,
        is_visible: c.is_visible !== false,
        isNew: isNew,
        bullets: svcCard ? (svcCard.bullets || []).slice() : [],
        anchor: svcCard ? (svcCard.anchor || '') : ''
      };
      function chipsForDraft() {
        return subtitleChipsForCategory({
          id: draft.id,
          title: draft.title,
          parent_id: draft.parent_id
        }, list.map(function (x) {
          return x.id === draft.id ? Object.assign({}, x, draft) : x;
        }).concat(draft.isNew ? [Object.assign({}, draft, { id: '__new__' })] : []));
      }
      function titleOpts() {
        return titleOptionsForCategory({
          id: draft.id || '__new__',
          title: draft.title,
          parent_id: draft.parent_id
        }, list, !draft.parent_id);
      }
      function paint() {
        var chips = chipsForDraft();
        var selected = selectedChipsFromSubtitle(draft.subtitle, chips);
        var isTop = !draft.parent_id;
        var bulletsBlock = isTop
          ? '<div class="cat-field" id="catBulletsBlock">' +
              '<span class="cat-field__lab">ბარათის ბულეტები (მთავარ გვერდზე)</span>' +
              '<p class="muted" style="font-size:12px;margin:0 0 6px">ეს სია ჩანს სერვისის ბარათზე მთავარ გვერდზე / სერვისებში.</p>' +
              '<div class="list-editor" id="catBulletList">' + bulletRowsHtml(draft.bullets) + '</div>' +
              '<button type="button" class="btn btn--sm btn--line" id="catAddBullet">+ ბულეტი</button>' +
              '<label class="cat-field" style="margin-top:10px"><span class="cat-field__lab">ბმულის anchor</span>' +
                '<input type="text" id="catAnchor" class="adm-input" value="' + esc(draft.anchor || '') + '" placeholder="tune">' +
              '</label>' +
            '</div>'
          : '';
        openCatDrawer(isNew ? (draft.parent_id ? 'ახალი ქვეკატეგორია' : 'ახალი სექცია') : 'რედაქტირება',
          '<form class="cat-form" id="catEditForm">' +
            '<label class="cat-field"><span class="cat-field__lab">სახელი</span>' +
              cselectPairHtmlDisabled('js-name', titleOpts(), draft.title || '', 'cselect--wide') +
            '</label>' +
            '<div class="cat-field"><span class="cat-field__lab">მოკლე აღწერა (ჩანს ბარათზე)</span>' +
              toggleChipsHtml('js-desc', chips, selected) +
              '<p class="cat-preview muted">გადახედვა: <b id="catPreviewText">' + esc(draft.subtitle || '—') + '</b></p>' +
            '</div>' +
            bulletsBlock +
            '<label class="cat-field"><span class="cat-field__lab">რომელ სექციას ეკუთვნის</span>' +
              cselectPairHtml('js-belong', belongOpts, draft.parent_id || '', 'cselect--wide') +
            '</label>' +
            '<div class="cat-field cat-field--row">' +
              '<span class="cat-field__lab">საიტზე ჩანს</span>' +
              switchHtml(draft.is_visible, 'js-drawer-vis') +
            '</div>' +
            '<div class="cat-drawer__actions">' +
              '<button type="submit" class="btn btn--blue">შენახვა</button>' +
              '<button type="button" class="btn btn--line" data-close-drawer>გაუქმება</button>' +
            '</div>' +
          '</form>');
        var form = document.getElementById('catEditForm');
        bindToggles(form);
        function syncPreview() {
          var vals = readToggles(form, 'js-desc');
          draft.subtitle = vals.join(', ');
          var el = document.getElementById('catPreviewText');
          if (el) el.textContent = draft.subtitle || '—';
        }
        form.addEventListener('toggleschange', syncPreview);
        var addBulletBtn = document.getElementById('catAddBullet');
        if (addBulletBtn) {
          addBulletBtn.onclick = function () {
            var div = document.createElement('div');
            div.className = 'list-editor__row';
            div.innerHTML = '<input type="text" class="js-bullet" value="" placeholder="ბულეტის ტექსტი">' +
              '<span class="row-actions"><button type="button" class="btn btn--sm btn--line js-b-up">↑</button>' +
              '<button type="button" class="btn btn--sm btn--line js-b-down">↓</button>' +
              '<button type="button" class="btn btn--sm btn--danger js-b-del">×</button></span>';
            document.getElementById('catBulletList').appendChild(div);
          };
        }
        var bulletList = document.getElementById('catBulletList');
        if (bulletList) {
          bulletList.addEventListener('click', function (ev) {
            var rowEl = ev.target.closest('.list-editor__row');
            if (!rowEl) return;
            if (ev.target.classList.contains('js-b-del')) { rowEl.remove(); return; }
            if (ev.target.classList.contains('js-b-up') && rowEl.previousElementSibling) {
              bulletList.insertBefore(rowEl, rowEl.previousElementSibling);
            }
            if (ev.target.classList.contains('js-b-down') && rowEl.nextElementSibling) {
              bulletList.insertBefore(rowEl.nextElementSibling, rowEl);
            }
          });
        }
        form.addEventListener('click', function (e) {
          if (e.target.closest('.js-drawer-vis')) {
            e.preventDefault();
            var sw = e.target.closest('.js-drawer-vis');
            draft.is_visible = !sw.classList.contains('is-on');
            sw.classList.toggle('is-on', draft.is_visible);
            sw.setAttribute('aria-checked', draft.is_visible ? 'true' : 'false');
            return;
          }
          if (e.target.closest('.cselect.js-belong .cselect__opt')) {
            setTimeout(function () {
              if (!draft.parent_id) {
                draft.bullets = readDraftBullets(form);
                var a = document.getElementById('catAnchor');
                if (a) draft.anchor = a.value.trim();
              }
              draft.parent_id = cselectValue(form, 'js-belong') || null;
              draft.title = '';
              paint();
            }, 0);
          }
          if (e.target.closest('.cselect.js-name .cselect__opt')) {
            setTimeout(function () {
              if (!draft.parent_id) {
                draft.bullets = readDraftBullets(form);
                var a2 = document.getElementById('catAnchor');
                if (a2) draft.anchor = a2.value.trim();
              }
              draft.title = cselectValue(form, 'js-name');
              var chipsNext = chipsForDraft();
              draft.subtitle = selectedChipsFromSubtitle(draft.subtitle, chipsNext).join(', ');
              paint();
            }, 0);
          }
        });
        form.onsubmit = function (ev) {
          ev.preventDefault();
          draft.title = cselectValue(form, 'js-name').trim();
          draft.parent_id = cselectValue(form, 'js-belong') || null;
          draft.subtitle = readToggles(form, 'js-desc').join(', ');
          if (!draft.parent_id) {
            draft.bullets = readDraftBullets(form);
            var anc = document.getElementById('catAnchor');
            draft.anchor = anc ? anc.value.trim() : draft.anchor;
          }
          if (!draft.title) { toast('აირჩიე სახელი', 'err'); return; }
          if (draft.parent_id === draft.id) { toast('სექცია საკუთარ თავს ვერ ეკუთვნის', 'err'); return; }
          var savedId = draft.id;
          callData('getCategories').then(function (all) {
            var dup = all.some(function (x) {
              return x.id !== draft.id && x.title === draft.title && (x.parent_id || null) === (draft.parent_id || null);
            });
            if (dup) return Promise.reject(new Error('ამ სექციაში იგივე სახელი უკვეა'));
            if (draft.parent_id) {
              var parentRow = all.find(function (x) { return x.id === draft.parent_id; });
              if (parentRow && parentRow.parent_id) {
                return Promise.reject(new Error('მხოლოდ მთავარ სექციას შეიძლება ჰქონდეს ქვეკატეგორია'));
              }
              if (!draft.isNew && all.some(function (x) { return x.parent_id === draft.id; })) {
                return Promise.reject(new Error('ქვეკატეგორიების მქონე სექცია სხვა სექციაში ვერ გადავა'));
              }
            }
            var payload;
            if (draft.isNew) {
              var newId = slugifyId(draft.title);
              if (all.some(function (x) { return x.id === newId; })) newId = newId + '-' + Date.now().toString(36).slice(-4);
              savedId = newId;
              var sibs = all.filter(function (x) {
                return draft.parent_id ? x.parent_id === draft.parent_id : !x.parent_id;
              });
              payload = {
                id: newId,
                title: draft.title,
                subtitle: draft.subtitle,
                parent_id: draft.parent_id,
                is_visible: draft.is_visible,
                sort_order: sibs.length + 1,
                number: ''
              };
              return callData('saveCategory', payload).then(function () {
                return callData('getCategories').then(function (next) { return persistCategories(next); });
              });
            }
            var prev = all.find(function (x) { return x.id === draft.id; }) || {};
            payload = Object.assign({}, prev, {
              title: draft.title,
              subtitle: draft.subtitle,
              parent_id: draft.parent_id,
              is_visible: draft.is_visible
            });
            all = all.map(function (x) { return x.id === draft.id ? Object.assign({}, x, payload) : x; });
            return persistCategories(all);
          }).then(function (cats) {
            var saved = (cats || []).find(function (x) { return x.id === savedId; });
            if (saved && !saved.parent_id) {
              return syncServiceCardForSection(saved, draft.bullets, draft.anchor).then(function () { return cats; });
            }
            return cats;
          }).then(function () {
            toast('შენახულია ✓');
            closeCatDrawer();
            return renderCategories();
          }).catch(function (err) { toast(err.message, 'err'); });
        };
      }
      paint();
    }).catch(function (err) { toast(err.message, 'err'); });
  }

  function deleteCategoryFlow(id) {
    callData('getCategories').then(function (cats) {
      var cat = cats.find(function (c) { return c.id === id; });
      if (!cat || !confirmDel(cat.title || id)) return Promise.reject(new Error('გაუქმებული'));
      var kids = cats.filter(function (c) { return c.parent_id === id; });
      if (kids.length) {
        var tops = cats.filter(function (c) { return !c.parent_id && c.id !== id; });
        var labels = tops.map(function (c, i) { return (i + 1) + ') ' + c.title; }).join('\n');
        var choice = window.prompt(
          '„' + cat.title + '“-ს აქვს ' + kids.length + ' ქვეკატეგორია.\n' +
          'ჩაწერე სექციის ნომერი გადასატანად, ან წაშლა — ქვეკატეგორიების წასაშლელად:\n' + labels,
          tops[0] ? '1' : 'წაშლა'
        );
        if (choice === null) return Promise.reject(new Error('გაუქმებული'));
        choice = choice.trim();
        if (choice === 'წაშლა' || choice.toLowerCase() === 'delete') {
          var chain = Promise.resolve();
          kids.forEach(function (k) {
            chain = chain.then(function () { return callData('deleteCategory', k.id, { moveTo: null }); });
          });
          return chain.then(function () { return callData('deleteCategory', id, { moveTo: null }); });
        }
        var idx = Number(choice) - 1;
        var moveTo = tops[idx] ? tops[idx].id : null;
        if (!moveTo) return Promise.reject(new Error('არასწორი არჩევანი'));
        return callData('deleteCategory', id, { moveTo: moveTo });
      }
      return callData('deleteCategory', id, { moveTo: null });
    }).then(function () {
      return callData('getCategories').then(function (list) { return persistCategories(list); });
    }).then(function () {
      // Drop matching homepage service card when a top-level section is deleted.
      return callData('getServices').then(function (svcs) {
        var card = (svcs || []).find(function (s) { return s.id === id && isServiceCard(s); });
        if (!card) return null;
        return callData('deleteService', id);
      }).catch(function () { return null; });
    }).then(function () {
      toast('წაიშალა');
      return renderCategories();
    }).catch(function (err) {
      if (err.message !== 'გაუქმებული') toast(err.message, 'err');
    });
  }

  document.getElementById('categoriesTree').addEventListener('click', function (e) {
    var row = e.target.closest('[data-id]');
    if (e.target.closest('.js-add-sub')) {
      var pid = e.target.closest('.js-add-sub').getAttribute('data-parent');
      openCategoryEditor(null, pid);
      return;
    }
    if (!row) return;
    var id = row.getAttribute('data-id');
    if (e.target.closest('.js-edit')) {
      openCategoryEditor(id);
      return;
    }
    if (e.target.closest('.js-del')) {
      deleteCategoryFlow(id);
      return;
    }
    if (e.target.closest('.js-vis-toggle')) {
      e.preventDefault();
      var sw = e.target.closest('.js-vis-toggle');
      var next = !sw.classList.contains('is-on');
      callData('getCategories').then(function (list) {
        var cat = list.find(function (c) { return c.id === id; });
        if (!cat) return;
        cat.is_visible = next;
        return callData('saveCategory', cat);
      }).then(function () {
        sw.classList.toggle('is-on', next);
        sw.setAttribute('aria-checked', next ? 'true' : 'false');
        toast('შენახულია ✓');
      }).catch(function (err) { toast(err.message, 'err'); });
    }
  });

  document.getElementById('addSectionBtn').addEventListener('click', function () {
    openCategoryEditor(null, null);
  });

  document.getElementById('catDrawer').addEventListener('click', function (e) {
    if (e.target.closest('[data-close-drawer]')) closeCatDrawer();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeCatDrawer();
  });

  // Drag reorder (sections among sections; subs among same parent)
  (function () {
    var dragId = null;
    var host = document.getElementById('categoriesTree');
    host.addEventListener('dragstart', function (e) {
      var handle = e.target.closest('.js-drag');
      if (!handle) { e.preventDefault(); return; }
      var row = handle.closest('[data-id]');
      dragId = row.getAttribute('data-id');
      e.dataTransfer.setData('text/plain', dragId);
      row.classList.add('is-dragging');
    });
    host.addEventListener('dragend', function () {
      host.querySelectorAll('.is-dragging').forEach(function (el) { el.classList.remove('is-dragging'); });
      dragId = null;
    });
    host.addEventListener('dragover', function (e) { e.preventDefault(); });
    host.addEventListener('drop', function (e) {
      e.preventDefault();
      var target = e.target.closest('[data-id]');
      if (!target || !dragId) return;
      var targetId = target.getAttribute('data-id');
      if (targetId === dragId) return;
      callData('getCategories').then(function (list) {
        var a = list.find(function (c) { return c.id === dragId; });
        var b = list.find(function (c) { return c.id === targetId; });
        if (!a || !b) return;
        if ((a.parent_id || null) !== (b.parent_id || null)) {
          toast('გადაადგილება მხოლოდ იმავე დონეზე', 'err');
          return;
        }
        var sibs = siblingsOf(list, a);
        var from = sibs.findIndex(function (c) { return c.id === a.id; });
        var to = sibs.findIndex(function (c) { return c.id === b.id; });
        if (from < 0 || to < 0) return;
        sibs.splice(to, 0, sibs.splice(from, 1)[0]);
        sibs.forEach(function (c, i) { c.sort_order = i + 1; });
        return persistCategories(list).then(function () { return renderCategories(); });
      }).catch(function (err) { toast(err.message, 'err'); });
    });
  })();

  /* ---------- presets ---------- */
  function renderPresets() {
    var host = document.getElementById('presetsEditor');
    if (!host) return Promise.resolve();
    return callData('getPresets').then(function (p) {
      presetsCache = p || presetsCache;
      var sections = presetsCache.sections || [];
      host.innerHTML = sections.map(function (s, i) {
        return '<div class="panel preset-card" data-idx="' + i + '">' +
          '<div class="form-row">' +
            '<label>სექცია<input class="js-ps-title adm-input" value="' + esc(s.title || '') + '"></label>' +
            '<label>ID<input class="js-ps-id adm-input" value="' + esc(s.id || '') + '"></label>' +
            '<div class="row-actions" style="align-self:end">' +
              '<button type="button" class="btn btn--sm btn--line js-ps-up">▲</button>' +
              '<button type="button" class="btn btn--sm btn--line js-ps-down">▼</button>' +
              '<button type="button" class="btn btn--sm btn--danger js-ps-del">წაშლა</button>' +
            '</div>' +
          '</div>' +
          '<div class="section-label">ქვეკატეგორიები <button type="button" class="btn btn--sm btn--line js-ps-add-sub">+</button></div>' +
          '<div class="list-editor js-ps-subs">' + stringListHtml(s.subcategories || []) + '</div>' +
          '<div class="section-label">მოკლე აღწერის ჩიპები <button type="button" class="btn btn--sm btn--line js-ps-add-chip">+</button></div>' +
          '<div class="list-editor js-ps-chips">' + stringListHtml(s.subtitle_chips || []) + '</div>' +
        '</div>';
      }).join('') +
        '<div class="panel" style="margin-top:14px">' +
          '<div class="section-label">ძრავები (საერთო)</div>' +
          '<div class="list-editor" id="presetEngines">' + stringListHtml(presetsCache.engines || []) + '</div>' +
          '<button type="button" class="btn btn--sm btn--line" id="addPresetEngine">+ ძრავა</button>' +
          '<div class="section-label" style="margin-top:14px">ძრავები თაობით</div>' +
          GEN_OPTS.map(function (g) {
            return '<label>' + g + '<div class="list-editor js-eng-gen" data-gen="' + g + '">' +
              stringListHtml((presetsCache.engines_by_gen || {})[g] || []) + '</div>' +
              '<button type="button" class="btn btn--sm btn--line js-add-eng-gen" data-gen="' + g + '">+</button></label>';
          }).join('') +
          '<div class="section-label" style="margin-top:14px">შასი თაობით</div>' +
          GEN_OPTS.map(function (g) {
            return '<label>' + g + '<div class="list-editor js-ch-gen" data-gen="' + g + '">' +
              stringListHtml((presetsCache.chassis_by_gen || {})[g] || []) + '</div>' +
              '<button type="button" class="btn btn--sm btn--line js-add-ch-gen" data-gen="' + g + '">+</button></label>';
          }).join('') +
        '</div>' +
        '<p style="margin-top:12px"><button type="button" class="btn btn--line" id="addPresetSection">+ სექციის პრესეტი</button></p>';

      host.querySelectorAll('.list-editor').forEach(function (ed) {
        ed.addEventListener('click', function (ev) {
          if (ev.target.classList.contains('js-str-del')) ev.target.closest('.list-editor__row').remove();
        });
      });
    }).catch(function (err) { toast(err.message, 'err'); });
  }

  function readPresetStateFromDom() {
    var host = document.getElementById('presetsEditor');
    var sections = Array.prototype.map.call(host.querySelectorAll('.preset-card'), function (card) {
      return {
        id: card.querySelector('.js-ps-id').value.trim(),
        title: card.querySelector('.js-ps-title').value.trim(),
        subcategories: readStringList(card.querySelector('.js-ps-subs')),
        subtitle_chips: readStringList(card.querySelector('.js-ps-chips'))
      };
    }).filter(function (s) { return s.title; });
    var engines = readStringList(document.getElementById('presetEngines'));
    var engines_by_gen = {};
    var chassis_by_gen = {};
    host.querySelectorAll('.js-eng-gen').forEach(function (el) {
      engines_by_gen[el.getAttribute('data-gen')] = readStringList(el);
    });
    host.querySelectorAll('.js-ch-gen').forEach(function (el) {
      chassis_by_gen[el.getAttribute('data-gen')] = readStringList(el);
    });
    return { sections: sections, engines: engines, engines_by_gen: engines_by_gen, chassis_by_gen: chassis_by_gen };
  }

  document.getElementById('presetsEditor').addEventListener('click', function (e) {
    if (e.target.id === 'addPresetSection') {
      var state = readPresetStateFromDom();
      state.sections.push({ id: 'section-' + Date.now().toString(36), title: 'ახალი სექცია', subcategories: [''], subtitle_chips: [''] });
      presetsCache = state;
      callData('savePresets', state).then(function () { return renderPresets(); });
      return;
    }
    if (e.target.id === 'addPresetEngine') {
      var row = document.createElement('div');
      row.className = 'list-editor__row';
      row.innerHTML = '<input type="text" class="js-str-item" value=""><button type="button" class="btn btn--sm btn--danger js-str-del">×</button>';
      document.getElementById('presetEngines').appendChild(row);
      return;
    }
    if (e.target.classList.contains('js-add-eng-gen') || e.target.classList.contains('js-add-ch-gen')) {
      var gen = e.target.getAttribute('data-gen');
      var box = e.target.classList.contains('js-add-eng-gen')
        ? document.querySelector('.js-eng-gen[data-gen="' + gen + '"]')
        : document.querySelector('.js-ch-gen[data-gen="' + gen + '"]');
      var row2 = document.createElement('div');
      row2.className = 'list-editor__row';
      row2.innerHTML = '<input type="text" class="js-str-item" value=""><button type="button" class="btn btn--sm btn--danger js-str-del">×</button>';
      box.appendChild(row2);
      return;
    }
    var card = e.target.closest('.preset-card');
    if (!card) return;
    if (e.target.classList.contains('js-ps-add-sub') || e.target.classList.contains('js-ps-add-chip')) {
      var list = e.target.classList.contains('js-ps-add-sub') ? card.querySelector('.js-ps-subs') : card.querySelector('.js-ps-chips');
      var r = document.createElement('div');
      r.className = 'list-editor__row';
      r.innerHTML = '<input type="text" class="js-str-item" value=""><button type="button" class="btn btn--sm btn--danger js-str-del">×</button>';
      list.appendChild(r);
      return;
    }
    if (e.target.classList.contains('js-ps-del')) {
      if (!confirmDel(card.querySelector('.js-ps-title').value || 'პრესეტი')) return;
      card.remove();
      return;
    }
    if (e.target.classList.contains('js-ps-up') || e.target.classList.contains('js-ps-down')) {
      var dir = e.target.classList.contains('js-ps-up') ? -1 : 1;
      var cards = Array.prototype.slice.call(document.querySelectorAll('#presetsEditor .preset-card'));
      var idx = cards.indexOf(card);
      var swap = idx + dir;
      if (swap < 0 || swap >= cards.length) return;
      if (dir < 0) card.parentNode.insertBefore(card, cards[swap]);
      else card.parentNode.insertBefore(cards[swap], card);
    }
  });

  document.getElementById('savePresetsBtn').addEventListener('click', function () {
    var state = readPresetStateFromDom();
    callData('savePresets', state).then(function (p) {
      presetsCache = p;
      toast('პრესეტები შენახულია');
      return renderPresets();
    }).catch(function (err) { toast(err.message, 'err'); });
  });

  /* ---------- guides ---------- */
  function renderGuideFilters() {
    var host = document.getElementById('guidesFilters');
    if (!host) return;
    var engOpts = [{ value: '', label: '— ყველა —' }].concat(
      enginesForGens(guidesFilterState.generation ? [guidesFilterState.generation] : []).map(function (e) {
        return { value: e, label: e };
      })
    );
    host.innerHTML =
      '<label>კატეგორია ' + cselectPairHtml('js-gf-cat', categoryOptions(true), guidesFilterState.categoryId, 'cselect--wide') + '</label>' +
      '<label>თაობა ' + cselectPairHtml('js-gf-gen', [{ value: '', label: '— ყველა —' }].concat(GEN_OPTS.map(function (g) {
        return { value: g, label: g };
      })), guidesFilterState.generation) + '</label>' +
      '<label>ძრავი ' + cselectPairHtml('js-gf-eng', engOpts, guidesFilterState.engine) + '</label>' +
      '<button type="button" class="btn btn--line btn--sm" id="guidesFilterApply">გაფილტვრა</button>';
    document.getElementById('guidesFilterApply').onclick = applyGuideFilters;
  }

  function applyGuideFilters() {
    var host = document.getElementById('guidesFilters');
    guidesFilterState.categoryId = cselectValue(host, 'js-gf-cat');
    guidesFilterState.generation = cselectValue(host, 'js-gf-gen');
    guidesFilterState.engine = cselectValue(host, 'js-gf-eng');
    renderGuides();
  }

  function renderGuides() {
    if (!document.getElementById('guidesGrid')) return Promise.resolve();
    renderGuideFilters();
    var opts = {};
    if (guidesFilterState.categoryId) opts.categoryId = guidesFilterState.categoryId;
    if (guidesFilterState.generation) opts.generation = guidesFilterState.generation;
    if (guidesFilterState.engine) opts.engine = guidesFilterState.engine;
    return callData('getGuides', opts).then(function (list) {
      var grid = document.getElementById('guidesGrid');
      if (!list.length) {
        grid.innerHTML = '<p class="muted">მანუალები არ მოიძებნა.</p>';
        return;
      }
      grid.innerHTML = list.map(function (g) {
        var gens = (g.generations || []).join(', ');
        var eng = (g.engine_codes || []).join(', ');
        return '<article class="pcard" data-id="' + esc(g.id) + '">' +
          '<div class="pcard__body">' +
            '<h3>' + esc(g.title || '') + '</h3>' +
            '<span class="muted" style="font-size:12px">' + esc(categoryLabel(g.category_id)) + ' · ' + esc(gens) + ' · ' + esc(eng) + '</span>' +
            '<p class="muted" style="font-size:13px;margin-top:6px">' + esc((g.summary || '').slice(0, 140)) + ((g.summary || '').length > 140 ? '…' : '') + '</p>' +
            '<div>' + (g.is_published
              ? '<span class="badge badge--ok">გამოქვეყნებული</span>'
              : '<span class="badge badge--off">დრაფტი</span>') +
            ' <span class="badge">#' + (g.sort_order != null ? g.sort_order : '—') + '</span></div>' +
            '<div class="row-actions">' +
              '<button type="button" class="btn btn--sm btn--blue js-edit">რედაქტირება</button>' +
              '<button type="button" class="btn btn--sm btn--line js-dup">დუბლირება</button>' +
              '<button type="button" class="btn btn--sm btn--line js-pub">' + (g.is_published ? 'დამალვა' : 'გამოქვეყნება') + '</button>' +
              '<button type="button" class="btn btn--sm btn--danger js-del">წაშლა</button>' +
            '</div></div></article>';
      }).join('');
    }).catch(function () {});
  }

  function openGuideModal(id) {
    Promise.all([
      id ? callData('getGuides').then(function (list) {
        return list.find(function (g) { return g.id === id; }) || null;
      }) : Promise.resolve(null),
      callData('getCategories'),
      callData('getMediaLibrary')
    ]).then(function (parts) {
      var g = parts[0] || {
        id: '',
        title: '',
        engine_codes: [],
        generations: [],
        chassis: [],
        category_id: '',
        summary: '',
        tools: [],
        steps: [{ text: '', media: [] }],
        warnings: [],
        checks: [],
        media: [],
        sources: [{ title: '', url: '' }],
        body: '',
        is_published: false,
        sort_order: 1
      };
      categoriesCache = parts[1] || [];
      var media = parts[2] || [];
      var catResolved = resolveSectionSub(g.category_id || g.section_id || '');
      var stepsNorm = (g.steps && g.steps.length ? g.steps : [{ text: '', media: [] }]).map(normalizeStep);
      var stepsHtml = stepsNorm.map(function (st, i) {
        var refs = media.slice(0, 24).map(function (m) {
          var checked = (st.media || []).indexOf(m.url) >= 0;
          return '<label><input type="checkbox" class="js-step-media" data-step="' + i + '" value="' + esc(m.url) + '" ' + (checked ? 'checked' : '') + '> ' + esc((m.name || m.id).slice(0, 18)) + '</label>';
        }).join('');
        return '<div class="list-editor__row list-editor__row--step" data-step="' + i + '">' +
          '<span class="drag-handle">⋮</span>' +
          '<div><textarea class="js-step-text" rows="2">' + esc(st.text) + '</textarea>' +
          (refs ? '<div class="media-refs">' + refs + '</div>' : '') + '</div>' +
          '<button type="button" class="btn btn--sm btn--danger js-step-del">×</button></div>';
      }).join('');
      var sourcesHtml = (g.sources && g.sources.length ? g.sources : [{ title: '', url: '' }]).map(function (s) {
        return '<div class="list-editor__row list-editor__row--sources">' +
          '<input type="text" class="js-src-title" value="' + esc(s.title || '') + '" placeholder="სათაური">' +
          '<input type="text" class="js-src-url" value="' + esc(s.url || '') + '" placeholder="https://">' +
          '<button type="button" class="btn btn--sm btn--danger js-src-del">×</button></div>';
      }).join('');
      var gens = g.generations || [];
      openModalShell(g.id ? 'მანუალის რედაქტირება' : 'ახალი მანუალი',
        '<form class="form-grid" id="guideForm">' +
          '<label>სათაური<input name="title" value="' + esc(g.title || '') + '" required></label>' +
          categorySectionSubHtml(catResolved.sectionId, catResolved.subId || g.category_id, 'js') +
          '<div class="form-row">' +
            '<label>სტატუსი ' + cselectPairHtml('js-status', [
              { value: '1', label: 'გამოქვეყნებული' },
              { value: '0', label: 'დრაფტი' }
            ], g.is_published ? '1' : '0') + '</label>' +
            '<label>რიგი<input type="number" name="sort_order" value="' + (g.sort_order != null ? g.sort_order : 1) + '"></label>' +
          '</div>' +
          '<div class="section-label">თაობა</div>' + toggleChipsHtml('js-gens', GEN_OPTS, gens) +
          '<div class="section-label">ძრავის კოდები</div><div id="guideEngines">' + toggleChipsHtml('js-engines', enginesForGens(gens), g.engine_codes || []) + '</div>' +
          '<div class="section-label">შასი</div><div id="guideChassis">' + toggleChipsHtml('js-chassis', chassisForGens(gens), g.chassis || []) + '</div>' +
          '<label>შეჯამება<textarea name="summary">' + esc(g.summary || '') + '</textarea></label>' +
          '<div class="section-label">ინსტრუმენტები <button type="button" class="btn btn--sm btn--line" id="addTool">+</button></div>' +
          '<div class="list-editor" id="toolList">' + stringListHtml(g.tools) + '</div>' +
          '<div class="section-label">ნაბიჯები <button type="button" class="btn btn--sm btn--line" id="addStep">+</button></div>' +
          '<div class="list-editor" id="stepList">' + stepsHtml + '</div>' +
          '<div class="section-label">გაფრთხილებები <button type="button" class="btn btn--sm btn--line" id="addWarn">+</button></div>' +
          '<div class="list-editor" id="warnList">' + stringListHtml(g.warnings) + '</div>' +
          '<div class="section-label">შემოწმება <button type="button" class="btn btn--sm btn--line" id="addCheck">+</button></div>' +
          '<div class="list-editor" id="checkList">' + stringListHtml(g.checks) + '</div>' +
          '<div class="section-label">მედია (ref)</div>' + chipsHtml('js-gmedia', g.media) +
          '<div class="section-label">წყაროები <button type="button" class="btn btn--sm btn--line" id="addSrc">+</button></div>' +
          '<div class="list-editor" id="srcList">' + sourcesHtml + '</div>' +
          '<label>დამატებითი ტექსტი (HTML)</label>' + rteHtml('body', g.body || '') +
          '<div class="row-actions"><button type="submit" class="btn btn--blue">შენახვა</button></div>' +
        '</form>', true);
      var form = document.getElementById('guideForm');
      bindChips(form);
      bindToggles(form);
      bindRte(form);
      bindCategoryDep(form, 'js');
      form.addEventListener('toggleschange', function (ev) {
        if (!ev.target.classList.contains('js-gens')) return;
        var gsel = readToggles(form, 'js-gens');
        var engSel = readToggles(form, 'js-engines').filter(function (e) { return enginesForGens(gsel).indexOf(e) >= 0; });
        var chSel = readToggles(form, 'js-chassis').filter(function (c) { return chassisForGens(gsel).indexOf(c) >= 0; });
        document.getElementById('guideEngines').innerHTML = toggleChipsHtml('js-engines', enginesForGens(gsel), engSel);
        document.getElementById('guideChassis').innerHTML = toggleChipsHtml('js-chassis', chassisForGens(gsel), chSel);
        bindToggles(document.getElementById('guideEngines'));
        bindToggles(document.getElementById('guideChassis'));
      });
      function addStrRow(listId) {
        var row = document.createElement('div');
        row.className = 'list-editor__row';
        row.innerHTML = '<input type="text" class="js-str-item" value=""><button type="button" class="btn btn--sm btn--danger js-str-del">×</button>';
        document.getElementById(listId).appendChild(row);
      }
      ['toolList', 'warnList', 'checkList'].forEach(function (lid) {
        document.getElementById(lid).addEventListener('click', function (ev) {
          if (ev.target.classList.contains('js-str-del')) ev.target.closest('.list-editor__row').remove();
        });
      });
      document.getElementById('addTool').onclick = function () { addStrRow('toolList'); };
      document.getElementById('addWarn').onclick = function () { addStrRow('warnList'); };
      document.getElementById('addCheck').onclick = function () { addStrRow('checkList'); };
      document.getElementById('addSrc').onclick = function () {
        var row = document.createElement('div');
        row.className = 'list-editor__row list-editor__row--sources';
        row.innerHTML = '<input type="text" class="js-src-title" placeholder="სათაური"><input type="text" class="js-src-url" placeholder="https://">' +
          '<button type="button" class="btn btn--sm btn--danger js-src-del">×</button>';
        document.getElementById('srcList').appendChild(row);
      };
      document.getElementById('srcList').addEventListener('click', function (ev) {
        if (ev.target.classList.contains('js-src-del')) ev.target.closest('.list-editor__row').remove();
      });
      document.getElementById('addStep').onclick = function () {
        var i = document.getElementById('stepList').children.length;
        var row = document.createElement('div');
        row.className = 'list-editor__row list-editor__row--step';
        row.setAttribute('data-step', String(i));
        row.innerHTML = '<span class="drag-handle">⋮</span><div><textarea class="js-step-text" rows="2"></textarea></div>' +
          '<button type="button" class="btn btn--sm btn--danger js-step-del">×</button>';
        document.getElementById('stepList').appendChild(row);
      };
      document.getElementById('stepList').addEventListener('click', function (ev) {
        if (ev.target.classList.contains('js-step-del')) ev.target.closest('.list-editor__row').remove();
      });
      form.onsubmit = function (ev) {
        ev.preventDefault();
        var secId = cselectValue(form, 'js-sec') || null;
        var subId = cselectValue(form, 'js-sub') || null;
        var catId = subId || secId;
        if (!catId) { toast('აირჩიე სექცია ან ქვეკატეგორია', 'err'); return; }
        var catTitle = categoryLabel(catId);
        var gens = readToggles(form, 'js-gens');
        var steps = Array.prototype.map.call(document.getElementById('stepList').querySelectorAll('.list-editor__row--step'), function (row) {
          var text = row.querySelector('.js-step-text').value.trim();
          var mediaRefs = Array.prototype.map.call(row.querySelectorAll('.js-step-media:checked'), function (cb) {
            return cb.value;
          });
          return { text: text, media: mediaRefs };
        }).filter(function (st) { return st.text || (st.media && st.media.length); });
        var sources = Array.prototype.map.call(document.getElementById('srcList').querySelectorAll('.list-editor__row--sources'), function (row) {
          return { title: row.querySelector('.js-src-title').value.trim(), url: row.querySelector('.js-src-url').value.trim() };
        }).filter(function (s) { return s.title || s.url; });
        if (!form.title.value.trim()) { toast('სათაური სავალდებულოა', 'err'); return; }
        var payload = Object.assign({}, g, {
          id: g.id || undefined,
          title: form.title.value.trim(),
          category_id: catId,
          section_id: secId,
          category: catTitle !== '—' ? catTitle : (g.category || ''),
          sort_order: Number(form.sort_order.value) || 1,
          engine_codes: readToggles(form, 'js-engines'),
          generations: gens,
          chassis: readToggles(form, 'js-chassis'),
          summary: form.summary.value.trim(),
          tools: readStringList(document.getElementById('toolList')),
          steps: steps,
          warnings: readStringList(document.getElementById('warnList')),
          checks: readStringList(document.getElementById('checkList')),
          media: readChips(form, 'js-gmedia'),
          sources: sources,
          body: rteValue(form, 'body'),
          is_published: cselectValue(form, 'js-status') === '1'
        });
        callData('saveGuide', payload).then(function () {
          toast('შენახულია');
          closeModal();
          return renderGuides();
        }).catch(function (err) { toast(err.message, 'err'); });
      };
    }).catch(function (err) { toast(err.message, 'err'); });
  }

  document.getElementById('guidesGrid').addEventListener('click', function (e) {
    var card = e.target.closest('.pcard[data-id]');
    if (!card) return;
    var id = card.getAttribute('data-id');
    if (e.target.classList.contains('js-edit')) { openGuideModal(id); return; }
    if (e.target.classList.contains('js-dup')) {
      callData('getGuides').then(function (list) {
        var g = list.find(function (x) { return x.id === id; });
        if (!g) return;
        var copy = cloneObj(g);
        copy.id = undefined;
        copy.title = (g.title || '') + ' (ასლი)';
        copy.is_published = false;
        copy.sort_order = (Math.max.apply(null, list.map(function (x) { return x.sort_order || 0; }).concat([0])) + 1);
        return callData('saveGuide', copy);
      }).then(function () { toast('დუბლირებულია'); return renderGuides(); })
        .catch(function (err) { toast(err.message, 'err'); });
      return;
    }
    if (e.target.classList.contains('js-del')) {
      if (!confirmDel(id)) return;
      callData('deleteGuide', id).then(function () { toast('წაიშალა'); return renderGuides(); })
        .catch(function (err) { toast(err.message, 'err'); });
      return;
    }
    if (e.target.classList.contains('js-pub')) {
      callData('getGuides').then(function (list) {
        var g = list.find(function (x) { return x.id === id; });
        if (!g) return;
        return callData('saveGuide', Object.assign({}, g, { is_published: !g.is_published }));
      }).then(function () { toast('განახლდა'); return renderGuides(); })
        .catch(function (err) { toast(err.message, 'err'); });
    }
  });

  function cloneObj(o) { return JSON.parse(JSON.stringify(o)); }

  document.getElementById('addGuideBtn').addEventListener('click', function () { openGuideModal(null); });

  /* ---------- posts ---------- */
  function renderPosts() {
    if (!document.getElementById('postsGrid')) return Promise.resolve();
    return callData('getPosts').then(function (list) {
      var grid = document.getElementById('postsGrid');
      if (!list.length) {
        grid.innerHTML = '<p class="muted">პოსტები ჯერ არ არის.</p>';
        return;
      }
      grid.innerHTML = list.map(function (p) {
        return '<article class="pcard" data-id="' + esc(p.id) + '">' +
          '<div class="pcard__body">' +
            '<h3>' + esc(p.title || '') + '</h3>' +
            '<span class="muted" style="font-size:12px">' + esc(categoryLabel(p.category_id)) + '</span>' +
            '<p class="muted" style="font-size:13px;margin-top:6px">' + esc((p.excerpt || '').slice(0, 120)) + '</p>' +
            '<div>' + (p.is_published
              ? '<span class="badge badge--ok">გამოქვეყნებული</span>'
              : '<span class="badge badge--off">დრაფტი</span>') + '</div>' +
            '<div class="row-actions">' +
              '<button type="button" class="btn btn--sm btn--blue js-edit">რედაქტირება</button>' +
              '<button type="button" class="btn btn--sm btn--line js-pub">' + (p.is_published ? 'დამალვა' : 'გამოქვეყნება') + '</button>' +
              '<button type="button" class="btn btn--sm btn--danger js-del">წაშლა</button>' +
            '</div></div></article>';
      }).join('');
    }).catch(function () {});
  }

  function openPostModal(id) {
    Promise.all([
      id ? callData('getPosts').then(function (list) { return list.find(function (p) { return p.id === id; }) || null; }) : Promise.resolve(null),
      callData('getCategories'),
      callData('getMediaLibrary')
    ]).then(function (parts) {
      var p = parts[0] || {
        id: '',
        title: '',
        category_id: '',
        body: '',
        excerpt: '',
        cover_image: null,
        gallery: [],
        video: null,
        tags: [],
        generations: [],
        engine_codes: [],
        is_published: false,
        sort_order: 1
      };
      categoriesCache = parts[1] || [];
      var media = parts[2] || [];
      var images = media.filter(function (m) { return m.kind === 'image' || (m.type || '').indexOf('image/') === 0; });
      var videos = media.filter(function (m) { return m.kind === 'video' || (m.type || '').indexOf('video/') === 0; });
      return Promise.all(images.map(function (m) {
        return resolve(m.url).then(function (u) { return { m: m, u: u }; });
      })).then(function (imgs) {
        var gal = p.gallery || [];
        var galleryHtml = imgs.map(function (item) {
          var ref = item.m.url;
          var checked = gal.indexOf(ref) >= 0;
          var isCover = p.cover_image === ref;
          return '<label class="' + (isCover ? 'is-cover' : '') + '">' +
            (item.u ? '<img src="' + esc(item.u) + '" alt="">' : '') +
            '<input type="checkbox" class="js-gal" value="' + esc(ref) + '" ' + (checked ? 'checked' : '') + '></label>';
        }).join('') || '<p class="muted">სურათები ჯერ არ არის</p>';
        var videoOpts = '<option value="">—</option>' + videos.map(function (v) {
          return '<option value="' + esc(v.url) + '"' + (p.video === v.url ? ' selected' : '') + '>' + esc(v.name) + '</option>';
        }).join('');
        var postCat = resolveSectionSub(p.category_id || '');
        var gens = p.generations || [];
        openModalShell(p.id ? 'პოსტის რედაქტირება' : 'ახალი პოსტი',
          '<form class="form-grid" id="postForm">' +
            '<label>სათაური<input name="title" value="' + esc(p.title || '') + '" required></label>' +
            categorySectionSubHtml(postCat.sectionId, postCat.subId || p.category_id, 'ps') +
            '<div class="form-row">' +
              '<label>სტატუსი ' + cselectPairHtml('ps-status', [
                { value: '1', label: 'გამოქვეყნებული' },
                { value: '0', label: 'დრაფტი' }
              ], p.is_published ? '1' : '0') + '</label>' +
              '<label>რიგი<input type="number" name="sort_order" value="' + (p.sort_order != null ? p.sort_order : 1) + '"></label>' +
            '</div>' +
            '<label>ექსკერპტი<textarea name="excerpt">' + esc(p.excerpt || '') + '</textarea></label>' +
            '<label>ტექსტი</label>' + rteHtml('body', p.body || '') +
            '<div class="section-label">თეგები</div>' + chipsHtml('js-tags', p.tags) +
            '<div class="section-label">თაობა</div>' + toggleChipsHtml('js-gens', GEN_OPTS, gens) +
            '<div class="section-label">ძრავის კოდები</div><div id="postEngines">' + toggleChipsHtml('js-engines', enginesForGens(gens), p.engine_codes || []) + '</div>' +
            '<div><span class="section-label">გალერეა / ყდა</span><div class="gallery-pick" id="postGal">' + galleryHtml + '</div>' +
            '<button type="button" class="btn btn--sm btn--line" id="postCoverBtn">პირველი მონიშნული = ყდა</button></div>' +
            '<label>ვიდეო<select name="video">' + videoOpts + '</select></label>' +
            '<div class="row-actions"><button type="submit" class="btn btn--blue">შენახვა</button></div>' +
          '</form>', true);
        var form = document.getElementById('postForm');
        bindChips(form);
        bindToggles(form);
        bindRte(form);
        bindCategoryDep(form, 'ps');
        form.addEventListener('toggleschange', function (ev) {
          if (!ev.target.classList.contains('js-gens')) return;
          var gsel = readToggles(form, 'js-gens');
          var engSel = readToggles(form, 'js-engines').filter(function (e) { return enginesForGens(gsel).indexOf(e) >= 0; });
          document.getElementById('postEngines').innerHTML = toggleChipsHtml('js-engines', enginesForGens(gsel), engSel);
          bindToggles(document.getElementById('postEngines'));
        });
        document.getElementById('postCoverBtn').onclick = function () {
          document.querySelectorAll('#postGal label').forEach(function (l) { l.classList.remove('is-cover'); });
          var first = document.querySelector('#postGal .js-gal:checked');
          if (first) first.closest('label').classList.add('is-cover');
        };
        form.onsubmit = function (ev) {
          ev.preventDefault();
          if (!form.title.value.trim()) { toast('სათაური სავალდებულოა', 'err'); return; }
          var gallery = Array.prototype.map.call(form.querySelectorAll('.js-gal:checked'), function (i) { return i.value; });
          var coverLab = form.querySelector('#postGal label.is-cover .js-gal');
          var cover = coverLab ? coverLab.value : (gallery[0] || null);
          var secId = cselectValue(form, 'ps-sec') || null;
          var subId = cselectValue(form, 'ps-sub') || null;
          var payload = Object.assign({}, p, {
            id: p.id || undefined,
            title: form.title.value.trim(),
            category_id: subId || secId || null,
            excerpt: form.excerpt.value.trim(),
            body: rteValue(form, 'body'),
            cover_image: cover,
            gallery: gallery,
            video: form.video.value || null,
            tags: readChips(form, 'js-tags'),
            generations: readToggles(form, 'js-gens'),
            engine_codes: readToggles(form, 'js-engines'),
            sort_order: Number(form.sort_order.value) || 1,
            is_published: cselectValue(form, 'ps-status') === '1'
          });
          callData('savePost', payload).then(function () {
            toast('შენახულია');
            closeModal();
            return renderPosts();
          }).catch(function (err) { toast(err.message, 'err'); });
        };
      });
    }).catch(function (err) { toast(err.message, 'err'); });
  }

  document.getElementById('postsGrid').addEventListener('click', function (e) {
    var card = e.target.closest('.pcard[data-id]');
    if (!card) return;
    var id = card.getAttribute('data-id');
    if (e.target.classList.contains('js-edit')) { openPostModal(id); return; }
    if (e.target.classList.contains('js-del')) {
      if (!confirmDel(id)) return;
      callData('deletePost', id).then(function () { toast('წაიშალა'); return renderPosts(); })
        .catch(function (err) { toast(err.message, 'err'); });
      return;
    }
    if (e.target.classList.contains('js-pub')) {
      callData('getPosts').then(function (list) {
        var p = list.find(function (x) { return x.id === id; });
        if (!p) return;
        return callData('savePost', Object.assign({}, p, { is_published: !p.is_published }));
      }).then(function () { toast('განახლდა'); return renderPosts(); })
        .catch(function (err) { toast(err.message, 'err'); });
    }
  });

  document.getElementById('addPostBtn').addEventListener('click', function () { openPostModal(null); });
})();
