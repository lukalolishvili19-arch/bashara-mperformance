/**
 * Bashara site config — switch ADAPTER to connect a real backend later.
 * Edit THIS FILE only when wiring remote auth / API / storage.
 */
window.BASHARA_CONFIG = {
  /* 'local' = content.json + localStorage/IndexedDB (demo admin)
     'remote' = stub in js/data-adapter.js — implement against your backend */
  ADAPTER: 'local',

  /* Local admin has no password gate. Set true only after remote auth is wired. */
  REQUIRE_AUTH: false,

  /* Max video upload size (bytes) for admin media uploads (guides/posts — not projects) */
  MAX_VIDEO_BYTES: 50 * 1024 * 1024,

  /* Max image file size before compress for project gallery uploads (bytes) */
  MAX_PROJECT_IMAGE_BYTES: 5 * 1024 * 1024,

  /* Max image edge length after client-side compress (px) */
  MAX_IMAGE_PX: 1920,

  /* Path to seed JSON relative to the public site root */
  CONTENT_PATH: 'data/content.json',

  /**
   * Resolve site root URL (handles /admin/ and GitHub Pages subpath).
   * @returns {string} absolute directory URL ending with /
   */
  getSiteRoot: function () {
    var path = window.location.pathname || '/';
    if (/\/admin(\/|$)/i.test(path)) {
      path = path.replace(/\/admin(?:\/.*)?$/i, '/');
    } else {
      path = path.replace(/[^/]*$/, '');
    }
    if (!path.endsWith('/')) path += '/';
    return window.location.origin + path;
  },

  contentUrl: function () {
    return this.getSiteRoot() + this.CONTENT_PATH;
  }
};
