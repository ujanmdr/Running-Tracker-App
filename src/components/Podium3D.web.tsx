/**
 * The podium as real 3D blocks (web, three.js): three rounded dark-glass blocks, lit from above
 * with a lime glow over first place. They rise into place when the screen opens, then the
 * renderer stops, so it costs nothing while you read the table.
 *
 * Faces, names and rank numbers are React views laid over the canvas; this reports where each
 * block's top and front ended up on screen so they line up. Shows the SVG podium while loading
 * and when WebGL isn't available.
 */
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { PODIUM_H, PodiumBlocks2D, podiumBlocks, type BlocksProps, type PodiumCol } from './PodiumBlocks2D';

const DEPTH = 46;
const RISE_MS = 900;
const reduceMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function Podium3D(props: BlocksProps) {
  const { width, count, onLayout } = props;
  const host = useRef<React.ComponentRef<typeof View>>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = host.current as unknown as HTMLDivElement | null;
    if (!el || failed || width < 50) return;
    let dispose: (() => void) | null = null;
    try {
      dispose = mount(el, width, count, (cols) => { onLayout?.(cols); setReady(true); });
    } catch {
      queueMicrotask(() => setFailed(true));
      return;
    }
    return () => { dispose?.(); setReady(false); };
  }, [width, count, failed, onLayout]);

  if (failed) return <PodiumBlocks2D {...props} />;
  return (
    <View ref={host} style={{ width, height: PODIUM_H }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {ready ? null : <View style={{ position: 'absolute', left: 0, top: 0 }}><PodiumBlocks2D {...props} /></View>}
    </View>
  );
}

function mount(el: HTMLDivElement, W: number, count: number, onLayout: (cols: PodiumCol[]) => void) {
  const H = PODIUM_H;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(W, H);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const canvas = renderer.domElement;
  Object.assign(canvas.style, { position: 'absolute', left: '0', top: '0', width: `${W}px`, height: `${H}px`, pointerEvents: 'none' });

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  scene.environmentIntensity = 0.35;
  scene.add(new THREE.HemisphereLight(0xb9a8ff, 0x120e18, 0.9));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(-120, 260, 220);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xa796ff, 1.2);
  rim.position.set(200, 80, -100);
  scene.add(rim);

  // blocks, left to right: 2nd, 1st, 3rd (world units are screen pixels)
  const layout = podiumBlocks(W);
  const ranks = [2, 1, 3];
  const mat = new THREE.MeshPhysicalMaterial({ color: 0x2a2140, roughness: 0.42, metalness: 0.15, clearcoat: 0.7, clearcoatRoughness: 0.35 });
  const geos: THREE.BufferGeometry[] = [];
  const blocks = layout.map((b, i) => {
    const w = b.x1 - b.x0 - 2;
    const geo = new RoundedBoxGeometry(w, b.front, DEPTH, 4, 3.5);
    geo.translate(0, b.front / 2, 0); // base on the floor, so scaling y grows it upwards
    geos.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.set((b.x0 + b.x1) / 2 - W / 2, 0, i === 1 ? 2 : 0);
    m.visible = ranks[i] <= Math.max(count, 1);
    scene.add(m);
    return m;
  });
  // lime glow on top of first place
  const glowLight = new THREE.PointLight(0xc6f36b, 2.6, 160, 1.6);
  glowLight.position.set(blocks[1].position.x, layout[1].front + 40, 10);
  scene.add(glowLight);

  // camera: slightly above, fitted so the blocks fill the box with their bases near the bottom
  const camera = new THREE.PerspectiveCamera(20, W / H, 10, 5000);
  const elev = THREE.MathUtils.degToRad(13);
  const maxH = Math.max(...layout.map((b) => b.front));
  let dist = 1200, ty = maxH * 0.45;
  const corners: THREE.Vector3[] = [];
  layout.forEach((b, i) => {
    if (!blocks[i].visible) return;
    const x0 = b.x0 - W / 2, x1 = b.x1 - W / 2;
    for (const x of [x0, x1]) for (const y of [0, b.front]) for (const z of [-DEPTH / 2, DEPTH / 2]) corners.push(new THREE.Vector3(x, y, z));
  });
  const place = () => {
    camera.position.set(0, ty + Math.sin(elev) * dist, Math.cos(elev) * dist);
    camera.lookAt(0, ty, 0);
    camera.updateMatrixWorld();
  };
  for (let k = 0; k < 6; k++) {
    place();
    let minX = 1, maxX = -1, minY = 1, maxY = -1;
    for (const c of corners) {
      const p = c.clone().project(camera);
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    }
    const s = Math.max((maxX - minX) / 1.98, (maxY - minY) / 1.92);
    dist *= s;
    // keep the bottom edge at the bottom of the box
    const halfH = Math.tan(THREE.MathUtils.degToRad(10)) * dist;
    ty += ((minY + 0.97) / 2) * halfH * 2 * 0.5;
  }
  place();

  const toPx = (v: THREE.Vector3) => {
    const p = v.clone().project(camera);
    return { x: (p.x + 1) / 2 * W, y: (1 - p.y) / 2 * H };
  };
  const cols: PodiumCol[] = layout.map((b, i) => {
    const x = blocks[i].position.x, z = blocks[i].position.z;
    const back = toPx(new THREE.Vector3(x, b.front, z - DEPTH / 2));
    const front = toPx(new THREE.Vector3(x, b.front / 2, z + DEPTH / 2));
    const l = toPx(new THREE.Vector3(x - (b.x1 - b.x0) / 2, b.front, z + DEPTH / 2));
    const r = toPx(new THREE.Vector3(x + (b.x1 - b.x0) / 2, b.front, z + DEPTH / 2));
    return { cx: front.x, width: r.x - l.x, topBack: back.y, frontMid: front.y };
  });

  el.appendChild(canvas);
  let raf = 0;
  const t0 = performance.now();
  const animate = !reduceMotion();
  const ease = (t: number) => 1 - Math.pow(1 - t, 3);
  const delay = [120, 260, 0]; // 3rd rises first, then 2nd, then 1st
  const frame = () => {
    const now = performance.now() - t0;
    let done = true;
    blocks.forEach((m, i) => {
      const t = animate ? Math.min(1, Math.max(0, (now - delay[i]) / RISE_MS)) : 1;
      if (t < 1) done = false;
      m.scale.y = Math.max(0.001, ease(t));
    });
    renderer.render(scene, camera);
    if (!done) raf = requestAnimationFrame(frame);
  };
  frame();
  onLayout(cols);

  return () => {
    cancelAnimationFrame(raf);
    geos.forEach((g) => g.dispose());
    mat.dispose();
    env.dispose();
    pmrem.dispose();
    renderer.dispose();
    canvas.remove();
  };
}
