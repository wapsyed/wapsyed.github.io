/**
 * 3D SARS-CoV-2 Spike Protein (PDB 6VSB, 148k tris) — Multi-Style Material Switcher
 * Always 100% solid/filled internally (single draw call) + 50% canvas opacity via CSS,
 * adapting finish & studio lighting cleanly to each of the 4 editorial aesthetic worlds:
 *   1. liquid-glass    : Neutral Frosted Carbon
 *   2. swiss-editorial : Archival Graphite Print Matte
 *   3. studio-ceramic  : Warm Limestone / Porcelain Bisque Matte
 *   4. editorial-noir  : Volcanic Obsidian Gallery Sculpture
 */

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const canvas = document.getElementById('spike-stage');
const yawEl = document.getElementById('spikeYaw');
const resetBtn = document.getElementById('specimenReset');

const STYLE_MATERIALS = {
  'liquid-glass': {
    envBg: 0x1e222b, top: 0xf7f7f9, right: 0xf0f1f4, left: 0x565960, back: 0xe8e9ed, floor: 0x222428,
    exposure: 1.10, hemiSky: 0xf2f3f5, hemiGnd: 0x141518, hemiInt: 0.72, keyInt: 2.15, rimCol: 0xe4e6eb, rimInt: 2.15,
    color: '#22252b', emissive: '#060709', emissiveInt: 0.12, metalness: 0.22, roughness: 0.52,
    clearcoat: 0.12, sheen: 0.90, sheenColor: '#d2d6de', envInt: 1.42,
  },
  'swiss-editorial': {
    envBg: 0x282622, top: 0xfaf7f0, right: 0xf0ebe0, left: 0x5d584e, back: 0xe9e4d8, floor: 0x2a2722,
    exposure: 1.06, hemiSky: 0xf6f2e8, hemiGnd: 0x1e1d1a, hemiInt: 0.76, keyInt: 2.05, rimCol: 0xebe6d9, rimInt: 1.85,
    color: '#26282b', emissive: '#080808', emissiveInt: 0.08, metalness: 0.06, roughness: 0.70,
    clearcoat: 0.04, sheen: 0.55, sheenColor: '#d9d4c7', envInt: 1.15,
  },
  'studio-ceramic': {
    envBg: 0x3b332b, top: 0xfffaf2, right: 0xf5ece0, left: 0x998b7c, back: 0xf2e7d8, floor: 0x453b31,
    exposure: 1.12, hemiSky: 0xfff8ee, hemiGnd: 0x3b3128, hemiInt: 0.90, keyInt: 2.05, rimCol: 0xf7e8d6, rimInt: 1.75,
    color: '#8f8173', emissive: '#1f1914', emissiveInt: 0.08, metalness: 0.03, roughness: 0.76,
    clearcoat: 0.04, sheen: 0.65, sheenColor: '#f2e8dc', envInt: 1.18,
  },
  'editorial-noir': {
    envBg: 0x070709, top: 0xe6e5e0, right: 0xd8d6d0, left: 0x2b2b30, back: 0xd9d7d0, floor: 0x0e0e12,
    exposure: 1.24, hemiSky: 0xe8e7e2, hemiGnd: 0x0b0b0e, hemiInt: 0.54, keyInt: 2.55, rimCol: 0xf0ede6, rimInt: 3.10,
    color: '#2b2c32', emissive: '#0c0c0f', emissiveInt: 0.20, metalness: 0.34, roughness: 0.46,
    clearcoat: 0.16, sheen: 0.92, sheenColor: '#e3e1db', envInt: 1.88,
  },
};

function createStudioEnvironment(renderer, cfg) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(cfg.envBg);

  const addPanel = (w, h, col, pos, rot) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })
    );
    m.position.set(...pos);
    if (rot) m.rotation.set(...rot);
    envScene.add(m);
  };
  addPanel(20, 14, cfg.top, [0, 9.8, 3.2], [Math.PI / 2, 0, 0]);
  addPanel(6.5, 19, cfg.right, [10.6, 1.5, 1.8], [0, -Math.PI / 2, 0]);
  addPanel(14, 15, cfg.left, [-10.5, 2.0, 2.0], [0, Math.PI / 2, 0]);
  addPanel(14, 12, cfg.back, [-0.8, 2.0, -10.5], null);
  addPanel(24, 24, cfg.floor, [0, -9.5, 0], [-Math.PI / 2, 0, 0]);

  const rt = pmrem.fromScene(envScene, 0.05);
  pmrem.dispose();
  return rt;
}

async function loadBinarySurface(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const buf = await res.arrayBuffer();
  const view = new DataView(buf);
  const nVerts = view.getUint32(4, true);
  const nIndices = view.getUint32(8, true);
  const posScale = view.getFloat32(12, true);

  let offset = 16;
  const posQ = new Int16Array(buf, offset, nVerts * 3);
  offset += nVerts * 3 * 2;
  const normQ = new Int8Array(buf, offset, nVerts * 3);
  offset += nVerts * 3;
  const aoQ = new Uint8Array(buf, offset, nVerts);
  offset += nVerts;

  const useU32 = nVerts >= 65535;
  const idxByteLen = nIndices * (useU32 ? 4 : 2);
  const idxCopy = new Uint8Array(idxByteLen);
  idxCopy.set(new Uint8Array(buf, offset, idxByteLen));
  const indices = useU32 ? new Uint32Array(idxCopy.buffer) : new Uint16Array(idxCopy.buffer);

  const positions = new Float32Array(nVerts * 3);
  const invPos = posScale / 32767.0;
  for (let i = 0; i < posQ.length; i++) positions[i] = posQ[i] * invPos;

  const normals = new Float32Array(nVerts * 3);
  const invNorm = 1.0 / 127.0;
  for (let i = 0; i < normQ.length; i++) normals[i] = normQ[i] * invNorm;

  const colors = new Float32Array(nVerts * 3);
  for (let i = 0; i < nVerts; i++) {
    const shade = 0.14 + 0.86 * Math.pow(aoQ[i] / 255.0, 1.38);
    colors[i * 3 + 0] = shade;
    colors[i * 3 + 1] = shade;
    colors[i * 3 + 2] = shade;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  return geo;
}

function smoothBand(p, a, b) {
  const t = Math.min(1, Math.max(0, (p - a) / Math.max(0.0001, b - a)));
  return t * t * (3 - 2 * t);
}

async function initSpike() {
  if (!canvas) return;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.set(0, 0.08, 12.6);

  const hemiLight = new THREE.HemisphereLight(0xf2f3f5, 0x141518, 0.72);
  scene.add(hemiLight);
  const keyLight = new THREE.DirectionalLight(0xffffff, 2.15);
  keyLight.position.set(6.5, 9.0, 9.5);
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0xe4e6eb, 2.15);
  rimLight.position.set(-8.5, 4.8, -6.5);
  scene.add(rimLight);
  const fillLight = new THREE.DirectionalLight(0x9a9ea6, 0.72);
  fillLight.position.set(-5.0, -4.0, 6.0);
  scene.add(fillLight);

  let surfaceGeo;
  try {
    surfaceGeo = await loadBinarySurface('assets/spike_6vsb_surface.bin?v=2');
  } catch (err) {
    console.error('Failed to load HD PDB 6VSB surface:', err);
    return;
  }

  const spikeMat = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    side: THREE.FrontSide,
    ior: 1.48,
    reflectivity: 0.65,
    clearcoatRoughness: 0.56,
    sheenRoughness: 0.56,
  });

  const envCache = {};
  function applyStyleMaterial(styleName) {
    const cfg = STYLE_MATERIALS[styleName] || STYLE_MATERIALS['liquid-glass'];
    if (!envCache[styleName]) envCache[styleName] = createStudioEnvironment(renderer, cfg);
    scene.environment = envCache[styleName].texture;
    renderer.toneMappingExposure = cfg.exposure;
    hemiLight.color.setHex(cfg.hemiSky);
    hemiLight.groundColor.setHex(cfg.hemiGnd);
    hemiLight.intensity = cfg.hemiInt;
    keyLight.intensity = cfg.keyInt;
    rimLight.color.setHex(cfg.rimCol);
    rimLight.intensity = cfg.rimInt;

    spikeMat.color.set(cfg.color);
    spikeMat.emissive.set(cfg.emissive);
    spikeMat.emissiveIntensity = cfg.emissiveInt;
    spikeMat.metalness = cfg.metalness;
    spikeMat.roughness = cfg.roughness;
    spikeMat.clearcoat = cfg.clearcoat;
    spikeMat.sheen = cfg.sheen;
    spikeMat.sheenColor.set(cfg.sheenColor);
    spikeMat.envMapIntensity = cfg.envInt;
  }

  const spikeRoot = new THREE.Group();
  spikeRoot.add(new THREE.Mesh(surfaceGeo, spikeMat));
  scene.add(spikeRoot);

  applyStyleMaterial(document.documentElement.dataset.style || 'liquid-glass');
  window.addEventListener('wapsyed-style-change', (ev) => {
    applyStyleMaterial(ev.detail && ev.detail.style);
  });

  let isDragging = false, lastX = 0, lastY = 0, velY = 0, velX = 0;
  const INIT_ROT_Y = -0.35, INIT_ROT_X = 0.14;
  let userRotY = INIT_ROT_Y, userRotX = INIT_ROT_X, resetting = false;
  let pointerNX = 0, pointerNY = 0, scrollProgress = 0, lastDisplayedDeg = -1;

  if (resetBtn) resetBtn.addEventListener('click', () => { velY = 0; velX = 0; resetting = true; });
  const updateScroll = () => {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    scrollProgress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
  };
  updateScroll();
  window.addEventListener('scroll', updateScroll, { passive: true });

  canvas.addEventListener('pointerdown', (e) => { isDragging = true; resetting = false; lastX = e.clientX; lastY = e.clientY; canvas.setPointerCapture(e.pointerId); });
  window.addEventListener('pointermove', (e) => {
    pointerNX = (e.clientX / window.innerWidth) * 2 - 1;
    pointerNY = (e.clientY / window.innerHeight) * 2 - 1;
    if (!isDragging) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    velY = dx * 0.0065; velX = dy * 0.0045;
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

  const isMobileInit = window.innerWidth <= 820;
  spikeRoot.position.set(isMobileInit ? 0 : 2.15, isMobileInit ? 1.38 : 0.02, 0);
  spikeRoot.scale.setScalar(isMobileInit ? 0.56 : 1.10);
  spikeRoot.rotation.set(userRotX, userRotY, 0);

  const clock = new THREE.Clock();
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let pageVisible = !document.hidden;
  document.addEventListener('visibilitychange', () => { pageVisible = !document.hidden; if (pageVisible) clock.getDelta(); });

  function animate() {
    requestAnimationFrame(animate);
    if (!pageVisible) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    if (resetting) {
      userRotY += (INIT_ROT_Y - userRotY) * 0.12;
      userRotX += (INIT_ROT_X - userRotX) * 0.12;
      if (Math.abs(userRotY - INIT_ROT_Y) < 0.004 && Math.abs(userRotX - INIT_ROT_X) < 0.004) {
        userRotY = INIT_ROT_Y; userRotX = INIT_ROT_X; resetting = false;
      }
    } else if (!isDragging) {
      velY *= 0.94; velX *= 0.94;
      userRotY += velY + (prefersReduced ? 0 : dt * 0.11);
      userRotX = Math.max(-1.05, Math.min(1.05, userRotX + velX));
    }

    const isMobile = window.innerWidth <= 820;
    const bFeat = smoothBand(scrollProgress, 0.06, 0.34);
    const bRepo = smoothBand(scrollProgress, 0.38, 0.72);
    const bClose = smoothBand(scrollProgress, 0.78, 1.00);

    let targetX, targetY, targetScale;
    if (isMobile) {
      targetX = 0.0;
      targetY = THREE.MathUtils.lerp(1.38, 0.08, bFeat) + (prefersReduced ? 0 : Math.sin(t * 0.65) * 0.04);
      targetScale = THREE.MathUtils.lerp(0.56, 0.50, bRepo);
    } else {
      targetX = 2.15 - bFeat * 1.45 - bRepo * 0.75 + bClose * 1.15;
      targetY = 0.02 - bFeat * 0.14 - bRepo * 0.14 + bClose * 0.22 + (prefersReduced ? 0 : Math.sin(t * 0.65) * 0.055);
      targetScale = 1.10 + bFeat * 0.06 - bRepo * 0.18 + bClose * 0.06;
    }

    const scrollYaw = bFeat * 0.85 + bRepo * 0.75 + bClose * 0.45;
    const scrollPitch = bFeat * 0.16 - bRepo * 0.08 + bClose * 0.06;
    spikeRoot.position.x += (targetX - spikeRoot.position.x) * 0.065;
    spikeRoot.position.y += (targetY - spikeRoot.position.y) * 0.065;
    spikeRoot.scale.setScalar(spikeRoot.scale.x + (targetScale - spikeRoot.scale.x) * 0.065);

    const pInfluence = prefersReduced ? 0 : 1;
    spikeRoot.rotation.y += (userRotY + scrollYaw + pointerNX * 0.14 * pInfluence - spikeRoot.rotation.y) * 0.08;
    spikeRoot.rotation.x += (userRotX + scrollPitch + pointerNY * 0.08 * pInfluence - spikeRoot.rotation.x) * 0.08;

    if (yawEl && !isMobile) {
      const deg = ((Math.round((spikeRoot.rotation.y * 180) / Math.PI) % 360) + 360) % 360;
      if (deg !== lastDisplayedDeg) {
        lastDisplayedDeg = deg;
        yawEl.textContent = `YAW ${String(deg).padStart(3, '0')}°`;
      }
    }
    renderer.render(scene, camera);
  }
  animate();
}
initSpike();
