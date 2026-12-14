/**
 * Public guide page: generation cards, filters, sections, modal detail.
 * Fallback: fetch data/content.json if BasharaData fails.
 */
(function () {
  'use strict';

  var ALLOWED = {
    P: 1, BR: 1, STRONG: 1, B: 1, EM: 1, I: 1, U: 1,
    H3: 1, H4: 1, UL: 1, OL: 1, LI: 1, A: 1, IMG: 1, VIDEO: 1, SOURCE: 1
  };

  var state = { guides: [], categories: [], posts: [], filters: { gen: null, engine: null, category: null } };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function sanitizeHtml(html) {
    if (!html) return '';
    var wrap = document.createElement('div');
    wrap.innerHTML = String(html);
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes || []).forEach(function (child) {
        if (child.nodeType !== 1) return;
        var tag = child.tagName;
        if (!ALLOWED[tag]) {
          while (child.firstChild) node.insertBefore(child.firstChild, child);
          node.removeChild(child);
          return;
        }
        Array.prototype.slice.call(child.attributes || []).forEach(function (attr) {
          var n = attr.name.toLowerCase();
          var v = attr.value || '';
          if (n.indexOf('on') === 0 || n === 'style' || n === 'srcdoc') child.removeAttribute(attr.name);
          else if (tag === 'A' && n === 'href') {
            if (!/^(https?:|mailto:)/i.test(v)) child.removeAttribute('href');
            else {
              child.setAttribute('rel', 'noopener noreferrer');
              child.setAttribute('target', '_blank');
            }
          } else if ((tag === 'IMG' || tag === 'SOURCE' || tag === 'VIDEO') && (n === 'src' || n === 'srcset')) {
            if (/^\s*javascript:/i.test(v)) child.removeAttribute(attr.name);
          }
        });
        walk(child);
      });
    })(wrap);
    return wrap.innerHTML;
  }

  function rootPath() {
    var cfg = window.BASHARA_CONFIG || {};
    return (cfg.getSiteRoot && cfg.getSiteRoot()) || '';
  }

  function fetchSeed() {
    var path = ((window.BASHARA_CONFIG || {}).CONTENT_PATH) || 'data/content.json';
    return fetch(rootPath() + path).then(function (r) {
      if (!r.ok) throw new Error('seed fetch failed');
      return r.json();
    });
  }

  function loadAll() {
    var D = window.BasharaData;
    if (D && D.getGuides && D.getCategories && D.getPosts) {
      return Promise.all([
        D.getGuides({ publishedOnly: true }),
        D.getCategories({ visibleOnly: true }),
        D.getPosts({ publishedOnly: true })
      ]).then(function (arr) {
        return { guides: arr[0] || [], categories: arr[1] || [], posts: arr[2] || [] };
      }).catch(function () {
        return fetchSeed().then(normalizeSeed);
      });
    }
    return fetchSeed().then(normalizeSeed);
  }

  function normalizeSeed(c) {
    return {
      guides: (c.guides || []).filter(function (g) { return g.is_published; }),
      categories: (c.categories || []).filter(function (x) { return x.is_visible !== false; }),
      posts: (c.posts || []).filter(function (p) { return p.is_published; })
    };
  }

  function resolveUrl(ref) {
    if (!ref) return Promise.resolve(null);
    if (window.BasharaData && window.BasharaData.resolveUrl) return window.BasharaData.resolveUrl(ref);
    if (/^https?:\/\//i.test(ref) || ref.indexOf('data:') === 0) return Promise.resolve(ref);
    return Promise.resolve(rootPath() + String(ref).replace(/^\//, ''));
  }

  function readQuery() {
    var p = new URLSearchParams(location.search);
    return {
      gen: (p.get('gen') || '').toUpperCase() || null,
      engine: (p.get('engine') || '').toUpperCase() || null,
      category: p.get('category') || null,
      guide: p.get('guide') || null,
      post: p.get('post') || null
    };
  }

  function writeQuery(patch) {
    var cur = Object.assign({}, state.filters, patch);
    var sp = new URLSearchParams();
    if (cur.gen) sp.set('gen', cur.gen);
    if (cur.engine) sp.set('engine', cur.engine);
    if (cur.category) sp.set('category', cur.category);
    if (patch.guide) sp.set('guide', patch.guide);
    if (patch.post) sp.set('post', patch.post);
    var q = sp.toString();
    var hash = location.hash || '';
    if (!hash && (cur.gen || cur.engine || cur.category) && !patch.guide && !patch.post) {
      hash = '#guide-library';
    }
    history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + hash);
    state.filters = { gen: cur.gen || null, engine: cur.engine || null, category: cur.category || null };
  }

  function stepText(st) {
    if (st == null) return '';
    return typeof st === 'string' ? st : (st.text || '');
  }

  function stepMedia(st) {
    if (!st || typeof st === 'string') return [];
    return st.media || [];
  }

  function matchGuide(g, f) {
    if (f.gen) {
      var gens = (g.generations || []).map(function (x) { return String(x).toUpperCase(); });
      if (gens.indexOf(f.gen) < 0) return false;
    }
    if (f.engine) {
      var eng = (g.engine_codes || []).map(function (x) { return String(x).toUpperCase(); });
      if (eng.indexOf(f.engine) < 0) return false;
    }
    if (f.category) {
      if (g.category_id !== f.category && g.section_id !== f.category) return false;
    }
    return true;
  }

  function matchPost(p, f) {
    if (f.gen) {
      var gens = (p.generations || []).map(function (x) { return String(x).toUpperCase(); });
      if (gens.length && gens.indexOf(f.gen) < 0) return false;
    }
    if (f.engine) {
      var eng = (p.engine_codes || []).map(function (x) { return String(x).toUpperCase(); });
      if (eng.length && eng.indexOf(f.engine) < 0) return false;
    }
    if (f.category && p.category_id !== f.category) return false;
    return true;
  }

  function sectionIdForGuide(g, categories) {
    if (g.section_id) return g.section_id;
    var cat = (categories || []).find(function (c) { return c.id === g.category_id; });
    if (cat && cat.parent_id) return cat.parent_id;
    return g.category_id || 'other';
  }

  function updateGenCards(guides) {
    document.querySelectorAll('.gcard[data-generation]').forEach(function (card) {
      var gen = card.getAttribute('data-generation');
      var badge = card.querySelector('.concept-badge');
      var has = guides.some(function (g) {
        return (g.generations || []).some(function (x) { return String(x).toUpperCase() === gen; });
      });
      if (badge) badge.hidden = !!has;
    });
  }

  function engineOptions(guides, f) {
    var base = guides.filter(function (g) {
      return matchGuide(g, { gen: f.gen, category: f.category, engine: null });
    });
    var map = {};
    base.forEach(function (g) {
      (g.engine_codes || []).forEach(function (e) { map[String(e).toUpperCase()] = true; });
    });
    return Object.keys(map).sort();
  }

  function renderFilters() {
    var host = document.getElementById('guideFilters');
    if (!host) return;
    var f = state.filters;
    var tops = state.categories.filter(function (c) { return !c.parent_id; });
    var engines = engineOptions(state.guides, f);

    function chip(label, active, attrs) {
      return '<button type="button" class="chip' + (active ? ' is-active' : '') + '" ' + attrs + '>' + esc(label) + '</button>';
    }

    host.innerHTML =
      '<div class="fgroup"><span>თაობა</span>' +
        chip('ყველა', !f.gen, 'data-gen=""') +
        ['E', 'F', 'G'].map(function (g) { return chip(g, f.gen === g, 'data-gen="' + g + '"'); }).join('') +
      '</div>' +
      '<div class="fgroup"><span>ძრავა</span>' +
        chip('ყველა', !f.engine, 'data-engine=""') +
        engines.map(function (e) { return chip(e, f.engine === e, 'data-engine="' + esc(e) + '"'); }).join('') +
      '</div>' +
      '<div class="fgroup"><span>კატეგორია</span>' +
        chip('ყველა', !f.category, 'data-category=""') +
        tops.map(function (c) {
          return chip(c.title, f.category === c.id, 'data-category="' + esc(c.id) + '"');
        }).join('') +
      '</div>';

    host.querySelectorAll('[data-gen]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        writeQuery({ gen: btn.getAttribute('data-gen') || null, guide: null, post: null });
        renderAll();
      });
    });
    host.querySelectorAll('[data-engine]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        writeQuery({ engine: btn.getAttribute('data-engine') || null, guide: null, post: null });
        renderAll();
      });
    });
    host.querySelectorAll('[data-category]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        writeQuery({ category: btn.getAttribute('data-category') || null, guide: null, post: null });
        renderAll();
      });
    });
  }

  function itemBtn(kind, id, title, engines, gens) {
    return '<button type="button" class="guide-item" data-open="' + esc(kind) + '" data-id="' + esc(id) + '">' +
      '<span class="guide-item__title">' + esc(title) + '</span>' +
      '<span class="guide-item__chips">' +
        (engines || []).map(function (e) { return '<span>' + esc(e) + '</span>'; }).join('') +
        (gens || []).map(function (g) { return '<span class="gen">' + esc(g) + '</span>'; }).join('') +
      '</span></button>';
  }

  function renderSections() {
    var host = document.getElementById('guideSections');
    var empty = document.getElementById('guideEmpty');
    if (!host) return;

    var f = state.filters;
    var guides = state.guides.filter(function (g) { return matchGuide(g, f); });
    var posts = state.posts.filter(function (p) { return matchPost(p, f); });
    var tops = state.categories.filter(function (c) { return !c.parent_id; })
      .sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });

    var any = false;
    var html = tops.map(function (sec) {
      var subs = state.categories.filter(function (c) { return c.parent_id === sec.id; });
      var subIds = subs.map(function (c) { return c.id; });
      var gList = guides.filter(function (g) {
        var sid = sectionIdForGuide(g, state.categories);
        return sid === sec.id || g.category_id === sec.id || subIds.indexOf(g.category_id) >= 0;
      });
      var pList = posts.filter(function (p) {
        return p.category_id === sec.id || subIds.indexOf(p.category_id) >= 0;
      });
      if (f.category && f.category !== sec.id && subIds.indexOf(f.category) < 0) return '';

      var body = '';
      if (!gList.length && !pList.length) {
        body = '<p class="concept-badge">დიზაინის კონცეპტი / შეივსება კლიენტის მასალით</p>';
      } else {
        any = true;
        if (subs.length) {
          body = subs.map(function (sub) {
            var sg = gList.filter(function (g) { return g.category_id === sub.id; });
            var sp = pList.filter(function (p) { return p.category_id === sub.id; });
            if (!sg.length && !sp.length) return '';
            return '<div class="guide-sub">' +
              '<h4 class="guide-sub__title">' + esc(sub.title) + '</h4>' +
              '<div class="guide-list">' +
                sg.map(function (g) { return itemBtn('guide', g.id, g.title, g.engine_codes, g.generations); }).join('') +
                sp.map(function (p) { return itemBtn('post', p.id, p.title, p.engine_codes, p.generations); }).join('') +
              '</div></div>';
          }).join('');
          var orphanG = gList.filter(function (g) { return subIds.indexOf(g.category_id) < 0; });
          var orphanP = pList.filter(function (p) { return subIds.indexOf(p.category_id) < 0; });
          if (orphanG.length || orphanP.length) {
            body += '<div class="guide-list">' +
              orphanG.map(function (g) { return itemBtn('guide', g.id, g.title, g.engine_codes, g.generations); }).join('') +
              orphanP.map(function (p) { return itemBtn('post', p.id, p.title, p.engine_codes, p.generations); }).join('') +
              '</div>';
          }
        } else {
          body = '<div class="guide-list">' +
            gList.map(function (g) { return itemBtn('guide', g.id, g.title, g.engine_codes, g.generations); }).join('') +
            pList.map(function (p) { return itemBtn('post', p.id, p.title, p.engine_codes, p.generations); }).join('') +
            '</div>';
        }
      }

      return '<section class="guide-section" id="sec-' + esc(sec.id) + '">' +
        '<div class="guide-section__head">' +
          (sec.number ? '<span class="guide-section__num">' + esc(sec.number) + '</span>' : '') +
          '<h3>' + esc(sec.title) + '</h3>' +
          (sec.subtitle ? '<p class="muted guide-subhead">' + esc(sec.subtitle) + '</p>' : '') +
        '</div>' + body + '</section>';
    }).join('');

    host.innerHTML = html;
    if (empty) empty.hidden = any || !f.gen && !f.engine && !f.category ? true : !any;

    host.querySelectorAll('[data-open]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var kind = btn.getAttribute('data-open');
        var id = btn.getAttribute('data-id');
        if (kind === 'guide') openGuide(id);
        else openPost(id);
      });
    });
  }

  function ensureModal() {
    var el = document.getElementById('guideModal');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'guideModal';
    el.className = 'pmodal hidden';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.innerHTML =
      '<div class="pmodal__box gmodal__box">' +
        '<button type="button" class="pmodal__close" data-close aria-label="დახურვა">×</button>' +
        '<div class="pmodal__body gmodal__body" id="guideModalBody"></div>' +
      '</div>';
    document.body.appendChild(el);
    el.addEventListener('click', function (e) {
      if (e.target === el || e.target.closest('[data-close]')) closeModal();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !el.classList.contains('hidden')) closeModal();
    });
    return el;
  }

  function closeModal() {
    var el = document.getElementById('guideModal');
    if (el) el.classList.add('hidden');
    document.body.classList.remove('modal-open');
    writeQuery({ guide: null, post: null });
  }

  function openModal(html) {
    var el = ensureModal();
    var body = document.getElementById('guideModalBody');
    body.innerHTML = html;
    el.classList.remove('hidden');
    document.body.classList.add('modal-open');
    fillMedia(body);
  }

  function mediaHtml(listAttr) {
    return '<div class="guide-detail__media-wrap" data-media="' + esc(listAttr) + '"></div>';
  }

  function openGuide(id) {
    var g = state.guides.find(function (x) { return x.id === id; });
    var finish = function (guide) {
      if (!guide) return;
      writeQuery({ guide: guide.id });
      var steps = (guide.steps || []).map(function (st, i) {
        var media = stepMedia(st);
        return '<li><div class="guide-step__n">' + (i + 1) + '</div><div class="guide-step__body">' +
          '<p>' + esc(stepText(st)) + '</p>' +
          (media.length ? mediaHtml(JSON.stringify(media)) : '') +
          '</div></li>';
      }).join('');

      openModal(
        '<div class="guide-detail">' +
          '<h3 id="guideModalTitle">' + esc(guide.title) + '</h3>' +
          '<div class="guide-detail__chips">' +
            (guide.engine_codes || []).map(function (e) { return '<span>' + esc(e) + '</span>'; }).join('') +
            (guide.generations || []).map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') +
            (guide.chassis || []).map(function (x) { return '<span class="chassis">' + esc(x) + '</span>'; }).join('') +
          '</div>' +
          (guide.summary ? '<p class="guide-detail__summary">' + esc(guide.summary) + '</p>' : '') +
          ((guide.tools || []).length
            ? '<h4>რა დაგჭირდება</h4><ul class="guide-bullets">' +
              guide.tools.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>'
            : '') +
          (steps ? '<h4>ნაბიჯები</h4><ol class="guide-steps">' + steps + '</ol>' : '') +
          ((guide.warnings || []).length
            ? '<div class="guide-warn"><b>გაფრთხილებები</b><ul>' +
              guide.warnings.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul></div>'
            : '') +
          ((guide.checks || []).length
            ? '<h4>შემოწმება ბოლოს</h4><ul class="guide-bullets">' +
              guide.checks.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ul>'
            : '') +
          mediaHtml(JSON.stringify(guide.media || [])) +
          (guide.body ? '<div class="guide-detail__body">' + sanitizeHtml(guide.body) + '</div>' : '') +
          ((guide.sources || []).length
            ? '<h4>წყაროები</h4><ul class="guide-sources">' +
              guide.sources.map(function (s) {
                return '<li><a href="' + esc(s.url || '#') + '" target="_blank" rel="noopener noreferrer">' +
                  esc(s.title || s.url) + '</a></li>';
              }).join('') + '</ul>'
            : '') +
        '</div>'
      );
    };

    if (g) return finish(g);
    fetchSeed().then(function (c) {
      finish((c.guides || []).find(function (x) { return x.id === id; }));
    });
  }

  function openPost(id) {
    var p = state.posts.find(function (x) { return x.id === id; });
    if (!p) return;
    writeQuery({ post: p.id });
    var media = [];
    if (p.cover_image) media.push({ url: p.cover_image, kind: 'image' });
    (p.gallery || []).forEach(function (u) { media.push(typeof u === 'string' ? { url: u, kind: 'image' } : u); });
    if (p.video) media.push({ url: p.video, kind: 'video' });
    openModal(
      '<div class="guide-detail">' +
        '<h3 id="guideModalTitle">' + esc(p.title) + '</h3>' +
        '<div class="guide-detail__chips">' +
          (p.tags || []).map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') +
        '</div>' +
        (p.excerpt ? '<p class="guide-detail__summary">' + esc(p.excerpt) + '</p>' : '') +
        mediaHtml(JSON.stringify(media)) +
        '<div class="guide-detail__body">' + sanitizeHtml(p.body || '') + '</div>' +
      '</div>'
    );
  }

  function fillMedia(root) {
    root.querySelectorAll('[data-media]').forEach(function (el) {
      var list;
      try { list = JSON.parse(el.getAttribute('data-media') || '[]'); } catch (e) { list = []; }
      if (!Array.isArray(list) || !list.length) { el.innerHTML = ''; return; }
      Promise.all(list.map(function (m) {
        var url = typeof m === 'string' ? m : (m && m.url);
        var kind = typeof m === 'string'
          ? (/\.(mp4|webm|mov)(\?|$)/i.test(m) ? 'video' : 'image')
          : (m.kind || 'image');
        var caption = typeof m === 'object' && m ? m.caption : '';
        return resolveUrl(url).then(function (resolved) {
          return { resolved: resolved, kind: kind, caption: caption };
        });
      })).then(function (items) {
        el.innerHTML = items.map(function (it) {
          if (!it.resolved) return '';
          if (it.kind === 'video') {
            return '<video class="guide-detail__media" controls preload="metadata" src="' + esc(it.resolved) + '"></video>' +
              (it.caption ? '<p class="muted">' + esc(it.caption) + '</p>' : '');
          }
          return '<img class="guide-detail__media" src="' + esc(it.resolved) + '" alt="" loading="lazy">' +
            (it.caption ? '<p class="muted">' + esc(it.caption) + '</p>' : '');
        }).join('');
      });
    });
  }

  function renderAll() {
    updateGenCards(state.guides);
    renderFilters();
    renderSections();
  }

  function boot() {
    var q = readQuery();
    state.filters = { gen: q.gen, engine: q.engine, category: q.category };

    loadAll().then(function (data) {
      state.guides = data.guides;
      state.categories = data.categories;
      state.posts = data.posts;
      renderAll();
      if (q.guide) openGuide(q.guide);
      else if (q.post) openPost(q.post);
    }).catch(function (err) {
      console.error(err);
      var host = document.getElementById('guideSections');
      if (host) host.innerHTML = '<p class="muted">მასალის ჩატვირთვა ვერ მოხერხდა.</p>';
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
