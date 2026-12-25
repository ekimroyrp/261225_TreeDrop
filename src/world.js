import * as T from 'three/webgpu'
import { at, RADIUS, clamp, lerp, rampHeight, rampPitch, smoothstep, shortcut } from './course.js'
import { INTRO, DROP_HEIGHT, JUMP_HEIGHT } from './race.js'
import { createBauble, createEnvironment } from './bauble.js'
import { createRoom } from './room.js'
import { createTree } from './tree.js'
import { createTrack } from './track.js'
import { createGingerbread } from './gingerbread.js'
import { moonlight } from './moonbeams.js'
import { createAtmosphere } from './atmosphere.js'

const V = T.Vector3,
  Y = new V(0, 1, 0)
const portrait = () => innerWidth < innerHeight * 0.89

function softShadow() {
  const image = document.createElement('canvas')
  image.width = image.height = 128
  const ctx = image.getContext('2d')
  const fill = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  fill.addColorStop(0, 'rgba(20,4,0,.97)')
  fill.addColorStop(0.38, 'rgba(39,10,0,.72)')
  fill.addColorStop(1, 'rgba(48,9,0,0)')
  ctx.fillStyle = fill
  ctx.fillRect(0, 0, 128, 128)
  return new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(image),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      side: T.DoubleSide,
    })
  )
}

export async function createWorld(canvas, course) {
  const loadingMark = new T.ImageLoader().loadAsync('/ornament-mark.jpg')
  const forceWebGL = new URLSearchParams(location.search).get('backend') === 'webgl'
  // The lens pipeline multisamples the scene. The final full-screen quad
  // doesn't need a second multisampled color and depth buffer.
  const makeRenderer = (forceWebGL) => new T.WebGPURenderer({ canvas, alpha: false, forceWebGL })
  let renderer = makeRenderer(forceWebGL)
  try {
    await renderer.init()
  } catch (err) {
    if (forceWebGL) throw err
    renderer = makeRenderer(true)
    await renderer.init()
  }
  const backend = renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2'
  canvas.dataset.backend = backend
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.94
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(52, 1, 0.2, 570)
  scene.background = new T.Color(0x14292c)
  scene.environment = createEnvironment()
  scene.environmentIntensity = 0.85
  const atmosphere = createAtmosphere(renderer, scene, camera)
  const ambient = new T.HemisphereLight(0xe3ebff, 0xcf9271, 1)
  const warm = new T.DirectionalLight(0xffdfaf, 1.2)
  warm.position.set(23, 62, -15)
  const moon = moonlight(scene)
  scene.add(ambient, warm)
  // During a fall, cut away foreground scenery instead of changing the
  // ornament's trajectory to keep it visible outside the tree.
  const cutaway = new T.Plane(Y.clone(), 1000)
  const scenery = new T.ClippingGroup()
  scenery.clippingPlanes = [cutaway]
  scene.add(scenery)
  const tree = createTree(scenery, course)
  const mark = await loadingMark
  const room = createRoom(scene, mark)
  const track = createTrack(scenery, course)
  const cookies = createGingerbread(scenery, course)
  const bauble = createBauble(scene, mark)
  const { ball } = bauble
  const shadow = softShadow()
  const contact = softShadow()
  const string = new T.Mesh(
    new T.CylinderGeometry(0.009, 0.009, 1, 8),
    new T.MeshStandardMaterial({ color: 0xffc462, metalness: 0.7, roughness: 0.21 })
  )
  scene.add(shadow, contact, string)
  const lightPool = Array.from({ length: 4 }, () => new T.PointLight(0xffb454, 4, 6, 1.8))
  const key = new T.PointLight(0xffebcc, 3.5, 7, 1.8)
  scene.add(...lightPool, key)
  const bulbs = [...tree.bulbs, ...track.lights]
  const nearest = []
  const onTrack = new T.Matrix4()
  const basis = new T.Quaternion()
  const fitUp = new T.Quaternion().setFromAxisAngle(new V(1, 0, 0), -Math.PI / 2)

  let quality = innerWidth < 900 ? 1 : 2
  function resize() {
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    // Supersample fine needles and distant lights on standard-DPI screens.
    // Lower tiers keep a bounded pixel cost on slower hardware.
    const max = [920000, 2073600, 3840000][quality]
    const target = quality === 2
      ? clamp(devicePixelRatio, 1.35, 2)
      : Math.min(devicePixelRatio, quality === 1 ? 1.5 : 1)
    const ratio = Math.min(target, Math.sqrt(max / (innerWidth * innerHeight)))
    renderer.setPixelRatio(ratio)
    renderer.setSize(innerWidth, innerHeight, false)
    canvas.dataset.quality = quality
  }
  resize()
  let frameTime = 16.7,
    count = 0
  function adapt(ms) {
    if (ms > 110 || ms < 2) return
    frameTime += (ms - frameTime) * 0.045
    if (++count < 115) return
    count = 0
    const q = quality
    if (frameTime > 20 && quality > 0) quality--
    else if (frameTime < 16.95 && quality < 2) quality++
    if (q !== quality) resize()
  }

  function lights(p, f, t, distance) {
    let shade = 0
    for (const { d, end } of course.tunnels) {
      if (distance < d - 4 || distance > end + 4) continue
      shade = smoothstep(Math.min(distance - d, end - distance), -4, 5)
    }
    warm.intensity = 1.2 - 0.88 * shade
    ambient.intensity = 1 - 0.45 * shade
    moon.update(camera, t, quality, shade)
    nearest.length = 0
    for (const b of bulbs) {
      const d = b.distanceToSquared(p)
      if (d < 80) nearest.push({ b, d })
    }
    nearest.sort((a, b) => a.d - b.d)
    // Fade the last lamp before it leaves the light pool. Attach the
    // twinkle to the bulb so a change in distance order can't flash a rail.
    const cutoff = nearest[lightPool.length]?.d ?? 80
    for (const [i, light] of lightPool.entries()) {
      const near = nearest[i]
      if (!near) {
        light.intensity = 0
        continue
      }
      light.position.copy(near.b)
      const fade = (1 - smoothstep(near.d, 5, 52)) * smoothstep(cutoff - near.d, 0, 2)
      light.intensity = 3.4 * fade * (0.95 + 0.05 * Math.sin(t * 3 + near.b.x + near.b.z))
    }
    key.position
      .copy(p)
      .addScaledVector(f.up, 1.95)
      .addScaledVector(f.right, -1.45)
      .addScaledVector(f.forward, -1.3)
  }
  let shattered = false
  let activeFall = null
  function render(race, time) {
    const { phase, age, height, x, d, speed } = race
    const f = race.frame
    basis.setFromRotationMatrix(onTrack.makeBasis(f.right, f.up, f.forward.clone().negate()))
    const start = phase === 'intro' || phase === 'return'
    const dropping = phase === 'drop'
    const falling = phase === 'fall' || phase === 'break'
    const ending = phase === 'finish' || phase === 'won'
    const p = start || dropping ? at(f, x, RADIUS).addScaledVector(Y, height) : race.positionOn(f)
    let up = f.up.clone()
    let fov = (portrait() ? 69 : 56) + clamp((speed - 7) * 0.75, 0, 7)
    // Let the ornament lift visibly before the chase camera follows it up.
    const chaseHeight = phase === 'race' || falling ? height * lerp(0.35, 1, height / JUMP_HEIGHT) : height
    let cam = at(f, x * 0.74, 2.25 + chaseHeight * 0.54, -3.76)
    let look = at(f, x * 0.91, 1.05 + chaseHeight * 0.65, 1.8)
    if (!f.loop && !race.branch) {
      const ahead = course.sample(d + 5)
      if (!ahead.loop) look.lerp(at(ahead, x * 0.84, 0.9 + chaseHeight * 0.55), portrait() ? 0.35 : 0.17)
    }
    if (race.branch) {
      const next = shortcut(course, race.branch, d + 2.5)
      look = at(next, x * 0.84, 1 + chaseHeight * 0.65)
    }
    if (race.hit > 0) cam.addScaledVector(f.right, race.hit * 0.2 * Math.sin(race.hit * 58))
    ball.visible = phase !== 'break'
    if (shattered && phase !== 'break') {
      bauble.reset()
      shattered = false
    }
    ball.rotation.set(-race.roll, 0, -race.lean)
    ball.quaternion.premultiply(basis)
    string.visible = start
    if (start || dropping) {
      const swing = start ? Math.sin(age * 3) * 0.032 * (1 - smoothstep(age, INTRO - 0.5, INTRO)) : 0
      p.x += swing
      const q = new T.Quaternion().setFromAxisAngle(Y, Math.atan2(-f.forward.x, -f.forward.z) + 0.36)
      ball.quaternion.copy(q).slerp(basis, 1 - height / DROP_HEIGHT)
      string.position.copy(p).addScaledVector(Y, 3.065)
      string.scale.y = 5
      if (phase === 'intro') {
        const t = age / INTRO
        // Ease distance exponentially so the last few metres don't rush
        // past the starting gates and whip the view around the ornament.
        const zoom = Math.expm1(-3.2 * smoothstep(t, 0.135, 0.68)) / Math.expm1(-3.2)
        const lock = smoothstep(t, 0.705, 0.99)
        const away = new V(85, 57, 164).multiplyScalar(portrait() ? 1.29 : 1)
        away.x -= Math.sin(t * 4) * 9
        const close = p.clone().addScaledVector(f.forward, -1.64).addScaledVector(f.right, 0.78)
        close.y = p.y + 0.26
        cam = away.lerp(close, zoom).lerp(cam, lock)
        cam.y += 15 * Math.sin(Math.PI * zoom)
        look = new V(0, 53, 0).lerp(p, zoom).lerp(look, lock)
        up = Y.clone().lerp(up, lock)
        fov = lerp(lerp(portrait() ? 47 : 42, portrait() ? 61 : 43, zoom), fov, lock)
      }
      // On narrow phones, keep the hanging ball in shot as we line up
      // with the first bend, then restore the normal lead during the drop.
      const narrow = 1 - smoothstep(camera.aspect, 0.44, 0.88)
      const follow = phase === 'intro' ? smoothstep(age / INTRO, 0.705, 0.88) : 1
      look.lerp(p, 0.64 * narrow * follow * (height / DROP_HEIGHT))
    }
    cutaway.constant = 1000
    const tumble = falling ? race.tumble : null
    if (tumble !== activeFall) {
      activeFall = tumble
      room.frameImpact(tumble && race.tumbleAt(tumble.flight))
    }
    if (falling) {
      const b = race.tumble,
        t = phase === 'break' ? b.flight : age
      const a = t / b.flight
      p.copy(race.tumbleAt(t))
      // Keep the chase offset attached to the moving ball. Swing around
      // its side while pulling out, then close in on the impact.
      const ease = smoothstep(t, 0, Math.min(0.4, b.flight * 0.55))
      const pull = Math.sin(a * Math.PI) ** 2
      const side = f.right.dot(b.p) < 0 ? -1 : 1
      cam.sub(b.p)
      const lift = lerp(cam.y, 2.6 + pull * 3, ease)
      cam.setY(0).applyAxisAngle(Y, side * smoothstep(a, 0, 0.65) * 1.1)
      cam.setLength(lerp(cam.length(), 4.8 + pull * 6, ease)).setY(lift).add(p)
      look.sub(b.p).multiplyScalar(1 - ease).add(p)
      up.lerp(Y, ease)
      fov = lerp(fov, 51, ease)
      ball.rotateX(-t * 14)
      ball.rotateZ(t * 5)
      if (phase === 'break') {
        if (!shattered) {
          bauble.shatter(p, b.velocity)
          shattered = true
        }
        bauble.updateShards(age)
        cam.lerp(p, Math.min(age, 0.8) * 0.18)
      }
      const direction = cutaway.normal.subVectors(p, cam).normalize()
      const reveal = smoothstep(t, 0, Math.min(0.24, b.flight * 0.4))
      cutaway.constant = -direction.dot(cam) - reveal * (cam.distanceTo(p) + 0.8)
    }
    if (ending) {
      const t = phase === 'finish' ? age / 0.72 : 1
      const lift = 0.72 * Math.sin(Math.PI * t)
      p.lerp(track.target.clone().addScaledVector(Y, RADIUS), t)
      p.y += lift * 2.6
      if (phase === 'won') p.y += 0.2 * Math.abs(Math.sin(age * 11)) * Math.exp(-age * 4)
      ball.rotateX(-t * 11)
      const pull = phase === 'won' ? smoothstep(age, 0.2, 3.4) : 0
      const far = p.clone().setY(0).normalize().multiplyScalar(166)
      far.y = 59
      cam.lerp(track.target.clone().addScaledVector(Y, 4.6).addScaledVector(f.forward, -6), t).lerp(far, pull)
      look.lerp(p, t).lerp(new V(0, 51, 0), pull)
      up.lerp(Y, t)
    }
    ball.position.copy(p)
    const onBypass = race.branch && (d < race.branch.deckStart || d > race.branch.deckEnd)
    const shadowOnTrack = !race.gap && !falling && !ending && !onBypass && Math.abs(x) <= f.width / 2
    const ramp = race.ramp
    const surface = ramp ? rampHeight(ramp, d, x) : 0
    const clearance = Math.max(0, height - surface)
    for (const layer of [shadow, contact]) {
      const small = layer === contact
      layer.visible = (shadowOnTrack || phase === 'won' || phase === 'break') && (!small || quality > 0)
      if (!layer.visible) continue
      layer.position.copy(at(f, x, surface + 0.027))
      layer.quaternion.copy(basis).multiply(fitUp)
      if (surface > 0) layer.rotateX(rampPitch(ramp, d, surface))
      const w = (small ? 0.93 : 1.78) + clearance * 0.36
      layer.scale.set(w, w * 1.16, 1)
      layer.material.opacity = (small ? 0.86 : 0.69) / (1 + clearance * (small ? 8 : 0.9))
      if (phase === 'won' || phase === 'break') {
        layer.position.copy(p)
        layer.position.y = phase === 'won' ? track.target.y + 0.008 : 0.055
        layer.quaternion.copy(fitUp)
        if (phase === 'break') {
          layer.scale.setScalar(2 + age * 6)
          layer.material.opacity = 0.26 / (1 + age)
        }
      }
    }
    camera.position.copy(cam)
    camera.up.copy(up)
    camera.lookAt(look)
    camera.fov = fov
    camera.updateProjectionMatrix()
    lights(p, f, time, d)
    tree.update(camera, time, quality)
    room.update(camera, time, quality)
    track.update(camera, race)
    cookies.update(race)
    atmosphere.render(p)
  }

  function dispose() {
    atmosphere.dispose()
    tree.dispose()
    room.dispose()
    cookies.dispose()
    bauble.dispose()
    const resources = new Set([scene.environment, moon.map])
    scene.traverse((o) => {
      if (o.isInstancedMesh) o.dispose()
      if (o.geometry) resources.add(o.geometry)
      if (o.material) resources.add(o.material)
      if (o.material?.map) resources.add(o.material.map)
    })
    resources.forEach((r) => r.dispose())
    renderer.dispose()
  }
  return { render, adapt, resize, dispose, backend }
}
