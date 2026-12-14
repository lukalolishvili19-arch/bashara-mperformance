/**
 * Public site: load services + projects via BasharaData (fallback: content.json seed).
 */
(function () {
  'use strict';
  var D = window.BasharaData;
  var CONCEPT = 'დიზაინის კონცეპტი / შეივსება კლიენტის მასალით';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function formatPrice(s) {
    if (s.price == null || s.price === '') return null;
    var cur = (s.currency || 'GEL').toUpperCase();
    if (cur === 'USD' || cur === '$') return s.price + '$';
    if (cur === 'GEL' || cur === '₾') return s.price + '₾';
    return s.price + ' ' + cur;
  }

  function projectImages(p) {
    if (p && Array.isArray(p.images) && p.images.length) {
      return p.images.map(function (img) {
        if (typeof img === 'string') return { src: img, alt: '' };
        return { src: img.src || img.url || '', alt: img.alt || '' };
      }).filter(function (i) { return i.src; });
    }
    var out = [];
    var seen = {};
    var push = function (src, alt) {
      if (!src || seen[src]) return;
      seen[src] = true;
      out.push({ src: src, alt: alt || '' });
    };
    if (p && p.cover_image) push(p.cover_image, '');
    ((p && p.gallery) || []).forEach(function (g) {
      if (typeof g === 'string') push(g, '');
      else if (g) push(g.src || g.url, g.alt || '');
    });
    return out;
  }

  function projectCoverRef(p) {
    var imgs = projectImages(p);
    if (!imgs.length) return null;
    var i = p && typeof p.cover === 'number' ? p.cover : 0;
    if (i < 0 || i >= imgs.length) i = 0;
    return imgs[i].src;
  }

  function projectToLegacy(p) {
    var images = projectImages(p);
    var cover = projectCoverRef(p);
    return {
      id: p.id,
      model: p.title || ((p.car_make || '') + ' ' + (p.car_model || '')).trim(),
      chassis: p.chassis || '',
      series: p.series || '',
      engine: p.engine || '',
      stage: p.stage,
      work: p.work_done || [],
      hpStock: p.hpStock != null ? p.hpStock : null,
      hpTuned: p.hpTuned != null ? p.hpTuned : null,
      t0_100: p.t0_100 != null ? p.t0_100 : null,
      t100_200: p.t100_200 != null ? p.t100_200 : null,
      quarterMile: p.quarterMile != null ? p.quarterMile : null,
      photo: cover,
      verified: !!p.verified,
      images: images,
      cover: typeof p.cover === 'number' ? p.cover : 0,
      description: p.description || '',
      year: p.year,
      raw: p
    };
  }

  function renderOffer(services) {
    var priced = services.filter(function (s) {
      return s.is_visible !== false && s.price != null && s.price !== '';
    }).sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });

    document.querySelectorAll('[data-offer-prices]').forEach(function (host) {
      if (!priced.length) return;
      var html = priced.map(function (s) {
        return '<div class="offer__item"><span class="price">' + esc(formatPrice(s)) + '</span>' +
          '<div><b>' + esc(s.title) + '</b><small>' + esc(s.description || '') + '</small></div></div>';
      }).join('');
      var title = host.querySelector('.offer__title');
      var cta = host.querySelector('.btn');
      host.innerHTML = '';
      if (title) host.appendChild(title);
      host.insertAdjacentHTML('beforeend', html);
      if (cta) host.appendChild(cta);
    });
  }

  function renderServiceCards(services) {
    var cards = services.filter(function (s) {
      return s.is_visible !== false && Array.isArray(s.bullets) && s.bullets.length;
    }).sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });
    document.querySelectorAll('[data-services-grid]').forEach(function (grid) {
      if (!cards.length) {
        grid.innerHTML = '';
        return;
      }
      var asLinks = grid.getAttribute('data-as-links') === '1';
      grid.innerHTML = cards.map(function (s, i) {
        var num = (s.number != null && String(s.number).trim() !== '')
          ? String(s.number).trim()
          : String(i + 1).padStart(2, '0');
        var bullets = s.bullets.map(function (b) { return '<li>' + esc(b) + '</li>'; }).join('');
        var inner =
          '<span class="svc__num">' + esc(num) + '</span>' +
          '<h3>' + esc(s.title) + '</h3>' +
          '<p class="svc__sub">' + esc(s.description || '') + '</p>' +
          '<ul>' + bullets + '</ul>';
        if (asLinks) {
          return '<a class="svc" href="services.html#' + esc(s.anchor || '') + '">' + inner + '</a>';
        }
        return '<article class="svc" id="' + esc(s.anchor || s.id) + '">' + inner + '</article>';
      }).join('');
    });
  }

  function val(v, unit) {
    return (v === null || v === undefined || v === '') ? '<i class="dash">—</i>' : esc(v) + (unit ? '<small>' + unit + '</small>' : '');
  }

  function cardHtml(r) {
    var hasNums = [r.hpStock, r.hpTuned, r.t0_100, r.t100_200, r.quarterMile].some(function (v) {
      return v !== null && v !== undefined && v !== '';
    });
    var photo = r._coverUrl
      ? '<img src="' + esc(r._coverUrl) + '" alt="' + esc(r.model) + '" loading="lazy">'
      : '<div class="photo photo--card"><div class="photo__stripe"></div><div class="photo__label"><b>ფოტო</b><span>' + CONCEPT + '</span></div></div>';
    return '<article class="rcard rcard--click" data-project-id="' + esc(r.id || '') + '" tabindex="0" role="button" aria-label="' + esc(r.model) + '">' +
      '<div class="rcard__media">' + photo + (r.verified ? '<span class="flag">Bashara-ს სამუშაო</span>' : '<span class="flag flag--muted">მაგალითი</span>') + '</div>' +
      '<div class="rcard__body">' +
        '<div class="rcard__title"><h3>' + esc(r.model) + '</h3><span class="code">' + esc(r.chassis) + ' · ' + esc(r.engine) + '</span></div>' +
        '<div class="rcard__tags">' + (r.work || []).map(function (w) { return '<span>' + esc(w) + '</span>'; }).join('') + '</div>' +
        '<div class="hp"><div><span>სტოკი</span><b>' + val(r.hpStock, 'ც.ძ.') + '</b></div><em>→</em><div><span>ტიუნინგი</span><b class="blue">' + val(r.hpTuned, 'ც.ძ.') + '</b></div></div>' +
        '<dl class="metrics"><div><dt>0-100</dt><dd>' + val(r.t0_100, 'წმ') + '</dd></div><div><dt>100-200</dt><dd>' + val(r.t100_200, 'წმ') + '</dd></div><div><dt>1/4 მილი</dt><dd>' + val(r.quarterMile, 'წმ') + '</dd></div></dl>' +
        (hasNums ? '' : '<p class="concept-badge">' + CONCEPT + '</p>') +
      '</div></article>';
  }

  var state = { series: 'all', stage: 'all', projects: [] };

  function filtered() {
    return state.projects.filter(function (r) {
      return (state.series === 'all' || r.series === state.series) &&
        (state.stage === 'all' || String(r.stage) === state.stage);
    });
  }

  function renderResults() {
    var grid = document.getElementById('resultsGrid');
    var empty = document.getElementById('resultsEmpty');
    if (!grid) return;
    var list = filtered();
    var limit = parseInt(grid.getAttribute('data-limit'), 10);
    if (limit) list = list.slice(0, limit);
    grid.innerHTML = list.map(cardHtml).join('');
    if (empty) empty.hidden = list.length > 0;
  }

  function ensureModal() {
    var el = document.getElementById('projectModal');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'projectModal';
    el.className = 'pmodal hidden';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.innerHTML = '<div class="pmodal__box"><button type="button" class="pmodal__close" aria-label="დახურვა">×</button><div class="pmodal__body" id="projectModalBody"></div></div>';
    document.body.appendChild(el);
    el.addEventListener('click', function (e) {
      if (e.target === el || e.target.classList.contains('pmodal__close')) closeModal();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeModal();
    });
    return el;
  }

  function closeModal() {
    var el = document.getElementById('projectModal');
    if (!el) return;
    el.classList.add('hidden');
    document.body.classList.remove('modal-open');
    var body = document.getElementById('projectModalBody');
    if (body) body.innerHTML = '';
  }

  function openModal(project) {
    var modal = ensureModal();
    var body = document.getElementById('projectModalBody');
    var imgsMeta = (project.images && project.images.length)
      ? project.images.slice()
      : (project.photo ? [{ src: project.photo, alt: '' }] : []);
    var start = typeof project.cover === 'number' ? project.cover : 0;
    if (start < 0 || start >= imgsMeta.length) start = 0;

    var resolveAll = (D && D.resolveUrl)
      ? Promise.all(imgsMeta.map(function (img) {
          return D.resolveUrl(img.src).then(function (u) {
            return { src: img.src, alt: img.alt || '', url: u };
          });
        }))
      : Promise.resolve(imgsMeta.map(function (img) {
          return { src: img.src, alt: img.alt || '', url: img.src };
        }));

    resolveAll.then(function (resolved) {
      var imgs = resolved.filter(function (x) { return x.url; });
      var idx = imgs.length ? Math.min(start, imgs.length - 1) : 0;

      function slideHtml() {
        if (!imgs.length) {
          return '<div class="photo photo--card"><div class="photo__stripe"></div><div class="photo__label"><b>ფოტო</b><span>' + CONCEPT + '</span></div></div>';
        }
        return '<div class="plight" data-idx="' + idx + '">' +
          '<button type="button" class="plight__nav plight__nav--prev" aria-label="წინა"' + (imgs.length < 2 ? ' hidden' : '') + '>‹</button>' +
          '<img class="plight__img" src="' + esc(imgs[idx].url) + '" alt="' + esc(imgs[idx].alt || project.model || '') + '">' +
          '<button type="button" class="plight__nav plight__nav--next" aria-label="შემდეგი"' + (imgs.length < 2 ? ' hidden' : '') + '>›</button>' +
          (imgs.length > 1 ? '<div class="plight__dots">' + imgs.map(function (_, i) {
            return '<button type="button" class="plight__dot' + (i === idx ? ' is-on' : '') + '" data-go="' + i + '" aria-label="სურათი ' + (i + 1) + '"></button>';
          }).join('') + '</div>' : '') +
        '</div>';
      }

      body.innerHTML =
        '<div class="pmodal__media">' + slideHtml() + '</div>' +
        '<div class="pmodal__info">' +
          '<span class="kicker"><i class="mstripe"></i>შესრულებული სამუშაოები</span>' +
          '<h3>' + esc(project.model) + '</h3>' +
          '<p class="code">' + esc(project.chassis) + ' · ' + esc(project.engine) + (project.year ? ' · ' + esc(project.year) : '') + '</p>' +
          (project.description && project.description !== (project.chassis + ' · ' + project.engine) ? '<p class="muted">' + esc(project.description) + '</p>' : '') +
          '<h4>შესრულებული სამუშაო</h4>' +
          '<ul class="pmodal__work">' + (project.work || []).map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul>' +
          '<div class="hp"><div><span>სტოკი</span><b>' + val(project.hpStock, 'ც.ძ.') + '</b></div><em>→</em><div><span>ტიუნინგი</span><b class="blue">' + val(project.hpTuned, 'ც.ძ.') + '</b></div></div>' +
          '<dl class="metrics"><div><dt>0-100</dt><dd>' + val(project.t0_100, 'წმ') + '</dd></div><div><dt>100-200</dt><dd>' + val(project.t100_200, 'წმ') + '</dd></div><div><dt>1/4 მილი</dt><dd>' + val(project.quarterMile, 'წმ') + '</dd></div></dl>' +
        '</div>';

      function go(n) {
        if (!imgs.length) return;
        idx = (n + imgs.length) % imgs.length;
        var root = body.querySelector('.plight');
        if (!root) return;
        root.setAttribute('data-idx', String(idx));
        var imgEl = root.querySelector('.plight__img');
        if (imgEl) {
          imgEl.src = imgs[idx].url;
          imgEl.alt = imgs[idx].alt || project.model || '';
        }
        root.querySelectorAll('.plight__dot').forEach(function (d, i) {
          d.classList.toggle('is-on', i === idx);
        });
      }

      var media = body.querySelector('.pmodal__media');
      if (media && imgs.length > 1) {
        media.addEventListener('click', function (e) {
          if (e.target.closest('.plight__nav--prev')) go(idx - 1);
          else if (e.target.closest('.plight__nav--next')) go(idx + 1);
          else if (e.target.closest('.plight__dot')) {
            var goIdx = Number(e.target.closest('.plight__dot').getAttribute('data-go'));
            if (!isNaN(goIdx)) go(goIdx);
          }
        });
        var touchX = null;
        media.addEventListener('touchstart', function (e) {
          touchX = e.changedTouches[0].clientX;
        }, { passive: true });
        media.addEventListener('touchend', function (e) {
          if (touchX == null) return;
          var dx = e.changedTouches[0].clientX - touchX;
          touchX = null;
          if (Math.abs(dx) < 40) return;
          if (dx < 0) go(idx + 1);
          else go(idx - 1);
        }, { passive: true });
      }

      modal.classList.remove('hidden');
      document.body.classList.add('modal-open');
    });
  }

  function bindResultsUi() {
    document.querySelectorAll('.fgroup').forEach(function (g) {
      var key = g.getAttribute('data-filter');
      g.querySelectorAll('.chip').forEach(function (b) {
        b.addEventListener('click', function () {
          g.querySelectorAll('.chip').forEach(function (x) { x.classList.toggle('is-active', x === b); });
          state[key] = b.getAttribute('data-value');
          renderResults();
        });
      });
    });

    var grid = document.getElementById('resultsGrid');
    if (!grid) return;
    grid.addEventListener('click', function (e) {
      var card = e.target.closest('[data-project-id]');
      if (!card) return;
      var id = card.getAttribute('data-project-id');
      var p = state.projects.find(function (x) { return x.id === id; });
      if (p) openModal(p);
    });
    grid.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var card = e.target.closest('[data-project-id]');
      if (!card) return;
      e.preventDefault();
      card.click();
    });
  }

  function loadProjects() {
    var loader = D
      ? D.getProjects({ publishedOnly: true })
      : fetch((window.BASHARA_CONFIG && window.BASHARA_CONFIG.contentUrl()) || 'data/content.json')
          .then(function (r) { return r.json(); })
          .then(function (c) { return (c.projects || []).filter(function (p) { return p.is_published; }); });

    return loader.then(function (projects) {
      var legacy = (projects || []).map(projectToLegacy);
      window.BASHARA_RESULTS = legacy;
      state.projects = legacy;

      var resolveCover = function (p) {
        if (!p.photo || !D) {
          p._coverUrl = p.photo;
          return Promise.resolve(p);
        }
        return D.resolveUrl(p.photo).then(function (u) {
          p._coverUrl = u;
          return p;
        });
      };

      return Promise.all(legacy.map(resolveCover)).then(function () {
        bindResultsUi();
        renderResults();
      });
    }).catch(function () {
      if (window.BASHARA_RESULTS && window.BASHARA_RESULTS.length) {
        state.projects = window.BASHARA_RESULTS.map(function (r, i) {
          return Object.assign({ id: r.id || ('legacy-' + i) }, r);
        });
        bindResultsUi();
        renderResults();
      }
    });
  }

  function loadServices() {
    var api = window.BasharaData;
    var loader = api && api.getServices
      ? api.getServices()
      : fetch((window.BASHARA_CONFIG && window.BASHARA_CONFIG.contentUrl()) || 'data/content.json')
          .then(function (r) { return r.json(); })
          .then(function (c) { return c.services || []; });

    return loader.then(function (services) {
      try { renderOffer(services || []); } catch (err) { console.error(err); }
      try { renderServiceCards(services || []); } catch (err) { console.error(err); }
    }).catch(function (err) {
      console.error('loadServices failed', err);
    });
  }

  loadServices();
  loadProjects();
})();
