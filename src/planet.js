// 3D 강아지별: 행성, 소품, 강아지 두 마리와 놀이 전부. 화면(Vue)과는 opts 콜백과 반환한 함수들로만 이야기한다.
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { hash01 } from './logic.js'

const R = 2 // 행성 반지름
const UP = new THREE.Vector3(0, 1, 0)
const V = (x, y, z) => new THREE.Vector3(x, y, z)
const _a = V(), _b = V(), _c = V(), _m = new THREE.Matrix4()

const SKY = { dawn: '#5a6aa8', day: '#9cc3ea', dusk: '#c98aa6', night: '#1b2142' }
const SUN = { dawn: 0.8, day: 1.25, dusk: 1.0, night: 0.55 }
const STARS = { dawn: 0.6, day: 0.3, dusk: 0.6, night: 1 }
const SEASONS = {
  spring: { ground: '#9ed48a', tree: '#f6c9d6', grass: ['#7fc46b', '#8fd17a', '#a4dc8c', '#6fb560', '#b5e39b'] },
  summer: { ground: '#6fbf6a', tree: '#58b062', grass: ['#4fa655', '#5db661', '#6cc56d', '#43974c', '#7fd07c'] },
  autumn: { ground: '#c9c08a', tree: '#d8c56c', grass: ['#b9b072', '#cfc78c', '#a8a063', '#d9d2a0', '#9a9a5c'] },
  winter: { ground: '#eef3f7', tree: '#bfdcd2', grass: ['#dfe9ee', '#cfe0e6', '#f7fafc', '#bfd6dc', '#e8f0f3'] },
}

const DOG_DEFS = [
  { id: 'dongi', name: '동이', file: 'dongi.glb' }, // 하얀 아이
  { id: 'coco', name: '코코', file: 'coco.glb' }, // 갈색 무늬
]
const dirFrom = (theta, phi) => V(Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi))
// 별 표면에 세우기: up = 바깥쪽, fwd = 바라보는 방향
function orient(o, up, fwd, h = 0) {
  _a.crossVectors(up, fwd).normalize()
  _b.crossVectors(_a, up)
  o.quaternion.setFromRotationMatrix(_m.makeBasis(_a, up, _b))
  o.position.copy(up).multiplyScalar(R + h)
}
const downhill = (d) => V().copy(d).multiplyScalar(d.y).sub(UP).normalize() // 꼭대기 반대쪽을 향하는 방향
const damp = (x, to, dt, k = 8) => x + (to - x) * Math.min(1, dt * k)

export function createPlanet(canvas, overlay, opts) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  // 색은 그대로 두고 밝은 곳만 부드럽게 누르는 톤 매핑 + 방 안 같은 은은한 반사광(모델 재질에만 들어간다)
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 0.92
  const scene = new THREE.Scene()
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture
  scene.environmentIntensity = 0.35
  scene.background = new THREE.Color(SKY.day)
  const skyTo = new THREE.Color(SKY.day)
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200)
  camera.position.set(0, Math.sin(0.5) * 12, Math.cos(0.5) * 12)
  const hemi = new THREE.HemisphereLight('#ffffff', '#d9cfe6', 1.1)
  const sun = new THREE.DirectionalLight('#fff4e6', 1.2) // 살짝 따뜻한 햇살
  sun.position.set(-3, 5, 4)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(innerWidth < 700 ? 1024 : 2048)
  sun.shadow.radius = 3
  Object.assign(sun.shadow.camera, { left: -3.6, right: 3.6, top: 3.6, bottom: -3.6, near: 1, far: 40 })
  sun.shadow.normalBias = 0.03
  camera.add(sun) // 어느 쪽에서 봐도 앞이 밝게
  scene.add(hemi, camera)

  const L = (color) => new THREE.MeshLambertMaterial({ color })
  const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }) // 안 보이는 터치 영역
  const ball8 = new THREE.SphereGeometry(1, 12, 8)
  const picks = [] // 누를 수 있는 것들
  const hitBall = (r, userData) => {
    const m = new THREE.Mesh(ball8, ghost)
    m.scale.setScalar(r)
    m.userData = userData
    picks.push(m)
    return m
  }

  // ── 행성, 잔디, 꽃 ──
  const ground = new THREE.Mesh(new THREE.SphereGeometry(R, 48, 32), L('#9ed48a'))
  ground.userData.kind = 'ground'
  ground.receiveShadow = true
  scene.add(ground)
  picks.push(ground)

  const o3 = new THREE.Object3D()
  const scatter = (mesh, n, grow) => {
    for (let i = 0; i < n; i++) {
      const d = V().randomDirection()
      orient(o3, d, Math.abs(d.y) > 0.99 ? V(1, 0, 0) : downhill(d))
      o3.rotateY(Math.random() * 6.28)
      grow(o3)
      o3.updateMatrix()
      mesh.setMatrixAt(i, o3.matrix)
    }
    scene.add(mesh)
    return mesh
  }
  const GRASS = innerWidth < 700 ? 4500 : 7000
  const grass = scatter(
    new THREE.InstancedMesh(new THREE.ConeGeometry(0.02, 0.075, 3).translate(0, 0.037, 0), new THREE.MeshBasicMaterial(), GRASS),
    GRASS,
    (o) => { o.rotateX((Math.random() - 0.5) * 0.5); o.scale.setScalar(0.6 + Math.random() * 0.9) },
  )
  const wild = scatter(
    new THREE.InstancedMesh(new THREE.SphereGeometry(0.032, 7, 5).scale(1, 0.55, 1).translate(0, 0.05, 0), L('#ffffff'), 170),
    170,
    (o) => o.scale.setScalar(0.7 + Math.random() * 0.7),
  )
  const tint = new THREE.Color()
  ;['#ffffff', '#fbf7f2', '#f3c3d0'].forEach((c, k) => {
    for (let i = k; i < 170; i += 3) wild.setColorAt(i, tint.set(c))
  })

  // ── 소품 ──
  const mesh = (geo, mat, x = 0, y = 0, z = 0, s = 1) => {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(x, y, z)
    m.scale.setScalar(s)
    return m
  }
  const group = (...kids) => new THREE.Group().add(...kids)
  const prop = (theta, phi, build) => {
    const g = new THREE.Group()
    const d = dirFrom(theta, phi)
    orient(g, d, downhill(d))
    build(g)
    g.traverse((o) => { if (o.isMesh && o.material !== ghost) o.castShadow = true })
    scene.add(g)
    return g
  }
  const box = (w, h, d, color, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), L(color))
    m.position.set(x, y, z)
    return m
  }
  const roofSnow = new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.16, 4), L('#ffffff'))
  prop(1.02, 0.5, (g) => { // 강아지집
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.44, 0.3, 4), L('#f3c3d0'))
    roof.position.y = 0.5
    roof.rotation.y = Math.PI / 4
    const door = new THREE.Mesh(new THREE.CircleGeometry(0.11, 20), new THREE.MeshBasicMaterial({ color: '#2b2340' }))
    door.position.set(0, 0.14, 0.251)
    g.add(box(0.5, 0.36, 0.5, '#fbf7f2', 0, 0.17, 0), roof, door)
    roofSnow.position.y = 0.6
    roofSnow.rotation.y = Math.PI / 4
    roofSnow.visible = false
    g.add(roofSnow)
  })
  prop(1.0, 2.6, (g) => { // 우체통
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.14, 4, 10), L('#f3c3d0'))
    body.rotation.x = Math.PI / 2
    body.position.y = 0.38
    const hit = hitBall(0.3, { kind: 'mail' })
    hit.position.y = 0.25
    g.add(box(0.04, 0.32, 0.04, '#fbf7f2', 0, 0.15, 0), body, box(0.02, 0.12, 0.06, '#d98aa3', 0.1, 0.46, 0), hit)
  })
  const flames = []
  const cake = prop(0.6, 1.57, (g) => { // 생일 케이크: 2단 + 분홍 크림 + 초 세 개
    const cyl = (r, h, color, y) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 24), L(color))
      m.position.y = y
      return m
    }
    g.add(cyl(0.23, 0.02, '#fbf7f2', 0.01), cyl(0.18, 0.13, '#fff6e6', 0.085), cyl(0.185, 0.03, '#f3c3d0', 0.16), cyl(0.12, 0.11, '#fff6e6', 0.225), cyl(0.125, 0.03, '#f3c3d0', 0.29))
    for (let i = 0; i < 10; i++) { // 흘러내린 크림, 위에 올린 딸기
      const a = i * 0.628
      const drip = new THREE.Mesh(ball8, L('#f3c3d0'))
      drip.position.set(Math.cos(a) * 0.18, 0.135 - (i % 2) * 0.012, Math.sin(a) * 0.18)
      drip.scale.set(0.035, 0.04 + (i % 2) * 0.02, 0.035)
      const berry = new THREE.Mesh(ball8, L('#e58aa6'))
      berry.position.set(Math.cos(a) * 0.15, 0.185, Math.sin(a) * 0.15)
      berry.scale.setScalar(0.024)
      g.add(drip, berry)
    }
    for (const [x, z] of [[-0.055, 0.02], [0.055, 0.02], [0, -0.05]]) {
      const flame = new THREE.Mesh(ball8, new THREE.MeshBasicMaterial({ color: '#ffe27a' }))
      flame.position.set(x, 0.41, z)
      flame.scale.set(0.016, 0.028, 0.016)
      flames.push(flame)
      const candle = cyl(0.01, 0.08, '#c9b8e8', 0.345)
      candle.position.x = x
      candle.position.z = z
      g.add(candle, flame)
    }
    const hit = hitBall(0.4, { kind: 'cake' })
    hit.position.y = 0.25
    g.add(hit)
    g.scale.setScalar(1.35)
  })
  cake.visible = false

  // ── 크리스마스: 반짝이 트리, 트리 밑 선물 상자, 눈사람 ──
  const lightMats = ['#ffe27a', '#f3c3d0', '#a8d8ea', '#ff8f8f'].map((color) => new THREE.MeshBasicMaterial({ color, transparent: true }))
  const gifts = []
  const tree = prop(0.62, 2.2, (g) => {
    const hit = hitBall(0.5, { kind: 'gift' })
    hit.position.y = 0.45
    g.add(box(0.07, 0.16, 0.07, '#a58a7a', 0, 0.08, 0), hit)
    for (const [r, h, y] of [[0.34, 0.4, 0.32], [0.27, 0.34, 0.55], [0.19, 0.28, 0.76]]) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 18), L('#5f9e5a'))
      c.position.y = y
      g.add(c)
    }
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.06), new THREE.MeshBasicMaterial({ color: '#ffe27a' }))
    star.position.y = 0.95
    g.add(star)
    for (let i = 0; i < 22; i++) { // 위로 갈수록 좁아지는 나선을 따라 전구를 단다
      const y = 0.18 + i * 0.03, a = i * 2.1
      const r = 0.33 * (1 - (y - 0.12) / 0.82) + 0.02
      const m = new THREE.Mesh(ball8, lightMats[i % 4])
      m.position.set(Math.cos(a) * r, y, Math.sin(a) * r)
      m.scale.setScalar(0.022)
      g.add(m)
    }
    ;[['#e58aa6', '#fbf7f2', 0.3, 0.12], ['#a8d8ea', '#f3c3d0', -0.28, 0.16], ['#fbf7f2', '#e58aa6', 0.05, 0.34]].forEach(([c, rib, x, z]) => {
      const lid = group(box(0.19, 0.04, 0.19, c, 0, 0, 0), box(0.04, 0.05, 0.2, rib, 0, 0, 0), mesh(ball8, L(rib), 0, 0.04, 0, 0.035))
      lid.position.y = 0.15
      const gift = group(box(0.17, 0.14, 0.17, c, 0, 0.07, 0), box(0.035, 0.141, 0.175, rib, 0, 0.07, 0), lid, hitBall(0.2, { kind: 'gift' }))
      gift.position.set(x, 0, z)
      gift.userData.lid = lid
      gifts.push(gift)
      g.add(gift)
    })
  })
  const snowman = prop(0.9, 5.2, (g) => {
    const snow = L('#ffffff'), coal = new THREE.MeshBasicMaterial({ color: '#2b2340' })
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.08, 8), L('#f2a65a'))
    nose.position.set(0, 0.4, 0.12)
    nose.rotation.x = Math.PI / 2
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.025, 6, 16).rotateX(Math.PI / 2), L('#e05a5a'))
    scarf.position.y = 0.31
    g.add(mesh(ball8, snow, 0, 0.13, 0, 0.15), mesh(ball8, snow, 0, 0.38, 0, 0.11), nose, scarf,
      mesh(ball8, coal, -0.04, 0.42, 0.095, 0.015), mesh(ball8, coal, 0.04, 0.42, 0.095, 0.015))
  })
  tree.visible = snowman.visible = false

  // ── 새해: 떡국 한 그릇, 복주머니, 별 뒤로 떠오르는 해 ──
  const tteokguk = prop(0.5, 1.05, (g) => {
    const cyl = (rt, rb, h, color, y) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 24), L(color))
      m.position.y = y
      return m
    }
    g.add(cyl(0.16, 0.1, 0.12, '#fbf7f2', 0.06), cyl(0.15, 0.15, 0.012, '#f3ead8', 0.11)) // 하얀 그릇, 뽀얀 국물
    for (let i = 0; i < 7; i++) { // 어슷 썬 떡
      const a = i * 0.9, r = 0.03 + (i % 3) * 0.035
      const tk = mesh(ball8, L('#ffffff'), Math.cos(a) * r, 0.12, Math.sin(a) * r)
      tk.scale.set(0.035, 0.01, 0.022)
      tk.rotation.y = a
      g.add(tk)
    }
    g.add(mesh(new THREE.BoxGeometry(0.06, 0.006, 0.012), L('#ffd45a'), 0.02, 0.128, -0.02), mesh(new THREE.BoxGeometry(0.05, 0.006, 0.012), L('#7cc46a'), -0.03, 0.128, 0.03)) // 지단, 파
    const hit = hitBall(0.25, { kind: 'tteok' })
    hit.position.y = 0.08
    g.add(hit)
    g.scale.setScalar(1.3)
  })
  const pouch = prop(0.85, 1.2, (g) => { // 복주머니: 다홍 주머니 + 노란 끈
    const body = mesh(ball8, L('#e5525e'), 0, 0.12, 0)
    body.scale.set(0.12, 0.11, 0.12)
    const neck = mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.06, 12), L('#e5525e'), 0, 0.245, 0)
    const tie = mesh(new THREE.TorusGeometry(0.045, 0.012, 6, 16).rotateX(Math.PI / 2), L('#ffd45a'), 0, 0.235, 0)
    const frill = mesh(ball8, L('#e5525e'), 0, 0.3, 0)
    frill.scale.set(0.06, 0.04, 0.06)
    const knot = mesh(ball8, L('#ffd45a'), 0, 0.2, 0.11, 0.025)
    const hit = hitBall(0.25, { kind: 'pouch' })
    hit.position.y = 0.15
    g.add(body, neck, tie, frill, knot, hit)
    g.scale.setScalar(1.2)
  })
  tteokguk.visible = pouch.visible = false
  const sunRise = new THREE.Group() // 카메라에 붙여서 늘 별 뒤에서 떠오른다
  sunRise.add(mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.MeshBasicMaterial({ color: '#ff9a3c', toneMapped: false }), 0, 0, 0, 2.2),
    mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.MeshBasicMaterial({ color: '#ffbe73', transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false }), 0, 0, 0.5, 3.2))
  sunRise.position.set(0, -6, -40)
  sunRise.visible = false
  camera.add(sunRise)
  // 트리·눈사람은 지나갈 수 없다: 안으로 들어온 점은 가장자리로 밀어낸다 (반지름은 별 중심에서 본 각)
  const blocks = [[tree, 0.3], [snowman, 0.17], [tteokguk, 0.13], [pouch, 0.11]]
  const _goal = V()
  function keepOut(p) {
    for (const [o, r] of blocks) {
      if (!o.visible) continue
      const c = V().copy(o.position).normalize(), cos = p.dot(c)
      if (cos <= Math.cos(r)) continue
      const away = p.clone().addScaledVector(c, -cos)
      if (away.lengthSq() < 1e-8) away.crossVectors(c, UP)
      p.copy(c).multiplyScalar(Math.cos(r)).addScaledVector(away.normalize(), Math.sin(r))
    }
    return p
  }

  // 나무: 편지가 나무로 피면 만든다. 계절마다 잎 색이 바뀐다
  const leafMat = L('#8fd17a'), trunkMat = L('#a58a7a')
  const buildTree = (g) => {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.07, 0.36, 8), trunkMat)
    trunk.position.y = 0.17
    g.add(trunk)
    for (const [x, y, z, r] of [[0, 0.52, 0, 0.26], [0.15, 0.42, 0.05, 0.18], [-0.14, 0.44, -0.04, 0.19], [0.02, 0.4, -0.15, 0.17]]) {
      const m = new THREE.Mesh(ball8, leafMat)
      m.position.set(x, y, z)
      m.scale.setScalar(r)
      g.add(m)
    }
  }
  prop(0.98, 1.57, (g) => { // 추억 상자: 여는 건 아래 추억 버튼으로. 누르면 아이들이 한마디
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.34, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), L('#9c7b6b'))
    lid.position.y = 0.2
    const hit = hitBall(0.3, { kind: 'chest' })
    hit.position.y = 0.15
    g.add(box(0.34, 0.2, 0.22, '#9c7b6b', 0, 0.1, 0), lid, box(0.36, 0.035, 0.235, '#fbf7f2', 0, 0.2, 0), box(0.06, 0.08, 0.02, '#f2d16b', 0, 0.17, 0.12), hit)
    g.scale.setScalar(1.15)
  })
  // 별 아래를 감싸는 구름
  const clouds = new THREE.Group()
  const cloudMat = L('#ffffff')
  for (let i = 0; i < 6; i++) {
    const c = new THREE.Group()
    for (const [x, y, r] of [[0, 0, 0.3], [0.3, -0.04, 0.22], [-0.3, -0.05, 0.24], [0.1, 0.12, 0.2]]) {
      const m = new THREE.Mesh(ball8, cloudMat)
      m.position.set(x, y, 0)
      m.scale.set(r, r * 0.8, r)
      c.add(m)
    }
    c.position.copy(dirFrom(1.9 + (i % 3) * 0.15, i * 1.05)).multiplyScalar(2.75 + (i % 2) * 0.3)
    c.lookAt(0, c.position.y, 0)
    c.scale.setScalar(0.6 + (i % 3) * 0.2)
    clouds.add(c)
  }
  // 별 뒤에서 번지는 은은한 빛
  const glowCanvas = document.createElement('canvas')
  glowCanvas.width = glowCanvas.height = 128
  const ctx = glowCanvas.getContext('2d')
  const grad = ctx.createRadialGradient(64, 64, 20, 64, 64, 64)
  grad.addColorStop(0, 'rgba(255,255,255,0.55)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 128, 128)
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(glowCanvas), depthWrite: false, opacity: 0.6 }))
  glow.scale.setScalar(7.4)
  scene.add(clouds, glow)

  // ── 나비: 동이는 흰나비, 코코는 노랑나비. 늘 별 위를 팔랑팔랑 날아다닌다 ──
  const butterflies = [['#ffffff', 0, '흰나비'], ['#ffe27a', 3, '노랑나비']].map(([color, seed, name]) => {
    const b = new THREE.Group()
    b.add(hitBall(0.2, { kind: 'butterfly', b }))
    const wingMat = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide })
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.05, 2, 6).rotateX(Math.PI / 2), L('#4a3b33'))
    b.add(body)
    b.userData = { seed, name, dir: V(), wings: [1, -1].map((s) => {
      const pivot = new THREE.Group() // 몸통(z축)을 경첩으로 날개가 접혔다 펴진다
      for (const [r, x, z] of [[0.05, 0.045, 0.02], [0.034, 0.035, -0.03]]) { // 앞날개·뒷날개
        const w = new THREE.Mesh(new THREE.CircleGeometry(r, 14).rotateX(-Math.PI / 2), wingMat)
        w.position.set(x * s, 0, z)
        pivot.add(w)
      }
      b.add(pivot)
      return pivot
    }) }
    b.scale.setScalar(1.5)
    scene.add(b)
    return b
  })
  const flyAt = (sec, seed) => dirFrom(0.75 + Math.sin(sec * 0.21 + seed) * 0.45, sec * 0.12 + seed + Math.sin(sec * 0.17 + seed) * 0.8)
    .multiplyScalar(R + 0.45 + Math.sin(sec * 0.9 + seed) * 0.12 + Math.sin(sec * 7 + seed) * 0.02)
  const moveButterflies = (sec) => {
    for (const b of butterflies) {
      const { seed, wings, dir } = b.userData
      b.position.copy(flyAt(sec, seed))
      dir.copy(b.position).normalize() // 나비 바로 아래 땅 (쫓아갈 때 목표)
      b.up.copy(b.position).normalize()
      b.lookAt(flyAt(sec + 0.1, seed))
      wings.forEach((w, i) => (w.rotation.z = (i ? -1 : 1) * Math.sin(sec * 14 + seed) * 0.9))
    }
  }
  moveButterflies(0)

  // ── 하늘: 별, 발바닥 별자리 ──
  const starPos = new Float32Array(360 * 3)
  for (let i = 0; i < 360; i++) V().randomDirection().multiplyScalar(60).toArray(starPos, i * 3)
  const starGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(starPos, 3))
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#fbf7f2', size: 1.7, sizeAttenuation: false, transparent: true }))
  scene.add(stars)

  // ── 서울 날씨: 비나 눈이 행성 쪽으로 떨어진다 ──
  const DROPS = 500
  const dropDir = [...Array(DROPS)].map(() => V().randomDirection())
  const dropR = dropDir.map(() => R + Math.random() * 3)
  const dropPos = new Float32Array(DROPS * 3)
  const dropMat = new THREE.PointsMaterial({ size: 0.05, transparent: true, depthWrite: false })
  const drops = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(dropPos, 3)), dropMat)
  drops.visible = false
  const placeDrops = () => {
    dropDir.forEach((d, i) => _drop.copy(d).multiplyScalar(dropR[i]).toArray(dropPos, i * 3))
    drops.geometry.attributes.position.needsUpdate = true
  }
  const _drop = V()
  placeDrops()
  scene.add(drops)

  const pawMat = new THREE.MeshBasicMaterial({ color: '#fff3b0', transparent: true, opacity: 0.7 })
  const paw = new THREE.Group()
  ;[[0, -0.25, 0.2], [-0.5, 0.2, 0.1], [-0.18, 0.5, 0.1], [0.18, 0.5, 0.1], [0.5, 0.2, 0.1]].forEach(([x, y, r]) => {
    const s = new THREE.Mesh(ball8, pawMat)
    s.position.set(x, y, 0)
    s.scale.setScalar(r)
    paw.add(s)
  })
  paw.add(hitBall(1.8, { kind: 'paw' }))
  paw.position.set(Math.sin(2.2) * 30, -7, Math.cos(2.2) * 30)
  paw.lookAt(0, 0.5, 0)
  scene.add(paw)
  let pawPulse = 0

  // ── 생일 풍선, 기일 등불 ──
  const balloons = new THREE.Group()
  ;['#f3c3d0', '#fbf7f2', '#c9b8e8', '#f3c3d0', '#c9b8e8', '#fbf7f2'].forEach((c, i) => {
    const m = new THREE.Mesh(ball8, L(c))
    m.scale.set(0.16, 0.2, 0.16)
    m.position.copy(dirFrom(0.5 + (i % 3) * 0.25, i * 1.05)).multiplyScalar(3.1 + (i % 2) * 0.3)
    balloons.add(m)
  })
  const lanterns = new THREE.Group()
  const lanternGeo = new THREE.CapsuleGeometry(0.07, 0.07, 3, 8)
  const lanternMat = new THREE.MeshBasicMaterial({ color: '#fff0b8' })
  scene.add(balloons, lanterns)

  // ── 편지 꽃·나무: 편지마다 꽃 또는 나무가 핀다 ──
  // 모양과 색은 편지 id로 정해서 어느 기기에서 봐도 같다. 처음엔 작게 돋아나 일주일 동안 자란다
  const flowers = new THREE.Group()
  scene.add(flowers)
  const petalGeo = new THREE.SphereGeometry(0.035, 8, 6)
  const stemGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.16)
  const stemMat = L('#5f9e5a'), mats = {}
  const mat = (c) => (mats[c] ||= L(c))
  const PETALS = ['#f3c3d0', '#f7a8c0', '#fff3b0', '#c9b8e8', '#ffffff', '#b7d4f5', '#e8a6d8']
  const bead = (c, x, y, z, sx, sy = sx, sz = sx) => {
    const m = new THREE.Mesh(petalGeo, mat(c))
    m.position.set(x, y, z)
    m.scale.set(sx, sy, sz)
    return m
  }
  const BLOOMS = [
    (g, c, k) => { // 데이지: 꽃잎 5~7장
      const n = 5 + Math.floor(k * 3)
      for (let i = 0; i < n; i++) { const t = (i / n) * 6.28; g.add(bead(c, Math.cos(t) * 0.045, 0.165, Math.sin(t) * 0.045, 1)) }
    },
    (g, c) => { // 튤립: 길쭉한 꽃잎 셋이 컵처럼 모인다
      for (let i = 0; i < 3; i++) { const t = i * 2.09, m = bead(c, Math.cos(t) * 0.022, 0.19, Math.sin(t) * 0.022, 0.9, 1.7, 0.9); m.rotation.set(Math.sin(t) * 0.35, 0, -Math.cos(t) * 0.35); g.add(m) }
    },
    (g, c) => { // 방울꽃: 작은 공이 소복하게
      for (const [x, y, z] of [[0, 0.2, 0], [0.03, 0.17, 0.02], [-0.03, 0.17, 0.02], [0, 0.17, -0.035], [0.025, 0.2, -0.02], [-0.025, 0.2, -0.015]]) g.add(bead(c, x, y, z, 0.75))
    },
    (g, c) => { // 별꽃: 납작하고 가는 꽃잎 여섯 장
      for (let i = 0; i < 6; i++) { const t = i * 1.047, m = bead(c, Math.cos(t) * 0.05, 0.165, Math.sin(t) * 0.05, 1.6, 0.35, 0.55); m.rotation.y = -t; g.add(m) }
    },
  ]
  const grown = (entry) => Math.min(1, (Date.now() - new Date(entry.created_at || Date.now())) / 6048e5) // 쓴 지 일주일이면 다 자란다
  function setLetters(list) {
    const keep = new Set(list.slice(-80).map((e) => e.id)) // shortcut: 최근 80개만 피운다, 더 필요하면 숫자를 올릴 것
    for (const g of [...flowers.children]) if (!keep.has(g.userData.id)) { picks.splice(picks.indexOf(g.userData.hit), 1); flowers.remove(g) }
    const have = new Set(flowers.children.map((g) => g.userData.id))
    for (const entry of list.slice(-80)) {
      if (have.has(entry.id)) continue
      const g = new THREE.Group(), id = entry.id
      const tree = hash01(id, 3) < 0.25
      // 나무는 강아지들이 노는 꼭대기를 피해 옆구리에, 꽃은 넓게
      const d = tree ? dirFrom(1.15 + hash01(id, 1) * 0.35, hash01(id, 2) * 6.28) : dirFrom(0.25 + hash01(id, 1) * 1.1, hash01(id, 2) * 6.28)
      orient(g, d, downhill(d))
      if (tree) buildTree(g)
      else {
        const c = PETALS[Math.floor(hash01(id, 5) * PETALS.length)]
        const stem = new THREE.Mesh(stemGeo, stemMat)
        stem.position.y = 0.08
        g.add(stem, bead(c === '#fff3b0' ? '#f2d16b' : '#fff3b0', 0, 0.17, 0, 1))
        BLOOMS[Math.floor(hash01(id, 4) * BLOOMS.length)](g, c, hash01(id, 6))
      }
      g.traverse((o) => { if (o.isMesh) o.castShadow = true })
      const hit = hitBall(tree ? 0.35 : 0.14, { kind: 'flower', entry })
      hit.position.y = tree ? 0.4 : 0.15
      g.add(hit)
      Object.assign(g.userData, { id, hit, size: tree ? (0.55 + 0.6 * grown(entry)) * (1 + hash01(id, 7) * 0.15) : 0.8 + 0.7 * grown(entry) })
      g.scale.setScalar(reduced ? g.userData.size : 0.001)
      flowers.add(g)
    }
  }
  // ── 기일: 무지개다리, 가랜드, 강아지집 앞에 놓인 꽃 ──
  const RAINBOW = ['#f4a7b9', '#f9e79f', '#a8e6cf', '#a7d3f2', '#c9b8e8'] // 주황은 뺀 연한 무지개
  const bridge = new THREE.Group()
  scene.add(bridge)
  // 강아지들이 반기러 오는 자리(화면 왼쪽 옆구리)에 한쪽 발을 대고, 다른 쪽은 하늘 멀리 걸친다
  function buildBridge() {
    bridge.clear()
    const f = camFlat(), r = V().crossVectors(UP, f)
    const a = V().copy(r).multiplyScalar(-0.9).addScaledVector(UP, 0.35).normalize().multiplyScalar(R)
    const b = V().copy(a).addScaledVector(r, -5).addScaledVector(UP, 2.2).addScaledVector(f, -2.5)
    const x = V().subVectors(a, b).normalize(), y = V().copy(UP).addScaledVector(x, -UP.dot(x)).normalize()
    bridge.position.addVectors(a, b).multiplyScalar(0.5)
    bridge.quaternion.setFromRotationMatrix(_m.makeBasis(x, y, V().crossVectors(x, y)))
    const rad = a.distanceTo(b) / 2
    RAINBOW.forEach((c, i) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(rad + (2 - i) * 0.075, 0.04, 8, 64, Math.PI), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85 }))
      bridge.add(m)
    })
  }
  const garland = new THREE.Group()
  {
    const flagGeo = new THREE.ConeGeometry(0.05, 0.11, 3).rotateX(Math.PI)
    const pts = []
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * 6.28, sag = Math.abs(Math.sin(i * Math.PI / 4)) * 0.09 // 기둥 사이가 살짝 처진다
      pts.push(V(Math.cos(a) * 2.08, 0.62 - sag, Math.sin(a) * 2.08))
    }
    garland.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 192, 0.006, 4, true), L('#fbf7f2')))
    pts.forEach((p, i) => {
      if (i % 2) return
      const m = new THREE.Mesh(flagGeo, L(RAINBOW[(i / 2) % RAINBOW.length]))
      m.position.copy(p).y -= 0.055
      m.lookAt(0, m.position.y, 0)
      garland.add(m)
    })
  }
  scene.add(garland)
  const offerings = new THREE.Group()
  scene.add(offerings)
  // 가족이 놓고 간 꽃 n송이를 강아지집 문 앞에 소복이 (모양·색은 순서마다 정해져 있다)
  function setOfferings(n) {
    const home = dirFrom(1.02, 0.5), dh = downhill(home), side = V().crossVectors(home, dh)
    for (let i = offerings.children.length; i < Math.min(n, 60); i++) {
      const g = new THREE.Group()
      const d = V().copy(home).addScaledVector(dh, 0.15 + hash01('o' + i, 1) * 0.09).addScaledVector(side, (hash01('o' + i, 2) - 0.5) * 0.3).normalize()
      orient(g, d, downhill(d))
      const c = PETALS[Math.floor(hash01('o' + i, 3) * PETALS.length)]
      const stem = new THREE.Mesh(stemGeo, stemMat)
      stem.position.y = 0.08
      g.add(stem, bead(c === '#fff3b0' ? '#f2d16b' : '#fff3b0', 0, 0.17, 0, 1))
      BLOOMS[Math.floor(hash01('o' + i, 4) * BLOOMS.length)](g, c, hash01('o' + i, 5))
      g.userData.size = 0.75
      g.scale.setScalar(reduced ? 0.75 : 0.001)
      offerings.add(g)
    }
  }
  function setLanterns(n) {
    lanterns.clear()
    for (let i = 0; i < Math.min(n, 60); i++) {
      const m = new THREE.Mesh(lanternGeo, lanternMat)
      m.position.copy(dirFrom(0.5 + hash01(i, 1) * 1.3, hash01(i, 2) * 6.28)).multiplyScalar(2.9 + hash01(i, 3) * 2.2)
      lanterns.add(m)
    }
  }

  // 생일 폭죽: 하늘에서 동그랗게 터졌다가 흩어진다
  const sparks = []
  const sparkBall = new THREE.SphereGeometry(0.04, 6, 4)
  const fireMats = ['#f3c3d0', '#fff3b0', '#c9b8e8', '#fbf7f2', '#a8d8ea', '#e58aa6'].map((color) => new THREE.MeshBasicMaterial({ color }))
  let nextFire = 0
  function firework() {
    const at = V()
    do at.copy(dirFrom(0.2 + Math.random() * 1.1, Math.random() * 6.28)); while (at.dot(camFlat()) < -0.2) // 별 뒤에 가려지는 쪽은 피한다
    at.multiplyScalar(3.4 + Math.random() * 1.6)
    const mat = fireMats[Math.floor(Math.random() * fireMats.length)]
    for (let i = 0; i < 28; i++) {
      const m = new THREE.Mesh(sparkBall, mat)
      m.position.copy(at)
      scene.add(m)
      sparks.push({ m, v: V().randomDirection().multiplyScalar(1.1 + Math.random() * 0.5), life: 1.3 })
    }
  }

  // ── 화면 좌표, 하트, 말풍선 ──
  let W = 1, H = 1
  const toScreen = (world) => {
    _c.copy(world).project(camera)
    return [(_c.x + 1) / 2 * W, (1 - _c.y) / 2 * H]
  }
  function hearts(d, n = 3) {
    const [x, y] = toScreen(_a.copy(d.p).multiplyScalar(R + 0.65))
    for (let i = 0; i < n; i++) {
      const s = document.createElement('span')
      s.className = 'heart'
      s.textContent = '♥'
      s.style.left = x + (Math.random() - 0.5) * 50 + 'px'
      s.style.top = y - Math.random() * 20 + 'px'
      s.style.animationDelay = i * 0.12 + 's'
      overlay.append(s)
      setTimeout(() => s.remove(), 1600)
    }
  }
  function say(d, text) {
    clearInterval(d.typer)
    clearTimeout(d.hideT)
    d.bubble.hidden = false
    if (reduced) d.bubble.textContent = text
    else {
      let i = 0
      d.bubble.textContent = ''
      d.typer = setInterval(() => {
        d.bubble.textContent = text.slice(0, ++i)
        if (i >= text.length) clearInterval(d.typer)
      }, 55)
    }
    const ms = 2600 + text.length * 80
    d.hideT = setTimeout(() => (d.bubble.hidden = true), ms)
    return ms // 말풍선이 떠 있는 시간
  }

  // ── 강아지 ──
  let t = 0 // 별의 시간(초). 화면에서 벗어나면 멈춘다
  let activity = null // 지금 하는 놀이: greet | snack | ball
  let resumeAt = 0
  const poke = () => { controls.autoRotate = false; resumeAt = t + 6 }
  const busy = () => opts.onToast('잠깐, 지금 노는 중이야!')

  const cream = L('#fbf7f2')
  const ringGeo = (r) => new THREE.TorusGeometry(r, 0.028, 6, 20).rotateX(Math.PI / 2)
  // 꼬깔콘 고깔모자: 분홍 고깔 + 크림 줄무늬 + 방울
  const makeHat = () => {
    const h = group(
      mesh(new THREE.ConeGeometry(0.27, 0.72, 20).translate(0, 0.36, 0), L('#f3c3d0')),
      mesh(ringGeo(0.26), cream, 0, 0.03), mesh(ringGeo(0.17), cream, 0, 0.27), mesh(ringGeo(0.085), cream, 0, 0.5),
      mesh(ball8, cream, 0, 0.74, 0, 0.09),
    )
    h.rotation.z = -0.12
    return h
  }
  // 산타 모자: 빨간 고깔 + 흰 털 테두리 + 방울
  const makeSanta = () => {
    const h = group(
      mesh(new THREE.ConeGeometry(0.27, 0.7, 20).translate(0, 0.35, 0), L('#e05a5a')),
      new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.07, 8, 24).rotateX(Math.PI / 2), L('#ffffff')),
      mesh(ball8, L('#ffffff'), 0, 0.72, 0, 0.1),
    )
    h.rotation.z = -0.12
    return h
  }
  // 복건: 까만 두건 + 뒤로 늘어진 자락 + 다홍 끈. 얼굴 쪽이 +z
  const makeBokgeon = () => {
    const ink = L('#2b2340')
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), ink)
    cap.scale.set(1, 0.85, 1)
    const flap = mesh(new THREE.BoxGeometry(0.42, 0.5, 0.04), ink, 0, -0.05, -0.27)
    flap.rotation.x = 0.25
    const ridge = mesh(ball8, ink, 0, 0.22, -0.04) // 정수리에서 뒤로 접힌 주름
    ridge.scale.set(0.05, 0.06, 0.22)
    const tie = (x) => mesh(new THREE.BoxGeometry(0.035, 0.26, 0.03), L('#e5525e'), x, -0.1, -0.02) // 양옆으로 늘어진 끈
    return group(cap, flap, ridge, tie(-0.3), tie(0.3))
  }
  // 색동 목도리: 고리를 따라 다섯 빛깔 띠
  const scarfGeo = new THREE.TorusGeometry(0.3, 0.1, 8, 40)
  {
    const SAEKDONG = ['#e5525e', '#ffd45a', '#7cc46a', '#6aa8e5', '#f3a6c8'].map((c) => new THREE.Color(c))
    const pos = scarfGeo.attributes.position, col = []
    for (let i = 0; i < pos.count; i++) {
      const a = Math.atan2(pos.getY(i), pos.getX(i)) + Math.PI
      SAEKDONG[Math.floor((a / (Math.PI * 2)) * 15) % 5].toArray(col, i * 3)
    }
    scarfGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    scarfGeo.rotateX(Math.PI / 2)
  }
  const redScarf = L('#e05a5a'), saekdong = new THREE.MeshLambertMaterial({ vertexColors: true })
  const loader = new GLTFLoader()
  const soften = (root) => root.traverse((o) => {
    if (!o.isMesh) return
    o.castShadow = o.receiveShadow = true
    const m = o.material
    if (m.isMeshStandardMaterial) Object.assign(m, { roughness: Math.max(m.roughness, 0.82), metalness: 0 })
  })
  const dogs = DOG_DEFS.map((def, i) => {
    const d = {
      ...def, p: V(), h: V(1, 0, 0), target: null, speed: 0, reach: 0.06, onArrive: null,
      anim: 'idle', until: 0, after: null, idleUntil: 0, phase: 0, seed: i * 2,
      pet: 0, petUntil: 0, belly: false, bellyUntil: 0, headTilt: 0, tiltAt: 0, eyes: [], ready: false,
    }
    d.root = new THREE.Group()
    d.tilt = new THREE.Group()
    d.root.add(d.tilt)
    d.root.visible = false
    scene.add(d.root)

    d.anchor = document.createElement('div')
    d.anchor.className = 'dog-anchor'
    d.bubble = document.createElement('div')
    d.bubble.className = 'bubble'
    d.bubble.hidden = true
    d.bubble.setAttribute('aria-live', 'polite')
    d.anchor.append(d.bubble)
    overlay.append(d.anchor)

    return d
  })
  // 뽀짝 모델(처음 버전)은 부위별 조각이라, 지금 모델과 같은 이름의 관절로 묶어 준다
  const PIVOT = {
    body: [0, 0.64, -0.1], head: [0, 1.15, 0.1], tail: [0.19, 0.8, -0.7],
    leg0: [-0.29, 0.6, 0.13], leg1: [0.29, 0.6, 0.13], leg2: [-0.32, 0.6, -0.58], leg3: [0.32, 0.6, -0.58],
  }
  const partOf = (n) => {
    const m = /^(?:Leg|Paw)[ _](\d)/.exec(n)
    return m ? 'leg' + m[1] : /tail/i.test(n) ? 'tail' : /^(Body|Chest)/.test(n) ? 'body' : 'head'
  }
  function rigBaby(model) {
    const src = model.getObjectByProperty('isMesh', true).parent
    const parts = {}
    for (const k in PIVOT) {
      parts[k] = new THREE.Group()
      parts[k].name = k
      parts[k].position.fromArray(PIVOT[k])
      model.add(parts[k])
    }
    model.updateMatrixWorld(true)
    for (const ch of [...src.children]) parts[partOf(ch.name)].attach(ch)
    ;[-1, 1].forEach((s, i) => { // 눈과 눈빛을 한 묶음으로: 위아래로 눌러 눈을 감는다
      const e = new THREE.Group()
      e.name = 'eye' + i
      e.position.copy(model.getObjectByName('Eye_' + s).getWorldPosition(V())).applyMatrix4(_m.copy(model.matrixWorld).invert())
      model.add(e)
      model.updateMatrixWorld(true)
      for (const n of ['Eye_' + s, 'Eye_shine_' + s]) e.attach(model.getObjectByName(n)) // 불러올 때 이름의 빈칸은 _ 로 바뀐다
      parts.head.attach(e)
    })
    const hat = new THREE.Group()
    hat.name = 'hat'
    hat.position.set(0.05, 0.7, 0.05)
    parts.head.add(hat)
  }
  // 뽀짝 코코의 김장 조끼: 몸통과 가슴을 노란 솜조끼로 감싼다
  function addVest(model) {
    const mat = L('#fff')
    mat.color.setRGB(0.96, 0.76, 0.3) // coco-vest.glb 조끼와 같은 색
    for (const n of ['Body', 'Chest']) {
      const part = model.getObjectByName(n)
      const v = new THREE.Mesh(part.geometry, mat)
      v.position.copy(part.position)
      v.quaternion.copy(part.quaternion)
      v.scale.copy(part.scale).multiplyScalar(1.07)
      part.parent.add(v)
    }
  }
  const modelFile = (file) => (look.baby && /^(dongi|coco)\.glb$/.test(file) ? file.replace('.glb', '-baby.glb') : file)
  // 한 번 받은 모델은 복제해서 쓴다: 모드를 바꾸면 기다림 없이 두 아이가 한꺼번에 바뀐다
  const models = {}
  const fetchModel = (file) => models[file] ||= new Promise((ok, no) => loader.load(import.meta.env.BASE_URL + 'models/' + file, (g) => ok(g.scene), undefined, no))
  function loadDog(file, done) {
    const vest = look.baby && file === 'coco-vest.glb'
    file = vest ? 'coco-baby.glb' : modelFile(file)
    fetchModel(file).then((src) => {
      const scene = cloneRig(src)
      if (file.includes('-baby')) rigBaby(scene)
      if (vest) addVest(scene)
      done({ scene })
    }, (e) => {
      console.error(e)
      opts.onToast('강아지를 불러오지 못했어. 새로고침 해줘')
    })
  }
  // 바꿀 때 뿅: 반짝이가 톡 터진다
  const poofMats = ['#ffffff', '#f3c3d0', '#fff3b0'].map((color) => new THREE.MeshBasicMaterial({ color }))
  function poof(d) {
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(sparkBall, poofMats[i % 3])
      m.position.copy(d.p).multiplyScalar(R + 0.25)
      scene.add(m)
      sparks.push({ m, v: V().randomDirection().multiplyScalar(0.7 + Math.random() * 0.4), life: 0.8 })
    }
  }
  // 지금 모습(또는 아기 때 모습) 모델을 입힌다. 바꿀 땐 옛 모델을 떼어 낸다
  function putModel(d) {
    const file = modelFile(d.file)
    if (d.cur === file) return
    d.cur = file
    loadDog(d.file, (g) => {
      if (d.cur !== file) return // 그새 다시 바꿨다
      if (d.model) poof(d)
      const model = g.scene
      soften(model)
      // 모델 안의 뼈 (회전축이 모델 축과 같아서 rotation.x·z 를 그대로 쓴다)
      const bone = (n) => model.getObjectByName(n)
      d.parts = Object.fromEntries(['body', 'head', 'tail', 'leg0', 'leg1', 'leg2', 'leg3'].map((k) => [k, bone(k)]))
      d.yaw0 = d.parts.head.rotation.y // 두리번거릴 때 돌아올 원래 고개 방향
      d.eyes = [bone('eye0'), bone('eye1')] // 쓰다듬으면 위아래로 납작하게 눌러 눈을 감는다
      const ev = d.eyes[1].position.clone().sub(d.eyes[0].position)
      d.faceYaw = Math.atan2(-ev.z, ev.x) // 원래 모델이 고개를 옆으로 돌리고 있는 각 (눈 두 개를 잇는 선으로)
      d.hat = makeHat()
      d.hat.visible = false
      d.hat.traverse((m) => (m.castShadow = true))
      bone('hat').add(d.hat)
      d.hat.scale.setScalar(1.25)
      d.santa = makeSanta()
      d.santa.scale.setScalar(1.25)
      d.santa.traverse((m) => (m.castShadow = true))
      bone('hat').add(d.santa)
      d.bok = makeBokgeon()
      d.bok.rotation.y = d.faceYaw // 자락이 머리 뒤로 가게 얼굴 방향에 맞춘다
      d.bok.scale.setScalar(1.25)
      d.bok.traverse((m) => (m.castShadow = true))
      bone('hat').add(d.bok)
      d.scarf = new THREE.Mesh(scarfGeo, redScarf)
      d.parts.head.add(d.scarf)
      if (file.includes('-baby')) { // 뽀짝 모델은 머리가 커서 목도리를 목 아래로 내리고 넓힌다
        d.scarf.position.set(0, -0.17, 0)
        d.scarf.scale.set(1.5, 1.2, 1.35)
      }
      const hit = hitBall(1.2, { kind: 'dog', dog: d })
      hit.position.y = 1
      model.add(hit)
      model.scale.setScalar(0.3)
      if (d.model) {
        d.tilt.remove(d.model)
        picks.splice(picks.indexOf(d.hit), 1)
      }
      Object.assign(d, { model, hit })
      d.tilt.add(model)
      const first = !d.ready
      d.ready = true
      dress()
      if (first && dogs.every((x) => x.ready)) greet()
    })
  }
  // 고깔모자를 지금 모드대로
  function dress() {
    for (const d of dogs) if (d.ready) {
      d.hat.visible = look.mode === 'birthday'
      d.bok.visible = !!look.newyear && !d.hat.visible
      d.santa.visible = look.xmas && !d.hat.visible && !d.bok.visible
      d.scarf.visible = !!(look.xmas || look.newyear)
      d.scarf.material = look.newyear ? saekdong : redScarf
    }
  }

  const camFlat = () => V().copy(camera.position).setY(0).normalize()
  // 화면 앞쪽(카메라에서 잘 보이는 자리). side 로 좌우
  function front(side = 0) {
    const f = camFlat()
    const r = V().crossVectors(UP, f)
    return f.multiplyScalar(0.62).addScaledVector(UP, 0.78).addScaledVector(r, side).normalize()
  }
  const face = (d) => d.h.copy(camera.position).addScaledVector(d.p, -camera.position.dot(d.p)).normalize()
  function goTo(d, target, speed, onArrive = null, reach = 0.06) {
    Object.assign(d, { target, speed, onArrive, reach, until: 0, after: null, anim: 'idle', face: null })
  }
  const stop = (d) => goTo(d, null, 0)
  function act(d, anim, secs, after) {
    Object.assign(d, { anim, until: t + secs, after })
  }

  function greet() {
    const f = camFlat(), r = V().crossVectors(UP, f)
    let n = 0
    activity = 'greet'
    poke()
    dogs.forEach((d, i) => {
      const side = i ? 0.2 : -0.2
      d.root.visible = true
      const done = () => {
        face(d)
        hearts(d)
        if (++n === 2) { activity = null; opts.onToast('동이랑 코코가 반겨줘!') }
      }
      if (reduced) { d.p.copy(front(side)); done(); return }
      d.p.copy(r).multiplyScalar(-0.9).addScaledVector(UP, 0.35).addScaledVector(f, i ? 0.35 : 0.1).normalize()
      goTo(d, front(side), look.mode === 'memorial' && look.lead && d.id !== look.lead ? 0.6 : 1.1, done)
    })
  }

  function roam(d) {
    const lead = dogs[0]
    if (d !== lead && d.p.angleTo(lead.p) > 0.45) { // 코코는 동이가 멀어지면 따라간다
      goTo(d, keepOut(V().randomDirection().multiplyScalar(0.3).add(lead.p).normalize()), 0.5, null, 0.12)
    } else {
      let to
      do to = dirFrom(0.08 + Math.random() * 0.7, Math.random() * 6.28)
      while (memory && to.angleTo(memory.at) < 0.4) // 펼쳐 둔 추억 장면 안으로는 들어가지 않는다
      goTo(d, keepOut(to), 0.22)
    }
  }

  function updateDog(d, dt) {
    const petting = t < d.petUntil
    if (d.belly && t > d.bellyUntil) { d.belly = false; d.pet = 0 }
    if (!petting && !d.belly) d.pet = Math.max(0, d.pet - dt * 200)
    let moving = false
    const away = memory && !activity && !d.until && d.root.visible && d.p.angleTo(memory.at) < 0.4 && !(d.target && d.target.angleTo(memory.at) >= 0.4)
    if (away) goTo(d, dirFrom(0.5, Math.atan2(memory.at.z, memory.at.x) + Math.PI), 0.5) // 인사 놀이 등으로 장면 안에 남아 있으면 나중에라도 비켜 준다
    if (!petting && !d.belly) {
      if (d.until) {
        if (t > d.until) {
          const f = d.after
          Object.assign(d, { until: 0, after: null, anim: 'idle' })
          f?.()
        }
      } else if (d.target) {
        const goal = keepOut(_goal.copy(d.target)) // 트리 안쪽을 가리켜도 그 가장자리까지만 간다
        if (d.p.angleTo(goal) < d.reach) {
          const f = d.onArrive
          Object.assign(d, { target: null, onArrive: null, idleUntil: t + 1 + Math.random() * 3, face: null })
          f?.()
        } else {
          _c.copy(goal).addScaledVector(d.p, -goal.dot(d.p))
          if (_c.lengthSq() > 1e-6) d.h.lerp(_c.normalize(), Math.min(1, dt * 7))
          keepOut(d.p.addScaledVector(d.h, d.speed * dt).normalize())
          moving = true
        }
      } else if (!activity && t > d.idleUntil) roam(d)
      else if (d.face && t < d.idleUntil) d.h.lerp(d.face, Math.min(1, dt * 5)) // 말 거는 동안 얼굴을 이쪽으로
    }
    d.h.addScaledVector(d.p, -d.h.dot(d.p)).normalize()
    orient(d.root, d.p, d.h)

    const P = d.parts, happy = petting || d.belly
    if (moving) d.phase += dt * (6 + d.speed * 14)
    const sw = moving ? Math.sin(d.phase) * 0.7 : 0
    ;[sw, -sw, -sw, sw].forEach((x, i) => {
      P['leg' + i].rotation.x = d.belly ? Math.sin(t * 9 + i * 1.7) * 0.5 : x // 배 보이면 꼼지락
    })
    const still = !moving && !happy && d.anim === 'idle' && !d.face // 말 거는 중엔 얼굴을 이쪽으로 둔다
    const near = still && butterflies.some((b) => d.p.angleTo(b.userData.dir) < 0.35) // 나비가 머리 위로 지나가면 올려다본다
    P.tail.rotation.z = Math.sin(t * (happy ? 24 : near ? 16 : moving ? 11 : 6) + d.seed) * (happy ? 0.5 : 0.28)
    if (t > d.tiltAt) { // 가만히 있을 땐 가끔 갸웃하거나, 두리번거리거나, 땅 냄새를 맡는다
      const r = Math.random()
      d.mood = r < 0.3 ? 'tilt' : r < 0.6 ? 'look' : r < 0.8 ? 'sniff' : ''
      d.headTilt = (Math.random() - 0.5) * 0.6
      d.headYaw = (Math.random() < 0.5 ? -1 : 1) * (0.4 + Math.random() * 0.4)
      d.tiltAt = t + 2 + Math.random() * 3
    }
    const mood = still && !near ? d.mood : ''
    d.hz = damp(d.hz ?? 0, mood === 'tilt' ? d.headTilt : 0, dt, 5)
    d.hy = damp(d.hy ?? d.yaw0, d.yaw0 + (mood === 'look' ? d.headYaw : 0), dt, 4)
    d.hx = damp(d.hx ?? 0, d.anim === 'bow' ? 0.6 : d.anim === 'eat' ? 0.55 + Math.sin(t * 16) * 0.12 : near ? -0.45 : mood === 'sniff' ? 0.45 + Math.sin(t * 22) * 0.05 : 0, dt, 12)
    d.walk = damp(d.walk ?? 0, moving ? 1 : 0, dt, 6) // 걸을 땐 발걸음 따라 고개가 끄덕이고 살랑인다
    P.head.rotation.z = d.hz + Math.sin(d.phase) * 0.07 * d.walk
    P.head.rotation.y = d.hy + Math.sin(d.phase + 0.6) * 0.12 * d.walk
    P.head.rotation.x = d.hx + Math.sin(d.phase * 2) * 0.08 * d.walk
    d.tilt.rotation.z = damp(d.tilt.rotation.z, d.belly ? 1.75 : 0, dt, 6)
    d.tilt.rotation.x = damp(d.tilt.rotation.x, d.anim === 'bow' ? 0.45 : 0, dt, 5) // 세배: 몸을 앞으로 숙인다
    const hop = activity === 'chase' ? 0.1 : 0.04 // 나비 쫓을 땐 깡총깡총
    d.tilt.position.y = damp(d.tilt.position.y, d.belly ? 0.15 : moving ? Math.abs(Math.sin(d.phase)) * hop : 0, dt, 14)
    for (const e of d.eyes) e.scale.y = damp(e.scale.y, happy ? 0.12 : 1, dt, 16)
  }

  // 누른 아이는 멈춰서 얼굴(몸이 아니라)을 카메라 쪽으로 돌리고 말하는 동안 기다린다
  function faceCamera(d, ms) {
    if (activity || d.belly) return
    const c = camera.position.clone().addScaledVector(d.p, -R)
    c.addScaledVector(d.p, -c.dot(d.p)).normalize()
    d.face = c.applyAxisAngle(d.p, -d.faceYaw)
    Object.assign(d, { target: null, onArrive: null, idleUntil: t + ms / 1000 })
  }

  function petDog(d, dist) {
    poke()
    d.petUntil = t + 0.7
    const before = d.pet
    d.pet += dist
    if (Math.floor(d.pet / 110) > Math.floor(before / 110)) hearts(d, 1)
    if (d.pet > 800) d.belly = true // 계속 쓰다듬으면 발라당
    if (d.belly) d.bellyUntil = t + 2.2
  }

  // ── 간식 ──
  const bone = new THREE.Group()
  {
    const m = L('#e3b27a') // 눈밭에서도 보이게 노릇한 과자색
    const bar = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.1, 3, 8), m)
    bar.rotation.z = Math.PI / 2
    bone.add(bar)
    for (const [x, z] of [[-0.07, -0.022], [-0.07, 0.022], [0.07, -0.022], [0.07, 0.022]]) {
      const k = new THREE.Mesh(ball8, m)
      k.scale.setScalar(0.03)
      k.position.set(x, 0, z)
      bone.add(k)
    }
  }
  bone.scale.setScalar(1.4)
  let boneFall = 0
  const boneDir = V()
  function dropSnack(x, y) {
    if (activity) return busy(), true
    let d = front()
    if (x != null) {
      const h = hitAt(x, y, [ground])
      if (!h) return false
      d = h.point.clone().normalize()
    }
    poke()
    snackAt(d)
    return true
  }
  function snackAt(d) {
    activity = 'snack'
    keepOut(boneDir.copy(d)) // 트리 밑 선물에서 나온 간식도 강아지가 닿는 곳에 떨어진다
    boneFall = 0.6
    scene.add(bone)
  }
  // 떡국: 둘이 그릇 양쪽에 와서 먹는다
  function eatTteok() {
    if (activity) return busy()
    poke()
    activity = 'tteok'
    const at = tteokguk.position.clone().normalize(), side = V().crossVectors(at, camFlat()).normalize()
    let done = 0
    dogs.forEach((d, i) => goTo(d, at.clone().addScaledVector(side, i ? 0.09 : -0.09).normalize(), 0.9, () => {
      d.h.copy(at).addScaledVector(d.p, -at.dot(d.p)).normalize()
      act(d, 'eat', 2.6, () => {
        hearts(d)
        if (++done < 2) return
        activity = null
        opts.onToast('동이랑 코코가 떡국 먹고 한 살 더 먹었어!')
      })
    }, 0.05))
  }
  // 세배: 둘이 앞으로 나란히 와서 이쪽을 보고 꾸벅
  function sebae() {
    if (activity) return busy()
    poke()
    activity = 'sebae'
    let done = 0
    dogs.forEach((d, i) => goTo(d, keepOut(front(i ? 0.12 : -0.12)), 1, () => {
      const c = camera.position.clone().addScaledVector(d.p, -R)
      c.addScaledVector(d.p, -c.dot(d.p)).normalize()
      d.h.copy(c.applyAxisAngle(d.p, -d.faceYaw))
      if (++done < 2) return
      for (const x of dogs) act(x, 'bow', 1.6, () => {
        hearts(x, 4)
        if (x !== dogs[1]) return
        activity = null
        opts.onToast('동이랑 코코가 세배했어! 새해 복 많이 받아')
      })
    }))
  }
  // 선물 상자: 뚜껑이 열리고 간식이나 공이 나온다. 조금 뒤 다시 포장된다
  function openGift(gift) {
    if (!gift.userData.lid.visible) return opts.onToast('그 선물은 벌써 열어 봤어!')
    if (activity) return busy()
    poke()
    gift.userData.lid.visible = false
    setTimeout(() => (gift.userData.lid.visible = true), 20000)
    const at = gift.getWorldPosition(V()).normalize()
    if (Math.random() < 0.5) {
      snackAt(at)
      opts.onToast('선물 상자에서 간식이 나왔어!')
    } else {
      ball.pos.copy(at).multiplyScalar(R + 0.25)
      ball.vel.copy(at).multiplyScalar(3).addScaledVector(camFlat(), 1.2)
      Object.assign(ball, { state: 'fly', t0: t, holder: null })
      scene.add(ball.mesh)
      activity = 'ball'
      for (const d of dogs) goTo(d, ball.dir, 1, null, -1)
      opts.onToast('선물 상자에서 공이 튀어나왔어!')
    }
  }
  function landSnack() {
    for (const d of dogs) {
      goTo(d, boneDir, 1, () => {
        dogs.forEach((o) => o !== d && stop(o))
        act(d, 'eat', 2.8, () => {
          scene.remove(bone)
          hearts(d)
          activity = null
          opts.onToast(`${d.name}가 냠냠 맛있게 먹었어!`)
        })
      }, 0.17)
    }
  }

  // ── 공 ──
  const BR = 0.07, GM = 32 // 중력 = GM / r² (표면에서 8)
  const ball = { mesh: new THREE.Mesh(ball8, L('#ec6f98')), pos: V(), vel: V(), dir: V(), state: 'none', t0: 0, holder: null }
  ball.mesh.scale.setScalar(BR)
  function endBall(msg) {
    scene.remove(ball.mesh)
    ball.state = 'none'
    dogs.forEach(stop)
    activity = null
    if (msg) opts.onToast(msg)
  }
  // vx, vy: 손가락을 민 속도(px/ms). 위로 밀면 vy 가 음수
  function throwBall(vx, vy) {
    if (activity) return busy()
    poke()
    const sp = Math.hypot(vx, vy)
    const s = Math.min(8, 1.5 + sp * 1.5)
    const f = camFlat(), r = V().crossVectors(UP, f)
    ball.pos.copy(f).multiplyScalar(0.95).addScaledVector(UP, 0.1).normalize().multiplyScalar(R + 0.6)
    ball.vel.copy(UP).multiplyScalar(s * 0.85).addScaledVector(f, s * 0.3).addScaledVector(r, (vx / sp) * s * 0.5)
    Object.assign(ball, { state: 'fly', t0: t, holder: null })
    scene.add(ball.mesh)
    activity = 'ball'
    for (const d of dogs) goTo(d, ball.dir, 1, null, -1) // 공 밑을 계속 쫓는다. 잡는 건 아래에서 판정
  }
  function updateBall(dt) {
    if (ball.state === 'fly') {
      const r = ball.pos.length()
      ball.vel.addScaledVector(ball.pos, (-GM / (r * r * r)) * dt)
      ball.pos.addScaledVector(ball.vel, dt)
      const r2 = ball.pos.length()
      if (r2 < R + BR) { // 땅에 닿음: 통통 튀고 구른다
        ball.dir.copy(ball.pos).normalize()
        ball.pos.copy(ball.dir).multiplyScalar(R + BR)
        const vn = ball.vel.dot(ball.dir)
        if (vn < 0) ball.vel.addScaledVector(ball.dir, -(vn < -0.6 ? 1.5 : 1) * vn)
        ball.vel.multiplyScalar(1 - Math.min(1, dt * 1.6))
      }
      ball.dir.copy(ball.pos).normalize()
      if (r2 > 14) return endBall('앗, 너무 멀리 날아갔다!')
      if (t > ball.t0 + 18) return endBall()
      const d = dogs.find((d) => !d.belly && t > d.petUntil && r2 < R + 0.5 && d.p.angleTo(ball.dir) < 0.13)
      if (d) {
        ball.state = 'held'
        ball.holder = d
        dogs.forEach((o) => o !== d && stop(o))
        goTo(d, front(), 0.7, () => {
          face(d)
          ball.state = 'rest'
          ball.t0 = t
          ball.pos.copy(d.p).addScaledVector(d.h, 0.17).normalize().multiplyScalar(R + BR)
          hearts(d)
          activity = null
          opts.onToast(`${d.name}가 공을 물어왔어!`)
        })
      }
    } else if (ball.state === 'held') {
      ball.pos.set(0, 0.05, 0.68)
      ball.holder.parts.head.localToWorld(ball.pos)
    } else if (ball.state === 'rest' && (t > ball.t0 + 5 || activity)) {
      scene.remove(ball.mesh)
      ball.state = 'none'
    }
    ball.mesh.position.copy(ball.pos)
  }

  // ── 나비 쫓기: 누른 나비를 둘이 몇 초 동안 쫓아다니다 놓친다 ──
  let chaseEnd = 0
  function chase(b) {
    if (activity) return busy()
    poke()
    activity = 'chase'
    chaseEnd = t + 5
    for (const d of dogs) goTo(d, b.userData.dir, 0.9, null, -1) // 나비 밑을 계속 쫓는다
    opts.onToast(`동이랑 코코가 ${b.userData.name}를 쫓아가!`)
  }
  function endChase() {
    dogs.forEach(stop)
    dogs.forEach((d) => hearts(d))
    activity = null
    opts.onToast('나비가 너무 빨라서 놓쳤어, 히히')
  }

  // ── 땅 파기 ──
  // ── 추억 장면: 추억 상자에서 고르면 별 앞쪽에 펼쳐지고, 주인공이 그 앞에 와서 앉는다 ──
  // 배추 한 통 (지름 1, 길이 1). 밑동(아래)은 희고 위로 갈수록 연두, 윗부분 잎은 주름
  let cabbage
  const cabbageGeo = () => cabbage ||= (() => {
    const prof = [[0, 0], [0.22, 0.005], [0.34, 0.03], [0.42, 0.09], [0.46, 0.2], [0.47, 0.35], [0.49, 0.52], [0.5, 0.68], [0.48, 0.8], [0.43, 0.89], [0.33, 0.96], [0.18, 0.995], [0, 1]]
    const geo = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y - 0.5)), 40) // 점을 공유해야 면이 매끈하게 이어진다
    const p = geo.attributes.position, col = [], white = new THREE.Color('#f4f6e8'), green = new THREE.Color('#a9d46a'), c = new THREE.Color()
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i) + 0.5, z = p.getZ(i), ang = Math.atan2(z, x)
      const leafy = THREE.MathUtils.smoothstep(y, 0.35, 0.8)
      const k = 1 + leafy * 0.07 * Math.sin(ang * 11 + y * 24) // 윗잎 주름
      p.setXYZ(i, x * k, y - 0.5, z * k)
      c.copy(white).lerp(green, leafy * (0.8 + 0.2 * Math.sin(ang * 5))) // 잎맥처럼 살짝 얼룩지게
      col.push(c.r, c.g, c.b)
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    geo.computeVertexNormals()
    return geo
  })()
  const cabbageMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 })
  // 사진 속 짚 깔개: 겨자색 엮음 무늬에 가장자리는 분홍 체크
  const wovenMat = () => {
    const cv = document.createElement('canvas')
    cv.width = 256, cv.height = 148
    const x = cv.getContext('2d')
    for (let i = 0; i < 64; i++) for (let j = 0; j < 37; j++) {
      const edge = i < 3 || j < 3 || i > 60 || j > 33
      x.fillStyle = edge ? ((i + j) % 2 ? '#e58f97' : '#efbc55') : (i + j) % 2 ? '#e7b24a' : '#d49a35'
      x.fillRect(i * 4, j * 4, 4, 4)
    }
    const tex = new THREE.CanvasTexture(cv)
    tex.colorSpace = THREE.SRGBColorSpace
    return tex
  }
  const SCENES = {
    kimjang(g) { // 김장한 날: 깔개 위, 수북한 배추 앞에 노란 조끼 입고 햇볕 쬐는 코코
      const mat = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.014, 0.54), new THREE.MeshStandardMaterial({ map: wovenMat(), roughness: 0.9 }))
      mat.position.set(0, 0.007, 0.2)
      mat.receiveShadow = true
      g.add(mat)
      for (let row = 0; row < 4; row++) {
        for (let i = 0; i < 5 - row; i++) {
          const c = new THREE.Mesh(cabbageGeo(), cabbageMat)
          c.scale.set(0.17 + hash01('cab' + row, i) * 0.03, 0.27, 0.17)
          c.position.set((i - (4 - row) / 2) * 0.16, 0.08 + row * 0.115, -0.16 + row * 0.025)
          c.rotation.set(Math.PI / 2, 0, (i + row) % 2 ? 0.35 + row * 0.1 : -0.35 - row * 0.1) // 밑동이 앞뒤로 엇갈리게
          if ((i + row) % 3 === 0) c.rotation.z += Math.PI
          c.castShadow = c.receiveShadow = true
          g.add(c)
        }
      }
      return { hide: ['coco'], models: [{ file: 'coco-vest.glb', at: [0, 0, 0.16] }] }
    },
    stroller(g) { // 유모차 타고 한강 가던 날: 강가 산책길, 세이지색 유모차에 나란히 탄 동이와 코코
      const add = (m, x, y, z) => (m.position.set(x, y, z), g.add(m), m)
      add(new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.012, 0.34), L('#ddd2c1')), 0, 0.006, 0.12) // 산책길
      add(new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.01, 0.34), new THREE.MeshStandardMaterial({ color: '#9fc9e2', roughness: 0.25 })), 0, 0.005, -0.24) // 한강
      const sage = new THREE.MeshStandardMaterial({ color: '#a9bb96', roughness: 0.85, side: THREE.DoubleSide })
      const frame = L('#f1e8d6')
      const tub = new THREE.LatheGeometry([[0, 0], [0.9, 0], [1, 0.15], [1.05, 0.6], [1.08, 1]].map(([a, b]) => new THREE.Vector2(a, b)), 32)
      add(new THREE.Mesh(tub, sage), 0, 0.16, 0.04).scale.set(0.3, 0.22, 0.22) // 바구니 (위가 열려 있다)
      add(new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.06, 8, 40).rotateX(Math.PI / 2), frame), 0, 0.38, 0.04).scale.set(0.3, 0.3, 0.22) // 테두리
      const hood = add(new THREE.Mesh(new THREE.SphereGeometry(1, 24, 10, Math.PI, Math.PI, 0, Math.PI / 2), sage), 0, 0.37, 0.0) // 뒤쪽 차양
      hood.scale.set(0.31, 0.3, 0.23)
      hood.rotation.x = -0.3
      const bar = (a, b, rad, mat) => { // 두 점을 잇는 막대
        const A = V(...a), B = V(...b), m = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, A.distanceTo(B), 10), mat)
        m.position.copy(A).add(B).multiplyScalar(0.5)
        m.quaternion.setFromUnitVectors(UP, B.clone().sub(A).normalize())
        return g.add(m)
      }
      for (const sx of [-1, 1]) {
        bar([sx * 0.29, 0.34, -0.12], [sx * 0.29, 0.64, -0.34], 0.014, frame) // 손잡이 기둥
        for (const sz of [-1, 1]) {
          bar([sx * 0.2, 0.18, 0.04 + sz * 0.1], [sx * 0.25, 0.07, 0.04 + sz * 0.16], 0.012, frame) // 바퀴 다리
          add(new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.017, 8, 20).rotateY(Math.PI / 2), L('#7e9270')), sx * 0.26, 0.07, 0.04 + sz * 0.16)
          add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.02, 14).rotateZ(Math.PI / 2), frame), sx * 0.26, 0.07, 0.04 + sz * 0.16)
        }
      }
      bar([-0.31, 0.65, -0.35], [0.31, 0.65, -0.35], 0.022, L('#c9a06c')) // 손잡이
      return { hide: ['dongi', 'coco'], lift: 0.5, models: [{ file: 'dongi.glb', at: [-0.12, 0.17, 0.04] }, { file: 'coco.glb', at: [0.13, 0.17, 0.05] }] }
    },
    picnic(g) { // 한강 소풍: 돗자리 끝에 가족 셋의 신발, 컵 세 개, 바구니. 가운데서 간식 먹는 동이와 코코
      const add = (m, x, y, z) => (m.position.set(x, y, z), g.add(m), m)
      add(new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.01, 0.3), new THREE.MeshStandardMaterial({ color: '#9fc9e2', roughness: 0.25 })), 0, 0.005, -0.3) // 한강
      const cv = document.createElement('canvas') // 분홍 체크 돗자리
      cv.width = cv.height = 128
      const x2 = cv.getContext('2d')
      x2.fillStyle = '#fbf3ea'
      x2.fillRect(0, 0, 128, 128)
      x2.fillStyle = 'rgba(236,150,170,0.55)'
      for (let i = 0; i < 8; i++) { x2.fillRect(i * 16, 0, 8, 128); x2.fillRect(0, i * 16, 128, 8) }
      const tex = new THREE.CanvasTexture(cv)
      tex.colorSpace = THREE.SRGBColorSpace
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping
      tex.repeat.set(3, 2)
      add(new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.012, 0.58), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 })), 0, 0.006, 0.08).receiveShadow = true
      const shoe = new THREE.CapsuleGeometry(0.022, 0.05, 4, 10).rotateX(Math.PI / 2)
      ;['#e9dcc6', '#f3c3d0', '#b9d4ea'].forEach((c, i) => { // 엄마·세희·설희가 벗어 둔 신발과 컵
        for (const sx of [-1, 1]) add(new THREE.Mesh(shoe, L(c)), (i - 1) * 0.22 + sx * 0.028, 0.014, 0.42).scale.set(1, 0.55, 1)
        add(new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.021, 0.055, 14), L(c)), -0.36 + i * 0.07, 0.04, -0.14)
      })
      const basket = add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.11), L('#d3a76b')), 0.33, 0.052, -0.12)
      basket.add(new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.008, 6, 16, Math.PI), L('#b98a4f')).translateY(0.04))
      const bowl = new THREE.CylinderGeometry(0.06, 0.045, 0.03, 18)
      for (const [bx, c] of [[-0.12, '#f3c3d0'], [0.13, '#b9d4ea']]) { // 간식 그릇
        add(new THREE.Mesh(bowl, L(c)), bx, 0.027, 0.2)
        for (let k = 0; k < 4; k++) add(new THREE.Mesh(ball8, L('#b87a45')), bx + Math.cos(k * 1.6) * 0.025, 0.045, 0.2 + Math.sin(k * 1.6) * 0.02).scale.setScalar(0.014)
      }
      return { hide: ['dongi', 'coco'], models: [{ file: 'dongi.glb', at: [-0.12, 0.012, 0.02], eat: true }, { file: 'coco.glb', at: [0.13, 0.012, 0.03], eat: true }] }
    },
  }
  let memory = null
  // 장면마다 그날 모습의 주인공 모델을 깔개에 앉히고, 돌아다니던 그 아이는 잠깐 숨긴다
  function showMemory(key, line) {
    if (memory) {
      scene.remove(memory.g)
      clearTimeout(memory.talk.hideT)
      clearInterval(memory.talk.typer)
      memory.talk.anchor.remove()
      picks.splice(picks.indexOf(memory.hit), 1)
      for (const d of dogs) if (memory.hide.includes(d.id)) d.root.visible = true
      memory = null
      if (!SCENES[key]) flyTo(home, controls.maxDistance, Math.sin(0.5)) // 치우면 처음 구도(fit 의 높이각)로 물러난다
    }
    if (!SCENES[key]) return
    const f = camFlat(), g = new THREE.Group()
    const at = f.clone().multiplyScalar(0.5).addScaledVector(UP, 0.87).normalize()
    orient(g, at, f.clone().addScaledVector(at, -f.dot(at)).normalize())
    const info = SCENES[key](g)
    g.scale.setScalar(1.5)
    const hit = hitBall(0.35, { kind: 'memory' })
    hit.position.y = 0.12
    g.add(hit)
    g.traverse((o) => { if (o.isMesh && o.material !== ghost) o.castShadow = true })
    scene.add(g)
    // 장면 위에 뜨는 그날의 한마디 (강아지 말풍선과 같은 모양)
    const talk = { p: at, ready: true, anchor: document.createElement('div'), bubble: document.createElement('div') }
    talk.anchor.className = 'dog-anchor'
    talk.bubble.className = 'bubble'
    talk.bubble.hidden = true
    talk.bubble.setAttribute('aria-live', 'polite')
    talk.anchor.append(talk.bubble)
    overlay.append(talk.anchor)
    const mine = (memory = { key, g, hit, at, hide: info.hide, eaters: [], talk })
    if (line) talk.hideT = setTimeout(() => memory === mine && say(talk, line), reduced ? 0 : 1400) // 다가간 뒤에 말한다
    for (const x of dogs) if (x.root.visible && x.p.angleTo(at) < 0.4) goTo(x, dirFrom(0.5, Math.atan2(at.z, at.x) + Math.PI), 0.5) // 장면 자리에 있던 아이는 비켜 준다
    for (const d of dogs) if (info.hide.includes(d.id)) d.root.visible = false // 별 위를 걷던 아이는 장면 속으로
    for (const { file, at: [x, y, z], eat } of info.models) loadDog(file, (m) => {
      if (memory !== mine) return // 그새 치웠거나 다른 추억으로 바꿨다
      soften(m.scene)
      const [e0, e1] = ['eye0', 'eye1'].map((n) => m.scene.getObjectByName(n))
      const ev = e1.position.clone().sub(e0.position)
      m.scene.rotation.y = -Math.atan2(-ev.z, ev.x) // 옆으로 돌린 고개가 이쪽을 보게 몸을 돌린다
      m.scene.scale.setScalar(0.2) // 별 위 강아지(0.3)와 같은 크기: 장면 묶음이 1.5배라서
      m.scene.position.set(x, y, z)
      if (eat) mine.eaters.push(m.scene.getObjectByName('head')) // 간식 먹느라 고개를 콕콕
      g.add(m.scene)
    })
    poke()
    // 장면 앞으로 다가간다. 좁은 폰 화면에서는 깔개가 잘리지 않을 만큼만
    const fwd = f.clone().addScaledVector(at, -f.dot(at)).normalize()
    flyTo(at.clone().multiplyScalar(R + (info.lift || 0.28)).addScaledVector(fwd, 0.22), Math.max(2.8, 0.72 / (Math.tan((camera.fov * Math.PI) / 360) * camera.aspect)), 0.36) // 코코 얼굴 높이를 가운데로
  }
  // 카메라를 부드럽게 옮기기: 보는 곳(target)과 거리. 방향은 지금 보던 쪽 그대로, 높이만 살짝 내려다보게
  let fly = null
  function flyTo(target, dist, rise = 0.54) {
    const f = camFlat()
    fly = { target: target.clone(), pos: f.multiplyScalar(Math.sqrt(1 - rise * rise)).addScaledVector(UP, rise).multiplyScalar(dist).add(target) }
    controls.minDistance = Math.min(5, dist) // 추억 장면은 평소보다 가까이 볼 수 있다
    if (reduced) { controls.target.copy(fly.target); camera.position.copy(fly.pos); fly = null }
  }


  // ── 사진 찍기: 두 아이를 앞에 나란히 세워 이쪽을 보게 하고, 눈높이로 낮게 다가간다 ──
  let posing = false
  function photoMode(on) {
    if (!on) {
      if (!posing) return
      posing = false
      activity = null
      for (const d of dogs) Object.assign(d, { face: null, idleUntil: t + 1.5 })
      flyTo(home, controls.maxDistance, Math.sin(0.5))
      return
    }
    if (activity || !dogs.every((d) => d.ready)) return busy(), false
    posing = true
    activity = 'photo' // 돌아다니지 않고 꼬리만 살랑인다
    const f = camFlat(), side = V().crossVectors(UP, f)
    const at = f.clone().multiplyScalar(0.5).addScaledVector(UP, 0.87).normalize()
    const tv = Math.tan((camera.fov * Math.PI) / 360)
    flyTo(at.clone().multiplyScalar(R + 0.26), Math.max(2.2, 0.64 / (tv * camera.aspect)), 0.1)
    const eye = fly ? fly.pos : camera.position
    dogs.forEach((d, i) => {
      stop(d)
      keepOut(d.p.copy(at).addScaledVector(side, i ? 0.11 : -0.11).normalize())
      const c = eye.clone().addScaledVector(d.p, -R)
      c.addScaledVector(d.p, -c.dot(d.p)).normalize()
      d.face = c.applyAxisAngle(d.p, -d.faceYaw)
      d.h.copy(d.face)
      d.idleUntil = Infinity
    })
    return true
  }

  // ── 누르기 / 쓰다듬기 ──
  const ray = new THREE.Raycaster()
  const ndc = new THREE.Vector2()
  function hitAt(x, y, list = picks) {
    const b = canvas.getBoundingClientRect()
    ndc.set(((x - b.left) / b.width) * 2 - 1, -((y - b.top) / b.height) * 2 + 1)
    ray.setFromCamera(ndc, camera)
    // 숨긴 소품(기일이 아닐 때의 케이크 등)은 누를 수 없게 건너뛴다
    const shown = (o) => !o || (o.visible && shown(o.parent))
    return ray.intersectObjects(list, false).find((h) => shown(h.object.parent))
  }
  let down = null
  const controls = new OrbitControls(camera, canvas)
  controls.enablePan = false
  controls.zoomToCursor = true // 휠·두 손가락으로 가리킨 곳(애기들)에 다가간다. 가장 먼 거리는 fit()이 처음 거리로 정한다
  controls.minDistance = 5 // 더 가까우면 폰처럼 좁은 화면에서 두 아이가 양옆으로 빠져나간다
  controls.enableDamping = true
  controls.rotateSpeed = 0.6
  controls.minPolarAngle = 0.6
  controls.maxPolarAngle = 1.75 // 아래쪽까지 내려 강아지 얼굴을 옆에서도 볼 수 있게
  controls.autoRotate = !reduced
  controls.autoRotateSpeed = 0.6
  controls.addEventListener('start', poke)
  controls.addEventListener('start', () => (fly = null)) // 손을 대면 자동 이동은 멈춘다

  const on = (type, fn, o) => canvas.addEventListener(type, fn, o)
  on('pointerdown', (e) => {
    if (down) { down = null; controls.enableRotate = true; return } // 두 번째 손가락: 쓰다듬기 대신 확대
    const h = hitAt(e.clientX, e.clientY)
    down = { x: e.clientX, y: e.clientY, at: e.timeStamp, moved: 0, u: h?.object.userData }
    if (down.u?.kind === 'cake' && cake.visible) blowTimer = setTimeout(blowCandle, 450)
    if (down.u?.kind === 'dog') {
      controls.enableRotate = false // 돌리기만 막는다. 꺼 버리면 손가락이 강아지 위에서 시작한 확대도 막힌다
      canvas.setPointerCapture(e.pointerId)
    }
  }, true)
  on('pointermove', (e) => {
    if (!down) return
    const dist = Math.hypot(e.clientX - down.x, e.clientY - down.y)
    down.x = e.clientX
    down.y = e.clientY
    down.moved += dist
    if (down.u?.kind === 'dog' && down.moved > 10) petDog(down.u.dog, dist)
    if (down.moved > 10) clearTimeout(blowTimer)
  })
  let blowTimer = 0
  function blowCandle() {
    const lit = flames.filter((fl) => fl.visible)
    if (!lit.length) return
    lit[0].visible = false
    if (lit.length > 1) return opts.onToast(`후— 하나 껐어. 남은 촛불 ${lit.length - 1}개`)
    for (const d of dogs) hearts(d, 6)
    opts.onToast('다 껐다! 동이랑 코코한테 마음이 닿았을 거야')
  }
  const up = (e) => {
    clearTimeout(blowTimer)
    controls.enableRotate = true
    const u = down?.u
    if (e.type === 'pointerup' && u && down.moved < 10 && e.timeStamp - down.at < 500) {
      poke()
      if (u.kind === 'dog') faceCamera(u.dog, say(u.dog, opts.pickLine(u.dog.id)))
      else if (['butterfly', 'tteok', 'pouch', 'gift', 'chest'].includes(u.kind)) { // 놀이는 놀기 버튼으로만. 소품을 누르면 아무 아이나 한마디
        const d = dogs[Math.floor(Math.random() * dogs.length)]
        faceCamera(d, say(d, opts.pickLine(d.id)))
      }
      else if (u.kind === 'mail') opts.onGoto('letters')
      else if (u.kind === 'flower') opts.onFlower(u.entry)
      else if (u.kind === 'memory') opts.onMemory()
      else if (u.kind === 'cake' && cake.visible && flames.some((fl) => fl.visible)) opts.onToast('케이크를 꾹 누르면 촛불을 하나씩 불어서 꺼')
      else if (u.kind === 'paw') { pawPulse = 2; pawMat.opacity = 1; opts.onPaw() }
    }
    down = null
  }
  on('pointerup', up)
  on('pointercancel', up)

  // ── 꾸미기 ──
  const look = { season: 'spring', time: 'day', mode: '', xmas: false }
  const snowy = () => look.weather === 'snow' || (look.xmas && look.weather !== 'rain') // 크리스마스엔 비 오는 날만 빼고 눈
  function setLook(next) {
    const wasBaby = look.baby
    Object.assign(look, next)
    if (memory && !!wasBaby !== !!look.baby) showMemory(memory.key) // 펼쳐 둔 추억 장면도 같은 모습으로 다시 꾸민다
    // 둘 다 받아 둔 뒤 한꺼번에 바꾼다. 처음 뜬 뒤엔 다른 모습도 미리 받아 둔다
    Promise.all(dogs.map((d) => fetchModel(modelFile(d.file)))).then(() => {
      dogs.forEach(putModel)
      for (const d of dogs) for (const f of [d.file, d.file.replace('.glb', '-baby.glb')]) fetchModel(f).catch(() => {})
    }, () => dogs.forEach(putModel))
    const s = SEASONS[look.season]
    ground.material.color.set(s.ground)
    for (let i = 0; i < GRASS; i++) grass.setColorAt(i, tint.set(s.grass[i % 5]))
    grass.instanceColor.needsUpdate = true
    const dawn = look.newyear && look.time !== 'night' && look.mode !== 'memorial'
    skyTo.set(look.mode === 'memorial' && look.time !== 'night' ? '#c4b2e2' : dawn ? '#f7cdb4' : SKY[look.time]) // 기일엔 포근한 보랏빛, 새해엔 해 뜨는 빛
    if (dawn && !sunRise.visible) sunRise.position.y = reduced ? 3.8 : -6 // 켤 때마다 다시 떠오른다
    sunRise.visible = dawn
    tteokguk.visible = pouch.visible = !!look.newyear
    if (reduced) scene.background.copy(skyTo)
    sun.intensity = SUN[look.time] * 1.76
    hemi.intensity = SUN[look.time] * 1.36
    grass.material.color.setScalar(SUN[look.time] / SUN.day)
    stars.material.opacity = STARS[look.time]
    const was = cake.visible
    balloons.visible = cake.visible = look.mode === 'birthday' || look.mode === 'memorial'
    if (cake.visible && !was) for (const fl of flames) fl.visible = true // 다시 켤 때마다 촛불도 새로
    garland.visible = offerings.visible = look.mode === 'memorial'
    if (look.mode === 'memorial' && !bridge.children.length) buildBridge()
    bridge.visible = look.mode === 'memorial'
    if (next.mode === 'birthday' && !reduced) { firework(); firework(); nextFire = t + 0.5 }
    lanterns.visible = look.mode === 'memorial'
    tree.visible = snowman.visible = roofSnow.visible = !!look.xmas
    drops.visible = !!look.weather || !!look.xmas
    if (snowy()) { dropMat.color.set('#ffffff'); dropMat.size = 0.07; dropMat.opacity = 0.9 }
    else { dropMat.color.set('#6f8fc4'); dropMat.size = 0.05; dropMat.opacity = 0.85 }
    leafMat.color.set(s.tree)
    glow.material.opacity = look.time === 'night' ? 0.35 : 0.6
    dress()
  }

  // ── 크기 맞추기: 행성이 제목과 겹치지 않게 거리와 높이를 화면 비율로 계산 ──
  function fit() {
    W = canvas.clientWidth
    H = canvas.clientHeight
    if (!W || !H) return
    renderer.setSize(W, H, false)
    camera.aspect = W / H
    camera.updateProjectionMatrix()
    const tv = Math.tan((camera.fov * Math.PI) / 360)
    const dist = Math.max(2.75 / (tv * 0.6), 2.15 / (tv * camera.aspect))
    _a.copy(camera.position).sub(controls.target).setLength(dist)
    controls.target.copy(home.set(0, 0.2 * dist * tv, 0)) // 행성을 화면 가운데보다 아래로
    controls.maxDistance = dist
    camera.position.copy(controls.target).add(_a)
  }
  const home = V(), back = V()
  let wasZoomed = false
  const ro = new ResizeObserver(fit)
  ro.observe(canvas)
  fit()

  // ── 매 프레임 ──
  let last = 0
  function tick(ms) {
    const dt = Math.min(0.05, (ms - last) / 1000 || 0)
    last = ms
    t += dt
    // 확대해 있으면 저절로 돌지 않고, 끝까지 물러나면 가리켰던 곳으로 비켜 간 행성을 다시 가운데로 데려온다
    if (fly) {
      const k = Math.min(1, dt * 3.5)
      controls.target.lerp(fly.target, k)
      camera.position.lerp(fly.pos, k)
      if (camera.position.distanceToSquared(fly.pos) < 1e-4) { // 끝은 정확히 맞춘다 (물러날 때 '확대 중'으로 남지 않게)
        controls.target.copy(fly.target)
        camera.position.copy(fly.pos)
        fly = null
      }
    } else if (!memory && !posing) controls.minDistance = 5
    const zoomed = camera.position.distanceTo(controls.target) < controls.maxDistance - 0.01
    if (!zoomed && controls.target.distanceToSquared(home) > 1e-6) {
      back.subVectors(home, controls.target).multiplyScalar(reduced ? 1 : Math.min(1, dt * 4))
      controls.target.add(back)
      camera.position.add(back)
    }
    if (zoomed && !fly && !memory && !posing) { // 다가갈수록 보는 곳을 별 윗면(애기들이 노는 곳) 높이로 올려서, 애기들이 화면 위로 쏠리지 않게
      const k = (controls.maxDistance - camera.position.distanceTo(controls.target)) / (controls.maxDistance - controls.minDistance)
      const dy = (THREE.MathUtils.lerp(home.y, R * 0.8, Math.min(1, k * 1.4)) - controls.target.y) * (reduced ? 1 : Math.min(1, dt * 6))
      controls.target.y += dy
      camera.position.y += dy
    }
    if (zoomed !== wasZoomed) opts.onZoom?.((wasZoomed = zoomed))
    if (zoomed) controls.autoRotate = false
    else if (!reduced && !controls.autoRotate && !activity && !down && t > resumeAt) controls.autoRotate = true
    controls.update()
    camera.updateMatrixWorld()
    scene.background.lerp(skyTo, Math.min(1, dt * 3))

    for (const g of [...flowers.children, ...offerings.children]) {
      const to = g.userData.size, now = g.scale.x
      if (now < to) g.scale.setScalar(Math.min(to, now + dt * (0.15 + now * 1.6)))
    }
    if (dogs.every((d) => d.ready)) {
      for (const d of dogs) updateDog(d, dt)
      memory?.eaters.forEach((h, i) => (h.rotation.x = reduced ? 0.3 : 0.3 + Math.max(0, Math.sin(t * 5 + i * 2)) * 0.35))
      const [a, b] = dogs // 둘이 겹치지 않게 한가한 쪽을 살짝 민다
      if (a.p.angleTo(b.p) < 0.24) {
        const m = !b.until && !b.belly ? b : !a.until && !a.belly ? a : null
        const o = m === a ? b : a
        if (m) m.p.addScaledVector(_a.copy(m.p).sub(o.p).add(_b.set(1e-4, 0, 0)).normalize(), dt * 0.4).normalize()
      }
      updateBall(dt)
      if (activity === 'chase' && t > chaseEnd) endChase()
    }
    if (boneFall > 0) {
      boneFall -= dt
      orient(bone, boneDir, downhill(boneDir), 0.03 + Math.max(0, boneFall) * 3)
      if (boneFall <= 0) landSnack()
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const k = sparks[i]
      k.v.multiplyScalar(1 - dt * 1.4)
      k.v.y -= dt * 0.5
      k.m.position.addScaledVector(k.v, dt)
      k.m.scale.setScalar(Math.max(0.01, k.life / 1.3))
      if ((k.life -= dt) <= 0) { scene.remove(k.m); sparks.splice(i, 1) }
    }
    if (pawPulse > 0) {
      pawPulse -= dt
      paw.scale.setScalar(1 + Math.max(0, Math.sin(pawPulse * 9)) * 0.35)
    }
    if (!reduced) {
      balloons.position.y = Math.sin(t * 0.8) * 0.08
      for (const f of flames) f.scale.y = 0.028 + Math.sin(t * 18 + f.position.x * 40) * 0.006
      if ((look.mode === 'birthday' || (look.newyear && look.time === 'night')) && t > nextFire) { firework(); nextFire = t + 0.5 + Math.random() * (look.newyear ? 2.5 : 0.9) }
      if (sunRise.visible) sunRise.position.y = damp(sunRise.position.y, 3.8, dt, 0.35) // 천천히 떠오른다
      if (tree.visible) lightMats.forEach((m, k) => (m.opacity = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.6 + k * 0.8))))
      lanterns.rotation.y += dt * 0.04
      lanterns.position.y = Math.sin(t * 0.5) * 0.12
      clouds.rotation.y -= dt * 0.02
      moveButterflies(t)
      if (drops.visible) {
        const fall = dt * (snowy() ? 0.4 : 3)
        for (let i = 0; i < DROPS; i++) if ((dropR[i] -= fall) < R) dropR[i] += 3
        placeDrops()
      }
    }

    // 이름표·말풍선을 강아지 머리 위에, 화면 밖으로 안 나가게
    const camDir = _b.copy(camera.position).normalize()
    for (const d of memory ? [...dogs, memory.talk] : dogs) {
      const seen = d.ready && d.p.dot(camDir) > 0.1
      d.anchor.style.visibility = seen ? 'visible' : 'hidden'
      if (!seen) continue
      const [x, y] = toScreen(_a.copy(d.p).multiplyScalar(R + 0.74))
      const half = d.anchor.offsetWidth / 2 + 8
      d.anchor.style.transform = `translate(${Math.max(half, Math.min(W - half, x))}px, ${Math.max(d.anchor.offsetHeight + 8, y)}px) translate(-50%, -100%)`
    }
    renderer.render(scene, camera)
  }
  // 별이 화면에 보일 때만 그린다
  const io = new IntersectionObserver(([e]) => renderer.setAnimationLoop(e.isIntersecting ? tick : null))
  io.observe(canvas)

  return {
    // 지금 별 모습을 사진(jpeg)으로. 그린 직후 바로 옮겨 담아야 그림이 남아 있다
    snap(w = 1200) {
      renderer.render(scene, camera)
      const c = document.createElement('canvas'), k = Math.min(1, w / canvas.width)
      c.width = Math.round(canvas.width * k)
      c.height = Math.round(canvas.height * k)
      c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height)
      return new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85))
    },
    chaseButterfly: () => chase(butterflies[Math.floor(Math.random() * butterflies.length)]),
    eatTteok,
    sebae,
    openGift: () => openGift(gifts.find((g) => g.userData.lid.visible) || gifts[0]),
    celebrate() { for (let i = 0; i < 10; i++) setTimeout(firework, i * 300) },
    photoMode, setLook, setLetters, setLanterns, setOfferings, showMemory, dropSnack, throwBall,
    say: (id, text) => say(dogs.find((d) => d.id === id), text),
    dispose() {
      io.disconnect()
      ro.disconnect()
      renderer.setAnimationLoop(null)
      controls.dispose()
      renderer.dispose()
      overlay.replaceChildren()
    },
  }
}
