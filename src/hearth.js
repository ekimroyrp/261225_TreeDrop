import * as T from 'three/webgpu'

const tau = Math.PI * 2
const walnut = 0x4f291a
const molding = 0x794325
const brass = 0xc68d44

function stream(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

// Recess the books by different amounts on each shelf. Keep each cabinet
// in its own batch so the renderer can cull books behind the camera.
export function library(center, seed) {
  const blocks = []
  const rand = stream(seed)
  const bindings = [0x842723, 0x22524e, 0x98481a, 0x213a4c, 0x75233c, 0x5b3019, 0x264134]
  const box = (x, y, z, w, h, d, color) => blocks.push([center + x, y, z, w, h, d, color])
  box(0, 47, 0.7, 73, 94, 1.4, 0x150907)
  box(0, 12, 4.3, 74, 23, 8.6, walnut)
  for (const [y, w, h, d, color] of [
    [1.9, 77, 3.8, 10.3, walnut],
    [4.1, 76, 0.6, 9.8, molding],
    [23, 77, 1.7, 10.6, molding],
    [92.5, 75, 3.1, 9, walnut],
    [94.3, 77, 0.5, 10, brass],
    [95.8, 79, 2.5, 11.5, molding],
  ])
    box(0, y, d / 2, w, h, d, color)
  for (const x of [-36, -12, 12, 36]) {
    box(x, 47, 4.9, 2.1, 91, 9.8, walnut)
    box(x, 47, 9.91, 0.94, 91, 0.22, molding)
  }
  for (const x of [-24, 0, 24]) {
    box(x, 13.5, 8.72, 20, 15.7, 0.28, molding)
    box(x, 13.5, 9, 19.3, 15, 0.44, 0x351607)
    box(x, 13.5, 9.23, 17.8, 13.5, 0.7, walnut)
    box(x + 7, 15, 9.95, 1, 1, 1, brass)
  }
  for (let row = 0; row < 5; row++) {
    const y = 25 + row * 13.4
    box(0, y - 0.51, 4.77, 72, 1.02, 9.54, walnut)
    box(0, y - 0.15, 9.58, 72, 0.29, 0.14, molding)
    for (const shelf of [-24, 0, 24]) {
      let left = shelf - 10.83
      if (rand() < 0.3) {
        // Small piles resting on their covers between the upright volumes.
        let top = y
        for (let i = 0; i < 4; i++) {
          const w = 9.4 - i * 0.6,
            h = 1.1 + rand() * 1.15
          const x = left + 5.1 + rand() * 0.47,
            z = 7.4 + rand()
          box(x, top + h / 2, z / 2, w, h, z, bindings[(row + i) % bindings.length])
          box(x, top + h / 2, z, w - 0.65, h - 0.48, 0.1, 0xc5995f)
          top += h
        }
        left += 10.9
      }
      while (left < shelf + 9.45) {
        const w = Math.min(1.18 + rand() * 2.05, shelf + 10.85 - left)
        const h = 7.3 + rand() * 4.78
        const d = 6 + rand() * 2.71,
          x = left + w / 2
        const cover = new T.Color(bindings[Math.floor(rand() * bindings.length)])
        box(x, y + h / 2, d / 2, w, h, d, cover.multiplyScalar(0.43 + (d - 6) * 0.22))
        box(x, y + h, d / 2, w - 0.38, 0.03, d - 0.8, 0xa07b45)
        const foil = rand() < 0.35 ? 0x99612f : 0xc29051
        for (const inset of [1.15, h - 1.16]) box(x, y + inset, d + 0.04, w - 0.05, 0.18, 0.11, foil)
        if (w > 1.75) {
          box(x, y + h * 0.64, d + 0.055, w * 0.63, 0.22, 0.12, foil)
          box(x, y + h * 0.64 - 0.51, d + 0.055, w * 0.42, 0.14, 0.12, foil)
        }
        left += w + 0.07 + rand() * 0.19
      }
    }
  }
  return blocks
}

function batch(parent, geometry, material, items) {
  const mesh = new T.InstancedMesh(geometry, material, items.length)
  const pose = new T.Object3D()
  const tint = new T.Color()
  items.forEach(([x, y, z, sx, sy, sz, color, roll = 0, yaw = 0], index) => {
    pose.position.set(x, y, z)
    pose.rotation.set(0, yaw, roll)
    pose.scale.set(sx, sy, sz)
    pose.updateMatrix()
    mesh.setMatrixAt(index, pose.matrix)
    mesh.setColorAt(index, tint.set(color))
  })
  parent.add(mesh)
  return mesh
}

function mapFromCanvas(width, height, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d'), width, height)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

// Sweep oval sections down the leg, around the heel and into the toe.
// The UV seam sits at the back so the white mark curves around the front.
function stockings(parent, mark, rand) {
  const rings = [
    [0, 0, 3.25, 1.42],
    [0, -0.36, 3.63, 1.77],
    [0, -2.8, 3.65, 1.83],
    [0, -3.25, 3.32, 1.52],
    [0, -3.3, 3.06, 1.3],
    [0, -5.4, 3.03, 1.5],
    [0, -7.5, 2.98, 1.68],
    [0, -9.6, 2.94, 1.84],
    [0.33, -11.39, 2.97, 2.03, 0.48],
    [1.42, -12.6, 3.12, 2.2, 1.06],
    [3.04, -12.86, 3.16, 2.19, 1.63],
    [5.12, -12.37, 3.07, 2.03, 1.95],
    [7.35, -11.46, 2.87, 1.98, 2.04],
    [8.74, -10.77, 2.47, 1.64, 2.04],
    [9.71, -10.28, 1.53, 1.07, 2.04],
    [10.21, -10.03, 0, 0, 2.04],
  ]
  const points = [],
    uv = [],
    indices = []
  const segments = 24
  rings.forEach(([x, y, r, depth, bend = 0], row) => {
    for (let i = 0; i <= segments; i++) {
      const angle = (i / segments - 0.5) * tau
      const lateral = Math.sin(angle) * r
      const pleat = 0.07 * Math.sin(7 * angle + row * 0.33) * (1 - row / rings.length)
      points.push(
        x + Math.cos(bend) * lateral,
        y + Math.sin(bend) * lateral,
        (depth + pleat) * Math.cos(angle)
      )
      uv.push(i / segments, 1 - row / (rings.length - 1))
      const a = points.length / 3 - 1,
        b = a - segments - 1
      if (i && row) indices.push(a - 1, a, b, a - 1, b, b - 1)
    }
  })
  for (let i = 1; i < segments - 1; i++) indices.push(0, i, i + 1)
  const shape = new T.BufferGeometry()
  shape.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  shape.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  shape.setIndex(indices)
  shape.computeVertexNormals()
  const map = mapFromCanvas(512, 512, (ctx, w, h) => {
    const row = h / (rings.length - 1)
    ctx.fillStyle = '#cc0923'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#fff0db'
    ctx.fillRect(0, 0, w, 3.4 * row)
    ctx.fillRect(0, 12.45 * row, w, h)
    ctx.globalCompositeOperation = 'screen'
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(mark, 158, 3.79 * row, 196, 3.75 * row)
    ctx.globalCompositeOperation = 'source-over'
    for (let y = 0; y < h; y += 3) {
      for (let x = 0; x < w; x += 5) {
        ctx.fillStyle = rand() < 0.5 ? '#fff5db21' : '#40041125'
        ctx.fillRect(x, y, 2, 3)
        ctx.fillRect(x + 2, y + 1, 2, 3)
      }
    }
  })
  const stockings = [-26, -12, 3, 18].map((x, i) => [
    x,
    42.3,
    12.6,
    1,
    1,
    1,
    0xffffff,
    [-0.18, 0.04, -0.1, 0.01][i],
    -0.12 + 0.18 * rand(),
  ])
  batch(parent, shape, new T.MeshStandardMaterial({ map, side: T.DoubleSide, roughness: 0.91 }), stockings)
  batch(
    parent,
    new T.TorusGeometry(0.93, 0.19, 6, 16),
    new T.MeshStandardMaterial({ metalness: 0.48 }),
    stockings.map(([x]) => [x - 2.45, 42.85, 12.02, 1, 1.4, 1, brass, 0, 0.86])
  )
}

function greenery(parent, rand, glow, candles) {
  const pine = mapFromCanvas(192, 256, (ctx) => {
    function twig(x, y, angle, length) {
      const draw = (x, y, angle, length, width, color) => {
        ctx.strokeStyle = color
        ctx.lineWidth = width
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x + length * Math.sin(angle), y - length * Math.cos(angle))
        ctx.stroke()
      }
      draw(x, y, angle, length, 4, '#374425')
      for (let n = 0; n < 125; n++) {
        const s = length * rand()
        const dir = angle + (n % 2 ? 1 : -1) * (0.3 + 0.88 * rand())
        draw(
          x + Math.sin(angle) * s,
          y - Math.cos(angle) * s,
          dir,
          7 + rand() * 24,
          1 + rand() * 2,
          ['#255333', '#1f4123', '#467947', '#448359'][n % 4]
        )
      }
    }
    twig(96, 256, 0, 223)
    for (let i = 0; i < 12; i++) twig(96, 247 - 14 * i, (i % 2 ? 1 : -1) * 0.68, 105 - i * 3)
  })
  const sprigs = [],
    ornaments = []
  for (const wreath of [true, false]) {
    const count = wreath ? 136 : 92
    for (let i = 0; i < count; i++) {
      const a = (i / count) * tau
      const r = 15.35 + 4.2 * rand()
      const x = wreath ? Math.cos(a) * r : 68 * (i / count - 0.5)
      const y = wreath ? 77 + Math.sin(a) * r : 45.6 + 0.97 * Math.sin(a * 3)
      const z = wreath ? 2.9 + 2.8 * rand() : 7 + 3 * rand()
      const roll = (wreath ? a : 1.45) + rand() * 1.59 - 0.78
      const size = wreath ? 8.5 + rand() * 4 : 4 + rand() * 3
      for (const side of [-1, 1])
        sprigs.push([
          x,
          y,
          z,
          size * 0.75,
          size,
          1,
          side > 0 ? 0xffffff : 0x849882,
          roll,
          side * rand() * 0.87,
        ])
      if (i % 3 === 0) {
        const s = (0.6 + rand() * 0.59) * (wreath ? 1 : 0.67)
        ornaments.push([x, y, z + 1.2, s, s, s, i % 2 ? 0xeeb13b : 0xb4091b])
      }
      if (i % 4 === 0) glow.push([x, y, z + 2.43, 6.5, 6.5, 1, 0xffbc51])
    }
  }
  batch(
    parent,
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({ map: pine, alphaTest: 0.28, alphaToCoverage: true, side: T.DoubleSide }),
    sprigs
  )
  const gold = new T.MeshStandardMaterial({ metalness: 0.56, roughness: 0.25 })
  batch(parent, new T.SphereGeometry(1, 10, 7), gold, ornaments)
  // A folded strip loops out from the knot and flares towards each edge.
  const ribbon = new T.MeshStandardMaterial({
    color: 0xb90720,
    roughness: 0.37,
    metalness: 0.19,
    side: T.DoubleSide,
  })
  const cloth = new T.PlaneGeometry(1, 1, 32, 8)
  const p = cloth.attributes.position
  for (let i = 0; i < p.count; i++) {
    const a = (p.getX(i) + 0.5) * tau,
      v = p.getY(i) * 2
    const x = 5 * (1 - Math.cos(a))
    p.setXYZ(i, x, v * (0.93 + 0.33 * x), 2.2 * Math.sin(a) + 0.35 * Math.sin(v * 4 + a))
  }
  cloth.computeVertexNormals()
  const tail = new T.Shape()
  tail.moveTo(0, 0)
  tail.lineTo(-2.23, -12)
  tail.lineTo(0, -10.35)
  tail.lineTo(2.23, -12)
  tail.closePath()
  batch(parent, new T.ShapeGeometry(tail), ribbon, [
    [-1.5, 60, 7.55, 1, 1, 1, 0xe07878, -0.42],
    [1.5, 60, 7.55, 1, 1, 1, 0xe07878, 0.42],
  ])
  batch(parent, cloth, ribbon, [
    [0, 60, 9, 1, 1, 1, 0xffffff, 0.18],
    [0, 60, 9, 1, 1, 1, 0xffffff, Math.PI - 0.18],
  ])
  const knot = new T.Mesh(new T.SphereGeometry(2.55, 16, 12), ribbon)
  knot.position.set(0, 60, 9)
  parent.add(knot)
  for (let i = 0; i < 3; i++) {
    for (const side of [-1, 1]) {
      const x = side * (23 + 4.7 * i),
        h = [7, 11, 9][i]
      candles.push([x, 44.8 + h / 2, 5, 1.23, h, 1.23, 0xfcd8a5])
      candles.push([x, 45.1, 5, 1.73, 0.8, 1.73, brass])
      glow.push([x, 45.8 + h, 5, 14, 19, 1, 0xffbf51])
    }
  }
}

// Baked charcoal cracks wrap around the logs. The light and the flames above
// them animate independently of the room lighting.
function fire(parent, rand, glow) {
  const map = mapFromCanvas(256, 384, (ctx, w, h) => {
    ctx.fillStyle = '#ff8021'
    ctx.fillRect(0, 0, w, h)
    for (let x = 0; x < w; x += 8) {
      for (let y = -25; y < h;) {
        const length = 13 + rand() * 72
        ctx.fillStyle = ['#280b06', '#501606', '#912207', '#2a0705'][Math.floor(rand() * 4)]
        ctx.fillRect(x, y, 7 + 3 * rand(), length - 2 * rand())
        ctx.fillStyle = '#200704'
        ctx.fillRect(x, y + 1, 2 + rand() * 5, length * 0.72)
        y += length
      }
    }
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = i % 9 ? '#24070677' : '#ff5400'
      ctx.fillRect(w * rand(), h * rand(), 1.5, 2 + rand() * 9)
    }
  })
  const logs = [
    [-2, 4.47, 7.5, 2.1, 31, 2.1, 0xffe7af, 1.58, -0.16],
    [1.5, 4.3, 4, 1.99, 31, 1.99, 0xffe7af, 1.56, 0.16],
    [0, 7.5, 6.1, 1.9, 28, 1.9, 0xffe7af, 1.65, 0.09],
    [3, 5.9, 10.4, 1.3, 21, 1.3, 0x934934, 1.4, 0.18],
  ]
  batch(parent, new T.CylinderGeometry(1, 1, 1, 11), new T.MeshBasicMaterial({ map }), logs)
  const embers = []
  for (let i = 0; i < 91; i++)
    embers.push([
      32 * rand() - 16,
      2.5 + rand(),
      4 + 8 * rand(),
      1.1,
      0.48,
      0.74,
      [0xff6525, 0xb1260b, 0xffb32e, 0x43140c][i % 4],
      rand(),
    ])
  batch(parent, new T.IcosahedronGeometry(1, 0), new T.MeshBasicMaterial({ toneMapped: false }), embers)
  const halo = mapFromCanvas(128, 128, (ctx) => {
    const fade = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [r, opacity] of [
      [0, 1],
      [0.072, 1],
      [0.13, 0.52],
      [0.33, 0.14],
      [1, 0],
    ])
      fade.addColorStop(r, 'rgba(255,255,255,' + opacity + ')')
    ctx.fillStyle = fade
    ctx.fillRect(0, 0, 128, 128)
  })
  const light = new T.MeshBasicMaterial({
    map: halo,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  })
  const lamps = glow.map(([x, y, z, w, h]) => {
    const radius = w * 0.042
    return [x, y, z, radius, w === h ? radius : 2.5 * radius, radius, 0xfff4c8]
  })
  batch(parent, new T.IcosahedronGeometry(1), new T.MeshBasicMaterial({ toneMapped: false }), lamps)
  glow.push([0, 11, 1.87, 61, 50, 1, 0xc34a0e])
  batch(parent, new T.PlaneGeometry(), light, glow)
  batch(parent, new T.PlaneGeometry().rotateX(-Math.PI / 2), light, [[0, 2.4, 8, 44, 16, 1, 0xff6b18]])

  // Each flame is a curved ribbon with a hot core and soft edges. Bend and
  // narrow every cross section as hot gas rises away from the logs.
  const columns = 6,
    rows = 11,
    count = 19
  const geometry = new T.BufferGeometry()
  const colors = [],
    triangles = []
  for (let k = 0; k < count; k++)
    for (let j = 0; j <= rows; j++) {
      const t = j / rows
      for (let i = 0; i <= columns; i++) {
        const a = colors.length / 4,
          b = a - columns - 1
        const core = 1 - Math.abs((i / columns) * 2 - 1)
        colors.push(
          1,
          0.07 + core * (1 - t) ** 2,
          (1 - t) ** 4 * 0.42,
          core ** 1.45 * (1 - t * t) * Math.min(1, t * 8)
        )
        if (i && j) triangles.push(b - 1, b, a, a, a - 1, b - 1)
      }
    }
  const positions = new T.BufferAttribute(new Float32Array((colors.length / 4) * 3), 3).setUsage(
    T.DynamicDrawUsage
  )
  geometry.setAttribute('position', positions)
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 4))
  geometry.setIndex(triangles)
  geometry.boundingSphere = new T.Sphere(new T.Vector3(0, 14, 6), 27)
  const flames = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      fog: false,
      toneMapped: false,
      forceSinglePass: true,
    })
  )
  parent.add(flames)
  let time = 0
  // Only upload the moving vertices on frames when the fire is in view.
  flames.onBeforeRender = () => {
    let n = 0
    for (let k = 0; k < count; k++) {
      const phase = time * (6.42 + 0.23 * k) + k * 41
      const turn = Math.sin(k)
      const x = (k / (count - 1) - 0.5) * 28
      const height = 20 - Math.abs(x) * 0.76 + Math.sin(phase * 0.67) * 3.4 + Math.cos(phase) * 2
      for (let j = 0; j <= rows; j++) {
        const t = j / rows,
          wind = phase - 8 * t
        const drift = Math.sin(wind)
        const mid = x * (1 - 0.28 * t) + drift * (1.7 * t + 0.42)
        const width = (4.1 + Math.sin(wind * 0.79)) * (1 - t ** 1.48)
        for (let i = 0; i <= columns; i++) {
          const u = (2 * i) / columns - 1
          positions.setXYZ(n++, mid + u * width, 4.7 + t * height, 3 + (k % 7) + drift - u * turn)
        }
      }
    }
    positions.needsUpdate = true
  }
  return (elapsed) => {
    time = elapsed
    light.opacity = 0.92 + 0.06 * Math.sin(time * 7.41) + 0.025 * Math.sin(time * 15.8)
  }
}

export function createHearth(wall, x, mark) {
  const parent = new T.Group()
  parent.position.x = x
  wall.add(parent)
  const rand = stream(445)
  const blocks = [
    [0, 1.1, 8, 77, 2.2, 16, 0x3c251f],
    [0, 2.17, 8, 77.6, 0.4, 16.5, 0x4c2c1c],
    [0, 2.52, 13, 39, 0.57, 0.86, 0x1c1110],
    [0, 4.55, 13, 39, 0.49, 0.86, 0x31160d],
    [0, 17, 0.7, 45, 35, 1.4, 0x1c0a05],
    [0, 36.55, 5, 68, 9.1, 10, walnut],
    [0, 32.15, 5.5, 47, 1.7, 11, 0x2e140d],
    [0, 34.5, 5.28, 46, 0.5, 10.56, brass],
    [0, 40.7, 5.45, 70, 2.6, 10.9, molding],
    [0, 42.0, 5.7, 71, 1, 11.4, brass],
    [0, 43.6, 6, 73, 2.4, 12, walnut],
    [0, 44.83, 6.1, 73.3, 0.43, 12.2, molding],
  ]
  for (let i = -6; i <= 6; i++) {
    const outer = Math.abs(i) === 6
    blocks.push([i * 3.08, outer ? 5.11 : 3.72, 13, outer ? 1.14 : 0.46, outer ? 5.75 : 2.62, 0.61, 0x1d1010])
    if (outer) blocks.push([i * 3.08, 8.17, 13, 1.31, 1.21, 0.91, brass])
  }
  for (const sign of [-1, 1]) {
    blocks.push(
      [sign * 27.9, 19.7, 5, 12.2, 35, 10, walnut],
      [sign * 28.6, 20, 10, 7.9, 32, 2.2, molding],
      [sign * 28.6, 4, 6.3, 12, 3.2, 12.6, molding],
      [sign * 28.6, 6, 6, 11.1, 0.8, 12, brass],
      [sign * 28.6, 38, 6, 11.1, 2.8, 12, molding],
      [sign * 28.6, 36.4, 5.9, 10.1, 0.67, 11.8, brass],
      [sign * 22.6, 17.4, 9.4, 2.3, 30, 3, 0x32120a],
      [sign * 23.72, 17.4, 10.98, 0.45, 30, 0.2, brass]
    )
    for (let i = -2; i <= 2; i++) blocks.push([sign * 28.6 + i * 1.46, 21, 11.28, 0.8, 29.9, 0.76, walnut])
  }
  const bricks = []
  for (let j = 0; j < 10; j++) {
    for (let i = -3; i <= 3; i++) {
      const dx = i * 7.1 + (j % 2) * 3.55
      const heat = Math.max(0, 1 - Math.hypot(dx / 23, j / 9))
      const color = new T.Color(0x240d09).lerp(new T.Color(0xc13c0a), heat * (0.65 + rand() * 0.35))
      bricks.push([dx, 3.79 + j * 2.92, 1.4, 6.89, 2.72, 0.51, color])
    }
  }
  batch(parent, new T.BoxGeometry(), new T.MeshBasicMaterial(), bricks)
  batch(parent, new T.BoxGeometry(), new T.MeshStandardMaterial({ roughness: 0.55 }), blocks)
  const glow = [],
    candles = []
  greenery(parent, rand, glow, candles)
  batch(parent, new T.CylinderGeometry(1, 1, 1, 12), new T.MeshStandardMaterial(), candles)
  stockings(parent, mark, rand)
  return fire(parent, rand, glow)
}
