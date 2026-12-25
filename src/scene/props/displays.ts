// 메인 홀 진열 소품(실제 비북스 사진을 보고 절차 생성): 철제 다리 큐레이션 매대와 주제 팻말,
// 사다리꼴 원목 진열대, 흰 철망 책 수레, 모임 테이블 끝의 낮은 진열 벤치. 외부 에셋 없음.
import * as THREE from 'three';
import type { Rng } from '../../core/rng';
import { MergeBucket, bevelBox, projectUV, trs } from '../geom';
import { CARTS, ISLANDS, RACKS, TABLE_BENCH, isPresent } from '../layout';
import { BookCollector, bookColor, displayBook, stackBooks } from './books';

const _scl = new THREE.Matrix4();

function wood(bucket: MergeBucket, r: Rng, mat: string, g: THREE.BufferGeometry, grain: 'x' | 'y' | 'z', m: THREE.Matrix4, k = 1): void {
  projectUV(g, grain, { offset: [r.float(), r.float()] });
  bucket.add(mat, g, m, new THREE.Color(k, k, k));
}

/** 표지가 +z를 보게 세워 기대 둔 책. m은 책 바닥 중앙, lean만큼 뒤로 눕는다 */
function faceBook(books: BookCollector, r: Rng, m: THREE.Matrix4, lean = 0.2, h = r.range(0.2, 0.25)): void {
  const mm = m.clone()
    .multiply(trs(0, 0, 0, -lean, 0, 0))
    .multiply(trs(0, 0, 0, 0, -Math.PI / 2, 0))
    .multiply(_scl.makeScale(r.range(0.014, 0.024), h, h * r.range(0.66, 0.72)));
  books.add(mm, bookColor(r), r.int(0, 3));
}

/** 책등이 위로 보이게 줄지어 꽂은 책(수레·상자). m은 줄의 왼쪽 끝 바닥, +x로 이어진다 */
function spineRow(books: BookCollector, r: Rng, m: THREE.Matrix4, len: number): void {
  let px = 0;
  while (px < len - 0.03) {
    const t = r.range(0.016, 0.032);
    const h = r.range(0.19, 0.23);
    books.add(m.clone().multiply(trs(px + t / 2, 0, 0, 0, Math.PI / 2, r.range(-0.06, 0.06))).multiply(_scl.makeScale(t, h, h * 0.68)), bookColor(r), r.int(0, 3));
    px += t + 0.003;
  }
}

/** 검은 철제 다리 + 원목 상판 매대(가운데 큐레이션 매대). 아래에는 노란 책 상자 */
export function buildSteelTables(bucket: MergeBucket, rng: Rng, books: BookCollector): void {
  ISLANDS.forEach((isl, idx) => {
    if (isl.style !== 'steel') return;
    const r = rng.fork(`steel-${idx}`);
    const { x, z, ry, w, d, h } = isl;
    const at = (m: THREE.Matrix4) => trs(x, 0, z, 0, ry).multiply(m);
    const tube = 0.032;
    const topT = 0.034;
    // 상판(짙은 원목 두 장 이음)
    for (const s of [-1, 1]) {
      wood(bucket, r, 'medium', bevelBox(w, topT, d / 2 - 0.002, 0.008, 2), 'x', at(trs(0, h - topT / 2, s * d / 4)), r.range(0.9, 1.0));
    }
    // 철제 다리 넷 + 상판 밑 테 + 아래 가로대(ㅁ자)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      bucket.add('iron', bevelBox(tube, h - topT, tube, 0.004, 1), at(trs(sx * (w / 2 - 0.05), (h - topT) / 2, sz * (d / 2 - 0.05))));
    }
    for (const y of [h - topT - tube / 2, 0.14]) {
      for (const sz of [-1, 1]) bucket.add('iron', bevelBox(w - 0.1, tube * 0.8, tube * 0.8, 0.003, 1), at(trs(0, y, sz * (d / 2 - 0.05))));
      for (const sx of [-1, 1]) bucket.add('iron', bevelBox(tube * 0.8, tube * 0.8, d - 0.1, 0.003, 1), at(trs(sx * (w / 2 - 0.05), y, 0)));
    }
    // 상판 위: 뒤쪽은 받침에 세운 책, 앞쪽은 눕혀 쌓은 책(진열 사진 매대는 photoCuration이 따로 올린다)
    const nStand = isl.shelf ? 0 : Math.max(3, Math.floor(w / 0.34));
    for (let i = 0; i < nStand; i++) {
      const bx = -w / 2 + 0.2 + (i * (w - 0.4)) / (nStand - 1);
      displayBook(at(trs(bx, h, -d * 0.22, 0, r.range(-0.12, 0.12))), r, books, bucket);
    }
    const nFlat = isl.shelf ? 0 : Math.max(4, Math.floor(w / 0.28));
    for (let i = 0; i < nFlat; i++) {
      const bx = -w / 2 + 0.16 + (i * (w - 0.32)) / (nFlat - 1);
      stackBooks(at(trs(bx - 0.1, h, d * 0.2, 0, Math.PI / 2 + r.range(-0.1, 0.1))), r, books, r.int(1, 4));
    }
    // 아래: 노란 플라스틱 책 상자 둘(실제 매장의 균일가 상자)
    const yellow = new THREE.Color(1.08, 0.86, 0.1);
    for (const sx of [-1, 1]) {
      const cw = 0.44, cd = 0.3, ch = 0.2, t = 0.012;
      const base = at(trs(sx * w * 0.2, 0, r.range(-0.04, 0.06), 0, r.range(-0.15, 0.15)));
      const put = (g: THREE.BufferGeometry, m: THREE.Matrix4) => bucket.add('paint', g, base.clone().multiply(m), yellow);
      put(bevelBox(cw, t, cd, 0.003, 1), trs(0, t / 2, 0));
      for (const s of [-1, 1]) {
        put(bevelBox(cw, ch, t, 0.004, 1), trs(0, ch / 2, s * (cd / 2 - t / 2)));
        put(bevelBox(t, ch, cd, 0.004, 1), trs(s * (cw / 2 - t / 2), ch / 2, 0));
        put(bevelBox(cw + 0.016, 0.022, 0.02, 0.004, 1), trs(0, ch - 0.011, s * (cd / 2)));
      }
      spineRow(books, r, base.clone().multiply(trs(-cw / 2 + 0.03, t + 0.002, 0.02, 0.12)), cw - 0.06);
    }
  });
}

/** 사다리꼴 원목 진열대: 위로 갈수록 좁아지는 네 단, 단마다 표지가 보이게 기대 둔 책 */
export function buildRacks(bucket: MergeBucket, rng: Rng, books: BookCollector): void {
  RACKS.forEach((k, idx) => {
    const r = rng.fork(`rack-${idx}`);
    const at = (m: THREE.Matrix4) => trs(k.x, 0, k.z, 0, k.ry).multiply(m);
    const H = 1.52, W = 0.62, zf0 = 0.24, zb0 = -0.26, lean = 0.2;
    const a = Math.atan(lean / H);
    const post = 0.036;
    const len = Math.hypot(H, lean);
    for (const sx of [-1, 1]) {
      // 앞 기둥은 뒤로, 뒷 기둥은 앞으로 기울어 위에서 만난다
      wood(bucket, r, 'honey', bevelBox(post, len, post, 0.006, 1), 'y', at(trs(sx * W / 2, H / 2, zf0 - lean / 2, -a)), r.range(0.96, 1.06));
      wood(bucket, r, 'honey', bevelBox(post, len, post, 0.006, 1), 'y', at(trs(sx * W / 2, H / 2, zb0 + lean / 2, a)), r.range(0.96, 1.06));
      // 옆면 가새
      const dz = zf0 - zb0 - lean * 0.5;
      wood(bucket, r, 'honey', bevelBox(0.016, Math.hypot(0.5, dz), 0.03, 0.003, 1), 'y', at(trs(sx * (W / 2 + 0.002), 0.42, (zf0 + zb0) / 2, Math.atan2(dz, 0.5))), 0.98);
    }
    wood(bucket, r, 'honey', bevelBox(W + post, post, post * 1.4, 0.006, 1), 'x', at(trs(0, H, (zf0 + zb0) / 2)));
    for (let i = 0; i < 4; i++) {
      const y = 0.2 + i * 0.35;
      const zf = zf0 - (y / H) * lean;
      const zb = Math.min(zb0 + (y / H) * lean, zf - 0.13);
      const depth = zf - zb;
      wood(bucket, r, 'honey', bevelBox(W - post, 0.018, depth, 0.004, 1), 'x', at(trs(0, y, (zf + zb) / 2)), r.range(0.95, 1.05));
      wood(bucket, r, 'honey', bevelBox(W - post, 0.045, 0.014, 0.004, 1), 'x', at(trs(0, y + 0.022, zf)), 1.02);
      wood(bucket, r, 'honey', bevelBox(W - post, 0.03, 0.012, 0.003, 1), 'x', at(trs(0, y + 0.2, zb + 0.01)), 0.98);
      const n = i === 3 ? 2 : 3;
      for (let j = 0; j < n; j++) {
        const bx = (j - (n - 1) / 2) * (0.5 / n + 0.03) + r.range(-0.01, 0.01);
        faceBook(books, r, at(trs(bx, y + 0.01, zf - 0.035)), Math.min(0.5, Math.atan2(depth - 0.05, 0.2)));
      }
    }
  });
}

/** 흰 철망 책 수레: 두 단 바구니에 책등이 위로 보이게 꽂은 책, 바퀴 넷 */
export function buildCarts(bucket: MergeBucket, rng: Rng, books: BookCollector): void {
  CARTS.forEach((k, idx) => {
    const r = rng.fork(`cart-${idx}`);
    const at = (m: THREE.Matrix4) => trs(k.x, 0, k.z, 0, k.ry).multiply(m);
    const W = 0.66, D = 0.34, H = 0.8;
    const white = new THREE.Color(1.04, 1.04, 1.02);
    const rod = (g: THREE.BufferGeometry, m: THREE.Matrix4) => bucket.add('paint', g, at(m), white);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      rod(new THREE.CylinderGeometry(0.009, 0.009, H - 0.06, 8), trs(sx * W / 2, 0.06 + (H - 0.06) / 2, sz * D / 2));
      bucket.add('iron', new THREE.CylinderGeometry(0.026, 0.026, 0.02, 12), at(trs(sx * W / 2, 0.028, sz * D / 2, 0, 0, Math.PI / 2)));
    }
    // 손잡이
    rod(new THREE.CylinderGeometry(0.008, 0.008, D, 8), trs(W / 2, H, 0, Math.PI / 2));
    rod(new THREE.CylinderGeometry(0.008, 0.008, D, 8), trs(-W / 2, H, 0, Math.PI / 2));
    for (const y of [0.16, 0.5]) {
      // 바닥 살 + 둘레 테 두 줄
      rod(bevelBox(W, 0.008, D, 0.002, 1), trs(0, y, 0));
      for (const ry2 of [0.1, 0.2]) {
        for (const sz of [-1, 1]) rod(new THREE.CylinderGeometry(0.005, 0.005, W, 6), trs(0, y + ry2, sz * D / 2, 0, 0, Math.PI / 2));
        for (const sx of [-1, 1]) rod(new THREE.CylinderGeometry(0.005, 0.005, D, 6), trs(sx * W / 2, y + ry2, 0, Math.PI / 2));
      }
      // 세로 살
      for (let i = 1; i < 8; i++) {
        for (const sz of [-1, 1]) rod(new THREE.CylinderGeometry(0.003, 0.003, 0.2, 5), trs(-W / 2 + (W * i) / 8, y + 0.1, sz * D / 2));
      }
      // 책 두 줄(책등이 위)
      for (const sz of [-1, 1]) spineRow(books, r, at(trs(-W / 2 + 0.03, y + 0.006, sz * 0.075, 0.1 * sz)), W - 0.06);
    }
  });
}

/** 모임 테이블 끝의 낮은 진열 벤치: 살짝 기운 상판에 세운 책 한 줄 + 눕힌 책 한 줄 */
export function buildTableBench(bucket: MergeBucket, rng: Rng, books: BookCollector): void {
  if (!isPresent(TABLE_BENCH) || TABLE_BENCH.w < 0.1) return;
  const r = rng.fork('table-bench');
  const { x, z, ry, w } = TABLE_BENCH;
  const at = (m: THREE.Matrix4) => trs(x, 0, z, 0, ry).multiply(m);
  const D = 0.46, H = 0.6, tilt = 0.1;
  for (const sx of [-1, 1]) {
    // 옆판 다리(앞이 낮고 뒤가 높다)
    wood(bucket, r, 'honey', bevelBox(0.04, H - 0.05, 0.045, 0.006, 1), 'y', at(trs(sx * (w / 2 - 0.03), (H - 0.05) / 2, D / 2 - 0.04)), 1.02);
    wood(bucket, r, 'honey', bevelBox(0.04, H + 0.02, 0.045, 0.006, 1), 'y', at(trs(sx * (w / 2 - 0.03), (H + 0.02) / 2, -D / 2 + 0.04)), 1.02);
    wood(bucket, r, 'honey', bevelBox(0.03, 0.04, D - 0.1, 0.005, 1), 'z', at(trs(sx * (w / 2 - 0.03), 0.16, 0)));
  }
  // 아래 살 두 단(사다리처럼 보이는 가로대)
  for (const y of [0.16, 0.36]) {
    for (const sz of [-1, 1]) wood(bucket, r, 'honey', bevelBox(w - 0.08, 0.05, 0.022, 0.005, 1), 'x', at(trs(0, y, sz * (D / 2 - 0.04))), r.range(0.96, 1.04));
  }
  const top = at(trs(0, H, 0, tilt));
  wood(bucket, r, 'honey', bevelBox(w, 0.03, D, 0.008, 2), 'x', top.clone().multiply(trs(0, -0.015, 0)), 1.03);
  wood(bucket, r, 'honey', bevelBox(w, 0.035, 0.016, 0.004, 1), 'x', top.clone().multiply(trs(0, 0.012, D / 2 - 0.008)));
  const n = Math.max(3, Math.floor(w / 0.25));
  for (let i = 0; i < n; i++) {
    const bx = -w / 2 + 0.13 + (i * (w - 0.26)) / (n - 1);
    // 뒤 줄: 작은 받침에 기대 세운 책
    wood(bucket, r, 'walnut', bevelBox(0.1, 0.012, 0.05, 0.003, 1), 'x', top.clone().multiply(trs(bx, 0.006, -0.1)));
    faceBook(books, r, top.clone().multiply(trs(bx, 0.012, -0.1)), 0.3);
    // 앞 줄: 눕힌 책(표지가 위)
    stackBooks(top.clone().multiply(trs(bx - 0.1, 0, 0.12, 0, Math.PI / 2 + r.range(-0.06, 0.06))), r, books, 1);
  }
}

/** 매대 주제 팻말: 상판 뒤쪽에 세운 나무 받침 + 종이 카드(글씨는 캔버스). label 있는 매대마다 하나 */
export function buildDisplaySigns(): THREE.Group | null {
  const list = ISLANDS.filter((i) => i.label);
  if (!list.length) return null;
  const group = new THREE.Group();
  group.name = 'display-signs';
  const postMat = new THREE.MeshStandardMaterial({ color: 0x6a4a30, roughness: 0.75 });
  for (const isl of list) {
    const W = 512, Hpx = 288;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = Hpx;
    const g = c.getContext('2d')!;
    const draw = () => {
      g.fillStyle = '#f6efdf';
      g.fillRect(0, 0, W, Hpx);
      g.strokeStyle = '#b9462f';
      g.lineWidth = 6;
      g.strokeRect(12, 12, W - 24, Hpx - 24);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#8a6a48';
      g.font = '700 26px "Pretendard Variable", Pretendard, "Apple SD Gothic Neo", sans-serif';
      g.fillText(isl.shelf === 'newbooks' ? '신간 코너' : '이달의 큐레이션', W / 2, 58);
      g.fillStyle = '#2b2620';
      const label = isl.label ?? '';
      g.font = `900 ${label.length > 5 ? 76 : 96}px "Noto Serif KR", "Apple SD Gothic Neo", serif`;
      g.fillText(label, W / 2, 148);
      if (isl.sub) {
        g.fillStyle = '#5a4c3c';
        g.font = '600 28px "Pretendard Variable", Pretendard, "Apple SD Gothic Neo", sans-serif';
        g.fillText(isl.sub, W / 2, 232);
      }
    };
    draw();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    void document.fonts?.ready.then(() => {
      draw();
      tex.needsUpdate = true;
    });
    const root = new THREE.Group();
    root.position.set(isl.x, isl.h, isl.z);
    root.rotation.y = isl.ry;
    const cw = 0.46, ch = cw * (Hpx / W);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 });
    const back = new THREE.MeshStandardMaterial({ color: 0xe9dfc8, roughness: 0.9 });
    // 양면 카드: 어느 쪽에서 다가와도 읽힌다
    const card = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, 0.008), [back, back, back, back, mat, mat]);
    card.position.set(-isl.w / 2 + cw / 2 + 0.06, 0.2 + ch / 2, 0);
    card.castShadow = true;
    root.add(card);
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.22, 8), postMat);
      post.position.set(card.position.x + sx * (cw / 2 - 0.05), 0.11, 0);
      root.add(post);
    }
    const foot = new THREE.Mesh(new THREE.BoxGeometry(cw - 0.02, 0.022, 0.09), postMat);
    foot.position.set(card.position.x, 0.011, 0);
    foot.castShadow = true;
    root.add(foot);
    group.add(root);
  }
  return group;
}
