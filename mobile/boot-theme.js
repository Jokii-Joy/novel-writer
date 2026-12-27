(function () {
  'use strict';
  // Runs in <head> before the first paint. Keep the key and palette in step with app.js / style.css.
  // R339: every fresh launch follows the phone. Manual day/night is never stored across launches.
  function queryValue(name) {
    var match = new RegExp('[?&]' + name + '=([^&#]+)').exec(String(window.location.search || ''));
    return match ? match[1] : '';
  }
  var nativeSystem = queryValue('nwSystemTheme');
  var nativeLaunch = queryValue('nwLaunchTheme');
  if (nativeSystem !== 'dark' && nativeSystem !== 'light') nativeSystem = '';
  if (nativeLaunch !== 'dark' && nativeLaunch !== 'light') nativeLaunch = '';
  var nativeTheme = nativeSystem || nativeLaunch;
  window.__NWNativeTheme = { system: nativeTheme, launch: nativeLaunch || nativeTheme, follows: true };
  // Drop any override left by an older version; a tap in this run only lives in memory.
  try { window.localStorage.removeItem('nw-mobile-theme'); } catch (e) { /* storage unavailable */ }
  var theme = nativeTheme;
  if (theme !== 'dark' && theme !== 'light') {
    try {
      theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch (e2) { theme = 'light'; }
  }
  document.documentElement.setAttribute('data-theme', theme);
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#0b0b0b' : '#ffffff');
}());
