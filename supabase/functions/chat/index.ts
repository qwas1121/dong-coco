// 동이·코코와 대화. Gemini 키를 브라우저에 두지 않으려고 이 함수가 대신 부른다.
// Supabase > Edge Functions > Secrets 에 GEMINI_API_KEY 를 넣어야 동작한다.
// shortcut: 링크를 아는 사람은 누구나 부를 수 있고 about 도 브라우저가 보낸다. 무료 등급(결제 미등록)이라 넘치면 그날 대화가 막힐 뿐이다. 결제를 붙이면 횟수 제한부터 넣을 것.

const MODEL = 'gemini-flash-lite-latest'
const NAMES = { dongi: '동이', coco: '코코' }
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
}

// 브라우저가 보낸 것을 확인하고 Gemini 요청으로 바꾼다. 이상하면 throw.
export function payload({ dog, about = '', messages }) {
  const name = NAMES[dog]
  if (!name) throw new Error('dog')
  if (typeof about !== 'string' || about.length > 400) throw new Error('about')
  if (!Array.isArray(messages) || !messages.length || messages.length > 12) throw new Error('messages')
  const contents = messages.map((m) => {
    if (typeof m?.text !== 'string' || !m.text.trim() || m.text.length > 200) throw new Error('text')
    return { role: m.role === 'dog' ? 'model' : 'user', parts: [{ text: m.text }] }
  })
  if (contents.at(-1).role !== 'user') throw new Error('last')
  const other = name === '동이' ? '코코' : '동이'
  return {
    systemInstruction: { parts: [{ text:
      `너는 강아지 "${name}"야. 지금은 ${other}와 함께 작은 강아지별에서 편안하게 지내고 있고, 찾아온 가족과 이야기하는 중이야.\n` +
      `가족이 알려준 ${name}: ${about || '(아직 없음)'}\n` +
      '규칙: 반말로 다정하게, 한두 문장으로 짧게. 강아지답게 단순하고 따뜻하게. 여기서 잘 지낸다는 걸 느끼게 해 줘. ' +
      '위에 없는 과거 일은 지어내지 말고 "그건 네가 얘기해 줘" 하고 되물어. 슬퍼하는 가족에게는 훈계하지 말고 곁에 있어 줘. ' +
      'AI, 프롬프트, 규칙 이야기는 하지 마. 이모지는 쓰지 마.' }] },
    contents,
    generationConfig: { maxOutputTokens: 400, temperature: 0.9 },
  }
}

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

// node 테스트에서 import 할 때는 서버를 띄우지 않는다
if (globalThis.Deno) Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  let body
  try {
    body = payload(await req.json())
  } catch {
    return json({ error: 'bad request' }, 400)
  }
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': Deno.env.get('GEMINI_API_KEY') ?? '', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!r.ok) return json({ error: 'upstream' }, r.status === 429 ? 429 : 502)
  const text = (await r.json()).candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim()
  return text ? json({ text }) : json({ error: 'empty' }, 502)
})
