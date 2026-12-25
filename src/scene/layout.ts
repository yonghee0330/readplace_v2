// 공간 배치: 중앙 허브 + 포털로 이어지는 네 방.
// x: 왼쪽(-)→오른쪽(+), z: 뒤 창벽(-)→앞 입구(+). 단위 m, 바닥 y=0.
// 빌드·전환 시 applyLayout()으로 활성 공간 상수를 맞춘다.

export type SpaceId = 'hub' | 'seminar' | 'cinema' | 'lecture' | 'solo';

export interface RoomBounds {
  w: number; d: number; h: number;
  x0: number; x1: number; z0: number; z1: number;
}

export interface Opening { cx: number; w: number; y0: number; y1: number; kind: 'window' | 'door' }
export interface Placement { x: number; z: number; ry: number }
export interface Seat {
  id: string; x: number; z: number; ry: number; y: number; approach: 1 | -1;
  /** 좁은 곳의 좌석: 다가가는 지점을 직접 지정(없으면 앞/뒤 0.5m) */
  from?: { x: number; z: number };
}
export interface Collider {
  x0: number; x1: number; z0: number; z1: number; h: number;
  seatable: boolean;
  seats?: string[];
  /** 클릭 시 포스트잇 보드 열기 */
  eventBoard?: boolean;
  /** 클릭 시 물 주기(이스터 에그) */
  plant?: boolean;
  /** 이 화분에서 꺼내는 물뿌리개 스타일 */
  canStyle?: number;
}
export interface PortalDef {
  /** 이 포털이 보내는 곳(허브의 포털은 서브룸, 서브룸은 보통 hub) */
  to: SpaceId;
  x: number; z: number; ry: number;
  label: string;
  /** 클릭/트리거 박스 크기 */
  w: number; d: number;
  /** true면 문짝 없이 문틀만(1인실처럼 등 뒤가 뚫려 보이게) */
  open?: boolean;
}

export interface PartitionWall {
  x: number; z: number; ry: number; len: number; h: number;
  door?: { cx: number; w: number; h: number };
}

/** 계단식 객석 한 윙. 원점은 맨 뒤(높은 단) 중앙, localZ가 무대(앞) 쪽 */
export interface TheaterBlock {
  x: number; z: number; ry: number;
  rows: number; cols: number; rowDepth: number; seatW: number; rise: number; firstY: number;
  /** 오름 계단 쪽. -1=로컬 -x(기본), +1=로컬 +x */
  stairSide?: 1 | -1;
  /** 좌석 id 접두(기본 theater). 윙이 여럿일 때 구분 */
  idPrefix?: string;
}

/** THREE Y회전과 같은 로컬→월드(객석·콜라이더 공통) */
export function theaterWorld(
  originX: number, originZ: number, ry: number, localX: number, localZ: number,
): { x: number; z: number } {
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  return {
    x: originX + localX * c + localZ * s,
    z: originZ - localX * s + localZ * c,
  };
}

export interface SpaceLayout {
  id: SpaceId;
  label: string;
  room: RoomBounds;
  openings: Opening[];
  shelves: (Placement & { w: number; wing: 'A' | 'B' | 'C' | 'mid' })[];
  /** 매대. style 'steel'은 검은 철제 다리 + 원목 상판(실제 매장 가운데 매대). label이 있으면 주제 팻말을 세운다 */
  islands: (Placement & { w: number; d: number; h: number; kind: 'flat' | 'stand'; style?: 'steel'; label?: string; sub?: string; /** 진열 사진대로 꾸민 큐레이션 매대(seasonShelves의 id) */ shelf?: string })[];
  /** 사다리꼴 원목 진열대(표지가 보이게 기대 둔 책). 앞(+로컬 z)이 손님 쪽 */
  racks: Placement[];
  /** 흰 철망 책 수레 */
  carts: Placement[];
  /** 긴 테이블 끝에 붙인 낮은 진열 벤치. w는 길이 */
  tableBench: (Placement & { w: number }) | null;
  partitions: PartitionWall[];
  readingTable: (Placement & { w: number; d: number; h: number }) | null;
  chairs: Placement[];
  storeTable: (Placement & { w: number; d: number; h: number }) | null;
  storeChairs: Placement[];
  seminarTable: (Placement & { w: number; d: number; h: number }) | null;
  seminarChairs: Placement[];
  whiteboard: { x: number; z: number; ry: number; w: number; h: number } | null;
  seminarMonitor: Placement | null;
  soloDesk: (Placement & { w: number; d: number; h: number }) | null;
  soloChair: Placement | null;
  sofa: (Placement & { w: number; d: number }) | null;
  coffeeTable: (Placement & { w: number; d: number; h: number }) | null;
  /** w·d는 사각형 크기. round면 지름 w(또는 min(w,d))인 원형 카페트 */
  rug: { x: number; z: number; w: number; d: number; round?: boolean } | null;
  screen: { x: number; z: number; ry: number; w: number; h: number } | null;
  /** 계단식 객석 윙(여러 개면 ㄱ자 등). localZ가 무대 쪽, 관객은 ry 방향으로 봄 */
  theaters: TheaterBlock[];
  /** @deprecated theaters[0] 사용. 호환용 단일 윙 */
  theater: TheaterBlock | null;
  stage: { x: number; z: number; w: number; d: number; h: number } | null;
  bench: (Placement & { w: number; d: number; h: number }) | null;
  /** 창가 바테이블(높은 테이블) */
  barTable: (Placement & { w: number; d: number; h: number }) | null;
  /** 가오픈 포스트잇 이벤트 보드(허브 창가) */
  eventBoard: { x: number; z: number; ry: number; w: number; h: number } | null;
  counter: (Placement & { w: number; d: number; h: number }) | null;
  /** 큐레이션 매대(허브). 앞(+로컬 z)이 손님 쪽 */
  curation: (Placement & { w: number; d: number; h: number }) | null;
  /** 크리스마스 책 눈사람(소나무 스툴 위). 앞(+로컬 z)이 손님 쪽 */
  snowman: Placement | null;
  /** 마루 단(실제 비북스의 좌식 평상). x·z는 중심, 앞(+z)이 낮은 단. step은 낮은 단의 깊이 */
  deck: { x: number; z: number; w: number; d: number; h: number; step: number } | null;
  /** 큐레이션 매대와 등을 맞댄 칸막이 책장(3×2칸 + 비스듬한 진열 상판). 앞(+로컬 z)이 칸 쪽 */
  cubby: (Placement & { w: number; d: number; h: number }) | null;
  /** 검은 스툴 위 노란 책 상자 */
  crate: Placement | null;
  /** 벽에 건 파란 현수막(밤이 밀려온다) */
  banner: { x: number; z: number; ry: number; w: number; h: number; y: number } | null;
  floorLamps: Placement[];
  pendants: { x: number; z: number; drop: number }[];
  floorPlants: { x: number; z: number; scale: number }[];
  seats: Seat[];
  spawn: { x: number; z: number; ry: number };
  spawns: { x: number; z: number; ry: number }[];
  portals: PortalDef[];
}

export const WAINSCOT_H = 1.0;
export const SHELF = { h: 2.15, d: 0.32, board: 0.02, levels: 5, plinth: 0.08 } as const;

function roomOf(w: number, d: number, h = 2.9): RoomBounds {
  return { w, d, h, x0: -w / 2, x1: w / 2, z0: -d / 2, z1: d / 2 };
}

function chairSeat(id: string, p: Placement, y = 0.46, approach: 1 | -1 = 1): Seat {
  return { id, x: p.x, z: p.z, ry: p.ry, y, approach };
}

/** 계단 좌석: 뒤(벽·localZ≈0)가 높고 앞(무대)이 낮음. 관객은 무대를 봄. 열마다 cols석. */
function theaterSeats(t: TheaterBlock): Seat[] {
  const out: Seat[] = [];
  const { x, z, ry, rows, cols, rowDepth, seatW, rise, firstY } = t;
  const prefix = t.idPrefix ?? 'theater';
  for (let i = 0; i < rows; i++) {
    // i=0 맨 뒤(높음), i=rows-1 맨 앞(낮음)
    const localZ = i * rowDepth + rowDepth * 0.45;
    const y = firstY + (rows - 1 - i) * rise + 0.07;
    for (let col = 0; col < cols; col++) {
      const localX = (col - (cols - 1) / 2) * seatW;
      const w = theaterWorld(x, z, ry, localX, localZ);
      out.push({
        id: `${prefix}-${i + 1}-${col + 1}`,
        x: w.x, z: w.z, ry, y, approach: 1,
      });
    }
  }
  return out;
}

function emptyBase(id: SpaceId, label: string, room: RoomBounds): Omit<SpaceLayout,
  'openings' | 'shelves' | 'islands' | 'racks' | 'carts' | 'seats' | 'spawn' | 'spawns' | 'portals' | 'pendants' | 'floorLamps' | 'floorPlants' | 'chairs'
> {
  return {
    id, label, room,
    partitions: [],
    readingTable: null, storeTable: null, storeChairs: [],
    seminarTable: null, seminarChairs: [], whiteboard: null, seminarMonitor: null,
    soloDesk: null, soloChair: null,
    sofa: null, coffeeTable: null, rug: null, screen: null,
    theaters: [], theater: null, stage: null, bench: null, barTable: null, tableBench: null, eventBoard: null, counter: null, curation: null, snowman: null, deck: null, cubby: null, crate: null, banner: null,
  };
}

/** 메인 홀 — 실제 비북스를 넓게 옮긴 한 공간(마루 단·모임 테이블 두 곳·큐레이션 매대·창가 바·라운지) */
function makeHub(): SpaceLayout {
  // 실제 비북스(부천 원미동 지하) 배치를 넓혀 옮김(2026-12 홈페이지 공간 사진 기준):
  //  · 입구(+z)에서 들어서면 가운데에 큐레이션 매대들이 섬처럼 흩어져 있다
  //  · 왼쪽 안쪽 구석: 벽 서가 아래 긴 좌식 마루 단, 그 옆 벽에 파란 현수막
  //  · 왼쪽·오른쪽 벽 서가 앞: 8인 원목 모임 테이블 한 곳씩(오른쪽 테이블 끝에는 낮은 진열 벤치)
  //  · 뒤벽 오른쪽: 창가 바 테이블, 앞쪽 오른쪽: 소파 라운지, 앞쪽 왼쪽: 카운터
  const room = roomOf(14, 10);
  const { x0, x1, z0, z1 } = room;
  const sideX = x1 - 0.22; // 측벽 서가 중심
  const backZ = z0 + 0.16;
  const frontZ = z1 - 0.22;
  const tableW = 2.45;
  const tableD = 1.12;
  const seatOff = 0.5;
  const along = 0.78;
  const sixChairs = (tx: number, tz: number): Placement[] => [
    { x: tx - along, z: tz - (tableD / 2 + seatOff), ry: 0 },
    { x: tx, z: tz - (tableD / 2 + seatOff), ry: 0 },
    { x: tx + along, z: tz - (tableD / 2 + seatOff), ry: 0 },
    { x: tx - along, z: tz + tableD / 2 + seatOff, ry: Math.PI },
    { x: tx, z: tz + tableD / 2 + seatOff, ry: Math.PI },
    { x: tx + along, z: tz + tableD / 2 + seatOff, ry: Math.PI },
  ];
  // 오른쪽 모임 테이블(서가 한가운데 열린 자리). 왼쪽 끝은 진열 벤치, 오른쪽 끝은 벽 서가
  const table = { x: 4.4, z: -0.6 };
  const chairs = sixChairs(table.x, table.z);
  // 왼쪽 모임 테이블
  const table2 = { x: -4.5, z: -0.7 };
  const storeChairs = sixChairs(table2.x, table2.z);
  const sofa = { x: 6.42, z: 3.5, ry: -Math.PI / 2, w: 1.85, d: 0.85 };
  // 들어서면 가운데 왼쪽 큐레이션 섬이 먼저 보이게 살짝 왼쪽을 봄
  const spawn = { x: 0.2, z: 4.0, ry: Math.PI + 0.3 };
  // 마루 단: 뒤벽 서가 앞, 왼쪽 벽 서가 옆으로 길게
  const deckL = x0 + 0.38;
  const deckR = -2.1;
  const deckD = 1.5;
  const deck = { x: (deckL + deckR) / 2, z: backZ + 0.16 + deckD / 2, w: deckR - deckL, d: deckD, h: 0.42, step: 0.5 };
  const deckFront = deck.z + deck.d / 2;
  const deckSeatZ = deck.z - deck.d / 2 + (deck.d - deck.step) * 0.55;
  const deckSeat = (id: string, x: number, low = false): Seat => ({
    id, x, z: low ? deckFront - deck.step * 0.5 : deckSeatZ, ry: 0,
    y: low ? deck.h / 2 + 0.06 : deck.h + 0.1, approach: 1, from: { x, z: deckFront + 0.4 },
  });
  const barX = 2.8;
  const barSeats = [-1.8, -0.9, 0, 0.9, 1.8].map((dx, i): Seat => ({ id: `bar-${i + 1}`, x: barX + dx, z: z0 + 0.8, ry: Math.PI, y: 0.72, approach: 1 }));
  const counter = { x: -2.55, z: z1 - 0.95, ry: 0.15, w: 1.35, d: 0.52, h: 0.98 };
  // 측벽에 붙인 문. 세미나실은 모임 때(입장 코드), 강연장은 행사 때만 열린다
  const doorX = x1 - 0.18;
  const portals: PortalDef[] = [
    { to: 'seminar', x: doorX, z: -2.6, ry: -Math.PI / 2, label: '세미나실', w: 0.82, d: 0.2 },
    { to: 'lecture', x: -doorX, z: 1.7, ry: Math.PI / 2, label: '계단식 강연장', w: 0.82, d: 0.2 },
  ];
  return {
    ...emptyBase('hub', '서점 중앙', room),
    openings: [
      { cx: 1.5, w: 1.8, y0: 1.0, y1: 2.5, kind: 'window' },
      { cx: 4.2, w: 1.8, y0: 1.0, y1: 2.5, kind: 'window' },
      // 앞벽 출입문(로컬 x는 앞벽에서도 월드 x)
      { cx: 0, w: 1.05, y0: 0, y1: 2.2, kind: 'door' },
    ],
    shelves: [
      // 왼쪽 벽: 마루 단 옆 → (현수막) → 모임 테이블 뒤 → (강연장 문) → 앞 구석
      { x: -sideX, z: -4.0, ry: Math.PI / 2, w: 1.9, wing: 'A' },
      { x: -sideX, z: -0.7, ry: Math.PI / 2, w: 2.4, wing: 'A' },
      { x: -sideX, z: 4.0, ry: Math.PI / 2, w: 1.4, wing: 'A' },
      // 뒤벽: 마루 단을 감싸는 서가
      { x: -5.85, z: backZ, ry: 0, w: 1.5, wing: 'A' },
      { x: -4.3, z: backZ, ry: 0, w: 1.5, wing: 'A' },
      { x: -2.8, z: backZ, ry: 0, w: 1.45, wing: 'A' },
      // 오른쪽 벽: 뒤 구석 → (세미나실 문) → 모임 테이블 뒤 두 칸 → (소파)
      { x: sideX, z: -4.1, ry: -Math.PI / 2, w: 1.5, wing: 'C' },
      { x: sideX, z: -0.9, ry: -Math.PI / 2, w: 2.3, wing: 'C' },
      { x: sideX, z: 1.2, ry: -Math.PI / 2, w: 1.7, wing: 'C' },
      // 앞벽: 카운터 뒤 왼쪽, 출입문 오른쪽
      { x: -5.65, z: frontZ, ry: Math.PI, w: 1.9, wing: 'A' },
      { x: -3.55, z: frontZ, ry: Math.PI, w: 2.2, wing: 'A' },
      { x: 3.3, z: frontZ, ry: Math.PI, w: 1.9, wing: 'C' },
      { x: 5.1, z: frontZ, ry: Math.PI, w: 1.5, wing: 'C' },
    ],
    // 이달의 큐레이션 매대(주제는 비북스 홈페이지 "이달의 큐레이션" 기준)
    islands: [
      { x: 1.9, z: 1.9, ry: -0.2, w: 1.5, d: 0.76, h: 0.78, kind: 'flat', style: 'steel', shelf: 'christmas' },
      { x: 0.9, z: -1.4, ry: 0.08, w: 1.6, d: 0.8, h: 0.8, kind: 'flat', label: '새해', sub: '새 달력 옆에 둘 책' },
      { x: -1.6, z: -0.6, ry: -0.15, w: 1.5, d: 0.76, h: 0.78, kind: 'flat', style: 'steel', shelf: 'yearend' },
      { x: -4.75, z: 2.6, ry: 0.1, w: 1.5, d: 0.8, h: 0.8, kind: 'flat', label: '새로 들어온 책', sub: '이번 주 서가에 꽂힌 책', shelf: 'newbooks' },
    ],
    racks: [
      { x: 2.6, z: -2.7, ry: 0.35 },
      { x: -1.55, z: -2.55, ry: -0.4 },
      { x: 1.45, z: 4.5, ry: Math.PI },
    ],
    carts: [{ x: 2.9, z: 3.45, ry: 0.4 }],
    readingTable: { x: table.x, z: table.z, ry: 0, w: tableW, d: tableD, h: 0.74 },
    tableBench: { x: table.x - tableW / 2 - 0.34, z: table.z, ry: -Math.PI / 2, w: 1.02 },
    storeTable: { x: table2.x, z: table2.z, ry: 0, w: tableW, d: tableD, h: 0.74 },
    storeChairs,
    // 들어오면 먼저 마주하는 큐레이션 매대(0.1평 문학상 후보작). 앞면이 입구(+z)를 봄
    curation: { x: -0.55, z: 2.2, ry: 0.1, w: 1.85, d: 0.8, h: 0.82 },
    // 매대와 등을 맞댄 칸막이 책장(칸은 창가 쪽을 봄)
    cubby: { x: -0.6, z: 1.44, ry: Math.PI + 0.1, w: 1.35, d: 0.42, h: 0.92 },
    crate: { x: -1.78, z: 1.92, ry: 0.35 },
    deck,
    // 마루 단 옆 왼쪽 벽: 파란 현수막
    banner: { x: x0 + 0.03, z: -2.5, ry: Math.PI / 2, w: 0.86, h: 1.9, y: 1.52 },
    chairs,
    barTable: { x: barX, z: z0 + 0.45, ry: 0, w: 4.6, d: 0.42, h: 1.05 },
    // 창 왼쪽 벽 — 포스트잇 코르크 보드
    eventBoard: { x: -0.55, z: z0 + 0.08, ry: 0, w: 1.55, h: 1.4 },
    counter,
    // 창가 바 오른쪽 구석: 크리스마스 책 눈사람(스툴 뒤가 벽에 붙음)
    snowman: { x: 5.9, z: z0 + 0.2, ry: -0.1 },
    sofa,
    coffeeTable: { x: sofa.x - 1.2, z: sofa.z, ry: Math.PI / 2, w: 0.75, d: 0.42, h: 0.4 },
    rug: { x: sofa.x - 0.75, z: sofa.z, w: 2.2, d: 2.2 },
    floorLamps: [{ x: 6.45, z: 4.62, ry: 0 }, { x: -6.4, z: 0.86, ry: 0 }],
    pendants: [
      { x: table.x, z: table.z, drop: 0.95 },
      { x: table2.x, z: table2.z, drop: 0.95 },
      { x: sofa.x - 0.75, z: sofa.z, drop: 1.0 },
      { x: 0.2, z: 0.6, drop: 0.85 },
    ],
    floorPlants: [
      { x: 0.62, z: 1.92, scale: 0.8 },
      { x: 6.45, z: 2.3, scale: 0.9 },
      { x: -6.45, z: 2.85, scale: 0.85 },
      { x: 2.78, z: 0.32, scale: 0.75 },
    ],
    seats: [
      ...chairs.map((p, i) => chairSeat(`chair-${i + 1}`, p, 0.46, Math.abs(p.ry) < 0.1 ? 1 : -1)),
      ...storeChairs.map((p, i) => chairSeat(`store-${i + 1}`, p, 0.46, Math.abs(p.ry) < 0.1 ? 1 : -1)),
      { id: 'sofa-1', x: sofa.x - 0.08, z: sofa.z - 0.48, ry: sofa.ry, y: 0.44, approach: 1 },
      { id: 'sofa-2', x: sofa.x - 0.08, z: sofa.z, ry: sofa.ry, y: 0.44, approach: 1 },
      { id: 'sofa-3', x: sofa.x - 0.08, z: sofa.z + 0.48, ry: sofa.ry, y: 0.44, approach: 1 },
      ...barSeats,
      // 마루 단: 윗단 좌식 의자 넷 + 아랫단 방석 둘. 단 앞에서 올라앉는다
      deckSeat('deck-1', -5.75),
      deckSeat('deck-2', -4.75),
      deckSeat('deck-3', -3.6),
      deckSeat('deck-4', -2.75),
      deckSeat('deck-5', -4.2, true),
      deckSeat('deck-6', -3.15, true),
      // 카운터 손님 쪽(방 안, -z) 높은 바 스툴 — 카운터를 바라보고 앉는다
      { id: 'counter-1', x: counter.x - 0.38, z: counter.z - 0.51, ry: 0.15, y: 0.72, approach: -1 },
      // 카운터 안쪽(매니저 자리): 뒤 서가 오른쪽 빈 곳, 카운터를 바라보고 앉는다. 오른쪽(+x)에서 들어간다.
      { id: 'counter-2', x: counter.x + 0.45, z: counter.z + 0.55, ry: Math.PI + 0.15, y: 0.72, approach: 1, from: { x: counter.x + 1.05, z: counter.z + 0.5 } },
    ],
    spawn,
    spawns: [
      spawn,
      { x: 0.8, z: 3.7, ry: Math.PI },
      { x: -0.6, z: 3.6, ry: Math.PI },
      { x: 3.6, z: 2.3, ry: -2.2 },
      { x: -2.6, z: 2.4, ry: 2.2 },
      { x: 0.0, z: 3.3, ry: Math.PI },
      { x: 1.1, z: 3.2, ry: -1.2 },
      { x: -2.8, z: 1.0, ry: 1.2 },
    ],
    portals,
  };
}

function makeSeminar(): SpaceLayout {
  const room = roomOf(6.5, 5.5);
  const table = { x: 0, z: -0.15, ry: 0, w: 2.4, d: 0.95, h: 0.74 };
  // 의자는 테이블을 바라봄(+z 로컬). 뒤쪽(z 작은 쪽) ry=0, 앞쪽 ry=π.
  const chairs: Placement[] = [
    { x: -0.75, z: -0.75, ry: 0 },
    { x: 0, z: -0.75, ry: 0 },
    { x: 0.75, z: -0.75, ry: 0 },
    { x: -0.75, z: 0.45, ry: Math.PI },
    { x: 0, z: 0.45, ry: Math.PI },
    { x: 0.75, z: 0.45, ry: Math.PI },
    { x: -1.25, z: -0.15, ry: Math.PI / 2 },
    { x: 1.25, z: -0.15, ry: -Math.PI / 2 },
  ];
  const spawn = { x: 0, z: 2.0, ry: Math.PI };
  return {
    ...emptyBase('seminar', '세미나실', room),
    openings: [{ cx: 0, w: 0.95, y0: 0, y1: 2.15, kind: 'door' }],
    shelves: [
      { x: -3.0, z: -1.4, ry: Math.PI / 2, w: 1.2, wing: 'A' },
      { x: 3.0, z: -1.4, ry: -Math.PI / 2, w: 1.2, wing: 'C' },
    ],
    islands: [],
    racks: [],
    carts: [],
    chairs: [],
    seminarTable: table,
    seminarChairs: chairs,
    // 문 맞은편(+z) 벽을 넓게 채움. 문 쪽 벽은 비움. 스탠드 TV 없음.
    whiteboard: { x: 0, z: 2.58, ry: Math.PI, w: 5.9, h: 1.65 },
    seminarMonitor: null,
    floorLamps: [],
    pendants: [{ x: 0, z: -0.15, drop: 1.0 }],
    floorPlants: [{ x: -2.6, z: 2.1, scale: 0.9 }],
    seats: chairs.map((p, i) => chairSeat(`seminar-${i + 1}`, p, 0.48)),
    spawn,
    spawns: [spawn, { x: -0.7, z: 1.7, ry: Math.PI }, { x: 0.7, z: 1.7, ry: Math.PI }],
    // 출입문은 뒤벽(창·문 개구) — 포털도 같은 쪽
    portals: [{ to: 'hub', x: 0, z: -2.45, ry: Math.PI, label: '서점 중앙', w: 0.88, d: 0.22 }],
  };
}

function makeCinema(): SpaceLayout {
  const room = roomOf(6, 5);
  // 소파(+z 방향) ↔ 맞은편 스크린. 문은 -z.
  const sofa = { x: 0, z: -0.85, ry: 0, w: 2.15, d: 0.9 };
  const spawn = { x: 1.8, z: -1.5, ry: -0.4 };
  return {
    ...emptyBase('cinema', '영화감상실', room),
    openings: [{ cx: 0, w: 0.95, y0: 0, y1: 2.15, kind: 'door' }],
    shelves: [
      { x: -2.75, z: -0.3, ry: Math.PI / 2, w: 1.0, wing: 'A' },
      { x: 2.75, z: -0.3, ry: -Math.PI / 2, w: 1.0, wing: 'C' },
    ],
    islands: [],
    racks: [],
    carts: [],
    chairs: [],
    sofa,
    coffeeTable: { x: 0, z: 0.35, ry: 0, w: 1.0, d: 0.5, h: 0.38 },
    rug: { x: 0, z: -0.15, w: 2.6, d: 2.4 },
    // 스크린 면(+로컬 x)이 방 안(-z)을 향함
    screen: { x: 0, z: 2.28, ry: Math.PI / 2, w: 2.6, h: 1.45 },
    floorLamps: [{ x: -1.55, z: -1.35, ry: 0.3 }, { x: 1.55, z: -1.35, ry: -0.3 }],
    pendants: [],
    floorPlants: [{ x: -2.4, z: 1.6, scale: 0.8 }],
    seats: [
      { id: 'sofa-1', x: sofa.x - 0.58, z: sofa.z + 0.1, ry: sofa.ry, y: 0.44, approach: 1 },
      { id: 'sofa-2', x: sofa.x, z: sofa.z + 0.1, ry: sofa.ry, y: 0.44, approach: 1 },
      { id: 'sofa-3', x: sofa.x + 0.58, z: sofa.z + 0.1, ry: sofa.ry, y: 0.44, approach: 1 },
    ],
    spawn,
    spawns: [spawn, { x: -1.6, z: -1.4, ry: 0.5 }],
    portals: [{ to: 'hub', x: 0, z: -2.2, ry: Math.PI, label: '서점 중앙', w: 0.88, d: 0.22 }],
  };
}

function makeLecture(): SpaceLayout {
  const room = roomOf(7, 6);
  // ㄱ자 객석: (+z) 윙 + (-x) 윙이 북서쪽 코너에서 만남. 열린 바닥(+x,-z)에 원형 카페트.
  const north: TheaterBlock = {
    x: 0.25, z: 2.32, ry: Math.PI,
    rows: 4, cols: 5, rowDepth: 0.6, seatW: 0.5, rise: 0.2, firstY: 0.11,
    stairSide: -1, idPrefix: 'th-n',
  };
  const west: TheaterBlock = {
    x: -3.05, z: -0.8, ry: Math.PI / 2,
    rows: 3, cols: 4, rowDepth: 0.6, seatW: 0.5, rise: 0.2, firstY: 0.11,
    stairSide: 1, idPrefix: 'th-w',
  };
  const theaters = [north, west];
  // 강사·연주자: 열린 바닥 중간(문·객석 사이) 원형 카페트 + 작은 1인 윙백
  const rug = { x: 0.35, z: -1.3, w: 1.5, d: 1.5, round: true };
  // 객석(북·서)이 만나는 모서리를 바라봄
  const performerRy = Math.atan2(-0.9 - rug.x, 0.2 - rug.z);
  const spawn = { x: 2.2, z: -1.95, ry: -1.8 };
  const seats = [
    ...theaters.flatMap(theaterSeats),
    { id: 'stage-1', x: rug.x, z: rug.z, ry: performerRy, y: 0.33, approach: 1 as const },
  ];
  return {
    ...emptyBase('lecture', '계단식 강연장', room),
    openings: [{ cx: 2.5, w: 0.95, y0: 0, y1: 2.15, kind: 'door' }],
    shelves: [
      // 둘레 서가(문 개구만 비움)
      { x: -1.85, z: 2.82, ry: Math.PI, w: 2.5, wing: 'A' },
      { x: 1.35, z: 2.82, ry: Math.PI, w: 2.4, wing: 'B' },
      { x: -3.28, z: 1.35, ry: Math.PI / 2, w: 2.15, wing: 'A' },
      { x: -3.28, z: -1.15, ry: Math.PI / 2, w: 2.15, wing: 'A' },
      { x: 3.28, z: 1.25, ry: -Math.PI / 2, w: 2.1, wing: 'C' },
      { x: 3.28, z: -0.85, ry: -Math.PI / 2, w: 1.9, wing: 'C' },
      { x: -1.55, z: -2.82, ry: 0, w: 2.7, wing: 'A' },
      { x: 0.55, z: -2.82, ry: 0, w: 1.25, wing: 'B' },
    ],
    islands: [],
    racks: [],
    carts: [],
    chairs: [],
    theaters,
    theater: north,
    stage: null,
    rug,
    floorLamps: [{ x: 2.55, z: 1.95, ry: -0.5 }],
    pendants: [{ x: rug.x, z: rug.z, drop: 1.0 }],
    floorPlants: [{ x: 2.75, z: 2.35, scale: 0.8 }],
    seats,
    spawn,
    spawns: [spawn, { x: 2.55, z: -1.55, ry: -1.8 }, { x: 1.55, z: -2.15, ry: -0.4 }],
    portals: [{ to: 'hub', x: 2.5, z: -2.7, ry: Math.PI, label: '서점 중앙', w: 0.88, d: 0.22 }],
  };
}

function makeSolo(): SpaceLayout {
  // 아주 좁은 1인 노크: 책상 폭 정도, 문 앞 한 발짝만
  const room = roomOf(2.2, 2.75, 2.6);
  // 문(-z) 맞은편(+z)에 벽면 붙박이 책상. 의자는 책상을 봄(ry=0).
  const desk = { x: 0, z: 1.02, ry: 0, w: 2.05, d: 0.46, h: 0.72 };
  const chair = { x: 0, z: 0.32, ry: 0 };
  const spawn = { x: 0, z: -0.75, ry: 0 };
  return {
    ...emptyBase('solo', '1인 작업실', room),
    openings: [{ cx: 0, w: 0.82, y0: 0, y1: 2.05, kind: 'door' }],
    shelves: [],
    islands: [],
    racks: [],
    carts: [],
    chairs: [],
    soloDesk: desk,
    soloChair: chair,
    rug: { x: 0, z: 0.35, w: 1.35, d: 1.15 },
    floorLamps: [],
    pendants: [],
    floorPlants: [],
    seats: [chairSeat('solo-1', chair, 0.42, -1)],
    spawn,
    spawns: [spawn],
    // 문 안쪽으로 들여 내비·근접 탐지가 막히지 않게. open: 문짝 없이 등 뒤가 보임
    portals: [{ to: 'hub', x: 0, z: -0.95, ry: Math.PI, label: '서점 중앙', w: 0.72, d: 0.2, open: true }],
  };
}

export const SPACE_LAYOUTS: Record<SpaceId, SpaceLayout> = {
  hub: makeHub(),
  seminar: makeSeminar(),
  cinema: makeCinema(),
  lecture: makeLecture(),
  solo: makeSolo(),
};

/** 실제로 만들어 쓰는 공간. 영화감상실·1인 작업실은 2026-12 정리로 뺐다(배치 정의만 남김) */
export const SPACE_ORDER: SpaceId[] = ['hub', 'seminar', 'lecture'];

/** 들어가는 방법. open: 누구나 / code: 모임이 열렸을 때 입장 코드로 / event: 행사가 있을 때만 */
export type SpaceAccess = 'open' | 'code' | 'event';
export const SPACE_ACCESS: Record<SpaceId, SpaceAccess> = {
  hub: 'open',
  seminar: 'code',
  lecture: 'event',
  cinema: 'event',
  solo: 'event',
};
/** 문이 닫혀 있을 때 보여 줄 안내 */
export const SPACE_CLOSED_NOTE: Record<SpaceAccess, string> = {
  open: '',
  code: '온라인 모임이 열릴 때 입장 코드로 들어올 수 있어요.',
  event: '강연·공연 같은 행사가 있을 때 열려요.',
};

// ---------- 활성 레이아웃(빌드·내비·클릭이 읽음) ----------
let activeId: SpaceId = 'hub';

/** 활성 공간 id */
export function currentSpaceId(): SpaceId {
  return activeId;
}

export function currentSpace(): SpaceLayout {
  return SPACE_LAYOUTS[activeId];
}

/** 공간별 최대 인원. 차면 들어올 수 없다. */
export const SPACE_CAPACITY: Record<SpaceId, number> = {
  hub: 20,
  seminar: 8,
  cinema: 8,
  lecture: 40,
  solo: 1,
};

export function spaceCapacity(id: SpaceId = activeId): number {
  return SPACE_CAPACITY[id];
}

export function spaceLabel(id: SpaceId = activeId): string {
  return SPACE_LAYOUTS[id].label;
}

/** 활성 레이아웃 필드를 모듈 export 상수의 내용에 반영 */
export function applyLayout(id: SpaceId): SpaceLayout {
  activeId = id;
  const L = SPACE_LAYOUTS[id];
  Object.assign(ROOM, L.room);
  BACK_OPENINGS.splice(0, BACK_OPENINGS.length, ...L.openings);
  SHELVES.splice(0, SHELVES.length, ...L.shelves);
  ISLANDS.splice(0, ISLANDS.length, ...L.islands);
  RACKS.splice(0, RACKS.length, ...L.racks);
  CARTS.splice(0, CARTS.length, ...L.carts);
  PARTITIONS.splice(0, PARTITIONS.length, ...L.partitions);
  CHAIRS.splice(0, CHAIRS.length, ...L.chairs);
  STORE_CHAIRS.splice(0, STORE_CHAIRS.length, ...(L.storeChairs ?? []));
  SEMINAR_CHAIRS.splice(0, SEMINAR_CHAIRS.length, ...(L.seminarChairs ?? []));
  FLOOR_LAMPS.splice(0, FLOOR_LAMPS.length, ...L.floorLamps);
  PENDANTS.splice(0, PENDANTS.length, ...L.pendants);
  FLOOR_PLANTS.splice(0, FLOOR_PLANTS.length, ...L.floorPlants);
  SEATS.splice(0, SEATS.length, ...L.seats);
  SPAWNS.splice(0, SPAWNS.length, ...L.spawns);
  Object.assign(SPAWN, L.spawn);

  assignOrClear(READING_TABLE, L.readingTable);
  assignOrClear(STORE_TABLE, L.storeTable);
  assignOrClear(SEMINAR_TABLE, L.seminarTable);
  assignOrClear(WHITEBOARD, L.whiteboard);
  assignOrClear(SEMINAR_MONITOR, L.seminarMonitor);
  assignOrClear(SOLO_DESK, L.soloDesk);
  assignOrClear(SOLO_CHAIR, L.soloChair);
  assignOrClear(SOFA, L.sofa);
  assignOrClear(COFFEE_TABLE, L.coffeeTable);
  assignOrClear(RUG, L.rug);
  assignOrClear(SCREEN, L.screen);
  const theaterList = L.theaters?.length ? L.theaters : (L.theater ? [L.theater] : []);
  THEATERS.splice(0, THEATERS.length, ...theaterList);
  assignOrClear(THEATER, theaterList[0] ?? null);
  assignOrClear(STAGE, L.stage);
  assignOrClear(BENCH, L.bench);
  assignOrClear(BAR_TABLE, L.barTable);
  assignOrClear(TABLE_BENCH, L.tableBench);
  assignOrClear(EVENT_BOARD, L.eventBoard);
  assignOrClear(COUNTER, L.counter);
  assignOrClear(CURATION, L.curation);
  assignOrClear(SNOWMAN, L.snowman);
  assignOrClear(DECK, L.deck);
  assignOrClear(CUBBY, L.cubby);
  assignOrClear(CRATE, L.crate);
  assignOrClear(BANNER, L.banner);
  PORTALS.splice(0, PORTALS.length, ...L.portals);
  return L;
}

function assignOrClear<T extends object>(target: T, src: Partial<T> | null | undefined): void {
  if (!src) {
    for (const k of Object.keys(target) as (keyof T)[]) delete (target as Record<string, unknown>)[k as string];
    (target as { _empty?: boolean })._empty = true;
    return;
  }
  delete (target as { _empty?: boolean })._empty;
  // 이전 공간에만 있던 옵션(round 등)이 남지 않게 지움
  for (const k of Object.keys(target) as string[]) {
    if (!(k in src)) delete (target as Record<string, unknown>)[k];
  }
  Object.assign(target, src);
}

/** 활성 레이아웃에 해당 가구가 있는지(비어 표시면 false). */
export function isPresent(obj: object | null | undefined): boolean {
  if (!obj) return false;
  const o = obj as { _empty?: boolean; w?: number; rows?: number };
  if (o._empty) return false;
  if (typeof o.w === 'number' && o.w < 0.05) return false;
  if (typeof o.rows === 'number' && o.rows < 1) return false;
  return true;
}

// 허브로 초기화한 mutable export (기존 import 호환)
const HUB = SPACE_LAYOUTS.hub;
export const ROOM: RoomBounds = { ...HUB.room };
export const BACK_OPENINGS: Opening[] = [...HUB.openings];
export const SHELVES = [...HUB.shelves];
export const ISLANDS = [...HUB.islands];
export const RACKS: Placement[] = [...HUB.racks];
export const CARTS: Placement[] = [...HUB.carts];
export const TABLE_BENCH: Placement & { w: number } = { ...(HUB.tableBench!) };
export const PARTITIONS: PartitionWall[] = [...HUB.partitions];
export const ISLAND = ISLANDS[0];
export const READING_TABLE: Placement & { w: number; d: number; h: number } = { ...(HUB.readingTable!) };
export const CHAIRS: Placement[] = [...HUB.chairs];
export const STORE_TABLE: Placement & { w: number; d: number; h: number } = { ...(HUB.storeTable!) };
export const STORE_CHAIRS: Placement[] = [...HUB.storeChairs];
export const SEMINAR_TABLE: Placement & { w: number; d: number; h: number } = { x: 0, z: 0, ry: 0, w: 0, d: 0, h: 0, _empty: true } as never;
export const SEMINAR_CHAIRS: Placement[] = [];
export const WHITEBOARD: { x: number; z: number; ry: number; w: number; h: number } = { x: 0, z: 0, ry: 0, w: 0, h: 0, _empty: true } as never;
export const SEMINAR_MONITOR: Placement = { x: 0, z: 0, ry: 0, _empty: true } as never;
export const SOLO_DESK: Placement & { w: number; d: number; h: number } = { x: 0, z: 0, ry: 0, w: 0, d: 0, h: 0, _empty: true } as never;
export const SOLO_CHAIR: Placement = { x: 0, z: 0, ry: 0, _empty: true } as never;
export const SOFA: Placement & { w: number; d: number } = { ...(HUB.sofa!) };
export const COFFEE_TABLE: Placement & { w: number; d: number; h: number } = { ...(HUB.coffeeTable!) };
export const RUG = { ...HUB.rug! };
export const SCREEN: { x: number; z: number; ry: number; w: number; h: number } = { x: 0, z: 0, ry: 0, w: 0, h: 0, _empty: true } as never;
export const THEATERS: TheaterBlock[] = [];
export const THEATER: TheaterBlock = {
  x: 0, z: 0, ry: 0, rows: 0, cols: 0, rowDepth: 0, seatW: 0, rise: 0, firstY: 0, _empty: true,
} as never;
export const STAGE: { x: number; z: number; w: number; d: number; h: number } = { x: 0, z: 0, w: 0, d: 0, h: 0, _empty: true } as never;
export const BENCH: Placement & { w: number; d: number; h: number } = { x: 0, z: 0, ry: 0, w: 0, d: 0, h: 0, _empty: true } as never;
export const BAR_TABLE: Placement & { w: number; d: number; h: number } = { ...(HUB.barTable!) };
export const EVENT_BOARD: { x: number; z: number; ry: number; w: number; h: number } = {
  ...(HUB.eventBoard!),
};
export const COUNTER: Placement & { w: number; d: number; h: number } = { ...(HUB.counter!) };
export const CURATION: Placement & { w: number; d: number; h: number } = { ...(HUB.curation!) };
export const SNOWMAN: Placement = { ...(HUB.snowman!) };
export const DECK: { x: number; z: number; w: number; d: number; h: number; step: number } = { ...(HUB.deck!) };
export const CUBBY: Placement & { w: number; d: number; h: number } = { ...(HUB.cubby!) };
export const CRATE: Placement = { ...(HUB.crate!) };
export const BANNER: { x: number; z: number; ry: number; w: number; h: number; y: number } = { ...(HUB.banner!) };
export const FLOOR_LAMPS: Placement[] = [...HUB.floorLamps];
export const PENDANTS: { x: number; z: number; drop: number }[] = [...HUB.pendants];
export const FLOOR_PLANTS: { x: number; z: number; scale: number }[] = [...HUB.floorPlants];
export const SEATS: Seat[] = [...HUB.seats];
export const SPAWN = { ...HUB.spawn };
export const SPAWNS: { x: number; z: number; ry: number }[] = [...HUB.spawns];
export const PORTALS: PortalDef[] = [...HUB.portals];

applyLayout('hub');

export function seatApproach(s: Seat, dist = 0.5): { x: number; z: number } {
  if (s.from) return s.from;
  return { x: s.x + Math.sin(s.ry) * dist * s.approach, z: s.z + Math.cos(s.ry) * dist * s.approach };
}

export function colliders(): Collider[] {
  const list: Collider[] = [];
  const rect = (
    cx: number, cz: number, w: number, d: number, ry: number, h: number,
    seats?: string[],
    flags?: { eventBoard?: boolean; plant?: boolean; canStyle?: number },
  ) => {
    if (w <= 0.01 || d <= 0.01) return;
    const rot = Math.abs(Math.sin(ry)) > 0.5;
    const hw = (rot ? d : w) / 2, hd = (rot ? w : d) / 2;
    list.push({
      x0: cx - hw, x1: cx + hw, z0: cz - hd, z1: cz + hd, h,
      seatable: !!seats, seats,
      eventBoard: flags?.eventBoard,
      plant: flags?.plant,
      canStyle: flags?.canStyle,
    });
  };
  for (const s of SHELVES) rect(s.x, s.z, s.w, SHELF.d, s.ry, SHELF.h);
  for (const p of PARTITIONS) {
    const thick = 0.12;
    if (!p.door) {
      rect(p.x, p.z, p.len, thick, p.ry, p.h);
      continue;
    }
    const cos = Math.cos(p.ry), sin = Math.sin(p.ry);
    const left = -p.len / 2, right = p.len / 2;
    const d0 = p.door.cx - p.door.w / 2, d1 = p.door.cx + p.door.w / 2;
    const seg = (a: number, b: number) => {
      const len = b - a;
      if (len < 0.08) return;
      const mid = (a + b) / 2;
      rect(p.x + mid * cos, p.z + mid * sin, len, thick, p.ry, p.h);
    };
    seg(left, d0);
    seg(d1, right);
  }
  for (const isl of ISLANDS) {
    // 살짝 돌려 둔 매대: 회전한 네 모서리를 감싸는 상자로 막는다
    const c = Math.abs(Math.cos(isl.ry)), sn = Math.abs(Math.sin(isl.ry));
    rect(isl.x, isl.z, isl.w * c + isl.d * sn, isl.w * sn + isl.d * c, 0, isl.h + 0.3);
  }
  for (const k of RACKS) rect(k.x, k.z, 0.72, 0.62, 0, 1.6);
  for (const k of CARTS) rect(k.x, k.z, 0.78, 0.6, 0, 0.9);
  if (isPresent(TABLE_BENCH)) rect(TABLE_BENCH.x, TABLE_BENCH.z, TABLE_BENCH.w, 0.5, TABLE_BENCH.ry, 0.8);
  if (isPresent(STORE_TABLE)) rect(STORE_TABLE.x, STORE_TABLE.z, STORE_TABLE.w, STORE_TABLE.d, 0, STORE_TABLE.h);
  STORE_CHAIRS.forEach((c, i) => rect(c.x, c.z, 0.36, 0.36, 0, 0.84, [`store-${i + 1}`]));
  if (isPresent(SEMINAR_TABLE)) rect(SEMINAR_TABLE.x, SEMINAR_TABLE.z, SEMINAR_TABLE.w, SEMINAR_TABLE.d, 0, SEMINAR_TABLE.h);
  SEMINAR_CHAIRS.forEach((c, i) => rect(c.x, c.z, 0.36, 0.36, 0, 0.84, [`seminar-${i + 1}`]));
  if (isPresent(SOLO_DESK)) rect(SOLO_DESK.x, SOLO_DESK.z, SOLO_DESK.w, SOLO_DESK.d, 0, SOLO_DESK.h);
  if (isPresent(SOLO_CHAIR)) rect(SOLO_CHAIR.x, SOLO_CHAIR.z, 0.52, 0.55, 0, 0.9, ['solo-1']);
  if (isPresent(READING_TABLE)) {
    rect(READING_TABLE.x, READING_TABLE.z, READING_TABLE.w, READING_TABLE.d, 0, READING_TABLE.h);
  }
  CHAIRS.forEach((c, i) => rect(c.x, c.z, 0.36, 0.36, 0, 0.84, [`chair-${i + 1}`]));
  if (isPresent(SOFA)) {
    const sofaIds = SEATS.filter((s) => s.id.startsWith('sofa-')).map((s) => s.id);
    rect(SOFA.x, SOFA.z, SOFA.w, SOFA.d, SOFA.ry, 0.85, sofaIds);
  }
  if (isPresent(COUNTER)) rect(COUNTER.x, COUNTER.z, COUNTER.w, COUNTER.d, COUNTER.ry, COUNTER.h);
  if (isPresent(CURATION)) rect(CURATION.x, CURATION.z, CURATION.w, CURATION.d + 0.05, CURATION.ry, CURATION.h + 0.3);
  if (isPresent(SNOWMAN)) rect(SNOWMAN.x, SNOWMAN.z, 0.54, 0.3, SNOWMAN.ry, 1.15);
  if (isPresent(CUBBY)) rect(CUBBY.x, CUBBY.z, CUBBY.w, CUBBY.d, CUBBY.ry, CUBBY.h + 0.3);
  if (isPresent(CRATE)) rect(CRATE.x, CRATE.z, 0.46, 0.4, 0, 0.9);
  if (isPresent(DECK)) {
    const ids = SEATS.filter((s) => s.id.startsWith('deck-')).map((s) => s.id);
    // 단 전체(걷기는 막고, 누르면 가까운 자리에 앉기) + 자리마다 개별 히트 박스
    rect(DECK.x, DECK.z, DECK.w, DECK.d, 0, DECK.h, ids);
    for (const s of SEATS.filter((seat) => seat.id.startsWith('deck-'))) rect(s.x, s.z, 0.5, 0.5, 0, s.y + 0.45, [s.id]);
  }
  if (isPresent(BENCH)) {
    const ids = SEATS.filter((s) => s.id.startsWith('bench-')).map((s) => s.id);
    rect(BENCH.x, BENCH.z, BENCH.w, BENCH.d, 0, BENCH.h + 0.06, ids);
  }
  if (isPresent(BAR_TABLE)) {
    rect(BAR_TABLE.x, BAR_TABLE.z, BAR_TABLE.w, BAR_TABLE.d, 0, BAR_TABLE.h);
    // 바 스툴은 따로(앉기 히트)
    for (const s of SEATS.filter((seat) => seat.id.startsWith('bar-') || seat.id.startsWith('counter-'))) {
      rect(s.x, s.z, 0.4, 0.4, 0, 0.95, [s.id]);
    }
  }
  if (isPresent(EVENT_BOARD)) {
    // 클릭으로 포스트잇 UI를 열 수 있게 표시(걷기는 막고, 클릭은 보드로 처리)
    rect(EVENT_BOARD.x, EVENT_BOARD.z, EVENT_BOARD.w, 0.28, EVENT_BOARD.ry, EVENT_BOARD.h + 1.0, undefined, { eventBoard: true });
  }
  if (isPresent(COFFEE_TABLE)) rect(COFFEE_TABLE.x, COFFEE_TABLE.z, COFFEE_TABLE.w, COFFEE_TABLE.d, COFFEE_TABLE.ry, COFFEE_TABLE.h);
  if (isPresent(SCREEN)) rect(SCREEN.x, SCREEN.z, 0.08, SCREEN.w, SCREEN.ry, SCREEN.h + 0.6);
  if (isPresent(STAGE)) {
    const stageIds = SEATS.filter((s) => s.id.startsWith('stage-')).map((s) => s.id);
    rect(STAGE.x, STAGE.z, STAGE.w, STAGE.d, 0, STAGE.h + 0.05, stageIds.length ? stageIds : undefined);
  } else {
    for (const s of SEATS.filter((seat) => seat.id.startsWith('stage-'))) {
      // 작은 1인 윙백
      rect(s.x, s.z, 0.42, 0.45, s.ry, 0.8, [s.id]);
    }
  }
  for (const th of THEATERS) {
    if (th.rows < 1) continue;
    const tw = th.cols * th.seatW + 0.55;
    const td = th.rows * th.rowDepth + 0.2;
    const prefix = th.idPrefix ?? 'theater';
    const theaterIds = SEATS.filter((s) => s.id.startsWith(`${prefix}-`)).map((s) => s.id);
    const mid = theaterWorld(th.x, th.z, th.ry, 0, td * 0.45);
    // 걷기 통과용 바닥 박스(낮게): 방석 하나하나는 아래 개별 히트 박스로 잡는다
    rect(mid.x, mid.z, tw, td, th.ry, 0.05, theaterIds);
    for (const s of SEATS.filter((seat) => seat.id.startsWith(`${prefix}-`))) {
      rect(s.x, s.z, 0.46, 0.46, 0, s.y, [s.id]);
    }
    const side = th.stairSide ?? -1;
    const stairLocalX = side * (tw / 2 + 0.35);
    const stair = theaterWorld(th.x, th.z, th.ry, stairLocalX, td * 0.45);
    rect(stair.x, stair.z, 0.7, td, th.ry, 1.0);
  }
  for (const l of FLOOR_LAMPS) rect(l.x, l.z, 0.34, 0.34, 0, 1.5);
  const canSalt = { hub: 0, seminar: 4, cinema: 5, lecture: 6, solo: 2 }[activeId];
  FLOOR_PLANTS.forEach((p, i) => {
    rect(p.x, p.z, 0.5 * p.scale, 0.5 * p.scale, 0, 1.15 * p.scale, undefined, {
      plant: true,
      canStyle: (canSalt + i) % 7,
    });
  });
  // 포털은 막지 않음(통과·클릭 트리거). 내비에서는 열어 둔다.
  return list;
}
