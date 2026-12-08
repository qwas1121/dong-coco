<script setup>
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { createPlanet } from './planet.js'
import { store } from './store.js'
import { list, add, chat, shared } from './db.js'
import { today, autoSeason, autoTime, dailySpots, pickReward, eul } from './logic.js'
import { DOGS, MEMORIES, ITEMS, PHOTOS, VIDEOS, LINES } from './config.js'

const SEASON_KO = { spring: '봄', summer: '여름', autumn: '가을', winter: '겨울' }
const TIME_KO = { dawn: '새벽', day: '낮', dusk: '노을', night: '밤' }
const PAGES = { star: '강아지별', book: '도감', photos: '사진', cinema: '상영관', letters: '편지', talk: '대화' }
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
// 아직 사진이 없으면 모양을 볼 수 있게 빈 칸 몇 개를 보여준다
const SAMPLE = [2, 2, 5, 9, 9, 9, 14, 20, 27].map((d, i) => ({ src: '', date: day.slice(0, 8) + String(d).padStart(2, '0'), folder: ['산책', '집', '여행'][i % 3] }))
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
const openPhoto = (p) => p.src && (modal.value = { type: 'photo', ...p })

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
// 대화: 기록은 남기지 않고 이 화면에 있는 동안만 보인다
const talkDog = ref('dongi')
const talks = reactive({ dongi: [], coco: [] })
const talk = reactive({ text: '', busy: false, error: '' })
const talkEnd = ref(null)
async function sendTalk() {
  const text = talk.text.trim(), id = talkDog.value, log = talks[id], d = DOGS[id]
  if (!text || talk.busy) return
  Object.assign(talk, { text: '', busy: true, error: '' })
  log.push({ role: 'user', text })
  try {
    const about = [['좋아한 간식', d.snack], ['버릇', d.habit], ['별명', d.nick], ['가족이 남긴 말', d.word]]
      .filter(([, v]) => v && v !== '적어주기').map((p) => p.join(': ')).join(' / ').slice(0, 400)
    log.push({ role: 'dog', text: await chat(id, about, log.slice(-11)) })
  } catch (e) {
    talk.text = log.pop().text // 못 보낸 말은 입력칸에 돌려놓는다
    talk.error = e.message === 'busy' ? '오늘은 이야기를 많이 해서 졸린가 봐. 내일 다시 말 걸어줘.' : '말이 닿지 않았어요. 잠시 뒤에 다시 해주세요.'
  }
  talk.busy = false
}
watch(() => talks[talkDog.value].length, () => talkEnd.value?.scrollIntoView({ block: 'nearest' }), { flush: 'post' })

const dateKo =(iso) => new Date(iso).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' })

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
      <a href="#talk"><span aria-hidden="true">💬</span>대화</a>
    </nav>

    <p class="toast pen" role="status">{{ toast }}</p>

    <div class="hud">
      <template v-if="!deco">
        <button class="hold" @pointerdown="grab($event, '🦴')" @pointermove="drag" @pointerup="release($event, 'snack')" @pointercancel="ghost.show = false" @click="keySnack">
          <span class="ico" aria-hidden="true">🦴</span>끌어서 간식
        </button>
        <button class="hold" @pointerdown="grab($event, '🎾')" @pointermove="drag" @pointerup="release($event, 'ball')" @pointercancel="ghost.show = false" @click="keyBall">
          <span class="ico" aria-hidden="true">🎾</span>휙 던지기
        </button>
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
  <div v-if="page !== 'star'" class="page">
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
        <h1>함께한 시간</h1>
        <p class="lead">처음 만난 날부터 마지막까지. 사진을 누르면 크게 볼 수 있어.</p>

        <div class="seg" role="tablist" aria-label="사진 보는 방법">
          <button v-for="(label, v) in { all: '전체', date: '날짜별', folder: '폴더별' }" :key="v" role="tab" :aria-selected="photoView === v" @click="photoView = v; folderPick = null">{{ label }}</button>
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
              <button v-if="c" :disabled="!c.photos.length" :aria-pressed="dayPick === c.date" :aria-label="`${month.m}월 ${c.d}일, 사진 ${c.photos.length}장`" @click="dayPick = c.date">
                {{ c.d }}
                <template v-if="c.photos.length">
                  <img v-if="c.photos[0].src" :src="c.photos[0].src" alt="" loading="lazy" />
                  <span v-else class="blank"></span>
                  <i v-if="c.photos.length > 1">{{ c.photos.length }}</i>
                </template>
              </button>
            </li>
          </ol>
          <h2 v-if="shown.length">{{ +dayPick.slice(5, 7) }}월 {{ +dayPick.slice(8) }}일 <small>{{ shown.length }}장</small></h2>
        </template>

        <template v-if="photoView === 'folder'">
          <ul v-if="!folderPick" class="shelf">
            <li v-for="(list, name) in folders" :key="name">
              <button :aria-label="name + ' 폴더 열기, ' + list.length + '장'" @click="folderPick = name">
                <span class="stack">
                  <template v-for="p in list.slice(0, 3)" :key="p.src + p.date">
                    <img v-if="p.src" :src="p.src" alt="" loading="lazy" />
                    <span v-else class="blank"></span>
                  </template>
                </span>
                <strong>{{ name }}</strong><small>{{ list.length }}장</small>
              </button>
            </li>
          </ul>
          <template v-else>
            <h2>{{ folderPick }} <small>{{ shown.length }}장</small></h2>
            <button class="btn quiet" @click="folderPick = null">폴더 목록 보기</button>
          </template>
        </template>

        <ul class="album">
          <li v-for="(p, i) in shown" :key="i">
            <button v-if="p.src" :aria-label="(p.caption || '사진') + ' 크게 보기'" @click="openPhoto(p)">
              <img :src="p.src" :alt="p.caption || ''" loading="lazy" />
            </button>
            <div v-else class="blank"></div>
          </li>
        </ul>
        <p v-if="!PHOTOS.length" class="hint">지금 보이는 칸은 자리 표시예요. 세희가 고른 사진을 넣으면 채워져요.</p>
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

      <template v-else-if="page === 'talk'">
        <h1>동이랑 코코랑 이야기</h1>
        <p class="lead">AI가 동이와 코코의 말투를 흉내 내서 대답해요. 진짜 아이들의 말은 아니지만, 하고 싶은 말을 편하게 건네 보세요. 대화는 저장되지 않아요.</p>

        <div class="seg" role="tablist" aria-label="누구와 이야기할까">
          <button v-for="(d, id) in DOGS" :key="id" role="tab" :aria-selected="talkDog === id" @click="talkDog = id">{{ d.name }}</button>
        </div>

        <ul class="talk" aria-live="polite">
          <li v-for="(m, i) in talks[talkDog]" :key="i" :class="m.role">{{ m.text }}</li>
          <li v-if="talk.busy" class="dog wait">{{ DOGS[talkDog].name }}가 생각하는 중…</li>
          <li ref="talkEnd" aria-hidden="true"></li>
        </ul>

        <form class="write" @submit.prevent="sendTalk">
          <label for="say">{{ DOGS[talkDog].name }}에게 하고 싶은 말</label>
          <input id="say" v-model="talk.text" maxlength="200" required autocomplete="off" :disabled="!shared" />
          <button class="btn" :disabled="talk.busy || !shared">말 건네기</button>
          <p v-if="talk.error" class="error" role="alert">{{ talk.error }}</p>
          <p v-if="!shared" class="hint">아직 저장소가 연결되지 않아서 대화할 수 없어요.</p>
        </form>
      </template>
    </main>
    <footer class="bye">거기서도 둘이 사이좋게</footer>
  </div>

  <dialog ref="dialog" :class="modal?.type" @close="modal = null" @click="$event.target === dialog && dialog.close()">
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
      <a href="#photos" @click="dialog.close()">사진 보러 가기</a>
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
    <figure v-else-if="modal?.type === 'photo'" class="photo">
      <img :src="modal.src" :alt="modal.caption || ''" />
      <figcaption v-if="modal.caption">{{ modal.caption }}</figcaption>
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
