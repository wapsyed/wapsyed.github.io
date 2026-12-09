/**
 * Ambient Auto-Rotating 3D SARS-CoV-2 Prefusion Spike Protein (PDB 6VSB)
 * David Goodsell Illustrative Molecular Style (RCSB PDB / Molecule of the Month)
 * - Outer Molecular Surface: gray90 (#E5E5E5) at 80% transparency (opacity = 0.20)
 *   with single-shell depth-prepass + delicate outer Goodsell silhouette ink contour
 * - Inner Secondary-Structure Cartoon: gray60 (#999999) alpha-helices, beta-strands
 *   with arrowheads & coil tubes in flat-matte Goodsell shading + fine ink outlines + depth cueing
 * - Non-interactive ambient sculpture: continuous calm rotation + subtle 4-act scroll framing
 * - Adapts seamlessly between Editorial Noir Light (default) and Editorial Noir Dark
 */

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const canvas = document.getElementById('spike-stage');

async function loadSSF2(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const buf = await res.arrayBuffer();
  const view = new DataView(buf);
  const nVerts = view.getUint32(4, true);
  const nIndices = view.getUint32(8, true);
  const posScale = view.getFloat32(12, true);

  let offset = 16;
  const posQ = new Int16Array(buf, offset, nVerts * 3); offset += nVerts * 3 * 2;
  const normQ = new Int8Array(buf, offset, nVerts * 3); offset += nVerts * 3;
  const aoQ = new Uint8Array(buf, offset, nVerts); offset += nVerts;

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

  const ao = new Float32Array(nVerts);
  for (let i = 0; i < nVerts; i++) ao[i] = aoQ[i] / 255.0;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('aAo', new THREE.BufferAttribute(ao, 1));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  return geo;
}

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
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const CAM_Z = 22.0;
  const camera = new THREE.PerspectiveCamera(24, window.innerWidth / window.innerHeight, 0.1, 120);
  camera.position.set(0, 0.0, CAM_Z);

  let surfGeo, cartGeo;
  try {
    [surfGeo, cartGeo] = await Promise.all([
      loadSSF2('assets/spike_6vsb_surface.bin?v=2'),
      loadSSF2('assets/spike_6vsb_cartoon.bin?v=1'),
    ]);
  } catch (err) {
    console.error('Failed to load PDB 6VSB Goodsell assets:', err);
    return;
  }

  // 1. Goodsell Cartoon Hairline Ink Outline (inverted hull with depth-cueing)
  const cartOutlineMat = new THREE.ShaderMaterial({
    uniforms: {
      uInkColor:  { value: new THREE.Color('#5A5A5A') },
      uFogColor:  { value: new THREE.Color('#DFDED9') },
      uThickness: { value: 0.011 },
      uNearZ:     { value: CAM_Z - 2.6 },
      uFarZ:      { value: CAM_Z + 3.4 },
    },
    vertexShader: `
      uniform float uThickness;
      varying float vDepth;
      void main() {
        vec3 displaced = position + normal * uThickness;
        vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
        vDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uInkColor;
      uniform vec3 uFogColor;
      uniform float uNearZ;
      uniform float uFarZ;
      varying float vDepth;
      void main() {
        float depthF = clamp((vDepth - uNearZ) / max(0.001, uFarZ - uNearZ), 0.0, 1.0);
        vec3 col = mix(uInkColor, uFogColor, depthF * 0.55);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: true,
  });

  // 2. Goodsell Cartoon Fill: true gray60 (#9C9C9C) flat-matte + fine rim ink + depth cueing
  const cartFillMat = new THREE.ShaderMaterial({
    uniforms: {
      uBaseColor: { value: new THREE.Color('#9C9C9C') },
      uInkColor:  { value: new THREE.Color('#565656') },
      uFogColor:  { value: new THREE.Color('#E6E5E1') },
      uLightDir:  { value: new THREE.Vector3(0.42, 0.74, 0.56).normalize() },
      uNearZ:     { value: CAM_Z - 2.6 },
      uFarZ:      { value: CAM_Z + 3.4 },
    },
    vertexShader: `
      attribute float aAo;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      varying float vAo;
      varying float vDepth;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        vAo = aAo;
        vDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uBaseColor;
      uniform vec3 uInkColor;
      uniform vec3 uFogColor;
      uniform vec3 uLightDir;
      uniform float uNearZ;
      uniform float uFarZ;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      varying float vAo;
      varying float vDepth;
      void main() {
        vec3 N = normalize(vNormalV);
        vec3 V = normalize(vViewDir);
        float ndotl = dot(N, uLightDir) * 0.5 + 0.5;
        float cel = mix(0.92, 1.08, smoothstep(0.30, 0.65, ndotl));
        float aoShade = mix(0.86, 1.04, vAo);
        vec3 col = uBaseColor * cel * aoShade;

        float ndotv = abs(dot(N, V));
        float edge = 1.0 - smoothstep(0.16, 0.30, ndotv);
        col = mix(col, uInkColor, edge * 0.48);

        float depthF = clamp((vDepth - uNearZ) / max(0.001, uFarZ - uNearZ), 0.0, 1.0);
        col = mix(col, uFogColor, depthF * 0.42);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.DoubleSide,
  });

  // 3a. Single-Shell Depth Prepass for Molecular Surface (eliminates overlapping ghost shells)
  const surfDepthMat = new THREE.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: true,
    side: THREE.FrontSide,
  });

  // 3b. Goodsell Molecular Surface: gray90 (#E5E5E5) at 80% transparency (opacity = 0.20) + clean outer contour
  const surfMat = new THREE.ShaderMaterial({
    uniforms: {
      uSurfColor: { value: new THREE.Color('#E5E5E5') },
      uRimInk:    { value: new THREE.Color('#9E9E9E') },
      uLightDir:  { value: new THREE.Vector3(0.42, 0.74, 0.56).normalize() },
    },
    vertexShader: `
      attribute float aAo;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      varying float vAo;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        vAo = aAo;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uSurfColor;
      uniform vec3 uRimInk;
      uniform vec3 uLightDir;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      varying float vAo;
      void main() {
        vec3 N = normalize(vNormalV);
        vec3 V = normalize(vViewDir);
        float ndotl = dot(N, uLightDir) * 0.5 + 0.5;
        float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);

        vec3 bodyCol = uSurfColor * mix(0.93, 1.02, vAo) * mix(0.95, 1.02, ndotl);
        float rim = 1.0 - smoothstep(0.10, 0.30, ndotv);
        vec3 col = mix(bodyCol, uRimInk, rim * 0.78);

        // 80% transparency (alpha = 0.20) over body, delicate drawn contour on silhouette
        float alpha = mix(0.20, 0.58, rim);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthFunc: THREE.LessEqualDepth,
    side: THREE.FrontSide,
  });

  function syncTheme(isDark) {
    if (isDark) {
      // Noir Dark adaptation of the same David Goodsell illustrative drawing
      cartFillMat.uniforms.uBaseColor.value.set('#808080');
      cartFillMat.uniforms.uInkColor.value.set('#222226');
      cartFillMat.uniforms.uFogColor.value.set('#19191E');

      cartOutlineMat.uniforms.uInkColor.value.set('#1E1E22');
      cartOutlineMat.uniforms.uFogColor.value.set('#121216');

      surfMat.uniforms.uSurfColor.value.set('#C8C8CC');
      surfMat.uniforms.uRimInk.value.set('#8C8C92');
    } else {
      // Approved Editorial Light Goodsell palette: gray90 (#E5E5E5) 80% transp. + gray60 (#999999) cartoon
      cartFillMat.uniforms.uBaseColor.value.set('#9C9C9C');
      cartFillMat.uniforms.uInkColor.value.set('#565656');
      cartFillMat.uniforms.uFogColor.value.set('#E6E5E1');

      cartOutlineMat.uniforms.uInkColor.value.set('#5A5A5A');
      cartOutlineMat.uniforms.uFogColor.value.set('#DFDED9');

      surfMat.uniforms.uSurfColor.value.set('#E5E5E5');
      surfMat.uniforms.uRimInk.value.set('#9E9E9E');
    }
  }

  // Hierarchy: tiltGroup controls top-down -> side-profile pitch; spinGroup rotates around trimer C3 axis (+Y)
  const tiltGroup = new THREE.Group();
  const spinGroup = new THREE.Group();

  const cartOutline = new THREE.Mesh(cartGeo, cartOutlineMat);
  cartOutline.renderOrder = 1;
  const cartMesh = new THREE.Mesh(cartGeo, cartFillMat);
  cartMesh.renderOrder = 2;
  const surfDepth = new THREE.Mesh(surfGeo, surfDepthMat);
  surfDepth.renderOrder = 3;
  const surfMesh = new THREE.Mesh(surfGeo, surfMat);
  surfMesh.renderOrder = 4;

  spinGroup.add(cartOutline, cartMesh, surfDepth, surfMesh);
  tiltGroup.add(spinGroup);
  scene.add(tiltGroup);

  syncTheme(document.documentElement.dataset.theme === 'dark');
  window.addEventListener('wapsyed-theme-change', (ev) => {
    syncTheme(ev.detail && ev.detail.theme === 'dark');
  });

  // Scroll framing (ambient rotation only — non-interactive)
  let scrollProgress = 0;
  function computeScrollOpacity(p, isMobile) {
    const bLeaveHero = smoothBand(p, 0.04, 0.20);
    const bFeat = smoothBand(p, 0.30, 0.44) * (1 - smoothBand(p, 0.50, 0.64));
    if (isMobile) {
      return Math.min(1.0, Math.max(0.06, 1.0 - bLeaveHero * 0.94 + bFeat * 0.12));
    }
    // 1.00 in Hero, whisper-quiet 0.13 watermark over pure-typography Activity/Repos/Colophon, 0.38 behind frosted Featured Glass
    return Math.min(1.0, Math.max(0.13, 1.0 - bLeaveHero * 0.87 + bFeat * 0.25));
  }

  const updateScroll = () => {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    scrollProgress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    const op = computeScrollOpacity(scrollProgress, window.innerWidth <= 820);
    canvas.style.opacity = op.toFixed(3);
  };
  canvas.style.transition = 'opacity 0.32s ease-out';
  updateScroll();
  window.addEventListener('scroll', updateScroll, { passive: true });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    updateScroll();
  });

  // Start with monumental full-width top-down S1 crown spanning ~90% of viewport width above #heroCard
  const TOP_PITCH = 1.48;
  const SIDE_PITCH = 0.14;
  // Orient 3-fold trimer with its broad two-lobe base spanning horizontally above the Hero header
  let spinY = 3.35;
  const heroCardEl = document.getElementById('heroCard');

  function heroSpikePose() {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    const halfWorldH = Math.tan((camera.fov * Math.PI) / 360) * CAM_Z;
    const worldPerPx = (2 * halfWorldH) / h;

    // Monumental width: occupies almost the entire page width (~88-96% on desktop, ~110% on mobile)
    const isLandscapeDesktop = w > 820 && w > h;
    const targetWidthPx = w <= 820
      ? w * 1.12
      : (isLandscapeDesktop ? Math.min(w * 0.90, 1420) : Math.min(w * 0.94, 1280));

    // Visual width of top-down S1 crown across its two broad lobes is ~4.15 model units
    const scale = Math.max(0.75, Math.min(3.45, (targetWidthPx * worldPerPx) / 4.15));

    // Anchor the lower broad silhouette cleanly above #heroCard (zero text overlap) while upper crown bleeds off top
    const heroTopAtZero = heroCardEl
      ? (heroCardEl.getBoundingClientRect().top + window.scrollY)
      : Math.min(410, h * 0.45);
    const padAboveHero = w <= 820 ? 18 : 24;
    const bottomLinePx = Math.max(170, heroTopAtZero - padAboveHero);
    const bottomNdcY = 1.0 - 2.0 * (bottomLinePx / h);
    const bottomWorldY = bottomNdcY * halfWorldH;

    // With two lobes at the bottom (flat base of the trimer triangle), lower rim sits ~1.88 * scale below center
    const crownRimOffset = (isLandscapeDesktop ? 1.88 : 2.08) * scale;
    const worldY = bottomWorldY + crownRimOffset;

    return { x: 0, y: worldY, scale };
  }

  let cachedHeroPose = heroSpikePose();
  window.addEventListener('resize', () => {
    cachedHeroPose = heroSpikePose();
  });

  tiltGroup.position.set(cachedHeroPose.x, cachedHeroPose.y, 0);
  tiltGroup.scale.setScalar(cachedHeroPose.scale);
  tiltGroup.rotation.set(TOP_PITCH, 0, 0);
  spinGroup.rotation.set(0, spinY, 0);

  // Interactive Hero Controls on #spikeHitZone (drag 360°, inertia, fine-pointer hover tilt, arrow keys, dblclick reset)
  const hitZone = document.getElementById('spikeHitZone');
  let isDragging = false;
  let activePointerId = null;
  let lastX = 0;
  let lastY = 0;
  let dragPitchOffset = 0;
  let velY = 0;
  let velX = 0;
  let hoverNormX = 0;
  let hoverNormY = 0;
  let smoothHoverX = 0;
  let smoothHoverY = 0;

  function endDrag() {
    if (!isDragging) return;
    isDragging = false;
    activePointerId = null;
    if (hitZone) hitZone.classList.remove('is-dragging');
  }

  if (hitZone) {
    hitZone.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      isDragging = true;
      activePointerId = e.pointerId;
      lastX = e.clientX;
      lastY = e.clientY;
      velX = 0;
      velY = 0;
      hitZone.classList.add('is-dragging');
      try { hitZone.setPointerCapture(e.pointerId); } catch (_) {}
    });

    hitZone.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse' && !isDragging) {
        hoverNormX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
        hoverNormY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      }
      if (!isDragging || e.pointerId !== activePointerId) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;

      const dYaw = dx * 0.0085;
      const dPitch = dy * 0.0065;
      spinY += dYaw;
      dragPitchOffset = Math.max(-1.65, Math.min(0.65, dragPitchOffset + dPitch));
      velY = dYaw;
      velX = dPitch;
    });

    hitZone.addEventListener('pointerup', endDrag);
    hitZone.addEventListener('pointercancel', endDrag);
    hitZone.addEventListener('lostpointercapture', endDrag);
    hitZone.addEventListener('pointerleave', () => {
      hoverNormX = 0;
      hoverNormY = 0;
    });
    window.addEventListener('blur', endDrag);

    hitZone.addEventListener('dblclick', () => {
      dragPitchOffset = 0;
      velX = 0;
      velY = 0;
    });

    hitZone.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); spinY -= 0.18; }
      else if (e.key === 'ArrowRight') { e.preventDefault(); spinY += 0.18; }
      else if (e.key === 'ArrowUp') { e.preventDefault(); dragPitchOffset = Math.max(-1.65, dragPitchOffset - 0.14); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); dragPitchOffset = Math.min(0.65, dragPitchOffset + 0.14); }
      else if (e.key === 'r' || e.key === 'R' || e.key === 'Escape') { dragPitchOffset = 0; }
    });
  }

  // Expose lightweight state hook for automated verification
  window.__spikeState = () => ({ spinY, dragPitchOffset, isDragging });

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
    if (!isDragging) {
      if (!prefersReduced) {
        spinY += dt * 0.12;
      }
      if (Math.abs(velY) > 0.0001 || Math.abs(velX) > 0.0001) {
        spinY += velY;
        dragPitchOffset = Math.max(-1.65, Math.min(0.65, dragPitchOffset + velX));
        velY *= 0.93;
        velX *= 0.90;
      }
    }

    smoothHoverX += (hoverNormX - smoothHoverX) * 0.07;
    smoothHoverY += (hoverNormY - smoothHoverY) * 0.07;

    const isMobile = window.innerWidth <= 820;
    const pose = cachedHeroPose;
    const bAct = smoothBand(scrollProgress, 0.06, 0.28);
    const bFeat = smoothBand(scrollProgress, 0.28, 0.52);
    const bRepo = smoothBand(scrollProgress, 0.54, 0.85);
    const bTilt = smoothBand(scrollProgress, 0.06, 0.55);

    let targetX, targetY, targetScale;
    if (isMobile) {
      targetX = 0.0;
      targetY = THREE.MathUtils.lerp(pose.y, 0.08, bAct) + (prefersReduced ? 0 : Math.sin(t * 0.5) * 0.025);
      targetScale = THREE.MathUtils.lerp(pose.scale, 0.72, bAct);
    } else {
      targetX = THREE.MathUtils.lerp(0.0, 3.35, bAct) - bFeat * 0.70 + bRepo * 0.65;
      targetY = THREE.MathUtils.lerp(pose.y, -0.05, bAct) + (prefersReduced ? 0 : Math.sin(t * 0.5) * 0.03);
      targetScale = THREE.MathUtils.lerp(pose.scale, 1.28, bAct) + bFeat * 0.08 - bRepo * 0.10;
    }

    tiltGroup.position.x += (targetX - tiltGroup.position.x) * 0.12;
    tiltGroup.position.y += (targetY - tiltGroup.position.y) * 0.12;
    const nextScale = tiltGroup.scale.x + (targetScale - tiltGroup.scale.x) * 0.12;
    tiltGroup.scale.setScalar(nextScale);

    const depthSpan = Math.max(3.2, 2.8 * nextScale);
    cartFillMat.uniforms.uNearZ.value = CAM_Z - depthSpan;
    cartFillMat.uniforms.uFarZ.value = CAM_Z + depthSpan * 1.25;
    cartOutlineMat.uniforms.uNearZ.value = CAM_Z - depthSpan;
    cartOutlineMat.uniforms.uFarZ.value = CAM_Z + depthSpan * 1.25;

    const heroWeight = 1.0 - bAct;
    const hoverPitch = prefersReduced ? 0 : smoothHoverY * 0.09 * heroWeight;
    const hoverYaw = prefersReduced ? 0 : smoothHoverX * 0.14 * heroWeight;

    const targetPitch = THREE.MathUtils.lerp(TOP_PITCH, SIDE_PITCH, bTilt) + dragPitchOffset * heroWeight + hoverPitch;
    tiltGroup.rotation.x += (targetPitch - tiltGroup.rotation.x) * (isDragging ? 0.28 : 0.14);

    const targetSpinY = spinY + bTilt * 0.55 + hoverYaw;
    spinGroup.rotation.y += (targetSpinY - spinGroup.rotation.y) * (isDragging ? 0.30 : 0.14);

    renderer.render(scene, camera);
  }

  animate();
}

initSpike();
