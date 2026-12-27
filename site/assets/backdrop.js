// The 3D background on every page: 16 download lanes of light run into the
// distance and twist as the page scrolls. From the owner's design file
// (2026-12-27). Loaded by site.js after the page is ready, with
// vendor/three.min.js. Without WebGL the page keeps its plain gradient.
/* global THREE */
(function () {
  'use strict';

  const canvas = document.getElementById('bg');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  } catch {
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x07060f, 34, 86);
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 120);
  camera.position.set(0, 0, 16);

  // A soft round dot, so points don't look like squares.
  function dotTexture() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const g = c.getContext('2d');
    const glow = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    glow.addColorStop(0, 'rgba(255,255,255,1)');
    glow.addColorStop(0.35, 'rgba(255,255,255,.55)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  // ---------- Lanes ----------

  const LANES = 16;
  const COUNT = LANES * 90;
  const COLORS = [0x8b7cff, 0xc77dff, 0xff7ac6, 0xff9a5c, 0x3ddc97].map((c) => new THREE.Color(c));
  const position = new Float32Array(COUNT * 3);
  const color = new Float32Array(COUNT * 3);
  const depth = new Float32Array(COUNT);
  const pace = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i += 1) {
    depth[i] = Math.random();
    pace[i] = 0.6 + Math.random() * 0.8;
    COLORS[(i % LANES) % COLORS.length].toArray(color, i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
  const material = new THREE.PointsMaterial({
    size: 0.44,
    map: dotTexture(),
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false; // the points move, their first bounds don't
  scene.add(points);

  // ---------- Rings at the far end ----------

  function addRing(radius, tube, hex, opacity) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius, tube, 10, 90),
      new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity }),
    );
    ring.position.z = -30;
    scene.add(ring);
    return ring;
  }
  const inner = addRing(2.6, 0.035, 0xb8adff, 0.5);
  const outer = addRing(3.4, 0.02, 0xff7ac6, 0.28);

  // ---------- Size, scroll, frames ----------

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  let target = 0;
  let scroll = 0;
  function readScroll() {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    target = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
  }
  window.addEventListener('scroll', readScroll, { passive: true });
  readScroll();

  const start = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) return;
    scroll += (target - scroll) * 0.06;
    const speed = reduced ? 0.008 : 0.045 + scroll * 0.05;
    for (let i = 0; i < COUNT; i += 1) {
      depth[i] += speed * pace[i] * 0.048;
      if (depth[i] > 1) depth[i] -= 1;
      const d = depth[i];
      const angle = ((i % LANES) / LANES) * Math.PI * 2 + d * 1.9 + scroll * 2.4;
      const radius = 10.5 * (1 - d) + 0.4;
      position[i * 3] = Math.cos(angle) * radius;
      position[i * 3 + 1] = Math.sin(angle) * radius * 0.72;
      position[i * 3 + 2] = -46 + d * 58;
    }
    geometry.attributes.position.needsUpdate = true;
    points.rotation.z = scroll * 0.9 + (reduced ? 0 : ((now - start) / 1000) * 0.014);
    inner.rotation.z = -scroll * 2.2;
    outer.rotation.z = scroll * 1.6;
    const size = 1 + scroll * 0.55;
    inner.scale.set(size, size, 1);
    outer.scale.set(size, size, 1);
    camera.position.x = Math.sin(scroll * Math.PI * 1.4) * 2.6;
    camera.position.y = Math.cos(scroll * Math.PI) * 1.1;
    camera.lookAt(0, 0, -30);
    material.opacity = 0.72 + scroll * 0.26;
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
})();
