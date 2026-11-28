// 실제 비북스 매장에서 옮겨 온 소품(허브): 좌식 마루 단, 칸막이 책장, 노란 책 상자, 파란 현수막.
// 2026-11 매장 영상을 보고 절차 생성으로 만든다. 외부 에셋 없음.
import * as THREE from 'three';
import type { Rng } from '../../core/rng';
import { MergeBucket, bevelBox, projectUV, taperLeg, trs } from '../geom';
import { BANNER, CRATE, CUBBY, DECK, SEATS, isPresent } from '../layout';
import { BookCollector, bookColor, displayBook, stackBooks } from './books';

const _scl = new THREE.Matrix4();

function wood(bucket: MergeBucket, r: Rng, mat: string, g: THREE.BufferGeometry, grain: 'x' | 'y' | 'z', m: THREE.Matrix4, k = 1): void {
  projectUV(g, grain, { offset: [r.float(), r.float()] });
  bucket.add(mat, g, m, new THREE.Color(k, k, k));
}

/** 세워 꽂은 책 한 권. m은 책 바닥 중앙, 책등이 +z */
function uprightBook(books: BookCollector, r: Rng, m: THREE.Matrix4, h: number, t: number): void {
  books.add(m.clone().multiply(_scl.makeScale(t, h, h * 0.68)), bookColor(r), r.int(0, 3));
}

/** 좌식 마루 단: 두 단 원목 평상 + 좌식 의자·방석 + 낮은 탁자와 스탠드 */
export function buildDeck(bucket: MergeBucket, rng: Rng, books: BookCollector): void {
  if (!isPresent(DECK)) return;
  const r = rng.fork('deck');
  const { x, z, w, d, h, step } = DECK;
  const at = (m: THREE.Matrix4) => trs(x, 0, z).multiply(m);
  const upD = d - step;
  const upZ = -d / 2 + upD / 2;
  const loZ = d / 2 - step / 2;
  const loH = h / 2;

  // 몸통(짙은 나무) + 앞판(세로 판재 이음)
  wood(bucket, r, 'medium', bevelBox(w - 0.02, h - 0.03, upD - 0.01, 0.006), 'x', at(trs(0, (h - 0.03) / 2, upZ)), 0.95);
  wood(bucket, r, 'medium', bevelBox(w - 0.02, loH - 0.03, step, 0.006), 'x', at(trs(0, (loH - 0.03) / 2, loZ - 0.005)), 0.95);
  const nPanel = Math.max(3, Math.round(w / 0.55));
  for (let i = 0; i < nPanel; i++) {
    const pw = (w - 0.02) / nPanel;
    const px = -w / 2 + 0.01 + pw * (i + 0.5);
    wood(bucket, r, 'honey', bevelBox(pw - 0.006, loH - 0.04, 0.014, 0.003, 1), 'x', at(trs(px, (loH - 0.04) / 2 + 0.005, d / 2 - 0.004)), r.range(0.9, 1.02));
    wood(bucket, r, 'honey', bevelBox(pw - 0.006, h - loH - 0.03, 0.014, 0.003, 1), 'x', at(trs(px, loH + (h - loH - 0.03) / 2, upZ + upD / 2 + 0.002)), r.range(0.9, 1.02));
  }
  // 상판: 마루 널(길이 방향 x)
  const plank = (depth: number, cz: number, top: number) => {
    const n = Math.max(2, Math.round(depth / 0.15));
    for (let i = 0; i < n; i++) {
      const pd = depth / n;
      wood(bucket, r, 'honey', bevelBox(w, 0.03, pd - 0.004, 0.005, 1), 'x', at(trs(0, top - 0.015, cz - depth / 2 + pd * (i + 0.5))), r.range(0.93, 1.05));
    }
  };
  plank(upD, upZ, h);
  plank(step + 0.02, loZ + 0.01, loH);

  // 좌식 의자(등받이 있는 방석 의자) — 윗단 좌석 자리에
  const floorChair = (sx: number, sz: number, mat: string, k: number) => {
    const m = at(trs(sx, h, sz));
    const seat = bevelBox(0.48, 0.075, 0.46, 0.03, 3);
    projectUV(seat, 'x', { along: 0.5, across: 0.5 });
    bucket.add(mat, seat, m.clone().multiply(trs(0, 0.04, 0.02)), new THREE.Color(k, k, k));
    const backG = bevelBox(0.46, 0.5, 0.075, 0.03, 3);
    projectUV(backG, 'x', { along: 0.5, across: 0.5 });
    bucket.add(mat, backG, m.clone().multiply(trs(0, 0.05, -0.2, -0.24)).multiply(trs(0, 0.25, 0)), new THREE.Color(k, k, k));
    bucket.add('iron', bevelBox(0.44, 0.012, 0.42, 0.004, 1), m.clone().multiply(trs(0, 0.006, 0.02)));
  };
  const seats = SEATS.filter((s) => s.id.startsWith('deck-'));
  const up = seats.filter((s) => s.y > h);
  up.forEach((s, i) => floorChair(s.x - x, s.z - z - 0.02, i % 2 === 0 ? 'wingback' : 'benchCushion', i % 2 === 0 ? 0.92 : 1.02));
  // 아랫단 방석
  for (const s of seats.filter((q) => q.y <= h)) {
    const c = bevelBox(0.44, 0.06, 0.4, 0.028, 3);
    projectUV(c, 'x', { along: 0.5, across: 0.5 });
    bucket.add('benchCushion', c, at(trs(s.x - x, loH + 0.03, s.z - z, 0, 0.06)));
  }

  // 윗단 가운데 낮은 탁자 + 작은 스탠드 + 책
  if (up.length >= 2) {
    const tx = (up[0].x + up[1].x) / 2 - x, tz = up[0].z - z - 0.12;
    const tm = at(trs(tx, h, tz));
    wood(bucket, r, 'walnut', bevelBox(0.36, 0.022, 0.26, 0.006, 2), 'x', tm.clone().multiply(trs(0, 0.2, 0)));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      wood(bucket, r, 'walnut', taperLeg(0.19, 0.026, 0.018), 'y', tm.clone().multiply(trs(sx * 0.15, 0, sz * 0.1)));
    }
    const lm = tm.clone().multiply(trs(-0.08, 0.211, -0.03));
    bucket.add('brass', new THREE.CylinderGeometry(0.045, 0.055, 0.012, 16), lm.clone().multiply(trs(0, 0.006, 0)));
    bucket.add('brass', new THREE.CylinderGeometry(0.006, 0.006, 0.12, 8), lm.clone().multiply(trs(0, 0.07, 0)));
    bucket.add('lampShade', new THREE.CylinderGeometry(0.035, 0.085, 0.085, 20, 1, true), lm.clone().multiply(trs(0, 0.165, 0)));
    bucket.add('bulb', new THREE.SphereGeometry(0.018, 10, 8), lm.clone().multiply(trs(0, 0.14, 0)));
    stackBooks(tm.clone().multiply(trs(0.07, 0.211, 0.02, 0, 0.3)), r, books, 2);
  }

  // 단 오른쪽 끝: 주름 갓 키 큰 스탠드
  {
    const lm = at(trs(w / 2 - 0.2, h, upZ - 0.05));
    bucket.add('brass', new THREE.CylinderGeometry(0.12, 0.13, 0.018, 20), lm.clone().multiply(trs(0, 0.009, 0)));
    bucket.add('brass', new THREE.CylinderGeometry(0.011, 0.011, 1.12, 10), lm.clone().multiply(trs(0, 0.57, 0)));
    const shade = new THREE.CylinderGeometry(0.15, 0.23, 0.32, 28, 1, true);
    // 주름: 둘레를 따라 반지름을 잘게 흔든다
    const p = shade.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i));
      const k = 1 + Math.sin(a * 28) * 0.012;
      p.setX(i, p.getX(i) * k);
      p.setZ(i, p.getZ(i) * k);
    }
    shade.computeVertexNormals();
    bucket.add('lampShade', shade, lm.clone().multiply(trs(0, 1.27, 0)));
    bucket.add('bulb', new THREE.SphereGeometry(0.035, 12, 10), lm.clone().multiply(trs(0, 1.2, 0)));
  }

  // 단 왼쪽 끝: 책 꽂이 상자(책등이 위로 보이게 줄지어)
  {
    const bx = -w / 2 + 0.3, bz = loZ - 0.02;
    const bm = at(trs(bx, loH, bz));
    for (const s of [-1, 1]) wood(bucket, r, 'honey', bevelBox(0.5, 0.14, 0.012, 0.003, 1), 'x', bm.clone().multiply(trs(0, 0.07, s * 0.13)));
    for (const s of [-1, 1]) wood(bucket, r, 'honey', bevelBox(0.012, 0.14, 0.26, 0.003, 1), 'z', bm.clone().multiply(trs(s * 0.25, 0.07, 0)));
    let px = -0.22;
    while (px < 0.21) {
      const t = r.range(0.018, 0.034);
      uprightBook(books, r, bm.clone().multiply(trs(px + t / 2, 0.005, 0, 0, Math.PI / 2, r.range(-0.05, 0.05))), r.range(0.19, 0.23), t);
      px += t + 0.003;
    }
  }
}

/** 칸막이 책장: 3×2칸에 표지가 보이게 기대 둔 책, 위에는 흰 경사 진열판 */
export function buildCubby(bucket: MergeBucket, rng: Rng, books: BookCollector): void {
  if (!isPresent(CUBBY)) return;
  const r = rng.fork('cubby');
  const { x, z, ry, w, d, h } = CUBBY;
  const at = (m: THREE.Matrix4) => trs(x, 0, z, 0, ry).multiply(m);
  const b = 0.022, leg = 0.1;
  const cols = 3, rows = 2;
  // 짧은 테이퍼 다리
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    wood(bucket, r, 'medium', taperLeg(leg, 0.04, 0.026), 'y', at(trs(sx * (w / 2 - 0.07), 0, sz * (d / 2 - 0.06))));
  }
  const bodyH = h - leg;
  for (const sx of [-1, 1]) wood(bucket, r, 'medium', bevelBox(b, bodyH, d, 0.004), 'y', at(trs(sx * (w / 2 - b / 2), leg + bodyH / 2, 0)));
  const innerW = w - 2 * b;
  const cellH = (bodyH - b * (rows + 1)) / rows;
  for (let i = 0; i <= rows; i++) {
    wood(bucket, r, 'medium', bevelBox(i === rows ? w + 0.02 : innerW + 0.004, b, i === rows ? d + 0.02 : d - 0.01, 0.004), 'x',
      at(trs(0, leg + b / 2 + i * (cellH + b), 0)), i === rows ? 1.03 : 1);
  }
  const cellW = (innerW - b * (cols - 1)) / cols;
  for (let c = 1; c < cols; c++) {
    wood(bucket, r, 'medium', bevelBox(b, bodyH - 2 * b, d - 0.012, 0.004), 'y', at(trs(-innerW / 2 + c * (cellW + b) - b / 2, leg + bodyH / 2, 0)));
  }
  wood(bucket, r, 'walnut', bevelBox(innerW, bodyH - 2 * b, 0.01, 0.002, 1), 'y', at(trs(0, leg + bodyH / 2, -d / 2 + 0.008)), 0.85);
  // 칸마다: 표지가 보이게 기댄 책 한 권 + 뒤에 꽂힌 책 몇 권
  for (let row = 0; row < rows; row++) for (let c = 0; c < cols; c++) {
    const cx = -innerW / 2 + cellW / 2 + c * (cellW + b);
    const cy = leg + b + row * (cellH + b);
    const side = r.chance(0.5) ? -1 : 1;
    displayBook(at(trs(cx + side * cellW * 0.12, cy, d / 2 - 0.13, 0, r.range(-0.1, 0.1))), r, books, bucket);
    let px = side > 0 ? -cellW / 2 + 0.02 : cellW / 2 - 0.02 - 0.09;
    for (let k = 0; k < 3; k++) {
      const t = r.range(0.016, 0.03);
      uprightBook(books, r, at(trs(cx + px + t / 2, cy, -0.04, 0, Math.PI / 2, 0)), Math.min(cellH - 0.03, r.range(0.19, 0.24)), t);
      px += t + 0.002;
    }
  }
  // 위: 흰 경사 진열판(칸 쪽을 향함) + 책 네 권, 뒤쪽엔 눕힌 책 더미
  const lean = 0.5;
  const plateH = 0.3;
  bucket.add('paint', bevelBox(w - 0.1, plateH, 0.014, 0.004, 1), at(trs(0, h + 0.01, 0.03, -lean).multiply(trs(0, plateH / 2, 0))));
  bucket.add('paint', bevelBox(w - 0.1, 0.03, 0.03, 0.006, 1), at(trs(0, h + 0.015, 0.06)));
  bucket.add('paint', bevelBox(0.014, plateH * Math.cos(lean), 0.02, 0.004, 1), at(trs(0, h + (plateH * Math.cos(lean)) / 2, -0.11)));
  const n = 4;
  for (let i = 0; i < n; i++) {
    const bx = (i - (n - 1) / 2) * ((w - 0.2) / n);
    const bh = r.range(0.2, 0.24);
    const m = at(trs(bx, h + 0.03, 0.045, -lean).multiply(trs(0, 0, 0.012, 0, -Math.PI / 2, 0)));
    books.add(m.multiply(_scl.makeScale(0.02, bh, bh * 0.7)), bookColor(r), r.int(0, 3));
  }
  stackBooks(at(trs(-w * 0.28, h, -0.12, 0, 0.2)), r, books, 3);
  stackBooks(at(trs(w * 0.22, h, -0.13, 0, -0.15)), r, books, 2);
}

/** 검은 철제 스툴 위 노란 플라스틱 책 상자(중고책 균일가 상자) */
export function buildCrate(bucket: MergeBucket, rng: Rng, books: BookCollector): void {
  if (!isPresent(CRATE)) return;
  const r = rng.fork('crate');
  const at = (m: THREE.Matrix4) => trs(CRATE.x, 0, CRATE.z, 0, CRATE.ry).multiply(m);
  const sh = 0.5;
  // 스툴: 둥근 나무 좌판 + 철제 다리 넷 + 발걸이 링
  const top = new THREE.CylinderGeometry(0.17, 0.17, 0.03, 24);
  projectUV(top, 'y', { offset: [r.float(), r.float()] });
  bucket.add('walnut', top, at(trs(0, sh - 0.015, 0)));
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const leg = new THREE.CylinderGeometry(0.009, 0.009, sh - 0.02, 8);
    bucket.add('iron', leg, at(trs(Math.cos(a) * 0.15, (sh - 0.03) / 2, Math.sin(a) * 0.15, Math.sin(a) * 0.1, 0, -Math.cos(a) * 0.1)));
  }
  bucket.add('iron', new THREE.TorusGeometry(0.165, 0.007, 6, 28), at(trs(0, 0.16, 0, Math.PI / 2)));
  // 상자: 노란 판 다섯 장 + 손잡이 구멍 느낌의 띠
  const cw = 0.42, cd = 0.3, ch = 0.2, t = 0.012;
  const yellow = new THREE.Color(1.08, 0.86, 0.1);
  const base = trs(0, sh, 0);
  const put = (g: THREE.BufferGeometry, m: THREE.Matrix4, c = yellow) => bucket.add('paint', g, at(base.clone().multiply(m)), c);
  put(bevelBox(cw, t, cd, 0.003, 1), trs(0, t / 2, 0));
  for (const s of [-1, 1]) {
    put(bevelBox(cw, ch, t, 0.004, 1), trs(0, ch / 2, s * (cd / 2 - t / 2)));
    put(bevelBox(t, ch, cd, 0.004, 1), trs(s * (cw / 2 - t / 2), ch / 2, 0));
    put(bevelBox(cw + 0.016, 0.022, 0.02, 0.004, 1), trs(0, ch - 0.011, s * (cd / 2)));
    put(bevelBox(0.02, 0.022, cd + 0.016, 0.004, 1), trs(s * (cw / 2), ch - 0.011, 0));
    put(bevelBox(0.11, 0.03, 0.004, 0.001, 1), trs(0, ch * 0.62, s * (cd / 2 + 0.001)), new THREE.Color(0.75, 0.55, 0.05));
  }
  // 상자 속 책: 앞으로 살짝 기울여 줄지어
  let px = -cw / 2 + 0.03;
  while (px < cw / 2 - 0.05) {
    const bt = r.range(0.016, 0.03);
    uprightBook(books, r, at(base.clone().multiply(trs(px + bt / 2, t + 0.002, 0.01, 0.18, Math.PI / 2, 0))), r.range(0.2, 0.24), bt);
    px += bt + 0.004;
  }
}

/** 벽에 건 파란 현수막 "밤이 밀려온다"(운영자 매장의 행사 현수막을 본뜬 그림) */
export function buildBanner(): THREE.Group | null {
  if (!isPresent(BANNER)) return null;
  const { x, z, ry, w, h, y } = BANNER;
  const W = 600, H = Math.round(600 * (h / w));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const draw = () => {
    // 밤하늘 → 바다
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#2f49b5');
    sky.addColorStop(0.45, '#3f67c8');
    sky.addColorStop(0.52, '#5f8fd6');
    sky.addColorStop(0.56, '#274a98');
    sky.addColorStop(1, '#16306e');
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);
    // 파도 포말
    let seed = 7;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let row = 0; row < 9; row++) {
      const yy = H * (0.58 + row * 0.03);
      g.strokeStyle = `rgba(235,244,255,${0.75 - row * 0.05})`;
      g.lineWidth = 5 - row * 0.3;
      g.beginPath();
      for (let xx = -20; xx <= W + 20; xx += 14) {
        const py = yy + Math.sin(xx * 0.03 + row * 1.7) * 7 + (rnd() - 0.5) * 9;
        if (xx === -20) g.moveTo(xx, py);
        else g.lineTo(xx, py);
      }
      g.stroke();
    }
    // 빨간 세로 제목
    const serif = '"Noto Serif KR", "Apple SD Gothic Neo", serif';
    const sans = '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", sans-serif';
    g.fillStyle = '#e8322c';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `900 ${Math.round(W * 0.2)}px ${serif}`;
    const title = ['밤이', '밀려', '온다'];
    title.forEach((t, i) => g.fillText(t, W / 2, H * (0.12 + i * 0.125)));
    g.font = `800 ${Math.round(W * 0.06)}px ${sans}`;
    g.fillText('b.books', W / 2, H * 0.5);
    g.font = `700 ${Math.round(W * 0.052)}px ${sans}`;
    g.fillText('잠들지 않는 사람, 책과 함께하는', W / 2, H * 0.88);
    g.fillText('밀도 높은 밤', W / 2, H * 0.935);
  };
  draw();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  void document.fonts?.ready.then(() => {
    draw();
    tex.needsUpdate = true;
  });
  const group = new THREE.Group();
  group.name = 'night-banner';
  group.position.set(x, y, z);
  group.rotation.y = ry;
  const geo = new THREE.PlaneGeometry(w, h, 10, 1);
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.012 + Math.sin(p.getX(i) * 14) * 0.004);
  geo.computeVertexNormals();
  const cloth = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide }));
  cloth.receiveShadow = true;
  group.add(cloth);
  const rodMat = new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 0.7 });
  for (const s of [-1, 1]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, w + 0.06, 10), rodMat);
    rod.rotation.z = Math.PI / 2;
    rod.position.set(0, s * (h / 2), 0.014);
    group.add(rod);
  }
  return group;
}
