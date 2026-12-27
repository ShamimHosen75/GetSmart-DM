// Shared by every page: the phone menu, "Back to top" and the 3D background.
(function () {
  'use strict';

  const burger = document.getElementById('burger');
  const menu = document.getElementById('mnav');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function setMenu(open) {
    menu.classList.toggle('open', open);
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  }
  burger.addEventListener('click', () => setMenu(!menu.classList.contains('open')));
  menu.addEventListener('click', (e) => {
    if (e.target.closest('a')) setMenu(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !menu.classList.contains('open')) return;
    setMenu(false);
    burger.focus();
  });

  document.getElementById('to-top').addEventListener('click', (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  });

  // The 3D background waits until the page has loaded, so it never delays the
  // text. Off with data saver and without WebGL; with "reduce motion" it
  // only drifts slowly.
  function addScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = reject;
      document.head.append(s);
    });
  }
  function startBackdrop() {
    if (navigator.connection && navigator.connection.saveData) return;
    if (!window.WebGLRenderingContext) return;
    addScript('assets/vendor/three.min.js?v=d79b84ef52')
      .then(() => addScript('assets/backdrop.js?v=be3117cb0a'))
      .catch(() => {});
  }
  function whenIdle() {
    if (window.requestIdleCallback) window.requestIdleCallback(startBackdrop, { timeout: 1500 });
    else setTimeout(startBackdrop, 300);
  }
  if (document.readyState === 'complete') whenIdle();
  else window.addEventListener('load', whenIdle);
})();
