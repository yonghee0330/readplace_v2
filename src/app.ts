// 앱 조립: 장면 + 아바타 + 이동·카메라 + HUD + 함께 있기(presence) + 읽기 모드.
import * as THREE from 'three';
import { Ambience } from './audio/ambience';
import { BookstoreBgm } from './audio/bgm';
import { Sfx } from './audio/sfx';
import { Crowd, type Actor } from './avatar/crowd';
import { OVERLAY_LAYER } from './avatar/nameplate';
import { Cat } from './avatar/cat';
import {
  COUNTER_FRONT_SEAT, attachKeeperCart, findKeeper, keeperBowHome, keeperGreetNewcomer, placeAtSeat, spawnNpcs,
  syncNpcVisibility, updateKeeperAttend, updateKeeperFacing, updateKeeperPatrol,
} from './avatar/npc';
import { CAM_PRESETS, FP_EYE_SIT, FP_EYE_STAND, FollowCamera, applyPreset, createCamera } from './controls/camera';
import { CanvasInput, isTyping } from './controls/input';
import { Movement } from './controls/movement';
import { Loop } from './core/loop';
import { apiBaseFromWs, resolvePresence, type Params, type QualityLevel } from './core/params';
import { detectQuality, profileFor, type QualityProfile } from './core/quality';
import { Rng } from './core/rng';
import { MANAGER_COLOR, MANAGER_NICKNAME } from './core/manager';
import { loadAuthorId, loadProfile, loadSettings, saveSettings, type Profile, type Settings } from './core/storage';
import { LocalPresence } from './net/localPresence';
import { randomNickname } from './net/nickname';
import { MAX_PATH_POINTS, newId, sanitizeSharedBook, type ActionEvent, type Presence, type PlayerState, type SharedBook } from './net/presence';
import { hasSupabaseConfig, supabaseKakaoApiBase } from './net/supabaseClient';
import { SupabasePresence } from './net/supabasePresence';
import { WsPresence } from './net/wsPresence';
import { loadBook, setCoverApiBase, type ReadingBook } from './reader/book';
import { FocusMode, type FocusReader } from './reader/focus';
import { buildBookstore, type Bookstore } from './scene/bookstore';
import { facingPortal } from './scene/props/portals';
import { BookCard } from './ui/bookCard';
import { BookBadgeHits } from './ui/bookBadgeHits';
import { BookPeekSheet } from './ui/bookPeek';
import { BookSheet } from './ui/bookSheet';
import { CurationSheet } from './ui/curationSheet';
import { CinemaWatch } from './ui/cinemaWatch';
import { DrinkSheet } from './ui/drinkSheet';
import { KeeperGuide } from './ui/keeperGuide';
import { PostitWall } from './ui/postitWall';
import { DRINK_OPTIONS, brewToast, drinkCooldownMs, drinkSips, drinkWord, isDrinkKind, type DrinkKind } from './net/drink';
import { GreetSheet, type GreetKind } from './ui/greetSheet';
import { FirstPersonHands } from './avatar/fpHands';
import { ReadingBoard } from './ui/readingBoard';
import { TableCup, coffeeSpot } from './scene/props/coffee';
import { buildKeeperCart } from './scene/props/keeperCart';
import { PostitStore } from './net/postit';
import {
  COUNTER, EVENT_BOARD, PORTALS, SCREEN, SEATS, SPAWN, SPAWNS, applyLayout, colliders, currentSpaceId, isPresent, spaceCapacity, spaceLabel,
  type PortalDef, type SpaceId,
  SPACE_ACCESS, SPACE_CLOSED_NOTE,
} from './scene/layout';
import { buildPostFx, type PostFx } from './scene/postfx';
import { NavGrid } from './controls/pathfinding';
import { Hud } from './ui/hud';
import type { LoadingScreen } from './ui/loading';
import { SettingsSheet } from './ui/settings';
import { Sheet, anySheetOpen, closeOpenSheet } from './ui/sheet';
import { SpaceSheet } from './ui/spaceSheet';
import { Toasts } from './ui/toast';
import { fetchBucheonWeather, weatherAria, type WeatherInfo } from './weather/bucheon';

const NOD_COOLDOWN = 3000;

export async function startApp(
  params: Params,
  canvas: HTMLCanvasElement,
  loading: LoadingScreen,
  systemReducedMotion: boolean,
  opts: { manager?: boolean } = {},
): Promise<void> {
  const isManager = !!opts.manager;
  const settings: Settings = loadSettings();
  if (systemReducedMotion) settings.reducedMotion = settings.reducedMotion || systemReducedMotion;
  const profile: Profile = loadProfile();
  if (isManager) {
    // 매니저 계정은 고정 닉·외형(일반 프로필과 분리)
    profile.nickname = MANAGER_NICKNAME;
    profile.color = MANAGER_COLOR;
    profile.hair = 'curtain';
  }
  const reducedMotion = () => settings.reducedMotion;
  const applyMotionClass = () => document.documentElement.classList.toggle('reduce-motion', settings.reducedMotion);
  applyMotionClass();

  // ---------- 렌더러 ----------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  // three r187에서 PCFSoftShadowMap이 없어져 PCFShadowMap + shadow.radius로 부드러운 그림자를 낸다.
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.info.autoReset = false;

  const autoLevel = detectQuality(renderer.getContext());
  const levelFor = (s: Settings['quality']): QualityLevel => params.quality ?? (s === 'auto' ? autoLevel : s);
  let q: QualityProfile = profileFor(levelFor(settings.quality));
  renderer.setPixelRatio(q.pixelRatio);
  renderer.setSize(innerWidth, innerHeight, false);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1d1c19);
  const camera = createCamera(innerWidth / innerHeight);
  camera.layers.enable(OVERLAY_LAYER);
  const rng = new Rng(params.seed);

  const store: Bookstore = await buildBookstore(renderer, scene, q, rng, loading);
  let fx: PostFx = buildPostFx(renderer, scene, camera, q);

  // 부천 실시간 날씨(실패 시 비). ?weather= 으로 고정 가능.
  let weather: WeatherInfo = await fetchBucheonWeather(params.weather);
  const particles = () => (reducedMotion() ? 0 : q.rainParticles);

  // ---------- 아바타 ----------
  const crowd = new Crowd();
  scene.add(crowd.group, crowd.overlay);
  const myId = newId();
  // 탭마다 닉네임이 겹치면 이 탭에서만 다시 뽑는다(저장된 프로필은 그대로)
  let sessionNick = isManager ? MANAGER_NICKNAME : profile.nickname;
  const meLook = isManager
    ? { color: MANAGER_COLOR, hair: 'curtain' as const, manager: true }
    : { color: profile.color, hair: profile.hair };
  const me: Actor = crowd.add(myId, 'me', sessionNick, meLook, true);
  if (isManager) {
    me.isManager = true;
    me.accent = MANAGER_COLOR;
  }
  // 1인칭에서 보이는 내 손·책·잔(카메라에 붙여 그린다)
  scene.add(camera);
  const fpHands = new FirstPersonHands(camera, meLook.color);
  const npcs = spawnNpcs(crowd, rng);
  const keeperCart = buildKeeperCart();
  scene.add(keeperCart);
  attachKeeperCart(npcs, keeperCart);
  let cat: Cat | null = null;
  /** 디버그: 고양이 가까이 보는 카메라 오프셋 */
  let catCam: [number, number, number] | null = null;
  /** 디버그: 내 아바타를 가까이서 보는 카메라 오프셋 */
  let meCam: [number, number, number] | null = null;
  /** 디버그: 고정 카메라 [위치 xyz, 바라볼 곳 xyz] */
  let lookCam: [number, number, number, number, number, number] | null = null;
  /** 서점지기 첫 입장 눈인사(세션당 1회) */
  let keeperEntryGreeted = false;
  const refreshNpcs = () => {
    const on = params.npc && settings.npc;
    syncNpcVisibility(npcs, currentSpaceId(), on);
    cat?.setVisible(on && currentSpaceId() === 'hub');
  };
  refreshNpcs();

  function maybeKeeperEntryGreet(): void {
    if (keeperEntryGreeted) return;
    if (currentSpaceId() !== 'hub') return;
    if (!(params.npc && settings.npc)) return;
    if (!keeperBowHome(npcs)) return;
    keeperEntryGreeted = true;
    toasts.show('써든리 매니저가 눈인사를 했습니다');
    sfx.play('nod');
  }

  let lastSentAt = 0;
  // HUD·presence가 만들어지기 전에 이동 상태가 바뀌어도 보내지 않게 한다.
  let wired = false;
  /** 서점지기 카운터 자리는 순회 중에도 예약으로 둔다 */
  const seatsTaken = (exceptId?: string) => {
    const s = crowd.takenSeats(exceptId);
    const k = findKeeper(npcs);
    if (k?.reserveSeatId && k.actor.root.visible) s.add(k.reserveSeatId);
    return s;
  };
  const movement = new Movement(me, () => seatsTaken(myId), () => wired && pushState(true));
  // 첫 번째 사람은 기본 자리, 그 뒤는 id에 따라 다른 자리(연결 후 피어가 있으면 다시 고른다)
  movement.place(SPAWN.x, SPAWN.z, SPAWN.ry);
  const startSeat = params.seat ? SEATS.find((s) => s.id === params.seat) : undefined;
  if (startSeat) movement.sitImmediately(startSeat);

  const follow = new FollowCamera(camera, SPAWN.ry + Math.PI);
  follow.reducedMotion = reducedMotion();
  const fitLook = () => (follow.lookHeight = camera.aspect < 0.8 ? 1.25 : 0.9);
  fitLook();
  const fixedCam = params.cam && params.cam !== 'avatar' ? params.cam : null;
  // 시점: 기본은 1인칭(손님 눈높이). 설정·V 키로 멀리서 보는 시점과 오간다. 캡처용 고정 시점은 늘 3인칭
  follow.firstPerson = !params.cam && (params.view ? params.view === 'first' : settings.firstPerson);
  follow.follow(me.root.position, true);
  function setFirstPerson(on: boolean, announce = false): void {
    if (params.cam) return;
    settings.firstPerson = on;
    saveSettings(settings);
    follow.firstPerson = on;
    onViewChanged?.();
    if (announce) toasts.show(on ? '내 눈으로 보기 — 끌어서 둘러보세요' : '아바타로 보기');
  }
  /** 시점이 바뀌면 상단 버튼·설정 창 표시를 맞춘다(UI가 만들어진 뒤 채운다) */
  let onViewChanged: (() => void) | null = null;
  if (fixedCam) applyPreset(camera, fixedCam);

  // ---------- UI ----------
  const ui = document.getElementById('ui')!;
  const toasts = new Toasts(ui);
  const focus = new FocusMode(ui, () => setFocus(false));
  const cinemaWatch = new CinemaWatch(ui, () => setCinemaWatch(false));
  const authorId = loadAuthorId();
  const postitStore = new PostitStore();
  const postitWall = new PostitWall(ui, postitStore, () => sessionNick, () => authorId, () => setPostitWall(false));
  void postitStore.init().then(() => {
    const syncBoard = () => store.eventBoard?.setNotes(postitStore.list());
    syncBoard();
    postitStore.onChange(() => syncBoard());
  });
  const keeperGuide = new KeeperGuide(ui);
  keeperGuide.onOpenLink = (url, msg) => {
    toasts.show(msg);
    // 모바일에서 같은 탭으로 넘어가지 않게 새 창/앱으로만 연다
    if (url.startsWith('tel:')) {
      const a = document.createElement('a');
      a.href = url;
      a.rel = 'noopener';
      a.click();
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };
  const _keeperHead = new THREE.Vector3();

  /** 서점지기 머리(화면 좌표). 안 보이면 null. */
  function keeperHeadScreen(clientX?: number, clientY?: number, rect?: DOMRectReadOnly): { x: number; y: number; hit: boolean } | null {
    const k = findKeeper(npcs);
    if (!k?.actor.root.visible || currentSpaceId() !== 'hub') return null;
    if (!(params.npc && settings.npc)) return null;
    const seated = k.actor.avatar.anim.seated;
    const p = k.actor.root.position;
    _keeperHead.set(p.x, p.y + (seated ? 0.92 : 1.05), p.z);
    _keeperHead.project(camera);
    if (_keeperHead.z > 1) return null;
    const r = rect ?? canvas.getBoundingClientRect();
    const x = (_keeperHead.x * 0.5 + 0.5) * r.width;
    const y = (-_keeperHead.y * 0.5 + 0.5) * r.height;
    let hit = false;
    if (clientX !== undefined && clientY !== undefined) {
      const lx = clientX - r.left;
      const ly = clientY - r.top;
      const radius = r.width < 640 ? 56 : 44;
      hit = Math.hypot(lx - x, ly - y) < radius;
    }
    return { x, y, hit };
  }

  /**
   * 카운터 응대: 앞자리 손님 또는 안내 말풍선이 열린 나를 보고 책을 내려놓는다.
   */
  function maybeKeeperCounterAttend(dt: number): void {
    if (currentSpaceId() !== 'hub' || !(params.npc && settings.npc)) {
      updateKeeperAttend(npcs, null, dt);
      return;
    }

    let guest: { x: number; z: number } | null = null;
    if (movement.seatId === COUNTER_FRONT_SEAT) {
      guest = { x: me.root.position.x, z: me.root.position.z };
    } else {
      for (const [id, s] of peers) {
        if (s.seatId !== COUNTER_FRONT_SEAT) continue;
        const a = crowd.get(id);
        guest = a
          ? { x: a.root.position.x, z: a.root.position.z }
          : { x: s.position[0], z: s.position[2] };
        break;
      }
    }
    if (!guest && keeperGuide.active) {
      guest = { x: me.root.position.x, z: me.root.position.z };
    }
    updateKeeperAttend(npcs, guest, dt);
  }

  const bookCard = new BookCard(ui);
  const bookSheet = new BookSheet();
  const bookPeek = new BookPeekSheet();
  const readingBoard = new ReadingBoard(ui);
  const curationSheet = new CurationSheet(() => sessionNick, () => authorId, isManager, (m) => toasts.show(m));
  let currentBook: ReadingBook | null = loadBook();
  // 카카오 표지: 명시 api → Supabase Edge → 로컬 ws 서버 → Vite 프록시
  const presenceMode = resolvePresence(params.presence, location.search, hasSupabaseConfig());
  setCoverApiBase(
    params.api
    || (presenceMode === 'supabase' ? supabaseKakaoApiBase() : '')
    || apiBaseFromWs(params.ws)
    || (import.meta.env.VITE_API_BASE as string | undefined)
    || '',
  );

  let presence: Presence =
    presenceMode === 'ws' ? new WsPresence(params.ws)
      : presenceMode === 'supabase' ? new SupabasePresence(params.cap)
        : new LocalPresence(params.cap);
  let instance = params.instance;
  let connected = false;
  let peers = new Map<string, PlayerState>();

  // ---------- 소리 ----------
  // AudioContext는 사용자가 처음 누른 뒤에만 만든다. 지난번에 켜 두었으면 첫 클릭·키 입력에서 다시 켠다.
  const amb = new Ambience();
  const bgm = new BookstoreBgm();
  bgm.onBlocked = () => toasts.show('음악이 안 나오면 화면을 한 번 눌러 주세요');
  // 첫 터치에서 유튜브 API를 미리 받아 두면, 소리 켜기 직후 바로 재생을 시작할 수 있다
  addEventListener('pointerdown', () => bgm.warm(), { once: true, capture: true });
  const sfx = new Sfx(amb);
  // 서점 고양이 치즈(허브 전용 NPC)
  cat = new Cat(rng.fork('cat'), {
    player: () => ({ x: me.root.position.x, z: me.root.position.z }),
    seatTaken: (id) => seatsTaken().has(id),
    grid: () => movement.grid,
    labelsHidden: () => me.hideLabel,
    onMeow: () => sfx.play('meow'),
  });
  scene.add(cat.root, cat.overlay);
  refreshNpcs();
  amb.setMusicSynth(false);
  amb.setNatureLevel(0);
  function applySoundLayers(): void {
    const on = settings.sound;
    amb.setEnabled(on);
    amb.setNatureLevel(0);
    bgm.setVolume(settings.musicVolume);
    bgm.setEnabled(on && settings.music);
  }
  function setSoundOn(on: boolean): void {
    settings.sound = on;
    saveSettings(settings);
    hud.setSound(on);
    applySoundLayers();
  }
  if (settings.sound) {
    const resume = () => {
      removeEventListener('pointerdown', resume, true);
      removeEventListener('keydown', resume, true);
      if (settings.sound) applySoundLayers();
    };
    addEventListener('pointerdown', resume, true);
    addEventListener('keydown', resume, true);
  }

  const spaceSheet = new SpaceSheet();
  const hud = new Hud(ui, {
    exit: () => {
      sfx.play('tap');
      exitSheet.open();
    },
    sound: () => setSoundOn(!settings.sound),
    settings: () => {
      sfx.play('tap');
      settingsSheet.open();
    },
    spaces: () => {
      sfx.play('tap');
      // 메뉴 이동은 시선·근접 제한 없이 확인만 (1인실 등에서도 항상 가능)
      spaceSheet.open((id) => askEnterPortal(
        { to: id, x: 0, z: 0, ry: 0, label: spaceLabel(id), w: 1, d: 1 },
        { fromMenu: true },
      ));
    },
    sit: () => sitDown(),
    nod: () => openGreet(),
    drink: () => sipDrink(),
    book: () => toggleBook(),
    focus: () => setFocus(!focus.active),
    view: () => {
      sfx.play('tap');
      setFirstPerson(!follow.firstPerson, true);
    },
  });
  hud.setSound(settings.sound);
  hud.setView(follow.firstPerson, !params.cam);
  wired = true;

  const applyWeather = () => {
    const kind = weather.kind;
    store.exterior.setWeather(kind, particles());
    store.windowRain.set(kind === 'rain' && q.windowRainShader, !reducedMotion());
    store.lighting.setWeather(kind);
    amb.setWeather(kind);
    hud.setWeather(weather.label);
    document.getElementById('scene')?.setAttribute('aria-label', weatherAria(kind));
  };
  applyWeather();

  const exitSheet = new Sheet('서점을 나갈까요?', 'exit-sheet');
  exitSheet.body.innerHTML = `<p class="sheet-text">나가면 첫 화면으로 돌아가요. 언제든 다시 들어올 수 있어요.</p>
    <div class="sheet-actions"><button type="button" class="btn" data-act="stay">계속 머물기</button>
    <button type="button" class="btn btn-primary" data-act="leave">나가기</button></div>`;
  exitSheet.body.querySelector('[data-act="stay"]')!.addEventListener('click', () => exitSheet.close());
  exitSheet.body.querySelector('[data-act="leave"]')!.addEventListener('click', () => {
    presence.disconnect();
    const u = new URLSearchParams({ room: params.room, instance: String(instance) });
    location.assign(`${location.pathname}?${u}`);
  });

  const settingsSheet = new SettingsSheet(settings, profile, {
    quality: (s) => applyQuality(levelFor(s)),
    profile: (p) => {
      if (isManager) return;
      sessionNick = p.nickname;
      me.avatar.setLook(p);
      fpHands.setOutfit(p.color);
      me.nickname = p.nickname;
      me.accent = p.color;
      pushState(true);
    },
    reducedMotion: (v) => {
      applyMotionClass();
      follow.reducedMotion = v;
      applyWeather();
    },
    npc: () => refreshNpcs(),
    keyboardMove: () => {},
    firstPerson: (v) => setFirstPerson(v),
    music: (v) => {
      settings.music = v;
      if (settings.sound) bgm.setEnabled(v);
    },
    musicVolume: (v) => {
      settings.musicVolume = v;
      bgm.setVolume(v);
    },
  }, autoLevel, { manager: isManager });

  onViewChanged = () => {
    hud.setView(follow.firstPerson, !params.cam);
    settingsSheet.sync();
  };

  // 1인칭 조작 안내(처음 한 번)
  if (follow.firstPerson && !settings.viewHintShown && !params.autoread) {
    window.setTimeout(() => {
      if (!follow.firstPerson) return;
      settings.viewHintShown = true;
      saveSettings(settings);
      toasts.show('끌어서 둘러보고, 바닥을 눌러 걸어요', {
        duration: 9000,
        kind: 'guide',
        action: { label: '아바타로 보기', onClick: () => setFirstPerson(false, true) },
      });
    }, 9000);
  }

  // 첫 진입 안내
  if (!settings.introDismissed && !params.cam && !params.autoread) {
    toasts.show('창가 보드에 인사·바람·제보를 남겨 주세요', {
      duration: 8000,
      kind: 'guide',
      action: {
        label: '보드 열기',
        onClick: () => {
          settings.introDismissed = true;
          saveSettings(settings);
          if (currentSpaceId() === 'hub') setPostitWall(true);
        },
      },
    });
  }

  // 소리는 기본 꺼짐. 처음엔 소리 버튼을 눌러 켜도록 안내한다(모바일은 누른 순간에만 재생이 허용됨).
  if (!settings.sound && !params.cam && !params.autoread) {
    hud.setSoundHint(true);
    window.setTimeout(() => {
      if (settings.sound) return;
      toasts.show('오른쪽 위 소리 버튼을 누르면 잔잔한 음악이 나와요', {
        duration: 9000,
        kind: 'guide',
        action: { label: '소리 켜기', onClick: () => setSoundOn(true) },
      });
    }, 1200);
  }

  // ---------- 상태 보내기 ----------
  /** 읽기 중일 때만 책 메타를 실어 보낸다(표지는 https만). */
  function sharedBook(): SharedBook | null {
    if (!movement.reading || !currentBook?.title) return null;
    return sanitizeSharedBook({
      title: currentBook.title,
      author: currentBook.author,
      publisher: currentBook.publisher,
      coverUrl: currentBook.coverUrl?.startsWith('https://') ? currentBook.coverUrl : null,
    });
  }
  /** 클릭해서 걷는 중이면 남은 경로(받는 쪽이 따라 걷는다) */
  function myRoute(): { path: [number, number][] | null; pathId: number | null } {
    const r = movement.route;
    if (!r || r.points.length > MAX_PATH_POINTS) return { path: null, pathId: null };
    return { path: r.points.map((p) => [round(p.x), round(p.z)] as [number, number]), pathId: r.id };
  }
  function myState(): PlayerState {
    const p = me.root.position;
    return {
      id: myId,
      nickname: sessionNick,
      color: isManager ? MANAGER_COLOR : profile.color,
      hair: isManager ? 'curtain' : profile.hair,
      position: [round(p.x), round(p.y), round(p.z)],
      rotationY: round(me.root.rotation.y),
      state: movement.state,
      seatId: movement.seatId,
      book: sharedBook(),
      role: isManager ? 'manager' : null,
      ...myRoute(),
      t: Date.now(),
    };
  }
  let readKey = '';
  function pushState(force = false): void {
    const now = performance.now();
    if (!force && now - lastSentAt < 100) return;
    lastSentAt = now;
    if (!movement.reading) me.setReadingBook(null);
    else if (currentBook) {
      me.setReadingBook({
        title: currentBook.title,
        author: currentBook.author,
        publisher: currentBook.publisher,
        coverUrl: currentBook.coverUrl?.startsWith('https://') ? currentBook.coverUrl : null,
      });
    }
    presence.sendState(myState());
    hud.setReading(movement.reading);
    const key = movement.reading ? `r:${currentBook?.title ?? ''}` : '';
    if (key !== readKey) {
      readKey = key;
      refreshReaders();
    }
  }

  // ---------- 함께 있기 ----------
  function wirePresence(p: Presence): void {
    p.onStatus((s) => {
      connected = s === 'connected';
      hud.setConnected(connected, s === 'reconnecting');
    });
    p.onPeers((map) => {
      peers = new Map(map);
      syncPeers();
    });
    p.onAction((a) => onAction(a));
  }

  function syncPeers(): void {
    const now = performance.now();
    for (const a of crowd.list('peer')) if (!peers.has(a.id)) crowd.remove(a.id);
    for (const s of peers.values()) {
      let a = crowd.get(s.id);
      if (!a) {
        a = crowd.add(s.id, 'peer', s.nickname, {
          color: s.color,
          hair: s.role === 'manager' ? 'curtain' : s.hair,
          manager: s.role === 'manager',
        }, true);
        a.root.position.set(...s.position);
        a.root.rotation.y = s.rotationY;
      }
      a.pushRemote(s, now);
      // 닉네임이 겹치면 id가 큰 쪽이 이 탭에서만 다시 뽑는다(매니저는 고정)
      if (!isManager && s.nickname === sessionNick && myId > s.id) {
        sessionNick = randomNickname();
        me.nickname = sessionNick;
        pushState(true);
      }
    }
    refreshNpcs();
    const count = peers.size + 1;
    hud.setCount(count);
    refreshReaders();
  }

  /** 읽는 사람 목록(읽기 모드 화면·독서 현황판)을 다시 만든다 */
  function refreshReaders(): void {
    const readers: FocusReader[] = [];
    if (movement.reading) {
      readers.push({
        nickname: sessionNick,
        color: profile.color,
        book: sharedBook(),
        self: true,
      });
    }
    for (const s of peers.values()) {
      if (s.state !== 'read') continue;
      readers.push({ nickname: s.nickname, color: s.color, book: s.book });
    }
    focus.setTogether(readers.length);
    focus.setReaders(readers);
    readingBoard.set(readers);
  }

  function onAction(a: ActionEvent): void {
    // 읽기 모드에서는 인사 알림·소리를 받지 않는다(몸짓만 조용히 재생)
    const quiet = focus.active;
    if (a.type === 'join') {
      toasts.show(`${a.nickname}님이 들어왔어요`);
      if (!quiet) sfx.play('bell');
      // 책방지기가 들어온 사람에게 가볍게 인사한다
      window.setTimeout(() => keeperGreetNewcomer(npcs), 700);
    } else if (a.type === 'leave') toasts.show(`${a.nickname}님이 나갔어요`);
    else if (a.type === 'nod' || a.type === 'wave' || a.type === 'show') {
      const anim = crowd.get(a.from)?.avatar.anim;
      if (a.type === 'nod') anim?.bow();
      else if (a.type === 'wave') anim?.wave();
      else anim?.showBook();
      if (!quiet) {
        toasts.show(`${a.nickname}님이 ${a.type === 'nod' ? '눈인사했어요' : a.type === 'wave' ? '손 인사를 했어요' : '책을 들어 보였어요'}`);
        sfx.play('nod');
      }
    } else if (a.type === 'drink' && isDrinkKind(a.drink)) {
      // 남이 마시는 모습은 알림 없이 몸짓만
      crowd.get(a.from)?.avatar.anim.sip(a.drink);
    }
  }

  function presenceRoom(): string {
    const space = currentSpaceId();
    return space === 'hub' ? params.room : `${params.room}-${space}`;
  }

  function capacityForSpace(space: SpaceId): number {
    // ?cap=은 테스트용 상한이라 공간 정원과 둘 중 작은 쪽을 쓴다
    return Math.min(params.cap, spaceCapacity(space));
  }

  async function connect(): Promise<'ok' | 'full'> {
    presence.setCapacity(capacityForSpace(currentSpaceId()));
    hud.setCapacity(capacityForSpace(currentSpaceId()));
    const result = await presence.connect(presenceRoom(), instance, myState());
    if (result === 'ok') syncPeers();
    return result;
  }

  // ---------- 액션 ----------
  let lastNod = -Infinity;
  let lastDrink = -Infinity;
  let lastDrinkCd = 2500;
  const drinkSheet = new DrinkSheet((kind) => orderDrink(kind));
  const greetSheet = new GreetSheet((kind) => greet(kind));
  /** 카운터에서 받은 잔(남은 모금) */
  let myCup: { kind: DrinkKind; left: number } | null = null;
  let brewing = false;
  let coffeeAt = false;
  const tableCup = new TableCup();
  scene.add(tableCup.group);
  let cupSeatId: string | null | undefined;
  let cupSpot: { x: number; y: number; z: number; ry: number } | null = null;

  function sitDown(): void {
    if (focus.active) return;
    sfx.play('tap');
    const seat = movement.sitPreferred();
    if (!seat) {
      toasts.show('지금은 빈자리가 없어요');
      return;
    }
    toasts.show('빈자리를 찾아 앉으러 가요');
  }

  function nod(): void {
    greet('nod');
  }

  function openGreet(): void {
    if (!connected || focus.active) return;
    if (performance.now() - lastNod < NOD_COOLDOWN) return;
    sfx.play('tap');
    greetSheet.open();
  }

  /** 조용한 인사: 눈인사·손 인사·책 들어 보이기(글 없이 몸짓만) */
  function greet(kind: GreetKind): void {
    if (!connected) return;
    const now = performance.now();
    if (now - lastNod < NOD_COOLDOWN) return;
    lastNod = now;
    if (kind === 'nod') me.avatar.anim.bow();
    else if (kind === 'wave') me.avatar.anim.wave();
    else me.avatar.anim.showBook();
    sfx.play(kind === 'show' ? 'page' : 'nod');
    presence.sendAction({ type: kind, from: myId, nickname: sessionNick, t: Date.now() });
    toasts.show(kind === 'nod' ? '눈인사를 건넸어요' : kind === 'wave' ? '손 인사를 건넸어요' : '책을 들어 보였어요');
    hud.cooldown('nod', NOD_COOLDOWN);
  }

  /** 카운터 드립 자리를 눌렀을 때: 가까우면 바로, 멀면 카운터 앞으로 걸어간 뒤 메뉴를 연다 */
  function goCounter(): void {
    if (!connected || focus.active) return;
    const spot = coffeeSpot();
    if (!spot) return;
    const p = me.root.position;
    if (Math.hypot(p.x - spot.x, p.z - spot.z) < 2.3 || movement.seat) {
      openCounter();
      return;
    }
    const dest = movement.grid.nearestFree({ x: spot.x + 0.1, z: spot.z - 0.95 });
    const got = dest ? movement.walkTo(dest) : null;
    if (got) {
      coffeeAt = true;
      ring.show(got.x, got.z);
      pushState(true);
    } else openCounter();
  }

  function openCounter(): void {
    if (!connected || focus.active || brewing) return;
    if (myCup) {
      toasts.show(`${drinkWord(myCup.kind)}가 아직 ${myCup.left}모금 남았어요`);
      return;
    }
    sfx.play('tap');
    drinkSheet.open();
  }

  function orderDrink(kind: DrinkKind): void {
    if (!connected || brewing || myCup) return;
    brewing = true;
    sfx.play('pour');
    toasts.show(brewToast(kind));
    setTimeout(() => {
      brewing = false;
      myCup = { kind, left: drinkSips(kind) };
      tableCup.setKind(kind);
      cupSeatId = undefined;
      sfx.play('clink');
      toasts.show(`빈티지 잔에 ${drinkWord(kind)}${kind === 'water' ? '을' : '를'} 담았어요. 아래 ‘한 모금’으로 천천히 마셔요`);
      hud.setCup(drinkWord(kind), myCup.left);
    }, 3200);
  }

  function sipDrink(): void {
    if (!connected || !myCup) return;
    const now = performance.now();
    if (now - lastDrink < lastDrinkCd) return;
    const kind = myCup.kind;
    const cd = drinkCooldownMs(kind);
    lastDrink = now;
    lastDrinkCd = cd;
    me.avatar.anim.sip(kind);
    fpHands.setDrink(DRINK_OPTIONS.find((d) => d.id === kind)?.color ?? '#9ec9e0');
    sfx.play('sip');
    presence.sendAction({ type: 'drink', drink: kind, from: myId, nickname: sessionNick, t: Date.now() });
    myCup.left -= 1;
    hud.setCup(drinkWord(kind), myCup.left);
    hud.cooldown('drink', cd);
    const last = myCup.left <= 0;
    setTimeout(() => {
      sfx.play('clink');
      if (!last) return;
      myCup = null;
      hud.setCup(null);
      tableCup.hide();
      toasts.show('잔을 비웠어요. 카운터에서 한 잔 더 받을 수 있어요');
    }, cd - 300);
  }

  /** 앉은 자리 앞 탁자 위, 잔을 놓을 곳(탁자가 없으면 null) */
  function findCupSpot(): { x: number; y: number; z: number; ry: number } | null {
    const seat = movement.seat;
    if (!seat) return null;
    const cols = colliders();
    for (const dist of [0.44, 0.58, 0.34]) {
      for (const sgn of [1, -1]) {
        const fx = Math.sin(seat.ry) * sgn, fz = Math.cos(seat.ry) * sgn;
        // 오른손 쪽으로 조금 비켜 놓는다(책과 겹치지 않게)
        const px = seat.x + fx * dist - fz * 0.17 * sgn;
        const pz = seat.z + fz * dist + fx * 0.17 * sgn;
        const c = cols.find((k) => !k.seatable && k.h > 0.3 && k.h < 1.25
          && px > k.x0 + 0.05 && px < k.x1 - 0.05 && pz > k.z0 + 0.05 && pz < k.z1 - 0.05);
        if (c) return { x: px, y: c.h, z: pz, ry: seat.ry + 0.9 };
      }
    }
    return null;
  }

  function updateTableCup(dt: number): void {
    if (!myCup) {
      if (tableCup.group.visible) tableCup.hide();
      return;
    }
    // 완전히 앉은 뒤의 자리로 판단한다(앉으러 미끄러지는 동안은 seat가 아직 없다)
    const sid = movement.seat?.id ?? null;
    if (sid !== cupSeatId) {
      cupSeatId = sid;
      cupSpot = findCupSpot();
    }
    // 마시는 동안은 손에 든 잔만 보인다
    if (cupSpot && !me.avatar.anim.sipping) tableCup.place(cupSpot.x, cupSpot.y, cupSpot.z, cupSpot.ry);
    else tableCup.hide();
    tableCup.update(dt);
  }

  function applyBook(book: ReadingBook, focusMode: boolean): void {
    currentBook = book;
    bookCard.show(book, focusMode);
    // 이름표 부제는 state===read일 때만 그려진다. 책 확정 직후·읽기 전환 전에 미리 넣어 둔다.
    me.setReadingBook({
      title: book.title,
      author: book.author,
      publisher: book.publisher,
      coverUrl: book.coverUrl?.startsWith('https://') ? book.coverUrl : null,
    });
  }

  /** 캡처·테스트용: 시트 없이 저장된 책(또는 안내용 기본값)으로 바로 읽기 */
  function bookForAuto(): ReadingBook {
    return currentBook ?? loadBook() ?? {
      title: '지금 읽는 책',
      author: '',
      publisher: '',
      coverUrl: null,
    };
  }

  function askBookThen(next: (book: ReadingBook) => void): void {
    // 고정 시점·자동 읽기는 시트를 건너뛴다
    if (params.autoread || params.cam) {
      next(bookForAuto());
      return;
    }
    bookSheet.open(next);
  }

  function enterFocusWith(book: ReadingBook): void {
    applyBook(book, true);
    sfx.play('page');
    movement.setReading(true);
    follow.setFocus(focusPose());
    me.hideLabel = true;
    focus.enter();
    hud.setHidden(true);
    readingBoard.setHidden(true);
    pushState(true);
    syncPeers();
  }

  function toggleBook(): void {
    if (!connected) return;
    if (focus.active) {
      setFocus(false);
      return;
    }
    if (movement.reading) {
      movement.setReading(false);
      bookCard.hide();
      pushState(true);
      return;
    }
    askBookThen((book) => {
      applyBook(book, false);
      movement.setReading(true);
      sfx.play('page');
      pushState(true);
    });
  }

  function setFocus(on: boolean): void {
    if (on === focus.active) return;
    if (on) {
      if (!connected) return;
      if (cinemaWatch.active) setCinemaWatch(false);
      if (postitWall.active) setPostitWall(false);
      // 이미 책을 펼친 상태면 같은 책으로 바로 집중 모드
      if (movement.reading && currentBook) {
        enterFocusWith(currentBook);
        return;
      }
      askBookThen((book) => enterFocusWith(book));
      return;
    }
    focus.exit();
    movement.setReading(false);
    follow.setFocus(null);
    me.hideLabel = false;
    hud.setHidden(false);
    readingBoard.setHidden(false);
    bookCard.hide();
    pushState(true);
    syncPeers();
  }

  function setCinemaWatch(on: boolean): void {
    if (on === cinemaWatch.active) return;
    if (on) {
      if (focus.active) setFocus(false);
      if (postitWall.active) setPostitWall(false);
      // 영화 소리와 겹치지 않게 서점 BGM·앰비언트 잠시 끔
      amb.setEnabled(false);
      bgm.setEnabled(false);
      cinemaWatch.enter();
      store.lighting.setCinemaPlaying(true);
      hud.setHidden(true);
      readingBoard.setHidden(true);
      me.hideLabel = true;
      return;
    }
    cinemaWatch.exit();
    store.lighting.setCinemaPlaying(false);
    hud.setHidden(false);
    readingBoard.setHidden(false);
    me.hideLabel = false;
    if (settings.sound) applySoundLayers();
  }

  function setPostitWall(on: boolean): void {
    if (on === postitWall.active) return;
    if (on) {
      if (focus.active) setFocus(false);
      if (cinemaWatch.active) setCinemaWatch(false);
      postitWall.enter();
      hud.setHidden(true);
      readingBoard.setHidden(true);
      me.hideLabel = true;
      return;
    }
    postitWall.exit();
    hud.setHidden(false);
    readingBoard.setHidden(false);
    me.hideLabel = false;
  }

  /** 읽기 모드 구도: 책 읽는 내 아바타를 앞쪽 비스듬한 위에서 본다(머리가 큰 아바타라 어깨 너머로는 책이 가려짐). */
  function focusPose() {
    const p = me.root.position, ry = me.root.rotation.y;
    const f = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
    const side = new THREE.Vector3(f.z, 0, -f.x);
    const head = p.y + 0.69;
    // 세로 화면은 시야가 좁아 조금 더 떨어진다
    const k = camera.aspect < 0.8 ? 1.55 : 1;
    const pos = p.clone().addScaledVector(f, 1.05 * k).addScaledVector(side, 0.7 * k);
    pos.y = head + 0.32 * k;
    const look = p.clone().addScaledVector(f, 0.12).addScaledVector(side, 0.05);
    look.y = p.y + 0.5;
    return { pos, look };
  }

  // ---------- 클릭 이동·앉기·포털 ----------
  const hitGroup = new THREE.Group();
  scene.add(hitGroup);
  /** 포털 확인을 거절·닫은 뒤 같은 문 앞에서 바로 다시 뜨지 않게 */
  let portalPromptIgnoreUntil = 0;
  let portalPromptFor: SpaceId | null = null;
  let boardHintShown = false;

  /** 한글 조사: 받침 없거나 ㄹ이면 '로', 있으면 '으로' */
  function particleRo(word: string): string {
    const ch = word[word.length - 1];
    if (!ch) return '로';
    const code = ch.charCodeAt(0);
    if (code < 0xac00 || code > 0xd7a3) return '로';
    const jong = (code - 0xac00) % 28;
    return jong === 0 || jong === 8 ? '로' : '으로';
  }

  const portalSheet = new Sheet('공간 이동', 'portal-sheet');
  let portalPending: PortalDef | null = null;
  portalSheet.body.innerHTML = `<p class="sheet-text" data-portal-copy></p>
    <div class="sheet-actions">
      <button type="button" class="btn" data-act="cancel">여기에 머물기</button>
      <button type="button" class="btn btn-primary" data-act="enter">들어가기</button>
    </div>`;
  const portalCopy = portalSheet.body.querySelector('[data-portal-copy]') as HTMLElement;
  const portalEnterBtn = portalSheet.body.querySelector('[data-act="enter"]') as HTMLButtonElement;
  const portalCancelBtn = portalSheet.body.querySelector('[data-act="cancel"]') as HTMLButtonElement;
  portalSheet.body.querySelector('[data-act="cancel"]')!.addEventListener('click', () => {
    portalSheet.close();
  });
  portalSheet.body.querySelector('[data-act="enter"]')!.addEventListener('click', () => {
    const p = portalPending;
    portalSheet.close();
    if (p && (p.to === 'hub' || SPACE_ACCESS[p.to] === 'open' || isManager)) void enterSpace(p.to, p);
  });
  portalSheet.onClose = () => {
    portalPending = null;
    portalPromptIgnoreUntil = performance.now() + 2500;
    portalPromptFor = null;
  };

  /** 3인칭 카메라가 아바타 너머로 바라보는 수평 방향(모바일 드래그 시선 포함). */
  function lookYaw(): number {
    return follow.viewYaw + Math.PI;
  }

  function portalUsable(portal: PortalDef): boolean {
    // 1인실 출구 문: 뒤돌아서 카메라/시선이 문 쪽을 정확히 향할 때만(자리로 가다 문이 눌리지 않게)
    if (currentSpaceId() !== 'solo') return true;
    const p = me.root.position;
    return facingPortal(portal, { x: p.x, z: p.z, ry: lookYaw() }, 0.8);
  }

  function askEnterPortal(portal: PortalDef, opts?: { fromMenu?: boolean }): void {
    if (switchingSpace || focus.active || cinemaWatch.active || postitWall.active || anySheetOpen()) return;
    if (portal.to === currentSpaceId()) return;
    if (!opts?.fromMenu && !portalUsable(portal)) return;
    const name = spaceLabel(portal.to);
    portalPending = portal;
    portalPromptFor = portal.to;
    portalSheet.el.querySelector('.sheet-title')!.textContent = name;
    // 세미나실(모임 때·입장 코드)·강연장(행사 때)은 평소 닫혀 있다. 매니저는 준비를 위해 들어갈 수 있다
    const access = portal.to === 'hub' ? 'open' : SPACE_ACCESS[portal.to];
    const closed = access !== 'open' && !isManager;
    portalEnterBtn.hidden = closed;
    portalCancelBtn.textContent = closed ? '확인' : '여기에 머물기';
    portalCopy.textContent = closed
      ? `지금은 닫혀 있어요. ${SPACE_CLOSED_NOTE[access]}`
      : access !== 'open'
        ? `평소에는 닫혀 있는 공간이에요. 매니저로 ${name}${particleRo(name)} 들어가시겠습니까?`
        : `${name}${particleRo(name)} 들어가시겠습니까?`;
    portalSheet.open();
  }

  function rebuildHits(): void {
    while (hitGroup.children.length) hitGroup.remove(hitGroup.children[0]);
    for (const c of colliders()) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(c.x1 - c.x0, c.h, c.z1 - c.z0), new THREE.MeshBasicMaterial({ visible: false }));
      box.position.set((c.x0 + c.x1) / 2, c.h / 2, (c.z0 + c.z1) / 2);
      box.userData.seats = c.seats ?? null;
      if (c.eventBoard) box.userData.eventBoard = true;
      if (c.plant) box.userData.plant = { x: (c.x0 + c.x1) / 2, z: (c.z0 + c.z1) / 2, style: c.canStyle ?? 0, aimY: 0.22 };
      hitGroup.add(box);
    }
    for (const p of PORTALS) {
      // 문짝 크기만 — 멀리서·옆에서 넓게 잡히지 않게
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(p.w, 2.1, Math.max(0.2, p.d + 0.06)),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      box.position.set(p.x, 1.05, p.z);
      box.rotation.y = p.ry;
      box.userData.portal = p;
      hitGroup.add(box);
    }
    const cs = coffeeSpot();
    if (cs && currentSpaceId() === 'hub') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.36, 0.3), new THREE.MeshBasicMaterial({ visible: false }));
      box.position.set(cs.x, cs.y + 0.18, cs.z);
      box.rotation.y = COUNTER.ry;
      box.userData.coffee = true;
      hitGroup.add(box);
    }
    if (isPresent(COUNTER)) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), new THREE.MeshBasicMaterial({ visible: false }));
      box.position.set(COUNTER.x + 0.1, COUNTER.h + 0.14, COUNTER.z - 0.1);
      box.userData.plant = { x: COUNTER.x + 0.1, z: COUNTER.z - 0.1, style: 3, aimY: COUNTER.h + 0.1 };
      hitGroup.add(box);
    }
    if (isPresent(SCREEN) && SCREEN.w > 0.1) {
      const y = 0.55 + SCREEN.h / 2;
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, SCREEN.h + 0.12, SCREEN.w + 0.12),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      box.position.set(SCREEN.x, y, SCREEN.z);
      box.rotation.y = SCREEN.ry;
      box.userData.screen = true;
      hitGroup.add(box);
    }
    hitGroup.updateMatrixWorld(true);
  }
  rebuildHits();

  let switchingSpace = false;
  async function enterSpace(to: SpaceId, via?: PortalDef): Promise<void> {
    if (switchingSpace || to === currentSpaceId() || focus.active) return;
    if (cinemaWatch.active) setCinemaWatch(false);
    if (postitWall.active) setPostitWall(false);
    switchingSpace = true;
    if (movement.reading) {
      movement.setReading(false);
      me.setReadingBook(null);
    }
    movement.stop();
    store.setActiveSpace(to);
    applyLayout(to);
    store.floor = store.spaces[to].floor;
    movement.setSpace(new NavGrid(), [...SEATS]);
    rebuildHits();
    const spawn = SPAWN;
    movement.place(spawn.x, spawn.z, spawn.ry);
    follow.yaw = spawn.ry + Math.PI;
    follow.fitToSpace(true);
    follow.follow(me.root.position, true);
    refreshNpcs();
    hud.setRoomName(spaceLabel(to));
    portalPromptIgnoreUntil = performance.now() + 2000;
    portalPromptFor = null;
    // 공간마다 presence 채널을 나눠 다른 방 사람과 겹치지 않게
    presence.disconnect();
    for (const a of crowd.list('peer')) crowd.remove(a.id);
    peers = new Map();
    hud.setCount(1);
    try {
      const admission = await connect();
      if (admission === 'full') {
        toasts.show(`${spaceLabel(to)} 자리가 다 찼어요. 잠시 뒤에 다시 와 주세요`);
        switchingSpace = false;
        if (to !== 'hub') await enterSpace('hub');
        return;
      }
      toasts.show(to === 'hub' ? `${spaceLabel(to)}으로 돌아왔어요` : `${spaceLabel(to)}에 들어왔어요`);
      if (to === 'cinema') toasts.show('스크린을 누르면 영화가 시작돼요');
      // 1인 작업실은 들어오면 바로 의자로 가서 앉는다
      if (to === 'solo') {
        const chair = SEATS.find((x) => x.id === 'solo-1');
        if (chair) movement.goSit(chair);
      }
      pushState(true);
      syncPeers();
    } finally {
      switchingSpace = false;
      void via;
    }
  }

  const ray = new THREE.Raycaster();
  const ring = makeRing();
  scene.add(ring.mesh);
  /** 화분까지 걸어간 뒤 물을 줄 자리 */
  let waterAt: { x: number; z: number; style: number; aimY: number } | null = null;
  let stepT = 0;
  /** 확인용(?keeper=test): 책방지기가 바로 서가를 돌기 시작한다 */
  const keeperTest = new URLSearchParams(location.search).get('keeper') === 'test';

  function pourOn(plant: { x: number; z: number; style?: number; aimY?: number }, dist: number): void {
    me.avatar.anim.water(plant.style ?? 0, dist, plant.aimY ?? 0.22);
  }

  function startWatering(plant: { x: number; z: number; style?: number; aimY?: number }): void {
    const p = me.root.position;
    const dx = p.x - plant.x;
    const dz = p.z - plant.z;
    const dist = Math.hypot(dx, dz) || 1;
    const face = Math.atan2(plant.x - p.x, plant.z - p.z);
    if (dist < 0.95 && !movement.moving && !movement.seat) {
      me.root.rotation.y = face;
      pourOn(plant, dist);
      waterAt = null;
      pushState(true);
      return;
    }
    const stand = 0.62;
    const dest = movement.grid.nearestFree({
      x: plant.x + (dx / dist) * stand,
      z: plant.z + (dz / dist) * stand,
    }) ?? { x: plant.x + (dx / dist) * stand, z: plant.z + (dz / dist) * stand };
    const got = movement.walkTo(dest);
    if (got) {
      waterAt = { x: plant.x, z: plant.z, style: plant.style ?? 0, aimY: plant.aimY ?? 0.22 };
      ring.show(got.x, got.z);
      pushState(true);
    } else if (dist < 1.7) {
      me.root.rotation.y = face;
      pourOn(plant, dist);
      waterAt = null;
      pushState(true);
    }
  }

  function openBookPeek(actor: Actor): boolean {
    const book = actor.book?.title
      ? actor.book
      : actor.bookTitle
        ? { title: actor.bookTitle, author: '', publisher: '', coverUrl: null }
        : null;
    if (!book) return false;
    bookPeek.open({
      nickname: actor.nickname || '독자',
      book,
      blurb: actor.bookBlurb,
    });
    return true;
  }

  function openPosterLink(url: string, msg: string): void {
    toasts.show(msg);
    window.open(url, '_blank', 'noopener');
  }

  /** 허브 벽 포스터 클릭. 책 배지 HTML이 화면에서 겹쳐도 포스터를 우선한다. */
  function tryOpenPosterAt(clientX: number, clientY: number): boolean {
    if (currentSpaceId() !== 'hub') return false;
    const posterHits = store.spaces.hub.poster?.hits;
    if (!posterHits?.length) return false;
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    ray.setFromCamera(ndc, camera);
    const posterPick = posterHits.find((h) => ray.intersectObject(h.mesh, false).length);
    if (!posterPick) return false;
    openPosterLink(posterPick.url, posterPick.toast);
    return true;
  }

  const badgeHits = new BookBadgeHits(ui, (actorId, clientX, clientY) => {
    if (focus.active || anySheetOpen()) return;
    // 서점지기 책 배지가 카운터 뒤 포스터를 가려도 포스터 링크가 되게
    if (tryOpenPosterAt(clientX, clientY)) return;
    const actor = crowd.get(actorId);
    if (actor) openBookPeek(actor);
  });

  function clickAt(clientX: number, clientY: number): void {
    if (focus.active || cinemaWatch.active || postitWall.active || anySheetOpen()) return;
    const rect = canvas.getBoundingClientRect();
    // 벽 포스터는 머리 위 책 배지·서점지기보다 먼저(배지 오버레이가 가려도 링크 가능)
    if (tryOpenPosterAt(clientX, clientY)) return;
    // 머리 위 책 배지: 화면 좌표 히트(오버레이 레이어·빌보드 뒷면 문제 없음)
    const badgeActor = crowd.pickBookBadge(clientX, clientY, camera, rect);
    if (badgeActor && openBookPeek(badgeActor)) return;
    const keeperHead = keeperHeadScreen(clientX, clientY, rect);
    if (keeperHead?.hit) {
      keeperGuide.toggle();
      return;
    }
    // 안내 말풍선이 열린 동안 바닥 클릭으로 걸어가지 않음(모바일 오탭 방지)
    if (keeperGuide.active) return;
    if (cat?.hit(clientX, clientY, camera, rect)) {
      cat.pet();
      return;
    }

    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    ray.setFromCamera(ndc, camera);
    const snowman = currentSpaceId() === 'hub' ? store.spaces.hub.snowman : null;
    if (snowman && ray.intersectObject(snowman.hit, false).length) {
      // 책 눈사람: 통통 뛰며 크리스마스 인사
      sfx.play('jingle');
      snowman.poke();
      return;
    }
    const curationHits = currentSpaceId() === 'hub' ? store.spaces.hub.curation?.hits : undefined;
    if (curationHits) {
      // 매대의 책·안내판이 직접 보이면 가장 가까운 것을 연다(매대 자체 충돌 상자는 무시)
      let best: { shelf: string; index: number; d: number } | null = null;
      for (const h of curationHits) {
        const ih = ray.intersectObject(h.mesh, false)[0];
        if (ih && (!best || ih.distance < best.d)) best = { shelf: h.shelf, index: h.index, d: ih.distance };
      }
      if (best) {
        sfx.play('page');
        curationSheet.open(best.shelf, best.index);
        return;
      }
    }
    const boardMesh = store.eventBoard?.hitMesh;
    const targets = boardMesh && currentSpaceId() === 'hub'
      ? [boardMesh, ...hitGroup.children, store.floor]
      : [...hitGroup.children, store.floor];
    const hits = ray.intersectObjects(targets, false);
    if (!hits.length) return;
    // 보드·스크린·문·의자처럼 상호작용 가능한 히트를 일반 가구 충돌보다 우선
    const pick = hits.find((h) => {
      const u = h.object.userData;
      return !!(u.eventBoard || u.screen || u.plant || u.coffee || (u.portal && portalUsable(u.portal as PortalDef)) || (u.seats && (u.seats as string[]).length));
    }) ?? hits[0];
    if (pick.object.userData.screen) {
      setCinemaWatch(true);
      return;
    }
    if (pick.object.userData.eventBoard) {
      setPostitWall(true);
      return;
    }
    if (pick.object.userData.coffee) {
      goCounter();
      return;
    }
    coffeeAt = false;
    const portal = pick.object.userData.portal as PortalDef | undefined;
    if (portal) {
      if (portalUsable(portal)) askEnterPortal(portal);
      return;
    }
    const plant = pick.object.userData.plant as { x: number; z: number; style?: number; aimY?: number } | undefined;
    if (plant) {
      startWatering(plant);
      return;
    }
    waterAt = null;
    const seats = pick.object.userData.seats as string[] | null | undefined;
    if (seats) {
      const seat = movement.sitNear({ x: pick.point.x, z: pick.point.z }, seats) ?? movement.sitNear({ x: pick.point.x, z: pick.point.z });
      if (!seat) toasts.show('빈 자리가 없어요');
      else ring.show(seat.x, seat.z);
    } else {
      const dest = movement.walkTo({ x: pick.point.x, z: pick.point.z });
      if (dest) ring.show(dest.x, dest.z);
    }
    pushState(true);
  }

  const input = new CanvasInput(canvas, {
    click: clickAt,
    drag: (dx, dy) => {
      if (!fixedCam) follow.rotate(dx, dy);
    },
    zoom: (f) => {
      if (!fixedCam && !follow.focused) follow.zoom(f);
    },
  });

  // 책 배지·보드·스크린 위에 올리면 포인터로 클릭 가능함을 알린다
  canvas.addEventListener('pointermove', (e) => {
    if (focus.active || cinemaWatch.active || postitWall.active || anySheetOpen()) {
      canvas.style.cursor = '';
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    ray.setFromCamera(ndc, camera);
    const posterMeshes = currentSpaceId() === 'hub' ? store.spaces.hub.poster?.hits.map((h) => h.mesh) : undefined;
    if (posterMeshes) {
      const ph = ray.intersectObjects([...posterMeshes, ...hitGroup.children], false);
      if (ph[0] && posterMeshes.includes(ph[0].object as THREE.Mesh)) {
        canvas.style.cursor = 'pointer';
        return;
      }
    }
    if (crowd.pickBookBadge(e.clientX, e.clientY, camera, rect)) {
      canvas.style.cursor = 'pointer';
      return;
    }
    if (!keeperGuide.active && keeperHeadScreen(e.clientX, e.clientY, rect)?.hit) {
      canvas.style.cursor = 'pointer';
      return;
    }
    const snowHit = currentSpaceId() === 'hub' ? store.spaces.hub.snowman?.hit : undefined;
    if (snowHit && ray.intersectObject(snowHit, false).length) {
      canvas.style.cursor = 'pointer';
      return;
    }
    const curMeshes = currentSpaceId() === 'hub' ? store.spaces.hub.curation?.hits.map((h) => h.mesh) : undefined;
    if (curMeshes?.some((m) => ray.intersectObject(m, false).length)) {
      canvas.style.cursor = 'pointer';
      return;
    }
    if (currentSpaceId() === 'hub') {
      const board = store.eventBoard?.hitMesh;
      const boardTargets = board ? [board, ...hitGroup.children] : hitGroup.children;
      const bh = ray.intersectObjects(boardTargets, false);
      if (bh.some((h) => h.object.userData.eventBoard)) {
        canvas.style.cursor = 'pointer';
        return;
      }
    }
    if (isPresent(SCREEN) && SCREEN.w > 0.1) {
      const hits = ray.intersectObjects(hitGroup.children, false);
      if (hits[0]?.object.userData.screen) {
        canvas.style.cursor = 'pointer';
        return;
      }
    }
    const plantHits = ray.intersectObjects(hitGroup.children, false);
    if (plantHits.some((h) => h.object.userData.plant || h.object.userData.coffee)) {
      canvas.style.cursor = 'pointer';
      return;
    }
    canvas.style.cursor = '';
  });
  canvas.addEventListener('pointerleave', () => {
    canvas.style.cursor = '';
  });

  addEventListener('keydown', (e) => {
    if (isTyping(e) || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Escape') {
      // 시트가 열려 있으면 시트를 먼저 닫는다(포커스가 시트 밖에 있어도)
      if (anySheetOpen()) closeOpenSheet();
      else if (keeperGuide.active) keeperGuide.close();
      else if (postitWall.active) setPostitWall(false);
      else if (cinemaWatch.active) setCinemaWatch(false);
      else if (focus.active) setFocus(false);
      return;
    }
    if (anySheetOpen() || cinemaWatch.active || postitWall.active) return;
    if (e.key === '1') nod();
    else if (e.key === '2') toggleBook();
    else if (e.key === '3') setFocus(!focus.active);
    else if (e.key === '4') sitDown();
    else if (e.key === '5') sipDrink();
    else if (e.key === 'v' || e.key === 'V' || e.key === 'ㅍ') {
      setFirstPerson(!follow.firstPerson, true);
    }
  });

  // ---------- 품질 ----------
  function applyQuality(level: QualityLevel): void {
    q = profileFor(level);
    renderer.setPixelRatio(q.pixelRatio);
    renderer.setSize(innerWidth, innerHeight, false);
    store.lighting.applyQuality(q);
    applyWeather();
    fx.dispose();
    fx = buildPostFx(renderer, scene, camera, q);
    fx.setSize(innerWidth, innerHeight);
  }

  const onResize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    if (fixedCam) applyPreset(camera, fixedCam);
    else camera.updateProjectionMatrix();
    fitLook();
    fx.setSize(innerWidth, innerHeight);
  };
  addEventListener('resize', onResize);
  fx.setSize(innerWidth, innerHeight);

  // ---------- 연결 ----------
  await loading.begin('연결');
  wirePresence(presence);
  const admission = await connect();
  if (admission === 'full') {
    hud.root.hidden = true;
    const full = document.getElementById('full')!;
    const limit = capacityForSpace(currentSpaceId());
    document.getElementById('full-copy')!.innerHTML = `지금은 ${limit}명이 모두 모였어요.<br />누군가 나가면 다시 들어올 수 있어요.`;
    full.hidden = false;
    const back = document.getElementById('full-back')!;
    back.addEventListener('click', () => location.assign(location.pathname));
    await loading.finish(reducedMotion());
    back.focus();
    return;
  }
  // 먼저 온 사람이 서 있는 자리와 겹치지 않는 시작 자리로
  if (!startSeat && peers.size) {
    const taken = [...peers.values()].map((p) => p.position);
    const free = SPAWNS.find((sp) => taken.every(([x, , z]) => Math.hypot(x - sp.x, z - sp.z) > 0.6)) ?? SPAWNS[parseInt(myId.slice(0, 4), 16) % SPAWNS.length];
    movement.place(free.x, free.z, free.ry);
    follow.yaw = free.ry + Math.PI;
    follow.follow(me.root.position, true);
    pushState(true);
  }

  // 뒤로가기 캐시(bfcache)로 돌아오면 pagehide 때 끊은 연결을 다시 붙인다
  addEventListener('pageshow', (e) => {
    if (!e.persisted || switchingSpace) return;
    presence.disconnect();
    for (const a of crowd.list('peer')) crowd.remove(a.id);
    peers = new Map();
    hud.setCount(1);
    void connect().then((r) => {
      if (r === 'full') toasts.show('자리가 다 차서 지금은 혼자 둘러보는 중이에요');
      else pushState(true);
    });
  });

  // ---------- 루프 ----------
  let wasSeated = false;
  const loop = new Loop(() => fx.render(), renderer, params.debug);
  loop.add((dt, t) => {
    store.exterior.update(dt);
    store.windowRain.update(dt);
    if (settings.keyboardMove && !anySheetOpen() && !focus.active) {
      const ax = input.moveAxis();
      movement.keyInput.set(ax.x, ax.y);
    } else {
      movement.keyInput.set(0, 0);
    }
    movement.cameraYaw = follow.viewYaw;
    movement.update(dt);
    if (waterAt && !movement.moving) {
      const p = me.root.position;
      const dx = waterAt.x - p.x;
      const dz = waterAt.z - p.z;
      if (Math.hypot(dx, dz) < 1.5) {
        me.root.rotation.y = Math.atan2(dx, dz);
        me.avatar.anim.water(waterAt.style, Math.hypot(dx, dz), waterAt.aimY);
        pushState(true);
      }
      waterAt = null;
    }
    if (coffeeAt && !movement.moving) {
      coffeeAt = false;
      const cs = coffeeSpot();
      if (cs) {
        me.root.rotation.y = Math.atan2(cs.x - me.root.position.x, cs.z - me.root.position.z);
        pushState(true);
        openCounter();
      }
    }
    // 마루 발소리(내 걸음만, 작게)
    if (movement.moving && !movement.seat) {
      stepT -= dt;
      if (stepT <= 0) {
        sfx.play('step');
        stepT = 0.36;
      }
    } else stepT = 0.12;
    updateTableCup(dt);
    // 클릭 경로로 걷는 동안은 경로를 한 번 보냈으므로 위치를 계속 보내지 않는다.
    // 앉기·일어나기는 시작·끝·자세가 바뀔 때만(movement가 알려 준다), 키보드 걷기만 계속 보낸다.
    if (movement.steering) pushState();
    if (!fixedCam) {
      // 1인칭: 앉으면 눈높이를 낮추고, 막 앉았을 때 자리 앞쪽(탁자)을 보게 시선을 돌린다
      const seated = !!movement.seat;
      follow.eyeHeight = seated ? FP_EYE_SIT : FP_EYE_STAND;
      if (follow.firstPerson && seated !== wasSeated) {
        if (seated) {
          follow.yaw = me.root.rotation.y + Math.PI;
          follow.lookPitch = 0.2;
        } else follow.lookPitch = 0.1;
      }
      wasSeated = seated;
      follow.nod = me.avatar.anim.view.bow * 0.3;
      follow.follow(me.root.position);
      follow.update(dt);
    }
    // 1인칭에서는 내 아바타를 그리지 않는다(읽기 모드 구도·확인용 카메라일 때는 보인다)
    const eyeView = follow.firstPerson && !fixedCam && !lookCam && !meCam && !catCam && follow.focusAmount < 0.04;
    if (!catCam) me.root.visible = !eyeView;
    fpHands.update(me.avatar.anim.view, eyeView, t);
    crowd.update(dt, t, camera);
    updateKeeperFacing(npcs, t, dt);
    keeperCart.visible = currentSpaceId() === 'hub' && !!findKeeper(npcs)?.actor.root.visible;
    updateKeeperPatrol(
      npcs, t, dt, movement.grid, currentSpaceId(),
      keeperTest ? 6 : undefined,
      keeperTest ? 70 : undefined,
    );
    keeperGuide.update(dt);
    {
      const uiRect = ui.getBoundingClientRect();
      const canvasRect = canvas.getBoundingClientRect();
      if (keeperGuide.active) {
        const head = keeperHeadScreen();
        if (head) {
          keeperGuide.setScreenPos(
            head.x + (canvasRect.left - uiRect.left),
            head.y + (canvasRect.top - uiRect.top),
            uiRect.width,
            uiRect.height,
            true,
          );
        } else {
          keeperGuide.setScreenPos(0, 0, uiRect.width, uiRect.height, false);
        }
        if (currentSpaceId() !== 'hub') keeperGuide.close();
      }
    }
    maybeKeeperCounterAttend(dt);
    cat?.update(dt, t, camera);
    store.spaces.hub.snowman?.update(dt, t);
    if (catCam && cat) {
      const p = cat.root.position;
      camera.position.set(p.x + catCam[0], p.y + catCam[1], p.z + catCam[2]);
      camera.lookAt(p.x, p.y + 0.16, p.z);
    }
    if (lookCam) {
      camera.position.set(lookCam[0], lookCam[1], lookCam[2]);
      camera.lookAt(lookCam[3], lookCam[4], lookCam[5]);
    }
    if (meCam) {
      const p = me.root.position;
      camera.position.set(p.x + meCam[0], p.y + meCam[1], p.z + meCam[2]);
      camera.lookAt(p.x, p.y + 0.55, p.z);
    }
    badgeHits.sync(crowd, camera, canvas, !focus.active && !cinemaWatch.active && !postitWall.active && !anySheetOpen());
    ring.update(dt);
    {
      const p = me.root.position;
      store.updatePortals(t, { x: p.x, z: p.z, ry: lookYaw(), space: currentSpaceId() });
    }
    // 포털은 문 클릭으로만(근접 자동 팝업 없음). 1인실만 문 바로 앞에서 안내.
    if (!focus.active && !cinemaWatch.active && !postitWall.active && !anySheetOpen() && performance.now() > portalPromptIgnoreUntil) {
      if (currentSpaceId() === 'solo') {
        const p = me.root.position;
        for (const portal of PORTALS) {
          if (!portalUsable(portal)) continue;
          if (Math.hypot(p.x - portal.x, p.z - portal.z) < 0.55) {
            if (portalPromptFor !== portal.to) askEnterPortal(portal);
            break;
          }
        }
      }
    }
    // 창가 포스트잇 보드 근처면 한 번 안내
    if (
      currentSpaceId() === 'hub'
      && store.eventBoard
      && !focus.active
      && !cinemaWatch.active
      && !postitWall.active
      && !anySheetOpen()
      && !boardHintShown
      && isPresent(EVENT_BOARD)
    ) {
      const p = me.root.position;
      if (Math.hypot(p.x - EVENT_BOARD.x, p.z - EVENT_BOARD.z) < 1.6) {
        boardHintShown = true;
        toasts.show('보드를 누르면 포스트잇을 남길 수 있어요', {
          duration: 5000,
          kind: 'guide',
          action: { label: '열기', onClick: () => setPostitWall(true) },
        });
      }
    }
  });
  loop.start();

  if (params.autoread) setFocus(true);

  // 테스트·디버그용 조회 창구(상태 읽기와 간단한 조작만)
  (window as unknown as { __BBOOKS: unknown }).__BBOOKS = {
    me: () => myState(),
    toasts: () => [...toasts.log],
    peers: () => [...peers.values()].map((p) => ({ id: p.id, nickname: p.nickname, state: p.state, seatId: p.seatId, book: p.book })),
    visiblePeerAvatars: () => crowd.list('peer').filter((a) => a.root.visible && a.root.parent).map((a) => ({ id: a.id, nickname: a.nickname, nameplate: !!a.nameplate?.mesh.visible })),
    /** 다른 방문객이 이 화면에서 실제로 그려지는 위치(동기화 검증용) */
    peerPositions: () => crowd.list('peer').map((a) => ({ id: a.id, x: a.root.position.x, z: a.root.position.z })),
    cat: () => (cat ? { mode: cat.mood, x: cat.root.position.x, y: cat.root.position.y, z: cat.root.position.z, visible: cat.root.visible } : null),
    teleport: (x: number, z: number, ry = 0) => movement.place(x, z, ry),
    catCam: (o: [number, number, number] | null) => { catCam = o; me.root.visible = !o; if (me.nameplate) me.nameplate.mesh.visible = !o; },
    meCam: (o: [number, number, number] | null) => { meCam = o; },
    lookCam: (o: [number, number, number, number, number, number] | null) => { lookCam = o; },
    /** 확인용: 위에서 내려다볼 때 천장을 숨긴다 */
    showCeiling: (on: boolean) => scene.traverse((o) => { if (o.name === 'merged:ceiling') o.visible = on; }),
    catDo: (kind: string) => cat?.perform(kind),
    catForce: (mode: Parameters<Cat['force']>[0], dur?: number) => cat?.force(mode, dur),
    npcCount: () => npcs.filter((n) => n.actor.root.visible).length,
    sound: () => amb.status(),
    bgm: () => bgm.status(),
    openBoard: () => setPostitWall(true),
    weather: () => weather,
    /** 장면이 쓰는 텍스처 중 가장 큰 변의 길이(성능 예산: 1024px 이하) */
    maxTextureSize: () => {
      let max = 0;
      scene.traverse((o) => {
        const mats = (o as THREE.Mesh).material;
        for (const m of Array.isArray(mats) ? mats : mats ? [mats] : []) {
          for (const v of Object.values(m)) {
            const img = v instanceof THREE.Texture ? (v.image as { width?: number; height?: number } | null) : null;
            if (img?.width) max = Math.max(max, img.width, img.height ?? 0);
          }
        }
      });
      return max;
    },
    peekBook: (title: string, author: string, publisher: string) => bookPeek.open({ nickname: '써든리 매니저', book: { title, author, publisher, coverUrl: null } as never }),
    sipNow: (kind: Parameters<typeof me.avatar.anim.sip>[0]) => me.avatar.anim.sip(kind),
    walkTo: (x: number, z: number) => movement.walkTo({ x, z }),
    keeper: () => { const k = findKeeper(npcs); return k ? { phase: k.patrolPhase ?? 'read', x: k.actor.root.position.x, z: k.actor.root.position.z, held: !!k.cartHeld, tidy: k.tidyUntil !== undefined, cart: [round(keeperCart.position.x), round(keeperCart.position.z)] } : null; },
    greet: (k: GreetKind) => greet(k),
    openBook: () => { applyBook(bookForAuto(), false); movement.setReading(true); pushState(true); },
    counter: () => goCounter(),
    order: (k: DrinkKind) => orderDrink(k),
    cup: () => (myCup ? { ...myCup, onTable: tableCup.group.visible, spot: cupSpot } : null),
    space: () => currentSpaceId(),
    enterSpace: (id: SpaceId) => enterSpace(id),
    sit: (id: string) => {
      const s = SEATS.find((x) => x.id === id);
      return s ? movement.goSit(s) : false;
    },
    clickAt,
    /** 시험용: 이 화면 점을 누르면 (가구·책이 아니라) 바닥이 잡히는지. 잡히면 그 바닥 좌표 */
    floorAt: (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1), camera);
      const extra = (store.spaces.hub.curation?.hits ?? []).map((h) => h.mesh);
      const hit = ray.intersectObjects([...extra, ...hitGroup.children, store.floor], false)[0];
      return hit && hit.object === store.floor ? { x: hit.point.x, z: hit.point.z } : null;
    },
    project: (x: number, y: number, z: number) => {
      const v = new THREE.Vector3(x, y, z).project(camera);
      return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
    },
    camPresets: CAM_PRESETS,
    seats: () => SEATS.map((s) => ({ id: s.id, x: s.x, z: s.z, y: s.y })),
    placeAtSeat: (id: string) => {
      const s = SEATS.find((x) => x.id === id);
      if (s) {
        movement.sitImmediately(s);
        placeAtSeat(me, s);
      }
    },
    postits: () => postitStore.list(),
    openPostitWall: () => setPostitWall(true),
    openCuration: (i: number, shelf = 'award') => curationSheet.open(shelf, i),
    pokeSnowman: () => store.spaces.hub.snowman?.poke(),
  };

  // 첫 프레임(그림자 포함)이 그려진 뒤 로딩을 걷고 준비 완료 표시
  await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
  await loading.finish(reducedMotion());
  window.__BBOOKS_READY = true;
  console.info(`[bbooks] 품질 ${q.level}, 책 ${store.stats.books}권, NPC ${npcs.length}명, ${presenceMode} 모드`);
  // 입장 직후 서점지기 눈인사(한 번)
  window.setTimeout(() => maybeKeeperEntryGreet(), 900);
  // 문을 열고 들어설 때 문 종(소리를 켠 경우에만 들린다)
  window.setTimeout(() => sfx.play('bell'), 300);
}

const round = (v: number) => Math.round(v * 1000) / 1000;

/** 목적지 표시: 바닥에 작은 링이 0.5초간 퍼진다. */
function makeRing() {
  const mat = new THREE.MeshBasicMaterial({ color: 0xffe2b0, transparent: true, opacity: 0, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.13, 40).rotateX(-Math.PI / 2), mat);
  mesh.layers.set(OVERLAY_LAYER);
  mesh.renderOrder = 5;
  let t = 1;
  return {
    mesh,
    show(x: number, z: number) {
      mesh.position.set(x, 0.01, z);
      t = 0;
    },
    update(dt: number) {
      if (t >= 1) {
        mat.opacity = 0;
        return;
      }
      t = Math.min(1, t + dt / 0.5);
      mesh.scale.setScalar(1 + t * 1.6);
      mat.opacity = 0.9 * (1 - t);
    },
  };
}
