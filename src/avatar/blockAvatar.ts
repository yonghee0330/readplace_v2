// 블록 장난감 스타일 아바타(초록 모자·회색 안경·희끗한 수염·갈색 재킷).
// 블렌더 실험(2026-11-22_블록캐릭터)의 0.05m 격자 설계를 three.js 절차 생성으로 옮겼다. 외부 3D 에셋 없음.
// 모든 부위는 모서리를 살짝 깎은 직육면체(RoundedBoxGeometry). 안경테만 모서리 둥근 사각 고리(Shape 돌출).
// 부위는 기존 Avatar와 같은 그룹(body·head·armL·armR·legL·legR)에 붙어 기존 걷기·앉기·마시기 동작을 그대로 쓴다.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** 써든리 매니저를 블록 아바타로 보여줄지. false면 기존 둥근 매니저로 돌아간다. */
export const MANAGER_BLOCK_LOOK = true;

/** 블록 설계 격자 1칸(U) = 0.029m. 원 설계(0.05m)를 기존 아바타 키(약 0.9m)에 맞춰 줄였다. */
const F = 0.029;
/** 다리는 세로만 조금 늘려(0.035/U) 발이 바닥에 닿게 한다. */
const FL = 0.035;
/** 머리·모자를 조금 키워 다른 아바타처럼 머리 큰 비율로. */
export const BLOCK_HEAD_SCALE = 1.1;

const C = {
  cap: new THREE.Color('#3a6448'),
  hair: new THREE.Color('#1e1e1e'),
  beardDark: new THREE.Color('#4a4a4a'),
  beardGray: new THREE.Color('#8c8c8c'),
  skin: new THREE.Color('#f2cdb0'),
  skinLine: new THREE.Color('#ddb092'),
  blush: new THREE.Color('#edb0a0'),
  jacket: new THREE.Color('#8a5a36'),
  collar: new THREE.Color('#4a3326'),
  groove: new THREE.Color('#38261c'),
  tee: new THREE.Color('#c9c9c9'),
  jeans: new THREE.Color('#3e5f8a'),
  jeansHem: new THREE.Color('#2c4566'),
  shoe: new THREE.Color('#4a3326'),
  eye: new THREE.Color('#4e321e'),
  white: new THREE.Color('#fafafa'),
  nose: new THREE.Color('#eba996'),
  mouth: new THREE.Color('#7a2e2a'),
  glasses: new THREE.Color('#9a9a9a'),
  ring: new THREE.Color('#d0d0d0'),
  logo: new THREE.Color('#f2f2f2'),
};

function paint(g: THREE.BufferGeometry, c: THREE.Color): THREE.BufferGeometry {
  const ng = g.index ? g.toNonIndexed() : g;
  const pos = ng.getAttribute('position');
  const arr = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b;
  }
  ng.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  for (const k of Object.keys(ng.attributes)) if (!['position', 'normal', 'color'].includes(k)) ng.deleteAttribute(k);
  return ng;
}

/**
 * 설계 좌표(U: X=오른쪽, Y=뒤(-Y가 얼굴 쪽), Z=위)를 부위 그룹의 로컬 좌표(m: x, y=위, z=앞)로 옮기는 틀.
 * ox·oz0: 그룹 원점이 설계 좌표에서 어디인지. fy: 세로 배율.
 */
class Builder {
  readonly parts: THREE.BufferGeometry[] = [];
  constructor(private ox = 0, private oz0 = 0, private fy = F) {}

  private x(X: number) { return (X - this.ox) * F; }
  private y(Z: number) { return (Z - this.oz0) * this.fy; }
  private z(Y: number) { return -Y * F; }

  /** 모서리 깎은 블록. bevel은 가장 짧은 변 대비 비율(기본 5%). */
  box(X0: number, X1: number, Y0: number, Y1: number, Z0: number, Z1: number, color: THREE.Color,
    opt: { bevel?: number; seg?: number; rotX?: number; pivot?: [number, number] } = {}): void {
    const [xa, xb] = [this.x(Math.min(X0, X1)), this.x(Math.max(X0, X1))];
    const [ya, yb] = [this.y(Math.min(Z0, Z1)), this.y(Math.max(Z0, Z1))];
    const [za, zb] = [this.z(Math.max(Y0, Y1)), this.z(Math.min(Y0, Y1))];
    const w = xb - xa, h = yb - ya, d = zb - za;
    const r = Math.max(0.0006, Math.min(w, h, d) * (opt.bevel ?? 0.05));
    const g = new RoundedBoxGeometry(w, h, d, opt.seg ?? 1, r);
    g.translate((xa + xb) / 2, (ya + yb) / 2, (za + zb) / 2);
    if (opt.rotX && opt.pivot) {
      // pivot = [Y, Z] 설계 좌표. 그 축을 기준으로 앞쪽이 내려가게 기울인다.
      const py = this.y(opt.pivot[1]), pz = this.z(opt.pivot[0]);
      g.translate(0, -py, -pz);
      g.rotateX(opt.rotX);
      g.translate(0, py, pz);
    }
    this.parts.push(paint(g, color));
  }

  /** 안경테: 모서리 둥근 사각 고리(앞뒤 납작). cx·cz = 설계 좌표 중심, w·h·r·t는 U. */
  ring(cx: number, cz: number, w: number, h: number, r: number, t: number, Y0: number, Y1: number, color: THREE.Color): void {
    const rr = (hw: number, hh: number, rad: number) => {
      const s = new THREE.Shape();
      s.moveTo(-hw + rad, -hh);
      s.lineTo(hw - rad, -hh); s.quadraticCurveTo(hw, -hh, hw, -hh + rad);
      s.lineTo(hw, hh - rad); s.quadraticCurveTo(hw, hh, hw - rad, hh);
      s.lineTo(-hw + rad, hh); s.quadraticCurveTo(-hw, hh, -hw, hh - rad);
      s.lineTo(-hw, -hh + rad); s.quadraticCurveTo(-hw, -hh, -hw + rad, -hh);
      return s;
    };
    const outer = rr((w / 2) * F, (h / 2) * F, r * F);
    const inner = rr((w / 2 - t) * F, (h / 2 - t) * F, Math.max(0.1, r - t) * F);
    outer.holes.push(new THREE.Path(inner.getPoints(8)));
    const depth = Math.abs(Y1 - Y0) * F;
    const bev = t * F * 0.18;
    const g = new THREE.ExtrudeGeometry(outer, {
      depth: Math.max(0.0005, depth - bev * 2), bevelEnabled: true, bevelThickness: bev, bevelSize: bev,
      bevelSegments: 2, curveSegments: 6,
    });
    g.translate(this.x(cx), this.y(cz), this.z(Math.max(Y0, Y1)) + bev);
    g.computeVertexNormals();
    this.parts.push(paint(g, color));
  }

  build(): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts)!;
    g.computeBoundingSphere();
    return g;
  }
}

/** 시드 고정 난수(수염 모자이크가 매번 같은 무늬). */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const SIDES = [1, -1] as const;

// ───────────────────────── 머리(목 위, 그룹 원점 = 머리 바닥 Z16) ─────────────────────────
function headGeometry(): THREE.BufferGeometry {
  const b = new Builder(0, 16);
  b.box(-5, 5, -4.5, 4.5, 16, 25, C.skin, { seg: 2, bevel: 0.06 });
  for (const s of SIDES) {
    b.box(s * 4.8, s * 5.9, -0.4, 1.6, 19.2, 22.0, C.skin);
    b.box(s * 5.8, s * 6.0, 0.1, 1.1, 19.8, 21.4, C.skinLine, { bevel: 0.1 });
    // 눈썹: 두꺼운 일자 + 바깥 끝 살짝 내려감
    b.box(s * 1.1, s * 3.4, -4.75, -4.35, 22.7, 23.4, C.hair);
    b.box(s * 3.4, s * 4.1, -4.72, -4.35, 22.4, 23.1, C.hair);
    // 윗눈꺼풀 선, 볼 홍조
    b.box(s * 1.3, s * 3.15, -4.74, -4.35, 21.45, 21.8, C.hair, { bevel: 0.1 });
    b.box(s * 3.0, s * 3.9, -4.62, -4.35, 19.4, 19.9, C.blush, { bevel: 0.1 });
  }
  b.box(-0.8, 0.8, -5.45, -4.4, 18.8, 19.9, C.nose, { bevel: 0.08 });
  // 입: 위로 휜 계단형 + 치아
  b.box(-1.5, 1.5, -4.7, -4.3, 16.8, 17.6, C.mouth);
  for (const s of SIDES) b.box(s * 1.3, s * 2.2, -4.7, -4.3, 17.2, 17.95, C.mouth);
  b.box(-1.3, 1.3, -4.8, -4.5, 17.2, 17.6, C.white, { bevel: 0.06 });

  // 안경
  for (const s of SIDES) {
    b.ring(s * 2.2, 20.7, 4.0, 3.6, 1.1, 0.42, -5.1, -4.8, C.glasses);
    b.box(s * 4.0, s * 5.75, -5.05, -4.75, 21.55, 21.95, C.glasses, { bevel: 0.1 });
    b.box(s * 5.45, s * 5.75, -4.75, 1.3, 21.55, 21.95, C.glasses, { bevel: 0.1 });
    b.box(s * 0.2, s * 0.7, -5.05, -4.8, 21.9, 22.22, C.glasses, { bevel: 0.1 });
  }
  b.box(-0.25, 0.25, -5.05, -4.8, 21.05, 21.55, C.glasses, { bevel: 0.1 });
  b.box(-0.25, 0.25, -5.05, -4.8, 21.9, 22.22, C.glasses, { bevel: 0.1 });

  // 모자: 계단식 크라운 + 앞으로 살짝 숙인 챙 + 흰 블록 로고
  b.box(-5.7, 5.7, -5.0, 5.3, 24.4, 27.2, C.cap, { seg: 2, bevel: 0.04 });
  b.box(-5.3, 5.3, -4.6, 4.9, 27.2, 28.6, C.cap);
  b.box(-4.5, 4.5, -3.8, 4.1, 28.6, 29.6, C.cap);
  b.box(-3.2, 3.2, -2.6, 2.9, 29.6, 30.2, C.cap);
  b.box(-0.5, 0.5, -0.3, 0.7, 30.2, 30.7, C.cap, { bevel: 0.1 });
  const brim = { rotX: THREE.MathUtils.degToRad(8), pivot: [-4.8, 24.7] as [number, number], bevel: 0.25 };
  b.box(-5.4, 5.4, -10.4, -4.8, 24.35, 25.0, C.cap, brim);
  b.box(-4.2, 4.2, -11.0, -10.2, 24.35, 25.0, C.cap, brim);
  [-3.5, -2.3, -1.1, 0.1, 1.3, 2.5].forEach((x, i) => {
    b.box(x, x + 0.9, -5.15, -4.9, 26.6, 26.6 + (i % 2 === 0 ? 0.9 : 0.7), C.logo, { bevel: 0.08 });
  });
  b.box(-1.6, 1.6, 5.15, 5.35, 24.6, 25.6, C.hair, { bevel: 0.1 });

  // 머리카락: 검정 블록 2~3층 계단
  b.box(-5.3, 5.3, 3.3, 4.9, 18.6, 24.5, C.hair);
  b.box(-4.9, 4.9, 4.8, 5.4, 19.6, 24.5, C.hair);
  b.box(-4.6, 4.6, 2.8, 4.75, 16.4, 18.7, C.hair);
  for (const s of SIDES) {
    b.box(s * 4.9, s * 5.4, -0.5, 4.9, 22.0, 24.5, C.hair);
    b.box(s * 4.9, s * 5.4, -2.7, -0.5, 19.8, 24.5, C.hair);
    b.box(s * 3.7, s * 5.0, -4.75, -4.3, 23.9, 24.5, C.hair);
    b.box(s * 5.3, s * 5.6, 0.5, 4.6, 22.8, 24.4, C.hair);
  }

  // 수염: 검정·짙은 회색·밝은 회색 작은 블록 모자이크(희끗희끗)
  const rand = rng(7);
  const beardColor = () => {
    const r = rand();
    return r < 0.55 ? C.hair : r < 0.85 ? C.beardDark : C.beardGray;
  };
  const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)]!;
  const tile = { bevel: 0.06 };
  for (let xi = -5; xi < 5; xi++) {
    for (let zi = 15; zi < 19; zi++) {
      if (zi === 16 && xi >= -2 && xi <= 1) continue; // 입 아래 가운데는 비움
      if (zi === 17 && xi >= -3 && xi <= 2) continue; // 입 자리
      if (zi === 18 && xi > -5 && xi < 4) continue;   // 볼은 비움
      const depth = pick([0.5, 0.6, 0.7, 0.8]);
      if (zi === 15) b.box(xi, xi + 1, -4.5 - depth, -1.6, 15.0, 16.05, beardColor(), tile);
      else b.box(xi, xi + 1, -4.5 - depth, -4.3, zi, zi + 1, beardColor(), tile);
    }
  }
  for (let xi = -3; xi < 3; xi++) {
    const depth = pick([0.4, 0.6]);
    b.box(xi, xi + 1, -4.5 - depth, -2.5, 14.2, 15.05, beardColor(), tile);
  }
  for (const s of SIDES) {
    for (let yi = -5; yi < -1; yi++) {
      for (let zi = 15; zi < 20; zi++) {
        if (zi === 15 && yi > -3) continue;
        const depth = pick([0.3, 0.45, 0.6]);
        b.box(s * 4.8, s * (5.0 + depth), yi === -5 ? -5.0 : yi, yi + 1, zi, zi + 1, beardColor(), tile);
      }
    }
  }
  for (const s of SIDES) {
    b.box(s * 0.2, s * 2.7, -5.35, -4.6, 18.1, 19.0, C.hair, { bevel: 0.08 });
    b.box(s * 2.3, s * 3.2, -5.25, -4.6, 17.4, 18.3, C.hair, { bevel: 0.08 });
    b.box(s * 1.0, s * 1.6, -5.42, -5.3, 18.3, 18.8, C.beardGray, { bevel: 0.1 });
  }
  b.box(-0.7, 0.7, -5.0, -4.4, 15.9, 16.7, C.hair, { bevel: 0.08 });
  return b.build();
}

/** 눈 중심 높이(설계 Z). 눈 메시는 이 높이에 두어 깜빡임(scale.y)이 눈 가운데를 기준으로 접힌다. */
const EYE_Z = 20.75;

/** 사각 갈색 눈동자 + 흰 사각 하이라이트. 원점 = 두 눈의 가운데 높이. */
export function blockEyesGeometry(): THREE.BufferGeometry {
  const b = new Builder(0, EYE_Z);
  for (const s of SIDES) {
    b.box(s * 1.5, s * 2.9, -4.7, -4.35, 20.0, 21.5, C.eye);
    b.box(s * 2.0, s * 2.5, -4.78, -4.6, 20.8, 21.3, C.white, { bevel: 0.08 });
  }
  return b.build();
}

// ───────────────────────── 몸통(그룹 원점 = 설계 Z5.8) ─────────────────────────
const BODY_Z0 = 5.8;

function bodyGeometry(): THREE.BufferGeometry {
  const b = new Builder(0, BODY_Z0);
  b.box(-1.8, 1.8, -1.8, 1.8, 14.6, 16.4, C.skin); // 목
  b.box(-4.0, 4.0, -2.65, 2.6, 6.4, 15.0, C.tee);
  b.box(-2.0, 2.0, -2.75, 2.0, 14.2, 15.0, C.tee, { bevel: 0.08 });
  b.box(-4.6, 4.6, -2.4, 3.0, 5.4, 14.8, C.jacket, { seg: 2, bevel: 0.04 });
  b.box(-3.9, 3.9, -2.3, 2.3, 5.0, 7.0, C.jeans); // 허리(재킷 아래 살짝 보임)
  for (const s of SIDES) {
    b.box(s * 1.3, s * 4.6, -3.0, -2.35, 5.4, 14.8, C.jacket);
    // 코듀로이 깃: 라펠 + 가는 세로 홈
    b.box(s * 1.15, s * 3.4, -3.45, -2.95, 12.4, 15.6, C.collar);
    for (let i = 0; i < 4; i++) {
      const x = 1.45 + i * 0.5;
      b.box(s * x, s * (x + 0.12), -3.52, -3.4, 12.6, 15.4, C.groove, { bevel: 0.2 });
    }
    b.box(s * 3.0, s * 4.6, -3.2, 3.3, 14.6, 15.8, C.collar);
    // 주머니 덮개
    b.box(s * 1.8, s * 4.2, -3.25, -2.95, 7.3, 8.0, C.jacket, { bevel: 0.1 });
    b.box(s * 1.9, s * 4.1, -3.12, -2.95, 6.9, 7.3, C.collar, { bevel: 0.1 });
  }
  b.box(-4.5, 4.5, 2.2, 3.4, 14.2, 16.4, C.collar);
  // 단추 3개(화면 왼쪽 앞판)
  for (const z of [6.4, 9.0, 11.6]) b.box(-2.15, -1.55, -3.25, -2.9, z, z + 0.6, C.collar, { bevel: 0.12 });
  return b.build();
}

// ───────────────────────── 팔(어깨 관절이 원점, 아래로 늘어뜨림) ─────────────────────────
/** 기존 Avatar 어깨 위치(몸통 기준 ±0.15, 0.24)를 설계 좌표로. */
const SHOULDER_X = 0.15 / F;
const SHOULDER_Z = BODY_Z0 + 0.24 / F;

function armGeometry(sx: 1 | -1): THREE.BufferGeometry {
  const b = new Builder(sx * SHOULDER_X, SHOULDER_Z);
  const X = (a: number, c: number) => [sx * a, sx * c] as const;
  b.box(...X(4.4, 6.5), -1.7, 1.7, 13.3, 15.0, C.jacket);           // 어깨
  b.box(...X(4.6, 6.4), -1.6, 1.6, 9.2, 14.0, C.jacket);            // 소매
  b.box(...X(4.5, 6.5), -1.7, 1.7, 8.3, 9.3, C.jacket, { bevel: 0.08 }); // 소맷부리
  b.box(...X(4.8, 6.2), -1.3, 1.3, 7.1, 8.4, C.skin);               // 손
  b.box(...X(4.7, 5.2), -1.65, -1.1, 7.5, 8.3, C.skin, { bevel: 0.12 }); // 엄지
  if (sx === 1) b.box(...X(4.75, 6.25), -1.38, 1.38, 7.45, 7.75, C.ring, { bevel: 0.2 }); // 은반지(왼손)
  return b.build();
}

// ───────────────────────── 다리(엉덩이 관절이 원점) ─────────────────────────
const LEG_X = 0.065 / F;

function legGeometry(sx: 1 | -1): THREE.BufferGeometry {
  // 다리는 세로 배율 FL, 원점 높이 0.21m = 설계 Z(0.21/FL)
  const b = new Builder(sx * LEG_X, 0.21 / FL, FL);
  const X = (a: number, c: number) => [sx * a, sx * c] as const;
  b.box(...X(0.4, 3.8), -2.2, 2.2, 2.3, 6.2, C.jeans);
  b.box(...X(0.3, 3.9), -2.3, 2.3, 1.5, 2.4, C.jeansHem);
  b.box(...X(0.35, 3.85), -3.4, 2.5, 0.0, 1.6, C.shoe, { bevel: 0.08 });
  b.box(...X(0.55, 3.65), -4.6, -3.0, 0.0, 1.25, C.shoe, { bevel: 0.12 });
  return b.build();
}

/** Avatar의 부위 그룹(필요한 것만). */
export interface BlockRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  eyes: THREE.Mesh;
}

/**
 * 블록 아바타를 부위 그룹에 붙인다. add(parent, geometry)는 Avatar가 메시를 만들고 관리하는 함수.
 * body는 이미 root에, head는 body에 붙어 있어야 한다. 팔·다리 위치는 기존 Avatar와 같은 값을 쓴다.
 */
export function buildBlockAvatar(rig: BlockRig, add: (parent: THREE.Object3D, g: THREE.BufferGeometry) => THREE.Mesh): void {
  add(rig.body, bodyGeometry());
  rig.head.position.set(0, (16 - BODY_Z0) * F, 0);
  rig.head.scale.setScalar(BLOCK_HEAD_SCALE);
  add(rig.head, headGeometry());
  rig.eyes.geometry.dispose();
  rig.eyes.geometry = blockEyesGeometry();
  rig.eyes.position.set(0, (EYE_Z - 16) * F, 0);
  rig.head.add(rig.eyes);
  for (const [arm, sx] of [[rig.armL, 1], [rig.armR, -1]] as const) {
    rig.body.add(arm);
    arm.position.set(sx * 0.15, 0.24, 0);
    add(arm, armGeometry(sx));
  }
  for (const [leg, sx] of [[rig.legL, 1], [rig.legR, -1]] as const) {
    rig.root.add(leg);
    leg.position.set(sx * 0.065, 0.21, 0);
    add(leg, legGeometry(sx));
  }
}

/** 블록 몸통 앞판 명찰 자리(몸통 그룹 기준, 깃 아래 왼쪽 가슴). */
export const BLOCK_BADGE_POS = new THREE.Vector3(0.075, (9.5 - BODY_Z0) * F, 3.0 * F + 0.002);
