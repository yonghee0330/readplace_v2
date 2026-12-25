// 카메라: 캡처용 고정 시점(?cam=overview|avatar|window), 아바타를 따라가는 3인칭 오빗, 손님 눈높이 1인칭(기본).
// 시선·줌은 현재 방(ROOM) 안으로 묶고, 서가·가구에 가리면 거리를 줄여 등 뒤 장면이 시야를 막지 않게 한다.
import * as THREE from 'three';
import type { CamPreset } from '../core/params';
import { ROOM, colliders } from '../scene/layout';

export const CAM_PRESETS: Record<CamPreset, { pos: [number, number, number]; target: [number, number, number]; fov: number }> = {
  // 입구 쪽에서 허브 중앙을 내려다봄
  overview: { pos: [2.8, 2.4, 3.2], target: [0, 0.9, 0.2], fov: 58 },
  window: { pos: [0.4, 1.5, -0.6], target: [0.15, 1.2, -3.2], fov: 52 },
  avatar: { pos: [1.2, 2.0, 3.4], target: [0.2, 0.85, 2.2], fov: 50 },
};
/** 세로 화면(모바일)용 시점 */
const PORTRAIT: Partial<typeof CAM_PRESETS> = {
  overview: { pos: [2.2, 2.2, 2.8], target: [0, 0.95, 0.1], fov: 66 },
};

export function createCamera(aspect: number): THREE.PerspectiveCamera {
  const cam = new THREE.PerspectiveCamera(CAM_PRESETS.overview.fov, aspect, 0.05, 80);
  applyPreset(cam, 'overview');
  return cam;
}

export function applyPreset(cam: THREE.PerspectiveCamera, preset: CamPreset): THREE.Vector3 {
  const portrait = cam.aspect < 0.8;
  const p = { ...((portrait && PORTRAIT[preset]) || CAM_PRESETS[preset]) };
  // 구도 조정용: ?campos=x,y,z&camtgt=x,y,z 로 덮어쓴다.
  const q = new URLSearchParams(location.search);
  const vec = (k: string) => q.get(k)?.split(',').map(Number) as [number, number, number] | undefined;
  const cp = vec('campos'), ct = vec('camtgt');
  if (cp?.length === 3 && cp.every(Number.isFinite)) p.pos = cp;
  if (ct?.length === 3 && ct.every(Number.isFinite)) p.target = ct;
  cam.position.set(...p.pos);
  cam.fov = p.fov;
  const target = new THREE.Vector3(...p.target);
  cam.lookAt(target);
  // 세로 화면 전용 시점이 없으면 시야각을 넓혀 서점이 잘리지 않게 한다.
  if (portrait && !PORTRAIT[preset]) cam.fov = p.fov * 1.3;
  cam.updateProjectionMatrix();
  return target;
}


const DEG = Math.PI / 180;
/** 1인칭 눈높이(m): 서 있을 때 / 앉았을 때(앉은 자리 높이에 더하는 값) */
export const FP_EYE_STAND = 1.35;
export const FP_EYE_SIT = 0.68;
const FP_PITCH_DEFAULT = 6 * DEG;
const FP_PITCH_MIN = -40 * DEG, FP_PITCH_MAX = 62 * DEG;
const MIN_PITCH = 12 * DEG, MAX_PITCH = 62 * DEG;
export const MIN_DIST = 1.35;

/** 현재 방 크기에 맞는 최대 오빗 거리 — 방 대각선의 ~38%, 허브도 크게 나가지 않음. */
export function maxOrbitDist(): number {
  const span = Math.hypot(ROOM.w, ROOM.d);
  return THREE.MathUtils.clamp(span * 0.38, 2.6, 6.2);
}

/** 방 안에서 아바타·공간을 잘 담는 기본 거리. */
export function idealOrbitDist(): number {
  const span = Math.hypot(ROOM.w, ROOM.d);
  return THREE.MathUtils.clamp(span * 0.28, 2.0, 3.6);
}

/**
 * 3인칭 오빗 카메라. 아바타를 부드럽게 따라가고(댐핑), 드래그로 돌리고, 휠·핀치로 줌.
 * 거리는 방 크기·가구(서가 등)에 묶고, 벽·천장 밖으로 거의 나가지 않는다.
 */
export class FollowCamera {
  yaw: number;
  pitch = 28 * DEG;
  distance = 3.2;
  readonly target = new THREE.Vector3();
  private goal = new THREE.Vector3();
  private shown = { yaw: 0, pitch: 28 * DEG, dist: 3.2 };
  reducedMotion = false;

  constructor(private cam: THREE.PerspectiveCamera, yaw: number) {
    this.yaw = yaw;
    this.shown.yaw = yaw;
  }

  /** 바라볼 높이(아바타 발 기준). 세로 화면에서는 더 위를 봐서 바닥이 화면을 덮지 않게 한다. */
  lookHeight = 0.72;

  // ---- 1인칭(손님 눈높이) ----
  /** 켜면 아바타 뒤가 아니라 내 눈 자리에서 본다. 시선 방향은 3인칭과 같은 yaw를 쓴다(보는 쪽 = yaw + 180°). */
  firstPerson = false;
  /** 발에서 눈까지 높이. 아바타는 작은 체형이라 손님 키 기준으로 따로 둔다(서 있을 때 1.35, 앉으면 낮게). */
  eyeHeight = FP_EYE_STAND;
  /** 1인칭 시선 위아래(아래를 볼수록 +) */
  lookPitch = FP_PITCH_DEFAULT;
  /** 1인칭 눈인사: 잠깐 고개를 숙이는 만큼(라디안). 앱이 매 프레임 넣는다 */
  nod = 0;
  /** 1인칭 줌(시야각 배율, 1 = 기본, 작을수록 당겨 봄) */
  private fpZoom = 1;
  private feet = new THREE.Vector3();
  private eye = new THREE.Vector3();
  private fpShown = { eye: FP_EYE_STAND, pitch: FP_PITCH_DEFAULT, zoom: 1 };

  /** 따라갈 점 */
  follow(p: THREE.Vector3, snap = false): void {
    this.goal.set(p.x, p.y + this.lookHeight, p.z);
    this.feet.copy(p);
    if (snap) {
      this.target.copy(this.goal);
      this.eye.set(p.x, p.y + this.eyeHeight, p.z);
      this.fpShown.eye = this.eyeHeight;
    }
  }

  rotate(dx: number, dy: number): void {
    if (this.firstPerson && !this.focusPose) {
      // 화면을 잡아 끄는 방향으로 둘러본다(오른쪽으로 끌면 왼쪽이 보인다). 당겨 볼수록 천천히
      const k = 0.0042 * this.fpZoom;
      this.yaw += dx * k;
      this.lookPitch = THREE.MathUtils.clamp(this.lookPitch - dy * k, FP_PITCH_MIN, FP_PITCH_MAX);
      return;
    }
    this.yaw -= dx * 0.006;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.005, MIN_PITCH, MAX_PITCH);
  }

  zoom(factor: number): void {
    if (this.firstPerson) {
      this.fpZoom = THREE.MathUtils.clamp(this.fpZoom * factor, 0.55, 1);
      return;
    }
    this.distance = THREE.MathUtils.clamp(this.distance * factor, MIN_DIST, maxOrbitDist());
  }

  /** 읽기 모드 구도로 넘어가는 정도(0~1). 1인칭에서 내 아바타를 언제 보일지 정할 때 쓴다 */
  get focusAmount(): number {
    return this.focusBlend;
  }

  /** 공간 전환 시: 거리·각도를 그 방에 맞게 다시 잡는다. */
  fitToSpace(preferIdeal = true): void {
    const max = maxOrbitDist();
    if (preferIdeal || this.distance > max) this.distance = idealOrbitDist();
    this.distance = THREE.MathUtils.clamp(this.distance, MIN_DIST, max);
    this.pitch = THREE.MathUtils.clamp(this.pitch, MIN_PITCH, MAX_PITCH);
    this.shown.dist = this.distance;
    this.shown.pitch = this.pitch;
  }

  /** 읽기 모드: 아바타 어깨 너머에서 책과 서점이 함께 보이는 구도. 끝나면 원래 오빗으로 돌아간다. */
  setFocus(pose: { pos: THREE.Vector3; look: THREE.Vector3 } | null): void {
    this.focusPose = pose;
  }

  get focused(): boolean {
    return this.focusPose !== null;
  }

  private focusPose: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;
  private focusBlend = 0;
  private lastFocus: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;

  update(dt: number): void {
    const k = (rate: number) => (this.reducedMotion ? 1 : 1 - Math.exp(-rate * dt));
    const maxD = maxOrbitDist();
    // 방이 바뀌었거나 줌이 한도를 넘으면 끌어당긴다
    if (this.distance > maxD) this.distance = maxD;
    this.target.lerp(this.goal, k(6));
    const dy = Math.atan2(Math.sin(this.yaw - this.shown.yaw), Math.cos(this.yaw - this.shown.yaw));
    this.shown.yaw += dy * k(this.firstPerson ? 14 : 7);
    if (this.firstPerson) {
      this.updateFirstPerson(k);
      return;
    }
    this.shown.pitch += (this.pitch - this.shown.pitch) * k(7);
    this.shown.dist += (this.distance - this.shown.dist) * k(6);
    const dir = new THREE.Vector3(
      Math.sin(this.shown.yaw) * Math.cos(this.shown.pitch),
      Math.sin(this.shown.pitch),
      Math.cos(this.shown.yaw) * Math.cos(this.shown.pitch),
    );
    // 벽·천장 + 가구. 등 뒤 서가·소파가 시야를 가리면 카메라를 앞으로 당김(전 공간 공통)
    const slack = 0.12;
    const wallHit = roomExit(this.target, dir, slack) - 0.22;
    const furnHit = furnitureExit(this.target, dir, this.shown.dist) - 0.42;
    const hit = Math.min(wallHit, furnHit);
    const d = Math.min(this.shown.dist, Math.max(0.65, hit));
    const orbitPos = this.target.clone().addScaledVector(dir, d);
    // 방 안에 남도록 한 번 더 클램프
    clampInsideRoom(orbitPos, 0.2);

    const zoomT = THREE.MathUtils.clamp((this.shown.dist - MIN_DIST) / Math.max(0.01, maxD - MIN_DIST), 0, 1);
    const nearFov = this.cam.aspect < 0.8 ? 60 : 52;
    // 줌 아웃해도 과하게 넓어지지 않게(공간 왜곡·허공 노출 완화)
    this.cam.fov = nearFov + zoomT * 6;
    this.cam.updateProjectionMatrix();
    // 읽기 모드 구도와 섞기(약 0.8초)
    if (this.focusPose) this.lastFocus = this.focusPose;
    this.focusBlend += ((this.focusPose ? 1 : 0) - this.focusBlend) * k(5.5);
    if (this.lastFocus && this.focusBlend > 0.001) {
      const e = this.focusBlend * this.focusBlend * (3 - 2 * this.focusBlend);
      this.cam.position.lerpVectors(orbitPos, this.lastFocus.pos, e);
      this.cam.lookAt(new THREE.Vector3().lerpVectors(this.target, this.lastFocus.look, e));
    } else {
      this.cam.position.copy(orbitPos);
      this.cam.lookAt(this.target);
    }
  }

  /** 1인칭: 눈 자리에서 시선 방향으로. 걸을 때 흔들림(머리 까딱임)은 넣지 않는다(멀미 방지). */
  private updateFirstPerson(k: (rate: number) => number): void {
    const f = this.fpShown;
    f.eye += (this.eyeHeight - f.eye) * k(5);
    f.pitch += (this.lookPitch - f.pitch) * k(14);
    f.zoom += (this.fpZoom - f.zoom) * k(8);
    // 발 위치는 바로 따라간다(늦게 따라오면 몸이 끌려가는 느낌이 난다). 높이만 부드럽게
    this.eye.set(this.feet.x, this.feet.y + f.eye, this.feet.z);
    const h = this.shown.yaw + Math.PI;
    const look = new THREE.Vector3(
      this.eye.x + Math.sin(h) * Math.cos(f.pitch + this.nod),
      this.eye.y - Math.sin(f.pitch + this.nod),
      this.eye.z + Math.cos(h) * Math.cos(f.pitch + this.nod),
    );
    // 세로 화면은 가로 시야가 좁아 시야각을 넓힌다
    const base = this.cam.aspect < 0.8 ? 84 : 64;
    this.cam.fov = base * f.zoom;
    this.cam.updateProjectionMatrix();
    if (this.focusPose) this.lastFocus = this.focusPose;
    this.focusBlend += ((this.focusPose ? 1 : 0) - this.focusBlend) * k(5.5);
    if (this.lastFocus && this.focusBlend > 0.001) {
      const e = this.focusBlend * this.focusBlend * (3 - 2 * this.focusBlend);
      this.cam.position.lerpVectors(this.eye, this.lastFocus.pos, e);
      this.cam.lookAt(look.lerp(this.lastFocus.look, e));
      this.cam.fov = base * f.zoom + (52 - base * f.zoom) * e;
      this.cam.updateProjectionMatrix();
    } else {
      this.cam.position.copy(this.eye);
      this.cam.lookAt(look);
    }
    // 3인칭으로 돌아갈 때 튀지 않게 따라갈 점도 맞춰 둔다
    this.target.copy(this.goal);
  }

  /** 카메라가 바라보는 수평 방향(키보드 이동 기준) */
  get viewYaw(): number {
    return this.shown.yaw;
  }
}

/** 점 p에서 dir 방향으로 카메라 경계(방 + slack)에 닿기까지의 거리. */
function roomExit(p: THREE.Vector3, dir: THREE.Vector3, slack = 0): number {
  let t = Infinity;
  const axis = (pos: number, d: number, lo: number, hi: number) => {
    if (d > 1e-6) t = Math.min(t, (hi - pos) / d);
    else if (d < -1e-6) t = Math.min(t, (lo - pos) / d);
  };
  axis(p.x, dir.x, ROOM.x0 - slack, ROOM.x1 + slack);
  axis(p.y, dir.y, 0.08, ROOM.h - 0.18 + slack * 0.4);
  axis(p.z, dir.z, ROOM.z0 - slack, ROOM.z1 + slack);
  return t;
}

/**
 * 아바타→카메라 선이 가구(서가·소파·카운터 등)에 닿는 거리.
 * 좌우로 짧게 여러 번 쏴서 등 뒤 가림을 더 잘 잡는다.
 */
function furnitureExit(p: THREE.Vector3, dir: THREE.Vector3, maxDist: number): number {
  let best = maxDist + 1;
  const pad = 0.1;
  const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0));
  if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
  else right.normalize();
  const origins: [number, number, number][] = [
    [p.x, p.y, p.z],
    [p.x + right.x * 0.2, p.y, p.z + right.z * 0.2],
    [p.x - right.x * 0.2, p.y, p.z - right.z * 0.2],
    [p.x, p.y + 0.25, p.z],
  ];
  for (const c of colliders()) {
    if (c.h < 0.7) continue;
    // 발밑·앉은 자리 박스는 무시
    if (p.x >= c.x0 - pad && p.x <= c.x1 + pad && p.z >= c.z0 - pad && p.z <= c.z1 + pad) continue;
    for (const [ox, oy, oz] of origins) {
      const t = rayAabb(
        ox, oy, oz,
        dir.x, dir.y, dir.z,
        c.x0 - pad, c.x1 + pad,
        0, c.h + 0.08,
        c.z0 - pad, c.z1 + pad,
      );
      if (t !== null && t > 0.1 && t < best) best = t;
    }
  }
  return best;
}

/** 레이 ↔ AABB. 히트 거리 또는 null. */
function rayAabb(
  ox: number, oy: number, oz: number,
  dx: number, dy: number, dz: number,
  x0: number, x1: number, y0: number, y1: number, z0: number, z1: number,
): number | null {
  let tmin = 0;
  let tmax = Infinity;
  const slab = (o: number, d: number, lo: number, hi: number) => {
    if (Math.abs(d) < 1e-8) {
      if (o < lo || o > hi) tmax = -1;
      return;
    }
    let t1 = (lo - o) / d;
    let t2 = (hi - o) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
  };
  slab(ox, dx, x0, x1);
  slab(oy, dy, y0, y1);
  slab(oz, dz, z0, z1);
  if (tmax < tmin || tmax < 0) return null;
  return tmin >= 0 ? tmin : tmax;
}

/** 카메라 위치를 방 안(약간 안쪽)으로 밀어 넣는다. */
function clampInsideRoom(p: THREE.Vector3, pad: number): void {
  p.x = THREE.MathUtils.clamp(p.x, ROOM.x0 + pad, ROOM.x1 - pad);
  p.y = THREE.MathUtils.clamp(p.y, 0.35, ROOM.h - 0.25);
  p.z = THREE.MathUtils.clamp(p.z, ROOM.z0 + pad, ROOM.z1 - pad);
}
