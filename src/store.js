import { reactive, watch } from 'vue'

// 내 브라우저에만 남는 진행 상황
const KEY = 'gangajibyeol-me'
let saved = {}
try {
  saved = JSON.parse(localStorage.getItem(KEY)) || {}
} catch {}

export const store = reactive({
  visits: [], // 출석한 날짜
  name: '', // 편지에 쓴 이름
  star: false, // 별자리 찾음
  baby: false, // 뽀짝 모드: 동이·코코를 처음 만든 동글동글한 모습으로
  mute: false, // 캐럴 음소거
  theme: null, // 꾸밈 모드 'newyear' | 'xmas' | '' (끔). null 이면 아직 안 골라서 날짜를 따른다
  ...saved,
})

watch(store, (s) => localStorage.setItem(KEY, JSON.stringify(s)), { deep: true })
