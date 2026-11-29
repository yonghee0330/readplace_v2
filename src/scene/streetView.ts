// 창밖 실사 풍경: 원미구청 앞 '원미동 사람들의 거리' 사진 한 장을 그대로 쓰고,
// 사진은 바꾸지 않은 채 나무 영역만 바람에 흔들리게(UV 미세 변위) 한다(행인·자전거는 뺐다).
// 사진: "경기도 부천시 원미구청 앞 원미동사람들의 거리.jpg" © Narubaru7, CC BY 4.0 (Wikimedia Commons)
import * as THREE from 'three';
import { Rng } from '../core/rng';
import photoUrl from '../assets/wonmi-street.jpg';

/** 사진 속 지평선(이미지 위에서부터의 비율) — 눈높이를 여기에 맞춘다 */
const HORIZON = 0.614;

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

export interface StreetView {
  group: THREE.Group;
  update(dt: number): void;
  setTone(tint: THREE.Color, sat: number): void;
  /** 사진 평면의 z(비·눈 입자를 그 앞에만 두려고) */
  planeZ: number;
}

export function buildStreetView(_rng: Rng, opts: { cx: number; z: number; w: number; eyeY: number; win: { x: number; y: number; z: number } }): StreetView {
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
  };

  const setTone = (tint: THREE.Color, sat: number) => {
    uniforms.uTint.value.copy(tint);
    uniforms.uSat.value = sat;
  };

  return { group, update, setTone, planeZ: opts.z };
}
