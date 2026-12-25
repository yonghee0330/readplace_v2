// 설정 시트: 그래픽 품질, 닉네임 다시 뽑기, 아바타 색·머리 모양, 모션 줄이기, NPC 독자, 키보드 이동, 소리.
// 바꾸는 즉시 localStorage에 저장하고 앱에 알린다. 매니저는 외형·닉을 잠근다.
import type { QualityLevel } from '../core/params';
import {
  HAIR_STYLES, OUTFIT_COLORS, saveProfile, saveSettings,
  type Profile, type Settings,
} from '../core/storage';
import type { HairStyle } from '../net/presence';
import { characterBlurb, randomNickname, warmHometownDong } from '../net/nickname';
import { Sheet } from './sheet';

const QUALITY_LABEL: Record<Settings['quality'], string> = { auto: '자동', low: '낮음', medium: '보통', high: '높음' };
const HAIR_LABEL: Record<HairStyle, string> = { bangs: '앞머리', bob: '단발', short: '짧은 머리', curtain: '가르마' };

export interface SettingsHandlers {
  quality(q: QualityLevel | 'auto'): void;
  profile(p: Profile): void;
  reducedMotion(v: boolean): void;
  npc(v: boolean): void;
  keyboardMove(v: boolean): void;
  firstPerson(v: boolean): void;
  music(v: boolean): void;
  musicVolume(v: number): void;
}

export class SettingsSheet {
  readonly sheet = new Sheet('설정', 'settings');
  private manager: boolean;

  constructor(
    private settings: Settings,
    private profile: Profile,
    private h: SettingsHandlers,
    autoLevel: QualityLevel,
    opts: { manager?: boolean } = {},
  ) {
    this.manager = !!opts.manager;
    const b = this.sheet.body;
    b.innerHTML = `
      <fieldset class="field">
        <legend>시점</legend>
        <div class="seg" role="radiogroup" aria-label="시점">
          <button type="button" role="radio" data-view="first" aria-checked="false">내 눈으로 보기</button>
          <button type="button" role="radio" data-view="third" aria-checked="false">아바타로 보기</button>
        </div>
        <p class="field-note">내 눈으로 보기는 손님 눈높이에서, 아바타로 보기는 내 아바타를 뒤에서 따라가며 봐요. 화면 위 시점 버튼이나 V 키로도 바꿀 수 있어요.</p>
      </fieldset>
      <fieldset class="field">
        <legend>그래픽 품질</legend>
        <div class="seg" role="radiogroup" aria-label="그래픽 품질">
          ${(['auto', 'low', 'medium', 'high'] as const).map((k) => `<button type="button" role="radio" data-q="${k}" aria-checked="false">${QUALITY_LABEL[k]}${k === 'auto' ? `<small>(${QUALITY_LABEL[autoLevel]})</small>` : ''}</button>`).join('')}
        </div>
      </fieldset>
      ${this.manager ? `
      <div class="field">
        <div class="field-label">매니저 계정</div>
        <div class="nick" aria-live="polite"></div>
        <p class="field-note">써든리 매니저(대표) 전용 아바타예요. 닉네임·외형은 고정입니다.</p>
      </div>` : `
      <div class="field">
        <div class="field-row">
          <div><div class="field-label">닉네임</div><div class="nick" aria-live="polite"></div></div>
          <button type="button" class="btn" data-act="reroll" aria-label="닉네임 다시 뽑기">다시 뽑기</button>
        </div>
        <p class="field-note" data-nick-blurb></p>
      </div>
      <fieldset class="field">
        <legend>아바타 색</legend>
        <div class="swatches" role="radiogroup" aria-label="아바타 색">
          ${OUTFIT_COLORS.map((c, i) => `<button type="button" role="radio" class="swatch" data-color="${c}" style="--c:${c}" aria-label="색 ${i + 1}" aria-checked="false"></button>`).join('')}
        </div>
      </fieldset>
      <fieldset class="field">
        <legend>머리 모양</legend>
        <div class="seg" role="radiogroup" aria-label="머리 모양">
          ${HAIR_STYLES.map((hs) => `<button type="button" role="radio" data-hair="${hs}" aria-checked="false">${HAIR_LABEL[hs]}</button>`).join('')}
        </div>
      </fieldset>`}
      <fieldset class="field">
        <legend>서점 음악</legend>
        <label class="field-row toggle"><span>잔잔한 배경음악</span><input type="checkbox" data-set="music" /></label>
        <div class="field-row volume-row">
          <span class="field-label" id="vol-label">볼륨</span>
          <input type="range" class="volume-slider" data-vol min="0" max="100" step="1" aria-labelledby="vol-label" />
          <span class="volume-value" data-vol-val aria-hidden="true">45</span>
        </div>
        <p class="field-note">상단 소리 버튼을 켠 뒤에 재생돼요.</p>
      </fieldset>
      <label class="field field-row toggle"><span>모션 줄이기</span><input type="checkbox" data-set="reducedMotion" /></label>
      <label class="field field-row toggle"><span>NPC 독자 표시</span><input type="checkbox" data-set="npc" /></label>
      <label class="field field-row toggle"><span>키보드로 걷기 (WASD·방향키)</span><input type="checkbox" data-set="keyboardMove" /></label>
      <p class="field-note">설정은 이 브라우저에만 저장돼요.</p>
      <p class="field-note">창밖 사진: 원미구청 앞 원미동사람들의 거리 © Narubaru7, <a href="https://creativecommons.org/licenses/by/4.0/deed.ko" target="_blank" rel="noopener">CC BY 4.0</a> (<a href="https://commons.wikimedia.org/wiki/File:%EA%B2%BD%EA%B8%B0%EB%8F%84_%EB%B6%80%EC%B2%9C%EC%8B%9C_%EC%9B%90%EB%AF%B8%EA%B5%AC%EC%B2%AD_%EC%95%9E_%EC%9B%90%EB%AF%B8%EB%8F%99%EC%82%AC%EB%9E%8C%EB%93%A4%EC%9D%98_%EA%B1%B0%EB%A6%AC.jpg" target="_blank" rel="noopener">위키미디어 공용</a>), 크기만 줄여 사용</p>`;

    b.querySelectorAll<HTMLButtonElement>('[data-q]').forEach((btn) =>
      btn.addEventListener('click', () => {
        this.settings.quality = btn.dataset.q as Settings['quality'];
        saveSettings(this.settings);
        this.render();
        this.h.quality(this.settings.quality);
      }),
    );
    b.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((btn) =>
      btn.addEventListener('click', () => {
        this.settings.firstPerson = btn.dataset.view === 'first';
        saveSettings(this.settings);
        this.render();
        this.h.firstPerson(this.settings.firstPerson);
      }),
    );
    b.querySelector('[data-act="reroll"]')?.addEventListener('click', () => {
      if (this.manager) return;
      const btn = b.querySelector<HTMLButtonElement>('[data-act="reroll"]');
      if (btn) btn.disabled = true;
      void warmHometownDong().then(() => {
        this.profile.nickname = randomNickname();
        this.commitProfile();
        if (btn) btn.disabled = false;
      });
    });
    b.querySelectorAll<HTMLButtonElement>('[data-color]').forEach((btn) =>
      btn.addEventListener('click', () => {
        if (this.manager) return;
        this.profile.color = btn.dataset.color!;
        this.commitProfile();
      }),
    );
    b.querySelectorAll<HTMLButtonElement>('[data-hair]').forEach((btn) =>
      btn.addEventListener('click', () => {
        if (this.manager) return;
        this.profile.hair = btn.dataset.hair as HairStyle;
        this.commitProfile();
      }),
    );
    const vol = b.querySelector<HTMLInputElement>('[data-vol]')!;
    vol.addEventListener('input', () => {
      const v = Number(vol.value);
      this.settings.musicVolume = v;
      saveSettings(this.settings);
      const label = b.querySelector('[data-vol-val]');
      if (label) label.textContent = String(v);
      this.h.musicVolume(v);
    });
    b.querySelectorAll<HTMLInputElement>('[data-set]').forEach((input) =>
      input.addEventListener('change', () => {
        const key = input.dataset.set as 'reducedMotion' | 'npc' | 'keyboardMove' | 'music';
        this.settings[key] = input.checked as never;
        saveSettings(this.settings);
        if (key === 'music') this.h.music(input.checked);
        else if (key === 'reducedMotion') this.h.reducedMotion(input.checked);
        else if (key === 'npc') this.h.npc(input.checked);
        else this.h.keyboardMove(input.checked);
      }),
    );
    this.render();
  }

  /** 다른 탭과 닉네임이 겹쳐 바뀐 경우 등 바깥에서 프로필이 바뀌었을 때 */
  setProfile(p: Profile): void {
    this.profile = p;
    this.render();
  }

  open(): void {
    this.render();
    this.sheet.open();
  }

  /** 바깥(단축키 등)에서 설정이 바뀌었을 때 화면을 맞춘다 */
  sync(): void {
    this.render();
  }

  private commitProfile(): void {
    saveProfile(this.profile);
    this.render();
    this.h.profile({ ...this.profile });
  }

  private render(): void {
    const b = this.sheet.body;
    b.querySelectorAll<HTMLButtonElement>('[data-q]').forEach((btn) => btn.setAttribute('aria-checked', String(btn.dataset.q === this.settings.quality)));
    b.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((btn) => btn.setAttribute('aria-checked', String((btn.dataset.view === 'first') === this.settings.firstPerson)));
    b.querySelectorAll<HTMLButtonElement>('[data-color]').forEach((btn) => btn.setAttribute('aria-checked', String(btn.dataset.color === this.profile.color)));
    b.querySelectorAll<HTMLButtonElement>('[data-hair]').forEach((btn) => btn.setAttribute('aria-checked', String(btn.dataset.hair === this.profile.hair)));
    const nick = b.querySelector('.nick');
    if (nick) nick.textContent = this.manager ? `${this.profile.nickname} (대표)` : this.profile.nickname;
    const blurb = b.querySelector('[data-nick-blurb]');
    if (blurb) blurb.textContent = this.manager ? '써든리 매니저(대표) 전용 아바타예요.' : characterBlurb(this.profile.nickname);
    b.querySelectorAll<HTMLInputElement>('[data-set]').forEach((i) => {
      const key = i.dataset.set as 'reducedMotion' | 'npc' | 'keyboardMove' | 'music';
      i.checked = Boolean(this.settings[key]);
    });
    const vol = b.querySelector<HTMLInputElement>('[data-vol]');
    if (vol) vol.value = String(this.settings.musicVolume);
    const volVal = b.querySelector('[data-vol-val]');
    if (volVal) volVal.textContent = String(this.settings.musicVolume);
  }
}
