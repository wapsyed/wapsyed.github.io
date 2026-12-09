/**
 * Interactive 3D SARS-CoV-2 Prefusion Spike Protein (PDB 6VSB) in Apple Liquid Glass
 * - Real 3-chain trimer C-alpha backbone + RBD-up conformation from RCSB PDB 6VSB
 * - Merged geometry (only 4 WebGL draw calls total for silky 60 FPS on desktop & mobile!)
 * - Physical optical glass materials (clearcoat, iridescence, Fresnel rim, HDR studio PMREM)
 * - Ultra-minimalist interaction: gentle auto-orbit, scroll parallax, cursor sheen & free drag
 */

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const canvas = document.getElementById('spike-stage');

/** Lightweight BufferGeometry merger (zero extra CDN imports) */
function mergeBufferGeometries(geos) {
  let totalVerts = 0;
  let totalIdx = 0;
  for (const g of geos) {
    totalVerts += g.attributes.position.count;
    totalIdx += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const idx = new Uint32Array(totalIdx);

  let vOff = 0;
  let iOff = 0;
  for (const g of geos) {
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    pos.set(p, vOff * 3);
    norm.set(n, vOff * 3);
    if (g.index) {
      const gi = g.index.array;
      for (let k = 0; k < gi.length; k++) idx[iOff + k] = gi[k] + vOff;
      iOff += gi.length;
    } else {
      const c = g.attributes.position.count;
      for (let k = 0; k < c; k++) idx[iOff + k] = vOff + k;
      iOff += c;
    }
    vOff += g.attributes.position.count;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  merged.setIndex(new THREE.BufferAttribute(idx, 1));
  return merged;
}

function createStudioEnvironment(renderer, isDark) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(isDark ? 0x0a0f1c : 0xeaf0f8);

  // Overhead Apple Studio softbox
  const topBox = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 14),
    new THREE.MeshBasicMaterial({ color: isDark ? 0xeaf2ff : 0xffffff, side: THREE.DoubleSide })
  );
  topBox.position.set(0, 9.5, 2.5);
  topBox.rotation.x = Math.PI / 2;
  envScene.add(topBox);

  // Cool sky-blue studio rim light (left)
  const leftPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshBasicMaterial({ color: isDark ? 0x5aaeff : 0xc2e2ff, side: THREE.DoubleSide })
  );
  leftPanel.position.set(-10, 2, 2);
  leftPanel.rotation.y = Math.PI / 2;
  envScene.add(leftPanel);

  // High-contrast vertical specular strip (right — creates crisp Liquid Glass edges!)
  const rightStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(6.5, 18),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
  );
  rightStrip.position.set(10, 1.5, -1.5);
  rightStrip.rotation.y = -Math.PI / 2;
  envScene.add(rightStrip);

  // Subtle ruby/rose warm bounce behind to harmonize with RBD-up
  const backAccent = new THREE.Mesh(
    new THREE.PlaneGeometry(11, 9),
    new THREE.MeshBasicMaterial({ color: isDark ? 0x8c2334 : 0xf7dde1, side: THREE.DoubleSide })
  );
  backAccent.position.set(2.5, -3.5, -9.5);
  envScene.add(backAccent);

  // Soft studio floor reflection
  const floorPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.MeshBasicMaterial({ color: isDark ? 0x162238 : 0xd3dfee, side: THREE.DoubleSide })
  );
  floorPanel.position.set(0, -9, 0);
  floorPanel.rotation.x = -Math.PI / 2;
  envScene.add(floorPanel);

  const rt = pmrem.fromScene(envScene, 0.032);
  pmrem.dispose();
  return rt;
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
  renderer.toneMappingExposure = 1.15;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.set(0, 0.08, 12.8);

  // Crisp studio three-point lighting
  const hemiLight = new THREE.HemisphereLight(0xffffff, 0xc2d5ec, 1.25);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
  keyLight.position.set(6, 9, 9);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x88ccff, 2.2);
  rimLight.position.set(-8, 4.5, -6);
  scene.add(rimLight);

  const rbdAccentLight = new THREE.PointLight(0xe03a48, 3.0, 18);
  rbdAccentLight.position.set(3.2, 4.0, 4.8);
  scene.add(rbdAccentLight);

  let currentEnvRT = null;
  const applyEnv = (isDark) => {
    const nextRT = createStudioEnvironment(renderer, isDark);
    scene.environment = nextRT.texture;
    if (currentEnvRT) currentEnvRT.dispose();
    currentEnvRT = nextRT;

    renderer.toneMappingExposure = isDark ? 1.32 : 1.10;
    hemiLight.intensity = isDark ? 0.70 : 1.25;
    keyLight.intensity = isDark ? 2.7 : 2.15;
    rimLight.intensity = isDark ? 2.6 : 1.65;
  };

  // Load real PDB 6VSB trimer coordinates (49 KB local JSON)
  let data;
  try {
    const res = await fetch('assets/spike_6vsb.json');
    data = await res.json();
  } catch (err) {
    console.error('Failed to load PDB 6VSB coordinates:', err);
    return;
  }

  const spikeRoot = new THREE.Group();
  scene.add(spikeRoot);

  // Artifact-free Apple Liquid Glass Materials:
  // Solid polished-crystal backbone tubes (zero depth-sorting seams) enveloped by a blown-glass optical veil
  const materials = {
    // Protomers B & C: frosted pearl-crystal optical glass
    glassClear: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#dce8f6'),
      metalness: 0.08,
      roughness: 0.14,
      ior: 1.52,
      reflectivity: 1.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      iridescence: 0.72,
      iridescenceIOR: 1.36,
      iridescenceThicknessRange: [180, 480],
      sheen: 0.65,
      sheenRoughness: 0.25,
      sheenColor: new THREE.Color('#ffffff'),
      envMapIntensity: 1.85,
    }),
    // Protomer A (active chain): cool sapphire-ice crystal glass
    glassBlue: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#8ac4f4'),
      metalness: 0.10,
      roughness: 0.12,
      ior: 1.54,
      reflectivity: 1.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      iridescence: 0.78,
      iridescenceIOR: 1.38,
      iridescenceThicknessRange: [160, 440],
      sheen: 0.7,
      sheenRoughness: 0.22,
      sheenColor: new THREE.Color('#e4f4ff'),
      envMapIntensity: 2.05,
    }),
    // Active RBD-up domain (Chain A, res 319-541): ruby-crimson liquid glass highlight
    glassCrimson: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#d42d3a'),
      metalness: 0.10,
      roughness: 0.10,
      ior: 1.55,
      reflectivity: 1.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      iridescence: 0.80,
      iridescenceIOR: 1.42,
      iridescenceThicknessRange: [200, 520],
      sheen: 0.75,
      sheenRoughness: 0.20,
      sheenColor: new THREE.Color('#ffd9de'),
      envMapIntensity: 2.2,
    }),
    // Smooth blown-glass molecular volume veil (gives luminous translucent liquid-glass halo!)
    glassShell: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#f0f7ff'),
      metalness: 0.02,
      roughness: 0.08,
      ior: 1.45,
      reflectivity: 1.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      iridescence: 0.62,
      iridescenceIOR: 1.33,
      envMapIntensity: 1.75,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    }),
  };

  function syncMaterialTheme(isDark) {
    applyEnv(isDark);
    if (isDark) {
      materials.glassClear.color.set('#a8c2e0');
      materials.glassClear.envMapIntensity = 2.35;
      materials.glassBlue.color.set('#56aefb');
      materials.glassBlue.envMapIntensity = 2.5;
      materials.glassCrimson.color.set('#eb3f4c');
      materials.glassCrimson.envMapIntensity = 2.6;
      materials.glassShell.color.set('#b4d6fa');
      materials.glassShell.opacity = 0.08;
    } else {
      materials.glassClear.color.set('#d5e3f3');
      materials.glassClear.envMapIntensity = 1.75;
      materials.glassBlue.color.set('#78bcf2');
      materials.glassBlue.envMapIntensity = 1.95;
      materials.glassCrimson.color.set('#cf2835');
      materials.glassCrimson.envMapIntensity = 2.1;
      materials.glassShell.color.set('#eef6ff');
      materials.glassShell.opacity = 0.19;
    }
  }

  // Group TubeGeometries by material and merge into just 3 ultra-fast draw calls
  const buckets = { clear: [], blue: [], crimson: [] };
  for (const ch of ['A', 'B', 'C']) {
    const segs = data.chains[ch] || [];
    for (const seg of segs) {
      if (seg.length < 4) continue;

      const runs = [];
      let cur = [seg[0]];
      let curIsRbdA = (ch === 'A' && seg[0][3] === 2);

      for (let i = 1; i < seg.length; i++) {
        const isRbdA = (ch === 'A' && seg[i][3] === 2);
        if (isRbdA !== curIsRbdA) {
          cur.push(seg[i]);
          if (cur.length >= 3) runs.push({ pts: cur, rbdA: curIsRbdA });
          cur = [seg[i - 1], seg[i]];
          curIsRbdA = isRbdA;
        } else {
          cur.push(seg[i]);
        }
      }
      if (cur.length >= 3) runs.push({ pts: cur, rbdA: curIsRbdA });

      for (const run of runs) {
        const vectors = run.pts.map(p => new THREE.Vector3(p[0], p[1], p[2]));
        const curve = new THREE.CatmullRomCurve3(vectors, false, 'catmullrom', 0.45);
        const tubularSegs = Math.max(10, Math.min(120, run.pts.length * 2));
        const radius = run.rbdA ? 0.088 : (ch === 'A' ? 0.074 : 0.066);
        const geo = new THREE.TubeGeometry(curve, tubularSegs, radius, 10, false);
        if (run.rbdA) buckets.crimson.push(geo);
        else if (ch === 'A') buckets.blue.push(geo);
        else buckets.clear.push(geo);
      }
    }
  }

  if (buckets.clear.length) spikeRoot.add(new THREE.Mesh(mergeBufferGeometries(buckets.clear), materials.glassClear));
  if (buckets.blue.length) spikeRoot.add(new THREE.Mesh(mergeBufferGeometries(buckets.blue), materials.glassBlue));
  if (buckets.crimson.length) spikeRoot.add(new THREE.Mesh(mergeBufferGeometries(buckets.crimson), materials.glassCrimson));

  // Smooth blown-glass organic molecular envelope (1 InstancedMesh draw call)
  const nodes = data.nodes || [];
  if (nodes.length > 0) {
    const sphereGeo = new THREE.SphereGeometry(0.26, 14, 10);
    const inst = new THREE.InstancedMesh(sphereGeo, materials.glassShell, nodes.length);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < nodes.length; i++) {
      const [x, y, z, chIdx, dom] = nodes[i];
      dummy.position.set(x, y, z);
      dummy.scale.setScalar(dom === 2 ? 1.10 : (dom === 0 ? 0.88 : 0.98));
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    spikeRoot.add(inst);
  }

  // Initial theme sync + react to Light/Dark toggle
  syncMaterialTheme(document.documentElement.dataset.theme === 'dark');
  window.addEventListener('wapsyed-theme-change', (ev) => {
    syncMaterialTheme(ev.detail && ev.detail.theme === 'dark');
  });

  // Natural ultra-minimal interaction: auto-orbit, scroll parallax, cursor parallax, free drag with inertia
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

  // Set initial framing immediately on frame 0 so there is zero pop-in
  const isMobileInit = window.innerWidth < 820;
  spikeRoot.position.set(isMobileInit ? 0 : 2.18, isMobileInit ? 0.55 : 0.02, 0);
  spikeRoot.scale.setScalar(isMobileInit ? 0.84 : 1.12);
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
      : THREE.MathUtils.lerp(2.18, 0.15, Math.min(1, scrollProgress * 1.35));
    const targetY = THREE.MathUtils.lerp(isMobile ? 0.55 : 0.02, -0.32, scrollProgress) + Math.sin(t * 0.7) * 0.07;
    const targetScale = isMobile ? 0.84 : THREE.MathUtils.lerp(1.12, 1.02, scrollProgress);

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
