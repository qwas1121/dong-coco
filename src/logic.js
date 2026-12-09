// 화면 없이 계산만 하는 부분 (logic.test.js 로 확인)

export const today = (d = new Date()) => d.toLocaleDateString('sv') // 내 시간대 기준 YYYY-MM-DD

export const autoSeason = (m = new Date().getMonth() + 1) =>
  m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter'

export const autoTime = (h = new Date().getHours()) =>
  h >= 5 && h < 7 ? 'dawn' : h >= 7 && h < 17 ? 'day' : h >= 17 && h < 20 ? 'dusk' : 'night'

// 0~1 난수, 같은 글자면 항상 같은 값
export function hash01(s, salt = 0) {
  let h = 2166136261 ^ salt
  for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  return ((h ^ (h >>> 13)) >>> 0) / 2 ** 32
}

// 날짜마다 바뀌는 반짝이 3자리. theta = 별 꼭대기에서 떨어진 각도, phi = 둘레 방향
export function dailySpots(date) {
  return [0, 1, 2].map((i) => ({
    i,
    theta: 0.2 + hash01(date, i * 2 + 1) * 0.55,
    phi: ((i + hash01(date, i * 2 + 2) * 0.8) / 3) * Math.PI * 2, // 셋이 겹치지 않게 3등분
  }))
}

// 75%: 아직 못 찾은 추억 하나, 아니면 물건
export function pickReward(memories, foundIds, items, rnd = Math.random) {
  const left = memories.filter((m) => !foundIds.includes(m.id))
  if (left.length && rnd() < 0.75) return { type: 'memory', ...left[Math.floor(rnd() * left.length)] }
  return { type: 'item', ...items[Math.floor(rnd() * items.length)] }
}

// 받침에 따라 을/를
export const eul = (w) => w + ((w.charCodeAt(w.length - 1) - 0xac00) % 28 ? '을' : '를')

// 말을 건넨 상대: 한 아이 이름만 부르면 그 아이만, 아니면 둘 다
export function whoIsCalled(text) {
  const d = text.includes('동이'), c = text.includes('코코')
  return d === c ? ['dongi', 'coco'] : d ? ['dongi'] : ['coco']
}

// 폴더 이름 아래 작은 글: 사진 날짜(오래된 순)로 "2026년 겨울", 철이 다르면 "2025년 봄 – 2026년 겨울"
export function seasonSpan(photos, names) {
  const d = photos.map((p) => p.date).filter(Boolean)
  const label = (x) => `${x.slice(0, 4)}년 ${names[autoSeason(+x.slice(5, 7))]}`
  return [...new Set([d[0], d.at(-1)].filter(Boolean).map(label))].join(' – ')
}

// 가족을 부르는 말: 대화에서 스스로 "엄마"라고 했으면 엄마, 아니면 언니 (동이엄마는 빼고 본다)
export const familyTitle = (texts) => (texts.some((t) => t.replaceAll('동이엄마', '').includes('엄마')) ? '엄마' : '언니')
