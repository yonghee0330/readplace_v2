// 벽 액자·시계(허브 전용).
import * as THREE from 'three';
import { Rng } from '../../core/rng';
import { MergeBucket, bevelBox, trs } from '../geom';
import { ROOM, currentSpaceId } from '../layout';

export function buildWallDecor(bucket: MergeBucket, _rng: Rng): void {
  // 글자 없는 뒤벽 간판은 모든 방에서 뺐다(빈 판으로만 보였음).
  if (currentSpaceId() !== 'hub') return;

  const frame = (m: THREE.Matrix4, w: number, h: number, mat: string) => {
    bucket.add('walnut', bevelBox(w + 0.04, h + 0.04, 0.03, 0.004), m);
    bucket.add(mat, bevelBox(w, h, 0.01, 0.002), m.clone().multiply(trs(0, 0, 0.02)));
  };
  // 왼쪽 벽: 강연장 문과 앞 구석 서가 사이. 오른쪽 벽: 소파 위
  frame(trs(ROOM.x0 + 0.02, 1.65, 2.82, 0, Math.PI / 2), 0.46, 0.58, 'painting1');
  frame(trs(ROOM.x1 - 0.02, 1.7, 3.5, 0, -Math.PI / 2), 0.5, 0.62, 'painting2');
  const clockM = trs(ROOM.w * 0.15, 2.15, ROOM.z1 - 0.02, 0, Math.PI);
  bucket.add('walnut', new THREE.CylinderGeometry(0.16, 0.16, 0.04, 24), clockM);
  bucket.add('paper', new THREE.CircleGeometry(0.13, 24), clockM.clone().multiply(trs(0, 0, 0.025)));
}
