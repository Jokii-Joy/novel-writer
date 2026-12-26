(function () {
  'use strict';
  // Runs in <head> before the first paint. Keep the key and palette in step with app.js / style.css.
  var theme = '';
  try { theme = window.localStorage.getItem('nw-mobile-theme') || ''; } catch (e) { /* storage unavailable */ }
  if (theme !== 'dark' && theme !== 'light') {
    try {
      theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch (e2) { theme = 'light'; }
  }
  document.documentElement.setAttribute('data-theme', theme);
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#0b0b0b' : '#ffffff');
}());
