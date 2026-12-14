/**
 * Bashara data adapter — single interface for public site + admin.
 * Switch implementation via config.js → ADAPTER = 'local' | 'remote'
 */
(function (global) {
  'use strict';

  var CFG = global.BASHARA_CONFIG || {};
  var LS_CONTENT = 'bashara_content_v1';
  var LS_SESSION = 'bashara_session_v1';
  var IDB_NAME = 'bashara_media_v1';
  var IDB_STORE = 'files';

  function uid(prefix) {
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  function clone(v) {
    return JSON.parse(JSON.stringify(v));
  }

  function sortByOrder(list) {
    return (list || []).slice().sort(function (a, b) {
      return (a.sort_order || 0) - (b.sort_order || 0);
    });
  }

  /* ---------- IndexedDB media blobs ---------- */
  function openDb() {
    return new Promise(function (resolve, reject) {
      var req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function idbPut(record) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(record);
        tx.oncomplete = function () { resolve(record); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  function idbGet(id) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(IDB_STORE, 'readonly');
        var req = tx.objectStore(IDB_STORE).get(id);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function idbDelete(id) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(id);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  function idbAll() {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(IDB_STORE, 'readonly');
        var req = tx.objectStore(IDB_STORE).getAll();
        req.onsuccess = function () { resolve(req.result || []); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  /* ---------- Image compress ---------- */
  function compressImage(file, maxPx) {
    maxPx = maxPx || CFG.MAX_IMAGE_PX || 1920;
    return new Promise(function (resolve, reject) {
      if (!file.type || file.type.indexOf('image/') !== 0) {
        resolve(file);
        return;
      }
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        var w = img.naturalWidth;
        var h = img.naturalHeight;
        var scale = Math.min(1, maxPx / Math.max(w, h));
        var cw = Math.max(1, Math.round(w * scale));
        var ch = Math.max(1, Math.round(h * scale));
        var canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        var ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, cw, ch);
        canvas.toBlob(function (blob) {
          if (!blob) {
            resolve(file);
            return;
          }
          var name = (file.name || 'image').replace(/\.[^.]+$/, '') + '.webp';
          resolve(new File([blob], name, { type: 'image/webp', lastModified: Date.now() }));
        }, 'image/webp', 0.82);
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('სურათის წაკითხვა ვერ მოხერხდა'));
      };
      img.src = url;
    });
  }

  /* ---------- Local adapter ---------- */
  var seedCache = null;

  function fetchSeed() {
    if (seedCache) return Promise.resolve(clone(seedCache));
    var url = (CFG.contentUrl && CFG.contentUrl()) || 'data/content.json';
    return fetch(url, { cache: 'no-store' })
      .then(function (r) {
        if (!r.ok) throw new Error('content.json load failed: ' + r.status);
        return r.json();
      })
      .then(function (data) {
        seedCache = data;
        return clone(data);
      });
  }

  function readOverrides() {
    try {
      var raw = localStorage.getItem(LS_CONTENT);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function writeOverrides(data) {
    localStorage.setItem(LS_CONTENT, JSON.stringify(data));
  }

  function emptyContent() {
    return { services: [], projects: [], media: [], categories: [], guides: [], posts: [], presets: null };
  }

  /**
   * Projects are image-only: { images:[{src,alt}], cover:number }.
   * Migrates legacy cover_image / gallery / video → images + cover (drops video).
   */
  function normalizeProjectRecord(p) {
    var src = p || {};
    var hadVideo = !!(src.video);
    var images = [];
    var seen = {};
    var pushImg = function (ref, alt) {
      if (!ref || seen[ref]) return;
      seen[ref] = true;
      images.push({ src: ref, alt: alt || '' });
    };
    if (Array.isArray(src.images) && src.images.length) {
      src.images.forEach(function (img) {
        if (!img) return;
        if (typeof img === 'string') pushImg(img, '');
        else pushImg(img.src || img.url, img.alt || '');
      });
    } else {
      if (src.cover_image) pushImg(src.cover_image, '');
      (src.gallery || []).forEach(function (g) {
        if (!g) return;
        if (typeof g === 'string') pushImg(g, '');
        else pushImg(g.src || g.url, g.alt || '');
      });
    }
    var cover = 0;
    if (typeof src.cover === 'number' && src.cover >= 0) cover = src.cover;
    else if (src.cover_image) {
      var ix = images.findIndex(function (i) { return i.src === src.cover_image; });
      if (ix >= 0) cover = ix;
    }
    if (!images.length) cover = 0;
    else if (cover >= images.length) cover = 0;

    var out = clone(src);
    out.images = images;
    out.cover = cover;
    delete out.video;
    delete out.gallery;
    delete out.cover_image;
    return { project: out, hadVideo: hadVideo };
  }

  function migrateProjectsInContent(c) {
    var dropped = [];
    var changed = false;
    c.projects = (c.projects || []).map(function (p) {
      var legacy = p && (p.video != null || p.gallery != null || p.cover_image != null || !Array.isArray(p.images));
      var res = normalizeProjectRecord(p);
      if (res.hadVideo) {
        dropped.push(res.project.title || ((res.project.car_make || '') + ' ' + (res.project.car_model || '')).trim() || res.project.id);
      }
      if (legacy || res.hadVideo) changed = true;
      return res.project;
    });
    return { changed: changed, droppedVideoTitles: dropped };
  }

  function mergeContent(seed, over) {
    var out = clone(seed || emptyContent());
    if (!over) {
      migrateProjectsInContent(out);
      return out;
    }
    Object.keys(over).forEach(function (key) {
      if (over[key] != null) out[key] = over[key];
    });
    // Older localStorage overrides may lack new keys — fill from seed
    ['categories', 'guides', 'posts'].forEach(function (key) {
      if (!Array.isArray(out[key]) || (out[key].length === 0 && seed && Array.isArray(seed[key]) && seed[key].length)) {
        if (over[key] == null && seed && seed[key]) out[key] = clone(seed[key]);
      }
      if (!Array.isArray(out[key])) out[key] = [];
    });
    if (over.presets == null && seed && seed.presets) out.presets = clone(seed.presets);
    if (!out.presets) out.presets = (seed && seed.presets) ? clone(seed.presets) : { sections: [], engines: [], engines_by_gen: {}, chassis_by_gen: {} };
    if (!Array.isArray(out.services)) out.services = [];
    if (!Array.isArray(out.projects)) out.projects = [];
    if (!Array.isArray(out.media)) out.media = [];
    migrateProjectsInContent(out);
    return out;
  }

  function loadContent() {
    return fetchSeed().then(function (seed) {
      return mergeContent(seed, readOverrides());
    }).catch(function () {
      var over = readOverrides();
      if (over) return mergeContent(emptyContent(), over);
      return emptyContent();
    });
  }

  function persistContent(data) {
    // Preserve every top-level key (services, projects, media, categories, guides, posts, …)
    writeOverrides(clone(data));
    return data;
  }

  // Serialize read-modify-write so rapid toggles/saves cannot overwrite each other.
  var contentWriteChain = Promise.resolve();
  function enqueueWrite(fn) {
    var run = contentWriteChain.then(fn, fn);
    contentWriteChain = run.then(function () {}, function () {});
    return run;
  }

  function upsertById(list, item, defaults) {
    var arr = list || [];
    var row = clone(item);
    if (!row.id) row.id = uid('id');
    var idx = arr.findIndex(function (x) { return x.id === row.id; });
    if (idx >= 0) arr[idx] = Object.assign({}, arr[idx], row);
    else {
      if (defaults) Object.keys(defaults).forEach(function (k) {
        if (row[k] == null) row[k] = defaults[k];
      });
      arr.push(row);
    }
    return { list: arr, item: row };
  }

  function resolveMediaUrl(ref) {
    if (!ref) return Promise.resolve(null);
    if (typeof ref !== 'string') return Promise.resolve(null);
    if (ref.indexOf('idb:') === 0) {
      return idbGet(ref.slice(4)).then(function (rec) {
        if (!rec || !rec.blob) return null;
        return URL.createObjectURL(rec.blob);
      });
    }
    if (/^https?:\/\//i.test(ref) || ref.indexOf('blob:') === 0 || ref.indexOf('data:') === 0) {
      return Promise.resolve(ref);
    }
    var root = (CFG.getSiteRoot && CFG.getSiteRoot()) || '';
    return Promise.resolve(root + ref.replace(/^\//, ''));
  }

  var localAdapter = {
    getServices: function () {
      return loadContent().then(function (c) { return sortByOrder(c.services); });
    },

    saveService: function (service) {
      return enqueueWrite(function () {
        return loadContent().then(function (c) {
          var list = c.services || [];
          var s = clone(service);
          if (!s.id) s.id = uid('svc');
          var idx = list.findIndex(function (x) { return x.id === s.id; });
          if (idx >= 0) list[idx] = Object.assign({}, list[idx], s);
          else {
            if (s.sort_order == null) s.sort_order = list.length + 1;
            if (s.is_visible == null) s.is_visible = true;
            if (!s.currency) s.currency = 'GEL';
            list.push(s);
          }
          c.services = list;
          persistContent(c);
          return clone(s);
        });
      });
    },

    deleteService: function (id) {
      return enqueueWrite(function () {
        return loadContent().then(function (c) {
          c.services = (c.services || []).filter(function (x) { return x.id !== id; });
          persistContent(c);
        });
      });
    },

    getProjects: function (opts) {
      opts = opts || {};
      return loadContent().then(function (c) {
        var mig = migrateProjectsInContent(c);
        if (mig.changed) {
          persistContent(c);
          if (mig.droppedVideoTitles.length) {
            try {
              var prev = JSON.parse(sessionStorage.getItem('bashara_proj_video_dropped') || '[]');
              var merged = prev.concat(mig.droppedVideoTitles.filter(function (t) {
                return prev.indexOf(t) < 0;
              }));
              sessionStorage.setItem('bashara_proj_video_dropped', JSON.stringify(merged));
            } catch (e) { /* ignore */ }
          }
        }
        var list = sortByOrder(c.projects);
        if (opts.publishedOnly) {
          list = list.filter(function (p) { return p.is_published; });
        }
        return list;
      });
    },

    saveProject: function (project) {
      return enqueueWrite(function () {
        return loadContent().then(function (c) {
          var list = c.projects || [];
          var normalized = normalizeProjectRecord(project).project;
          if (!normalized.id) normalized.id = uid('proj');
          if (!normalized.created_at) normalized.created_at = new Date().toISOString();
          if (!Array.isArray(normalized.work_done)) normalized.work_done = [];
          if (!Array.isArray(normalized.images)) normalized.images = [];
          if (typeof normalized.cover !== 'number') normalized.cover = 0;
          var idx = list.findIndex(function (x) { return x.id === normalized.id; });
          if (idx >= 0) list[idx] = Object.assign({}, list[idx], normalized);
          else {
            if (normalized.sort_order == null) normalized.sort_order = list.length + 1;
            if (normalized.is_published == null) normalized.is_published = false;
            list.push(normalized);
          }
          c.projects = list.map(function (row) { return normalizeProjectRecord(row).project; });
          persistContent(c);
          return clone(normalized);
        });
      });
    },

    deleteProject: function (id) {
      return enqueueWrite(function () {
        return loadContent().then(function (c) {
          c.projects = (c.projects || []).filter(function (x) { return x.id !== id; });
          persistContent(c);
        });
      });
    },

    uploadMedia: function (file, meta) {
      meta = meta || {};
      var maxVideo = CFG.MAX_VIDEO_BYTES || (50 * 1024 * 1024);
      var isVideo = file.type && file.type.indexOf('video/') === 0;
      var isImage = file.type && file.type.indexOf('image/') === 0;

      var prep = Promise.resolve(file);
      if (isVideo && file.size > maxVideo) {
        return Promise.reject(new Error(
          'ვიდეო ძალიან დიდია (' + Math.round(file.size / 1048576) + ' მბ). მაქსიმუმი: ' +
          Math.round(maxVideo / 1048576) + ' მბ.'
        ));
      }
      if (isImage) prep = compressImage(file, CFG.MAX_IMAGE_PX);

      return prep.then(function (blobOrFile) {
        var id = uid('media');
        var record = {
          id: id,
          name: blobOrFile.name || file.name || id,
          type: blobOrFile.type || file.type || 'application/octet-stream',
          size: blobOrFile.size,
          created_at: new Date().toISOString(),
          blob: blobOrFile
        };
        return idbPut(record).then(function () {
          return enqueueWrite(function () {
            return loadContent().then(function (c) {
              var entry = {
                id: id,
                url: 'idb:' + id,
                name: record.name,
                type: record.type,
                size: record.size,
                created_at: record.created_at,
                kind: isVideo ? 'video' : (isImage ? 'image' : 'file')
              };
              c.media = c.media || [];
              c.media.unshift(entry);
              persistContent(c);
              return entry;
            });
          });
        });
      });
    },

    deleteMedia: function (id) {
      var mediaId = String(id).replace(/^idb:/, '');
      return idbDelete(mediaId).then(function () {
        return enqueueWrite(function () {
          return loadContent().then(function (c) {
            c.media = (c.media || []).filter(function (m) { return m.id !== mediaId; });
            var strip = function (ref) {
              if (!ref) return ref;
              if (ref === 'idb:' + mediaId || ref === mediaId) return null;
              return ref;
            };
            var stripArr = function (arr) {
              return (arr || []).filter(function (g) {
                return g !== 'idb:' + mediaId && g !== mediaId;
              });
            };
            (c.projects || []).forEach(function (p) {
              var norm = normalizeProjectRecord(p).project;
              norm.images = (norm.images || []).filter(function (img) {
                return img && img.src !== 'idb:' + mediaId && img.src !== mediaId;
              });
              if (norm.cover >= norm.images.length) norm.cover = 0;
              Object.keys(p).forEach(function (k) { delete p[k]; });
              Object.assign(p, norm);
            });
            var stripBody = function (html) {
              if (!html || typeof html !== 'string') return html;
              var re = new RegExp('(idb:)?' + mediaId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
              return html.replace(re, '');
            };
            (c.guides || []).forEach(function (g) {
              g.media = stripArr(g.media);
              if (g.body) g.body = stripBody(g.body);
              (g.steps || []).forEach(function (st) {
                if (st && st.media) st.media = stripArr(st.media);
              });
            });
            (c.posts || []).forEach(function (p) {
              p.cover_image = strip(p.cover_image);
              p.video = strip(p.video);
              p.gallery = stripArr(p.gallery);
              if (p.body) p.body = stripBody(p.body);
            });
            persistContent(c);
          });
        });
      });
    },

    getCategories: function (opts) {
      opts = opts || {};
      return loadContent().then(function (c) {
        var list = sortByOrder(c.categories || []);
        if (opts.visibleOnly) {
          list = list.filter(function (x) { return x.is_visible !== false; });
        }
        return list;
      });
    },

    saveCategory: function (category) {
      return enqueueWrite(function () {
        return loadContent().then(function (c) {
          var res = upsertById(c.categories, category, {
            sort_order: (c.categories || []).length + 1,
            is_visible: true,
            parent_id: null
          });
          c.categories = res.list;
          // Keep homepage service cards in sync with top-level categories (same id + bullets).
          if (!res.item.parent_id && Array.isArray(c.services)) {
            var si = c.services.findIndex(function (s) {
              return s.id === res.item.id && Array.isArray(s.bullets) && s.bullets.length;
            });
            if (si >= 0) {
              c.services[si] = Object.assign({}, c.services[si], {
                title: res.item.title,
                description: res.item.subtitle || '',
                number: res.item.number || c.services[si].number,
                is_visible: res.item.is_visible !== false,
                sort_order: res.item.sort_order != null ? res.item.sort_order : c.services[si].sort_order
              });
            }
          }
          persistContent(c);
          return clone(res.item);
        });
      });
    },

    deleteCategory: function (id, opts) {
      opts = opts || {};
      return enqueueWrite(function () {
        return loadContent().then(function (c) {
          var moveTo = opts.moveTo || null;
          var reassign = function (items) {
            (items || []).forEach(function (item) {
              if (item.category_id === id) item.category_id = moveTo;
            });
          };
          reassign(c.guides);
          reassign(c.posts);
          (c.categories || []).forEach(function (cat) {
            if (cat.parent_id === id) cat.parent_id = moveTo;
          });
          c.categories = (c.categories || []).filter(function (x) { return x.id !== id; });
          persistContent(c);
        });
      });
    },

    getGuides: function (opts) {
      opts = opts || {};
      return loadContent().then(function (c) {
        var list = sortByOrder(c.guides || []);
        if (opts.publishedOnly) {
          list = list.filter(function (g) { return g.is_published; });
        }
        if (opts.categoryId) {
          list = list.filter(function (g) { return g.category_id === opts.categoryId; });
        }
        if (opts.generation) {
          var gen = String(opts.generation).toUpperCase();
          list = list.filter(function (g) {
            return (g.generations || []).some(function (x) {
              return String(x).toUpperCase() === gen;
            });
          });
        }
        if (opts.engine) {
          var eng = String(opts.engine).toUpperCase();
          list = list.filter(function (g) {
            return (g.engine_codes || []).some(function (x) {
              return String(x).toUpperCase() === eng;
            });
          });
        }
        return list;
      });
    },

    saveGuide: function (guide) {
      return enqueueWrite(function () {
        return loadContent().then(function (c) {
          var g = clone(guide);
          if (!Array.isArray(g.engine_codes)) g.engine_codes = [];
          if (!Array.isArray(g.generations)) g.generations = [];
          if (!Array.isArray(g.chassis)) g.chassis = [];
          if (!Array.isArray(g.tools)) g.tools = [];
          if (!Array.isArray(g.steps)) g.steps = [];
          if (!Array.isArray(g.warnings)) g.warnings = [];
          if (!Array.isArray(g.checks)) g.checks = [];
          if (!Array.isArray(g.media)) g.media = [];
          if (!Array.isArray(g.sources)) g.sources = [];
          if (!g.updated_at) g.updated_at = new Date().toISOString();
          var res = upsertById(c.guides, g, {
            sort_order: (c.guides || []).length + 1,
            is_published: false
          });
          c.guides = res.list;
          persistContent(c);
          return clone(res.item);
        });
      });
    },

    deleteGuide: function (id) {
      return enqueueWrite(function () {
        return loadContent().then(function (c) {
          c.guides = (c.guides || []).filter(function (x) { return x.id !== id; });
          persistContent(c);
        });
      });
    },

    getPosts: function (opts) {
      opts = opts || {};
      return loadContent().then(function (c) {
        var list = sortByOrder(c.posts || []);
        if (opts.publishedOnly) {
          list = list.filter(function (p) { return p.is_published; });
        }
        if (opts.categoryId) {
          list = list.filter(function (p) { return p.category_id === opts.categoryId; });
        }
        return list;
      });
    },

    savePost: function (post) {
      return enqueueWrite(function () {
        return loadContent().then(function (c) {
          var p = clone(post);
          if (!Array.isArray(p.tags)) p.tags = [];
          if (!Array.isArray(p.generations)) p.generations = [];
          if (!Array.isArray(p.engine_codes)) p.engine_codes = [];
          if (!Array.isArray(p.gallery)) p.gallery = [];
          if (!p.created_at) p.created_at = new Date().toISOString();
          p.updated_at = new Date().toISOString();
          var res = upsertById(c.posts, p, {
            sort_order: (c.posts || []).length + 1,
            is_published: false
          });
          c.posts = res.list;
          persistContent(c);
          return clone(res.item);
        });
      });
    },

    deletePost: function (id) {
      return enqueueWrite(function () {
        return loadContent().then(function (c) {
          c.posts = (c.posts || []).filter(function (x) { return x.id !== id; });
          persistContent(c);
        });
      });
    },

    getPresets: function () {
      return loadContent().then(function (c) {
        return clone(c.presets || { sections: [], engines: [], engines_by_gen: {}, chassis_by_gen: {} });
      });
    },

    savePresets: function (presets) {
      return enqueueWrite(function () {
        return loadContent().then(function (c) {
          c.presets = clone(presets || {});
          if (!Array.isArray(c.presets.sections)) c.presets.sections = [];
          persistContent(c);
          return clone(c.presets);
        });
      });
    },

    getMediaLibrary: function () {
      return loadContent().then(function (c) { return c.media || []; });
    },

    resolveUrl: resolveMediaUrl,

    login: function (/* password */) {
      /* Local mode: no password. Remote auth is gated by config.REQUIRE_AUTH. */
      var session = {
        ok: true,
        mode: 'local',
        at: new Date().toISOString(),
        note: 'Local admin — პაროლის გარეშე'
      };
      localStorage.setItem(LS_SESSION, JSON.stringify(session));
      return Promise.resolve(session);
    },

    logout: function () {
      localStorage.removeItem(LS_SESSION);
      return Promise.resolve();
    },

    getSession: function () {
      try {
        var raw = localStorage.getItem(LS_SESSION);
        return Promise.resolve(raw ? JSON.parse(raw) : null);
      } catch (e) {
        return Promise.resolve(null);
      }
    },

    exportJson: function () {
      return loadContent().then(function (c) {
        return JSON.stringify(c, null, 2);
      });
    },

    importJson: function (text) {
      var data = typeof text === 'string' ? JSON.parse(text) : text;
      if (!data || !Array.isArray(data.services) || !Array.isArray(data.projects)) {
        return Promise.reject(new Error('არასწორი JSON: საჭიროა services და projects მასივები'));
      }
      if (!Array.isArray(data.media)) data.media = [];
      if (!Array.isArray(data.categories)) data.categories = [];
      if (!Array.isArray(data.guides)) data.guides = [];
      if (!Array.isArray(data.posts)) data.posts = [];
      if (data.presets == null) data.presets = { sections: [], engines: [], engines_by_gen: {}, chassis_by_gen: {} };
      persistContent(data);
      return Promise.resolve(data);
    },

    resetLocal: function () {
      localStorage.removeItem(LS_CONTENT);
      return idbAll().then(function (all) {
        return Promise.all(all.map(function (r) { return idbDelete(r.id); }));
      }).then(function () {
        seedCache = null;
        return fetchSeed();
      });
    }
  };

  /* ---------- Remote adapter stub ----------
   * TODO: replace each method with real API calls when ADAPTER = 'remote'.
   * See BACKEND.md for schema, auth, storage and RLS expectations.
   * Only config.js ADAPTER switch is required after you implement this object.
   */
  var remoteAdapter = {
    getServices: function () {
      // TODO: GET /api/services (public: is_visible=true)
      return Promise.reject(new Error('Remote adapter არ არის დაკავშირებული — იხილე BACKEND.md'));
    },
    saveService: function (/* service */) {
      // TODO: POST/PUT /api/services (admin auth)
      return Promise.reject(new Error('Remote adapter არ არის დაკავშირებული — იხილე BACKEND.md'));
    },
    deleteService: function (/* id */) {
      // TODO: DELETE /api/services/:id (admin auth)
      return Promise.reject(new Error('Remote adapter არ არის დაკავშირებული — იხილე BACKEND.md'));
    },
    getProjects: function (/* opts */) {
      // TODO: GET /api/projects?published=1
      return Promise.reject(new Error('Remote adapter არ არის დაკავშირებული — იხილე BACKEND.md'));
    },
    saveProject: function (/* project */) {
      // TODO: POST/PUT /api/projects (admin auth)
      return Promise.reject(new Error('Remote adapter არ არის დაკავშირებული — იხილე BACKEND.md'));
    },
    deleteProject: function (/* id */) {
      // TODO: DELETE /api/projects/:id (admin auth)
      return Promise.reject(new Error('Remote adapter არ არის დაკავშირებული — იხილე BACKEND.md'));
    },
    uploadMedia: function (/* file, meta */) {
      // TODO: upload to object storage, return public URL
      return Promise.reject(new Error('Remote adapter არ არის დაკავშირებული — იხილე BACKEND.md'));
    },
    deleteMedia: function (/* id */) {
      // TODO: DELETE storage object + DB row
      return Promise.reject(new Error('Remote adapter არ არის დაკავშირებული — იხილე BACKEND.md'));
    },
    getMediaLibrary: function () {
      // TODO: GET /api/media (admin)
      return Promise.reject(new Error('Remote adapter არ არის დაკავშირებული — იხილე BACKEND.md'));
    },
    getCategories: function () {
      // TODO: GET /api/categories
      return Promise.reject(new Error('Remote adapter არ არის დაკავშირებული — იხილე BACKEND.md'));
    },
    saveCategory: function (/* category */) {
      // TODO: POST/PUT /api/categories
      return Promise.reject(new Error('Remote adapter არ არის დაკავშირებული — იხილე BACKEND.md'));
    },
    deleteCategory: function (/* id, opts */) {
      // TODO: DELETE /api/categories/:id
      return Promise.reject(new Error('Remote adapter არ არის დაკავშირებული — იხილე BACKEND.md'));
    },
    getGuides: function (/* opts */) {
      // TODO: GET /api/guides?category=&generation=&engine=&published=1
      return Promise.reject(new Error('Remote adapter არ არის დაკავშირებული — იხილე BACKEND.md'));
    },
    saveGuide: function (/* guide */) {
      // TODO: POST/PUT /api/guides
      return Promise.reject(new Error('Remote adapter არ არის დაკავშირებული — იხილე BACKEND.md'));
    },
    deleteGuide: function (/* id */) {
      // TODO: DELETE /api/guides/:id
      return Promise.reject(new Error('Remote adapter არ არის დაკავშირებული — იხილე BACKEND.md'));
    },
    getPosts: function (/* opts */) {
      // TODO: GET /api/posts?category=&published=1
      return Promise.reject(new Error('Remote adapter არ არის დაკავშირებული — იხილე BACKEND.md'));
    },
    savePost: function (/* post */) {
      // TODO: POST/PUT /api/posts
      return Promise.reject(new Error('Remote adapter არ არის დაკავშირებული — იხილე BACKEND.md'));
    },
    deletePost: function (/* id */) {
      // TODO: DELETE /api/posts/:id
      return Promise.reject(new Error('Remote adapter არ არის დაკავშირებული — იხილე BACKEND.md'));
    },
    getPresets: function () {
      // TODO: GET /api/presets
      return Promise.reject(new Error('Remote adapter არ არის დაკავშირებული — იხილე BACKEND.md'));
    },
    savePresets: function (/* presets */) {
      // TODO: PUT /api/presets
      return Promise.reject(new Error('Remote adapter არ არის დაკავშირებული — იხილე BACKEND.md'));
    },
    resolveUrl: function (ref) {
      return Promise.resolve(ref || null);
    },
    login: function (/* password or credentials */) {
      // TODO: auth provider sign-in; store session token securely
      return Promise.reject(new Error('Remote adapter არ არის დაკავშირებული — იხილე BACKEND.md'));
    },
    logout: function () {
      // TODO: clear remote session
      return Promise.reject(new Error('Remote adapter არ არის დაკავშირებული — იხილე BACKEND.md'));
    },
    getSession: function () {
      // TODO: return current auth session or null
      return Promise.resolve(null);
    },
    exportJson: function () {
      return Promise.reject(new Error('Remote adapter არ არის დაკავშირებული — იხილე BACKEND.md'));
    },
    importJson: function () {
      return Promise.reject(new Error('Remote adapter არ არის დაკავშირებული — იხილე BACKEND.md'));
    },
    resetLocal: function () {
      return Promise.reject(new Error('resetLocal მხოლოდ local რეჟიმშია'));
    }
  };

  var mode = (CFG.ADAPTER || 'local').toLowerCase();
  var active = mode === 'remote' ? remoteAdapter : localAdapter;

  global.BasharaData = {
    mode: mode,
    adapter: active,
    getServices: function () { return active.getServices.apply(active, arguments); },
    saveService: function () { return active.saveService.apply(active, arguments); },
    deleteService: function () { return active.deleteService.apply(active, arguments); },
    getProjects: function () { return active.getProjects.apply(active, arguments); },
    saveProject: function () { return active.saveProject.apply(active, arguments); },
    deleteProject: function () { return active.deleteProject.apply(active, arguments); },
    uploadMedia: function () { return active.uploadMedia.apply(active, arguments); },
    deleteMedia: function () { return active.deleteMedia.apply(active, arguments); },
    getMediaLibrary: function () { return active.getMediaLibrary.apply(active, arguments); },
    getCategories: function () { return active.getCategories.apply(active, arguments); },
    saveCategory: function () { return active.saveCategory.apply(active, arguments); },
    deleteCategory: function () { return active.deleteCategory.apply(active, arguments); },
    getGuides: function () { return active.getGuides.apply(active, arguments); },
    saveGuide: function () { return active.saveGuide.apply(active, arguments); },
    deleteGuide: function () { return active.deleteGuide.apply(active, arguments); },
    getPosts: function () { return active.getPosts.apply(active, arguments); },
    savePost: function () { return active.savePost.apply(active, arguments); },
    deletePost: function () { return active.deletePost.apply(active, arguments); },
    getPresets: function () { return active.getPresets.apply(active, arguments); },
    savePresets: function () { return active.savePresets.apply(active, arguments); },
    resolveUrl: function () { return active.resolveUrl.apply(active, arguments); },
    login: function () { return active.login.apply(active, arguments); },
    logout: function () { return active.logout.apply(active, arguments); },
    getSession: function () { return active.getSession.apply(active, arguments); },
    exportJson: function () { return active.exportJson.apply(active, arguments); },
    importJson: function () { return active.importJson.apply(active, arguments); },
    resetLocal: function () { return active.resetLocal.apply(active, arguments); },
    compressImage: compressImage,
    normalizeProject: function (p) { return normalizeProjectRecord(p).project; }
  };
})(window);
