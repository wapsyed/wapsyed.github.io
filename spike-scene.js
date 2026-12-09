/**
 * Interactive 3D SARS-CoV-2 Prefusion Spike Protein (PDB 6VSB) — Carmine Liquid Glass Molecular Surface
 * - True Gaussian Molecular Surface (QuickSurf) generated from all 22,000 heavy atoms of PDB 6VSB
 * - Single-draw-call compact binary mesh (`assets/spike_6vsb_surface.bin`, 398 KB) for silky 60 FPS
 * - Rich Carmine Red (#960018 / #A80F27) optical Liquid Glass material + procedural Apple Studio HDR
 * - Ultra-minimalist interaction: gentle auto-orbit, scroll parallax, cursor parallax & free 360° drag
 */

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const canvas = document.getElementById('spike-stage');

function createStudioEnvironment(renderer, isDark) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  // Deep wine-charcoal studio backdrop inside PMREM preserves rich carmine glass depth even in Light Studio!
  envScene.background = new THREE.Color(isDark ? 0x0b0508 : 0x2b1219);

  // Overhead Apple Studio softbox (crisp white specular reflection across crown)
  const topBox = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 12),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
  );
  topBox.position.set(0, 9.5, 3.0);
  topBox.rotation.x = Math.PI / 2;
  envScene.add(topBox);

  // Right vertical specular light strip (sculpts liquid glass ridges)
  const rightStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(5.5, 18),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
  );
  rightStrip.position.set(10.5, 1.5, 1.5);
  rightStrip.rotation.y = -Math.PI / 2;
  envScene.add(rightStrip);

  // Left deep carmine-ruby fill panel (internal glass warmth without washing out to pink)
  const leftPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshBasicMaterial({ color: isDark ? 0xb51d36 : 0xc42840, side: THREE.DoubleSide })
  );
  leftPanel.position.set(-10.5, 2.0, 2.0);
  leftPanel.rotation.y = Math.PI / 2;
  envScene.add(leftPanel);

  // Backlight panel for luminous carmine rim separation
  const backPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(13, 11),
    new THREE.MeshBasicMaterial({ color: isDark ? 0xff98aa : 0xffb8c4, side: THREE.DoubleSide })
  );
  backPanel.position.set(-1.0, 2.0, -10.5);
  envScene.add(backPanel);

  // Deep studio floor bounce
  const floorPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.MeshBasicMaterial({ color: isDark ? 0x24070e : 0x45121d, side: THREE.DoubleSide })
  );
  floorPanel.position.set(0, -9.5, 0);
  floorPanel.rotation.x = -Math.PI / 2;
  envScene.add(floorPanel);

  const rt = pmrem.fromScene(envScene, 0.032);
  pmrem.dispose();
  return rt;
}

async function loadBinarySurface(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const buf = await res.arrayBuffer();
  const view = new DataView(buf);

  const nVerts = view.getUint32(0, true);
  const nIndices = view.getUint32(4, true);
  const posScale = view.getFloat32(8, true);

  let offset = 12;
  const posQ = new Int16Array(buf, offset, nVerts * 3);
  offset += nVerts * 3 * 2;
  const normQ = new Int8Array(buf, offset, nVerts * 3);
  offset += nVerts * 3;
  // Align / copy uint16 indices cleanly (Int8 count may be odd!)
  const idxBytes = new Uint8Array(buf, offset, nIndices * 2);
  const idxCopy = new Uint8Array(nIndices * 2);
  idxCopy.set(idxBytes);
  const indices = new Uint16Array(idxCopy.buffer);

  const positions = new Float32Array(nVerts * 3);
  const invPos = posScale / 32767.0;
  for (let i = 0; i < posQ.length; i++) positions[i] = posQ[i] * invPos;

  const normals = new Float32Array(nVerts * 3);
  const invNorm = 1.0 / 127.0;
  for (let i = 0; i < normQ.length; i++) normals[i] = normQ[i] * invNorm;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  return geo;
}

async function initSpike() {
  if (!canvas) return;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.set(0, 0.08, 12.6);

  // Sculpted Apple Studio lighting for rich carmine glass depth
  const hemiLight = new THREE.HemisphereLight(0xffe6eb, 0x3b0612, 0.50);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
  keyLight.position.set(6, 9, 9);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xffb4c4, 2.3);
  rimLight.position.set(-8, 4.5, -6);
  scene.add(rimLight);

  const subGlow = new THREE.PointLight(0xc20d2a, 3.0, 18);
  subGlow.position.set(1.5, -2.5, 5.2);
  scene.add(subGlow);

  let currentEnvRT = null;
  const applyEnv = (isDark) => {
    const nextRT = createStudioEnvironment(renderer, isDark);
    scene.environment = nextRT.texture;
    if (currentEnvRT) currentEnvRT.dispose();
    currentEnvRT = nextRT;

    renderer.toneMappingExposure = isDark ? 1.24 : 1.10;
    hemiLight.intensity = isDark ? 0.48 : 0.45;
    keyLight.intensity = isDark ? 2.7 : 2.35;
    rimLight.intensity = isDark ? 2.5 : 2.1;
  };

  let surfaceGeo;
  try {
    surfaceGeo = await loadBinarySurface('assets/spike_6vsb_surface.bin');
  } catch (err) {
    console.error('Failed to load PDB 6VSB molecular surface:', err);
    return;
  }

  // Deep Carmine Red (#960018) Liquid Glass Physical Material (1 draw call!)
  const carmineGlass = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#8f0018'), // Deep Carmine Red
    emissive: new THREE.Color('#280008'),
    emissiveIntensity: 0.28,
    metalness: 0.12,
    roughness: 0.08,
    ior: 1.55,
    reflectivity: 1.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    iridescence: 0.25,
    iridescenceIOR: 1.42,
    iridescenceThicknessRange: [180, 420],
    sheen: 0.72,
    sheenRoughness: 0.24,
    sheenColor: new THREE.Color('#d62442'),
    envMapIntensity: 1.9,
  });

  function syncMaterialTheme(isDark) {
    applyEnv(isDark);
    if (isDark) {
      carmineGlass.color.set('#9e0620');
      carmineGlass.emissive.set('#36020b');
      carmineGlass.emissiveIntensity = 0.36;
      carmineGlass.envMapIntensity = 2.15;
    } else {
      carmineGlass.color.set('#870016');
      carmineGlass.emissive.set('#220006');
      carmineGlass.emissiveIntensity = 0.24;
      carmineGlass.envMapIntensity = 1.80;
    }
  }

  const spikeRoot = new THREE.Group();
  const spikeMesh = new THREE.Mesh(surfaceGeo, carmineGlass);
  spikeRoot.add(spikeMesh);
  scene.add(spikeRoot);

  syncMaterialTheme(document.documentElement.dataset.theme === 'dark');
  window.addEventListener('wapsyed-theme-change', (ev) => {
    syncMaterialTheme(ev.detail && ev.detail.theme === 'dark');
  });

  // Ultra-minimalist interaction: auto-orbit, scroll parallax, cursor parallax, free 360° drag
  let isDragging = false;
  let lastX = 0;
  let lastY = 0;
  let velY = 0;
  let velX = 0;
  let userRotY = -0.35;
  let userRotX = 0.14;
  let pointerNX = 0;
  let pointerNY = 0;
  let scrollProgress = 0;

  const updateScroll = () => {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    scrollProgress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
  };
  updateScroll();
  window.addEventListener('scroll', updateScroll, { passive: true });

  canvas.addEventListener('pointerdown', (e) => {
    isDragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });

  window.addEventListener('pointermove', (e) => {
    pointerNX = (e.clientX / window.innerWidth) * 2 - 1;
    pointerNY = (e.clientY / window.innerHeight) * 2 - 1;
    if (!isDragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    velY = dx * 0.0065;
    velX = dy * 0.0045;
    userRotY += velY;
    userRotX = Math.max(-1.05, Math.min(1.05, userRotX + velX));
  }, { passive: true });

  const endDrag = () => { isDragging = false; };
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // Instant frame-0 framing
  const isMobileInit = window.innerWidth < 820;
  spikeRoot.position.set(isMobileInit ? 0 : 2.15, isMobileInit ? 0.55 : 0.02, 0);
  spikeRoot.scale.setScalar(isMobileInit ? 0.84 : 1.10);
  spikeRoot.rotation.set(userRotX, userRotY, 0);

  const clock = new THREE.Clock();
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    if (!isDragging) {
      velY *= 0.94;
      velX *= 0.94;
      userRotY += velY + (prefersReduced ? 0 : dt * 0.14);
      userRotX = Math.max(-1.05, Math.min(1.05, userRotX + velX));
    }

    const isMobile = window.innerWidth < 820;
    const targetX = isMobile
      ? 0.0
      : THREE.MathUtils.lerp(2.15, 0.12, Math.min(1, scrollProgress * 1.35));
    const targetY = THREE.MathUtils.lerp(isMobile ? 0.55 : 0.02, -0.32, scrollProgress) + Math.sin(t * 0.7) * 0.07;
    const targetScale = isMobile ? 0.84 : THREE.MathUtils.lerp(1.10, 1.00, scrollProgress);

    spikeRoot.position.x += (targetX - spikeRoot.position.x) * 0.06;
    spikeRoot.position.y += (targetY - spikeRoot.position.y) * 0.06;
    spikeRoot.scale.setScalar(spikeRoot.scale.x + (targetScale - spikeRoot.scale.x) * 0.06);

    const targetRotY = userRotY + scrollProgress * 1.15 + pointerNX * 0.16;
    const targetRotX = userRotX + scrollProgress * 0.24 + pointerNY * 0.10;
    spikeRoot.rotation.y += (targetRotY - spikeRoot.rotation.y) * 0.08;
    spikeRoot.rotation.x += (targetRotX - spikeRoot.rotation.x) * 0.08;

    renderer.render(scene, camera);
  }

  animate();
}

initSpike();
