// 큐레이션 책에 독자가 보태는 한 마디(40자). 로그인 없이 닉네임과 기기 id만 붙는다.
// 새 표를 만들지 않고 포스트잇 표(bbooks_postits)를 같이 쓴다: board_day = "book:<매대>:<책번호>".
// 포스트잇 벽은 board_day가 book:으로 시작하는 행을 건너뛴다(net/postit.ts rowToNote).
// Supabase가 없으면(로컬) 이 기기의 localStorage에만 남는다.
import { getSupabase } from './supabaseClient';

export interface BookNote {
  id: string;
  text: string;
  nickname: string;
  authorId?: string;
  createdAt: number;
}

export const BOOK_NOTE_MAX_LEN = 40;
/** 책 한 권에 보여 주는 최대 개수(최근 순) */
export const BOOK_NOTE_MAX_PER_BOOK = 30;
const LOCAL_KEY = 'bbooks.bookNotes.v1';

export function bookNoteKey(shelf: string, no: number): string {
  return `book:${shelf}:${no}`;
}

function newId(): string {
  const a = new Uint8Array(8);
  crypto.getRandomValues(a);
  return `bn-${Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

type LocalMap = Record<string, BookNote[]>;

function readLocal(): LocalMap {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    const v = raw ? (JSON.parse(raw) as unknown) : null;
    return v && typeof v === 'object' ? (v as LocalMap) : {};
  } catch {
    return {};
  }
}

function writeLocal(m: LocalMap): void {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(m));
  } catch {
    /* ignore */
  }
}

export async function listBookNotes(key: string): Promise<BookNote[]> {
  const sb = getSupabase();
  if (sb) {
    try {
      const { data, error } = await sb
        .from('bbooks_postits')
        .select('id,text,nickname,author_id,created_at')
        .eq('board_day', key)
        .order('created_at', { ascending: false })
        .limit(BOOK_NOTE_MAX_PER_BOOK);
      if (!error && data) {
        return data.map((r) => ({
          id: String(r.id),
          text: String(r.text ?? '').slice(0, BOOK_NOTE_MAX_LEN),
          nickname: String(r.nickname ?? '손님').slice(0, 40) || '손님',
          authorId: r.author_id ? String(r.author_id) : undefined,
          createdAt: Date.parse(String(r.created_at)) || Date.now(),
        }));
      }
    } catch {
      /* 아래 로컬로 */
    }
  }
  return [...(readLocal()[key] ?? [])].sort((a, b) => b.createdAt - a.createdAt).slice(0, BOOK_NOTE_MAX_PER_BOOK);
}

/** 저장에 성공하면 노트를, 실패하면 null을 돌려준다 */
export async function addBookNote(key: string, text: string, nickname: string, authorId: string): Promise<BookNote | null> {
  const clean = text.replace(/\s+/g, ' ').trim().slice(0, BOOK_NOTE_MAX_LEN);
  if (!clean) return null;
  const note: BookNote = { id: newId(), text: clean, nickname: nickname.slice(0, 40) || '손님', authorId, createdAt: Date.now() };
  const sb = getSupabase();
  if (sb) {
    try {
      const { error } = await sb.from('bbooks_postits').insert({
        id: note.id,
        text: note.text,
        color: 'yellow',
        shape: 'square',
        x: 0.5,
        y: 0.5,
        rot: 0,
        nickname: note.nickname,
        author_id: authorId,
        board_day: key,
        created_at: new Date(note.createdAt).toISOString(),
      });
      if (error) {
        console.warn('[bbooks] book note insert', error.message);
        return null;
      }
      return note;
    } catch {
      return null;
    }
  }
  const m = readLocal();
  m[key] = [...(m[key] ?? []), note].slice(-BOOK_NOTE_MAX_PER_BOOK);
  writeLocal(m);
  return note;
}

export async function removeBookNote(key: string, id: string): Promise<boolean> {
  const sb = getSupabase();
  if (sb) {
    try {
      const { error } = await sb.from('bbooks_postits').delete().eq('id', id).eq('board_day', key);
      return !error;
    } catch {
      return false;
    }
  }
  const m = readLocal();
  m[key] = (m[key] ?? []).filter((n) => n.id !== id);
  writeLocal(m);
  return true;
}
