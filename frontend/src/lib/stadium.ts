import * as THREE from 'three'

/**
 * The night stadium behind the page titles. Depth is fantasy points: every yard line is a number of
 * points, so higher projections stand closer to the camera. This draws the stadium and each player's
 * floor-to-ceiling lane, and moves the players' HTML cards so they stand on their yard line.
 */

/** Everything the field needs to know about one player. */
export interface FieldPlayer {
  id: string
  projected: number
  floor: number
  ceiling: number
  /** The lane's color, as "#rrggbb". */
  color: string
}

/** "top" lines up a week's leaders; "duel" gives a few players being compared more room. */
export type FieldMode = 'top' | 'duel'

export interface Stadium {
  setPlayers: (players: FieldPlayer[], mode: FieldMode) => void
  /** Light up one player's lane, or null for none. */
  highlight: (id: string | null) => void
  destroy: () => void
}

/** World units per fantasy point. */
const POINT = 1.55
const FIELD_WIDTH = 74
/** The turf runs from behind the goal line to past any realistic projection. */
const FIELD_FROM = -8
const FIELD_TO = 42
/** A player card is this wide in the world, and this wide in CSS pixels before scaling. */
const CARD_WORLD = 6.8
export const CARD_PX = 160

/** 24 points sits at the origin. */
const zAt = (points: number) => (points - 24) * POINT

interface Lane {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
  shadow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
  target: { x: number; z: number; floor: number; ceiling: number }
  x: number
  z: number
  floor: number
  ceiling: number
  startsAt: number
}

type Paint = (c: CanvasRenderingContext2D, w: number, h: number) => void

function paintTexture(w: number, h: number, paint: Paint): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const context = canvas.getContext('2d')
  if (context) paint(context, w, h)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

function verticalGradient(c: CanvasRenderingContext2D, h: number, stops: [number, string][]) {
  const gradient = c.createLinearGradient(0, 0, 0, h)
  for (const [at, color] of stops) gradient.addColorStop(at, color)
  return gradient
}

function radialGradient(c: CanvasRenderingContext2D, r: number, stops: [number, string][]) {
  const gradient = c.createRadialGradient(r, r, 0, r, r, r)
  for (const [at, color] of stops) gradient.addColorStop(at, color)
  return gradient
}

const paintSky: Paint = (c, w, h) => {
  c.fillStyle = verticalGradient(c, h, [
    [0, '#020812'],
    [0.34, '#06182a'],
    [0.47, '#0e334b'],
    [0.52, '#1d5166'],
    [1, '#0a2230'],
  ])
  c.fillRect(0, 0, w, h)
}

const paintTurf: Paint = (c, w, h) => {
  const perYard = h / (FIELD_TO - FIELD_FROM)
  const y = (points: number) => (points - FIELD_FROM) * perYard
  const unit = w / FIELD_WIDTH
  for (let band = -2; band * 5 < FIELD_TO; band++) {
    c.fillStyle = band & 1 ? '#23663d' : '#1c5733'
    c.fillRect(0, y(band * 5), w, perYard * 5 + 1)
  }
  for (let i = 0; i < 60000; i++) {
    c.fillStyle = Math.random() > 0.5 ? 'rgba(190,255,170,.05)' : 'rgba(0,20,10,.1)'
    c.fillRect(Math.random() * w, Math.random() * h, 1.5, 5)
  }
  c.fillStyle = '#f4f7ee'
  for (let points = 0; points <= 40; points++) {
    if (points % 5 === 0) c.fillRect(0, y(points) - 2.5, w, 5)
    for (const x of [2.5, 24.5, 47.5, 70]) c.fillRect(x * unit, y(points) - 1.5, 2 * unit, 3)
  }
  c.fillRect(0, 0, 10, h)
  c.fillRect(w - 10, 0, 10, h)
  c.font = '700 150px Saira, sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  for (let points = 5; points <= 35; points += 5) {
    for (const x of [10.5, 63.5]) {
      c.save()
      c.translate(x * unit, y(points))
      c.scale(1, 0.82)
      c.fillText(String(points), 0, 4)
      c.restore()
    }
  }
}

const paintGlow: Paint = (c, w, h) => {
  c.fillStyle = radialGradient(c, w / 2, [
    [0, 'rgba(255,252,240,1)'],
    [0.12, 'rgba(255,244,214,.75)'],
    [0.4, 'rgba(190,226,240,.16)'],
    [1, 'rgba(120,190,220,0)'],
  ])
  c.fillRect(0, 0, w, h)
}

const paintBeam: Paint = (c, w, h) => {
  c.fillStyle = verticalGradient(c, h, [
    [0, 'rgba(235,248,255,.5)'],
    [1, 'rgba(190,230,245,0)'],
  ])
  c.beginPath()
  c.moveTo(w * 0.46, 0)
  c.lineTo(w * 0.54, 0)
  c.lineTo(w, h)
  c.lineTo(0, h)
  c.fill()
  // Fade the beam's sides so it has no hard edges.
  const sides = c.createLinearGradient(0, 0, w, 0)
  sides.addColorStop(0, '#000')
  sides.addColorStop(0.35, 'rgba(0,0,0,0)')
  sides.addColorStop(0.65, 'rgba(0,0,0,0)')
  sides.addColorStop(1, '#000')
  c.globalCompositeOperation = 'destination-out'
  c.fillStyle = sides
  c.fillRect(0, 0, w, h)
}

const paintLamp: Paint = (c, w, h) => {
  c.fillStyle = '#0a1c28'
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#fffbea'
  for (let i = 0; i < 18; i++) {
    c.beginPath()
    c.arc(24 + (i % 6) * 42.5, 22 + Math.floor(i / 6) * 38, 14, 0, 7)
    c.fill()
  }
}

const paintShadow: Paint = (c, w) => {
  c.scale(1, 0.5)
  c.fillStyle = radialGradient(c, w / 2, [
    [0, 'rgba(0,12,6,.75)'],
    [1, 'rgba(0,12,6,0)'],
  ])
  c.fillRect(0, 0, w, w)
}

const paintLane: Paint = (c, w, h) => {
  c.fillStyle = verticalGradient(c, h, [
    [0, 'rgba(255,255,255,0)'],
    [0.12, 'rgba(255,255,255,.75)'],
    [1, 'rgba(255,255,255,1)'],
  ])
  c.fillRect(w / 8, 0, w * 0.75, h)
}

function buildSky(scene: THREE.Scene) {
  const material = new THREE.MeshBasicMaterial({
    side: THREE.BackSide,
    fog: false,
    map: paintTexture(4, 512, paintSky),
  })
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), material))
}

function buildField(scene: THREE.Scene) {
  const field = new THREE.Mesh(
    new THREE.PlaneGeometry(FIELD_WIDTH, (FIELD_TO - FIELD_FROM) * POINT),
    new THREE.MeshLambertMaterial({ map: paintTexture(2048, 2048, paintTurf) }),
  )
  field.rotation.x = -Math.PI / 2
  field.position.z = zAt((FIELD_FROM + FIELD_TO) / 2)
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshLambertMaterial({ color: 0x0c3a22 }))
  apron.rotation.x = -Math.PI / 2
  apron.position.y = -0.08
  scene.add(field, apron, new THREE.HemisphereLight(0xcfe6f5, 0x1b4a36, 1.25))
  for (const [x, z, intensity] of [
    [-52, -34, 130],
    [52, -34, 130],
    [0, 60, 60],
  ]) {
    const light = new THREE.SpotLight(0xfff1d2, intensity, 260, 0.62, 0.8, 0.9)
    light.position.set(x, 50, z)
    light.target.position.set(x * -0.12, 0, 0)
    scene.add(light, light.target)
  }
  // The goalposts stand behind zero points. They are short enough to stay below the page title.
  const gold = new THREE.MeshLambertMaterial({ color: 0xffd21f, emissive: 0xe0a800 })
  for (const [x, y, length, radius, lying] of [
    [0, 2.6, 5.2, 0.32, 0],
    [0, 5.2, 13, 0.22, 1],
    [-6.5, 7.8, 5.2, 0.2, 0],
    [6.5, 7.8, 5.2, 0.2, 0],
  ]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 10), gold)
    post.position.set(x, y, zAt(-7))
    if (lying) post.rotation.z = Math.PI / 2
    scene.add(post)
  }
}

/** Two tiers of seats, with the crowd as points of light. */
function buildStands(scene: THREE.Scene, seats: number) {
  const palette = ['#f2e9d6', '#5fb0d9', '#c94a3a', '#e6b23c', '#6f8fa3', '#2f6f94', '#d8dde0'].map(
    (c) => new THREE.Color(c),
  )
  const positions = new Float32Array(seats * 3)
  const colors = new Float32Array(seats * 3)
  for (let i = 0; i < seats; i++) {
    const angle = Math.PI + Math.random() * Math.PI
    const back = Math.random()
    const tier = back > 0.52 ? 1 : 0
    const radius = 58 + back * 52 + tier * 6
    const row = Math.floor(back * 34) / 34
    const y = 3.6 + row * 13.5 + tier * 2.2 + Math.random() * 0.12
    positions.set([Math.cos(angle) * radius * 1.18, y, Math.sin(angle) * radius * 0.78 - 8], i * 3)
    const color = palette[Math.floor(Math.random() * palette.length)]
    const brightness = 0.1 + Math.random() ** 2 * 0.5
    colors.set([color.r * brightness, color.g * brightness, color.b * brightness], i * 3)
  }
  const crowd = new THREE.BufferGeometry()
  crowd.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  crowd.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  scene.add(new THREE.Points(crowd, new THREE.PointsMaterial({ size: 0.44, vertexColors: true, fog: false })))

  for (const [innerRadius, bottom, outerRadius, top, color] of [
    [57, 0, 57.5, 3.4, 0x0f2c3e],
    [58, 3.2, 85.5, 10.4, 0x071a26],
    [90, 10.6, 91, 12, 0x17394e],
    [91, 12.2, 117, 19.6, 0x06141f],
    [117, 19.4, 119, 20.2, 0x2c5c74],
  ]) {
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(outerRadius, innerRadius, top - bottom, 60, 1, true, Math.PI / 2, Math.PI),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, fog: false }),
    )
    wall.position.set(0, (bottom + top) / 2, -8)
    wall.scale.set(1.18, 1, 0.78)
    scene.add(wall)
  }
}

function buildFloodlights(scene: THREE.Scene) {
  const soft = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }
  const glow = paintTexture(256, 256, paintGlow)
  const beam = paintTexture(256, 256, paintBeam)
  const lamp = paintTexture(260, 120, paintLamp)
  for (const [x, y, z, size] of [
    [-62, 31, -56, 0.8],
    [62, 31, -56, 0.8],
    [-36, 33, -76, 0.7],
    [36, 33, -76, 0.7],
  ]) {
    const pole = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, y, 0.8),
      new THREE.MeshBasicMaterial({ color: 0x0a2331, fog: false }),
    )
    pole.position.set(x, y / 2, z)
    const lamps = new THREE.Mesh(
      new THREE.PlaneGeometry(13 * size, 6 * size),
      new THREE.MeshBasicMaterial({ fog: false, map: lamp }),
    )
    lamps.position.set(x, y, z + 1)
    lamps.lookAt(0, 6, 30)
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, ...soft }))
    halo.position.set(x, y, z + 3)
    halo.scale.setScalar(46 * size)
    const light = new THREE.Mesh(
      new THREE.PlaneGeometry(64 * size, 84),
      new THREE.MeshBasicMaterial({ map: beam, opacity: 0.2, ...soft }),
    )
    light.geometry.translate(0, -42, 0)
    light.position.set(x, y, z + 3)
    light.rotation.z = x * 0.0068
    scene.add(pole, lamps, halo, light)
  }
}

/** The best projection takes the middle and the rest fan out to alternating sides. */
function slotX(i: number, count: number, gap: number): number {
  if (count % 2 === 0) return (i - (count - 1) / 2) * gap
  return Math.ceil(i / 2) * (i % 2 ? -1 : 1) * gap
}

/**
 * Draw the stadium into `el`. `cardOf` finds the HTML card for a player, which is moved to stand on
 * the field. Throws when the browser has no WebGL.
 */
export function createStadium(el: HTMLElement, cardOf: (id: string) => HTMLElement | undefined): Stadium {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.12
  renderer.domElement.setAttribute('aria-hidden', 'true')
  el.prepend(renderer.domElement)

  const scene = new THREE.Scene()
  scene.fog = new THREE.FogExp2(0x0a2230, 0.0066)
  buildSky(scene)
  buildField(scene)
  buildStands(scene, window.innerWidth < 760 ? 9000 : 20000)
  buildFloodlights(scene)

  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 600)
  const eye = new THREE.Vector3(0, 12, 60)
  const look = new THREE.Vector3(0, 2, 0)
  const shadowTexture = paintTexture(128, 64, paintShadow)
  const laneTexture = paintTexture(64, 256, paintLane)
  const lanes = new Map<string, Lane>()
  const spot = new THREE.Vector3()
  const pointer = { x: 0, y: 0 }

  let mode: FieldMode = 'top'
  let highlighted: string | null = null
  let width = 0
  let height = 0
  let onScreen = true
  let lastFrame = 0
  let pending = 0

  function addLane(player: FieldPlayer, x: number, i: number): Lane {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: laneTexture, transparent: true, depthWrite: false, fog: false }),
    )
    mesh.rotation.x = -Math.PI / 2
    mesh.position.y = 0.03 + i * 0.004
    mesh.renderOrder = 1
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(6.4, 2.4),
      new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false }),
    )
    shadow.rotation.x = -Math.PI / 2
    shadow.position.y = 0.07
    shadow.renderOrder = 2
    scene.add(mesh, shadow)
    return {
      mesh,
      shadow,
      target: { x, z: 0, floor: 0, ceiling: 0 },
      x,
      z: zAt(player.floor) - 6,
      floor: player.floor,
      ceiling: player.floor,
      startsAt: performance.now() + i * 55,
    }
  }

  function removeLane(id: string, lane: Lane) {
    for (const mesh of [lane.mesh, lane.shadow]) {
      scene.remove(mesh)
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
    lanes.delete(id)
  }

  function setPlayers(players: FieldPlayer[], nextMode: FieldMode) {
    mode = nextMode
    const narrow = el.clientWidth < 760
    const roomy = el.clientWidth >= 1100
    const gap = mode === 'duel' ? (narrow ? 7.4 : 12) : narrow ? 7.3 : roomy ? 9.4 : 7.6
    const ids = new Set(players.map((p) => p.id))
    for (const [id, lane] of lanes) if (!ids.has(id)) removeLane(id, lane)
    players.forEach((player, i) => {
      const x = slotX(i, players.length, gap)
      const lane = lanes.get(player.id) ?? addLane(player, x, i)
      lanes.set(player.id, lane)
      lane.target = { x, z: zAt(player.projected), floor: player.floor, ceiling: player.ceiling }
      lane.mesh.material.color.set(player.color)
    })
    requestDraw()
  }

  /** The camera distance that keeps every player inside the frame. */
  function fitDistance(): number {
    const halfWidth = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect
    const needs = [...lanes.values()].map((l) => l.target.z + (Math.abs(l.target.x) + CARD_WORLD * 0.62) / halfWidth)
    return Math.max(mode === 'duel' ? 32 : 36, ...needs) + 1
  }

  /** Move `from` toward `to`, and note whether it still has a visible way to go. */
  let moving = false
  function ease(from: number, to: number, step: number): number {
    if (Math.abs(to - from) < 0.01) return to
    moving = true
    return from + (to - from) * step
  }

  function draw(now: number) {
    pending = 0
    const dt = Math.min(0.05, (now - lastFrame) / 1000 || 0.016)
    lastFrame = now
    moving = false
    const step = still ? 1 : 1 - Math.exp(-dt * 5)
    const cameraStep = still ? 1 : step * 0.6
    const narrow = camera.aspect < 1.05

    eye.x = ease(eye.x, pointer.x * 5, cameraStep)
    eye.y = ease(eye.y, (narrow ? 9.5 : 10.5) - pointer.y * 1.6, cameraStep)
    eye.z = ease(eye.z, fitDistance(), cameraStep)
    look.y = ease(look.y, narrow ? 6.5 : 7.4, cameraStep)
    look.z = ease(look.z, -12, cameraStep)
    camera.position.copy(eye)
    camera.lookAt(look)
    camera.updateMatrixWorld()

    // CSS pixels per world unit, one unit in front of the camera.
    const focal = height / (2 * Math.tan((camera.fov * Math.PI) / 360))
    for (const [id, lane] of lanes) {
      const card = cardOf(id)
      if (!still && now < lane.startsAt) {
        moving = true
        continue
      }
      lane.x = ease(lane.x, lane.target.x, step)
      lane.z = ease(lane.z, lane.target.z, step)
      lane.floor = ease(lane.floor, lane.target.floor, step)
      lane.ceiling = ease(lane.ceiling, lane.target.ceiling, step)
      const near = zAt(lane.ceiling)
      const far = zAt(lane.floor)
      lane.mesh.position.x = lane.x
      lane.mesh.position.z = (near + far) / 2
      lane.mesh.scale.set(2.6, Math.max(0.1, near - far), 1)
      lane.mesh.material.opacity = highlighted === null ? 0.72 : highlighted === id ? 1 : 0.3
      lane.shadow.position.x = lane.x
      lane.shadow.position.z = lane.z

      if (!card) continue
      spot.set(lane.x, 0, lane.z)
      const scale = (focal / spot.distanceTo(eye)) * (CARD_WORLD / CARD_PX)
      spot.project(camera)
      const left = ((spot.x + 1) / 2) * width
      const top = ((1 - spot.y) / 2) * height
      card.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px) translate(-50%, -100%) scale(${scale.toFixed(4)})`
      card.style.zIndex = String(Math.round(100 + lane.z))
      card.style.opacity = '1'
    }
    renderer.render(scene, camera)
    // Once everyone is in place the picture is still, so stop drawing until something changes.
    if (moving) requestDraw()
  }

  function requestDraw() {
    if (!pending && onScreen) pending = requestAnimationFrame(draw)
  }

  function onPointerMove(e: PointerEvent) {
    if (e.pointerType === 'touch') return
    const box = el.getBoundingClientRect()
    pointer.x = ((e.clientX - box.left) / box.width) * 2 - 1
    pointer.y = 1 - ((e.clientY - box.top) / box.height) * 2
    requestDraw()
  }

  function onPointerLeave() {
    pointer.x = 0
    pointer.y = 0
    requestDraw()
  }

  if (!still) {
    el.addEventListener('pointermove', onPointerMove)
    el.addEventListener('pointerleave', onPointerLeave)
  }
  const resized = new ResizeObserver(() => {
    width = el.clientWidth
    height = el.clientHeight
    if (!width || !height) return
    renderer.setSize(width, height)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    // Resizing clears the canvas, so draw again before the browser paints.
    cancelAnimationFrame(pending)
    draw(performance.now())
  })
  resized.observe(el)
  const seen = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting
    requestDraw()
  })
  seen.observe(el)

  return {
    setPlayers,
    highlight(id) {
      highlighted = id
      requestDraw()
    },
    destroy() {
      onScreen = false
      cancelAnimationFrame(pending)
      resized.disconnect()
      seen.disconnect()
      el.removeEventListener('pointermove', onPointerMove)
      el.removeEventListener('pointerleave', onPointerLeave)
      scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh || object instanceof THREE.Points || object instanceof THREE.Sprite)) return
        object.geometry.dispose()
        const material = object.material as THREE.Material & { map?: THREE.Texture | null }
        material.map?.dispose()
        material.dispose()
      })
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
