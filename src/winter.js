import * as T from 'three/webgpu'
import { createSky, mountains } from './sky.js'

const tau = Math.PI * 2

function texture(w, h, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  paint(canvas.getContext('2d'))
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}

// Model a snowy ridge on each drooping bough, with dark evergreen just
// showing at its edge. All the trees share this mesh in a single draw.
function forest(random) {
  const pos = [], colors = [], indices = []
  const color = new T.Color()
  for (let i = 0; i < 22; i++) {
    const t = i / 22
    const radius = 0.18 * (1 - t) ** 0.83
    const phase = random() * tau
    for (let j = 0; j < 10; j++) {
      const a = phase + (j + random() * 0.45) * tau / 10
      const s = Math.sin(a), c = Math.cos(a)
      const size = radius * (0.58 + 0.68 * random())
      const y = 0.21 + 0.8 * t + random() * 0.036
      const droop = size * (0.19 + random() * 0.5) + 0.012
      const value = (0.52 + random() * 0.42) * (0.78 + 0.22 * c)
      const k = pos.length / 3
      const point = (r, h, w, tint) => {
        pos.push(r * size * s + w * radius * c, y + h, r * size * c - w * radius * s)
        color.set(tint).multiplyScalar(value)
        colors.push(color.r, color.g, color.b)
      }
      point(0, 0.028, 0, 0x314e75)
      point(0.66, 0.006 - droop * 0.36, 0, 0x89b3dc)
      point(0.97, 0.01 - droop * 0.83, 0, 0xd6ebff)
      point(1.05, -droop, 0, 0x416b86)
      point(1.09, -droop - 0.012, 0, 0x0a2d33)
      for (const side of [-1, 1]) {
        const b = pos.length / 3
        point(0.53, -droop * 0.55, side * 0.32, 0x1b4557)
        point(0.8, -droop * (0.72 + 0.26 * random()), side * 0.16, 0x6e9ac9)
        point(0.87, -droop - 0.008, side * 0.19, 0x061e2a)
        indices.push(k, b, k + 1, k + 1, b, b + 1, k + 1, b + 1, k + 2,
          k + 2, b + 1, k + 3, k + 3, b + 1, b + 2, k + 3, b + 2, k + 4, k, b + 2, k + 4)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  return geo
}

function snowfall(wall, random, map) {
  const snow = new T.InstancedMesh(new T.PlaneGeometry(), new T.MeshBasicMaterial({
    map, transparent: true, depthWrite: false, toneMapped: false, fog: false,
  }), 1250)
  snow.renderOrder = 3
  snow.instanceMatrix.setUsage(T.DynamicDrawUsage)
  snow.boundingSphere = new T.Sphere(new T.Vector3(-16, 64, -16), 122)
  wall.add(snow)
  const flakes = Array.from({ length: snow.count }, () => ({
    x: random() * 166, y: random() * 136, z: -1 - random() * 29,
    speed: 2.5 + random() * 5.8, size: 0.18 + random() ** 3 * 0.86,
  }))
  const matrix = new T.Matrix4()
  return (time, quality) => {
    snow.count = quality === 0 ? 530 : flakes.length
    for (let i = 0; i < snow.count; i++) {
      const { x, y, z, speed, size } = flakes[i]
      const phase = 0.17 * y + time * (0.62 + 0.04 * speed)
      matrix.makeScale(size, size * 1.13, 1)
      matrix.setPosition((x + time * 1.72) % 166 - 99 + 1.32 * Math.sin(phase),
        133 - (y + time * speed) % 136, z + 0.7 * Math.sin(phase * 0.78))
      snow.setMatrixAt(i, matrix)
    }
    snow.instanceMatrix.needsUpdate = true
  }
}

export function winter(windows) {
  let seed = 2553
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const sky = createSky(windows[0].parent, random)
  const trees = forest(random)
  const snow = texture(32, 32, (ctx) => {
    const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 16)
    g.addColorStop(0, '#ffffff')
    g.addColorStop(0.37, '#e4f5ffe1')
    g.addColorStop(1, '#d4eeff00')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 32, 32)
  })
  const animate = windows.map((wall) => {
    const outside = new T.Group()
    wall.add(outside)
    const bounds = new T.Box3().setFromCenterAndSize(
      new T.Vector3(-16, 68, 0).applyQuaternion(wall.quaternion).add(wall.position),
      new T.Vector3(1, 84, 90)
    )
    mountains(outside, random)
    const forest = new T.InstancedMesh(trees, new T.MeshBasicMaterial({
      vertexColors: true, fog: false, side: T.DoubleSide, toneMapped: false,
    }), 48)
    for (let j = 0; j < forest.count; j++) {
      const size = 38 + random() * 34
      const x = -120 + 208 * (((j * 5) % forest.count) / forest.count)
      const z = -19 - random() * 25
      const m = new T.Matrix4().makeRotationY(random() * tau)
      m.scale(new T.Vector3(size, size, size))
      m.setPosition(x, -5 + Math.min(13, Math.abs(x + 16) * 0.3), z)
      forest.setMatrixAt(j, m)
      forest.setColorAt(j, new T.Color(0xe2f4ff).multiplyScalar(0.55 + random() * 0.65))
    }
    outside.add(forest)
    const fall = snowfall(outside, random, snow)
    return (frustum, time, quality) => {
      outside.visible = wall.visible && frustum.intersectsBox(bounds)
      if (!outside.visible) return false
      forest.count = quality === 0 ? 20 : 48
      fall(time, quality)
      return true
    }
  })
  const frustum = new T.Frustum()
  const projection = new T.Matrix4()
  return (camera, time, quality) => {
    camera.updateMatrixWorld()
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(projection, camera.coordinateSystem)
    let visible = false
    for (const update of animate) if (update(frustum, time, quality)) visible = true
    sky(camera, time, visible)
  }
}
