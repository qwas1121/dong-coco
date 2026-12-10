import test from 'node:test'
import assert from 'node:assert/strict'
import { autoTime, autoSeason, whoIsCalled, familyTitle, seasonSpan, weatherOf, today, linePool } from './logic.js'
import { LINES } from './config.js'

test('시간, 계절', () => {
  assert.deepEqual([5, 12, 18, 23].map(autoTime), ['dawn', 'day', 'dusk', 'night'])
  assert.deepEqual([4, 7, 10, 12].map(autoSeason), ['spring', 'summer', 'autumn', 'winter'])
})

test('말 건넨 상대: 이름을 부른 아이만, 아니면 둘 다', () => {
  assert.deepEqual(whoIsCalled('동이야 뭐해?'), ['dongi'])
  assert.deepEqual(whoIsCalled('코코야 뭐해?'), ['coco'])
  assert.deepEqual(whoIsCalled('얘들아 뭐해?'), ['dongi', 'coco'])
  assert.deepEqual(whoIsCalled('동이랑 코코 잘 지내?'), ['dongi', 'coco'])
})

test('폴더 계절: 같은 철이면 하나, 다르면 처음과 끝, 날짜 없으면 빈칸', () => {
  const ko = { spring: '봄', summer: '여름', autumn: '가을', winter: '겨울' }
  assert.equal(seasonSpan([{ date: '2026-12-02' }, { date: '2026-12-27' }], ko), '2026년 겨울')
  assert.equal(seasonSpan([{}, { date: '2025-04-01' }, { date: '2026-12-27' }], ko), '2025년 봄 – 2026년 겨울')
  assert.equal(seasonSpan([{}], ko), '')
})

test('날씨 코드, 서울 날짜', () => {
  assert.deepEqual([0, 3, 45, 61, 81, 95, 71, 86].map(weatherOf), ['', '', '', 'rain', 'rain', 'rain', 'snow', 'snow'])
  assert.equal(today(new Date('2026-12-09T16:00:00Z')), '2026-12-10') // 서울은 이미 다음 날 새벽 1시
})

test('가족 호칭: 스스로 엄마라고 하면 엄마, 아니면 언니', () => {
  assert.equal(familyTitle(['동이야 뭐해?']), '언니')
  assert.equal(familyTitle(['코코야 동이엄마는 어디 있어?']), '언니')
  assert.equal(familyTitle(['얘들아', '엄마 왔어']), '엄마')
})

test('할 말: 밤엔 집에 가자, 눈 오면 동이는 좋아하고 코코는 싫어한다', () => {
  const night = linePool(LINES, 'coco', { season: 'winter', weather: 'snow', hour: 23 })
  assert.ok(night.every((l) => [...LINES.night.coco, ...LINES.night.both].includes(l)))
  assert.ok(linePool(LINES, 'dongi', { season: 'winter', weather: 'snow', hour: 14 }).includes(LINES.snow.dongi[0]))
  const coco = linePool(LINES, 'coco', { season: 'winter', weather: 'snow', hour: 9 })
  assert.ok(coco.includes(LINES.snow.coco[0]) && coco.includes(LINES.morning[0]) && !coco.includes(LINES.snow.dongi[0]))
  assert.ok(!linePool(LINES, 'dongi', { season: 'summer', hour: 14 }).includes(LINES.winter[0]))
})
