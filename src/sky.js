import * as T from 'three/webgpu'

const tau = Math.PI * 2
const { lerp, smoothstep } = T.MathUtils

// A single periodic noise tile supplies two independently drifting cloud banks.
function noiseTile(random) {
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
  return { noise, w, h }
}

function cloudMap({ noise, w, h }) {
  const pixels = new Uint8Array(w * h * 4)
  for (let i = 0; i < noise.length; i++) {
    const t = smoothstep(noise[i], -0.06, 0.49)
    const rim = smoothstep(noise[i] - (noise[i - w * 3] ?? noise[i]), -0.08, 0.28)
    const shade = (1 - t) * 37 + rim * 98
    pixels[4 * i] = 13 + shade
    pixels[4 * i + 1] = 42 + shade
    pixels[4 * i + 2] = 89 + shade
    pixels[4 * i + 3] = 204 * t
  }
  const map = new T.DataTexture(pixels, w, h)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.colorSpace = T.SRGBColorSpace
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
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


function skyMesh(parent, geometry, options) {
  const material = new T.MeshBasicMaterial({ fog: false, toneMapped: false, ...options })
  const mesh = new T.Mesh(geometry, material)
  parent.add(mesh)
  return mesh
}

function stars(parent, random) {
  // Concentrate texture resolution at the horizon. The dome continues over
  // the poles so the camera can turn upside down inside the vertical loops.
  const geometry = new T.SphereGeometry(548, 72, 52)
  const uv = geometry.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setY(i, (2.15 - (1 - uv.getY(i)) * Math.PI) / 1.7)
  const map = texture(2048, 512, (ctx) => {
    const twilight = ctx.createLinearGradient(0, 0, 0, 512)
    for (const [v, color] of [
      [0, '#010416'], [0.32, '#030e29'], [0.49, '#091e4c'], [0.57, '#12346d'],
      [0.63, '#235383'], [0.67, '#6b9bc8'], [0.77, '#294d73'], [1, '#0b1b35'],
    ]) twilight.addColorStop(v, color)
    ctx.fillStyle = twilight
    ctx.fillRect(0, 0, 2048, 512)
    for (let i = 0; i < 3700; i++) {
      const x = random() * 2048, y = random() * 337
      const r = 0.23 + 0.62 * random() ** 4
      ctx.fillStyle = i % 8 ? '#dbedff' : '#ffe1a8'
      ctx.globalAlpha = Math.min(1, y * 0.02) * (0.36 + random() * 0.64)
      ctx.beginPath()
      ctx.arc(x, y, r, 0, tau)
      ctx.fill()
      if (r > 0.82) {
        const glow = ctx.createRadialGradient(x, y, 0, x, y, 4)
        glow.addColorStop(0, '#e6f7ffcc')
        glow.addColorStop(1, '#a9ccff00')
        ctx.fillStyle = glow
        ctx.fillRect(x - 4, y - 4, 8, 8)
      }
    }
  })
  map.wrapS = T.RepeatWrapping
  skyMesh(parent, geometry, { map, side: T.BackSide })
}

// Sample a cratered relief field for the visible hemisphere. The broad dark
// basalt basins and small impact rims share the same angled sunlight.
function moonMap({ noise, w }, random) {
  const n = 256
  const altitude = new Float32Array(n * n)
  for (let i = 0; i < 570; i++) {
    const cx = random() * n, cy = random() * n, r = 0.8 + 14 * random() ** 6
    for (let y = Math.max(0, Math.floor(cy - 1.3 * r)); y < Math.min(n, cy + 1.3 * r); y++) {
      for (let x = Math.max(0, Math.floor(cx - 1.3 * r)); x < Math.min(n, cx + 1.3 * r); x++) {
        const d = Math.hypot(cx - x, cy - y) / r
        altitude[x + y * n] += (Math.exp(-80 * (d - 0.87) ** 2) - 1.4 * Math.max(0, 1 - d)) * Math.sqrt(r)
      }
    }
  }
  const pixels = new Uint8ClampedArray(n * n * 4)
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x
      const basin = smoothstep(noise[x + w * y] + 0.25 * noise[x + n + w * y], -0.07, 0.28)
      const relief = altitude[i] - (altitude[i - n - 1] ?? 0)
      const albedo = 246 - 61 * basin + 9 * relief + 14 * random()
      pixels[i * 4] = albedo - 9
      pixels[i * 4 + 1] = albedo
      pixels[i * 4 + 2] = albedo + 11
      pixels[i * 4 + 3] = 255
    }
  }
  const map = new T.DataTexture(new Uint8Array(pixels.buffer), n, n)
  map.colorSpace = T.SRGBColorSpace
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

function lunarSystem(parent, noise, random) {
  const system = new T.Group()
  parent.add(system)
  const sphere = new T.SphereGeometry(12.2, 64, 48)
  const { normal, uv } = sphere.attributes
  const sun = new T.Vector3(0.54, 0.43, 0.84).normalize()
  const colors = []
  const n = new T.Vector3()
  for (let i = 0; i < normal.count; i++) {
    n.fromBufferAttribute(normal, i)
    uv.setXY(i, 0.5 + n.x * 0.5, 0.5 + n.y * 0.5)
    const direct = Math.max(0, n.dot(sun)) ** 0.58
    const scatter = 0.1 + 0.2 * (1 - Math.max(0, n.z)) ** 4
    colors.push(0.19 + direct, 0.21 + direct + scatter * 0.6, 0.32 + direct + scatter)
  }
  sphere.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  skyMesh(system, sphere, { map: moonMap(noise, random), vertexColors: true }).position.z = -482

  // Atmospheric scattering wraps a spherical cap behind the moon.
  const cap = new T.SphereGeometry(529, 64, 70, 0, tau, 0, 0.41)
  const tint = []
  for (let i = 0; i < cap.attributes.uv.count; i++) {
    const r = Math.max(0, (1 - cap.attributes.uv.getY(i)) * 0.41 - 0.025)
    const glow = 0.34 * Math.exp(-r * 19) + 0.55 * Math.exp(-r * 134)
    tint.push(0.41 * glow, 0.77 * glow, glow, glow)
  }
  cap.setAttribute('color', new T.Float32BufferAttribute(tint, 4))
  const halo = skyMesh(system, cap.rotateX(-Math.PI / 2), {
    side: T.BackSide, vertexColors: true, blending: T.AdditiveBlending,
    transparent: true, depthWrite: false,
  })
  halo.renderOrder = -7
  return system
}

function cloudBank(parent, map, layer) {
  const radius = layer ? 370 : 430
  const dome = new T.SphereGeometry(radius, 96, 30, 0, tau, 0.47, 1.34)
  const p = dome.attributes.position
  const color = new T.BufferAttribute(new Float32Array(p.count * 4), 4)
  dome.setAttribute('color', color)
  const normal = new T.Vector3()
  for (let i = 0; i < p.count; i++) {
    normal.fromBufferAttribute(p, i).normalize()
    const r = radius + 7 * Math.sin(normal.x * 20) * Math.cos(normal.y * 18 + layer)
    normal.multiplyScalar(r).toArray(p.array, i * 3)
  }
  map.repeat.set(layer ? 5 : 4, layer ? 3.25 : 2.25)
  const mesh = skyMesh(parent, dome, {
    map, side: T.BackSide, vertexColors: true, transparent: true, depthWrite: false,
  })
  mesh.renderOrder = -6 + layer
  return (camera, time, direction, relight) => {
    mesh.position.copy(camera.position).multiplyScalar(layer ? -0.115 : -0.045)
    map.offset.x = layer ? 0.17 - time * 0.0038 : time * 0.0018
    map.offset.y = layer ? 0.18 : 0.53
    if (!relight) return
    for (let i = 0; i < p.count; i++) {
      normal.fromBufferAttribute(p, i).normalize()
      const distance = Math.max(0, 1 - normal.dot(direction))
      const glow = 3.2 * Math.exp(-57 * distance)
      const density = 0.22 + 0.78 * smoothstep(distance, 0.001, 0.014)
      const altitude = 1 - smoothstep(normal.y, 0.14, 0.68)
      color.setXYZW(i, 0.57 + glow, 0.67 + glow, 0.82 + glow, density * altitude * (layer ? 0.62 : 0.83))
    }
    color.needsUpdate = true
  }
}

export function createSky(root, random) {
  const sky = new T.Group()
  root.add(sky)
  const noise = noiseTile(random)
  stars(sky, random)
  const system = lunarSystem(sky, noise, random)
  const clouds = cloudMap(noise)
  const banks = [cloudBank(sky, clouds, 0), cloudBank(sky, clouds.clone(), 1)]
  const front = new T.Vector3(0, 0, -1)
  const direction = new T.Vector3()
  const ride = new T.Vector3(-1, 0.35, 0.26).normalize()
  const opening = new T.Vector3(-1, 0.216, -0.72).normalize()
  let angle
  return (camera, time, visible) => {
    sky.visible = visible
    if (!visible) return
    sky.position.copy(camera.position)
    // Compose the wide view and chase view separately. The change happens
    // behind the lintel as the opening camera rises past the near wall.
    const wide = smoothstep(camera.position.z, 68, 111)
    const relight = wide !== angle
    if (relight) {
      direction.copy(ride).lerp(opening, wide).normalize()
      system.quaternion.setFromUnitVectors(front, direction)
      angle = wide
    }
    for (const bank of banks) bank(camera, time, direction, relight)
  }
}

// Each ridge is a sloping terrain mesh in world space, closer and darker
// toward the tree line. The crest stays sharp as gullies open into valleys.
export function mountains(parent, random) {
  const positions = [], colors = [], indices = []
  const cols = 336, rows = 12
  const color = new T.Color(), light = new T.Vector3(-0.62, 0.7, 0.24).normalize()
  const dark = new T.Color(0x122851), snow = new T.Color(0xb7daff), haze = new T.Color(0x5386b8)
  for (let layer = 0; layer < 3; layer++) {
    const seed = random() * 100
    const start = positions.length / 3
    for (let j = 0; j <= rows; j++) {
      const t = j / rows
      for (let i = 0; i <= cols; i++) {
        const x = (i / cols - 0.5) * 570
        const k = x * 0.043 + seed
        const peak = Math.abs(Math.sin(k * 0.6 + 1.4 * Math.cos(k * 0.73)))
        const ridge = Math.abs(Math.sin(1.75 * k + 0.4 * Math.sin(3.6 * k) + t))
        const gullies = 4 * Math.sin(4.9 * k + 2 * t) + 2 * Math.sin(11 * k - t)
        const top = 86 - 16 * layer - 20 * peak - 8 * ridge + gullies * 0.65 + random() * 3.5
        const depth = -188 + layer * 48 + 56 * t + 10 * Math.sin(k) + (0.5 + t) * gullies
        positions.push(x + 18 * t * Math.sin(k), lerp(top, -15, t), depth)
        const a = start + j * (cols + 1) + i
        if (j && i) indices.push(a - cols - 2, a - 1, a, a, a - cols - 1, a - cols - 2)
      }
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const n = new T.Vector3()
  for (let i = 0; i < geometry.attributes.normal.count; i++) {
    const row = Math.floor(i / (cols + 1))
    const t = (row % (rows + 1)) / rows, layer = Math.floor(row / (rows + 1))
    n.fromBufferAttribute(geometry.attributes.normal, i)
    const sun = Math.max(0, n.dot(light))
    const cover = smoothstep(n.y * 0.68 - t + random() * 0.22, -0.1, 0.46)
    color.copy(dark).lerp(snow, cover * (0.05 + 0.77 * sun ** 2))
    color.lerp(haze, 0.69 - 0.27 * layer + t * 0.25)
    colors.push(color.r, color.g, color.b)
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  skyMesh(parent, geometry, { vertexColors: true, side: T.DoubleSide })
}
