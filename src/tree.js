import * as THREE from 'three/webgpu'
import { shortcut } from './course.js'

const V = THREE.Vector3
const tau = 2 * Math.PI
const up = new V(0, 1, 0)
const radial = (r, a, y) => new V(Math.sin(a) * r, y, Math.cos(a) * r)
const radius = (y) => Math.max(0.2, (108 - y) * 0.415)
const angle = (v) => Math.atan2(v.x, v.z)

function canvasMap(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'))
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return map
}

// Paint the needles once. Each branch bends two of these sprays around its spine.
function pineSpray(random) {
  return canvasMap(768, 1024, (ctx) => {
    ctx.lineCap = 'round'
    function stroke(x, y, endX, endY, width, color) {
      ctx.strokeStyle = color
      ctx.lineWidth = width
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(endX, endY)
      ctx.stroke()
    }
    function twig(x, y, a, length, depth, light) {
      const dx = Math.sin(a) * length
      const dy = -Math.cos(a) * length
      stroke(x, y, x + dx, y + dy, [3, 6, 13][depth], '#493721')
      if (depth > 0) {
        const count = depth === 2 ? 12 : 4
        for (let i = 0; i < count; i++) {
          for (const s of [-1, 1]) {
            const t = (i + 0.4 + random() * 0.45) / (count + 0.7)
            const f = depth === 2 ? 0.051 + 0.32 * (1 - t) : 0.32 + 0.17 * (1 - t)
            const spread = (0.55 + random() * 0.42) * (1 - 0.36 * t)
            twig(
              x + dx * t,
              y + dy * t,
              a + s * spread,
              length * f,
              depth - 1,
              light * (0.63 + t * 0.48 + random() * 0.22)
            )
          }
        }
      }
      const count = length * 0.33
      for (let i = 0; i < count; i++) {
        const t = i / count
        const theta = a + (random() - 0.5) * (3.1 - 1.8 * t)
        const size = 17 + random() * 19
        const k = light * (0.4 + random() * 0.75 + t * 0.27)
        const xx = x + dx * t,
          yy = y + dy * t
        const tipX = xx + size * Math.sin(theta),
          tipY = yy - size * Math.cos(theta)
        const tint = random() * 17
        stroke(xx, yy, tipX, tipY, 2 + random() * 2.4, `rgb(${(29 + tint) * k},${85 * k},${(63 - tint) * k})`)
        if (random() > 0.62) {
          stroke((xx + tipX) / 2, (yy + tipY) / 2, tipX, tipY, 1.3, `rgb(${108 * k},${147 * k},${96 * k})`)
        }
      }
    }
    twig(384, 1020, 0, 939, 2, 1)
  })
}

function glowMap() {
  return canvasMap(128, 128, (ctx) => {
    const light = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [r, alpha] of [
      [0, 1],
      [0.06, 0.76],
      [0.13, 0.34],
      [0.26, 0.13],
      [0.5, 0.035],
      [1, 0],
    ]) {
      light.addColorStop(r, `rgba(255,255,255,${alpha})`)
    }
    ctx.fillStyle = light
    ctx.fillRect(0, 0, 128, 128)
  })
}

function goldLeaf() {
  return canvasMap(1024, 256, (ctx) => {
    ctx.strokeStyle = ctx.fillStyle = 'white'
    ctx.lineWidth = 4
    for (const y of [8, 23, 229, 244]) ctx.fillRect(0, y, 1024, 5)
    ctx.translate(64, 128)
    for (let i = 0; i < 8; i++) {
      ctx.save()
      for (let n = 0; n < 6; n++) {
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.lineTo(0, 46)
        ctx.moveTo(-10, 31)
        ctx.lineTo(0, 23)
        ctx.lineTo(10, 31)
        ctx.stroke()
        ctx.rotate(tau / 6)
      }
      ctx.restore()
      ctx.beginPath()
      ctx.arc(64, 0, 5, 0, tau)
      ctx.fill()
      ctx.translate(128, 0)
    }
  })
}

// At a given angle and height, store the inner edge of the protected ride corridor.
// A separate sweep for the camera also clears its path on the inside of tight bends.
function clearance(course) {
  const slices = 512
  const levels = 232
  const limits = new Float32Array(slices * levels).fill(Infinity)
  const key = (h, i) => h * slices + (i & (slices - 1))
  function cut(p, size) {
    const r = Math.hypot(p.x, p.z)
    const axis = (angle(p) * slices) / tau
    const spread = (Math.asin(Math.min(1, size / r)) * slices) / tau
    for (let i = Math.floor(axis - spread); i <= axis + spread; i++) {
      const a = ((i - axis) * tau) / slices
      const width = size ** 2 - (r * Math.sin(a)) ** 2
      const middle = r * Math.cos(a)
      for (let h = Math.floor((p.y - size) * 2); h < (p.y + size) * 2; h++) {
        const d = width - (h * 0.5 - p.y) ** 2
        if (d > 0) {
          const k = key(h, i)
          limits[k] = Math.min(limits[k], middle - Math.sqrt(d))
        }
      }
    }
  }
  for (let s = -4; s <= course.length + 7; s += 0.8) {
    const { p, up, forward, width } = course.sample(s)
    cut(p.clone().addScaledVector(up, 0.7), width * 0.5 + 0.72)
    cut(p.clone().addScaledVector(forward, -4.2).addScaledVector(up, 2.25), 3.6)
  }
  const end = course.sample(course.length)
  cut(end.p.addScaledVector(end.forward, 5.5).setY(0.66), 5.1)
  return (y, a) => limits[key(Math.round(y * 2), Math.round((a * slices) / tau))] ?? Infinity
}

// A radial limit alone can't represent two sides of an interior passage.
// Voxelize the free space for the rider and chase camera once at load time.
function rideCorridor(course) {
  const stride = 160
  const volume = new Uint8Array(stride ** 3)
  const cell = (n) => Math.round(n / 0.8)
  const index = (x, y, z) => x + 80 + stride * (z + 80 + stride * (y + 8))
  function protect(p, r) {
    for (let z = cell(p.z - r); z <= cell(p.z + r); z++)
      for (let y = cell(p.y - r); y <= cell(p.y + r); y++)
        for (let x = cell(p.x - r); x <= cell(p.x + r); x++) {
          if ((x * 0.8 - p.x) ** 2 + (y * 0.8 - p.y) ** 2 + (z * 0.8 - p.z) ** 2 <= r * r)
            volume[index(x, y, z)] = 1
        }
  }
  function sweep({ p, right, up, forward, width }) {
    const cam = p.clone().addScaledVector(forward, -3.76).addScaledVector(up, 2.7)
    for (const side of [-1, 0, 1]) {
      const x = side * Math.max(0, width / 2 - 1.05)
      protect(p.clone().addScaledVector(up, 0.95).addScaledVector(right, x), 2.3)
      protect(p.clone().addScaledVector(up, 2.05).addScaledVector(right, side * width / 2), 1.64)
      protect(cam.clone().addScaledVector(right, x * 0.83), 2.05)
    }
  }
  for (let s = -3; s < course.length + 3; s += 0.8) sweep(course.sample(s))
  for (const ring of course.rings) {
    for (let s = ring.d; s < ring.end; s += 0.8) sweep(shortcut(course, ring, s))
  }
  return (p, radius = 0) => {
    if (!radius) return volume[index(cell(p.x), cell(p.y), cell(p.z))]
    for (let z = cell(p.z - radius); z <= cell(p.z + radius); z++)
      for (let y = cell(p.y - radius); y <= cell(p.y + radius); y++)
        for (let x = cell(p.x - radius); x <= cell(p.x + radius); x++)
          if (volume[index(x, y, z)]) return true
    return false
  }
}

// All placements are static apart from the lamp halos.
function instances(parent, geometry, material, placements) {
  const mesh = new THREE.InstancedMesh(geometry, material, placements.length)
  const transform = new THREE.Object3D()
  for (const [i, { p, scale, rotation, color }] of placements.entries()) {
    transform.position.copy(p)
    transform.scale.copy(scale)
    if (rotation) transform.quaternion.copy(rotation)
    else transform.quaternion.identity()
    transform.updateMatrix()
    mesh.setMatrixAt(i, transform.matrix)
    if (color) mesh.setColorAt(i, color)
  }
  parent.add(mesh)
  return mesh
}

// Compact detailed instances into the front of their buffers as the camera
// travels. Unresolved details like ornament caps need no distant geometry.
function detailBatch(mesh, distance, distantGeometry) {
  const matrices = mesh.instanceMatrix.clone()
  const colors = mesh.instanceColor?.clone()
  const distant = distantGeometry && new THREE.InstancedMesh(distantGeometry, mesh.material, mesh.count)
  if (distant) {
    distant.instanceColor = colors.clone()
    mesh.parent.add(distant)
  }
  const batches = distant ? [mesh, distant] : [mesh]
  for (const batch of batches) {
    batch.frustumCulled = false
    batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    batch.instanceColor?.setUsage(THREE.DynamicDrawUsage)
  }
  const center = new V()
  return (eye, quality) => {
    const range = (distance * (0.68 + 0.16 * quality)) ** 2
    for (const batch of batches) batch.count = 0
    for (let i = 0; i < matrices.count; i++) {
      center.fromArray(matrices.array, 16 * i + 12)
      const batch = center.distanceToSquared(eye) < range ? mesh : distant
      if (!batch) continue
      batch.instanceMatrix.copyAt(batch.count, matrices, i)
      if (colors) batch.instanceColor.copyAt(batch.count, colors, i)
      batch.count++
    }
    for (const batch of batches) {
      batch.instanceMatrix.needsUpdate = true
      if (colors) batch.instanceColor.needsUpdate = true
    }
  }
}

function segment(from, to, r) {
  const delta = to.clone().sub(from)
  return {
    p: from.clone().lerp(to, 0.5),
    scale: new V(r, delta.length(), r),
    rotation: new THREE.Quaternion().setFromUnitVectors(up, delta.normalize()),
  }
}

// Grow branches around the ride from both sides. Keep the vault vertical
// as the ribbon banks so the camera can follow jumps underneath the crown.
function canopy(course, random, boughs, stringLight, ornaments) {
  course.tunnels.forEach(({ d, end }, index) => {
    let radius = 4.65
    for (let s = d - 6; s <= end + 6; s++) radius = Math.max(radius, course.sample(s).width / 2 + 2.05)
    function section(s) {
      const { p, forward } = course.sample(s)
      const side = forward.clone().cross(up).normalize()
      const point = (a, offset = 0) =>
        p.clone().addScaledVector(side, (radius + offset) * Math.sin(a))
          .addScaledVector(up, 1.15 + (5.25 + offset) * Math.cos(a))
      return { point, side, forward }
    }
    for (let s = d; s <= end; s += 1.12) {
      const { point, side, forward } = section(s)
      for (let j = -8; j <= 8; j++) {
        const a = (j + random() - 0.5) * 0.285
        const bend = (0.24 + random() * 0.55) * (random() < 0.5 ? -1 : 1)
        const start = point(a + bend, 1.7 + random() * 1.8).addScaledVector(forward, 1 + 2 * random())
        const tip = point(a, random() * 0.9 - 0.52).addScaledVector(forward, -random())
        const axis = tip.clone().sub(start).normalize()
        const normal = side.clone().multiplyScalar(Math.sin(a)).addScaledVector(up, Math.cos(a))
        boughs.push({
          start, tip, axis,
          across: normal.cross(axis).normalize(),
          width: 1.9 + random() * 1.25,
          shade: 0.62 + 0.69 * random(),
        })
      }
    }

    // Thread strings between the sprays, with pairs of hanging baubles.
    const rows = Math.ceil((end - d) / 7.8)
    for (let row = 0; row <= rows; row++) {
      const { point, forward } = section(d + ((end - d) * row) / rows)
      let previous
      for (let j = -10; j <= 10; j++) {
        const a = j * 0.18
        const anchor = point(a, -0.44 + 0.23 * Math.cos(6 * a + index + row))
        anchor.addScaledVector(forward, Math.sin(a * 2 + row) * 0.8)
        stringLight(previous, anchor, j + row + index)
        previous = anchor
        if (Math.abs(j) === 4 && row % 2 === 0) {
          const r = 0.32 + random() * 0.19
          ornaments.push({ tip: anchor, r, center: anchor.clone().addScaledVector(up, -r - 0.58) })
        }
      }
    }
  })
}

function star(parent, glow) {
  const topper = new THREE.Group()
  topper.position.set(0, 108, 0)
  topper.rotation.y = 0.48
  parent.add(topper)
  const pts = []
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 1.82 : 4
    pts.push(new V(Math.sin((i * tau) / 10) * r, Math.cos((i * tau) / 10) * r, 0))
  }
  const faces = []
  for (const side of [1, -1]) {
    const tip = new V(0, 0, 1.4 * side)
    for (let i = 0; i < 10; i++) {
      faces.push(tip, pts[i], pts[(i + 1) % 10])
    }
  }
  const geo = new THREE.BufferGeometry().setFromPoints(faces)
  geo.computeVertexNormals()
  topper.add(
    new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        color: 0xffce4c,
        roughness: 0.22,
        metalness: 0.73,
        side: THREE.DoubleSide,
        emissive: 0xfda214,
        emissiveIntensity: 0.55,
        flatShading: true,
      })
    )
  )
  const trims = []
  for (let i = 0; i < 10; i++) {
    trims.push(segment(pts[i], pts[(i + 1) % 10], 0.058))
    trims.push(segment(pts[i], new V(0, 0, 1.4), 0.025))
  }
  instances(
    topper,
    new THREE.CylinderGeometry(1, 1, 1, 5, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfff3a4, toneMapped: false }),
    trims
  )
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glow,
      color: 0xff9f21,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      fog: false,
    })
  )
  halo.position.z = 1.7
  halo.scale.setScalar(24)
  topper.add(halo)
}

export function createTree(scene, course) {
  const root = new THREE.Group()
  root.name = 'Christmas tree'
  scene.add(root)
  let seed = 78321
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const limit = clearance(course)
  const blocked = rideCorridor(course)
  const glow = glowMap()
  star(root, glow)
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.21, 2.1, 106, 16),
    new THREE.MeshStandardMaterial({ color: 0x482619, roughness: 0.97 })
  )
  trunk.position.y = 53
  root.add(trunk)

  const sockets = [],
    lamps = [],
    haloes = [],
    wires = [],
    bulbs = []
  const glowColors = [0xffa135, 0xffcd79, 0xff4627, 0x30d7bd, 0x76abff]
  const lightColors = [0xffe6a5, 0xfff6da, 0xff5242, 0x61ffdd, 0x86cfff]
  function stringLight(previous, anchor, index) {
    if (previous) wires.push(segment(previous, anchor, 0.025))
    const delta = new V((random() - 0.5) * 0.17, -0.19, (random() - 0.5) * 0.16)
    const p = anchor.clone().add(delta)
    const size = 0.084 + random() * 0.031
    const which = index % 7 === 0 ? 2 + Math.floor(random() * 3) : index % 2
    sockets.push(segment(anchor, p, 0.057))
    lamps.push({
      p,
      scale: new V(size, size * 1.46, size),
      rotation: new THREE.Quaternion().setFromUnitVectors(up, delta.normalize()),
      color: new THREE.Color(lightColors[which]),
    })
    haloes.push({ p, scale: new V(1, 1, 1), color: new THREE.Color(glowColors[which]) })
    bulbs.push(p)
  }

  // Strings encircle the tree in loose scallops. Pull a string in where it
  // passes a loop instead of letting its cable cut through the racing line.
  for (let row = 0; row < 22; row++) {
    const y = 105.6 - row * 4.45
    const r = radius(y)
    const count = Math.ceil((tau * (r + 0.3)) / 1.55)
    const scallops = Math.max(2, Math.round((tau * r) / 14))
    let previous, first
    for (let i = 0; i < count; i++) {
      const a = (tau * i) / count + row * 1.6
      const sag = Math.cos(a * scallops) * Math.min(1.2, r * 0.24)
      const h = y + sag + Math.sin(a * 3) * 0.45
      const target = r + 0.95 + Math.sin(a * 7 + row) * 0.52 - 0.45 * sag
      const anchor = radial(Math.min(target, limit(h, a) - 0.65), a, h)
      stringLight(previous, anchor, i + row)
      first ??= anchor
      previous = anchor
    }
    wires.push(segment(first, previous, 0.025))
  }

  const arches = [],
    pendants = [],
    hooks = []
  for (const d of course.checkpoints) {
    const p = course.sample(d).p.addScaledVector(up, 8.7)
    if (limit(p.y, angle(p)) >= Math.hypot(p.x, p.z)) {
      arches.push(p)
      continue
    }
    // Checkpoints just beyond a loop hang from its rim. Extending a bough
    // straight out to those cords would pierce the upper deck.
    let nearest,
      distance = Infinity
    for (let s = Math.max(0, d - 315); s < d - 12; s += 0.6) {
      const frame = course.sample(s)
      for (const side of [-1, 1]) {
          const edge = frame.p.clone().addScaledVector(frame.right, side * (frame.width * 0.5 + 0.07))
        const delta = edge.distanceToSquared(p)
        if (delta < distance) {
          nearest = edge
          distance = delta
        }
      }
    }
    if (nearest && distance < 16) hooks.push(segment(p, nearest, 0.019))
    else arches.push(p)
  }
  for (const { d, x } of course.rings) {
    const frame = course.sample(d)
    arches.push(frame.p.addScaledVector(frame.up, 7.2).addScaledVector(frame.right, x))
  }
  for (let s = 27; s < course.length - 18; s += 39 + random() * 21) {
    if (course.rings.some((r) => s > r.d - 12 && s < r.end + 8)) continue
    if (course.tunnels.some((t) => s > t.d - 6 && s < t.end + 6)) continue
    if (course.loopRanges.some((loop) => s > loop.start - 15 && s < loop.end + 15)) continue
    const { p, up: normal, forward } = course.sample(s)
    if (normal.y < 0.9 || Math.abs(forward.y) > 0.2) continue
    const a = angle(p)
    const r = Math.hypot(p.x, p.z)
    const points = []
    for (let i = 0; i <= 9; i++) {
      const t = i / 9
      const da = ((t - 0.5) * 11) / r
      const h = p.y + 6.35 + 4 * (t - 0.5) ** 2
      const reach = r + 5.2 - t * 10
      if (limit(h, a + da) < reach + 0.85) break
      points.push(radial(reach, a + da, h))
    }
    if (points.length < 10) continue
    points.forEach((point, i) => stringLight(points[i - 1], point, i))
    arches.push(points[0], points[9])
    pendants.push(points[0])
  }
  const boughs = [], tunnelOrnaments = []
  canopy(course, random, boughs, stringLight, tunnelOrnaments)
  const details = []
  const cord = new THREE.MeshBasicMaterial({ color: 0x102418 })
  details.push(
    detailBatch(
      instances(root, new THREE.CylinderGeometry(1, 1, 1, 4, 1, true), cord, [...wires, ...sockets]),
      50
    )
  )
  details.push(
    detailBatch(
      instances(
        root,
        new THREE.IcosahedronGeometry(1, 0),
        new THREE.MeshBasicMaterial({ toneMapped: false }),
        lamps
      ),
      67
    )
  )
  const haloMesh = instances(
    root,
    new THREE.PlaneGeometry(),
    new THREE.MeshBasicMaterial({
      map: glow,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    }),
    haloes
  )
  haloMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)

  // Store local lights on a coarse grid. Their spill is baked into the
  // foliage vertices, avoiding thousands of real-time point lights.
  const spill = new Map()
  const cell = (p) => Math.floor(p.x / 4) + 64 * Math.floor(p.y / 4) + 4096 * Math.floor(p.z / 4)
  for (const bulb of haloes) {
    const id = cell(bulb.p)
    for (let x = -1; x <= 1; x++)
      for (let y = -1; y <= 1; y++)
        for (let z = -1; z <= 1; z++) {
          const k = id + x + 64 * y + 4096 * z
          if (!spill.has(k)) spill.set(k, [])
          spill.get(k).push(bulb)
        }
  }
  const pine = new THREE.MeshBasicMaterial({
    map: pineSpray(random),
    vertexColors: true,
    alphaTest: 0.36,
    side: THREE.DoubleSide,
  })
  const anchors = []
  for (let y = 7.2; y < 107; y += 1.75) {
    const count = Math.max(7, Math.round((tau * radius(y)) / 1.77))
    const offset = random() * tau
    for (let n = 0; n < count; n++) {
      const a = offset + ((n + 0.4 * random()) * tau) / count
      const h = y + Math.sin(a * 4 + y) * 0.58 + random() * 1.5
      const r = Math.min(radius(h) + random() * 2.7 - 0.82, limit(h, a) - 0.25)
      const length = Math.min(4.9 + random() * 3.6, r)
      const tip = radial(r, a, h)
      const start = radial(r - length, a, h + length * (0.29 + random() * 0.33))
      if (r < 3.5) start.y = h - 1.9
      boughs.push({
        start,
        tip,
        a,
        width: Math.min(1.55 + random() * 1.45, 0.75 * r),
        shade: 0.7 + random() * 0.65,
      })
      if (r > 2.4 && r > radius(h) + 0.4 && random() < 0.34) anchors.push(tip.clone().lerp(start, 0.08))
    }
  }
  for (const tip of arches) {
    const a = angle(tip)
    for (let n = -2; n <= 2; n++) {
      const start = radial(Math.max(0, radius(tip.y) - 3), a, tip.y + 1.1)
      // Leave the texture's clear tip margin beyond the hanging cord.
      const end = tip
        .clone()
        .lerp(start, -0.1)
        .addScaledVector(radial(1, a + 1.23, 0), n * 0.91)
      end.y += n === 0 ? 0.3 : (random() - 0.5) * 1.2
      boughs.push({ start, tip: end, a, width: 2.4, shade: 0.85 + random() * 0.35 })
    }
  }

  function foliage(cross) {
    const positions = [],
      colors = [],
      uv = [],
      indices = []
    const p = new V()
    const clear = new Uint8Array(12)
    for (const { start, tip, a, width, shade, across, axis } of boughs) {
      const roll = (random() - 0.5) * 0.88 + (cross ? 1.35 : 0)
      const offset = across
        ? across.clone().applyAxisAngle(axis, roll).multiplyScalar(width)
        : radial(Math.cos(roll) * width, a + tau / 4, Math.sin(roll) * width)
      const mirror = random() < 0.5
      for (let j = 0; j <= 3; j++) {
        const t = j / 3
        for (let k = -1; k <= 1; k++) {
          p.lerpVectors(start, tip, t).addScaledVector(offset, k * (cross ? 0.57 : 1))
          p.y -= 0.75 * Math.sin(t * Math.PI) + 0.38 * k * k
          const r = Math.hypot(p.x, p.z)
          const cap = across ? Infinity : limit(p.y, angle(p))
          // Cut away whole patches that enter the ride. Pulling distant
          // vertices to the inner wall would stretch leaves across a bend.
          const corner = j * 3 + k + 1
          if (r > cap) {
            p.x *= cap / r
            p.z *= cap / r
          }
          clear[corner] = r < cap + 1.25 && !blocked(p)
          const occlusion = (0.16 + t * 0.63) * shade
          let red = occlusion,
            green = occlusion,
            blue = occlusion * 1.08
          const nearby = spill.get(cell(p))
          if (nearby)
            for (const lamp of nearby) {
              const d = p.distanceToSquared(lamp.p)
              if (d > 11) continue
              const power = 0.55 / (0.33 + d) - 0.046
              red += lamp.color.r * power * 2.7
              green += lamp.color.g * power * 0.89
              blue += lamp.color.b * power
            }
          const i = positions.length / 3
          positions.push(p.x, p.y, p.z)
          colors.push(red, green, blue)
          uv.push(0.5 + (mirror ? -k : k) * 0.5, t)
          if (j && k > -1 && clear[corner] && clear[corner - 4]) {
            if (clear[corner - 3]) indices.push(i - 4, i - 3, i)
            if (clear[corner - 1]) indices.push(i - 4, i, i - 1)
          }
        }
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geo.setIndex(indices)
    const mesh = new THREE.Mesh(geo, pine)
    root.add(mesh)
    return mesh
  }
  foliage(false)
  const fill = foliage(true)

  const ornaments = [],
    decorated = [],
    caps = []
  const palette = [0xbc0621, 0xe6142b, 0xffbb47, 0xf5c974, 0xdce6f0, 0x137583]
  for (const { tip, r, center } of tunnelOrnaments) {
    if (blocked(center, r)) continue
    const scale = new V(r, r, r)
    const color = new THREE.Color(palette[ornaments.length % palette.length])
    ornaments.push({ p: center, scale, color })
    if (ornaments.length % 2) decorated.push({ p: center, scale })
    const neck = center.clone().addScaledVector(up, r)
    caps.push({ p: neck, scale: new V(0.2, 0.18, 0.2).multiplyScalar(r) })
    hooks.push(segment(neck, tip, 0.015))
  }
  for (const tip of [...anchors, ...pendants]) {
    const pendant = pendants.includes(tip)
    const r = pendant ? 0.73 : 0.54 + random() * 0.77
    const stretch = !pendant && random() < 0.2 ? 1.36 : 1
    const center = tip.clone()
    center.y -= pendant ? 3.34 : r * stretch + 0.38 + random() * 0.76
    if (center.y < 2 || (!pendant && limit(center.y, angle(center)) < Math.hypot(center.x, center.z) + r))
      continue
    if (blocked(center, r * stretch)) continue
    if (bulbs.some((p) => p.distanceToSquared(center) < (r * stretch + 0.18) ** 2)) continue
    if (wires.some((w) => w.p.distanceToSquared(center) < (r * stretch + 0.1) ** 2)) continue
    if (ornaments.some((o) => o.p.distanceToSquared(center) < (o.scale.y + r * stretch + 0.52) ** 2)) continue
    const scale = new V(r, r * stretch, r)
    ornaments.push({
      p: center,
      scale,
      color: new THREE.Color(palette[Math.floor(random() * palette.length)]),
    })
    if (random() < 0.42) decorated.push({ p: center, scale })
    const neck = center.clone().addScaledVector(up, r * stretch)
    caps.push({
      p: neck.clone().addScaledVector(up, r * 0.06),
      scale: new V(0.2, 0.18, 0.2).multiplyScalar(r),
    })
    hooks.push(segment(neck, tip.clone().addScaledVector(up, 0.19), 0.017))
  }
  const brass = new THREE.MeshStandardMaterial({ color: 0xffbe49, roughness: 0.29, metalness: 0.65 })
  const baubles = instances(
    root,
    new THREE.SphereGeometry(1, 24, 16),
    new THREE.MeshStandardMaterial({ metalness: 0.54, roughness: 0.16 }),
    ornaments
  )
  details.push(detailBatch(baubles, 32, new THREE.SphereGeometry(1, 10, 7)))
  const leaf = brass.clone()
  leaf.map = goldLeaf()
  leaf.alphaTest = 0.34
  details.push(
    detailBatch(
      instances(
        root,
        new THREE.SphereGeometry(1.004, 24, 8, 0, tau, Math.PI / 4, Math.PI / 2),
        leaf,
        decorated
      ),
      32
    )
  )
  details.push(detailBatch(instances(root, new THREE.CylinderGeometry(0.95, 1.1, 1, 8), brass, caps), 58))
  details.push(
    detailBatch(instances(root, new THREE.CylinderGeometry(1, 1, 1, 4, 1, true), brass, hooks), 62)
  )

  const axes = new THREE.Matrix4()
  const lastEye = new V()
  let lastQuality
  return {
    bulbs,
    update(camera, time, quality) {
      fill.visible = quality !== 0
      if (lastQuality !== quality || lastEye.distanceToSquared(camera.position) > 4) {
        lastQuality = quality
        lastEye.copy(camera.position)
        for (const update of details) update(lastEye, quality)
      }
      // Orient each additive halo parallel to the screen in a single draw.
      const basis = axes.makeRotationFromQuaternion(camera.quaternion).elements
      const matrices = haloMesh.instanceMatrix.array
      for (let i = 0; i < bulbs.length; i++) {
        const size = 2.22 + 0.22 * Math.sin(i * 31.7 + time * 1.8)
        const k = 16 * i
        for (let j = 0; j < 3; j++) {
          matrices[k + j] = basis[j] * size
          matrices[k + j + 4] = basis[j + 4] * size
          matrices[k + j + 8] = basis[j + 8]
        }
      }
      haloMesh.instanceMatrix.needsUpdate = true
    },
    dispose() {
      scene.remove(root)
      const resources = new Set()
      root.traverse((obj) => {
        if (obj.isInstancedMesh) obj.dispose()
        if (obj.geometry && !obj.isSprite) resources.add(obj.geometry)
        if (obj.material) resources.add(obj.material)
        if (obj.material?.map) resources.add(obj.material.map)
      })
      for (const resource of resources) resource.dispose()
    },
  }
}
