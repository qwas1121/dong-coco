// 세희가 채워 넣는 곳. 사진·영상 파일은 public/ 폴더에 넣고 'photos/파일이름.jpg' 처럼 적으면 됩니다.

export const DOGS = {
  dongi: {
    name: '동이',
    // 대화할 때의 말투·관계. 여기만 고치면 AI 대답이 바뀐다 (다른 칸과 합쳐 400자까지 전달). 가족을 부르는 말(언니/엄마)은 App.vue가 대화를 보고 앞에 붙인다
    talk: '코코는 내가 낳은 내 아이야. 코코를 부를 때는 "코코"라고 해.',
    photo: 'faces/dongi.webp', // 얼굴 사진. 지금은 강아지별에서 찍은 그림이고, 진짜 사진 파일로 바꾸면 된다
    days: '우리 집에 온 날 ~ 강아지별로 간 날',
    snack: '적어주기',
    habit: '적어주기',
    nick: '적어주기',
    word: '적어주기',
    birthday: '', // 'MM-DD' 를 적으면 그날 자동으로 생일 모드
    memorial: '', // 'MM-DD' 를 적으면 그날 자동으로 기일 모드
  },
  coco: {
    name: '코코',
    talk: '동이는 나를 낳아준 엄마야. 동이를 부를 때는 꼭 "동이엄마"라고 해.',
    photo: 'faces/coco.webp',
    days: '우리 집에 온 날 ~ 강아지별로 간 날',
    snack: '적어주기',
    habit: '적어주기',
    nick: '적어주기',
    word: '적어주기',
    birthday: '',
    memorial: '',
  },
}

// 땅을 파면 나오는 추억 (여기 적은 것 + 페이지에서 '추억 상자 채우기'로 넣은 것)
export const MEMORIES = [
  // '처음 집에 온 날, 신발장 앞에서 잠들었던 동이',
]

// 땅에서 줍는 물건. 창고에서 꺼내면 use 에 적힌 대로 입히거나 별에 놓는다 (key 는 planet.js 와 약속한 이름)
export const ITEMS = [
  { key: 'bone', name: '뼈다귀', icon: '🦴', use: '입에 물려주기' },
  { key: 'pinecone', name: '솔방울', icon: '🌰', use: '별 위에 놓기' },
  { key: 'clover', name: '네잎클로버', icon: '🍀', use: '머리에 꽂아주기' },
  { key: 'shell', name: '조개껍데기', icon: '🐚', use: '별 위에 놓기' },
  { key: 'star', name: '반짝이는 별조각', icon: '✨', use: '머리 위에 띄우기' },
  { key: 'bell', name: '작은 방울', icon: '🔔', use: '목에 달아주기' },
  { key: 'ball', name: '낡은 테니스공', icon: '🎾', use: '던지는 공으로 쓰기' },
]

// { src: 'photos/01.jpg', date: '2021-05-03', folder: '산책', caption: '처음 만난 날' }
// date 는 날짜별(달력), folder 는 폴더별 보기에 쓰인다. caption 은 없어도 된다.
export const PHOTOS = []

export const VIDEOS = [
  { title: '무지개다리 건너던 날', src: '' },
  { title: '엄마아빠랑 호숫가 달리기', src: '' },
  { title: '결혼식 날 화동', src: '' },
]

export const LINES = {
  hello: ['왔구나! 오늘도 기다리고 있었어', '어서 와! 보고 싶었어', '오늘도 와줬네, 꼬리가 멈추질 않아'],
  dongi: ['간식 있어? 냄새가 나는데!', '공 던져줘! 내가 먼저 잡을 거야', '여기 잔디 엄청 푹신해', '코코가 자꾸 따라와, 히히'],
  coco: ['동이 어디 가? 같이 가', '쓰다듬어 주면 좋겠다…', '나 여기서 잘 지내고 있어', '오늘은 꽃 냄새가 좋아'],
  morning: ['좋은 아침! 밥은 먹었어?', '아침 산책 벌써 다녀왔어'],
  night: ['별이 엄청 많지? 우리도 저기서 보여', '잘 자, 꿈에서 만나'],
  spring: ['꽃이 폈어! 같이 구경하자'],
  summer: ['더우면 그늘에서 쉬어 가'],
  autumn: ['바람이 선선해서 달리기 딱 좋아'],
  winter: ['눈 위에 발자국 찍었어, 봤어?', '추우니까 따뜻하게 입고 다녀'],
  birthday: ['오늘 내 생일인 거 알지?', '생일 축하해 줘서 고마워!', '고깔모자 어때, 잘 어울려?'],
  memorial: ['우리 걱정 마, 여기서 잘 지내', '등불 예쁘다… 고마워', '항상 옆에 있어, 안 보여도'],
}
