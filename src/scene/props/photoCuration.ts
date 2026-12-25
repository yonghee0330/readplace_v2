// 이달의 큐레이션 매대(진열 사진 그대로): 흰 폼보드 뒤판 + 위쪽 피오피, 뒷줄은 세운 책, 앞줄은 눕힌 책,
// 책마다 앞에 소개 카드. 책·카드·피오피는 눌러서 책 소개를 열 수 있게 개별 메시로 만든다.
import * as THREE from 'three';
import { SEASON_SHELVES, shelfBannerUrl, shelfCoverUrl } from '../../curation/seasonShelves';
import { ISLANDS } from '../layout';
import type { CurationHit } from './curationTable';

const BOOK_H = 0.235;
const MAX_W = 0.27;
const BACK_LEAN = 0.2;

/** 소개 카드(흰 종이 + 붉은 제목 줄 + 회색 글줄). 글씨는 읽히지 않는 크기라 무늬로만 그린다 */
function cardTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 84;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fbf8ef';
  g.fillRect(0, 0, 128, 84);
  g.fillStyle = '#c8402f';
  g.fillRect(10, 10, 46, 7);
  g.fillStyle = '#2f7d4f';
  g.fillRect(10, 21, 108, 1.5);
  g.fillStyle = '#8d867a';
  for (let i = 0; i < 4; i++) g.fillRect(10, 29 + i * 8, i === 3 ? 62 : 108, 3);
  g.fillStyle = '#2f7d4f';
  g.fillRect(88, 68, 30, 5);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function bookSize(aspect: number, scale: number): { w: number; h: number } {
  let h = BOOK_H * scale;
  let w = h * aspect;
  if (w > MAX_W * scale) {
    w = MAX_W * scale;
    h = w / aspect;
  }
  return { w, h };
}

/** 한 줄의 책 중심 x들(폭이 서로 달라도 사이 간격이 같게) */
function rowX(widths: number[], avail: number): number[] {
  const sum = widths.reduce((a, b) => a + b, 0);
  const gap = Math.min(0.09, (avail - sum) / Math.max(1, widths.length - 1));
  const total = sum + gap * (widths.length - 1);
  let x = -total / 2;
  return widths.map((w) => {
    const cx = x + w / 2;
    x += w + gap;
    return cx;
  });
}

export function buildPhotoCurations(): { group: THREE.Group; hits: CurationHit[] } | null {
  const tables = ISLANDS.filter((i) => i.shelf && SEASON_SHELVES[i.shelf]);
  if (!tables.length) return null;
  const group = new THREE.Group();
  group.name = 'photo-curations';
  const hits: CurationHit[] = [];
  const loader = new THREE.TextureLoader();
  const load = (url: string) => {
    const t = loader.load(url);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  const pages = new THREE.MeshStandardMaterial({ color: 0xf1ebdd, roughness: 0.95 });
  const board = new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.9 });
  const acrylic = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.15, transparent: true, opacity: 0.35 });
  const cardMat = new THREE.MeshStandardMaterial({ map: cardTexture(), roughness: 0.9 });
  const cardGeo = new THREE.BoxGeometry(0.115, 0.002, 0.075);
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xf3f1ea, roughness: 0.45, metalness: 0.1, side: THREE.DoubleSide });
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff1cf, emissive: 0xffd89a, emissiveIntensity: 1.6, roughness: 0.4 });

  for (const isl of tables) {
    const shelf = SEASON_SHELVES[isl.shelf!];
    const { w, d, h } = isl;
    const root = new THREE.Group();
    root.position.set(isl.x, 0, isl.z);
    root.rotation.y = isl.ry;
    const hit = (mesh: THREE.Mesh, index: number) => hits.push({ mesh, shelf: shelf.id, index });

    // 뒤판(폼보드)과 피오피
    const bw = w - 0.08;
    const bannerW = bw - 0.02;
    const hasBoard = !!shelf.bannerAspect;
    const bannerH = hasBoard ? bannerW / shelf.bannerAspect! : 0;
    const boardH = BOOK_H + 0.09 + bannerH + 0.02;
    const backZ = -d / 2 + 0.035;
    if (hasBoard) {
      const back = new THREE.Mesh(new THREE.BoxGeometry(bw, boardH, 0.012), board);
      back.position.set(0, h + boardH / 2, backZ);
      back.castShadow = true;
      back.receiveShadow = true;
      root.add(back);
      // 옆 날개(폼보드 받침)
      for (const sx of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.012, boardH * 0.7, 0.16), board);
        wing.position.set(sx * (bw / 2 - 0.006), h + boardH * 0.35, backZ + 0.08);
        wing.castShadow = true;
        root.add(wing);
      }
      const banner = new THREE.Mesh(
        new THREE.PlaneGeometry(bannerW, bannerH),
        new THREE.MeshStandardMaterial({ map: load(shelfBannerUrl(shelf.id)), roughness: 0.85 }),
      );
      banner.position.set(0, h + boardH - 0.01 - bannerH / 2, backZ + 0.0068);
      banner.name = `curation-banner-${shelf.id}`;
      root.add(banner);
      hit(banner, 0);

    }

    const backBooks = shelf.books.slice(0, shelf.back);
    const frontBooks = shelf.books.slice(shelf.back);
    const avail = w - 0.2;
    const fit = (list: typeof shelf.books) => {
      const raw = list.map((b) => bookSize(b.aspect, 1).w);
      const need = raw.reduce((a, b) => a + b, 0) + 0.02 * (list.length - 1);
      return Math.min(1, avail / need);
    };

    const place = (list: typeof shelf.books, offset: number, standing: boolean) => {
      const scale = fit(list);
      const sizes = list.map((b) => bookSize(b.aspect, scale));
      const xs = rowX(sizes.map((s) => s.w), avail);
      list.forEach((b, i) => {
        const idx = offset + i;
        const { w: bwid, h: bh } = sizes[i];
        const thick = 0.016 + ((idx * 7) % 5) * 0.003;
        const book = new THREE.Group();
        const block = new THREE.Mesh(new THREE.BoxGeometry(bwid, bh, thick), pages);
        block.position.z = -thick / 2;
        block.castShadow = true;
        block.receiveShadow = true;
        const cover = new THREE.Mesh(
          new THREE.PlaneGeometry(bwid, bh),
          new THREE.MeshStandardMaterial({ map: load(shelfCoverUrl(shelf.id, b.no)), roughness: 0.6 }),
        );
        cover.position.z = 0.0008;
        cover.name = `curation-cover-${shelf.id}-${b.no}`;
        book.add(block, cover);
        const yaw = ((idx * 37) % 7 - 3) * 0.012;
        let cardZ: number;
        if (standing) {
          // 아크릴 받침에 기대 세움
          // 뒤판이 없는 매대(신간)는 주제 팻말 앞쪽에 세운다
          const footZ = hasBoard ? backZ + 0.11 : 0.2;
          book.position.set(xs[i], h + 0.012 + (bh / 2) * Math.cos(BACK_LEAN), footZ - (bh / 2) * Math.sin(BACK_LEAN));
          book.rotation.set(-BACK_LEAN, yaw, 0);
          const stand = new THREE.Mesh(new THREE.BoxGeometry(bwid * 0.55, 0.012, 0.07), acrylic);
          stand.position.set(xs[i], h + 0.006, footZ - 0.015);
          root.add(stand);
          cardZ = footZ + 0.085;
        } else {
          const cz = 0.075;
          book.position.set(xs[i], h + thick + 0.001, cz);
          book.rotation.set(-Math.PI / 2, 0, yaw * 2);
          cardZ = cz + bh / 2 + 0.05;
        }
        root.add(book);
        hit(cover, idx);
        hit(block, idx);
        if (b.intro) {
          const card = new THREE.Mesh(cardGeo, cardMat);
          card.position.set(xs[i] + 0.01, h + 0.0015, Math.min(cardZ, d / 2 - 0.045));
          card.rotation.y = -yaw;
          card.receiveShadow = true;
          root.add(card);
          hit(card, idx);
        }
      });
    };
    place(backBooks, 0, true);
    place(frontBooks, shelf.back, false);
    // 매장 사진의 흰 집게 스탠드(크리스마스 매대 오른쪽 끝에서 매대를 비춘다). 실제 조명은 두지 않고 전구만 밝힌다
    if (shelf.id === 'christmas') {
      const lx = w / 2 - 0.018, lz = -d / 2 + 0.05;
      const postH = boardH + 0.1;
      const part = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, rz = 0) => {
        const m = new THREE.Mesh(g, lampMat);
        m.position.set(x, y, z);
        m.rotation.set(rx, 0, rz);
        m.castShadow = true;
        root.add(m);
        return m;
      };
      part(new THREE.BoxGeometry(0.035, 0.05, 0.05), lx, h + 0.005, lz);
      part(new THREE.CylinderGeometry(0.006, 0.006, postH, 8), lx, h + postH / 2, lz);
      part(new THREE.SphereGeometry(0.011, 10, 8), lx, h + postH, lz);
      // 팔: 안쪽 앞으로 비스듬히
      const ax = -0.2, ay = 0.05, az = 0.12;
      const len = Math.hypot(ax, ay, az);
      const arm = part(new THREE.CylinderGeometry(0.005, 0.005, len, 8), lx + ax / 2, h + postH + ay / 2, lz + az / 2);
      arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(ax, ay, az).normalize());
      part(new THREE.CylinderGeometry(0.018, 0.05, 0.075, 20, 1, true), lx + ax - 0.012, h + postH + ay - 0.03, lz + az + 0.012, 0.35, -0.3);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 10), bulbMat);
      bulb.position.set(lx + ax - 0.02, h + postH + ay - 0.052, lz + az + 0.02);
      root.add(bulb);
    }
    group.add(root);
  }
  return { group, hits };
}
