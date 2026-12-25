// 조용한 인사 고르기: 글 없이 몸짓만 건넨다(채팅 아님).
import { Sheet } from './sheet';

export type GreetKind = 'nod' | 'wave' | 'show';

export const GREET_OPTIONS: { id: GreetKind; label: string; hint: string }[] = [
  { id: 'nod', label: '눈인사', hint: '고개를 살짝 숙여요' },
  { id: 'wave', label: '손 인사', hint: '조용히 손을 흔들어요' },
  { id: 'show', label: '책 들어 보이기', hint: '읽는 책 표지를 들어 보여요' },
];

export class GreetSheet {
  readonly sheet = new Sheet('어떻게 인사할까요?', 'greet-sheet');

  constructor(onPick: (kind: GreetKind) => void) {
    this.sheet.body.innerHTML = `
      <p class="sheet-text">말 대신 몸짓으로 건네요. 읽기 모드인 분께는 알림이 가지 않아요.</p>
      <div class="drink-choices" role="list">
        ${GREET_OPTIONS.map((d) => `
          <button type="button" class="drink-choice greet-choice" data-greet="${d.id}" role="listitem">
            <span class="drink-copy">
              <span class="drink-name">${d.label}</span>
              <span class="drink-hint">${d.hint}</span>
            </span>
          </button>`).join('')}
      </div>`;
    this.sheet.body.querySelectorAll<HTMLButtonElement>('[data-greet]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sheet.close();
        onPick(btn.dataset.greet as GreetKind);
      });
    });
  }

  open(): void {
    this.sheet.open();
  }
}
