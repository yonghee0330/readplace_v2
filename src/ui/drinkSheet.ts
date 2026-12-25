// 카운터에서 한 잔 고르기: 커피·차·물(결제 없음, 분위기용).
import { DRINK_OPTIONS, type DrinkKind } from '../net/drink';
import { Sheet } from './sheet';

export class DrinkSheet {
  readonly sheet = new Sheet('카운터에서 한 잔', 'drink-sheet');

  constructor(onPick: (kind: DrinkKind) => void) {
    this.sheet.body.innerHTML = `
      <p class="sheet-text">무엇을 드릴까요? 값은 받지 않아요. 자리에 앉으면 잔이 탁자에 놓이고, 아래 ‘한 모금’으로 천천히 마셔요.</p>
      <div class="drink-choices" role="list">
        ${DRINK_OPTIONS.map((d) => `
          <button type="button" class="drink-choice" data-drink="${d.id}" role="listitem" style="--drink:${d.color}">
            <span class="drink-swatch" aria-hidden="true"></span>
            <span class="drink-copy">
              <span class="drink-name">${d.label}</span>
              <span class="drink-hint">${d.hint}</span>
            </span>
          </button>`).join('')}
      </div>`;
    this.sheet.body.querySelectorAll<HTMLButtonElement>('[data-drink]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kind = btn.dataset.drink as DrinkKind;
        this.sheet.close();
        onPick(kind);
      });
    });
  }

  open(): void {
    this.sheet.open();
  }
}
