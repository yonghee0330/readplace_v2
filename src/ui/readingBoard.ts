// 독서 현황판: 지금 읽기 중인 사람과 책 제목만 화면 한쪽에 간략히 보여 준다.
// 누르면 접고 펼 수 있다. 읽는 사람이 없으면 숫자만 보인다.
import type { FocusReader } from '../reader/focus';

const MAX_ROWS = 6;

export class ReadingBoard {
  private el: HTMLElement;
  private head: HTMLButtonElement;
  private list: HTMLElement;
  private open = true;
  private n = 0;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('aside');
    this.el.className = 'reading-board';
    this.el.setAttribute('aria-label', '지금 읽는 사람들');
    this.el.innerHTML = `
      <button type="button" class="reading-board-head" aria-expanded="true">
        <span class="reading-board-dot" aria-hidden="true"></span><span data-n>읽는 중 0명</span>
      </button>
      <ul class="reading-board-list"></ul>`;
    this.head = this.el.querySelector('.reading-board-head')!;
    this.list = this.el.querySelector('.reading-board-list')!;
    this.head.addEventListener('click', () => {
      this.open = !this.open;
      this.render();
    });
    parent.appendChild(this.el);
    this.render();
  }

  set(readers: FocusReader[]): void {
    this.n = readers.length;
    this.head.querySelector('[data-n]')!.textContent = `읽는 중 ${this.n}명`;
    this.list.replaceChildren(...readers.slice(0, MAX_ROWS).map((r) => {
      const li = document.createElement('li');
      const who = document.createElement('span');
      who.className = 'reading-board-who';
      who.textContent = r.self ? `${r.nickname}(나)` : r.nickname;
      const what = document.createElement('span');
      what.className = 'reading-board-what';
      what.textContent = r.book?.title || '책 읽는 중';
      li.append(who, what);
      return li;
    }));
    if (this.n > MAX_ROWS) {
      const more = document.createElement('li');
      more.className = 'reading-board-more';
      more.textContent = `외 ${this.n - MAX_ROWS}명`;
      this.list.append(more);
    }
    this.render();
  }

  setHidden(hidden: boolean): void {
    this.el.hidden = hidden;
  }

  private render(): void {
    this.el.classList.toggle('is-empty', this.n === 0);
    this.list.hidden = !this.open || this.n === 0;
    this.head.setAttribute('aria-expanded', String(this.open && this.n > 0));
  }
}
