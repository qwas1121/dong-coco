<script setup>
import { ref, reactive, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { createPlanet } from './planet.js'
import { store } from './store.js'
import { list, add, chat, shared } from './db.js'
import { today, autoSeason, autoTime, dailySpots, pickReward, eul, whoIsCalled, familyTitle, seasonSpan } from './logic.js'
import { DOGS, MEMORIES, ITEMS, PHOTOS, VIDEOS, LINES } from './config.js'

const SEASON_KO = { spring: '봄', summer: '여름', autumn: '가을', winter: '겨울' }
const TIME_KO = { dawn: '새벽', day: '낮', dusk: '노을', night: '밤' }
const PAGES = { star: '강아지별', book: '도감', photos: '사진', cinema: '상영관', letters: '편지' }
const day = today()
const mmdd = day.slice(5)
const isSehee = new URLSearchParams(location.search).has('sehee') // 추억 상자 채우기 칸은 ?sehee 주소에서만 보인다

// 페이지 이동: 주소 뒤 #이름 으로 구분 (첫 화면 = 강아지별)
const hash = () => (location.hash.slice(1) in PAGES ? location.hash.slice(1) : 'star')
const page = ref(hash())
const onHash = () => {
  page.value = hash()
  scrollTo(0, 0)
}

const canvas = ref(), overlay = ref(), dialog = ref()
const season = ref(autoSeason())
const time = ref(autoTime())
const mode = ref(
  Object.values(DOGS).some((d) => d.birthday === mmdd) ? 'birthday'
    : Object.values(DOGS).some((d) => d.memorial === mmdd) ? 'memorial' : '',
)
const deco = ref(false)
const toast = ref('')
const modal = ref(null) // { type: 'profile' | 'reward' | 'letter' | 'storage', ... }
const picked = ref(null) // 창고에서 고른 물건
const chestTab = ref('items') // 창고 탭: items | memories
const entries = ref([])
const loadError = ref('')
const form = reactive({ name: store.name, text: '', sending: false, sent: false, error: '' })
const memoryText = ref('')
const ghost = reactive({ show: false, x: 0, y: 0, icon: '' })
let planet, toastTimer, firstToday = !store.visits.includes(day), samples = []

if (firstToday) store.visits.push(day)
store.dug = { [day]: store.dug[day] || [] } // 지난 날짜 기록은 버린다

const of = (kind) => entries.value.filter((e) => e.kind === kind)
const letters = computed(() => of('letter').reverse())
const lanternCount = computed(() => of('lantern').length)
const memories = computed(() => [
  ...MEMORIES.map((text, i) => ({ id: 'c' + i, text })),
  ...of('memory').map((e) => ({ id: e.id, text: e.text })),
])
const foundMemories = computed(() => memories.value.filter((m) => store.found.includes(m.id)))
const visitors = computed(() => [
  ...new Set(entries.value.filter((e) => today(new Date(e.created_at)) === day && e.kind !== 'memory').map((e) => e.name)),
])
const status = computed(() => `지금 강아지별은 ${SEASON_KO[season.value]} ${TIME_KO[time.value]}`)
const itemCount = computed(() => ITEMS.filter((it) => store.items[it.name]).length)

function notify(text) {
  toast.value = text
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toast.value = ''), 3000)
}
const pick = (a) => a[Math.floor(Math.random() * a.length)]
function pickLine(id) {
  if (firstToday) return (firstToday = false), pick(LINES.hello)
  if (mode.value && Math.random() < 0.5) return pick(LINES[mode.value])
  const h = new Date().getHours()
  return pick([...LINES[id], ...LINES[id], ...LINES[season.value], ...(h < 11 ? LINES.morning : []), ...(time.value === 'night' ? LINES.night : [])])
}
const sparkles = () => planet.setSparkles(dailySpots(day).filter((s) => !store.dug[day].includes(s.i)))

function onDig(i) {
  store.dug[day].push(i)
  sparkles()
  const r = pickReward(memories.value, store.found, ITEMS)
  if (r.type === 'memory') store.found.push(r.id)
  else store.items[r.name] = (store.items[r.name] || 0) + 1
  modal.value = { ...r, type: 'reward', isMemory: r.type === 'memory' }
}
function onPaw() {
  store.star = true
  notify('동이·코코 별자리를 찾았어!')
}

// 사진: 전체 / 날짜별(달력) / 폴더별
// 아직 사진이 없으면 강아지별에서 찍어 둔 예시 사진(public/photos/sample-*.webp)을 보여준다
const SAMPLE = [[2, '강아지별', '우리 별'], [2, '강아지별', '눈 온 밤'], [5, '산책', '벚나무 아래'], [9, '산책', '동이'], [9, '산책', '코코'], [9, '생일', '생일 축하해'], [14, '산책', '나란히 하늘 보기'], [20, '집', '집 앞에서'], [27, '집', '첫눈']]
  .map(([d, folder, caption], i) => ({ src: `photos/sample-${i + 1}.webp`, date: day.slice(0, 8) + String(d).padStart(2, '0'), folder, caption }))
const photos = [...(PHOTOS.length ? PHOTOS : SAMPLE)].sort((a, b) => (a.date || '').localeCompare(b.date || ''))
const group = (key) => photos.reduce((g, p) => (p[key] && (g[p[key]] ||= []).push(p), g), {})
const byDay = group('date'), folders = group('folder')
const photoView = ref('all') // all | date | folder
const lastDate = photos.findLast((p) => p.date)?.date || day
const month = reactive({ y: +lastDate.slice(0, 4), m: +lastDate.slice(5, 7) }) // 달력에 보이는 달
const dayPick = ref(lastDate)
const folderPick = ref(null)
function moveMonth(step) {
  const d = new Date(month.y, month.m - 1 + step)
  month.y = d.getFullYear()
  month.m = d.getMonth() + 1
}
// 달력 칸: 앞쪽 빈칸(null) + 그 달의 날짜들
const cells = computed(() => {
  const lead = new Date(month.y, month.m - 1, 1).getDay()
  const days = new Date(month.y, month.m, 0).getDate()
  return [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => {
    const date = `${month.y}-${String(month.m).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`
    return { d: i + 1, date, photos: byDay[date] || [] }
  })]
})
const shown = computed(() => photoView.value === 'all' ? photos : photoView.value === 'date' ? byDay[dayPick.value] || [] : folders[folderPick.value] || [])
// 크게 보기: 지금 보이는 목록 안에서 앞뒤로 넘긴다
const openPhoto = (p) => p.src && (modal.value = { type: 'photo', i: shown.value.indexOf(p) })
const pic = computed(() => (modal.value?.type === 'photo' ? shown.value[modal.value.i] : null))
function step(n) {
  const m = modal.value
  if (m?.type === 'photo' && shown.value[m.i + n]?.src) m.i += n
}
let swipeX = 0
const swipe = (e) => {
  if (e.type === 'pointerdown') swipeX = e.clientX
  else if (Math.abs(e.clientX - swipeX) > 48) step(e.clientX < swipeX ? 1 : -1)
}
const dotted = (date) => (date || '').replaceAll('-', '.')
// 날짜·폴더를 고르면 그 사진 목록 제목까지 내려 준다 (위에 붙은 막대 높이는 CSS scroll-margin-top)
const listHead = ref(null)
const reveal = () => nextTick(() => listHead.value?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }))

// 창고
function openStorage() {
  picked.value = ITEMS.find((it) => store.items[it.name]) || null // 가진 것 중 첫 번째를 골라 둔다
  chestTab.value = 'items'
  modal.value = { type: 'storage' }
}
function toggleWorn(key) {
  store.worn = store.worn.includes(key) ? store.worn.filter((k) => k !== key) : [...store.worn, key]
  planet.setWorn(store.worn)
}

// 꾸미기
const next = (r, map) => {
  const k = Object.keys(map)
  r.value = k[(k.indexOf(r.value) + 1) % k.length]
}
const nextSeason = () => next(season, SEASON_KO)
const nextTime = () => next(time, TIME_KO)
const toggleMode = (m) => (mode.value = mode.value === m ? '' : m)
watch([season, time, mode], () => planet?.setLook({ season: season.value, time: time.value, mode: mode.value }))
watch(letters, (l) => planet?.setLetters([...l].reverse()))
watch(lanternCount, (n) => planet?.setLanterns(n))

// 간식·공 버튼: 꾹 눌러 끌기
function grab(e, icon) {
  e.currentTarget.setPointerCapture(e.pointerId)
  Object.assign(ghost, { show: true, x: e.clientX, y: e.clientY, icon })
  samples = [[e.clientX, e.clientY, e.timeStamp]]
}
function drag(e) {
  if (!ghost.show) return
  ghost.x = e.clientX
  ghost.y = e.clientY
  samples.push([e.clientX, e.clientY, e.timeStamp])
  if (samples.length > 5) samples.shift() // 마지막 순간의 속도만 본다
}
function release(e, kind) {
  if (!ghost.show) return
  ghost.show = false
  if (kind === 'snack') {
    if (!planet.dropSnack(e.clientX, e.clientY)) notify('간식을 꾹 눌러서 별 위에 놓아줘!')
    return
  }
  const [x0, y0, t0] = samples[0]
  const dt = Math.max(16, e.timeStamp - t0)
  const vx = (e.clientX - x0) / dt, vy = (e.clientY - y0) / dt
  if (vy > -0.15) notify('공을 꾹 누른 채 위로 휙 밀어줘!')
  else planet.throwBall(vx, vy)
}
// 키보드(Enter)로 눌렀을 때는 앞쪽에 놓고, 적당히 던진다
const keySnack = (e) => e.detail === 0 && planet.dropSnack()
const keyBall = (e) => e.detail === 0 && planet.throwBall(0, -1.2)

// 함께 보는 데이터
async function save(kind, name, text) {
  const row = await add(kind, name, text)
  entries.value.push(row)
  return row
}
async function sendLetter() {
  const name = form.name.trim(), text = form.text.trim()
  if (!name || !text || form.sending) return
  Object.assign(form, { sending: true, error: '', sent: false })
  try {
    await save('letter', name, text)
    store.name = name
    Object.assign(form, { text: '', sent: true })
  } catch (e) {
    form.error = '편지를 보내지 못했어요. 잠시 뒤에 다시 해주세요.'
  }
  form.sending = false
}
async function lightLantern() {
  try {
    await save('lantern', store.name || '가족')
    notify('등불 하나가 하늘로 올라갔어')
  } catch {
    notify('등불을 띄우지 못했어. 잠시 뒤에 다시 해줘')
  }
}
async function addMemory() {
  const text = memoryText.value.trim()
  if (!text) return
  try {
    await save('memory', '세희', text)
    memoryText.value = ''
    notify('추억 상자에 넣었어')
  } catch {
    notify('저장하지 못했어. 잠시 뒤에 다시 해줘')
  }
}
// 대화: 별 위에서 말을 건네면 말풍선으로 대답한다. 기록은 남기지 않는다
const talks = { dongi: [], coco: [] }
const talk = reactive({ text: '', busy: false, error: '' })
const talking = ref(false)
async function ask(id, text) {
  const log = talks[id], d = DOGS[id]
  log.push({ role: 'user', text })
  planet.say(id, '음…')
  try {
    // 부르는 말은 하나만 정해 보낸다. "엄마라고 하면 엄마" 같은 조건을 맡기면 AI가 "언니, 엄마"를 섞어 부른다
    const title = familyTitle(Object.values(talks).flat().filter((m) => m.role === 'user').map((m) => m.text))
    const about = [['호칭과 말투', `가족을 부를 때는 늘 "${title}"라고만 불러. ${d.talk}`], ['좋아한 간식', d.snack], ['버릇', d.habit], ['별명', d.nick], ['가족이 남긴 말', d.word]]
      .filter(([, v]) => v && v !== '적어주기').map((p) => p.join(': ')).join(' / ').slice(0, 400)
    const reply = await chat(id, about, log.slice(-11))
    log.push({ role: 'dog', text: reply })
    return reply
  } catch (e) {
    log.pop()
    throw e
  }
}
async function sendTalk() {
  const text = talk.text.trim()
  if (!text || talk.busy) return
  Object.assign(talk, { text: '', busy: true, error: '' })
  const ids = whoIsCalled(text)
  const done = await Promise.allSettled(ids.map((id) => ask(id, text)))
  // 말풍선이 겹치지 않게 한 아이씩 차례로 말한다
  for (const [i, r] of done.entries()) if (r.status === 'fulfilled') await new Promise((ok) => setTimeout(ok, planet.say(ids[i], r.value)))
  const failed = done.filter((r) => r.status === 'rejected')
  if (failed.length === done.length) talk.text = text // 아무도 못 들었으면 입력칸에 돌려놓는다
  if (failed.length) talk.error = failed[0].reason.message === 'busy' ? '오늘은 이야기를 많이 해서 졸린가 봐. 내일 다시 말 걸어줘.' : '말이 닿지 않았어요. 잠시 뒤에 다시 해주세요.'
  talk.busy = false
}

const dateKo = (iso) => new Date(iso).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' })

watch(modal, (m) => (!m ? dialog.value.close() : dialog.value.open || dialog.value.showModal()), { flush: 'post' })

onMounted(async () => {
  addEventListener('hashchange', onHash)
  planet = createPlanet(canvas.value, overlay.value, {
    onToast: notify, pickLine, onDig, onPaw, onChest: openStorage,
    onGoto: (id) => (location.hash = id),
    onFlower: (entry) => (modal.value = { type: 'letter', ...entry }),
  })
  planet.setLook({ season: season.value, time: time.value, mode: mode.value })
  planet.setWorn(store.worn)
  sparkles()
  try {
    entries.value = await list()
    // 이름을 아는 사람은 하루 한 번 '다녀간 사람'에 남긴다
    if (store.name && !visitors.value.includes(store.name)) await save('visit', store.name)
  } catch (e) {
    loadError.value = '편지를 불러오지 못했어요. 새로고침 해주세요.'
  }
})
onBeforeUnmount(() => {
  removeEventListener('hashchange', onHash)
  planet?.dispose()
})
</script>

<template>
  <!-- 첫 화면: 3D 강아지별만 화면 가득 -->
  <div v-show="page === 'star'" class="hero" :data-time="time">
    <canvas ref="canvas" aria-label="동이와 코코가 사는 강아지별. 밀면 별이 돌아가요"></canvas>
    <div ref="overlay" class="overlay"></div>

    <header class="title">
      <p class="pen">저 하늘 어딘가</p>
      <h1>동이 &amp; 코코의 강아지별</h1>
      <p class="status">{{ status }}<template v-if="store.visits.length > 1"> · {{ store.visits.length }}번째 방문</template></p>
    </header>

    <nav class="menu" aria-label="다른 페이지">
      <a href="#book"><span aria-hidden="true">📖</span>도감</a>
      <a href="#photos"><span aria-hidden="true">📷</span>사진</a>
      <a href="#cinema"><span aria-hidden="true">🎬</span>상영관</a>
      <a href="#letters"><span aria-hidden="true">💌</span>편지</a>
    </nav>

    <p class="toast pen" role="status">{{ toast }}</p>

    <form v-if="talking" class="talkbar" @submit.prevent="sendTalk">
      <div class="say">
        <input v-model="talk.text" maxlength="200" required autocomplete="off" aria-label="동이와 코코에게 하고 싶은 말" placeholder="동이야, 코코야" :disabled="!shared" />
        <button class="btn" :disabled="talk.busy || !shared">{{ talk.busy ? '듣는 중…' : '말 건네기' }}</button>
      </div>
      <p v-if="talk.error" class="error" role="alert">{{ talk.error }}</p>
      <p v-else class="hint">{{ shared ? '이름을 부르면 그 아이만 대답해요. AI가 말투를 흉내 내는 거예요.' : '아직 저장소가 연결되지 않아서 대화할 수 없어요.' }}</p>
      <button type="button" class="btn quiet" @click="talking = false">대화 닫기</button>
    </form>
    <div v-else class="hud">
      <template v-if="!deco">
        <button class="hold" @pointerdown="grab($event, '🦴')" @pointermove="drag" @pointerup="release($event, 'snack')" @pointercancel="ghost.show = false" @click="keySnack">
          <span class="ico" aria-hidden="true">🦴</span>끌어서 간식
        </button>
        <button class="hold" @pointerdown="grab($event, '🎾')" @pointermove="drag" @pointerup="release($event, 'ball')" @pointercancel="ghost.show = false" @click="keyBall">
          <span class="ico" aria-hidden="true">🎾</span>휙 던지기
        </button>
        <button @click="talking = true"><span class="ico" aria-hidden="true">💬</span>말 걸기</button>
        <button @click="openStorage"><span class="ico" aria-hidden="true">🧺</span>창고</button>
        <button @click="deco = true"><span class="ico" aria-hidden="true">🎀</span>꾸미기</button>
      </template>
      <template v-else>
        <button @click="nextSeason"><span class="ico txt">{{ SEASON_KO[season] }}</span>계절</button>
        <button @click="nextTime"><span class="ico txt">{{ TIME_KO[time] }}</span>시간</button>
        <button :aria-pressed="mode === 'birthday'" @click="toggleMode('birthday')"><span class="ico" aria-hidden="true">🎂</span>생일 모드</button>
        <button :aria-pressed="mode === 'memorial'" @click="toggleMode('memorial')"><span class="ico" aria-hidden="true">🕯️</span>기일 모드</button>
        <button v-if="mode === 'memorial'" @click="lightLantern"><span class="ico txt">{{ lanternCount }}</span>등불 띄우기</button>
        <button @click="deco = false"><span class="ico txt">✕</span>닫기</button>
      </template>
    </div>
    <span v-if="ghost.show" class="ghost" :style="{ left: ghost.x + 'px', top: ghost.y + 'px' }">{{ ghost.icon }}</span>
  </div>

  <!-- 나머지 페이지 -->
  <div v-if="page !== 'star'" class="page" :class="page">
    <header class="bar">
      <a class="home" href="#star">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="6.5" fill="currentColor" /><ellipse cx="12" cy="12" rx="11" ry="3.4" fill="none" stroke="currentColor" stroke-width="1.5" /></svg>
        강아지별
      </a>
      <nav aria-label="페이지">
        <a v-for="(label, id) in PAGES" v-show="id !== 'star'" :key="id" :href="'#' + id" :aria-current="page === id ? 'page' : null">{{ label }}</a>
      </nav>
    </header>

    <main>
      <template v-if="page === 'book'">
        <h1>추억 도감</h1>
        <p class="lead">별 위에 반짝이는 곳을 누르면 동이랑 코코가 땅을 파서 추억을 찾아줘. 하루에 세 군데씩 새로 반짝여.</p>

        <ul class="dogs">
          <li v-for="(d, id) in DOGS" :key="id">
            <button :aria-label="d.name + ' 소개 보기'" @click="modal = { type: 'profile', id, ...d }">
              <img v-if="d.photo" class="dog-face" :src="d.photo" alt="" />
              <span v-else class="dog-face" aria-hidden="true">{{ d.name[0] }}</span>
              <span><strong>{{ d.name }}</strong><small>{{ d.days }}</small></span>
            </button>
          </li>
        </ul>

        <h2>찾은 추억 <small>{{ foundMemories.length }} / {{ memories.length }}</small></h2>
        <ul v-if="foundMemories.length" class="notes">
          <li v-for="m in foundMemories" :key="m.id">{{ m.text }}</li>
        </ul>
        <p v-else class="none">아직 찾은 추억이 없어. 별 위 반짝이는 곳을 파보자.</p>

        <h2>주운 물건 <small>{{ itemCount }} / {{ ITEMS.length }}</small></h2>
        <p class="lead">주운 물건은 창고에 모여 있어. 꺼내서 입히거나 별에 놓을 수 있어.<template v-if="store.star"> 발바닥 별자리도 찾았어.</template></p>
        <button class="btn" @click="openStorage">창고 열기</button>

        <form v-if="isSehee" class="write" @submit.prevent="addMemory">
          <label for="memory">추억 상자 채우기 (세희 전용)</label>
          <input id="memory" v-model="memoryText" maxlength="120" placeholder="예) 빙글빙글 돌던 코코" />
          <p class="hint">추억 한 줄을 적으면, 땅을 팔 때 하나씩 랜덤으로 나와.</p>
          <button class="btn">추억 넣기</button>
        </form>
      </template>

      <template v-else-if="page === 'photos'">
        <div class="cover">
          <svg class="sprite" aria-hidden="true"><symbol id="cloud" viewBox="20 0 122 62"><circle cx="48" cy="38" r="20" /><circle cx="82" cy="28" r="27" /><circle cx="114" cy="38" r="19" /><rect x="24" y="38" width="114" height="22" rx="11" /></symbol></svg>
          <svg v-for="n in 5" :key="n" class="cloud" :class="'c' + n" aria-hidden="true"><use href="#cloud" /></svg>
          <div class="cover-head">
            <h1>함께한 시간</h1>
            <p class="lead">처음 만난 날부터 마지막까지.</p>
          </div>
          <ul class="pair">
            <li v-for="(d, id) in DOGS" :key="id">
              <button :aria-label="d.name + ' 소개 보기'" @click="modal = { type: 'profile', id, ...d }">
                <img v-if="d.photo" :src="d.photo" alt="" />
                <span v-else class="initial" aria-hidden="true">{{ d.name[0] }}</span>
                <strong>{{ d.name }}</strong>
                <small>{{ d.days }}</small>
              </button>
            </li>
          </ul>
          <div class="grass" aria-hidden="true"><i></i><i></i><i></i></div>
        </div>

        <div class="tools">
          <div class="seg" role="tablist" aria-label="사진 보는 방법">
            <button v-for="(label, v) in { all: '전체', date: '날짜별', folder: '폴더별' }" :key="v" role="tab" :aria-selected="photoView === v" @click="photoView = v; folderPick = null">{{ label }}</button>
          </div>
          <span>사진 {{ photos.length }}장</span>
        </div>

        <template v-if="photoView === 'date'">
          <div class="cal-head">
            <strong>{{ String(month.m).padStart(2, '0') }}</strong>
            <span>{{ month.y }}년</span>
            <button aria-label="이전 달" @click="moveMonth(-1)"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M14.5 6 8.5 12l6 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg></button>
            <button aria-label="다음 달" @click="moveMonth(1)"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="m9.5 6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg></button>
          </div>
          <ol class="cal">
            <li v-for="w in '일월화수목금토'" :key="w" class="wd" aria-hidden="true">{{ w }}</li>
            <li v-for="(c, i) in cells" :key="i">
              <button v-if="c" :disabled="!c.photos.length" :aria-pressed="dayPick === c.date" :aria-label="`${month.m}월 ${c.d}일, 사진 ${c.photos.length}장`" @click="dayPick = c.date; reveal()">
                {{ c.d }}
                <template v-if="c.photos.length">
                  <img v-if="c.photos[0].src" :src="c.photos[0].src" alt="" loading="lazy" />
                  <span v-else class="blank"></span>
                  <i v-if="c.photos.length > 1">{{ c.photos.length }}</i>
                </template>
              </button>
            </li>
          </ol>
          <h2 v-if="shown.length" ref="listHead">{{ +dayPick.slice(5, 7) }}월 {{ +dayPick.slice(8) }}일 <small>{{ shown.length }}장</small></h2>
        </template>

        <template v-if="photoView === 'folder'">
          <ul v-if="!folderPick" class="albums">
            <li v-for="(list, name) in folders" :key="name">
              <button :aria-label="name + ' 폴더 열기, ' + list.length + '장'" @click="folderPick = name; reveal()">
                <span class="pile">
                  <small>{{ list.length }}장</small>
                  <!-- 첫 사진이 맨 위에 오게 거꾸로 쌓는다 -->
                  <span v-for="p in list.slice(0, 3).reverse()" :key="p.src + p.date" class="st">
                    <img v-if="p.src" :src="p.src" alt="" loading="lazy" />
                    <span v-else class="blank"></span>
                  </span>
                </span>
                <strong>{{ name }}</strong>
                <span class="when">{{ seasonSpan(list, SEASON_KO) }}</span>
              </button>
            </li>
          </ul>
          <div v-else ref="listHead" class="folder-head">
            <button aria-label="폴더 목록으로" @click="folderPick = null"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M14.5 6 8.5 12l6 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg></button>
            <h2>{{ folderPick }}</h2>
            <span>{{ shown.length }}장</span>
            <p>{{ seasonSpan(shown, SEASON_KO) }}</p>
          </div>
        </template>

        <ul class="album" :class="{ stamps: photoView === 'folder' }">
          <li v-for="(p, i) in shown" :key="i">
            <button v-if="p.src" :aria-label="(p.caption || '사진') + ' 크게 보기'" @click="openPhoto(p)">
              <img :src="p.src" :alt="p.caption || ''" loading="lazy" />
            </button>
            <div v-else class="blank"></div>
            <time v-if="photoView === 'all' && p.date" :datetime="p.date">{{ dotted(p.date) }}</time>
          </li>
        </ul>
        <p v-if="!PHOTOS.length" class="hint">지금 보이는 건 강아지별에서 찍어 둔 예시 사진이에요. 세희가 고른 사진을 넣으면 바뀌어요.</p>
      </template>

      <template v-else-if="page === 'cinema'">
        <h1>강아지별 상영관</h1>
        <p class="lead">현실에선 못 해봤지만, 강아지별에서는 이렇게 지내.</p>
        <ul class="films">
          <li v-for="v in VIDEOS" :key="v.title">
            <video v-if="v.src" :src="v.src" controls playsinline preload="none"></video>
            <div v-else class="screen">영상 파일 넣을 자리</div>
            <h2>{{ v.title }}</h2>
          </li>
        </ul>
      </template>

      <template v-else-if="page === 'letters'">
        <h1>강아지별로 보내는 편지</h1>
        <p class="lead">가족 누구나 한 줄씩. 보내면 별똥별이 되어 날아가서, 강아지별 위에 꽃 한 송이로 피어나.</p>

        <form class="write" @submit.prevent="sendLetter">
          <label for="from">보내는 사람</label>
          <input id="from" v-model="form.name" maxlength="12" required autocomplete="nickname" />
          <label for="text">편지</label>
          <textarea id="text" v-model="form.text" maxlength="200" rows="3" required></textarea>
          <button class="btn" :disabled="form.sending">{{ form.sending ? '보내는 중…' : '별똥별로 보내기' }}</button>
          <p v-if="form.error" class="error" role="alert">{{ form.error }}</p>
          <p v-if="form.sent" class="sent" role="status">
            <span class="shooting" aria-hidden="true"></span>
            강아지별에 꽃 한 송이가 피었어. <a href="#star">꽃 보러 가기</a>
          </p>
          <p v-if="!shared" class="hint">아직 공유 저장소가 연결되지 않아서, 편지는 이 기기에서만 보여요.</p>
        </form>

        <h2>오늘 다녀간 사람</h2>
        <p class="lead">{{ visitors.length ? visitors.join(', ') : '아직 없어요' }}</p>

        <h2 v-if="letters.length">받은 편지 <small>{{ letters.length }}통</small></h2>
        <p v-if="loadError" class="error" role="alert">{{ loadError }}</p>
        <ul class="mail">
          <li v-for="l in letters" :key="l.id">
            <p>{{ l.text }}</p>
            <footer><span>{{ l.name }}</span><time>{{ dateKo(l.created_at) }}</time></footer>
          </li>
        </ul>
      </template>
    </main>
    <footer class="bye">거기서도 둘이 사이좋게</footer>
  </div>

  <dialog ref="dialog" :class="modal?.type" @close="modal = null" @click="$event.target === dialog && dialog.close()" @keydown.left="step(-1)" @keydown.right="step(1)">
    <div v-if="modal?.type === 'profile'" class="sheet">
      <img v-if="modal.photo" class="face" :src="modal.photo" :alt="modal.name + ' 얼굴'" />
      <div v-else class="face" aria-hidden="true">{{ modal.name[0] }}</div>
      <h3>{{ modal.name }}</h3>
      <p class="days">{{ modal.days }}</p>
      <dl>
        <dt>좋아한 간식</dt><dd>{{ modal.snack }}</dd>
        <dt>버릇</dt><dd>{{ modal.habit }}</dd>
        <dt>별명</dt><dd>{{ modal.nick }}</dd>
      </dl>
      <p class="pen word">{{ modal.word }}</p>
      <a v-if="page !== 'photos'" href="#photos" @click="dialog.close()">사진 보러 가기</a>
    </div>
    <div v-else-if="modal?.type === 'reward'" class="sheet">
      <template v-if="modal.isMemory">
        <p class="eyebrow pen">추억을 찾았어!</p>
        <p class="pen word">{{ modal.text }}</p>
      </template>
      <template v-else>
        <p class="big" aria-hidden="true">{{ modal.icon }}</p>
        <p class="pen word">{{ eul(modal.name) }} 주웠어!</p>
      </template>
    </div>
    <div v-else-if="modal?.type === 'letter'" class="sheet">
      <p class="eyebrow pen">꽃에 담긴 편지</p>
      <p class="pen word">{{ modal.text }}</p>
      <small>{{ modal.name }}, {{ dateKo(modal.created_at) }}</small>
    </div>
    <figure v-else-if="pic" class="photo" @pointerdown="swipe" @pointerup="swipe">
      <img :src="pic.src" :alt="pic.caption || ''" />
      <figcaption>
        <span v-if="pic.caption">{{ pic.caption }}</span>
        <time v-if="pic.date" :datetime="pic.date">{{ dotted(pic.date) }}</time>
      </figcaption>
      <button class="nav prev" aria-label="이전 사진" :disabled="!shown[modal.i - 1]?.src" @click="step(-1)"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M14.5 6 8.5 12l6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg></button>
      <button class="nav next" aria-label="다음 사진" :disabled="!shown[modal.i + 1]?.src" @click="step(1)"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="m9.5 6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg></button>
    </figure>
    <div v-else-if="modal?.type === 'storage'" class="chest">
      <div class="chest-tabs" role="tablist" aria-label="창고">
        <button role="tab" :aria-selected="chestTab === 'items'" @click="chestTab = 'items'">물건</button>
        <button role="tab" :aria-selected="chestTab === 'memories'" @click="chestTab = 'memories'">추억</button>
      </div>
      <button class="chest-close" aria-label="창고 닫기" @click="dialog.close()">✕</button>
      <div v-if="chestTab === 'items'" class="chest-body">
        <ul class="slots">
          <li v-for="it in ITEMS" :key="it.key">
            <button
              class="slot" :disabled="!store.items[it.name]" :aria-pressed="picked?.key === it.key"
              :aria-label="store.items[it.name] ? it.name : '아직 못 찾은 물건'" @click="picked = it"
            >
              <span class="pic" aria-hidden="true">{{ store.items[it.name] ? it.icon : '?' }}</span>
              <span v-if="store.items[it.name]" class="count">x{{ store.items[it.name] }}</span>
              <span v-if="store.worn.includes(it.key)" class="using" aria-label="사용 중">✓</span>
            </button>
          </li>
          <li v-for="i in 9 - ITEMS.length" :key="i"><span class="slot empty"></span></li>
        </ul>
        <aside class="detail" aria-live="polite">
          <template v-if="picked">
            <span class="tile" aria-hidden="true">{{ picked.icon }}</span>
            <strong>{{ picked.name }}</strong>
            <small>{{ picked.use }}</small>
            <button class="use" @click="toggleWorn(picked.key)">{{ store.worn.includes(picked.key) ? '도로 넣기' : '꺼내 쓰기' }}</button>
          </template>
          <template v-else>
            <span class="tile none" aria-hidden="true">?</span>
            <small>별 위 반짝이는 곳을 파면 물건이 나와</small>
          </template>
        </aside>
      </div>
      <div v-else class="chest-body one">
        <ul v-if="foundMemories.length" class="board memories pen">
          <li v-for="m in foundMemories" :key="m.id">{{ m.text }}</li>
        </ul>
        <p v-else class="board">아직 찾은 추억이 없어.<br />반짝이는 곳을 파보자.</p>
      </div>
    </div>
    <button v-if="modal?.type !== 'storage'" class="done" @click="dialog.close()">{{ modal?.type === 'reward' ? (modal.isMemory ? '도감에 담기' : '창고에 넣기') : '닫기' }}</button>
  </dialog>
</template>
