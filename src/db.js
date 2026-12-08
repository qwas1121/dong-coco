// 가족이 함께 보는 데이터(편지·등불·추억·다녀간 사람). 표 하나에 kind 로 구분해서 담는다.
// .env 에 Supabase 주소와 키가 있으면 거기에, 없으면 이 브라우저(localStorage)에만 저장.
//
// Supabase SQL Editor 에 한 번 실행:
//   create table entries (
//     id bigint generated always as identity primary key,
//     kind text not null check (kind in ('letter','lantern','memory','visit')),
//     name text not null check (char_length(name) <= 20),
//     text text not null default '' check (char_length(text) <= 300),
//     created_at timestamptz not null default now()
//   );
//   alter table entries enable row level security;
//   create policy "read"  on entries for select using (true);
//   create policy "write" on entries for insert with check (true);
//   grant select, insert on entries to anon;
// shortcut: 링크를 아는 사람은 누구나 쓸 수 있다(수정·삭제는 불가). 링크가 가족 밖으로 퍼지면 로그인을 붙일 것.

const URL = import.meta.env.VITE_SUPABASE_URL
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
const LOCAL = 'gangajibyeol-entries'

export const shared = !!(URL && KEY)

const headers = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }
const local = () => JSON.parse(localStorage.getItem(LOCAL) || '[]')

// shortcut: 전부 한 번에 읽는다. 글이 수천 개가 되면 kind별·최근순으로 나눠 읽을 것.
export async function list() {
  if (!shared) return local()
  const r = await fetch(`${URL}/rest/v1/entries?select=*&order=created_at.asc`, { headers })
  if (!r.ok) throw new Error(`불러오기 실패 (${r.status})`)
  return r.json()
}

// 동이·코코와 대화 (supabase/functions/chat). messages: [{ role: 'user' | 'dog', text }]
export async function chat(dog, about, messages) {
  const r = await fetch(`${URL}/functions/v1/chat`, { method: 'POST', headers, body: JSON.stringify({ dog, about, messages }) })
  if (!r.ok) throw new Error(r.status === 429 ? 'busy' : 'fail')
  return (await r.json()).text
}

export async function add(kind, name, text = '') {
  const row = { kind, name: name.trim().slice(0, 20), text: text.trim().slice(0, 300) }
  if (!shared) {
    const saved = { ...row, id: Date.now(), created_at: new Date().toISOString() }
    localStorage.setItem(LOCAL, JSON.stringify([...local(), saved]))
    return saved
  }
  const r = await fetch(`${URL}/rest/v1/entries`, {
    method: 'POST',
    headers: { ...headers, Prefer: 'return=representation' },
    body: JSON.stringify(row),
  })
  if (!r.ok) throw new Error(`저장 실패 (${r.status})`)
  return (await r.json())[0]
}
