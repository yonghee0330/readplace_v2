// 크리스마스 책 눈사람(허브 게시판 오른쪽): 원목 소나무 수납 스툴 위에 책 17권을 배(책배·책머리)가 보이게 쌓고
// 검은 펠트 눈·입·단추, 주황 펠트 당근 코, 빨간 새틴 리본, 맨 위에 눕힌 『브이 포 벤데타』와 회색 펠트 모자.
// 누르면 통통 뛰며 몸을 흔들고 "메리 크리스마스~!" 말풍선과 눈송이·별 이모지가 떠오른다.
// 스툴은 고정, 눈사람(body)만 움직인다. 정적 부품은 재질별로 병합한다.
import * as THREE from 'three';
import { OVERLAY_LAYER } from '../../avatar/nameplate';
import type { Rng } from '../../core/rng';
import { MergeBucket, bevelBox, projectUV, tint, trs } from '../geom';
import { SNOWMAN, isPresent } from '../layout';
import { woodTexture } from '../textures';

export interface SnowmanProp {
  group: THREE.Group;
  /** 클릭 판정용(보이지 않는 상자) */
  hit: THREE.Mesh;
  poke: () => void;
  update: (dt: number, t: number) => void;
}

// ---- 스툴(이케아 원목 수납 스툴 느낌) ----
const ST_W = 0.5;
const ST_D = 0.26;
const ST_H = 0.45;
const TOP_T = 0.022;

// ---- 책 ----
const N_BOOKS = 17;
const COVER_COLORS = ['#f6f4ee', '#eef1f2', '#7cc7ae', '#f3ead6', '#5d8bd0', '#f6f4ee', '#e7d56b', '#fbfaf6', '#a8c2e0', '#f2c9cf', '#f6f4ee', '#8fd1c0'];
const SANS = '"Pretendard", "Apple SD Gothic Neo", system-ui, sans-serif';

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

/** 책배: 크림색 바탕 + 가는 가로 종이결 */
function pageTexture(r: Rng): THREE.CanvasTexture {
  const [c, g] = canvas(128, 256);
  g.fillStyle = '#f4eddc';
  g.fillRect(0, 0, 128, 256);
  for (let y = 0; y < 256; y += 2) {
    g.fillStyle = `rgba(120,100,70,${0.04 + r.float() * 0.08})`;
    g.fillRect(0, y, 128, 1);
  }
  // 가장자리 살짝 어둡게(표지 안쪽 그늘)
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, 'rgba(90,70,50,0.18)');
  gr.addColorStop(0.12, 'rgba(90,70,50,0)');
  gr.addColorStop(0.88, 'rgba(90,70,50,0)');
  gr.addColorStop(1, 'rgba(90,70,50,0.2)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 펠트: 잔털 노이즈(곱해서 쓰는 회색 맵) */
function feltTexture(r: Rng): THREE.CanvasTexture {
  const [c, g] = canvas(128, 128);
  const img = g.createImageData(128, 128);
  for (let i = 0; i < 128 * 128; i++) {
    const v = 200 + r.float() * 55;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  g.strokeStyle = 'rgba(255,255,255,0.25)';
  g.lineWidth = 0.6;
  for (let i = 0; i < 260; i++) {
    const x = r.float() * 128, y = r.float() * 128, a = r.float() * Math.PI * 2, l = 2 + r.float() * 5;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** 맨 위 눕힌 책의 책등 */
function vendettaSpine(): THREE.CanvasTexture {
  const W = 1024, H = 120;
  const [c, g] = canvas(W, H);
  g.fillStyle = '#121212';
  g.fillRect(0, 0, W, H);
  g.textBaseline = 'middle';
  // 왼쪽 작은 로고 자리
  g.fillStyle = '#e9e9e9';
  g.font = `800 22px ${SANS}`;
  g.fillText('VERTIGO', 30, H / 2);
  g.fillRect(140, 22, 2, H - 44);
  // 저자
  g.font = `700 26px ${SANS}`;
  g.fillText('ALAN MOORE', 170, H / 2 - 17);
  g.fillText('DAVID LLOYD', 170, H / 2 + 17);
  // 제목(빨강)
  g.fillStyle = '#d4161c';
  g.font = `900 52px ${SANS}`;
  g.fillText('V FOR VENDETTA', 350, H / 2 + 2);
  g.fillStyle = '#e9e9e9';
  g.font = `700 18px ${SANS}`;
  g.fillText('브이 포 벤데타', 792, H / 2);
  // 가면 얼굴(흰 얼굴 · 검은 수염과 눈썹 · 분홍 볼)
  const mx = 960, my = H / 2;
  g.fillStyle = '#f4f1ea';
  g.beginPath();
  g.ellipse(mx, my, 34, 46, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#111';
  g.beginPath();
  g.moveTo(mx - 26, my - 14); g.quadraticCurveTo(mx - 12, my - 26, mx - 3, my - 12); g.quadraticCurveTo(mx - 12, my - 17, mx - 26, my - 14);
  g.moveTo(mx + 26, my - 14); g.quadraticCurveTo(mx + 12, my - 26, mx + 3, my - 12); g.quadraticCurveTo(mx + 12, my - 17, mx + 26, my - 14);
  g.fill();
  g.beginPath();
  g.moveTo(mx, my + 8); g.quadraticCurveTo(mx - 20, my + 2, mx - 30, my + 18); g.quadraticCurveTo(mx - 14, my + 12, mx, my + 14);
  g.quadraticCurveTo(mx + 14, my + 12, mx + 30, my + 18); g.quadraticCurveTo(mx + 20, my + 2, mx, my + 8);
  g.fill();
  g.fillRect(mx - 2, my + 18, 4, 18);
  g.fillStyle = 'rgba(214,120,130,0.8)';
  for (const sx of [-1, 1]) {
    g.beginPath();
    g.arc(mx + sx * 18, my + 2, 6, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** 말풍선 */
function bubbleTexture(): THREE.CanvasTexture {
  const W = 760, H = 250;
  const [c, g] = canvas(W, H);
  const r = 64, bh = 190;
  g.fillStyle = '#fffdf8';
  g.strokeStyle = '#c4141f';
  g.lineWidth = 7;
  roundRect(g, 8, 6, W - 22, bh - 10, r);
  g.fill();
  g.stroke();
  // 꼬리
  g.beginPath();
  g.moveTo(W / 2 - 34, bh - 6);
  g.lineTo(W / 2 - 4, H - 6);
  g.lineTo(W / 2 + 26, bh - 6);
  g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(W / 2 - 34, bh - 4);
  g.lineTo(W / 2 - 4, H - 6);
  g.lineTo(W / 2 + 26, bh - 4);
  g.stroke();
  g.fillStyle = '#fffdf8';
  g.fillRect(W / 2 - 30, bh - 16, 52, 10);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `900 66px ${SANS}`;
  g.fillStyle = '#c4141f';
  g.fillText('🎄 메리 크리스마스~! ⛄', W / 2 - 6, bh / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function emojiTexture(e: string): THREE.CanvasTexture {
  const [c, g] = canvas(128, 128);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `96px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  g.fillText(e, 64, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 경로를 따라가는 납작한 리본 띠. hints는 각 점에서 띠 면이 향할 방향(법선 힌트). */
function ribbonStrip(curve: THREE.Curve<THREE.Vector3>, hint: (u: number, p: THREE.Vector3, tan: THREE.Vector3) => THREE.Vector3, width: number, seg = 48): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const u = i / seg;
    const p = curve.getPoint(u);
    const tan = curve.getTangent(u).normalize();
    const n = hint(u, p, tan);
    const side = new THREE.Vector3().crossVectors(tan, n).normalize().multiplyScalar(width / 2);
    pos.push(p.x - side.x, p.y - side.y, p.z - side.z, p.x + side.x, p.y + side.y, p.z + side.z);
    if (i < seg) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** 소나무 스툴(병합 버킷, 로컬 좌표: 바닥 중심, 앞 +z) */
function buildStool(b: MergeBucket, r: Rng): void {
  const pine = (g: THREE.BufferGeometry, grain: 'x' | 'y' | 'z', m: THREE.Matrix4, k = 1) => {
    projectUV(g, grain, { offset: [r.float(), r.float()] });
    b.add('pine', g, m, new THREE.Color(k, k * 0.99, k * 0.97));
  };
  // 상판: 판재 두 장(가운데 손잡이 홈)
  for (const sz of [-1, 1]) {
    pine(bevelBox(ST_W, TOP_T, ST_D / 2 - 0.002, 0.004, 2), 'x', trs(0, ST_H - TOP_T / 2, sz * (ST_D / 4 + 0.001)), r.range(0.95, 1.05));
  }
  b.add('pine', bevelBox(0.11, 0.003, 0.026, 0.001), trs(0, ST_H + 0.0003, 0.01), new THREE.Color(0.42, 0.33, 0.24));
  // 옆판: 위가 좁은 사다리꼴 + 아래 아치
  const sx = ST_W / 2 - 0.045;
  const shape = new THREE.Shape();
  const hb = ST_D / 2, ht = 0.1, y1 = ST_H - TOP_T;
  shape.moveTo(-hb, 0);
  shape.lineTo(-0.07, 0);
  shape.absellipse(0, 0, 0.07, 0.04, Math.PI, 0, true, 0);
  shape.lineTo(hb, 0);
  shape.lineTo(ht, y1);
  shape.lineTo(-ht, y1);
  shape.closePath();
  for (const s of [-1, 1]) {
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1, curveSegments: 10 });
    g.translate(0, 0, -0.011);
    g.rotateY(Math.PI / 2);
    pine(g, 'y', trs(s * sx, 0, 0), r.range(0.93, 1.02));
  }
  // 아래 수납 상자: 앞·뒤 판(판재 2장씩) + 바닥
  const inner = sx * 2 - 0.006;
  for (const sz of [-1, 1]) {
    for (let k = 0; k < 2; k++) {
      pine(bevelBox(inner, 0.08, 0.016, 0.003), 'x', trs(0, 0.095 + k * 0.081, sz * 0.108), r.range(0.94, 1.06));
    }
  }
  pine(bevelBox(inner, 0.014, 0.2, 0.003), 'x', trs(0, 0.062, 0), 0.9);
  // 나사 머리(상판 네 귀 + 옆판)
  const screw = new THREE.CylinderGeometry(0.0045, 0.0045, 0.002, 10);
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    b.add('steel', screw, trs(x * sx, ST_H + 0.001, z * 0.075));
  }
  const side = screw.clone().rotateZ(Math.PI / 2);
  for (const x of [-1, 1]) for (const y of [0.11, 0.17]) {
    b.add('steel', side, trs(x * (sx + 0.0125), y, 0.108));
  }
}

export function buildSnowman(rng: Rng): SnowmanProp | null {
  if (!isPresent(SNOWMAN)) return null;
  const r = rng.fork('snowman');
  const { x, z, ry } = SNOWMAN;

  const pineTex = woodTexture('pine', r.fork('pine'), 512);
  const felt = feltTexture(r.fork('felt'));
  const mats: Record<string, THREE.Material> = {
    pine: new THREE.MeshStandardMaterial({ map: pineTex.map, roughnessMap: pineTex.rough, roughness: 0.9, vertexColors: true }),
    steel: new THREE.MeshStandardMaterial({ color: 0xb8b8b4, metalness: 0.8, roughness: 0.35, vertexColors: true }),
    pages: new THREE.MeshStandardMaterial({ map: pageTexture(r.fork('pages')), roughness: 0.95, vertexColors: true }),
    cover: new THREE.MeshStandardMaterial({ roughness: 0.6, vertexColors: true }),
    feltBlack: new THREE.MeshStandardMaterial({ map: felt, color: 0x141414, roughness: 1, vertexColors: true }),
    feltOrange: new THREE.MeshStandardMaterial({ map: felt, color: 0xff6a1c, roughness: 1, vertexColors: true }),
    feltHat: new THREE.MeshStandardMaterial({ map: felt, color: 0x6c6c6a, roughness: 1, vertexColors: true }),
    ribbon: new THREE.MeshStandardMaterial({ color: 0xc8121d, roughness: 0.32, metalness: 0.12, side: THREE.DoubleSide, vertexColors: true }),
  };

  const group = new THREE.Group();
  group.name = 'snowman';
  group.position.set(x, 0, z);
  group.rotation.y = ry;

  const stool = new MergeBucket();
  buildStool(stool, r.fork('stool'));
  group.add(stool.build(mats));

  // 눈사람 몸(스툴 상판 위가 원점)
  const body = new THREE.Group();
  body.position.y = ST_H;
  group.add(body);
  const bb = new MergeBucket();

  // 책 쌓기(0 = 맨 아래)
  const books: { y0: number; y1: number; front: number; w: number; d: number; ox: number }[] = [];
  let y = 0;
  for (let i = 0; i < N_BOOKS; i++) {
    const t = r.range(0.017, 0.023);
    const w = r.range(0.222, 0.246);
    const d = r.range(0.148, 0.165);
    const ox = r.range(-0.009, 0.009);
    const oz = r.range(-0.004, 0.004);
    const rot = r.range(-0.03, 0.03);
    const cov = 0.0016;
    const m = (yy: number) => trs(ox, yy, oz, 0, rot);
    const page = new THREE.BoxGeometry(w, t - cov * 2, d);
    const k = r.range(0.93, 1.02);
    bb.add('pages', page, m(y + t / 2), new THREE.Color(k, k, k * r.range(0.95, 1.0)));
    const col = new THREE.Color(COVER_COLORS[r.int(0, COVER_COLORS.length - 1)]);
    for (const cy of [y + cov / 2, y + t - cov / 2]) {
      bb.add('cover', new THREE.BoxGeometry(w + 0.004, cov, d + 0.003), m(cy), col);
    }
    books.push({ y0: y, y1: y + t, front: oz + d / 2 + 0.0015, w, d, ox });
    y += t;
  }
  const stackTop = y;
  /** 위에서 k번째 책(1부터)의 높이 frac(0=아래, 1=위)과 그 앞면 z */
  const at = (fromTop: number, frac = 0.5) => {
    const bk = books[N_BOOKS - fromTop];
    return { y: bk.y0 + (bk.y1 - bk.y0) * frac, z: bk.front };
  };

  // 펠트 얼굴·단추
  const disc = (rad: number) => new THREE.CylinderGeometry(rad, rad, 0.003, 28).rotateX(Math.PI / 2);
  const putDisc = (rad: number, px: number, fromTop: number, frac: number) => {
    const p = at(fromTop, frac);
    bb.add('feltBlack', disc(rad), trs(px, p.y, p.z + 0.0018, 0, 0, r.range(0, 3)));
  };
  putDisc(0.02, -0.052, 2, 0.5);
  putDisc(0.02, 0.052, 2, 0.5);
  // 입(웃는 곡선 5점)
  putDisc(0.0125, -0.083, 4, 0.1);
  putDisc(0.0125, -0.046, 5, 0.6);
  putDisc(0.0125, -0.005, 6, 0.85);
  putDisc(0.0125, 0.037, 5, 0.6);
  putDisc(0.0125, 0.074, 4, 0.1);
  // 단추 셋
  putDisc(0.021, -0.002, 11, 0.2);
  putDisc(0.021, -0.002, 13, 0.5);
  putDisc(0.021, -0.002, 15, 0.8);
  // 당근 코(왼쪽을 향한 펠트 삼각형)
  {
    const s = new THREE.Shape();
    s.moveTo(0.012, -0.016);
    s.quadraticCurveTo(0.016, 0, 0.012, 0.016);
    s.lineTo(-0.07, 0.003);
    s.quadraticCurveTo(-0.074, -0.001, -0.068, -0.004);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.003, bevelEnabled: false, curveSegments: 6 });
    const p = at(4, 0.85);
    bb.add('feltOrange', g, trs(0.012, p.y + 0.004, p.z + 0.0005, 0, 0, 0.06));
  }

  // 리본: 위에서 8·9번째 책 사이를 두른 띠
  const neckY = books[N_BOOKS - 9].y1;
  let maxF = 0, maxW = 0, maxB = 0;
  for (const bk of books.slice(N_BOOKS - 10, N_BOOKS - 7)) {
    maxF = Math.max(maxF, bk.front);
    maxW = Math.max(maxW, bk.w / 2 + Math.abs(bk.ox));
    maxB = Math.max(maxB, bk.d - bk.front);
  }
  const bandH = 0.026, bt = 0.0025;
  const f = maxF + 0.003, hw = maxW + 0.004, bz = -(maxB + 0.003);
  bb.add('ribbon', new THREE.BoxGeometry(hw * 2, bandH, bt), trs(0, neckY, f));
  bb.add('ribbon', new THREE.BoxGeometry(hw * 2, bandH, bt), trs(0, neckY, bz));
  for (const s of [-1, 1]) bb.add('ribbon', new THREE.BoxGeometry(bt, bandH, f - bz), trs(s * hw, neckY, (f + bz) / 2));

  // 늘어진 꼬리 두 가닥: 몸 앞을 따라 내려와 스툴 상판에 닿고 앞 모서리 아래로 늘어진다
  const front = f + 0.004;
  const edge = ST_D / 2 + 0.006;
  const tail = (pts: [number, number, number][], hints: [number, number, number][]) => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.4);
    const hc = new THREE.CatmullRomCurve3(hints.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.4);
    bb.add('ribbon', ribbonStrip(curve, (u) => hc.getPoint(u).normalize(), 0.026, 90));
  };
  const ny = neckY - 0.008;
  tail(
    [[-0.004, ny, front], [-0.03, ny - 0.07, front + 0.004], [-0.05, 0.1, front + 0.008], [-0.068, 0.025, front + 0.02],
      [-0.08, 0.0035, front + 0.045], [-0.088, 0.0035, edge - 0.01], [-0.09, -0.012, edge + 0.004], [-0.094, -0.11, edge + 0.006], [-0.088, -0.2, edge + 0.005]],
    [[0, 0, 1], [0.1, 0, 1], [0.1, 0, 1], [0, 0.6, 1], [0, 1, 0.1], [0, 1, 0], [0, 0.6, 1], [0, 0, 1], [0.1, 0, 1]],
  );
  tail(
    [[0.004, ny, front], [0.035, ny - 0.06, front + 0.004], [0.062, 0.13, front + 0.01], [0.085, 0.035, front + 0.022],
      [0.098, 0.0035, front + 0.05], [0.108, 0.0035, edge - 0.01], [0.111, -0.012, edge + 0.004], [0.116, -0.15, edge + 0.006], [0.108, -0.3, edge + 0.005]],
    [[0, 0, 1], [-0.1, 0, 1], [-0.1, 0, 1], [0, 0.6, 1], [0, 1, 0.1], [0, 1, 0], [0, 0.6, 1], [0, 0, 1], [-0.1, 0, 1]],
  );
  // 매듭
  bb.add('ribbon', bevelBox(0.026, 0.026, 0.014, 0.006, 2), trs(0, neckY, front + 0.004, 0, 0, 0.2));

  const bodyStatic = bb.build(mats);
  body.add(bodyStatic);

  // 나비 고리(흔들리도록 따로)
  const bow = new THREE.Group();
  bow.position.set(0, neckY, front + 0.004);
  body.add(bow);
  const bowB = new MergeBucket();
  const loop = (theta: number, rx: number, ryy: number) => {
    const dir = new THREE.Vector3(Math.cos(theta), Math.sin(theta), 0);
    const perp = new THREE.Vector3(-dir.y, dir.x, 0);
    const pts: THREE.Vector3[] = [];
    const n = 24;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      pts.push(new THREE.Vector3()
        .addScaledVector(dir, rx - rx * Math.cos(a))
        .addScaledVector(perp, ryy * Math.sin(a))
        .add(new THREE.Vector3(0, 0, 0.012 * Math.sin(a / 2))));
    }
    const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.5);
    const center = dir.clone().multiplyScalar(rx);
    bowB.add('ribbon', ribbonStrip(curve, (_u, p) => {
      // 고리 면이 앞을 보게(띠 폭은 고리 반지름 방향) + 바깥쪽으로 살짝 비틀어 입체감
      const radial = p.clone().sub(center).setZ(0).normalize();
      return new THREE.Vector3(0, 0, 1).addScaledVector(radial, 0.35).normalize();
    }, 0.017, 64));
  };
  loop(Math.PI + 0.42, 0.05, 0.026);
  loop(0.05, 0.046, 0.024);
  bow.add(bowB.build(mats));

  // 맨 위: 눕힌 『브이 포 벤데타』(책등이 앞)
  const vw = 0.3, vh = 0.03, vd = 0.19;
  const black = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.55 });
  const pagesSide = mats.pages;
  const vend = new THREE.Mesh(new THREE.BoxGeometry(vw, vh, vd), [
    pagesSide, pagesSide, black, black,
    new THREE.MeshStandardMaterial({ map: vendettaSpine(), roughness: 0.5 }), pagesSide,
  ]);
  // 페이지 면 재질은 정점색을 쓰므로 흰색으로 채운다
  tint(vend.geometry, 0xffffff);
  const topFront = books[N_BOOKS - 1].front;
  vend.position.set(0.026, stackTop + vh / 2, topFront - vd / 2 + 0.006);
  vend.rotation.y = -0.02;
  vend.castShadow = vend.receiveShadow = true;
  body.add(vend);

  // 펠트 모자(세워 둔 회색 펠트 판) — 아랫변을 축으로 흔들린다
  const hat = new THREE.Group();
  hat.position.set(-0.004, stackTop + vh, vend.position.z - 0.02);
  body.add(hat);
  const hatB = new MergeBucket();
  const hatG = bevelBox(0.17, 0.2, 0.006, 0.0015, 1);
  projectUV(hatG, 'x', { along: 6, across: 6 });
  hatB.add('feltHat', hatG, trs(0, 0.099, 0));
  hat.add(hatB.build(mats));

  group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  // 클릭 판정 상자(스툴 + 눈사람)
  const totalH = ST_H + stackTop + vh + 0.2;
  const hit = new THREE.Mesh(new THREE.BoxGeometry(ST_W + 0.04, totalH, ST_D + 0.08), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = totalH / 2;
  hit.name = 'snowman-hit';
  hit.castShadow = hit.receiveShadow = false;
  group.add(hit);

  // 말풍선 + 이모지 불꽃(항상 위에 보이게)
  const headY = ST_H + stackTop + vh + 0.2;
  const bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubbleTexture(), transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
  bubble.renderOrder = 999;
  // AO 패스(레이어 0)에 잡히면 사각형 그늘이 생기므로 오버레이 레이어로
  bubble.layers.set(OVERLAY_LAYER);
  bubble.visible = false;
  const BUB_W = 0.92, BUB_H = BUB_W * (250 / 760);
  bubble.center.set(0.5, 0);
  bubble.position.set(0, headY + 0.04, 0.05);
  group.add(bubble);
  const EMOJI = ['❄️', '✨', '🎁', '⭐', '❄️', '🔔', '✨', '❄️'];
  const sparks = EMOJI.map((e, i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture(e), transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
    s.renderOrder = 998;
    s.layers.set(OVERLAY_LAYER);
    s.visible = false;
    group.add(s);
    const a = (i / EMOJI.length) * Math.PI * 2;
    return { s, vx: Math.cos(a) * 0.16, vz: Math.sin(a) * 0.05 + 0.04, delay: i * 0.12, spin: r.range(-2, 2) };
  });

  let anim = -1; // 인사 동작 경과(초). 음수면 쉬는 중
  const DUR = 2.7;
  const BUB = 3.6;
  const easeBack = (k: number) => {
    const c1 = 1.9, c3 = c1 + 1;
    return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
  };

  return {
    group,
    hit,
    poke: () => {
      anim = 0;
    },
    update: (dt, t) => {
      // 쉬는 중: 살랑살랑
      let rz = Math.sin(t * 1.3) * 0.01;
      let ryy = 0, lift = 0, sy = 1;
      let hatRz = Math.sin(t * 0.9 + 1) * 0.025;
      let bowRz = Math.sin(t * 1.7) * 0.04;
      if (anim >= 0) {
        anim += dt;
        const a = anim;
        if (a < DUR) {
          const env = Math.max(0, 1 - a / DUR);
          // 통통 세 번
          const hopT = 0.62;
          if (a < hopT * 3) {
            const p = (a % hopT) / hopT;
            if (p < 0.16) sy = 1 - 0.1 * Math.sin((Math.PI * p) / 0.16);
            else if (p < 0.84) {
              const q = (p - 0.16) / 0.68;
              lift = Math.sin(Math.PI * q) * 0.085;
              sy = 1 + 0.05 * Math.sin(Math.PI * q);
            } else sy = 1 - 0.07 * Math.sin((Math.PI * (p - 0.84)) / 0.16);
          }
          rz += Math.sin(a * Math.PI * 2 * 1.6) * 0.16 * env;
          ryy = Math.sin(a * Math.PI * 2 * 0.75) * 0.3 * env;
          hatRz += Math.sin(a * Math.PI * 2 * 2.3 + 0.7) * 0.32 * env;
          bowRz += Math.sin(a * Math.PI * 2 * 3.1) * 0.35 * env;
        }
        // 말풍선
        if (a < BUB) {
          const k = Math.min(1, a / 0.38);
          const out = a > BUB - 0.4 ? Math.max(0, (BUB - a) / 0.4) : 1;
          const s = Math.max(0.001, easeBack(k)) * out;
          bubble.visible = true;
          bubble.scale.set(BUB_W * s, BUB_H * s, 1);
          bubble.position.y = headY + 0.04 + Math.sin(a * 5) * 0.008;
          bubble.material.opacity = out;
        } else {
          bubble.visible = false;
        }
        for (const sp of sparks) {
          const b = a - sp.delay;
          const life = 1.7;
          if (b < 0 || b > life) {
            sp.s.visible = false;
            continue;
          }
          const k = b / life;
          sp.s.visible = true;
          sp.s.position.set(sp.vx * b, headY - 0.12 + b * 0.32 - b * b * 0.04, sp.vz * b + 0.06);
          const sc = 0.075 * Math.min(1, b / 0.18);
          sp.s.scale.set(sc, sc, 1);
          sp.s.material.rotation = sp.spin * b;
          sp.s.material.opacity = 1 - k * k;
        }
        if (a > Math.max(DUR, BUB, sparks[sparks.length - 1].delay + 1.7)) anim = -1;
      }
      body.position.y = ST_H + lift;
      const sxz = 1 + (1 - sy) * 0.5;
      body.scale.set(sxz, sy, sxz);
      body.rotation.set(0, ryy, rz);
      hat.rotation.z = hatRz;
      bow.rotation.z = bowRz;
    },
  };
}
