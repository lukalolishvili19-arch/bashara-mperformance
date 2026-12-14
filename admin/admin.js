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
      ['prices', 'cars', 'media', 'data'].forEach(function (id) {
        document.getElementById('tab-' + id).classList.toggle('hidden', id !== btn.getAttribute('data-tab'));
      });
    });
  });

  function refreshAll() {
    return Promise.all([renderServices(), renderProjects(), renderMedia()]);
  }

  /* ---------- services ---------- */
  function renderServices() {
    return D.getServices().then(function (list) {
      var body = document.getElementById('servicesBody');
      body.innerHTML = list.map(function (s) {
        return '<tr data-id="' + esc(s.id) + '">' +
          '<td><input type="number" class="js-order" value="' + (s.sort_order != null ? s.sort_order : '') + '" style="max-width:70px"></td>' +
          '<td><input type="text" class="js-title" value="' + esc(s.title) + '" style="max-width:140px"></td>' +
          '<td><input type="text" class="js-desc" value="' + esc(s.description || '') + '" style="max-width:180px"></td>' +
          '<td><input type="number" class="js-price" value="' + (s.price != null ? s.price : '') + '" placeholder="—"></td>' +
          '<td><input type="text" class="js-cur" value="' + esc(s.currency || 'GEL') + '" style="max-width:70px"></td>' +
          '<td><input type="checkbox" class="js-vis" ' + (s.is_visible ? 'checked' : '') + '></td>' +
          '<td class="row-actions">' +
            '<button type="button" class="btn btn--sm btn--blue js-save">შენახვა</button>' +
            '<button type="button" class="btn btn--sm btn--danger js-del">წაშლა</button>' +
          '</td></tr>';
      }).join('') || '<tr><td colspan="7" class="muted">სერვისები არ არის</td></tr>';
    });
  }

  document.getElementById('servicesBody').addEventListener('click', function (e) {
    var tr = e.target.closest('tr[data-id]');
    if (!tr) return;
    var id = tr.getAttribute('data-id');
    if (e.target.classList.contains('js-del')) {
      var title = tr.querySelector('.js-title').value || id;
      if (!confirmDel(title)) return;
      D.deleteService(id).then(function () { toast('წაიშალა'); return renderServices(); }).catch(function (err) { toast(err.message, 'err'); });
      return;
    }
    if (e.target.classList.contains('js-save')) {
      var priceRaw = tr.querySelector('.js-price').value.trim();
      var payload = {
        id: id,
        title: tr.querySelector('.js-title').value.trim(),
        description: tr.querySelector('.js-desc').value.trim(),
        price: priceRaw === '' ? null : Number(priceRaw),
        currency: tr.querySelector('.js-cur').value.trim() || 'GEL',
        sort_order: Number(tr.querySelector('.js-order').value) || 0,
        is_visible: tr.querySelector('.js-vis').checked
      };
      D.saveService(payload).then(function () { toast('შენახულია'); return renderServices(); }).catch(function (err) { toast(err.message, 'err'); });
    }
  });

  document.getElementById('addServiceBtn').addEventListener('click', function () {
    D.getServices().then(function (list) {
      return D.saveService({
        title: 'ახალი სერვისი',
        description: '',
        price: null,
        currency: 'GEL',
        sort_order: list.length + 1,
        is_visible: true
      });
    }).then(function () { toast('დაემატა'); return renderServices(); }).catch(function (err) { toast(err.message, 'err'); });
  });

  /* ---------- projects ---------- */
  function mediaThumb(url, kind) {
    if (!url) return '<span>ფოტო არაა</span>';
    if (kind === 'video' || /\.(mp4|webm|mov)(\?|$)/i.test(url) || (url.indexOf('blob:') === 0 && false)) {
      return '<video src="' + esc(url) + '" muted></video>';
    }
    return '<img src="' + esc(url) + '" alt="" loading="lazy">';
  }

  function renderProjects() {
    return D.getProjects().then(function (list) {
      var grid = document.getElementById('projectsGrid');
      if (!list.length) {
        grid.innerHTML = '<p class="muted">ავტომობილები ჯერ არ არის.</p>';
        return;
      }
      return Promise.all(list.map(function (p) {
        return resolve(p.cover_image).then(function (cover) {
          return '<article class="pcard" data-id="' + esc(p.id) + '">' +
            '<div class="pcard__media">' + (cover ? '<img src="' + esc(cover) + '" alt="" loading="lazy">' : 'ფოტო არაა') + '</div>' +
            '<div class="pcard__body">' +
              '<div><h3>' + esc(p.title || (p.car_make + ' ' + p.car_model)) + '</h3>' +
              '<span class="muted" style="font-size:12px">' + esc(p.description || '') + '</span></div>' +
              '<div class="pcard__tags">' + (p.work_done || []).map(function (w) { return '<span>' + esc(w) + '</span>'; }).join('') + '</div>' +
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
    Promise.all([
      id ? D.getProjects().then(function (list) { return list.find(function (p) { return p.id === id; }) || null; }) : Promise.resolve(null),
      D.getMediaLibrary()
    ]).then(function (pair) {
      var p = pair[0] || {
        id: '',
        car_make: 'BMW',
        car_model: '',
        year: null,
        title: '',
        description: '',
        work_done: [],
        cover_image: null,
        gallery: [],
        video: null,
        is_published: false,
        sort_order: 99,
        chassis: '',
        series: 'F',
        engine: '',
        stage: null,
        verified: false
      };
      var media = (pair[1] || []).filter(function (m) { return m.kind === 'image' || (m.type || '').indexOf('image/') === 0; });
      var videos = (pair[1] || []).filter(function (m) { return m.kind === 'video' || (m.type || '').indexOf('video/') === 0; });

      var workHtml = (p.work_done && p.work_done.length ? p.work_done : ['']).map(function (w) {
        return '<div class="work-row"><input type="text" class="js-work" value="' + esc(w) + '"><button type="button" class="btn btn--sm btn--danger js-work-del">×</button></div>';
      }).join('');

      return Promise.all(media.map(function (m) {
        return resolve(m.url).then(function (u) { return { m: m, u: u }; });
      })).then(function (imgs) {
        var gal = p.gallery || [];
        var galleryHtml = imgs.map(function (item) {
          var ref = item.m.url;
          var checked = gal.indexOf(ref) >= 0 || gal.indexOf(item.m.id) >= 0;
          var isCover = p.cover_image === ref || p.cover_image === item.m.id;
          return '<label class="' + (isCover ? 'is-cover' : '') + '" title="' + esc(item.m.name) + '">' +
            (item.u ? '<img src="' + esc(item.u) + '" alt="">' : '') +
            '<input type="checkbox" class="js-gal" value="' + esc(ref) + '" data-id="' + esc(item.m.id) + '" ' + (checked ? 'checked' : '') + '>' +
            '</label>';
        }).join('') || '<p class="muted">ჯერ ატვირთე სურათები მედია ბიბლიოთეკაში</p>';

        var videoOpts = '<option value="">—</option>' + videos.map(function (v) {
          return '<option value="' + esc(v.url) + '"' + (p.video === v.url || p.video === v.id ? ' selected' : '') + '>' + esc(v.name) + '</option>';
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
                  '<label>სტეიჯი<input type="number" name="stage" min="1" max="3" value="' + (p.stage != null ? p.stage : '') + '"></label>' +
                '</div>' +
                '<label>რიგი<input type="number" name="sort_order" value="' + (p.sort_order != null ? p.sort_order : 1) + '"></label>' +
                '<div><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><span style="font-weight:700;color:var(--soft);font-size:13px">შესრულებული სამუშაო</span><button type="button" class="btn btn--sm btn--line" id="addWork">+</button></div><div class="work-list" id="workList">' + workHtml + '</div></div>' +
                '<div><span style="font-weight:700;color:var(--soft);font-size:13px">გალერეა (მონიშნე; ყდა = პირველი მონიშნული ან დააჭირე ყდისთვის)</span><div class="gallery-pick" id="galPick">' + galleryHtml + '</div><p class="muted" style="font-size:12px;margin-top:6px">ყდის ასარჩევად დააწკაპუნე სურათს მარჯვენა ღილაკით ან გამოიყენე ღილაკი ქვემოთ.</p><button type="button" class="btn btn--sm btn--line" id="setCoverBtn">მონიშნული პირველი = ყდა</button></div>' +
                '<label>ვიდეო<select name="video">' + videoOpts + '</select></label>' +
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

        document.getElementById('setCoverBtn').onclick = function () {
          document.querySelectorAll('#galPick label').forEach(function (l) { l.classList.remove('is-cover'); });
          var first = document.querySelector('#galPick .js-gal:checked');
          if (first) first.closest('label').classList.add('is-cover');
          else toast('ჯერ მონიშნე სურათი', 'err');
        };

        document.getElementById('galPick').addEventListener('contextmenu', function (ev) {
          var lab = ev.target.closest('label');
          if (!lab) return;
          ev.preventDefault();
          document.querySelectorAll('#galPick label').forEach(function (l) { l.classList.remove('is-cover'); });
          lab.classList.add('is-cover');
          var cb = lab.querySelector('.js-gal');
          if (cb) cb.checked = true;
        });

        document.getElementById('projectForm').onsubmit = function (ev) {
          ev.preventDefault();
          var f = ev.target;
          var work = Array.prototype.map.call(f.querySelectorAll('.js-work'), function (i) { return i.value.trim(); }).filter(Boolean);
          var gallery = Array.prototype.map.call(f.querySelectorAll('.js-gal:checked'), function (i) { return i.value; });
          var coverLab = f.querySelector('#galPick label.is-cover .js-gal');
          var cover = coverLab ? coverLab.value : (gallery[0] || null);
          var yearRaw = f.year.value.trim();
          var stageRaw = f.stage.value.trim();
          var payload = {
            id: p.id || undefined,
            car_make: f.car_make.value.trim(),
            car_model: f.car_model.value.trim(),
            year: yearRaw === '' ? null : Number(yearRaw),
            title: f.title.value.trim() || (f.car_make.value.trim() + ' ' + f.car_model.value.trim()),
            description: f.description.value.trim(),
            work_done: work,
            cover_image: cover,
            gallery: gallery,
            video: f.video.value || null,
            is_published: f.is_published.checked,
            sort_order: Number(f.sort_order.value) || 1,
            chassis: f.chassis.value.trim(),
            engine: f.engine.value.trim(),
            series: f.series.value,
            stage: stageRaw === '' ? null : Number(stageRaw),
            verified: f.verified.checked,
            created_at: p.created_at,
            hpStock: p.hpStock != null ? p.hpStock : null,
            hpTuned: p.hpTuned != null ? p.hpTuned : null,
            t0_100: p.t0_100 != null ? p.t0_100 : null,
            t100_200: p.t100_200 != null ? p.t100_200 : null,
            quarterMile: p.quarterMile != null ? p.quarterMile : null
          };
          D.saveProject(payload).then(function () {
            toast('შენახულია');
            close();
            return renderProjects();
          }).catch(function (err) { toast(err.message, 'err'); });
        };
      });
    }).catch(function (err) { toast(err.message, 'err'); });
  }

  /* ---------- media ---------- */
  function renderMedia() {
    return D.getMediaLibrary().then(function (list) {
      var grid = document.getElementById('mediaGrid');
      if (!list.length) {
        grid.innerHTML = '<p class="muted">მედია ცარიელია</p>';
        return;
      }
      return Promise.all(list.map(function (m) {
        return resolve(m.url).then(function (u) {
          var preview = '';
          if (m.kind === 'video' || (m.type || '').indexOf('video/') === 0) {
            preview = u ? '<video src="' + esc(u) + '" muted></video>' : '';
          } else {
            preview = u ? '<img src="' + esc(u) + '" alt="" loading="lazy">' : '';
          }
          return '<div class="mitem" data-id="' + esc(m.id) + '">' + preview +
            '<button type="button" class="btn btn--sm btn--danger mitem__del js-mdel">×</button>' +
            '<div class="mitem__meta">' + esc(m.name) + '<br>' + Math.round((m.size || 0) / 1024) + ' კბ</div></div>';
        });
      })).then(function (htmls) { grid.innerHTML = htmls.join(''); });
    });
  }

  document.getElementById('mediaGrid').addEventListener('click', function (e) {
    if (!e.target.classList.contains('js-mdel')) return;
    var item = e.target.closest('.mitem');
    if (!item || !confirmDel('მედია')) return;
    D.deleteMedia(item.getAttribute('data-id')).then(function () {
      toast('წაიშალა');
      urlCache = {};
      return Promise.all([renderMedia(), renderProjects()]);
    }).catch(function (err) { toast(err.message, 'err'); });
  });

  function uploadFiles(fileList) {
    var files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;
    var chain = Promise.resolve();
    files.forEach(function (file) {
      chain = chain.then(function () {
        return D.uploadMedia(file).then(function () {
          toast('ატვირთულია: ' + file.name);
        }).catch(function (err) {
          toast(err.message || 'ატვირთვა ვერ მოხერხდა', 'err');
        });
      });
    });
    chain.then(function () {
      urlCache = {};
      return renderMedia();
    });
  }

  var drop = document.getElementById('dropzone');
  var mediaInput = document.getElementById('mediaInput');
  drop.addEventListener('click', function () { mediaInput.click(); });
  mediaInput.addEventListener('change', function () { uploadFiles(mediaInput.files); mediaInput.value = ''; });
  ;['dragenter', 'dragover'].forEach(function (ev) {
    drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('is-over'); });
  });
  ;['dragleave', 'drop'].forEach(function (ev) {
    drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('is-over'); });
  });
  drop.addEventListener('drop', function (e) { uploadFiles(e.dataTransfer.files); });

  /* ---------- export / import / reset ---------- */
  document.getElementById('exportBtn').addEventListener('click', function () {
    D.exportJson().then(function (text) {
      var blob = new Blob([text], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'bashara-content.json';
      a.click();
      URL.revokeObjectURL(a.href);
      toast('ექსპორტი მზადაა');
    }).catch(function (err) { toast(err.message, 'err'); });
  });

  document.getElementById('importInput').addEventListener('change', function () {
    var file = this.files && this.files[0];
    this.value = '';
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      D.importJson(String(reader.result)).then(function () {
        toast('იმპორტი შესრულდა');
        urlCache = {};
        return refreshAll();
      }).catch(function (err) { toast(err.message, 'err'); });
    };
    reader.readAsText(file);
  });

  document.getElementById('resetBtn').addEventListener('click', function () {
    if (!window.confirm('ლოკალური ცვლილებები და ატვირთული მედია წაიშლება. გავაგრძელოთ?')) return;
    D.resetLocal().then(function () {
      toast('აღდგენილია content.json-დან');
      urlCache = {};
      return refreshAll();
    }).catch(function (err) { toast(err.message, 'err'); });
  });
})();
