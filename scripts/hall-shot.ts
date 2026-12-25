// 메인 홀 확인용 캡처. 떠 있는 개발 서버(기본 http://localhost:5191)에 붙어 여러 시점을 찍는다.
// 사용: npx tsx scripts/hall-shot.ts <저장 폴더> [시점 이름...]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const BASE = process.env.BBOOKS_URL ?? 'http://localhost:5191';
const OUT = resolve(process.argv[2] ?? 'docs/screens/hall');
const only = process.argv.slice(3);
type Cam = [number, number, number, number, number, number];
const VIEWS: Record<string, Cam> = {
  top: [0, 13.5, 0.01, 0, 0, 0],
  entry: [0.2, 1.7, 4.7, -0.3, 1.0, 0],
  center: [0.4, 1.9, 0.4, -4, 0.9, -3.6],
  deck: [-1.2, 1.7, -0.9, -4.6, 0.8, -4.2],
  tableR: [1.6, 1.8, 1.4, 4.6, 0.8, -1.0],
  tableL: [-1.6, 1.8, 1.6, -4.8, 0.8, -0.9],
  bar: [0.2, 1.8, -0.6, 3.0, 1.3, -5],
  lounge: [2.6, 1.8, 1.2, 6.2, 0.7, 3.8],
  counter: [0.6, 1.8, 1.4, -2.8, 1.0, 4.6],
  back: [5.8, 2.2, -3.6, -2, 0.8, 3],
  islands: [0.2, 2.3, 4.2, 0.2, 0.7, 0.4],
  xmas: [2.25, 1.65, 3.3, 1.9, 0.95, 1.9],
  yearend: [-1.35, 1.65, 0.85, -1.6, 0.95, -0.6],
  newbooks: [-4.55, 1.6, 4.0, -4.75, 0.95, 2.6],
};

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors: string[] = [];
const stats: Record<string, string> = {};
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${BASE}/?autostart=1&debug=1&presence=off&seed=1&npc=1&quality=medium`);
await page.waitForFunction(() => (window as unknown as { __BBOOKS_READY?: boolean }).__BBOOKS_READY === true, null, { timeout: 180_000 });
await page.waitForTimeout(2500);
mkdirSync(OUT, { recursive: true });
// 위에서 볼 때는 천장을 숨긴다
for (const [name, cam] of Object.entries(VIEWS)) {
  if (only.length && !only.includes(name)) continue;
  await page.evaluate(([c, top]) => {
    const w = window as unknown as { __BBOOKS: { lookCam(o: unknown): void; showCeiling?(on: boolean): void } };
    w.__BBOOKS.lookCam(c);
    w.__BBOOKS.showCeiling?.(!top);
  }, [cam, name === 'top'] as const);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 80 });
  stats[name] = await page.evaluate(() => [...document.querySelectorAll('body *')].map((e) => (e.children.length ? '' : e.textContent ?? '')).find((t) => /tris/.test(t)) ?? '');
}
console.log(JSON.stringify({ out: OUT, errors, stats }));
await browser.close();
