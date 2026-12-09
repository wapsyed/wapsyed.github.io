/**
 * Interactive 3D SARS-CoV-2 Prefusion Spike Protein (PDB 6VSB)
 * High-Detail Frosted Carbon Translucent Molecular Surface
 * - High-resolution molecular surface (~74k verts, ~148k tris, 1.32 A voxel, 1.78 A Gaussian)
 *   computed from all 22,000 heavy atoms of RCSB PDB 6VSB with baked volumetric Ambient Occlusion
 * - Two-pass translucent Frosted Carbon material (inner back-face depth + matte satin outer shell
 *   with Fresnel frosted-glass sheen & volumetric crevice darkening)
 * - Ultra-minimalist interaction: gentle auto-orbit, scroll parallax, cursor parallax & free 360° drag
 */

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const canvas = document.getElementById('spike-stage');

function createStudioEnvironment(renderer, isDark) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  // Architectural neutral-carbon studio environment for smoked frosted graphite depth
  envScene.background = new THREE.Color(isDark ? 0x0b0d12 : 0x1e222b);

  // Soft overhead studio diffuser (neutral crisp white to sculpt matte frosted carbon)
  const topBox = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 14),
    new THREE.MeshBasicMaterial({ color: isDark ? 0xededf0 : 0xf7f7f9, side: THREE.DoubleSide })
  );
  topBox.position.set(0, 9.8, 3.2);
  topBox.rotation.x = Math.PI / 2;
  envScene.add(topBox);

  // Right neutral-silver vertical softbox (crisp frosted rim along trimer ridges)
  const rightStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(6.5, 19),
    new THREE.MeshBasicMaterial({ color: isDark ? 0xe0e2e6 : 0xf0f1f4, side: THREE.DoubleSide })
  );
  rightStrip.position.set(10.6, 1.5, 1.8);
  rightStrip.rotation.y = -Math.PI / 2;
  envScene.add(rightStrip);

  // Left neutral graphite architectural fill panel
  const leftPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 15),
    new THREE.MeshBasicMaterial({ color: isDark ? 0x45474d : 0x565960, side: THREE.DoubleSide })
  );
  leftPanel.position.set(-10.5, 2.0, 2.0);
  leftPanel.rotation.y = Math.PI / 2;
  envScene.add(leftPanel);

  // Backlight diffuser for translucent frosted-carbon edge glow
  const backPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 12),
    new THREE.MeshBasicMaterial({ color: isDark ? 0xd6d8dc : 0xe8e9ed, side: THREE.DoubleSide })
  );
  backPanel.position.set(-0.8, 2.0, -10.5);
  envScene.add(backPanel);

  // Subtle dark carbon floor bounce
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

  // Map volumetric Ambient Occlusion into pure neutral carbon shading per vertex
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

  // Neutral studio lighting tuned for pure translucent frosted carbon & high-relief crevices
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

  // Pass 1: Translucent smoked-carbon inner back-face (reveals internal volumetric structure)
  const carbonInnerMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#181a1e'),
    vertexColors: true,
    metalness: 0.08,
    roughness: 0.70,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    side: THREE.BackSide,
    envMapIntensity: 0.85,
  });

  // Pass 2: Translucent Frosted Carbon outer shell (matte frosted roughness + neutral silver Fresnel)
  const carbonOuterMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#1d1f24'),
    emissive: new THREE.Color('#07080a'),
    emissiveIntensity: 0.14,
    vertexColors: true,
    metalness: 0.20,
    roughness: 0.52,
    ior: 1.46,
    reflectivity: 0.62,
    clearcoat: 0.12,
    clearcoatRoughness: 0.58,
    sheen: 0.96,
    sheenRoughness: 0.56,
    sheenColor: new THREE.Color('#d2d5dc'),
    transparent: true,
    opacity: 0.64,
    depthWrite: true,
    side: THREE.FrontSide,
    envMapIntensity: 1.45,
  });

  function syncMaterialTheme(isDark) {
    applyEnv(isDark);
    if (isDark) {
      carbonInnerMat.color.set('#26282e');
      carbonInnerMat.opacity = 0.30;
      carbonOuterMat.color.set('#2c2f36');
      carbonOuterMat.emissive.set('#101114');
      carbonOuterMat.emissiveIntensity = 0.22;
      carbonOuterMat.sheenColor.set('#e2e4e9');
      carbonOuterMat.opacity = 0.68;
      carbonOuterMat.envMapIntensity = 1.78;
    } else {
      carbonInnerMat.color.set('#17191d');
      carbonInnerMat.opacity = 0.25;
      carbonOuterMat.color.set('#1d1f24');
      carbonOuterMat.emissive.set('#060708');
      carbonOuterMat.emissiveIntensity = 0.12;
      carbonOuterMat.sheenColor.set('#d2d5dc');
      carbonOuterMat.opacity = 0.64;
      carbonOuterMat.envMapIntensity = 1.42;
    }
  }

  const spikeRoot = new THREE.Group();
  const innerMesh = new THREE.Mesh(surfaceGeo, carbonInnerMat);
  innerMesh.renderOrder = 1;
  const outerMesh = new THREE.Mesh(surfaceGeo, carbonOuterMat);
  outerMesh.renderOrder = 2;
  spikeRoot.add(innerMesh, outerMesh);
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

  // Instant frame-0 framing (desktop preserved; mobile frames Spike cleanly between navbar & Hero card)
  const isMobileInit = window.innerWidth <= 820;
  spikeRoot.position.set(isMobileInit ? 0 : 2.15, isMobileInit ? 1.38 : 0.02, 0);
  spikeRoot.scale.setScalar(isMobileInit ? 0.56 : 1.10);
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

    const isMobile = window.innerWidth <= 820;
    const targetX = isMobile
      ? 0.0
      : THREE.MathUtils.lerp(2.15, 0.12, Math.min(1, scrollProgress * 1.35));
    const targetY = isMobile
      ? THREE.MathUtils.lerp(1.38, 0.08, Math.min(1, scrollProgress * 1.6)) + Math.sin(t * 0.7) * 0.05
      : THREE.MathUtils.lerp(0.02, -0.32, scrollProgress) + Math.sin(t * 0.7) * 0.07;
    const targetScale = isMobile
      ? THREE.MathUtils.lerp(0.56, 0.52, scrollProgress)
      : THREE.MathUtils.lerp(1.10, 1.00, scrollProgress);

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
