import '@fontsource/noto-serif-kr/500.css';
import '@fontsource/noto-serif-kr/700.css';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './style.css';

import { startApp } from './app';
import { checkManagerCode, loadManagerSession, saveManagerSession } from './core/manager';
import { readParams } from './core/params';
import { warmHometownDong } from './net/nickname';
import { registerServiceWorker } from './pwa/register';
import { createEntrance } from './ui/entrance';
import { LoadingScreen } from './ui/loading';
import { fetchBucheonWeather, weatherAria } from './weather/bucheon';

// 닉네임용 동네(동) — IP로 대략 추정(실패 시 경인 랜덤). 시작 화면에 미리 워밍.
void warmHometownDong();

declare global {
  interface Window {
    __BBOOKS_READY?: boolean;
  }
}

registerServiceWorker();

const params = readParams();
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = document.getElementById('scene') as HTMLCanvasElement;
const startEl = document.getElementById('start')!;
const gateEl = document.getElementById('manager-gate')!;
const codeInput = document.getElementById('manager-code') as HTMLInputElement;
const gateError = document.getElementById('manager-gate-error')!;

// 캔버스 설명만 부천 날씨에 맞춘다(시작 문구는 고정)
void fetchBucheonWeather(params.weather).then((w) => {
  canvas.setAttribute('aria-label', weatherAria(w.kind));
});

let entered = false;
let asManager = loadManagerSession();

// 시작 화면 입구 장면(지하 계단 → 복도 → 초록 문). 자동 시작·WebGL 실패 때는 없이 진행
const entrance = params.autostart ? null : createEntrance(startEl);

if (params.debug && entrance) (window as unknown as { __entrance?: unknown }).__entrance = entrance;

async function enter(): Promise<void> {
  if (entered) return;
  entered = true;
  gateEl.hidden = true;
  if (entrance && !reducedMotion) {
    // 계단을 내려가 문으로 들어가는 연출. 화면을 한 번 더 누르면 건너뛴다.
    startEl.classList.add('is-opening');
    const skip = () => entrance.skip();
    startEl.addEventListener('pointerdown', skip);
    await entrance.play();
    startEl.removeEventListener('pointerdown', skip);
  }
  const loading = new LoadingScreen();
  loading.show();
  startEl.hidden = true;
  entrance?.dispose();
  await startApp(params, canvas, loading, reducedMotion, { manager: asManager });
}

function openManagerGate(): void {
  if (entered) return;
  gateError.hidden = true;
  codeInput.value = '';
  gateEl.hidden = false;
  requestAnimationFrame(() => codeInput.focus());
}

function closeManagerGate(): void {
  gateEl.hidden = true;
  gateError.hidden = true;
  codeInput.value = '';
}

function submitManagerCode(): void {
  if (!checkManagerCode(codeInput.value)) {
    gateError.hidden = false;
    codeInput.select();
    return;
  }
  asManager = true;
  saveManagerSession(true);
  closeManagerGate();
  void enter();
}

document.getElementById('start-enter')!.addEventListener('click', () => {
  asManager = false;
  saveManagerSession(false);
  void enter();
});
// 가오픈 N일차(2026-11-03 = 1일차, 한국 날짜 기준)
{
  const kst = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  const days = Math.round((Date.parse(kst) - Date.parse('2026-11-03')) / 86400000) + 1;
  const el = document.getElementById('start-day');
  if (el && days >= 1) el.textContent = `가오픈 ${days}일차`;
}

document.getElementById('start-manager')!.addEventListener('click', (e) => {
  e.preventDefault();
  e.stopPropagation();
  openManagerGate();
});
document.getElementById('manager-cancel')!.addEventListener('click', () => closeManagerGate());
document.getElementById('manager-enter')!.addEventListener('click', () => submitManagerCode());
codeInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    submitManagerCode();
  } else if (e.key === 'Escape') {
    closeManagerGate();
  }
});

if (params.autostart) void enter();
