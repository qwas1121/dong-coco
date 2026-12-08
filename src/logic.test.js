import test from 'node:test'
import assert from 'node:assert/strict'
import { dailySpots, pickReward, eul, autoTime, autoSeason, whoIsCalled } from './logic.js'

test('반짝이: 같은 날은 같은 자리, 다른 날은 다른 자리, 꼭대기 근처', () => {
  const a = dailySpots('2026-12-08')
  assert.deepEqual(a, dailySpots('2026-12-08'))
  assert.notDeepEqual(a, dailySpots('2026-12-09'))
  assert.equal(a.length, 3)
  for (const s of a) assert.ok(s.theta >= 0.2 && s.theta <= 0.75)
})

test('보상: 못 찾은 추억만 나오고, 다 찾으면 물건', () => {
  const mem = [{ id: 1, text: 'a' }, { id: 2, text: 'b' }]
  const items = [{ name: '뼈다귀' }]
  assert.equal(pickReward(mem, [1], items, () => 0).id, 2)
  assert.equal(pickReward(mem, [1], items, () => 0.9).type, 'item')
  assert.equal(pickReward(mem, [1, 2], items, () => 0).type, 'item')
})

test('을/를, 시간, 계절', () => {
  assert.equal(eul('솔방울'), '솔방울을')
  assert.equal(eul('뼈다귀'), '뼈다귀를')
  assert.deepEqual([5, 12, 18, 23].map(autoTime), ['dawn', 'day', 'dusk', 'night'])
  assert.deepEqual([4, 7, 10, 12].map(autoSeason), ['spring', 'summer', 'autumn', 'winter'])
})

test('말 건넨 상대: 이름을 부른 아이만, 아니면 둘 다', () => {
  assert.deepEqual(whoIsCalled('동이야 뭐해?'), ['dongi'])
  assert.deepEqual(whoIsCalled('코코야 뭐해?'), ['coco'])
  assert.deepEqual(whoIsCalled('얘들아 뭐해?'), ['dongi', 'coco'])
  assert.deepEqual(whoIsCalled('동이랑 코코 잘 지내?'), ['dongi', 'coco'])
})
