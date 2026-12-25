// 책방지기가 밀고 다니는 작은 책 수레(움직이는 소품이라 합치지 않고 따로 둔다).
// 흰 철제 틀 두 단에 책등이 위로 보이게 꽂은 책, 바퀴 넷. +z가 미는 방향.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.05 });
const BOOK_COLORS = ['#8c2f2a', '#2f4a3a', '#d8c9a3', '#33415c', '#c0703a', '#e9e2d0', '#5b3a52', '#a8b59a'];

function paint(g: THREE.BufferGeometry, color: string, m?: THREE.Matrix4): THREE.BufferGeometry {
  const gg = g.index ? g.toNonIndexed() : g;
  if (m) gg.applyMatrix4(m);
  const c = new THREE.Color(color);
  const n = gg.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  gg.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  gg.deleteAttribute('uv');
  return gg;
}

const T = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));

export function buildKeeperCart(): THREE.Group {
  const W = 0.36, L = 0.56, H = 0.8;
  const white = '#f2f0ea';
  const parts: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    parts.push(paint(new THREE.CylinderGeometry(0.009, 0.009, H - 0.06, 8), white, T(sx * W / 2, 0.06 + (H - 0.06) / 2, sz * L / 2)));
    parts.push(paint(new THREE.CylinderGeometry(0.028, 0.028, 0.02, 12), '#2a2a2a', T(sx * W / 2, 0.03, sz * L / 2, 0, 0, Math.PI / 2)));
  }
  // 손잡이(미는 쪽 = -z)
  parts.push(paint(new THREE.CylinderGeometry(0.009, 0.009, W, 8), white, T(0, H + 0.04, -L / 2 - 0.05, 0, 0, Math.PI / 2)));
  for (const sx of [-1, 1]) parts.push(paint(new THREE.CylinderGeometry(0.008, 0.008, 0.1, 6), white, T(sx * W / 2, H + 0.005, -L / 2 - 0.025, -0.62)));
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const y of [0.17, 0.5]) {
    parts.push(paint(new THREE.BoxGeometry(W, 0.01, L), white, T(0, y, 0)));
    for (const ry of [0.09, 0.18]) {
      for (const sx of [-1, 1]) parts.push(paint(new THREE.CylinderGeometry(0.005, 0.005, L, 6), white, T(sx * W / 2, y + ry, 0, Math.PI / 2)));
      for (const sz of [-1, 1]) parts.push(paint(new THREE.CylinderGeometry(0.005, 0.005, W, 6), white, T(0, y + ry, sz * L / 2, 0, 0, Math.PI / 2)));
    }
    // 책등이 위로 보이게 두 줄
    for (const sx of [-1, 1]) {
      let pz = -L / 2 + 0.04;
      const end = y > 0.3 ? L / 2 - 0.16 : L / 2 - 0.04;
      while (pz < end) {
        const t = 0.018 + rnd() * 0.016, h = 0.19 + rnd() * 0.04;
        parts.push(paint(new THREE.BoxGeometry(0.135, h, t), BOOK_COLORS[Math.floor(rnd() * BOOK_COLORS.length)]!, T(sx * 0.082, y + 0.005 + h / 2, pz + t / 2, (rnd() - 0.5) * 0.1)));
        pz += t + 0.003;
      }
    }
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts, false)!, MAT);
  mesh.castShadow = true;
  const g = new THREE.Group();
  g.name = 'keeper-cart';
  g.add(mesh);
  return g;
}
