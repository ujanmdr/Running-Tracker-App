/**
 * Real-time 3D home scene (web): a low-poly chibi runner standing on the track of an evening
 * Nepali track-and-field stadium, with Himalayan peaks, prayer flags, floodlights, a pagoda gate,
 * and a crowd in the stands. Lit with a soft key light that casts a real shadow on the track,
 * plus a contact shadow under the feet so the runner is clearly standing on the ground.
 *
 * The runner is built from the same builder layers as the 2D avatar (skin, hair style and colour,
 * eyes, headwear, eyewear, shoes, kit colours). Idle loop: breathing, blinking, waving and hair
 * sway. The camera drifts slowly; drag sideways to turn around the runner.
 *
 * `fitness` (-1..0, see lib/fitness.ts) reshapes the body: below 0 the torso, hips and limbs
 * round out and laps get slower with longer breathers.
 */
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { item, resolve, type Layers } from '../avatar/catalog';
import type { Mood } from './Avatar';

type Props = {
  layers?: Layers | null;
  kit?: string;
  kitTrim?: string;
  mood: Mood;
  variant?: 'stadium' | 'turntable';
  style?: StyleProp<ViewStyle>;
  fitness?: number;
  /** 'built' uses the original primitive-built runner; default is the downloaded 3D character */
  character?: 'built' | 'model';
};

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const heftOf = (p: Props) => clamp01(-(p.fitness ?? 0));

const TRACK_R = 22.8; // the runner stands in lane 2 (the camera must stay inside the trackside wall at r=31.4)

export function Stage3D(props: Props) {
  const host = useRef<React.ComponentRef<typeof View>>(null);
  const key = JSON.stringify([props.layers, props.kit, props.kitTrim, props.mood, props.variant ?? 'stadium', props.character,
    Math.round((props.fitness ?? 0) * 20) / 20]);

  useEffect(() => {
    const el = host.current as unknown as HTMLDivElement | null;
    if (!el) return;
    return mount(el, props);
    // rebuild when the outfit, mood, variant or fitness (in 0.05 steps) changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return <View ref={host} style={props.style ?? StyleSheet.absoluteFill} />;
}

// ---------------------------------------------------------------------------------------------

function mount(el: HTMLDivElement, p: Props) {
  const isTurntable = p.variant === 'turntable';
  const centerZ = isTurntable ? 0 : TRACK_R;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:pan-y;cursor:grab';
  el.appendChild(canvas);

  const scene = new THREE.Scene();
  if (isTurntable) {
    scene.background = new THREE.Color(0x1a1426);
  } else {
    scene.background = skyTexture();
    scene.fog = new THREE.Fog(0x2a2440, 60, 190);
  }

  const camera = new THREE.PerspectiveCamera(isTurntable ? 40 : 44, 1, 0.1, 400);

  // ---- lights: dusk key light (casts the shadow), cool sky fill, warm/cool rim lights
  scene.add(new THREE.HemisphereLight(0x9bb0ff, 0x3a2420, isTurntable ? 1.15 : 0.9));
  const key = new THREE.DirectionalLight(0xffd9b0, 2.4);
  key.position.set(3.5, 5.5, centerZ + 6);
  key.target.position.set(0, 0.8, centerZ);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -3; key.shadow.camera.right = 3;
  key.shadow.camera.top = 4; key.shadow.camera.bottom = -2;
  key.shadow.camera.near = 1; key.shadow.camera.far = 20;
  key.shadow.radius = 4;
  key.shadow.bias = -0.0005;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0xff9a5a, 1.8);
  rim.position.set(-5, 4, centerZ - 6);
  rim.target.position.set(0, 1, centerZ);
  scene.add(rim, rim.target);
  const coolRim = new THREE.DirectionalLight(0x6e9bff, 1.1);
  coolRim.position.set(4.5, 3.6, centerZ - 5);
  coolRim.target.position.set(0, 1.2, centerZ);
  scene.add(coolRim, coolRim.target);
  // soft front fill (no shadow) so the face is never lost under a cap brim
  const fill = new THREE.DirectionalLight(0xfff0e0, 1.15);
  fill.position.set(0, 2.5, centerZ + 10);
  fill.target.position.set(0, 1.8, centerZ);
  scene.add(fill, fill.target);

  const world = isTurntable ? buildPedestal() : buildStadium();
  scene.add(world.group);

  const runner: { root: THREE.Object3D; triggerReact(): void; setAction: ReturnType<typeof makeDriver>['setAction']; animate(t: number): void; dispose?: () => void } =
    p.character === 'built' ? buildRunner(p) : buildModelRunner(p);
  runner.root.position.set(0, 0, centerZ);
  scene.add(runner.root);

  // ---- camera rig: slow drift plus drag to turn, tap to react, double-click to reset
  const defaultYaw = isTurntable ? 0.25 : 0.35;
  let yaw = defaultYaw, yawTarget = defaultYaw, dragging = false, lastX = 0, downX = 0, moved = false;
  const onDown = (e: PointerEvent) => {
    dragging = true;
    moved = false;
    lastX = e.clientX;
    downX = e.clientX;
    canvas.style.cursor = 'grabbing';
  };
  const onMove = (e: PointerEvent) => {
    if (!dragging) return;
    if (Math.abs(e.clientX - downX) > 6) moved = true;
    const next = yawTarget - (e.clientX - lastX) * 0.008;
    yawTarget = isTurntable ? next : Math.max(-1.2, Math.min(1.2, next));
    lastX = e.clientX;
  };
  const onUp = () => {
    if (dragging && !moved) runner.triggerReact();
    dragging = false;
    canvas.style.cursor = 'grab';
  };
  const onDblClick = () => { yawTarget = defaultYaw; };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('dblclick', onDblClick);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);

  const resize = () => {
    const w = el.clientWidth || 1, h = el.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    if (!isTurntable) {
      // shift the frame so the runner sits right of centre, leaving room for the greeting
      camera.setViewOffset(w, h, -w * 0.2, h * 0.02, w, h);
    } else {
      camera.clearViewOffset();
    }
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(el);
  resize();

  // ---- stadium idle loop (camera stays put): stand, wave hello, stand, run a lap of the track,
  // brake, catch its breath, turn back to the camera, wave again. Every move has legs stepping:
  // turning on the spot uses small steps, and stride rate is tied to the distance covered.
  // out of shape: slower laps and a longer breather
  const LAP = 15 * (1 + 0.4 * heftOf(p)); // seconds of running for one lap of lane 2
  const TURN = 0.9, BRAKE = 1.0, BREATH = 2.4 * (1 + 0.8 * heftOf(p));
  const LAP_TOTAL = TURN + LAP + BRAKE + BREATH + TURN;
  const PLAN: [('idle' | 'wave' | 'lap'), number][] = [['idle', 4], ['wave', 3], ['idle', 5], ['lap', LAP_TOTAL], ['idle', 1], ['wave', 2.6]];
  const CYCLE = PLAN.reduce((n, [, d]) => n + d, 0);
  const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
  // speed profile: accelerate 0 -> vMax over ACC s, cruise, slow vMax -> V_END over DEC s, then a braking step
  const ACC = 2.4, DEC = 2.2, V_END = 2.6;
  const D = Math.PI * 2 * TRACK_R;
  const vMax = (D - (V_END * DEC) / 2) / (ACC / 2 + (LAP - ACC - DEC) + DEC / 2);
  const lapAt = (lt: number) => {
    const C = LAP - ACC - DEC;
    if (lt < ACC) return { dist: (vMax * lt * lt) / (2 * ACC), speed: (vMax * lt) / ACC };
    if (lt < ACC + C) return { dist: (vMax * ACC) / 2 + vMax * (lt - ACC), speed: vMax };
    const x = Math.min(DEC, lt - ACC - C);
    const v = vMax + ((V_END - vMax) * x) / DEC;
    return { dist: (vMax * ACC) / 2 + vMax * C + ((vMax + v) / 2) * x, speed: v };
  };
  const BRAKE_SLIDE = 0.45; // the last bit of momentum carried through the braking step
  const idleLoop = (t: number) => {
    let u = (t + 1) % CYCLE;
    let step: 'idle' | 'wave' | 'lap' = 'idle';
    for (const [name, d] of PLAN) {
      if (u < d) { step = name; break; }
      u -= d;
    }
    const r = runner.root;
    const place = (phi: number) => {
      r.position.set(Math.sin(phi) * TRACK_R, 0, Math.cos(phi) * TRACK_R);
      return phi;
    };
    if (step !== 'lap') {
      runner.setAction(step);
      place(0);
      r.rotation.y = 0;
      return;
    }
    if (u < TURN) {
      // quarter turn on the spot with small steps
      runner.setAction('step');
      place(0);
      r.rotation.y = (Math.PI / 2) * ease(u / TURN);
      return;
    }
    u -= TURN;
    if (u < LAP) {
      const { dist, speed } = lapAt(u);
      const phi = place((dist * (D - BRAKE_SLIDE)) / D / TRACK_R); // stop short so the braking step lands on the mark
      // lean in towards the infield, more at speed (centripetal lean)
      runner.setAction('run', speed, -Math.min(0.14, ((speed * speed) / (TRACK_R * 9.8)) * 1.6));
      r.rotation.y = phi + Math.PI / 2; // face along the direction of travel
      return;
    }
    u -= LAP;
    const endPhi = (D - BRAKE_SLIDE) / TRACK_R;
    if (u < BRAKE) {
      // braking step: momentum carries a little further while the lead foot plants and the body sits back
      const k = u / BRAKE;
      const slide = BRAKE_SLIDE * (1 - Math.pow(1 - Math.min(1, k / 0.45), 2));
      const phi = place(endPhi + slide / TRACK_R);
      runner.setAction('brake', 0, 0, k);
      r.rotation.y = phi + Math.PI / 2;
      return;
    }
    u -= BRAKE;
    // after braking the runner is back on its mark
    const restPhi = endPhi + BRAKE_SLIDE / TRACK_R;
    if (u < BREATH) {
      runner.setAction('breath', 0, 0, u / BREATH);
      place(restPhi);
      r.rotation.y = restPhi + Math.PI / 2;
      return;
    }
    u -= BREATH;
    // turn back to face the camera with small steps
    const k = ease(Math.min(1, u / TURN));
    runner.setAction('step');
    const phi = place(restPhi + (Math.PI * 2 - restPhi) * k);
    r.rotation.y = (phi + Math.PI / 2) * (1 - k) + Math.PI * 2 * k;
  };

  const t0 = performance.now();
  let raf = 0;
  const frame = () => {
    const t = (performance.now() - t0) / 1000;
    if (!isTurntable) idleLoop(t);
    yaw += (yawTarget - yaw) * 0.08;
    const d = isTurntable ? 4.5 : 6.1; // home camera sits a little closer to the runner
    const camY = isTurntable ? 1.85 : 2.5;
    const lookY = isTurntable ? 1.2 : 1.6;
    camera.position.set(Math.sin(yaw) * d, camY, centerZ + Math.cos(yaw) * d);
    camera.lookAt(0, lookY, centerZ);
    runner.animate(t);
    world.animate(t);
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  };
  frame(); // draw the first frame right away

  return () => {
    cancelAnimationFrame(raf);
    runner.dispose?.();
    ro.disconnect();
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('dblclick', onDblClick);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      mats.forEach((mt) => mt.dispose());
    });
    if (scene.background instanceof THREE.Texture) scene.background.dispose();
    renderer.dispose();
    canvas.remove();
  };
}

// ---------------------------------------------------------------------------------------------
// helpers

const mat = (color: THREE.ColorRepresentation, o: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0, ...o });

// a smooth surface of revolution from a few [radius, y] control points
function lathe(profile: [number, number][], squashZ = 1, segs = 36) {
  // LatheGeometry expects y increasing (bottom-to-top); reverse top-to-bottom profiles so normals face outward.
  const ordered = profile[0][1] > profile[profile.length - 1][1] ? profile.slice().reverse() : profile;
  const curve = new THREE.SplineCurve(ordered.map(([r, y]) => new THREE.Vector2(r, y)));
  const pts = curve.getPoints(48).map((v) => new THREE.Vector2(Math.max(0, v.x), v.y));
  const g = new THREE.LatheGeometry(pts, segs);
  if (squashZ !== 1) g.scale(1, 1, squashZ);
  g.computeVertexNormals();
  return g;
}

function mesh(geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, cast = true) {
  const me = new THREE.Mesh(geo, m);
  me.position.set(x, y, z);
  me.castShadow = cast;
  me.receiveShadow = true;
  return me;
}

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function skyTexture() {
  return canvasTex(4, 512, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#0B1020');
    g.addColorStop(0.35, '#1C2244');
    g.addColorStop(0.55, '#3E3158');
    g.addColorStop(0.7, '#8A4A4E');
    g.addColorStop(0.8, '#D8784A');
    g.addColorStop(1, '#2A1E22');
    c.fillStyle = g; c.fillRect(0, 0, 4, 512);
  });
}

/** Soft dark disc used as a contact shadow under the feet. */
function blobTexture() {
  return canvasTex(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(0,0,0,0.65)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.25)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  });
}

/** Subtle athletic-jersey knit texture so fabric doesn't look like flat plastic. */
function clothTexture(baseHex: string) {
  const t = canvasTex(64, 64, (c) => {
    c.fillStyle = baseHex;
    c.fillRect(0, 0, 64, 64);
    c.fillStyle = 'rgba(255,255,255,0.045)';
    for (let y = 0; y < 64; y += 4) c.fillRect(0, y, 64, 1);
    c.fillStyle = 'rgba(0,0,0,0.05)';
    for (let x = 0; x < 64; x += 4) c.fillRect(x, 0, 1, 64);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 4);
  return t;
}

/** Crisp printed race bib for the runner's chest. */
function bibTexture(kitHex: string, trimHex: string) {
  return canvasTex(128, 96, (c) => {
    c.fillStyle = '#F6F3EC';
    c.fillRect(0, 0, 128, 96);
    c.fillStyle = kitHex;
    c.fillRect(0, 0, 128, 22);
    c.fillStyle = trimHex;
    c.fillRect(0, 22, 128, 4);
    c.fillStyle = '#1E222B';
    c.font = 'bold 42px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('042', 64, 60);
  });
}

/** Directional hair-strand texture + subtle highlight/shadow variation so hair doesn't look like plastic. */
function hairTexture(baseHex: string) {
  const c0 = new THREE.Color(baseHex);
  const dark = c0.clone().multiplyScalar(0.72).getStyle();
  const light = c0.clone().lerp(new THREE.Color(0xffffff), 0.14).getStyle();
  const t = canvasTex(64, 64, (c) => {
    c.fillStyle = baseHex;
    c.fillRect(0, 0, 64, 64);
    for (let x = 0; x < 64; x += 2) {
      c.fillStyle = x % 6 === 0 ? light : x % 4 === 0 ? dark : baseHex;
      c.fillRect(x, 0, 1, 64);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 2);
  return t;
}

/** Fine stippled stubble texture for buzz cuts and curly hair. */
function stippleTexture(baseHex: string) {
  const c0 = new THREE.Color(baseHex);
  const dark = c0.clone().multiplyScalar(0.68).getStyle();
  const light = c0.clone().lerp(new THREE.Color(0xffffff), 0.12).getStyle();
  const t = canvasTex(64, 64, (c) => {
    c.fillStyle = baseHex;
    c.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 64; y += 2) {
      for (let x = 0; x < 64; x += 2) {
        const h = (x * 17 + y * 31) % 7;
        if (h === 0) { c.fillStyle = dark; c.fillRect(x, y, 2, 2); }
        else if (h === 3) { c.fillStyle = light; c.fillRect(x, y, 1, 1); }
      }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(8, 8);
  return t;
}

// ---------------------------------------------------------------------------------------------
// pedestal (turntable) & stadium

function buildPedestal() {
  const group = new THREE.Group();
  const base = mesh(new THREE.CylinderGeometry(1.65, 1.8, 0.16, 48), mat(0x1f2430, { roughness: 0.75 }), 0, -0.08, 0, false);
  group.add(base);
  const track = mesh(new THREE.CylinderGeometry(1.52, 1.52, 0.04, 48), mat(0xb9452f, { roughness: 0.85 }), 0, 0.0, 0, false);
  group.add(track);
  const ring = mesh(new THREE.RingGeometry(1.42, 1.47, 64), mat(0xf6ede4, { roughness: 0.8 }), 0, 0.022, 0, false);
  ring.rotation.x = -Math.PI / 2;
  group.add(ring);
  const inner = mesh(new THREE.RingGeometry(0.95, 0.99, 64), mat(0xf6ede4, { roughness: 0.8, transparent: true, opacity: 0.45 }), 0, 0.022, 0, false);
  inner.rotation.x = -Math.PI / 2;
  group.add(inner);
  return { group, animate(_t: number) {} };
}

// ---------------------------------------------------------------------------------------------
// stadium

function buildStadium() {
  const group = new THREE.Group();
  const flags: THREE.Mesh[] = [];

  // ground beyond the stands
  const ground = mesh(new THREE.CircleGeometry(220, 64), mat(0x1a1d24), 0, -0.02, 0, false);
  ground.rotation.x = -Math.PI / 2;
  group.add(ground);

  // infield grass with mowing stripes
  const grassTex = canvasTex(256, 256, (c) => {
    for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#2C6A3E' : '#337A47'; c.fillRect(0, i * 16, 256, 16); }
  });
  grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping;
  grassTex.repeat.set(3, 3);
  const grass = mesh(new THREE.CircleGeometry(21.6, 96), mat(0xffffff, { map: grassTex, roughness: 0.9 }), 0, 0.005, 0, false);
  grass.rotation.x = -Math.PI / 2;
  group.add(grass);

  // red track with white lane lines
  const track = mesh(new THREE.RingGeometry(21.6, 30.5, 160, 1), mat(0xb9452f, { roughness: 0.85 }), 0, 0.01, 0, false);
  track.rotation.x = -Math.PI / 2;
  group.add(track);
  const lineMat = mat(0xf6ede4, { roughness: 0.8 });
  for (let i = 0; i <= 8; i++) {
    const r = 21.8 + i * 1.08;
    const line = mesh(new THREE.RingGeometry(r, r + 0.05, 200, 1), lineMat, 0, 0.02, 0, false);
    line.rotation.x = -Math.PI / 2;
    group.add(line);
  }
    // start line across all lanes, just behind the runner
  const start = mesh(new THREE.PlaneGeometry(8.9, 0.2), lineMat, 0, 0.022, 0, false);
  start.rotation.x = -Math.PI / 2;
  start.rotation.z = Math.PI / 2;
  start.position.set(-2.4, 0.022, 21.6 + 4.45);
  group.add(start);

  // stepped stands all the way round (a lathe of terraces)
  const prof: THREE.Vector2[] = [new THREE.Vector2(31.5, 0), new THREE.Vector2(31.5, 1.4)];
  for (let i = 0; i < 9; i++) {
    const r = 32 + i * 1.5, y = 1.4 + i * 0.95;
    prof.push(new THREE.Vector2(r, y), new THREE.Vector2(r, y + 0.95));
  }
  prof.push(new THREE.Vector2(46, 10.9), new THREE.Vector2(46, 0));
  const stands = mesh(new THREE.LatheGeometry(prof, 120), mat(0x2b2f3b, { side: THREE.DoubleSide, roughness: 0.9 }), 0, 0, 0, false);
  group.add(stands);
  // trackside wall with a red/blue band
  const wall = mesh(new THREE.CylinderGeometry(31.4, 31.4, 1.2, 120, 1, true), mat(0x1f3b8c, { side: THREE.DoubleSide }), 0, 0.6, 0, false);
  group.add(wall);
  const band = mesh(new THREE.CylinderGeometry(31.38, 31.38, 0.3, 120, 1, true), mat(0xc8102e, { side: THREE.DoubleSide, emissive: 0x400010 }), 0, 1.05, 0, false);
  group.add(band);

  // crowd: instanced little figures on the terraces
  const crowdColors = [0xc8102e, 0x3b6fd8, 0xe9e2d3, 0xf2c230, 0x7a8294, 0x2bb673, 0xff7a1a];
  const count = 2600;
  const crowd = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.18, 0.28, 3, 6), mat(0xffffff, { roughness: 0.8 }), count);
  const m4 = new THREE.Matrix4();
  const col = new THREE.Color();
  let n = 0;
  for (let i = 0; i < 9 && n < count; i++) {
    const r = 32.4 + i * 1.5, y = 1.4 + i * 0.95 + 0.34;
    const per = Math.floor((2 * Math.PI * r) / 0.62);
    for (let k = 0; k < per && n < count; k++) {
      if (Math.random() < 0.18) continue;
      const a = (k / per) * Math.PI * 2 + i * 0.13;
      m4.makeTranslation(Math.cos(a) * r, y, Math.sin(a) * r);
      crowd.setMatrixAt(n, m4);
      crowd.setColorAt(n, col.setHex(crowdColors[(k * 7 + i * 3) % crowdColors.length]).multiplyScalar(0.75));
      n++;
    }
  }
  crowd.count = n;
  group.add(crowd);

  // Nepal pennants along the top of the stands
  const pennantShape = new THREE.Shape();
  pennantShape.moveTo(0, 0); pennantShape.lineTo(0.9, -0.55); pennantShape.lineTo(0.3, -0.55);
  pennantShape.lineTo(0.9, -1.15); pennantShape.lineTo(0, -1.15); pennantShape.lineTo(0, 0);
  const pennantGeo = new THREE.ShapeGeometry(pennantShape);
  const pennantMat = mat(0xc8102e, { side: THREE.DoubleSide, emissive: 0x300008 });
  const poleMat = mat(0x8a8f9c);
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * Math.PI * 2;
    const x = Math.cos(a) * 46, z = Math.sin(a) * 46;
    group.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6), poleMat, x, 12.2, z, false));
    const pn = mesh(pennantGeo, pennantMat, x, 13.4, z, false);
    pn.rotation.y = -a + Math.PI / 2;
    group.add(pn);
    flags.push(pn);
  }

  // floodlight masts with glowing heads
  const glowTex = canvasTex(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,240,205,1)'); g.addColorStop(0.3, 'rgba(255,225,170,0.5)'); g.addColorStop(1, 'rgba(255,220,160,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  });
  const mastAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
  const mastTops: THREE.Vector3[] = [];
  for (const a of mastAngles) {
    const x = Math.cos(a) * 48, z = Math.sin(a) * 48;
    group.add(mesh(new THREE.CylinderGeometry(0.35, 0.55, 26, 8), mat(0x3a3f4d), x, 13, z, false));
    const head = mesh(new THREE.BoxGeometry(5, 2.6, 0.6), mat(0xfff3d1, { emissive: 0xffe6b0, emissiveIntensity: 2.2 }), x, 26.5, z, false);
    head.lookAt(0, 0, 0);
    group.add(head);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffe2b0, transparent: true, depthWrite: false, fog: false }));
    glow.position.set(x * 0.98, 26.5, z * 0.98);
    glow.scale.set(16, 16, 1);
    group.add(glow);
    mastTops.push(new THREE.Vector3(x, 24, z));
  }

  // prayer flags strung between neighbouring masts and dipping over the stands
  const flagColors = [0x3b6fd8, 0xf2eee6, 0xd8443a, 0x3fa35b, 0xf2c230];
  const flagGeo = new THREE.PlaneGeometry(1.1, 1.4);
  flagGeo.translate(0, -0.7, 0);
  const flagMats = flagColors.map((c) => mat(c, { side: THREE.DoubleSide, roughness: 0.9, emissive: c, emissiveIntensity: 0.15 }));
  for (let i = 0; i < mastTops.length; i++) {
    const a = mastTops[i], b = mastTops[(i + 1) % mastTops.length];
    const mid = a.clone().add(b).multiplyScalar(0.5).multiplyScalar(0.78);
    mid.y = 15;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const pts = curve.getPoints(60);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xc9b9a6 }));
    group.add(line);
    for (let k = 1; k < 30; k++) {
      const pt = curve.getPoint(k / 30);
      const tan = curve.getTangent(k / 30);
      const f = mesh(flagGeo, flagMats[k % 5], pt.x, pt.y, pt.z, false);
      f.rotation.y = Math.atan2(-tan.z, tan.x);
      f.userData.phase = k * 0.7 + i;
      group.add(f);
      flags.push(f);
    }
  }

  // pagoda-roofed gate on the far side, behind the stands
  const gate = new THREE.Group();
  gate.add(mesh(new THREE.BoxGeometry(7, 9, 4), mat(0x7a2e24, { roughness: 0.95 }), 0, 4.5, 0, false));
  gate.add(mesh(new THREE.BoxGeometry(2.6, 4.6, 4.2), mat(0x120f14), 0, 2.3, 0, false));
  const roofMat = mat(0x4a1e18, { roughness: 0.8 });
  [[6.8, 2.4, 10.2], [5.2, 2.0, 12.3], [3.7, 1.8, 14.1]].forEach(([r, h, y]) => {
    const roof = mesh(new THREE.ConeGeometry(r, h, 4), roofMat, 0, y, 0, false);
    roof.rotation.y = Math.PI / 4;
    gate.add(roof);
    gate.add(mesh(new THREE.BoxGeometry(r * 0.9, 1.2, r * 0.9), mat(0x5a241c), 0, y - h / 2 - 0.5, 0, false));
  });
  gate.add(mesh(new THREE.CylinderGeometry(0.12, 0.25, 2.2, 8), mat(0xe0b040, { metalness: 0.7, roughness: 0.3, emissive: 0x402800 }), 0, 16.1, 0, false));
  gate.position.set(-8, 0, -48);
  gate.rotation.y = 0.17;
  group.add(gate);

  // Himalayan range: low-poly peaks with snow caps, the tallest a fishtail
  const rockMat = mat(0x4a5275, { flatShading: true, roughness: 1, fog: true });
  const snowMat = mat(0xeef1f8, { flatShading: true, roughness: 0.7 });
  const peaks: [number, number, number, number][] = [
    [-120, -130, 60, 44], [-70, -150, 50, 52], [-20, -165, 58, 70], [8, -162, 30, 66], [50, -150, 52, 48],
    [100, -140, 62, 56], [150, -120, 55, 40], [-160, -100, 50, 36], [175, -80, 48, 34],
  ];
  for (const [x, z, r, h] of peaks) {
    const seg = 6 + Math.floor(Math.abs(x) % 3);
    const rock = mesh(new THREE.ConeGeometry(r, h, seg, 3), rockMat, x, h / 2 - 2, z, false);
    rock.rotation.y = x;
    group.add(rock);
    const cap = mesh(new THREE.ConeGeometry(r * 0.34, h * 0.34, seg, 1), snowMat, x, h - 2 - h * 0.17 + 0.3, z, false);
    cap.rotation.y = x;
    group.add(cap);
  }
  // nearer foothills, dark
  for (let i = 0; i < 14; i++) {
    const a = Math.PI * (1.05 + i * 0.065);
    const hill = mesh(new THREE.ConeGeometry(26, 14 + (i % 3) * 5, 6), mat(0x252a40, { flatShading: true, roughness: 1 }), Math.cos(a) * 95, 5, Math.sin(a) * 95, false);
    group.add(hill);
  }

  return {
    group,
    animate(t: number) {
      for (const f of flags) {
        const ph = (f.userData.phase as number | undefined) ?? f.id;
        f.rotation.x = Math.sin(t * 2.4 + ph) * 0.25;
      }
    },
  };
}

// ---------------------------------------------------------------------------------------------
// runner

const HEAD_PROFILE: [number, number][] = [[0, 0.02], [0.36, 0.06], [0.49, 0.22], [0.54, 0.45], [0.53, 0.68], [0.44, 0.88], [0.24, 0.97], [0, 0.99]];

function buildRunner(p: Props) {
  const L = resolve(p.layers);
  const heft = heftOf(p);
  const limb = 1 + 0.22 * heft; // thigh / arm girth
  const skinC = item(L.skin, 'skin').value!;
  const hairC = item(L.hairColor, 'hairColor').value!;
  const shoeC = item(L.shoes, 'shoes').value!;
  const kitC = p.kit ?? item(L.kit, 'kit').value!;
  const trimC = p.kitTrim ?? '#F4EFE6';

  const skin = mat(skinC, { roughness: 0.48 });
  const hairTex = hairTexture(hairC);
  const hair = mat(0xffffff, { map: hairTex, bumpMap: hairTex, bumpScale: 0.015, roughness: 0.7, metalness: 0.04 });
  const kit = mat(0xffffff, { map: clothTexture(kitC), roughness: 0.72 });
  const trim = mat(trimC, { roughness: 0.58 });
  const shorts = mat(0xffffff, { map: clothTexture('#2E3440'), roughness: 0.78 });
  const shoe = mat(shoeC, { roughness: 0.38 });
  const sole = mat(0xf2efe8, { roughness: 0.65 });
  const ink = mat(0x1e1824, { roughness: 0.3 });
  const shine = new THREE.MeshBasicMaterial({ color: 0xffffff });

  const root = new THREE.Group();

  // contact shadow so the feet read as planted on the track
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.1), new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.03;
  root.add(blob);

  // articulated legs: hip -> thigh -> knee joint -> calf -> ankle collar -> shoe
  const legs: THREE.Group[] = [];
  const knees: THREE.Group[] = [];
  for (const sx of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(sx * (0.16 + 0.05 * heft), 0.7, 0);
    leg.scale.set(limb, 1, limb);
    const hipBall = mesh(new THREE.SphereGeometry(0.145, 20, 14), shorts, 0, 0.01, 0);
    hipBall.scale.set(1, 0.95, 1.05);
    leg.add(hipBall);
    leg.add(mesh(lathe([[0, 0.02], [0.135, 0], [0.132, -0.09], [0.128, -0.14], [0, -0.15]]), shorts, 0, 0, 0));
    // upper thigh down to knee (y = -0.28)
    leg.add(mesh(lathe([[0, -0.06], [0.115, -0.08], [0.116, -0.18], [0.104, -0.28], [0, -0.30]]), skin, 0, 0, 0));

    const knee = new THREE.Group();
    knee.position.set(0, -0.28, 0);
    knee.add(mesh(new THREE.SphereGeometry(0.102, 16, 12), skin, 0, 0, 0));
    // sculpted calf + sock band
    knee.add(mesh(lathe([[0, 0.02], [0.102, 0], [0.112, -0.08], [0.098, -0.18], [0.088, -0.24], [0, -0.27]]), skin, 0, 0, 0));
    knee.add(mesh(lathe([[0.098, -0.12], [0.115, -0.10], [0.116, -0.06], [0.112, -0.03], [0.102, -0.01]]), trim, 0, 0, 0));
    // ankle collar + shoe upper, midsole stripe, sole, heel tab, and laces
    const ankleCollar = mesh(new THREE.TorusGeometry(0.092, 0.03, 10, 22), shoe, sx * 0.01, -0.225, 0.01);
    ankleCollar.rotation.x = Math.PI / 2;
    knee.add(ankleCollar);
    knee.add(mesh(new RoundedBoxGeometry(0.27, 0.16, 0.42, 4, 0.075), shoe, sx * 0.01, -0.29, 0.05));
    knee.add(mesh(new RoundedBoxGeometry(0.276, 0.035, 0.425, 3, 0.018), trim, sx * 0.01, -0.345, 0.05));
    knee.add(mesh(new RoundedBoxGeometry(0.285, 0.055, 0.435, 3, 0.025), sole, sx * 0.01, -0.385, 0.05));
    knee.add(mesh(new RoundedBoxGeometry(0.11, 0.08, 0.05, 2, 0.02), trim, sx * 0.01, -0.21, -0.145));
    for (const lz of [0.08, 0.15]) {
      knee.add(mesh(new RoundedBoxGeometry(0.14, 0.022, 0.035, 2, 0.01), sole, sx * 0.01, -0.215, lz));
    }
    leg.add(knee);
    root.add(leg);
    legs.push(leg);
    knees.push(knee);
  }

  // body (breathes): fuller 3D depth (SQ=0.86) with fabric texture & printed race bib
  const body = new THREE.Group();
  body.position.y = 0.7;
  root.add(body);
  const TORSO_FIT: [number, number][] = [[0.29, 0.12], [0.315, 0.26], [0.338, 0.44], [0.348, 0.6], [0.325, 0.72], [0.26, 0.82], [0.15, 0.88], [0, 0.9]];
  // per point: how much heft pushes it out (belly most)
  const ROUND = [0.42, 0.5, 0.44, 0.3, 0.18, 0.1, 0.05, 0];
  const bend = (i: number) => 1 + ROUND[i] * heft;
  const TORSO = TORSO_FIT.map(([r, y], i) => [r * bend(i), y] as [number, number]);
  const SQ = 0.86 + 0.12 * heft;
  const hip = 1 + 0.3 * heft;
  body.add(mesh(lathe([[0, -0.07], [0.23 * hip, -0.06], [0.315 * hip, -0.02], [0.32 * hip, 0.1], [0.305 * bend(1), 0.22], [0, 0.24]], SQ), shorts, 0, 0, 0));
  body.add(mesh(lathe(TORSO, SQ), kit, 0, 0, 0));
  // chest stripe: a thin band hugging the torso
  // torso radius at height y (linear between profile points), so the stripe and bib sit on the surface at any shape
  const torsoR = (y: number) => {
    for (let i = 1; i < TORSO.length; i++) {
      const [r0, y0] = TORSO[i - 1], [r1, y1] = TORSO[i];
      if (y <= y1) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
    }
    return 0;
  };
  const band = (y: number, out: number) => [torsoR(y) + out, y] as [number, number];
  body.add(mesh(lathe([band(0.46, 0.001), band(0.48, 0.012), band(0.52, 0.015), band(0.56, 0.014), band(0.58, 0.001)], SQ), trim, 0, 0, 0));
  const bibZ = (torsoR(0.47) + 0.006) * SQ;
  body.add(mesh(new RoundedBoxGeometry(0.02, 0.5, 0.02, 2, 0.008), mat(new THREE.Color(kitC).multiplyScalar(0.6)), 0, 0.5, bibZ)); // zip
  // printed race bib on the chest
  body.add(mesh(new RoundedBoxGeometry(0.24, 0.17, 0.024, 2, 0.01), mat(0xffffff, { map: bibTexture(kitC, trimC), roughness: 0.7 }), 0, 0.47, bibZ + 0.003, false));
  // smooth neck connecting torso to head
  body.add(mesh(new THREE.CylinderGeometry(0.135, 0.165, 0.2, 20), skin, 0, 0.88, 0));
  const collar = mesh(new THREE.TorusGeometry(0.16, 0.042, 10, 24), trim, 0, 0.84, 0.01);
  collar.rotation.x = Math.PI / 2 + 0.15;
  body.add(collar);

  // articulated arms: shoulder ball -> upper sleeve -> elbow joint -> forearm -> watch -> hand + thumb
  const arms: THREE.Group[] = [];
  const elbows: THREE.Group[] = [];
  for (const sx of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(sx * (0.29 + 0.11 * heft), 0.72, 0);
    arm.scale.set(limb, 1, limb);
    const shoulder = mesh(new THREE.SphereGeometry(0.132, 20, 14), kit, 0, 0, 0);
    shoulder.scale.set(1, 0.95, 1.02);
    arm.add(shoulder);
    arm.add(mesh(lathe([[0, 0.08], [0.115, 0.05], [0.124, -0.04], [0.118, -0.14], [0.105, -0.22], [0.092, -0.25], [0, -0.26]]), kit, 0, 0, 0));

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.25, 0);
    elbow.add(mesh(new THREE.SphereGeometry(0.088, 14, 10), skin, 0, 0, 0));
    elbow.add(mesh(lathe([[0.088, 0.01], [0.104, -0.01], [0.106, -0.04], [0.098, -0.06]]), trim, 0, 0, 0)); // cuff
    elbow.add(mesh(lathe([[0, 0.01], [0.082, -0.01], [0.078, -0.11], [0.074, -0.18], [0, -0.20]]), skin, 0, 0, 0));
    if (sx === -1) {
      // GPS running watch on the left wrist
      elbow.add(mesh(new THREE.CylinderGeometry(0.086, 0.086, 0.055, 16), mat(0x1b1e26, { roughness: 0.4 }), 0, -0.14, 0, false));
      elbow.add(mesh(new RoundedBoxGeometry(0.07, 0.045, 0.04, 2, 0.01), mat(0xff7a1a, { emissive: 0xff7a1a, emissiveIntensity: 0.45 }), 0, -0.14, 0.072, false));
    }
    const hand = mesh(new THREE.SphereGeometry(0.096, 20, 14), skin, 0, -0.23, 0.01);
    hand.scale.set(0.92, 1.08, 0.85);
    elbow.add(hand);
    // cute thumb on the inner side of the hand
    const thumb = mesh(new THREE.CapsuleGeometry(0.028, 0.05, 6, 8), skin, -sx * 0.075, -0.21, 0.045);
    thumb.rotation.z = sx * 0.55;
    thumb.rotation.x = -0.35;
    elbow.add(thumb);

    arm.add(elbow);
    arm.rotation.z = sx * 0.12;
    body.add(arm);
    arms.push(arm);
    elbows.push(elbow);
  }

  // softer, rounded vinyl-toy head (lathe instead of boxy RoundedBox)
  const head = new THREE.Group();
  head.position.y = 0.85;
  body.add(head);
  head.add(mesh(lathe(HEAD_PROFILE, 0.92, 40), skin, 0, 0, 0));
  // long hair falls over the ears, so they are hidden then
  if (L.hair !== 'long') for (const sx of [-1, 1]) head.add(mesh(new THREE.SphereGeometry(0.125, 14, 10), skin, sx * 0.52, 0.44, -0.02));
  // subtle nose for clear 3D side-profile silhouette
  const nose = mesh(new THREE.SphereGeometry(0.055, 12, 10), skin, 0, 0.37, 0.505);
  nose.scale.set(0.9, 0.8, 1.15);
  head.add(nose);

  // face
  const eyes: THREE.Object3D[] = [];
  const happyEyes = L.eyes === 'eyes_happy';
  for (const sx of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(sx * 0.2, 0.44, 0.475);
    if (happyEyes) {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.018, 6, 14, Math.PI), ink);
      eye.add(arc);
    } else {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 10), ink);
      ball.scale.set(0.85, L.eyes === 'eyes_focus' ? 0.9 : 1.45, 0.45);
      eye.add(ball);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), shine);
      glint.position.set(-0.018, 0.035, 0.025);
      eye.add(glint);
    }
    head.add(eye);
    eyes.push(eye);
    const brow = mesh(new RoundedBoxGeometry(0.13, 0.03, 0.03, 2, 0.012), mat(new THREE.Color(hairC).multiplyScalar(0.6)), sx * 0.2, 0.6, 0.48, false);
    if (L.eyes === 'eyes_focus' || p.mood === 'determined') brow.rotation.z = sx * -0.25;
    head.add(brow);
  }
  if (p.mood === 'happy') {
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.06, 16, Math.PI, Math.PI), mat(0x8e3b36));
    mouth.position.set(0, 0.28, 0.482);
    head.add(mouth);
  } else {
    const mouth = mesh(new RoundedBoxGeometry(0.1, 0.022, 0.02, 2, 0.01), ink, 0, 0.27, 0.48, false);
    head.add(mouth);
  }

  // ---------------------------------------------------------------------------------------------
  // hair: sculpted from the head's own profile, so it hugs the scalp at an even thickness with
  // no skin poking through and no gaps. Each style is one continuous shell with a closed, rolled
  // edge, chunky lock grooves and a scalloped fringe, plus rooted extras (crest, spikes, tail, bun, curls).
  const hairGroup = new THREE.Group();
  head.add(hairGroup);
  const style = L.hair;
  const swing: THREE.Object3D[] = [];
  const covered = L.headwear === 'hw_cap' || L.headwear === 'hw_beanie';
  const isLong = style === 'long';
  const SQZ = 0.92; // the head lathe is squashed front-to-back by this much

  // head profile, sampled by arc length (bottom -> top) with outward 2D normals
  type PP = { r: number; y: number; nr: number; ny: number };
  const sampleProfile = (long: boolean): PP[] => {
    const curve = new THREE.SplineCurve(HEAD_PROFILE.map(([r, y]) => new THREE.Vector2(r, y)));
    let pts = curve.getSpacedPoints(160).map((v) => new THREE.Vector2(Math.max(0, v.x), v.y));
    if (long) {
      // below the widest point the hair falls as a straight curtain instead of following the jaw
      const wi = pts.reduce((b, p, i) => (p.x > pts[b].x ? i : b), 0);
      const top = pts.slice(wi);
      const rMax = pts[wi].x;
      const curtain: THREE.Vector2[] = [];
      for (let y = -0.42; y < pts[wi].y; y += 0.02) {
        const u = (pts[wi].y - y) / (pts[wi].y + 0.42);
        curtain.push(new THREE.Vector2(rMax - 0.03 * u * u + 0.012 * Math.sin(u * Math.PI), y));
      }
      pts = [...curtain, ...top];
    }
    return pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const dr = b.x - a.x, dy = b.y - a.y;
      const l = Math.hypot(dr, dy) || 1;
      return { r: p.x, y: p.y, nr: dy / l, ny: -dr / l };
    });
  };
  const prof = sampleProfile(isLong);
  const yAt = (f: number) => {
    const i = Math.min(prof.length - 2, Math.max(0, Math.floor(f)));
    const k = f - i;
    const a = prof[i], b = prof[i + 1];
    return { r: a.r + (b.r - a.r) * k, y: a.y + (b.y - a.y) * k, nr: a.nr + (b.nr - a.nr) * k, ny: a.ny + (b.ny - a.ny) * k };
  };
  // fractional profile index where the head reaches height y (front half of the profile is monotonic)
  const indexOf = (y: number) => {
    for (let i = 0; i < prof.length - 1; i++) {
      if (prof[i + 1].y >= y) {
        const span = prof[i + 1].y - prof[i].y || 1;
        return i + Math.min(1, Math.max(0, (y - prof[i].y) / span));
      }
    }
    return prof.length - 1;
  };
  const surface = (a: number, f: number, pad: number) => {
    const p = yAt(f);
    const r = p.r + p.nr * pad, y = p.y + p.ny * pad;
    return new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r * SQZ);
  };
  const normalAt = (a: number, f: number) => {
    const p = yAt(f);
    return new THREE.Vector3(Math.sin(a) * p.nr, p.ny, Math.cos(a) * p.nr * SQZ).normalize();
  };

  const smooth = (e0: number, e1: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  type Cut = { front: number; side: number; back: number; locks: number; sweep: number; frame?: number };
  // hairline height (head space) for each angle around the head: 0 = face, PI = back
  const cutAt = (a: number, c: Cut) => {
    const t = Math.abs(a);
    const lock = c.locks > 0 ? c.locks * Math.pow(Math.abs(Math.sin(a * 4.5)), 1.4) : 0; // rounded lock tips
    const front = c.front + a * c.sweep + lock;
    let y: number;
    if (c.frame !== undefined) {
      // long hair: face-framing locks fall from the fringe down past the cheeks
      y = front + (c.frame - front) * smooth(0.82, 1.18, t);
      y = y + (c.back - y) * smooth(1.5, 2.2, t);
    } else {
      y = front + (c.side - front) * smooth(0.85, 1.45, t);
      y = y + (c.back - y) * smooth(1.75, 2.5, t);
    }
    if (c.frame !== undefined && t > 1.1) y += 0.045 * Math.pow(Math.abs(Math.sin(a * 6)), 1.2); // scalloped tips
    return y;
  };

  type ShellOpts = { cut: Cut; thick: number; lip: number; grooves: number; crown: number; maxY?: number };
  const shellGeo = ({ cut, thick, lip, grooves, crown, maxY }: ShellOpts) => {
    const A = 96, M = 44;
    const top = maxY !== undefined ? indexOf(maxY) : prof.length - 1;
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let i = 0; i <= A; i++) {
      const a = -Math.PI + (i / A) * Math.PI * 2;
      const f0 = Math.min(top - 1, indexOf(cutAt(a, cut)));
      for (let j = 0; j <= M + 1; j++) {
        // row 0 is the tucked-in underside of the rolled edge; rows 1..M+1 run from the edge to the crown
        const t = j === 0 ? 0 : Math.pow((j - 1) / M, 1.5);
        const f = f0 + (top - f0) * t + (j === 0 ? 0.6 : 0);
        const p = yAt(f);
        const dist = Math.abs(p.y - yAt(f0).y) + Math.abs(p.r - yAt(f0).r);
        const e = smooth(0, 0.1, dist);
        const fade = 1 - smooth(0.86, 0.99, p.y); // grooves converge and fade at the crown
        const groove = grooves * Math.pow(Math.cos(a * 9), 2) * fade;
        let pad = lip + (thick - lip) * e + groove * e + crown * smooth(0.55, 0.95, p.y);
        if (j === 0) pad = 0.004;
        const v = surface(a, f, pad);
        pos.push(v.x, v.y, v.z);
        uv.push(i / A, p.y);
      }
    }
    const R = M + 2;
    for (let i = 0; i < A; i++) {
      for (let j = 0; j < R - 1; j++) {
        const a0 = i * R + j, b0 = (i + 1) * R + j;
        idx.push(a0, b0, a0 + 1, b0, b0 + 1, a0 + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };

  // a soft, tapered lock (cone-like lathe) that curls backwards towards its tip
  const lockGeo = (profile: [number, number][], bend: number) => {
    const g = lathe(profile, 1, 20);
    const pa = g.attributes.position;
    const len = profile[profile.length - 1][1];
    for (let i = 0; i < pa.count; i++) {
      const u = pa.getY(i) / len;
      pa.setZ(i, pa.getZ(i) - bend * u * u * len);
    }
    g.computeVertexNormals();
    return g;
  };
  // place an object at a scalp point with its +Y along dir and its -Z (curl side) facing backwards
  const plant = (o: THREE.Object3D, at: THREE.Vector3, dir: THREE.Vector3) => {
    const y = dir.clone().normalize();
    const zRef = new THREE.Vector3(0, 0, 1);
    let z = zRef.sub(y.clone().multiplyScalar(y.z));
    if (z.lengthSq() < 1e-4) z = new THREE.Vector3(0, -1, 0).sub(y.clone().multiplyScalar(-y.y));
    z.normalize();
    const x = new THREE.Vector3().crossVectors(y, z).normalize();
    o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    o.position.copy(at);
    return o;
  };

  const hairDS = hair.clone();
  hairDS.side = THREE.DoubleSide;
  const hairDark = mat(new THREE.Color(hairC).multiplyScalar(0.82), { roughness: 0.75 });
  const buzzTex = stippleTexture(hairC);
  const buzzMat = mat(0xffffff, { map: buzzTex, bumpMap: buzzTex, bumpScale: 0.01, roughness: 0.88 });
  const coverMax = covered ? 0.68 : undefined;

  const CUTS: Record<string, Cut> = {
    short: { front: 0.7, side: 0.6, back: 0.2, locks: 0.07, sweep: 0.03 },
    spiky: { front: 0.72, side: 0.6, back: 0.22, locks: 0.06, sweep: 0 },
    buzz: { front: 0.8, side: 0.6, back: 0.22, locks: 0, sweep: 0 },
    mohawk: { front: 0.8, side: 0.6, back: 0.22, locks: 0, sweep: 0 },
    ponytail: { front: 0.78, side: 0.6, back: 0.26, locks: 0.025, sweep: 0.02 },
    bun: { front: 0.78, side: 0.6, back: 0.26, locks: 0.025, sweep: 0.02 },
    curly: { front: 0.74, side: 0.58, back: 0.22, locks: 0.03, sweep: 0 },
    long: { front: 0.7, side: 0.6, back: -0.4, locks: 0.07, sweep: 0.03, frame: 0.04 },
  };
  const cut = CUTS[style] ?? CUTS.short;
  // under a cap or beanie the hairline at the front tucks up under the brim
  // and the sides drop a little so hair shows between the cap edge and the ears
  const capCut: Cut = covered ? { ...cut, front: Math.max(cut.front, 0.62), side: Math.min(cut.side, 0.48), locks: 0 } : cut;

  if (style === 'buzz' || style === 'mohawk') {
    const shaved = style === 'mohawk' ? mat(new THREE.Color(hairC).lerp(new THREE.Color(skinC), 0.3), { roughness: 0.9 }) : buzzMat;
    hairGroup.add(mesh(shellGeo({ cut: capCut, thick: 0.014, lip: 0.008, grooves: 0, crown: 0, maxY: coverMax }), shaved, 0, 0, 0));
    if (style === 'mohawk' && !covered) {
      // one swept crest running from the forehead over the crown to the nape
      const f0 = indexOf(0.8), fTop = prof.length - 1, f1 = indexOf(0.3);
      const S = 40, C = 16;
      const pos: number[] = [], idx: number[] = [];
      for (let i = 0; i <= S; i++) {
        const s = i / S;
        // front half climbs the face side (a=0); back half descends the back (a=PI)
        const front = s < 0.4;
        const u = front ? s / 0.4 : (s - 0.4) / 0.6;
        const f = front ? f0 + (fTop - f0) * u : fTop + (f1 - fTop) * u;
        const a = front ? 0 : Math.PI;
        const base = surface(a, f, 0.0);
        const n = normalAt(a, f);
        const back = new THREE.Vector3(0, 0, -1).sub(n.clone().multiplyScalar(-n.z)).normalize();
        const env = Math.sin(Math.PI * s);
        const h = 0.06 + 0.17 * Math.pow(env, 0.8) * (1 - 0.3 * s);
        const w = 0.12 * Math.pow(env, 0.35);
        for (let k = 0; k < C; k++) {
          const ph = (k / C) * Math.PI * 2;
          const up = (1 + Math.sin(ph)) / 2; // 0 at the scalp, 1 at the crest's edge
          const lat = w * Math.cos(ph) * (1 - 0.55 * up * up);
          const v = base.clone()
            .add(n.clone().multiplyScalar(h * up - 0.02))
            .add(back.clone().multiplyScalar(0.07 * up * up))
            .add(new THREE.Vector3(lat, 0, 0));
          pos.push(v.x, v.y, v.z);
        }
      }
      for (let i = 0; i < S; i++) {
        for (let k = 0; k < C; k++) {
          const a0 = i * C + k, a1 = i * C + ((k + 1) % C), b0 = a0 + C, b1 = a1 + C;
          idx.push(a0, b0, a1, a1, b0, b1);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      hairGroup.add(mesh(g, hair, 0, 0, 0));
    }
  } else {
    const thick = style === 'spiky' ? 0.035 : style === 'curly' ? 0.04 : 0.05;
    hairGroup.add(mesh(
      shellGeo({ cut: capCut, thick, lip: 0.02, grooves: style === 'curly' ? 0 : 0.014, crown: covered ? 0 : 0.03, maxY: coverMax }),
      isLong ? hairDS : hair, 0, 0, 0,
    ));

    if (style === 'spiky' && !covered) {
      // chunky pointed locks rooted in the scalp, sweeping up and back
      const spikes: [number, number, number][] = [
        [-0.55, 0.84, 0.24], [-0.18, 0.86, 0.27], [0.18, 0.86, 0.27], [0.55, 0.84, 0.24],
        [-1.25, 0.86, 0.24], [1.25, 0.86, 0.24], [0, 0.985, 0.3],
        [-0.7, 0.94, 0.28], [0.7, 0.94, 0.28], [-2.2, 0.86, 0.26], [2.2, 0.86, 0.26], [Math.PI, 0.9, 0.27],
      ];
      for (const [a, y, len] of spikes) {
        const f = indexOf(y);
        const g = lockGeo([[0.12, 0], [0.11, len * 0.2], [0.075, len * 0.5], [0.03, len * 0.85], [0, len]], 0.35);
        const dir = normalAt(a, f).add(new THREE.Vector3(0, 1.1, -0.3));
        hairGroup.add(plant(mesh(g, hair, 0, 0, 0), surface(a, f, 0.0), dir));
      }
    }
    if (style === 'curly') {
      // tight curls sitting on the hair surface (half sunk in, so none float)
      const curlA = mat(hairC, { roughness: 0.78 });
      const curlGeo = new THREE.SphereGeometry(1, 16, 12);
      const N = 170;
      for (let i = 0; i < N; i++) {
        const a = ((i * 2.39996) % (Math.PI * 2)) - Math.PI;
        const yc = Math.min(covered ? 0.66 : 0.99, cutAt(a, capCut) + 0.03);
        const top = covered ? 0.66 : 0.985;
        if (yc >= top) continue;
        const y = yc + (top - yc) * Math.sqrt((i + 0.5) / N);
        const f = indexOf(y);
        const r = 0.06 + ((i * 7) % 5) * 0.006;
        const c = mesh(curlGeo, i % 3 === 0 ? hairDark : curlA, 0, 0, 0);
        plant(c, surface(a, f, thick + r * 0.1), normalAt(a, f));
        c.scale.set(r, r * 0.6, r); // flattened along the scalp normal so curls read as bumps, not balls
        hairGroup.add(c);
      }
    }
    if (style === 'ponytail') {
      const f = indexOf(covered ? 0.5 : 0.62);
      const tail = new THREE.Group();
      plant(tail, surface(Math.PI, f, 0.045), new THREE.Vector3(0, -0.15, -1));
      const tie = mesh(new THREE.TorusGeometry(0.075, 0.03, 10, 22), trim, 0, 0.02, 0);
      tie.rotation.x = Math.PI / 2;
      tail.add(tie);
      // the tail leaves the tie heading back, then falls and tapers to a soft tip
      const body = mesh(lockGeo([[0.075, 0], [0.13, 0.08], [0.155, 0.22], [0.13, 0.4], [0.07, 0.56], [0, 0.63]], -0.12), hair, 0, 0, 0);
      const holder = new THREE.Group();
      holder.position.y = 0.03;
      holder.rotation.x = 0.95; // bend the tail down behind the head
      holder.add(body);
      tail.add(holder);
      hairGroup.add(tail);
      swing.push(holder);
    }
    if (style === 'bun' && !covered) {
      const f = indexOf(0.9);
      const bun = new THREE.Group();
      plant(bun, surface(Math.PI * 0.92, f, 0.04), normalAt(Math.PI, f).add(new THREE.Vector3(0, 0.5, 0)));
      const tie = mesh(new THREE.TorusGeometry(0.13, 0.03, 10, 24), trim, 0, 0.02, 0);
      tie.rotation.x = Math.PI / 2;
      bun.add(tie);
      bun.add(mesh(lathe([[0, 0], [0.15, 0.02], [0.2, 0.11], [0.19, 0.2], [0.12, 0.27], [0, 0.29]], 1, 32), hair, 0, 0, 0));
      hairGroup.add(bun);
    }
  }

  // headwear
  const capGeo = (sy = 0.56) => {
    const g = new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.5);
    g.scale(0.585, sy, 0.525);
    return g;
  };
  const hw = L.headwear;
  if (hw === 'hw_headband' || hw === 'hw_visor') {
    const band = mesh(new THREE.TorusGeometry(0.56, 0.055, 10, 40), hw === 'hw_visor' ? trim : kit, 0, 0.74, 0);
    band.rotation.x = Math.PI / 2;
    band.scale.set(1, 0.88, 1);
    head.add(band);
    if (hw === 'hw_headband') {
      for (const r of [0.5, 0.9]) {
        const tail = mesh(new RoundedBoxGeometry(0.1, 0.36, 0.04, 2, 0.02), kit, -0.5, 0.6, -0.42);
        tail.rotation.set(0.3, 0, r);
        head.add(tail);
        swing.push(tail);
      }
    } else {
      const brim = mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.04, 28, 1, false, -Math.PI / 2, Math.PI), trim, 0, 0.74, 0.42);
      brim.scale.set(1.1, 1, 0.8);
      brim.rotation.x = 0.12;
      head.add(brim);
    }
  } else if (hw === 'hw_cap') {
    head.add(mesh(capGeo(0.6).scale(1.04, 1, 1.05), kit, 0, 0.62, -0.01));
    const brim = mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 28, 1, false, -Math.PI / 2, Math.PI), mat(new THREE.Color(kitC).multiplyScalar(0.75)), 0, 0.66, 0.42);
    brim.scale.set(1.15, 1, 0.9);
    brim.rotation.x = -0.12;
    head.add(brim);
    head.add(mesh(new THREE.SphereGeometry(0.06, 10, 8), trim, 0, 1.22, 0));
  } else if (hw === 'hw_beanie') {
    head.add(mesh(capGeo(0.72).scale(1.05, 1, 1.07), kit, 0, 0.6, -0.01));
    const cuff = mesh(new THREE.TorusGeometry(0.58, 0.08, 10, 40), trim, 0, 0.66, 0);
    cuff.rotation.x = Math.PI / 2;
    cuff.scale.set(1, 0.88, 1);
    head.add(cuff);
    head.add(mesh(new THREE.SphereGeometry(0.15, 14, 10), trim, 0, 1.36, 0));
  }

  // eyewear (with temple arms hugging the sides back to the ears)
  if (L.eyewear === 'ew_glasses') {
    for (const sx of [-1, 1]) {
      head.add(mesh(new THREE.TorusGeometry(0.1, 0.018, 8, 24), ink, sx * 0.2, 0.44, 0.49, false));
      // temple arms run from the lens edge back into the hair just above the ear (no tips poking out)
      const arm = mesh(new RoundedBoxGeometry(0.02, 0.02, 0.46, 2, 0.008), ink, sx * 0.43, 0.46, 0.25, false);
      arm.rotation.y = -sx * 0.3;
      head.add(arm);
    }
    head.add(mesh(new THREE.BoxGeometry(0.2, 0.02, 0.02), ink, 0, 0.46, 0.49, false));
  } else if (L.eyewear === 'ew_shades') {
    const shadesMat = mat(0x14131c, { roughness: 0.08, metalness: 0.7 });
    head.add(mesh(new RoundedBoxGeometry(0.68, 0.16, 0.06, 3, 0.05), shadesMat, 0, 0.44, 0.49, false));
    for (const sx of [-1, 1]) {
      const arm = mesh(new RoundedBoxGeometry(0.024, 0.03, 0.46, 2, 0.01), shadesMat, sx * 0.43, 0.46, 0.25, false);
      arm.rotation.y = -sx * 0.3;
      head.add(arm);
    }
  }

  return { root, ...makeDriver({ root, body, head, legs, knees, arms, elbows, blob, eyes, swing }, p, heft) };
}

type Action = 'idle' | 'run' | 'wave' | 'brake' | 'breath' | 'step';
type RigParts = {
  root: THREE.Object3D; body: THREE.Object3D; head: THREE.Object3D;
  legs: THREE.Object3D[]; knees: THREE.Object3D[]; arms: THREE.Object3D[]; elbows: THREE.Object3D[];
  blob: THREE.Object3D; eyes: THREE.Object3D[]; swing: THREE.Object3D[];
};

/**
 * The runner's motion: idle sway, wave, run cycle, braking step, catching breath and turning steps.
 * It poses a simple joint rig (legs/knees/arms/elbows/body/head groups). The built runner is that rig;
 * the downloaded model copies the rig's pose onto its skeleton every frame (see buildModelRunner).
 */
function makeDriver(parts: RigParts, p: Props, heft: number) {
  const { root, body, head, legs, knees, arms, elbows, blob, eyes, swing } = parts;
  // an action set by the stage's idle loop overrides the mood pose ('run' = full sprint, 'wave' = hello)
  let action: Action | null = null;
  let runSpeed = 0; // world units per second along the track
  let runPhase = 0; // stride cycle, advanced by distance so feet don't skate
  let runLean = 0; // sideways lean into the bend
  let actionProg = 0; // 0..1 progress through a timed action (brake, breath)
  let reactStart = -10;
  let lastT = 0;

  return {
    triggerReact() {
      reactStart = lastT;
    },
    setAction(a: Action | null, speed = 0, lean = 0, prog = 0) {
      action = a;
      actionProg = prog;
      runSpeed = a === 'run' ? speed : 0;
      runLean = a === 'run' ? lean : 0;
    },
    animate(t: number) {
      const dt = Math.min(0.05, Math.max(0, t - lastT));
      lastT = t;
      const run = action === 'run';
      // remember every animated joint value so the new pose can be eased in at the end of the frame
      type Num = Record<string, number>;
      const J: [Num, string][] = [];
      for (const o of [legs[0], legs[1]]) J.push([o.position as unknown as Num, 'y'], [o.rotation as unknown as Num, 'x'], [o.rotation as unknown as Num, 'y']);
      for (const o of [knees[0], knees[1], elbows[0], elbows[1]]) J.push([o.rotation as unknown as Num, 'x']);
      for (const o of [arms[0], arms[1]]) J.push([o.rotation as unknown as Num, 'x'], [o.rotation as unknown as Num, 'z']);
      for (const k of ['x', 'y', 'z']) J.push([body.rotation as unknown as Num, k], [head.rotation as unknown as Num, k]);
      J.push([body.position as unknown as Num, 'y'], [root.rotation as unknown as Num, 'z']);
      const prev: [Num, string, number][] = J.map(([o, k]) => [o, k, o[k]]);
      const wave = action ? action === 'wave' : p.mood === 'happy';
      const jog = !run && !action && p.mood === 'determined';
      const rate = run ? 10.5 : 7.2; // stride frequency
      const big = run ? 1.45 : 1; // stride size
      const rt = t - reactStart;
      const reacting = rt >= 0 && rt < 0.85;
      const rp = reacting ? rt / 0.85 : 0;
      const jump = reacting ? Math.sin(rp * Math.PI) * 0.42 : 0;

      // contact shadow stays on the track and shrinks slightly at jump peak
      const bScale = 1 - jump * 0.55;
      blob.scale.set(bScale, bScale, 1);

      const br = (Math.sin(t * 2) + 1) / 2;
      const bounce = jog ? Math.abs(Math.sin(t * rate)) * 0.065 * big : wave ? Math.abs(Math.sin(t * 3.6)) * 0.03 : 0;

      body.position.y = 0.7 + br * 0.015 + bounce + jump;
      body.rotation.x = run ? 0.16 : jog ? 0.07 : 0;
      body.rotation.z = !jog && !reacting ? Math.sin(t * 1.1) * 0.025 : 0;
      body.scale.set(1 + br * 0.01, 1 - br * 0.005, 1 + br * 0.01);

      // articulated legs & knees: bend naturally on jump and jog stride
      if (reacting) {
        const tuck = Math.sin(rp * Math.PI);
        legs[0].position.y = 0.7 + jump;
        legs[1].position.y = 0.7 + jump;
        legs[0].rotation.x = -0.35 * tuck;
        legs[1].rotation.x = -0.35 * tuck;
        knees[0].rotation.x = 0.7 * tuck;
        knees[1].rotation.x = 0.7 * tuck;
      } else if (jog) {
        const ph = t * rate;
        const stride = Math.sin(ph) * 0.45 * big;
        legs[0].position.y = 0.7 + bounce * 0.5;
        legs[1].position.y = 0.7 + bounce * 0.5;
        legs[0].rotation.x = stride;
        legs[1].rotation.x = -stride;
        // trailing/lifted leg bends at the knee
        knees[0].rotation.x = Math.max(0.08, Math.sin(ph + 1.1) * 0.65 * big);
        knees[1].rotation.x = Math.max(0.08, Math.sin(ph + Math.PI + 1.1) * 0.65 * big);
      } else {
        legs[0].position.y = 0.7 + bounce * 0.5;
        legs[1].position.y = 0.7 + bounce * 0.5;
        legs[0].rotation.x = Math.sin(t * 1.1) * 0.04;
        legs[1].rotation.x = -Math.sin(t * 1.1) * 0.04;
        knees[0].rotation.x = 0.04;
        knees[1].rotation.x = 0.04;
      }

      head.rotation.z = Math.sin(t * 1.3) * 0.04;
      head.rotation.x = (jog ? -0.05 : 0) + Math.sin(t * 0.9) * 0.03;

      // articulated arms & elbows: fist-pump on tap, 90-deg runner carry when jogging, natural wave when happy
      if (reacting) {
        const lift = Math.sin(rp * Math.PI) * 2.25;
        arms[0].rotation.z = -0.15 - lift;
        arms[1].rotation.z = 0.15 + lift;
        arms[0].rotation.x = -0.2 * Math.sin(rp * Math.PI);
        arms[1].rotation.x = -0.2 * Math.sin(rp * Math.PI);
        elbows[0].rotation.x = -0.45 * Math.sin(rp * Math.PI);
        elbows[1].rotation.x = -0.45 * Math.sin(rp * Math.PI);
      } else if (jog) {
        const pump = Math.sin(t * rate) * 0.55 * big;
        arms[0].rotation.z = -0.18;
        arms[1].rotation.z = 0.18;
        arms[0].rotation.x = -pump;
        arms[1].rotation.x = pump;
        elbows[0].rotation.x = -1.05 - pump * 0.25;
        elbows[1].rotation.x = -1.05 + pump * 0.25;
      } else {
        arms[0].rotation.z = -0.12 - Math.sin(t * 2 + 1) * 0.05;
        arms[0].rotation.x = 0;
        elbows[0].rotation.x = -0.14 - Math.sin(t * 2) * 0.04;
        arms[1].rotation.z = wave ? 2.15 + Math.sin(t * 6) * 0.25 : 0.12 + Math.sin(t * 2 + 1) * 0.05;
        arms[1].rotation.x = wave ? -0.25 : 0;
        elbows[1].rotation.x = wave ? -0.35 + Math.sin(t * 6) * 0.2 : -0.14 - Math.sin(t * 2) * 0.04;
      }

      // ---- action poses from the stage's idle loop (override the poses above)
      if (action === 'run') {
        // cadence-based cycle: cadence rises a little with speed, stride length (amplitude) a lot,
        // so the feet stay planted at every speed and never slide
        const sp = Math.min(1, runSpeed / 11.5);
        const cadence = runSpeed > 0.05 ? 1.7 + 1.1 * sp : 0; // stride cycles per second
        runPhase += cadence * dt * Math.PI * 2;
        const strideLen = cadence > 0 ? runSpeed / cadence : 0; // world units per cycle
        const k = Math.min(1, Math.max(runSpeed > 0.05 ? 0.3 : 0, strideLen / 4.2));
        const ph = runPhase;
        const leg = (p: number, i: number) => {
          legs[i].rotation.x = (-0.92 * Math.sin(p) - 0.2) * k; // thigh: negative = forward knee drive
          const swing = Math.pow(Math.max(0, Math.cos(p - 0.2)), 1.6); // knee folds high in the swing
          const stance = Math.max(0, -Math.cos(p)) * 0.22; // knee gives a little on landing
          knees[i].rotation.x = 0.06 + (0.25 + 1.45 * swing + stance) * k;
        };
        leg(ph, 0);
        leg(ph + Math.PI, 1);
        // two bounces per cycle: lowest at mid-stance, airborne between steps (flight phase)
        const bob = (0.085 * Math.pow(Math.sin(ph), 2) - 0.03) * k;
        legs[0].position.y = legs[1].position.y = 0.7 + bob;
        body.position.y = 0.7 + bob;
        body.rotation.x = 0.05 + 0.13 * sp + 0.03 * Math.cos(ph * 2) * k;
        body.rotation.z = 0;
        const twist = 0.16 * Math.sin(ph) * k; // shoulders counter-rotate against the hips
        body.rotation.y = twist;
        legs[0].rotation.y = legs[1].rotation.y = -twist * 0.6;
        head.rotation.y = -twist * 0.9;
        head.rotation.x = -0.12 * sp + 0.025 * Math.sin(ph * 2);
        head.rotation.z = 0;
        const armA = 0.25 + 0.5 * k; // arms swing opposite their legs, bent about 90 degrees
        arms[0].rotation.x = armA * Math.sin(ph);
        arms[1].rotation.x = -armA * Math.sin(ph);
        arms[0].rotation.z = -0.16;
        arms[1].rotation.z = 0.16;
        elbows[0].rotation.x = -1.25 - 0.3 * k * Math.max(0, -Math.sin(ph));
        elbows[1].rotation.x = -1.25 - 0.3 * k * Math.max(0, Math.sin(ph));
        root.rotation.z = runLean * sp;
      } else if (action === 'brake') {
        // lead leg plants forward, the trailing leg comes through, the body sits back then rises to a stand
        const plant = Math.min(1, actionProg / 0.35);
        const settle = Math.max(0, (actionProg - 0.35) / 0.65);
        const s = 1 - settle * settle * (3 - 2 * settle); // 1 while braking -> 0 when standing
        legs[0].rotation.x = -0.55 * s * plant;
        knees[0].rotation.x = 0.06 + 0.3 * s;
        legs[1].rotation.x = 0.4 * s * plant;
        knees[1].rotation.x = 0.06 + 0.75 * s;
        const dip = -0.07 * s * plant;
        legs[0].position.y = legs[1].position.y = 0.7 + dip;
        body.position.y = 0.7 + dip;
        body.rotation.x = -0.14 * s * plant + 0.12 * settle * (1 - settle) * 4 * 0.25;
        body.rotation.y = body.rotation.z = 0;
        legs[0].rotation.y = legs[1].rotation.y = 0;
        head.rotation.set(0.08 * s, 0, 0);
        arms[0].rotation.x = arms[1].rotation.x = -0.5 * s; // arms come forward for balance
        arms[0].rotation.z = -0.25 * s - 0.1;
        arms[1].rotation.z = 0.25 * s + 0.1;
        elbows[0].rotation.x = elbows[1].rotation.x = -0.2 - 0.7 * s;
        root.rotation.z = 0;
      } else if (action === 'breath') {
        // hands on knees, heavy breathing, then straighten up
        const up = Math.max(0, (actionProg - 0.72) / 0.28);
        const s = 1 - up * up * (3 - 2 * up);
        const pant = Math.sin(t * 9) * 0.5 + 0.5;
        legs[0].rotation.x = legs[1].rotation.x = -0.28 * s;
        knees[0].rotation.x = knees[1].rotation.x = 0.06 + 0.5 * s;
        legs[0].rotation.y = legs[1].rotation.y = 0;
        const crouch = -0.07 * s;
        legs[0].position.y = legs[1].position.y = 0.7 + crouch;
        body.position.y = 0.7 + crouch + pant * 0.012 * s;
        body.rotation.x = (0.48 + pant * 0.04) * s;
        body.rotation.y = body.rotation.z = 0;
        body.scale.set(1 + pant * 0.025 * s, 1, 1 + pant * 0.025 * s);
        head.rotation.set(-0.38 * s, 0, 0); // looks up while bent over
        arms[0].rotation.x = arms[1].rotation.x = -0.75 * s;
        arms[0].rotation.z = -0.12 - 0.1 * s;
        arms[1].rotation.z = 0.12 + 0.1 * s;
        elbows[0].rotation.x = elbows[1].rotation.x = -0.14 - 0.1 * s;
        root.rotation.z = 0;
      } else if (action === 'step') {
        // small marching steps while turning on the spot
        const ph = t * 2.4 * Math.PI * 2;
        const lift = (i: number) => Math.max(0, Math.sin(ph + i * Math.PI));
        legs[0].rotation.x = -0.32 * lift(0);
        legs[1].rotation.x = -0.32 * lift(1);
        knees[0].rotation.x = 0.06 + 0.6 * lift(0);
        knees[1].rotation.x = 0.06 + 0.6 * lift(1);
        legs[0].rotation.y = legs[1].rotation.y = 0;
        body.rotation.y = 0;
        head.rotation.y = 0;
        root.rotation.z = 0;
      } else {
        body.rotation.y = 0;
        legs[0].rotation.y = legs[1].rotation.y = 0;
        head.rotation.y = 0;
        root.rotation.z = 0;
      }

      // ease every joint towards its new pose so switching actions never snaps
      const a = 1 - Math.exp(-dt * (action === 'run' ? 40 : 11));
      for (const [o, key, v0] of prev) {
        const target = o[key];
        o[key] = v0 + (target - v0) * a;
      }

      // blink every ~4 s
      const bp = t % 4;
      const sleepy = 1 - 0.6 * clamp01((heft - 0.5) * 2); // eyelids droop in couch mode and beyond
      const s = bp > 3.85 ? 0.12 : sleepy;
      eyes.forEach((e) => { e.scale.y = s; });
      swing.forEach((o, i) => {
        const baseRz = (o.userData.rz ?? (o.userData.rz = o.rotation.z)) as number;
        o.rotation.z = baseRz + (run ? Math.sin(runPhase * 2 + i) * 0.14 : Math.sin(t * (jog ? 5.5 : 1.8) + i) * (jog ? 0.12 : 0.06));
      });
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Headshots: a still 3D portrait of a runner's head, for lists and profile bubbles where a live
// WebGL canvas per row would be too heavy. One shared offscreen renderer, results cached by look.

let shotRenderer: THREE.WebGLRenderer | null = null;
const shotCache = new Map<string, string>();

export function renderHeadshot(p: Omit<Props, 'mood' | 'variant' | 'style'>, px = 192): string | null {
  const useModel = !!modelScene;
  if (!useModel) loadModel();
  const key = JSON.stringify([p.layers, p.kit, p.kitTrim, Math.round((p.fitness ?? 0) * 20) / 20, px, useModel]);
  const hit = shotCache.get(key);
  if (hit) return hit;
  try {
    if (!shotRenderer) {
      shotRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      shotRenderer.toneMapping = THREE.ACESFilmicToneMapping;
      shotRenderer.toneMappingExposure = 1.05;
      shotRenderer.outputColorSpace = THREE.SRGBColorSpace;
      shotRenderer.setPixelRatio(1);
    }
    shotRenderer.setSize(px, px, false);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0x9bb0ff, 0x3a2420, 1.2));
    const keyLight = new THREE.DirectionalLight(0xffd9b0, 2.3);
    keyLight.position.set(2.5, 4, 5);
    const fill = new THREE.DirectionalLight(0xfff0e0, 1.2);
    fill.position.set(-2, 2.5, 6);
    const rim = new THREE.DirectionalLight(0xff9a5a, 1.4);
    rim.position.set(-4, 3, -4);
    scene.add(keyLight, fill, rim);
    const runner = useModel ? buildModelRunner({ ...p, mood: 'neutral' }) : buildRunner({ ...p, mood: 'neutral' });
    runner.animate(0); // pose the model (arms down) before the shot
    scene.add(runner.root);
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    if (useModel) {
      camera.position.set(0.32, 2.4, 1.55);
      camera.lookAt(0, 2.25, 0);
    } else {
      camera.position.set(0.55, 2.12, 3.15);
      camera.lookAt(0, 2.02, 0);
    }
    shotRenderer.render(scene, camera);
    const url = shotRenderer.domElement.toDataURL('image/png');
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      mats.forEach((x) => { (x as THREE.MeshStandardMaterial).map?.dispose(); x.dispose(); });
    });
    shotCache.set(key, url);
    return url;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------------------------
// Downloaded runner: "Creative Characters FREE" by ithappy (royalty-free), a skinned glTF with a
// humanoid skeleton and a set of swappable outfit pieces. It has no animation clips, so the same
// motion driver as the built runner poses an invisible joint rig, and every frame that pose is
// copied onto the model's bones as rotations about the character's own axes.
//
// Customisation: kit / trim / skin / shoes / hair colours recolour the model's pieces; the pack's
// two hair pieces, faces and glasses are picked from the layers; hairstyles and headwear the pack
// doesn't have are modelled here and pinned to the head bone. Fitness rounds the belly (vertices)
// and thickens hips, thighs and arms (bone scale).

const MODEL_URL = '/models/runner.glb';
let modelScene: THREE.Group | null = null;
let modelPromise: Promise<THREE.Group> | null = null;
const modelListeners = new Set<() => void>();
function loadModel() {
  if (!modelPromise) {
    modelPromise = new GLTFLoader().loadAsync(MODEL_URL).then((g) => {
      modelScene = g.scene;
      modelListeners.forEach((f) => f());
      return g.scene;
    });
    modelPromise.catch((e) => { modelPromise = null; console.warn('runner model failed to load', e); });
  }
  return modelPromise;
}
if (typeof window !== 'undefined') loadModel();

/** true once the downloaded runner has loaded (re-renders the caller when it arrives) */
export function useModelReady() {
  const [ready, setReady] = useState(!!modelScene);
  useEffect(() => {
    if (modelScene) return;
    const f = () => setReady(true);
    modelListeners.add(f);
    loadModel();
    return () => { modelListeners.delete(f); };
  }, []);
  return ready;
}

const MODEL_SCALE = 1.36; // the model is 1.83 m tall; this matches the built runner's height on screen
// the head, in the model's own units (bind pose): centre and radii of the skull
const HC = new THREE.Vector3(0, 1.712, -0.008);
const HR = new THREE.Vector3(0.132, 0.15, 0.148);

const smoothstep = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** Push the trunk out into a belly and love handles (bind-pose vertices, model units). */
function roundTrunk(geo: THREE.BufferGeometry, heft: number) {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (Math.abs(x) > 0.32 || y < 0.6 || y > 1.5) continue;
    const w = Math.exp(-Math.pow((y - 1.0) / 0.27, 2));
    const dz = z + 0.02, len = Math.hypot(x, dz) || 1;
    const front = smoothstep(-0.04, 0.13, z);
    const out = heft * w * (0.05 + 0.1 * Math.pow(front, 1.5));
    pos.setXYZ(i, x + (x / len) * out, y - heft * 0.015 * w * front, z + (dz / len) * out);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
}

/** Sculpt the male base into a female build: bust, narrower waist, wider hips (bind-pose vertices, model units). */
function feminize(geo: THREE.BufferGeometry) {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const g = (v: number, c: number, s: number) => Math.exp(-Math.pow((v - c) / s, 2));
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), z = pos.getZ(i);
    const y = pos.getY(i);
    if (Math.abs(x) > 0.3 || y < 0.6 || y > 1.5) continue;
    const trunk = 1 - smoothstep(0.17, 0.3, Math.abs(x)) * smoothstep(1.3, 1.42, y); // leave the T-pose arms alone
    const waist = g(y, 1.08, 0.12), hips = g(y, 0.84, 0.11) * smoothstep(0.64, 0.78, y);
    x *= 1 + trunk * (0.22 * hips - 0.2 * waist);
    z *= 1 + trunk * (0.1 * hips - 0.08 * waist);
    // bust: two soft rounds on the chest, pushed forward
    if (z > -0.02) {
      const front = smoothstep(-0.02, 0.1, z);
      const b = g(Math.abs(x), 0.075, 0.06) * g(y, 1.25, 0.07) * front * trunk;
      z += 0.075 * b;
      x += Math.sign(x) * 0.006 * b;
    }
    pos.setX(i, x);
    pos.setZ(i, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
}

/** Thinner, more arched brows on the pack's face pieces (brows are the strokes above the eyes). */
function softenBrows(geo: THREE.BufferGeometry) {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    if (y < 1.684) continue;
    const mid = 1.7 + 0.008 * (1 - Math.pow((Math.abs(x) - 0.045) / 0.03, 2)); // arch peaks over the eye
    pos.setY(i, mid + (y - 1.7) * 0.5);
  }
  pos.needsUpdate = true;
}

/** Hairstyles and headwear the pack doesn't include, built in model space around the head. */
function headExtras(L: Required<Layers>, hairHex: string, kitHex: string, trimHex: string, female: boolean) {
  const hairMat = mat(hairHex, { roughness: 0.75 });
  const kitMat = mat(kitHex, { roughness: 0.6 });
  const trimMat = mat(trimHex, { roughness: 0.55 });
  const out: THREE.Object3D[] = [];
  const at = (m: THREE.Mesh, x: number, y: number, z: number) => { m.position.set(x, y, z); m.castShadow = true; out.push(m); return m; };
  // a point on the skull at angle a over the top (0 = crown, + = towards the back) and side angle b
  const onSkull = (a: number, b = 0, pad = 0) => new THREE.Vector3(
    Math.sin(b) * (HR.x + pad), HC.y + Math.cos(a) * Math.cos(b) * (HR.y + pad), HC.z - Math.sin(a) * Math.cos(b) * (HR.z + pad));
  const dome = (sx: number, sy: number, sz: number, m: THREE.Material, open = 0.5) => {
    const d = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI * open), m);
    d.scale.set(sx, sy, sz);
    return d;
  };
  const covered = L.headwear === 'hw_cap' || L.headwear === 'hw_beanie';

  // hair
  if (L.hair === 'buzz' || L.hair === 'mohawk') {
    if (!covered) {
      const cap = at(dome(HR.x + 0.006, HR.y + 0.004, HR.z + 0.006, hairMat, 0.42), HC.x, HC.y, HC.z);
      cap.rotation.x = -0.28; // hairline sits back from the forehead
    }
  }
  if (L.hair === 'mohawk' && !covered) {
    for (let k = 0; k < 9; k++) {
      const a = -0.55 + k * 0.33;
      const p = onSkull(a, 0, 0.02);
      const blade = at(new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.11 - k * 0.006, 0.07), hairMat), p.x, p.y, p.z);
      blade.rotation.x = -a;
    }
  }
  if (L.hair === 'spiky' && !covered) {
    for (let k = 0; k < 11; k++) {
      const a = -0.5 + (k % 4) * 0.45, b = (Math.floor(k / 4) - 1) * 0.45;
      const p = onSkull(a, b, 0.0);
      const n = p.clone().sub(HC).normalize();
      const spike = at(new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.11, 6), hairMat), p.x, p.y, p.z);
      spike.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
    }
  }
  if (L.hair === 'ponytail') {
    const tail = at(new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.2, 6, 12), hairMat), 0, 1.66, -0.19);
    tail.rotation.x = 0.45;
    const tie = at(new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.012, 8, 16), trimMat), 0, 1.75, -0.16);
    tie.rotation.x = Math.PI / 2 + 0.45;
  }
  if (L.hair === 'bun' && L.headwear !== 'hw_beanie') {
    at(new THREE.Mesh(new THREE.SphereGeometry(0.068, 18, 14), hairMat), 0, covered ? 1.79 : 1.83, -0.13);
  }
  if (L.hair === 'long') {
    const curtain = at(new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.16, 0.34, 24, 1, true, Math.PI * 0.5, Math.PI), hairMat), 0, 1.6, -0.025);
    (curtain.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    curtain.scale.z = 1.05;
  }

  // lashes: two little flicks at the outer top corner of each eye
  if (female && L.eyes !== 'eyes_happy') {
    const lashMat = mat(0x1e1824, { roughness: 0.4 });
    for (const sx of [-1, 1]) {
      for (const k of [0, 1]) {
        const l = at(new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.004, 0.004), lashMat), sx * (0.05 + k * 0.004), 1.674 + k * 0.006, 0.121 - k * 0.003);
        l.rotation.z = sx * (0.5 + k * 0.35);
        l.rotation.y = -sx * 0.4;
      }
    }
  }

  // headwear
  if (L.headwear === 'hw_headband' || L.headwear === 'hw_visor') {
    const band = at(new THREE.Mesh(new THREE.TorusGeometry(1, 0.13, 8, 40), L.headwear === 'hw_visor' ? kitMat : trimMat), HC.x, 1.765, HC.z);
    band.rotation.x = Math.PI / 2 - 0.12;
    band.scale.set(HR.x + 0.012, HR.z + 0.016, 0.16);
  }
  if (L.headwear === 'hw_cap' || L.headwear === 'hw_visor') {
    const brim = at(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.014, 24, 1, false, -Math.PI / 2, Math.PI), L.headwear === 'hw_cap' ? trimMat : kitMat), 0, 1.77, HC.z + HR.z - 0.03);
    brim.rotation.x = 0.28; // peak dips down over the eyes
    brim.scale.z = 0.95;
  }
  if (L.headwear === 'hw_cap') {
    const crown = at(dome(HR.x + 0.02, HR.y - 0.01, HR.z + 0.02, kitMat, 0.55), HC.x, HC.y + 0.03, HC.z);
    crown.rotation.x = -0.12;
    at(new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), trimMat), 0, HC.y + 0.03 + HR.y - 0.012, HC.z + 0.015);
  }
  if (L.headwear === 'hw_beanie') {
    at(dome(HR.x + 0.02, HR.y + 0.012, HR.z + 0.02, kitMat), HC.x, HC.y + 0.01, HC.z);
    const cuff = at(new THREE.Mesh(new THREE.TorusGeometry(1, 0.15, 10, 40), trimMat), HC.x, HC.y + 0.02, HC.z);
    cuff.rotation.x = Math.PI / 2;
    cuff.scale.set(HR.x + 0.022, HR.z + 0.024, 0.15);
    at(new THREE.Mesh(new THREE.SphereGeometry(0.032, 14, 10), trimMat), 0, HC.y + HR.y + 0.035, HC.z);
  }
  return out;
}

function buildModelRunner(p: Props) {
  const L = resolve(p.layers);
  const heft = heftOf(p);
  const female = L.body === 'body_f';
  const kitC = p.kit ?? item(L.kit, 'kit').value!;
  const trimC = p.kitTrim ?? '#F4EFE6';
  const hairC = item(L.hairColor, 'hairColor').value!;
  const root = new THREE.Group();

  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.5 * (1 + 0.2 * heft), 1.1), new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.03;
  root.add(blob);

  // an invisible joint rig, laid out like the built runner, for the motion driver to pose
  const g = () => new THREE.Group();
  const body = g(), head = g();
  body.position.y = 0.7;
  const legs = [g(), g()], knees = [g(), g()], arms = [g(), g()], elbows = [g(), g()];
  legs.forEach((l) => { l.position.y = 0.7; });
  arms.forEach((a, i) => { a.rotation.z = (i ? 1 : -1) * (0.12 + 0.3 * heft); }); // rounder bodies hold their arms out a bit
  const drv = makeDriver({ root, body, head, legs, knees, arms, elbows, blob, eyes: [], swing: [] }, p, heft);

  // which of the pack's pieces to show
  const face = p.mood === 'happy' || L.eyes === 'eyes_happy' ? 'Male_emotion_happy_002'
    : p.mood === 'determined' || L.eyes === 'eyes_focus' ? 'Male_emotion_angry_003' : 'Male_emotion_usual_001';
  const coveredTop = L.headwear === 'hw_cap' || L.headwear === 'hw_beanie';
  const hairPiece = L.hair === 'buzz' || L.hair === 'mohawk' || L.headwear === 'hw_beanie' ? null
    : L.hair === 'curly' ? 'Hairstyle_male_010' : 'Hairstyle_male_012';
  const glasses = L.eyewear === 'ew_glasses' ? 'Glasses_004' : L.eyewear === 'ew_shades' ? 'Glasses_006' : null;
  const show = new Set(['Body_010', 'T_Shirt_009', 'Shorts_003', 'Socks_008', 'Shoe_Sneakers_009', face, hairPiece, glasses].filter(Boolean) as string[]);
  // flat recolours (the model uses one colour-palette texture for everything)
  const flat: Record<string, string> = { Body_010: item(L.skin, 'skin').value!, T_Shirt_009: kitC, Socks_008: trimC };
  if (hairPiece) flat[hairPiece] = hairC;
  const tint: Record<string, string> = { Shoe_Sneakers_009: item(L.shoes, 'shoes').value! };
  const ROUNDED = new Set(['Body_010', 'T_Shirt_009', 'Shorts_003']);

  type Bone = THREE.Object3D;
  let bones: Record<string, Bone> | null = null;
  const rest = new Map<Bone, { q: THREE.Quaternion; p: THREE.Vector3; s: THREE.Vector3 }>();
  const armDown = new Map<Bone, THREE.Quaternion>(); // model-space turn from the T-pose to arms hanging down
  const model = new THREE.Group();
  model.scale.setScalar(MODEL_SCALE * (female ? 0.97 : 1));
  root.add(model);
  let disposed = false;

  const setup = (src: THREE.Group) => {
    if (disposed || bones) return;
    const scene = cloneSkinned(src) as THREE.Group; // each stage needs its own skeleton
    const skel = scene.getObjectByName('Skeleton') ?? scene;
    for (const piece of [...skel.children]) {
      if (piece.name === 'Root') continue;
      if (!show.has(piece.name)) { piece.removeFromParent(); continue; }
      piece.traverse((o) => {
        const m = o as THREE.SkinnedMesh;
        if (!m.isMesh) return;
        m.castShadow = true;
        m.receiveShadow = true;
        m.frustumCulled = false; // bones move it outside its bind-pose bounds
        if ((female || heft > 0) && ROUNDED.has(piece.name)) {
          m.geometry = m.geometry.clone();
          if (female) feminize(m.geometry);
          if (heft > 0) roundTrunk(m.geometry, heft);
        }
        if (female && piece.name.startsWith('Male_emotion')) { m.geometry = m.geometry.clone(); softenBrows(m.geometry); }
        const mats = (Array.isArray(m.material) ? m.material : [m.material]).map((mt) => {
          const c = (mt as THREE.MeshStandardMaterial).clone();
          if (flat[piece.name] && c.name !== 'Glass') { c.map = null; c.color.set(flat[piece.name]); c.roughness = piece.name === 'Body_010' ? 0.5 : 0.75; }
          if (tint[piece.name]) c.color.set(tint[piece.name]);
          return c;
        });
        m.material = Array.isArray(m.material) ? mats : mats[0];
      });
    }
    // a cap squashes the hair: hide the top of the hair piece under the crown
    if (coveredTop && hairPiece) {
      skel.getObjectByName(hairPiece)?.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.geometry = m.geometry.clone().translate(-HC.x, -HC.y, -HC.z).scale(0.97, 0.86, 0.97).translate(HC.x, HC.y, HC.z);
      });
    }
    const b: Record<string, Bone> = {};
    scene.traverse((o) => { if ((o as THREE.Bone).isBone) b[o.name] = o; });
    model.add(scene);
    // hairstyles / headwear the pack lacks ride on the head bone
    for (const e of headExtras(L, hairC, kitC, trimC, female)) { model.add(e); }
    model.updateMatrixWorld(true);
    for (const e of [...model.children]) if (e !== scene) b.Head.attach(e);
    // narrower shoulders: the upper arms sit closer in (moving the bones pulls the skin with them)
    if (female) for (const side of ['Left', 'Right']) { b[`${side}Arm`].position.multiplyScalar(0.8); b[`${side}Arm`].updateMatrixWorld(true); }
    for (const o of Object.values(b)) rest.set(o, { q: o.quaternion.clone(), p: o.position.clone(), s: o.scale.clone() });
    // arms: shortest turn from where each upper arm points in the T-pose to straight down
    const inv = model.getWorldQuaternion(new THREE.Quaternion()).invert();
    for (const side of ['Left', 'Right']) {
      const a = b[`${side}Arm`].getWorldPosition(new THREE.Vector3());
      const f = b[`${side}ForeArm`].getWorldPosition(new THREE.Vector3());
      const dir = f.sub(a).applyQuaternion(inv).normalize();
      armDown.set(b[`${side}Arm`], new THREE.Quaternion().setFromUnitVectors(dir, new THREE.Vector3(0, -1, 0)));
    }
    bones = b;
  };
  if (modelScene) setup(modelScene);
  else loadModel().then(setup).catch(() => { /* only the contact shadow shows */ });

  // rotate a bone by a model-space rotation (applied on top of what its parents already did)
  const tmpQ = new THREE.Quaternion(), parentQ = new THREE.Quaternion(), modelInv = new THREE.Quaternion();
  const turn = (bone: Bone, q: THREE.Quaternion) => {
    bone.parent!.getWorldQuaternion(parentQ);
    parentQ.premultiply(modelInv); // parent's rotation within the model
    tmpQ.copy(parentQ).invert().multiply(q).multiply(parentQ);
    bone.quaternion.premultiply(tmpQ);
    bone.updateMatrixWorld(true);
  };
  const eq = new THREE.Quaternion();
  const eul = new THREE.Euler(), eul2 = new THREE.Euler();
  const turnE = (bone: Bone, r: THREE.Euler, k = 1) => turn(bone, eq.setFromEuler(eul.set(r.x * k, r.y * k, r.z * k)));

  // out of shape: wider hips, thicker thighs and upper arms (bones scale across, never along, their length)
  const across = (bone: Bone, k: number) => { bone.scale.x *= k; bone.scale.z *= k; };
  const hipW = 1 + 0.12 * heft, thigh = 1 + 0.3 * heft, calf = 1 + 0.12 * heft, upper = 1 + 0.28 * heft, fore = 1 + 0.12 * heft;

  return {
    root,
    triggerReact: drv.triggerReact,
    setAction: drv.setAction,
    animate(t: number) {
      drv.animate(t);
      if (!bones) return;
      const b = bones;
      for (const [o, r] of rest) { o.quaternion.copy(r.q); o.position.copy(r.p); o.scale.copy(r.s); }
      if (female) {
        // slimmer neck and arms
        across(b.Neck, 0.88);
        across(b.Head, 1 / 0.88);
        for (const side of ['Left', 'Right']) { across(b[`${side}Arm`], 0.88); across(b[`${side}ForeArm`], 0.95 / 0.88); across(b[`${side}Hand`], 0.92 / 0.95); }
      }
      if (heft > 0) {
        across(b.Hips, hipW);
        across(b.Spine, 1 / hipW);
        for (const side of ['Left', 'Right']) {
          across(b[`${side}UpLeg`], thigh / hipW);
          across(b[`${side}Leg`], calf / thigh);
          across(b[`${side}Arm`], upper);
          across(b[`${side}ForeArm`], fore / upper);
        }
      }
      // breathing chest
      const br = body.scale.x - 1;
      across(b.Spine1, 1 + br);
      model.updateMatrixWorld(true);
      model.getWorldQuaternion(modelInv).invert();
      // hips carry the body's bob and crouch (rig units -> model units; the Root bone has no transform)
      b.Hips.position.y += ((body.position.y - 0.7) * 0.79) / 0.7;
      b.Hips.updateMatrixWorld(true);
      turnE(b.Spine, body.rotation);
      turnE(b.Neck, head.rotation, 0.5);
      turnE(b.Head, head.rotation, 0.5);
      // rig index 0 is the character's right side, 1 its left
      (['Right', 'Left'] as const).forEach((side, i) => {
        turn(b[`${side}Arm`], armDown.get(b[`${side}Arm`])!);
        // the built runner's big head means a raised arm only needs ~120 degrees; lift it higher on this body
        const r = arms[i].rotation, lift = Math.max(0, Math.abs(r.z) - 1) * 0.55 * Math.sign(r.z);
        turnE(b[`${side}Arm`], eul2.set(r.x, r.y, r.z + lift));
        turnE(b[`${side}ForeArm`], elbows[i].rotation);
        turnE(b[`${side}UpLeg`], legs[i].rotation);
        turnE(b[`${side}Leg`], knees[i].rotation);
      });
    },
    get ready() { return !!bones; },
    dispose() { disposed = true; },
  };
}
