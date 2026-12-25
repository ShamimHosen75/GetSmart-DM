// Home page: the platform picker, the How to use demo, the popup preview, the
// Windows feature list, the numbers and the "How it works" line.
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const all = (sel, root = document) => [...root.querySelectorAll(sel)];

  // Marks one button of a group as chosen, for eyes (.on) and screen readers.
  function choose(buttons, chosen) {
    for (const b of buttons) {
      b.classList.toggle('on', b === chosen);
      b.setAttribute('aria-pressed', String(b === chosen));
    }
  }

  // The download starts and the page moves to the install steps.
  $('download-link').addEventListener('click', () => {
    setTimeout(() => $('install').scrollIntoView(), 400);
  });

  // ---------- Pick where SIDM lives ----------

  const stage = $('device-stage');
  const platforms = all('.plat-tab');
  for (const tab of platforms) {
    tab.addEventListener('click', (e) => {
      if (e.target.closest('a')) return;
      for (const t of platforms) {
        t.classList.toggle('on', t === tab);
        t.querySelector('button').setAttribute('aria-pressed', String(t === tab));
      }
      stage.dataset.active = tab.dataset.plat;
    });
  }

  // ---------- How to use ----------

  const screen = $('demo-screen');
  const caption = $('demo-cap');
  const tryBtn = $('demo-try');
  const playBtn = $('demo-play');
  const steps = all('#demo-steps .step');
  const devices = all('[data-tab]');
  const captions = [
    'a video post, ready to play',
    'the Download button appears on the video',
    'best quality first — or audio only',
    'saved to Downloads/SIDM/Video',
  ];
  const tryLabels = ['Try it: click play', 'Try it: click Download', 'Try it: pick 1080p', '↺ Watch it again'];
  let device = 'Extension';
  let step = 1;

  function setStep(n) {
    step = n;
    screen.className = `demo-screen s${n}`;
    choose(steps, steps[n - 1]);
    const name = document.createElement('b');
    name.textContent = device;
    caption.replaceChildren(name, ` · ${captions[n - 1]}`);
    tryBtn.textContent = tryLabels[n - 1];
    playBtn.textContent = n === 1 ? '▶' : '❚❚';
  }
  for (const b of steps) b.addEventListener('click', () => setStep(Number(b.dataset.step)));
  for (const b of devices) {
    b.addEventListener('click', () => {
      choose(devices, b);
      device = b.dataset.tab;
      setStep(1);
    });
  }
  tryBtn.addEventListener('click', () => setStep(step >= 4 ? 1 : step + 1));
  playBtn.addEventListener('click', () => {
    if (step === 1) setStep(2);
  });
  $('demo-dl').addEventListener('click', () => {
    if (step < 3) setStep(step + 1);
  });

  // ---------- Popup preview: light / dark ----------

  const popup = $('tb-popup');
  const popButtons = all('[data-pop]');
  for (const b of popButtons) {
    b.addEventListener('click', () => {
      choose(popButtons, b);
      const dark = b.dataset.pop === 'dark';
      popup.className = `popup ${dark ? 'dark' : 'light'}`;
      $('pop-light').hidden = dark;
      $('pop-dark').hidden = !dark;
      $('pop-cap').textContent = dark
        ? 'The This page tab lists the media found on the site you are on.'
        : 'Every download in one list, one click from the toolbar.';
    });
  }

  // ---------- What the Windows program adds ----------

  const features = all('[data-win]');
  for (const b of features) {
    b.addEventListener('click', () => {
      choose(features, b);
      for (const pane of all('[data-pane]')) pane.classList.toggle('on', pane.dataset.pane === b.dataset.win);
    });
  }

  // ---------- Numbers count up once ----------

  const stats = $('ed-stats');
  if ('IntersectionObserver' in window) {
    const seen = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      seen.disconnect();
      for (const node of all('[data-count]', stats)) {
        const end = Number(node.dataset.count);
        const suffix = node.dataset.suffix || '';
        let start = null;
        const tick = (now) => {
          if (start === null) start = now;
          const t = Math.min(1, (now - start) / 1300);
          const k = 1 - (1 - t) ** 3;
          node.textContent = Math.round(end * k).toLocaleString('en-US') + (t === 1 ? suffix : '');
          if (t < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }
    }, { threshold: 0.35 });
    seen.observe(stats);
  }

  // ---------- "How it works" line fills while scrolling ----------

  const pipe = $('pipeline');
  function fillPipe() {
    const box = pipe.getBoundingClientRect();
    const height = window.innerHeight || 800;
    const k = Math.max(0.06, Math.min(1, (height * 0.82 - box.top) / (box.height + height * 0.35)));
    pipe.style.setProperty('--fill', `${k * 100}%`);
  }
  window.addEventListener('scroll', fillPipe, { passive: true });
  fillPipe();
})();
