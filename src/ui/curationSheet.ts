// 큐레이션 매대의 책을 눌렀을 때: 큰 표지 + 제목·저자·0.1평 칸 + (큐레이터 한마디) + 책 소개 카드 문구.
// 이전/다음(또는 ←/→ 키)으로 매대의 책을 차례로 둘러본다.
// 이달의 큐레이션 매대(christmas·yearend)는 아래에 '독자 한 마디'를 읽고 보탤 수 있다.
import { SEASON_SHELVES, shelfById, shelfCoverUrl, type AnyShelf } from '../curation/seasonShelves';
import { BOOK_NOTE_MAX_LEN, addBookNote, bookNoteKey, listBookNotes, removeBookNote, type BookNote } from '../net/bookNote';
import { Sheet } from './sheet';

export class CurationSheet {
  readonly sheet = new Sheet('큐레이션', 'curation-sheet');
  private shelf: AnyShelf = shelfById('award');
  private index = 0;
  private loadSeq = 0;
  private img: HTMLImageElement;
  private headEl: HTMLElement;
  private countEl: HTMLElement;
  private titleEl: HTMLElement;
  private subEl: HTMLElement;
  private shelfEl: HTMLElement;
  private memoEl: HTMLElement;
  private pickEl: HTMLElement;
  private introEl: HTMLElement;
  private extraEl: HTMLElement;
  private tagsEl: HTMLElement;
  private linksEl: HTMLElement;
  private noteEl: HTMLElement;
  private notesBox: HTMLElement;
  private notesList: HTMLElement;
  private notesInput: HTMLInputElement;
  private notesBtn: HTMLButtonElement;

  constructor(
    private nickname: () => string,
    private authorId: () => string,
    private isManager: boolean,
    private toast: (msg: string) => void,
  ) {
    this.sheet.el.classList.add('curation-sheet');
    this.headEl = this.sheet.el.querySelector('.sheet-title')!;
    const b = this.sheet.body;
    b.innerHTML = `
      <div class="curation-book">
        <div class="curation-cover"><img alt="" decoding="async" data-img /></div>
        <div class="curation-meta">
          <p class="curation-count" data-count></p>
          <h3 class="curation-title" data-title></h3>
          <p class="curation-sub" data-sub></p>
          <p class="curation-shelf" data-shelf></p>
        </div>
      </div>
      <div class="curation-memo" data-memo>
        <p class="curation-memo-label">큐레이터 한마디</p>
        <p class="curation-pick" data-pick></p>
      </div>
      <p class="curation-intro" data-intro></p>
      <p class="curation-extra" data-extra hidden></p>
      <div class="curation-links" data-links hidden></div>
      <p class="curation-tags" data-tags></p>
      <p class="curation-note" data-note></p>
      <section class="curation-notes" data-notes hidden>
        <h4 class="curation-notes-title">독자 한 마디</h4>
        <ul class="curation-notes-list" data-notes-list></ul>
        <form class="curation-notes-form" data-notes-form>
          <input type="text" maxlength="${BOOK_NOTE_MAX_LEN}" placeholder="이 책에 한 마디 보태기 (${BOOK_NOTE_MAX_LEN}자)" aria-label="이 책에 대한 한 마디" data-notes-input />
          <button type="submit" class="btn" data-notes-btn>남기기</button>
        </form>
        <p class="curation-notes-rule">닉네임과 함께 모두에게 보여요. 광고·도배·비방 글은 매니저가 지울 수 있어요.</p>
      </section>
      <div class="sheet-actions curation-nav">
        <button type="button" class="btn" data-act="prev" aria-label="이전 책">‹ 이전</button>
        <button type="button" class="btn" data-act="next" aria-label="다음 책">다음 ›</button>
      </div>`;
    const q = <T extends HTMLElement>(sel: string) => b.querySelector<T>(sel)!;
    this.img = q('[data-img]');
    this.countEl = q('[data-count]');
    this.titleEl = q('[data-title]');
    this.subEl = q('[data-sub]');
    this.shelfEl = q('[data-shelf]');
    this.memoEl = q('[data-memo]');
    this.pickEl = q('[data-pick]');
    this.introEl = q('[data-intro]');
    this.extraEl = q('[data-extra]');
    this.tagsEl = q('[data-tags]');
    this.linksEl = q('[data-links]');
    this.noteEl = q('[data-note]');
    this.notesBox = q('[data-notes]');
    this.notesList = q('[data-notes-list]');
    this.notesInput = q('[data-notes-input]');
    this.notesBtn = q('[data-notes-btn]');
    q('[data-act="prev"]').addEventListener('click', () => this.show(this.index - 1));
    q('[data-act="next"]').addEventListener('click', () => this.show(this.index + 1));
    q<HTMLFormElement>('[data-notes-form]').addEventListener('submit', (e) => {
      e.preventDefault();
      void this.submitNote();
    });
    this.sheet.el.addEventListener('keydown', (e) => {
      if (e.target === this.notesInput) return;
      if (e.key === 'ArrowLeft') this.show(this.index - 1);
      if (e.key === 'ArrowRight') this.show(this.index + 1);
    });
  }

  get isOpen(): boolean {
    return this.sheet.isOpen;
  }

  open(shelfId: string, index: number): void {
    this.shelf = shelfById(shelfId);
    this.headEl.textContent = this.shelf.title;
    this.show(index);
    this.sheet.open();
  }

  private get noteKey(): string {
    return bookNoteKey(this.shelf.id, this.shelf.books[this.index].no);
  }

  private show(i: number): void {
    const shelf = this.shelf;
    const season = !!SEASON_SHELVES[shelf.id];
    const n = shelf.books.length;
    this.index = ((i % n) + n) % n;
    const b = shelf.books[this.index];
    this.img.src = shelfCoverUrl(shelf.id, b.no);
    this.img.alt = `${b.title} 표지`;
    this.countEl.textContent = `${season ? '이 매대의 책' : '후보작'} ${this.index + 1} / ${n}`;
    this.titleEl.textContent = b.title;
    this.subEl.textContent = b.author;
    // 0.1평 칸 번호(A-14 등)가 있을 때만 '0.1평서점'을 붙인다
    this.shelfEl.textContent = /^[A-Z]-\d/.test(b.shelf) ? `0.1평서점 ${b.shelf}` : b.shelf;
    this.memoEl.hidden = !b.pick;
    this.pickEl.textContent = b.pick ?? '';
    this.introEl.textContent = b.intro || ('emptyIntro' in shelf && shelf.emptyIntro) || '매대에 소개 카드가 없는 책이에요. 책방에서 직접 만나 보세요.';
    this.introEl.classList.toggle('is-empty', !b.intro);
    this.extraEl.hidden = !b.extra;
    this.extraEl.textContent = b.extra ?? '';
    this.tagsEl.textContent = b.tags.map((t) => `#${t}`).join(' ');
    // 점주·작가 인스타그램 버튼(새 창). 계정이 없으면 숨김
    this.linksEl.replaceChildren(...(b.instagram ?? []).map((l) => {
      const a = document.createElement('a');
      a.className = 'curation-ig';
      a.href = l.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = `인스타그램 @${l.handle} ↗`;
      a.setAttribute('aria-label', `${b.title} 점주·작가 인스타그램 @${l.handle} 열기`);
      return a;
    }));
    this.linksEl.hidden = !b.instagram?.length;
    this.noteEl.textContent = season ? `${shelf.title} · ${shelf.intro}` : shelf.note;
    this.notesBox.hidden = !season;
    if (season) void this.loadNotes();
    this.sheet.body.scrollTop = 0;
  }

  private async loadNotes(): Promise<void> {
    const seq = ++this.loadSeq;
    const key = this.noteKey;
    this.notesList.replaceChildren(this.emptyRow('불러오는 중…'));
    const notes = await listBookNotes(key);
    if (seq !== this.loadSeq) return;
    this.renderNotes(key, notes);
  }

  private emptyRow(text: string): HTMLElement {
    const li = document.createElement('li');
    li.className = 'curation-notes-empty';
    li.textContent = text;
    return li;
  }

  private renderNotes(key: string, notes: BookNote[]): void {
    if (!notes.length) {
      this.notesList.replaceChildren(this.emptyRow('아직 한 마디가 없어요. 첫 한 마디를 남겨 보세요.'));
      return;
    }
    const me = this.authorId();
    this.notesList.replaceChildren(...notes.map((nt) => {
      const li = document.createElement('li');
      const text = document.createElement('span');
      text.className = 'curation-notes-text';
      text.textContent = nt.text;
      const who = document.createElement('span');
      who.className = 'curation-notes-who';
      who.textContent = nt.nickname;
      li.append(text, who);
      const mine = nt.authorId === me;
      if (mine || this.isManager) {
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'curation-notes-del';
        del.textContent = '지우기';
        del.setAttribute('aria-label', `${nt.nickname}의 한 마디 지우기`);
        del.addEventListener('click', () => {
          del.disabled = true;
          void removeBookNote(key, nt.id).then((ok) => {
            if (!ok) {
              del.disabled = false;
              this.toast('지우지 못했어요. 잠시 뒤 다시 해 주세요');
              return;
            }
            if (key === this.noteKey) void this.loadNotes();
          });
        });
        li.append(del);
      }
      return li;
    }));
  }

  private async submitNote(): Promise<void> {
    const text = this.notesInput.value.trim();
    if (!text) return;
    const key = this.noteKey;
    this.notesBtn.disabled = true;
    const saved = await addBookNote(key, text, this.nickname(), this.authorId());
    this.notesBtn.disabled = false;
    if (!saved) {
      this.toast('한 마디를 남기지 못했어요. 잠시 뒤 다시 해 주세요');
      return;
    }
    this.notesInput.value = '';
    this.toast('한 마디를 남겼어요');
    if (key === this.noteKey) void this.loadNotes();
  }
}
