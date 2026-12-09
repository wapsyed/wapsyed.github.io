/**
 * Interactive 3D SARS-CoV-2 Prefusion Spike Protein (PDB 6VSB)
 * Solid 100%-Filled Frosted Carbon Surface (rendered at 50% canvas opacity) + 4-Act Scroll Choreography
 * - High-resolution molecular surface (74k verts, 148k tris, 1.32 A voxel, 1.78 A Gaussian)
 *   computed from all 22,000 heavy atoms of RCSB PDB 6VSB with baked volumetric Ambient Occlusion
 * - Single draw call, 100% opaque solid Frosted Carbon material; overall canvas opacity = 0.50 in CSS
 * - 4-Act Scroll-Craft camera/pose choreography (Hero -> Featured -> Repositories -> Resolved Close)
 * - Live structural yaw telemetry & one-click smooth orientation reset (`#specimenReset`)
 */

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const canvas = document.getElementById('spike-stage');
const yawEl = document.getElementById('spikeYaw');
const resetBtn = document.getElementById('specimenReset');

function createStudioEnvironment(renderer, isDark) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(isDark ? 0x0b0d12 : 0x1e222b);

  const topBox = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 14),
    new THREE.MeshBasicMaterial({ color: isDark ? 0xededf0 : 0xf7f7f9, side: THREE.DoubleSide })
  );
  topBox.position.set(0, 9.8, 3.2);
  topBox.rotation.x = Math.PI / 2;
  envScene.add(topBox);

  const rightStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(6.5, 19),
    new THREE.MeshBasicMaterial({ color: isDark ? 0xe0e2e6 : 0xf0f1f4, side: THREE.DoubleSide })
  );
  rightStrip.position.set(10.6, 1.5, 1.8);
  rightStrip.rotation.y = -Math.PI / 2;
  envScene.add(rightStrip);

  const leftPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 15),
    new THREE.MeshBasicMaterial({ color: isDark ? 0x45474d : 0x565960, side: THREE.DoubleSide })
  );
  leftPanel.position.set(-10.5, 2.0, 2.0);
  leftPanel.rotation.y = Math.PI / 2;
  envScene.add(leftPanel);

  const backPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 12),
    new THREE.MeshBasicMaterial({ color: isDark ? 0xd6d8dc : 0xe8e9ed, side: THREE.DoubleSide })
  );
  backPanel.position.set(-0.8, 2.0, -10.5);
  envScene.add(backPanel);

  const floorPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.MeshBasicMaterial({ color: isDark ? 0x121316 : 0x222428, side: THREE.DoubleSide })
  );
  floorPanel.position.set(0, -9.5, 0);
  floorPanel.rotation.x = -Math.PI / 2;
  envScene.add(floorPanel);

  const rt = pmrem.fromScene(envScene, 0.05);
  pmrem.dispose();
  return rt;
}

async function loadBinarySurface(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const buf = await res.arrayBuffer();
  const view = new DataView(buf);

  const magic = view.getUint32(0, true);
  if (magic !== 0x32465353) {
    throw new Error('Unexpected molecular surface binary header');
  }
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
    const ao = aoQ[i] / 255.0;
    const shade = 0.14 + 0.86 * Math.pow(ao, 1.38);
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

// Piece-wise smoothstep helper for deliberate 4-act Scroll-Craft staging
function smoothBand(p, a, b) {
  const t = Math.min(1, Math.max(0, (p - a) / Math.max(0.0001, b - a)));
  return t * t * (3 - 2 * t);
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

  const hemiLight = new THREE.HemisphereLight(0xf2f3f5, 0x141518, 0.68);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffffff, 2.25);
  keyLight.position.set(6.5, 9.0, 9.5);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xe4e6eb, 2.45);
  rimLight.position.set(-8.5, 4.8, -6.5);
  scene.add(rimLight);

  const fillLight = new THREE.DirectionalLight(0x9a9ea6, 0.78);
  fillLight.position.set(-5.0, -4.0, 6.0);
  scene.add(fillLight);

  let currentEnvRT = null;
  const applyEnv = (isDark) => {
    const nextRT = createStudioEnvironment(renderer, isDark);
    scene.environment = nextRT.texture;
    if (currentEnvRT) currentEnvRT.dispose();
    currentEnvRT = nextRT;

    renderer.toneMappingExposure = isDark ? 1.24 : 1.10;
    hemiLight.intensity = isDark ? 0.64 : 0.72;
    keyLight.intensity = isDark ? 2.45 : 2.15;
    rimLight.intensity = isDark ? 2.75 : 2.15;
  };

  let surfaceGeo;
  try {
    surfaceGeo = await loadBinarySurface('assets/spike_6vsb_surface.bin?v=2');
  } catch (err) {
    console.error('Failed to load HD PDB 6VSB molecular surface:', err);
    return;
  }

  // 100% Solid/Opaque Frosted Carbon Surface (single draw call; global 50% opacity via CSS canvas)
  const carbonMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#23262c'),
    emissive: new THREE.Color('#060709'),
    emissiveIntensity: 0.14,
    vertexColors: true,
    metalness: 0.22,
    roughness: 0.52,
    ior: 1.48,
    reflectivity: 0.65,
    clearcoat: 0.12,
    clearcoatRoughness: 0.56,
    sheen: 0.90,
    sheenRoughness: 0.56,
    sheenColor: new THREE.Color('#d2d6de'),
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    side: THREE.FrontSide,
    envMapIntensity: 1.45,
  });

  function syncMaterialTheme(isDark) {
    applyEnv(isDark);
    if (isDark) {
      carbonMat.color.set('#30343d');
      carbonMat.emissive.set('#101217');
      carbonMat.emissiveIntensity = 0.24;
      carbonMat.sheenColor.set('#e2e5ec');
      carbonMat.envMapIntensity = 1.78;
    } else {
      carbonMat.color.set('#22252b');
      carbonMat.emissive.set('#060709');
      carbonMat.emissiveIntensity = 0.12;
      carbonMat.sheenColor.set('#d2d6de');
      carbonMat.envMapIntensity = 1.42;
    }
  }

  const spikeRoot = new THREE.Group();
  const spikeMesh = new THREE.Mesh(surfaceGeo, carbonMat);
  spikeRoot.add(spikeMesh);
  scene.add(spikeRoot);

  syncMaterialTheme(document.documentElement.dataset.theme === 'dark');
  window.addEventListener('wapsyed-theme-change', (ev) => {
    syncMaterialTheme(ev.detail && ev.detail.theme === 'dark');
  });

  // Interaction state
  let isDragging = false;
  let lastX = 0;
  let lastY = 0;
  let velY = 0;
  let velX = 0;
  const INIT_ROT_Y = -0.35;
  const INIT_ROT_X = 0.14;
  let userRotY = INIT_ROT_Y;
  let userRotX = INIT_ROT_X;
  let resetting = false;
  let pointerNX = 0;
  let pointerNY = 0;
  let scrollProgress = 0;
  let lastDisplayedDeg = -1;

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      velY = 0;
      velX = 0;
      resetting = true;
    });
  }

  const updateScroll = () => {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    scrollProgress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
  };
  updateScroll();
  window.addEventListener('scroll', updateScroll, { passive: true });

  canvas.addEventListener('pointerdown', (e) => {
    isDragging = true;
    resetting = false;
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

  const isMobileInit = window.innerWidth <= 820;
  spikeRoot.position.set(isMobileInit ? 0 : 2.15, isMobileInit ? 1.38 : 0.02, 0);
  spikeRoot.scale.setScalar(isMobileInit ? 0.56 : 1.10);
  spikeRoot.rotation.set(userRotX, userRotY, 0);

  const clock = new THREE.Clock();
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let pageVisible = !document.hidden;
  document.addEventListener('visibilitychange', () => {
    pageVisible = !document.hidden;
    if (pageVisible) clock.getDelta();
  });

  function animate() {
    requestAnimationFrame(animate);
    if (!pageVisible) return;

    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    if (resetting) {
      userRotY += (INIT_ROT_Y - userRotY) * 0.12;
      userRotX += (INIT_ROT_X - userRotX) * 0.12;
      if (Math.abs(userRotY - INIT_ROT_Y) < 0.004 && Math.abs(userRotX - INIT_ROT_X) < 0.004) {
        userRotY = INIT_ROT_Y;
        userRotX = INIT_ROT_X;
        resetting = false;
      }
    } else if (!isDragging) {
      velY *= 0.94;
      velX *= 0.94;
      userRotY += velY + (prefersReduced ? 0 : dt * 0.11);
      userRotX = Math.max(-1.05, Math.min(1.05, userRotX + velX));
    }

    const isMobile = window.innerWidth <= 820;

    // 4-Act Scroll-Craft Choreography (distinct spatial beat per section)
    // Act 1 (0.00-0.25): Hero right-hand counterbalance
    // Act 2 (0.25-0.55): Featured showcase gentle sculptural sweep & slight close-in
    // Act 3 (0.55-0.85): Repository working surface — recedes calmly for scanability
    // Act 4 (0.85-1.00): Closing monograph — resolves cleanly at center-right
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
    const targetRotY = userRotY + scrollYaw + pointerNX * 0.14 * pInfluence;
    const targetRotX = userRotX + scrollPitch + pointerNY * 0.08 * pInfluence;
    spikeRoot.rotation.y += (targetRotY - spikeRoot.rotation.y) * 0.08;
    spikeRoot.rotation.x += (targetRotX - spikeRoot.rotation.x) * 0.08;

    // Update live structural yaw readout (only on integer degree change, zero DOM thrash)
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
