// Home page: live download rows, the platform preview, the feature lists, the
// How it works demo and journey, the phone and the 16-connections slider.
(function () {
  'use strict';

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (id) => document.getElementById(id);
  const all = (sel, root = document) => [...root.querySelectorAll(sel)];

  // Marks one button of a group as chosen, for eyes (.on) and screen readers.
  function choose(buttons, chosen) {
    for (const b of buttons) {
      b.classList.toggle('on', b === chosen);
      b.setAttribute('aria-pressed', String(b === chosen));
    }
  }
  function onChoose(selector, act) {
    const buttons = all(selector);
    for (const b of buttons) {
      b.addEventListener('click', () => {
        choose(buttons, b);
        act?.(b);
      });
    }
  }
  function boldLine(node, bold, rest) {
    const b = document.createElement('b');
    b.textContent = bold;
    node.replaceChildren(b, ` · ${rest}`);
  }

  // The download starts and the page moves to the install steps.
  $('download-link').addEventListener('click', () => {
    setTimeout(() => $('install').scrollIntoView(), 400);
  });

  // ---------- Live download rows (an illustration) ----------

  const files = {
    'video-1080p.mp4': { mb: 98, done: 76, speed: 12.4 },
    'big-archive.zip': { mb: 4.2 * 1024, done: 43, speed: 9.8 },
    'youtube-video-1080p.mp4': { mb: 98, done: 62, speed: 18.6 },
  };
  const rows = all('[data-file]').filter((row) => files[row.dataset.file]);

  function timeLeft(f) {
    const seconds = (f.mb * (1 - f.done / 100)) / f.speed;
    return seconds > 90 ? `· ${Math.round(seconds / 60)} min left` : `· ${Math.max(1, Math.round(seconds))}s left`;
  }
  function paintRows() {
    const running = Object.values(files).filter((f) => f.done < 100);
    const total = running.reduce((sum, f) => sum + f.speed, 0);
    for (const node of all('[data-total]')) node.textContent = `${total.toFixed(1)} MB/s`;
    for (const row of rows) {
      const f = files[row.dataset.file];
      const finished = f.done >= 100;
      row.querySelector('[data-pct]').textContent = `${Math.floor(f.done)}%`;
      const filled = Math.round((f.done / 100) * 16);
      all('[data-segs] i', row).forEach((seg, i) => seg.classList.toggle('f', i < filled));
      const speed = row.querySelector('[data-spd]');
      if (!speed) continue;
      speed.textContent = finished ? '' : `${f.speed.toFixed(1)} MB/s`;
      row.querySelector('[data-eta]').textContent = finished ? '' : timeLeft(f);
    }
  }
  paintRows();
  if (!reduced) {
    setInterval(() => {
      if (document.hidden) return;
      for (const f of Object.values(files)) {
        if (f.done >= 100) {
          if (Math.random() < 0.05) f.done = 12 + Math.random() * 20;
          continue;
        }
        f.speed = Math.max(5, f.speed + (Math.random() - 0.5) * 2.2);
        f.done = Math.min(100, f.done + f.speed * 0.04);
      }
      paintRows();
    }, 650);
  }

  // ---------- Hero: Extension / Desktop / Android ----------

  const titles = {
    extension: 'SIDM — a video page',
    desktop: 'SIDM — Downloads',
    android: 'SIDM — Android app',
  };
  onChoose('[data-mode]:not(#stage)', (b) => {
    const { mode } = b.dataset;
    $('stage').dataset.mode = mode;
    $('stageBrowser').hidden = mode === 'desktop';
    $('stageDesktop').hidden = mode !== 'desktop';
    $('stageTitle').textContent = titles[mode];
  });

  // ---------- Feature lists and the popup ----------

  onChoose('[data-feat]');
  onChoose('[data-win]', (b) => {
    for (const pane of all('[data-pane]')) pane.classList.toggle('on', pane.dataset.pane === b.dataset.win);
    $('winTitle').textContent = `SIDM — ${b.querySelector('b').textContent}`;
  });
  onChoose('[data-pop]', (b) => {
    const dark = b.dataset.pop === 'dark';
    $('tb-popup').className = `popup ${dark ? 'dark' : 'light'}`;
    $('pop-light').hidden = dark;
    $('pop-dark').hidden = !dark;
    $('pop-cap').textContent = dark
      ? 'The This page tab lists the media found on the site you are on.'
      : 'Every download in one list, one click from the toolbar.';
  });

  // ---------- How it works: four steps ----------

  const steps = all('#demo-steps button');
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
    $('demo-screen').className = `demo-screen s${n}`;
    choose(steps, steps[n - 1]);
    boldLine($('demo-cap'), device, captions[n - 1]);
    $('demo-try').textContent = tryLabels[n - 1];
    $('demo-play').textContent = n === 1 ? '▶' : '❚❚';
  }
  for (const b of steps) b.addEventListener('click', () => setStep(Number(b.dataset.step)));
  onChoose('[data-tab]', (b) => {
    device = b.dataset.tab;
    setStep(1);
  });
  $('demo-try').addEventListener('click', () => setStep(step >= 4 ? 1 : step + 1));
  $('demo-play').addEventListener('click', () => {
    if (step === 1) setStep(2);
  });
  $('demo-dl').addEventListener('click', () => {
    if (step < 3) setStep(step + 1);
  });

  // ---------- Under the hood: the journey of a download ----------

  const play = $('pipeBtn');
  const JOURNEY = reduced ? 60 : 3400;

  function setJourney(t) {
    const left = 8 + t * 84;
    const percent = t < 0.25 ? 0 : ((t - 0.25) / 0.75) * 100;
    $('pipeBar').style.width = `${percent}%`;
    const packet = $('packet');
    packet.textContent = `video-1080p.mp4${percent > 0 ? ` · ${Math.floor(percent)}%` : ''}`;
    // On a phone the label is wide: keep it inside the card.
    packet.style.left = `min(${left}%, 100% - ${packet.offsetWidth / 2}px)`;
    $('pipeFill').style.width = `${left - 8}%`;
    $('node2').classList.toggle('lit', t > 0.42);
    $('node3').classList.toggle('lit', t > 0.9);
    if (t < 0.25) boldLine($('pipeStatus'), 'Watching the page', 'every quality spotted');
    else if (t < 0.6) boldLine($('pipeStatus'), 'Saving in the browser', 'pieces fetched six at a time');
    else if (t < 0.97) boldLine($('pipeStatus'), 'Joining picture + sound', 'one MP4');
    else boldLine($('pipeStatus'), 'Saved', 'filed in Downloads/SIDM/Video');
  }
  play.addEventListener('click', () => {
    play.disabled = true;
    play.textContent = 'Downloading…';
    let start = null;
    function frame(now) {
      if (start === null) start = now;
      const t = Math.min(1, (now - start) / JOURNEY);
      setJourney(t);
      if (t < 1) {
        requestAnimationFrame(frame);
        return;
      }
      play.disabled = false;
      play.textContent = '↺\u00a0 Replay the journey';
    }
    requestAnimationFrame(frame);
  });

  // ---------- The phone ----------

  onChoose('[data-scr]', (b) => {
    for (const screen of all('.ph-screen')) screen.classList.toggle('on', screen.id === `scr-${b.dataset.scr}`);
  });
  for (const sw of all('.switch')) {
    sw.addEventListener('click', () => sw.setAttribute('aria-pressed', String(sw.classList.toggle('on'))));
  }
  onChoose('#phoneQuality button');
  $('phoneDlBtn').addEventListener('click', () => {
    const quality = document.querySelector('#phoneQuality .on').textContent;
    $('phoneDlNote').textContent = `Added to Downloads at ${quality} · check the Downloads tab.`;
    $('phoneDlBtn').textContent = '✓ Added to queue';
    setTimeout(() => {
      $('phoneDlBtn').textContent = 'Download with SIDM';
    }, 2600);
  });

  // ---------- 16 connections ----------

  function paintConnections() {
    const n = Number($('connRange').value);
    const gain = n ** 0.78;
    const speed = 3.2 * gain;
    const seconds = 1228.8 / speed;
    const rest = String(Math.round(seconds % 60)).padStart(2, '0');
    $('connOut').textContent = `${n} ${n === 1 ? 'lane' : 'lanes'}`;
    all('#connSegs i').forEach((seg, i) => seg.classList.toggle('f', i < n));
    $('speedOut').textContent = `${speed.toFixed(1)} MB/s`;
    $('etaOut').textContent = seconds < 60 ? `${Math.round(seconds)} sec` : `${Math.floor(seconds / 60)}m ${rest}s`;
    $('gainOut').textContent = n === 1 ? '—' : `${gain.toFixed(1)}× faster`;
  }
  $('connRange').addEventListener('input', paintConnections);
  paintConnections();
})();
