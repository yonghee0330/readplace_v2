// 1인칭 화면에 보이는 내 손·책·잔.
// 1인칭에서는 내 아바타를 그리지 않으므로, 책을 펼치거나 한 모금 마시거나 인사할 때
// 화면 아래에서 손이 올라오게 한다. 카메라에 붙여 그리고, 동작의 세기는 아바타 애니메이터(view)를 그대로 따른다.
// 외부 에셋 없이 절차 생성. 책 본문은 다루지 않는다(줄무늬만 그린다).
import * as THREE from 'three';
import { merge, paint, vintageCupGeometry } from './avatar';

/** 애니메이터가 내보내는 동작 세기(0~1) */
export interface HandView {
  read: number;
  show: number;
  wave: number;
  waveT: number;
  cup: number;
  mouth: number;
  tip: number;
}

const SKIN = new THREE.Color('#f3d2b5');
const PAGE = new THREE.Color('#f4ecd8');
/** 손을 그리는 기준 거리(m). 실제로는 SHRINK배로 줄여 눈 바로 앞에 둬서 가구에 파묻히지 않게 한다 */
const D = 0.5;
const SHRINK = 0.3;

function mat(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 });
}

/** 벙어리장갑 모양 손 + 소매. 원점은 손바닥, 손끝은 -z, 팔은 +z로 뻗는다. side: 엄지가 붙는 쪽(+1 오른쪽) */
function handGeometry(outfit: THREE.Color, side: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const palm = new THREE.SphereGeometry(0.05, 20, 14);
  palm.scale(1, 0.6, 1.28);
  parts.push(paint(palm, SKIN));
  const thumb = new THREE.SphereGeometry(0.024, 14, 10);
  thumb.scale(1, 0.85, 1.5);
  thumb.rotateY(-side * 0.6);
  thumb.translate(side * 0.046, 0.006, -0.012);
  parts.push(paint(thumb, SKIN));
  const wrist = new THREE.CapsuleGeometry(0.031, 0.02, 6, 14);
  wrist.rotateX(Math.PI / 2);
  wrist.translate(0, 0, 0.058);
  parts.push(paint(wrist, SKIN));
  // 소매: 손목에서 화면 밖까지
  const sleeve = new THREE.CapsuleGeometry(0.046, 0.42, 6, 16);
  sleeve.rotateX(Math.PI / 2);
  sleeve.translate(0, 0, 0.335);
  parts.push(paint(sleeve, outfit));
  const cuff = new THREE.TorusGeometry(0.044, 0.011, 8, 20);
  cuff.translate(0, 0, 0.088);
  parts.push(paint(cuff, outfit.clone().offsetHSL(0, -0.05, 0.1)));
  return merge(parts);
}

/** 펼친 책: 표지 + 두 쪽의 종이 묶음. 종이 면이 +y, 책 위쪽이 -z */
function openBookGeometry(cover: THREE.Color): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const edge = PAGE.clone().multiplyScalar(0.9);
  for (const sx of [-1, 1]) {
    const c = new THREE.BoxGeometry(0.142, 0.005, 0.208);
    c.translate(sx * 0.071, -0.0025, 0);
    c.rotateZ(sx * 0.13);
    parts.push(paint(c, cover));
    const p = new THREE.BoxGeometry(0.134, 0.013, 0.198);
    p.translate(sx * 0.069, 0.0065, 0);
    p.rotateZ(sx * 0.13);
    parts.push(paint(p, (y) => (y > 0.004 ? PAGE : edge)));
  }
  return merge(parts);
}

/** 종이 위의 흐린 줄무늬(글자가 아니라 줄만) */
function pageTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 384;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f4ecd8';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = 'rgba(70, 58, 44, 0.42)';
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let y = 38; y < 350; y += 15) {
    const short = rnd() < 0.16;
    let x = 30 + (rnd() < 0.14 ? 16 : 0);
    const end = short ? 80 + rnd() * 90 : 226;
    while (x < end) {
      const w = Math.min(end - x, 8 + rnd() * 26);
      g.fillRect(x, y, w, 3);
      x += w + 5;
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export class FirstPersonHands {
  readonly group = new THREE.Group();
  private handL: THREE.Mesh;
  private handR: THREE.Mesh;
  private book = new THREE.Group();
  private cup: THREE.Mesh;
  private cupKey = '';

  constructor(private cam: THREE.PerspectiveCamera, outfit: string) {
    this.group.name = 'fp-hands';
    this.group.scale.setScalar(SHRINK);
    const c = new THREE.Color(outfit);
    this.handL = new THREE.Mesh(handGeometry(c, 1), mat());
    this.handR = new THREE.Mesh(handGeometry(c, -1), mat());
    const cover = new THREE.Mesh(openBookGeometry(new THREE.Color('#8c2f2a')), mat());
    this.book.add(cover);
    const tex = pageTexture();
    const pm = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 });
    for (const sx of [-1, 1]) {
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.128, 0.192), pm);
      pl.rotation.x = -Math.PI / 2;
      const holder = new THREE.Group();
      holder.rotation.z = sx * 0.13;
      pl.position.set(sx * 0.069, 0.0136, 0);
      holder.add(pl);
      this.book.add(holder);
    }
    this.cup = new THREE.Mesh(vintageCupGeometry(new THREE.Color('#3b2414')), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.05 }));
    this.group.add(this.handL, this.handR, this.book, this.cup);
    this.group.traverse((o) => {
      o.frustumCulled = false;
      if (o instanceof THREE.Mesh) {
        o.castShadow = false;
        o.receiveShadow = false;
      }
    });
    this.group.visible = false;
    cam.add(this.group);
  }

  /** 옷 색이 바뀌면 소매 색도 맞춘다 */
  setOutfit(hex: string): void {
    const c = new THREE.Color(hex);
    this.handL.geometry.dispose();
    this.handR.geometry.dispose();
    this.handL.geometry = handGeometry(c, 1);
    this.handR.geometry = handGeometry(c, -1);
  }

  /** 잔에 담긴 음료 색 */
  setDrink(hex: string): void {
    if (hex === this.cupKey) return;
    this.cupKey = hex;
    this.cup.geometry.dispose();
    this.cup.geometry = vintageCupGeometry(new THREE.Color(hex));
  }

  /** active: 1인칭으로 보고 있을 때만 true */
  update(v: HandView, active: boolean, t: number): void {
    const bookW = Math.max(v.read, v.show);
    const cupW = Math.min(1, v.cup * 1.6);
    if (!active || (bookW < 0.01 && cupW < 0.01 && v.wave < 0.01)) {
      this.group.visible = false;
      return;
    }
    this.group.visible = true;
    const halfH = D * Math.tan(THREE.MathUtils.degToRad(this.cam.fov) / 2);
    const halfW = halfH * this.cam.aspect;
    // 화면 크기에 맞춘 손 크기(세로 화면은 폭이 좁아 조금 줄인다)
    const k = Math.min(halfH / 0.312, halfW / 0.22);
    const breath = Math.sin(t * 1.7) * 0.004 * k;

    // 책: 화면 아래 가운데. 들어 보일 땐 눈앞으로 세운다
    const show = v.show;
    const bookY = lerp(-halfH * 1.7, lerp(-halfH * 0.56 + 0.092 * k, -halfH * 0.2, show), bookW) + breath;
    const bookZ = -D - 0.05 * k * show;
    const bookRx = lerp(1.02, 1.45, show);
    this.book.visible = bookW > 0.01;
    this.book.scale.setScalar(k);
    this.book.position.set(0, bookY, bookZ);
    this.book.rotation.set(bookRx, 0, 0);

    // 책을 쥔 두 손(책 아래 모서리)
    const cosR = Math.cos(bookRx), sinR = Math.sin(bookRx);
    const grip = (sx: number) => {
      // 책 로컬 (sx*0.128, 0.012, 0.075) → 카메라 좌표
      const ly = 0.012, lz = 0.05;
      return {
        x: sx * 0.142 * k,
        y: bookY + (ly * cosR - lz * sinR) * k,
        z: bookZ + (ly * sinR + lz * cosR) * k + 0.012 * k,
      };
    };
    const gl = grip(-1), gr = grip(1);

    // 왼손: 책 → (손 인사면) 옆으로 들어 흔든다
    const wave = v.wave;
    const sway = Math.sin(v.waveT * 10.5) * 0.3;
    this.handL.scale.setScalar(k);
    this.handL.position.set(
      lerp(gl.x, -Math.min(halfW * 0.62, 0.3 * k), wave),
      lerp(gl.y, -halfH * 0.3, wave),
      lerp(gl.z, -D, wave),
    );
    this.handL.rotation.set(lerp(bookRx - 0.35, 1.25, wave), lerp(-0.5, -0.1, wave), lerp(0.2, sway, wave));
    this.handL.visible = bookW > 0.01 || wave > 0.01;

    // 오른손: 책 → (마실 땐) 잔을 든다
    const mouth = v.mouth;
    const cupX = lerp(Math.min(halfW * 0.6, 0.3 * k), 0.09 * k, mouth);
    const cupY = lerp(-halfH * 1.5, lerp(-halfH * 0.66, -halfH * 0.5, mouth), cupW) + breath;
    const cupZ = -D + 0.07 * k * mouth;
    const tipRx = 0.18 + v.tip * 0.75 + mouth * 0.25;
    const s = 1.45 * k;
    this.cup.visible = cupW > 0.01;
    this.cup.scale.setScalar(s);
    this.cup.rotation.set(tipRx, -0.5, 0);
    this.cup.position.set(cupX, cupY, cupZ);
    // 잔 옆(손잡이 쪽)에서 감싸 쥔다
    const hx = cupX + 0.062 * k, hy = cupY + 0.03 * k, hz = cupZ + 0.03 * k;
    const readR = bookW * (1 - cupW);
    this.handR.scale.setScalar(k);
    if (cupW > 0.01) {
      this.handR.position.set(lerp(gr.x, hx, cupW), lerp(gr.y, hy, cupW), lerp(gr.z, hz, cupW));
      this.handR.rotation.set(lerp(bookRx - 0.35, 0.95 + tipRx * 0.4, cupW), lerp(0.5, 0.45, cupW), lerp(-0.2, 1.25, cupW));
    } else {
      this.handR.position.set(gr.x, gr.y, gr.z);
      this.handR.rotation.set(bookRx - 0.35, 0.5, -0.2);
    }
    this.handR.visible = readR > 0.01 || cupW > 0.01;
  }
}
