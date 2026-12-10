// 화면 없이 계산만 하는 부분 (logic.test.js 로 확인)

// 날짜·계절·시간은 어디서 보든 서울 기준
const seoul = (opt, d = new Date()) => +new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', ...opt }).format(d)
export const today = (d = new Date()) => d.toLocaleDateString('sv', { timeZone: 'Asia/Seoul' }) // YYYY-MM-DD

export const autoSeason = (m = seoul({ month: 'numeric' })) =>
  m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter'

export const seoulHour = () => seoul({ hour: 'numeric', hourCycle: 'h23' })
export const autoTime = (h = seoulHour()) =>
  h >= 5 && h < 7 ? 'dawn' : h >= 7 && h < 17 ? 'day' : h >= 17 && h < 20 ? 'dusk' : 'night'

// Open-Meteo 날씨 코드 → 'rain' | 'snow' | '' (맑음·흐림·안개는 아무것도 안 내린다)
export const weatherOf = (code) =>
  (code >= 71 && code <= 77) || code === 85 || code === 86 ? 'snow' : (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95 ? 'rain' : ''

// 0~1 난수, 같은 글자면 항상 같은 값
export function hash01(s, salt = 0) {
  let h = 2166136261 ^ salt
  for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  return ((h ^ (h >>> 13)) >>> 0) / 2 ** 32
}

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

// 아이를 누르면 할 말 후보: 밤엔 얼른 집에 가자고 하고, 아니면 그 아이 말 + 계절 + 시간대 + 날씨(두 배로 자주)
export function linePool(L, id, { season, weather = '', hour = seoulHour() }) {
  const time = autoTime(hour)
  if (time === 'night') return [...L.night[id], ...L.night[id], ...L.night.both]
  const when = time === 'day' ? (hour < 11 ? L.morning : L.afternoon) : L[time]
  const sky = L[weather]?.[id] || []
  return [...L[id], ...L[season], ...when, ...sky, ...sky]
}
