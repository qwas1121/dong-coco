import { reactive, watch } from 'vue'

// 내 브라우저에만 남는 진행 상황
const KEY = 'gangajibyeol-me'
let saved = {}
try {
  saved = JSON.parse(localStorage.getItem(KEY)) || {}
} catch {}

export const store = reactive({
  found: [], // 찾은 추억 id
  items: {}, // 주운 물건 { 이름: 개수 }
  worn: [], // 창고에서 꺼내 쓰는 물건 key
  dug: {}, // { 날짜: [판 자리 번호] }
  visits: [], // 출석한 날짜
  name: '', // 편지에 쓴 이름
  star: false, // 별자리 찾음
  ...saved,
})

watch(store, (s) => localStorage.setItem(KEY, JSON.stringify(s)), { deep: true })
