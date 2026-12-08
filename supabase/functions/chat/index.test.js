import test from 'node:test'
import assert from 'node:assert/strict'
import { payload } from './index.ts'

test('대화 요청: 역할을 바꾸고, 이상한 입력은 막는다', () => {
  const p = payload({ dog: 'coco', about: '간식: 고구마', messages: [{ role: 'user', text: '안녕' }, { role: 'dog', text: '왔어?' }, { role: 'user', text: '보고 싶어' }] })
  assert.deepEqual(p.contents.map((c) => c.role), ['user', 'model', 'user'])
  assert.match(p.systemInstruction.parts[0].text, /"코코"[\s\S]*고구마/)
  const bad = [
    { dog: 'cat', messages: [{ role: 'user', text: 'a' }] },
    { dog: 'coco', messages: [] },
    { dog: 'coco', messages: [{ role: 'dog', text: 'a' }] },
    { dog: 'coco', messages: [{ role: 'user', text: 'a'.repeat(201) }] },
    { dog: 'coco', about: 'a'.repeat(401), messages: [{ role: 'user', text: 'a' }] },
    { dog: 'coco', messages: Array(13).fill({ role: 'user', text: 'a' }) },
  ]
  for (const b of bad) assert.throws(() => payload(b))
})
