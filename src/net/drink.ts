// 카운터에서 받는 한 잔: 커피·차·물. 한 번 누르면 한 모금. 타이밍은 animations.ts와 공유한다.

export type DrinkKind = 'water' | 'coffee' | 'tea';

export const DRINK_OPTIONS: { id: DrinkKind; label: string; hint: string; color: string }[] = [
  { id: 'coffee', label: '핸드드립 커피', hint: '천천히 내려 빈티지 잔에 담아요', color: '#3b2414' },
  { id: 'tea', label: '따뜻한 차', hint: '김이 오르는 찻잔으로', color: '#b98a3a' },
  { id: 'water', label: '물 한 잔', hint: '가볍게 목을 축여요', color: '#bcd9e6' },
];

/** 마시기 모션 타이밍(초). 커피·차는 세 번, 길게 음미. */
export const DRINK_TIMING = {
  waterRaise: 0.38,
  waterGulp: 2.9,
  waterLower: 0.42,
  raise: 0.65,
  lower: 0.6,
  sipUp: 0.7,
  sipTip: 1.15,
  sipDown: 0.7,
  coffeePause: 1.7,
  teaPause: 1.9,
  coffeeSips: 1,
  teaSips: 1,
} as const;

function multiSipDuration(sips: number, pause: number): number {
  const { raise, lower, sipUp, sipTip, sipDown } = DRINK_TIMING;
  const cycle = sipUp + sipTip + sipDown + pause;
  return raise + sips * cycle - pause + lower;
}

/** 해당 음료 마시기 모션이 끝날 때까지의 시간(초). */
export function drinkAnimDuration(kind: DrinkKind): number {
  const t = DRINK_TIMING;
  if (kind === 'water') return t.waterRaise + t.waterGulp + t.waterLower;
  if (kind === 'coffee') return multiSipDuration(t.coffeeSips, t.coffeePause);
  return multiSipDuration(t.teaSips, t.teaPause);
}

/** UI 쿨다운(ms). 모션이 끝난 뒤 잠시 여유. */
export function drinkCooldownMs(kind: DrinkKind): number {
  return Math.ceil(drinkAnimDuration(kind) * 1000) + 400;
}

export function drinkLabel(kind: DrinkKind): string {
  return DRINK_OPTIONS.find((d) => d.id === kind)?.label ?? '음료 마시기';
}

/** 한 잔에 담긴 모금 수 */
export function drinkSips(kind: DrinkKind): number {
  return kind === 'water' ? 2 : 5;
}

export function drinkWord(kind: DrinkKind): string {
  return kind === 'water' ? '물' : kind === 'coffee' ? '커피' : '차';
}

export function brewToast(kind: DrinkKind): string {
  if (kind === 'water') return '물을 따르고 있어요';
  if (kind === 'coffee') return '커피를 내리고 있어요…';
  return '차를 우리고 있어요…';
}

export function isDrinkKind(v: unknown): v is DrinkKind {
  return v === 'water' || v === 'coffee' || v === 'tea';
}
