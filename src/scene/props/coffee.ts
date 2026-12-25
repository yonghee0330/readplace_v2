// 카운터의 핸드드립 자리(드립 스탠드·유리 서버·주전자·빈티지 잔)와 내 자리에 놓이는 찻잔.
// 외부 에셋 없이 절차 생성. 결제·주문 기록은 없고 분위기용이다.
import * as THREE from 'three';
import { vintageCupGeometry } from '../../avatar/avatar';
import { COUNTER, isPresent } from '../layout';

/** 카운터 위 드립 자리의 카운터 기준 위치(가로, 깊이) */
const LOCAL = { x: -0.46, z: 0.01 };

/** 드립 자리의 방 좌표(없으면 null) */
export function coffeeSpot(): { x: number; y: number; z: number } | null {
  if (!isPresent(COUNTER) || COUNTER.w < 0.1) return null;
  const c = Math.cos(COUNTER.ry), s = Math.sin(COUNTER.ry);
  return { x: COUNTER.x + LOCAL.x * c + LOCAL.z * s, y: COUNTER.h, z: COUNTER.z - LOCAL.x * s + LOCAL.z * c };
}

const DRINK_COLOR = { coffee: '#3b2414', tea: '#b98a3a', water: '#bcd9e6' } as const;
export type CupKind = keyof typeof DRINK_COLOR;

function cupMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.05 });
}

export function buildCoffeeStation(): THREE.Group | null {
  const spot = coffeeSpot();
  if (!spot) return null;
  const g = new THREE.Group();
  g.name = 'coffee-station';
  g.position.set(spot.x, spot.y, spot.z);
  g.rotation.y = COUNTER.ry;
  const steel = new THREE.MeshStandardMaterial({ color: 0x2b2b2e, roughness: 0.4, metalness: 0.7 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xb08a4a, roughness: 0.35, metalness: 0.8 });
  const woodM = new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.7 });
  const glass = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.08, transparent: true, opacity: 0.28 });
  const coffee = new THREE.MeshStandardMaterial({ color: 0x2a170c, roughness: 0.3 });
  const ceramic = new THREE.MeshStandardMaterial({ color: 0xf2ece0, roughness: 0.4 });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };
  // 나무 받침 쟁반
  add(new THREE.BoxGeometry(0.4, 0.014, 0.24), woodM, 0, 0.007, 0);
  // 드립 스탠드: 받침 + 기둥 + 고리
  add(new THREE.CylinderGeometry(0.062, 0.066, 0.01, 24), woodM, -0.08, 0.019, 0);
  add(new THREE.CylinderGeometry(0.005, 0.005, 0.25, 8), brass, -0.08, 0.139, -0.058);
  const ring = add(new THREE.TorusGeometry(0.042, 0.004, 8, 24), brass, -0.08, 0.2, 0);
  ring.rotation.x = Math.PI / 2;
  add(new THREE.BoxGeometry(0.008, 0.008, 0.02), brass, -0.08, 0.2, -0.05);
  // 유리 서버(아래) + 담긴 커피
  const server = new THREE.LatheGeometry(
    [[0.0, 0], [0.04, 0], [0.047, 0.03], [0.04, 0.075], [0.03, 0.092], [0.034, 0.1]].map(([x, y]) => new THREE.Vector2(x, y)), 24);
  add(server, glass, -0.08, 0.024, 0, false);
  add(new THREE.CylinderGeometry(0.041, 0.038, 0.04, 20), coffee, -0.08, 0.046, 0, false);
  // 도자기 드리퍼(위): 깔때기 + 받침 턱 + 종이 필터
  const cone = new THREE.CylinderGeometry(0.052, 0.016, 0.07, 24, 1, true);
  add(cone, ceramic, -0.08, 0.24, 0).material = new THREE.MeshStandardMaterial({ color: 0xf2ece0, roughness: 0.4, side: THREE.DoubleSide });
  add(new THREE.CylinderGeometry(0.03, 0.03, 0.006, 20), ceramic, -0.08, 0.204, 0);
  const filter = new THREE.CylinderGeometry(0.056, 0.02, 0.066, 20, 1, true);
  add(filter, new THREE.MeshStandardMaterial({ color: 0xc9a77a, roughness: 0.95, side: THREE.DoubleSide }), -0.08, 0.247, 0, false);
  // 주둥이가 가는 드립 주전자
  const pot = new THREE.LatheGeometry(
    [[0, 0], [0.05, 0], [0.052, 0.02], [0.04, 0.085], [0.03, 0.095], [0, 0.095]].map(([x, y]) => new THREE.Vector2(x, y)), 24);
  add(pot, steel, 0.075, 0.014, 0.01);
  add(new THREE.SphereGeometry(0.008, 10, 8), brass, 0.075, 0.115, 0.01);
  const spout = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.045, 0.03, 0), new THREE.Vector3(0.075, 0.05, 0), new THREE.Vector3(0.082, 0.095, 0), new THREE.Vector3(0.105, 0.108, 0),
  ]), 14, 0.0045, 8);
  const sp = add(spout, steel, 0.075, 0.014, 0.01);
  sp.rotation.y = Math.PI;
  const handle = add(new THREE.TorusGeometry(0.034, 0.005, 8, 16, Math.PI), steel, 0.123, 0.064, 0.01);
  handle.rotation.z = -Math.PI / 2;
  // 손님을 기다리는 빈티지 잔 둘(받침째)
  for (const [x, z, ry] of [[0.02, 0.085, 0.6], [0.15, 0.085, -0.4]] as const) {
    const cup = add(vintageCupGeometry(new THREE.Color('#efe6d2'), true), cupMaterial(), x, 0.018, z);
    cup.rotation.y = ry;
  }
  return g;
}

/** 내 자리 탁자에 놓이는 찻잔(받침 + 김). */
export class TableCup {
  readonly group = new THREE.Group();
  private mesh: THREE.Mesh;
  private steam: THREE.Sprite[] = [];
  private t = 0;
  private hot = true;

  constructor() {
    this.group.name = 'table-cup';
    this.mesh = new THREE.Mesh(vintageCupGeometry(new THREE.Color(DRINK_COLOR.coffee), true), cupMaterial());
    this.mesh.castShadow = true;
    this.mesh.position.y = 0.004;
    this.group.add(this.mesh);
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,255,255,0.75)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false }));
      s.scale.setScalar(0.04);
      this.steam.push(s);
      this.group.add(s);
    }
    this.group.visible = false;
  }

  setKind(kind: CupKind): void {
    this.mesh.geometry.dispose();
    this.mesh.geometry = vintageCupGeometry(new THREE.Color(DRINK_COLOR[kind]), true);
    this.hot = kind !== 'water';
  }

  place(x: number, y: number, z: number, ry: number): void {
    this.group.position.set(x, y, z);
    this.group.rotation.y = ry;
    this.group.visible = true;
  }

  hide(): void {
    this.group.visible = false;
  }

  update(dt: number): void {
    if (!this.group.visible) return;
    this.t += dt;
    this.steam.forEach((s, i) => {
      const u = (this.t * 0.35 + i / 3) % 1;
      s.visible = this.hot;
      s.position.set(Math.sin(this.t * 1.3 + i * 2.1) * 0.012 * u, 0.06 + u * 0.13, Math.cos(this.t * 0.9 + i) * 0.01 * u);
      s.scale.setScalar(0.03 + u * 0.05);
      (s.material as THREE.SpriteMaterial).opacity = Math.sin(u * Math.PI) * 0.34;
    });
  }
}
