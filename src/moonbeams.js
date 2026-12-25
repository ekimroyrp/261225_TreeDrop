import * as T from 'three/webgpu'
import {
  float, materialOpacity, normalView, positionView, positionViewDirection, positionWorld, smoothstep,
} from 'three/tsl'

const V = T.Vector3
const windowCenter = new V(-105, 68, 16)
const ray = new V(1, -0.35, -0.26)
const strength = [
  [0.06, 0.23, 0.14, 0.07],
  [0.14, 0.45, 0.5, 0.12],
  [0.32, 0.84, 0.73, 0.3],
  [0.18, 0.74, 1, 0.21],
]

function texture(size, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  paint(canvas.getContext('2d'))
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}

// Project the same four-by-four sash that frames the view outside. A distant
// source keeps the rays almost parallel across the width of the room.
function projector() {
  const light = new T.SpotLight(0x94caff, 6, 0, Math.atan(70 / (720 * ray.length())), 0.1, 0)
  light.position.copy(windowCenter).addScaledVector(ray, -720)
  light.target.position.copy(windowCenter)
  light.map = texture(512, (ctx) => {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, 512, 512)
    ctx.filter = 'blur(4px)'
    ctx.translate(256, 256)
    ctx.transform(3.54, -0.29, 0, 3.46, 0, 0)
    ctx.fillStyle = '#fff'
    for (let x = -2; x < 2; x++)
      for (let y = -2; y < 2; y++) ctx.fillRect(22.5 * x + 1, 21 * y + 1, 20.5, 19)
  })
  return light
}

function scatter(map) {
  return new T.MeshBasicNodeMaterial({
    map, transparent: true, blending: T.AdditiveBlending, toneMapped: false,
    depthWrite: false, fog: false, side: T.DoubleSide, forceSinglePass: true,
  })
}

// A few soft slices along each shaft give it volume as the camera circles
// the tree. Finer streaks diffuse with distance from the window.
function shafts() {
  const map = texture(256, (ctx) => {
    for (let y = 0; y < 256; y++) {
      const v = (y + 0.5) / 256
      const edge = Math.sin(v * Math.PI) ** 1.5
      const streak = 0.57 + 0.23 * Math.sin(19 * v) + 0.12 * Math.sin(39 * v) + 0.08 * Math.sin(87 * v)
      const gradient = ctx.createLinearGradient(0, 0, 256, 0)
      for (const [t, value] of [[0, 0], [0.035, 1], [0.28, 0.68], [0.57, 0.29], [1, 0]]) {
        const density = edge * value * T.MathUtils.lerp(streak, 0.57, t)
        gradient.addColorStop(t, 'rgba(150,207,255,' + density + ')')
      }
      ctx.fillStyle = gradient
      ctx.fillRect(0, y, 256, 1)
    }
  })
  const material = scatter(map)
  // Fade scattered light at the eye and inside the dense canopy. This also
  // lets the camera pass through the shafts without seeing a slice edge.
  const canopy = float(108).sub(positionWorld.y).mul(0.415)
  material.opacityNode = materialOpacity
    .mul(smoothstep(6, 32, positionView.length()))
    .mul(smoothstep(0.015, 0.24, normalView.dot(positionViewDirection).abs()))
    .mul(smoothstep(-1, 9, positionWorld.xz.length().sub(canopy)))
  const mesh = new T.InstancedMesh(new T.PlaneGeometry(), material, 4 * 4 * 6)
  const m = new T.Matrix4()
  let i = 0
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const pane = windowCenter.clone().add(new V(0, (row - 1.5) * 21, (col - 1.5) * 22.5))
      for (const axis of [new V(0, 1, 0), new V(0, 0, 1)]) {
        const across = new V(0, axis.z, axis.y)
        for (const k of [-1, 0, 1]) {
          const length = 128 + row * 11 + col * 4
          const center = pane.clone().addScaledVector(across, k * 6.6).addScaledVector(ray, length / 2)
          m.makeBasis(ray.clone().multiplyScalar(length), axis.clone().multiplyScalar(23), across)
          mesh.setMatrixAt(i, m.setPosition(center))
          const light = strength[row][col] * (k ? 0.65 : 1)
          mesh.setColorAt(i++, new T.Color(light, light, light))
        }
      }
    }
  }
  return mesh
}

function dust(scene) {
  const map = texture(64, (ctx) => {
    const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    glow.addColorStop(0, '#ffffff')
    glow.addColorStop(0.17, '#e8f7ffee')
    glow.addColorStop(0.42, '#c7e3ff55')
    glow.addColorStop(1, '#b4ceff00')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, 64, 64)
  })
  const mesh = new T.InstancedMesh(new T.PlaneGeometry(), scatter(map), 920)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.boundingSphere = new T.Sphere(new V(-31, 52, 0), 136)
  const grains = Array.from({ length: mesh.count }, (_, i) => {
    const col = 1 + Math.floor(Math.random() * 2)
    const row = 1 + Math.floor(Math.random() * 3)
    const x = 3 + 144 * Math.random()
    const p = windowCenter.clone().addScaledVector(ray, x)
    p.y += (row - 2 + Math.random()) * 21
    p.z += (col - 2 + Math.random()) * 22.5
    const glow = strength[row][col] * (1.13 - x / 210)
    mesh.setColorAt(i, new T.Color(glow, glow, glow))
    return { p, size: 0.1 + Math.random() ** 3 * 0.47, speed: 0.26 + 0.33 * Math.random() }
  })
  scene.add(mesh)
  const m = new T.Matrix4(), scale = new V(), pos = new V()
  return (camera, time, quality) => {
    mesh.count = [320, 600, grains.length][quality]
    for (let i = 0; i < mesh.count; i++) {
      const { p, size, speed } = grains[i]
      const t = i + time * speed
      pos.set(p.x + Math.sin(t), p.y + Math.sin(t * 0.77) * 2.6, p.z + Math.cos(t * 0.64) * 1.3)
      const distance = camera.position.distanceTo(pos)
      const s = size * (0.71 + 0.29 * Math.sin(t * 3)) * T.MathUtils.smoothstep(distance, 2, 19)
        * T.MathUtils.clamp(distance / 64, 0.6, 2.8)
      mesh.setMatrixAt(i, m.compose(pos, camera.quaternion, scale.setScalar(s)))
    }
    mesh.instanceMatrix.needsUpdate = true
  }
}

export function moonlight(scene) {
  const light = projector()
  const beams = shafts()
  const drift = dust(scene)
  scene.add(light, light.target, beams)
  return {
    map: light.map,
    update(camera, time, quality, shade) {
      const ambient = 1 + 0.07 * Math.sin(time * 0.35)
      light.intensity = 6 * ambient * (1 - shade)
      beams.material.opacity = 0.195 * ambient
      beams.visible = camera.position.x > windowCenter.x
      drift(camera, time, quality)
    },
  }
}
