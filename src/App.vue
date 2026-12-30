<script setup>
import { ref, reactive, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { createPlanet } from './planet.js'
import { store } from './store.js'
import { list, add, chat, shared, shotList, addShot } from './db.js'
import { today, autoSeason, autoTime, whoIsCalled, familyTitle, seasonSpan, weatherOf, linePool } from './logic.js'
import { musicBox } from './musicbox.js'
import { DOGS, MEMORIES, PHOTOS, VIDEOS, LINES } from './config.js'

const SEASON_KO = { spring: '봄', summer: '여름', autumn: '가을', winter: '겨울' }
const TIME_KO = { dawn: '새벽', day: '낮', dusk: '노을', night: '밤' }
const PAGES = { star: '강아지별', book: '도감', photos: '사진', cinema: '상영관', letters: '편지' }
const day = today()
const mmdd = day.slice(5)

// 페이지 이동: 주소 뒤 #이름 으로 구분 (첫 화면 = 강아지별)
const hash = () => (location.hash.slice(1) in PAGES ? location.hash.slice(1) : 'star')
const page = ref(hash())
const onHash = () => {
  page.value = hash()
  menuOpen.value = false
  scrollTo(0, 0)
}

const canvas = ref(), overlay = ref(), dialog = ref()
const season = ref(autoSeason())
const time = ref(autoTime())
const mode = ref(
  Object.values(DOGS).some((d) => d.birthday === mmdd) ? 'birthday'
    : Object.values(DOGS).some((d) => d.memorial === mmdd) ? 'memorial' : '',
)
const weather = ref('') // 서울의 지금 날씨: rain | snow | ''
// 서울 시계와 날씨를 따라간다. 시간은 5분마다, 날씨는 30분마다 다시 본다
async function readWeather() {
  try {
    const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=37.57&longitude=126.98&current=weather_code')
    weather.value = weatherOf((await r.json()).current.weather_code)
  } catch {} // 날씨를 못 받으면 아무것도 안 내리는 채로 둔다
}
const clockTimer = setInterval(() => { season.value = autoSeason(); time.value = autoTime() }, 3e5)
const weatherTimer = setInterval(readWeather, 18e5)
const toast = ref('')
const zoomed = ref(false) // 강아지를 확대해 보는 중이면 제목을 비켜 준다
const menuOpen = ref(false) // 폰에서 햄버거로 여는 메뉴
const modal = ref(null) // { type: 'profile' | 'letter' | 'photo' | 'storage' | 'memory', ... }
const onStar = ref(null) // 지금 별 위에 펼쳐 둔 추억
const entries = ref([])
const loadError = ref('')
const form = reactive({ name: store.name, text: '', sending: false, sent: false, error: '' })
let planet, toastTimer, firstToday = !store.visits.includes(day)

if (firstToday) store.visits.push(day)

const of = (kind) => entries.value.filter((e) => e.kind === kind)
const letters = computed(() => of('letter').reverse())
const lanternCount = computed(() => of('lantern').length)
const visitors = computed(() => [
  ...new Set(entries.value.filter((e) => today(new Date(e.created_at)) === day && e.kind !== 'memory').map((e) => e.name)),
])
// 기일: 오늘이 기일인 아이가 먼저 마중 나온다 (미리 보기로 켰으면 둘 다 함께)
// 꾸밈 모드(새해·크리스마스)는 하나만. 고른 건 그대로 남고, 아직 안 골랐으면 날짜를 따른다
// 기일 모드를 켜 둔 동안은 꾸밈을 쉰다
if (store.xmas != null) { store.theme ??= store.xmas ? 'xmas' : ''; delete store.xmas } // 예전에 크리스마스만 따로 켜고 끄던 값
const autoTheme = ['12-31', '01-01', '01-02', '01-03'].includes(mmdd) ? 'newyear' : mmdd.startsWith('12') ? 'xmas' : ''
const theme = computed(() => (mode.value === 'memorial' ? '' : store.theme ?? autoTheme))
const xmas = computed(() => theme.value === 'xmas')
const newyear = computed(() => theme.value === 'newyear')
function pickTheme(t) {
  if (mode.value === 'memorial') toggleMode('memorial')
  store.theme = theme.value === t ? '' : t
}
const carol = musicBox('carol')
// 캐럴은 크리스마스 모드면 늘 흐른다. 브라우저가 첫 터치 전엔 소리를 막아서 첫 터치에 시작한다
const touched = ref(false)
addEventListener('pointerdown', () => (touched.value = true), { once: true })
addEventListener('keydown', () => (touched.value = true), { once: true })
let caroling = false
watch(() => xmas.value && !store.mute && mode.value !== 'memorial' && touched.value && page.value === 'star', (on) => {
  if (on !== caroling) caroling = carol.toggle()
})
const leadId = Object.keys(DOGS).find((id) => DOGS[id].memorial === mmdd) || null
const togetherDays = (d, short) => `${d.name}와${short ? '' : ' 함께한 날'} ${(Math.round((Date.parse(d.gone) - Date.parse(d.since)) / 864e5) + 1).toLocaleString()}일${d.sinceMore ? ' 넘게' : ''}`
const status = computed(() => mode.value === 'memorial'
  ? (leadId ? [DOGS[leadId]] : Object.values(DOGS)).filter((d) => d.gone && d.since).map((d, _, all) => togetherDays(d, all.length > 1)).join(', ')
  : `지금 강아지별은 ${{ rain: '비 오는 ', snow: '눈 오는 ' }[weather.value] || ''}${SEASON_KO[season.value]} ${TIME_KO[time.value]}`)
const offeringCount = computed(() => of('visit').filter((e) => e.text === '꽃').length)

function notify(text) {
  toast.value = text
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toast.value = ''), 3000)
}
const pick = (a) => a[Math.floor(Math.random() * a.length)]
function pickLine(id) {
  if (firstToday) return (firstToday = false), pick(LINES.hello)
  if (mode.value && Math.random() < 0.5) return pick(LINES[mode.value])
  if (xmas.value && Math.random() < 0.4) return pick(LINES.xmas)
  if (newyear.value && Math.random() < 0.4) return pick(LINES.newyear)
  return pick(linePool(LINES, id, { season: season.value, weather: weather.value }))
}
const openChest = () => (modal.value = { type: 'storage' }) // 아래 추억 버튼
function showOnStar(m) {
  onStar.value = m
  planet.showMemory(m?.scene, m?.line)
  if (m) dialog.value.close()
}
const openMemory = (m) => (modal.value = { type: 'memory', ...m })
function onPaw() {
  store.star = true
  notify('동이·코코 별자리를 찾았어!')
}

// 사진: 전체 / 날짜별(달력) / 폴더별
// 아직 사진이 없으면 강아지별에서 찍어 둔 예시 사진(public/photos/sample-*.webp)을 보여준다
const SAMPLE = [[2, '강아지별', '우리 별'], [2, '강아지별', '눈 온 밤'], [5, '산책', '벚나무 아래'], [9, '산책', '동이'], [9, '산책', '코코'], [9, '생일', '생일 축하해'], [14, '산책', '나란히 하늘 보기'], [20, '집', '집 앞에서'], [27, '집', '첫눈']]
  .map(([d, folder, caption], i) => ({ src: `photos/sample-${i + 1}.webp`, date: day.slice(0, 8) + String(d).padStart(2, '0'), folder, caption }))
const shots = ref([]) // 별에서 찍은 사진
const photos = computed(() => [...(PHOTOS.length ? PHOTOS : SAMPLE), ...shots.value.map((s) => ({ src: s.src, date: s.name.slice(0, 10), folder: '강아지별', caption: '별에서 찍은 사진' }))]
  .sort((a, b) => (a.date || '').localeCompare(b.date || '')))
const group = (key) => photos.value.reduce((g, p) => (p[key] && (g[p[key]] ||= []).push(p), g), {})
const byDay = computed(() => group('date')), folders = computed(() => group('folder'))
// 카메라 모드: 메뉴와 버튼을 모두 치우고 뷰파인더와 셔터만 둔다
const shooting = ref(false)
const snapping = ref(false)
function startShoot() {
  modeOpen.value = false
  if (onStar.value) showOnStar(null) // 추억 장면과 같은 자리에 서니까 치운다
  if (planet.photoMode(true)) shooting.value = true
}
watch(shooting, (on) => !on && planet.photoMode(false))
const lastShot = ref('') // 방금 찍은 사진 미리 보기
const flash = ref(0) // 바뀔 때마다 번쩍임을 다시 튼다
let shutterCtx
function shutterSound() { // 찰칵: 짧게 사그라드는 잡음
  shutterCtx ||= new AudioContext()
  const c = shutterCtx, b = c.createBuffer(1, c.sampleRate * 0.09, c.sampleRate), d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3 * 0.5
  const s = c.createBufferSource()
  s.buffer = b
  s.connect(c.destination)
  s.start()
}
async function takeShot() {
  if (snapping.value) return
  snapping.value = true
  try {
    const blob = await planet.snap()
    flash.value++
    shutterSound()
    URL.revokeObjectURL(lastShot.value)
    lastShot.value = URL.createObjectURL(blob)
    shots.value.push(await addShot(`${day}_${Date.now()}.jpg`, blob))
    notify('찰칵! 사진첩에 올렸어')
  } catch {
    notify('사진을 올리지 못했어. 잠시 뒤에 다시 해줘')
  } finally {
    snapping.value = false
  }
}
const photoView = ref('all') // all | date | folder
const lastDate = photos.value.findLast((p) => p.date)?.date || day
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
    return { d: i + 1, date, photos: byDay.value[date] || [] }
  })]
})
const shown = computed(() => photoView.value === 'all' ? photos.value : photoView.value === 'date' ? byDay.value[dayPick.value] || [] : folders.value[folderPick.value] || [])
// 크게 보기: 지금 보이는 목록 안에서 앞뒤로 넘긴다
const openPhoto = (p) => p.src && (modal.value = { type: 'photo', i: shown.value.indexOf(p) })
const album = computed(() => modal.value?.list || shown.value) // 추억 사진을 열었으면 그 추억 안에서만 넘긴다
const pic = computed(() => (modal.value?.type === 'photo' ? album.value[modal.value.i] : null))
function step(n) {
  const m = modal.value
  if (m?.type === 'photo' && album.value[m.i + n]?.src) m.i += n
}
const openMemoryPhoto = (m, i) => (modal.value = { type: 'photo', i, list: m.photos.map((src) => ({ src, caption: m.title, date: m.date })) })
let swipeX = 0
const swipe = (e) => {
  if (e.type === 'pointerdown') swipeX = e.clientX
  else if (Math.abs(e.clientX - swipeX) > 48) step(e.clientX < swipeX ? 1 : -1)
}
const dotted = (date) => (date || '').replaceAll('-', '.')
// 날짜·폴더를 고르면 그 사진 목록 제목까지 내려 준다 (위에 붙은 막대 높이는 CSS scroll-margin-top)
const listHead = ref(null)
const reveal = () => nextTick(() => listHead.value?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }))

// 꾸미기
const toggleMode = (m) => (mode.value = mode.value === m ? '' : m)
watch([season, time, mode, weather, xmas, newyear, () => store.baby], () => planet?.setLook({ season: season.value, time: time.value, mode: mode.value, lead: leadId, weather: weather.value, xmas: xmas.value, newyear: newyear.value, baby: !!store.baby }))
watch(offeringCount, (n) => planet?.setOfferings(n))
watch(mode, (m) => m !== 'memorial' && (together.value = false))
watch(letters, (l) => planet?.setLetters([...l].reverse()))
watch(lanternCount, (n) => planet?.setLanterns(n))

// 놀기 판: 하는 일을 이름이 붙은 버튼으로 고른다 (별 위 소품을 눌러도 되지만 무엇인지 알기 어려워서)
const playOpen = ref(false)
function play(kind) {
  playOpen.value = false
  if (kind === 'snack') planet.dropSnack() && mode.value === 'memorial' && favoriteSnack()
  else if (kind === 'ball') planet.throwBall((Math.random() - 0.5) * 1.2, -(0.8 + Math.random() * 0.8))
  else planet[kind]()
}

// 기일에 함께 하기
const together = ref(false)
const box = musicBox()
const playing = ref(false)
function favoriteSnack() {
  const id = leadId || pick(Object.keys(DOGS)), d = DOGS[id]
  notify(`${d.name}가 좋아하던 ${pick(d.snack.split(',').map((x) => x.trim()))}!`)
}
async function placeFlower() {
  try {
    await save('visit', store.name || '가족', '꽃')
    notify('강아지집 앞에 꽃 한 송이를 놓았어')
  } catch {
    notify('꽃을 놓지 못했어. 잠시 뒤에 다시 해줘')
  }
}
function tellMemory() {
  const m = pick(MEMORIES)
  if (m) planet.say(m.dog, `${m.title}, 기억나?`)
}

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
// 대화: 별 위에서 말을 건네면 말풍선으로 대답한다. 기록은 남기지 않는다
const talks = { dongi: [], coco: [] }
const talk = reactive({ text: '', busy: false, error: '' })
const talking = ref(false)
const modeOpen = ref(false) // 크리스마스·캐럴·기일 모드를 모아 둔 판
const onKey = (e) => e.key === 'Escape' && ((shooting.value = false), (modeOpen.value = playOpen.value = false))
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
  addEventListener('keydown', onKey)
  planet = createPlanet(canvas.value, overlay.value, {
    onToast: notify, pickLine, onPaw,
    onMemory: () => onStar.value && openMemory(onStar.value),
    onGoto: (id) => (location.hash = id),
    onZoom: (z) => (zoomed.value = z),
    onFlower: (entry) => (modal.value = { type: 'letter', ...entry }),
  })
  planet.setLook({ season: season.value, time: time.value, mode: mode.value, lead: leadId, weather: weather.value, xmas: xmas.value, newyear: newyear.value, baby: !!store.baby })
  // 서울 1월 1일 0시: 새해 모드면 불꽃이 한꺼번에 터진다
  // shortcut: 31일에 페이지를 열어 둔 채 기다릴 때만 맞춘다. 탭이 잠들면 조금 늦을 수 있다
  const untilNewYear = Date.UTC(+day.slice(0, 4) + 1, 0, 1) - 9 * 36e5 - Date.now()
  if (mmdd === '12-31' && untilNewYear > 0) setTimeout(() => {
    if (!newyear.value) return
    planet.celebrate()
    notify('새해 복 많이 받아!')
  }, untilNewYear)
  readWeather()
  shotList().then((s) => (shots.value = s), () => {}) // 사진 저장소를 아직 안 만들었으면 예전처럼 둔다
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
  removeEventListener('keydown', onKey)
  clearInterval(clockTimer)
  clearInterval(weatherTimer)
  planet?.dispose()
})
</script>

<template>
  <!-- 첫 화면: 3D 강아지별만 화면 가득 -->
  <div v-show="page === 'star'" class="hero" :class="{ zoomed, 'cam-on': shooting, dawn: newyear && time !== 'night' }" :data-time="time">
    <canvas ref="canvas" aria-label="동이와 코코가 사는 강아지별. 밀면 별이 돌아가요" @pointerdown="menuOpen = modeOpen = playOpen = false"></canvas>

    <header class="title">
      <p class="pen">{{ newyear ? '새해 복 많이 받아' : xmas ? '메리 크리스마스' : '저 하늘 어딘가' }}</p>
      <h1>동이 &amp; 코코의 강아지별</h1>
      <p class="status">{{ status }}<span v-if="mode !== 'memorial' && store.visits.length > 1" class="visits"> · {{ store.visits.length }}번째 방문</span></p>
    </header>

    <!-- 말풍선은 제목보다 위에 그린다 -->
    <div ref="overlay" class="overlay"></div>

    <button class="burger" :aria-expanded="menuOpen" aria-controls="star-menu" aria-label="메뉴" @click="menuOpen = !menuOpen">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path :d="menuOpen ? 'M6 6l12 12M18 6 6 18' : 'M4 7h16M4 12h16M4 17h16'" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
    </button>
    <nav id="star-menu" class="menu" :class="{ open: menuOpen }" aria-label="다른 페이지">
      <a href="#book"><span aria-hidden="true">📖</span>도감</a>
      <a href="#photos"><span aria-hidden="true">📷</span>사진</a>
      <a href="#cinema"><span aria-hidden="true">🎬</span>상영관</a>
      <a href="#letters"><span aria-hidden="true">💌</span>편지</a>
    </nav>

    <button v-if="xmas && mode !== 'memorial'" class="mute" :aria-pressed="!!store.mute" :aria-label="store.mute ? '캐럴 다시 듣기' : '캐럴 음소거'" @click="store.mute = !store.mute">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" /><path :d="store.mute ? 'M16 9.5l5 5M21 9.5l-5 5' : 'M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11'" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
    </button>
    <p class="toast pen" role="status">{{ toast }}</p>
    <div v-if="onStar" class="memory-chip">
      <strong><span aria-hidden="true">{{ onStar.icon }}</span> {{ onStar.title }}</strong>
      <button class="more" @click="openMemory(onStar)">자세히 보기</button>
      <button class="x" aria-label="추억 장면 치우기" @click="showOnStar(null)">✕</button>
    </div>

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
      <template v-if="together">
        <button @click="placeFlower"><span class="ico txt">{{ offeringCount }}</span>꽃 놓기</button>
        <button @click="tellMemory"><span class="ico" aria-hidden="true">📖</span>추억 듣기</button>
        <button :aria-pressed="playing" @click="playing = box.toggle()"><span class="ico" aria-hidden="true">🎵</span>오르골</button>
        <button @click="lightLantern"><span class="ico txt">{{ lanternCount }}</span>등불 띄우기</button>
        <button @click="together = false"><span class="ico txt">✕</span>닫기</button>
      </template>
      <template v-else>
        <button v-if="mode === 'memorial'" @click="together = true"><span class="ico" aria-hidden="true">🌈</span>함께하기</button>
        <button :aria-expanded="playOpen" aria-controls="play-panel" @click="playOpen = !playOpen; modeOpen = false"><span class="ico" aria-hidden="true">🐾</span>놀기</button>
        <div v-if="playOpen" id="play-panel" class="mode-panel play-panel">
          <button @click="play('snack')"><span aria-hidden="true">🦴</span>{{ mode === 'memorial' ? '좋아하던 간식 주기' : '간식 주기' }}</button>
          <button v-if="mode !== 'memorial'" @click="play('ball')"><span aria-hidden="true">🎾</span>공 던지기</button>
          <button @click="play('chaseButterfly')"><span aria-hidden="true">🦋</span>나비 쫓기</button>
          <button v-if="newyear" @click="play('eatTteok')"><span aria-hidden="true">🥣</span>떡국 먹이기</button>
          <button v-if="newyear" @click="play('sebae')"><span aria-hidden="true">🙇</span>세배 받기</button>
          <button v-if="xmas" @click="play('openGift')"><span aria-hidden="true">🎁</span>선물 열기</button>
        </div>
        <button @click="talking = true"><span class="ico" aria-hidden="true">💬</span>말 걸기</button>
        <button @click="openChest"><span class="ico" aria-hidden="true">🧺</span>추억</button>
        <button @click="startShoot"><span class="ico" aria-hidden="true">📷</span>사진 찍기</button>
        <button :aria-expanded="modeOpen" aria-controls="mode-panel" @click="modeOpen = !modeOpen; playOpen = false"><span class="ico" aria-hidden="true">✨</span>모드</button>
        <div v-if="modeOpen" id="mode-panel" class="mode-panel">
          <button role="switch" :aria-checked="!!store.baby" @click="store.baby = !store.baby"><span aria-hidden="true">🧸</span>뽀짝 모드<i class="sw"></i></button>
          <div class="one" role="group" aria-label="모드는 하나만 고를 수 있어요">
            <button role="switch" :aria-checked="newyear" @click="pickTheme('newyear')"><span aria-hidden="true">🎍</span>새해<i class="sw"></i></button>
            <button role="switch" :aria-checked="xmas" @click="pickTheme('xmas')"><span aria-hidden="true">🎄</span>크리스마스<i class="sw"></i></button>
            <button role="switch" :aria-checked="mode === 'memorial'" @click="toggleMode('memorial'); modeOpen = false"><span aria-hidden="true">🕯️</span>기일 모드<i class="sw"></i></button>
          </div>
        </div>
      </template>
    </div>
    <template v-if="shooting">
      <div class="finder" aria-hidden="true"></div>
      <span v-if="flash" :key="flash" class="flash" aria-hidden="true"></span>
      <button class="cam-x" aria-label="사진 찍기 끝내기" @click="shooting = false">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
      </button>
      <div class="cam-bar">
        <a v-if="lastShot" class="last" href="#photos" aria-label="찍은 사진 보러 사진첩으로"><img :src="lastShot" alt="" /></a>
        <button class="shutter" :disabled="snapping" aria-label="찰칵, 사진 찍기" @click="takeShot"></button>
      </div>
    </template>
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

        <ul class="dogs">
          <li v-for="(d, id) in DOGS" :key="id">
            <button :aria-label="d.name + ' 소개 보기'" @click="modal = { type: 'profile', id, ...d }">
              <img v-if="d.photo" class="dog-face" :src="d.photo" alt="" />
              <span v-else class="dog-face" aria-hidden="true">{{ d.name[0] }}</span>
              <span><strong>{{ d.name }}</strong><small>{{ d.days }}</small></span>
            </button>
          </li>
        </ul>

        <h2>추억</h2>
        <ul class="memories">
          <li v-for="m in MEMORIES" :key="m.title">
            <h3>{{ m.title }}</h3>
            <p class="when"><time v-if="m.date" :datetime="m.date">{{ dotted(m.date) }}</time> {{ m.place }}</p>
            <p class="story">{{ m.text }}</p>
            <ul v-if="m.photos.length" class="memory-photos">
              <li v-for="(src, i) in m.photos" :key="src">
                <button :aria-label="m.title + ' 사진 ' + (i + 1) + ' 크게 보기'" @click="openMemoryPhoto(m, i)"><img :src="src" alt="" loading="lazy" /></button>
              </li>
            </ul>
          </li>
        </ul>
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
    <div v-else-if="modal?.type === 'storage'" class="chest">
      <div class="chest-tabs"><h2 class="tab">추억 상자</h2></div>
      <button class="chest-close" aria-label="추억 상자 닫기" @click="dialog.close()">✕</button>
      <div class="chest-body one">
        <ul class="slots">
          <li v-for="m in MEMORIES" :key="m.title">
            <button class="slot" :aria-pressed="onStar?.title === m.title" @click="showOnStar(m)">
              <span class="pic" aria-hidden="true">{{ m.icon }}</span>
              <span class="name">{{ m.title }}</span>
            </button>
          </li>
          <li v-for="i in Math.max(0, 8 - MEMORIES.length)" :key="'e' + i"><span class="slot empty"></span></li>
        </ul>
        <p class="chest-hint">누르면 별 위에 그날이 펼쳐져</p>
      </div>
    </div>
    <div v-else-if="modal?.type === 'memory'" class="sheet memory-detail">
      <h3>{{ modal.title }}</h3>
      <p class="when"><time v-if="modal.date" :datetime="modal.date">{{ dotted(modal.date) }}</time> {{ modal.place }}</p>
      <p class="story">{{ modal.text }}</p>
      <ul v-if="modal.photos?.length" class="memory-photos">
        <li v-for="(src, i) in modal.photos" :key="src">
          <button :aria-label="modal.title + ' 사진 ' + (i + 1) + ' 크게 보기'" @click="openMemoryPhoto(modal, i)"><img :src="src" alt="" /></button>
        </li>
      </ul>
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
      <button class="nav prev" aria-label="이전 사진" :disabled="!album[modal.i - 1]?.src" @click="step(-1)"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M14.5 6 8.5 12l6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg></button>
      <button class="nav next" aria-label="다음 사진" :disabled="!album[modal.i + 1]?.src" @click="step(1)"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="m9.5 6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg></button>
    </figure>
    <button v-if="modal?.type !== 'storage'" class="done" @click="dialog.close()">닫기</button>
  </dialog>
</template>
