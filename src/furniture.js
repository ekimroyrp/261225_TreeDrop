import * as T from 'three/webgpu'

const tau = Math.PI * 2
const walnut = 0x582c1d, brass = 0xc18a46
const velvet = 0x781022, piping = 0xba352f

function turned(profile, sides = 20) {
  return new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), sides)
}

// Round a cushion continuously from its crown to its rolled edges.
function cushion(w, h, d, power = 0.4, shape) {
  const g = new T.SphereGeometry(1, 22, 14)
  const p = g.attributes.position
  const curve = (v) => Math.sign(v) * Math.abs(v) ** power
  for (let i = 0; i < p.count; i++) {
    const x = curve(p.getX(i)), y = curve(p.getY(i)), z = curve(p.getZ(i))
    const [a, b, c] = shape ? shape(x, y, z) : [x, y, z]
    p.setXYZ(i, a * w / 2, b * h / 2, c * d / 2)
  }
  g.computeVertexNormals()
  return g
}

// A stitched diamond pattern pulls the upholstery in at each covered button.
function buttonBack() {
  const g = new T.PlaneGeometry(18, 19, 36, 40)
  g.rotateY(Math.PI)
  const p = g.attributes.position
  const tones = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i)
    const a = Math.cos(Math.PI * x / 3), b = Math.cos(Math.PI * y / 2.85)
    const dent = Math.max(0, a * b)
    const crease = Math.exp(-9 * Math.abs(a - b))
    const shade = (0.95 - dent * 0.49 - crease * 0.2) * (1 - 0.36 * (x / 9) ** 4)
    p.setZ(i, dent * 0.89 + crease * 0.2 + y * 0.105 + 0.3 * (x / 9) ** 2)
    tones.push(shade)
  }
  g.computeVertexNormals()
  return { g, tones }
}

function chair(add, side) {
  const leg = turned([[0.53, 0.08], [0.7, 0.42], [0.49, 0.78], [0.82, 2.7], [1.02, 3], [1, 5]], 10)
  const stud = new T.SphereGeometry(0.13, 6, 4)
  for (const sign of [-1, 1]) {
    const x = 10 * sign
    for (const z of [-7, 7]) {
      add(leg, walnut, sign * 9.3, 0, z)
      add(new T.CylinderGeometry(0.58, 0.7, 0.4, 10), brass, sign * 9.3, 0.4, z)
    }
    add(cushion(4.3, 12, 18.5), velvet, x, 11, -0.45)
    const roll = turned([[0, -9.8], [2.45, -9.8], [2.72, -9.72], [2.95, -9.35],
      [2.97, -8.9], [2.97, 8.4], [2.72, 8.9], [0, 8.92]], 24)
    add(roll, 0x8d1021, x, 16.7, -0.75, Math.PI / 2)
    // Arching upholstered wings turn forward above the arms.
    const wing = cushion(4.7, 18.5, 10.6, 0.49, (a, b, c) =>
      [a + sign * b * 0.28, b, c * (1 + 0.2 * b) + 0.31 * Math.cos(b * 3.6)])
    add(wing, velvet, x, 23.8, 4.24, 0.17)
    add(new T.TorusGeometry(2.38, 0.11, 5, 22), piping, x, 16.7, -10.56)
    for (let i = 0; i < 16; i++) {
      const t = tau * i / 16
      add(stud, brass, x + 1.88 * Math.cos(t), 16.7 + 1.88 * Math.sin(t), -10.57)
    }
    for (let i = 0; i < 7; i++) add(stud, brass, x, 6.9 + i, -9.69)
  }
  add(cushion(23.5, 3.7, 18.7, 0.24), walnut, 0, 5, 0)
  add(cushion(22.9, 3.5, 19.1, 0.3), 0x64101b, 0, 7.2, -0.35)
  add(cushion(17.5, 4.65, 17.6, 0.37), 0x97182a, 0, 11, -1.89)
  add(cushion(23.8, 24.1, 5, 0.35), velvet, 0, 22.1, 7.78, 0.106)
  const { g, tones } = buttonBack()
  add(g, 0x911727, 0, 22.1, 4, 0, 0, 0, tones)
  const button = new T.SphereGeometry(0.24, 7, 5)
  for (let i = -2; i <= 2; i++) {
    for (let j = -3; j <= 3; j++) {
      if ((i + j) % 2) continue
      add(button, 0x690e19, i * 3, 22.1 + j * 2.85, 4.68 + j * 0.3 + i * i * 0.033)
    }
  }
  // A plump green velvet pillow with a gold embroidered eight-point star.
  const pillow = cushion(10.25, 9, 4.1, 0.5, (x, y, z) => [x * (1 + 0.16 * y * y), y * (1 + 0.16 * x * x), z])
  const angle = side > 0 ? -0.26 : 0.13
  add(pillow, 0x124a38, 2.4 * side, 17.1, 0.36, 0.31, -0.16 * side, angle)
  const star = new T.Shape()
  for (let i = 0; i < 16; i++) {
    const t = i * tau / 16, r = i % 2 ? 0.7 : i % 4 ? 1.7 : 2.55
    star.lineTo(r * Math.cos(t), r * Math.sin(t))
  }
  star.closePath()
  add(new T.ShapeGeometry(star).rotateY(Math.PI), 0xe3bc73, 2.73 * side, 17.75, -1.63, 0.31, -0.16 * side, angle)
}

function table(add) {
  add(turned([[0, 0.12], [5.6, 0.12], [5.6, 0.58], [4.4, 1.15], [2, 1.9], [1.6, 3],
    [2, 3.5], [1.5, 4], [1, 8], [2.4, 10], [1.6, 12], [6, 13], [6, 14]]), walnut, 0, 0, 0)
  add(turned([[0, 13], [8, 13], [8.2, 13.6], [9, 13.9], [9, 14.5], [8.6, 14.8], [0, 14.8]], 36), 0x86432a, 0, 0, 0)
  add(new T.TorusGeometry(8.99, 0.11, 5, 36), brass, 0, 14.05, 0, Math.PI / 2)
  for (let i = 0; i < 2; i++) {
    const y = 15.27 + i, yaw = i === 0 ? -0.07 : 0.23
    add(new T.BoxGeometry(6.6, 0.78, 4.3), 0xc79962, 2.1, y, -3.6, 0, yaw)
    for (const s of [-1, 1])
      add(new T.BoxGeometry(7, 0.18, 4.6), i ? 0x83212b : 0x1f423d, 2.1, y + s * 0.4, -3.6, 0, yaw)
  }
  add(turned([[1.23, 0], [1.5, 0.27], [1.63, 3], [1.46, 3.08], [1.37, 2.6]]), 0xffefd0, -4, 14.8, -2.7)
  add(new T.CylinderGeometry(1.45, 1.45, 0.11, 20), 0x381909, -4, 17.58, -2.7)
  add(new T.TorusGeometry(0.92, 0.22, 6, 14), 0xffefd0, -5.65, 16.36, -2.7)
  add(turned([[3.25, 0], [3.25, 0.48], [2.33, 0.8], [1.15, 1.2], [1.3, 2.2], [2.52, 4],
    [2.36, 5.8], [1.2, 7.2], [0.56, 9], [0.68, 9.8], [0.42, 10], [0.42, 22]]), 0x855327, 0, 14.8, 2.9)
  add(new T.SphereGeometry(0.61, 12, 8), brass, 0, 36.9, 2.9)
  for (const [y, r] of [[26.8, 7.8], [36, 4.55]]) {
    add(new T.TorusGeometry(r, 0.16, 6, 40), brass, 0, y, 2.9, Math.PI / 2)
  }
}

function lamplight(root) {
  const shade = new T.CylinderGeometry(4.55, 7.8, 9.2, 80, 6, true)
  const p = shade.attributes.position, colors = []
  for (let i = 0; i < p.count; i++) {
    const pleat = i % 81 % 2
    const k = pleat ? 1.028 : 0.976
    p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k)
    const v = (1.85 - Math.abs(p.getY(i)) * 0.22) * (pleat ? 1.26 : 0.8)
    colors.push(2.7 * v, 1.13 * v, 0.31 * v)
  }
  shade.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const silk = new T.Mesh(shade, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }))
  silk.position.set(0, 31.4, 82.9)
  root.add(silk)
  const map = canvasMap(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, '#ffbe62ac')
    g.addColorStop(0.42, '#ff9c3036')
    g.addColorStop(1, '#ff8d1e00')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 128, 128)
  })
  const glow = new T.Mesh(new T.PlaneGeometry(48, 48), new T.MeshBasicMaterial({
    map, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    forceSinglePass: true, toneMapped: false,
  }))
  glow.position.set(0, 31.4, 75.2)
  root.add(glow)
}

function canvasMap(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'))
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

function rug(root) {
  const map = canvasMap(1024, 384, (ctx) => {
    ctx.fillStyle = '#7a2626'
    ctx.fillRect(0, 0, 1024, 384)
    for (let i = 0; i < 8; i++) {
      ctx.strokeStyle = ['#ce9759', '#472316', '#0d302b', '#9b592f'][i % 4]
      ctx.lineWidth = i % 4 === 2 ? 9 : 3
      ctx.strokeRect(4 + i * 5, 4 + i * 5, 1016 - i * 10, 376 - i * 10)
    }
    for (let i = 68; i <= 960; i += 64) {
      for (let j = 64; j <= 320; j += 64) {
        ctx.save()
        ctx.translate(i, j)
        ctx.rotate(Math.PI / 4)
        ctx.fillStyle = '#c5894c'
        ctx.fillRect(-13, -13, 26, 26)
        ctx.fillStyle = '#173a2c'
        ctx.fillRect(-10, -10, 20, 20)
        ctx.fillStyle = '#c5894c'
        ctx.fillRect(-3, -3, 6, 6)
        ctx.restore()
      }
    }
    for (const x of [230, 512, 794]) {
      const shadow = ctx.createRadialGradient(x, 202, 20, x, 202, x === 512 ? 123 : 175)
      shadow.addColorStop(0, '#170300fa')
      shadow.addColorStop(0.58, '#160602cb')
      shadow.addColorStop(1, '#1f0b0400')
      ctx.fillStyle = shadow
      ctx.fillRect(0, 0, 1024, 384)
    }
    for (const side of [-1, 1]) {
      const c = Math.cos(side * 0.39), s = Math.sin(side * 0.39)
      for (const x of [-9.3, 9.3]) for (const z of [-7, 7]) {
        const u = 512 + (side * 24 + x * c + z * s) * 1024 / 88
        const v = 192 + (1 + z * c - x * s) * 384 / 33
        const contact = ctx.createRadialGradient(u, v, 4, u, v, 36)
        contact.addColorStop(0, '#190601ea')
        contact.addColorStop(1, '#17080300')
        ctx.fillStyle = contact
        ctx.fillRect(u - 36, v - 36, 72, 72)
      }
    }
    for (let i = 0; i < 384; i += 2) {
      ctx.fillStyle = '#2c0e0630'
      ctx.fillRect(0, i, 1024, 1)
    }
  })
  const floor = new T.Mesh(new T.PlaneGeometry(88, 33), new T.MeshStandardMaterial({ map, roughness: 1 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.set(0, 0.12, 79)
  root.add(floor)
}

// Bake furniture, upholstery and local lamp spill into one static batch.
export function createFurniture(root) {
  const positions = [], normals = [], colors = [], indices = []
  const p = new T.Vector3(), n = new T.Vector3(), q = new T.Quaternion()
  const lamp = new T.Vector3(0, 31, 83)
  function place(cx, yaw) {
    const facing = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), yaw)
    return (geometry, color, x, y, z, pitch = 0, turn = 0, roll = 0, tones) => {
      const offset = positions.length / 3
      const tint = new T.Color(color)
      const center = new T.Vector3(x, y, z).applyQuaternion(facing).add(new T.Vector3(cx, 0, 80))
      q.setFromEuler(new T.Euler(pitch, turn, roll)).premultiply(facing)
      const attr = geometry.attributes
      for (let i = 0; i < attr.position.count; i++) {
        p.fromBufferAttribute(attr.position, i).applyQuaternion(q).add(center)
        n.fromBufferAttribute(attr.normal, i).applyQuaternion(q)
        positions.push(p.x, p.y, p.z)
        normals.push(n.x, n.y, n.z)
        const light = 680 / (140 + lamp.distanceToSquared(p))
        const ao = (tones?.[i] ?? 1) * (0.6 + 0.36 * Math.min(1, p.y / 20))
        colors.push(tint.r * ao * (0.83 + light), tint.g * ao * (0.81 + light * 0.63), tint.b * ao * (0.91 + light * 0.26))
      }
      for (const i of geometry.index.array) indices.push(offset + i)
    }
  }
  for (const side of [-1, 1]) chair(place(side * 24, side * 0.39), side)
  table(place(0, 0))
  const batch = new T.BufferGeometry()
  batch.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  batch.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  batch.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  batch.setIndex(indices)
  root.add(new T.Mesh(batch, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.11 })))
  lamplight(root)
  rug(root)
}
