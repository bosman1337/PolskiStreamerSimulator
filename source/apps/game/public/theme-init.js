/* global window, document */
// Puts the saved theme on <html> before the first paint, so a saved Ciemny or
// Jasny does not flash the default, Win98. A separate file, not an inline script, because the
// Content-Security-Policy is `script-src 'self'`. Loaded synchronously in <head>.
// Keep the key and the ids in step with src/theme/themes.ts (a test checks it).
(function () {
  try {
    var saved = window.localStorage.getItem('pss.theme');
    if (saved === 'ciemny' || saved === 'jasny' || saved === 'win98') {
      document.documentElement.setAttribute('data-theme', saved);
    }
  } catch {
    // Storage is blocked: keep the default theme set in index.html.
  }
})();
