// 시작 화면 입구 장면: 지하로 내려가는 계단 → 흰 복도(큰 현수막·노란 배너·원목 선반) → 주황빛이 새는 짙은 초록 문.
// 실제 비북스 입구 영상(2026-11)을 참고해 절차 생성으로 만든다. 외부 에셋 없음.
// "책방 입장하기"를 누르면 카메라가 계단을 내려가 복도를 지나 문이 열리고 빛 속으로 들어간다.
// 본 공간과 다른 작은 WebGL 캔버스를 쓰고, 입장이 끝나면 컨텍스트를 버린다.
import * as THREE from 'three';
import { Rng } from '../core/rng';
import { bevelBox, projectUV } from '../scene/geom';
import { plasterTexture, woodTexture } from '../scene/textures';

export interface Entrance {
  /** 계단을 내려가 문으로 들어가는 연출. 끝나면(또는 건너뛰면) resolve */
  play: () => Promise<void>;
  /** 연출 건너뛰기(재생 중 화면을 한 번 더 누르면) */
  skip: () => void;
  dispose: () => void;
  /** 디버그: 연출을 t초 시점에 멈춰 둔다(null이면 해제) */
  seek: (t: number | null) => void;
}

const SANS = '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Arial Black", system-ui, sans-serif';
const SERIF = '"Noto Serif KR", "Apple SD Gothic Neo", serif';

// ---- 치수(m). 원점 = 계단 꼭대기 층계참 앞 모서리, -z로 내려간다 ----
const HALF_W = 0.9; // 계단·복도 반폭
const STEPS = 10;
const RISE = 0.17;
const RUN = 0.27;
const STAIR_LEN = STEPS * RUN;
const FLOOR_Y = -STEPS * RISE; // 지하 복도 바닥
const CEIL_H = 2.75;
const CORRIDOR = 4.3;
const DOOR_Z = -(STAIR_LEN + CORRIDOR);
const DOOR_W = 0.96;
const DOOR_H = 2.1;
const EYE = 1.46;

function cv(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}
function tex(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** 복도 왼쪽 벽의 큰 흰 현수막 */
function bannerTexture(): THREE.CanvasTexture {
  const W = 2048, H = 1150;
  const [c, g] = cv(W, H);
  g.fillStyle = '#f4f3ef';
  g.fillRect(0, 0, W, H);
  // 천 주름(세로로 옅게)
  for (let i = 0; i < 9; i++) {
    const x = 120 + i * 230 + Math.sin(i * 7.3) * 40;
    const gr = g.createLinearGradient(x - 60, 0, x + 60, 0);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(0.5, 'rgba(60,60,70,0.05)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(x - 60, 0, 120, H);
  }
  // 엠블럼: 둥근 글자 + 책 읽는 빨간 사람
  const ex = 1180, ey = 330;
  g.fillStyle = '#16181d';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `900 64px ${SANS}`;
  const arc = '100 BOOK STORES';
  for (let i = 0; i < arc.length; i++) {
    const a = -Math.PI * 0.86 + (i / (arc.length - 1)) * Math.PI * 0.72;
    g.save();
    g.translate(ex + Math.cos(a) * 250, ey + 60 + Math.sin(a) * 250);
    g.rotate(a + Math.PI / 2);
    g.fillText(arc[i]!, 0, 0);
    g.restore();
  }
  g.fillStyle = '#c8232c';
  g.beginPath();
  g.arc(ex, ey - 20, 34, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(ex - 70, ey + 110);
  g.quadraticCurveTo(ex - 60, ey + 10, ex, ey + 14);
  g.quadraticCurveTo(ex + 60, ey + 10, ex + 70, ey + 110);
  g.closePath();
  g.fill();
  g.fillStyle = '#f4f3ef';
  g.strokeStyle = '#16181d';
  g.lineWidth = 5;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(ex, ey + 62);
    g.lineTo(ex + s * 62, ey + 44);
    g.lineTo(ex + s * 62, ey + 96);
    g.lineTo(ex, ey + 112);
    g.closePath();
    g.fill();
    g.stroke();
  }
  g.fillStyle = '#16181d';
  g.font = `700 26px ${SANS}`;
  g.fillText('EST', ex - 150, ey + 30);
  g.fillText('2026', ex - 150, ey + 64);
  g.font = `900 66px ${SANS}`;
  g.fillText('100 CURATIONS', ex, ey + 190);
  // 큰 카피
  g.textAlign = 'left';
  g.font = `900 210px ${SANS}`;
  g.fillText('BE FREE,', 70, 760);
  g.fillText('WITH BOOKS', 70, 960);
  g.font = `500 30px ${SANS}`;
  g.fillStyle = '#2a2d33';
  const lines = [
    'b.books is a platform where anyone can start their own bookstore.',
    'Through the curation of a hundred booksellers, we find our next page.',
    'A place that tells stories through books — come in, find your story.',
  ];
  lines.forEach((l, i) => g.fillText(l, 80, 1040 + i * 40));
  return tex(c);
}

/** 오른쪽 벽 위 노란 가로 현수막 */
function yellowBannerTexture(): THREE.CanvasTexture {
  const W = 1400, H = 420;
  const [c, g] = cv(W, H);
  g.fillStyle = '#f2e63a';
  g.fillRect(0, 0, W, H);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#1c2a7a';
  g.font = `900 150px ${SANS}`;
  g.fillText('BOOK & FLEA', W / 2, 140);
  g.font = `900 120px ${SANS}`;
  g.fillText('b.book day', W / 2, 300);
  return tex(c);
}

/** 천장에 매단 안내등: B1 비북스 ↓ */
function hangSignTexture(): THREE.CanvasTexture {
  const W = 1024, H = 300;
  const [c, g] = cv(W, H);
  g.fillStyle = '#1d3a2b';
  g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(244,230,200,0.5)';
  g.lineWidth = 6;
  g.strokeRect(14, 14, W - 28, H - 28);
  g.textBaseline = 'middle';
  g.fillStyle = '#f6edd8';
  g.textAlign = 'left';
  g.font = `900 150px ${SANS}`;
  g.fillText('B1', 60, H / 2 + 6);
  g.fillRect(300, 60, 4, H - 120);
  g.font = `800 96px ${SANS}`;
  g.fillText('b.books', 340, H / 2 - 30);
  g.font = `500 46px ${SERIF}`;
  g.fillStyle = 'rgba(246,237,216,0.85)';
  g.fillText('비북스 · 내려오세요', 344, H / 2 + 62);
  // 아래 화살표
  g.fillStyle = '#f2c46a';
  g.beginPath();
  g.moveTo(860, 90);
  g.lineTo(960, 90);
  g.lineTo(910, 210);
  g.closePath();
  g.fill();
  return tex(c);
}

/** 문 옆 원목 현판 */
function plaqueTexture(): THREE.CanvasTexture {
  const W = 512, H = 380;
  const [c, g] = cv(W, H);
  g.fillStyle = '#c9a36c';
  g.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 3) {
    g.fillStyle = `rgba(110,70,30,${0.03 + Math.abs(Math.sin(y * 0.21)) * 0.06})`;
    g.fillRect(0, y, W, 2);
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#fbf6ea';
  g.font = `900 120px ${SANS}`;
  g.fillText('b.books', W / 2, 150);
  g.font = `700 30px ${SANS}`;
  g.fillText('COME IN, FIND YOUR STORY', W / 2, 270);
  return tex(c);
}

/** 문 앞 발매트 */
function matTexture(): THREE.CanvasTexture {
  const W = 512, H = 320;
  const [c, g] = cv(W, H);
  g.fillStyle = '#b9b3a8';
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = `rgba(${40 + Math.random() * 60},${40 + Math.random() * 50},${40 + Math.random() * 40},0.18)`;
    g.fillRect(Math.random() * W, Math.random() * H, 2, 2);
  }
  g.fillStyle = '#2b2a55';
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.font = `800 62px ${SANS}`;
  g.fillText('oh', 120, 110);
  g.font = `900 104px ${SANS}`;
  g.fillText('Hello', 120, 210);
  return tex(c);
}

/** 문 안쪽: 주황빛 실내와 안쪽 나무 문(창 너머로 책 빛깔) */
function insideTexture(): THREE.CanvasTexture {
  const W = 512, H = 1024;
  const [c, g] = cv(W, H);
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#e2b77c');
  gr.addColorStop(0.55, '#cf8f4c');
  gr.addColorStop(1, '#a8672f');
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  // 안쪽 나무 문
  g.fillStyle = '#b96a2c';
  g.fillRect(90, 120, 330, 904);
  g.fillStyle = 'rgba(80,36,10,0.35)';
  g.fillRect(90, 120, 10, 904);
  g.fillRect(410, 120, 10, 904);
  // 창: 서가 불빛
  g.fillStyle = '#5c7a3a';
  g.fillRect(170, 220, 170, 330);
  const cols = ['#d8b45a', '#8a4a2a', '#e8dcc0', '#3f6a4a', '#b8482e', '#f0c878', '#6a7fa8'];
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 12; i++) {
      g.fillStyle = cols[(i * 3 + row * 5) % cols.length]!;
      g.globalAlpha = 0.75;
      g.fillRect(176 + i * 13.5, 230 + row * 80, 11, 62);
    }
  }
  g.globalAlpha = 1;
  const glow = g.createRadialGradient(256, 380, 20, 256, 380, 420);
  glow.addColorStop(0, 'rgba(255,236,190,0.22)');
  glow.addColorStop(1, 'rgba(255,200,120,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);
  return tex(c);
}

/** 문틈에서 바닥으로 쏟아지는 빛(가산 혼합) */
function spillTexture(): THREE.CanvasTexture {
  const W = 256, H = 512;
  const [c, g] = cv(W, H);
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, 'rgba(255,190,110,0.95)');
  gr.addColorStop(0.4, 'rgba(255,170,90,0.4)');
  gr.addColorStop(1, 'rgba(255,150,70,0)');
  g.fillStyle = gr;
  g.beginPath();
  g.moveTo(W * 0.36, 0);
  g.lineTo(W * 0.64, 0);
  g.lineTo(W, H);
  g.lineTo(0, H);
  g.closePath();
  g.fill();
  const side = g.createLinearGradient(0, 0, W, 0);
  side.addColorStop(0, 'rgba(0,0,0,1)');
  side.addColorStop(0.25, 'rgba(0,0,0,0)');
  side.addColorStop(0.75, 'rgba(0,0,0,0)');
  side.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = side;
  g.fillRect(0, 0, W, H);
  return tex(c);
}

/** 문에 붙은 안내문(A4) */
function noticeTexture(accent: string): THREE.CanvasTexture {
  const [c, g] = cv(128, 180);
  g.fillStyle = '#f7f5ef';
  g.fillRect(0, 0, 128, 180);
  g.fillStyle = accent;
  g.fillRect(12, 14, 104, 40);
  g.fillStyle = 'rgba(40,40,40,0.55)';
  for (let i = 0; i < 9; i++) g.fillRect(14, 70 + i * 11, 60 + ((i * 37) % 40), 4);
  return tex(c);
}

/** 철망 보드(오른쪽 벽) */
function meshTexture(): THREE.CanvasTexture {
  const [c, g] = cv(256, 256);
  g.fillStyle = '#eceae4';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(255,255,255,0.95)';
  g.lineWidth = 3;
  for (let i = -256; i < 512; i += 18) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + 256, 256);
    g.moveTo(i + 256, 0);
    g.lineTo(i, 256);
    g.stroke();
  }
  g.strokeStyle = 'rgba(120,120,120,0.25)';
  g.lineWidth = 1;
  for (let i = -256; i < 512; i += 18) {
    g.beginPath();
    g.moveTo(i + 2, 0);
    g.lineTo(i + 258, 256);
    g.stroke();
  }
  return tex(c);
}

/** 테라조 계단·복도 바닥 */
function terrazzoTexture(r: Rng, base: string): THREE.CanvasTexture {
  const [c, g] = cv(256, 256);
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const v = r.float();
    g.fillStyle = v < 0.5 ? 'rgba(255,255,255,0.22)' : v < 0.8 ? 'rgba(60,55,50,0.2)' : 'rgba(150,110,80,0.22)';
    g.beginPath();
    g.ellipse(r.float() * 256, r.float() * 256, 1 + r.float() * 2.4, 0.8 + r.float() * 1.6, r.float() * 3, 0, Math.PI * 2);
    g.fill();
  }
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const ease = (k: number) => (k < 0 ? 0 : k > 1 ? 1 : k * k * (3 - 2 * k));

export function createEntrance(host: HTMLElement): Entrance | null {
  let renderer: THREE.WebGLRenderer;
  const canvas = document.createElement('canvas');
  canvas.className = 'start-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  } catch {
    return null;
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  // 어두운 바탕(.start-wall) 위, 글자(.start-stage) 아래
  const wall = host.querySelector('.start-wall');
  if (wall) wall.after(canvas);
  else host.prepend(canvas);
  const flash = document.createElement('div');
  flash.className = 'start-flash';
  flash.setAttribute('aria-hidden', 'true');
  canvas.after(flash);

  const rng = new Rng(20261129);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0d0b09);
  scene.fog = new THREE.Fog(0x0d0b09, 9, 22);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 40);
  const disposables: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  // ---- 재질 ----
  const plaster = keep(plasterTexture(rng.fork('plaster'), 256));
  plaster.wrapS = plaster.wrapT = THREE.RepeatWrapping;
  plaster.repeat.set(3, 2);
  const pine = woodTexture('pine', rng.fork('pine'), 256);
  const honey = woodTexture('honey', rng.fork('honey'), 256);
  keep(pine.map); keep(pine.rough); keep(honey.map); keep(honey.rough);
  const std = (p: THREE.MeshStandardMaterialParameters) => keep(new THREE.MeshStandardMaterial(p));
  const basic = (p: THREE.MeshBasicMaterialParameters) => keep(new THREE.MeshBasicMaterial(p));
  const M = {
    wall: std({ map: plaster, color: 0xdde3ea, roughness: 0.92 }),
    ceil: std({ color: 0xe6e4de, roughness: 0.95, side: THREE.DoubleSide }),
    step: std({ map: keep(terrazzoTexture(rng.fork('tz'), '#9d978c')), roughness: 0.55 }),
    nosing: std({ color: 0x2a2826, roughness: 0.7 }),
    floor: std({ map: keep(terrazzoTexture(rng.fork('fl'), '#b4ab9b')), roughness: 0.28, metalness: 0.05 }),
    pine: std({ map: pine.map, roughnessMap: pine.rough, roughness: 0.85 }),
    honey: std({ map: honey.map, roughnessMap: honey.rough, roughness: 0.8 }),
    green: std({ color: 0x1f3d2d, roughness: 0.45, metalness: 0.1 }),
    steel: std({ color: 0xb9b9b6, roughness: 0.35, metalness: 0.85 }),
    dark: std({ color: 0x1b1a18, roughness: 0.8 }),
    white: std({ color: 0xf2f0ea, roughness: 0.35 }),
    amber: std({ color: 0x5a3414, roughness: 0.25, metalness: 0.1 }),
    leaf: std({ color: 0x64784a, roughness: 0.7, side: THREE.DoubleSide }),
    lamp: basic({ color: 0xfff6e2 }),
  };
  (M.floor.map as THREE.Texture).repeat.set(2, 5);
  (M.step.map as THREE.Texture).repeat.set(2, 0.4);

  const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, parent: THREE.Object3D = scene): THREE.Mesh => {
    keep(g);
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const woodBox = (w: number, h: number, d: number, grain: 'x' | 'y' | 'z', m: THREE.Material = M.pine) => {
    const g = bevelBox(w, h, d, Math.min(0.006, Math.min(w, h, d) * 0.3), 2);
    projectUV(g, grain, { offset: [rng.float(), rng.float()] });
    return [g, m] as const;
  };

  // ---- 층계참 + 계단 ----
  add(new THREE.BoxGeometry(HALF_W * 2, 0.3, 2.4), M.step, 0, -0.15, 1.2);
  add(new THREE.BoxGeometry(HALF_W * 2, 0.012, 0.045), M.nosing, 0, 0.006, 0.02);
  for (let i = 0; i < STEPS; i++) {
    const top = -(i + 1) * RISE;
    const zc = -(i + 0.5) * RUN;
    // 디딤판(아래까지 꽉 찬 덩어리)
    add(new THREE.BoxGeometry(HALF_W * 2, 0.5, RUN + 0.02), M.step, 0, top - 0.25, zc);
    if (i < STEPS - 1) add(new THREE.BoxGeometry(HALF_W * 2, 0.012, 0.045), M.nosing, 0, top + 0.006, zc - RUN / 2 + 0.03);
  }
  // 복도 바닥
  const corMid = -(STAIR_LEN + CORRIDOR / 2);
  add(new THREE.BoxGeometry(HALF_W * 2, 0.1, CORRIDOR + 2.4), M.floor, 0, FLOOR_Y - 0.05, corMid - 1.2 + RUN / 2);

  // ---- 벽·천장 ----
  const wallLen = 2.4 + STAIR_LEN + CORRIDOR;
  const wallMid = 2.4 - wallLen / 2;
  const wallH = CEIL_H - FLOOR_Y;
  for (const s of [-1, 1]) {
    const w = add(new THREE.PlaneGeometry(wallLen, wallH), M.wall, s * HALF_W, FLOOR_Y + wallH / 2, wallMid);
    w.rotation.y = -s * Math.PI / 2;
  }
  // 천장: 층계참 위는 평평, 계단 위는 비스듬히, 복도 위는 평평
  const ceilTop = add(new THREE.PlaneGeometry(HALF_W * 2, 2.4), M.ceil, 0, CEIL_H, 1.2);
  ceilTop.rotation.x = Math.PI / 2;
  const slopeLen = Math.hypot(STAIR_LEN, STEPS * RISE);
  const ceilSlope = add(new THREE.PlaneGeometry(HALF_W * 2, slopeLen), M.ceil, 0, CEIL_H + FLOOR_Y / 2, -STAIR_LEN / 2);
  ceilSlope.rotation.x = Math.PI / 2 - Math.atan2(STEPS * RISE, STAIR_LEN);
  const corCeilY = FLOOR_Y + CEIL_H;
  const ceilCor = add(new THREE.PlaneGeometry(HALF_W * 2, CORRIDOR), M.ceil, 0, corCeilY, corMid);
  ceilCor.rotation.x = Math.PI / 2;
  // 뒤(카메라 뒤) 벽
  const back = add(new THREE.PlaneGeometry(HALF_W * 2, wallH), M.wall, 0, FLOOR_Y + wallH / 2, 2.4);
  back.rotation.y = Math.PI;

  // 매입등(빛나는 원판) + 실제 조명
  const downlight = (x: number, y: number, z: number, intensity: number, tilt = 0) => {
    const d = add(new THREE.CircleGeometry(0.075, 24), M.lamp, x, y - 0.004, z);
    d.rotation.x = Math.PI / 2 + tilt;
    const ring = add(new THREE.RingGeometry(0.075, 0.095, 24), M.white, x, y - 0.003, z);
    ring.rotation.x = Math.PI / 2 + tilt;
    const l = new THREE.PointLight(0xfff1dc, intensity, 7.5, 1.6);
    l.position.set(x, y - 0.25, z);
    scene.add(l);
    return l;
  };
  scene.add(new THREE.HemisphereLight(0xdfe6f0, 0x3a342c, 0.3));
  downlight(0, CEIL_H, 1.0, 1.1);
  // 안내등 둘레의 은은한 빛(비스듬한 천장이 새까맣지 않게)
  const signLight = new THREE.PointLight(0xffe9c8, 1.6, 4, 1.8);
  signLight.position.set(0, 1.15, -1.25);
  scene.add(signLight);
  downlight(0, corCeilY, -(STAIR_LEN + 0.9), 5.5);
  downlight(0, corCeilY, -(STAIR_LEN + 2.9), 5.5);

  // 난간(오른쪽 벽, 계단을 따라)
  {
    const ang = Math.atan2(STEPS * RISE, STAIR_LEN);
    const len = slopeLen + 0.5;
    const rail = add(new THREE.CylinderGeometry(0.022, 0.022, len, 12), M.honey, HALF_W - 0.075, FLOOR_Y / 2 + 0.92, -STAIR_LEN / 2);
    rail.rotation.x = Math.PI / 2 - ang;
    for (const k of [0.1, 0.5, 0.9]) {
      const bz = -STAIR_LEN * k;
      const by = FLOOR_Y * k + 0.9;
      const br = add(new THREE.CylinderGeometry(0.008, 0.008, 0.075, 8), M.steel, HALF_W - 0.037, by, bz);
      br.rotation.z = Math.PI / 2;
    }
  }

  // 천장에 매단 안내등(계단 꼭대기)
  {
    const g = new THREE.Group();
    // 비스듬한 천장 아래(문이 가리지 않는 높이)
    g.position.set(0, 1.43, -1.6);
    scene.add(g);
    add(new THREE.BoxGeometry(1.0, 0.3, 0.07), M.dark, 0, 0, 0, g);
    add(new THREE.PlaneGeometry(0.98, 0.287), basic({ map: keep(hangSignTexture()) }), 0, 0, 0.036, g);
    for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.004, 0.004, 0.2, 6), M.steel, s * 0.4, 0.25, 0, g);
  }

  // ---- 복도: 왼쪽 큰 현수막 ----
  {
    const bw = 3.3, bh = bw * (1150 / 2048);
    const m = add(new THREE.PlaneGeometry(bw, bh, 24, 1), std({ map: keep(bannerTexture()), roughness: 0.9 }), -HALF_W + 0.012, FLOOR_Y + 1.32, corMid - 0.15);
    m.rotation.y = Math.PI / 2;
    // 천의 잔잔한 굴곡
    const p = m.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 5.2) * 0.008);
    m.geometry.computeVertexNormals();
  }
  // 오른쪽 벽 위 노란 현수막(가로로 걸림)
  {
    const m = add(new THREE.PlaneGeometry(1.4, 0.42), std({ map: keep(yellowBannerTexture()), roughness: 0.85 }), HALF_W - 0.012, FLOOR_Y + 2.08, -(STAIR_LEN + 0.85));
    m.rotation.set(0, -Math.PI / 2, 0);
    m.rotateZ(0.015);
  }

  // ---- 복도 오른쪽: 원목 낮은 선반 + 소품 ----
  {
    const g = new THREE.Group();
    const len = 1.9, h = 0.74, d = 0.32;
    g.position.set(HALF_W - d / 2 - 0.01, FLOOR_Y, DOOR_Z + 0.55 + len / 2);
    scene.add(g);
    add(...woodBox(d, 0.022, len, 'z'), 0, h - 0.011, 0, g);
    add(...woodBox(d, 0.022, len, 'z'), 0, 0.05, 0, g);
    add(...woodBox(d - 0.02, 0.02, len, 'z'), 0, h / 2 + 0.02, 0, g);
    for (let i = 0; i <= 4; i++) add(...woodBox(d, h - 0.04, 0.02, 'y'), 0, h / 2, -len / 2 + 0.01 + (i * (len - 0.02)) / 4, g);
    add(new THREE.BoxGeometry(0.01, h - 0.06, len - 0.02), M.dark, d / 2 - 0.006, h / 2, 0, g);
    // 칸마다 잡지 더미
    const mag = ['#3d6f8f', '#d8c04a', '#b94a3a', '#e8e2d2', '#4d7a52', '#c98a3a', '#7a6aa8'];
    for (let i = 0; i < 4; i++) for (let row = 0; row < 2; row++) {
      const n = rng.int(2, 5);
      for (let k = 0; k < n; k++) {
        const mat = std({ color: mag[rng.int(0, mag.length - 1)]!, roughness: 0.6 });
        const b = add(new THREE.BoxGeometry(0.2, 0.012, 0.27), mat, -0.02, (row ? h / 2 + 0.036 : 0.068) + k * 0.013, -len / 2 + (i + 0.5) * (len / 4) + rng.range(-0.04, 0.04), g);
        b.rotation.y = rng.range(-0.15, 0.15);
      }
    }
    // 상판 위: 펼쳐 둔 잡지들
    for (let i = 0; i < 4; i++) {
      const mat = std({ color: mag[(i * 2 + 1) % mag.length]!, roughness: 0.5 });
      const b = add(new THREE.BoxGeometry(0.21, 0.008, 0.29), mat, rng.range(-0.03, 0.02), h + 0.005 + (i % 2) * 0.008, 0.05 + i * 0.22, g);
      b.rotation.y = rng.range(-0.2, 0.2);
    }
    // 흰 둥근 화병 + 올리브 가지
    const vase = add(new THREE.SphereGeometry(0.085, 20, 14), M.white, 0, h + 0.075, -0.42, g);
    vase.scale.y = 0.85;
    add(new THREE.CylinderGeometry(0.03, 0.04, 0.05, 14), M.white, 0, h + 0.155, -0.42, g);
    const leafG = keep(new THREE.SphereGeometry(0.022, 8, 6));
    for (let i = 0; i < 6; i++) {
      const a = rng.range(0, Math.PI * 2), lean = rng.range(0.15, 0.6), L = rng.range(0.32, 0.55);
      const stem = new THREE.Group();
      stem.position.set(0, h + 0.17, -0.42);
      stem.rotation.set(0, a, lean, 'YZX');
      g.add(stem);
      add(new THREE.CylinderGeometry(0.003, 0.004, L, 5), std({ color: 0x5a4a32, roughness: 0.9 }), 0, L / 2, 0, stem);
      for (let k = 0; k < 9; k++) {
        const lf = new THREE.Mesh(leafG, M.leaf);
        lf.position.set((k % 2 ? 1 : -1) * 0.022, L * (0.25 + k * 0.085), 0);
        lf.scale.set(1.5, 0.5, 0.25);
        lf.rotation.z = (k % 2 ? -1 : 1) * 0.7;
        stem.add(lf);
      }
    }
    // 디퓨저(갈색 병 + 검은 스틱)
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.11, 14), M.amber, 0.02, h + 0.055, -0.2, g);
    add(new THREE.CylinderGeometry(0.012, 0.014, 0.03, 10), M.dark, 0.02, h + 0.125, -0.2, g);
    for (let i = 0; i < 5; i++) {
      const s = add(new THREE.CylinderGeometry(0.0016, 0.0016, 0.24, 4), M.dark, 0.02, h + 0.24, -0.2, g);
      s.rotation.set(rng.range(-0.25, 0.25), 0, rng.range(-0.25, 0.25));
    }
    // 벽 철망 보드(원목 틀)
    const bw = 0.95, bh = 0.72, by = 1.55;
    const board = add(new THREE.PlaneGeometry(bw - 0.06, bh - 0.06), std({ map: keep(meshTexture()), roughness: 0.8 }), d / 2 - 0.004, by, 0.35, g);
    board.rotation.y = -Math.PI / 2;
    for (const s of [-1, 1]) {
      add(...woodBox(0.03, 0.035, bw, 'z'), d / 2 - 0.015, by + s * (bh / 2 - 0.017), 0.35, g);
      add(...woodBox(0.03, bh, 0.035, 'y'), d / 2 - 0.015, by, 0.35 + s * (bw / 2 - 0.017), g);
    }
    add(...woodBox(0.1, 0.02, bw, 'z'), d / 2 - 0.05, by - bh / 2 - 0.03, 0.35, g);
  }

  // ---- 문 벽 ----
  const doorFloor = FLOOR_Y;
  {
    const sideW = HALF_W - DOOR_W / 2;
    for (const s of [-1, 1]) {
      add(new THREE.PlaneGeometry(sideW, CEIL_H), M.wall, s * (DOOR_W / 2 + sideW / 2), doorFloor + CEIL_H / 2, DOOR_Z);
    }
    add(new THREE.PlaneGeometry(DOOR_W, CEIL_H - DOOR_H), M.wall, 0, doorFloor + DOOR_H + (CEIL_H - DOOR_H) / 2, DOOR_Z);
    // 초록 문틀
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.07, DOOR_H + 0.07, 0.14), M.green, s * (DOOR_W / 2 + 0.035), doorFloor + DOOR_H / 2 + 0.035, DOOR_Z);
    add(new THREE.BoxGeometry(DOOR_W + 0.14, 0.07, 0.14), M.green, 0, doorFloor + DOOR_H + 0.035, DOOR_Z);
    // 문 안쪽(주황빛 현관)
    const inMat = basic({ map: keep(insideTexture()) });
    add(new THREE.PlaneGeometry(1.5, 2.5), inMat, 0, doorFloor + 1.2, DOOR_Z - 1.1);
    const warm = basic({ color: 0xc08346 });
    for (const s of [-1, 1]) {
      const w = add(new THREE.PlaneGeometry(1.1, 2.5), warm, s * 0.62, doorFloor + 1.2, DOOR_Z - 0.55);
      w.rotation.y = -s * Math.PI / 2;
    }
    const fl = add(new THREE.PlaneGeometry(1.3, 1.1), basic({ color: 0xa9713a }), 0, doorFloor + 0.002, DOOR_Z - 0.55);
    fl.rotation.x = -Math.PI / 2;
    const cl = add(new THREE.PlaneGeometry(1.3, 1.1), basic({ color: 0xd9b27e }), 0, doorFloor + DOOR_H + 0.05, DOOR_Z - 0.55);
    cl.rotation.x = Math.PI / 2;
    // 원목 현판(문 왼쪽 벽) + 초인종
    const pl = add(new THREE.BoxGeometry(0.3, 0.22, 0.02), M.pine, -(DOOR_W / 2 + 0.07 + 0.17), doorFloor + 1.62, DOOR_Z + 0.012);
    add(new THREE.PlaneGeometry(0.29, 0.21), std({ map: keep(plaqueTexture()), roughness: 0.8 }), 0, 0, 0.011, pl);
    add(new THREE.BoxGeometry(0.05, 0.08, 0.015), M.white, -(DOOR_W / 2 + 0.13), doorFloor + 1.2, DOOR_Z + 0.008);
    // 발매트
    const mat = add(new THREE.PlaneGeometry(0.8, 0.5), std({ map: keep(matTexture()), roughness: 1 }), 0, doorFloor + 0.004, DOOR_Z + 0.42);
    mat.rotation.x = -Math.PI / 2;
  }
  // 초록 문짝(오른쪽 경첩, 복도 쪽으로 열림)
  const door = new THREE.Group();
  door.position.set(DOOR_W / 2, doorFloor, DOOR_Z + 0.03);
  scene.add(door);
  {
    add(bevelBox(DOOR_W - 0.01, DOOR_H - 0.01, 0.045, 0.006, 2), M.green, -DOOR_W / 2, DOOR_H / 2, 0, door);
    // 손잡이·도어클로저
    add(new THREE.BoxGeometry(0.045, 0.16, 0.012), M.steel, -DOOR_W + 0.09, 1.02, 0.03, door);
    const lever = add(new THREE.CylinderGeometry(0.01, 0.01, 0.13, 10), M.steel, -DOOR_W + 0.145, 1.04, 0.06, door);
    lever.rotation.z = Math.PI / 2;
    add(new THREE.BoxGeometry(0.24, 0.05, 0.05), M.steel, -0.2, DOOR_H - 0.09, 0.05, door);
    // 안내문·스티커
    const n1 = add(new THREE.PlaneGeometry(0.2, 0.28), std({ map: keep(noticeTexture('#2f62c8')), roughness: 0.8 }), -DOOR_W / 2 + 0.05, 1.5, 0.024, door);
    n1.rotation.z = 0.02;
    const n2 = add(new THREE.PlaneGeometry(0.16, 0.22), std({ map: keep(noticeTexture('#e0812c')), roughness: 0.8 }), -DOOR_W / 2 - 0.12, 1.18, 0.024, door);
    n2.rotation.z = -0.03;
  }
  // 문틈 빛
  const spillMat = basic({ map: keep(spillTexture()), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 });
  const spill = add(new THREE.PlaneGeometry(1.7, 3.4), spillMat, 0, doorFloor + 0.006, DOOR_Z + 1.7);
  spill.rotation.x = -Math.PI / 2;
  // 문간의 빛 번짐(가산 혼합)
  const haloC = (() => {
    const [c, g] = cv(256, 256);
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, 'rgba(255,200,120,0.85)');
    gr.addColorStop(0.45, 'rgba(255,170,90,0.28)');
    gr.addColorStop(1, 'rgba(255,150,70,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 256);
    return keep(tex(c));
  })();
  const haloMat = basic({ map: haloC, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.6 });
  add(new THREE.PlaneGeometry(2.6, 3.4), haloMat, 0, doorFloor + 1.15, DOOR_Z + 0.2);
  const doorLight = new THREE.PointLight(0xffa85a, 6, 7, 1.5);
  doorLight.position.set(0, doorFloor + 1.3, DOOR_Z + 0.5);
  scene.add(doorLight);

  // ---- 카메라 경로 ----
  const START_Z = 0.55;
  /** 눈높이: 계단 코 선을 따라 비스듬히 내려간다(걸음 출렁임은 따로 더함) */
  const eyeAt = (z: number) => EYE + (z >= 0 ? 0 : z <= -STAIR_LEN ? FLOOR_Y : FLOOR_Y * (-z / STAIR_LEN));
  const look = new THREE.Vector3();
  let portrait = false;
  const resize = () => {
    const w = host.clientWidth || innerWidth, h = host.clientHeight || innerHeight;
    renderer.setSize(w, h, false);
    const aspect = w / h;
    portrait = aspect < 0.8;
    camera.aspect = aspect;
    // 가로 시야 약 52°를 지키되 세로 시야는 46~80°
    const v = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(26)) / aspect));
    camera.fov = Math.min(80, Math.max(56, v));
    camera.updateProjectionMatrix();
  };
  resize();
  addEventListener('resize', resize);

  let frozen: number | null = null;
  let playStart = 0;
  let playT = -1; // 입장 연출 경과(초). 음수면 대기
  let done: (() => void) | null = null;
  let disposed = false;
  let raf = 0;
  const T_STAIR = 2.5, T_HALL = 1.35, T_IN = 0.75;
  const TOTAL = T_STAIR + T_HALL + T_IN;
  const HALL_END = DOOR_Z + 1.25;
  const doorOpenIdle = 0.16; // 살짝 열려 빛이 새는 정도

  const frame = (now: number) => {
    if (disposed) return;
    raf = requestAnimationFrame(frame);
    const t = now / 1000;
    let z = START_Z, bob = 0, sway = Math.sin(t * 0.55) * 0.035, open = doorOpenIdle + Math.sin(t * 0.7) * 0.03;
    let lookY = FLOOR_Y + (portrait ? 0.15 : 0.1), lookZ = DOOR_Z, flashK = 0, roll = 0;
    if (playT >= 0) {
      // 실제 시간 기준(탭이 느려져도 연출이 늘어지지 않게).
      // rAF 시각은 클릭 처리 시각보다 조금 이를 수 있어(PC에서 흔함) 음수가 되면 0으로 막는다.
      // 음수로 두면 '대기'로 되돌아가 연출이 영영 끝나지 않는다.
      playT = frozen ?? Math.max(0, (now - playStart) / 1000);
      const a = playT;
      sway *= Math.max(0, 1 - a);
      if (a < T_STAIR) {
        // 계단: 천천히 떼서 일정하게
        const k = a / T_STAIR;
        const kk = k * k * (1.6 - 0.6 * k);
        z = START_Z + (-STAIR_LEN - 0.25 - START_Z) * kk;
      } else if (a < T_STAIR + T_HALL) {
        const k = (a - T_STAIR) / T_HALL;
        z = -STAIR_LEN - 0.25 + (HALL_END + STAIR_LEN + 0.25) * (k * (1.25 - 0.25 * k));
      } else {
        const k = Math.min(1, (a - T_STAIR - T_HALL) / T_IN);
        z = HALL_END + (DOOR_Z - 0.35 - HALL_END) * (k * k);
        flashK = ease((k - 0.5) / 0.5); // 눈부신 섬광 없이 끝에서만 부드럽게 넘어간다
      }
      // 걸음마다 살짝 출렁
      const stepPhase = z < 0 && z > -STAIR_LEN ? (-z / RUN) * Math.PI : (z * 2.6) * Math.PI;
      bob = Math.abs(Math.sin(stepPhase)) * -0.022;
      roll = Math.sin(stepPhase) * 0.006;
      // 문: 복도를 걸어 다가가는 동안 천천히 열린다
      open = doorOpenIdle + (1.72 - doorOpenIdle) * ease((a - T_STAIR - 0.1) / 1.2);
      const lk = ease(a / 1.6);
      lookY += (FLOOR_Y + 1.25 - lookY) * lk;
      lookZ = DOOR_Z - 1;
      if (a >= TOTAL && done) {
        const d = done;
        done = null;
        d();
      }
    }
    const eye = eyeAt(z) + bob;
    camera.position.set(sway, eye, z);
    look.set(0, lookY, lookZ);
    camera.lookAt(look);
    camera.rotation.z += roll;
    door.rotation.y = open;
    // 문이 열릴수록 실내 불빛이 조금 더 비친다(은은하게)
    const glow = 0.3 + (open - doorOpenIdle) * 0.16 + Math.sin(t * 2.3) * 0.015;
    spillMat.opacity = glow * 0.55;
    haloMat.opacity = glow * 0.3;
    doorLight.intensity = 1.5 + glow * 4;
    flash.style.opacity = String(flashK);
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(frame);
  requestAnimationFrame(() => canvas.classList.add('is-ready'));

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(raf);
    removeEventListener('resize', resize);
    for (const d of disposables) d.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
    flash.remove();
  };

  return {
    play: () => new Promise<void>((res) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(guard);
        done = null;
        res();
      };
      // 안전장치: 화면 갱신이 멈추거나(가려진 탭 등) 그리기가 실패해도 입장은 반드시 이어진다
      const guard = setTimeout(finish, (TOTAL + 1.2) * 1000);
      done = finish;
      playT = 0;
      playStart = performance.now();
    }),
    skip: () => {
      if (playT >= 0 && playT < T_STAIR + T_HALL) playStart = performance.now() - (T_STAIR + T_HALL) * 1000;
    },
    dispose,
    seek: (v) => {
      frozen = v;
      playT = v ?? -1;
    },
  };
}
