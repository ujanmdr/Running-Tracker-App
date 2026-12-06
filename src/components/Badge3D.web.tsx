/**
 * Squad badge as a real 3D enamel pin (web): the badge outline is extruded into a gunmetal body
 * with a bevelled rim, and the face (colours, pattern, icon, initials) sits on the front as a
 * glossy enamel plate. It sways gently, can be dragged sideways to turn it, and spins once on tap.
 *
 * Falls back to the shaded 2D badge while loading, when WebGL is not available, and for uploaded
 * logos. Use it for one or two large badges per screen; lists keep the 2D badge.
 */
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { badgeFrom, type BadgeSpec } from '../badge/catalog';
import { badgeFaceSvg, shapePath } from '../badge/render';
import { Badge } from './Badge';

type Props = { badge?: unknown; primary?: string; secondary?: string; size?: number; logoUrl?: string | null };
type Handle = { setFace: (b: BadgeSpec) => void; dispose: () => void };

export function Badge3D(props: Props) {
  const size = props.size ?? 64;
  const spec = badgeFrom(props.badge, props.primary, props.secondary);
  const host = useRef<React.ComponentRef<typeof View>>(null);
  const handle = useRef<Handle | null>(null);
  const bodyKey = `${spec.shape}|${size}`;
  const [readyKey, setReadyKey] = useState('');
  const ready = readyKey === bodyKey;
  const [failed, setFailed] = useState(false);
  const faceKey = JSON.stringify(spec);
  const useGl = !props.logoUrl && !failed;

  // Rebuild the body when the outline or size changes.
  useEffect(() => {
    const el = host.current as unknown as HTMLDivElement | null;
    if (!el || !useGl) return;
    let h: Handle | null = null;
    try {
      h = mount(el, spec.shape, size, () => setReadyKey(bodyKey));
    } catch {
      queueMicrotask(() => setFailed(true)); // no WebGL: show the 2D badge
      return;
    }
    handle.current = h;
    h.setFace(spec);
    return () => { h?.dispose(); handle.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spec.shape, size, useGl]);

  // Repaint the face when colours, pattern, icon or initials change.
  useEffect(() => {
    handle.current?.setFace(spec);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [faceKey]);

  if (!useGl) return <Badge {...props} />;
  return (
    <View ref={host} style={{ width: size, height: size }} accessibilityLabel="Squad badge" accessibilityRole="image">
      {ready ? null : <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}><Badge {...props} /></View>}
    </View>
  );
}

// ---------------------------------------------------------------------------------------------

const DEPTH = 7;
const BEVEL = 3;
const FACE_SCALE = 0.94; // face plate inside the metal rim
const TEX_PX = 512;

function outline(d: string): THREE.Shape[] {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="${d}"/></svg>`;
  const shapes = new SVGLoader().parse(svg).paths.flatMap((p) => SVGLoader.createShapes(p));
  // SVG is y-down in a 0..100 box; centre it and flip to y-up.
  return shapes.map((s) => new THREE.Shape(s.getPoints(48).map((p) => new THREE.Vector2(p.x - 50, 50 - p.y))));
}

function mount(el: HTMLDivElement, shape: string, size: number, onReady: () => void): Handle {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(size, size);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  Object.assign(canvas.style, {
    position: 'absolute', left: '0', top: '0', width: `${size}px`, height: `${size}px`,
    touchAction: 'pan-y', cursor: 'grab', filter: 'drop-shadow(0 6px 6px rgba(0,0,0,0.28))',
  });
  el.appendChild(canvas);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  scene.add(new THREE.AmbientLight(0xffffff, 0.35));
  const key = new THREE.DirectionalLight(0xffffff, 1.4);
  key.position.set(-60, 90, 140);
  scene.add(key);

  const camera = new THREE.PerspectiveCamera(30, 1, 10, 1000);
  camera.position.set(0, 0, 225);
  camera.lookAt(0, 0, 0);

  // Body: extruded outline with a bevelled gunmetal rim.
  const shapes = outline(shapePath(shape));
  const bodyGeo = new THREE.ExtrudeGeometry(shapes, {
    depth: DEPTH, bevelEnabled: true, bevelThickness: BEVEL, bevelSize: BEVEL, bevelSegments: 5, curveSegments: 32,
  });
  bodyGeo.translate(0, 0, -DEPTH / 2);
  const metal = new THREE.MeshStandardMaterial({ color: 0x2a2f37, metalness: 0.75, roughness: 0.3 });
  const body = new THREE.Mesh(bodyGeo, metal);

  // Face: the badge artwork on a glossy plate just in front of the body.
  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = faceCanvas.height = TEX_PX;
  const ctx = faceCanvas.getContext('2d');
  const tex = new THREE.CanvasTexture(faceCanvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.repeat.set(1 / 100, 1 / 100); // plate UVs are shape coords (-50..50)
  tex.offset.set(0.5, 0.5);
  const faceGeo = new THREE.ShapeGeometry(shapes, 32);
  const enamel = new THREE.MeshPhysicalMaterial({
    map: tex, roughness: 0.4, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 0.6,
  });
  const face = new THREE.Mesh(faceGeo, enamel);
  face.scale.setScalar(FACE_SCALE);
  face.position.z = DEPTH / 2 + BEVEL + 0.05;

  const pin = new THREE.Group();
  pin.add(body, face);
  scene.add(pin);

  // --- face painting -------------------------------------------------------------------------
  let paintToken = 0;
  let readySent = false;
  function setFace(b: BadgeSpec) {
    const token = ++paintToken;
    const img = new Image();
    img.onload = () => {
      if (token !== paintToken || !ctx) return;
      ctx.clearRect(0, 0, TEX_PX, TEX_PX);
      ctx.drawImage(img, 0, 0, TEX_PX, TEX_PX);
      tex.needsUpdate = true;
      render();
      if (!readySent) { readySent = true; onReady(); }
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(badgeFaceSvg(b, TEX_PX))}`;
  }

  // --- motion --------------------------------------------------------------------------------
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const t0 = performance.now();
  let drag = 0;
  let dragging = false;
  let downX = 0;
  let moved = 0;
  let spinStart = -1;

  const onDown = (e: PointerEvent) => {
    dragging = true; downX = e.clientX; moved = 0;
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = 'grabbing';
  };
  const onMove = (e: PointerEvent) => {
    if (!dragging) return;
    const dx = e.clientX - downX;
    moved = Math.max(moved, Math.abs(dx));
    drag = (dx / size) * 3.2;
  };
  const onUp = () => {
    if (!dragging) return;
    dragging = false;
    canvas.style.cursor = 'grab';
    if (moved < 5) spinStart = performance.now();
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);

  function render() { renderer.render(scene, camera); }

  let raf = 0;
  let visible = true;
  function frame(now: number) {
    raf = 0;
    const t = (now - t0) / 1000;
    if (!dragging) drag *= 0.9;
    let spin = 0;
    if (spinStart >= 0) {
      const k = Math.min(1, (now - spinStart) / 1100);
      spin = (1 - Math.pow(1 - k, 3)) * Math.PI * 2;
      if (k >= 1) spinStart = -1;
    }
    const sway = reduceMotion ? 0 : 1;
    pin.rotation.y = Math.sin(t * 0.9) * 0.36 * sway + drag + spin;
    pin.rotation.x = -0.08 + Math.sin(t * 0.65) * 0.06 * sway;
    render();
    schedule();
  }
  function schedule() {
    if (!raf && visible && !document.hidden) raf = requestAnimationFrame(frame);
  }
  const io = typeof IntersectionObserver !== 'undefined'
    ? new IntersectionObserver(([en]) => { visible = en.isIntersecting; schedule(); })
    : null;
  io?.observe(canvas);
  const onVis = () => schedule();
  document.addEventListener('visibilitychange', onVis);
  schedule();

  return {
    setFace,
    dispose() {
      paintToken++;
      if (raf) cancelAnimationFrame(raf);
      io?.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      bodyGeo.dispose(); faceGeo.dispose(); metal.dispose(); enamel.dispose(); tex.dispose();
      env.dispose(); pmrem.dispose(); renderer.dispose();
      canvas.remove();
    },
  };
}
