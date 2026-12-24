// 창밖: 원미동 실사 풍경(streetView) + 날씨에 따라 비·눈·맑음 연출.
import * as THREE from 'three';
import { Rng } from '../core/rng';
import type { WeatherKind } from '../weather/bucheon';
import { BACK_OPENINGS, ROOM } from './layout';
import { buildStreetView } from './streetView';

/** 사진 밝기 배율(실내 노출에 맞춤) */
const TONE = 1.25;
const SKY = new THREE.Color(0.62, 0.72, 0.84);

export interface Exterior {
  group: THREE.Group;
  update(dt: number): void;
  /** @deprecated setWeather 사용 */
  setRain(count: number): void;
  setWeather(kind: WeatherKind, particleBudget: number): void;
}

export function buildExterior(rng: Rng, rainCount: number): Exterior {
  const r = rng.fork('exterior');
  const group = new THREE.Group();
  group.name = 'exterior';

  // 실사 창밖 풍경(원미동 사람들의 거리). 창에서 멀리(14m) 크게 세워, 걸어 다녀도 먼 풍경처럼 천천히 움직인다
  // 창들의 가운데를 사진 중심에 맞춘다
  const wins = BACK_OPENINGS.filter((o) => o.kind === 'window');
  const winX = wins.length ? wins.reduce((a, o) => a + o.cx, 0) / wins.length : 2.5;
  const street = buildStreetView(r, { cx: winX, z: ROOM.z0 - 14, w: 16, eyeY: 1.8, win: { x: winX, y: 1.75, z: ROOM.z0 } });
  group.add(street.group);
  // 비스듬히 볼 때 사진 밖이 비지 않게 뒤에 하늘빛 판
  const backMat = new THREE.MeshBasicMaterial({ color: 0x9fb4cc, fog: false });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(140, 70), backMat);
  back.position.set(0, 10, street.planeZ - 0.5);
  group.add(back);
  const tone = new THREE.Color();

  const box = { x0: winX - 7, x1: winX + 5, y0: -0.4, y1: 4.5, z0: ROOM.z0 - 0.3, z1: -9 };
  let mode: WeatherKind | 'off' = 'off';
  let drops = new Float32Array(0);
  let speeds = new Float32Array(0);
  let drifts = new Float32Array(0);
  const geom = new THREE.BufferGeometry();
  const lineMat = new THREE.LineBasicMaterial({ color: 0xc8d2da, transparent: true, opacity: 0.32, depthWrite: false });
  const lines = new THREE.LineSegments(geom, lineMat);
  lines.frustumCulled = false;
  group.add(lines);
  const rr = r.fork('rain');

  const fillRain = (count: number) => {
    drops = new Float32Array(count * 6);
    speeds = new Float32Array(count);
    drifts = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const x = rr.range(box.x0, box.x1), y = rr.range(box.y0, box.y1), z = rr.range(box.z1, box.z0);
      drops.set([x, y, z, x + 0.01, y + 0.16, z], i * 6);
      speeds[i] = rr.range(5.5, 8);
      drifts[i] = 0;
    }
  };

  const fillSnow = (count: number) => {
    drops = new Float32Array(count * 6);
    speeds = new Float32Array(count);
    drifts = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const x = rr.range(box.x0, box.x1), y = rr.range(box.y0, box.y1), z = rr.range(box.z1, box.z0);
      const s = rr.range(0.04, 0.09);
      drops.set([x, y, z, x + s, y + s * 0.6, z], i * 6);
      speeds[i] = rr.range(0.55, 1.35);
      drifts[i] = rr.range(-0.35, 0.35);
    }
  };

  const applyGeom = () => {
    geom.setAttribute('position', new THREE.BufferAttribute(drops, 3));
    const normals = new Float32Array(drops.length);
    for (let i = 0; i < drops.length / 3; i++) normals[i * 3 + 2] = 1;
    geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  };

  const setWeather = (kind: WeatherKind, particleBudget: number) => {
    mode = kind;
    // 사진 톤: 맑음은 그대로, 비는 어둡고 탁하게, 눈은 차갑고 옅게
    if (kind === 'clear') street.setTone(tone.setRGB(TONE, TONE * 0.99, TONE * 0.96), 1);
    else if (kind === 'snow') street.setTone(tone.setRGB(TONE * 0.92, TONE * 0.95, TONE), 0.55);
    else street.setTone(tone.setRGB(TONE * 0.62, TONE * 0.66, TONE * 0.72), 0.5);
    backMat.color.copy(tone).multiply(SKY);

    if (kind === 'clear' || particleBudget <= 0) {
      drops = new Float32Array(0);
      speeds = new Float32Array(0);
      drifts = new Float32Array(0);
      applyGeom();
      lines.visible = false;
      return;
    }

    if (kind === 'snow') {
      fillSnow(Math.max(40, Math.floor(particleBudget * 0.7)));
      lineMat.color.setHex(0xeef3f8);
      lineMat.opacity = 0.55;
    } else {
      fillRain(particleBudget);
      lineMat.color.setHex(0xc8d2da);
      lineMat.opacity = 0.32;
    }
    applyGeom();
    lines.visible = true;
  };

  const setRain = (count: number) => setWeather(count > 0 ? 'rain' : 'clear', count);

  setWeather(rainCount > 0 ? 'rain' : 'clear', rainCount);

  let tAcc = 0;
  const update = (dt: number) => {
    street.update(dt);
    if (!lines.visible || mode === 'clear' || mode === 'off') return;
    tAcc += dt;
    const n = speeds.length;
    for (let i = 0; i < n; i++) {
      const o = i * 6;
      let y = drops[o + 1] - speeds[i] * dt;
      let x = drops[o];
      if (mode === 'snow') {
        x += Math.sin(tAcc * 1.2 + i * 0.37) * drifts[i] * dt;
        if (x < box.x0) x = box.x1;
        if (x > box.x1) x = box.x0;
      }
      if (y < box.y0) {
        y += box.y1 - box.y0;
        x = rr.range(box.x0, box.x1);
      }
      const lenY = mode === 'snow' ? drops[o + 4] - drops[o + 1] : 0.16;
      const lenX = mode === 'snow' ? drops[o + 3] - drops[o] : 0.01;
      drops[o] = x;
      drops[o + 1] = y;
      drops[o + 3] = x + lenX;
      drops[o + 4] = y + lenY;
    }
    (geom.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  };

  group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });
  return { group, update, setRain, setWeather };
}
