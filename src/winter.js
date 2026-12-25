import * as T from 'three/webgpu'

const tau = Math.PI * 2
const { lerp, smoothstep } = T.MathUtils

// A single periodic noise tile supplies two independently drifting cloud banks.
function cloudMap(random) {
  const w = 512, h = 256
  const noise = new Float32Array(w * h)
  const fade = (t) => t * t * (3 - 2 * t)
  for (let n = 8; n <= 256; n *= 2) {
    const grid = Float32Array.from({ length: n * n }, () => random() - 0.5)
    const sample = (x, y) => grid[(x % n) + n * (y % n)]
    for (let y = 0; y < h; y++) {
      const v = (y * n) / h, j = Math.floor(v)
      for (let x = 0; x < w; x++) {
        const u = (x * n) / w, i = Math.floor(u)
        const a = lerp(sample(i, j), sample(i + 1, j), fade(u - i))
        const b = lerp(sample(i, j + 1), sample(i + 1, j + 1), fade(u - i))
        noise[x + w * y] += lerp(a, b, fade(v - j)) * (8 / n) ** 0.64
      }
    }
  }
  const pixels = new Uint8Array(w * h * 4)
  for (let i = 0; i < noise.length; i++) {
    const t = smoothstep(noise[i], -0.24, 0.54)
    const rim = smoothstep(noise[i] - (noise[i - w * 3] ?? noise[i]), -0.08, 0.28)
    const shade = (1 - t) * 46 + rim * 63
    pixels[4 * i] = 39 + shade
    pixels[4 * i + 1] = 69 + shade
    pixels[4 * i + 2] = 112 + shade
    pixels[4 * i + 3] = 182 * t
  }
  const map = new T.DataTexture(pixels, w, h)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.colorSpace = T.SRGBColorSpace
  map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

function texture(w, h, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  paint(canvas.getContext('2d'))
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}

function skyMap(random, moon) {
  return texture(1536, 896, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 896)
    for (const [h, color] of [[0, '#03091f'], [0.32, '#0c2457'], [0.52, '#487fb1'],
      [0.62, '#a1cbef'], [0.7, '#44618b'], [1, '#0b1c3f']]) sky.addColorStop(h, color)
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, 1536, 896)
    for (let i = 0; i < 1600; ++i) {
      const size = 0.5 + random() ** 5 * 2
      ctx.fillStyle = 'rgba(206,233,255,' + random() + ')'
      ctx.fillRect(random() * 1536, random() * 540, size, size)
    }
    if (moon) {
      ctx.save()
      ctx.translate(894, 263)
      const glow = ctx.createRadialGradient(0, 0, 21, 0, 0, 280)
      for (const [r, color] of [[0,'#c1eeffff'],[0.065,'#86cfffac'],[0.32,'#70baff4a'],[1,'#68aaff00']])
        glow.addColorStop(r, color)
      ctx.fillStyle = glow
      ctx.fillRect(-280, -280, 560, 560)
      ctx.beginPath()
      ctx.arc(0, 0, 27, 0, tau)
      ctx.clip()
      ctx.fillStyle = '#effcff'
      ctx.fillRect(-30, -30, 60, 60)
      for (let i = 0; i < 220; i++) {
        ctx.beginPath()
        ctx.arc(random() * 54 - 27, random() * 54 - 27, random() ** 3 * 7, 0, tau)
        ctx.fillStyle = i % 2 ? '#89adcb29' : '#ffffff60'
        ctx.fill()
      }
      ctx.restore()
    }
    for (let j = 0; j < 4; j++) {
      let y = 510 + j * 36
      ctx.fillStyle = ['#87aace','#678fb6','#3b6994','#285083'][j]
      ctx.beginPath()
      ctx.moveTo(0, 896)
      for (let x = 0; x <= 1536; x += 3) {
        y = lerp(y, 510 + 36 * j, 0.019) + (random() - 0.51) * 9
        ctx.lineTo(x, y + 26 * Math.sin(x * 0.014 + j * 3) + 9 * Math.sin(x * 0.05 + j))
      }
      ctx.lineTo(1536, 896)
      ctx.fill()
    }
  })
}

// Layered, irregular rings of snow-laden boughs. A shared mesh keeps all
// the distant trees in one draw while each has its own depth and silhouette.
function forest(random) {
  const pos = [], colors = [], indices = []
  const color = new T.Color()
  for (let i = 0; i < 23; i++) {
    const t = i / 23
    const y = 0.2 + 0.8 * t
    const radius = 0.175 * (1 - t) ** 0.83
    const phase = random() * tau
    for (let j = 0; j < 32; j++) {
      const a = phase + j * tau / 32
      const size = radius * (0.58 + 0.35 * (j % 2) + 0.32 * random())
      const droop = size * (0.27 + random() * 0.34)
      const k = pos.length / 3, next = j === 31 ? k - 93 : k + 3
      for (const [r, h, tint] of [[size, y - droop, 0x142e4f],
        [size, y - droop + 0.016 * random(), 0x8cb5e2], [0, y + 0.05, 0x294e79]]) {
        pos.push(r * Math.sin(a), h, r * Math.cos(a))
        color.set(tint).multiplyScalar(0.6 + 0.55 * random())
        colors.push(color.r, color.g, color.b)
      }
      indices.push(k, next, k + 2, k + 1, k + 2, next + 1, k, k + 1, next, next, next + 1, k + 1)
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

function plane(parent, width, height, x, y, z, options) {
  const mesh = new T.Mesh(new T.PlaneGeometry(width, height),
    new T.MeshBasicMaterial({ toneMapped: false, fog: false, ...options }))
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

// Light shafts share a direction with the projected moonlight. Their long
// edges fade to zero so a side view never reveals a hard plane boundary.
function shafts(wall) {
  const veil = texture(256, 256, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 256)
    g.addColorStop(0, '#95d3ff00')
    g.addColorStop(0.07, '#95d3ff48')
    g.addColorStop(0.3, '#87bcfc2c')
    g.addColorStop(1, '#80aaff00')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 256, 256)
    ctx.globalCompositeOperation = 'destination-in'
    const edge = ctx.createLinearGradient(0, 0, 256, 0)
    for (let i = 0; i <= 8; i++)
      edge.addColorStop(i / 8, i % 2 ? '#ffffff' : i === 0 || i === 8 ? '#ffffff00' : '#ffffff22')
    ctx.fillStyle = edge
    ctx.fillRect(0, 0, 256, 256)
  })
  const beams = new T.InstancedMesh(new T.PlaneGeometry(84, 115), new T.MeshBasicMaterial({
    transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false, map: veil,
    side: T.DoubleSide, forceSinglePass: true, opacity: 0.34, toneMapped: false,
  }), 4)
  for (let i = 0; i < 4; i++) {
    const matrix = new T.Matrix4().makeRotationX(-1.03)
    matrix.elements[4] = -0.19
    matrix.setPosition(-5, 18 + i * 17, 50)
    beams.setMatrixAt(i, matrix)
  }
  wall.add(beams)
}

// Project the window grid onto the room, track and rolling glass using one
// filtered light mask, without a second render of the full Christmas tree.
export function moonlight() {
  const light = new T.SpotLight(0x94caff, 3.8, 0, 0.33, 0.2, 0)
  light.position.set(-270, 158, 47)
  light.target.position.set(-105, 68, 16)
  light.map = texture(512, 512, (ctx) => {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, 512, 512)
    ctx.filter = 'blur(4px)'
    ctx.fillStyle = '#fff'
    for (let x = 0; x < 4; x++)
      for (let y = 0; y < 4; y++)
        ctx.fillRect(88 + 85 * x, 115 + 72 * y, 77, 65)
  })
  return light
}

export function winter(windows) {
  let seed = 2553
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const clouds = cloudMap(random), trees = forest(random)
  const snow = texture(32, 32, (ctx) => {
    const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 16)
    g.addColorStop(0, '#ffffff')
    g.addColorStop(0.37, '#e4f5ffe1')
    g.addColorStop(1, '#d4eeff00')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 32, 32)
  })
  const animate = windows.map((wall, index) => {
    const outside = new T.Group()
    wall.add(outside)
    const bounds = new T.Box3().setFromCenterAndSize(
      new T.Vector3(-16, 68, 0).applyQuaternion(wall.quaternion).add(wall.position),
      new T.Vector3(1, 84, 90)
    )
    plane(outside, 384, 224, -16, 63, -60, { map: skyMap(random, !index) })
    const layers = [0, 1].map((i) => {
      const map = clouds.clone()
      map.repeat.set(1.75 + i * 0.63, 1.5 + i)
      const layer = plane(outside, 360, 206, -16, 65, -53 + 7 * i, {
        map, transparent: true, depthWrite: false, opacity: i ? 0.45 : 0.7,
      })
      layer.renderOrder = 1 + i
      return map
    })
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
    if (!index) shafts(wall)
    const fall = snowfall(outside, random, snow)
    return (frustum, time, quality) => {
      outside.visible = wall.visible && frustum.intersectsBox(bounds)
      if (!outside.visible) return
      forest.count = quality === 0 ? 20 : 48
      layers[0].offset.x = -time * 0.004
      layers[1].offset.x = 0.39 - time * 0.009
      fall(time, quality)
    }
  })
  const frustum = new T.Frustum()
  const projection = new T.Matrix4()
  return (camera, time, quality) => {
    camera.updateMatrixWorld()
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(projection, camera.coordinateSystem)
    for (const update of animate) update(frustum, time, quality)
  }
}
