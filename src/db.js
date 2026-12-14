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
//
// 별에서 찍은 사진은 Storage 의 shots 버킷에 둔다. 위와 같은 곳에 한 번 실행:
//   insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
//     values ('shots', 'shots', true, 2097152, array['image/jpeg']);
//   create policy "shots read"  on storage.objects for select using (bucket_id = 'shots');
//   create policy "shots write" on storage.objects for insert with check (bucket_id = 'shots');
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

// 별 사진: 파일 이름이 '2026-12-14_시각.jpg' 라서 이름만으로 날짜를 안다
const LOCAL_SHOTS = 'gangajibyeol-shots'
export async function shotList() {
  if (!shared) return JSON.parse(localStorage.getItem(LOCAL_SHOTS) || '[]')
  const r = await fetch(`${URL}/storage/v1/object/list/shots`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ prefix: '', limit: 1000, sortBy: { column: 'name', order: 'asc' } }),
  })
  if (!r.ok) throw new Error(`사진 불러오기 실패 (${r.status})`)
  return (await r.json()).filter((f) => f.name.endsWith('.jpg')).map((f) => ({ name: f.name, src: `${URL}/storage/v1/object/public/shots/${f.name}` }))
}
export async function addShot(name, blob) {
  if (!shared) { // shortcut: 이 브라우저 저장 공간(5MB 안팎)에 몇 장만 들어간다. 공유 저장소가 없을 때 미리 보기용
    const src = await new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(blob) })
    const shot = { name, src }
    localStorage.setItem(LOCAL_SHOTS, JSON.stringify([...JSON.parse(localStorage.getItem(LOCAL_SHOTS) || '[]'), shot]))
    return shot
  }
  const r = await fetch(`${URL}/storage/v1/object/shots/${name}`, { method: 'POST', headers: { ...headers, 'Content-Type': 'image/jpeg' }, body: blob })
  if (!r.ok) throw new Error(`사진 올리기 실패 (${r.status})`)
  return { name, src: `${URL}/storage/v1/object/public/shots/${name}` }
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
