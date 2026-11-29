// 창밖 실사 풍경: 원미구청 앞 '원미동 사람들의 거리' 사진 한 장을 그대로 쓰고,
// 사진은 바꾸지 않은 채 나무 영역만 바람에 흔들리게(UV 미세 변위) 하고 행인·자전거를 그 위로 지나가게 한다.
// 사진: "경기도 부천시 원미구청 앞 원미동사람들의 거리.jpg" © Narubaru7, CC BY 4.0 (Wikimedia Commons)
import * as THREE from 'three';
import { Rng } from '../core/rng';
import photoUrl from '../assets/wonmi-street.jpg';

/** 사진 속 지평선(이미지 위에서부터의 비율)과 원근 배율: 발 위치 y → 사람 키(이미지 높이 비율) = K·(y − HORIZON) */
const HORIZON = 0.614;
const K = 1.25;

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAG = /* glsl */ `
uniform sampler2D map;
uniform float uTime;
uniform float uSway;
uniform float uReady;
uniform vec3 uTint;
uniform float uSat;
varying vec2 vUv;
float ell(vec2 p, vec2 c, vec2 r) {
  vec2 d = (p - c) / r;
  return 1.0 - smoothstep(0.45, 1.0, dot(d, d));
}
void main() {
  vec2 p = vec2(vUv.x, 1.0 - vUv.y);
  // 나무가 있는 곳만: 오른쪽 위 큰 나무 가지, 가운데 소나무, 차양 아래 소나무, 문틀 안쪽 관목
  float m = ell(p, vec2(0.74, 0.07), vec2(0.37, 0.18))
    + 0.85 * ell(p, vec2(0.53, 0.31), vec2(0.09, 0.09))
    + 0.6 * ell(p, vec2(0.38, 0.49), vec2(0.07, 0.04))
    + 0.6 * ell(p, vec2(0.865, 0.46), vec2(0.045, 0.075));
  m = min(m, 1.0) * step(0.0, p.x) * step(p.x, 1.0) * step(0.0, p.y) * step(p.y, 1.0);
  float gust = 0.55 + 0.3 * sin(uTime * 0.31) + 0.25 * sin(uTime * 0.13 + 1.7);
  vec2 off = vec2(
    sin(uTime * 1.25 + p.y * 17.0 + p.x * 6.0) * 0.0024 + sin(uTime * 2.6 + p.x * 41.0 + p.y * 9.0) * 0.0009,
    sin(uTime * 1.6 + p.x * 23.0) * 0.0009
  ) * m * gust * uSway;
  vec3 c = texture2D(map, vUv + vec2(off.x, -off.y)).rgb;
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, uSat) * uTint;
  // 사진이 아직 안 왔을 때는 하늘빛
  c = mix(vec3(0.62, 0.72, 0.84) * uTint, c, uReady);
  gl_FragColor = vec4(c, 1.0);
}`;

const COATS = ['#2f3a4f', '#4a3b34', '#6b6f73', '#8a3d35', '#3f5a48', '#a2998a', '#23262b', '#7a6a4f'];
const PANTS = ['#22252b', '#33363d', '#2b3550', '#4b4a48'];
const SKIN = ['#e3c2a4', '#d6ad8c', '#edd0b5'];
const FRAMES = 8;

function limb(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, w: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

/** 그린 사람 위에만 빛(오른쪽 위 햇빛)과 그늘을 얹어 평면적인 느낌을 줄인다. */
function light(ctx: CanvasRenderingContext2D, x: number, w: number, h: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const g = ctx.createLinearGradient(x + w, 0, x, h);
  g.addColorStop(0, 'rgba(255,244,222,0.30)');
  g.addColorStop(0.45, 'rgba(255,244,222,0)');
  g.addColorStop(1, 'rgba(8,12,22,0.42)');
  ctx.fillStyle = g;
  ctx.fillRect(x, 0, w, h);
  ctx.restore();
}

function shade(hex: string, k: number): string {
  const c = new THREE.Color(hex).multiplyScalar(k);
  return `#${c.getHexString()}`;
}

/** 옆모습 걷는 사람 8프레임(오른쪽으로 걷는 방향). */
function walkerSheet(r: Rng): THREE.CanvasTexture {
  const FW = 128, FH = 256;
  const cv = document.createElement('canvas');
  cv.width = FW * FRAMES;
  cv.height = FH;
  const ctx = cv.getContext('2d')!;
  const coat = r.pick(COATS), pants = r.pick(PANTS), skin = r.pick(SKIN);
  const hair = r.chance(0.25) ? '#5b4a3c' : '#1d1b1a';
  const tall = r.range(0.92, 1.04);
  const longCoat = r.chance(0.5);
  const hat = r.chance(0.3);
  const bag = r.chance(0.4);
  for (let i = 0; i < FRAMES; i++) {
    const ph = (i / FRAMES) * Math.PI * 2;
    ctx.save();
    ctx.translate(i * FW + FW / 2, FH - 6);
    ctx.scale(tall, tall);
    const bob = Math.cos(ph * 2) * 2.2;
    const hipY = -118 + bob;
    const shY = hipY - 74;
    const leg = (phase: number, col: string) => {
      const a = Math.sin(phase) * 0.46;
      const bend = Math.max(0, -Math.cos(phase)) * 0.75;
      const kx = Math.sin(a) * 58, ky = hipY + Math.cos(a) * 58;
      const fx = kx + Math.sin(a - bend) * 56, fy = ky + Math.cos(a - bend) * 56;
      limb(ctx, 0, hipY, kx, ky, 15, col);
      limb(ctx, kx, ky, fx, fy, 13, col);
      limb(ctx, fx - 2, fy + 2, fx + 11, fy + 3, 8, '#1a1a1c');
    };
    const arm = (phase: number, col: string) => {
      const a = Math.sin(phase) * 0.42;
      const ex = Math.sin(a) * 34, ey = shY + 8 + Math.cos(a) * 34;
      const hx = ex + Math.sin(a + 0.3) * 30, hy = ey + Math.cos(a + 0.3) * 30;
      limb(ctx, 0, shY + 8, ex, ey, 12, col);
      limb(ctx, ex, ey, hx, hy, 11, col);
      ctx.fillStyle = skin;
      ctx.beginPath();
      ctx.arc(hx, hy + 2, 5.5, 0, Math.PI * 2);
      ctx.fill();
    };
    leg(ph + Math.PI, shade(pants, 0.72));
    arm(ph, shade(coat, 0.72));
    leg(ph, pants);
    // 몸통(겨울 외투)
    ctx.fillStyle = coat;
    ctx.beginPath();
    ctx.roundRect(-17, shY, 34, (longCoat ? 108 : 84), 13);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath();
    ctx.roundRect(2, shY + 4, 12, longCoat ? 96 : 72, 8);
    ctx.fill();
    if (bag) {
      ctx.fillStyle = shade(coat, 0.55);
      ctx.beginPath();
      ctx.roundRect(-24, shY + 14, 14, 46, 6);
      ctx.fill();
    }
    arm(ph + Math.PI, coat);
    // 머리
    limb(ctx, 1, shY - 2, 2, shY + 4, 11, skin);
    ctx.fillStyle = hat ? shade(coat, 0.8) : hair;
    ctx.beginPath();
    ctx.arc(0, shY - 18, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.ellipse(5, shY - 13.5, 10.5, 11.5, 0, 0, Math.PI * 2);
    ctx.fill();
    if (hat) {
      ctx.fillStyle = shade(coat, 0.8);
      ctx.fillRect(-12, shY - 27, 28, 7);
    }
    // 목도리
    limb(ctx, -6, shY + 3, 10, shY + 5, 9, shade(coat, 1.35));
    ctx.restore();
    light(ctx, i * FW, FW, FH);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(1 / FRAMES, 1);
  return tex;
}

/** 옆모습 자전거 타는 사람 8프레임(오른쪽으로 가는 방향). */
function bikeSheet(r: Rng): THREE.CanvasTexture {
  const FW = 288, FH = 256;
  const cv = document.createElement('canvas');
  cv.width = FW * FRAMES;
  cv.height = FH;
  const ctx = cv.getContext('2d')!;
  const coat = r.pick(COATS), pants = r.pick(PANTS), skin = r.pick(SKIN);
  const frameCol = r.pick(['#b23b32', '#2f4f7a', '#3d3f42', '#d9d5cc']);
  for (let i = 0; i < FRAMES; i++) {
    const ph = (i / FRAMES) * Math.PI * 2;
    ctx.save();
    ctx.translate(i * FW + FW / 2, FH - 6);
    const R = 44;
    const wheel = (cx: number) => {
      ctx.strokeStyle = '#1b1b1d';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(cx, -R - 2, R, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(190,190,195,0.75)';
      ctx.lineWidth = 1.4;
      for (let s = 0; s < 8; s++) {
        const a = ph * 2 + (s / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx, -R - 2);
        ctx.lineTo(cx + Math.cos(a) * (R - 4), -R - 2 + Math.sin(a) * (R - 4));
        ctx.stroke();
      }
    };
    const bx = -78, fx = 80, wy = -R - 2;
    const crank = { x: -6, y: wy + 4 };
    const seat = { x: -34, y: wy - 70 };
    const bar = { x: 54, y: wy - 82 };
    const hip = { x: seat.x + 2, y: seat.y - 8 };
    const leg = (phase: number, col: string) => {
      const px = crank.x + Math.cos(phase) * 18, py = crank.y + Math.sin(phase) * 18;
      // 2관절 IK(무릎은 앞쪽)
      const L1 = 52, L2 = 50;
      const dx = px - hip.x, dy = py - hip.y;
      const d = Math.min(L1 + L2 - 0.5, Math.hypot(dx, dy));
      const base = Math.atan2(dy, dx);
      const a = Math.acos((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d));
      const kx = hip.x + Math.cos(base - a) * L1, ky = hip.y + Math.sin(base - a) * L1;
      limb(ctx, hip.x, hip.y, kx, ky, 15, col);
      limb(ctx, kx, ky, px, py, 12, col);
      limb(ctx, px - 6, py + 3, px + 10, py + 3, 7, '#1a1a1c');
    };
    leg(ph + Math.PI, shade(pants, 0.7));
    wheel(bx);
    wheel(fx);
    // 프레임
    ctx.strokeStyle = frameCol;
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(bx, wy);
    ctx.lineTo(crank.x, crank.y);
    ctx.lineTo(seat.x, seat.y + 8);
    ctx.lineTo(bx, wy);
    ctx.moveTo(seat.x, seat.y + 12);
    ctx.lineTo(bar.x - 8, bar.y + 22);
    ctx.lineTo(crank.x, crank.y);
    ctx.moveTo(bar.x - 6, bar.y);
    ctx.lineTo(fx, wy);
    ctx.stroke();
    limb(ctx, seat.x - 12, seat.y, seat.x + 12, seat.y, 7, '#1d1d1f');
    limb(ctx, bar.x - 12, bar.y - 2, bar.x + 6, bar.y - 4, 5, '#1d1d1f');
    // 상체(앞으로 살짝 숙임)
    const sh = { x: hip.x + 40, y: hip.y - 66 };
    limb(ctx, hip.x, hip.y, sh.x, sh.y + 8, 34, coat);
    limb(ctx, sh.x, sh.y + 10, bar.x - 2, bar.y - 4, 11, coat);
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(sh.x + 12, sh.y - 12, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#26282c';
    ctx.beginPath();
    ctx.arc(sh.x + 10, sh.y - 17, 15, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();
    leg(ph, pants);
    ctx.restore();
    light(ctx, i * FW, FW, FH);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(1 / FRAMES, 1);
  return tex;
}

function shadowTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 32;
  const ctx = cv.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 16, 2, 64, 16, 62);
  g.addColorStop(0, 'rgba(10,12,16,0.42)');
  g.addColorStop(1, 'rgba(10,12,16,0)');
  ctx.save();
  ctx.translate(0, 16);
  ctx.scale(1, 0.25);
  ctx.translate(0, -16);
  ctx.fillStyle = g;
  ctx.fillRect(0, -64, 128, 160);
  ctx.restore();
  return new THREE.CanvasTexture(cv);
}

interface Actor {
  mesh: THREE.Mesh;
  shadow: THREE.Mesh;
  tex: THREE.CanvasTexture;
  bike: boolean;
  x: number;
  dir: 1 | -1;
  speed: number;
  fps: number;
  frame: number;
  wait: number;
  h: number;
  footY: number;
}

export interface StreetView {
  group: THREE.Group;
  update(dt: number): void;
  setTone(tint: THREE.Color, sat: number): void;
  /** 사진 평면의 z(비·눈 입자를 그 앞에만 두려고) */
  planeZ: number;
}

export function buildStreetView(rng: Rng, opts: { cx: number; z: number; w: number; eyeY: number; win: { x: number; y: number; z: number } }): StreetView {
  const r = rng.fork('street');
  const W = opts.w, H = (W * 3) / 4;
  const bottom = opts.eyeY - (1 - HORIZON) * H;
  const group = new THREE.Group();
  group.name = 'street-view';
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  const uniforms = {
    map: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uSway: { value: reduced ? 0 : 1 },
    uReady: { value: 0 },
    uTint: { value: new THREE.Color(1, 1, 1) },
    uSat: { value: 1 },
  };
  // 비스듬히 봐도 가장자리가 비지 않게 평면을 넓히고(가로 3배·세로 2배) 사진 밖은 거울 반복으로 잇는다
  const pg = new THREE.PlaneGeometry(W * 3, H * 2);
  const puv = pg.getAttribute('uv');
  for (let i = 0; i < puv.count; i++) puv.setXY(i, puv.getX(i) * 3 - 1, puv.getY(i) * 2 - 0.5);
  const photo = new THREE.Mesh(pg, new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, fog: false }));
  photo.position.set(opts.cx, bottom + H / 2, opts.z);
  group.add(photo);
  new THREE.TextureLoader().load(photoUrl, (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
    uniforms.map.value = t;
    uniforms.uReady.value = 1;
  });

  // 사진 좌표(왼쪽 0~1, 위 0~1) → 월드
  const toX = (u: number) => opts.cx + (u - 0.5) * W;
  const toY = (v: number) => bottom + (1 - v) * H;

  const actors: Actor[] = [];
  const shadowTex = shadowTexture();
  const tintables: THREE.MeshBasicMaterial[] = [];
  const spawn = (a: Actor, first: boolean) => {
    a.dir = r.chance(0.5) ? 1 : -1;
    a.footY = a.bike ? r.range(0.88, 0.92) : r.range(0.86, 0.93);
    const scale = (K * (a.footY - HORIZON) * H) / 1.7; // 사진 속 1m가 월드에서 몇 m인지
    a.h = (a.bike ? 1.78 : 1.72) * scale;
    a.speed = (a.bike ? r.range(1.5, 2.0) : r.range(0.42, 0.62)) * scale; // 느긋하게
    a.fps = a.bike ? r.range(4.5, 6) : (a.speed / scale) * 6.4;
    const half = W * 0.95;
    a.x = -a.dir * half;
    // 가끔 한 명씩만: 지나간 뒤 한참 비워 둔다
    a.wait = a.bike ? r.range(first ? 40 : 70, first ? 90 : 150) : r.range(first ? 3 : 25, first ? 30 : 70);
    const aspect = a.bike ? 288 / 256 : 128 / 256;
    const fh = a.h * (256 / 250) * (a.bike ? 1.05 : 1);
    a.mesh.scale.set(fh * aspect * a.dir, fh, 1);
    a.shadow.scale.set(a.h * (a.bike ? 1.0 : 0.5), a.h * 0.1, 1);
    const order = 2 + Math.round(a.footY * 100);
    a.mesh.renderOrder = order;
    a.shadow.renderOrder = order - 1;
  };
  const add = (bike: boolean) => {
    const tex = bike ? bikeSheet(r.fork(`b${actors.length}`)) : walkerSheet(r.fork(`w${actors.length}`));
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false });
    const smat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, fog: false });
    tintables.push(mat);
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.translate(0, 0.5, 0);
    const mesh = new THREE.Mesh(geo, mat);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), smat);
    const a: Actor = { mesh, shadow, tex, bike, x: 0, dir: 1, speed: 1, fps: 8, frame: r.range(0, FRAMES), wait: 0, h: 1, footY: 0.9 };
    spawn(a, true);
    actors.push(a);
    group.add(shadow, mesh);
  };
  if (!reduced) {
    for (let i = 0; i < 2; i++) add(false);
    add(true);
  }

  const place = (a: Actor) => {
    const y = toY(a.footY);
    const z = opts.z + 0.02 + a.footY * 0.05;
    a.mesh.position.set(opts.cx + a.x, y - a.h * 0.012, z);
    a.shadow.position.set(opts.cx + a.x - a.h * 0.08, y, z - 0.005);
    a.tex.offset.x = Math.floor(a.frame) / FRAMES;
  };
  actors.forEach(place);
  void toX;

  // 방 안에서 움직여도 창에 사진 가운데가 머물도록, 카메라 위치에 맞춰 풍경 전체를 반대쪽으로 밀어 준다
  // (시차를 대부분 상쇄 → 아주 먼 풍경처럼 보이고, 비스듬히 봐도 사진 가장자리가 드러나지 않는다)
  const camPos = new THREE.Vector3(opts.win.x, opts.win.y, opts.win.z + 4);
  photo.onBeforeRender = (_r, _s, cam) => {
    if ((cam as THREE.PerspectiveCamera).isPerspectiveCamera) camPos.setFromMatrixPosition(cam.matrixWorld);
  };
  const follow = () => {
    const dz = Math.max(0.8, camPos.z - opts.win.z);
    const k = (opts.win.z - opts.z) / dz;
    const sx = THREE.MathUtils.clamp(0.78 * (opts.win.x - camPos.x) * k, -W, W);
    const sy = THREE.MathUtils.clamp(0.6 * (opts.win.y - camPos.y) * k, -H * 0.45, H * 0.45);
    group.position.set(sx, sy, 0);
  };

  const update = (dt: number) => {
    follow();
    if (reduced) return;
    uniforms.uTime.value += dt;
    for (const a of actors) {
      if (a.wait > 0) {
        a.wait -= dt;
        a.mesh.visible = a.shadow.visible = false;
        continue;
      }
      a.mesh.visible = a.shadow.visible = true;
      a.x += a.dir * a.speed * dt;
      a.frame = (a.frame + a.fps * dt) % FRAMES;
      if (Math.abs(a.x) > W * 0.95) spawn(a, false);
      place(a);
    }
  };

  const setTone = (tint: THREE.Color, sat: number) => {
    uniforms.uTint.value.copy(tint);
    uniforms.uSat.value = sat;
    for (const m of tintables) m.color.copy(tint);
  };

  return { group, update, setTone, planeZ: opts.z };
}
